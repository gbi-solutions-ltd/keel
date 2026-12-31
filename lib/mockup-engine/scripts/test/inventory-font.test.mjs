/**
 * inventory-font.test.mjs: with a project.direction, inventory fails a --font-* token holding a
 * family list whose first family is neither generic nor loaded by an @font-face in
 * assets/tokens.css with its url() file in the mockup (font-not-loaded), a direction colour missing
 * from tokens.css (direction-colour), and a direction type family that is no --font-* token's first
 * family (direction-font). A token whose first part is a function (var(), clamp()), a number (650,
 * 0.875rem, .75rem, -0.01em) or a keyword of a CSS Fonts Level 4 property or of font smoothing
 * (bold, italic, auto, antialiased) holds no family list and is not checked; -apple-system is a
 * family, not a number. Without a direction these rules do not run. A copy of the starter passes
 * font-not-loaded, and each rule can be accepted through docs/inventory-accepted.json. Needs a
 * launchable browser.
 * Run: node --test test/inventory-font.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../inventory.mjs', import.meta.url));
const CLEAN = fileURLToPath(new URL('./fixtures/inventory/clean', import.meta.url));
const STARTER = fileURLToPath(new URL('../../templates/mockup-starter', import.meta.url));

const direction = (over = {}) => ({
  brand: 'open', recipe: 'ledger', declined: ['workbench'],
  colours: { primary: '#750F27' }, type: {}, layoutType: 'top-bar',
  construction: { regions: 'Hairline rules.', figures: 'Inline numerals.', tables: 'Ruled rows.', pageHeader: 'A breadcrumb strip.', navigation: 'Top tabs.' },
  keyScreens: ['home'],
  ...over,
});

/** Inventory of a copy of `from`, with tokens.css, other files and project.direction written when given. */
function inventoryWith({ from = CLEAN, tokens, files = {}, direction: d }) {
  const dir = mkdtempSync(join(tmpdir(), 'inventory-font-'));
  try {
    const mockup = join(dir, 'mockup');
    cpSync(from, mockup, { recursive: true });
    const all = tokens === undefined ? files : { 'assets/tokens.css': tokens, ...files };
    for (const [name, text] of Object.entries(all)) {
      mkdirSync(dirname(join(mockup, name)), { recursive: true });
      writeFileSync(join(mockup, name), text);
    }
    if (d) {
      const cfgFile = join(mockup, 'mockup.config.json');
      const cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
      cfg.project = { ...cfg.project, direction: d };
      writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
    }
    const out = join(dir, 'out');
    const r = spawnSync(process.execPath, [SCRIPT, '--mockup', mockup, '--out', out], { encoding: 'utf8', timeout: 90000 });
    const inv = existsSync(join(out, 'inventory.json')) ? JSON.parse(readFileSync(join(out, 'inventory.json'), 'utf8')) : null;
    return { status: r.status, inv };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const hits = ({ inv }, rule) => {
  assert.ok(inv, 'inventory wrote no report');
  return inv.lint.filter((l) => l.rule === rule);
};
const INTER = ':root {\n  --color-primary: #750f27;\n  --font-sans: "Inter", system-ui, sans-serif;\n}\n';
const INTER_FACE = `@font-face { font-family: "Inter"; src: url(fonts/inter.woff2) }\n${INTER}`;

test('font-not-loaded: with a direction, a first family no @font-face loads is flagged, naming the token, the family and assets/tokens.css', () => {
  const run = inventoryWith({ tokens: INTER, direction: direction() });
  const hit = hits(run, 'font-not-loaded');
  assert.equal(hit.length, 1, `no font-not-loaded lint is reported: ${JSON.stringify(run.inv.lint)}`);
  assert.match(hit[0].detail, /--font-sans/);
  assert.match(hit[0].detail, /Inter/);
  assert.match(hit[0].detail, /assets\/tokens\.css/);
  assert.equal(run.status, 1, 'the lint fails the run');
});

test('font-not-loaded: the same tokens with no project.direction give no lint', () => {
  const run = inventoryWith({ tokens: INTER });
  assert.deepEqual(hits(run, 'font-not-loaded'), []);
  assert.equal(run.status, 0, JSON.stringify(run.inv.lint));
});

test('font-not-loaded: a generic first family passes, and the fallback families after it are not checked', () => {
  const tokens = ':root {\n  --font-sans: system-ui, "Inter", sans-serif;\n  --font-mono: ui-monospace, "SF Mono", monospace;\n}\n';
  assert.deepEqual(hits(inventoryWith({ tokens, direction: direction() }), 'font-not-loaded'), []);
});

test('font-not-loaded: an @font-face in tokens.css whose url() file is in the mockup loads the family', () => {
  const run = inventoryWith({ tokens: INTER_FACE, files: { 'assets/fonts/inter.woff2': 'font' }, direction: direction() });
  assert.deepEqual(hits(run, 'font-not-loaded'), []);
});

test('font-not-loaded: an @font-face that holds the font as data: loads the family', () => {
  const tokens = INTER_FACE.replace('fonts/inter.woff2', '"data:font/woff2;base64,d09GMgABAAAA"');
  assert.deepEqual(hits(inventoryWith({ tokens, direction: direction() }), 'font-not-loaded'), []);
});

test('font-not-loaded: an @font-face whose url() file is absent does not load the family', () => {
  const hit = hits(inventoryWith({ tokens: INTER_FACE, direction: direction() }), 'font-not-loaded');
  assert.equal(hit.length, 1, JSON.stringify(hit));
  assert.match(hit[0].detail, /Inter/);
});

// Thirteen --font-* tokens holding no family list and two holding one, run once beside --font-sans
const NOT_FAMILY_LISTS = [
  ['a function call', '--font-body', 'var(--font-sans)'],
  ['a number', '--font-weight-semibold', '650'],
  ['a number with a unit', '--font-size-sm', '0.875rem'],
  ['a number starting at its dot', '--font-size-xs', '.75rem'],
  ['a font-weight keyword', '--font-weight-bold', 'bold'],
  ['a font-style keyword', '--font-style-emphasis', 'italic'],
  ['a signed number', '--font-tracking', '-0.01em'],
  ['a function call holding commas', '--font-size-fluid', 'clamp(1rem, 2vw, 1.25rem)'],
  ['a font-kerning keyword', '--font-kerning', 'auto'],
  ['a font smoothing keyword', '--font-smoothing', 'antialiased'],
  ['a font-variant-ligatures keyword', '--font-variant-ligatures', 'no-common-ligatures'],
  ['a font-palette keyword', '--font-palette', 'dark'],
  ['several keywords', '--font-synthesis', 'weight style'],
];
const ALL_TOKENS = `:root {\n  --color-primary: #750f27;\n  --font-sans: system-ui, sans-serif;\n${NOT_FAMILY_LISTS.map(([, name, value]) => `  ${name}: ${value};\n`).join('')}  --font-display: "Fraunces", serif;\n  --font-system: -apple-system, sans-serif;\n}\n`;
let allTokens;
const allTokensRun = () => (allTokens ??= inventoryWith({ tokens: ALL_TOKENS, direction: direction() }));
const naming = (token) => (l) => new RegExp(`${token}(?![\\w-])`).test(l.detail);

for (const [kind, name, value] of NOT_FAMILY_LISTS) {
  test(`font-not-loaded: a --font-* token whose first part is ${kind} holds no family list and is not checked: ${name}: ${value} gives no lint`, () => {
    const { inv } = allTokensRun();
    assert.ok(inv, 'inventory wrote no report');
    assert.deepEqual(inv.lint.filter(naming(name)), []);
  });
}

test('font-not-loaded: a family list is still checked: --font-display: "Fraunces", serif gives one lint naming the token and Fraunces', () => {
  const hit = hits(allTokensRun(), 'font-not-loaded').filter(naming('--font-display'));
  assert.equal(hit.length, 1, JSON.stringify(hit));
  assert.match(hit[0].detail, /Fraunces/);
});

test('font-not-loaded: a first family starting with a hyphen is no number and is still checked: --font-system: -apple-system, sans-serif gives one lint naming -apple-system', () => {
  const hit = hits(allTokensRun(), 'font-not-loaded').filter(naming('--font-system'));
  assert.equal(hit.length, 1, JSON.stringify(hit));
  assert.match(hit[0].detail, /-apple-system/);
});

test('font-not-loaded: the fifteen beside --font-sans: system-ui, sans-serif give exactly two hits, on --font-display and --font-system', () => {
  const hit = hits(allTokensRun(), 'font-not-loaded');
  assert.deepEqual(hit.map((l) => l.detail.split(' ')[0]).sort(), ['--font-display', '--font-system'], JSON.stringify(hit));
});

test('direction-colour: a direction colour missing from tokens.css is flagged, naming the colour and its value', () => {
  const hit = hits(inventoryWith({ tokens: ':root {\n  --color-primary: #0f6b5c;\n}\n', direction: direction() }), 'direction-colour');
  assert.equal(hit.length, 1, JSON.stringify(hit));
  assert.match(hit[0].detail, /primary/);
  assert.match(hit[0].detail, /#750F27/);
});

test('direction-colour: a direction colour is found in tokens.css whatever its case', () => {
  assert.deepEqual(hits(inventoryWith({ tokens: ':root {\n  --color-primary: #750f27;\n}\n', direction: direction() }), 'direction-colour'), []);
});

test('direction-colour: with no project.direction the rule does nothing', () => {
  assert.deepEqual(hits(inventoryWith({ tokens: ':root {\n  --color-primary: #0f6b5c;\n}\n' }), 'direction-colour'), []);
});

test('the starter: --font-sans names a generic family first, so a copy with a direction has no font-not-loaded lint', () => {
  const run = inventoryWith({ from: STARTER, direction: direction({ colours: { primary: '#0F6B5C' }, keyScreens: ['invoices'] }) });
  assert.deepEqual(hits(run, 'font-not-loaded'), []);
  assert.equal(run.inv.tokens['--font-sans'], 'system-ui, -apple-system, "Segoe UI", sans-serif');
});

test('direction-font: a direction type family that is no --font-* token\'s first family is flagged, naming the role and the family', () => {
  const run = inventoryWith({ tokens: ':root {\n  --font-sans: system-ui, sans-serif;\n}\n', direction: direction({ type: { display: 'Fraunces' } }) });
  const hit = hits(run, 'direction-font');
  assert.equal(hit.length, 1, JSON.stringify(run.inv.lint));
  assert.match(hit[0].detail, /display/);
  assert.match(hit[0].detail, /Fraunces/);
});

test('direction-font: a type family that is a token\'s first family, or generic, passes', () => {
  const tokens = '@font-face { font-family: "Fraunces"; src: url(fonts/fraunces.woff2) }\n:root {\n  --font-display: "Fraunces", serif;\n  --font-sans: system-ui, sans-serif;\n}\n';
  const run = inventoryWith({ tokens, files: { 'assets/fonts/fraunces.woff2': 'font' }, direction: direction({ type: { display: 'Fraunces', body: 'serif' } }) });
  assert.deepEqual(hits(run, 'direction-font'), []);
});

test('accepted: font-not-loaded, direction-colour and direction-font can each be accepted through docs/inventory-accepted.json', () => {
  const accepted = { accepted: [
    { rule: 'font-not-loaded', where: 'assets/tokens.css', detail: 'Inter', reason: 'the font files arrive with the brand pack' },
    { rule: 'direction-colour', where: 'assets/tokens.css', detail: 'primary', reason: 'the primary is settled at the next review' },
    { rule: 'direction-font', where: 'assets/tokens.css', detail: 'display', reason: 'the display face is licensed next week' },
  ] };
  const run = inventoryWith({
    tokens: ':root {\n  --font-sans: "Inter", system-ui, sans-serif;\n}\n',
    files: { 'docs/inventory-accepted.json': JSON.stringify(accepted) },
    direction: direction({ type: { display: 'Fraunces' } }),
  });
  assert.ok(run.inv, 'inventory wrote no report');
  assert.deepEqual(run.inv.accepted.map((a) => a.rule).sort(), ['direction-colour', 'direction-font', 'font-not-loaded']);
  assert.deepEqual(run.inv.lint, []);
  assert.deepEqual(run.inv.acceptedStale, []);
  assert.equal(run.status, 0);
});
