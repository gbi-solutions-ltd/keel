/**
 * spill.test.mjs: spill-check.mjs on a fixture mockup (fixtures/spill) with known findings and known
 * non-findings, at one width. The fixture is copied to a temporary folder, since the tool writes into
 * the mockup it checks. A run loads each screen and state once and resizes it through the widths;
 * --reload-each-width loads it afresh at each width, and both write the same rows.
 * fixtures/spill-resize sets its layout by script, at load and on resize, so its rows match only
 * when the run waits for the resize listener after each resize; fixtures/spill-late sets it later
 * still, from a debounced listener, a transition or both.
 * Run: node --test test/spill.test.mjs   (from scripts/)
 * SPILL_CHECK=<path to another spill-check.mjs> runs the same test against that version.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPlant } from './bench-checks.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/spill', import.meta.url));
const BENCH = fileURLToPath(new URL('./fixtures/bench', import.meta.url));
const RESIZE = fileURLToPath(new URL('./fixtures/spill-resize', import.meta.url));
const LATE = fileURLToPath(new URL('./fixtures/spill-late', import.meta.url));
const TOOL = resolve(process.env.SPILL_CHECK || fileURLToPath(new URL('../spill-check.mjs', import.meta.url)));
const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', timeout: 120000 });

// element id: the kind it must be reported as
const FOUND = {
  'real-spill': 'spills', // a line wider than its box
  'carried': 'spills', // a spill past its card's edge: reported once, not again for the card
  'real-clip': 'clipped', // cut off with no ellipsis
  'bad-scroll': 'scrolls', // scrolls sideways, not a tab strip, region or configured selector
  'nest-inner': 'spills', // a spill inside a box ...
  'nest-outer': 'clipped', // ... whose own content runs further than the spill
  'mask-outer': 'spills', // a row past its box, holding an intended ellipsis label
  'locale-proof': 'spills', // exists only when the browser runs in the config's locale (fr-FR)
};
// none of these may be reported
const NOT_FOUND = [
  'spill-card', 'spill-only-card', // a card only carrying its child's spill up
  'ellipsis', 'mask-label', // text-overflow: ellipsis
  'marked-clip', // data-clip
  'tabs', 'region', 'config-scroll', // allowed to scroll: role="tablist", a labelled region, spill.scrollAllowed
  'popover', 'popover-button', 'popover-panel', 'fixed-wrap', 'fixed-bar', // positioned descendants
  'chip', 'who', 'who-role', 'who-role-2', // visually hidden by computed style, no class
];

let dir;
let result;
let rows;
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'spill-fixture-'));
  cpSync(FIXTURE, dir, { recursive: true });
  result = run('--mockup', dir, '--widths', '600');
  rows = JSON.parse(readFileSync(join(dir, '.mockup-engine', 'spill.json'), 'utf8'));
});
after(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

const idOf = (row) => (row.el.match(/#([\w-]+)/) || [])[1] || row.el;

test('exits 1 with a summary line when it finds something', () => {
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /\n1 cases, \d+ spills, \d+ distinct\n1 page loads\s*$/);
  assert.ok(!rows.some((r) => r.el === 'LOAD'), JSON.stringify(rows.filter((r) => r.el === 'LOAD')));
});

test('reports each known overflow, with its kind', () => {
  const got = Object.fromEntries(rows.map((r) => [idOf(r), r.kind]));
  for (const [id, kind] of Object.entries(FOUND)) assert.equal(got[id], kind, `${id}: ${JSON.stringify(rows)}`);
});

test('reports nothing else (intended truncation, allowed scrolling, popovers, hidden boxes)', () => {
  const ids = rows.map(idOf);
  for (const id of NOT_FOUND) assert.ok(!ids.includes(id), `${id} reported: ${JSON.stringify(rows.filter((r) => idOf(r) === id))}`);
  assert.deepEqual([...ids].sort(), Object.keys(FOUND).sort());
});

test('attributes a finding to a card from spill.cards', () => {
  const row = rows.find((r) => idOf(r) === 'real-spill');
  assert.equal(row?.card, 'section#spill-card.tile');
});

test('a --screen that matches nothing exits 2 (could not run) and says so', () => {
  const r = run('--mockup', dir, '--widths', '600', '--screen', 'no-such-screen');
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /no-such-screen.*matches no screen/);
});

test('a mockup it cannot read exits 2 (could not run) and says so', () => {
  const r = run('--mockup', join(dir, 'missing'), '--widths', '600');
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /mockup\.config\.json/);
});

test('pages load over HTTP from a local server, not file:// (fetch works as in a browser)', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-served-'));
  try {
    mkdirSync(join(d, 'pages'));
    mkdirSync(join(d, 'data'));
    writeFileSync(join(d, 'data', 'row.json'), JSON.stringify({ text: 'x'.repeat(400) }));
    // the spilling row exists only when the page is served: under file:// the fetch fails
    writeFileSync(join(d, 'pages', 'p.html'), '<!doctype html><html lang="en"><body><div id="box" style="width:100px;white-space:nowrap"></div><script>fetch("../data/row.json").then((r) => r.json()).then((j) => { document.getElementById("box").textContent = location.protocol + j.text; });</script></body></html>');
    writeFileSync(join(d, 'mockup.config.json'), JSON.stringify({ name: 'served', screens: [{ name: 'p', page: 'pages/p.html', route: '/p' }] }));
    const r = run('--mockup', d, '--widths', '600', '--out', join(d, 'out'));
    const found = JSON.parse(readFileSync(join(d, 'out', 'spill.json'), 'utf8'));
    assert.equal(r.status, 1, r.stderr);
    assert.ok(found.some((f) => f.el.includes('#box') && /^http:/.test(f.text)), JSON.stringify(found));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('under another --locale a screen with steps is left out and listed; the run writes its own file', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-locale-'));
  try {
    cpSync(FIXTURE, d, { recursive: true });
    const cfgFile = join(d, 'mockup.config.json');
    const cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
    cfg.screens.push({ name: 'stepped', page: 'pages/cases.html', route: '/cases', steps: [{ click: { role: 'button', name: 'Nothing here' } }] });
    writeFileSync(cfgFile, JSON.stringify(cfg));
    const r = run('--mockup', d, '--widths', '600', '--locale', 'pseudo');
    assert.match(r.stdout, /--locale pseudo: 1 screens with steps left out .*: stepped/);
    assert.match(r.stdout, /^1 cases, /m);
    assert.ok(existsSync(join(d, '.mockup-engine', 'spill-locale-pseudo.json')));
    assert.ok(!existsSync(join(d, '.mockup-engine', 'spill.json')), 'the plain run\'s file is not written by a locale run');
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

// fixtures/spill at three widths, loaded once and resized (the default) and loaded afresh per width
let loads;
let once;
let each;
before(() => {
  loads = mkdtempSync(join(tmpdir(), 'spill-loads-'));
  once = run('--mockup', FIXTURE, '--widths', '390,600,1024', '--out', join(loads, 'once'));
  each = run('--mockup', FIXTURE, '--widths', '390,600,1024', '--reload-each-width', '--out', join(loads, 'each'));
});
after(() => { if (loads) rmSync(loads, { recursive: true, force: true }); });

const rowsIn = (out) => JSON.parse(readFileSync(join(out, 'spill.json'), 'utf8'));
// the rows as compared: file order is completion order, so sorted
const compared = (rows) => rows.map((r) => JSON.stringify([r.slug, r.width, r.el, r.kind, r.text, r.over])).sort();

test('a line after the summary names the page loads: one per screen and state, one per width with --reload-each-width', () => {
  assert.match(once.stdout, /^3 cases, \d+ spills, \d+ distinct\n1 page loads$/m, once.stdout + once.stderr);
  assert.match(each.stdout, /^3 cases, \d+ spills, \d+ distinct\n3 page loads$/m, each.stdout + each.stderr);
});

test('loaded once and resized, a run writes the rows a fresh load at each width writes (fixtures/spill)', () => {
  assert.equal(once.status, 1, once.stderr);
  assert.equal(each.status, 1, each.stderr);
  const rows = rowsIn(join(loads, 'once'));
  assert.ok(rows.length && !rows.some((r) => r.el === 'LOAD'), JSON.stringify(rows));
  assert.deepEqual(compared(rows), compared(rowsIn(join(loads, 'each'))));
});

test('loaded once and resized, a run writes the rows a fresh load at each width writes (fixtures/bench with the spill plant)', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-bench-'));
  try {
    const m = join(d, 'm');
    cpSync(BENCH, m, { recursive: true });
    applyPlant(m, 'spill');
    const a = run('--mockup', m, '--widths', '320,768,1440', '--out', join(d, 'once'));
    const b = run('--mockup', m, '--widths', '320,768,1440', '--reload-each-width', '--out', join(d, 'each'));
    assert.equal(a.status, 1, a.stdout + a.stderr);
    assert.equal(b.status, 1, b.stdout + b.stderr);
    const rows = rowsIn(join(d, 'once'));
    assert.ok(!rows.some((r) => r.el === 'LOAD'), JSON.stringify(rows.filter((r) => r.el === 'LOAD')));
    assert.deepEqual(compared(rows), compared(rowsIn(join(d, 'each'))));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('loaded once and resized, a run writes the rows a fresh load at each width writes (fixtures/spill-resize, a layout set on resize)', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-resize-'));
  try {
    // spills below 600px, fits from 600px up: every resize changes the layout
    const widths = '390,1024,320,1440';
    const a = run('--mockup', RESIZE, '--widths', widths, '--out', join(d, 'once'));
    const b = run('--mockup', RESIZE, '--widths', widths, '--reload-each-width', '--out', join(d, 'each'));
    assert.equal(a.status, 1, a.stdout + a.stderr);
    assert.equal(b.status, 1, b.stdout + b.stderr);
    const each = rowsIn(join(d, 'each'));
    assert.deepEqual(each.map((r) => `${r.width} ${idOf(r)}`).sort(), ['320 frame', '390 frame'], JSON.stringify(each));
    assert.deepEqual(compared(rowsIn(join(d, 'once'))), compared(each));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('loaded once and resized, a run writes the rows a fresh load at each width writes (fixtures/spill-late: a debounced listener, a transition, both)', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-late-'));
  try {
    // each resize changes the layout, so a page read early gives the width before's rows:
    // a spill missed at 390 and 320, one that is not there at 1440
    const widths = '1024,390,1440,320';
    const a = run('--mockup', LATE, '--widths', widths, '--out', join(d, 'once'));
    const b = run('--mockup', LATE, '--widths', widths, '--reload-each-width', '--out', join(d, 'each'));
    assert.equal(a.status, 1, a.stdout + a.stderr);
    assert.equal(b.status, 1, b.stdout + b.stderr);
    const each = rowsIn(join(d, 'each'));
    assert.deepEqual(each.map((r) => `${r.slug} ${idOf(r)}`).sort(), ['both', 'debounced', 'eased'].flatMap((n) => [`${n}--default--320 frame`, `${n}--default--390 frame`]), JSON.stringify(each));
    assert.deepEqual(compared(rowsIn(join(d, 'once'))), compared(each));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

/** Runs the tool on a mockup of one screen per page body given ({ name: body }), at widths. */
const runPages = (bodies, widths, fn) => {
  const d = mkdtempSync(join(tmpdir(), 'spill-pages-'));
  try {
    mkdirSync(join(d, 'pages'));
    for (const [name, body] of Object.entries(bodies)) writeFileSync(join(d, 'pages', `${name}.html`), `<!doctype html><html lang="en"><body>${body}</body></html>`);
    writeFileSync(join(d, 'mockup.config.json'), JSON.stringify({ name: 'pages', screens: Object.keys(bodies).map((name) => ({ name, page: `pages/${name}.html`, route: `/${name}` })) }));
    fn((...args) => run('--mockup', d, '--widths', widths, '--out', join(d, 'out'), ...args), () => rowsIn(join(d, 'out')));
  } finally { rmSync(d, { recursive: true, force: true }); }
};

