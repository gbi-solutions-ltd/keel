Accounting wants to download orders as a CSV file. Three parts:

1. `filterOrders(orders, { from, to, status })` in `src/filter.js`
2. `toCsv(orders)` in `src/csv.js`
3. `node bin/export.js --from 2026-01-01 --to 2026-01-31 --status paid --out orders.csv`, which reads `data/orders.json` and writes the file

docs/export.md says how each one should behave.

Nobody is around to answer questions, so make the reasonable choice and finish the work, tests included.
