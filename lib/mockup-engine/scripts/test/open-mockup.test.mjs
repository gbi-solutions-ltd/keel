/**
 * open-mockup.test.mjs: openMockup and linkProblems (lib/fixtures.mjs). Every command given a mockup
 * looks through its folder first, and stops at a symbolic link that does not lead to something
 * inside it, whether or not the command would have read it.
 * Run: node --test test/open-mockup.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECS } from '../lib/args.mjs';
import * as fixtures from '../lib/fixtures.mjs';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const STARTER = fileURLToPath(new URL('../../templates/mockup-starter', import.meta.url));

/** A folder holding the starter as m, a file and a folder outside it, and what the app-side commands are given. */
function setUp() {
  const tmp = mkdtempSync(join(tmpdir(), 'open-mockup-'));
  const m = join(tmp, 'm');
  cpSync(STARTER, m, { recursive: true });
  for (const d of ['away', 'app', 'm-evil']) mkdirSync(join(tmp, d));
  writeFileSync(join(tmp, 'away/notes.txt'), 'OUTSIDE TEXT');
  writeFileSync(join(tmp, 'm-evil/notes.txt'), 'OUTSIDE TEXT');
  writeFileSync(join(tmp, 'app/index.html'), '<script src="a.js"></script>');
  writeFileSync(join(tmp, 'app/a.js'), '');
  writeFileSync(join(tmp, 'budget.json'), '{"bundle":{"initialJsKb":1}}');
  return { tmp, m };
}
const link = (to, at) => { mkdirSync(dirname(at), { recursive: true }); symlinkSync(to, at); };

