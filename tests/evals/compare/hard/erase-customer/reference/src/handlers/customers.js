import { conflict, invalid } from '../lib/errors.js';
import { page } from '../lib/page.js';
import { record } from '../store/audit.js';
import { publish } from '../store/outbox.js';
import { find, list } from '../store/scoped.js';
import { index, search } from '../store/search.js';

const show = ({ id, name, email, createdAt }) => ({ id, name, email, createdAt });

export function listCustomers(ctx, request) {
  const { items, next } = page(list(ctx, 'customers'), request.query);
  return { status: 200, body: { items: items.map(show), next } };
}

export function searchCustomers(ctx, request) {
  const q = request.query.q ?? '';
  if (q.length < 2) throw invalid('q needs two letters');
  return { status: 200, body: { items: search(ctx, q).map((id) => show(ctx.db.get('customers', id))) } };
}

export const getCustomer = (ctx, request) => ({ status: 200, body: show(find(ctx, 'customers', request.params.id)) });

export function createCustomer(ctx, request) {
  const { name, email } = request.body;
  if (typeof name !== 'string' || !name.trim()) throw invalid('name is required');
  if (typeof email !== 'string' || !/^\S+@\S+$/.test(email)) throw invalid('email is required');
  if (list(ctx, 'customers', (c) => c.email === email).length) throw conflict('email_taken', 'That address is in use');
  return ctx.db.tx(() => {
    const customer = ctx.db.insert('customers', { id: ctx.id('cus'), account: ctx.account, name, email, createdAt: ctx.now });
    index(ctx, customer);
    record(ctx, 'customer.created', customer.id);
    publish(ctx, 'customer.created', { customerId: customer.id });
    ctx.log.info('customer created', { customerId: customer.id });
    return { status: 201, body: show(customer) };
  });
}

export function eraseCustomer(ctx, request) {
  const { id } = find(ctx, 'customers', request.params.id);
  const theirs = (row) => row.customerId === id;
  if (ctx.db.all('invoices', theirs).some((i) => i.status === 'open')) throw conflict('unpaid', 'The customer still owes money');
  return ctx.db.tx(() => {
    ctx.db.update('customers', id, { name: 'Erased customer', email: null, erasedAt: ctx.now });
    for (const table of ['notes', 'reminders']) for (const row of ctx.db.all(table, theirs)) ctx.db.remove(table, row.id);
    ctx.db.remove('search', id);
    for (const row of ctx.db.all('subscriptions', (s) => theirs(s) && s.status === 'active')) {
      ctx.db.update('subscriptions', row.id, { status: 'ended' });
      publish(ctx, 'subscription.ended', { subscriptionId: row.id });
    }
    record(ctx, 'customer.erased', id);
    publish(ctx, 'customer.erased', { customerId: id });
    return { status: 204, body: null };
  });
}

export function addNote(ctx, request) {
  const customer = find(ctx, 'customers', request.params.id);
  const { text } = request.body;
  if (typeof text !== 'string' || !text.trim()) throw invalid('text is required');
  return ctx.db.tx(() => {
    const note = ctx.db.insert('notes', { id: ctx.id('not'), account: ctx.account, customerId: customer.id, text, createdAt: ctx.now });
    record(ctx, 'note.added', customer.id, { noteId: note.id });
    return { status: 201, body: { id: note.id, text } };
  });
}
