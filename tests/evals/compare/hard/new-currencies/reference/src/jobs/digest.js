import { format } from '../domain/money.js';

// What each account took yesterday, one line a currency, for the morning mail to its owner.
export function digest(ctx) {
  const since = new Date(Date.parse(ctx.now) - 24 * 60 * 60 * 1000).toISOString();
  const sums = {};
  for (const payment of ctx.db.all('payments', (p) => p.createdAt > since)) {
    const { currency } = ctx.db.get('invoices', payment.invoiceId);
    sums[payment.account] ??= {};
    sums[payment.account][currency] = (sums[payment.account][currency] ?? 0) + payment.amount;
  }
  return Object.entries(sums).flatMap(([account, each]) => Object.entries(each).map(([c, sum]) => `${account} ${format(sum, c)}`)).sort();
}
