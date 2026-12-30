/**
 * stop-signal.test.mjs: a check of the pre-client pass stopped while its browser is open exits with
 * the signal's code (128 and its number), never 1 (checked, and failed), and leaves no report:
 * lib/args.mjs exitOnSignal. Playwright's own handlers only close the browser, and every page then
 * read as failed. check-mockup.mjs passes the signal on to the checks it runs, and waits for them;
 * the reader of a mockup's code ends with the command that asked it.
 * Run: node --test test/stop-signal.test.mjs   (from scripts/)
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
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

const processes = () => spawnSync('ps', ['-A', '-o', 'pid=,ppid=,args='], { encoding: 'utf8' }).stdout.split('\n')
  .map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map(([, pid, ppid, args]) => ({ pid: Number(pid), ppid: Number(ppid), args }));
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

for (const [signal, code] of [['SIGTERM', 143], ['SIGINT', 130]]) {
  test(`check-mockup stopped by ${signal} exits ${code} once the checks it runs have ended, and starts no other`, { timeout: 180000 }, async () => {
    const r = await stopped('check-mockup', [], signal);
    const left = processes().filter((p) => p.args.includes(TMP));
    for (const p of left) process.kill(p.pid, 'SIGKILL');
    assert.deepEqual({ code: r.code, by: r.by }, { code, by: null }, r.out);
    assert.deepEqual(left.map((p) => p.args), []);
    assert.doesNotMatch(r.out, /checks:/);
  });
}

test('a command stopped while a mockup\'s script runs without end leaves no reader and no browser', { timeout: 120000 }, async () => {
  const m = join(TMP, 'endless');
  mkdirSync(join(m, 'data'), { recursive: true });
  writeFileSync(join(m, 'mockup.config.json'), '{}');
  writeFileSync(join(m, 'data/fixtures.js'), 'for (;;) {}');
  const child = spawn(process.execPath, [join(SCRIPTS, 'inventory.mjs'), '--mockup', m], { stdio: 'ignore' });
  const closed = new Promise((done) => child.on('close', done));
  let tree = [];
  // the reader, then the browser under it
  while (tree.length < 2 && child.exitCode === null) {
    await pause(100);
    const all = processes();
    const reader = all.filter((p) => p.ppid === child.pid);
    tree = [...reader, ...all.filter((p) => reader.some((x) => x.pid === p.ppid))];
  }
  child.kill('SIGTERM');
  await closed;
  const alive = () => processes().filter((p) => tree.some((t) => t.pid === p.pid && t.args === p.args));
  for (let i = 0; i < 100 && alive().length; i += 1) await pause(100);
  const left = alive();
  for (const p of left) process.kill(p.pid, 'SIGKILL');
  assert.equal(tree.length >= 2, true, 'the reader and its browser were seen');
  assert.deepEqual(left.map((p) => p.args.slice(0, 120)), []);
});
