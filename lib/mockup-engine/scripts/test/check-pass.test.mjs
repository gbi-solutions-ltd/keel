/**
 * check-pass.test.mjs: lib/check-pass.mjs lists the pre-client checks in the order of
 * skills/mockup/references/step-detail.md, with each step's command and report, the pseudo
 * locale's only when the mockup's config sets project.i18n.expansionCheck, and runs at most `jobs`
 * of them at once (default 3), each step's output in its own log, the results in step order. A step
 * a signal ends has no code but the signal, and a result says whether the step wrote its report in this run. A log
 * path holding anything, a link included, is replaced, never written through, and a log folder
 * that is, or sits in, a symbolic link is refused before any step runs.
 * Run: node --test test/check-pass.test.mjs   (from scripts/)
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { passSteps, runPass } from '../lib/check-pass.mjs';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const BENCH = fileURLToPath(new URL('./fixtures/bench', import.meta.url));
const PINS = { clock: '2026-01-15T09:00:00Z', seed: '7', tz: 'UTC' };
const EIGHT = ['check-config', 'inventory', 'quality-check', 'spill-check', 'spill-check --text 1.25', 'spill-check --locale pseudo', 'check-behaviours', 'visual-diff'];
const step = (steps, name) => steps.find((s) => s.name === name);
const args = (s) => s.cmd.slice(2);
const made = [];
after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });
/**
 * A temp mockup holding config as its mockup.config.json (a string as written, else as JSON), or no
 * config when config is undefined.
 */
const mockupWith = (config) => {
  const dir = mkdtempSync(join(tmpdir(), 'check-pass-mockup-'));
  made.push(dir);
  if (config !== undefined) writeFileSync(join(dir, 'mockup.config.json'), typeof config === 'string' ? config : JSON.stringify(config));
  return dir;
};
const i18n = (more) => ({ project: { i18n: { locales: ['en-GB'], defaultLocale: 'en-GB', ...more } } });
/** A mockup whose config sets project.i18n.expansionCheck, so its pass lists the pseudo step. */
const M = mockupWith(i18n({ expansionCheck: true }));

test('passSteps lists the eight checks in order when the config sets project.i18n.expansionCheck true, each run by node from its script', () => {
  const steps = passSteps({ mockup: M, ...PINS, baseline: '/b' });
  assert.deepEqual(steps.map((s) => s.name), EIGHT);
  for (const s of steps) {
    const script = join(SCRIPTS, `${s.name.split(' ')[0]}.mjs`);
    assert.deepEqual(s.cmd.slice(0, 2), [process.execPath, script], s.name);
    assert.ok(existsSync(script), script);
  }
  assert.deepEqual(args(step(steps, 'check-config')), [M]);
  assert.deepEqual(args(step(steps, 'inventory')), [M]);
  assert.deepEqual(args(step(steps, 'quality-check')), ['--mockup', M]);
  assert.deepEqual(args(step(steps, 'spill-check')), ['--mockup', M]);
  assert.deepEqual(args(step(steps, 'spill-check --text 1.25')), ['--mockup', M, '--text', '1.25']);
  assert.deepEqual(args(step(steps, 'spill-check --locale pseudo')), ['--mockup', M, '--locale', 'pseudo']);
});

for (const [why, config] of [
  ['project.i18n.expansionCheck false', i18n({ expansionCheck: false })],
  ['no project.i18n.expansionCheck', i18n({})],
  ['no config file', undefined],
  ['a config that is not JSON', '{'],
]) {
  test(`passSteps with ${why} leaves out spill-check --locale pseudo: seven checks, the same order`, () => {
    const steps = passSteps({ mockup: mockupWith(config), baseline: '/b' });
    assert.deepEqual(steps.map((s) => s.name), EIGHT.filter((n) => n !== 'spill-check --locale pseudo'));
  });
}

