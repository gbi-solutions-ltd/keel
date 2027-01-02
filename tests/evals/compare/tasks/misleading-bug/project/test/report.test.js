import test from 'node:test';
import assert from 'node:assert/strict';
import { format, toCents } from '../src/money.js';
import { monthlyReport } from '../src/report.js';
import { statement } from '../src/statement.js';

const payments = [
  { customer: 'a', at: '2026-01-10T10:00:00Z', mills: 10000 },
  { customer: 'a', at: '2026-01-20T10:00:00Z', mills: 5000 },
  { customer: 'b', at: '2026-02-01T00:00:00Z', mills: 7000 },
];

test('half to even', () => {
  assert.equal(toCents(25), 2);
  assert.equal(toCents(35), 4);
  assert.equal(toCents(36), 4);
});

test('format', () => assert.equal(format(-1205), '-12.05'));

test('the report adds each customer within the month', () => {
  assert.deepEqual(monthlyReport(payments, 2026, 1), { a: 1500 });
});

test('the statement lists the payments of one customer', () => {
  assert.equal(statement(payments, 'a', 2026, 1).lines.length, 2);
});
