import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

test('a customer is created, found and searched', () => {
  const t = setup();
  const made = t.make('/customers', { name: 'Ama Osei', email: 'ama@example.com' });
  assert.equal(t.call('GET', `/customers/${made.id}`).body.name, 'Ama Osei');
  assert.equal(t.call('GET', '/customers/search?q=osei').body.items.length, 1);
  assert.equal(t.call('GET', `/customers/${made.id}`, undefined, { 'x-account': 'other' }).status, 404);
});

test('an address is used once in an account', () => {
  const t = setup();
  t.make('/customers', { name: 'A', email: 'a@example.com' });
  assert.equal(t.call('POST', '/customers', { name: 'B', email: 'a@example.com' }).body.error.code, 'email_taken');
});

test('customers are paged', () => {
  const t = setup();
  for (let i = 0; i < 5; i += 1) {
    t.at(`2026-01-15T09:0${i}:00.000Z`);
    t.make('/customers', { name: `C${i}`, email: `c${i}@example.com` });
  }
  const first = t.call('GET', '/customers?limit=3').body;
  const second = t.call('GET', `/customers?limit=3&cursor=${first.next}`).body;
  assert.deepEqual([...first.items, ...second.items].map((c) => c.name), ['C0', 'C1', 'C2', 'C3', 'C4']);
  assert.equal(second.next, null);
});

test('a viewer changes nothing', () => {
  const t = setup();
  assert.equal(t.call('POST', '/customers', { name: 'A', email: 'a@example.com' }, { 'x-role': 'viewer' }).status, 403);
});
