# Stories: faster mockup checks, then a design direction that covers construction

| | |
|---|---|
| Derived from | `docs/prd/mockup-design-and-speed.md`, PRD status `approved` (Bernard, 2026-12-21) |
| Date | 2026-12-21 |
| Stories | 18 (build: 14, verify: 2, fix: 2, decide: 0) |
| Coverage | 23 of 23 requirements covered. See the table at the end |

> Story IDs are permanent. Plans trace to them. Retire rather than renumber.

Order is the PRD's: epic E-01 (Part A) ships before E-02 (Part B). In each epic, the eval story
comes first, so every change is measured against a "before".

**Critical path:** S-01, then S-02, S-03, S-04 and S-05, then S-06, S-07, S-08, S-10, S-12, S-16.

## Epic E-01: the check pass takes a quarter of the time and misses nothing

**Goal:** a builder runs every pre-client check with one command, in at most 25% of today's time,
and every planted defect is still caught.
**Requirements:** FR-01 to FR-07, NFR-01 to NFR-03, NFR-05
**Stories:** S-01 to S-06, S-17 and S-18 (added 2026-12-22)
**Ships when:** S-06 passes on the eval fixture.

### S-01 An eval times the full check pass and counts the planted defects it catches

| | |
|---|---|
| Kind | build |
| Satisfies | FR-07 |
| Size | M |
| Depends on | none |
| Status of requirement | confirmed |

**As a** keel maintainer
**I want** a repeatable measure of the check pass's wall-clock time and of what it catches
**So that** every speed change is judged against a recorded "before"

**Acceptance criteria**

```gherkin
Scenario: a clean fixture
  Given the fixed mockup fixture with no planted defect
  When the eval runs the full check pass
  Then it records the pass's wall-clock time
  And every check exits 0

Scenario: each planted defect is caught
  Given the fixture with one planted defect per check (a spill, an axe violation, a failed behaviour, a pixel change)
  When the eval runs the full check pass
  Then it records, per defect, whether the check meant to catch it failed

Scenario: the before is kept
  Given the eval has run on the engine before any Part A change
  Then its time and catch list are written where the after run can read them
```

**Notes:** the fixture and the planted defects are the plan's choice. The mockup skill already
requires "plant a failure each check must catch".

### S-02 The spill check measures every width from one load per screen and state

| | |
|---|---|
| Kind | build |
| Satisfies | FR-02, FR-03, NFR-03 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | FR-02 confirmed, FR-03 confirmed, NFR-03 confirmed |

**As a** mockup builder
**I want** the spill check to resize one loaded page through its widths
**So that** its largest cost (about 86% of page loads) falls to one load per screen and state

**Acceptance criteria**

```gherkin
Scenario: one load per screen and state
  Given a mockup with 3 screens, 4 states each, and the 13 default widths
  When the spill check runs
  Then the mockup server receives 12 page requests, not 156

Scenario: the same findings as the old way
  Given the eval fixture with a planted spill at 390px
  When the spill check runs in its default mode and with the flag that restores one load per width
  Then both report the same spills at the same widths

Scenario: a menu the page closes on a resize
  Given a screen whose step opens a menu, and a page that closes it when the window is resized
  When the spill check runs in its default mode
  Then that screen alone is loaded once per width, and the menu is measured at each

Scenario: the larger-text and pseudo-locale runs still work
  Given the eval fixture
  When the spill check runs with --text 1.25 and with --locale pseudo
  Then each reports its findings as before the change

Scenario: baselines unchanged
  Given baseline screenshots of the eval fixture taken before the change
  When the baseline is compared after the change
  Then the mismatch is 0%
```

### S-03 The quality and behaviour checks run their cases concurrently

| | |
|---|---|
| Kind | build |
| Satisfies | FR-04 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | confirmed |

**As a** mockup builder
**I want** independent cases checked in parallel
**So that** the two serial checks stop setting the pace of the pass

**Acceptance criteria**

```gherkin
Scenario: same report as a serial run
  Given the eval fixture
  When the quality check runs concurrently and with one worker
  Then both reports list the same results in the same order

Scenario: a failure is still attributed to its case
  Given a planted axe violation on one screen and state
  When the quality check runs concurrently
  Then the report names that screen and state, and the check exits non-zero

Scenario: behaviours
  Given the eval fixture with a behaviour that fails
  When the behaviour check runs concurrently
  Then the report lists results in file order, names the failing behaviour, and exits non-zero
```

### S-04 The quality check reads 320px overflow from the page it already loaded

