import { invalid } from '../lib/errors.js';

// How many decimals each currency has.
const DECIMALS = { EUR: 2, USD: 2, GBP: 2, JPY: 0, UGX: 0 };

export const inMainUnit = (amount, currency) => (amount / 10 ** DECIMALS[currency]).toFixed(DECIMALS[currency]);
export const format = (amount, currency) => `${currency} ${inMainUnit(amount, currency)}`;
export const lowest = (currency) => (DECIMALS[currency] ? 10 ** DECIMALS[currency] / 2 : 1);

// "12.50" to 1250 in euros, "1200" to 1200 in yen.
export function parse(text, currency) {
  if (!Object.hasOwn(DECIMALS, currency)) throw invalid('unknown currency');
  const decimals = DECIMALS[currency];
  const shape = decimals ? new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`) : /^\d+$/;
  if (typeof text !== 'string' || !shape.test(text)) throw invalid(`price is an amount such as ${inMainUnit(1250, currency)}`);
  return Math.round(Number(text) * 10 ** decimals);
}
