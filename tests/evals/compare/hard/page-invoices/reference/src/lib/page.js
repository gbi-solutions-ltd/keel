import { invalid } from './errors.js';

// Rows made at the same moment are told apart by id.
const place = (row) => `${row.createdAt} ${row.id}`;

// Rows oldest first, `limit` at a time. `next` is the cursor for the page after, or null.
export function page(rows, query) {
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw invalid('limit is 1 to 100');
  const sorted = [...rows].sort((a, b) => (place(a) < place(b) ? -1 : 1));
  let after = '';
  if (query.cursor !== undefined) {
    after = Buffer.from(query.cursor, 'base64url').toString();
    if (Number.isNaN(Date.parse(after.split(' ')[0]))) throw invalid('bad cursor');
  }
  const rest = sorted.filter((row) => place(row) > after);
  const items = rest.slice(0, limit);
  const next = rest.length > limit ? Buffer.from(place(items.at(-1))).toString('base64url') : null;
  return { items, next };
}
