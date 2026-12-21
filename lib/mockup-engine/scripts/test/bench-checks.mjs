#!/usr/bin/env node
/**
 * bench-checks.mjs: times the pre-client pass (lib/check-pass.mjs) on a copy of fixtures/bench, and
 * counts the planted defects its checks catch, so a change to a check shows what it saves and what
 * it misses. A maintainer's tool: it lives under test/, which toolchain.mjs does not copy into
 * projects, and its name does not match test/*.test.mjs.
 *
 *   node test/bench-checks.mjs [--runs N] [--out <file>]
 *   node test/bench-checks.mjs --before <file> --after <file>
 *
 * A run copies fixtures/bench to a new temp folder and writes a visual-diff baseline from that copy,
 * untimed, then times the pass against that baseline N times (--runs, default 1). Every check takes
 * the pins --clock 2026-01-15T09:00:00Z --seed 7 --tz UTC. Then, for each plant of PLANTS, it applies
 * fixtures/bench-plants/<plant>/ (whole files that replace the same paths) to a fresh copy of the
 * fixture and runs only the step PLANTS names. A plant is caught when that step exits 1 and its
 * output names the planted failure (EVIDENCE).
 * Writes --out (default ./bench-checks.json):
 *   { commit, node, runs, passMs, steps: [{ name, code, ms }], plants: [{ name, check, caught, evidence }] }
 *   passMs and each step's ms are medians over the runs; a step's code is its first non-zero exit,
 *   else 0; commit is `git rev-parse --short HEAD` in the engine's folder, or unknown; evidence is
 *   the text found, or null.
 * Prints a line per step and per plant, then `bench: pass <seconds>s, <k> of 6 plants caught`.
 * Exits 0 when every step exits 0 and every plant is caught, else 1, and then keeps the temp folder,
 * whose logs the failing lines name.
 *
 * --before and --after compare two such files, printing `time: after is <p>% of before (target 25%)`
 * and `plants: <k> of <m> caught before are still caught`; exit 0 when p is 25 or less and k is m,
 * else 1. Exit 2 (lib/args.mjs's rule): a bad flag, a --runs that is not an integer of 1 or more,
 * --runs or --out with --before, only one of --before and --after, or a crash.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { passSteps, runPass } from '../lib/check-pass.mjs';
import { cli, usageError } from '../lib/args.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/bench', import.meta.url));
const PLANTED = fileURLToPath(new URL('./fixtures/bench-plants', import.meta.url));
const ENGINE = fileURLToPath(new URL('../..', import.meta.url));
const PINS = { clock: '2026-01-15T09:00:00Z', seed: '7', tz: 'UTC' };

/** Plant name to the step meant to catch it. */
export const PLANTS = {
  spill: 'spill-check',
  axe: 'quality-check',
  'overflow-320': 'quality-check',
  console: 'quality-check',
  behaviour: 'check-behaviours',
  pixel: 'visual-diff',
};

/** Replaces files of the copy at dir with bench-plants/<name>/, which holds whole files at the paths they replace. */
export function applyPlant(dir, name) {
  cpSync(join(PLANTED, name), dir, { recursive: true });
}

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
const qualityCases = (dir) => readJson(join(dir, '.mockup-engine/quality/mockup/report.json'))?.cases ?? [];
const failure = (c, check, has = '') => c?.failures.find((f) => f.check === check && f.detail.includes(has));
const named = (c, f) => (f ? `${c.slug}: ${f.detail}` : null);

/** Per plant, from the copy its step ran on and the step's output: the text naming the planted failure, or null. */
const EVIDENCE = {
  spill: (dir) => (readJson(join(dir, '.mockup-engine/spill.json')) ?? []).find((r) => r.text.includes('INV-'))?.text ?? null,
  axe: (dir) => qualityCases(dir).filter((c) => c.slug.startsWith('invoices')).map((c) => named(c, failure(c, 'axe'))).find(Boolean) ?? null,
  'overflow-320': (dir) => {
    const cases = qualityCases(dir);
    const narrow = cases.find((c) => c.slug === 'access--default--narrow-320');
    const mobile = cases.find((c) => c.slug === 'access--default--mobile');
    return mobile && !failure(mobile, 'overflow') ? named(narrow, failure(narrow, 'overflow')) : null;
  },
  console: (dir) => qualityCases(dir).map((c) => named(c, failure(c, 'console', 'bench plant'))).find(Boolean) ?? null,
  behaviour: (_dir, out) => out.split('\n').find((l) => l.startsWith('bench-plant: fail')) ?? null,
  pixel: (dir) => {
    const c = readJson(join(dir, '.mockup-engine/check-mockup/visual-diff/report.json'))?.cases.find((x) => x.status === 'fail');
    return c ? `${c.slug}: ${c.mismatchPercent}%` : null;
  },
};

