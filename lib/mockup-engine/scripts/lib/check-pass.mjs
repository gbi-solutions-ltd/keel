/**
 * check-pass.mjs: the pre-client pass, the checks a mockup passes before the client sees it, in the
 * order of item 3 of "Step 4" in skills/mockup/references/step-detail.md.
 *
 * names: 'check-config', 'inventory', 'quality-check', 'spill-check', 'spill-check --text 1.25',
 *        'spill-check --locale pseudo' (only with project.i18n.expansionCheck), 'check-behaviours',
 *        'visual-diff'
 * report: the absolute path of the file the step writes its findings to, or null.
 */
import { spawn } from 'node:child_process';
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inOrder } from './pool.mjs';

const script = (name) => fileURLToPath(new URL(`../${name}.mjs`, import.meta.url));
/** project.i18n.expansionCheck in <m>/mockup.config.json is true; false with no readable config. */
const expansionCheck = (m) => {
  try { return JSON.parse(readFileSync(join(m, 'mockup.config.json'), 'utf8'))?.project?.i18n?.expansionCheck === true; } catch { return false; }
};

/**
 * The steps: [{ name, cmd: [process.execPath, <the script's absolute path>, ...], report }]. The
 * pins (clock, seed, tz) are optional, because a mockup's config can carry them; those given go to
 * check-behaviours and visual-diff. visual-diff compares against baseline or writes writeBaseline,
 * never both in one run; with neither it is left out, and an empty one is refused. spill-check
 * --locale pseudo is listed only when <mockup>/mockup.config.json sets project.i18n.expansionCheck
 * to true; with it false or absent, or no readable config, it is left out.
 */
export function passSteps({ mockup, clock, seed, tz, baseline, writeBaseline }) {
  // An unset shell variable: read as no baseline, it would leave the pixel comparison out of a pass
  if (baseline === '') throw new Error('--baseline is empty: give it a folder');
  if (writeBaseline === '') throw new Error('--write-baseline is empty: give it a folder');
  if (baseline && writeBaseline) throw new Error('--baseline and --write-baseline in one run: a baseline written in a run would be compared against itself; give --write-baseline on the first round and --baseline after');
  const m = resolve(mockup);
  const out = join(m, '.mockup-engine');
  const pins = Object.entries({ clock, seed, tz }).filter(([, v]) => v != null).flatMap(([k, v]) => [`--${k}`, v]);
  const step = (name, args, report = null) => ({ name, cmd: [process.execPath, script(name.split(' ')[0]), ...args], report });
  const steps = [
    step('check-config', [m]),
    step('inventory', [m]),
    step('quality-check', ['--mockup', m], join(out, 'quality/mockup/report.md')),
    step('spill-check', ['--mockup', m], join(out, 'spill.json')),
    step('spill-check --text 1.25', ['--mockup', m, '--text', '1.25'], join(out, 'spill-text-1.25.json')),
    ...(expansionCheck(m) ? [step('spill-check --locale pseudo', ['--mockup', m, '--locale', 'pseudo'], join(out, 'spill-locale-pseudo.json'))] : []),
    step('check-behaviours', ['--mockup', m, ...pins]),
  ];
  if (baseline) {
    const diffOut = join(out, 'check-mockup/visual-diff');
    steps.push(step('visual-diff', ['--mockup', m, '--baseline', baseline, '--out', diffOut, ...pins], join(diffOut, 'report.md')));
  } else if (writeBaseline) {
    const w = resolve(writeBaseline);
    steps.push(step('visual-diff', ['--mockup', m, '--write-baseline', w, ...pins], w));
  }
  return steps;
}

const running = new Map(); // each step's process, to the promise of its end
let stopping = false;
/** Passes a stop signal on to the steps running, starts no other, and resolves when they have ended. */
export async function stopPass(signal) {
  stopping = true;
  for (const child of running.keys()) child.kill(signal);
  await Promise.all(running.values());
}

/**
 * Runs at most `jobs` steps at once (lib/pool.mjs), going on after a failure. Each step's stdout
 * and stderr go to <logDir>/<n>-<name, spaces as dashes>.log, n counting from 1. Whatever is at a
 * path of that form is removed first, so no log is an earlier run's, then each log is created with
 * the `wx` flag, which fails rather than follow anything that appears there in between. Before any
 * step runs, rejects with `<path> is a symbolic link: no log is written through it` when logDir, or the folder holding it, is a symbolic link;
 * only those two are looked at, never their ancestors. Returns [{ name, code, signal, wrote, ms,
 * log }] in steps order, whatever finishes first; ms is the step's own time. A step a signal ended
 * has no code, null, and signal names it, null otherwise. wrote is true when the step's report is a
 * file it wrote in this run, false when it is an earlier run's, a folder or none. onDone, when given,
 * is called as each step ends with its result and how many have ended.
 */
export async function runPass(steps, { logDir, jobs = 3, onDone }) {
  for (const dir of [dirname(logDir), logDir]) {
    if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${dir} is a symbolic link: no log is written through it`);
  }
  mkdirSync(logDir, { recursive: true });
  for (const f of readdirSync(logDir)) if (/^\d+-.+\.log$/.test(f)) rmSync(join(logDir, f), { recursive: true, force: true });
  let ended = 0;
  const written = (report) => {
    const st = report ? statSync(report, { throwIfNoEntry: false }) : undefined;
    return st?.isFile() ? st.mtimeMs : null;
  };
  return inOrder(steps, jobs, async ({ name, cmd, report }, i) => {
    if (stopping) return new Promise(() => {}); // stopPass's caller is about to exit
    const log = join(logDir, `${i + 1}-${name.replaceAll(' ', '-')}.log`);
    const fd = openSync(log, 'wx');
    const before = written(report);
    const start = performance.now();
    const child = spawn(cmd[0], cmd.slice(1), { stdio: ['ignore', fd, fd] });
    const end = new Promise((done, fail) => child.on('error', fail).on('close', (...end) => done(end)));
    running.set(child, end);
    const [code, signal] = await end.finally(() => running.delete(child));
    const ms = Math.round(performance.now() - start);
    closeSync(fd);
    const after = written(report);
    const result = { name, code, signal, wrote: after !== null && after !== before, ms, log };
    onDone?.(result, ++ended);
    return result;
  });
}
