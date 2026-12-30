/**
 * mockup-code.mjs: values read out of a mockup's own JavaScript, in the browser. A mockup may be
 * someone else's, and node's vm is no security boundary (its own documentation): code in a context
 * reaches process, and the machine. So the files run where a mockup runs anyway, in the pinned
 * browser, on an empty page with no network, and only JSON text comes back. What it says is the
 * mockup's to choose, whatever the readers below check: a caller checks for itself anything it uses
 * as a path, a name or code. ADR-0025.
 *
 * Its own process, so that its callers stay synchronous: readMockupCode in fixtures.mjs starts it.
 * stdin: { "reader": "fixtures" | "shapes" | "icons" | "nav" | "strings", "input": <source text, or
 * for strings one per file> }. stdout: { "value": ... } or { "error": "<why there is none>" }.
 * It ends by itself, its browser with it: LIMIT after the code starts, for code that never ends, and
 * when the command that started it is gone, since a signal that stops the command does not reach it.
 */
import './browsers-env.mjs'; // first: playwright reads its browsers path when it loads
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

/** Runs in the page: one reader over its input, as the text of { value } or { error }. */
function inPage({ reader, input }) {
  // Values that JSON would drop or change (functions, undefined, Date, NaN, -0) fail instead
  const nonJson = (v, path) => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return null;
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? null : path;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i += 1) { const r = nonJson(v[i], `${path}[${i}]`); if (r) return r; } return null; }
    if (typeof v === 'object' && Object.getPrototypeOf(v) !== null && Object.getPrototypeOf(v).constructor?.name !== 'Object') return path;
    if (typeof v === 'object') { for (const [k, x] of Object.entries(v)) { const r = nonJson(x, `${path}.${k}`); if (r) return r; } return null; }
    return path;
  };
  const json = (v, what) => {
    JSON.stringify(v); // a cycle fails here, with its own message
    const bad = nonJson(v, what);
    if (bad) throw new Error(`${bad}: not plain JSON (a function, undefined, Date, NaN or class instance), so it would not survive the import`);
    return v;
  };
  // The names a file is given stand in for the page's own, window included. eval, so that the file
  // is a script: it may declare one of those names itself, as in const { MK } = window
  const run = (src, given) => new Function(...Object.keys(given), 'return eval(arguments[arguments.length - 1])')(...Object.values(given), src);
  // An empty page refuses its storage with an error, even to typeof: here there is none
  for (const s of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, s, { value: undefined, writable: true });
  const fixturesOf = (src) => { const window = {}; run(src, { window }); return window.FIXTURES; };
  const shapeOf = (value, depth = 0) => {
    if (Array.isArray(value)) return value.length ? `${shapeOf(value[0], depth)}[]` : 'unknown[]';
    if (value === null) return 'null';
    if (typeof value === 'object') return depth > 3 ? 'object' : `{ ${Object.entries(value).map(([k, v]) => `${k}: ${shapeOf(v, depth + 1)}`).join('; ')} }`;
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return 'string /* ISO date */';
    return typeof value;
  };
  const readers = {
    fixtures(src) {
      const fx = fixturesOf(src);
      if (!fx || typeof fx !== 'object' || Array.isArray(fx)) throw new Error('data/fixtures.js does not set window.FIXTURES to an object');
      return json(fx, 'FIXTURES');
    },
    shapes: (src) => Object.fromEntries(Object.entries(fixturesOf(src) || {}).map(([k, v]) => [k, { shape: shapeOf(v), count: Array.isArray(v) ? v.length : 1 }])),
    icons(src) {
      const table = run(`(${src})`, {});
      for (const [name, markup] of Object.entries(table)) if (typeof markup !== 'string') throw new Error(`icon ${name}: ICON_PATHS value is not a string`);
      return table;
    },
    nav(src) {
      let config = null;
      const any = new Proxy(function noop() {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any, construct: () => any });
      const MK = new Proxy({
        shell: (c) => { config = c; },
        component: () => {}, html: () => '', raw: (s) => s, onRender: () => {}, href: (p) => p,
      }, { get: (t, k) => (k in t ? t[k] : any) });
      try {
        run(src, { MK, window: { MK, FIXTURES: {} }, document: any, navigator: { platform: '' }, location: { search: '', href: '' } });
      } catch (e) {
        throw new Error(`components/AppLayout.js could not be evaluated with a stub MK to read its nav: ${e?.message || e}`);
      }
      return config?.nav === undefined ? null : json(config.nav, 'nav');
    },
    strings(files) {
      const catalogs = {};
      const order = [];
      const MK = { strings: (code, table) => { if (!catalogs[code]) order.push(code); catalogs[code] = { ...catalogs[code], ...table }; } };
      for (const src of files) run(src, { MK, window: { MK } });
      for (const [code, table] of Object.entries(catalogs)) json(table, `strings ${code}`);
      return { catalogs, order };
    },
  };
  try { return JSON.stringify({ value: readers[reader](input) }); } catch (e) { return JSON.stringify({ error: String(e?.message || e) }); }
}

const LIMIT = 30; // seconds
const FILES = { fixtures: 'data/fixtures.js', shapes: 'data/fixtures.js', icons: 'components/Icon.js', nav: 'components/AppLayout.js', strings: 'a file in strings/' };
const parent = process.ppid;
const asked = JSON.parse(readFileSync(0, 'utf8'));
// process.exit, here and below: a page stuck in a loop holds browser.close() up, and Playwright's exit hook ends the browser
setInterval(() => { if (process.ppid !== parent) process.exit(1); }, 500).unref();
// offline, below, leaves WebRTC. These close it: over TCP, and over UDP, for which no address is gathered
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'] });
try {
  const page = await (await browser.newContext({ offline: true })).newPage();
  const limit = setTimeout(() => {
    process.stdout.write(JSON.stringify({ error: `${FILES[asked.reader]} was still running after ${LIMIT} seconds: take out what never ends` }), () => process.exit());
  }, LIMIT * 1000);
  const text = await page.evaluate(inPage, asked);
  clearTimeout(limit);
  process.stdout.write(text);
} finally {
  await browser.close();
}
