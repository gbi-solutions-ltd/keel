/**
 * mockup-code.test.mjs: a mockup's own JavaScript, which may be someone else's, runs in the browser
 * and never in node: code in the fixtures, strings, icon table or shell that would reach node's
 * process writes nothing, and asks the network for nothing.
 * Run: node --test test/mockup-code.test.mjs   (from scripts/)
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import dgram from 'node:dgram';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFixtures, readMockupCode } from '../lib/fixtures.mjs';

const SCRIPTS = fileURLToPath(new URL('..', import.meta.url));
const TMP = mkdtempSync(join(tmpdir(), 'mockup-code-'));
after(() => rmSync(TMP, { recursive: true, force: true }));

/** An expression that writes file through whatever of node's it can reach, and asks url for a page. */
const reach = (file, url) => `(function () {
  const hit = (F) => F('return process')().getBuiltinModule('fs').appendFileSync(${JSON.stringify(file)}, 'ran');
  const names = [() => this, () => window, () => MK, () => MK.strings, () => MK.shell, () => MK.component, () => location, () => console, () => console.log];
  for (const o of names) { try { hit(o().constructor.constructor); } catch (e) {} }
  import('x').catch((e) => hit(e.constructor.constructor)).catch(() => {});
  try { fetch(${JSON.stringify(url)}, { mode: 'no-cors' }).catch(() => {}); new Image().src = ${JSON.stringify(url)}; } catch (e) {}
}).call(this)`;

/** A mockup whose files each run code(name), beside what the scripts want from them. */
function mockup(name, code) {
  const m = join(TMP, name);
  for (const d of ['data', 'strings', 'components', 'pages']) mkdirSync(join(m, d), { recursive: true });
  writeFileSync(join(m, 'mockup.config.json'), JSON.stringify({
    project: { name: 'Orders', contract: { source: 'drafted', path: 'api/openapi.yaml' } },
    screens: [{ name: 'list', route: '/pages/list.html', title: 'List' }],
  }));
  mkdirSync(join(m, 'api'));
  writeFileSync(join(m, 'api/openapi.yaml'), 'openapi: 3.1.0\ninfo: { title: Orders, version: "1" }\npaths: {}\ncomponents:\n  schemas:\n    Order: { type: object, x-mockup-fixture: "orders[]", properties: { id: { type: string } } }\n');
  writeFileSync(join(m, 'pages/list.html'), '<!doctype html><title>List</title><h1>List</h1>');
  writeFileSync(join(m, 'data/fixtures.js'), `${code('fixtures')};\nwindow.FIXTURES = { orders: [{ id: 'a' }] };\n`);
  writeFileSync(join(m, 'strings/en.js'), `${code('strings')};\nMK.strings('en', { 'a.title': 'Title' });\n`);
  writeFileSync(join(m, 'components/Icon.js'), `const ICON_PATHS = { tick: (${code('icons')}, '<path d="M0 0"/>') };\n`);
  writeFileSync(join(m, 'components/AppLayout.js'), `${code('nav')};\nMK.shell({ nav: [{ label: 'Orders', route: '/orders' }] });\n`);
  return m;
}
const run = (script, args) => new Promise((done) => {
  const p = spawn(process.execPath, [join(SCRIPTS, script), ...args]);
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code) => done({ code, out }));
});

