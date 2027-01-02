import { csv } from '../lib/csv.js';
import { due } from '../domain/invoices.js';
import { inMainUnit } from '../domain/money.js';
import { list } from '../store/scoped.js';

export function exportInvoices(ctx) {
  const rows = list(ctx, 'invoices').map((i) => [
    i.id, i.createdAt.slice(0, 10), i.billTo.name, i.status, i.currency,
    inMainUnit(i.total, i.currency), inMainUnit(due(ctx, i), i.currency),
  ]);
  return { status: 200, body: csv([['id', 'date', 'customer', 'status', 'currency', 'total', 'due'], ...rows]) };
}
