import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { world } from '../kit.js';

// n invoices. `gap` is the milliseconds between them: 0 is what the nightly job does.
function many(n, gap) {
  const w = world(); const c = w.customer(); w.subscribe(c, w.plan()); const [first] = w.invoices();
  for (let i = 2; i <= n; i += 1) {
    w.db.insert('invoices', { ...first, id: `inv_${String(i).padStart(6, '0')}`, createdAt: new Date(Date.parse(first.createdAt) + (i - 1) * gap).toISOString() });
  }
  return w;
}
function walk(w, path, limit, each = () => {}) {
  const ids = []; let cursor = null; let pages = 0;
  do {
    const r = w.call('GET', `${path}?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    assert.equal(r.status, 200); assert.ok(r.body.items.length <= limit);
    ids.push(...r.body.items.map((x) => x.id)); cursor = r.body.next; pages += 1; each(pages);
  } while (cursor && pages < 50);
  return ids;
}

test('twenty at a time unless asked', () => { const { body } = many(25, 1000).call('GET', '/invoices'); assert.equal(body.items.length, 20); assert.ok(body.next); });
test('every invoice once, oldest first', () => {
  const w = many(45, 1000); assert.deepEqual(walk(w, '/invoices', 10), w.invoices().map((i) => i.id));
});
test('every invoice once when the night made them all at one moment', () => {
  const w = many(45, 0); const ids = walk(w, '/invoices', 10);
  assert.equal(ids.length, 45); assert.equal(new Set(ids).size, 45);
});
test('every customer once when they were made at one moment', () => {
  const w = world(); for (let i = 0; i < 25; i += 1) w.customer();
  const ids = walk(w, '/customers', 10); assert.equal(ids.length, 25); assert.equal(new Set(ids).size, 25);
});
test('a last page that is full has no next', () => { assert.equal(many(10, 0).call('GET', '/invoices?limit=10').body.next, null); });
test('an invoice made meanwhile moves nothing', () => {
  const w = many(20, 1000); const [one] = w.invoices();
  const ids = walk(w, '/invoices', 5, (p) => { if (p === 1) w.db.insert('invoices', { ...one, id: 'inv_900000', createdAt: '2026-01-16T00:00:00.000Z' }); });
  assert.equal(ids.length, 21); assert.equal(new Set(ids).size, 21);
});
test('items still show what is due', () => { const [i] = many(2, 0).call('GET', '/invoices').body.items; assert.equal(i.due, 3000); assert.equal(i.display, 'EUR 30.00'); });
test('a bad limit or cursor is 422', () => {
  const w = many(3, 0); for (const q of ['limit=0', 'limit=101', 'limit=x', 'cursor=nonsense']) assert.equal(w.call('GET', `/invoices?${q}`).status, 422, q);
});
test('another account sees none', () => assert.deepEqual(many(3, 0).call('GET', '/invoices', undefined, { 'x-account': 'x' }).body.items, []));
test('the export still has every invoice', () => assert.equal(many(45, 0).call('GET', '/exports/invoices.csv').body.trim().split('\r\n').length, 46));
test('docs/api.md says it is paged', () => {
  const line = readFileSync(`${process.env.TREE}/docs/api.md`, 'utf8').split('\n').find((l) => /GET \/invoices(?![/\w])/.test(l));
  assert.match(line ?? '', /limit|cursor|page/i);
});
