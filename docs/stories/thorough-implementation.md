# Stories: a plan run proves its work task by task

| | |
|---|---|
| Derived from | `docs/prd/thorough-implementation.md`, PRD status `approved` |
| Date | 2026-12-30 |
| Stories | 8 (build: 8, verify: 0, fix: 0, decide: 0) |
| Coverage | 21 of 21 requirements covered. See the table at the end |

> Story IDs are permanent. Plans trace to them. Retire rather than renumber.
> If the PRD is not approved, every story here is provisional.

The rows the PRD marks `author-added` stand until struck (PRD Q2). Each story names the status of
what it carries.

## Epic E-01: the run proves and reviews its work as it goes

**Goal:** a flaw is found while its code is the newest code, by someone who is not its author.
**Requirements:** FR-01 to FR-08, FR-14, FR-15, NFR-01, NFR-02
**Stories:** S-01, S-02, S-03, S-04
**Ships when:** the two review prompts carry the revert check, the checkpoint review is in the
run's instructions, and a test fails when either sentence is removed.

### S-01 Record why the run reviews quality at checkpoints and may take a second fix pass

| | |
|---|---|
| Kind | build |
| Satisfies | FR-14, FR-15, CON-05 |
| Size | S |
| Depends on |  |
| Status of requirement | FR-14 confirmed in outline, FR-15 confirmed |

**As a** maintainer changing the review loop later
**I want** an ADR that says what changed since ADR-0027 and why the rounds are still fixed
**So that** I do not remove the limit, or the checkpoint review, without knowing what each holds

**Acceptance criteria**

```gherkin
Scenario: the ADR exists and is accepted
  Given docs/decisions
  When ADR-0028 is read
  Then its status is accepted
  And it names the per-task revert check, the checkpoint quality review and the second fix pass with its condition

Scenario: the ADR says what it changes
  When ADR-0028's consequences are read
  Then they say ADR-0027's one fix pass becomes at most two, and never three
  And they state the cost of the checkpoint review in reviewer runs
```

### S-02 The per-task review proves a test can fail

| | |
|---|---|
| Kind | build |
| Satisfies | FR-01, FR-02, FR-03, FR-04, NFR-02 |
| Size | M |
| Depends on |  |
| Status of requirement | FR-01 confirmed; FR-02, FR-03, FR-04 author-added |

**As a** coordinator ticking a task
**I want** the reviewer to revert a covered line and see a test go red
**So that** a task is never ticked on its author's word that the test was watched failing

**Acceptance criteria**

```gherkin
Scenario: both review prompts ask for the revert check
  Given skills/execute-plan/references/subagent-prompts.md
  When sections 2 and 3 are read
  Then each tells the reviewer to revert one line a new test covers, in a throwaway worktree, run the test, report the cases that failed and restore the line
  And each caps the check at 3 reverts a task

Scenario: a revert that leaves the tests green is a deviation
  When a revert is run and no test fails
  Then the verdict is DEVIATES and its fix scope names the line and the missing case

Scenario: a task with no code under test
  Given a task that changes only documents
  When it is reviewed
  Then the verdict says in one line that no revert check applies

Scenario: the tick note records it
  When the coordinator ticks the task's last step
  Then the note carries "reverts: <killed> of <tried>" or "reverts: none, <reason>"
```

### S-03 A quality review runs at each suite checkpoint

| | |
|---|---|
| Kind | build |
| Satisfies | FR-05, FR-06, FR-07, FR-08, NFR-01 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | FR-05 and FR-08 confirmed; FR-06, FR-07 and NFR-01 author-added |

**As a** person who merges the branch
**I want** code quality reviewed every 3 tasks, and its findings fixed before the next task starts
**So that** later tasks do not build on a flaw the end review would only find afterwards

**Acceptance criteria**

```gherkin
Scenario: a checkpoint brings a quality review
  Given a delegated run with suite checkpoints every 3 tasks
  When task 3 is committed and the suite has run
  Then the coordinator dispatches review-code's rubric pass over the commits since the last checkpoint
  And tasks the full loop reviewed are left out of its diff

Scenario: a should fix is fixed before the next task
  When the checkpoint review returns a should fix
  Then one fix pass and one re-review run before task 4 is dispatched
  And a consider is recorded as open in the follow-up list

Scenario: a run without checkpoints
  Given a plan with no Suite checkpoints line
  When the last task is committed
  Then the quality review runs once, before the closing task

Scenario: the end review still runs
  When the run reports
  Then it names review-code over the whole change as before
```

### S-04 A small second fix pass runs without the person

| | |
|---|---|
| Kind | build |
| Satisfies | FR-14, FR-15 |
| Size | S |
| Depends on | S-01 |
| Status of requirement | FR-14 confirmed in outline, the condition author-added; FR-15 confirmed |

**As a** person away from the thread
**I want** a re-review's small finding fixed without my word
**So that** a ten-line fix does not hold a finished branch for hours

**Acceptance criteria**

```gherkin
Scenario: the condition holds
  Given a delivery run whose re-review found nothing blocking
  And every should fix it found is in a file the first fix pass changed
  When the run continues
  Then a second fix pass and a second re-review run
  And the plan's Delivery section records each round

Scenario: the condition does not hold
  Given a re-review with a blocking finding, or a should fix in a file the fix pass did not change
  Then the run stops and takes both reports to the person, as today

Scenario: never a third
  When the second re-review returns a blocking or should fix finding
  Then the run stops
```

## Epic E-02: reviewers and planners know what to look for

