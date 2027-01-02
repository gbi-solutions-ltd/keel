# Writes that arrive twice or together

Read this when more than one request or worker can write the same data, or the project receives
webhooks. Every rule here is about a write that is correct once, alone, on a laptop, and wrong when
it is repeated or overlaps with another one.

## An idempotency key is a stored row, not a header

**The rule: the key, the request it came with and the answer are stored, and a unique constraint
decides who was first.** `house-defaults.md` says which endpoints need a key. This is how one works.

- **Scope the key to the caller and the operation.** Unique on principal, operation and key. *Why:
  keys are chosen by callers, so two customers will choose the same one, and a key unique on its own
  answers one of them with the other's response.*
- **Write the key and the effect in one transaction**, where the effect is in your database. A
  second request then waits on the constraint and finds the finished answer. *Why: stored before, a
  crash leaves a key with no effect; stored after, it leaves an effect with no key, and the retry
  repeats it.*
- **Where the effect is a call to someone else, commit the key as `in progress` first**, and pass
  the partner a key derived from it. A retry that finds `in progress` gets a `409` with its own
  error code and a `Retry-After`, so the caller waits rather than reports a failure. Once the call
  may have been sent, the row stays until the outcome is known, whatever went wrong: reconcile it
  per `resilience.md`, never delete it or run it again blind.
- **Store a hash of the request.** The same key with a different body gets a `422`. *Why: it is a
  bug in the caller, and replaying the first answer tells them a payment they never made succeeded.*
- **Replay the original status and body**, after checking that the caller may still see them. Store
  final answers, a business refusal included. Where your own database rolled back, a `5xx` stores
  nothing, and nor does a request rejected before any work started, so the caller can try again with
  the same key.
- **Say how long a key is kept**, and keep it longer than the caller's longest retry. For money, a
  unique business reference on the record outlives the key and is what stops a duplicate next month.

**In a UI, the key is made at the first submit and reused only while the outcome is unknown**: a
timeout, a lost connection, a `5xx`, an in-progress `409`. Changed details or a final answer, a
refusal included, mean a new key. *Why: a key made on every request is no key, and one kept for the
life of the form answers a corrected amount with a `422`, or a topped-up account with the old
refusal.*

**A `401`, a `403`, a `429` or any other rejection before work started settles nothing about an
earlier attempt**, so after a timeout the key stays. Find out what happened before accepting changed
details: retry with the same key, or look the record up. *Why: the first payment may have gone
through, and a new key pays again.*

## Two people edit the same record

**The rule: a write based on something read earlier proves that it has not changed since.**

Without it the second save wins and the first is gone, with no error for anyone to report.

- **Let the database do the arithmetic.** `SET stock = stock - 1 WHERE id = ? AND stock >= 1`, then
  check that one row changed. Prefer this: there is no gap between reading and writing.
- **A version column for anything a person edits.** The form carries the version it loaded, the
  update says `WHERE id = ? AND version = ?`, and no row changed means a `409` that shows what the
  other person saved. Over HTTP, `ETag` with `If-Match` and a `412` is the same rule.
- **A row lock, `SELECT ... FOR UPDATE`, where the decision needs code**: read a balance, apply a
  limit, write. Hold it for that and nothing else.
- **A uniqueness rule is a constraint, never a check before an insert.** Two requests both pass the
  check.

## Transaction boundaries

- **A transaction spans the writes that must be atomic, and nothing else.** No HTTP call, no
  publish, no queue operation, no waiting on anything you do not control. A transaction held open
  across a network call holds its locks for the duration of somebody else's outage.
- **Take locks in a consistent order** across the codebase, or two paths locking two rows in
  opposite orders will deadlock under load and never in testing.
- **Know your isolation level and write it down.** Read committed, the default in most databases,
  lets another transaction change a balance between your read and your write, so use one of the
  defences above. A stricter level does not replace them unless you have tested it: PostgreSQL's
  repeatable read refuses a lost update and MySQL's does not. Where the database does refuse, the
  code retries the whole transaction.
- **Long transactions are an availability problem**, not a style one. They hold locks and they keep
  the database's cleanup from advancing.

## Receiving a webhook

**The rule: verify it, store it, answer, then work.** The endpoint is open to the internet, so until
the signature is checked the body is a stranger's input.

- **Verify over the raw bytes, before parsing.** Recompute the signature and compare in constant
  time. A failure is a `401` with nothing read from the body and nothing stored but a count. *Why: a
  body parsed and written out again differs by a space or a key order, so a real delivery fails.*
- **Reject a signed timestamp outside a few minutes of now**, where the provider signs one. Five is
  usual. Where its retries keep the first timestamp, the window has to cover its retry period. *Why:
  a captured delivery is valid forever otherwise.*
- **Store the raw event with its delivery id, unique on provider and id, then answer `2xx`.** A
  repeat gets the same `2xx` and no second effect. *Why: providers send again when your answer was
  slow or lost, and an answer given before the insert loses the event if the process dies.*
- **Do the work from the stored row**, or from an outbox row written with it, per `async-work.md`.
  Never store the id and then publish: a crash between the two loses the event, and the provider's
  retry looks like a repeat. *Why: the provider's timeout is a few seconds, and work past it is a
  retry that arrives while the first is still running.*
- **Expect events late and out of order.** Where the state matters, fetch it from the provider. For
  money, match amount, currency and reference to your own record before acting.
- **Accept two secrets during a rotation**, then remove the old one. One secret per provider and
  environment, or a test event is accepted in production.
- **Reconcile on a schedule** against the provider's list. *Why: a webhook that never arrives raises
  no error anywhere.*

Sending them is in `api-contracts.md`.

## Testing it

- The same key twice at the same moment, in parallel: one effect, and both callers get an answer
  they can act on.
- The same key with a changed body is refused. Two callers with the same key do not see each other.
- The first attempt commits and its response is lost; the retry gets that response.
- Two edits from the same version: the second is refused and the first survives.
- A webhook with one byte changed, an old timestamp, and a repeated id: refused, refused, no effect.

## What review looks for

- An idempotency key looked up and then inserted in two steps, or unique without the caller.
- A key generated inside the function that retries.
- A stored answer replayed for a different body.
- Read, decide, write, with no lock, version or condition on the write.
- A uniqueness check in code with no constraint behind it.
- An HTTP call or a publish inside a database transaction.
- A webhook handler that parses before verifying, compares with `==`, or answers before storing.
- A webhook that moves money on its own amount, with no match to our record.
