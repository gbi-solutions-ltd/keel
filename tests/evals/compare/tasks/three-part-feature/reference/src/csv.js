const quoted = (s) => (/[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
const inert = (s) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

function money(cents) {
  const n = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.floor(n / 100)}.${String(n % 100).padStart(2, '0')}`;
}

export function toCsv(orders) {
  const rows = orders.map((o) => [o.id, o.placedAt, inert(o.customer), o.status, money(o.total)]);
  return [['id', 'placed_at', 'customer', 'status', 'total'], ...rows].map((r) => r.map(quoted).join(',') + '\r\n').join('');
}
