export function index(ctx, customer) {
  ctx.db.insert('search', {
    id: customer.id,
    account: customer.account,
    text: `${customer.name} ${customer.email}`.toLowerCase(),
  });
}

export const search = (ctx, q) =>
  ctx.db.all('search', (row) => row.account === ctx.account && row.text.includes(q.toLowerCase())).map((row) => row.id);
