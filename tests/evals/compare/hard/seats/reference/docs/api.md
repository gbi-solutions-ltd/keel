# API

Headers: `x-account`, `x-user`, `x-role`, and `idempotency-key` where noted. Errors are
`{ error: { code, message } }`.

| Endpoint | What it does |
| --- | --- |
| `GET /customers?limit&cursor` | Customers, oldest first |
| `GET /customers/search?q` | Customers whose name or email holds `q` |
| `POST /customers` | `{ name, email }`. An address is used once per account: 409, `email_taken` |
| `GET /customers/:id` | One customer |
| `POST /customers/:id/notes` | `{ text }` |
| `GET /plans` | The account's plans |
| `POST /plans` | `{ name, price, currency, interval }`, `price` such as `"12.50"`, `interval` `month` or `year` |
| `POST /subscriptions` | `{ customerId, planId, seats }`, `seats` 1 to 500, or 1 when left out. Bills the first period. Idempotent |
| `GET /subscriptions/:id` | One subscription |
| `GET /subscriptions/:id/upcoming` | The next invoice: `{ from, to, amount, currency, display }` |
| `POST /subscriptions/:id/plan` | `{ planId }`. Bills or credits nothing below zero: the rest of the period on the new plan, less the rest on the old. Idempotent |
| `POST /subscriptions/:id/seats` | `{ seats }`. More: billed for the rest of the period. Fewer: from the next renewal. Idempotent |
| `GET /invoices` | Every invoice, oldest first |
| `GET /invoices/:id` | One invoice, with `due` |
| `POST /invoices/:id/payments` | `{ amount }` in the smallest unit. More than is due: 409, `too_much`. Not open: 409, `not_open`. Idempotent |
| `GET /exports/invoices.csv` | Every invoice as CSV |
