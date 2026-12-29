/**
 * report-files.test.mjs: lib/report-files.mjs, the rule every check writes its reports by. A
 * symbolic link planted at a report's path is replaced, never written through, and a report folder
 * reached through a link in the mockup is refused (exit 2) before anything is written or deleted.
 * The links here lead to a folder of the mockup's own: one that leads out stops the check before it
 * gets this far (open-mockup.test.mjs).
 * Launches a browser. Run: node --test test/report-files.test.mjs   (from scripts/)
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { outDirRefusal, writeAppReport, writeBaselineReport } from '../lib/baseline-report.mjs';
import { writeQualityReport } from '../lib/quality-merge.mjs';
import { serveMockup } from '../lib/serve.mjs';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/app-http', import.meta.url));
const SLUG = 'loaded--default--desktop';
const TMP = mkdtempSync(join(tmpdir(), 'report-files-'));
let served;
before(async () => { served = await serveMockup(FIXTURE); });
after(() => { served.server.close(); rmSync(TMP, { recursive: true, force: true }); });

/** A folder of its own holding m, a copy of the fixture mockup, and elsewhere, an empty folder in it. */
function scratch(name) {
  const dir = join(TMP, name);
  const m = join(dir, 'm');
  const elsewhere = join(m, 'elsewhere');
  cpSync(FIXTURE, m, { recursive: true });
  mkdirSync(elsewhere);
  return { dir, m, elsewhere };
}

/** Plants a link at path to a file of its own in elsewhere holding ORIGINAL; returns that file. */
function plant(path, elsewhere) {
  const target = join(elsewhere, `target-${readdirSync(elsewhere).length}`);
  writeFileSync(target, 'ORIGINAL');
  symlinkSync(target, path);
  return target;
}

function replaced(path, target) {
  assert.equal(readFileSync(target, 'utf8'), 'ORIGINAL', `${path} was written through`);
  assert.ok(lstatSync(path).isFile(), `${path} is a regular file`);
}

const run = (script, ...args) => new Promise((done) => {
  execFile(process.execPath, [join(SCRIPTS, script), ...args], { cwd: SCRIPTS, encoding: 'utf8', timeout: 120000 }, (err, stdout, stderr) => done({ code: err ? err.code : 0, stdout, stderr }));
});

/** Each check that keeps its out folder, and how it is run on mockup m. */
const CHECKS = {
  'inventory.mjs': (m) => [m],
  'spill-check.mjs': (m) => ['--mockup', m],
  'quality-check.mjs': (m) => ['--mockup', m],
  'visual-diff.mjs': (m) => ['--mockup', m, '--app', served.base],
};
/** The files each writes in .mockup-engine. */
const WRITES = {
  'inventory.mjs': ['inventory.json', 'inventory.md'],
  'spill-check.mjs': ['spill.json'],
  'quality-check.mjs': ['quality/mockup/report.json', 'quality/mockup/report.md'],
  'visual-diff.mjs': ['diff/report.json', 'diff/report.md', ...['mockup', 'app', 'diff'].map((n) => `diff/${SLUG}/${n}.png`)],
};

for (const [script, args] of Object.entries(CHECKS)) {
  test(`${script} replaces a report path that is a link: its target keeps ORIGINAL`, { timeout: 180000 }, async () => {
    const { m, elsewhere } = scratch(`replace-${script}`);
    const planted = WRITES[script].map((file) => {
      const path = join(m, '.mockup-engine', file);
      mkdirSync(join(path, '..'), { recursive: true });
      return [path, plant(path, elsewhere)];
    });
    const r = await run(script, ...args(m));
    assert.notEqual(r.code, 2, r.stdout + r.stderr);
    for (const [path, target] of planted) replaced(path, target);
  });

  test(`${script} exits 2 when .mockup-engine is a link, naming it, and changes nothing where it points`, { timeout: 180000 }, async () => {
    const { m, elsewhere } = scratch(`refuse-${script}`);
    for (const file of WRITES[script]) {
      mkdirSync(join(elsewhere, file, '..'), { recursive: true });
      writeFileSync(join(elsewhere, file), 'ORIGINAL');
    }
    const before = readdirSync(elsewhere, { recursive: true }).sort();
    const link = join(m, '.mockup-engine');
    symlinkSync(elsewhere, link);
    const r = await run(script, ...args(m));
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.ok(r.stderr.includes(`${link} is a symbolic link: no report is written through it`), r.stderr);
    assert.deepEqual(readdirSync(elsewhere, { recursive: true }).sort(), before);
    for (const file of WRITES[script]) assert.equal(readFileSync(join(elsewhere, file), 'utf8'), 'ORIGINAL', file);
  });
}

