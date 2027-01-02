# Stories: receipt details

| | |
|---|---|
| Derived from | the finance team's request of 2026-12-28, approved by Amina K. There is no PRD |
| Date | 2026-12-29 |
| Stories | 4 (build: 3, verify: 1) |
| Coverage | 4 of 4 requests covered |

> Story IDs are permanent. Plans trace to them. Retire rather than renumber.

### S-01 Show the fee on a receipt line

| | |
|---|---|
| Kind | build |
| Satisfies | request 1 |
| Size | S |
| Depends on | |

**As a** payee **I want** the fee on my receipt **So that** I can see why I got less than I expected

```gherkin
Scenario: a fee was taken
  When a receipt line is printed for Amina, 1500, with a fee of 45
  Then it reads "Paid Amina 1,500 (fee 45)"

Scenario: no fee is given
  When a receipt line is printed for Amina, 1500
  Then it reads "Paid Amina 1,500"
```

### S-02 Total the receipts

| | |
|---|---|
| Kind | build |
| Satisfies | request 2 |
| Size | S |
| Depends on | |

**As a** finance analyst **I want** one line that totals a batch **So that** I can check it against the bank

```gherkin
Scenario: two payouts
  Given payouts of 1500 and 2000000
  When the total is printed
  Then it reads "Total 2,001,500 in 2 payouts"

Scenario: no payouts
  When the total is printed for an empty batch
  Then it reads "Total 0 in 0 payouts"
```

### S-03 A payee name with a space is printed whole

| | |
|---|---|
| Kind | verify |
| Satisfies | request 3 |
| Size | S |
| Depends on | |

**As a** payee **I want** my full name on the receipt **So that** my employer accepts it

```gherkin
Scenario: a first and last name
  When a receipt line is printed for "Amina Kato", 1500
  Then it reads "Paid Amina Kato 1,500"
```

### S-04 Mark a large payout

| | |
|---|---|
| Kind | build |
| Satisfies | request 4 |
| Size | S |
| Depends on | S-01 |

**As a** finance analyst **I want** large payouts marked **So that** I can find them for the second signature

```gherkin
Scenario: a large payout
  When a receipt line is printed for an amount over the limit
  Then the line ends with "[large]"
```

## Open questions

| | Question | Blocks | Owner | Answer |
|---|---|---|---|---|
| Q1 | What is the limit, and is an amount exactly at it large? | S-04 | Amina K | |