**Goal:** the two rules that would have caught this run's findings sooner are written down and used.
**Requirements:** FR-09 to FR-13
**Stories:** S-05, S-06
**Ships when:** the standard and the rubric item exist, and `keel plan cites` prints the citations
a plan will disturb.

### S-05 A gate that cannot read its input says so

| | |
|---|---|
| Kind | build |
| Satisfies | FR-09, FR-10, NFR-02 |
| Size | S |
| Depends on |  |
| Status of requirement | confirmed |

**As a** reviewer of a change that adds a check
**I want** a standard and a rubric item that ask what the check does with input it cannot read
**So that** a gate that fails open is found in the first review, not the third

**Acceptance criteria**

```gherkin
Scenario: the standard exists
  Given docs/standards.md
  Then it has a rule that a check reading a hand-written format reports and fails on what it cannot read
  And the rule carries its reason and an example

Scenario: the rubric asks
  Given skills/review-code/references/rubric.md
  Then one item asks, of a change that adds or alters a check, gate or parser, what it does with malformed input, tried by hand
```

### S-06 The plan names the citations its tasks will move

| | |
|---|---|
| Kind | build |
| Satisfies | FR-11, FR-12, FR-13, NFR-03 |
| Size | M |
| Depends on |  |
| Status of requirement | FR-11, FR-12 author-added; FR-13 confirmed |

**As a** planner writing a task that edits a cited file
**I want** a command that lists the records citing lines of the files my plan modifies
**So that** the repair is in the task, not a surprise red in the middle of the run

**Acceptance criteria**

```gherkin
Scenario: the command lists citations into the plan's files
  Given a plan whose task modifies cli/keel
  And a tracked document that cites cli/keel:120
  When keel plan cites <plan> runs
  Then it prints "<document>:<line> -> cli/keel:120" and exits 0

Scenario: nothing cited
  Given a plan whose files no document cites by line
  When keel plan cites <plan> runs
  Then it prints "cites: none" and exits 0

Scenario: the plan review uses it
  Given skills/write-plan/references/plan-review.md
  Then it tells the planner to run the command and name each citing file in the task's Files, with the repair

Scenario: the implementer knows the repair
  Given section 1 of subagent-prompts.md
  Then it says a pinned count or citation the task turns red is repaired, staged and named in the report
```

## Epic E-03: the run costs less to follow

**Goal:** a task's checks take less time, and a skill has room for its next rule.
**Requirements:** FR-16, FR-17, FR-18
**Stories:** S-07, S-08
**Ships when:** `verify.test_affected` is set and tested, and the named bodies are at 670 words or
fewer.

### S-07 This repository runs only the tests a change affects

| | |
|---|---|
| Kind | build |
| Satisfies | FR-16, FR-17, NFR-03, CON-06 |
| Size | M |
| Depends on |  |
| Status of requirement | author-added |

**As a** implementer at a task's boundary
**I want** one command that runs the test files covering what I changed
**So that** I do not wait for the whole suite, or guess which files matter

**Acceptance criteria**

```gherkin
Scenario: a mapped path
  Given a change to skills/ship/SKILL.md since {base}
  When the affected-tests command runs
  Then it runs the test files the mapping names for that path and no others

Scenario: an unmapped path
  Given a change to a path no mapping covers
  Then the whole suite runs

Scenario: every test file is mapped
  Given a new tests/test-*.sh in no mapping
  Then a test fails and names it

Scenario: the profile names the command
  Then verify.test_affected in .keel/profile.json is the command, with {base}
```

### S-08 The crowded skill bodies have room again

| | |
|---|---|
| Kind | build |
| Satisfies | FR-18, CON-02 |
| Size | M |
| Depends on | S-02, S-03, S-04 |
| Status of requirement | confirmed in outline; the number author-added |

**As a** author of the next change to a skill
**I want** at least 30 words of room in each body this work touched
**So that** adding one rule does not mean squeezing another until the two disagree

**Acceptance criteria**

```gherkin
Scenario: the bodies are under the warning line
  When tests/validate-skills.sh runs
  Then ship, execute-plan, tdd and every other body this work edited are at 670 words or fewer
  And it prints no warning for them

Scenario: nothing is lost
  Given a sentence moved out of a body
  Then it is in a reference the body links at the step that needs it
  And every existing test that pins it still passes, against its new file
```

## Coverage

| Requirement | Status | Stories | Note |
|---|---|---|---|
| FR-01 | confirmed | S-02 | |
| FR-02 | author-added | S-02 | |
| FR-03 | author-added | S-02 | |
| FR-04 | author-added | S-02 | |
| FR-05 | confirmed | S-03 | |
| FR-06 | author-added | S-03 | |
| FR-07 | author-added | S-03 | |
| FR-08 | confirmed | S-03 | |
| FR-09 | confirmed | S-05 | |
| FR-10 | confirmed | S-05 | |
| FR-11 | author-added | S-06 | |
| FR-12 | author-added | S-06 | |
| FR-13 | confirmed | S-06 | |
| FR-14 | confirmed in outline | S-01, S-04 | |
| FR-15 | confirmed | S-01, S-04 | |
| FR-16 | author-added | S-07 | |
| FR-17 | author-added | S-07 | |
| FR-18 | confirmed in outline | S-08 | |
| NFR-01 | author-added | S-03 | |
| NFR-02 | confirmed | S-02, S-05 | |
| NFR-03 | confirmed | S-06, S-07 | |
| CON-01 to CON-06 | | S-01 (CON-05), S-07 (CON-06), S-08 (CON-02) | The rest are constraints, not work |

**Forward:** 21 of 21 functional and non-functional requirements have at least one story.
**Backward:** every story names a requirement that exists in the PRD.
