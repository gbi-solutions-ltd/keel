import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../kit.js';

function from(day, interval = 'month') {
  const w = world(`${day}T09:00:00.000Z`);
  const s = w.subscribe(w.customer(), w.plan('30.00', { interval }));
  const end = () => w.call('GET', `/subscriptions/${s.id}`).body.periodEnd.slice(0, 10);
  const night = (d) => { w.at(`${d}T02:00:00.000Z`); w.app.run('renew'); return end(); };
  const next = () => { const { from: a, to: b } = w.call('GET', `/subscriptions/${s.id}/upcoming`).body; return [a.slice(0, 10), b.slice(0, 10)]; };
  return { ...w, s, end, night, next };
}

test('from 31 January', () => {
  const w = from('2026-01-31');
  assert.deepEqual([w.end(), w.night('2026-02-28'), w.night('2026-03-31'), w.night('2026-04-30'), w.night('2026-05-31')],
    ['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30']);
});
test('from 30 January', () => {
  const w = from('2026-01-30');
  assert.deepEqual([w.end(), w.night('2026-02-28'), w.night('2026-03-30')], ['2026-02-28', '2026-03-30', '2026-04-30']);
});
test('from 30 April it stays the 30th', () => {
  const w = from('2026-04-30');
  assert.deepEqual([w.end(), w.night('2026-05-30')], ['2026-05-30', '2026-06-30']);
});
test('the middle of the month is as before', () => {
  const w = from('2026-01-15');
  assert.deepEqual([w.end(), w.night('2026-02-15')], ['2026-02-15', '2026-03-15']);
});
test('a late job catches up on the right days', () => {
  const w = from('2026-01-31');
  assert.equal(w.night('2026-05-02'), '2026-05-31');
  assert.equal(w.invoices().length, 4);
});
test('a yearly one from 29 February', () => {
  const w = from('2024-02-29', 'year');
  assert.deepEqual([w.end(), w.night('2025-02-28'), w.night('2026-02-28'), w.night('2027-02-28')],
    ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
});
test('the upcoming invoice agrees, before February ends', () => assert.deepEqual(from('2026-01-31').next(), ['2026-02-28', '2026-03-31']));
test('the upcoming invoice agrees, after it', () => {
  const w = from('2026-01-31'); w.night('2026-02-28');
  assert.deepEqual(w.next(), ['2026-03-31', '2026-04-30']);
});
test('a subscription that already slipped goes back to its day', () => {
  const w = from('2026-01-31');
  w.db.update('subscriptions', w.s.id, { periodStart: '2026-02-28T00:00:00.000Z', periodEnd: '2026-03-28T00:00:00.000Z' });
  assert.equal(w.night('2026-03-28'), '2026-04-30');
});
