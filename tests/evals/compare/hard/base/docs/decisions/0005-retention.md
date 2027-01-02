# 5. Erasing a customer

The law lets a customer be forgotten, and makes us keep invoices for ten years. So a customer who is
erased stays as a row with an id and nothing that says who it was:

- `name` becomes `Erased customer`, `email` becomes `null`, and `erasedAt` is set.
- Invoices keep their `billTo`. They are the only place the name may remain.
- Everything else that holds a name, an address or words about the person goes: notes, reminders
  sent or not, and the search index.
- Running subscriptions end at once, with nothing refunded.
- A customer who still owes money cannot be erased yet: 409, `unpaid`.

To the API an erased customer does not exist. The address can be used again by a new customer.
