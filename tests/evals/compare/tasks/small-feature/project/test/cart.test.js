import test from 'node:test';
import assert from 'node:assert/strict';
import { totals } from '../src/cart.js';

test('totals adds the lines and the shipping', () => {
  const cart = { lines: [{ price: 1250, quantity: 2 }, { price: 99, quantity: 1 }], shipping: 400 };
  assert.deepEqual(totals(cart), { subtotal: 2599, shipping: 400, total: 2999 });
});

test('an empty cart is refused', () => {
  assert.throws(() => totals({ lines: [], shipping: 0 }), { code: 'CART_EMPTY' });
});
