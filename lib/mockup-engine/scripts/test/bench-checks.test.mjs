/**
 * bench-checks.test.mjs: test/bench-checks.mjs, the benchmark of the pre-client pass. A plant
 * replaces only its own files in a copy of the fixture; a plant whose evidence is not found is not
 * caught; --before and --after compare two results against the 25% target; a bad --runs, or the
 * flags of the two modes mixed, exit 2. The timed pass itself is not run here.
 * Run: node --test test/bench-checks.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLANTS, applyPlant, runPlants } from './bench-checks.mjs';

const BENCH = fileURLToPath(new URL('./bench-checks.mjs', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/bench', import.meta.url));
const PLANTED = fileURLToPath(new URL('./fixtures/bench-plants', import.meta.url));
const run = (args) => spawnSync(process.execPath, [BENCH, ...args], { encoding: 'utf8', timeout: 60000 });
/** Every file under dir: its path relative to dir, to its content. */
const files = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true })
  .filter((p) => statSync(join(dir, p)).isFile())
  .map((p) => [p, readFileSync(join(dir, p), 'utf8')]));
const withTmp = async (fn) => {
  const tmp = mkdtempSync(join(tmpdir(), 'bench-checks-'));
  try { return await fn(tmp); } finally { rmSync(tmp, { recursive: true, force: true }); }
};
/** A result file of a run: passMs, and each of the six plants caught unless named in missed. */
const result = (tmp, name, passMs, missed = []) => {
  const file = join(tmp, name);
  const plants = Object.entries(PLANTS).map(([plant, check]) => ({ name: plant, check, caught: !missed.includes(plant), evidence: missed.includes(plant) ? null : 'found' }));
  writeFileSync(file, JSON.stringify({ commit: 'abc1234', node: process.version, runs: 1, passMs, steps: [], plants }));
  return file;
};

test('PLANTS names the step meant to catch each of the six plants', () => {
  assert.deepEqual(PLANTS, {
    spill: 'spill-check',
    axe: 'quality-check',
    'overflow-320': 'quality-check',
    console: 'quality-check',
    behaviour: 'check-behaviours',
    pixel: 'visual-diff',
  });
});

test('a plant is a folder of whole files that replace paths the fixture has, each with other content', () => {
  const fixture = files(FIXTURE);
  for (const name of Object.keys(PLANTS)) {
    const plant = files(join(PLANTED, name));
    assert.ok(Object.keys(plant).length, `${name} has no files`);
    for (const [p, body] of Object.entries(plant)) {
      assert.ok(Object.hasOwn(fixture, p), `${name}/${p} is not a path in the fixture`);
      assert.notEqual(body, fixture[p], `${name}/${p} is the fixture's own file`);
    }
  }
});

test('applyPlant(dir, \'axe\') changes exactly the files under bench-plants/axe/ and nothing else', () => withTmp((tmp) => {
  const dir = join(tmp, 'copy');
  cpSync(FIXTURE, dir, { recursive: true });
  const before = files(dir);
  applyPlant(dir, 'axe');
  const after = files(dir);
  const plant = files(join(PLANTED, 'axe'));
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort(), 'a file was added or removed');
  assert.deepEqual(Object.keys(after).filter((p) => after[p] !== before[p]).sort(), Object.keys(plant).sort());
  for (const p of Object.keys(plant)) assert.equal(after[p], plant[p], p);
}));

test('a PLANTS entry whose evidence cannot be found is not caught', { timeout: 60000 }, () => withTmp(async (tmp) => {
  // check-config passes the axe plant and writes no quality report, so no axe failure is found
  const r = await runPlants({ axe: 'check-config' }, { tmp });
  assert.deepEqual(r, [{ name: 'axe', check: 'check-config', caught: false, evidence: null }]);
}));

test('--before and --after: an after at 24% of the before with every plant still caught exits 0', () => withTmp((tmp) => {
  const r = run(['--before', result(tmp, 'before.json', 400000), '--after', result(tmp, 'after.json', 96000)]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, 'time: after is 24% of before (target 25%)\nplants: 6 of 6 caught before are still caught\n');
}));

test('--before and --after: an after at 30% of the before exits 1', () => withTmp((tmp) => {
  const r = run(['--before', result(tmp, 'before.json', 400000), '--after', result(tmp, 'after.json', 120000)]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^time: after is 30% of before \(target 25%\)$/m);
}));

test('--before and --after: a plant caught before and missed after exits 1', () => withTmp((tmp) => {
  const r = run(['--before', result(tmp, 'before.json', 400000, ['pixel']), '--after', result(tmp, 'after.json', 96000, ['pixel', 'axe'])]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^plants: 4 of 5 caught before are still caught$/m);
}));

test('--runs or --out given with --before exits 2', () => withTmp((tmp) => {
  const pair = ['--before', result(tmp, 'before.json', 400000), '--after', result(tmp, 'after.json', 96000)];
  for (const extra of [['--runs', '3'], ['--out', join(tmp, 'x.json')]]) {
    const r = run([...pair, ...extra]);
    assert.equal(r.status, 2, `${extra[0]}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /--before and --after compare two results; --runs and --out apply to a run/, extra[0]);
  }
}));

test('only one of --before and --after exits 2', () => withTmp((tmp) => {
  for (const flag of ['--before', '--after']) {
    const r = run([flag, result(tmp, 'one.json', 400000)]);
    assert.equal(r.status, 2, `${flag}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /--before and --after go together/, flag);
  }
}));

test('a bad --runs (0, x) exits 2 before anything runs', () => {
  for (const v of ['0', 'x']) {
    const r = run(['--runs', v]);
    assert.equal(r.status, 2, `--runs ${v}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, new RegExp(`--runs must be an integer >= 1, got ${v}`));
    assert.equal(r.stdout, '', `--runs ${v} printed a run's output`);
  }
});
