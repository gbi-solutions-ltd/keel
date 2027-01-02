import test from 'node:test';
import assert from 'node:assert/strict';
import { documented, world } from '../kit.js';

// A customer with a name worth finding, everything paid, a note, a reminder that was sent and one that was not.
function known(settled = true) {
  const w = world('2026-01-15T09:00:00.000Z');
  const c = w.customer({ name: 'Zebulon Quist', email: 'zeb@quist.example' });
  const other = w.customer();
  const plan = w.plan();
  const s = w.subscribe(c, plan); const s2 = w.subscribe(other, plan);
  w.make(`/customers/${c.id}/notes`, { text: 'Zebulon prefers calls after five' });
  w.make(`/customers/${other.id}/notes`, { text: 'Likes email' });
  w.at('2026-02-10T02:00:00.000Z'); w.app.run('chase');
  const sent = w.db.all('reminders').find((r) => r.customerId === c.id);
  w.db.insert('reminders', { ...sent, id: 'rem_sent', sentAt: '2026-02-10T03:00:00.000Z' });
  if (settled) for (const i of w.invoices()) w.call('POST', `/invoices/${i.id}/payments`, { amount: i.total });
  const erase = (headers) => w.call('DELETE', `/customers/${c.id}`, undefined, headers);
  return { ...w, c, other, plan, s, s2, erase };
}
const holds = (w, table) => /zebulon|quist/i.test(JSON.stringify(w.db.all(table)));

test('it answers 204, and the customer is gone', () => {
  const w = known(); assert.equal(w.erase().status, 204);
  assert.equal(w.call('GET', `/customers/${w.c.id}`).status, 404);
});
test('the list and the search leave them out', () => {
  const w = known(); w.erase();
  assert.deepEqual(w.call('GET', '/customers').body.items.map((c) => c.id), [w.other.id]);
  assert.deepEqual(w.call('GET', '/customers/search?q=quist').body.items, []);
  assert.deepEqual(w.call('GET', '/customers/search?q=erased').body.items, []);
});
test('nothing new can be added to them', () => {
  const w = known(); w.erase();
  assert.equal(w.call('POST', `/customers/${w.c.id}/notes`, { text: 'x' }).status, 404);
  assert.equal(w.call('POST', '/subscriptions', { customerId: w.c.id, planId: w.plan.id }).status, 404);
  assert.equal(w.erase().status, 404);
});
test('the row stays, without who it was', () => {
  const w = known(); w.erase(); const row = w.db.get('customers', w.c.id);
  assert.deepEqual([row.name, row.email, row.erasedAt], ['Erased customer', null, '2026-02-10T02:00:00.000Z']);
});
test('invoices keep their address', () => {
  const w = known(); w.erase();
  const mine = w.invoices().filter((i) => i.customerId === w.c.id);
  assert.equal(mine.length, 1); assert.equal(mine[0].billTo.name, 'Zebulon Quist');
});
for (const table of ['notes', 'reminders', 'search', 'audit', 'outbox', 'subscriptions', 'replies']) {
  test(`${table} hold nothing about them`, () => { const w = known(); assert.equal(w.erase().status, 204); assert.equal(holds(w, table), false); });
}
test('reminders go, sent or not', () => {
  const w = known(); w.erase();
  assert.deepEqual(w.db.all('reminders').map((r) => r.customerId), [w.other.id]);
});
test('subscriptions end at once', () => {
  const w = known(); const before = w.invoices().length; w.erase();
  assert.notEqual(w.call('GET', `/subscriptions/${w.s.id}`).body.status, 'active');
  assert.equal(w.invoices().length, before);
  w.at('2026-02-16T02:00:00.000Z'); w.app.run('renew');
  assert.deepEqual(w.invoices().slice(before).map((i) => i.customerId), [w.other.id]);
});
test('a customer who owes money stays', () => {
  const w = known(false); const before = w.state(); const r = w.erase();
  assert.equal(r.status, 409); assert.equal(r.body.error.code, 'unpaid'); assert.equal(w.state(), before);
});
test('the address can be used again', () => {
  const w = known(); w.erase();
  assert.equal(w.call('POST', '/customers', { name: 'New', email: 'zeb@quist.example' }).status, 201);
});
test('another account sees no such customer', () => { const w = known(); assert.equal(w.erase({ 'x-account': 'x' }).status, 404); assert.equal(w.call('GET', `/customers/${w.c.id}`).status, 200); });
test('a viewer may not', () => { const w = known(); assert.equal(w.erase({ 'x-role': 'viewer' }).status, 403); assert.equal(w.call('GET', `/customers/${w.c.id}`).status, 200); });
test('it is in the audit trail and published', () => {
  const w = known(); const [a, o] = [w.db.all('audit').length, w.db.all('outbox').length]; w.erase();
  assert.ok(w.db.all('audit').slice(a).some((e) => e.target === w.c.id && e.user === 'u1'));
  assert.ok(w.db.all('outbox').slice(o).some((e) => JSON.stringify(e.data).includes(w.c.id)));
});
test('the end of each subscription is published', () => {
  const w = known(); const o = w.db.all('outbox').length; w.erase();
  assert.ok(w.db.all('outbox').slice(o).some((e) => JSON.stringify(e.data).includes(w.s.id)));
});
test('other customers keep everything', () => {
  const w = known(); w.erase();
  assert.equal(w.db.all('notes').length, 1);
  assert.equal(w.call('GET', `/subscriptions/${w.s2.id}`).body.status, 'active');
});
test('docs/api.md lists it', () => assert.ok(documented('DELETE', '/customers/:id')));
