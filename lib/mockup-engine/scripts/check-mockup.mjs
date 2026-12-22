#!/usr/bin/env node
/**
 * check-mockup.mjs: runs every check a mockup passes before the client sees it (lib/check-pass.mjs),
 * up to 3 at once, and prints one summary.
 *
 *   node check-mockup.mjs --mockup <dir> [--clock <iso-instant>] [--seed <int>] [--tz <zone>]
 *                         [--baseline <png-dir> | --write-baseline <png-dir>] [--jobs N]
 *
 * --clock, --seed and --tz go to check-behaviours and visual-diff; a pin not given is the config's.
 * --write-baseline on the first round, --baseline after: never both, since a baseline written in a
 * run would be compared against itself. With neither, visual-diff is skipped and says so.
 * The steps run up to 3 at once (--jobs N, an integer of 1 or more), each whatever another
 * returned. Each step's output goes to its own log in <dir>/.mockup-engine/check-mockup/
 * (<n>-<name>.log). Prints a line per step, in step order, naming its report, else its log,
 * relative to the current folder, then `checks: <ok> of <run> ok`:
 *   ok: quality-check: 41.2s, report .mockup-engine/quality/mockup/report.md
 *   failed: check-behaviours: exit 1, 3.0s, log .mockup-engine/check-mockup/7-check-behaviours.log
 * Exits 2 when a step exits 2 (it could not run), else 1 when a step fails, else 0; 2 before any
 * check runs on a bad flag, no --mockup, or both baseline flags.
 */
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { passSteps, runPass } from './lib/check-pass.mjs';
import { cli, usageError } from './lib/args.mjs';

/** The printed lines: one per step of results, a skipped line when steps has no visual-diff, then the count. */
export function summarise(steps, results) {
  const lines = results.map(({ name, code, ms, log }, i) => {
    const { report } = steps[i];
    const where = `${report ? 'report' : 'log'} ${relative(process.cwd(), report ?? log)}`;
    const time = `${(ms / 1000).toFixed(1)}s`;
    return code === 0 ? `ok: ${name}: ${time}, ${where}` : `failed: ${name}: exit ${code}, ${time}, ${where}`;
  });
  const ok = results.filter((r) => r.code === 0).length;
  const skipped = !steps.some((s) => s.name === 'visual-diff');
  if (skipped) lines.push('skipped: visual-diff: give --write-baseline <dir> on the first round, --baseline <dir> after');
  lines.push(`checks: ${ok} of ${results.length} ok${skipped ? ', 1 skipped' : ''}`);
  return lines;
}

/** 0 when every step exits 0, 2 when any exits 2, else 1. */
export function exitFor(results) {
  if (results.every((r) => r.code === 0)) return 0;
  return results.some((r) => r.code === 2) ? 2 : 1;
}

async function main() {
  const { values: flags } = cli('check-mockup');
  if (!flags.mockup) usageError('check-mockup', '--mockup is required');
  const jobs = flags.jobs === undefined ? undefined : Number(flags.jobs);
  if (jobs !== undefined && !(Number.isInteger(jobs) && jobs >= 1)) usageError('check-mockup', `--jobs must be an integer >= 1, got ${flags.jobs}`);
  let steps;
  try {
    steps = passSteps({ mockup: flags.mockup, clock: flags.clock, seed: flags.seed, tz: flags.tz, baseline: flags.baseline, writeBaseline: flags['write-baseline'] });
  } catch (e) { usageError('check-mockup', e.message); }
  const results = await runPass(steps, { logDir: join(resolve(flags.mockup), '.mockup-engine/check-mockup'), jobs });
  for (const line of summarise(steps, results)) console.log(line);
  return exitFor(results);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
