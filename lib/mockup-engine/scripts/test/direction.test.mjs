/**
 * direction.test.mjs: direction.mjs, which checks a design direction against this machine's
 * history of past directions, records the chosen one with no names, and serves previews/.
 * No browser. Every run sets XDG_STATE_HOME and HOME to a temp folder and runs in one, and most
 * pass --history too, so no case reads or writes the developer's real history.
 * Run: node --test test/direction.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../direction.mjs', import.meta.url));
const load = () => import('../direction.mjs');
const tmp = () => mkdtempSync(join(tmpdir(), 'direction-test-'));
const isolated = (env = {}) => {
  const home = tmp();
  return { env: { ...process.env, XDG_STATE_HOME: join(home, 'state'), HOME: home, ...env }, cwd: home };
};
const run = (args, { env, cwd } = {}) => {
  const where = isolated(env);
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 60000, env: where.env, cwd: cwd ?? where.cwd });
  return { code: r.status, out: r.stdout + r.stderr, err: r.stderr };
};
const stderrLine = (r, line) => r.err.split('\n').includes(line);
const RECIPE_REFUSED = 'direction: recipe "acme" is not one of ledger, workbench, editorial, inbox, query, portal';
const LAYOUT_REFUSED = 'direction: layoutType "diagonal" is not one of sidebar, top-bar, rail, split';

const LEDGER = {
  brand: 'open',
  recipe: 'ledger',
  declined: ['workbench', 'atlas'],
  colours: { primary: '#750F27', accent: '#D4AF37' },
  type: { display: 'Fraunces', body: 'Work Sans', figures: 'Work Sans' },
  layoutType: 'top-bar',
  construction: {
    regions: 'Acme Bets regions are ruled bands, not cards.',
    figures: 'Figures sit in a ledger strip.',
    tables: 'Tables are full width with hairline rules.',
    pageHeader: 'A serif title over a rule.',
    navigation: 'A top bar with text links.',
  },
  keyScreens: ['acme-dashboard'],
};
const LEDGER_LINE = '{"day":"2026-12-21","recipe":"ledger","colourFamily":"red","fonts":["sha256:83ccc055903e","sha256:fa6aed8d2507"],"layoutType":"top-bar"}';
const LEDGER_PAST = { recipe: 'ledger', colourFamily: 'red', fonts: ['sha256:83ccc055903e', 'sha256:fa6aed8d2507'], layoutType: 'top-bar' };

/** A mockup folder whose config is named for a client, with the direction given (none for null). */
function mockup(direction = LEDGER) {
  const dir = tmp();
  const config = { name: 'Acme Bets', screens: [{ name: 'acme-dashboard', page: 'pages/acme-dashboard.html' }], project: direction ? { direction } : {} };
  writeFileSync(join(dir, 'mockup.config.json'), JSON.stringify(config));
  return dir;
}
const history = (...lines) => {
  const file = join(tmp(), 'history.jsonl');
  writeFileSync(file, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
  return file;
};
const linesOf = (file) => readFileSync(file, 'utf8').split('\n').filter(Boolean);

// ---------- colourFamily ---------------------------------------------------------

test('colourFamily takes the bucket of the HSL hue: #750F27 is red, #0f6b5c is teal, #D4AF37 is yellow', async () => {
  const { colourFamily } = await load();
  assert.equal(colourFamily('#750F27'), 'red');
  assert.equal(colourFamily('#0f6b5c'), 'teal');
  assert.equal(colourFamily('#D4AF37'), 'yellow');
});

test('colourFamily puts a hue on a bucket bound in the bucket it starts: 345 red, 15 orange, 45 yellow', async () => {
  const { colourFamily } = await load();
  assert.equal(colourFamily('#C80032'), 'red'); // hue 345
  assert.equal(colourFamily('#C83200'), 'orange'); // hue 15
  assert.equal(colourFamily('#C89600'), 'yellow'); // hue 45
});

test('colourFamily is neutral below 0.15 saturation: #777777', async () => {
  const { colourFamily } = await load();
  assert.equal(colourFamily('#777777'), 'neutral');
});

test('colourFamily is neutral below 0.08 or above 0.95 lightness, whatever the hue', async () => {
  const { colourFamily } = await load();
  assert.equal(colourFamily('#140000'), 'neutral'); // lightness 0.04
  assert.equal(colourFamily('#FFF5F5'), 'neutral'); // lightness 0.98
});

// ---------- historyLine ----------------------------------------------------------

test('historyLine is exactly day, recipe, colourFamily, fonts and layoutType, and names no client', async () => {
  const { historyLine } = await load();
  const line = JSON.stringify(historyLine(LEDGER, '2026-12-21'));
  assert.equal(line, LEDGER_LINE);
  assert.doesNotMatch(line, /Acme|acme/);
});

test('historyLine fonts are sorted, without duplicates, and without generic families', async () => {
  const { historyLine } = await load();
  const line = historyLine({ ...LEDGER, type: { display: 'Work Sans', body: 'system-ui', figures: 'Fraunces', code: 'monospace', label: 'Work Sans' } }, '2026-12-21');
  assert.deepEqual(line.fonts, ['sha256:83ccc055903e', 'sha256:fa6aed8d2507']);
});

test('historyLine hashes each font by its lowercased name, so Fraunces and FRAUNCES give the same entry', async () => {
  const { historyLine } = await load();
  for (const display of ['Fraunces', 'FRAUNCES']) {
    assert.deepEqual(historyLine({ ...LEDGER, type: { display } }, '2026-12-21').fonts, ['sha256:fa6aed8d2507'], display);
  }
});

test('historyLine keeps one hash for two fields naming one family in different case', async () => {
  const { historyLine } = await load();
  assert.deepEqual(historyLine({ ...LEDGER, type: { display: 'Fraunces', body: 'FRAUNCES' } }, '2026-12-21').fonts, ['sha256:fa6aed8d2507']);
});

// ---------- record ---------------------------------------------------------------

test('record appends the line to --history, creating its folder, with no name from the config', () => {
  const file = join(tmp(), 'nested', 'deeper', 'history.jsonl');
  const dir = mockup();
  for (let i = 0; i < 2; i += 1) {
    const r = run(['record', '--mockup', dir, '--history', file]);
    assert.equal(r.code, 0, r.out);
  }
  const lines = linesOf(file);
  assert.equal(lines.length, 2);
  for (const line of lines) {
    const { day, ...rest } = JSON.parse(line);
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(rest, LEDGER_PAST);
    assert.doesNotMatch(line, /Acme|acme/);
  }
});

test('record writes and prints a brand\'s own face as its hash, never its name', () => {
  const file = join(tmp(), 'history.jsonl');
  const r = run(['record', '--mockup', mockup({ ...LEDGER, type: { display: 'Acme Sans', body: 'Work Sans' } }), '--history', file]);
  assert.equal(r.code, 0, r.out);
  const [line] = linesOf(file);
  assert.doesNotMatch(line, /acme/i);
  assert.ok(JSON.parse(line).fonts.includes('sha256:6d13a6d4095e'), line);
  const printed = r.out.match(/^recorded in .*: (\{.*\})$/m)?.[1];
  assert.equal(printed, line, r.out);
});

test('record refuses a recipe outside the catalogue with exit 2, before the history is written', () => {
  const file = join(tmp(), 'history.jsonl');
  const r = run(['record', '--mockup', mockup({ ...LEDGER, recipe: 'acme' }), '--history', file]);
  assert.equal(r.code, 2, r.out);
  assert.ok(stderrLine(r, RECIPE_REFUSED), r.out);
  assert.equal(existsSync(file), false);
});

test('check and record refuse a primary colour that is not #rrggbb with exit 2: it would read as red', () => {
  for (const primary of ['#0af', 'blue', '#2563ebff', undefined]) {
    const file = join(tmp(), 'history.jsonl');
    for (const cmd of ['check', 'record']) {
      const r = run([cmd, '--mockup', mockup({ ...LEDGER, colours: { primary } }), '--history', file]);
      assert.equal(r.code, 2, `${cmd} ${primary}: ${r.out}`);
      assert.ok(stderrLine(r, `direction: colours.primary ${JSON.stringify(primary)} is not #rrggbb`), r.out);
    }
    assert.equal(existsSync(file), false);
  }
});

test('record writes $XDG_STATE_HOME/keel/mockup-directions.jsonl when XDG_STATE_HOME is absolute', () => {
  const state = join(tmp(), 'state');
  const r = run(['record', '--mockup', mockup()], { env: { XDG_STATE_HOME: state } });
  assert.equal(r.code, 0, r.out);
  assert.equal(linesOf(join(state, 'keel', 'mockup-directions.jsonl')).length, 1);
});

test('record writes $HOME/.local/state/keel/mockup-directions.jsonl when XDG_STATE_HOME is not absolute', () => {
  const home = tmp();
  const r = run(['record', '--mockup', mockup()], { env: { XDG_STATE_HOME: 'relative/state', HOME: home }, cwd: home });
  assert.equal(r.code, 0, r.out);
  assert.equal(linesOf(join(home, '.local', 'state', 'keel', 'mockup-directions.jsonl')).length, 1);
  assert.equal(existsSync(join(home, 'relative')), false, 'a relative XDG_STATE_HOME is not used');
});

test('record with no direction exits 2 with no project.direction in mockup.config.json', () => {
  const file = join(tmp(), 'history.jsonl');
  const r = run(['record', '--mockup', mockup(null), '--history', file]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /no project\.direction in mockup\.config\.json/);
  assert.equal(existsSync(file), false);
});

test('record exits 1, not 2, naming the path, when the history folder cannot be written', () => {
  const blocker = join(tmp(), 'a-file');
  writeFileSync(blocker, '');
  const file = join(blocker, 'history.jsonl');
  const r = run(['record', '--mockup', mockup(), '--history', file]);
  assert.equal(r.code, 1, r.out);
  assert.ok(r.out.includes(`cannot write ${file}: `), r.out);
});

// ---------- check ----------------------------------------------------------------

test('check prints the repeat and exits 1 when recipe, colour family, fonts and layout type all match a past line', () => {
  const file = history({ day: '2026-01-05', ...LEDGER_PAST });
  const r = run(['check', '--mockup', mockup(), '--history', file]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /repeats a direction from 2026-01-05: ledger, red, Fraunces \+ Work Sans, top-bar/);
});

test('check says generic fonts in the repeat when every family is generic', () => {
  const dir = mockup({ ...LEDGER, type: { display: 'system-ui', body: 'system-ui', figures: 'ui-monospace' } });
  const r = run(['check', '--mockup', dir, '--history', history({ day: '2026-12-21', ...LEDGER_PAST, fonts: [] })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^repeats a direction from 2026-12-21: ledger, red, generic fonts, top-bar$/m);
});

test('check --direction previews/ledger/direction.json compares that candidate, not the config', () => {
  const dir = mockup(null);
  mkdirSync(join(dir, 'previews', 'ledger'), { recursive: true });
  const { keyScreens, ...candidate } = LEDGER;
  writeFileSync(join(dir, 'previews', 'ledger', 'direction.json'), JSON.stringify(candidate));
  const file = history({ day: '2026-01-05', ...LEDGER_PAST });
  const r = run(['check', '--mockup', '.', '--direction', 'previews/ledger/direction.json', '--history', file], { cwd: dir });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /repeats a direction from 2026-01-05: ledger/);
});

test('check prints no past direction matches and exits 0 when any one of the four fields differs', () => {
  const file = history(
    { day: '2026-01-01', ...LEDGER_PAST, recipe: 'workbench' },
    { day: '2026-01-02', ...LEDGER_PAST, colourFamily: 'blue' },
    { day: '2026-01-03', ...LEDGER_PAST, fonts: ['Fraunces'] },
    { day: '2026-01-04', ...LEDGER_PAST, layoutType: 'sidebar' },
  );
  const r = run(['check', '--mockup', mockup(), '--history', file]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /no past direction matches/);
});

test('check refuses a recipe outside the catalogue with exit 2, before the history is read', () => {
  const file = history({ day: '2026-01-05', ...LEDGER_PAST, recipe: 'acme' });
  const r = run(['check', '--mockup', mockup({ ...LEDGER, recipe: 'acme' }), '--history', file]);
  assert.equal(r.code, 2, r.out);
  assert.ok(stderrLine(r, RECIPE_REFUSED), r.out);
  assert.doesNotMatch(r.out, /repeats a direction|no past direction matches/);
});

test('check --direction refuses a candidate whose layoutType is outside the catalogue with exit 2', () => {
  const dir = mockup(null);
  writeFileSync(join(dir, 'candidate.json'), JSON.stringify({ ...LEDGER, layoutType: 'diagonal' }));
  const r = run(['check', '--mockup', dir, '--direction', join(dir, 'candidate.json'), '--history', history({ day: '2026-01-05', ...LEDGER_PAST })]);
  assert.equal(r.code, 2, r.out);
  assert.ok(stderrLine(r, LAYOUT_REFUSED), r.out);
});

test('check with no history file prints no past directions on this machine and exits 0', () => {
  const r = run(['check', '--mockup', mockup(), '--history', join(tmp(), 'none.jsonl')]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /no past directions on this machine/);
});

test('check on a history it cannot read warns, makes no comparison, and exits 0', () => {
  const folder = join(tmp(), 'history-is-a-folder');
  mkdirSync(folder);
  const r = run(['check', '--mockup', mockup(), '--history', folder]);
  assert.equal(r.code, 0, r.out);
  assert.ok(r.out.includes(`direction: cannot read ${folder}: `), r.out);
  assert.match(r.out, /; no comparison/);
});

test('check names a history line that is not JSON, skips it, and still compares the rest', () => {
  const file = history('{ not json', { day: '2026-01-05', ...LEDGER_PAST });
  const r = run(['check', '--mockup', mockup(), '--history', file]);
  assert.match(r.out, /history line 1 skipped: not JSON/);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /repeats a direction from 2026-01-05/);
});