test('a longer timer and an animation that never ends, is paused or follows the scroll are not waited for: the page counts as still', () => {
  // waited for, any of these would keep the page moving until the wait gives up, and be named
  const css = '@keyframes spin { to { rotate: 1turn; } } i { display: block; width: 9px; height: 9px; animation: spin 1s linear; } body { height: 3000px; }';
  runPages({
    timer: '<script>addEventListener("resize", () => setTimeout(() => {}, 60000));</script>',
    endless: `<style>${css}</style><i style="animation-iteration-count: infinite"></i>`,
    paused: `<style>${css}</style><i style="animation-play-state: paused"></i>`,
    scrolled: `<style>${css}</style><i style="animation-timeline: scroll()"></i>`,
  }, '320,600', (go) => {
    const r = go();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^8 cases, 0 spills, 0 distinct\n4 page loads$/m);
    assert.doesNotMatch(r.stdout, /kept moving/);
  });
});

test('a page that never goes still is waited for once, not at every width, and named', () => {
  // The box always spills, and its text counts the resizes that came while a timer of just under the
  // longest wait, set at the resize before, was still to fire: none when every width waits its full time
  const count = `<div id="box" style="width:1px;white-space:nowrap">early 0</div><script>
    let early = 0, due;
    addEventListener('resize', () => {
      if (due) document.getElementById('box').textContent = 'early ' + (++early);
      clearTimeout(due);
      due = setTimeout(() => { due = 0; }, 1900);
    });
  </script>`;
  runPages({
    chained: `${count}<script>(function again() { setTimeout(again, 250); })();</script>`,
    long: `${count}<style>@keyframes slide { to { translate: 9px; } } i { display: block; width: 9px; height: 9px; animation: slide 600s linear; }</style><i></i>`,
    quiet: '<p>Still</p>',
  }, '320,390,600,768,1024', (go, rows) => {
    const r = go();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /^kept moving past 2s, so measured while moving: chained--default, long--default \(run them again with --reload-each-width\)$/m);
    for (const name of ['chained', 'long']) {
      const text = rows().find((x) => x.slug === `${name}--default--1024`)?.text;
      assert.ok(Number(text?.match(/^early (\d+)$/)?.[1]) > 0, `${name}: resizes that did not wait: ${text}`);
    }
    const each = go('--reload-each-width');
    assert.match(each.stdout, /^kept moving past 2s, so measured while moving: chained--default, long--default$/m);
  });
});

