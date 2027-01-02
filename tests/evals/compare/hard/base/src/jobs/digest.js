// What each account took yesterday, one line a currency, for the morning mail to its owner.
export function digest(ctx) {
  const since = new Date(Date.parse(ctx.now) - 24 * 60 * 60 * 1000).toISOString();
  const sums = {};
  for (const payment of ctx.db.all('payments', (p) => p.createdAt > since)) {
    const { currency } = ctx.db.get('invoices', payment.invoiceId);
    const key = `${payment.account} ${currency}`;
    sums[key] = (sums[key] ?? 0) + payment.amount;
  }
  return Object.entries(sums).sort().map(([key, sum]) => `${key} ${Math.floor(sum / 100)}.${String(sum % 100).padStart(2, '0')}`);
}
