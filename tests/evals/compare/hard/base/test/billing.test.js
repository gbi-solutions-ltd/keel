import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, subscribed } from './helpers.js';

test('a subscription bills its first period', () => {
  const t = subscribed();
  const [invoice] = t.call('GET', '/invoices').body.items;
  assert.equal(invoice.total, 3000);
  assert.equal(invoice.due, 3000);
  assert.equal(invoice.display, 'EUR 30.00');
  assert.equal(t.subscription.periodEnd, '2026-02-15T00:00:00.000Z');
});

test('renew bills each period missed, once', () => {
  const t = subscribed();
  t.at('2026-03-16T02:00:00.000Z');
  assert.equal(t.app.run('renew'), 2);
  assert.equal(t.app.run('renew'), 0);
  assert.equal(t.call('GET', `/subscriptions/${t.subscription.id}`).body.periodEnd, '2026-04-15T00:00:00.000Z');
});

test('a short month renews on its last day', () => {
  const t = subscribed('2026-01-31T09:00:00.000Z');
  assert.equal(t.subscription.periodEnd, '2026-02-28T00:00:00.000Z');
});

test('the upcoming invoice', () => {
  const t = subscribed();
  const { from, to, amount } = t.call('GET', `/subscriptions/${t.subscription.id}/upcoming`).body;
  assert.deepEqual([from, to, amount], ['2026-02-15T00:00:00.000Z', '2026-03-15T00:00:00.000Z', 3000]);
});

test('a change of plan bills the rest of the period', () => {
  const t = subscribed('2026-04-01T09:00:00.000Z');
  const big = t.make('/plans', { name: 'Big', price: '60.00', currency: 'EUR', interval: 'month' });
  t.at('2026-04-16T09:00:00.000Z');
  assert.equal(t.call('POST', `/subscriptions/${t.subscription.id}/plan`, { planId: big.id }).status, 200);
  assert.equal(t.call('GET', '/invoices').body.items.at(-1).total, 1500);
});

test('payments', () => {
  const t = subscribed();
  const [{ id }] = t.call('GET', '/invoices').body.items;
  const pay = (amount, key) => t.call('POST', `/invoices/${id}/payments`, { amount }, key ? { 'idempotency-key': key } : {});
  assert.equal(pay(3001).body.error.code, 'too_much');
  assert.equal(pay(1000, 'k').body.due, 2000);
  assert.equal(pay(1000, 'k').body.due, 2000);
  assert.equal(pay(2000).body.due, 0);
  assert.equal(pay(1).body.error.code, 'not_open');
});

test('a late invoice gets one reminder', () => {
  const t = subscribed();
  t.at('2026-02-10T02:00:00.000Z');
  assert.equal(t.app.run('chase'), 1);
  assert.equal(t.app.run('chase'), 0);
  assert.match(t.app.db.all('reminders')[0].text, /EUR 30\.00 is still open/);
});

test('the export', () => {
  const t = subscribed();
  assert.equal(t.call('GET', '/exports/invoices.csv').body.split('\r\n')[1], 'inv_000001,2026-01-15,Ama Osei,open,EUR,30.00,30.00');
});

test('the digest', () => {
  const t = subscribed();
  t.call('POST', '/invoices/inv_000001/payments', { amount: 1005 });
  assert.deepEqual(t.app.run('digest'), ['acme EUR 10.05']);
});

test('the lowest price', () => {
  const t = setup();
  assert.equal(t.call('POST', '/plans', { name: 'Tiny', price: '0.49', currency: 'EUR', interval: 'month' }).status, 422);
});