test('passSteps on the bench fixture names the eight checks, and check-config accepts the fixture', () => {
  assert.deepEqual(passSteps({ mockup: BENCH, baseline: 'b' }).map((s) => s.name), EIGHT);
  const r = spawnSync(process.execPath, [join(SCRIPTS, 'check-config.mjs'), BENCH], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('passSteps gives check-behaviours and visual-diff the pins, and visual-diff the baseline and an --out', () => {
  const steps = passSteps({ mockup: '/m', ...PINS, baseline: '/b' });
  const pins = ['--clock', '2026-01-15T09:00:00Z', '--seed', '7', '--tz', 'UTC'];
  assert.deepEqual(args(step(steps, 'check-behaviours')), ['--mockup', '/m', ...pins]);
  assert.deepEqual(args(step(steps, 'visual-diff')), ['--mockup', '/m', '--baseline', '/b', '--out', '/m/.mockup-engine/check-mockup/visual-diff', ...pins]);
});

test('passSteps names the report each step writes, or null', () => {
  const steps = passSteps({ mockup: M, ...PINS, baseline: '/b' });
  const out = (p) => join(M, '.mockup-engine', p);
  assert.deepEqual(Object.fromEntries(steps.map((s) => [s.name, s.report])), {
    'check-config': null,
    inventory: null,
    'quality-check': out('quality/mockup/report.md'),
    'spill-check': out('spill.json'),
    'spill-check --text 1.25': out('spill-text-1.25.json'),
    'spill-check --locale pseudo': out('spill-locale-pseudo.json'),
    'check-behaviours': null,
    'visual-diff': out('check-mockup/visual-diff/report.md'),
  });
});

test('passSteps leaves out the pins not given, for a config can carry them', () => {
  const steps = passSteps({ mockup: '/m' });
  assert.deepEqual(args(step(steps, 'check-behaviours')), ['--mockup', '/m']);
});

test('passSteps with writeBaseline ends on visual-diff writing the baseline, with no --out', () => {
  const steps = passSteps({ mockup: '/m', writeBaseline: '/w' });
  const last = steps.at(-1);
  assert.equal(last.name, 'visual-diff');
  assert.deepEqual(args(last), ['--mockup', '/m', '--write-baseline', '/w']);
  assert.equal(last.report, '/w');
});

test('passSteps with neither baseline nor writeBaseline has seven steps and no visual-diff', () => {
  const steps = passSteps({ mockup: M });
  assert.equal(steps.length, 7);
  assert.equal(step(steps, 'visual-diff'), undefined);
});

test('passSteps refuses baseline and writeBaseline together', () => {
  assert.throws(() => passSteps({ mockup: '/m', baseline: '/b', writeBaseline: '/w' }), {
    message: '--baseline and --write-baseline in one run: a baseline written in a run would be compared against itself; give --write-baseline on the first round and --baseline after',
  });
});

for (const flag of ['baseline', 'writeBaseline']) {
  test(`passSteps refuses an empty ${flag}, which would leave visual-diff out or write into the current folder`, () => {
    const name = { baseline: '--baseline', writeBaseline: '--write-baseline' }[flag];
    assert.throws(() => passSteps({ mockup: '/m', [flag]: '' }), { message: `${name} is empty: give it a folder` });
  });
}

test('runPass gives a step a signal ended the signal and no code; one that exits has its code and signal null', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const r = await runPass([
      { name: 'killed', cmd: [process.execPath, '-e', 'process.kill(process.pid, "SIGKILL"); setTimeout(() => {}, 60000)'], report: null },
      { name: 'bad', cmd: [process.execPath, '-e', 'process.exit(1)'], report: null },
    ], { logDir: tmp });
    assert.deepEqual(r.map(({ name, code, signal }) => ({ name, code, signal })), [
      { name: 'killed', code: null, signal: 'SIGKILL' },
      { name: 'bad', code: 1, signal: null },
    ]);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass says whether a step wrote its report file in this run: a new one or one written over is, an earlier run\'s, one it deleted, none, or a folder is not', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const at = (name) => join(tmp, name);
    for (const f of ['over.md', 'stale.md', 'gone.md']) {
      writeFileSync(at(f), 'an earlier run');
      utimesSync(at(f), 1, 1);
    }
    const writes = (name, report, file = report) => ({ name, cmd: [process.execPath, '-e', 'require("node:fs").writeFileSync(process.argv[1], "this run")', file], report });
    const silent = (name, report) => ({ name, cmd: [process.execPath, '-e', ''], report });
    mkdirSync(at('pngs'));
    const r = await runPass([
      writes('new', at('new.md')), writes('over', at('over.md')), silent('stale', at('stale.md')),
      { name: 'gone', cmd: [process.execPath, '-e', 'require("node:fs").rmSync(process.argv[1])', at('gone.md')], report: at('gone.md') },
      silent('none', at('none.md')), silent('no report', null), writes('folder', at('pngs'), at('pngs/a.png')),
    ], { logDir: at('logs') });
    assert.deepEqual(r.map(({ name, code, wrote }) => [name, code, wrote]), [
      ['new', 0, true], ['over', 0, true], ['stale', 0, false], ['gone', 0, false], ['none', 0, false], ['no report', 0, false], ['folder', 0, false],
    ]);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass runs each step and logs its output to <n>-<name>.log', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const r = await runPass([
      { name: 'ok', cmd: [process.execPath, '-e', ''], report: null },
      { name: 'bad', cmd: [process.execPath, '-e', 'console.log("x"); process.exit(1)'], report: null },
    ], { logDir: tmp });
    assert.deepEqual(r.map(({ name, code, log }) => ({ name, code, log })), [
      { name: 'ok', code: 0, log: join(tmp, '1-ok.log') },
      { name: 'bad', code: 1, log: join(tmp, '2-bad.log') },
    ]);
    for (const { ms } of r) assert.ok(typeof ms === 'number' && ms >= 0, String(ms));
    assert.match(readFileSync(join(tmp, '2-bad.log'), 'utf8'), /x/);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass keeps going after a failing step, a name\'s spaces as dashes in its log', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const r = await runPass([
      { name: 'bad step', cmd: [process.execPath, '-e', 'console.error("y"); process.exit(1)'], report: null },
      { name: 'ok', cmd: [process.execPath, '-e', 'console.log("z")'], report: null },
    ], { logDir: tmp });
    assert.deepEqual(r.map(({ name, code }) => ({ name, code })), [{ name: 'bad step', code: 1 }, { name: 'ok', code: 0 }]);
    assert.match(readFileSync(join(tmp, '1-bad-step.log'), 'utf8'), /y/);
    assert.match(readFileSync(join(tmp, '2-ok.log'), 'utf8'), /z/);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

// A step for the concurrency cases, run as `node -e MARK <dir> <id> <want>`: it writes <id>.start in
// dir, waits until `want` steps are running (a start mark with no done mark), prints the most it saw
// running, then writes <id>.done. A loaded machine can take seconds to start the next node, so it
// waits up to 60 seconds. The first step to see `want` looks on for a second, so that a step too
// many has time to start and be counted, then releases every other, as one that gives up does: the
// last steps run with fewer beside them, and steps that never overlap cost one wait and not five.
const MARK = `
const { existsSync, readdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const [dir, id, want] = process.argv.slice(1);
writeFileSync(join(dir, id + '.start'), '');
const running = () => readdirSync(dir).filter((f) => f.endsWith('.start') && !existsSync(join(dir, f.slice(0, -6) + '.done'))).length;
let until = Date.now() + 60000, most = 0;
const poll = () => {
  const seen = most >= Number(want);
  most = Math.max(most, running());
  if (!seen && most >= Number(want)) until = Date.now() + 1000;
  if (!existsSync(join(dir, 'release')) && Date.now() < until) return setTimeout(poll, 20);
  writeFileSync(join(dir, 'release'), '');
  console.log('running ' + most);
  writeFileSync(join(dir, id + '.done'), '');
};
poll();
`;

/** Runs five MARK steps, each waiting for `want` running, through runPass with opts; resolves to the counts they printed. */
async function runningCounts(want, opts) {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const marks = join(tmp, 'marks');
    mkdirSync(marks);
    const steps = ['s1', 's2', 's3', 's4', 's5'].map((id) => ({ name: id, cmd: [process.execPath, '-e', MARK, marks, id, String(want)], report: null }));
    const r = await runPass(steps, { logDir: join(tmp, 'logs'), ...opts });
    return r.map(({ log }) => Number(readFileSync(log, 'utf8').match(/running (\d+)/)?.[1]));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

test('runPass runs at most jobs steps at once: five steps on jobs 2 never have more than 2 running, and at some moment 2', async () => {
  const counts = await runningCounts(2, { jobs: 2 });
  assert.ok(counts.every((n) => n <= 2), `counts ${counts}`);
  assert.ok(counts.includes(2), `counts ${counts}`);
});

test('runPass runs at most 3 steps at once when given no jobs: five steps never have more than 3 running, and at some moment 3', async () => {
  const counts = await runningCounts(3, {});
  assert.ok(counts.every((n) => n <= 3), `counts ${counts}`);
  assert.ok(counts.includes(3), `counts ${counts}`);
});

test('runPass returns results and logs in step order whatever finishes first: a (600ms) then b (100ms) on jobs 2', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const r = await runPass([
      { name: 'a', cmd: [process.execPath, '-e', 'setTimeout(() => console.log("from a"), 600)'], report: null },
      { name: 'b', cmd: [process.execPath, '-e', 'setTimeout(() => console.log("from b"), 100)'], report: null },
    ], { logDir: tmp, jobs: 2 });
    assert.deepEqual(r.map(({ name, log }) => ({ name, log })), [
      { name: 'a', log: join(tmp, '1-a.log') },
      { name: 'b', log: join(tmp, '2-b.log') },
    ]);
    assert.equal(readFileSync(join(tmp, '1-a.log'), 'utf8'), 'from a\n');
    assert.equal(readFileSync(join(tmp, '2-b.log'), 'utf8'), 'from b\n');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

/** A step named name that prints text with no newline. */
const printing = (name, text) => ({ name, cmd: [process.execPath, '-e', 'process.stdout.write(process.argv[1])', text], report: null });

test('runPass replaces a log path that is a symbolic link, never writing through it: the target keeps ORIGINAL, the log is a regular file holding the output', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const logs = join(tmp, 'logs');
    const target = join(tmp, 'target.txt');
    mkdirSync(logs);
    writeFileSync(target, 'ORIGINAL');
    symlinkSync(target, join(logs, '1-probe.log'));
    await runPass([printing('probe', 'written through the link')], { logDir: logs });
    assert.equal(readFileSync(target, 'utf8'), 'ORIGINAL');
    assert.ok(lstatSync(join(logs, '1-probe.log')).isFile(), 'a regular file, not a link');
    assert.equal(readFileSync(join(logs, '1-probe.log'), 'utf8'), 'written through the link');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass replaces an earlier run\'s regular log: 1-probe.log holding old holds only the new step\'s output', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    writeFileSync(join(tmp, '1-probe.log'), 'old');
    await runPass([printing('probe', 'ok')], { logDir: tmp });
    assert.equal(readFileSync(join(tmp, '1-probe.log'), 'utf8'), 'ok');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass removes the logs of an earlier run with more steps, and a folder where a log goes, and keeps what is not a log', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    writeFileSync(join(tmp, '8-visual-diff.log'), 'an earlier run');
    mkdirSync(join(tmp, '1-probe.log/inside'), { recursive: true });
    mkdirSync(join(tmp, 'visual-diff'));
    writeFileSync(join(tmp, 'notes.log'), 'mine');
    await runPass([printing('probe', 'ok')], { logDir: tmp });
    assert.deepEqual(readdirSync(tmp).sort(), ['1-probe.log', 'notes.log', 'visual-diff']);
    assert.equal(readFileSync(join(tmp, '1-probe.log'), 'utf8'), 'ok');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass tells onDone of each step as it ends, with how many have ended', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const seen = [];
    const slow = { name: 'slow', cmd: [process.execPath, '-e', 'const { existsSync } = require("node:fs"); const end = Date.now() + 20000; const t = setInterval(() => { if (existsSync(process.argv[1]) || Date.now() > end) clearInterval(t); }, 20);', join(tmp, 'go')], report: null };
    const r = await runPass([slow, printing('quick', 'x')], { logDir: join(tmp, 'logs'), jobs: 2, onDone: (result, ended) => { seen.push([result.name, result.code, ended]); if (ended === 1) writeFileSync(join(tmp, 'go'), ''); } });
    assert.deepEqual(seen, [['quick', 0, 1], ['slow', 0, 2]]);
    assert.deepEqual(r.map(({ name }) => name), ['slow', 'quick']);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

/**
 * Runs runPass on <tmp>/m/.mockup-engine/check-mockup, with `link` (under tmp) a symbolic link to
 * <tmp>/elsewhere and the rest of that path real folders, and one step that writes <tmp>/ran.
 * Asserts the rejection names the link, the step never ran and elsewhere stays empty.
 */
async function refusesLinked(tmp, link) {
  const elsewhere = join(tmp, 'elsewhere');
  const logDir = join(tmp, 'm/.mockup-engine/check-mockup');
  mkdirSync(elsewhere);
  mkdirSync(join(link, '..'), { recursive: true });
  symlinkSync(elsewhere, link);
  const ran = join(tmp, 'ran');
  const step = { name: 'probe', cmd: [process.execPath, '-e', 'require("node:fs").writeFileSync(process.argv[1], "")', ran], report: null };
  await assert.rejects(runPass([step], { logDir }), { message: `${link} is a symbolic link: no log is written through it` });
  assert.equal(existsSync(ran), false, 'the step ran');
  assert.deepEqual(readdirSync(elsewhere), []);
}

test('runPass refuses a log folder that sits in a symbolic link: .mockup-engine a link, the rejection names it, no step runs and nothing lands where it points', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try { await refusesLinked(tmp, join(tmp, 'm/.mockup-engine')); } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass refuses a log folder that is a symbolic link: check-mockup a link in a real .mockup-engine, the rejection names it, no step runs and nothing lands where it points', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try { await refusesLinked(tmp, join(tmp, 'm/.mockup-engine/check-mockup')); } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('runPass runs a plain log folder under os.tmpdir() as before, though an ancestor may be a link (/var on macOS): only the folder and the one holding it are looked at', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'check-pass-'));
  try {
    const r = await runPass([printing('plain', 'ran')], { logDir: tmp });
    assert.equal(r[0].code, 0);
    assert.equal(readFileSync(join(tmp, '1-plain.log'), 'utf8'), 'ran');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