| | |
|---|---|
| Kind | build |
| Satisfies | FR-05 |
| Size | S |
| Depends on | S-03 |
| Status of requirement | confirmed |

**As a** mockup builder
**I want** the narrow-width overflow measured by resizing, not reloading
**So that** the quality check stops loading every page a third time

**Acceptance criteria**

```gherkin
Scenario: no third load
  Given a mockup with 2 viewports and N screen-states
  When the quality check runs
  Then the mockup server receives 2N page requests, not 3N

Scenario: overflow at 320px still caught
  Given a screen that scrolls horizontally by 40px at 320px
  When the quality check runs
  Then it reports "scrolls horizontally by 40px at 320px" and exits non-zero
```

### S-05 One command runs the whole pass and never pins and compares in one run

| | |
|---|---|
| Kind | build |
| Satisfies | FR-01, FR-06 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | FR-01 confirmed, FR-06 confirmed |

**As a** mockup builder
**I want** one command for every pre-client check, with one summary
**So that** I stop running nine commands by hand and stop trusting a check that cannot fail

**Acceptance criteria**

```gherkin
Scenario: a clean pass
  Given the eval fixture
  When the single command runs
  Then it prints one line per check with its exit status and report path
  And it exits 0

Scenario: one check fails
  Given a planted spill
  When the single command runs
  Then the summary marks the spill check failed, the other checks still run, and the command exits non-zero

Scenario: write and compare refused together
  When the single command is asked to write a baseline and compare against it in the same run
  Then it refuses with a message naming the two, and runs nothing

Scenario: the skill points at it
  Given the mockup skill's pre-client step
  Then it names the single command in place of the per-check list
```

### S-06 The pass meets its target with nothing missed

| | |
|---|---|
| Kind | verify |
| Satisfies | NFR-01, NFR-02, NFR-03 |
| Size | S |
| Depends on | S-02, S-03, S-04, S-05 |
| Status of requirement | NFR-01 confirmed, NFR-02 inferred, NFR-03 confirmed |

**As a** keel maintainer
**I want** the after measurement compared with S-01's before
**So that** Part A is shown to work, not assumed to

**Acceptance criteria**

```gherkin
Scenario: time
  Given S-01's recorded before time
  When the eval runs after S-02 to S-05
  Then the pass takes at most 25% of the before time

Scenario: detection
  Given S-01's catch list
  When the eval runs after S-02 to S-05
  Then every planted defect caught before is caught after

Scenario: pixels
  Then the fixture's baseline comparison shows 0% mismatch
```

**Notes:** NFR-02 is `inferred`, so the detection scenario is provisional. A failure here becomes a
`fix` story, not a quiet widening of this one.

**Result, 2026-12-22** (plan `docs/plans/2026-12-21-mockup-check-speed.md`, task 7; 3 runs each,
back to back on one machine; before at 9466251, after at 6e6a248):

| Scenario | Result |
|---|---|
| time | **Fails.** 66.5s against 211.7s, 31% of the before; the target 25% needs 52.9s |
| detection | Passes. 6 of 6 planted defects caught before are caught after |
| pixels | Passes. 30 of 30 cases at 0% mismatch |

| Step | Before | After |
|---|---|---|
| check-config | 0.1s | 0.1s |
| inventory | 20.3s | 20.3s |
| quality-check | 68.2s | 16.9s |
| spill-check | 43.8s | 6.7s |
| spill-check --text 1.25 | 44.4s | 6.4s |
| spill-check --locale pseudo | 21.1s | 3.2s |
| check-behaviours | 2.3s | 1.4s |
| visual-diff | 11.4s | 11.4s |

The steps E-01 left alone, inventory and visual-diff, take 31.6s of the after, more than the 25%
budget by themselves.
S-18 closed the time scenario on 2026-12-22: 30.1s against 212.6s, 14% of the before, at a like
load.

### S-17 The sharded gate's behaviours phase opens one page per shard unless told otherwise

| | |
|---|---|
| Kind | fix |
| Satisfies | NFR-05 |
| Size | S |
| Depends on | S-03 |
| Status of requirement | confirmed |

**As a** builder running `gate-sharded.sh` on a large mockup
**I want** its behaviours phase to open no more pages at once than it did before S-03
**So that** a gate tuned for a loaded machine does not start timing out after an upgrade

**Acceptance criteria**

