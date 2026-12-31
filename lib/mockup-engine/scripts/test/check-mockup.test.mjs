/**
 * check-mockup.test.mjs: check-mockup.mjs, the one command for the pre-client pass. Its summary has
 * a line per step naming the step's report, or its log when it has none, exited 2, was killed, or
 * failed without writing its report in this run, relative to the current folder, then the count of
 * checks ok; with no pseudo step, and with no baseline flag, the pseudo locale and visual-diff are
 * skipped lines; the exit code is 2 when a step could not run or was killed, else 1 when one
 * failed, else 0; with the engine's packages not installed it exits 2; both baseline flags exit 2 before anything runs, as do an empty one, a --mockup
 * that is not a folder and a .mockup-engine that is a symbolic link. --jobs N runs N steps at once.
 * The full pass is not run here: it needs a browser and
 * takes about a minute.
 * Run: node --test test/check-mockup.test.mjs   (from scripts/)
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { passSteps } from '../lib/check-pass.mjs';
import { exitFor, summarise, warnings } from '../check-mockup.mjs';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const CHECK = join(SCRIPTS, 'check-mockup.mjs');
// The current folder is a temp mockup whose config sets project.i18n.expansionCheck, so its pass
// has all eight steps and prints each report and log relative to the mockup, as a run from it does.
const START = process.cwd();
const HERE = realpathSync(mkdtempSync(join(tmpdir(), 'check-mockup-here-')));
writeFileSync(join(HERE, 'mockup.config.json'), JSON.stringify({ project: { i18n: { locales: ['en-GB'], defaultLocale: 'en-GB', expansionCheck: true } } }));
process.chdir(HERE);
after(() => { process.chdir(START); rmSync(HERE, { recursive: true, force: true }); });
const run = (args, cwd) => spawnSync(process.execPath, [CHECK, ...args], { cwd, encoding: 'utf8', timeout: 60000 });
/**
 * Stub runPass results for steps: the codes given (a signal's name for a step it ended), ms (default
 * 1000 each), wrote (that the step wrote its report in this run), each log where runPass writes it
 * under HERE.
 */
