import { addDays } from './dates.js';
import { format } from './money.js';

// A reminder waits in the table until the mail service collects it and sets sentAt.
export function remind(ctx, invoice, amount) {
  const text = `Dear ${invoice.billTo.name}, ${format(amount, invoice.currency)} is still open on invoice ${invoice.id}.`;
  ctx.db.insert('reminders', {
    id: ctx.id('rem'),
    account: ctx.account,
    customerId: invoice.customerId,
    invoiceId: invoice.id,
    to: invoice.billTo.email,
    text,
    createdAt: ctx.now,
    sentAt: null,
  });
}

export const isLate = (ctx, invoice) => invoice.status === 'open' && ctx.now > addDays(invoice.dueAt, 1);
