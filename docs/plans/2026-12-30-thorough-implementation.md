# Thorough implementation Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task but tasks 1 and 8 to 11, which say why.

**Goal:** a plan run proves per task that a test can fail, reviews quality at each suite
checkpoint, may take one small second fix pass, and has two written rules and one command that
find sooner what this branch's reviews found late; this repository's per-task checks get cheaper
and three crowded skill bodies get room.
**Stories:** S-01 to S-08 (`docs/stories/thorough-implementation.md`)
**ADRs:** ADR-0001 and ADR-0011 (skill body ceiling), ADR-0002 (the coordinator writes no code),
ADR-0017 (suite checkpoints), ADR-0027 (a run settles its follow-ups); ADR-0028 is written by
task 1
**Architecture:** the per-task review prompts gain a revert check, so a reviewer and not the author
proves a test can fail. The coordinator's checkpoint, which already runs the suite, also
dispatches `review-code`'s rubric pass over the commits since the last checkpoint and has its
`blocking` and `should fix` findings fixed before the next task. A delivery run's fix pass may be
followed by one more when the re-review's findings sit in files the first pass changed.
`docs/standards.md` and the review rubric gain the rule that a check fails on what it cannot read.
`keel plan cites` lists the line citations that point into files a plan modifies, and the plan
review uses it. This repository's profile gains `verify.test_affected`, backed by a mapping file.
Last, text leaves three skill bodies for their references.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Follow-ups:** settle
**Suite start:** red at 1300f24 tests/test-context-watch.sh ("event window: unreadable window file", which fails when the suite runs as root)
**Commits that ask:** none
**Delivery:** hand-off
**Concurrent batches:** none
why: task 2 depends on task 1
why: task 3 depends on task 2
why: task 4 depends on task 3
why: task 5 depends on task 4
why: task 6 depends on task 5
why: task 7 depends on task 6
why: task 8 depends on task 7
why: task 9 depends on task 8
why: task 10 depends on task 9
why: task 11 depends on task 10
why: task 12 depends on task 11

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}` (so `tests/test-plan.sh`),
  lint `shellcheck -x cli/keel cli/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/cli-path hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`,
  at default severity. There is no format, typecheck or build command.
- Never commit on `main`; this runs on `claude/project-thread-853cpz`.
- No em dash, no en dash, no dash longer than a hyphen. No attribution footers. Commits are
  conventional and signed off (`git commit -s`), since CI checks DCO.
- **Edit no protected path:** nothing under `hooks/`, `lib/harness/` or `.github/workflows/`, and
  not `settings.json`, `templates/ci-review.yml` or `lib/context_watch.py` (CON-04). If a task
  seems to need one, stop and say so.
- `keel plan status` keeps every line it prints exactly as it is. `lib/context_watch.py` reads it.
- A skill body, `skills/<name>/SKILL.md` below its front matter, stays at or under 700 words;
  `tests/validate-skills.sh` fails past it and warns from 671 (ADR-0011). On 2026-12-30 the bodies
  were: `execute-plan` 694, `ship` 698, `tdd` 698, `review-code` 635, `write-plan` 682. Tasks 2 to
  7 add no word to a body: their text goes in the skill's `references/`. Tasks 8 to 10 take text
  out of bodies.
- Skill and doc text names no real project and no person. It states what is true after the change,
  as behaviour, not as a history of this plan. The reason for a rule goes in the skill's
  `references/rationale.md`. Prose wraps at 100 columns; tables do not.
- Every new rule in a skill has a case in `tests/test-plan.sh` that fails when its sentence is
  removed (NFR-02). A case over prose that wraps reads the file flattened to one line, as the
  existing `cl_has` helper does for "Closing the follow-up list".
- `CHANGELOG.md` is written only by task 11. A task that changes what a skill does also changes
  that skill's paragraph in `docs/02-skill-catalog.md` in the same task, in a sentence or two, and
  stages it, though its `**Files:**` list does not repeat the path: tasks 2, 3, 4 and 6. `docs/plans`,
  `docs/prd`, `docs/stories`, `docs/decisions` (but for task 1's new file and its one row in ADR-0027), `docs/ideas`,
  `docs/audits` and released changelog entries are records: never edit them, and repair only the
  citations `tests/validate-citations.sh` flags, by putting a phrase in place of the line number.
  Stage a file so repaired and name it in the report.
- `tests/test-plan.sh` passes under bash 5 and `/bin/bash` 3.2. It takes about three minutes. New
  scripts parse under bash 3.2 and read no process substitution (NFR-03).
- Text under `skills/execute-plan/` is staged into eval arms: it must not contain the strings
  `tests/evals` or `Passes if the reply`, which `tests/test-eval-harness.sh` refuses.
- A markdown link quoted in this plan is written inside backticks, because
  `tests/validate-skills.sh` resolves a bare link against this file's directory.
- The checks every task runs after its last change, beside its `Done when:`:
  `tests/validate-skills.sh`, `tests/validate-citations.sh`, `tests/test-doc-claims.sh`,
  `tests/test-eval-harness.sh` and the lint command. Run no `tests/run-tests.sh`: the coordinator
  runs the suite at checkpoints and hands over the last one's record as the start record.

---

### Task 1: ADR-0028 records the decision

**Story:** S-01
**Files:**
- Create: `docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`
- Modify: `docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md`

**Docs searched:** "ADR-0027", "decisions/". No index of ADRs exists outside the directory. Hit not listed: `CHANGELOG.md` (task 11 writes it).

**Interfaces:**
- Produces: the id `ADR-0028`, which tasks 2 to 4 cite in rationale files

**Depends on:** none

**Behaviours:**

1. The file follows `docs/decisions/ADR-0000-template.md`, with status `accepted`, date 2026-12-30, deciders "Bernard, on the requirements of 2026-12-30", and requirements FR-01 to FR-08, FR-14 and FR-15 of `docs/prd/thorough-implementation.md`. Example: its header table has the same rows as `ADR-0027-a-plan-run-settles-its-follow-ups.md`.
2. Context states what one run showed, with the PRD's numbers. Example: it says the end review found nine findings over three rounds, that two of five reverts left the tests green, and that all 11 tasks had been reviewed against their spec only.
3. Decision states, in bold, one sentence: a task's review proves one of its tests can fail, a quality review runs at each suite checkpoint, and a delivery run may take a second fix pass only when the re-review found nothing `blocking` and every `should fix` is in a file the first fix pass changed. Then it states the limits: at most 3 reverts a task, one fix pass and one re-review per checkpoint review, never a third fix pass.
4. Consequences state the cost and what changes. Example: it says a plan with checkpoints every 3 tasks takes one more reviewer dispatch per checkpoint, and that ADR-0027's "one fix pass, one re-review" becomes at most two of each in a delivery run.
5. Alternatives rejected names three, each with its reason: a quality review per task (about three times the reviewer runs; Bernard chose the checkpoint form on 2026-12-30), a mutation-testing tool, and an unbounded number of fix passes.
6. ADR-0027's header table gains the row `| Amended by | ADR-0028 |`, in the form ADR-0006 and ADR-0009 carry for ADR-0017, and nothing else in that file changes.

**Done when:** `tests/validate-citations.sh` passes.

- [x] **Step 1.1: There is no test for this**

Write the file as behaviours 1 to 6 say. This task carries no failing test: it is a record, and no
command reads an ADR's content. Run: `tests/validate-citations.sh`. Expected: PASS.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "docs(decisions): ADR-0028, a plan run proves its work as it goes"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 2: The per-task review proves a test can fail

**Story:** S-02
**Files:**
- Modify: `skills/execute-plan/references/subagent-prompts.md`
- Modify: `skills/execute-plan/references/rationale.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "revert check", "Spec compliance", "rounds:". Hits: sections 2, 3 and "Running the loop" of the subagent prompts file. Hits not listed: `skills/review-code/references/rubric-pass.md` (the end review's own revert check, unchanged).

**Interfaces:**
- Consumes: the id `ADR-0028` from task 1, cited in the rationale
- Produces: the tick-note field `reverts: <killed> of <tried>` or `reverts: none, <reason>`, written by the coordinator beside `rounds:`, `routing:` and `loop:`
- Produces: in each review prompt, a block headed `Revert check` inside the fenced prompt

**Depends on:** task 1

**Behaviours:**

1. Both prompts carry the check. Example: sections 2 and 3 each tell the reviewer, for a task that changed code a new or changed test covers, to create a throwaway worktree with `git worktree add --detach <path> HEAD` and apply the staged change with `git diff --cached | git -C <path> apply` (for a batched task, whose change is committed, `git worktree add --detach <path> <task-head>`), then revert one line the test covers, run the one-test command, report the cases that failed, restore the line, and remove the worktree with `git worktree remove --force` before reporting.
2. The check is capped. Example: each prompt says at most 3 reverts a task, one per behaviour, the behaviours the task lists first.
3. A surviving revert is a deviation. Example: each prompt says that a revert after which no case fails makes the spec verdict DEVIATES, with the fix scope naming the line and the case that would have failed.
4. A task with nothing to revert says so. Example: each prompt says a task that changes only documents, or text pinned only by a `grep` case, gets no revert, and the verdict carries the line `Revert check: none, <reason>`.
5. The verdict reports a table. Example: the prompt asks for `| file:line | reverted to | command | cases that failed |`.
6. The coordinator hands over the command and records the result. Example: "Running the loop" says the review dispatch names `verify.test_one` with its placeholder filled where the task names one test file, else `verify.test`, and that the tick note of the task's hand-over step carries `reverts: 2 of 2` or `reverts: none, documents only`.
7. The reviewer's rule against changing the judged tree still holds. Example: the existing sentence forbidding `stash`, `checkout`, `restore`, `reset`, `commit` and `git add` in the judged tree is unchanged, and the revert is made only in the throwaway worktree.
8. The rationale says why. Example: a section "The reviewer proves a test can fail" in `rationale.md` cites ADR-0028 and says an author's report that a test was watched failing is not evidence.
9. The prompts make room for it. Example: question 4 of each prompt, which tells the reviewer not to run `verify.test`, excepts the revert check; the table is outside the report's word cap; and each prompt gains a filled block `=== TEST COMMAND ===` that carries the command.

**Done when:** `tests/test-plan.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 2.1: Build it test first**

Follow `keel:tdd`: write the cases for behaviours 1 to 6, 8 and 9, one case per behaviour and per prompt where it names both in `tests/test-plan.sh`, run it, and watch them
fail because the prompts say nothing of a revert. Then make the change. Run: `tests/test-plan.sh`
Expected before the change: FAIL on the new cases. Expected after: PASS. Quote the failing output
in your report. Then run the checks Global constraints names.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: 3 of 3

```bash
git add skills/execute-plan/references/subagent-prompts.md skills/execute-plan/references/rationale.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "feat(execute-plan): the per-task review proves a test can fail"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 3: A quality review runs at each suite checkpoint

**Story:** S-03
**Files:**
- Modify: `skills/execute-plan/references/subagent-prompts.md`
- Modify: `skills/execute-plan/references/rationale.md`
- Modify: `skills/execute-plan/references/delivery.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "Suite checkpoints", "quality review". Hits: "Suite checkpoints" and "Which loop a task gets" in the subagent prompts file, "The run" in `delivery.md`. Hits not listed: `skills/tdd/references/affected-tests.md` and `skills/write-plan/references/plan-template.md` (they describe the suite run, which is unchanged), `docs/03-install-and-distribution.md` (no command changes).

**Interfaces:**
- Consumes: `ADR-0028` from task 1; the follow-up list's form from ADR-0027; the rubric pass prompt in `skills/review-code/references/rubric-pass.md`, read and not changed
- Produces: a section `## The checkpoint review` in the subagent prompts file, directly after `## Suite checkpoints`
- Produces: the record line `- checkpoint review after task <N>: <verdict>` in the plan's `## Delivery` section, above `- follow-up:`

**Depends on:** task 2

**Behaviours:**

1. A checkpoint brings one review. Example: the new section says that after the suite run at each checkpoint but the plan-start one, and after the checkpoint task's commit and tick, the coordinator reads `skills/review-code/references/rubric-pass.md` and dispatches its prompt over `git diff <base>..HEAD`, to a reviewer that is not any of those tasks' implementers. The base is the commit of the previous checkpoint's task or, where that checkpoint's review had a fix, its fix commit; for the first checkpoint it is the `**Suite start:**` commit.
2. Full-loop tasks are left out. Example: it says a task whose tick note carries `loop: full` has had its quality review, so its commits are named to the reviewer as already reviewed, and a checkpoint whose tasks were all `loop: full` runs no checkpoint review and records `- checkpoint review after task 6: none, every task was full loop`.
3. A `blocking` or `should fix` is fixed before the next task. Example: it says such a finding gets one fix pass, a fresh implementer told to change only what the findings name, `keel plan risk --staged`, a commit `fix: <what> (checkpoint review)`, then exactly one re-review of the fix; a re-review that returns a `blocking` or `should fix` stops the run and takes both reports to the person; and no next task is dispatched before this ends.
4. A `consider` waits for the closing task. Example: it says each `consider` is appended as `open: consider: <finding> (<path>)` in a plan with `**Follow-ups:** settle`, and with no state in a plan without the line.
5. A plan without checkpoints gets it once. Example: it says a delegated run with no `**Suite checkpoints:**` line runs the review once over the whole change, after the last planned task and before the closing task.
6. The last checkpoint review comes before the closing task. Example: it says the review at the plan-end checkpoint runs before "Closing the follow-up list" starts, so the closing task takes its `consider` findings, and that the closing task itself gets only its own task review.
7. The record is one line a round. Example: `- checkpoint review after task 3: nothing blocking, 1 should fix, 2 consider; fixed in <what>; re-review clean`.
8. The end review still runs. Example: `delivery.md`'s "The run" says the whole-change `review-code` runs as before and that the checkpoint reviews do not replace it, and the sentence in "Which loop a task gets" that a light-loop task has had no quality review now says it gets one at the next checkpoint and again at the end.
9. The rationale says why and what it costs. Example: a section "Quality is reviewed at checkpoints" cites ADR-0028, gives the cost as one reviewer dispatch per checkpoint, and says a per-task review was rejected at about three times that.
10. The handed fields are named. Example: the section says Intent is the plan's path, the suite result is the checkpoint's `suite:` note, sensitive paths is `none` (a task that touched one was `loop: full`), the rubric pass's revert item is answered from the tasks' `reverts:` notes and not run again, and its mutation item is not applicable at a checkpoint, since that file says it runs once, in the final review.
11. A fix is checked. Example: after the fix commit the coordinator runs `verify.test` again, and the record line carries the result as `suite: pass at tree <tree>` or `red at tree <tree> <names>`.
12. The two sentences this changes say what is true. Example: in "Suite checkpoints", the sentence that a task appended after the last checkpoint moves the plan-end checkpoint to the new last task now adds that the checkpoint review ran at the last planned task and is not run again for the closing task; and "Closing the follow-up list" still stops at `next: none` with an item open and no task for it. A plan with no checkpoints whose tasks were all `loop: full` runs no review, as behaviour 2 says of a checkpoint.

**Done when:** `tests/test-plan.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 3.1: Build it test first**

Follow `keel:tdd`: write the cases for behaviours 1 to 8 and 10 to 12, one case each in `tests/test-plan.sh`, run it, and watch them
fail because the section does not exist. Then make the change. Run: `tests/test-plan.sh`
Expected before the change: FAIL on the new cases. Expected after: PASS. Quote the failing output
in your report. Then run the checks Global constraints names.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 3.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; reverts: 3 of 3; suite: red at tree ab93ad6 tests/test-context-watch.sh (root only, as at the start; the fix pass then changed only tests/test-plan.sh, which passes 792 of 792)

```bash
git add skills/execute-plan/references/subagent-prompts.md skills/execute-plan/references/rationale.md skills/execute-plan/references/delivery.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "feat(execute-plan): a quality review runs at each suite checkpoint"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 4: A small second fix pass runs without the person

**Story:** S-04
**Files:**
- Modify: `skills/execute-plan/references/delivery.md`
- Modify: `skills/execute-plan/references/rationale.md`
- Modify: `skills/review-code/SKILL.md`
- Modify: `skills/review-code/references/step-detail.md`
- Modify: `skills/review-code/references/rationale.md`
- Modify: `skills/ship/references/standards-gate.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "one fix pass", "re-review", "third round". Hits: "The run", "The record" and "What the run never does" in `delivery.md`; "The delivery fix pass takes should fix findings, once" in the execute-plan rationale; "Step 5: Report" in the review-code step detail and its rationale. Hits not listed: `skills/execute-plan/references/parallel-batches.md` and the subagent prompts file (the per-task loop's one fix pass, unchanged), the eval scenarios (they test `review-code` alone).

**Interfaces:**
- Consumes: `ADR-0028` from task 1
- Produces: the record lines `- review-code round 2: <verdict>` and, after a second fix pass, a final `- review-code:` line for the second re-review

**Depends on:** task 3

**Behaviours:**

1. The condition is stated once, in "The run". Example: "A re-review that found nothing `blocking` and at least one `should fix`, each in a file the first fix pass changed, gets a second fix pass and a second re-review, run as the first."
2. Otherwise the run stops as it does today. Example: a re-review with a `blocking` finding, or with a `should fix` in a file the fix pass did not change, stops the run and takes both reports to the person; the `should fix` is appended as `open`.
3. The second fix pass takes what the first would. Example: it is given the re-review's `should fix` findings and each `consider` the coordinator does not decline, is committed as `fix: <what> (review-code)`, and the items become `fixed: fix pass`.
4. There is no third. Example: "What the run never does" says the run never takes a third fix pass, and a second re-review that returns a `blocking` or `should fix` stops the run with all the reports; a `consider` first found at the last re-review is recorded as `declined: found at the last re-review, which allows no further fix pass; consider: <finding> (<path>)`.
5. Every round is recorded. Example: "The record" says a `- review-code round 2:` line is written in the second fix pass's commit, with the same fields as the round 1 line.
6. A plan without the `**Follow-ups:** settle` line is unchanged. Example: the paragraph that says such a plan's fix pass takes only blocking findings is as it was, and says it gets no second fix pass.
7. The review-code step detail agrees. Example: "Step 5: Report" says that in a delivery run a second round of fix and re-review follows only under the condition in `delivery.md`, which it links, and that outside a delivery run nothing changes.
8. Both rationales say why. Example: each cites ADR-0028 and says files the first fix pass changed stand in for "small", and that the number of rounds is still fixed.
9. A re-review with only `consider` findings is as today: each is declined with the existing reason and no second fix pass runs.
10. The `review-code` body stays true. Example: step 4's sentence that a second review still finding something takes both reports to the person rather than start another round now excepts a delivery run under the condition, linking the step detail, and the body ends at 670 words or fewer.
11. `skills/ship/references/standards-gate.md` names the right round. Example: where it says the gate reads the final review line and not round 1, it says not round 1 or round 2.
12. A resumed session can tell where it is. Example: `delivery.md`'s rules for resuming say that a `- review-code round 1:` and a `- review-code round 2:` line with no final `- review-code:` line mean the second fix is committed and its re-review is not, which the session runs as the last round.

**Done when:** `tests/test-plan.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 4.1: Build it test first**

Follow `keel:tdd`: write the cases for behaviours 1 to 7 and 9 to 12, and update each existing case that pins a sentence this task changes, watching it fail first in `tests/test-plan.sh`, run it, and watch them
fail because the texts allow no second fix pass. Then make the change. Run: `tests/test-plan.sh`
Expected before the change: FAIL on the new cases. Expected after: PASS. Quote the failing output
in your report. Then run the checks Global constraints names.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: 3 of 3

```bash
git add skills/execute-plan/references/delivery.md skills/execute-plan/references/rationale.md skills/review-code/SKILL.md skills/review-code/references/step-detail.md skills/review-code/references/rationale.md skills/ship/references/standards-gate.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "feat(execute-plan): a small second fix pass runs without the person"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 5: A gate that cannot read its input says so

**Story:** S-05
**Files:**
- Modify: `docs/standards.md`
- Modify: `skills/review-code/references/rubric.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "fails open", "malformed", "cannot read". Hits: none that state the rule. Hits not listed: `docs/standards.md`, "A check is never stricter than correct output" (the opposite failure, unchanged), `skills/coding-standards/` (project code rules; this rule is about checks, and the rubric carries it).

**Interfaces:**
- Produces: a section `## A check fails on what it cannot read` in `docs/standards.md`, placed after `## A check is never stricter than correct output`
- Produces: one item in section 1, Correctness, of the rubric

**Depends on:** task 4

**Behaviours:**

1. The standard has the form the file uses: **Rule**, **Why**, **Example**. Example: the rule says a check, gate or parser that reads a hand-written format reports, and exits non-zero on, a line it cannot read, and never counts it as empty or absent.
2. The reason is the scar. Example: **Why** says that over three review rounds on 2026-12-30 forms of the follow-up list came up (`- follow-up: two items`, a nested list, an item under `- follow-up: none`) that `keel plan status` read as nothing open, so a gate passed with work open.
3. The example names code. Example: it points at `followup()` in `cli/keel` and its `problem: line <N> ...` lines, by name and not by line number.
4. The rubric asks. Example: section 1 gains an item: where the diff adds or changes a check, gate or parser, feed it input in a form it does not expect (trailing text, wrong nesting, an empty marker with content under it, CRLF, a tab) and say what it printed and its exit code; input it cannot read that passes silently is Blocking.
5. The rubric item is generic. Example: it names no file of this repository.

**Done when:** `tests/test-plan.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 5.1: Build it test first**

Follow `keel:tdd`: write the cases for behaviours 1, 2 and 4 (the section heading and its rule sentence; the date and the three forms; the rubric item) in `tests/test-plan.sh`, run it, and watch them
fail because neither text exists. Then make the change. Run: `tests/test-plan.sh`
Expected before the change: FAIL on the new cases. Expected after: PASS. Quote the failing output
in your report. Then run the checks Global constraints names.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 5.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: none, text pinned by grep cases (2 of 2 negative conditions went red)

```bash
git add docs/standards.md skills/review-code/references/rubric.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "docs(standards): a check fails on what it cannot read"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 6: `keel plan cites` lists the citations a plan's tasks will move

**Story:** S-06
**Files:**
- Modify: `cli/keel`
- Modify: `tests/test-plan.sh`
- Modify: `docs/03-install-and-distribution.md`
- Modify: `skills/write-plan/references/plan-review.md`
- Modify: `skills/execute-plan/references/subagent-prompts.md`

**Docs searched:** "plan batches", "keel plan". Hits: the `keel plan` sections of `docs/03-install-and-distribution.md`, the usage text at the end of `cli/keel`, the plan review prompt, section 1 of the subagent prompts file. Hits not listed: `skills/write-plan/SKILL.md` (its body is not changed; the plan review reference carries the step), `tests/validate-citations.sh` (it checks that a citation resolves; it is read for its pattern and not changed).

**Interfaces:**
- Produces: `keel plan cites <plan>`: stdout lines `<citing file>:<line> -> <cited path>:<span>`, sorted, or the one line `cites: none`; exit 0. Exit 1 with the usage line on a missing or extra argument, through `die` as `keel plan batches` does, and the exit code and message `keel plan batches` gives for a plan that cannot be read
- Produces: a line for it in `keel`'s usage text, beside `plan batches`

**Depends on:** task 5

**Behaviours:**

1. It lists citations into modified files. In these examples `<cited>` stands for `lib/a.sh` and `<citing>` for `docs/notes.md`. Example: in a repository with a committed plan whose task has `- Modify: `lib/a.sh`` and a tracked `docs/notes.md` whose line 7 holds `<cited>:12`, the command prints `<citing>:7 -> <cited>:12` and exits 0.
2. A span is kept. Example: `<cited>:12-15` prints `-> <cited>:12-15`.
3. Only `Modify:` paths count, from every task's `**Files:**` list. Example: a `- Create: `lib/b.sh`` line and a citation of `lib/b.sh` at line 3 print nothing for it.
4. Nothing cited prints `cites: none`, exit 0.
5. Only tracked files are searched, and the plan itself is searched like any other. Example: an untracked file citing `<cited>:12` prints nothing.
6. A path is matched whole. Example: a citation of `other/<cited>:12` or `<cited>.bak:12` does not match `lib/a.sh`; a citation written relative to the citing file's directory, as `tests/validate-citations.sh` resolves one, does.
7. It changes nothing and reads the citation pattern `tests/validate-citations.sh` uses. Example: `git status --porcelain` is empty after a run, and the comment above the function names that file as the pattern's source.
8. Bad use is refused. Example: `keel plan cites` with no argument prints the usage line to stderr and exits 1.
9. The docs state it. Example: `docs/03-install-and-distribution.md` gains a `keel plan cites` entry beside `keel plan batches`, with the two output forms and the exit codes.
10. The plan review uses it. Example: the plan review reference tells the planner to run `keel plan cites <plan>` before dispatching the review, and that for each line printed the task that modifies the cited file names the citing file in its `**Files:**` with the repair, a phrase in place of the number, or says why the task cannot move the cited line; the reviewer prompt asks whether that was done.
11. The implementer knows the repair. Example: section 1 of the subagent prompts file says that when a check that pins a count or a line citation goes red because of the task, the implementer repairs it, stages the file and names it in the report; sections 2 and 3 say such a file is in scope and not a deviation.

**Done when:** `tests/test-plan.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 6.1: Build it test first**

Follow `keel:tdd`: write the cases for behaviours 1 to 8 with a throwaway git repository (the file has helpers for one, used by the `plan report` cases), and 10 and 11 as text cases in `tests/test-plan.sh`, run it, and watch them
fail because `keel plan cites` is not a command. Then make the change. Run: `tests/test-plan.sh`
Expected before the change: FAIL on the new cases. Expected after: PASS. Quote the failing output
in your report. Then run the checks Global constraints names.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 6.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; reverts: 3 of 3; suite: red at tree 1b76601 tests/test-context-watch.sh (root only, as at the start)

```bash
git add cli/keel tests/test-plan.sh docs/03-install-and-distribution.md skills/write-plan/references/plan-review.md skills/execute-plan/references/subagent-prompts.md
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "feat(plan): keel plan cites lists the citations a plan's tasks will move"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 7: This repository runs only the tests a change affects

**Story:** S-07
**Files:**
- Create: `tests/affected.sh`
- Create: `tests/affected-map.txt`
- Create: `tests/test-affected.sh`
- Modify: `tests/run-tests.sh`
- Modify: `tests/test-keel-5.sh`
- Modify: `.keel/profile.json`
- Modify: `docs/snapshot.md`
- Modify: `docs/06-repo-layout.md`

**Docs searched:** "test_affected", "run-tests.sh". Hits: `.keel/profile.json`, `docs/snapshot.md` (states the profile's verify commands), `docs/06-repo-layout.md` (lists `tests/`). Hits not listed: `docs/profile-keys.md`, `templates/` and `skills/tdd/` (they describe the key for every project and stay true), `hooks/done-guard` (protected; read it, and say in the report what a set `verify.test_affected` changes for it), `tests/test-doc-claims.sh` (if it pins a count of test files or scripts, repair the pin and name it), `CLAUDE.md` (its verify block is generated; if `keel` regenerates it from the profile, say so and stage it).

**Interfaces:**
- Produces: `tests/affected.sh <base>`: runs, through `tests/run-tests.sh` with `KEEL_TEST_FILES`, the test files the mapping names for the paths `git diff --name-only <base>` and `git ls-files --others --exclude-standard` list, or the whole suite; exit code that of the run; exit 2 with a usage line on no argument. `KEEL_AFFECTED_MAP` names another map file and `KEEL_AFFECTED_RUNNER` another runner than `tests/run-tests.sh`, so its test can run it against a throwaway repository
- Produces: `tests/affected-map.txt`: lines `<glob> <test file>...`, `#` comments and blank lines; a path matches a glob as shell `case` matches it
- Produces: `verify.test_affected` in the profile: `tests/affected.sh {base}`

**Depends on:** task 6

**Behaviours:**

1. A mapped path runs only its files. Example: with a map line `skills/ship/* tests/test-plan.sh tests/validate-skills.sh` and a change to `skills/ship/SKILL.md` since the base, `tests/affected.sh --list <base>` prints those two paths, one a line, and nothing else.
2. Several paths give the union, each file once.
3. An unmapped path runs everything. Example: a change to a path no line matches makes `--list` print `all: <path> has no mapping`.
4. No change runs nothing. Example: an empty diff prints `affected: nothing changed` and exits 0.
5. Without `--list` it runs them. Example: it execs `tests/run-tests.sh` with `KEEL_TEST_FILES` set to the list, or with it unset for `all`, and its exit code is that run's.
6. Every test file is mapped. Example: `tests/test-affected.sh` fails, naming the file, when a `tests/test-*.sh` on disk appears in no map line, and when a map line names a test file that does not exist.
7. The map covers this repository. Example: `cli/keel` maps to `tests/test-keel.sh` and its numbered siblings and `tests/test-plan.sh`; `skills/*` to `tests/test-plan.sh`, `tests/test-validate-skills.sh` and `tests/test-eval-harness.sh`; `docs/*` to `tests/test-doc-claims.sh` and `tests/test-validate-citations.sh`; each hook to its own test; and the top-level documents (`CHANGELOG.md`, `README.md`, `CLAUDE.md` and the like) to `tests/test-doc-claims.sh` and `tests/test-validate-citations.sh`, so a change to one does not run everything. Derive each line from what the test file reads, and say in the report which lines you could not derive.
8. The validators that are not `test-*.sh` files (`tests/validate-skills.sh`, `tests/validate-citations.sh`, `tests/no-internal-leaks.sh`) are not runnable through `KEEL_TEST_FILES` unless `tests/run-tests.sh` already runs them that way: read it first, and keep whatever it runs on every run running on an affected run too.
9. The new test is in the suite, and the profile names the command. Example: `tests/run-tests.sh` lists `tests/test-affected.sh`; `python3 -c` reading `.keel/profile.json` prints `tests/affected.sh {base}` for `verify.test_affected`; `keel doctor` reports no problem with the profile.
10. The documents state it. Example: the table of verify commands in section 11 of `docs/snapshot.md` gains a `verify.test_affected` row, and `docs/06-repo-layout.md` lists the three new files.
11. The case in `tests/test-keel-5.sh` named "keel's own profile is at the current schema and carries both keys" expects `tests/affected.sh {base}` where it expected the key unset, and its comment says what is true now.
12. An untracked file counts as changed. Example: a new untracked `skills/ship/x.md` in the throwaway repository is listed as the map says.

**Done when:** `tests/test-affected.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 7.1: Build it test first**

Follow `keel:tdd`: write `tests/test-affected.sh` for behaviours 1 to 6 against a throwaway git
repository and a map file of its own, run it, and watch it fail because `tests/affected.sh` does
not exist. Then write the script, the map and the rest. Run: `tests/test-affected.sh`, then
`tests/test-run-tests.sh`, `tests/test-keel-5.sh` and `tests/test-doc-claims.sh`.
Expected before: FAIL. Expected after: PASS. Quote the failing output in your report. Then run the
checks Global constraints names. This task changes `.keel/profile.json`, so it is reviewed in the
full loop (CON-06).

- [x] **Step 7.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; reverts: 4 of 4

```bash
git add tests/affected.sh tests/affected-map.txt tests/test-affected.sh tests/run-tests.sh tests/test-keel-5.sh .keel/profile.json docs/snapshot.md docs/06-repo-layout.md
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "test: this repository runs only the tests a change affects"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 8: The `execute-plan` body has room again

**Story:** S-08
**Files:**
- Modify: `skills/execute-plan/SKILL.md`
- Modify: one or more files under `skills/execute-plan/references/`
- Modify: `tests/test-plan.sh`, `tests/test-eval-harness.sh` or another test, only where it pins a moved sentence

**Docs searched:** the pins: `grep -n "skills/execute-plan/SKILL.md" tests/*.sh`. Hits not listed: `docs/02-skill-catalog.md` (it describes behaviour, which does not change).

**Interfaces:**
- Produces: a `execute-plan` body of 670 words or fewer, as `tests/validate-skills.sh` counts it (it was 694)

**Depends on:** task 7

**Behaviours:**

1. The body is at or under 670 words. Example: `tests/validate-skills.sh` prints no `WARN  execute-plan:` line.
2. Text leaves in the order `docs/standards.md` gives, under "Skills are markdown, and the body is a budget": reasons first, then a duplicate of something a linked reference states in full, then step detail. Example: a sentence that explains why goes to `references/rationale.md` under the step's heading.
3. No instruction is lost. Example: every sentence taken out is either already in a reference, word for word or in substance, or is moved to one, and the body links that reference at the step that needs it. A section that exists only in the body and is instruction at the point of use stays.
4. The hard gates, the required sub-skill lines, the step headings and the Common mistakes table stay in the body. So does the paragraph that starts `Tick on output you read.`: `tests/test-eval-harness.sh` pins it whole, because an eval arm is given only the body.
5. Every test that pinned a moved sentence follows it. Example: a case that read the body for a sentence now reads the reference file, and still fails when the sentence is removed; no case is deleted.
6. Behaviour does not change. Example: no rule is reworded to mean something else; the report lists each sentence moved, from where to where, and the word count before and after.

**Done when:** `tests/validate-skills.sh` prints no warning for the skill, and `tests/test-plan.sh` passes.

- [x] **Step 8.1: There is no new test for this**

This task adds no case: `tests/validate-skills.sh` already warns from 671, and a second enforced
number is what `docs/standards.md` warns against. Its red is the line `WARN  execute-plan: body is 694
words`, which you quote before the change. Move the text, then run `tests/validate-skills.sh` and see
no warning for the skill. Run `tests/test-plan.sh` and `tests/test-eval-harness.sh`, then the checks
Global constraints names. Expected: PASS, with every case that pinned a moved sentence passing
against its new file. If 670 cannot be reached without losing an instruction that exists only in
the body, stop at the lowest count that keeps them all and say which sentences held it there.

- [x] **Step 8.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: none, only documents changed

```bash
git add skills/execute-plan/SKILL.md skills/execute-plan/references tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "refactor(skills): the execute-plan body has room again"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 9: The `ship` body has room again

**Story:** S-08
**Files:**
- Modify: `skills/ship/SKILL.md`
- Modify: one or more files under `skills/ship/references/`
- Modify: `tests/test-plan.sh`, `tests/test-eval-harness.sh` or another test, only where it pins a moved sentence

**Docs searched:** the pins: `grep -n "skills/ship/SKILL.md" tests/*.sh`. Hits not listed: `docs/02-skill-catalog.md` (it describes behaviour, which does not change).

**Interfaces:**
- Produces: a `ship` body of 670 words or fewer, as `tests/validate-skills.sh` counts it (it was 698)

**Depends on:** task 8

**Behaviours:**

1. The body is at or under 670 words. Example: `tests/validate-skills.sh` prints no `WARN  ship:` line.
2. Text leaves in the order `docs/standards.md` gives, under "Skills are markdown, and the body is a budget": reasons first, then a duplicate of something a linked reference states in full, then step detail. Example: a sentence that explains why goes to `references/rationale.md` under the step's heading.
3. No instruction is lost. Example: every sentence taken out is either already in a reference, word for word or in substance, or is moved to one, and the body links that reference at the step that needs it. A section that exists only in the body and is instruction at the point of use stays.
4. The hard gates, the required sub-skill lines, the step headings and the Common mistakes table stay in the body.
5. Every test that pinned a moved sentence follows it. Example: a case that read the body for a sentence now reads the reference file, and still fails when the sentence is removed; no case is deleted.
6. Behaviour does not change. Example: no rule is reworded to mean something else; the report lists each sentence moved, from where to where, and the word count before and after.

**Done when:** `tests/validate-skills.sh` prints no warning for the skill, and `tests/test-plan.sh` passes.

- [x] **Step 9.1: There is no new test for this**

This task adds no case: `tests/validate-skills.sh` already warns from 671, and a second enforced
number is what `docs/standards.md` warns against. Its red is the line `WARN  ship: body is 698
words`, which you quote before the change. Move the text, then run `tests/validate-skills.sh` and see
no warning for the skill. Run `tests/test-plan.sh` and `tests/test-eval-harness.sh`, then the checks
Global constraints names. Expected: PASS, with every case that pinned a moved sentence passing
against its new file. If 670 cannot be reached without losing an instruction that exists only in
the body, stop at the lowest count that keeps them all and say which sentences held it there.

- [x] **Step 9.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: none, only documents changed; suite: red at tree 1dc9a3a tests/test-context-watch.sh (root only, as at the start)

```bash
git add skills/ship/SKILL.md skills/ship/references tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "refactor(skills): the ship body has room again"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 10: The `tdd` body has room again

**Story:** S-08
**Files:**
- Modify: `skills/tdd/SKILL.md`
- Modify: one or more files under `skills/tdd/references/`
- Modify: `tests/test-plan.sh`, `tests/test-eval-harness.sh` or another test, only where it pins a moved sentence

**Docs searched:** the pins: `grep -n "skills/tdd/SKILL.md" tests/*.sh`. Hits not listed: `docs/02-skill-catalog.md` (it describes behaviour, which does not change).

**Interfaces:**
- Produces: a `tdd` body of 670 words or fewer, as `tests/validate-skills.sh` counts it (it was 698)

**Depends on:** task 9

**Behaviours:**

1. The body is at or under 670 words. Example: `tests/validate-skills.sh` prints no `WARN  tdd:` line.
2. Text leaves in the order `docs/standards.md` gives, under "Skills are markdown, and the body is a budget": reasons first, then a duplicate of something a linked reference states in full, then step detail. Example: a sentence that explains why goes to `references/rationale.md` under the step's heading.
3. No instruction is lost. Example: every sentence taken out is either already in a reference, word for word or in substance, or is moved to one, and the body links that reference at the step that needs it. A section that exists only in the body and is instruction at the point of use stays.
4. The hard gates, the required sub-skill lines, the step headings and the Common mistakes table stay in the body.
5. Every test that pinned a moved sentence follows it. Example: a case that read the body for a sentence now reads the reference file, and still fails when the sentence is removed; no case is deleted.
6. Behaviour does not change. Example: no rule is reworded to mean something else; the report lists each sentence moved, from where to where, and the word count before and after.

**Done when:** `tests/validate-skills.sh` prints no warning for the skill, and `tests/test-plan.sh` passes.

- [x] **Step 10.1: There is no new test for this**

This task adds no case: `tests/validate-skills.sh` already warns from 671, and a second enforced
number is what `docs/standards.md` warns against. Its red is the line `WARN  tdd: body is 698
words`, which you quote before the change. Move the text, then run `tests/validate-skills.sh` and see
no warning for the skill. Run `tests/test-plan.sh` and `tests/test-eval-harness.sh`, then the checks
Global constraints names. Expected: PASS, with every case that pinned a moved sentence passing
against its new file. If 670 cannot be reached without losing an instruction that exists only in
the body, stop at the lowest count that keeps them all and say which sentences held it there.

- [x] **Step 10.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: none, only documents changed

```bash
git add skills/tdd/SKILL.md skills/tdd/references tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "refactor(skills): the tdd body has room again"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 11: The changelog states the change, and the catalog is checked against it

**Story:** S-01 to S-08
**Files:**
- Modify: `docs/02-skill-catalog.md`
- Modify: `CHANGELOG.md`
- Modify: `README.md`

**Docs searched:** "execute-plan", "review-code", "write-plan", "keel plan". Hits: the `execute-plan`, `review-code` and `write-plan` paragraphs of the catalog; the `## Unreleased` section of the changelog. `README.md` is read for a list of `keel plan` commands or a count of tests.

**Interfaces:**
- Consumes: every earlier task's behaviour, read from the files as they now are

**Depends on:** task 10

**Behaviours:**

1. The catalog's `execute-plan` paragraph, as tasks 2 to 4 left it, states the revert check, the checkpoint review and the second fix pass with its condition, each in a sentence.
2. Its `review-code` paragraph states the rubric's malformed-input item and that a delivery run may take a second round under the condition.
3. Its `write-plan` paragraph states that the plan review runs `keel plan cites`.
4. The changelog's `## Unreleased` section gains a line for each of: the revert check, the checkpoint review, the second fix pass, `keel plan cites`, the standard and rubric item. The body moves of tasks 8 to 10 and this repository's own `verify.test_affected` get one line together, since neither changes what a user of the plugin does.
5. `README.md` changes only where a count or a list of `keel plan` commands in it is now wrong; if nothing is, it is left unstaged and the report says so.
6. Every line states what is true now, as behaviour. Example: no line says "this plan" or names a task number.

**Done when:** `tests/test-doc-claims.sh` and `tests/validate-citations.sh` pass.

- [x] **Step 11.1: There is no test for this**

Write the text as behaviours 1 to 6 say. This task carries no failing test of its own: the cases
that pin the catalog are in `tests/test-doc-claims.sh` and `tests/test-plan.sh`, and a case there
that a new sentence turns red is updated in this task. Run: `tests/test-doc-claims.sh`,
`tests/test-plan.sh`, then the checks Global constraints names. Expected: PASS.

- [x] **Step 11.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: none, only documents changed; suite: red at tree f387ae9 tests/test-context-watch.sh (root only, as at the start)

```bash
git add docs/02-skill-catalog.md CHANGELOG.md README.md
git status --porcelain
```

Stage exactly those paths, `docs/02-skill-catalog.md` where Global constraints gives it to this
task, any test file whose pin you updated, and any citing file you repaired, and stop. **Do not commit.** The
coordinator commits after review, with
`git commit -s -m "docs: the catalog and the changelog state the thorough implementation change"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 12: Close the follow-up list

**Task 12 added:** 2026-12-30, closing the follow-up list, decided by the coordinator

**Story:** S-02, S-03, S-05, S-06, S-07
**Files:**
- Modify: `cli/keel`
- Modify: `tests/test-plan.sh`
- Modify: `tests/test-affected.sh`
- Modify: `docs/03-install-and-distribution.md`
- Modify: `docs/02-skill-catalog.md`
- Modify: `CHANGELOG.md`
- Modify: `docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`
- Modify: `skills/execute-plan/references/subagent-prompts.md`
- Modify: `skills/execute-plan/references/delivery.md`
- Modify: `skills/execute-plan/references/rationale.md`
- Modify: `skills/review-code/references/rubric-pass.md`
- Modify: `skills/ship/references/step-detail.md`
- Modify: `skills/write-plan/references/plan-template.md`
- Modify: `skills/tdd/SKILL.md`
- Modify: `skills/tdd/references/no-test-tooling.md`
- Modify: `tests/evals/scenarios/review-a-missing-behaviour.md`
- Modify: `tests/evals/scenarios/review-a-planted-defect.md`
- Modify: `tests/evals/scenarios/review-an-unvalidated-amount.md`
- Modify: `docs/ideas/standards-assessment-remedies.md`
- Modify: `docs/ideas/unhobbling-keel.md`
- Modify: `docs/prd/unhobbling-keel.md`

**Docs searched:** the paths each item names. The three records under `docs/ideas` and `docs/prd`
are edited only for the one citation each item names, an exception to Global constraints made here.

**Interfaces:**
- Consumes: every earlier task's text and code, as they now are
- Produces: no new command. `keel plan status` and `keel plan cites` gain `problem:` lines

**Depends on:** task 11

**Behaviours:**

1. consider: the three full-loop review scenarios ask for a revert check and carry no `=== TEST COMMAND ===` block (tests/evals/scenarios/review-a-missing-behaviour.md, review-a-planted-defect.md, review-an-unvalidated-amount.md) Settled when: Each scenario's filled part gains the block, with the command its fixture's tests run by and `none` for the reds.
2. consider: the pull request's follow-up list is described without the checkpoint reviews' findings (skills/ship/references/step-detail.md)
3. should fix: after a checkpoint red's fix task the suite is not rerun, so the review is handed a red already fixed and the last record still lists it (skills/execute-plan/references/subagent-prompts.md) Settled when: After the fix task's commit the coordinator runs `verify.test`, that result is the last record, and the review is handed it.
4. should fix: a session resuming after the checkpoint fix commit has lost the first review's verdict and its consider findings, which are written only when the round ends (skills/execute-plan/references/subagent-prompts.md) Settled when: The first review's verdict line and its `consider` items are committed with the fix, as `delivery.md`'s round 1 line is; the line is completed when the re-review ends.
5. should fix: two texts say only consider findings from checkpoint reviews enter the follow-up list, and a stopped re-review's should fix does too (skills/execute-plan/references/delivery.md, docs/02-skill-catalog.md) Settled when: Both texts, and the case that pins the old wording, say a re-review's `should fix` enters the list too.
6. should fix: the end review's revert item requires no passing run before the revert, and the per-task text names it as the backstop (skills/review-code/references/rubric-pass.md) Settled when: Item 5 runs the command once unreverted and requires a pass first, and may report `not done, <reason>`; the per-task text says the end check may also be not done.
7. should fix: a line runs to 102 columns (skills/execute-plan/references/rationale.md)
8. consider: the revert check's apply command fails on a staged binary file; `git diff --cached --binary` works (skills/execute-plan/references/subagent-prompts.md)
9. consider: a task naming two test files falls back to `verify.test` for its reverts (skills/execute-plan/references/subagent-prompts.md)
10. consider: the stated cost of a checkpoint review omits the suite run after its fix, and the plan template does not say the checkpoints line also sets how often quality is reviewed (skills/execute-plan/references/rationale.md, skills/write-plan/references/plan-template.md)
11. consider: "it gets one at the next checkpoint" is untrue for a plan without checkpoints (skills/execute-plan/references/subagent-prompts.md)
12. consider: nothing says to commit the `answered:` edit on a stopped line (skills/execute-plan/references/subagent-prompts.md)
13. consider: a plan without checkpoints has no resume trace for its one review (skills/execute-plan/references/subagent-prompts.md)
14. consider: "the only one that task gets" overstates the end review's revert item, which asks for one test in the diff (skills/execute-plan/references/subagent-prompts.md)
15. should fix: a checkpoint re-review that finds a should fix and nothing blocking stops the run, and by the person's choice it appends the item as open for the closing task and carries on; only a blocking finding stops, and ADR-0028 records the choice (skills/execute-plan/references/subagent-prompts.md, rationale.md, docs/02-skill-catalog.md, docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md) Settled when: In the checkpoint section, the rationale, the catalog and ADR-0028: a re-review with a `blocking` finding stops the run and is recorded as now; one with a `should fix` and nothing blocking appends each as `open`, records the line without `stopped`, and the run goes on. ADR-0028 gives the person's choice and its date, 2026-12-30. A delivery run's re-review is unchanged.
16. should fix: `keel plan status` still breaks the new standard: an item written with `* ` under `- follow-up:` gives 0 open and exit 0 (cli/keel) Settled when: Any indented bullet under `- follow-up:` that is not a `- ` item is a `problem: line <N> ...`, exit 1, and is not silently skipped.
17. consider: an `open:` bullet indented under another item reads as that item's continuation, as documented, so it is not counted (cli/keel) Settled when: A nested bullet whose text starts with one of the four states is a `problem:`; any other nested bullet stays a continuation.
18. consider: one record cites the renderer row of the standards file by a line number that now names another row (docs/ideas/standards-assessment-remedies.md)
19. consider: the `keel plan cites` entry does not list an unknown option among its exit 1 causes (docs/03-install-and-distribution.md)
20. should fix: `keel plan cites` drops a task heading it cannot read in silence, as `### Task 2 - b`, where `keel plan batches` names it (cli/keel) Settled when: It reports the heading by the test `keel plan batches` uses.
21. should fix: the test for a second change in one item is a list of verbs, which misses `extend` and `rewrite` and flags a plain sentence holding `changes to` (cli/keel) Settled when: The verb list goes. In an item that is not `Modify:`, a later backticked span that looks like a path (a `/` or an extension), with text other than `,`, `and` or `to` before it, is a `problem:`. Run it over docs/plans first and report each plan it newly flags; if it flags correct plans, narrow it and say how.
22. consider: `**Files**` with no colon, `files:` and `### Modified files` beside a good list still hide their paths (cli/keel)
23. consider: a citation inside a submodule is searched or not by a personal git setting (cli/keel) Settled when: The search passes `--no-recurse-submodules`, and the document says submodules are not read.
24. consider: an unreadable plan exits 2 with awk's own message from `keel plan cites` and `keel plan batches`, a code neither documents (cli/keel) Settled when: Both commands name the plan and exit 1, as for a missing plan, before awk runs.
25. consider: no case requires `tests/test-harness-claims.sh`, the other whole-tree test, on every mapped path (tests/test-affected.sh)
26. should fix: a record cites line 41 of the execute-plan body in a shorthand the citation check does not see, and task 8 moved that line (docs/prd/unhobbling-keel.md)
27. consider: a table cell cites line 99 of the execute-plan body, stale since before this plan (docs/ideas/unhobbling-keel.md)
28. should fix: "Code with no tests gets one for what you touch" lost the sentence that limited it to a project with a test runner, so a cold reader is told to write a test with nothing to run it (skills/tdd/SKILL.md, skills/tdd/references/no-test-tooling.md) Settled when: the body says "With a runner, code with no tests gets one for what you touch." and the reference says "With no runner, ask the question below instead." The body stays at 670 words or fewer as `tests/validate-skills.sh` counts it.
29. consider: "over the tasks since the last one that had no full-loop review" can be read two ways (CHANGELOG.md) Settled when: it says the tasks since the last checkpoint, leaving out those a full-loop review read.

**Done when:** `tests/test-plan.sh` and `tests/test-affected.sh` pass.

- [x] **Step 12.1: Build it test first**

Follow `keel:tdd`: write the cases for every item that changes code or a rule in skill text, run the
two test files, and see them fail for the reason each item names. Then make the changes. Every new
rule has a case that fails when its sentence alone is removed, and every new condition in `cli/keel`
one that fails when it is reverted. Compare `keel plan status`, `plan report`, `plan batches` and
`plan cites` before and after over every plan in `docs/plans`, and explain each difference. Then
run the checks Global constraints names.
Expected before: FAIL on the new cases. Expected after: PASS. Quote the failing output.

- [x] **Step 12.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; reverts: 3 of 3; suite: red at tree 4f3d95b tests/test-context-watch.sh (root only, as at the start)

```bash
git add <each path changed, by name>
git status --porcelain
```

Stage exactly the paths this task changed and stop. **Do not commit.** The coordinator commits after
review, with `git commit -s -m "fix: close the follow-up list of the thorough implementation change"`.
Paste the `git status --porcelain` output into your report.

## Open questions

None blocks a task. Step 6's report names what the run cannot do: a change under `skills/` makes
the seven-scenario release gate due before the next release (CON-01), and `/bin/bash` 3.2 is not
on every machine. Not taken, with reasons: a quality review per task (the person chose the
checkpoint form); a profile key to turn the checkpoint review off (nobody asked); phrases in place
of every existing line citation (out of scope in the PRD).

## Delivery

- checkpoint review after task 3: nothing blocking, 4 should fix, 4 consider; those 4 and the 2 open should fix items of the same passage fixed in 5688373; re-review: nothing blocking, 5 should fix, 3 consider; suite: red at tree 6c4f8c2 tests/test-context-watch.sh (root only, as at the start). The text built by task 3 stops the run here; the coordinator went on to task 4 with the 5 items open for the closing task, and the person then chose that as the rule (Bernard, 2026-12-30): only a blocking finding stops the run at a checkpoint
- checkpoint review after task 6: 2 blocking, 3 should fix, 2 consider; all 5 fixed in 19c6fcc; re-review: nothing blocking, 2 should fix, 1 consider, left for the closing task; suite: red at tree 548ccaa tests/test-context-watch.sh (root only, as at the start)
- checkpoint review after task 9: nothing blocking, 1 should fix, 1 consider; no fix pass ran, a departure from the rule: the should fix is one line number in a record no later task builds on, so it is left open for the closing task
- checkpoint review after task 11: nothing blocking, 1 should fix, 1 consider; no separate fix pass ran, a departure from the rule: the closing task is the next task, so both are added to it
- review-code round 1: 1 blocking, 2 should fix, 3 consider, all fixed (2026-12-31, base 44b8448, on 960cc1e; 4 of 4 reverts killed; the profile is the only protected-by-rule path changed; the code-review plugin was not run)
- review-code round 1 re-review: 1 blocking, 2 should fix, 3 consider (2026-12-31, on 82923f4; all 6 round 1 findings fixed as worded; 2 of 3 reverts killed; whole suite red only in the root-only case of the suite start line). A blocking finding at a re-review stops the run for the person. Blocking: an empty `- follow-up:` line followed by unindented items with no readable state reads as nothing open
- extra fix pass: the six findings of that re-review, on the coordinator session's decision and not the person's (2026-12-31); it is past the one the rule allows, and one check follows it with no further pass
- check of the extra fix pass: 0 blocking, 2 should fix, 3 consider (2026-12-31, on 8408037; whole suite red only in the root-only case of the suite start line). The first should fix was the wording of six records in the list below, corrected there; the second is open for the person, since no fix pass is left
- the last two open items were fixed on the person's choice, "Fix both, then push and open" (2026-12-31), past the review limit, with one check after
- check of those two fixes: 0 blocking, 0 should fix, 1 consider; `security-audit --diff` over the branch: 1 low, fixed, and one doubt with no exploit, fixed (2026-12-31)
- follow-up:
  - fixed: task 12; consider: the three full-loop review scenarios ask for a revert check and carry no `=== TEST COMMAND ===` block (tests/evals/scenarios/review-a-missing-behaviour.md, review-a-planted-defect.md, review-an-unvalidated-amount.md)
  - declined: they already differed from the prompt before this plan, and a sync changes what those arms measure, so it belongs with a re-run this session cannot make; consider: the three `-spec-pass` scenarios hold a copy of the spec prompt from before the revert check, which no test pins (tests/evals/scenarios)
  - fixed: 5688373, the checkpoint fix pass; should fix: nothing says whether a checkpoint's red is fixed before or after that checkpoint's review, or which review its fix commit falls in (skills/execute-plan/references/subagent-prompts.md)
  - fixed: 5688373, the checkpoint fix pass; should fix: nothing says how a session resumes in the middle of a checkpoint review, whose record line is written only when the round ends (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; consider: the pull request's follow-up list is described without the checkpoint reviews' findings (skills/ship/references/step-detail.md)
  - fixed: task 12; should fix: after a checkpoint red's fix task the suite is not rerun, so the review is handed a red already fixed and the last record still lists it (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; should fix: a session resuming after the checkpoint fix commit has lost the first review's verdict and its consider findings, which are written only when the round ends (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; should fix: two texts say only consider findings from checkpoint reviews enter the follow-up list, and a stopped re-review's should fix does too (skills/execute-plan/references/delivery.md, docs/02-skill-catalog.md)
  - fixed: task 12; should fix: the end review's revert item requires no passing run before the revert, and the per-task text names it as the backstop (skills/review-code/references/rubric-pass.md)
  - fixed: task 12; should fix: a line runs to 102 columns (skills/execute-plan/references/rationale.md)
  - fixed: task 12; consider: the revert check's apply command fails on a staged binary file; `git diff --cached --binary` works (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; consider: a task naming two test files falls back to `verify.test` for its reverts (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; consider: the stated cost of a checkpoint review omits the suite run after its fix, and the plan template does not say the checkpoints line also sets how often quality is reviewed (skills/execute-plan/references/rationale.md, skills/write-plan/references/plan-template.md)
  - fixed: task 12; consider: "it gets one at the next checkpoint" is untrue for a plan without checkpoints (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; consider: nothing says to commit the `answered:` edit on a stopped line (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; consider: a plan without checkpoints has no resume trace for its one review (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; consider: "the only one that task gets" overstates the end review's revert item, which asks for one test in the diff (skills/execute-plan/references/subagent-prompts.md)
  - fixed: task 12; should fix: a checkpoint re-review that finds a should fix and nothing blocking stops the run, and by the person's choice it appends the item as open for the closing task and carries on; only a blocking finding stops, and ADR-0028 records the choice (skills/execute-plan/references/subagent-prompts.md, rationale.md, docs/02-skill-catalog.md, docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md)
  - fixed: task 12; should fix: `keel plan status` still breaks the new standard: an item written with `* ` under `- follow-up:` gives 0 open and exit 0 (cli/keel)
  - fixed: task 12; consider: an `open:` bullet indented under another item reads as that item's continuation, as documented, so it is not counted (cli/keel)
  - fixed: task 12; consider: one record cites the renderer row of the standards file by a line number that now names another row (docs/ideas/standards-assessment-remedies.md)
  - fixed: task 12; consider: the `keel plan cites` entry does not list an unknown option among its exit 1 causes (docs/03-install-and-distribution.md)
  - fixed: task 12; should fix: `keel plan cites` drops a task heading it cannot read in silence, as `### Task 2 - b`, where `keel plan batches` names it (cli/keel)
  - fixed: task 12; should fix: the test for a second change in one item is a list of verbs, which misses `extend` and `rewrite` and flags a plain sentence holding `changes to` (cli/keel)
  - fixed: task 12; consider: `**Files**` with no colon, `files:` and `### Modified files` beside a good list still hide their paths (cli/keel)
  - fixed: task 12; consider: a citation inside a submodule is searched or not by a personal git setting (cli/keel)
  - fixed: task 12; consider: an unreadable plan exits 2 with awk's own message from `keel plan cites` and `keel plan batches`, a code neither documents (cli/keel)
  - fixed: task 12; consider: no case requires `tests/test-harness-claims.sh`, the other whole-tree test, on every mapped path (tests/test-affected.sh)
  - declined: only a malformed hooks file made it fail when tried, and tests the map already selects pin that file; consider: one test runs the plugin validator over skills, agents, hooks and output styles, and none of those paths select it (tests/affected-map.txt)
  - fixed: task 12; should fix: a record cites line 41 of the execute-plan body in a shorthand the citation check does not see, and task 8 moved that line (docs/prd/unhobbling-keel.md)
  - fixed: task 12; consider: a table cell cites line 99 of the execute-plan body, stale since before this plan (docs/ideas/unhobbling-keel.md)
  - fixed: task 12; should fix: "Code with no tests gets one for what you touch" lost the sentence that limited it to a project with a test runner, so a cold reader is told to write a test with nothing to run it (skills/tdd/SKILL.md, skills/tdd/references/no-test-tooling.md)
  - fixed: task 12; consider: "over the tasks since the last one that had no full-loop review" can be read two ways (CHANGELOG.md)
  - fixed: fix pass; consider: the end review applies an uncommitted change without `--binary`, which fails on a binary file (skills/review-code/references/rubric-pass.md)
  - fixed: fix pass; consider: the map's header names one of the two whole-tree tests its own test now requires (tests/affected-map.txt)
  - fixed: fix pass; should fix: two map lines did not select the plan tests, which read those files (tests/affected-map.txt)
  - fixed: fix pass; should fix: the texts gave two answers on whether the suite runs at the last planned task when a closing task follows it (skills/execute-plan/references/subagent-prompts.md, skills/write-plan/references/plan-template.md)
  - fixed: fix pass; consider: a last fix task's tick note had no suite field (skills/execute-plan/references/subagent-prompts.md)
  - fixed: fix pass; consider: a second change named without backticks was silent (cli/keel)
  - fixed: fix pass; consider: a stale word count of the rubric (skills/review-code/references/rubric-pass.md)
  - fixed: extra fix pass, 8408037; should fix: an empty `- follow-up:` line at the end of a plan is not reported, so an item written under it with no readable state is not counted; ranked blocking by the re-review (cli/keel)
  - fixed: extra fix pass, 8408037; should fix: a heading that only begins with Delivery, as `### Delivery guarantees`, is refused while the plan has no Delivery section yet (cli/keel)
  - fixed: extra fix pass, 8408037; should fix: bullets under a line of text after `- follow-up: none` are reported as items, which refuses a correct plan (cli/keel)
  - fixed: extra fix pass, 8408037; consider: the code-span reader serves one rare shape and could go (cli/keel)
  - fixed: extra fix pass, 8408037; consider: the quote and bracket exclusions in the unread-line check have no case (cli/keel)
  - fixed: extra fix pass, 8408037; consider: one sentence says a red's fix task gets a checkpoint review where the bullets below it say it does not, and one line of the install document runs well past 100 columns (skills/execute-plan/references/subagent-prompts.md, docs/03-install-and-distribution.md)
  - fixed: last two leftovers, the commit after bf53c07; should fix: `fixed: should fix: a` and `deferred: should fix: a` pass as if the rank were the reason, so a should fix can read as deferred with none; older than this fix pass (cli/keel)
  - fixed: last two leftovers, the commit after bf53c07; consider: the changelog entry omits the empty-list problem and that the heading problem appears only at `next: none` (CHANGELOG.md)
  - declined: found at the last re-review, which allows no further fix pass; consider: a code span wrapped so that its next line starts with a state and a rank is reported, and rewrapping clears it (cli/keel)
  - declined: found at the last re-review, which allows no further fix pass; consider: a finished plan with `### Delivery guarantees` and no `## Delivery` section is refused until it has one (cli/keel)
  - fixed: the commit after 01c6073; should fix: `keel plan cites` opened a cited path to see whether it exists, so a tracked link to a device or a FIFO hung it (security, low) (cli/keel)
  - fixed: the commit after 01c6073; consider: a plan file with `=` in its name was read as an awk assignment, so `plan cites` could print `cites: none` (cli/keel)
  - declined: found at the last re-review, which allows no further fix pass; consider: a rank in another case, or after a bare `;`, straight after a state still reads as the reason (cli/keel)
