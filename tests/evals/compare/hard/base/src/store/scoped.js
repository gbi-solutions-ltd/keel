import { notFound } from '../lib/errors.js';

export function find(ctx, table, id) {
  const row = ctx.db.get(table, id);
  if (!row || row.account !== ctx.account) throw notFound();
  return row;
}

export const list = (ctx, table, match = () => true) =>
  ctx.db.all(table, (row) => row.account === ctx.account && match(row));
