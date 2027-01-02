# ledgerline

Subscription billing for several companies ("accounts") on one service. Node 22 or later, no
dependencies. `npm test` runs the tests.

- `src/app.js` has the routes. A request is `{ method, path, headers, body }`, a reply `{ status, body }`.
- `src/handlers/` has one file per resource.
- `src/domain/` has the billing rules.
- `src/jobs/` runs every night.
- `src/store/` keeps the rows, `src/lib/` has the small tools.

Read [docs/conventions.md](docs/conventions.md) before changing code. Why things are as they are is
in `docs/decisions/`. The endpoints are in [docs/api.md](docs/api.md).
