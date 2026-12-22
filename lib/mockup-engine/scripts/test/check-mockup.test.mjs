/**
 * check-mockup.test.mjs: check-mockup.mjs, the one command for the pre-client pass. Its summary has
 * a line per step naming the step's report, else its log, relative to the current folder, then the
 * count of checks ok; with no baseline flag visual-diff is a skipped line; the exit code is 2 when a
 * step could not run, else 1 when one failed, else 0; both baseline flags exit 2 before anything
 * runs. The full pass is not run here: it needs a browser and takes about a minute.
 * Run: node --test test/check-mockup.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { passSteps } from '../lib/check-pass.mjs';
import { exitFor, summarise } from '../check-mockup.mjs';

const CHECK = fileURLToPath(new URL('../check-mockup.mjs', import.meta.url));
const HERE = process.cwd();
const run = (args, cwd) => spawnSync(process.execPath, [CHECK, ...args], { cwd, encoding: 'utf8', timeout: 60000 });
/** Stub runPass results for steps: the codes given, ms (default 1000 each), each log where runPass writes it under HERE. */
const results = (steps, codes, ms = []) => steps.map(({ name }, i) => ({
  name, code: codes[i], ms: ms[i] ?? 1000, log: join(HERE, '.mockup-engine/check-mockup', `${i + 1}-${name.replaceAll(' ', '-')}.log`),
}));
const withTmp = (fn) => {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'check-mockup-')));
  try { return fn(tmp); } finally { rmSync(tmp, { recursive: true, force: true }); }
};
const PASS = passSteps({ mockup: HERE, baseline: '/b' });

test('summarise: a step passSteps gives a report names the report, relative to the current folder', () => {
  const lines = summarise(PASS, results(PASS, [0, 0, 0, 0, 0, 0, 0, 0], [100, 100, 41200]));
  assert.equal(lines[2], 'ok: quality-check: 41.2s, report .mockup-engine/quality/mockup/report.md');
});

test('summarise: a failed step with no report names its exit code and its log, relative to the current folder', () => {
  const lines = summarise(PASS, results(PASS, [0, 0, 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 0, 3000]));
  assert.equal(lines[6], 'failed: check-behaviours: exit 1, 3.0s, log .mockup-engine/check-mockup/7-check-behaviours.log');
});

test('summarise prints one line per step in order, then checks: <ok> of <run> ok', () => {
  const lines = summarise(PASS, results(PASS, [0, 0, 0, 0, 0, 0, 1, 0], [100, 200, 41200, 7000, 7000, 7000, 3000, 20000]));
  assert.deepEqual(lines, [
    'ok: check-config: 0.1s, log .mockup-engine/check-mockup/1-check-config.log',
    'ok: inventory: 0.2s, log .mockup-engine/check-mockup/2-inventory.log',
    'ok: quality-check: 41.2s, report .mockup-engine/quality/mockup/report.md',
    'ok: spill-check: 7.0s, report .mockup-engine/spill.json',
    'ok: spill-check --text 1.25: 7.0s, report .mockup-engine/spill-text-1.25.json',
    'ok: spill-check --locale pseudo: 7.0s, report .mockup-engine/spill-locale-pseudo.json',
    'failed: check-behaviours: exit 1, 3.0s, log .mockup-engine/check-mockup/7-check-behaviours.log',
    'ok: visual-diff: 20.0s, report .mockup-engine/check-mockup/visual-diff/report.md',
    'checks: 7 of 8 ok',
  ]);
});

test('exitFor gives 0 when every step exits 0', () => {
  assert.equal(exitFor(results(PASS, [0, 0, 0, 0, 0, 0, 0, 0])), 0);
});

test('exitFor: codes [0, 1, 0] give 1, and summarise counts checks: 2 of 3 ok', () => {
  const steps = PASS.slice(-3);
  const r = results(steps, [0, 1, 0]);
  assert.equal(exitFor(r), 1);
  assert.equal(summarise(steps, r).at(-1), 'checks: 2 of 3 ok');
});

test('exitFor: codes [0, 2, 1] give 2, a step that could not run outranking one that failed', () => {
  assert.equal(exitFor(results(PASS.slice(-3), [0, 2, 1])), 2);
});

test('given neither baseline flag, summarise prints visual-diff skipped and checks: 7 of 7 ok, 1 skipped, and exitFor gives 0', () => {
  const steps = passSteps({ mockup: HERE });
  const r = results(steps, [0, 0, 0, 0, 0, 0, 0]);
  const lines = summarise(steps, r);
  assert.equal(lines.length, 9);
  assert.deepEqual(lines.slice(-2), [
    'skipped: visual-diff: give --write-baseline <dir> on the first round, --baseline <dir> after',
    'checks: 7 of 7 ok, 1 skipped',
  ]);
  assert.equal(exitFor(r), 0);
});

test('check-mockup runs every step whatever an earlier one returned, logs each in <mockup>/.mockup-engine/check-mockup/ and prints the summary', () => withTmp((tmp) => {
  // An empty folder: every check exits 2 on the missing config, before any browser starts
  const r = run(['--mockup', tmp], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const names = passSteps({ mockup: tmp }).map((s) => s.name);
  const lines = r.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 9, r.stdout);
  names.forEach((name, i) => {
    assert.match(lines[i], new RegExp(`^failed: ${name}: exit 2, \\d+\\.\\ds, (report|log) \\.mockup-engine/`), lines[i]);
    assert.ok(existsSync(join(tmp, '.mockup-engine/check-mockup', `${i + 1}-${name.replaceAll(' ', '-')}.log`)), name);
  });
  assert.equal(lines.at(-1), 'checks: 0 of 7 ok, 1 skipped');
}));

test('given both baseline flags, check-mockup exits 2 with passSteps\'s message before any check runs or the log folder exists', () => withTmp((tmp) => {
  const r = run(['--mockup', tmp, '--baseline', join(tmp, 'b'), '--write-baseline', join(tmp, 'w')], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /^check-mockup: --baseline and --write-baseline in one run: a baseline written in a run would be compared against itself; give --write-baseline on the first round and --baseline after$/m);
  assert.doesNotMatch(r.stderr, /crashed/, 'a refusal, not a crash');
  assert.equal(r.stdout, '');
  assert.equal(existsSync(join(tmp, '.mockup-engine')), false);
}));

test('check-mockup with no --mockup exits 2 and says it is required', () => withTmp((tmp) => {
  const r = run([], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /check-mockup: --mockup is required/);
  assert.equal(existsSync(join(tmp, '.mockup-engine')), false);
}));

for (const bad of ['0', 'x']) {
  test(`check-mockup --jobs ${bad} exits 2, saying --jobs must be an integer >= 1, before any check runs or the .mockup-engine folder exists`, () => withTmp((tmp) => {
    const r = run(['--mockup', tmp, '--jobs', bad], tmp);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp(`^check-mockup: --jobs must be an integer >= 1, got ${bad}$`, 'm'));
    assert.equal(r.stdout, '');
    assert.equal(existsSync(join(tmp, '.mockup-engine')), false);
  }));
}

test('check-mockup --jobs 1 on an empty folder runs all seven steps, each exiting 2, and prints checks: 0 of 7 ok, 1 skipped', () => withTmp((tmp) => {
  const r = run(['--mockup', tmp, '--jobs', '1'], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const lines = r.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 9, r.stdout);
  passSteps({ mockup: tmp }).forEach(({ name }, i) => assert.match(lines[i], new RegExp(`^failed: ${name}: exit 2, `), lines[i]));
  assert.equal(lines.at(-1), 'checks: 0 of 7 ok, 1 skipped');
}));
