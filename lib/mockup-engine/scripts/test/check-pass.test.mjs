/**
 * check-pass.test.mjs: lib/check-pass.mjs lists the pre-client checks in the order of
 * skills/mockup/references/step-detail.md, with each step's command and report, and runs at most
 * `jobs` of them at once (default 3), each step's output in its own log, the results in step order.
 * Run: node --test test/check-pass.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { passSteps, runPass } from '../lib/check-pass.mjs';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const PINS = { clock: '2026-01-15T09:00:00Z', seed: '7', tz: 'UTC' };
const step = (steps, name) => steps.find((s) => s.name === name);
const args = (s) => s.cmd.slice(2);

test('passSteps lists the eight checks in order, each run by node from its script', () => {
  const steps = passSteps({ mockup: '/m', ...PINS, baseline: '/b' });
  assert.deepEqual(steps.map((s) => s.name), ['check-config', 'inventory', 'quality-check', 'spill-check', 'spill-check --text 1.25', 'spill-check --locale pseudo', 'check-behaviours', 'visual-diff']);
  for (const s of steps) {
    const script = join(SCRIPTS, `${s.name.split(' ')[0]}.mjs`);
    assert.deepEqual(s.cmd.slice(0, 2), [process.execPath, script], s.name);
    assert.ok(existsSync(script), script);
  }
  assert.deepEqual(args(step(steps, 'check-config')), ['/m']);
  assert.deepEqual(args(step(steps, 'inventory')), ['/m']);
  assert.deepEqual(args(step(steps, 'quality-check')), ['--mockup', '/m']);
  assert.deepEqual(args(step(steps, 'spill-check')), ['--mockup', '/m']);
  assert.deepEqual(args(step(steps, 'spill-check --text 1.25')), ['--mockup', '/m', '--text', '1.25']);
  assert.deepEqual(args(step(steps, 'spill-check --locale pseudo')), ['--mockup', '/m', '--locale', 'pseudo']);
});

test('passSteps gives check-behaviours and visual-diff the pins, and visual-diff the baseline and an --out', () => {
  const steps = passSteps({ mockup: '/m', ...PINS, baseline: '/b' });
  const pins = ['--clock', '2026-01-15T09:00:00Z', '--seed', '7', '--tz', 'UTC'];
  assert.deepEqual(args(step(steps, 'check-behaviours')), ['--mockup', '/m', ...pins]);
  assert.deepEqual(args(step(steps, 'visual-diff')), ['--mockup', '/m', '--baseline', '/b', '--out', '/m/.mockup-engine/check-mockup/visual-diff', ...pins]);
});

test('passSteps names the report each step writes, or null', () => {
  const steps = passSteps({ mockup: '/m', ...PINS, baseline: '/b' });
  assert.deepEqual(Object.fromEntries(steps.map((s) => [s.name, s.report])), {
    'check-config': null,
    inventory: null,
    'quality-check': '/m/.mockup-engine/quality/mockup/report.md',
    'spill-check': '/m/.mockup-engine/spill.json',
    'spill-check --text 1.25': '/m/.mockup-engine/spill-text-1.25.json',
    'spill-check --locale pseudo': '/m/.mockup-engine/spill-locale-pseudo.json',
    'check-behaviours': null,
    'visual-diff': '/m/.mockup-engine/check-mockup/visual-diff/report.md',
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
  const steps = passSteps({ mockup: '/m' });
  assert.equal(steps.length, 7);
  assert.equal(step(steps, 'visual-diff'), undefined);
});

test('passSteps refuses baseline and writeBaseline together', () => {
  assert.throws(() => passSteps({ mockup: '/m', baseline: '/b', writeBaseline: '/w' }), {
    message: '--baseline and --write-baseline in one run: a baseline written in a run would be compared against itself; give --write-baseline on the first round and --baseline after',
  });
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
// dir, waits until `want` steps are running (a start mark with no done mark) or 3 seconds pass,
// prints how many are running, then writes <id>.done. Marks, not wall time, which load stretches.
const MARK = `
const { existsSync, readdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const [dir, id, want] = process.argv.slice(1);
writeFileSync(join(dir, id + '.start'), '');
const running = () => readdirSync(dir).filter((f) => f.endsWith('.start') && !existsSync(join(dir, f.slice(0, -6) + '.done'))).length;
const until = Date.now() + 3000;
const poll = () => {
  const n = running();
  if (n < Number(want) && Date.now() < until) return setTimeout(poll, 20);
  console.log('running ' + n);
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
