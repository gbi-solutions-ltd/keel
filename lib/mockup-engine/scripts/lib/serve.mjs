/**
 * serve.mjs: a read-only static server for a mockup folder on 127.0.0.1 and a free port, so pages
 * load over HTTP (fetch and localStorage behave as in a browser, unlike file://). Used by every
 * script that loads the mockup: visual-diff.mjs (every mode), check-behaviours.mjs,
 * quality-check.mjs, dom-oracle.mjs, inventory.mjs, spill-check.mjs and direction.mjs (preview).
 * A malformed percent escape in a URL is a 400. A request for another Host is a 403, so a site that
 * points its own name at 127.0.0.1 reads nothing. A symbolic link out of the mockup is a 404,
 * and so is .mockup-engine/, however it is spelled: what the checks write there is not for the
 * mockup's pages to read.
 */
import { readFileSync, existsSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, normalize, extname, resolve, sep } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff' };

/** Resolves to { server, base } once listening; base has no trailing slash. */
export function serveMockup(dir) {
  const root = resolve(dir);
  let hosts; // set once listening: the address is gone again while the server closes
  const server = createServer((req, res) => {
    if (!hosts.includes(req.headers.host)) { res.writeHead(403).end(); return; }
    let path;
    // A malformed escape (%zz) is that request's fault: 400, and the server keeps serving
    try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root + sep) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    // Both by where they really are, for a disk may take another spelling of a name for the same one.
    // What cannot be placed is in neither, though it opens: a file's resource fork on macOS
    const isIn = (dir) => { try { return realpathSync.native(file).startsWith(realpathSync.native(dir) + sep); } catch { return false; } };
    if (!isIn(root) || isIn(join(root, '.mockup-engine'))) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(readFileSync(file));
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    r({ server, base: `http://${hosts[0]}` });
  }));
}
