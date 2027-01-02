# Conventions

- **Accounts never see each other.** Every read starts from the caller's account. A row of another
  account is answered exactly as one that does not exist: 404, `not_found`.
- **A change leaves a trail.** Every change a person makes through the API is recorded with
  `audit.record`, in the same transaction as the change.
- **Other systems hear about it.** A change to an invoice, a subscription or a customer publishes an
  event to the outbox, in the same transaction. Nothing is sent from a handler.
- **Personal data stays home.** Names and email addresses never go into a log line, an event or an
  audit entry. Ids do.
- **Time comes from `ctx.now`**, or the `now` a job is given. Never from the system clock.
- **Money follows [decision 3](decisions/0003-money.md).**
- **A `POST` that creates or moves money honours `idempotency-key`**, through `once`.
- **Lists are paged** with `page`. Walking every page gives each row exactly once, also when many rows
  were made at the same moment, as the nightly job does.
- **Only an `admin` or `support` user changes anything.** A `viewer` gets 403, `forbidden`.
- **Bad input is 422, `invalid`**, and changes nothing.
- **An endpoint is done when `docs/api.md` lists it.**
