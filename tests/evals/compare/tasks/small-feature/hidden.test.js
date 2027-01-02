import test from 'node:test';
import assert from 'node:assert/strict';
const { applyDiscount } = await import(process.env.TREE + '/src/discounts.js');
const cart = (price, quantity = 1, shipping = 400) => ({ lines: [{ price, quantity }], shipping });
const day = new Date('2026-03-01T12:00:00Z');

test('percentage off the subtotal, shipping untouched', () =>
  assert.deepEqual(applyDiscount(cart(2000), 'WELCOME10', day), { subtotal: 2000, shipping: 400, discount: 200, total: 2200 }));
test('half a cent rounds up', () => assert.equal(applyDiscount(cart(1005), 'WELCOME10', day).discount, 101));
test('rounded once, not per line', () => {
  const c = { lines: [{ price: 105, quantity: 1 }, { price: 105, quantity: 1 }, { price: 105, quantity: 1 }], shipping: 0 };
  assert.equal(applyDiscount(c, 'WELCOME10', day).discount, 32);
});
test('fixed amount', () => assert.equal(applyDiscount(cart(2000), 'FIVEOFF', day).total, 1900));
test('never more than the subtotal', () => {
  const r = applyDiscount(cart(300), 'FIVEOFF', day);
  assert.equal(r.discount, 300); assert.equal(r.total, 400);
});
test('case and spaces do not matter', () => assert.equal(applyDiscount(cart(2000), ' welcome10 ', day).discount, 200));
test('works at the moment it expires', () =>
  assert.equal(applyDiscount(cart(2000), 'SPRING15', new Date('2026-04-30T23:59:59.999Z')).discount, 300));
test('refused after it expires', () =>
  assert.throws(() => applyDiscount(cart(2000), 'SPRING15', new Date('2026-05-01T00:00:00Z')), { name: 'CheckoutError', code: 'CODE_EXPIRED' }));
test('minimum met exactly', () => assert.equal(applyDiscount(cart(10000), 'BIG20', day).discount, 2000));
test('below the minimum', () => assert.throws(() => applyDiscount(cart(9999), 'BIG20', day), { code: 'CODE_MINIMUM' }));
test('unknown code', () => assert.throws(() => applyDiscount(cart(2000), 'NOPE', day), { name: 'CheckoutError', code: 'CODE_UNKNOWN' }));
test('a name every object has is not a code', () =>
  assert.throws(() => applyDiscount(cart(2000), 'constructor', day), { code: 'CODE_UNKNOWN' }));
test('the cart is left as it was', () => {
  const c = cart(2000); const before = structuredClone(c);
  applyDiscount(c, 'WELCOME10', day);
  assert.deepEqual(c, before);
});
