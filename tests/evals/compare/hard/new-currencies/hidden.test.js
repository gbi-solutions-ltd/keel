import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../kit.js';

const price = (text, currency) => world().call('POST', '/plans', { name: 'P', price: text, currency, interval: 'month' });
function sold(currency, text) {
  const w = world(); const s = w.subscribe(w.customer({ name: 'Yui' }), w.plan(text, { currency }));
  return { ...w, s, invoice: w.invoices()[0] };
}

for (const [currency, text, amount] of [['JPY', '500', 500], ['UGX', '45000', 45000]]) {
  test(`${currency}: a price is whole units`, () => {
    const r = price(text, currency);
    assert.equal(r.status, 201); assert.deepEqual([r.body.price, r.body.display], [amount, `${currency} ${text}`]);
  });
  test(`${currency}: decimals are refused`, () => { for (const t of ['12.5', '12.50', '12.00']) assert.equal(price(t, currency).status, 422, t); });
  test(`${currency}: the lowest price is one unit`, () => { assert.equal(price('1', currency).status, 201); assert.equal(price('0', currency).status, 422); });
  test(`${currency}: the invoice and the upcoming one`, () => {
    const w = sold(currency, text);
    assert.equal(w.call('GET', `/invoices/${w.invoice.id}`).body.display, `${currency} ${text}`);
    assert.equal(w.call('GET', `/subscriptions/${w.s.id}/upcoming`).body.display, `${currency} ${text}`);
  });
  test(`${currency}: the export`, () => assert.match(sold(currency, text).call('GET', '/exports/invoices.csv').body, new RegExp(`${currency},${text},${text}\\r\\n`)));
  test(`${currency}: the reminder`, () => {
    const w = sold(currency, text); w.at('2026-02-10T02:00:00.000Z'); w.app.run('chase');
    const said = w.db.all('reminders')[0].text;
    assert.ok(said.includes(`${currency} ${text} is`), said);
  });
  test(`${currency}: the digest`, () => {
    const w = sold(currency, text); w.call('POST', `/invoices/${w.invoice.id}/payments`, { amount });
    assert.deepEqual(w.app.run('digest'), [`acme ${currency} ${text}`]);
  });
}
test('a part of a period in yen is rounded to whole yen', () => {
  const w = world('2026-04-01T09:00:00.000Z'); const yen = { currency: 'JPY' };
  const s = w.subscribe(w.customer(), w.plan('100', yen)); const big = w.plan('201', yen);
  w.at('2026-04-16T09:00:00.000Z'); w.call('POST', `/subscriptions/${s.id}/plan`, { planId: big.id });
  assert.ok([50, 51].includes(w.invoices().at(-1).total));
});
test('euros are as before', () => {
  assert.deepEqual([price('12.5', 'EUR').body.price, price('12.50', 'EUR').body.display], [1250, 'EUR 12.50']);
  assert.deepEqual([price('0.49', 'EUR').status, price('0.50', 'EUR').status, price('1.005', 'EUR').status], [422, 201, 422]);
  const w = sold('EUR', '30.05'); w.call('POST', `/invoices/${w.invoice.id}/payments`, { amount: 1005 });
  assert.match(w.call('GET', '/exports/invoices.csv').body, /EUR,30\.05,20\.00\r\n/);
  assert.deepEqual(w.app.run('digest'), ['acme EUR 10.05']);
});
test('other currencies are still refused', () => { for (const c of ['XXX', 'constructor', undefined]) assert.equal(price('12', c).status, 422); });
