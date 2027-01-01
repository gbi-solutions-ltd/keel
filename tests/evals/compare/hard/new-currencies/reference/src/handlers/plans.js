import { invalid } from '../lib/errors.js';
import { format, lowest, parse } from '../domain/money.js';
import { record } from '../store/audit.js';
import { list } from '../store/scoped.js';

const show = (p) => ({ id: p.id, name: p.name, price: p.price, currency: p.currency, interval: p.interval, display: format(p.price, p.currency) });

export const listPlans = (ctx) => ({ status: 200, body: { items: list(ctx, 'plans').map(show) } });

export function createPlan(ctx, request) {
  const { name, price, currency, interval } = request.body;
  if (typeof name !== 'string' || !name.trim()) throw invalid('name is required');
  if (!['month', 'year'].includes(interval)) throw invalid('interval is month or year');
  const amount = parse(price, currency);
  if (amount < lowest(currency)) throw invalid(`the lowest price is ${format(lowest(currency), currency)}`);
  return ctx.db.tx(() => {
    const plan = ctx.db.insert('plans', { id: ctx.id('pln'), account: ctx.account, name, price: amount, currency, interval, createdAt: ctx.now });
    record(ctx, 'plan.created', plan.id);
    return { status: 201, body: show(plan) };
  });
}
