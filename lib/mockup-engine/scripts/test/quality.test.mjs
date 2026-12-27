/**
 * quality.test.mjs: a covered target is skipped for the touch warning (gap 15; crowding itself is
 * axe's target-size) and a run of 0 cases fails (gap 19); targets under a fixed sheet or off screen
 * are skipped, --shard K/N and the
 * shard merge give the serial result, and warnings print summarised unless --warnings all.
 * --workers N (default 4) runs N screen-states at once with the serial run's output, --app one at a
 * time.
 * The 320px overflow pass resizes the mobile page it already loaded, with the same cases;
 * --reload-narrow loads it afresh at 320px instead. The page is resized with focus where it was
 * before the focus walk. An empty viewports list reads as none.
 * Runs quality-check.mjs on fixture pages in a real browser.
 * Run: node --test test/quality.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mergeQualityShards, planQualityShards } from '../lib/quality-merge.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../quality-check.mjs', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/quality/covered', import.meta.url));
const SHEET = fileURLToPath(new URL('./fixtures/quality-sheet', import.meta.url));

function run(args, timeout = 90000) {
  return new Promise((done) => {
    execFile(process.execPath, [SCRIPT, ...args], { timeout }, (err, stdout, stderr) => done({ code: err ? err.code : 0, stdout, stderr }));
  });
}

test('crowding fails as axe target-size, not an own target rule; a covered target is still counted as skipped (gap 15)', { timeout: 120000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    await run(['--mockup', FIXTURE, '--out', out]);
    const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
    const desktop = report.cases.find((c) => c.slug === 'covered--default--desktop');
    // Crowding is axe's target-size alone (test/quality-target.test.mjs): it judges every pair,
    // the covered A and B too, so the case fails once on it and has no own target failure.
    assert.deepEqual(desktop.failures.filter((f) => f.check === 'target'), []);
    assert.ok(desktop.failures.some((f) => f.check === 'axe' && f.detail.startsWith('target-size:')));
    // A sits under the popover: still skipped as covered for the touch warning
    assert.equal(desktop.targetSkipped.covered, 1);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('a --screen that matches nothing exits 2 (could not run) and says so (gap 19)', { timeout: 60000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    const r = await run(['--mockup', FIXTURE, '--out', out, '--screen', 'nosuchscreen']);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /--screen "nosuchscreen" matches no screen/);
    assert.match(r.stderr, /0 cases run/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('a config whose screens collide, or (with --app) a screen with no route, exits 2 before any capture, as visual-diff does', { timeout: 60000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify({ screens: [{ name: 'a', page: 'a.html', route: '/a' }, { name: 'a', page: 'b.html', route: '/b' }] }));
    const twice = await run(['--mockup', dir, '--out', join(dir, 'out')]);
    assert.equal(twice.code, 2, twice.stdout + twice.stderr);
    assert.match(twice.stderr, /cannot be run:\n {2}screens\[1\]: name a is also screens\[0\]'s/);
    writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify({ screens: [{ name: 'a', page: 'a.html' }] }));
    const noRoute = await run(['--mockup', dir, '--app', 'http://127.0.0.1:9', '--out', join(dir, 'out')]);
    assert.equal(noRoute.code, 2, noRoute.stdout + noRoute.stderr);
    assert.match(noRoute.stderr, /screens\[0\] a: no route, which app mode needs/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const targetFails = (c) => c.failures.filter((f) => f.check === 'target').map((f) => f.detail.match(/"(.+?)"/)[1]).sort();

test('targets under a fixed sheet (in view or below the fold) or off screen are skipped; an open pair below the fold still fails; sharded runs merge to the serial result; warnings summarised', { timeout: 300000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    const serial = await run(['--mockup', SHEET, '--out', join(out, 'serial'), '--warnings', 'all']);
    assert.equal(serial.code, 1);
    const report = JSON.parse(readFileSync(join(out, 'serial', 'report.json'), 'utf8'));
    const sheet = report.cases.find((c) => c.slug === 'sheet--default--desktop');
    // G and H sit under the sheet in view, I and J under it below the fold, K and L at
    // left:-9999px; M and N are open and crowded, which axe's target-size judges (no own rule)
    assert.deepEqual(targetFails(sheet), []);
    assert.ok(sheet.failures.some((f) => f.check === 'axe' && f.detail.startsWith('target-size:')));
    assert.equal(sheet.targetSkipped.covered, 4);
    assert.equal(sheet.targetSkipped.offscreen, 2);
    assert.ok(sheet.targetSkipped.examples.includes('offscreen: a "Away K"'));
    // failures print in full; with --warnings all every warning prints, and report.md lists them
    assert.match(serial.stdout, /fail axe: target-size: /);
    assert.equal((serial.stdout.match(/warning target: button "Pay"/g) || []).length, 6);
    assert.match(readFileSync(join(out, 'serial', 'report.md'), 'utf8'), /## Warnings\n\n- target: button "Pay"/);

    const shards = [];
    for (const k of [1, 2]) {
      const r = await run(['--mockup', SHEET, '--shard', `${k}/2`, '--out', join(out, `quality-${k}`)]);
      shards.push({ k, code: r.code, stdout: r.stdout, report: JSON.parse(readFileSync(join(out, `quality-${k}`, 'report.json'), 'utf8')) });
    }
    // screens split whole: each shard runs one screen's cases only, and carries the whole plan
    for (const s of shards) {
      assert.equal(new Set(s.report.cases.map((c) => c.slug.split('--')[0])).size, 1);
      assert.equal(s.report.shard.planned.length, 6);
      assert.equal(s.report.shard.k, s.k);
    }
    // default: a summary line per check, never each warning
    const withWarn = shards.find((s) => s.report.cases.some((c) => c.warnings.length));
    assert.match(withWarn.stdout, /warnings: target 8 in 2 case\(s\) \(2 distinct\)/);
    assert.doesNotMatch(withWarn.stdout, /warning target:/);
    assert.match(readFileSync(join(out, `quality-${withWarn.k}`, 'report.md'), 'utf8'), /### target: 8 \(2 distinct\)\n\n- 6x button "Pay"/);

    const m = mergeQualityShards(shards);
    assert.equal(m.summary, '6 of 6 planned cases measured, not measured: 0');
    assert.deepEqual(m.extra, []);
    assert.equal(m.exitCode, 1); // the sheet screen fails, as in the serial run
    assert.deepEqual(m.rows.map((r) => [r.slug, r.pass, r.failures.map((f) => f.detail)]), report.cases.map((r) => [r.slug, r.pass, r.failures.map((f) => f.detail)]));

    // negative: the shard owning the passing screen died before writing its report
    const passing = shards.find((s) => s.report.cases.every((c) => c.pass));
    const dead = mergeQualityShards(shards.map((s) => (s === passing ? { k: s.k, code: null, report: null } : s)));
    assert.equal(dead.summary, '2 of 6 planned cases measured, not measured: 4');
    assert.deepEqual(dead.extra, [`shard ${passing.k}: no report.json`]);
    assert.equal(dead.exitCode, 1);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('a bad --shard or --warnings value exits 2 before any browser starts', { timeout: 60000 }, async () => {
  const a = await run(['--mockup', SHEET, '--shard', '3/2']);
  assert.equal(a.code, 2);
  assert.match(a.stderr, /--shard must be K\/N/);
  const b = await run(['--mockup', SHEET, '--warnings', 'some']);
  assert.equal(b.code, 2);
  assert.match(b.stderr, /--warnings must be summary or all/);
});

test('a shard that owns no screen writes an empty report with the plan and exits 0', { timeout: 60000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    const r = await run(['--mockup', FIXTURE, '--shard', '2/2', '--out', out]);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /owns no screen/);
    const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
    assert.deepEqual(report.cases, []);
    assert.equal(report.shard.planned.length, 2);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('under a strict CSP the check adds no violation of its own; focus drawn on a sibling, in a layer of the control or a frame late counts, no change at all still fails', { timeout: 120000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    await run(['--mockup', fileURLToPath(new URL('./fixtures/quality/csp-focus', import.meta.url)), '--out', out]);
    const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
    const [c] = report.cases;
    const details = c.failures.map((f) => `${f.check}: ${f.detail}`);
    assert.ok(!details.some((d) => /CSP|console/i.test(d)), `no CSP failure expected, got ${details.join('; ')}`);
    const focus = c.failures.filter((f) => f.check === 'focus').map((f) => f.detail);
    assert.deepEqual(focus, ['no visible focus indicator on #bare']);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('--workers 1 and --workers 3 on quality-sheet (three screen-states) give the same stdout and the same cases', { timeout: 300000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    const seen = [];
    // one --out for both, so the summary line's path is the same
    for (const w of ['1', '3']) {
      const r = await run(['--mockup', SHEET, '--out', out, '--workers', w]);
      assert.equal(r.code, 1, `--workers ${w}: ${r.stdout}${r.stderr}`); // the sheet screen fails
      const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
      // each case's url carries the server's random port, so it is not compared
      seen.push({ stdout: r.stdout, cases: report.cases.map((c) => [c.slug, c.pass, c.failures.map((f) => f.check + ': ' + f.detail)]) });
    }
    assert.equal(seen[1].stdout, seen[0].stdout);
    assert.deepEqual(seen[1].cases, seen[0].cases);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('--workers N runs N screen-states at once on a mockup, 4 when it is not given; --app runs one at a time, since an app\'s backend can hold state', { timeout: 240000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-test-'));
  // Every page (the app's) and every script (the mockup's) is held 400ms, counting those in flight,
  // and until `want` have been in flight at once: a loaded machine opens two pages further apart
  // than any fixed hold. It gives up after 20s, inside the page load's own 30s, when they never
  // overlap.
  let inFlight = 0, peak = 0, want = 2;
  const server = createServer((q, res) => {
    if (q.url === '/favicon.ico') { res.writeHead(404).end(); return; }
    inFlight++;
    peak = Math.max(peak, inFlight);
    const t0 = Date.now();
    const answer = () => {
      if (peak < want && Date.now() - t0 < 20000) { setTimeout(answer, 20); return; }
      inFlight--;
      if (q.url.startsWith('/slow.js')) res.writeHead(200, { 'content-type': 'text/javascript' }).end('window.loaded = true;');
      else res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>app</title></head><body><main><h1>${q.url}</h1></main></body></html>`);
    };
    setTimeout(answer, 400);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    // five, one more than the default
    const names = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'];
    writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify({ viewports: [{ name: 'desktop', width: 800, height: 600 }], screens: names.map((n) => ({ name: n, page: `${n}.html`, route: `/${n}` })) }));
    for (const n of names) writeFileSync(join(dir, `${n}.html`), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${n}</title><script src="${base}/slow.js?p=${n}"></script></head><body><main><h1>${n}</h1></main></body></html>`);
    const mockup = await run(['--mockup', dir, '--workers', '2', '--out', join(dir, 'mockup-out')]);
    assert.equal(mockup.code, 0, mockup.stdout + mockup.stderr);
    assert.equal(peak, 2, 'two screen-states at once');
    peak = 0; want = 4;
    const unset = await run(['--mockup', dir, '--out', join(dir, 'unset-out')]);
    assert.equal(unset.code, 0, unset.stdout + unset.stderr);
    assert.equal(peak, 4, 'four screen-states at once with no --workers');
    peak = 0; want = 1;
    const app = await run(['--mockup', dir, '--app', base, '--out', join(dir, 'app-out')]);
    assert.equal(app.code, 0, app.stdout + app.stderr);
    assert.equal(peak, 1, 'one screen-state at a time');
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--workers with --app exits 2, as visual-diff refuses a flag its mode would ignore', { timeout: 60000 }, async () => {
  const r = await run(['--mockup', SHEET, '--app', 'http://127.0.0.1:9', '--workers', '2']);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /--workers applies to mockup runs, not --app/);
});

test('--workers 0 or --workers x exits 2 before any browser starts, with visual-diff\'s message', { timeout: 60000 }, async () => {
  for (const w of ['0', 'x']) {
    const r = await run(['--mockup', SHEET, '--workers', w]);
    assert.equal(r.code, 2, `--workers ${w}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, new RegExp(`--workers must be an integer >= 1, got ${w}\n`));
  }
});

// One run of the narrow fixture, read by the 320px tests below. Its stuck screen waits out a
// click's 30s timeout at each viewport, so the run gets a longer limit than run's default.
const NARROW_FIXTURE = fileURLToPath(new URL('./fixtures/quality/narrow', import.meta.url));
let narrowRun;
function narrowReport() {
  narrowRun ||= (async () => {
    const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
    try {
      const r = await run(['--mockup', NARROW_FIXTURE, '--out', out], 240000);
      assert.equal(r.code, 1, r.stdout + r.stderr);
      return JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  })();
  return narrowRun;
}
const caseOf = (report, slug) => report.cases.find((c) => c.slug === slug);
const consoleOf = (c) => c.failures.filter((f) => f.check === 'console').map((f) => f.detail);

test('narrow-320 measures the mobile page at 320px: a 360px element scrolls by 40px, a page with none passes, the case last with the mobile url', { timeout: 300000 }, async () => {
  const report = await narrowReport();
  const wide = report.cases.filter((c) => c.slug.startsWith('wide--'));
  assert.deepEqual(wide.map((c) => c.slug), ['wide--default--mobile', 'wide--default--desktop', 'wide--default--narrow-320']);
  assert.equal(wide[2].url, wide[0].url);
  assert.deepEqual(wide[2].failures.filter((f) => f.check === 'overflow'), [{ check: 'overflow', detail: 'scrolls horizontally by 40px at 320px' }]);
  const clean = caseOf(report, 'clean--default--narrow-320');
  assert.equal(clean.pass, true, JSON.stringify(clean.failures));
});

test('narrow-320 loads no page of its own: "loaded once" is on mobile and desktop, "resized to 320" on narrow-320 only', { timeout: 300000 }, async () => {
  const report = await narrowReport();
  assert.deepEqual(consoleOf(caseOf(report, 'wide--default--mobile')), ['console: loaded once']);
  assert.deepEqual(consoleOf(caseOf(report, 'wide--default--desktop')), ['console: loaded once']);
  assert.deepEqual(consoleOf(caseOf(report, 'wide--default--narrow-320')), ['console: resized to 320']);
});

test('a mobile page that did not load leaves narrow-320 not measured: both fail with load', { timeout: 300000 }, async () => {
  const report = await narrowReport();
  assert.deepEqual(caseOf(report, 'stuck--default--mobile').failures.map((f) => f.check), ['load']);
  assert.deepEqual(caseOf(report, 'stuck--default--narrow-320').failures, [{ check: 'load', detail: 'not measured: the mobile page did not load' }]);
});

test('"viewports": [] reads as no list: the default desktop viewport and narrow-320 are measured, with no TypeError', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    cpSync(NARROW_FIXTURE, dir, { recursive: true });
    const config = JSON.parse(readFileSync(join(dir, 'mockup.config.json'), 'utf8'));
    writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify({ ...config, viewports: [] }));
    // --screen wide: the stuck screen would only wait out its click's timeout
    const r = await run(['--mockup', dir, '--out', join(dir, 'out'), '--screen', 'wide']);
    assert.doesNotMatch(r.stderr, /TypeError/);
    const report = JSON.parse(readFileSync(join(dir, 'out', 'report.json'), 'utf8'));
    assert.deepEqual(report.cases.map((c) => c.slug), ['wide--default--desktop', 'wide--default--narrow-320']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('narrow-320 is measured with focus where the page had it, not where the focus walk left it: a hint shown on focus does not fail a page that traps Tab, and fails one that focuses its button at load', { timeout: 120000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    const r = await run(['--mockup', fileURLToPath(new URL('./fixtures/quality/focus-hint', import.meta.url)), '--out', out]);
    const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
    assert.deepEqual(report.cases.map((c) => [c.slug, c.failures.map((f) => `${f.check}: ${f.detail}`)]), [
      ['trap--default--mobile', []],
      ['trap--default--narrow-320', []],
      ['autofocus--default--mobile', []],
      ['autofocus--default--narrow-320', ['overflow: scrolls horizontally by 40px at 320px']],
    ], r.stdout + r.stderr);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('--reload-narrow loads narrow-320 afresh at 320px: a layout chosen by width at load passes the default run and fails this one', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-test-'));
  const fixture = fileURLToPath(new URL('./fixtures/quality/narrow-load', import.meta.url));
  const narrowOf = (out) => caseOf(JSON.parse(readFileSync(join(out, 'report.json'), 'utf8')), 'load--default--narrow-320');
  try {
    // the default run resizes the mobile page, which was never loaded at 320
    const resized = await run(['--mockup', fixture, '--out', join(dir, 'resized')]);
    assert.equal(resized.code, 0, resized.stdout + resized.stderr);
    assert.equal(narrowOf(join(dir, 'resized')).pass, true);
    const reloaded = await run(['--mockup', fixture, '--out', join(dir, 'reloaded'), '--reload-narrow']);
    assert.equal(reloaded.code, 1, reloaded.stdout + reloaded.stderr);
    assert.deepEqual(narrowOf(join(dir, 'reloaded')).failures, [{ check: 'overflow', detail: 'scrolls horizontally by 80px at 320px' }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the case count is unchanged: quality-sheet gives the 6 cases planQualityShards plans, in its order', { timeout: 120000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'quality-test-'));
  try {
    await run(['--mockup', SHEET, '--out', out]);
    const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
    const config = JSON.parse(readFileSync(join(SHEET, 'mockup.config.json'), 'utf8'));
    assert.equal(report.cases.length, 6);
    assert.deepEqual(report.cases.map((c) => c.slug), planQualityShards(config.screens, config.viewports, 1).planned.map((p) => p.slug));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
