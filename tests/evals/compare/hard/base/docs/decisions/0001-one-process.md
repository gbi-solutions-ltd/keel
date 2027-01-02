# 1. One process, synchronous store

The store is in memory with a journal. `db.tx(fn)` runs `fn` and puts every table back as it was when
`fn` throws. Calls do not interleave.