test('visual-diff.mjs --app exits 2 before any capture when a case folder is a link', { timeout: 180000 }, async () => {
  const { m, elsewhere } = scratch('case-folder');
  mkdirSync(join(m, '.mockup-engine/diff'), { recursive: true });
  const link = join(m, '.mockup-engine/diff', SLUG);
  symlinkSync(elsewhere, link);
  const r = await run('visual-diff.mjs', ...CHECKS['visual-diff.mjs'](m));
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.ok(r.stderr.includes(`${link} is a symbolic link: no report is written through it`), r.stderr);
  assert.deepEqual(readdirSync(elsewhere), []);
});

test('a mockup reached through a link, and an --out outside the mockup reached through one, run as before', { timeout: 180000 }, async () => {
  const { dir, m } = scratch('allowed');
  const elsewhere = join(dir, 'outside');
  mkdirSync(elsewhere);
  symlinkSync(m, join(dir, 'm-link'));
  symlinkSync(elsewhere, join(dir, 'out-link'));
  const a = await run('inventory.mjs', join(dir, 'm-link'));
  assert.notEqual(a.code, 2, a.stdout + a.stderr);
  assert.ok(existsSync(join(m, '.mockup-engine/inventory.json')));
  const b = await run('inventory.mjs', m, '--out', join(dir, 'out-link'));
  assert.notEqual(b.code, 2, b.stdout + b.stderr);
  assert.ok(existsSync(join(elsewhere, 'inventory.json')));
});

test('the report writers replace a report path that is a link', () => {
  const writers = {
    quality: (out) => writeQualityReport(out, [], { target: 'mockup', source: 'm', warnings: 'summary' }),
    baseline: (out) => writeBaselineReport(out, [], { baseline: 'b', maxMismatchPercent: 0 }),
    app: (out) => writeAppReport(out, [], { appBase: 'http://localhost', maxMismatch: 0 }),
  };
  for (const [name, write] of Object.entries(writers)) {
    const { m, elsewhere } = scratch(`writer-${name}`);
    const planted = ['report.json', 'report.md'].map((f) => [join(m, f), plant(join(m, f), elsewhere)]);
    write(m);
    for (const [path, target] of planted) replaced(path, target);
  }
});

test('outDirRefusal refuses a folder reached through a link in the mockup, naming the link; a real one is fine', () => {
  const { m, elsewhere } = scratch('emptied');
  const out = join(m, '.mockup-engine/dom-oracle');
  const ctx = { mockupDir: m, cwd: join(TMP, 'none'), home: join(TMP, 'none') };
  assert.equal(outDirRefusal(out, ctx), null);
  symlinkSync(elsewhere, join(m, '.mockup-engine'));
  assert.ok(outDirRefusal(out, ctx)?.includes(`${join(m, '.mockup-engine')} is a symbolic link`), String(outDirRefusal(out, ctx)));
});

test('outDirRefusal names the link when the out folder and the mockup are spelled differently', () => {
  const { dir, m, elsewhere } = scratch('spelled');
  symlinkSync(elsewhere, join(m, '.mockup-engine'));
  symlinkSync(m, join(dir, 'm-link'));
  const ctx = { cwd: join(TMP, 'none'), home: join(TMP, 'none') };
  for (const [mockupDir, out] of [[m, join(dir, 'm-link')], [join(dir, 'm-link'), m]]) {
    const link = join(out, '.mockup-engine');
    assert.ok(outDirRefusal(join(link, 'gate'), { ...ctx, mockupDir })?.includes(`${link} is a symbolic link`), link);
  }
});

