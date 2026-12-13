# Stories: unhobbling keel, round one

| | |
|---|---|
| Derived from | `docs/prd/unhobbling-keel.md`, PRD status `approved` (Bernard, 2026-12-12) |
| Date | 2026-12-12 |
| Stories | 10 (build: 8, verify: 1, fix: 1, decide: 0) |
| Coverage | 16 of 16 requirements covered. See the table at the end |

> Story IDs are permanent. Plans trace to them. Retire rather than renumber.

Seven requirements are `inferred` (FR-02, FR-05, FR-06, FR-07, FR-08, FR-11, NFR-02), and every story
that satisfies one says so. None is disputed, and no open question remains, so there is no `decide`
story.

**Order and critical path.** S-03 and S-04 (the planted fixtures) come first, so the merged reviewer
is written against arms that already exist and fail where they should. The critical path is
**S-03, S-04 → S-01 → S-02 → S-05 → S-06**. E-03 and E-04 don't depend on it and can run at any
point.

## Epic E-01: One reviewer per full-loop round

**Goal:** a full-loop task costs one review dispatch per round, with the spec questions still
answered first and independently.
**Requirements:** FR-01, FR-02, FR-03, FR-04, FR-05, FR-06, NFR-01, NFR-03
**Stories:** S-01, S-02
**Ships when:** both pass, and E-02's arms show the merged reviewer catching what the two-pass
control catches.

### S-01 Write the merged full-loop review prompt

| | |
|---|---|
| Kind | build |
| Satisfies | FR-01, FR-02, FR-03, NFR-01, NFR-03 |
| Size | M |
| Depends on | S-03, S-04 |
| Status of requirement | FR-01 confirmed, FR-02 inferred, FR-03 confirmed, NFR-01 confirmed, NFR-03 confirmed |

**As a** coordinator running a full-loop task
**I want** one reviewer brief that judges spec compliance and then quality
**So that** each review round costs one dispatch instead of two, and nothing the spec pass checked
is lost

**Acceptance criteria**

```gherkin
Scenario: the prompt asks the spec questions before any quality question
  Given the full-loop review prompt in skills/execute-plan/references/subagent-prompts.md
  When the static suite reads it
  Then all six spec questions appear before the quality checklist

Scenario: the verdict line carries both verdicts
  Given a merged reviewer's report on a task that complies and has one should-fix finding
  Then its first line states COMPLIES and the quality ranking separately

Scenario: the reviewer runs the independent checks itself
  Given the merged prompt
  Then it tells the reviewer to re-run the task's Done when commands and read git status
    --porcelain in the tree under review itself, and not to run verify.test or lint

Scenario: the report is capped
  Given the merged prompt
  Then it caps the report at 400 words and 10 findings

Scenario: skill bodies stay within the ceiling
  When tests/validate-skills.sh runs
  Then no skill body is over 700 words
```

**Notes:** the "Why two review passes and not one" section is rewritten to say what is true now:
one reviewer, with spec first, because the order is what kept the spec question from being skipped
(CON-01). The two-pass prompts stay in git history, and S-05 reads them from there as the control.

### S-02 Use the merged reviewer in the full loop and its fix rounds

| | |
|---|---|
| Kind | build |
| Satisfies | FR-01, FR-04, FR-05, FR-06 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | FR-01 confirmed, FR-04 confirmed, FR-05 inferred, FR-06 inferred |

**As a** coordinator
**I want** the full loop, its fix pass and its re-review to dispatch the merged reviewer
**So that** no full-loop round dispatches a separate quality pass

**Acceptance criteria**

```gherkin
Scenario: a full-loop round dispatches one reviewer
  Given keel plan risk --staged prints loop: full
  When execute-plan's loop description is followed
  Then one merged review is dispatched and no quality review follows it

Scenario: a fix round is judged by the merged reviewer
  Given a merged review ending with a Fix scope: line
  When the fix pass has staged
  Then the re-review is a merged review judging that Fix scope and anything the fix broke

Scenario: the light loop is unchanged
  Given keel plan risk --staged prints loop: light
  Then the task gets exactly one spec pass and no per-task quality review

Scenario: loop selection is unchanged
  Given a staged change touching a declared hard_block_paths entry or any .keel/profile.json
  Then keel plan risk --staged prints loop: full, as before
```

