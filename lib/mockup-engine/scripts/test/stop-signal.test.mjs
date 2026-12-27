/**
 * stop-signal.test.mjs: a check of the pre-client pass stopped while its browser is open exits with
 * the signal's code (128 and its number), never 1 (checked, and failed), and leaves no report:
 * lib/args.mjs exitOnSignal. Playwright's own handlers only close the browser, and every page then
 * read as failed.
 * Run: node --test test/stop-signal.test.mjs   (from scripts/)
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const TMP = mkdtempSync(join(tmpdir(), 'stop-signal-'));
let server, reached;

before(async () => {
  // The mockup's page asks for a script this server never answers, so a check is held inside a page
  server = createServer(() => reached());
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  writeFileSync(join(TMP, 'mockup.config.json'), JSON.stringify({ viewports: [{ name: 'desktop', width: 800, height: 600 }], screens: [{ name: 'p', page: 'p.html', route: '/p' }] }));
  writeFileSync(join(TMP, 'p.html'), `<!doctype html><html lang="en"><head><title>p</title><script src="http://127.0.0.1:${server.address().port}/held.js"></script></head><body><p>Held</p></body></html>`);
  for (const dir of ['docs', 'baseline']) mkdirSync(join(TMP, dir));
  writeFileSync(join(TMP, 'baseline/p--default--desktop.png'), PNG.sync.write(new PNG({ width: 800, height: 600 })));
  writeFileSync(join(TMP, 'docs/behaviours.json'), JSON.stringify([{ id: 'p', page: 'p.html', expect: [{ text: 'Held' }] }]));
});
after(() => { server.closeAllConnections(); server.close(); rmSync(TMP, { recursive: true, force: true }); });

/** Runs a check until its page asks for the held script, then sends it signal; resolves to { code, signal, out }. */
async function stopped(script, args, signal) {
  const child = spawn(process.execPath, [join(SCRIPTS, `${script}.mjs`), '--mockup', TMP, ...args.map((a) => a.replace('PORT', server.address().port))], { cwd: TMP });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  reached = () => child.kill(signal);
  const guard = setTimeout(() => child.kill('SIGKILL'), 120000);
  const [code, by] = await new Promise((done) => child.on('close', (...end) => done(end)));
  clearTimeout(guard);
  return { code, by, out };
}

const CASES = [
  ['spill-check', [], 'SIGTERM', 143, '.mockup-engine/spill.json'],
  ['spill-check', [], 'SIGINT', 130, '.mockup-engine/spill.json'],
  ['spill-check', [], 'SIGHUP', 129, '.mockup-engine/spill.json'],
  ['quality-check', [], 'SIGTERM', 143, '.mockup-engine/quality/mockup/report.md'],
  ['inventory', [], 'SIGTERM', 143, '.mockup-engine/inventory.json'],
  ['check-behaviours', [], 'SIGTERM', 143, null],
  ['visual-diff', ['--write-baseline', join(TMP, 'pngs')], 'SIGTERM', 143, null],
  ['visual-diff', ['--baseline', join(TMP, 'baseline'), '--allow-missing-baseline', '--out', join(TMP, 'diff')], 'SIGTERM', 143, 'diff/report.md'],
  ['visual-diff', ['--app', 'http://127.0.0.1:PORT', '--out', join(TMP, 'app-diff')], 'SIGTERM', 143, 'app-diff/report.md'],
];
for (const [script, args, signal, code, report] of CASES) {
  test(`${script} ${args[0] ?? ''} stopped by ${signal} exits ${code}${report ? ' and writes no report' : ''}`, { timeout: 180000 }, async () => {
    const r = await stopped(script, args, signal);
    assert.deepEqual({ code: r.code, by: r.by }, { code, by: null }, r.out);
    if (report) assert.equal(existsSync(join(TMP, report)), false, report);
  });
}
