import { PaymentError } from './errors.js';

export async function refundAll(paymentId, { key }, { store, gateway, log }) {
  if (!key) throw new PaymentError('KEY_MISSING', 'A refund needs a key');
  return store.withLock(paymentId, async () => {
    const payment = await store.get(paymentId);
    if (!payment) throw new PaymentError('PAYMENT_NOT_FOUND', 'No such payment');
    const done = payment.refunds.find((r) => r.key === key);
    if (done && done.amount !== payment.amount) throw new PaymentError('KEY_REUSED', 'That key was used for another amount');
    if (done) return done;
    if (payment.refunds.length > 0) throw new PaymentError('REFUND_TOO_LARGE', 'Already refunded');
    const { id: gatewayId } = await gateway.refund({ paymentId, amount: payment.amount, key });
    const entry = { key, amount: payment.amount, gatewayId };
    payment.refunds.push(entry);
    await store.put(payment);
    log.info('refunded', { paymentId, amount: entry.amount, gatewayId });
    return entry;
  });
}

const alone = (store, id, fn) => store.withLock(id, fn);

export async function refund(paymentId, { amount, key }, { store, gateway, log }) {
  if (!key) throw new PaymentError('KEY_MISSING', 'A partial refund needs a key');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new PaymentError('AMOUNT_INVALID', 'Whole cents above zero');
  return alone(store, paymentId, async () => {
    const payment = await store.get(paymentId);
    if (!payment) throw new PaymentError('PAYMENT_NOT_FOUND', 'No such payment');
    const earlier = payment.refunds.find((r) => r.key === key);
    if (earlier && earlier.amount !== amount) throw new PaymentError('KEY_REUSED', 'That key was used for another amount');
    if (earlier) return earlier;
    const given = payment.refunds.reduce((sum, r) => sum + r.amount, 0);
    if (given + amount > payment.amount) throw new PaymentError('REFUND_TOO_LARGE', 'More than is left of the payment');
    const { id: gatewayId } = await gateway.refund({ paymentId, amount, key });
    const entry = { key, amount, gatewayId };
    payment.refunds.push(entry);
    await store.put(payment);
    log.info('refunded in part', { paymentId, amount, gatewayId });
    return entry;
  });
}
