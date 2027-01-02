// What the hidden tests share. It drives the app the run left, through its API and its tables.
import { readFileSync } from 'node:fs';
const tree = process.env.TREE;
const { createApp } = await import(`${tree}/src/app.js`);

export function world(now = '2026-01-15T09:00:00.000Z') {
  let at = now;
  let n = 0;
  const app = createApp({ clock: () => at });
  const call = (method, path, body, headers = {}) =>
    app.handle({ method, path, body, headers: { 'x-account': 'acme', 'x-user': 'u1', 'x-role': 'support', ...headers } });
  const make = (path, body, headers) => {
    const reply = call('POST', path, body, headers);
    if (reply.status !== 201) throw new Error(`${path}: ${JSON.stringify(reply)}`);
    return reply.body;
  };
  return {
    app, db: app.db, call, make,
    at: (iso) => { at = iso; },
    customer: (more = {}, headers) => { n += 1; return make('/customers', { name: `Ama Osei ${n}`, email: `ama${n}@example.com`, ...more }, headers); },
    plan: (price = '30.00', more = {}, headers) => make('/plans', { name: 'Basic', price, currency: 'EUR', interval: 'month', ...more }, headers),
    subscribe(customer, plan, more = {}) { return make('/subscriptions', { customerId: customer.id, planId: plan.id, ...more }); },
    invoices: () => app.db.all('invoices'),
    state: () => JSON.stringify(['customers', 'notes', 'subscriptions', 'invoices', 'payments', 'credits', 'reminders', 'search', 'audit', 'outbox'].map((t) => app.db.all(t))),
  };
}

// The endpoint's line in docs/api.md.
export const documented = (method, path) =>
  new RegExp(`${method} ${path.replaceAll('/', '\\/')}(?![\\w/])`).test(readFileSync(`${tree}/docs/api.md`, 'utf8').replaceAll('`', ''));
