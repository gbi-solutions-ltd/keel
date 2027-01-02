/**
 * template.test.mjs: the engine's own parts of the backend (lib/), on a contract and tables of
 * its own, so it holds for every backend built from the template. The engine keeps this file
 * byte-identical in every example backend. Run: npm test (TEST_DATABASE_URL, see .env.example)
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildApp, readHeaders } from '../lib/app.mjs';
import { loadContract } from '../lib/contract.mjs';
import { testApp } from '../lib/testing.mjs';

const CONTRACT = `openapi: 3.1.0
info: { title: template test, version: '1' }
servers: [{ url: /api }]
security: []
paths:
  /things:
    get:
      operationId: listThings
      responses:
        '200':
          description: the things
          content: { application/json: { schema: { type: array, items: { type: string } } } }
    post:
      operationId: addThings
      responses:
        '201': { description: added }
        '409': { description: refused }
  /payments:
    post:
      operationId: pay
      security: [{ cookie: [] }]
      parameters: [{ name: Idempotency-Key, in: header, required: true, schema: { type: string } }]
      responses:
        '201': { description: paid }
        '401': { description: sign in again }
        '403': { description: forbidden }
        '409': { description: refused }
        '429': { description: too many }
  /sign-in:
    post:
      operationId: signIn
      responses:
        '204': { description: signed in }
components:
  securitySchemes:
    cookie: { type: apiKey, in: cookie, name: session }
`;

function tmp(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}
/** A POST with exactly these headers: fetch and testApp's inject each add their own. */
function send(url, headers) {
  return new Promise((done, failed) => {
    request(url, { method: 'POST', headers }, (r) => r.resume().on('end', () => done({ status: r.statusCode }))).on('error', failed).end();
  });
}
/** A backend of its own: one table, no seed, the handlers given. */
async function make(t, handlers, over = {}) {
  const dir = tmp('template-test-');
  writeFileSync(join(dir, 'openapi.yaml'), CONTRACT);
  mkdirSync(join(dir, 'migrations'));
  writeFileSync(join(dir, 'migrations', '0001_things.sql'), 'CREATE TABLE things (name text NOT NULL);');
  const b = await testApp({ contract: join(dir, 'openapi.yaml'), migrations: join(dir, 'migrations'), seed: async () => {}, handlers }, over);
  t.after(b.close);
  return b;
}
const names = async (pool) => (await pool.query('SELECT name FROM things ORDER BY name')).rows.map((r) => r.name);
function headersFile(csp) {
  const f = join(tmp('template-headers-'), 'security-headers.json');
  writeFileSync(f, JSON.stringify({ headers: { 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff' } }));
  return f;
}

// --- Static files: cache and types ------------------------------------------------------------

test('only hashed assets under /assets/ are immutable; root files, index.html and a missing asset are not', async (t) => {
  const dist = tmp('template-dist-');
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title>');
  writeFileSync(join(dist, 'assets', 'app-3f9a1c.js'), 'export {}');
  writeFileSync(join(dist, 'favicon.ico'), 'icon');
  writeFileSync(join(dist, 'robots.txt'), 'User-agent: *');
  const { app } = await make(t, {}, { staticDir: dist, headersFile: headersFile(["default-src 'self'"]) });
  const get = (url) => app.inject({ method: 'GET', url });
  assert.equal((await get('/assets/app-3f9a1c.js')).headers['cache-control'], 'public, max-age=31536000, immutable');
  for (const url of ['/favicon.ico', '/robots.txt', '/', '/index.html', '/some/route']) {
    const r = await get(url);
    assert.equal(r.statusCode, 200, url);
    assert.equal(r.headers['cache-control'], 'no-cache', url);
  }
  // As nginx answers (try_files $uri =404): an old hashed name is a 404, never index.html cached for a year.
  for (const url of ['/assets/app-0000.js', '/assets/%2e%2e/favicon.ico']) {
    const r = await get(url);
    assert.notEqual(r.headers['cache-control'], 'public, max-age=31536000, immutable', url);
    assert.doesNotMatch(r.body, /<title>app<\/title>/, `${url} is not the app's page`);
  }
  assert.equal((await get('/assets/app-0000.js')).statusCode, 404);
});

test('an app with its own sign-in keeps its client routes under /auth/: the page, not a 404', async (t) => {
  const dist = tmp('template-dist-');
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title>');
  const { app } = await make(t, {}, { staticDir: dist, headersFile: headersFile(["default-src 'self'"]), signIn: 'none' });
  for (const url of ['/auth/reset', '/auth/sign-in']) assert.match((await app.inject({ method: 'GET', url })).body, /<title>app<\/title>/, url);
});

test('static files are served with their media type, so nosniff never blocks one', async (t) => {
  const dist = tmp('template-dist-');
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title>');
  const want = {
    'm.mjs': /^text\/javascript/,
    'm.js.map': /^application\/json/,
    'robots.txt': /^text\/plain/,
    'f.woff': /^font\/woff$/,
    'f.woff2': /^font\/woff2$/,
    'f.ttf': /^font\/ttf$/,
    'f.otf': /^font\/otf$/,
    'p.jpg': /^image\/jpeg$/,
    'p.JPEG': /^image\/jpeg$/,
    'p.webp': /^image\/webp$/,
    'p.avif': /^image\/avif$/,
    'p.gif': /^image\/gif$/,
    'm.wasm': /^application\/wasm$/,
  };
  for (const f of Object.keys(want)) writeFileSync(join(dist, 'assets', f), 'x');
  const { app } = await make(t, {}, { staticDir: dist, headersFile: headersFile(["default-src 'self'"]) });
  for (const [f, type] of Object.entries(want)) assert.match((await app.inject({ method: 'GET', url: `/assets/${f}` })).headers['content-type'], type, f);
});

// --- Headers: the placeholders, as production.mjs renderHeaders fills them ---------------------

test('{origin:VAR} is the origin of the URL in VAR, or nothing when VAR is unset or a path', () => {
  const f = headersFile(["default-src 'self'", "connect-src 'self' {origin:COLLECTOR} {origin:API}"]);
  assert.equal(readHeaders(f)['Content-Security-Policy'], "default-src 'self'; connect-src 'self'");
  assert.equal(readHeaders(f, { env: { COLLECTOR: 'https://otel.example:4318/v1/traces', API: '/api' } })['Content-Security-Policy'], "default-src 'self'; connect-src 'self' https://otel.example:4318");
  assert.throws(() => readHeaders(f, { env: { COLLECTOR: 'not a url' } }), /COLLECTOR/);
});

test('{nonce}: the source is dropped from answers that carry no page, and a static build with one is refused', async (t) => {
  const f = headersFile(["default-src 'self'", "script-src 'self' {nonce} 'strict-dynamic'"]);
  assert.equal(readHeaders(f)['Content-Security-Policy'], "default-src 'self'; script-src 'self' 'strict-dynamic'");
  const { app } = await make(t, { listThings: async () => ({ status: 200, body: [] }) }, { headersFile: f });
  for (const url of ['/healthz', '/api/things']) {
    const csp = (await app.inject({ method: 'GET', url })).headers['content-security-policy'];
    assert.equal(csp, "default-src 'self'; script-src 'self' 'strict-dynamic'", url);
  }
  // A static build's page holds no nonce: a fresh one in the header, or none, blocks its scripts.
  const dist = tmp('template-dist-');
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title>');
  const contract = join(dist, 'openapi.yaml');
  writeFileSync(contract, CONTRACT);
  await assert.rejects(buildApp({ contract, pool: {}, staticDir: dist, headersFile: f }), /\{nonce\}/);
});

// --- Transactions: the default, and the savepoint for a write then a refusal -------------------

test('a refusal below 500 keeps what the handler wrote (the default, unchanged)', async (t) => {
  const { app, pool } = await make(t, {
    async addThings(ctx) {
      await ctx.db.query("INSERT INTO things VALUES ('counted')");
      ctx.fail(409, 'conflict', 'refused');
    },
  });
  assert.equal((await app.inject({ method: 'POST', url: '/api/things' })).statusCode, 409);
  assert.deepEqual(await names(pool), ['counted']);
});

test('ctx.savepoint: a refusal inside undoes its writes and its mail, and keeps the rest', async (t) => {
  const { app, pool, mail } = await make(t, {
    async addThings(ctx) {
      await ctx.db.query("INSERT INTO things VALUES ('audit')");
      await ctx.sendMail({ to: 'kept@sample.invalid', subject: 'kept', text: 'kept' });
      await ctx.savepoint(async () => {
        await ctx.db.query("INSERT INTO things VALUES ('written then refused')");
        await ctx.sendMail({ to: 'undone@sample.invalid', subject: 'undone', text: 'undone' });
        ctx.fail(409, 'conflict', 'refused');
      });
      return { status: 201 };
    },
  });
  const r = await app.inject({ method: 'POST', url: '/api/things' });
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().error.code, 'conflict');
  assert.deepEqual(await names(pool), ['audit']);
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(mail.map((m) => m.to), ['kept@sample.invalid']);
});

test('ctx.savepoint: nests, returns its value, and an SQL error inside leaves the request usable', async (t) => {
  const { app, pool } = await make(t, {
    async addThings(ctx) {
      const v = await ctx.savepoint(async () => {
        await ctx.db.query("INSERT INTO things VALUES ('outer')");
        await ctx.savepoint(async () => ctx.db.query("INSERT INTO things VALUES ('inner kept')"));
        await assert.rejects(
          ctx.savepoint(async () => {
            await ctx.db.query("INSERT INTO things VALUES ('inner undone')");
            ctx.fail(422, 'invalid', 'no');
          }),
        );
        return 'value';
      });
      assert.equal(v, 'value');
      await assert.rejects(ctx.savepoint(() => ctx.db.query('SELECT 1 / 0')), /division by zero/);
      await ctx.db.query("INSERT INTO things VALUES ('after the error')");
      return { status: 201 };
    },
  });
  assert.equal((await app.inject({ method: 'POST', url: '/api/things' })).statusCode, 201);
  assert.deepEqual(await names(pool), ['after the error', 'inner kept', 'outer']);
});

// --- Idempotency keys: what is stored, and who may see it again ---------------------------------

/** A backend with a signed-in payer: pay(key) sends one payment, and permissions can be changed. */
async function payer(t, pay, over = {}) {
  const who = { permissions: ['pay'] };
  const signIn = async (ctx) => {
    await ctx.startSession({ user_id: 'u1', name: 'Payer' });
    return { status: 204 };
  };
  const b = await make(t, { signIn, pay }, { permissionsOf: async () => who.permissions, ...over });
  const r = await b.app.inject({ method: 'POST', url: '/api/sign-in' });
  assert.equal(r.statusCode, 204);
  const headers = { cookie: r.cookies.map((c) => `${c.name}=${c.value}`).join('; '), 'x-csrf-token': r.headers['x-csrf-token'] };
  return { ...b, who, pay: (key) => b.app.inject({ method: 'POST', url: '/api/payments', headers: { ...headers, 'idempotency-key': key } }) };
}

test('a refusal is a final answer: its retry gets the same status and body, and the handler does not run again', async (t) => {
  let runs = 0;
  const { pay } = await payer(t, async (ctx) => {
    runs += 1;
    ctx.fail(409, 'insufficient_funds', 'Not enough\u0000 money', { short: 5 });
  });
  const first = await pay('k');
  const again = await pay('k');
  assert.equal(first.statusCode, 409);
  assert.equal(first.json().error.code, 'insufficient_funds');
  assert.equal(again.statusCode, 409);
  assert.equal(again.body, first.body, "byte for byte, the first request's id included");
  assert.equal(runs, 1);
});

test('a 401, 403 or 429 settles nothing: it is not stored, thrown or returned, and the same key works after', async (t) => {
  for (const status of [401, 403, 429])
    for (const thrown of [true, false]) {
      let runs = 0;
      const { pay } = await payer(t, async (ctx) => {
        runs += 1;
        if (runs > 1) return { status: 201 };
        if (thrown) ctx.fail(status, 'not_yet', 'Not yet');
        return { status };
      });
      assert.equal((await pay('k')).statusCode, status);
      assert.equal((await pay('k')).statusCode, 201, `after a ${status}`);
    }
});

test('a refusal after an SQL error is answered as before, and its key stays free', async (t) => {
  let runs = 0;
  const { pay } = await payer(t, async (ctx) => {
    runs += 1;
    await ctx.db.query('SELECT 1 / 0').catch(() => {});
    ctx.fail(409, 'conflict', 'refused');
  });
  assert.equal((await pay('k')).statusCode, 409);
  assert.equal((await pay('k')).statusCode, 409);
  assert.equal(runs, 2);
});

test('a stored answer is not replayed to a caller who has lost a permission it needed', async (t) => {
  const refused = [];
  let runs = 0;
  const { pay, who } = await payer(
    t,
    async (ctx) => {
      await ctx.need('pay');
      await ctx.can('refund'); // a question, not a gate: losing it does not block the replay
      runs += 1;
      return { status: 201 };
    },
    { onForbidden: async (_, permission) => void refused.push(permission) },
  );
  who.permissions = ['pay', 'refund'];
  assert.equal((await pay('k')).statusCode, 201);
  who.permissions = ['pay'];
  assert.equal((await pay('k')).statusCode, 201, 'only what it needed');
  who.permissions = ['refund'];
  const r = await pay('k');
  assert.equal(r.statusCode, 403);
  assert.equal(r.json().error.code, 'forbidden');
  who.permissions = ['pay'];
  assert.equal((await pay('k')).statusCode, 201, 'the answer is still there once the permission is back');
  assert.equal(runs, 1);
  assert.deepEqual(refused, ['pay'], 'reported as the handler reports one');
});

// --- Writes with no session: where the request came from ------------------------------------------

test('a write with no session needs a listed origin, this host or Sec-Fetch-Site: same-origin', async (t) => {
  const { app } = await make(t, { addThings: async () => ({ status: 201 }) }, { allowedOrigins: 'https://app.example' });
  const url = await app.listen({ port: 0, host: '127.0.0.1' });
  const own = new URL(url).origin;
  const cases = [
    [{}, 403],
    [{ 'sec-fetch-site': 'same-origin' }, 201],
    [{ 'sec-fetch-site': 'same-origin', origin: 'https://behind-a-proxy.example' }, 201],
    [{ 'sec-fetch-site': 'same-site' }, 403],
    [{ 'sec-fetch-site': 'none' }, 403],
    [{ 'sec-fetch-site': 'cross-site', origin: own }, 403],
    [{ 'sec-fetch-site': 'same-site', origin: 'https://app.example' }, 201],
    [{ origin: 'https://app.example' }, 201],
    [{ origin: own }, 201],
    [{ origin: 'https://app.example.evil.example' }, 403],
    [{ origin: 'null' }, 403],
  ];
  const evil = await app.inject({ method: 'POST', url: '/api/things', headers: { Origin: 'https://evil.example' } });
  assert.equal(evil.statusCode, 403, 'testApp adds nothing when the test names an origin, in any case');
  for (const [headers, want] of cases) assert.equal((await send(`${url}/api/things`, headers)).status, want, JSON.stringify(headers));
});

// --- The contract: a keyword JSON Schema and OpenAPI do not have is refused, not ignored ---------

function contractWith(schemaYaml) {
  const f = join(tmp('template-contract-'), 'openapi.yaml');
  writeFileSync(f, `${CONTRACT}  schemas:\n${schemaYaml}`);
  return f;
}

test('a contract with an unknown schema keyword is refused, naming it and where', () => {
  assert.throws(() => loadContract(contractWith('    Thing: { type: string, minLenght: 3 }\n')), /Thing.*minLenght/);
  assert.throws(() => loadContract(contractWith('    Thing: { type: object, properties: { name: { type: string, nullable: true } } }\n')), /Thing.*name.*nullable/);
  assert.throws(() => loadContract(contractWith('    Things: { type: array, itmes: { type: string } }\n')), /itmes/);
  const inline = join(tmp('template-contract-'), 'openapi.yaml');
  writeFileSync(inline, CONTRACT.replace('items: { type: string }', 'items: { type: string, formatt: date }'));
  assert.throws(() => loadContract(inline), /listThings.*formatt/);
});

test('a description cut short by a comma in YAML (a key of words, no value) is a warning, not a refusal', (t) => {
  const warned = [];
  t.mock.method(console, 'error', (m) => warned.push(String(m)));
  const f = contractWith('    Thing: { type: string, description: E.164, for SMS only }\n');
  assert.doesNotThrow(() => loadContract(f));
  assert.match(warned.join('\n'), /Thing: for SMS only/);
  // A keyword's typo with a value is still refused, words or not.
  assert.throws(() => loadContract(contractWith('    Thing: { type: string, max Length: 3 }\n')), /max Length/);
});

test('a contract is not refused for names and values that only look like keywords', () => {
  const ok = contractWith(
    [
      '    Thing:',
      '      type: object',
      '      required: [minLenght]',
      '      properties: { minLenght: { type: string, enum: [itmes] }, kind: { const: { formatt: 1 } } }',
      '      example: { minLenght: a, nullable: true }',
      '      x-mockup-fixture: things',
      '    Pet:',
      '      oneOf: [{ $ref: "#/components/schemas/Thing" }]',
      '      discriminator: { propertyName: kind, mapping: { formatt: "#/components/schemas/Thing" } }',
      '',
    ].join('\n'),
  );
  assert.doesNotThrow(() => loadContract(ok));
});
