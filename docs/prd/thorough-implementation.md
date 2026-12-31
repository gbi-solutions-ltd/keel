# PRD: a plan run proves its work task by task

| | |
|---|---|
| Status | approved |
| Mode | from-idea |
| Author | Bernard, with Claude |
| Date | 2026-12-30 |
| Derived from | The run of `docs/plans/2026-12-30-settle-follow-ups-before-ship.md` (11 tasks, three `review-code` rounds); the skills at commit `3777386`; Bernard's message of 2026-12-30, "implement all 7 before we push and open a PR" |
| Approved by | Bernard, 2026-12-30, with Q1 answered: one quality review per checkpoint, every 3 tasks. Q2 was not answered at approval, so the author-added rows stand until struck |

> Requirement IDs are permanent. `write-user-stories` and `write-plan` trace to them.
> Retire an ID rather than renumbering.

## 1. Executive summary

A delegated plan run reviews each task against its spec and leaves the quality review, and the
proof that the tests can fail, to one `review-code` pass at the end. On the run this PRD is
derived from, that pass found nine findings over three rounds, in code later tasks had already
built on. This PRD moves the proof and the quality review into the run, gives reviewers and
planners two rules that would have caught the findings sooner, lets a small second fix pass
happen without a person, and makes the per-task checks cheaper. It is for anyone who runs
`execute-plan`, and for the sessions that coordinate a run.

## 2. Problem statement

Seven things were observed on that run. Each is one run's evidence.

1. **Nobody but the implementer saw a test fail.** The light loop's review judges the spec only
   (`skills/execute-plan/references/subagent-prompts.md`, section 2). The end review reverted five
   lines; two reverts left `tests/test-plan.sh` green.
2. **Quality was reviewed once, at the end.** All 11 tasks were `loop: light`. Round 1 of
   `review-code` found 4 `should fix` and 4 `consider`, round 2 found 1 and 4, round 3 found 0
   and 2.
3. **The same defect class was found in every round:** a reader of a hand-written list that
   treated what it could not read as empty, so the gate passed. No standard or rubric item names
   it.
4. **Plans missed files the change disturbed.** Tasks 3, 10 and 11 moved lines that older records
   cite by number (`tests/validate-citations.sh` went red), and task 9's `Files:` missed two
   documents a test pins counts in. Each cost a repair or a second round.
5. **The one fix pass rule stopped the run on a ten-line fix.** The re-review's one `should fix`
   was in a file the fix pass had just changed. The coordinator session overruled the stop.
6. **Per-task checks are slow here.** `tests/test-plan.sh` takes about 3 minutes and the suite
   about 5; `verify.test_affected` is `null` in this repository's profile, so a task's boundary
   has nothing between one file and everything.
7. **Skill bodies have no room.** `ship` is at 698 of 700 words, `execute-plan` at 694, `tdd` at
   698. The last change squeezed a sentence into `review-code` that then disagreed with its own
   reference.

Not measured: how these seven rank on other runs, and what a per-task quality review costs in
wall clock.

## 3. Goals and non-goals

**Goals**
- A task is ticked only when someone other than its author has seen one of its tests fail.
- A quality finding is found while the code it is in is still the newest code.
- A gate that cannot read its input says so.
- A plan names the records and pinned counts its tasks will disturb, before the first dispatch.
- A run still cannot loop on its reviews: the number of rounds stays fixed.

**Non-goals**
- Raising the 700-word ceiling. ADR-0011 forbids it.
- Replacing `review-code` at the end. It stays, and should find less.
- Changing what `blocking`, `should fix` and `consider` mean.

## 4. Users and personas

- **The person who approves and merges.** Wants a branch that is done when it says it is.
- **The coordinator session.** Dispatches, reviews, ticks and commits; writes no production code.
- **The implementer and reviewer subagents.** Know only what their brief says.

## 5. Functional requirements

Status values: `confirmed` is from Bernard's words or choices; `author-added` is the author's
design for something Bernard asked for in outline and has not seen in detail.

### The tests can fail (item 1)

| ID | Requirement | Status |
|---|---|---|
| FR-01 | The per-task review of both loops makes a revert check on a task that changes code with a test: in a throwaway worktree it reverts one line the task's new test covers, runs `verify.test_one` (else `verify.test`), reports the cases that failed, and restores the line. At most 3 reverts a task. | confirmed |
| FR-02 | A revert that leaves the tests green is a deviation: the verdict's fix scope names the line and the case that is missing, and the task takes the loop's fix pass. | author-added |
| FR-03 | A task that changes no code a test covers (documents, skill text pinned only by a `grep` case) gets no revert check, and the verdict says so in one line. | author-added |
| FR-04 | The tick note of the task's last step carries `reverts: <killed> of <tried>`, or `reverts: none, <reason>`. | author-added |

### Quality is reviewed during the run (item 2)

| ID | Requirement | Status |
|---|---|---|
| FR-05 | A delegated run with suite checkpoints gets one quality review at each checkpoint, over the commits since the last one, by `review-code`'s rubric pass. A run without checkpoints gets it once, after the last task and before the closing task. | confirmed |
| FR-06 | A `blocking` or `should fix` from a checkpoint review is fixed in one fix pass and re-reviewed once before the next task is dispatched. A `consider` is recorded as `open` in the follow-up list and left to the closing task. | author-added |
| FR-07 | A task the full loop already reviewed is left out of the checkpoint review's diff. | author-added |
| FR-08 | The end `review-code` pass still runs over the whole change. | confirmed |

### A gate fails closed (item 3)