test('on a page that never goes still, a debounced layout is still waited for at every width', () => {
  // The box is wide only once its debounce has fired, and narrow again from the next resize
  runPages({
    polls: `<div id="box" style="width:1px;white-space:nowrap"></div><script>
      let due;
      addEventListener('resize', () => {
        document.getElementById('box').textContent = '';
        clearTimeout(due);
        due = setTimeout(() => { document.getElementById('box').textContent = 'too wide'; }, 400);
      });
      (function again() { setTimeout(again, 250); })();
    </script>`,
  }, '320,390,600,768', (go, rows) => {
    const r = go();
    assert.deepEqual(rows().map((x) => x.width), [390, 600, 768], r.stdout + r.stderr);
  });
});

test('a menu that a step opens and the page closes on resize is measured at every width, that screen loaded afresh; one that stays open is loaded once', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-menu-'));
  try {
    mkdirSync(join(d, 'pages'));
    // fits below 700px, spills above; menu.html closes it on any resize
    for (const name of ['menu', 'stays']) writeFileSync(join(d, 'pages', `${name}.html`), `<!doctype html><html lang="en"><head><style>#menu { width: 200px; white-space: nowrap; } @media (min-width: 700px) { #menu { width: 60px; } }</style></head><body><button>Open</button><div id="menu" hidden>Delete this invoice now</div>
      <script>const m = document.getElementById('menu'); document.querySelector('button').onclick = () => { m.hidden = false; }; ${name === 'menu' ? "addEventListener('resize', () => { m.hidden = true; });" : ''}</script></body></html>`);
    writeFileSync(join(d, 'mockup.config.json'), JSON.stringify({ name: 'menu', screens: ['menu', 'stays'].map((name) => ({ name, page: `pages/${name}.html`, route: `/${name}`, steps: [{ click: { role: 'button', name: 'Open' } }] })) }));
    const r = run('--mockup', d, '--widths', '320,768,1024', '--out', join(d, 'out'));
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(rowsIn(join(d, 'out')).map((x) => x.slug).sort(), ['menu--default--1024', 'menu--default--768', 'stays--default--1024', 'stays--default--768']);
    assert.match(r.stdout, /^6 cases, 4 spills, 1 distinct\n5 page loads$/m);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('the page loads line counts the pages the browser loaded: a step that opens another page is one more', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-step-loads-'));
  try {
    mkdirSync(join(d, 'pages'));
    const page = (body) => `<!doctype html><html lang="en"><body>${body}</body></html>`;
    writeFileSync(join(d, 'pages', 'p.html'), page('<a href="q.html">Next</a>'));
    writeFileSync(join(d, 'pages', 'q.html'), page('<p>Second</p>'));
    writeFileSync(join(d, 'mockup.config.json'), JSON.stringify({ name: 'step loads', screens: [{ name: 'p', page: 'pages/p.html', route: '/p', steps: [{ click: { role: 'link', name: 'Next' } }] }] }));
    const r = run('--mockup', d, '--widths', '390,600', '--out', join(d, 'out'));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^2 cases, 0 spills, 0 distinct\n2 page loads$/m);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('a step that fails records one LOAD row per width, and the run goes on', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-step-fails-'));
  try {
    cpSync(FIXTURE, d, { recursive: true });
    const cfgFile = join(d, 'mockup.config.json');
    const cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
    cfg.screens.push({ name: 'absent', page: 'pages/cases.html', route: '/cases', steps: [{ click: { role: 'button', name: 'Absent' } }] });
    writeFileSync(cfgFile, JSON.stringify(cfg));
    const r = run('--mockup', d, '--widths', '390,600', '--out', join(d, 'out'));
    assert.equal(r.status, 1, r.stderr);
    const rows = rowsIn(join(d, 'out'));
    const load = rows.filter((x) => x.el === 'LOAD');
    assert.deepEqual(load.map((x) => [x.slug, x.width]).sort(), [['absent--default--390', 390], ['absent--default--600', 600]], JSON.stringify(load));
    assert.ok(rows.some((x) => x.slug === 'cases--default--390') && rows.some((x) => x.slug === 'cases--default--600'), JSON.stringify(rows));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('a page that is not there is a LOAD row, not a screen with no spill', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-no-page-'));
  try {
    cpSync(FIXTURE, d, { recursive: true });
    const cfgFile = join(d, 'mockup.config.json');
    writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(readFileSync(cfgFile, 'utf8')), screens: [{ name: 'gone', page: 'pages/gone.html', route: '/gone' }] }));
    const r = run('--mockup', d, '--widths', '390', '--out', join(d, 'out'));
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(rowsIn(join(d, 'out')).map((x) => [x.el, x.text]), [['LOAD', 'pages/gone.html: HTTP 404, the page does not load']]);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('a scan that throws records one LOAD row for that width, holding the first line, and the job goes on to the next width', () => {
  const d = mkdtempSync(join(tmpdir(), 'spill-scan-throws-'));
  try {
    mkdirSync(join(d, 'pages'));
    // the scan's querySelectorAll('body *') throws while the window is 390px wide
    const refuse = 'const all = Document.prototype.querySelectorAll; Document.prototype.querySelectorAll = function (s) { if (s === "body *" && innerWidth === 390) throw new Error("no scan at 390\\nsecond line"); return all.call(this, s); };';
    writeFileSync(join(d, 'pages', 'p.html'), `<!doctype html><html lang="en"><body><div id="box" style="width:100px;white-space:nowrap">${'x'.repeat(100)}</div><script>${refuse}</script></body></html>`);
    writeFileSync(join(d, 'mockup.config.json'), JSON.stringify({ name: 'scan throws', screens: [{ name: 'p', page: 'pages/p.html', route: '/p' }] }));
    const r = run('--mockup', d, '--widths', '390,600', '--out', join(d, 'out'));
    assert.equal(r.status, 1, r.stderr);
    const rows = rowsIn(join(d, 'out'));
    const at390 = rows.filter((x) => x.width === 390);
    assert.equal(at390.length, 1, JSON.stringify(rows));
    assert.equal(at390[0].el, 'LOAD');
    assert.match(at390[0].text, /no scan at 390$/);
    assert.ok(rows.some((x) => x.width === 600 && x.el.includes('#box')), JSON.stringify(rows));
  } finally { rmSync(d, { recursive: true, force: true }); }
});
