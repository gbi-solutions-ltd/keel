/**
 * gate-sharded.test.mjs: gate-sharded.sh refuses shard counts that are not non-negative integers
 * and a run with no phase enabled (exit 2, before anything runs), shows the failing rows of the
 * behaviours merge, not only its last line, refuses an OUT that is the mockup folder, exits 2
 * without deleting an OUT the guard cannot check (a copy of the gate beside a copy of lib/ that
 * cannot import pixelmatch), and exits with the highest code a merge returned. BEH_WORKERS sets
 * each behaviours shard's --workers (default 1) and goes to no merge, and one that is not an
 * integer >= 1 exits 2 while the behaviours phase is on; that test runs a copy of the gate beside
 * stub scripts that record their arguments. The behaviours phase test launches a browser (one
 * behaviours shard).
 * Needs zsh. Run: node --test test/gate-sharded.test.mjs   (from scripts/)
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/diff-app-shard', import.meta.url));
const TMP = mkdtempSync(join(tmpdir(), 'gate-sharded-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
const hasZsh = spawnSync('zsh', ['-c', 'true']).status === 0;

const MOCKUP = join(TMP, 'mockup');
cpSync(FIXTURE, MOCKUP, { recursive: true });
mkdirSync(join(MOCKUP, 'docs'), { recursive: true });
writeFileSync(join(MOCKUP, 'docs', 'behaviours.json'), JSON.stringify([
  { id: 'invoices-number', page: 'invoices.html', expect: [{ text: 'INV-0412' }] },
  { id: 'invoices-missing', page: 'invoices.html', expect: [{ text: 'a line the page never shows' }] },
]));

/** Runs the gate with env on top of a minimal environment (no phase variable inherited). */
function gate(env, timeout = 120000) {
  const base = { PATH: process.env.PATH, HOME: process.env.HOME, MOCKUP, OUT: join(TMP, 'out') };
  return spawnSync('zsh', [join(SCRIPTS, 'gate-sharded.sh')], { encoding: 'utf8', timeout, env: { ...base, ...env } });
}

