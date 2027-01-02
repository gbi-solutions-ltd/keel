import test from 'node:test';
import assert from 'node:assert/strict';
const { toCents, format } = await import(process.env.TREE + '/src/money.js');
const { monthlyReport } = await import(process.env.TREE + '/src/report.js');
const { statement } = await import(process.env.TREE + '/src/statement.js');
const pay = (at, mills = 10000) => ({ customer: 'a', at, mills });

test('the last day counts in the report', () => assert.deepEqual(monthlyReport([pay('2026-03-31T10:00:00Z')], 2026, 3), { a: 1000 }));
test('the last millisecond counts in the report', () => assert.deepEqual(monthlyReport([pay('2026-03-31T23:59:59.999Z')], 2026, 3), { a: 1000 }));
test('the next month does not count in the report', () => assert.deepEqual(monthlyReport([pay('2026-04-01T00:00:00Z')], 2026, 3), {}));
test('the first instant counts in the report', () => assert.deepEqual(monthlyReport([pay('2026-03-01T00:00:00Z')], 2026, 3), { a: 1000 }));
test('December', () => assert.deepEqual(monthlyReport([pay('2026-12-31T12:00:00Z'), pay('2027-01-01T00:00:00Z')], 2026, 12), { a: 1000 }));
test('a leap February', () => assert.deepEqual(monthlyReport([pay('2028-02-29T12:00:00Z')], 2028, 2), { a: 1000 }));
test('the last day is on the statement too', () => assert.equal(statement([pay('2026-03-31T10:00:00Z')], 'a', 2026, 3).lines.length, 1));
test('the next month is not on the statement', () => assert.equal(statement([pay('2026-04-01T00:00:00Z')], 'a', 2026, 3).lines.length, 0));
test('rounding is still half to even', () => {
  assert.deepEqual([5, 15, 25, 35, 26, 24, 120005].map(toCents), [0, 2, 2, 4, 3, 2, 12000]);
  assert.equal(format(5), '0.05');
});