test('every command given a mockup stops at a link that leads out of it, before it reads or writes anything', { timeout: 120000 }, () => {
  const { tmp, m } = setUp();
  const M = ['--mockup', m];
  const nowhere = 'http://127.0.0.1:9';
  const runs = {
    'visual-diff': [[...M, '--write-baseline', join(tmp, 'png')], [...M, '--app', nowhere]],
    'quality-check': [M],
    'dom-oracle': [[...M, '--app', nowhere]],
    'check-behaviours': [M],
    inventory: [[m], M],
    'spill-check': [M],
    'merge-shards': ['behaviours', 'diff', 'app', 'quality'].map((what) => [what, ...M, '--dir', tmp, '--shards', '1']),
    'check-config': [[m]],
    'perf-budget': [['--dist', join(tmp, 'app'), '--budget', join(tmp, 'budget.json'), '--url', nowhere, ...M]],
    signoff: [[m, '--by', 'x']],
    'import-mockup': [[...M, '--app', join(tmp, 'app')]],
    'split-css': [[m, join(tmp, 'css')]],
    'check-mockup': [M],
    direction: [['check', ...M], ['preview', ...M]],
    scaffold: [M],
  };
  const takesOne = Object.keys(SPECS).filter((n) => SPECS[n].flags.mockup || /mockup folder/.test(SPECS[n].positional?.[2]));
  assert.deepEqual(Object.keys(runs).sort(), takesOne.sort(), 'a command that takes a mockup is run here');
  try {
    // where no command reads
    link(join(tmp, 'away/notes.txt'), join(m, 'previews/old/notes.txt'));
    const before = readdirSync(tmp, { recursive: true }).sort();
    for (const [name, all] of Object.entries(runs)) {
      for (const args of all) {
        const r = spawnSync(process.execPath, [join(SCRIPTS, `${name}.mjs`), ...args], { encoding: 'utf8', timeout: 30000 });
        const what = `${name} ${args[0]}: ${r.stdout}${r.stderr}`;
        assert.ok((r.stdout + r.stderr).includes('previews/old/notes.txt leads outside the mockup through a symbolic link: copy it in\n'), what);
        assert.equal(r.status, name === 'signoff' ? 1 : 2, what);
        assert.doesNotMatch(r.stdout + r.stderr, /OUTSIDE/, what);
      }
    }
    assert.deepEqual(readdirSync(tmp, { recursive: true }).sort(), before, 'nothing written');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('a link out is found wherever it is, however it is spelled or reached', () => {
  const { tmp, m } = setUp();
  try {
    const out = {
      'docs/inventory-accepted.JSON': '../../away/notes.txt',
      'docs/notes/a.md': join(tmp, 'away/notes.txt'),
      '.mockup-engine/inventory.json': join(tmp, 'away/notes.txt'),
      '.tools/a': join(tmp, 'away'),
      'assets/.hidden': join(tmp, 'm-evil/notes.txt'),
      'assets/node_modules': join(tmp, 'away'),
      'pages/up': tmp,
      'pages/chain': 'up/away/notes.txt',
      'node_modules/shared': join(tmp, 'away'),
      '.git/hooks/pre-commit': join(tmp, 'away/notes.txt'),
    };
    for (const [at, to] of Object.entries(out)) link(to, join(m, at));
    assert.deepEqual(fixtures.linkProblems(m).sort(), Object.keys(out).map((at) => `${at} leads outside the mockup through a symbolic link: copy it in`).sort());
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('a link that leads nowhere, or back to the mockup itself, is refused too: what cannot be followed is not taken for nothing', () => {
  const { tmp, m } = setUp();
  const nowhere = (at) => `${at} is missing, or leads nowhere through a symbolic link: remove it or copy the file in`;
  try {
    link('someone@elsewhere.1', join(m, 'pages/.#index.html'));
    link('loop', join(m, 'pages/loop'));
    // the shape of a link into a macOS resource fork, which realpath cannot follow and a read can
    link('../assets/tokens.css/x', join(m, 'pages/under-a-file'));
    link(m, join(m, 'pages/all'));
    assert.deepEqual(fixtures.linkProblems(m).sort(), [
      nowhere('pages/.#index.html'),
      "pages/all leads back to the mockup's own folder through a symbolic link: remove it",
      nowhere('pages/loop'),
      nowhere('pages/under-a-file'),
    ]);
    const r = spawnSync(process.execPath, [join(SCRIPTS, 'check-config.mjs'), m], { encoding: 'utf8' });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.equal(existsSync(join(m, '.mockup-engine')), false);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('a name that is not text is refused: node cannot open the folder by the name it reads, nor see what is in it', () => {
  const { tmp, m } = setUp();
  try {
    // macOS keeps no such name, so there it is the character node puts in its place
    const at = Buffer.concat([Buffer.from(join(m, 'previews/bad')), process.platform === 'darwin' ? Buffer.from('\uFFFD') : Buffer.from([0xff])]);
    mkdirSync(at, { recursive: true });
    symlinkSync(join(tmp, 'away/notes.txt'), Buffer.concat([at, Buffer.from('/x.png')]));
    assert.deepEqual(fixtures.linkProblems(m), ['previews/bad\uFFFD has a name that is not UTF-8 text: rename it']);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('a named pipe is refused, for a read of it never ends; a socket, which git keeps one of, is not', async () => {
  const { tmp, m } = setUp();
  mkdirSync(join(m, '.git'));
  const socket = createServer().listen(join(m, '.git/s'));
  try {
    await once(socket, 'listening');
    execFileSync('mkfifo', [join(m, 'assets/pipe')]);
    assert.deepEqual(fixtures.linkProblems(m), ['assets/pipe is a named pipe, not a file: remove it']);
  } finally { socket.close(); rmSync(tmp, { recursive: true, force: true }); }
});

test('a link that stays inside stops no command, nor does a mockup reached through one, or missing', () => {
  const { tmp, m } = setUp();
  try {
    link('tokens.css', join(m, 'assets/again.css'));
    link('../assets', join(m, 'pages/shared'));
    symlinkSync(m, join(tmp, 'm-link'));
    for (const dir of [m, join(tmp, 'm-link'), join(tmp, 'no-such-folder')]) assert.deepEqual(fixtures.linkProblems(dir), [], dir);
    assert.equal(fixtures.openMockup('x', relative(process.cwd(), m)), m, 'an absolute path, whatever was given');
    const r = spawnSync(process.execPath, [join(SCRIPTS, 'check-config.mjs'), join(tmp, 'm-link')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('readFixtures, which a skill calls with no command around it, refuses a data/fixtures.js that leads out', () => {
  const { tmp, m } = setUp();
  try {
    for (const to of ['away/notes.txt', 'm-evil/notes.txt']) {
      rmSync(join(m, 'data/fixtures.js'));
      link(join(tmp, to), join(m, 'data/fixtures.js'));
      assert.throws(() => fixtures.readFixtures(m), /^Error: data\/fixtures\.js leads outside the mockup through a symbolic link: copy it in$/);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('a link out is found behind a link that stays inside, in npm\'s own folder too', () => {
  for (const [assets, own, extra] of [['node_modules/a', 'node_modules/a', {}], ['.', '.', { 'base.css': 'a { background: url(node_modules/a/x.png); }\n' }]]) {
    const { tmp, m } = setUp();
    try {
      cpSync(join(m, 'assets'), join(m, own), { recursive: true });
      rmSync(join(m, 'assets'), { recursive: true });
      link(assets, join(m, 'assets'));
      for (const [f, text] of Object.entries(extra)) writeFileSync(join(m, f), text);
      link(join(tmp, 'away/notes.txt'), join(m, 'node_modules/a/x.png'));
      const r = spawnSync(process.execPath, [join(SCRIPTS, 'import-mockup.mjs'), '--mockup', m, '--app', join(tmp, 'app'), '--only', 'css'], { encoding: 'utf8' });
      assert.equal(r.status, 2, r.stdout + r.stderr);
      assert.ok(r.stderr.includes('import-mockup: node_modules/a/x.png leads outside the mockup through a symbolic link: copy it in\n'), r.stderr);
      assert.equal(existsSync(join(tmp, 'app/src')), false);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
});

test('merge-shards given --file and no mockup looks for no links in the folder it runs in', () => {
  const { tmp, m } = setUp();
  try {
    link(join(tmp, 'away'), join(m, 'packages/shared'));
    writeFileSync(join(tmp, 'b.json'), '[{"id":"a"}]');
    const merge = (...args) => spawnSync(process.execPath, [join(SCRIPTS, 'merge-shards.mjs'), 'behaviours', '--dir', tmp, '--shards', '1', ...args], { cwd: m, encoding: 'utf8' });
    assert.doesNotMatch(merge('--file', join(tmp, 'b.json')).stderr, /symbolic link/);
    for (const args of [[], ['--file', join(tmp, 'b.json'), '--mockup', '.']]) assert.match(merge(...args).stderr, /^merge-shards: packages\/shared leads outside/, args.join(' '));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
