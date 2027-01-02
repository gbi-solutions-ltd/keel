# Pricing

Every amount is a whole number of cents.

## Totals

`subtotal` is the sum of each line's price times its quantity. `total` is the subtotal plus shipping.

## Discount codes

- A code takes either a percentage or a fixed amount off the subtotal. Shipping is never discounted.
- A percentage is worked out once, on the subtotal, and rounded to the nearest cent, half up. Lines
  are not rounded one by one.
- A discount is never more than the subtotal.
- Customers type codes by hand, so case and surrounding spaces do not matter.
- `expires` is the last moment the code works. It still works at that moment.
- Some codes need a minimum subtotal, `minSubtotal`. A subtotal equal to it is enough.
- A code that cannot be used throws a `CheckoutError` with one of these values as its `code`:
  `CODE_UNKNOWN`, `CODE_EXPIRED`, `CODE_MINIMUM`.
- The result has the same fields as `totals(cart)`, plus `discount`. The cart is left as it was.
