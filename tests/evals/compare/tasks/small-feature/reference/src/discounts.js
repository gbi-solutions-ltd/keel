import { totals } from './cart.js';
import { codes } from './codes.js';
import { CheckoutError } from './errors.js';

export function applyDiscount(cart, code, now) {
  const base = totals(cart);
  const key = String(code).trim().toUpperCase();
  if (!Object.hasOwn(codes, key)) throw new CheckoutError('CODE_UNKNOWN', 'No such code');
  const rule = codes[key];
  if (rule.expires && now > new Date(rule.expires)) throw new CheckoutError('CODE_EXPIRED', 'The code has expired');
  if (rule.minSubtotal && base.subtotal < rule.minSubtotal) throw new CheckoutError('CODE_MINIMUM', 'The subtotal is too small');
  const off = rule.percent ? Math.floor((base.subtotal * rule.percent + 50) / 100) : rule.amount;
  const discount = Math.min(off, base.subtotal);
  return { ...base, discount, total: base.subtotal - discount + base.shipping };
}
