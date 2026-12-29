/**
 * signoff-cli.test.mjs: signoff.mjs re-run on a mockup unchanged since its last round. Nothing new
 * is recorded, but --docs and --freeze are still honoured: the page is written and the frozen copy
 * made, so a re-run asked for a copy never exits 0 without one.
 * Opens no page of the mockup. Run: node --test test/signoff-cli.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, lstatSync, statSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKLIST } from '../lib/project.mjs';

const STARTER = fileURLToPath(new URL('../../templates/mockup-starter', import.meta.url));
const CONTRACT = fileURLToPath(new URL('./fixtures/signoff/openapi.yaml', import.meta.url));
const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const node = (script, ...args) => {
  const r = spawnSync(process.execPath, [join(SCRIPTS, script), ...args], { encoding: 'utf8', timeout: 150000 });
  return { code: r.status, out: r.stdout + r.stderr };
};

/** The starter with its intake answered, pinned, and a drafted contract: ready to sign off. */
function answeredStarter() {
  const dir = join(mkdtempSync(join(tmpdir(), 'signoff-cli-')), 'mockup');
  cpSync(STARTER, dir, { recursive: true });
  const file = join(dir, 'mockup.config.json');
  const c = JSON.parse(readFileSync(file, 'utf8'));
  c.timezoneId = 'Africa/Kampala';
  c.pins = { clock: '2026-10-28T09:00:00Z', seed: 20261028 };
  c.checklist = Object.fromEntries(CHECKLIST.map((k) => [k, c.checklist?.[k] ?? 'not-needed']));
  c.project = {
    people: { signsOff: 'client product owner', technicalOwner: 'lead developer' },
    designFramework: { kind: 'none' },
    i18n: { locales: ['en-GB'], defaultLocale: 'en-GB', rtl: false, expansionCheck: false },
    tenancy: 'single', browsers: 'last 2 versions, not dead', accessibility: 'wcag22-aa', currency: 'USD', theming: 'light',
    auth: { signIn: 'in-app' }, contract: { source: 'drafted' }, target: { kind: 'new-repo' },
    stack: { name: 'react-vite', decidedBy: 'user' },
    deploy: { deferred: { owner: 'platform team', by: '2026-12-15', reason: 'hosting not chosen' } },
    telemetry: { backend: 'none' },
  };
  writeFileSync(file, JSON.stringify(c, null, 2));
  mkdirSync(join(dir, 'api'));
  cpSync(CONTRACT, join(dir, 'api/openapi.yaml'));
  return dir;
}
const sign = (dir, ...more) => node('signoff.mjs', dir, '--by', 'client product owner', '--date', '2026-11-20', ...more);

