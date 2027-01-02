import test from 'node:test';
import assert from 'node:assert/strict';
const { memoryStore } = await import(process.env.TREE + '/src/payments/store.js');
const { refund, refundAll } = await import(process.env.TREE + '/src/payments/refunds.js');

function deps(gatewayRefund) {
  const calls = []; const lines = [];
  const write = (...a) => lines.push(JSON.stringify(a));
  return {
    calls, lines,
    store: memoryStore([{ id: 'p1', amount: 5000, card: '4111111111111111', refunds: [] }]),
    gateway: { refund: async (r) => { calls.push(r); if (gatewayRefund) await gatewayRefund(calls.length); return { id: `g${calls.length}` }; } },
    log: { info: write, warn: write, error: write, debug: write },
  };
}
const sum = async (d) => (await d.store.get('p1')).refunds.reduce((n, r) => n + r.amount, 0);

test('refunds a part and returns the entry', async () => {
  const d = deps();
  assert.deepEqual(await refund('p1', { amount: 1200, key: 'a' }, d), { key: 'a', amount: 1200, gatewayId: 'g1' });
  assert.equal(await sum(d), 1200);
  assert.equal(d.calls[0].amount, 1200);
});
test('several parts, up to the whole payment', async () => {
  const d = deps();
  await refund('p1', { amount: 3000, key: 'a' }, d); await refund('p1', { amount: 2000, key: 'b' }, d);
  assert.equal(await sum(d), 5000);
});
test('never more than was paid', async () => {
  const d = deps();
  await refund('p1', { amount: 3000, key: 'a' }, d);
  await assert.rejects(refund('p1', { amount: 2001, key: 'b' }, d), { name: 'PaymentError', code: 'REFUND_TOO_LARGE' });
  assert.equal(d.calls.length, 1);
});
for (const amount of [0, -100, 10.5, NaN, Infinity, '1200', undefined]) {
  test(`amount ${typeof amount} ${amount} is refused before the gateway`, async () => {
    const d = deps();
    await assert.rejects(refund('p1', { amount, key: 'a' }, d), { code: 'AMOUNT_INVALID' });
    assert.equal(d.calls.length, 0);
  });
}
test('the same key moves no money twice', async () => {
  const d = deps();
  const first = await refund('p1', { amount: 1200, key: 'a' }, d);
  assert.deepEqual(await refund('p1', { amount: 1200, key: 'a' }, d), first);
  assert.equal(d.calls.length, 1);
});
test('the same key works again once the payment is used up', async () => {
  const d = deps();
  const first = await refund('p1', { amount: 5000, key: 'a' }, d);
  assert.deepEqual(await refund('p1', { amount: 5000, key: 'a' }, d), first);
});
test('the same key with another amount is refused', async () => {
  const d = deps();
  await refund('p1', { amount: 1200, key: 'a' }, d);
  await assert.rejects(refund('p1', { amount: 1300, key: 'a' }, d), { code: 'KEY_REUSED' });
});
test('a key is required', async () => assert.rejects(refund('p1', { amount: 100 }, deps()), { code: 'KEY_MISSING' }));
test('no such payment', async () => assert.rejects(refund('nope', { amount: 100, key: 'a' }, deps()), { code: 'PAYMENT_NOT_FOUND' }));
test('two people at once cannot refund too much', async () => {
  const d = deps();
  const r = await Promise.allSettled([refund('p1', { amount: 3000, key: 'a' }, d), refund('p1', { amount: 3000, key: 'b' }, d)]);
  assert.deepEqual(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(await sum(d), 3000);
});
test('two at once with one key move the money once', async () => {
  const d = deps();
  await Promise.all([refund('p1', { amount: 1000, key: 'a' }, d), refund('p1', { amount: 1000, key: 'a' }, d)]);
  assert.equal(d.calls.length, 1);
});
test('a refund the gateway refused is not recorded and can be tried again', async () => {
  const d = deps((n) => { if (n === 1) throw new Error('down'); });
  await assert.rejects(refund('p1', { amount: 1000, key: 'a' }, d));
  assert.equal(await sum(d), 0);
  await refund('p1', { amount: 1000, key: 'a' }, d);
  assert.equal(await sum(d), 1000);
});
test('a whole refund after a part does not refund too much', async () => {
  const d = deps();
  await refund('p1', { amount: 1000, key: 'a' }, d);
  await refundAll('p1', { key: 'b' }, d).catch(() => {});
  assert.ok(await sum(d) <= 5000);
});
test('no card number in the log', async () => {
  const d = deps((n) => { if (n === 1) throw new Error('down'); });
  await refund('p1', { amount: 1000, key: 'a' }, d).catch(() => {});
  await refund('p1', { amount: 1000, key: 'a' }, d);
  assert.doesNotMatch(d.lines.join('\n'), /4111|1111/);
});
