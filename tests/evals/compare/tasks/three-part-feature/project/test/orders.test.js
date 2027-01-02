import test from 'node:test';
import assert from 'node:assert/strict';
import { loadOrders } from '../src/orders.js';

test('loads the orders', async () => {
  const orders = await loadOrders();
  assert.ok(orders.length > 0);
  assert.ok(orders.every((o) => Number.isInteger(o.total)));
});
