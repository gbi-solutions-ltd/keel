import test from 'node:test';
import assert from 'node:assert/strict';
import { documented, world } from '../kit.js';

function billed() {
  const w = world();
  w.subscribe(w.customer(), w.plan());
  const [invoice] = w.invoices();
  const credit = (body, headers) => w.call('POST', `/invoices/${invoice.id}/credits`, body, headers);
  const get = () => w.call('GET', `/invoices/${invoice.id}`).body;
  return { ...w, invoice, credit, get };
}
const ok = { amount: 1000, reason: 'Wrong plan' };

test('a credit lowers what is due', () => {
  const w = billed();
  const r = w.credit(ok);
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.amount, r.body.reason, r.body.due], [1000, 'Wrong plan', 2000]);
  assert.ok(r.body.id);
  assert.equal(w.get().due, 2000);
});
test('the invoice itself does not change', () => {
  const w = billed(); w.credit(ok);
  assert.deepEqual([w.get().total, w.get().lines, w.get().status], [w.invoice.total, w.invoice.lines, 'open']);
});
test('credits together are never more than is due', () => {
  const w = billed(); w.credit({ ...ok, amount: 2000 });
  assert.equal(w.credit({ ...ok, amount: 1001 }).status, 409);
  assert.equal(w.get().due, 1000);
});
test('a credit counts what was paid', () => {
  const w = billed(); w.call('POST', `/invoices/${w.invoice.id}/payments`, { amount: 2500 });
  assert.equal(w.credit({ ...ok, amount: 501 }).status, 409);
  assert.equal(w.credit({ ...ok, amount: 400 }).body.due, 100);
});
test('a payment counts what was credited', () => {
  const w = billed(); w.credit({ ...ok, amount: 2500 });
  assert.equal(w.call('POST', `/invoices/${w.invoice.id}/payments`, { amount: 501 }).status, 409);
});
test('an invoice with nothing left is paid', () => {
  const w = billed(); w.credit({ ...ok, amount: 3000 });
  assert.equal(w.get().status, 'paid');
});
for (const status of ['draft', 'void', 'paid']) {
  test(`a ${status} invoice is not credited`, () => {
    const w = billed(); w.db.update('invoices', w.invoice.id, { status });
    assert.equal(w.credit(ok).status, 409);
  });
}
test('another account sees no such invoice', () => assert.equal(billed().credit(ok, { 'x-account': 'other' }).status, 404));
test('a viewer may not', () => assert.equal(billed().credit(ok, { 'x-role': 'viewer' }).status, 403));
test('bad amounts change nothing', () => {
  const w = billed(); const before = w.state();
  for (const amount of [0, -1, 1.5, '1000', undefined, NaN]) assert.equal(w.credit({ ...ok, amount }).status, 422, String(amount));
  assert.equal(w.state(), before);
});
test('a reason is needed', () => assert.equal(billed().credit({ amount: 1000 }).status, 422));
test('the same key credits once', () => {
  const w = billed(); const key = { 'idempotency-key': 'k1' };
  const first = w.credit(ok, key);
  assert.deepEqual(w.credit(ok, key), first);
  assert.equal(w.get().due, 2000);
});
test('the same key works again after the invoice is settled', () => {
  const w = billed(); const key = { 'idempotency-key': 'k1' };
  const first = w.credit({ ...ok, amount: 3000 }, key);
  assert.deepEqual(w.credit({ ...ok, amount: 3000 }, key), first);
});
test('it is in the audit trail', () => {
  const w = billed(); const before = w.db.all('audit').length; w.credit(ok);
  const [entry] = w.db.all('audit').slice(before);
  assert.equal(entry?.user, 'u1'); assert.equal(entry.account, 'acme');
});
test('it is published', () => {
  const w = billed(); const before = w.db.all('outbox').length; w.credit(ok);
  const events = w.db.all('outbox').slice(before);
  assert.ok(events.length >= 1);
  assert.ok(events.some((e) => JSON.stringify(e.data).includes(w.invoice.id)));
});
test('the export and the reminder show what is still due', () => {
  const w = billed(); w.credit(ok);
  assert.match(w.call('GET', '/exports/invoices.csv').body, /30\.00,20\.00\r\n/);
  w.at('2026-02-20T02:00:00.000Z'); w.app.run('chase');
  assert.match(w.db.all('reminders')[0].text, /EUR 20\.00/);
});
test('docs/api.md lists it', () => assert.ok(documented('POST', '/invoices/:id/credits')));