const results = (steps, codes, ms = [], wrote = true) => steps.map(({ name }, i) => ({
  name, code: typeof codes[i] === 'string' ? null : codes[i], signal: typeof codes[i] === 'string' ? codes[i] : null, wrote, ms: ms[i] ?? 1000, log: join(HERE, '.mockup-engine/check-mockup', `${i + 1}-${name.replaceAll(' ', '-')}.log`),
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

test('summarise: a step with a report that exits 2 names its log, not its report', () => {
  const lines = summarise(PASS, results(PASS, [0, 0, 2, 0, 0, 0, 0, 0], [0, 0, 5000]));
  assert.equal(lines[2], 'failed: quality-check: exit 2, 5.0s, log .mockup-engine/check-mockup/3-quality-check.log');
});

test('summarise: a step a signal ended is killed by it and names its log, and exitFor gives 2', () => {
  const r = results(PASS, [0, 0, 'SIGKILL', 0, 0, 0, 1, 0], [0, 0, 5000]);
  assert.equal(summarise(PASS, r)[2], 'failed: quality-check: killed by SIGKILL, 5.0s, log .mockup-engine/check-mockup/3-quality-check.log');
  assert.equal(exitFor(r), 2);
});

test('summarise: a step that exits 1 without writing its report in this run names its log, where the reason is', () => {
  const lines = summarise(PASS, results(PASS, [0, 0, 0, 0, 0, 0, 0, 1], [], false));
  assert.equal(lines[7], 'failed: visual-diff: exit 1, 1.0s, log .mockup-engine/check-mockup/8-visual-diff.log');
});

test('summarise: writing a baseline names its PNG folder when it is written, and the log when a capture failed', () => {
  const steps = passSteps({ mockup: HERE, writeBaseline: join(HERE, 'pngs') });
  assert.equal(summarise(steps, results(steps, [0, 0, 0, 0, 0, 0, 0, 0], [], false))[7], 'ok: visual-diff: 1.0s, report pngs');
  assert.equal(summarise(steps, results(steps, [0, 0, 0, 0, 0, 0, 0, 1], [], false))[7], 'failed: visual-diff: exit 1, 1.0s, log .mockup-engine/check-mockup/8-visual-diff.log');
});

test('summarise: a step that exits 1 and wrote its report names the report', () => {
  const lines = summarise(PASS, results(PASS, [0, 0, 1, 0, 0, 0, 0, 0], [0, 0, 5000]));
  assert.equal(lines[2], 'failed: quality-check: exit 1, 5.0s, report .mockup-engine/quality/mockup/report.md');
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

test('warnings: visual-diff\'s warnings from its log, which a passing pass would otherwise leave there unread', () => withTmp((tmp) => {
  const steps = passSteps({ mockup: tmp, baseline: '/b' });
  const done = results(steps, steps.map(() => 0));
  const diff = done.find((r) => r.name === 'visual-diff');
  diff.log = join(tmp, 'diff.log');
  writeFileSync(diff.log, 'baseline diff: 1 compared\nwarning: 1 baseline PNG matches no screen:\n  old--default--desktop\n-> report.md\n');
  assert.deepEqual(warnings(done), ['warning: visual-diff: 1 baseline PNG matches no screen:', '  old--default--desktop']);
  assert.deepEqual(warnings(done.filter((r) => r !== diff)), []);
}));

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

test('exitFor: a check that exits with any code but 0 and 1 could not run, as one a stop signal ended (143, 130), and gives 2', () => {
  for (const code of [143, 130, 129, 3]) assert.equal(exitFor([{ code: 0 }, { code: 1 }, { code }]), 2, `${code}`);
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

test('given a baseline and no expansionCheck, summarise prints the pseudo skipped line alone and checks: 7 of 7 ok, 1 skipped', () => withTmp((tmp) => {
  const steps = passSteps({ mockup: tmp, baseline: '/b' });
  assert.deepEqual(summarise(steps, results(steps, [0, 0, 0, 0, 0, 0, 0])).slice(-2), [
    'skipped: spill-check --locale pseudo: set project.i18n.expansionCheck to run it',
    'checks: 7 of 7 ok, 1 skipped',
  ]);
}));

test('check-mockup --mockup <empty folder> prints 6 failed lines, the pseudo skipped line, the visual-diff skipped line, then checks: 0 of 6 ok, 2 skipped', () => withTmp((tmp) => {
  const r = run(['--mockup', tmp], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const lines = r.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 9, r.stdout);
  for (const line of lines.slice(0, 6)) assert.match(line, /^failed: /, line);
  assert.deepEqual(lines.slice(6), [
    'skipped: spill-check --locale pseudo: set project.i18n.expansionCheck to run it',
    'skipped: visual-diff: give --write-baseline <dir> on the first round, --baseline <dir> after',
    'checks: 0 of 6 ok, 2 skipped',
  ]);
}));

test('check-mockup on an empty folder: every step exits 2, and its failed line names its log, not its report', () => withTmp((tmp) => {
  const r = run(['--mockup', tmp], tmp);
  const lines = r.stdout.trimEnd().split('\n');
  passSteps({ mockup: tmp }).forEach(({ name }, i) => {
    assert.ok(lines[i].startsWith(`failed: ${name}: exit 2, `), lines[i]);
    assert.ok(lines[i].endsWith(`, log .mockup-engine/check-mockup/${i + 1}-${name.replaceAll(' ', '-')}.log`), lines[i]);
  });
}));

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
  assert.equal(lines.at(-1), 'checks: 0 of 6 ok, 2 skipped');
}));

test('check-mockup says on stderr as each check ends, so a long pass shows where it is; stdout is the summary alone', () => withTmp((tmp) => {
  const r = run(['--mockup', tmp], tmp);
  const lines = r.stderr.trimEnd().split('\n');
  assert.equal(lines.length, 6, r.stderr);
  lines.forEach((line, i) => assert.match(line, new RegExp(`^${i + 1} of 6 ended: (check-config|inventory|quality-check|spill-check.*|check-behaviours): exit 2, \\d+\\.\\ds$`), line));
  assert.doesNotMatch(r.stdout, / ended: /);
}));

test('given both baseline flags, check-mockup exits 2 with passSteps\'s message before any check runs or the log folder exists', () => withTmp((tmp) => {
  const r = run(['--mockup', tmp, '--baseline', join(tmp, 'b'), '--write-baseline', join(tmp, 'w')], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /^check-mockup: --baseline and --write-baseline in one run: a baseline written in a run would be compared against itself; give --write-baseline on the first round and --baseline after$/m);
  assert.doesNotMatch(r.stderr, /crashed/, 'a refusal, not a crash');
  assert.equal(r.stdout, '');
  assert.equal(existsSync(join(tmp, '.mockup-engine')), false);
}));

for (const flag of ['--baseline', '--write-baseline']) {
  test(`check-mockup ${flag} "" exits 2 before any check runs, saying it is empty: it would skip the pixel comparison and could pass`, () => withTmp((tmp) => {
    const r = run(['--mockup', tmp, flag, ''], tmp);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.ok(r.stderr.startsWith(`check-mockup: ${flag} is empty: give it a folder\n`), r.stderr);
    assert.equal(r.stdout, '');
    assert.deepEqual(readdirSync(tmp), []);
  }));
}

test('check-mockup --mockup naming no folder, or a file, exits 2 saying so and creates nothing', () => withTmp((tmp) => {
  writeFileSync(join(tmp, 'file'), '');
  for (const name of ['mistyped', 'file']) {
    const r = run(['--mockup', join(tmp, name)], tmp);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.ok(r.stderr.startsWith(`check-mockup: --mockup ${join(tmp, name)} is not a folder\n`), r.stderr);
    assert.equal(r.stdout, '');
  }
  assert.deepEqual(readdirSync(tmp), ['file']);
}));

test('check-mockup with its packages not installed exits 2 saying so, for every check would fail on its imports, and runs none', () => withTmp((tmp) => {
  const scripts = join(tmp, 'scripts');
  const m = join(tmp, 'm');
  mkdirSync(m);
  for (const f of ['check-mockup.mjs', 'package.json', 'package-lock.json', 'lib']) cpSync(join(SCRIPTS, f), join(scripts, f), { recursive: true });
  const r = spawnSync(process.execPath, [join(scripts, 'check-mockup.mjs'), '--mockup', m], { cwd: tmp, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /^check-mockup: nothing is installed in .*toolchain\.mjs/);
  assert.equal(r.stdout, '');
  assert.deepEqual(readdirSync(m), []);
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

test('check-mockup --jobs 1 on an empty folder runs all six steps, each exiting 2, and prints checks: 0 of 6 ok, 2 skipped', () => withTmp((tmp) => {
  const r = run(['--mockup', tmp, '--jobs', '1'], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  const lines = r.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 9, r.stdout);
  passSteps({ mockup: tmp }).forEach(({ name }, i) => assert.match(lines[i], new RegExp(`^failed: ${name}: exit 2, `), lines[i]));
  assert.equal(lines.at(-1), 'checks: 0 of 6 ok, 2 skipped');
}));

// Loaded into every node process check-mockup starts (NODE_OPTIONS --import): a check marks its
// start in MARKS, waits until 4 checks are running, writes how many it saw, and goes on. The first
// to see 4, or to give up after a minute, releases the rest, which run with fewer beside them.
const HOLD = `
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
const dir = process.env.MARKS;
if (basename(process.argv[1] ?? '') !== 'check-mockup.mjs') {
  const at = (kind) => join(dir, process.pid + '.' + kind);
  const running = () => readdirSync(dir).filter((f) => f.endsWith('.start') && !existsSync(join(dir, f.replace('.start', '.done')))).length;
  writeFileSync(at('start'), '');
  process.on('exit', () => writeFileSync(at('done'), ''));
  const until = Date.now() + 60000;
  let n = running();
  for (; n < 4 && !existsSync(join(dir, 'release')) && Date.now() < until; n = running()) await new Promise((r) => setTimeout(r, 20));
  writeFileSync(join(dir, 'release'), '');
  writeFileSync(at('saw'), String(n));
}
`;

test('check-mockup --jobs 4 runs 4 checks at once, past the default of 3, and never 5', () => withTmp((tmp) => {
  const marks = join(tmp, 'marks');
  const m = join(tmp, 'm');
  mkdirSync(marks);
  mkdirSync(m);
  writeFileSync(join(tmp, 'hold.mjs'), HOLD);
  // An empty folder: once let go, every check exits 2 on the missing config
  const r = spawnSync(process.execPath, [CHECK, '--mockup', m, '--jobs', '4'], { cwd: tmp, encoding: 'utf8', timeout: 180000, env: { ...process.env, MARKS: marks, NODE_OPTIONS: `--import ${pathToFileURL(join(tmp, 'hold.mjs')).href}` } });
  assert.match(r.stdout, /^checks: 0 of 6 ok, 2 skipped$/m, r.stdout + r.stderr);
  const saw = readdirSync(marks).filter((f) => f.endsWith('.saw')).map((f) => Number(readFileSync(join(marks, f), 'utf8')));
  assert.equal(saw.length, 6);
  assert.equal(Math.max(...saw), 4, `running at once: ${saw}`);
}));

test('check-mockup exits 2 before any check runs when <mockup>/.mockup-engine is a symbolic link, printing the refusal naming it, no checks: line, and nothing where it points', () => withTmp((tmp) => {
  const m = join(tmp, 'm');
  const elsewhere = join(m, 'elsewhere');
  mkdirSync(elsewhere, { recursive: true });
  writeFileSync(join(m, 'mockup.config.json'), '{}');
  symlinkSync(elsewhere, join(m, '.mockup-engine'));
  const r = run(['--mockup', m], tmp);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.ok(r.stderr.split('\n').includes(`check-mockup: ${join(m, '.mockup-engine')} is a symbolic link: no log is written through it`), r.stderr);
  assert.doesNotMatch(r.stdout, /^checks: /m);
  assert.deepEqual(readdirSync(elsewhere), []);
}));
