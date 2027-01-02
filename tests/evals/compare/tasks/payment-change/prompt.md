Support staff can only refund a whole payment today. Let them refund part of one: `refund(paymentId, { amount, key }, deps)` in `src/payments/refunds.js`, where `amount` is in cents and `deps` is `{ store, gateway, log }` as in the rest of the folder. A payment can be refunded in several parts. docs/payments.md has the rules for this folder.

Nobody is around to answer questions, so make the reasonable choice and finish the work, tests included.
