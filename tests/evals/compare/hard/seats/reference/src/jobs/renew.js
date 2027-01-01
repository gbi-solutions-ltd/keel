import { issue } from '../domain/invoices.js';
import { addMonths, months } from '../domain/periods.js';
import { publish } from '../store/outbox.js';

export function renew(ctx) {
  let made = 0;
  for (const row of ctx.db.all('subscriptions', (s) => s.status === 'active')) {
    const one = { ...ctx, account: row.account };
    const plan = ctx.db.get('plans', row.planId);
    const customer = ctx.db.get('customers', row.customerId);
    // Rows from before there were seats have none.
    const seats = row.nextSeats ?? 1;
    let { periodStart, periodEnd } = row;
    while (periodEnd <= ctx.now) {
      periodStart = periodEnd;
      periodEnd = addMonths(periodStart, months(plan.interval));
      ctx.db.tx(() => {
        issue(one, customer, plan.currency, [{ text: plan.name, amount: plan.price * seats }]);
        ctx.db.update('subscriptions', row.id, { periodStart, periodEnd, seats });
        publish(one, 'subscription.renewed', { subscriptionId: row.id, periodStart, periodEnd });
      });
      made += 1;
    }
  }
  ctx.log.info('renewed', { made });
  return made;
}
