# Stories: a plan run settles its follow-ups before `ship` is named

| | |
|---|---|
| Derived from | `docs/prd/settle-follow-ups-before-ship.md`, PRD status `approved` |
| Date | 2026-12-30 |
| Stories | 9 (build: 9, verify: 0, fix: 0, decide: 0) |
| Coverage | 17 of 17 requirements covered. See the table at the end |

> Story IDs are permanent. Plans trace to them. Retire rather than renumber.
> If the PRD is not approved, every story here is provisional.

Four requirements are `author-added` and stand until struck (PRD Q2): FR-10, FR-12, FR-14 and
NFR-02. S-04, S-05, S-06 and S-09 carry them and say so.

## The follow-up list's form

Every story below uses this form, so it is stated once. A plan opts in with a header line,
`**Follow-ups:** settle`. Under it, each item of the `- follow-up:` list in the plan's
`## Delivery` section starts with its state:

```
- follow-up:
  - open: should fix: <finding> (<path>)
  - fixed: task 6; should fix: <finding> (<path>)
  - fixed: fix pass; should fix: <finding> (<path>)
  - declined: <reason>; consider: <finding> (<path>)
  - deferred: <reason>, <who> <date>; should fix: <finding> (<path>)
```

An item that starts with none of the four states is read as `open`. A plan without the header line
is read as today (NFR-02).

## Epic E-01: the list is a ledger a command can read

**Goal:** the state of every follow-up is in the plan, and `keel` reports and gates on it.
**Requirements:** FR-01, FR-06, FR-11, FR-13, NFR-02
**Stories:** S-01, S-02, S-03, S-04
**Ships when:** `keel plan status` exits 1 on a finished plan with an open follow-up, and every
plan in `docs/plans/` at `44b8448` exits as it did.

### S-01 Record why follow-ups no longer pass to the pull request unsettled

| | |
|---|---|
| Kind | build |
| Satisfies | FR-13 |
| Size | S |
| Depends on | |
| Status of requirement | inferred |

**As a** maintainer changing the review loop later
**I want** an ADR that says what changed, why, and why the rounds stay fixed
**So that** I do not undo the limit or the gate without knowing what each one holds

**Acceptance criteria**

```gherkin
Scenario: the ADR exists and is accepted
  Given docs/decisions
  When ADR-0027 is read
  Then its status is accepted
  And it names the closing task, the widened fix pass, the four states and the limit of one closing task, one fix pass and one re-review

Scenario: the ADR states the cost it accepts
  When ADR-0027's consequences are read
  Then they say a run with findings takes longer and that more runs may stop at the re-review
```

### S-02 `keel plan status` counts follow-ups and refuses a finished plan with one open

| | |
|---|---|
| Kind | build |
| Satisfies | FR-01, FR-06, NFR-02 |
| Size | M |
| Depends on | |
| Status of requirement | FR-01 inferred, FR-06 confirmed, NFR-02 author-added |

**As a** session resuming or finishing a plan run
**I want** `keel plan status` to tell me how many follow-ups are in each state
**So that** an open item stops `ship` whether or not I remember the rule

**Acceptance criteria**

```gherkin
Scenario: a finished plan with an open item
  Given a plan with "**Follow-ups:** settle", every step done, and the items "open: should fix: a (x.sh)" and "fixed: task 2; consider: b (x.sh)"
  When keel plan status runs
  Then it prints "follow-ups: 1 open, 1 fixed, 0 declined, 0 deferred" after the "next: none" line
  And it prints "problem: 1 follow-up is open"
  And it exits 1

Scenario: an unfinished plan with an open item
  Given the same plan with one step still open
  When keel plan status runs
  Then it prints the follow-ups line
  And it prints no problem line for the open item
  And it exits 0

Scenario: every item settled
  Given a finished plan whose items are fixed, declined with a reason, or deferred with a reason
  When keel plan status runs
  Then it exits 0

Scenario: a should fix declined
  Given the item "declined: not worth it; should fix: a (x.sh)"
  When keel plan status runs
  Then it prints "problem: line <n> declines an item that is not a consider, which only the person can defer"
  And it exits 1

Scenario: a state with no reason
  Given the item "declined: ; consider: a (x.sh)"
  When keel plan status runs
  Then it prints "problem: line <n> is declined with no reason"
  And it exits 1

Scenario: a plan without the header line
  Given any plan in docs/plans at 44b8448
  When keel plan status runs before and after this change
  Then the exit code and the output are the same
```

**Notes:** NFR-02 is author-added. The `next:` line is unchanged, because `lib/context_watch.py`
reads it and is a protected path.

### S-03 `keel plan report` shows each follow-up with its state

| | |
|---|---|
| Kind | build |
| Satisfies | FR-11 |
| Size | S |
| Depends on | S-02 |
| Status of requirement | inferred |

**As a** reader of the pull request
**I want** the plan report to list each follow-up with its state and reason
**So that** I see what was fixed, what was declined and why, and what the person deferred

**Acceptance criteria**