// ---------- preview --------------------------------------------------------------

test('preview prints one URL per previews/ folder and serves each one\'s index.html', { timeout: 60000 }, async () => {
  const dir = mockup();
  for (const recipe of ['ledger', 'atlas']) {
    mkdirSync(join(dir, 'previews', recipe), { recursive: true });
    writeFileSync(join(dir, 'previews', recipe, 'index.html'), `<p>${recipe}</p>`);
  }
  const where = isolated();
  const p = spawn(process.execPath, [SCRIPT, 'preview', '--mockup', dir], where);
  try {
    const out = await new Promise((done) => {
      let s = '';
      p.stdout.on('data', (d) => { s += d; if (s.split('\n').length > 2) done(s); });
      p.stderr.on('data', (d) => { s += d; });
      p.on('exit', () => done(s));
    });
    assert.match(out, /^atlas: http:\/\/127\.0\.0\.1:\d+\/previews\/atlas\/$/m, out);
    const url = out.match(/^ledger: (http:\/\/127\.0\.0\.1:\d+\/previews\/ledger\/)$/m)?.[1];
    assert.ok(url, out);
    const res = await fetch(url);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), '<p>ledger</p>');
  } finally {
    p.kill();
  }
});

test('preview with no previews/ folder exits 2 naming the folder', () => {
  const dir = mockup();
  const r = run(['preview', '--mockup', dir]);
  assert.equal(r.code, 2, r.out);
  assert.ok(r.out.includes(`no previews/ folder in ${dir}`), r.out);
});

