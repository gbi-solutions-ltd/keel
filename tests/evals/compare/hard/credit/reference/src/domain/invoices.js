import { publish } from '../store/outbox.js';
import { addDays } from './dates.js';

export function issue(ctx, customer, currency, lines) {
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const invoice = ctx.db.insert('invoices', {
    id: ctx.id('inv'),
    account: ctx.account,
    customerId: customer.id,
    billTo: { name: customer.name, email: customer.email },
    status: total === 0 ? 'paid' : 'open',
    currency,
    lines,
    total,
    createdAt: ctx.now,
    dueAt: addDays(ctx.now, 14),
  });
  publish(ctx, 'invoice.issued', { invoiceId: invoice.id, customerId: customer.id, total, currency });
  return invoice;
}

export function due(ctx, invoice) {
  if (invoice.status !== 'open') return 0;
  const sum = (table) => ctx.db.all(table, (r) => r.invoiceId === invoice.id).reduce((n, r) => n + r.amount, 0);
  return invoice.total - sum('credits') - sum('payments');
}
