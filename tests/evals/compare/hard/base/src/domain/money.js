import { invalid } from '../lib/errors.js';

export const CURRENCIES = ['EUR', 'USD', 'GBP'];

export const format = (amount, currency) => `${currency} ${(amount / 100).toFixed(2)}`;

// "12.50" to 1250.
export function parse(text, currency) {
  if (!CURRENCIES.includes(currency)) throw invalid('unknown currency');
  if (typeof text !== 'string' || !/^\d+(\.\d{1,2})?$/.test(text)) throw invalid('price is an amount such as 12.50');
  return Math.round(Number(text) * 100);
}
