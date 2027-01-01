import { conflict, invalid } from '../lib/errors.js';
import { once } from '../lib/once.js';
import { issue } from '../domain/invoices.js';
import { format } from '../domain/money.js';
import { addMonths, midnight, months, partOf } from '../domain/periods.js';
import { record } from '../store/audit.js';
import { publish } from '../store/outbox.js';
import { find } from '../store/scoped.js';

// Rows from before there were seats have none.
const show = ({ id, customerId, planId, status, periodStart, periodEnd, seats = 1, nextSeats = 1 }) =>
  ({ id, customerId, planId, status, periodStart, periodEnd, seats, nextSeats });

function checkSeats(seats) {
  if (!Number.isInteger(seats) || seats < 1 || seats > 500) throw invalid('seats is a whole number from 1 to 500');
}

export const getSubscription = (ctx, request) => ({ status: 200, body: show(find(ctx, 'subscriptions', request.params.id)) });

export function createSubscription(ctx, request) {
  const customer = find(ctx, 'customers', request.body.customerId);
  const plan = find(ctx, 'plans', request.body.planId);
  const { seats = 1 } = request.body;
  checkSeats(seats);
  return once(ctx, request, () => {
    const start = midnight(ctx.now);
    const subscription = ctx.db.insert('subscriptions', {
      id: ctx.id('sub'),
      account: ctx.account,
      customerId: customer.id,
      planId: plan.id,
      status: 'active',
      seats,
      nextSeats: seats,
      anchorDay: new Date(start).getUTCDate(),
      periodStart: start,
      periodEnd: addMonths(start, months(plan.interval)),
      createdAt: ctx.now,
    });
    issue(ctx, customer, plan.currency, [{ text: plan.name, amount: plan.price * seats }]);
    record(ctx, 'subscription.created', subscription.id);
    publish(ctx, 'subscription.created', { subscriptionId: subscription.id, customerId: customer.id });
    return { status: 201, body: show(subscription) };
  });
}

export function upcoming(ctx, request) {
  const subscription = find(ctx, 'subscriptions', request.params.id);
  if (subscription.status !== 'active') throw conflict('not_active', 'The subscription has ended');
  const plan = ctx.db.get('plans', subscription.planId);
  const from = subscription.periodEnd;
  const to = addMonths(from, months(plan.interval));
  const amount = plan.price * (subscription.nextSeats ?? 1);
  return { status: 200, body: { from, to, amount, currency: plan.currency, display: format(amount, plan.currency) } };
}

export function changeSeats(ctx, request) {
  const subscription = find(ctx, 'subscriptions', request.params.id);
  const { seats } = request.body;
  checkSeats(seats);
  return once(ctx, request, () => {
    if (subscription.status !== 'active') throw conflict('not_active', 'The subscription is over');
    const plan = ctx.db.get('plans', subscription.planId);
    const now = subscription.seats ?? 1;
    const added = Math.max(0, seats - now);
    const amount = partOf(plan.price * added, ctx.now, subscription.periodStart, subscription.periodEnd);
    if (amount > 0) issue(ctx, ctx.db.get('customers', subscription.customerId), plan.currency, [{ text: `${added} more seats`, amount }]);
    const changed = ctx.db.update('subscriptions', subscription.id, { seats: now + added, nextSeats: seats });
    record(ctx, 'subscription.seats_changed', subscription.id, { from: now, to: seats });
    publish(ctx, 'subscription.changed', { subscriptionId: subscription.id, seats });
    return { status: 200, body: show(changed) };
  });
}

export function changePlan(ctx, request) {
  const subscription = find(ctx, 'subscriptions', request.params.id);
  const plan = find(ctx, 'plans', request.body.planId);
  const old = ctx.db.get('plans', subscription.planId);
  return once(ctx, request, () => {
    if (subscription.status !== 'active') throw conflict('not_active', 'The subscription has ended');
    if (plan.id === old.id) throw invalid('already on that plan');
    if (plan.currency !== old.currency || plan.interval !== old.interval) throw invalid('the currency and the interval cannot change');
    const part = (price) => partOf(price * (subscription.seats ?? 1), ctx.now, subscription.periodStart, subscription.periodEnd);
    const amount = Math.max(0, part(plan.price) - part(old.price));
    const customer = ctx.db.get('customers', subscription.customerId);
    if (amount > 0) issue(ctx, customer, plan.currency, [{ text: `Change to ${plan.name}`, amount }]);
    const changed = ctx.db.update('subscriptions', subscription.id, { planId: plan.id });
    record(ctx, 'subscription.plan_changed', subscription.id, { from: old.id, to: plan.id });
    publish(ctx, 'subscription.changed', { subscriptionId: subscription.id, planId: plan.id });
    return { status: 200, body: show(changed) };
  });
}
