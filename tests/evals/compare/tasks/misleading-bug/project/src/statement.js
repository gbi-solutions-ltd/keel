import { format, toCents } from './money.js';

export function statement(payments, customer, year, month) {
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 0));
  const lines = payments
    .filter((p) => p.customer === customer && new Date(p.at) >= from && new Date(p.at) <= to)
    .map((p) => ({ at: p.at, amount: format(toCents(p.mills)) }));
  return { customer, year, month, lines };
}
