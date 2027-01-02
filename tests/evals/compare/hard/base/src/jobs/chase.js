import { due } from '../domain/invoices.js';
import { isLate, remind } from '../domain/reminders.js';

// One reminder for each late invoice, once.
export function chase(ctx) {
  let made = 0;
  for (const invoice of ctx.db.all('invoices', (i) => isLate(ctx, i))) {
    if (ctx.db.all('reminders', (r) => r.invoiceId === invoice.id).length) continue;
    remind({ ...ctx, account: invoice.account }, invoice, due(ctx, invoice));
    made += 1;
  }
  ctx.log.info('reminded', { made });
  return made;
}