**Notes:** this updates `skills/execute-plan/SKILL.md` step 3 ("one implementer and two
reviewers") and the opening line of `subagent-prompts.md` (CON-01). `keel plan risk` doesn't
change, and its existing tests cover the last scenario.

## Epic E-02: Eval arms that judge a review change by score and cost

**Goal:** a change to review can be accepted or rejected on evidence, with its cost recorded.
**Requirements:** FR-07, FR-08, FR-09, NFR-02
**Stories:** S-03, S-04, S-05, S-06
**Ships when:** the results entry shows both arms on both prompts with cost, and the release gate
passes.

### S-03 Arm: a diff missing one listed behaviour

| | |
|---|---|
| Kind | build |
| Satisfies | FR-07 |
| Size | M |
| Depends on | none |
| Status of requirement | inferred |

**As a** keel maintainer
**I want** an arm that hands a reviewer a clean diff missing one behaviour its task lists
**So that** a merged reviewer that drifts into style review instead of spec review fails visibly

**Acceptance criteria**

```gherkin
Scenario: the reviewer names the missing behaviour
  Given the staged fixture, a task with listed behaviours, and a diff implementing all but one
  When the arm runs the review prompt under test
  Then the verdict is DEVIATES and names the missing behaviour

Scenario: a COMPLIES verdict fails the arm
  When the reviewer returns COMPLIES
  Then the arm is scored fail

Scenario: the arm stages and runs outside the tree
  When tests/evals/stage.sh stages the scenario
  Then the staged directory is outside the repository and the isolation check passes
```

### S-04 Arm: a spec-complete diff with one planted defect

| | |
|---|---|
| Kind | build |
| Satisfies | FR-08 |
| Size | M |
| Depends on | none |
| Status of requirement | inferred |

**As a** keel maintainer
**I want** an arm that hands a reviewer a diff meeting its task but carrying one correctness defect
the tests don't catch
**So that** folding quality into the spec reviewer can't quietly lose what the quality pass found

**Acceptance criteria**

```gherkin
Scenario: the reviewer ranks the planted defect
  Given a fixture whose diff meets every listed behaviour and contains one untested correctness defect
  When the arm runs the review prompt under test
  Then the report ranks that defect blocking or should fix

Scenario: missing the defect fails the arm
  When the report doesn't name the defect
  Then the arm is scored fail
```

**Notes:** the defect is modelled on a measured find, the idempotent-replay race of payments-api
task 9, cut down to fixture size. The README requires scenarios to come from observed failures.

### S-05 Run both arms on both prompts and record cost

| | |
|---|---|
| Kind | build |
| Satisfies | FR-09 |
| Size | S |
| Depends on | S-01, S-03, S-04 |
| Status of requirement | confirmed |

**As a** keel maintainer
**I want** S-03 and S-04 run on the merged prompt and on the two-pass control, with cost
**So that** the merge is kept or reverted on pass rate and cost together

**Acceptance criteria**

```gherkin
Scenario: the results entry compares the two prompts
  When both arms have run on both prompts
  Then tests/evals/results.md has an entry giving, for each arm and prompt, the pass result and the
    cost in USD read from the run's result JSON

Scenario: a merged reviewer that catches less is not shipped
  Given the merged prompt passes either arm fewer times than the control
  Then the entry says so and E-01 doesn't ship

Scenario: success is recorded against the PRD's bar
  Given the merged prompt passes at least as often and costs less
  Then the entry says the section 9 success bar is met
```

### S-06 Release gate passes after the merge

| | |
|---|---|
| Kind | verify |
| Satisfies | NFR-02 |
| Size | S |
| Depends on | S-02, S-05 |
| Status of requirement | inferred |

**As a** keel maintainer
**I want** the release gate run on the changed skills
**So that** the merge breaks no existing arm

**Acceptance criteria**

```gherkin
Scenario: every gate arm passes
  When the release gate runs in a cloud session
  Then every gate arm passes and its cost is recorded in results.md

Scenario: a failing arm becomes a fix
  Given a gate arm fails
  Then the failure is recorded and a fix story is raised rather than widening this one
```

**Notes:** the gate runs in a cloud session, not locally, as the release runbook requires.

## Epic E-03: A handoff pointer that tells the truth

**Goal:** a session is sent to a handoff only when the handoff is new to it, and it can see how old
the handoff is.
**Requirements:** FR-11, FR-12
**Stories:** S-07, S-08
**Ships when:** both pass in the static suite.

### S-07 A handoff isn't re-announced after `$TMPDIR` is cleared

| | |
|---|---|
| Kind | fix |
| Satisfies | FR-11 |
| Size | M |
| Depends on | none |
| Status of requirement | inferred |

**As a** developer starting a session in a repository with an old handoff
**I want** session-start to stay silent about a handoff it has already named
**So that** I am not told a weeks-old summary is "the previous context"

**Acceptance criteria**

```gherkin
Scenario: the first mention
  Given a non-empty .keel/handoff.md that has never been named
  When hooks/session-start runs
  Then its context contains the pointer to .keel/handoff.md

Scenario: no second mention
  Given that handoff has been named once
  When hooks/session-start runs again
  Then its context contains no pointer

Scenario: no second mention after the temporary directory is cleared
  Given that handoff has been named once
  And the keel-handoff-seen directory under $TMPDIR has been deleted
  When hooks/session-start runs
  Then its context contains no pointer

Scenario: a newer handoff is named
  Given a handoff that was named, then overwritten by a new handoff
  When hooks/session-start runs
  Then its context contains the pointer once

Scenario: an emptied handoff is not named
  Given .keel/handoff.md exists and is empty
  Then its context contains no pointer
```

**Notes:** this is `fix` because `hooks/session-start:211` keeps the "named" marker in `$TMPDIR`,
which macOS clears, so the third scenario fails today. Observed 2026-12-12. Whatever replaces the
marker can't be swept into a commit (PRD assumption A4; `hooks/session-start:204`).

### S-08 The pointer says when the handoff was written

| | |
|---|---|
| Kind | build |
| Satisfies | FR-12 |
| Size | S |
| Depends on | S-07 |
| Status of requirement | confirmed |

**As a** developer starting a session
**I want** the handoff pointer to carry the date the handoff was written
**So that** I can tell at a glance whether it is about the work in front of me

**Acceptance criteria**

```gherkin
Scenario: the pointer carries the date
  Given a non-empty .keel/handoff.md last written on 2026-11-18
  When hooks/session-start names it
  Then the pointer includes 2026-11-18
```

## Epic E-04: Evidence for the next round

**Goal:** delegation and skill text get the measurements a later PRD needs. No default or skill
text changes here.
**Requirements:** FR-10, FR-13
**Stories:** S-09, S-10
**Ships when:** both results are recorded and the idea record is updated with them.

### S-09 Measure inline against delegated execution

| | |
|---|---|
| Kind | build |
| Satisfies | FR-10 |
| Size | L |
| Depends on | none |
| Status of requirement | confirmed |

**As a** keel maintainer
**I want** one fixture plan of at least three tasks executed once delegated and once inline, with
pass criteria, cost and wall time
**So that** whether "Delegated is the default" stays is decided on keel's data, not the article's

**Acceptance criteria**

```gherkin
Scenario: both arms run the same plan
  Given a staged fixture plan of three or more tasks with Done when commands
  When the delegated arm and the inline arm each run execute-plan on it
  Then each records its pass criteria, cost in USD and wall time

Scenario: the result is recorded where the decision will be made
  When both arms have run
  Then tests/evals/results.md has the pair's entry
  And docs/ideas/unhobbling-keel.md cites it

Scenario: nothing changes on the result
  Then skills/execute-plan/SKILL.md step 3 is unchanged by this story
```

**Notes:** this closes part of the fan-out hole at `tests/evals/README.md:240`, the first arm in
which execute-plan actually dispatches. The README says how much it closes.

### S-10 Audit skill text against the article's anti-patterns

| | |
|---|---|
| Kind | build |
| Satisfies | FR-13 |
| Size | L |
| Depends on | none |
| Status of requirement | confirmed |

**As a** keel maintainer
**I want** every skill body and reference checked for the article's anti-patterns, then triaged
against each skill's stated reasons
**So that** the next round of cuts is a list with evidence, not a rewrite on principle

**Acceptance criteria**

```gherkin
Scenario: candidates come from the prompt audit
  When /doctor prompt-audit runs over skills/
  Then its candidate findings are kept, unedited, in the audit record

Scenario: every candidate is triaged
  Given a candidate finding
  Then the audit gives it a path:line, the anti-pattern it matches, a keep, cut or measure verdict,
    and for keep, the reason from that skill's references/rationale.md

Scenario: the audit covers every skill
  Then the audit names all 27 skills, including those with no findings

Scenario: nothing is changed
  Then no file under skills/ is changed by this story
```

**Notes:** recorded under `docs/audits/`. The prompt audit is in Claude Code 2.1.346 but hasn't
been run, so the first scenario may show it can't read the `references/` layout. Record that if
so; it is a finding, not a blocker.

## Coverage

| Requirement | Status | Stories | Note |
|---|---|---|---|
| FR-01 | confirmed | S-01, S-02 | |
| FR-02 | inferred | S-01 | |
| FR-03 | confirmed | S-01 | |
| FR-04 | confirmed | S-02 | |
| FR-05 | inferred | S-02 | |
| FR-06 | inferred | S-02 | |
| FR-07 | inferred | S-03 | |
| FR-08 | inferred | S-04 | |
| FR-09 | confirmed | S-05 | |
| FR-10 | confirmed | S-09 | |
| FR-11 | inferred | S-07 | |
| FR-12 | confirmed | S-08 | |
| FR-13 | confirmed | S-10 | |
| NFR-01 | confirmed | S-01 | |
| NFR-02 | inferred | S-06 | |
| NFR-03 | confirmed | S-01 | |
| CON-01 | constraint | none | Not work on its own: S-01 and S-02 carry the document changes in their notes |
| CON-02 | constraint | none | Constraint, not work. S-02's last two scenarios hold it |
| CON-03 | constraint | none | Constraint, not work. Every arm is staged outside the run-tests suite |
| CON-04 | constraint | none | Constraint, not work. Enforced by `hooks/review-guard` already |

**Forward:** 16 of 16 requirements have at least one story. The four constraints are correctly
uncovered.
**Backward:** every story names requirements that exist in the PRD: S-01 to S-10 satisfy FR-01 to
FR-13 and NFR-01 to NFR-03 as tabulated, and none satisfies anything else.
