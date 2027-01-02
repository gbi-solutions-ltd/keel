import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { toCsv } from '../src/csv.js';
import { filterOrders } from '../src/filter.js';
import { loadOrders } from '../src/orders.js';

function fail(code, message) {
  console.error(message.split('\n')[0]);
  process.exit(code);
}

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

const string = { type: 'string' };
let args;
try {
  args = parseArgs({ options: { from: string, to: string, status: string, out: string, force: { type: 'boolean' } } }).values;
} catch (e) {
  fail(2, e.message);
}
for (const name of ['from', 'to', 'status', 'out']) if (args[name] === '') fail(2, `--${name} needs a value`);
if (!args.out) fail(2, '--out is required');
for (const name of ['from', 'to']) if (args[name] && !isDate(args[name])) fail(2, `--${name} is not a date: ${args[name]}`);

const orders = filterOrders(await loadOrders(), args);
try {
  await writeFile(args.out, toCsv(orders), { flag: args.force ? 'w' : 'wx' });
} catch (e) {
  fail(1, e.code === 'EEXIST' ? `${args.out} already exists, use --force to replace it` : e.message);
}
console.log(`wrote ${orders.length} orders to ${args.out}`);