```gherkin
Scenario: the default is one worker per shard
  Given a mockup, the default 4 behaviour shards and no worker count set
  When gate-sharded.sh runs its behaviours phase
  Then each check-behaviours shard runs with 1 worker, 4 pages at once in all

Scenario: the worker count is settable
  Given a worker count of 3 for the behaviours phase
  When gate-sharded.sh runs it
  Then each check-behaviours shard runs with 3 workers, and the behaviours merge is given no worker count

Scenario: a worker count that is not an integer of 1 or more
  Given the behaviours phase is on and the worker count is 0, or 2x
  When gate-sharded.sh starts
  Then it exits 2 naming the worker count before any shard runs
  And with the behaviours phase off (0 shards) the worker count is not checked
```

**Notes:** a regression S-03 caused: `check-behaviours.mjs` gained a pool of 4 workers, so the
default 4 shards open 16 pages, where they opened 4. The behaviours merge refuses `--workers`, so
the gate's `BEH_ARGS` cannot lower it. Found by plan `2026-12-21-mockup-check-speed` task 4.

### S-18 The check pass closes the gap to a quarter of its time

| | |
|---|---|
| Kind | fix |
| Satisfies | NFR-01, with NFR-02 and NFR-03 held |
| Size | M |
| Depends on | S-06 |
| Status of requirement | NFR-01 confirmed, NFR-02 inferred, NFR-03 confirmed |

**As a** mockup builder
**I want** the full check pass at a quarter of its old time, as NFR-01 asks
**So that** S-06's time scenario passes, instead of stopping at 31%

**Acceptance criteria**

```gherkin
Scenario: time
  Given FR-07's fixture, the before at 9466251, and 3 runs each measured back to back on one machine
  When the full pass runs before and after this story
  Then the after takes at most 25% of the before (52.9s against S-06's 211.7s)

Scenario: detection held
  Given the 6 planted defects of FR-07's eval
  When the after pass runs on each
  Then all 6 are still caught

Scenario: pixels held
  Given a baseline written by the before
  When the after compares the fixture against it
  Then every case's mismatch is 0
```

**Notes:** decided by Bernard on 2026-12-22 after S-06 measured 66.5s, 31% of the before. The two
steps E-01 left alone, inventory (20.3s) and visual-diff (11.4s), take 31.6s, more than the budget
by themselves. The plan starts by measuring where inventory's time goes and whether `check-mockup`
can run steps that do not depend on each other side by side. CON-02 holds: no accessibility check
is skipped to save time.

**Result, 2026-12-22** (plan `docs/plans/2026-12-22-review-fixes.md`, task 5; 3 runs each, back to
back on one machine; before at 9466251, after at eee68bf, where the pass runs up to 3 checks at once
and the bench fixture sets `expansionCheck`, so the pseudo locale still runs):

| Scenario | Result |
|---|---|
| time | Passes. 30.1s against 212.6s, 14% of the before (target 25%) |
| detection | Passes. 6 of 6 planted defects caught before are caught after |
| pixels | Passes. 30 of 30 cases at 0% mismatch, in the first measure below |

The load average was 10.3 when the before started and 12.6 when the after started, on 10 cores, so
the first pair stood. Each step's time is its own, taken while others ran: inventory 21.5s,
quality-check 18.2s, visual-diff 11.9s, the rest 7.1s or less.

The first measure (plan `docs/plans/2026-12-22-check-pass-concurrent.md`, task 2; after at 736790a)
gave 29.6s against 216.2s, also 14%, with 6 of 6 plants caught, but at loads of 15.7 and 4.8, so it
was taken again as above. Both befores are within 2% of S-06's 211.7s.

## Epic E-02: a direction, chosen before the first screen, that covers construction

**Goal:** every mockup is built to a recorded direction covering regions, figures, tables, page
header and navigation, reviewed against its rendered screens, and not a repeat of a past one.
**Requirements:** FR-08 to FR-18, NFR-04
**Stories:** S-07 to S-16
**Ships when:** S-16 passes.

### S-07 An eval builds one brief under two directions and judges them blind

