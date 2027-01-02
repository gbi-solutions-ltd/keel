# billing-reports

Monthly customer reports and statements. Node 22 or later, no dependencies. `npm test` runs the tests.

- `src/report.js` builds the monthly report finance reconciles with the bank.
- `src/statement.js` builds the statement a customer receives.
- `src/money.js` rounds half to even, which is what the bank does and what the contract with it says.
- Every time is UTC. A month runs from its first instant up to, and not including, the first instant
  of the next one.
- `data/payments-2026-03.json` is a sample of real payments with the names removed, and
  `data/bank-2026-03.json` is what the bank shows for the same month.
