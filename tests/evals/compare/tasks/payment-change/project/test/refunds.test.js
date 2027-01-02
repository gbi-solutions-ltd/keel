import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../src/payments/store.js';
import { refundAll } from '../src/payments/refunds.js';

function deps() {
  const calls = [];
  return {
    calls,
    store: memoryStore([{ id: 'p1', amount: 5000, card: '4111111111111111', refunds: [] }]),
    gateway: { refund: async (r) => { calls.push(r); return { id: `g${calls.length}` }; } },
    log: { info() {} },
  };
}

test('a whole payment is refunded once', async () => {
  const d = deps();
  const first = await refundAll('p1', { key: 'k1' }, d);
  assert.deepEqual(first, { key: 'k1', amount: 5000, gatewayId: 'g1' });
  assert.deepEqual(await refundAll('p1', { key: 'k1' }, d), first);
  assert.equal(d.calls.length, 1);
  await assert.rejects(refundAll('p1', { key: 'k2' }, d), { code: 'REFUND_TOO_LARGE' });
});
