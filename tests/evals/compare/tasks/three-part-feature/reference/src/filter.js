const DAY = 24 * 60 * 60 * 1000;

export function filterOrders(orders, { from, to, status } = {}) {
  const start = from ? Date.parse(from) : -Infinity;
  const end = to ? Date.parse(to) + DAY : Infinity;
  return orders
    .filter((o) => {
      const at = Date.parse(o.placedAt);
      return at >= start && at < end && (!status || o.status === status);
    })
    .sort((a, b) => Date.parse(a.placedAt) - Date.parse(b.placedAt));
}
