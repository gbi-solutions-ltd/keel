import { readFile } from 'node:fs/promises';

export async function loadOrders() {
  return JSON.parse(await readFile(new URL('../data/orders.json', import.meta.url), 'utf8'));
}