test('preview refuses --history and --direction with exit 2', () => {
  const dir = mockup();
  mkdirSync(join(dir, 'previews'));
  for (const flag of ['--history', '--direction']) {
    const r = run(['preview', '--mockup', dir, flag, join(dir, 'x.json')]);
    assert.equal(r.code, 2, `${flag}: ${r.out}`);
    assert.match(r.out, /--history and --direction apply to check and record/, flag);
  }
});

// ---------- arguments and imports ------------------------------------------------

test('a --mockup folder that does not exist exits 2, in every subcommand', () => {
  const nowhere = join(tmp(), 'no-such-folder');
  const unnamed = [];
  for (const cmd of ['check', 'record', 'preview']) {
    const r = run([cmd, '--mockup', nowhere]);
    assert.equal(r.code, 2, `${cmd}: ${r.out}`);
    if (!stderrLine(r, `direction: missing ${nowhere}`)) unnamed.push(`${cmd}: ${r.err}`);
  }
  assert.deepEqual(unnamed, [], 'each subcommand prints the line direction: missing <folder>');
});

test('no --mockup exits 2 with the usage', () => {
  const r = run(['check']);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /direction: --mockup is required\nusage: direction\.mjs/);
});

test('a subcommand other than check, record or preview exits 2', () => {
  const r = run(['show', '--mockup', mockup()]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /unknown subcommand show/);
});