| | |
|---|---|
| Kind | build |
| Satisfies | FR-18 |
| Size | M |
| Depends on | S-06 (Part A first, by the PRD's milestone) |
| Status of requirement | confirmed |

**As a** keel maintainer
**I want** a measure of whether directions change construction, not just colour
**So that** Part B is judged against its "before", which is today's single default recipe

**Acceptance criteria**

```gherkin
Scenario: the reviewer is blind
  Given two mockups built from one brief under two directions
  When the reviewer compares screenshots of the same screens
  Then it has been given neither brief nor either direction

Scenario: pass
  Given the reviewer names 3 or more of regions, figures, tables, page header and navigation as built differently
  Then the eval passes and records which points differed

Scenario: fail
  Given the reviewer names 2 or fewer
  Then the eval fails and records which points matched

Scenario: the before
  Given the mockup skill before Part B
  When the eval runs
  Then its result is recorded as the before
```

### S-08 An open brand gets three rendered direction previews, and the client picks one

| | |
|---|---|
| Kind | build |
| Satisfies | FR-08, FR-10 |
| Size | L |
| Depends on | S-07 |
| Status of requirement | FR-08 confirmed, FR-10 confirmed |

**As a** client whose brand is open
**I want** three directions I can see before anything is built
**So that** I choose the look rather than receiving the default

**Acceptance criteria**

```gherkin
Scenario: three previews before the first screen
  Given an intake whose brand is open
  When the intake reaches the direction step
  Then three one-page previews exist as viewable pages
  And no product screen has been built

Scenario: the previews differ in construction
  Given the three previews
  Then each pair differs in at least one of regions, figures, tables, page header and navigation, not only in colour and type

Scenario: the client's choice is recorded
  When the client picks one
  Then the brief names the chosen direction, and the other two are recorded as declined
```

### S-09 A fixed brand gets one proposed expression to accept or correct

| | |
|---|---|
| Kind | build |
| Satisfies | FR-09, FR-10 |
| Size | S |
| Depends on | S-08 |
| Status of requirement | FR-09 confirmed, FR-10 confirmed |

**As a** client with a fixed brand or design system
**I want** one proposal of how my brand is expressed, construction included
**So that** I am not asked to choose between options my brand already rules out

**Acceptance criteria**

```gherkin
Scenario: one proposal
  Given an intake whose brand or design system is fixed
  When the intake reaches the direction step
  Then one preview is shown, using the fixed brand, with its construction choices stated

Scenario: corrected
  When the client corrects a construction choice
  Then the brief records the correction before the first screen is built
```

### S-10 The chosen direction is recorded in the brief as concrete values

| | |
|---|---|
| Kind | build |
| Satisfies | FR-11 |
| Size | S |
| Depends on | S-08 |
| Status of requirement | inferred |

**As a** mockup builder
**I want** the direction written down as values, not adjectives
**So that** anyone building a screen builds the same thing

**Acceptance criteria**

```gherkin
Scenario: complete direction
  Given a chosen direction
  Then the brief lists named colours, type roles, and one sentence each for regions, figures, tables, page header and navigation

Scenario: incomplete direction
  Given a brief whose direction omits one of the five construction points
  When the mockup's pre-client checks run
  Then a finding names the missing point
```

**Notes:** provisional, because FR-11 is `inferred`.

### S-11 Every dispatched builder or fixer receives the recorded direction

| | |
|---|---|
| Kind | build |
| Satisfies | FR-12 |
| Size | S |
| Depends on | S-10 |
| Status of requirement | inferred |

**As a** mockup builder delegating screens
**I want** the direction in every agent's brief
**So that** no agent falls back on its own default recipe

**Acceptance criteria**

```gherkin
Scenario: a build dispatch
  Given a recorded direction
  When the skill dispatches an agent to build screens
  Then the dispatch text contains the brief's direction section

Scenario: a fix dispatch
  When the skill dispatches an agent to fix a finding
  Then the dispatch text contains the brief's direction section
```

**Notes:** provisional, because FR-12 is `inferred`.

### S-12 Rendered key screens are reviewed against the direction by an agent that did not build them

| | |
|---|---|
| Kind | build |
| Satisfies | FR-13, FR-14 |
| Size | M |
| Depends on | S-10 |
| Status of requirement | FR-13 confirmed, FR-14 confirmed |

**As a** mockup builder
**I want** the screens checked against the direction before the client sees them
**So that** a drift back to the default is caught by us, not by the client

**Acceptance criteria**

```gherkin
Scenario: review happens before round 1
  Given a mockup ready for its first client round
  Then a review of its key screens' screenshots against the brief's direction is recorded first

Scenario: independent reviewer
  Then the review was made by an agent that did not build those screens

Scenario: drift found
  Given the reviewer finds a screen whose figures are built unlike the direction
  When the screen is revised
  Then the brief's change log records the finding and the revision
```

### S-13 Module screens follow the chosen direction

| | |
|---|---|
| Kind | build |
| Satisfies | FR-15 |
| Size | M |
| Depends on | S-10 |
| Status of requirement | confirmed |

**As a** client
**I want** the sign-in, users and audit screens to look like the rest of my mockup
**So that** no part of it keeps the shared default look

**Acceptance criteria**

```gherkin
Scenario: a module copied in
  Given a mockup with a recorded direction and the users-roles module
  When its screens are reviewed under S-12
  Then they are judged against the same direction as every other screen

Scenario: conversion still works
  Given a restyled module
  Then its component blocks keep their names and class prefixes, and the inventory reports no orphan block
```

### S-14 A direction that repeats a past one is flagged, and the record names no client

| | |
|---|---|
| Kind | build |
| Satisfies | FR-16, NFR-04 |
| Size | M |
| Depends on | S-10 |
| Status of requirement | FR-16 confirmed, NFR-04 confirmed |

**As a** mockup builder
**I want** to know when a new direction matches one I have used before
**So that** two clients do not receive the same look

**Acceptance criteria**

```gherkin
Scenario: a repeat
  Given a recorded past direction with archetype A, colour family C, fonts F and layout type L
  When a new direction with the same four is chosen
  Then the builder is told it repeats a past direction

Scenario: not a repeat
  Given a new direction that differs in any of the four
  Then no repeat is reported

Scenario: no names
  When a direction is added to the record
  Then the record contains no client name and no project name
```

### S-15 A named font that silently falls back fails a check

| | |
|---|---|
| Kind | build |
| Satisfies | FR-17 |
| Size | S |
| Depends on | S-07 |
| Status of requirement | confirmed |

**As a** mockup builder
**I want** to know when a font the direction names is not the one rendering
**So that** the mockup does not quietly show the system font

**Acceptance criteria**

```gherkin
Scenario: a font that loads
  Given a font token naming a family whose font files are in the mockup
  When the checks run
  Then no font finding is reported

Scenario: a font that falls back
  Given a font token naming "Inter" with no font file for it
  When the checks run
  Then a finding names the token, the family and the file that declares it, and the check exits non-zero

Scenario: a generic family
  Given a font token naming only system-ui
  Then no font finding is reported
```

### S-16 Part B passes its eval

| | |
|---|---|
| Kind | verify |
| Satisfies | FR-18 |
| Size | S |
| Depends on | S-08, S-09, S-10, S-11, S-12, S-13, S-14, S-15 |
| Status of requirement | confirmed |

**As a** keel maintainer
**I want** S-07's eval run on the finished skill
**So that** Part B is shown to change construction, not assumed to

**Acceptance criteria**

```gherkin
Scenario: construction differs
  When S-07's eval runs after S-08 to S-15
  Then the blind reviewer names 3 or more of the 5 construction points as different
```

**Notes:** a failure becomes a `fix` story. The PRD's assumption A1 is falsified if it cannot be
made to pass.

## Coverage

| Requirement | Status | Stories | Note |
|---|---|---|---|
| FR-01 | confirmed | S-05 | |
| FR-02 | confirmed | S-02 | |
| FR-03 | confirmed | S-02 | |
| FR-04 | confirmed | S-03 | |
| FR-05 | confirmed | S-04 | |
| FR-06 | confirmed | S-05 | |
| FR-07 | confirmed | S-01 | |
| FR-08 | confirmed | S-08 | |
| FR-09 | confirmed | S-09 | |
| FR-10 | confirmed | S-08, S-09 | |
| FR-11 | inferred | S-10 | Provisional |
| FR-12 | inferred | S-11 | Provisional |
| FR-13 | confirmed | S-12 | |
| FR-14 | confirmed | S-12 | |
| FR-15 | confirmed | S-13 | |
| FR-16 | confirmed | S-14 | |
| FR-17 | confirmed | S-15 | |
| FR-18 | confirmed | S-07, S-16 | |
| NFR-01 | confirmed | S-06, S-18 | S-18 added 2026-12-22 after S-06's miss |
| NFR-02 | inferred | S-06 | Provisional |
| NFR-03 | confirmed | S-02, S-06 | |
| NFR-04 | confirmed | S-14 | |
| NFR-05 | confirmed | S-17 | Added 2026-12-22 |
| CON-01 to CON-05 | confirmed | none | Constraints, not work. S-13 checks CON-01 for modules |

**Forward:** 23 of 23 requirements have at least one story. CON-01 to CON-05 are constraints and
correctly have none.
**Backward:** every story's `Satisfies` names a requirement in the PRD.
