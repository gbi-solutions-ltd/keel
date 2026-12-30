/**
 * serve.test.mjs: lib/serve.mjs, the static server the checks load a mockup through. A malformed
 * percent escape in a URL is a 400 for that request, not a crash of the server (B12). It answers
 * only its own address, and serves nothing outside the mockup through a symbolic link. No browser.
 * Run: node --test test/serve.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from 'node:net';
import { once } from 'node:events';
import { execFileSync, spawn } from 'node:child_process';
import { serveMockup } from '../lib/serve.mjs';

/** A raw GET, so the path goes out exactly as written (fetch would normalise it), as does a Host. */
const get = (base, path, headers = {}) => new Promise((done, failed) => {
  const u = new URL(base);
  const req = request({ host: u.hostname, port: u.port, path, method: 'GET', headers }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => done({ status: res.statusCode, body }));
  });
  req.on('error', failed);
  req.end();
});

// The server runs in a child, as in a check: a throw in its handler kills that process, and the
// test sees the request fail instead of hanging on it.
const SERVE = new URL('../lib/serve.mjs', import.meta.url).href;
function child(dir) {
  const p = spawn(process.execPath, ['--input-type=module', '-e', `const { serveMockup } = await import(${JSON.stringify(SERVE)}); const { base } = await serveMockup(${JSON.stringify(dir)}); console.log(base);`]);
  return new Promise((done) => p.stdout.once('data', (d) => done({ p, base: String(d).trim() })));
}

test('a malformed % in a URL is a 400, and the server keeps serving (B12)', { timeout: 120000 }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'serve-'));
  mkdirSync(join(tmp, 'pages'));
  writeFileSync(join(tmp, 'pages/a.html'), '<p>a</p>');
  const { p, base } = await child(tmp);
  try {
    const bad = await get(base, '/pages/%zz.html').catch((e) => ({ status: `request failed: ${e.code}` }));
    assert.equal(bad.status, 400);
    const ok = await get(base, '/pages/a.html');
    assert.equal(ok.status, 200);
    assert.equal(ok.body, '<p>a</p>');
    assert.equal((await get(base, '/pages/missing.html')).status, 404);
    assert.equal((await get(base, '/../etc/passwd')).status, 404);
  } finally {
    p.kill();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('only its own address is answered: another Host is a 403 with no content', { timeout: 120000 }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'serve-'));
  writeFileSync(join(tmp, 'a.html'), '<p>a</p>');
  const { p, base } = await child(tmp);
  const { port } = new URL(base);
  try {
    for (const host of ['evil.example', `evil.example:${port}`, '127.0.0.1:1', '127.0.0.1']) assert.deepEqual(await get(base, '/a.html', { host }), { status: 403, body: '' }, host);
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`]) assert.deepEqual(await get(base, '/a.html', { host }), { status: 200, body: '<p>a</p>' }, host);
  } finally {
    p.kill();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a link out of the mockup is a 404; a link inside it, and a mockup reached through one, are served', { timeout: 120000 }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'serve-'));
  const m = join(tmp, 'm');
  // m-beside shares the mockup's name as a prefix, and is outside it all the same
  for (const dir of ['m/pages', 'm-beside']) mkdirSync(join(tmp, dir), { recursive: true });
  writeFileSync(join(m, 'pages/a.html'), '<p>a</p>');
  writeFileSync(join(tmp, 'm-beside/secret.txt'), 'secret');
  symlinkSync(join(tmp, 'm-beside/secret.txt'), join(m, 'out.txt'));
  symlinkSync(join(tmp, 'm-beside'), join(m, 'dir'));
  symlinkSync(join(m, 'pages/a.html'), join(m, 'in.html'));
  // what a check wrote about the mockup, by its own path and by a link
  mkdirSync(join(m, '.mockup-engine'));
  writeFileSync(join(m, '.mockup-engine/a.log'), 'log');
  symlinkSync(join(m, '.mockup-engine/a.log'), join(m, 'log.txt'));
  symlinkSync(m, join(tmp, 'm-link'));
  const { p, base } = await child(join(tmp, 'm-link'));
  try {
    for (const path of ['/out.txt', '/dir/secret.txt', '/.mockup-engine/a.log', '/.Mockup-Engine/a.log', '/log.txt']) assert.deepEqual(await get(base, path), { status: 404, body: '' }, path);
    for (const path of ['/in.html', '/pages/a.html']) assert.deepEqual(await get(base, path), { status: 200, body: '<p>a</p>' }, path);
  } finally {
    p.kill();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a file that opens and cannot be placed is a 404, and the server keeps serving', { timeout: 120000 }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'serve-'));
  writeFileSync(join(tmp, 'a.html'), '<p>a</p>');
  // on macOS a file's resource fork, and on Linux the server's own input, a pipe
  if (process.platform === 'darwin') execFileSync('xattr', ['-w', 'com.apple.ResourceFork', 'fork', join(tmp, 'a.html')]);
  symlinkSync('/dev/stdin', join(tmp, 'in'));
  const { p, base } = await child(tmp);
  try {
    for (const path of ['/a.html/..namedfork/rsrc', '/in']) assert.deepEqual(await get(base, path).catch((e) => e.code), { status: 404, body: '' }, path);
    assert.equal((await get(base, '/a.html')).status, 200);
  } finally {
    p.kill();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('the checks\' folder is a 404 however the mockup spelled it, and a folder whose name starts with two dots is served', { timeout: 120000 }, async () => {
  // On a disk that ignores case these are one folder, and the checks write into the mockup's own
  for (const own of ['.Mockup-Engine', '.moc\u212aup-engine']) {
    const m = mkdtempSync(join(tmpdir(), 'serve-'));
    for (const d of [own, '..img', '.mockup-engine', '.mockup-engine-notes']) mkdirSync(join(m, d), { recursive: true });
    writeFileSync(join(m, '.mockup-engine/a.log'), 'log');
    for (const d of ['..img', '.mockup-engine-notes']) writeFileSync(join(m, d, 'a.html'), '<p>a</p>');
    const { p, base } = await child(m);
    try {
      for (const d of ['.mockup-engine', '.Mockup-Engine', encodeURIComponent(own)]) assert.deepEqual(await get(base, `/${d}/a.log`), { status: 404, body: '' }, `${own}: ${d}`);
      for (const d of ['..img', '.mockup-engine-notes']) assert.deepEqual(await get(base, `/${d}/a.html`), { status: 200, body: '<p>a</p>' }, d);
    } finally {
      p.kill();
      rmSync(m, { recursive: true, force: true });
    }
  }
});

// Begun, for Node 26 closes a connection that has sent nothing yet as the server closes
test('a request begun before the server closes is still answered', { timeout: 120000 }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'serve-'));
  writeFileSync(join(tmp, 'a.html'), '<p>a</p>');
  const { server, base } = await serveMockup(tmp);
  const { host, port } = new URL(base);
  const socket = connect(port, '127.0.0.1');
  try {
    const [[accepted]] = await Promise.all([once(server, 'connection'), once(socket, 'connect')]);
    socket.write('GET /a.html HTTP/1.1\r\n');
    while (accepted.bytesRead === 0) await new Promise((r) => setTimeout(r, 5));
    server.close();
    socket.write(`Host: ${host}\r\nConnection: close\r\n\r\n`);
    const [reply] = await once(socket, 'data', { signal: AbortSignal.timeout(5000) });
    assert.match(String(reply), /^HTTP\/1\.1 200 /);
  } finally {
    socket.destroy();
    rmSync(tmp, { recursive: true, force: true });
  }
});