test('direction.mjs imports only node: modules, lib/args.mjs, lib/serve.mjs, lib/fixtures.mjs, which imports only node: modules, and lib/direction-lists.mjs, which imports nothing, so never ajv', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  const from = [...src.matchAll(/^import\s[^;]*?from\s+'([^']+)'/gms)].map((m) => m[1]);
  assert.ok(from.length, 'no imports found');
  for (const f of from) assert.ok(f.startsWith('node:') || ['./lib/args.mjs', './lib/serve.mjs', './lib/fixtures.mjs', './lib/direction-lists.mjs'].includes(f), `direction.mjs imports ${f}`);
  assert.doesNotMatch(src, /project\.mjs|import\(/);
  const fixtures = readFileSync(fileURLToPath(new URL('../lib/fixtures.mjs', import.meta.url)), 'utf8');
  for (const [, f] of fixtures.matchAll(/^import\s[^;]*?from\s+'([^']+)'/gms)) assert.ok(f.startsWith('node:'), `lib/fixtures.mjs imports ${f}`);
  const lists = fileURLToPath(new URL('../lib/direction-lists.mjs', import.meta.url));
  assert.ok(existsSync(lists), 'lib/direction-lists.mjs does not exist');
  const listsSrc = readFileSync(lists, 'utf8');
  assert.doesNotMatch(listsSrc, /^\s*import\b/m, 'lib/direction-lists.mjs holds an import statement');
  assert.doesNotMatch(listsSrc, /import\(/, 'lib/direction-lists.mjs holds an import(');
});

test('direction.mjs runs from an engine with no packages installed, whatever its lib modules import', () => {
  const engine = tmp();
  cpSync(SCRIPT, join(engine, 'direction.mjs'));
  cpSync(fileURLToPath(new URL('../lib', import.meta.url)), join(engine, 'lib'), { recursive: true });
  const { env, cwd } = isolated();
  const r = spawnSync(process.execPath, [join(engine, 'direction.mjs'), 'check', '--mockup', mockup()], { encoding: 'utf8', timeout: 60000, env, cwd });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /no past directions on this machine/);
});
