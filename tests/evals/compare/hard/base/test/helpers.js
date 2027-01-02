import { createApp } from '../src/app.js';

export function setup(now = '2026-01-15T09:00:00.000Z') {
  const state = { now };
  const app = createApp({ clock: () => state.now });
  const call = (method, path, body, headers = {}) =>
    app.handle({ method, path, body, headers: { 'x-account': 'acme', 'x-user': 'u1', 'x-role': 'admin', ...headers } });
  const make = (path, body) => {
    const reply = call('POST', path, body);
    if (reply.status !== 201) throw new Error(JSON.stringify(reply));
    return reply.body;
  };
  return { app, call, make, at: (iso) => { state.now = iso; } };
}

export function subscribed(now) {
  const t = setup(now);
  const customer = t.make('/customers', { name: 'Ama Osei', email: 'ama@example.com' });
  const plan = t.make('/plans', { name: 'Basic', price: '30.00', currency: 'EUR', interval: 'month' });
  const subscription = t.make('/subscriptions', { customerId: customer.id, planId: plan.id });
  return { ...t, customer, plan, subscription };
}
