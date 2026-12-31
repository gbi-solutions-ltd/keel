/**
 * inventory.test.mjs: tour anchors are judged over every config screen (gap 11), a page is
 * described per role (gap 14), a crash, no config or a bad config exits 2 (gap 19), pages are served
 * over HTTP, and lint or no pages exit 1 while
 * undecided checklist items do not; accepted findings (docs/inventory-accepted.json or --accepted)
 * pass, a new finding still fails, a stale entry warns, a bad file is refused (exit 2). Runs inventory.mjs on fixture
 * mockups whose pages stand in for mk.js with a stub MK.inspect(). The dash rule reads no file
 * under the top-level previews/, and still reads a nested one. A page loading a stylesheet or
 * script, or showing an image, from the top-level previews/ is lint (previews-asset), and one from a
 * nested one is not. A colour outside tokens.css is lint however it is written (raw-value), as the
 * converted app's own lint has it. --workers N reads N screens at once with a serial run's report.
 * Run: node --test test/inventory.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../inventory.mjs', import.meta.url));
const fixture = (name) => fileURLToPath(new URL(`./fixtures/inventory/${name}`, import.meta.url));

function run(args) {
  return new Promise((done) => {
    execFile(process.execPath, [SCRIPT, ...args], { timeout: 90000 }, (err, stdout, stderr) => done({ code: err ? err.code : 0, stdout, stderr }));
  });
}

async function inventoryOf(name, flag, extra) {
  return inventoryAt(fixture(name), flag, extra);
}

async function inventoryAt(dir, flag, extra = []) {
  const out = mkdtempSync(join(tmpdir(), 'inventory-test-'));
  try {
    const args = [...(flag ? ['--mockup', dir, '--out', out] : [dir, '--out', out]), ...extra];
    const r = await run(args);
    return { ...r, inventory: existsSync(join(out, 'inventory.json')) ? JSON.parse(readFileSync(join(out, 'inventory.json'), 'utf8')) : null };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

test('a tour anchor counts when any screen of its page shows it: a state, a role or a step (gap 11)', { timeout: 120000 }, async () => {
  const { code, inventory } = await inventoryOf('ok');
  // its two lint issues (this tour-anchor and a module-page) make it exit 1
  assert.equal(code, 1);
  const anchors = inventory.lint.filter((l) => l.rule === 'tour-anchor');
  // b shows only in the empty state, c only for role x, d only after the Open step; e never.
  assert.deepEqual(anchors, [{ rule: 'tour-anchor', where: 'tour home', detail: 'no data-tour="e" on any screen of /home' }]);
});

test('a page is described once per distinct role among its screens, as that role (gap 14)', { timeout: 120000 }, async () => {
  const { stdout, inventory } = await inventoryOf('ok', true);
  // five screens: two without a role, one with role x, one with ?as=x in its page query, one as guest
  assert.deepEqual(inventory.pages.map((p) => [p.file, p.role, p.forbidden]), [['pages/home.html', null, false], ['pages/home.html', 'x', false], ['pages/home.html', 'guest', true]]);
  const names = (nodes) => nodes.flatMap((n) => [n.name, ...names(n.children || [])]);
  assert.deepEqual(names(inventory.pages[0].componentTree), ['Home']);
  assert.deepEqual(names(inventory.pages[1].componentTree), ['Home', 'XOnly']);
  assert.match(stdout, /^inventory: 1 pages \(3 views by role\), /m);
  // the guest sees the forbidden page in every state, so its loading and error states are not judged
  assert.deepEqual(inventory.lint.filter((l) => l.rule === 'missing-state'), []);
  // per-page lint is not repeated for each role
  const keys = inventory.lint.map((l) => `${l.rule}|${l.where}|${l.detail}`);
  assert.equal(new Set(keys).size, keys.length);
});

test('a crash exits 2 and prints no summary line (gap 19)', { timeout: 60000 }, async () => {
  const { code, stdout, stderr, inventory } = await inventoryOf('broken');
  assert.equal(code, 2, "a crash is exit 2, apart from 1 for findings");
  assert.match(stderr, /^inventory: failed: .*pages\/missing\.html: HTTP 404/m);
  assert.doesNotMatch(stdout, /^inventory: /m);
  assert.equal(inventory, null);
});

test('a lint-clean mockup exits 0, and undecided checklist items do not fail it', { timeout: 120000 }, async () => {
  const { code, stdout, inventory } = await inventoryOf('clean', true);
  assert.equal(code, 0, stdout);
  assert.match(stdout, /^inventory: 1 pages, 0 components, 0 lint issues /m);
  assert.match(stdout, /^checklist: 18 undecided /m);
  assert.deepEqual(inventory.lint, []);
});

test('lint issues exit 1, after the summary line', { timeout: 120000 }, async () => {
  const { code, stdout } = await inventoryOf('ok', true);
  assert.equal(code, 1);
  assert.match(stdout, /^inventory: 1 pages \(3 views by role\), 0 components, 2 lint issues /m);
});

test('no config, or one that is not a JSON object, exits 2 (could not run) before any page loads, as check-config does', { timeout: 60000 }, async () => {
  const empty = mkdtempSync(join(tmpdir(), 'inventory-empty-'));
  try {
    const none = await inventoryAt(empty, true);
    assert.equal(none.code, 2, none.stderr);
    assert.match(none.stderr, /^inventory: missing .*mockup\.config\.json/m);
    assert.doesNotMatch(none.stdout, /^inventory: /m);
    assert.equal(none.inventory, null);
    for (const [text, msg] of [['{ not json', /is not valid JSON/], ['null', /is not a JSON object/], ['[]', /is not a JSON object/]]) {
      writeFileSync(join(empty, 'mockup.config.json'), text);
      const r = await inventoryAt(empty, true);
      assert.equal(r.code, 2, `${text}: ${r.stderr}`);
      assert.match(r.stderr, msg, text);
      assert.doesNotMatch(r.stderr, /crashed|failed:/, text);
      assert.equal(r.inventory, null, text);
    }
  } finally { rmSync(empty, { recursive: true, force: true }); }
});

test('pages load over HTTP from a local server, not file:// (fetch works as in a browser)', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'inventory-served-'));
  try {
    cpSync(fixture('clean'), dir, { recursive: true });
    mkdirSync(join(dir, 'data'), { recursive: true });
    writeFileSync(join(dir, 'data', 'title.json'), JSON.stringify({ title: 'Fetched' }));
    const page = join(dir, 'pages', 'home.html');
    // the page's title comes from a request (synchronous, so it is there by load), which fails under file://
    writeFileSync(page, readFileSync(page, 'utf8').replace("title: 'Home'", 'title: window.FETCHED + location.protocol').replace('<script>', '<script>window.FETCHED = "none"; try { const x = new XMLHttpRequest(); x.open("GET", "../data/title.json", false); x.send(); window.FETCHED = JSON.parse(x.responseText).title; } catch {}</script><script>'));
    const { code, stderr, inventory } = await inventoryAt(dir, true);
    assert.equal(inventory.pages[0].title, 'Fetchedhttp:');
    assert.equal(code, 0, stderr);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a config with no screens exits 1 on its own (0 pages; no screens listed is the one lint issue)', { timeout: 60000 }, async () => {
  const { code, stdout, stderr } = await inventoryOf('no-pages', true);
  assert.equal(code, 1);
  assert.match(stdout, /^inventory: 0 pages, 0 components, 1 lint issues /m);
  assert.match(stderr, /^inventory: no pages found/m);
});

// ---- accepted findings ----------------------------------------------------------------------

function tmpFile(name, data) {
  const dir = mkdtempSync(join(tmpdir(), 'inventory-accepted-'));
  const path = join(dir, name);
  writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data));
  return { path, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('accepted findings pass with their reason, a stale entry warns and does not fail', { timeout: 120000 }, async () => {
  const f = tmpFile('accepted.json', { accepted: [
    { rule: 'module-page', where: 'tours-help', reason: 'the help page is drawn in the next round' },
    { rule: 'tour-anchor', where: 'tour home', detail: 'data-tour="e"', reason: 'step e targets a panel not built yet' },
    { rule: 'dash', where: 'pages/home.html', reason: 'was fixed' },
  ] });
  try {
    const { code, stdout, stderr, inventory } = await inventoryOf('ok', true, ['--accepted', f.path]);
    assert.equal(code, 0, stdout + stderr);
    assert.match(stdout, /^inventory: 1 pages \(3 views by role\), 0 components, 0 lint issues, 2 accepted /m);
    assert.match(stderr, /^inventory: warning: stale accepted entry, matches no finding: dash at pages\/home\.html$/m);
    assert.deepEqual(inventory.lint, []);
    assert.deepEqual(inventory.accepted.map((a) => [a.rule, a.reason]), [['module-page', 'the help page is drawn in the next round'], ['tour-anchor', 'step e targets a panel not built yet']]);
    assert.deepEqual(inventory.acceptedStale, [{ rule: 'dash', where: 'pages/home.html', reason: 'was fixed' }]);
  } finally { f.done(); }
});

test('a finding the default docs/inventory-accepted.json does not cover still fails: where without a line, detail as a filter', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'inventory-accepted-mockup-'));
  try {
    cpSync(fixture('clean'), dir, { recursive: true });
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'assets/base.css'), 'body { margin: 0; }\n.a { color: #fff; }\n.b { color: #000; }\n');
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs/inventory-accepted.json'), JSON.stringify({ accepted: [
      { rule: 'raw-value', where: 'assets/base.css', detail: '#fff', reason: 'the print sheet white, kept as the client wrote it' },
      { rule: 'raw-value', where: 'assets/base.css:2', reason: 'overlaps the first: matched too, so not stale' },
    ] }));
    const { code, stdout, inventory } = await inventoryAt(dir, true);
    assert.equal(code, 1, stdout);
    assert.match(stdout, /^inventory: 1 pages, 0 components, 1 lint issues, 1 accepted /m);
    assert.deepEqual(inventory.accepted.map((a) => a.where), ['assets/base.css:2']);
    assert.deepEqual(inventory.lint.map((l) => [l.rule, l.where]), [['raw-value', 'assets/base.css:3']]);
    assert.deepEqual(inventory.acceptedStale, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a bad accepted file is refused before any page loads, with no summary line: exit 2 (an invalid input file)', { timeout: 60000 }, async () => {
  const bad = [
    [{ accepted: [{ rule: 'dash', where: 'x' }] }, /accepted\[0\]\.reason is required/],
    [{ accepted: [{ rule: 'dash', where: 'x', reason: '  ' }] }, /accepted\[0\]\.reason is required/],
    [{ accepted: [{ rule: 'dash', where: 'x', reason: 'r', line: 3 }] }, /accepted\[0\] has unknown keys: line/],
    [{ accepted: [{ where: 'x', reason: 'r' }] }, /accepted\[0\]\.rule must be a non-empty string/],
    [{ accepted: [], notes: 'x' }, /unknown keys: notes/],
    [{ accepted: {} }, /"accepted" must be an array/],
    ['{', /not valid JSON/],
  ];
  for (const [data, msg] of bad) {
    const f = tmpFile('accepted.json', data);
    try {
      const { code, stdout, stderr } = await run(['--mockup', fixture('clean'), '--out', join(tmpdir(), 'inventory-never'), '--accepted', f.path]);
      assert.equal(code, 2, stderr);
      assert.match(stderr, msg);
      assert.doesNotMatch(stdout, /^inventory: /m);
    } finally { f.done(); }
  }
  const missing = await run(['--mockup', fixture('clean'), '--accepted', join(tmpdir(), 'no-such-accepted.json')]);
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /no-such-accepted\.json: missing/);
});

// ---- previews -------------------------------------------------------------------------------

const DIRECTION = {
  brand: 'open', recipe: 'ledger', declined: ['workbench'],
  colours: { primary: '#750F27' }, type: {}, layoutType: 'top-bar',
  construction: { regions: 'a', figures: 'b', tables: 'c', pageHeader: 'd', navigation: 'e' },
  keyScreens: ['home'],
};

/** Inventory of a copy of the clean fixture with a direction, its tokens.css and `files`. */
async function inventoryWithDirection(files) {
  const dir = mkdtempSync(join(tmpdir(), 'inventory-previews-'));
  try {
    cpSync(fixture('clean'), dir, { recursive: true });
    const cfgFile = join(dir, 'mockup.config.json');
    writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(readFileSync(cfgFile, 'utf8')), project: { direction: DIRECTION } }));
    for (const [name, text] of Object.entries({ 'assets/tokens.css': ':root { --color-primary: #750f27; }', ...files })) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return await inventoryAt(dir, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('the dash rule reads no file under the top-level previews/ folder', { timeout: 120000 }, async () => {
  const { code, stdout, inventory } = await inventoryWithDirection({ 'previews/ledger/index.html': '<p>A\u2014B</p>' });
  assert.deepEqual(inventory.lint, []);
  assert.equal(code, 0, stdout);
});

test('the dash rule still reads a previews/ folder below the top level', { timeout: 120000 }, async () => {
  const { code, stdout, inventory } = await inventoryWithDirection({ 'assets/previews/a.css': '/* A\u2014B */\n' });
  assert.deepEqual(inventory.lint.map((l) => [l.rule, l.where]), [['dash', 'assets/previews/a.css:1']]);
  assert.equal(code, 1, stdout);
});

test('the dash rule still reads the pages when there is no previews/ folder', { timeout: 120000 }, async () => {
  const page = readFileSync(join(fixture('clean'), 'pages/home.html'), 'utf8');
  const { code, stdout, inventory } = await inventoryWithDirection({ 'pages/home.html': `${page}<!-- A\u2014B -->\n` });
  assert.deepEqual(inventory.lint.map((l) => [l.rule, l.where]), [['dash', 'pages/home.html:24']]);
  assert.equal(code, 1, stdout);
});

/** The clean fixture's page with `tags` added to its head. */
const pageLoading = (tags) => readFileSync(join(fixture('clean'), 'pages/home.html'), 'utf8').replace('</title>', `</title>${tags}`);
const PREVIEWS_ASSET = (href) => ({ rule: 'previews-asset', where: 'pages/home.html', detail: `${href} is under previews/, which sign-off does not freeze: copy it into the mockup` });

test('previews-asset: a page loading a stylesheet from the top-level previews/ gives one lint at the page file, and exit 1', { timeout: 120000 }, async () => {
  const { code, stdout, inventory } = await inventoryWithDirection({
    'pages/home.html': pageLoading('<link rel="stylesheet" href="../previews/ledger/assets/tokens.css">'),
    'previews/ledger/assets/tokens.css': ':root { --color-primary: #750f27; }\n',
  });
  assert.deepEqual(inventory.lint, [PREVIEWS_ASSET('../previews/ledger/assets/tokens.css')]);
  assert.equal(code, 1, stdout);
});

test('previews-asset: a page loading a script from the top-level previews/ gives one lint', { timeout: 120000 }, async () => {
  const { inventory } = await inventoryWithDirection({
    'pages/home.html': pageLoading('<script src="../previews/ledger/components/AppLayout.js"></script>'),
    'previews/ledger/components/AppLayout.js': 'window.LAYOUT = true;\n',
  });
  assert.deepEqual(inventory.lint, [PREVIEWS_ASSET('../previews/ledger/components/AppLayout.js')]);
});

test('previews-asset: a path from the mockup\'s root, or one that goes round through another folder, is under previews/ too', { timeout: 120000 }, async () => {
  const hrefs = ['/previews/ledger/a.css', '../assets/../previews/ledger/a.css', '../%70reviews/ledger/a.css'];
  const { inventory } = await inventoryWithDirection({
    'pages/home.html': pageLoading(hrefs.map((h) => `<link rel="stylesheet" href="${h}">`).join('')),
    'previews/ledger/a.css': 'p { margin: 0; }\n',
  });
  assert.deepEqual(inventory.lint, hrefs.map(PREVIEWS_ASSET));
});

test('previews-asset: an image from the top-level previews/ is lint too, by img, srcset or an SVG image, and one from assets/ is not', { timeout: 120000 }, async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';
  const page = readFileSync(join(fixture('clean'), 'pages/home.html'), 'utf8').replace('<p>Clean</p>', '<img src="../previews/ledger/a.svg" alt=""><img src="../assets/b.svg" srcset="../assets/b.svg 1x, ../previews/ledger/c.svg 2x" alt=""><svg><image href="../previews/ledger/d.svg"/></svg>');
  const { code, stdout, inventory } = await inventoryWithDirection({ 'pages/home.html': page, 'previews/ledger/a.svg': svg, 'previews/ledger/c.svg': svg, 'previews/ledger/d.svg': svg, 'assets/b.svg': svg });
  assert.deepEqual(inventory.lint, ['a', 'c', 'd'].map((f) => PREVIEWS_ASSET(`../previews/ledger/${f}.svg`)));
  assert.equal(code, 1, stdout);
});

