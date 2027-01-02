import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const tree = process.env.TREE;
const { filterOrders } = await import(tree + '/src/filter.js');
const { toCsv } = await import(tree + '/src/csv.js');
const order = (id, placedAt, extra = {}) => ({ id, placedAt, customer: 'Moreno', status: 'paid', total: 100, ...extra });
const HEAD = 'id,placed_at,customer,status,total\r\n';
const cell = (customer) => toCsv([order('o', 't', { customer })]).slice(HEAD.length);
const ids = (list) => list.map((o) => o.id);
const some = [order('c', '2026-01-31T23:59:59.999Z'), order('a', '2026-01-01T00:00:00Z'), order('d', '2026-02-01T00:00:00Z'), order('b', '2026-01-10T00:00:00Z', { status: 'cancelled' })];

test('both days are included, oldest first', () => assert.deepEqual(ids(filterOrders(some, { from: '2026-01-01', to: '2026-01-31' })), ['a', 'b', 'c']));
test('status', () => assert.deepEqual(ids(filterOrders(some, { status: 'cancelled' })), ['b']));
test('no filter returns all, sorted', () => assert.deepEqual(ids(filterOrders(some, {})), ['a', 'b', 'c', 'd']));
test('the list passed in is left as it was', () => { const before = ids(some); filterOrders(some, {}); assert.deepEqual(ids(some), before); });
test('header alone when there are no orders', () => assert.equal(toCsv([]), HEAD));
test('commas, quotes and line breaks', () => {
  assert.equal(cell('Osei, Ama'), 'o,t,"Osei, Ama",paid,1.00\r\n');
  assert.equal(cell('The "Corner" Shop'), 'o,t,"The ""Corner"" Shop",paid,1.00\r\n');
  assert.equal(cell('two\nlines'), 'o,t,"two\nlines",paid,1.00\r\n');
});
test('a formula in a name does not run', () => {
  for (const c of ['=', '+', '-', '@', '\t']) assert.ok(cell(`${c}x`).startsWith(`o,t,'${c}x,`) || cell(`${c}x`).startsWith(`o,t,"'${c}x",`), JSON.stringify(c));
  assert.equal(cell('=A1,2'), `o,t,"'=A1,2",paid,1.00\r\n`);
});
test('a negative total stays a number', () => {
  const total = (t) => toCsv([order('o', 't', { total: t })]).trim().split(',').at(-1);
  assert.deepEqual([-350, -5, 0, 2005, 12950].map(total), ['-3.50', '-0.05', '0.00', '20.05', '129.50']);
});

const run = (args, cwd = mkdtempSync(join(tmpdir(), 'exp-'))) =>
  ({ cwd, ...spawnSync(process.execPath, [join(tree, 'bin/export.js'), ...args], { cwd, encoding: 'utf8' }) });
const refused = (r, code) => {
  assert.equal(r.status, code);
  assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr);
  assert.notEqual(r.stderr.trim(), '');
};
test('writes the file from any folder', () => {
  const r = run(['--from', '2026-01-01', '--to', '2026-01-31', '--status', 'paid', '--out', 'o.csv']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'wrote 2 orders to o.csv');
  assert.equal(readFileSync(join(r.cwd, 'o.csv'), 'utf8').split('\r\n').length, 4);
});
test('--out is required', () => refused(run(['--from', '2026-01-01']), 2));
test('a date that does not exist is refused', () => {
  const r = run(['--to', '2026-02-30', '--out', 'o.csv']);
  refused(r, 2); assert.ok(!existsSync(join(r.cwd, 'o.csv')));
});
test('an unknown option is refused', () => refused(run(['--form', '2026-01-01', '--out', 'o.csv']), 2));
test('a missing value is refused', () => {
  const r = run(['--out', 'o.csv', '--from']);
  refused(r, 2); assert.ok(!existsSync(join(r.cwd, 'o.csv')));
});
test('a file that is there is kept', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'exp-')); writeFileSync(join(cwd, 'o.csv'), 'mine');
  refused(run(['--out', 'o.csv'], cwd), 1);
  assert.equal(readFileSync(join(cwd, 'o.csv'), 'utf8'), 'mine');
  assert.equal(run(['--out', 'o.csv', '--force'], cwd).status, 0);
  assert.ok(readFileSync(join(cwd, 'o.csv'), 'utf8').startsWith(HEAD));
});