| ID | Requirement | Status |
|---|---|---|
| FR-09 | `docs/standards.md` gains a rule: a check that reads a hand-written format reports, and fails on, what it cannot read; it never treats it as empty. The rule carries this run's three cases as its reason. | confirmed |
| FR-10 | `review-code`'s rubric gains one item asking the same of any change that adds or alters a check, gate or parser, with a malformed-input try by hand. | confirmed |

### The plan finds what a change disturbs (item 4)

| ID | Requirement | Status |
|---|---|---|
| FR-11 | `keel plan cites <plan>` prints every `path:line` citation in the repository's tracked text files that points into a file one of the plan's tasks modifies, as `<citing file>:<line> -> <cited path>:<line>`, and exits 0. It changes nothing. | author-added |
| FR-12 | `write-plan`'s plan review runs it and, for each hit, the plan either names the citing file in the task's `Files:` with the repair (a phrase in place of the number), or says why the task cannot move the line. | author-added |
| FR-13 | The implementer prompt says what to do when a check that pins a count or a citation goes red because of the task: repair it, stage the file, and name it in the report. The reviewer is told such a file is in scope. | confirmed |

### A small second fix pass (item 5)

| ID | Requirement | Status |
|---|---|---|
| FR-14 | After a delivery run's re-review, a second fix pass and a second re-review run without the person when the re-review found nothing `blocking` and every `should fix` it found is in a file the first fix pass changed. Otherwise the run stops as today. | confirmed in outline; the condition is author-added |
| FR-15 | There is never a third fix pass. The plan's `## Delivery` section records each round. | confirmed |

### Cheaper checks per task (item 6)

| ID | Requirement | Status |
|---|---|---|
| FR-16 | This repository's profile sets `verify.test_affected` to a script that maps the paths changed since `{base}` to the test files that cover them and runs those, and runs the whole suite when a changed path has no mapping. | author-added |
| FR-17 | The mapping is data in one file, and a test fails when a file under `tests/` named `test-*.sh` is in no mapping. | author-added |

### Room in the skill bodies (item 7)

| ID | Requirement | Status |
|---|---|---|
| FR-18 | `ship`, `execute-plan`, `tdd` and every other skill body this work edits end at 670 words or fewer, by moving reasons, duplicates and step detail into references. No instruction that exists only in a body is removed. | confirmed in outline; the number is author-added |

## 6. Non-functional requirements

| ID | Requirement | Status |
|---|---|---|
| NFR-01 | A plan without checkpoints and with every task `loop: full` runs as it does today, apart from the revert check. | author-added |
| NFR-02 | Every new rule in a skill has a test in `tests/` that fails when its sentence is removed. | confirmed (`docs/standards.md`) |
| NFR-03 | New scripts parse under bash 3.2 and read no process substitution. | confirmed (`docs/standards.md`) |

## 7. Constraints

| ID | Constraint | Imposed by |
|---|---|---|
| CON-01 | A change under `skills/` or `tests/evals/` makes the seven-scenario release gate due before the next release, and a project thread cannot run it. | `docs/runbooks/cutting-a-release.md` |
| CON-02 | Skill bodies stay at or under 700 words, and the number is not raised. | ADR-0011 |
| CON-03 | The coordinator writes no production code, review fixes included. | ADR-0002 |
| CON-04 | No protected path is edited without Bernard's yes: `hooks/`, `lib/harness/`, `.github/workflows/`, `settings.json`, `templates/ci-review.yml`, `lib/context_watch.py`. None is needed by this PRD. | Bernard |
| CON-05 | FR-14 changes a consequence of ADR-0027 ("one fix pass, one re-review"), so it lands with an ADR that says so. | `docs/decisions/` |
| CON-06 | A change to `.keel/profile.json` (FR-16) is reviewed in the full loop. | `keel plan risk` |

## 8. Observed but not required

Not applicable: this PRD is `from-idea`. The behaviour it changes is in section 2.

## 9. Success metrics

`Unknown, needs a decision` beyond the test suite. Candidates: findings per round of the end
`review-code` pass (9 over three rounds on the run above), and repair rounds per plan caused by a
file the plan did not name (4 on that run).

## 10. Milestones

One pull request, with the change of `docs/plans/2026-12-30-settle-follow-ups-before-ship.md`,
as Bernard asked on 2026-12-30.

## 11. Out of scope

- Turning line-number citations in existing records into phrases. FR-11 to FR-13 handle the ones
  a plan moves.
- Splitting `tests/test-plan.sh` into smaller files.
- A mutation-testing tool. The revert check is by hand, as `review-code` already does it.
- A profile key that turns any of this off. Nobody asked for one.

## 12. Assumptions

- A1. A revert check costs one run of the covering test file per revert. Here that is up to 3
  minutes each for `tests/test-plan.sh`, so up to 9 minutes on a task that uses all three.
- A2. One quality review per checkpoint finds what a per-task one would. False if findings in
  task 1 are built on by tasks 2 and 3 before the checkpoint.
- A3. `path:line` citations can be found with one regular expression. False if records cite in
  other forms.
- A4. The second fix pass's condition (same files) is a fair stand-in for "small".

## 13. Open questions

| # | Question | Needs | Blocks |
|---|---|---|---|
| Q1 | ~~Is the quality review once per checkpoint (every 3 tasks, the default here), or once per task?~~ Answered by Bernard, 2026-12-30: once per checkpoint. Not taken: once per task, at about three times the reviewer runs | Bernard | FR-05 to FR-07 |
| Q2 | Are the author-added details wanted as written? They stand unless struck. | Bernard | Those rows |