test('previews-asset: a page loading only ../assets/ and ../components/ files gives none', { timeout: 120000 }, async () => {
  const { code, stdout, inventory } = await inventoryWithDirection({
    'pages/home.html': pageLoading('<link rel="stylesheet" href="../assets/tokens.css"><script src="../components/AppLayout.js"></script>'),
    'components/AppLayout.js': 'window.LAYOUT = true;\n',
  });
  assert.deepEqual(inventory.lint, []);
  assert.equal(code, 0, stdout);
});

test('previews-asset: a page loading from a previews/ folder below the top level gives none', { timeout: 120000 }, async () => {
  const { code, stdout, inventory } = await inventoryWithDirection({
    'pages/home.html': pageLoading('<link rel="stylesheet" href="../assets/previews/a.css">'),
    'assets/previews/a.css': 'p { margin: 0; }\n',
  });
  assert.deepEqual(inventory.lint, []);
  assert.equal(code, 0, stdout);
});

test('a mockup with a link that leads out of it is not read: exit 2, no report, for its config, a sheet, a folder or a report file', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'inventory-link-'));
  const m = join(dir, 'm');
  try {
    mkdirSync(join(dir, 'away'));
    writeFileSync(join(dir, 'away/own.json'), '{ "note": "outside" }');
    writeFileSync(join(dir, 'away/own.css'), 'a { color: #abc123; }');
    for (const [at, to] of [['mockup.config.json', 'own.json'], ['assets/base.css', 'own.css'], ['components', ''], ['docs/inventory-accepted.json', 'own.json'], ['docs/notes/x.json', 'own.json']]) {
      rmSync(m, { recursive: true, force: true });
      cpSync(fixture('ok'), m, { recursive: true });
      rmSync(join(m, at), { recursive: true, force: true });
      mkdirSync(dirname(join(m, at)), { recursive: true });
      symlinkSync(join(dir, 'away', to), join(m, at));
      const r = await inventoryAt(m);
      assert.equal(r.code, 2, `${at}: ${r.stdout}${r.stderr}`);
      assert.ok(r.stderr.startsWith(`inventory: ${at} leads outside the mockup through a symbolic link: copy it in\n`), r.stderr);
      assert.equal(r.inventory, null, at);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- raw values -------------------------------------------------------------------------------

test('raw-value: a colour outside tokens.css is flagged however it is written, and beside a token on its line; a value made from a token, a comment and a class name are not', { timeout: 120000 }, async () => {
  const raw = [
    '.a { color: #fff; }', '.b { color: rgb(0 0 0); }', '.c { color: rgba(0, 0, 0, 0.5); }', '.d { color: hsla(1, 2%, 3%, 0.4); }',
    '.e { color: oklch(50% 0.1 20); }', '.f { border: 1px solid red; }', '.g { color: var(--color-primary); background: #fff; }',
  ];
  const fine = [
    '.h { color: var(--color-primary); }', '.i { background: rgb(from var(--color-primary) r g b / 50%); }', '.j { color: transparent; border-color: currentColor; }',
    '.red { margin: 0; } /* red, #fff */', '/* a note over', '   two lines: #fff */', '.k { background: url(img/red.svg#abc); }',
  ];
  const { code, stdout, inventory } = await inventoryWithDirection({ 'assets/components.css': [...raw, ...fine].join('\n') });
  assert.deepEqual(inventory.lint.filter((l) => l.rule === 'raw-value'), raw.map((detail, i) => ({ rule: 'raw-value', where: `assets/components.css:${i + 1}`, detail })));
  assert.equal(code, 1, stdout);
});

// ---- workers ----------------------------------------------------------------------------------

test('--workers 1 and the default give the same report and output, the config order kept', { timeout: 240000 }, async () => {
  const seen = [];
  for (const extra of [['--workers', '1'], []]) {
    const { code, stdout, inventory } = await inventoryOf('ok', true, extra);
    seen.push({ code, stdout: stdout.replace(/ -> .*/, ''), inventory: { ...inventory, generatedAt: null } });
  }
  assert.deepEqual(seen[1], seen[0]);
});

test('--workers N reads N screens at once, 4 when it is not given', { timeout: 240000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'inventory-workers-'));
  // Each page's script is held until `want` have been in flight at once, for at most 20s, as in
  // quality.test.mjs: a loaded machine opens two pages further apart than any fixed hold.
  let inFlight = 0, peak = 0, want = 2;
  const server = createServer((q, res) => {
    inFlight++;
    peak = Math.max(peak, inFlight);
    const t0 = Date.now();
    const answer = () => {
      if (peak < want && Date.now() - t0 < 20000) { setTimeout(answer, 20); return; }
      inFlight--;
      res.writeHead(200, { 'content-type': 'text/javascript' }).end('window.loaded = true;');
    };
    setTimeout(answer, 400);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    cpSync(fixture('clean'), dir, { recursive: true });
    const page = readFileSync(join(dir, 'pages/home.html'), 'utf8').replace('</title>', `</title><script src="http://127.0.0.1:${server.address().port}/slow.js"></script>`);
    // five, one more than the default
    const names = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'];
    for (const n of names) writeFileSync(join(dir, `pages/${n}.html`), page);
    writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify({ name: 'workers', screens: names.map((n) => ({ name: n, page: `pages/${n}.html`, route: `/${n}` })) }));
    for (const [n, extra] of [[2, ['--workers', '2']], [4, []]]) {
      peak = 0; want = n;
      const r = await inventoryAt(dir, true, extra);
      assert.equal(r.code, 0, r.stdout + r.stderr);
      assert.equal(peak, n);
    }
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a page keeps nothing in the browser for the next: each screen is read in a context of its own', { timeout: 120000 }, async () => {
  const page = readFileSync(join(fixture('clean'), 'pages/home.html'), 'utf8').replace("document.getElementById('app')", "if (localStorage.getItem('seen') && !location.search) console.error('seen before');\n  localStorage.setItem('seen', '1');\n  document.getElementById('app')");
  const dir = mkdtempSync(join(tmpdir(), 'inventory-storage-'));
  try {
    cpSync(fixture('clean'), dir, { recursive: true });
    for (const n of ['a', 'b']) writeFileSync(join(dir, `pages/${n}.html`), page);
    writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify({ name: 'storage', screens: ['a', 'b'].map((n) => ({ name: n, page: `pages/${n}.html`, route: `/${n}`, states: ['default'] })) }));
    const { inventory } = await inventoryAt(dir, true, ['--workers', '1']);
    assert.equal(inventory.pages.length, 2);
    assert.deepEqual(inventory.lint, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('--workers 0 or x exits 2 before any page loads', { timeout: 60000 }, async () => {
  for (const w of ['0', 'x']) {
    const r = await inventoryOf('clean', true, ['--workers', w]);
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp(`^inventory: --workers must be an integer >= 1, got ${w}$`, 'm'));
    assert.equal(r.inventory, null);
  }
});
