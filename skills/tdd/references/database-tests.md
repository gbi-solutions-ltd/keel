# Test against a real database

Read this when the behaviour reads or writes a database.

Where behaviour touches persistence, a mocked repository proves your code called a method. A real
database proves the data that ended up stored is the data you meant. Those diverge on exactly the
things that cause production incidents.

What only a real database catches:

| Class | Example |
|---|---|
| Constraints | A unique index the code assumed, or did not. A `NOT NULL` on a column the code sometimes omits |
| Transactions | A rollback that leaves a row behind, or a lock held across a call that should not be |
| Types and precision | A `NUMERIC(18,2)` receiving a float. `1.005` stored as `1.00`. A currency precision that is silently zero |
| Concurrency | Two writers, a lost update, an optimistic version check that never fires because a row lock made it redundant |
| Query correctness | A join that drops rows, an `ORDER BY` that is not deterministic, a migration that disagrees with the model |

**Assert on the stored row, not the return value.** Write through the real path, then read it back
with a separate query. A function returning what you passed it tells you nothing; a row that came
back from the database with the right value, type, and precision tells you everything.

For money specifically: write an amount, read it back, assert the exact value and its currency. That
single test catches float storage, wrong precision, and a currency taken from the request instead of
the account.

## Making it cheap enough to do

- **Testcontainers**, or docker compose, so the database is disposable and matches production's major
  version. A test against SQLite when production is Postgres tests SQLite.
- **Migrate, do not hand-craft the schema.** A test schema built by hand drifts from production and
  then hides the migration bug you most need to find.
- **A transaction per test, rolled back**, or truncate between tests. Never share mutable rows: it
  couples tests to order, which is the most common cause of a suite that passes alone and fails
  together.
- **Keep it in a separate command**, `verify.test_integration`, so the fast suite stays fast. Both run
  in CI; only the fast one runs on every save.
- **Seed the minimum.** A fixture that inserts forty rows to test one behaviour hides which row
  mattered.
