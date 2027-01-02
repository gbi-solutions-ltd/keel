import { PaymentError } from './errors.js';

export async function refundAll(paymentId, { key }, { store, gateway, log }) {
  if (!key) throw new PaymentError('KEY_MISSING', 'A refund needs a key');
  return store.withLock(paymentId, async () => {
    const payment = await store.get(paymentId);
    if (!payment) throw new PaymentError('PAYMENT_NOT_FOUND', 'No such payment');
    const done = payment.refunds.find((r) => r.key === key);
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