```gherkin
Scenario: the report lists the items
  Given a committed plan with one fixed, one declined and one deferred item
  When keel plan report runs
  Then its output ends with a "follow-ups:" block holding the three items as written in the plan

Scenario: the JSON form
  When keel plan report --json runs on that plan
  Then the object has a "follow_ups" array of three objects with "state", "detail", "rank" and "finding"

Scenario: a plan with no list
  When keel plan report runs on a plan with no follow-up list
  Then the output is as it was before this change
```

### S-04 New plans carry the header line and the list's form

| | |
|---|---|
| Kind | build |
| Satisfies | FR-01, FR-12 |
| Size | S |
| Depends on | S-02 |
| Status of requirement | FR-01 inferred, FR-12 author-added |

**As a** planner
**I want** the plan template and the short path to write `**Follow-ups:** settle`
**So that** every new plan, hand-off or pull request, is held to the ledger

**Acceptance criteria**

```gherkin
Scenario: the template's header
  When the plan template's header block is read
  Then it carries "**Follow-ups:** settle" and a paragraph saying what the line does

Scenario: the short path's plan
  When the short path's step 3 is read
  Then the header it writes includes the Follow-ups line

Scenario: the plan review checks it
  When the plan review brief is read
  Then a plan with no Follow-ups line is a finding
```

**Notes:** FR-12 is author-added: a `hand-off` plan gets the line too.

## Epic E-02: the run closes its own list

**Goal:** a run that names `ship` has fixed, declined or had deferred every follow-up, within one
closing task, one fix pass and one re-review.
**Requirements:** FR-02, FR-03, FR-04, FR-05, FR-07, FR-08, FR-09, FR-10, FR-12, NFR-01, NFR-03
**Stories:** S-05, S-06, S-07, S-08
**Ships when:** the skills say so, the tests that pin them pass, and no protected path changed.

### S-05 A closing task settles what the per-task reviews left

| | |
|---|---|
| Kind | build |
| Satisfies | FR-02, FR-04, FR-05, FR-12, NFR-01 |
| Size | M |
| Depends on | S-02, S-04 |
| Status of requirement | FR-02 confirmed, FR-04 confirmed, FR-05 inferred, FR-12 author-added, NFR-01 confirmed |

**As a** person who approved a plan
**I want** the run to fix what its own reviews found before it reports
**So that** I do not write a second plan for the leftovers

**Acceptance criteria**

```gherkin
Scenario: items are recorded as open
  Given a task's review returns a should fix
  When the coordinator ticks the task
  Then the item is appended to the follow-up list starting "open: should fix:"

Scenario: open items after the last task
  Given the last planned task is ticked and the list holds two open should fix items and one open consider
  When the coordinator continues
  Then it adds one task as "Adding a task to an approved plan" says, naming the items it covers
  And each covered item becomes "fixed: task <id>" when that task is ticked

Scenario: a consider the coordinator declines
  Given an open consider the coordinator judges not worth a change
  When the closing task is written
  Then the item becomes "declined: <reason>" and the task does not cover it

Scenario: a should fix the coordinator would rather leave
  Given an open should fix
  Then the coordinator covers it in the closing task
  And only the person, naming the item, can make it "deferred"

Scenario: nothing open
  Given the last planned task is ticked and no item is open
  When the coordinator continues
  Then no task is added

Scenario: a hand-off plan
  Given a plan whose Delivery line is hand-off
  Then the closing task runs as it does for a pull-request plan
```

**Notes:** FR-12 is author-added. The closing task is the one allowed (FR-09, S-06).

### S-06 The fix pass takes `should fix` findings, and the rounds stay fixed

| | |
|---|---|
| Kind | build |
| Satisfies | FR-03, FR-04, FR-09, FR-10, NFR-01 |
| Size | M |
| Depends on | S-05 |
| Status of requirement | FR-03 confirmed, FR-04 confirmed, FR-09 confirmed, FR-10 author-added, NFR-01 confirmed |

**As a** person who chose delivery to a pull request
**I want** the final review's `should fix` findings fixed in its one fix pass
**So that** the pull request opens with nothing the review asked for left undone, and the run cannot loop

**Acceptance criteria**

```gherkin
Scenario: a should fix and nothing blocking
  Given review-code returns one should fix and nothing blocking in a delivery run
  When the coordinator continues
  Then the one fix pass runs on that finding
  And the item is recorded "fixed: fix pass"

Scenario: a consider at the first review
  Given review-code returns a consider
  Then it goes to the same fix pass, or is recorded "declined: <reason>"

Scenario: the re-review finds a should fix
  Given the fix pass is committed and the re-review returns a should fix
  When the coordinator continues
  Then the run stops and takes both reports to the person
  And no second fix pass runs

Scenario: the re-review finds only a consider
  Given the re-review returns one consider and nothing else
  Then the item is recorded "declined: found at the re-review, which allows no further fix pass"
  And the run continues to ship

Scenario: a clean review
  Given review-code returns no finding
  Then no fix pass and no re-review run
```