/** Copies the fixture with its screen and viewport renamed. */
function renamed(name, names) {
  const s = scratch(name);
  const file = join(s.m, 'mockup.config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  if (names.screen) config.screens[0].name = names.screen;
  if (names.viewport) config.viewports[0].name = names.viewport;
  writeFileSync(file, JSON.stringify(config));
  return s;
}

for (const script of ['dom-oracle.mjs', 'visual-diff.mjs']) {
  test(`${script} exits 2 on a config whose names climb out of the report folder, writing nothing there`, { timeout: 180000 }, async () => {
    for (const names of [{ screen: '../evil/x' }, { viewport: '/../../../../elsewhere' }]) {
      const { m, elsewhere } = renamed(`climb-${script}-${Object.keys(names)}`, names);
      mkdirSync(join(m, '.mockup-engine/evil/x--default--desktop'), { recursive: true });
      const path = join(m, '.mockup-engine/evil/x--default--desktop/mockup.html');
      const target = plant(path, elsewhere);
      const r = await run(script, '--mockup', m, '--app', served.base);
      assert.equal(r.code, 2, r.stdout + r.stderr);
      assert.match(r.stderr, /holds a \/ or \\, and it is part of a file name/);
      assert.equal(readFileSync(target, 'utf8'), 'ORIGINAL');
      assert.deepEqual(readdirSync(elsewhere), ['target-0']);
    }
  });
}

test('visual-diff.mjs --write-baseline replaces a PNG path that is a link, and exits 2 on a folder that is one', { timeout: 180000 }, async () => {
  const { m, elsewhere } = scratch('write-baseline');
  mkdirSync(join(m, 'baseline'));
  const png = join(m, 'baseline', `${SLUG}.png`);
  const target = plant(png, elsewhere);
  const a = await run('visual-diff.mjs', '--mockup', m, '--write-baseline', join(m, 'baseline'));
  assert.equal(a.code, 0, a.stdout + a.stderr);
  replaced(png, target);
  const link = join(m, 'linked');
  symlinkSync(elsewhere, link);
  const b = await run('visual-diff.mjs', '--mockup', m, '--write-baseline', link);
  assert.equal(b.code, 2, b.stdout + b.stderr);
  assert.ok(b.stderr.includes(`${link} is a symbolic link: no report is written through it`), b.stderr);
  assert.deepEqual(readdirSync(elsewhere), ['target-0']);
});

test('outDirRefusal names a link that points back at the mockup, or at the folder holding it', () => {
  const { dir, m } = scratch('back');
  const link = join(m, '.mockup-engine');
  const ctx = { mockupDir: m, cwd: join(TMP, 'none'), home: join(TMP, 'none') };
  for (const [to, out] of [[m, join(link, 'gate')], [dir, join(link, 'm/gate')]]) {
    symlinkSync(to, link);
    assert.ok(outDirRefusal(out, ctx)?.includes(`${link} is a symbolic link`), `${to}: ${outDirRefusal(out, ctx)}`);
    rmSync(link);
  }
});

// macOS and Windows disks ignore case by default: there M and m are one folder.
test('outDirRefusal names the link when the mockup is spelled in another case, where the disk ignores case', () => {
  const { dir, m, elsewhere } = scratch('case');
  symlinkSync(elsewhere, join(m, '.mockup-engine'));
  const other = join(dir, 'M');
  const link = join(existsSync(other) ? other : m, '.mockup-engine');
  assert.ok(outDirRefusal(join(link, 'gate'), { mockupDir: m, cwd: join(TMP, 'none'), home: join(TMP, 'none') })?.includes(`${link} is a symbolic link`), link);
});