test('a shard count that is not a non-negative integer exits 2 before anything runs', { skip: !hasZsh && 'no zsh' }, () => {
  for (const env of [{ BEH_SHARDS: '4x' }, { BEH_SHARDS: '-1' }, { QUALITY_SHARDS: '1.5' }, { BEH_SHARDS: '0', BASELINE: TMP, DIFF_SHARDS: '0' },
    { BEH_SHARDS: '0', BASELINE: TMP, DIFF_WORKERS: '0' }, { BEH_SHARDS: '0', APP: 'http://127.0.0.1:9', APP_SHARDS: 'two' }, { BEH_SHARDS: '0', APP: 'http://127.0.0.1:9', APP_SHARDS: '0' }]) {
    rmSync(join(TMP, 'out'), { recursive: true, force: true });
    const r = gate(env);
    const label = JSON.stringify(env);
    assert.equal(r.status, 2, `${label}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /must be/, label);
    assert.doesNotMatch(r.stderr, /bad math expression/, label);
    assert.equal(existsSync(join(TMP, 'out')), false, `${label}: nothing ran`);
  }
});

test('no phase enabled exits 2', { skip: !hasZsh && 'no zsh' }, () => {
  const r = gate({ BEH_SHARDS: '0' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /no phase is enabled/);
});

test('the behaviours phase shows the failing rows of its merge, then the tally', { skip: !hasZsh && 'no zsh', timeout: 120000 }, () => {
  const r = gate({ BEH_SHARDS: '1' }, 110000);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^invoices-missing: fail/m);
  assert.doesNotMatch(r.stdout, /^invoices-number: ok$/m, 'passing rows stay in the log');
  assert.match(r.stdout, /^1\/2 behaviours ok$/m);
});

test('an OUT is never deleted when the guard refuses it or cannot run, nor a folder the guard did not check', { skip: !hasZsh }, () => {
  const r = gate({ OUT: MOCKUP, BEH_SHARDS: '1' });
  assert.equal(r.status, 2, `${r.stdout}${r.stderr}`);
  assert.match(`${r.stdout}${r.stderr}`, /mockup folder/);
  assert.ok(existsSync(join(MOCKUP, 'docs', 'behaviours.json')), 'the mockup must survive');

  // a copy of lib/ outside scripts/ cannot import pixelmatch, so the guard cannot run
  const unchecked = join(TMP, 'unchecked');
  mkdirSync(unchecked);
  cpSync(join(SCRIPTS, 'gate-sharded.sh'), join(unchecked, 'gate-sharded.sh'));
  cpSync(join(SCRIPTS, 'lib'), join(unchecked, 'lib'), { recursive: true });
  const out = join(TMP, 'unchecked-out');
  mkdirSync(out);
  writeFileSync(join(out, 'keep'), '');
  const u = spawnSync('zsh', [join(unchecked, 'gate-sharded.sh')], { encoding: 'utf8', timeout: 120000,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, MOCKUP, OUT: out, BEH_SHARDS: '1' } });
  assert.equal(u.status, 2, `${u.stdout}${u.stderr}`);
  assert.ok(u.stderr.includes('gate-sharded.sh: the OUT check could not run'), u.stderr);
  assert.ok(existsSync(join(out, 'keep')), 'an OUT the guard could not check must survive');

  // the scripts' own folder is a path, not code: a quote in it, or a % or #, stops nothing
  const quoted = join(TMP, "o'clock 100% #1");
  mkdirSync(quoted);
  cpSync(join(SCRIPTS, 'gate-sharded.sh'), join(quoted, 'gate-sharded.sh'));
  symlinkSync(join(SCRIPTS, 'lib'), join(quoted, 'lib'));
  const q = spawnSync('zsh', [join(quoted, 'gate-sharded.sh')], { encoding: 'utf8', timeout: 120000,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, MOCKUP, OUT: MOCKUP, BEH_SHARDS: '1' } });
  assert.match(`${q.stdout}${q.stderr}`, /mockup folder/);

  // a .. after a link planted in the mockup: the folder emptied is the one the guard checked
  const m = join(TMP, 'dotdot');
  const elsewhere = join(m, 'elsewhere');
  cpSync(MOCKUP, m, { recursive: true });
  rmSync(join(m, '.mockup-engine'), { recursive: true, force: true });
  mkdirSync(join(elsewhere, 'target'), { recursive: true });
  mkdirSync(join(elsewhere, 'victim'));
  writeFileSync(join(elsewhere, 'victim', 'keep'), '');
  symlinkSync(join(elsewhere, 'target'), join(m, '.mockup-engine'));
  gate({ MOCKUP: m, OUT: `${m}/.mockup-engine/../victim`, BEH_SHARDS: '1' });
  assert.ok(existsSync(join(elsewhere, 'victim', 'keep')), 'a folder beside the link\'s target must survive');

  // a link out anywhere in the mockup: named by the gate itself, before OUT is emptied
  const kept = join(TMP, 'kept');
  mkdirSync(kept);
  writeFileSync(join(kept, 'keep'), '');
  symlinkSync(TMP, join(m, 'away'));
  const l = gate({ MOCKUP: m, OUT: kept, BEH_SHARDS: '1' });
  assert.equal(l.status, 2, l.stdout + l.stderr);
  assert.match(l.stderr, /^gate-sharded\.sh: away leads outside the mockup through a symbolic link: copy it in$/m);
  assert.deepEqual(readdirSync(kept), ['keep']);
});

test('a merge that could not run (exit 2) makes the gate exit 2, not 1: the highest code is kept', { skip: !hasZsh && 'no zsh', timeout: 150000 }, () => {
  const bare = join(TMP, 'bare');
  cpSync(FIXTURE, bare, { recursive: true }); // no docs/behaviours.json: the shard and its merge cannot run
  const r = gate({ MOCKUP: bare, OUT: join(TMP, 'bare-out'), BEH_SHARDS: '1' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(`${r.stdout}${r.stderr}`, /behaviours\.json does not exist/);
});

test('BEH_WORKERS sets each behaviours shard\'s --workers (default 1), never the merge\'s, and must be an integer >= 1 while the phase is on', { skip: !hasZsh && 'no zsh' }, () => {
  // the gate runs the scripts beside itself: a copy beside stubs that record their arguments runs no browser
  const stub = join(TMP, 'stub');
  mkdirSync(stub);
  cpSync(join(SCRIPTS, 'gate-sharded.sh'), join(stub, 'gate-sharded.sh'));
  symlinkSync(join(SCRIPTS, 'lib'), join(stub, 'lib')); // the OUT guard's import finds pixelmatch and pngjs through it
  const calls = join(stub, 'calls.jsonl');
  for (const script of ['check-behaviours.mjs', 'merge-shards.mjs', 'visual-diff.mjs']) {
    writeFileSync(join(stub, script), `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(calls)}, JSON.stringify([${JSON.stringify(script)}, ...process.argv.slice(2)]) + '\\n');\n`);
  }
  const stubGate = (env) => {
    rmSync(calls, { force: true });
    const r = spawnSync('zsh', [join(stub, 'gate-sharded.sh')], { encoding: 'utf8', timeout: 120000,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, MOCKUP, OUT: join(TMP, 'stub-out'), ...env } });
    const runs = existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
    return { r, runs };
  };
  const workers = (run) => (run.includes('--workers') ? run[run.indexOf('--workers') + 1] : 'none');
  const shards = (runs) => runs.filter(([script]) => script === 'check-behaviours.mjs').map(workers);
  const merges = (runs) => runs.filter(([script, sub]) => script === 'merge-shards.mjs' && sub === 'behaviours').map(workers);

  let { r, runs } = stubGate({ BEH_SHARDS: '2' });
  assert.deepEqual(shards(runs), ['1', '1'], `BEH_WORKERS unset: each shard runs --workers 1\n${r.stderr}`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(merges(runs), ['none'], 'the merge is given no --workers');

  ({ r, runs } = stubGate({ BEH_SHARDS: '2', BEH_WORKERS: '3' }));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(shards(runs), ['3', '3'], 'BEH_WORKERS=3: each shard runs --workers 3');
  assert.deepEqual(merges(runs), ['none'], 'the merge is given no --workers');

  for (const bad of ['0', '2x']) {
    const out = join(TMP, 'workers-out');
    rmSync(out, { recursive: true, force: true });
    const g = gate({ BEH_WORKERS: bad, OUT: out });
    assert.equal(g.status, 2, `BEH_WORKERS=${bad}: ${g.stdout}${g.stderr}`);
    assert.ok(g.stderr.includes(`gate-sharded.sh: BEH_WORKERS must be an integer >= 1, got '${bad}'`), g.stderr);
    assert.equal(existsSync(out), false, `BEH_WORKERS=${bad}: nothing ran`);
  }

  ({ r, runs } = stubGate({ BEH_SHARDS: '0', BEH_WORKERS: '0', BASELINE: TMP }));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(runs.filter(([script]) => script === 'visual-diff.mjs').length, 3, 'the diff phase runs on the stubs');
  assert.doesNotMatch(r.stderr, /BEH_WORKERS/, 'with the behaviours phase off BEH_WORKERS is not checked');
});
