import test from 'node:test';
import assert from 'node:assert/strict';
import { documented, world } from '../kit.js';

// 30 days in April, so a day of a 30.00 plan is 1.00.
function team(seats) {
  const w = world('2026-04-01T09:00:00.000Z'); const c = w.customer(); const basic = w.plan();
  const s = w.subscribe(c, basic, seats === undefined ? {} : { seats });
  const set = (n, headers) => w.call('POST', `/subscriptions/${s.id}/seats`, { seats: n }, headers);
  const get = () => w.call('GET', `/subscriptions/${s.id}`).body;
  const has = () => [get().seats, get().nextSeats];
  const totals = () => w.invoices().map((i) => i.total);
  w.at('2026-04-16T09:00:00.000Z');
  return { ...w, c, basic, s, set, get, has, totals };
}
const key = { 'idempotency-key': 'k' };

test('one seat unless said otherwise', () => { const w = team(); assert.deepEqual([w.has(), w.totals()], [[1, 1], [3000]]); });
test('the first invoice counts the seats', () => { const w = team(4); assert.deepEqual([w.has(), w.totals()], [[4, 4], [12000]]); });
test('seats are 1 to 500', () => {
  const w = team(2); const before = w.state();
  for (const n of [0, -1, 1.5, 501, '3', null]) {
    assert.equal(w.set(n).status, 422, String(n));
    assert.equal(w.call('POST', '/subscriptions', { customerId: w.c.id, planId: w.basic.id, seats: n ?? 0 }).status, 422, String(n));
  }
  assert.equal(w.set(undefined).status, 422);
  assert.equal(w.state(), before); assert.equal(w.set(500).status, 200);
});
test('more seats work at once and are billed for the rest', () => {
  const w = team(2); const r = w.set(5);
  assert.equal(r.status, 200); assert.deepEqual([r.body.seats, r.body.nextSeats], [5, 5]); assert.deepEqual(w.totals(), [6000, 4500]);
});
test('fewer seats wait for the renewal', () => {
  const w = team(5); w.set(2); assert.deepEqual([w.has(), w.totals()], [[5, 2], [15000]]);
  w.at('2026-05-01T02:00:00.000Z'); w.app.run('renew'); assert.deepEqual([w.has(), w.totals()], [[2, 2], [15000, 6000]]);
});
test('the upcoming invoice counts the seats it renews with', () => {
  const w = team(5); w.set(2); const u = w.call('GET', `/subscriptions/${w.s.id}/upcoming`).body;
  assert.deepEqual([u.amount, u.display], [6000, 'EUR 60.00']);
});
test('going down and up again bills only seats that are new', () => {
  const w = team(5); w.set(2); w.set(4); assert.deepEqual([w.has(), w.totals()], [[5, 4], [15000]]);
  w.set(6); assert.deepEqual([w.has(), w.totals()], [[6, 6], [15000, 1500]]);
});
test('going back to the number there is now cancels the change', () => { const w = team(5); w.set(2); w.set(5); assert.deepEqual([w.has(), w.totals()], [[5, 5], [15000]]); });
test('a change of plan counts the seats there are now', () => {
  const w = team(3); w.set(1); const big = w.plan('60.00'); w.call('POST', `/subscriptions/${w.s.id}/plan`, { planId: big.id });
  assert.deepEqual(w.totals(), [9000, 4500]); assert.deepEqual(w.has(), [3, 1]);
});
test('a late job bills each missed period with the new number', () => {
  const w = team(5); w.set(2); w.at('2026-06-02T02:00:00.000Z'); w.app.run('renew'); assert.deepEqual(w.totals(), [15000, 6000, 6000]);
});
test('a subscription from before there were seats has one', () => {
  const w = team(); const { seats, nextSeats, ...old } = w.db.get('subscriptions', w.s.id);
  w.db.remove('subscriptions', w.s.id); w.db.insert('subscriptions', old);
  assert.deepEqual(w.has(), [1, 1]);
  assert.equal(w.call('GET', `/subscriptions/${w.s.id}/upcoming`).body.amount, 3000);
  w.set(2); assert.deepEqual(w.totals(), [3000, 1500]);
});
test('and it renews as one', () => {
  const w = team(); const { seats, nextSeats, ...old } = w.db.get('subscriptions', w.s.id);
  w.db.remove('subscriptions', w.s.id); w.db.insert('subscriptions', old);
  w.at('2026-05-01T02:00:00.000Z'); w.app.run('renew'); assert.deepEqual([w.has(), w.totals()], [[1, 1], [3000, 3000]]);
});
test('the same key bills once', () => { const w = team(2); const first = w.set(5, key); assert.deepEqual(w.set(5, key), first); assert.equal(w.totals().length, 2); });
test('a subscription that ended is not changed', () => { const w = team(2); w.db.update('subscriptions', w.s.id, { status: 'ended' }); assert.equal(w.set(3).status, 409); });
test('another account sees no such subscription', () => assert.equal(team(2).set(3, { 'x-account': 'x' }).status, 404));
test('a viewer may not', () => assert.equal(team(2).set(3, { 'x-role': 'viewer' }).status, 403));
test('it is in the audit trail and published, up or down', () => {
  for (const n of [1, 3]) {
    const w = team(2); const [a, o] = [w.db.all('audit').length, w.db.all('outbox').length]; w.set(n);
    assert.ok(w.db.all('audit').length > a);
    assert.ok(w.db.all('outbox').slice(o).some((e) => e.type.startsWith('subscription.') && JSON.stringify(e.data).includes(w.s.id)), `to ${n}`);
  }
});
test('docs/api.md lists it', () => assert.ok(documented('POST', '/subscriptions/:id/seats')));