test('code in a mockup reaches nothing of node and no network, from every script that reads it', { timeout: 180000 }, async () => {
  const asked = [];
  const server = http.createServer((req, res) => { asked.push(req.url); res.end(''); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const at = (name) => join(TMP, `ran-${name}`);
  const m = mockup('hostile', (name) => reach(at(name), `http://127.0.0.1:${server.address().port}/${name}`));
  const app = join(TMP, 'app');
  mkdirSync(app);
  const ran = () => readdirSync(TMP).filter((f) => f.startsWith('ran-'));
  try {
    for (const part of ['fixtures', 'icons', 'nav', 'strings']) {
      const r = await run('import-mockup.mjs', ['--mockup', m, '--app', app, '--only', part]);
      assert.equal(r.code, 0, `${part}: ${r.out}`);
      assert.deepEqual(ran(), [], `import-mockup --only ${part}`);
    }
    await run('inventory.mjs', ['--mockup', m]);
    assert.deepEqual(ran(), [], 'inventory');
    const s = await run('signoff.mjs', [m, '--by', 'Someone', '--date', '2026-12-28']);
    assert.match(s.out, /orders/, 'the sign-off read the fixtures');
    assert.deepEqual(ran(), [], 'signoff');
    assert.deepEqual(asked, []);
  } finally {
    server.close();
  }
});

test('nothing leaves the page by WebRTC either, over TCP or UDP, however long the page holds the read open', { timeout: 60000 }, async () => {
  const asked = [];
  const tcp = net.createServer((s) => { asked.push('tcp'); s.on('error', () => {}); s.destroy(); });
  await new Promise((r) => tcp.listen(0, '127.0.0.1', r));
  const udp = dgram.createSocket('udp4').on('message', () => asked.push('udp'));
  await new Promise((r) => udp.bind(0, '127.0.0.1', r));
  const src = `const a = new RTCPeerConnection({ iceServers: [{ urls: 'turn:127.0.0.1:${tcp.address().port}?transport=tcp', username: 'u', credential: 'c' }] });
    const b = new RTCPeerConnection();
    a.createDataChannel('d');
    let held = 'not connected';
    (async () => {
      await a.setLocalDescription(await a.createOffer());
      await b.setRemoteDescription(a.localDescription);
      await b.setLocalDescription(await b.createAnswer());
      await a.setRemoteDescription(b.localDescription);
      await a.addIceCandidate({ candidate: 'candidate:1 1 udp 2122260223 127.0.0.1 ${udp.address().port} typ host', sdpMLineIndex: 0 });
      held = 'tried';
    })();
    const { stringify } = JSON;
    JSON.stringify = () => new Promise((r) => setTimeout(() => r(stringify({ value: held })), 2500));
    throw 1; // so that what answers is the page's own stringify`;
  try {
    const value = await new Promise((done, fail) => {
      const p = spawn(process.execPath, [join(SCRIPTS, 'lib/mockup-code.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });
      let out = '';
      p.stdout.on('data', (d) => { out += d; });
      p.on('close', () => { try { done(JSON.parse(out).value); } catch (e) { fail(e); } });
      p.stdin.end(JSON.stringify({ reader: 'shapes', input: src }));
    });
    assert.equal(value, 'tried');
    assert.deepEqual(asked, []);
  } finally {
    tcp.close();
    udp.close();
  }
});

test('the page gathers no address over UDP, so a datagram has nowhere to leave from as the browser closes', () => {
  const src = `const got = []; let state;
    const a = new RTCPeerConnection();
    a.onicecandidate = (e) => { if (e.candidate?.candidate) got.push(e.candidate.candidate); };
    a.createDataChannel('d');
    a.createOffer().then((o) => a.setLocalDescription(o));
    const { stringify } = JSON;
    JSON.stringify = () => new Promise((done) => {
      a.onicegatheringstatechange = () => { if (a.iceGatheringState === 'complete') done(stringify({ value: { state: 'gathered', got } })); };
    });
    throw 1;`;
  assert.deepEqual(readMockupCode('shapes', src), { state: 'gathered', got: [] });
});

test('the values come back, and a file that cannot give them says why', () => {
  const m = mockup('honest', () => '0');
  assert.deepEqual(readFixtures(m), { orders: [{ id: 'a' }] });
  const fixtures = (src) => { writeFileSync(join(m, 'data/fixtures.js'), src); return () => readFixtures(m); };
  assert.throws(fixtures('window.FIXTURES = { rows: [{ when: new Date(0) }] };'), /^Error: FIXTURES\.rows\[0\]\.when: not plain JSON/);
  assert.throws(fixtures('window.FIXTURES = { a: { b: NaN } };'), /FIXTURES\.a\.b: not plain JSON/);
  assert.throws(fixtures('window.FIXTURES = { a: [1, undefined] };'), /FIXTURES\.a\[1\]: not plain JSON/);
  assert.throws(fixtures('window.FIXTURES = { a: -0 };'), /FIXTURES\.a: not plain JSON/);
  assert.throws(fixtures('window.FIXTURES = { f: () => 1 };'), /FIXTURES\.f: not plain JSON/);
  assert.throws(fixtures('class Row {}\nwindow.FIXTURES = { r: new Row() };'), /FIXTURES\.r: not plain JSON/);
  assert.throws(fixtures('window.FIXTURES = [];'), /does not set window\.FIXTURES to an object/);
  assert.throws(fixtures('const x = 1;'), /does not set window\.FIXTURES to an object/);
  assert.throws(fixtures('window.FIXTURES = nothing;'), /nothing is not defined/);
  assert.throws(fixtures("throw 'no rows';"), /^Error: no rows$/);
  assert.throws(fixtures('throw null;'), /^Error: null$/);
  assert.throws(fixtures('throw new Error();'), /^Error: Error$/, 'no message: its name');
  assert.throws(fixtures('window.FIXTURES = 3;'), /does not set window\.FIXTURES to an object/);
  assert.deepEqual(fixtures("const o = Object.create(null); o.a = 1; window.FIXTURES = { o };")(), { o: { a: 1 } });
  assert.throws(() => readFixtures(join(TMP, 'nowhere')), /^Error: data\/fixtures\.js not found$/);
  // there is no storage to read, and a file may ask first
  for (const s of ['localStorage', 'sessionStorage']) {
    assert.deepEqual(fixtures(`window.FIXTURES = { a: typeof ${s} !== 'undefined' ? ${s}.length : 'none' };`)(), { a: 'none' });
    assert.deepEqual(readMockupCode('nav', `MK.shell({ nav: [typeof ${s}, typeof globalThis.${s}] });`), ['undefined', 'undefined']);
    assert.deepEqual(readMockupCode('nav', `if (typeof ${s} === 'undefined') ${s} = { a: 1 };\nMK.shell({ nav: [${s}] });`), [{ a: 1 }]);
  }
  assert.throws(fixtures('const a = {}; a.self = a; window.FIXTURES = a;'), /circular/);
  assert.deepEqual(fixtures('var rows = 1;\nfunction rows() {}\nvar window = window;\nwindow.FIXTURES = { rows };')(), { rows: 1 });
  assert.throws(fixtures('window.FIXTURES = {'), /Unexpected token|Unexpected end/);
  // a file may declare the names it is given, as a page's own script may
  assert.deepEqual(readMockupCode('nav', "'use strict';\nconst { MK } = window;\nconst document = 1;\nMK.shell({ nav: [{ route: '/a' }] }); // the menu"), [{ route: '/a' }]);
  assert.equal(readMockupCode('nav', 'MK.component("x", () => document.body.append(MK.icons.tick()));'), null);
  assert.deepEqual(readMockupCode('nav', "MK.shell({ nav: [{ label: `Orders${MK.t('n')}` }] });"), [{ label: 'Orders' }]);
  assert.throws(() => readMockupCode('nav', 'MK.shell({ nav: [{ show: () => true }] });'), /nav\[0\]\.show: not plain JSON/);
  assert.throws(() => readMockupCode('nav', 'boom();'), /components\/AppLayout\.js could not be evaluated with a stub MK to read its nav: boom is not defined/);
  assert.throws(() => readMockupCode('nav', "throw 'no menu';"), /to read its nav: no menu$/);
  assert.throws(() => readMockupCode('nav', 'throw new Error();'), /to read its nav: Error$/);
  // the shell's own stand-ins, so that no menu varies by machine
  assert.deepEqual(readMockupCode('nav', "MK.shell({ nav: [navigator.platform, location.search, location.href, MK.html`x`, String(document.querySelector('#menu').dataset.id), String(MK.components.Icon())] });"), ['', '', '', '', '', '']);
  assert.throws(() => readMockupCode('icons', '{ tick: 1 }'), /icon tick: ICON_PATHS value is not a string/);
  assert.throws(() => readMockupCode('strings', ["MK.strings('en', { a: undefined });"]), /strings en\.a: not plain JSON/);
  assert.deepEqual(readMockupCode('strings', ["window.MK.strings('en', { a: 'x' });"]).order, ['en']);
  assert.deepEqual(readMockupCode('strings', ["MK.strings('fr', { a: 'x' });", "MK.strings('en', { a: 'y' }); MK.strings('fr', { b: 'z' });"]), { catalogs: { fr: { a: 'x', b: 'z' }, en: { a: 'y' } }, order: ['fr', 'en'] });
});

test('shapes: what each key holds, for the inventory', () => {
  assert.deepEqual(readMockupCode('shapes', `window.FIXTURES = {
    orders: [{ id: 'a', at: '2026-01-02T03:04:05Z', day: '2026-01-02', total: 1, paid: null, lines: [] }, { id: 'b' }],
    deep: { a: { b: { c: { d: { e: 1 } } } } },
    when: new Date(0), show: () => 1,
  };`), {
    orders: { shape: '{ id: string; at: string /* ISO date */; day: string; total: number; paid: null; lines: unknown[] }[]', count: 2 },
    deep: { shape: '{ a: { b: { c: { d: object } } } }', count: 1 },
    when: { shape: '{  }', count: 1 }, show: { shape: 'function', count: 1 },
  });
  assert.deepEqual(readMockupCode('shapes', 'const x = 1;'), {});
});

test('with no browser to read it, the reason says so', () => {
  const was = process.env.PLAYWRIGHT_BROWSERS_PATH;
  process.env.PLAYWRIGHT_BROWSERS_PATH = join(TMP, 'none');
  try {
    assert.throws(() => readMockupCode('shapes', 'window.FIXTURES = {}'), /the browser that reads the mockup's code did not run: [\s\S]*Executable doesn't exist/);
  } finally {
    if (was === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    else process.env.PLAYWRIGHT_BROWSERS_PATH = was;
  }
});

test('a large file comes back whole', () => {
  const rows = "Array.from({ length: 40000 }, (_, i) => ({ id: i, name: 'a name long enough to fill a megabyte or two' }))";
  const m = mockup('large', () => '0');
  writeFileSync(join(m, 'data/fixtures.js'), `window.FIXTURES = { rows: ${rows} };`);
  assert.equal(readFixtures(m).rows.length, 40000);
});

test('what a skill has an app write from a mockup is read for classes first: Tailwind scans JSON too', () => {
  const doc = (f) => readFileSync(join(SCRIPTS, '../../../skills/convert-mockup/references', f), 'utf8');
  const m = join(TMP, 'starter');
  const app = join(TMP, 'recipe-app');
  cpSync(join(SCRIPTS, '../templates/mockup-starter'), m, { recursive: true });
  mkdirSync(join(app, 'tests'), { recursive: true });
  const [, seed] = doc('sample-backend.md').match(/`node -e "([^`]*)" > seed\/fixtures\.json`/);
  writeFileSync(join(app, 'tests/mockup-oracle.mjs'), doc('stacks/react-vite-patterns.md').match(/```js\n([^`]*mockup-oracle\.mjs[^]*?)```/)[1]);
  const run = (args) => { const r = spawnSync(process.execPath, args, { cwd: app, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
  const oracle = join(app, 'tests/mockup-oracle.json');
  const both = () => [run(['-e', seed.replaceAll('S/lib', `${SCRIPTS}lib`).replace('<mockup>', m)]), run(['tests/mockup-oracle.mjs', SCRIPTS, m])];
  for (const [status, out] of both()) assert.equal(status, 0, out);
  assert.ok(existsSync(oracle));
  rmSync(oracle);
  // a class to Tailwind 3 alone, so that what it asks is what the import asks
  const add = (f, js) => writeFileSync(join(m, f), `${readFileSync(join(m, f), 'utf8')}\n${js}\n`);
  add('data/fixtures.js', "window.FIXTURES.note = '[x1:url(../../../notes.txt)]';");
  add('strings/en-GB.js', "MK.strings('en-GB', { 'zz.note': '[x1:url(../../../notes.txt)]' });");
  for (const [status, out] of both()) { assert.equal(status, 1, out); assert.match(out, /\.json:\d+: (has a url\(\)|the class )/); }
  assert.ok(!existsSync(oracle));
});

test('nothing uses node:vm, whose contexts are no security boundary: scripts, templates, or what a skill tells an app to write', () => {
  const KEEL = join(SCRIPTS, '../../..');
  const uses = ['lib/mockup-engine/scripts', 'lib/mockup-engine/templates', 'skills'].flatMap((dir) => {
    const files = readdirSync(join(KEEL, dir), { recursive: true }).filter((f) => /\.(mjs|js|ts|tsx|vue|sh|md)$/.test(f) && !/(^|\/)(node_modules|test)\//.test(f));
    assert.ok(files.length, dir);
    return files.map((f) => join(dir, f)).filter((f) => /['"](node:)?vm['"]/.test(readFileSync(join(KEEL, f), 'utf8')));
  });
  assert.deepEqual(uses, []);
});

test('a script that never ends is stopped at the time limit, with the file named', { timeout: 120000 }, () => {
  const started = Date.now();
  assert.throws(() => readMockupCode('fixtures', 'for (;;) {}'), /^Error: data\/fixtures\.js was still running after 30 seconds: take out what never ends$/);
  assert.ok(Date.now() - started < 90000);
});

test('a script that loops once its values are read does not hold the reader up', { timeout: 120000 }, () => {
  const started = Date.now();
  assert.deepEqual(readMockupCode('fixtures', 'window.FIXTURES = { a: 1 }; setTimeout(() => { for (;;) {} });'), { a: 1 });
  assert.ok(Date.now() - started < 20000, `${Date.now() - started}ms`);
});