/**
 * Each plant on its own fresh copy of the fixture under tmp, its step run with the pins (and the
 * baseline, for visual-diff). Prints a line per plant; returns [{ name, check, caught, evidence }].
 */
export async function runPlants(plants, { tmp, baseline }) {
  const out = [];
  for (const [name, check] of Object.entries(plants)) {
    const dir = join(tmp, `plant-${name}`);
    cpSync(FIXTURE, dir, { recursive: true });
    applyPlant(dir, name);
    const step = passSteps({ mockup: dir, ...PINS, baseline }).find((s) => s.name === check);
    const [{ code, log }] = await runPass([step], { logDir: join(tmp, `logs-plant-${name}`) });
    const evidence = EVIDENCE[name](dir, readFileSync(log, 'utf8'));
    const caught = code === 1 && evidence !== null;
    console.log(`plant ${name} (${check}): ${caught ? `caught, ${evidence}` : `missed, exit ${code}, log ${log}`}`);
    out.push({ name, check, caught, evidence });
  }
  return out;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
};
const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`;

function commit() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ENGINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return 'unknown'; }
}

async function bench({ runs, out }) {
  const tmp = mkdtempSync(join(tmpdir(), 'bench-checks-'));
  const mockup = join(tmp, 'clean');
  const baseline = join(tmp, 'baseline');
  cpSync(FIXTURE, mockup, { recursive: true });
  await runPass([passSteps({ mockup, ...PINS, writeBaseline: baseline }).at(-1)], { logDir: join(tmp, 'logs-baseline') });
  const passes = [];
  for (let i = 1; i <= runs; i++) {
    const start = performance.now();
    const steps = await runPass(passSteps({ mockup, ...PINS, baseline }), { logDir: join(tmp, `logs-run-${i}`) });
    passes.push({ ms: performance.now() - start, steps });
  }
  const steps = passes[0].steps.map(({ name }, j) => {
    const bad = passes.map((p) => p.steps[j]).find((r) => r.code !== 0);
    const ms = median(passes.map((p) => p.steps[j].ms));
    console.log(`step ${name}: ${bad ? `exit ${bad.code}, log ${bad.log}` : 'ok'}, ${seconds(ms)}`);
    return { name, code: bad?.code ?? 0, ms };
  });
  const passMs = median(passes.map((p) => p.ms));
  const plants = await runPlants(PLANTS, { tmp, baseline });
  const caught = plants.filter((p) => p.caught).length;
  writeFileSync(resolve(out), `${JSON.stringify({ commit: commit(), node: process.version, runs, passMs, steps, plants }, null, 2)}\n`);
  console.log(`bench: pass ${seconds(passMs)}, ${caught} of ${plants.length} plants caught`);
  const ok = steps.every((s) => s.code === 0) && caught === plants.length;
  if (ok) rmSync(tmp, { recursive: true, force: true });
  return ok ? 0 : 1;
}

function compare(beforeFile, afterFile) {
  const [before, after] = [beforeFile, afterFile].map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const p = Math.round((100 * after.passMs) / before.passMs);
  const was = before.plants.filter((x) => x.caught).map((x) => x.name);
  const still = was.filter((name) => after.plants.some((x) => x.name === name && x.caught));
  console.log(`time: after is ${p}% of before (target 25%)`);
  console.log(`plants: ${still.length} of ${was.length} caught before are still caught`);
  return p <= 25 && still.length === was.length ? 0 : 1;
}

async function main() {
  const { values: flags } = cli('bench-checks');
  const has = (name) => Object.hasOwn(flags, name);
  if (has('before') || has('after')) {
    if (has('runs') || has('out')) usageError('bench-checks', '--before and --after compare two results; --runs and --out apply to a run');
    if (!has('before') || !has('after')) usageError('bench-checks', '--before and --after go together');
    return compare(flags.before, flags.after);
  }
  const runs = Number(flags.runs ?? '1');
  if (!Number.isInteger(runs) || runs < 1) usageError('bench-checks', `--runs must be an integer >= 1, got ${flags.runs}`);
  return bench({ runs, out: flags.out ?? 'bench-checks.json' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
