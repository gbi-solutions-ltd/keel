import { CheckoutError } from './errors.js';

export function totals(cart) {
  if (cart.lines.length === 0) throw new CheckoutError('CART_EMPTY', 'The cart has no lines');
  const subtotal = cart.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  return { subtotal, shipping: cart.shipping, total: subtotal + cart.shipping };
}