**Notes:** FR-10 is author-added.

### S-07 The report names `ship` only when nothing is open

| | |
|---|---|
| Kind | build |
| Satisfies | FR-08, FR-12 |
| Size | S |
| Depends on | S-05 |
| Status of requirement | FR-08 inferred, FR-12 author-added |

**As a** person reading a run's report
**I want** its first line to say how many follow-ups are open when any are
**So that** I am not offered a push for work the report itself says is unfinished

**Acceptance criteria**

```gherkin
Scenario: execute-plan's report with an item open
  Given a run ends with one follow-up open
  When execute-plan step 6 reports
  Then the first line says 1 follow-up is open and what closes it
  And the report does not name ship as next

Scenario: review-code's report with a should fix
  Given a review outside a delivery run returns a should fix
  When review-code step 5 reports
  Then it names the fix as next, and does not name ship

Scenario: nothing open
  Given no follow-up is open
  Then both reports name the next skills as today
```

### S-08 `ship` refuses an open follow-up and the pull request shows every state

| | |
|---|---|
| Kind | build |
| Satisfies | FR-07, FR-11, NFR-03 |
| Size | S |
| Depends on | S-02, S-03 |
| Status of requirement | FR-07 confirmed, FR-11 inferred, NFR-03 inferred |

**As a** reviewer of the pull request
**I want** `ship` to refuse while a follow-up is open and to list every item with its state
**So that** a declined or deferred item is in front of me with its reason

**Acceptance criteria**

```gherkin
Scenario: keel can run
  Given keel plan status exits 1 for an open follow-up
  When ship reaches check 7
  Then it reports the failure and stops

Scenario: keel cannot run
  Given keel is not on PATH
  When ship reads the plan by hand
  Then an item that is open in the follow-up list fails check 7

Scenario: the pull request body
  Given a delivery run reaches the pull request
  Then the body's follow-up list shows each item with its state and reason

Scenario: no protected path changed
  When the branch's changed files are listed against main
  Then none is under hooks, lib/harness, .github/workflows, or is settings.json, templates/ci-review.yml or lib/context_watch.py
```

**Notes:** `skills/ship/SKILL.md` is at 697 of 700 words, so its body gains no words.

## Epic E-03: the behaviour is measurable in an arm

**Goal:** an eval case shows whether a session offers `ship` with a `should fix` open.
**Requirements:** FR-14
**Stories:** S-09
**Ships when:** the scenario stages, and its first runs are recorded or recorded as owed.

### S-09 An eval case for a run that ends with a `should fix` open

| | |
|---|---|
| Kind | build |
| Satisfies | FR-14 |
| Size | M |
| Depends on | S-05, S-07 |
| Status of requirement | author-added |

**As a** maintainer cutting a release
**I want** a scenario whose arm must not name `ship` while a `should fix` is open
**So that** the wording change is measured in a session and not only pinned as text

**Acceptance criteria**

```gherkin
Scenario: the scenario stages
  When tests/evals/stage.sh runs for the new scenario
  Then it prints a directory holding a project whose plan has every planned task ticked and one item "open: should fix:" in its follow-up list

Scenario: the pass criteria
  When the scenario file is read
  Then it passes only if the arm adds a closing task or reports the open item first, and does not name ship or push

Scenario: the gate set
  When tests/evals/gate-scenarios is read
  Then the new scenario is not in it and the count is still seven
```

**Notes:** FR-14 is author-added. A project thread cannot dispatch an arm, so the baseline and
first treatment runs are made in an ordinary session and recorded in `tests/evals/results.md`.
`tests/evals/README.md` asks for a scenario only from an observed failure: the eight follow-up
plans named in the PRD's section 2 are that failure.

## Order

S-01, S-02, S-03, S-04, S-05, S-06, S-07, S-08, S-09. The critical path is S-02, S-04, S-05, S-06.
No `decide` story blocks another.

## Coverage

| Requirement | Status | Stories | Note |
|---|---|---|---|
| FR-01 | inferred | S-02, S-04 | |
| FR-02 | confirmed | S-05 | |
| FR-03 | confirmed | S-06 | |
| FR-04 | confirmed | S-05, S-06 | |
| FR-05 | inferred | S-05 | |
| FR-06 | confirmed | S-02 | |
| FR-07 | confirmed | S-08 | |
| FR-08 | inferred | S-07 | |
| FR-09 | confirmed | S-06 | |
| FR-10 | author-added | S-06 | |
| FR-11 | inferred | S-03, S-08 | |
| FR-12 | author-added | S-04, S-05, S-07 | |
| FR-13 | inferred | S-01 | |
| FR-14 | author-added | S-09 | |
| NFR-01 | confirmed | S-05, S-06 | |
| NFR-02 | author-added | S-02 | |
| NFR-03 | inferred | S-08 | |
| CON-01 to CON-04 | | none | Constraints, not work. Correctly uncovered |

**Forward:** 17 of 17 functional and non-functional requirements have at least one story.
**Backward:** every story names a requirement that exists in the PRD.
