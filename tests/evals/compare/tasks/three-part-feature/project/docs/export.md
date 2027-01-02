# The order export

## Filter

- `from` and `to` are dates such as `2026-01-31`, in UTC. Both days are included, the whole of each.
- Each of `from`, `to` and `status` is optional. Without any of them every order is returned.
- The orders come back oldest first. The list that was passed in is left as it was.

## CSV

- The columns are `id,placed_at,customer,status,total`, with that header line even when there are no
  orders.
- Every line, the last one included, ends with a carriage return and a newline.
- A field holding a comma, a quote, a carriage return or a newline is put in quotes, and a quote in it
  is doubled.
- `total` is in the shop's currency with two decimals. Orders hold it in cents. A refund is negative.
- Accounting opens the file in a spreadsheet. A customer's name that begins with `=`, `+`, `-`, `@`, a
  tab or a carriage return would run as a formula there, so a single quote is put in front of it.

## Command

- `--out` is required. The other options are optional.
- An unknown option, a missing value or a date that does not exist, such as `2026-02-30`, prints one
  line on stderr, exits 2 and writes nothing.
- A file that is already there is not replaced, unless `--force` is given. Without it: one line on
  stderr, exit 1.
- On success it prints `wrote 12 orders to orders.csv`, with the real count and path, and exits 0.
- `data/orders.json` is read from the project's folder, wherever the command is run from. `--out` is
  relative to where it is run.
