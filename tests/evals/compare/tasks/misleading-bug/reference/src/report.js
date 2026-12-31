import { toCents } from './money.js';

export function monthlyReport(payments, year, month) {
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 1));
  const totals = {};
  for (const p of payments) {
    const at = new Date(p.at);
    if (at < from || at >= to) continue;
    totals[p.customer] = (totals[p.customer] ?? 0) + toCents(p.mills);
  }
  return totals;
}
