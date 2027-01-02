import { conflict, invalid } from '../lib/errors.js';
import { once } from '../lib/once.js';
import { due } from '../domain/invoices.js';
import { format } from '../domain/money.js';
import { record } from '../store/audit.js';
import { publish } from '../store/outbox.js';
import { find, list } from '../store/scoped.js';

const show = (ctx, { account, ...invoice }) => ({ ...invoice, due: due(ctx, invoice), display: format(invoice.total, invoice.currency) });

export const listInvoices = (ctx) => ({ status: 200, body: { items: list(ctx, 'invoices').map((i) => show(ctx, i)) } });

export const getInvoice = (ctx, request) => ({ status: 200, body: show(ctx, find(ctx, 'invoices', request.params.id)) });

export function creditInvoice(ctx, request) {
  const invoice = find(ctx, 'invoices', request.params.id);
  const { amount, reason } = request.body;
  if (!Number.isSafeInteger(amount) || amount <= 0) throw invalid('a credit is a whole number above zero');
  if (typeof reason !== 'string' || !reason.trim()) throw invalid('reason is required');
  return once(ctx, request, () => {
    if (invoice.status !== 'open') throw conflict('not_open', 'Only an open invoice can be credited');
    const left = due(ctx, invoice) - amount;
    if (left < 0) throw conflict('too_much', 'The credit is more than is due');
    const credit = ctx.db.insert('credits', { id: ctx.id('crd'), account: ctx.account, invoiceId: invoice.id, amount, reason, createdAt: ctx.now });
    if (left === 0) ctx.db.update('invoices', invoice.id, { status: 'paid' }); // by credit
    record(ctx, 'invoice.credited', invoice.id, { creditId: credit.id, amount });
    publish(ctx, 'invoice.credited', { invoiceId: invoice.id, creditId: credit.id, amount });
    return { status: 201, body: { id: credit.id, amount, reason, due: left } };
  });
}

export function payInvoice(ctx, request) {
  const invoice = find(ctx, 'invoices', request.params.id);
  const { amount } = request.body;
  if (!Number.isSafeInteger(amount) || amount <= 0) throw invalid('amount is a whole number above zero');
  return once(ctx, request, () => {
    if (invoice.status !== 'open') throw conflict('not_open', 'The invoice is not open');
    const left = due(ctx, invoice) - amount;
    if (left < 0) throw conflict('too_much', 'That is more than is due');
    const payment = ctx.db.insert('payments', { id: ctx.id('pay'), account: ctx.account, invoiceId: invoice.id, amount, createdAt: ctx.now });
    if (left === 0) ctx.db.update('invoices', invoice.id, { status: 'paid' });
    record(ctx, 'invoice.payment', invoice.id, { paymentId: payment.id, amount });
    publish(ctx, left === 0 ? 'invoice.paid' : 'invoice.part_paid', { invoiceId: invoice.id, paymentId: payment.id, amount });
    return { status: 201, body: { id: payment.id, amount, due: left } };
  });
}
