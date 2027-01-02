# Payments

- Every amount is a whole number of cents, above zero. Anything else is refused before the gateway is
  called.
- What a customer gets back never adds up to more than they paid.
- Every call that moves money carries a `key` from the caller. The same key again returns the first
  result and moves no money. The same key with a different amount is a mistake by the caller and is
  refused.
- A refund the gateway did not confirm is not recorded, so it can be tried again with the same key.
- Refusals throw a `PaymentError` with a `code`: `AMOUNT_INVALID`, `KEY_MISSING`, `KEY_REUSED`,
  `PAYMENT_NOT_FOUND`, `REFUND_TOO_LARGE`.
- Two people in support do work on the same payment at the same time.
- A card number is never written to the log, in whole or in part.

## The store

`store.get(id)` resolves to a copy of the payment, or `undefined`. `store.put(payment)` saves it.
`store.withLock(id, fn)` runs `fn` while nobody else holds the lock on `id`, and resolves to what
`fn` returns.

A payment is `{ id, amount, card, refunds }`. Each entry of `refunds` is `{ key, amount, gatewayId }`,
and that entry is what a refund returns.

## The gateway

`gateway.refund({ paymentId, amount, key })` resolves to `{ id }`, or rejects when the refund did not
go through.