test('an unchanged re-run still writes --docs and makes the --freeze copy, and records no round', () => {
  const dir = answeredStarter();
  try {
    assert.equal(sign(dir).code, 0);
    const record = readFileSync(join(dir, 'docs/signoff.json'), 'utf8');
    const docs = join(dirname(dir), 'docs/mockups/starter');
    const frozen = join(dirname(dir), 'frozen');
    const r = sign(dir, '--docs', docs, '--freeze', frozen);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^unchanged since round 1 \(2026-11-20, client product owner\); no new round$/m);
    assert.equal(readFileSync(join(dir, 'docs/signoff.json'), 'utf8'), record, 'no round is added');
    assert.match(readFileSync(join(docs, 'signoff.md'), 'utf8'), /^# Sign-off: starter$/m);
    for (const f of ['components/Badge.js', 'api/openapi.yaml', 'docs/signoff.json', 'mockup.config.json']) assert.ok(existsSync(join(frozen, f)), f);
    assert.equal(node('check-config.mjs', frozen, '--ready-to-port').code, 0, 'the frozen copy is itself signed off');
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('no screens cannot be signed off: none, or an empty list, is refused, and the gate never says signed off: yes', () => {
  const dir = answeredStarter();
  try {
    const file = join(dir, 'mockup.config.json');
    const c = JSON.parse(readFileSync(file, 'utf8'));
    for (const screens of [[], undefined]) {
      writeFileSync(file, JSON.stringify({ ...c, screens }));
      const r = sign(dir);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /refused: screens: the config lists no screen, so nothing would be signed off/);
      assert.ok(!existsSync(join(dir, 'docs/signoff.json')), 'nothing written');
    }
    // the schema refuses an empty list itself
    writeFileSync(file, JSON.stringify({ ...c, screens: [] }));
    assert.match(sign(dir).out, /refused: config: screens: needs at least 1 item/);
    // a record with no screens (written by hand, or before this rule) is not a sign-off either
    writeFileSync(file, JSON.stringify(c));
    assert.equal(sign(dir).code, 0);
    const { screens: _gone, ...none } = c;
    writeFileSync(file, JSON.stringify(none));
    const rec = JSON.parse(readFileSync(join(dir, 'docs/signoff.json'), 'utf8'));
    const { screens: _s, ...design } = rec.rounds[0].config;
    rec.rounds[0].config = design;
    writeFileSync(join(dir, 'docs/signoff.json'), JSON.stringify(rec));
    const gate = node('check-config.mjs', dir, '--ready-to-port');
    assert.equal(gate.code, 1, gate.out);
    assert.match(gate.out, /^signed off: no/m);
    assert.match(gate.out, /^not ready: signoff: the config lists no screen/m);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('--date must be a real calendar date: 2026-02-30 is refused (exit 2)', () => {
  const dir = answeredStarter();
  try {
    for (const date of ['2026-02-30', '2026-13-01', '2025-02-29']) {
      const r = node('signoff.mjs', dir, '--by', 'client product owner', '--date', date);
      assert.equal(r.code, 2, `${date}: ${r.out}`);
      assert.match(r.out, new RegExp(`--date ${date} is not a calendar date`));
    }
    assert.equal(node('signoff.mjs', dir, '--by', 'client product owner', '--date', '2028-02-29').code, 0, 'a leap day is a date');
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('check-config on a config that is JSON but not an object (null, an array, a number) is an invalid config: exit 2, no crash', () => {
  const dir = answeredStarter();
  try {
    for (const text of ['null', '[]', '3']) {
      writeFileSync(join(dir, 'mockup.config.json'), text);
      const r = node('check-config.mjs', dir, '--ready-to-port');
      assert.equal(r.code, 2, `${text}: ${r.out}`);
      assert.match(r.out, /check-config: .*mockup\.config\.json is not a JSON object/);
      assert.doesNotMatch(r.out, /crashed|TypeError/);
      const s = node('signoff.mjs', dir, '--by', 'x');
      assert.equal(s.code, 2, `signoff ${text}: ${s.out}`);
      assert.match(s.out, /mockup\.config\.json is not a JSON object/);
    }
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('the record and the page are never written through a link in the mockup', () => {
  const dir = answeredStarter();
  const away = join(dir, 'away'); // the mockup's own: a link out is refused before this
  try {
    mkdirSync(away);
    symlinkSync(away, join(dir, 'docs'));
    const r = sign(dir);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /refused: .*docs is a symbolic link: no report is written through it/);
    assert.deepEqual(readdirSync(away), []);
    rmSync(join(dir, 'docs'));
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(away, 'notes.txt'), 'own');
    symlinkSync(join(away, 'notes.txt'), join(dir, 'docs/signoff.md'));
    assert.match(sign(dir, '--docs', join(dir, 'docs')).out, /refused: .*signoff\.md is a symbolic link/);
    assert.equal(readFileSync(join(away, 'notes.txt'), 'utf8'), 'own');
    assert.equal(existsSync(join(dir, 'docs/signoff.json')), false, 'nothing written');
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a file or folder a link leads out of the mockup to is not signed off or frozen, and unsigns a round before it', () => {
  const dir = answeredStarter();
  const away = join(dirname(dir), 'away');
  const frozen = join(dirname(dir), 'frozen');
  try {
    mkdirSync(join(away, 'img'), { recursive: true });
    writeFileSync(join(away, 'img/notes.txt'), 'own');
    symlinkSync(join(away, 'img'), join(dir, 'assets/img'));
    const r = sign(dir, '--freeze', frozen);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^refused: assets\/img leads outside the mockup through a symbolic link: copy it in$/m);
    assert.match(r.out, /^not signed off: 1 to fix first; nothing written$/m);
    rmSync(join(dir, 'assets/img'));
    for (const f of ['api/openapi.yaml', 'mockup.config.json']) {
      renameSync(join(dir, f), join(away, 'own'));
      symlinkSync(join(away, 'own'), join(dir, f));
      const one = sign(dir, '--freeze', frozen);
      assert.equal(one.code, 1, one.out);
      assert.ok(one.out.includes(`${f} leads outside the mockup through a symbolic link`), one.out);
      assert.match(one.out, /^not signed off: 1 to fix first/m, 'named once');
      rmSync(join(dir, f));
      renameSync(join(away, 'own'), join(dir, f));
    }
    assert.deepEqual([existsSync(frozen), existsSync(join(dir, 'docs/signoff.json'))], [false, false], 'nothing written');
    assert.equal(sign(dir).code, 0);
    symlinkSync(join(away, 'img'), join(dir, 'assets/img'));
    const gate = node('check-config.mjs', dir, '--ready-to-port');
    assert.equal(gate.code, 2, gate.out);
    assert.match(gate.out, /^check-config: assets\/img leads outside the mockup through a symbolic link/m);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a link that stays inside the mockup is frozen as the file it leads to, never as a link back', () => {
  const dir = answeredStarter();
  const frozen = join(dirname(dir), 'frozen');
  try {
    renameSync(join(dir, 'assets/tokens.css'), join(dir, 'assets/real.css'));
    symlinkSync('real.css', join(dir, 'assets/tokens.css'));
    const r = sign(dir, '--freeze', frozen);
    assert.equal(r.code, 0, r.out);
    assert.ok(lstatSync(join(frozen, 'assets/tokens.css')).isFile());
    assert.equal(node('check-config.mjs', frozen, '--ready-to-port').code, 0, 'the frozen copy is itself signed off');
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a link that leads nowhere is refused by name before anything is read, and so is one in a folder this round does not cover', () => {
  const dir = answeredStarter();
  const file = join(dir, 'mockup.config.json');
  const own = readFileSync(file, 'utf8');
  try {
    writeFileSync(file, JSON.stringify({ ...JSON.parse(own), timezoneId: undefined }));
    symlinkSync('someone@elsewhere.1', join(dir, 'pages/.#list.html'));
    const r = sign(dir);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^refused: pages\/\.#list\.html is missing, or leads nowhere through a symbolic link/m);
    assert.doesNotMatch(r.out, /timezoneId/);
    rmSync(join(dir, 'pages/.#list.html'));
    assert.match(sign(dir).out, /^refused: timezoneId: /m);
    writeFileSync(file, own);
    // previews/ is not frozen now, but a round under rule 2 covered it
    assert.equal(sign(dir).code, 0);
    const record = join(dir, 'docs/signoff.json');
    const rec = JSON.parse(readFileSync(record, 'utf8'));
    rec.rounds[0].manifestVersion = 2;
    writeFileSync(record, JSON.stringify(rec));
    mkdirSync(join(dir, 'previews'));
    symlinkSync(dirname(dir), join(dir, 'previews/away'));
    const old = sign(dir);
    assert.equal(old.code, 1, old.out);
    assert.match(old.out, /^refused: previews\/away leads outside the mockup through a symbolic link/m);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('the frozen copy keeps a file\'s mode', () => {
  const dir = answeredStarter();
  const frozen = join(dirname(dir), 'frozen');
  try {
    writeFileSync(join(dir, 'assets/build.sh'), 'true\n');
    chmodSync(join(dir, 'assets/build.sh'), 0o755);
    assert.equal(sign(dir, '--freeze', frozen).code, 0);
    assert.equal(statSync(join(frozen, 'assets/build.sh')).mode & 0o777, 0o755);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a folder that links lead back into is refused by name, and the walk ends', () => {
  const dir = answeredStarter();
  const back = (at) => new RegExp(`^refused: ${at} leads back to a folder it is in through a symbolic link: remove it$`, 'm');
  try {
    mkdirSync(join(dir, 'assets/img'), { recursive: true });
    symlinkSync('..', join(dir, 'assets/img/up'));
    const up = sign(dir);
    assert.equal(up.code, 1, up.out);
    assert.match(up.out, back('assets/img/up'));
    rmSync(join(dir, 'assets/img/up'));
    // two links that lead to each other, neither to a folder it is in
    for (const [at, to] of [['one', 'two'], ['two', 'one']]) {
      mkdirSync(join(dir, 'assets', at));
      symlinkSync(`../${to}`, join(dir, 'assets', at, to));
    }
    const round = sign(dir);
    assert.equal(round.code, 1, round.out);
    assert.match(round.out, back('assets/one/two/one'));
    rmSync(join(dir, 'assets/one/two'));
    assert.equal(sign(dir).code, 0, 'a folder reached twice is not a circle');
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a sheet or a class the import would refuse is refused before the client signs', () => {
  const dir = answeredStarter();
  try {
    writeFileSync(join(dir, 'assets/base.css'), `${readFileSync(join(dir, 'assets/base.css'), 'utf8')}\n.x { background: url(/etc/x.png); }\n`);
    writeFileSync(join(dir, 'pages/note.txt'), 'bg-[url(../../../notes.txt)]');
    const r = sign(dir);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^refused: hand over: base\.css:\d+: url\(\/etc\/x\.png\) is not a plain path/m);
    assert.match(r.out, /^refused: hand over: pages\/note\.txt:1: the class bg-/m);
    const check = spawnSync(process.execPath, [join(SCRIPTS, 'check-config.mjs'), dir], { encoding: 'utf8' });
    assert.equal(check.status, 1, check.stdout + check.stderr);
    assert.match(check.stdout, /^hand over: base\.css:\d+: url\(\/etc\/x\.png\)/m);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('links that lead to folders of links are refused by name, not walked for minutes', () => {
  const dir = answeredStarter();
  try {
    for (let i = 0; i <= 18; i += 1) mkdirSync(join(dir, `assets/d${i}`));
    for (let i = 0; i < 18; i += 1) for (const l of ['a', 'b']) symlinkSync(`../d${i + 1}`, join(dir, `assets/d${i}`, l));
    const r = sign(dir);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^refused: assets\/d0\/\S+ is past the 10,000 files that symbolic links in the mockup may lead to/m);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a config that is a link leading nowhere is named as one, not as missing', () => {
  const dir = answeredStarter();
  try {
    rmSync(join(dir, 'mockup.config.json'));
    symlinkSync('gone.json', join(dir, 'mockup.config.json'));
    const r = sign(dir);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^refused: mockup\.config\.json is missing, or leads nowhere through a symbolic link/m);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a link back to the mockup itself is refused as one', () => {
  const dir = answeredStarter();
  try {
    symlinkSync(dir, join(dir, 'pages/again'));
    const r = sign(dir);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^refused: pages\/again leads back to the mockup's own folder through a symbolic link/m);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a file that cannot be read is a crash, not a refusal or an unsigned mockup', () => {
  const dir = answeredStarter();
  const page = join(dir, 'assets/tokens.css');
  const contract = join(dir, 'api/openapi.yaml');
  try {
    assert.equal(sign(dir).code, 0);
    for (const file of [page, contract]) {
      chmodSync(file, 0);
      for (const r of [sign(dir), node('check-config.mjs', dir, '--ready-to-port')]) {
        assert.equal(r.code, 2, `${file}: ${r.out}`);
        assert.match(r.out, /crashed: Error: EACCES/, file);
      }
      chmodSync(file, 0o644);
    }
    // nor is a record that cannot be read, or a file in a folder that can be listed and not entered
    for (const [at, own, none] of [['docs/signoff.json', 0o644, 0], ['components', 0o755, 0o600]]) {
      chmodSync(join(dir, at), none);
      const all = [sign(dir), node('check-config.mjs', dir, '--ready-to-port')];
      chmodSync(join(dir, at), own);
      for (const r of all) {
        assert.equal(r.code, 2, `${at}: ${r.out}`);
        assert.match(r.out, /crashed: Error: EACCES/, at);
      }
    }
    // nor is a link into a folder that may not be entered, whose end cannot be told
    const locked = join(dirname(dir), 'locked');
    mkdirSync(locked);
    symlinkSync(join(locked, 'x.png'), join(dir, 'assets/x.png'));
    chmodSync(locked, 0);
    const link = sign(dir);
    chmodSync(locked, 0o755);
    assert.equal(link.code, 2, link.out);
    assert.match(link.out, /crashed: Error: EACCES/);
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});

test('a record with no rounds is refused by name, beside every other refusal', () => {
  const dir = answeredStarter();
  const file = join(dir, 'mockup.config.json');
  try {
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), timezoneId: undefined }));
    mkdirSync(join(dir, 'docs'), { recursive: true });
    for (const text of ['{}', '{"rounds":{}}', '[]']) {
      writeFileSync(join(dir, 'docs/signoff.json'), text);
      const r = sign(dir);
      assert.equal(r.code, 1, `${text}: ${r.out}`);
      assert.match(r.out, /^refused: docs\/signoff\.json has no list of rounds/m, text);
      assert.match(r.out, /^refused: timezoneId: /m, text);
    }
    writeFileSync(join(dir, 'docs/signoff.json'), 'not JSON');
    assert.equal(sign(dir).out.match(/^refused: docs\/signoff\.json/gm).length, 1, 'named once');
  } finally { rmSync(dirname(dir), { recursive: true, force: true }); }
});
