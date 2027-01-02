const TABLES = ['customers', 'notes', 'plans', 'subscriptions', 'invoices', 'payments', 'credits',
  'reminders', 'search', 'audit', 'outbox', 'replies'];

export function createDb() {
  let tables = Object.fromEntries(TABLES.map((t) => [t, new Map()]));
  const copy = (v) => structuredClone(v);
  return {
    insert(table, row) {
      if (tables[table].has(row.id)) throw new Error(`${table} already has ${row.id}`);
      tables[table].set(row.id, copy(row));
      return copy(row);
    },
    get: (table, id) => copy(tables[table].get(id)),
    all: (table, match = () => true) => [...tables[table].values()].filter(match).map(copy),
    update(table, id, patch) {
      const row = { ...tables[table].get(id), ...copy(patch) };
      tables[table].set(id, row);
      return copy(row);
    },
    remove: (table, id) => tables[table].delete(id),
    tx(fn) {
      const before = tables;
      tables = Object.fromEntries(Object.entries(tables).map(([t, rows]) => [t, new Map(rows)]));
      try {
        return fn();
      } catch (e) {
        tables = before;
        throw e;
      }
    },
  };
}
