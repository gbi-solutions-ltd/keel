/**
 * scaffold.test.mjs: scaffold.mjs starts a mockup from the starter, the modules its config names and
 * the chosen preview, and writes nothing when it would overwrite a file.
 * Run: node --test test/scaffold.test.mjs   (from scripts/)
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const TEMPLATES = fileURLToPath(new URL('../../templates', import.meta.url));
const MODULES = readdirSync(join(TEMPLATES, 'modules'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const TMP = realpathSync(mkdtempSync(join(tmpdir(), 'scaffold-')));
after(() => rmSync(TMP, { recursive: true, force: true }));

const node = (script, ...args) => spawnSync(process.execPath, [join(SCRIPTS, script), ...args], { encoding: 'utf8', timeout: 110000 });
const read = (dir, file) => readFileSync(join(dir, file), 'utf8');
const config = (dir) => JSON.parse(read(dir, 'mockup.config.json'));
/** A mockup folder holding these files, by path. */
function folder(name, files = {}) {
  const dir = join(TMP, name);
  mkdirSync(dir);
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
}
const json = (o) => JSON.stringify(o);

test('with no config, a new folder gets the starter, named after the folder', () => {
  const dir = join(TMP, 'plain');
  const r = node('scaffold.mjs', '--mockup', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(config(dir).name, 'plain');
  for (const f of ['.gitignore', 'index.html', 'assets/base.css', 'assets/mk.js', 'data/fixtures.js', 'pages/invoices.html']) assert.equal(read(dir, f), readFileSync(join(TEMPLATES, 'mockup-starter', f), 'utf8'), f);
});

test('every module at once: files, one CSS block per component, fixtures that load, screens, key screens and the index', () => {
  const project = { direction: { recipe: 'ledger' } };
  const dir = folder('all', { 'mockup.config.json': json({ name: 'client', timezoneId: 'Africa/Kampala', modules: MODULES, project }) });
  const r = node('scaffold.mjs', '--mockup', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const blocks = [...read(dir, 'assets/components.css').matchAll(/^\/\* ([A-Z]\w+) \*\/$/gm)].map((m) => m[1]);
  assert.deepEqual(blocks, [...new Set(blocks)]);
  const made = config(dir);
  assert.deepEqual([made.name, made.timezoneId, made.modules, made.quality], ['client', 'Africa/Kampala', MODULES, { targetMinPx: 44 }]);
  const sandbox = { window: {} };
  vm.runInNewContext(read(dir, 'data/fixtures.js'), sandbox);
  assert.ok(sandbox.window.FIXTURES.invoices);
  const names = made.screens.map((s) => s.name);
  assert.deepEqual(names, [...new Set(names)]);
  const moduleScreens = [];
  for (const m of MODULES) {
    const screens = JSON.parse(readFileSync(join(TEMPLATES, 'modules', m, 'screens.json'), 'utf8'));
    moduleScreens.push(...screens.map((s) => s.name));
    for (const s of screens) assert.ok(existsSync(join(dir, s.page.split('?')[0])), `${m}: ${s.page}`);
    assert.ok(read(dir, 'index.html').includes(`href="${screens[0].page}"`), `${m} is not in the index`);
    assert.ok(r.stdout.includes(join('modules', m, 'README.md')), `${m}'s own steps are not named`);
  }
  assert.ok(moduleScreens.every((n) => names.includes(n)));
  assert.deepEqual(made.project.direction.keyScreens, moduleScreens);
  assert.match(r.stdout, /previews\/ledger\/ is not there/);
});

test('modules that need no shell work open with no finding once their permissions are granted', () => {
  const dir = folder('audited', { 'mockup.config.json': json({ modules: ['audit-log', 'users-roles'] }) });
  assert.equal(node('scaffold.mjs', '--mockup', dir).status, 0);
  const fx = join(dir, 'data/fixtures.js');
  writeFileSync(fx, readFileSync(fx, 'utf8').replaceAll('"permissions": [', '"description": "A role.", "permissions": ["audit:read", "user:read", "user:manage", '));
  const r = node('inventory.mjs', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('the chosen preview is laid over the starter, and what the intake wrote stays', () => {
  const dir = folder('preview', {
    'mockup.config.json': json({ project: { direction: { recipe: 'ledger', keyScreens: ['invoices'] } } }),
    'docs/brief.md': 'brief', 'previews/ledger/assets/tokens.css': 'chosen', 'previews/ledger/components/AppLayout.js': 'shell',
    'previews/ledger/assets/fonts/a.woff2': 'font', 'previews/ledger/index.html': 'preview page', 'previews/rail/assets/tokens.css': 'declined',
  });
  const r = node('scaffold.mjs', '--mockup', dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(['assets/tokens.css', 'components/AppLayout.js', 'assets/fonts/a.woff2', 'docs/brief.md'].map((f) => read(dir, f)), ['chosen', 'shell', 'font', 'brief']);
  assert.equal(read(dir, 'index.html'), readFileSync(join(TEMPLATES, 'mockup-starter/index.html'), 'utf8'));
  assert.deepEqual(config(dir).project.direction.keyScreens, ['invoices']);
});

test('it overwrites nothing: a file already there, a config with screens, an unknown module or a bad config exits 2 and writes nothing', () => {
  for (const [name, files, message] of [
    ['has-page', { 'pages/invoices.html': 'mine' }, /pages\/invoices\.html is already there/],
    ['has-screens', { 'mockup.config.json': json({ screens: [{ name: 'a', page: 'pages/a.html' }] }) }, /already lists screens/],
    ['unknown', { 'mockup.config.json': json({ modules: ['audit-logs'] }) }, /"audit-logs" is not a module: one of audit-log, auth-mfa/],
    ['climbs', { 'mockup.config.json': json({ modules: ['../mockup-starter'] }) }, /is not a module/],
    ['not-json', { 'mockup.config.json': '{' }, /not valid JSON/],
    ['not-object', { 'mockup.config.json': '[]' }, /not a JSON object/],
  ]) {
    const dir = folder(name, files);
    const before = readdirSync(dir, { recursive: true });
    const r = node('scaffold.mjs', '--mockup', dir);
    assert.equal(r.status, 2, `${name}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, message);
    assert.deepEqual(readdirSync(dir, { recursive: true }), before, name);
    for (const [f, text] of Object.entries(files)) assert.equal(read(dir, f), text);
  }
  assert.equal(node('scaffold.mjs').status, 2, 'no --mockup');
});
