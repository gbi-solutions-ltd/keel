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
 * spill-check --locale pseudo runs only when the config sets project.i18n.expansionCheck; without
 * it, that step is skipped and says so too.
 * The steps run up to 3 at once (--jobs N, an integer of 1 or more), each whatever another
 * returned. Each step's output goes to its own log in <dir>/.mockup-engine/check-mockup/
 * (<n>-<name>.log). Prints a line per step, in step order, naming its report, else its log,
 * relative to the current folder. As each step ends it says so on stderr, `3 of 8 ended:
 * quality-check: ok, 41.2s`, since the summary waits for the last one. A step that fails names its
 * report only when it exits 1 having written it in this run; otherwise its log, where the reason
 * is. Then a skipped line for each of the pseudo step and visual-diff left out, visual-diff's
 * warnings from its log, then `checks: <ok> of <run> ok`, with `, <n> skipped` when any was:
 *   ok: quality-check: 41.2s, report .mockup-engine/quality/mockup/report.md
 *   failed: check-behaviours: exit 1, 3.0s, log .mockup-engine/check-mockup/6-check-behaviours.log
 *   failed: visual-diff: killed by SIGKILL, 9.1s, log .mockup-engine/check-mockup/7-visual-diff.log
 *   skipped: spill-check --locale pseudo: set project.i18n.expansionCheck to run it
 * Exits 2 when a step exits 2 (it could not run) or a signal ended it (exit 143 and the like, or
 * killed), else 1 when a step fails, else 0; 2 before any check runs on a bad flag, no --mockup, a
 * --mockup that is not a folder (none is created), both baseline flags, an empty one, packages not
 * installed as locked, or a log folder that is a symbolic link (<dir>/.mockup-engine or its
 * check-mockup/), printing `check-mockup: <path> is a symbolic link: no log is written through it`.
 * Stopped by SIGTERM, SIGINT or SIGHUP it stops the checks it is running, waits for them and exits
 * 143, 130 or 129, with no summary.
 *
 * Exit 2 as well on a mockup with a symbolic link that does not lead to something inside it
 * (openMockup, lib/fixtures.mjs).
 */
import { readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { passSteps, runPass, stopPass } from './lib/check-pass.mjs';
import { cli, exitOnSignal, isCrash, isMain, usageError } from './lib/args.mjs';
import { openMockup } from './lib/fixtures.mjs';
import { installProblems } from './lib/toolchain.mjs';

const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`;
const outcome = ({ code, signal }) => (signal ? `killed by ${signal}` : code === 0 ? 'ok' : `exit ${code}`);

/**
 * The printed lines: one per step of results, naming its log when it has no report or failed without
 * writing it in this run (runPass's wrote), a skipped line each when steps has no pseudo step and no
 * visual-diff, then the count.
 */
export function summarise(steps, results) {
  const lines = results.map(({ name, code, signal, wrote, ms, log }, i) => {
    const report = code === 0 || (code === 1 && wrote) ? steps[i].report : null;
    const where = `${report ? 'report' : 'log'} ${relative(process.cwd(), report ?? log)}`;
    return code === 0 ? `ok: ${name}: ${seconds(ms)}, ${where}` : `failed: ${name}: ${outcome({ code, signal })}, ${seconds(ms)}, ${where}`;
  });
  const ok = results.filter((r) => r.code === 0).length;
  const has = (name) => steps.some((s) => s.name === name);
  const skipped = [
    !has('spill-check --locale pseudo') && 'skipped: spill-check --locale pseudo: set project.i18n.expansionCheck to run it',
    !has('visual-diff') && 'skipped: visual-diff: give --write-baseline <dir> on the first round, --baseline <dir> after',
  ].filter(Boolean);
  lines.push(...skipped);
  lines.push(`checks: ${ok} of ${results.length} ok${skipped.length ? `, ${skipped.length} skipped` : ''}`);
  return lines;
}

/**
 * visual-diff's warnings, each with the lines indented under it, from its log: they do not fail it,
 * so with the step ok nobody would open the log to find them.
 */
export function warnings(results) {
  const diff = results.find((r) => r.name === 'visual-diff');
  return diff ? (readFileSync(diff.log, 'utf8').match(/^warning: .*(\n .*)*/gm) ?? []).flatMap((w) => w.replace('warning: ', 'warning: visual-diff: ').split('\n')) : [];
}

/** 0 when every step exits 0, 2 when any ends any other way but 1 (it could not run), else 1. */
export function exitFor(results) {
  if (results.every((r) => r.code === 0)) return 0;
  return results.some((r) => r.code !== 0 && r.code !== 1) ? 2 : 1;
}

async function main() {
  const { values: flags } = cli('check-mockup');
  if (!flags.mockup) usageError('check-mockup', '--mockup is required');
  // Checked here, for the log folder is created inside it: a mistyped path would become a new folder
  if (!statSync(flags.mockup, { throwIfNoEntry: false })?.isDirectory()) usageError('check-mockup', `--mockup ${flags.mockup} is not a folder`);
  openMockup('check-mockup', flags.mockup);
  const [missing] = installProblems(fileURLToPath(new URL('.', import.meta.url)));
  if (missing) {
    console.error(`check-mockup: ${missing}: run toolchain.mjs`);
    return 2;
  }
  const jobs = flags.jobs === undefined ? undefined : Number(flags.jobs);
  if (jobs !== undefined && !(Number.isInteger(jobs) && jobs >= 1)) usageError('check-mockup', `--jobs must be an integer >= 1, got ${flags.jobs}`);
  let steps;
  try {
    steps = passSteps({ mockup: flags.mockup, clock: flags.clock, seed: flags.seed, tz: flags.tz, baseline: flags.baseline, writeBaseline: flags['write-baseline'] });
  } catch (e) { usageError('check-mockup', e.message); }
  exitOnSignal(stopPass);
  let results;
  try {
    results = await runPass(steps, { logDir: join(resolve(flags.mockup), '.mockup-engine/check-mockup'), jobs, onDone: (r, ended) => console.error(`${ended} of ${steps.length} ended: ${r.name}: ${outcome(r)}, ${seconds(r.ms)}`) });
  } catch (e) {
    if (isCrash(e)) throw e;
    console.error(`check-mockup: ${e.message}`);
    return 2;
  }
  const lines = summarise(steps, results);
  for (const line of [...lines.slice(0, -1), ...warnings(results), lines.at(-1)]) console.log(line);
  return exitFor(results);
}

if (isMain(import.meta.url)) {
  process.exitCode = await main();
}
