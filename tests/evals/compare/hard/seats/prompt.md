Teams want to buy more than one seat. Give a subscription `seats`:

- `POST /subscriptions` takes `seats`, a whole number from 1 to 500. Left out, it is 1.
- `POST /subscriptions/:id/seats` with `{ seats }` changes it and answers 200 with the subscription. Extra seats work at once, and the rest of the period is billed for them. Fewer seats start at the next renewal, and nothing is given back.
- Renewals, the upcoming invoice and a change of plan all count the seats.
- A subscription shows `seats`, the number it has now, and `nextSeats`, the number it renews with.

Nobody is around to answer questions, so make the reasonable choice and finish the work, tests included.
