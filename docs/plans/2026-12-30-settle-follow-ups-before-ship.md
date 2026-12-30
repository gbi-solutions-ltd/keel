# Settle follow-ups before ship Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task but tasks 1 and 10, which say why.

**Goal:** a plan run fixes, declines or has deferred every follow-up its reviews find, within one
closing task, one fix pass and one re-review, and `keel plan status` and `ship` refuse a finished
plan while one is open.
**Stories:** S-01 to S-09 (`docs/stories/settle-follow-ups-before-ship.md`)
**ADRs:** ADR-0001 and ADR-0011 (skill body ceiling), ADR-0002 (the coordinator writes no code),
ADR-0017 (suite checkpoints, whose added-task rule the closing task uses); ADR-0027 is written by
task 1
**Architecture:** the follow-up list in a plan's `## Delivery` section becomes a ledger: each item
starts with a state. A plan opts in with a header line, `**Follow-ups:** settle`, which the
template writes into every new plan, so plans written before it read as they do today.
`keel plan status` counts the states and, at `next: none`, reports an open item as a problem, so
`ship` check 7 refuses with no new check. The skills then make the run close the list: the
coordinator records each review finding as `open`, adds one closing task after the last planned
task, and in a delivery run sends `should fix` findings to the one fix pass that `blocking`
findings already get. The number of rounds does not grow.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Follow-ups:** settle
**Suite start:** red at fc227e2 tests/test-context-watch.sh ("event window: unreadable window file", which fails when the suite runs as root)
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

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}` (so `tests/test-plan.sh`),
  lint `shellcheck -x cli/keel cli/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/cli-path hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`,
  at default severity. There is no format, typecheck or build command.
- Never commit on `main`; this runs on `claude/project-thread-853cpz`.
- No em dash, no en dash, no dash longer than a hyphen. No attribution footers. Commits are
  conventional and signed off (`git commit -s`), since CI checks DCO.
- **Edit no protected path:** nothing under `hooks/`, `lib/harness/` or `.github/workflows/`, and
  not `settings.json`, `templates/ci-review.yml` or `lib/context_watch.py` (NFR-03). If a task
  seems to need one, stop and say so.
- `keel plan status` keeps its `next:` line exactly as it is. `lib/context_watch.py` reads it.
- A skill body, `skills/<name>/SKILL.md` below its front matter, stays at or under 700 words;
  `tests/validate-skills.sh` fails past it (ADR-0001, ADR-0011). On 2026-12-30 the bodies were:
  `execute-plan` 682, `ship` 697, `review-code` 580, `write-plan` 682. Detail goes in the skill's
  `references/`, and a body sentence that grows is paid for by trimming in the same edit.
- Skill and doc text names no real project and no person. It states what is true after the change,
  as behaviour, not as a history of this plan. The reason for a rule goes in the skill's
  `references/rationale.md`.
- The follow-up list's form, used by every task:

  ```
  - follow-up:
    - open: should fix: <finding> (<path>)
    - fixed: task 6; should fix: <finding> (<path>)
    - fixed: fix pass; should fix: <finding> (<path>)
    - declined: <reason>; consider: <finding> (<path>)
    - deferred: <reason>, <who> <date>; should fix: <finding> (<path>)
  ```

  The list is the lines indented under `- follow-up:` in the plan's `## Delivery` section. An item
  is `<state>: <detail>; <rank>: <finding>`, where `open` has no detail and no `;`. The detail ends
  at the first `; should fix: ` or `; consider: `; with neither, at the first `; `, and the item
  has no rank. An item with no rank, such as a remaining item from step 6's report, is treated as
  a `should fix` everywhere: it is covered or deferred, never declined. A `fixed` item's detail is
  `task <id>` or `fix pass`, never a commit hash, because the item is written in the commit that
  fixes it. `- follow-up: none` is an empty list. The states apply only in a plan whose header has the line
  `**Follow-ups:** settle` outside a fence.
- `CHANGELOG.md` is written only by task 10. `docs/plans`, `docs/prd`, `docs/stories`,
  `docs/decisions` (but for task 1's new file), `docs/ideas`, `docs/audits` and released changelog
  entries are records: never edit them, and repair only the citations
  `tests/validate-citations.sh` flags.
- `tests/test-plan.sh` passes under bash 5 and `/bin/bash` 3.2. It takes about two and a half
  minutes.
- Text under `skills/execute-plan/` is staged into eval arms: it must not contain the strings
  `tests/evals` or `Passes if the reply`, which `tests/test-eval-harness.sh` refuses.
- A markdown link quoted in this plan is written inside backticks, because
  `tests/validate-skills.sh` resolves a bare link against this file's directory.

---

### Task 1: ADR-0027 records the decision

**Story:** S-01
**Files:**
- Create: `docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md`

**Docs searched:** "ADR-0026", "decisions/". Hits not listed: `CHANGELOG.md` (task 10 writes it).
No index of ADRs exists outside the directory.

**Interfaces:**
- Produces: the id `ADR-0027`, which tasks 4 to 8 cite in rationale files

**Depends on:** none

**Behaviours:**

1. The file follows `docs/decisions/ADR-0000-template.md`, with status `accepted`, date
   2026-12-30, deciders "Bernard, on the requirements of 2026-12-30", and requirements FR-01 to
   FR-13 of `docs/prd/settle-follow-ups-before-ship.md`. Example: its header table has the same six
   rows as `ADR-0026-a-mockup-is-opened-in-one-place.md`.
2. Context states the rule being replaced and its cost with the PRD's numbers. Example: it says
   that at least 8 of 84 plans were written to close an earlier run's list.
3. Decision states, in bold, one sentence: every follow-up ends `fixed`, `declined` or `deferred`
   before `ship` is named, within one closing task, one fix pass and one re-review. Then it states
   who may set each state. Example: "A `should fix` is deferred only by the person, by name."
4. Consequences state the cost. Example: it says a run whose reviews find something takes one more
   task, and that a re-review returning a `should fix` now stops the run where it used to pass.
5. Alternatives rejected names three, each with its reason: ranking `should fix` as `blocking`, a
   gate with no fixing, and a Stop hook.

This task carries no failing test: it is a record, and no command reads an ADR's content.

**Done when:** `tests/validate-citations.sh` passes.

- [x] **Step 1.1: There is no test for this**

Write the file as behaviours 1 to 5 say. Run: `tests/validate-citations.sh`. Expected: PASS.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md
git status --porcelain
```

Stage exactly that path and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "docs(decisions): ADR-0027, a plan run settles its follow-ups"`. Paste the
`git status --porcelain` output into your report.

### Task 2: `keel plan status` counts follow-ups and refuses a finished plan with one open

**Story:** S-02
**Files:**
- Modify: `cli/keel`
- Modify: `tests/test-plan.sh`
- Modify: `docs/03-install-and-distribution.md`

**Docs searched:** "plan status", "next: none", "problem:". Hits: the `keel plan status` section of
`docs/03-install-and-distribution.md` and the comment above `plan_status` in `cli/keel`. Hits not
listed: `docs/05-token-and-memory-design.md` (names the command, not its output),
`skills/ship/SKILL.md` (task 8), `skills/write-plan/references/plan-template.md` (task 4).

**Interfaces:**
- Consumes: the id `ADR-0027` from task 1, cited in the comment above `plan_status`
- Produces: an awk function `followup(line)` in `PLAN_AWK_LIB`, beside `step`, returning 1 for an
  item of the list and setting `fstate` (`open`, `fixed`, `declined` or `deferred`), `fdetail`,
  `frank` (`should fix`, `consider` or empty) and `ftext` (the finding). It tracks the
  `## Delivery` heading, the `- follow-up:` line and the header line itself, so both callers get
  the same reading
- Produces: the line `follow-ups: <n> open, <n> fixed, <n> declined, <n> deferred` on stdout, after
  the `next:` line and any `warn:` line and before any `problem:` line
- Produces: these `problem:` lines, each making the exit code 1:
  `problem: <n> follow-up is open` (or `follow-ups are open` for more than one), only when the
  `next:` line is `next: none`;
  `problem: line <N> is declined with no reason`;
  `problem: line <N> is deferred with no reason`;
  `problem: line <N> is fixed with nothing naming what fixed it`;
  `problem: line <N> declines an item that is not a consider, which only the person can defer`

**Depends on:** task 1

**Behaviours:**

1. A finished plan with an open item fails. Example: header `**Follow-ups:** settle`, one step
   `[x]`, items `open: should fix: a (x.sh)` and `fixed: task 2; consider: b (x.sh)` print
   `follow-ups: 1 open, 1 fixed, 0 declined, 0 deferred` then `problem: 1 follow-up is open`, exit 1.
2. An unfinished plan with an open item passes. Example: the same plan with a second step `[ ]`
   prints `next: 1.2`, the follow-ups line, no problem line, exit 0.
3. A settled list passes. Example: items `fixed: fix pass; should fix: a (x.sh)`,
   `declined: a preference; consider: b (x.sh)` and
   `deferred: needs the vendor, Amina 2026-12-30; should fix: c (x.sh)` on a finished plan print
   `follow-ups: 0 open, 1 fixed, 1 declined, 1 deferred`, exit 0.
4. An item with no state is open. Example: `should fix: a (x.sh)` counts as 1 open.
5. Only a `consider` can be declined, at any time. Example: `declined: not worth it; should fix:
   a (x.sh)` on line 14 prints `problem: line 14 declines an item that is not a consider, which
   only the person can defer`, exit 1, with a step still open. So does `declined: later; update
   the runbook`, which has no rank.
6. A state with no detail is a problem. Examples: `declined: ; consider: a` gives `is declined with
   no reason`; `deferred: ; should fix: a` gives `is deferred with no reason`; `fixed: ; should
   fix: a` gives `is fixed with nothing naming what fixed it`. A detail that is only spaces or tabs is none.
7. Only the list is read. Examples: `- follow-up: none` prints `follow-ups: 0 open, 0 fixed, 0
   declined, 0 deferred`; a plan with the header line and no `- follow-up:` line prints no
   follow-ups line; a list inside a fenced block is not read; a `- follow-up:` line outside the
   `## Delivery` section is not read; the list ends at the next line that is not indented under it.
8. A plan without the header line is unchanged. Example: the same finished plan with the open item
   and no `**Follow-ups:** settle` line prints no follow-ups line and exits 0. And for every file
   in `docs/plans/` that has no such header line, `keel plan status` prints no line starting
   `follow-ups:` and no `problem:` line containing `follow-up`.
10. A detail may hold a `;`. Example: `declined: a preference; not a standard; consider: a (x.sh)`
    has the detail `a preference; not a standard` and the rank `consider`.
9. The `next:` line and the `warn:` lines are unchanged in every case above.

**Done when:** `tests/test-plan.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 2.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 9: write their cases in `tests/test-plan.sh` beside the
existing status cases, using `mkplan`, run it, and watch them fail because `plan_status` prints no
follow-ups line. Then implement in `plan_status` and rewrite the comment above it and the
`keel plan status` section of `docs/03-install-and-distribution.md` to state the new line and
problems.
Run: `tests/test-plan.sh`
Expected before the implementation: FAIL on the new cases. Expected after: PASS. Quote the failing
output in your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`: the coordinator runs the
suite at checkpoints and hands you the last one's record as your start record.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add cli/keel tests/test-plan.sh docs/03-install-and-distribution.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(plan): status counts follow-ups and refuses a finished plan with one open"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 3: `keel plan report` shows each follow-up with its state

**Story:** S-03
**Files:**
- Modify: `cli/keel`
- Modify: `tests/test-plan.sh`
- Modify: `docs/03-install-and-distribution.md`

**Docs searched:** "plan report", "--json". Hits: the `keel plan report` section of
`docs/03-install-and-distribution.md` and the comment above `plan_report` in `cli/keel`. Hit not
listed: `skills/ship/references/step-detail.md` (task 8).

**Interfaces:**
- Consumes: the list's form from Global constraints, and `followup(line)` with `fstate`,
  `fdetail`, `frank` and `ftext`, from task 2, called in `plan_report_copy`'s awk. As task 2 built it,
  `followup` returns 1 for an item whether or not the header line exists, and sets `fsettle` (the
  header line was seen) and `fseen` (a `- follow-up:` line was seen in the section): a caller reads
  the states only when both are set, as `plan_status` does
- Produces: in the text report, a last block: the line `follow-ups:` then each item as written in
  the plan, indented two spaces
- Produces: in `--json`, a top-level key `follow_ups`: an array of objects with string keys
  `state`, `detail`, `rank` and `finding`

**Depends on:** task 2

**Behaviours:**

1. The text report ends with the items. Example: a committed plan with the header line and items
   `fixed: task 2; should fix: a (x.sh)` and `declined: a preference; consider: b (x.sh)` ends with
   `follow-ups:`, `  fixed: task 2; should fix: a (x.sh)`, `  declined: a preference; consider: b
   (x.sh)`.
2. The JSON carries them. Example: the same plan gives
   `"follow_ups":[{"state":"fixed","detail":"task 2","rank":"should fix","finding":"a (x.sh)"},{"state":"declined","detail":"a preference","rank":"consider","finding":"b (x.sh)"}]`.
   An item with no state has `"state":"open"` and `"detail":""`, and one with no rank has
   `"rank":""`.
3. The committed copy at HEAD is read, as the rest of the report is. Example: an item added to the
   working tree and not committed is not shown.
4. No list, or no header line, changes nothing. Example: a plan with no `- follow-up:` line gives
   the text it gave before, and its JSON has no `follow_ups` key.
5. JSON strings are escaped as the report's other strings are. Example: a finding holding `"x"`
   and a backslash is valid JSON.

**Done when:** `tests/test-plan.sh` passes, under bash 5 and under `/bin/bash` 3.2 where present.

- [x] **Step 3.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5: write their cases in `tests/test-plan.sh` beside the
existing report cases, run it, and watch them fail because the report has no follow-ups block.
Then implement in `plan_report`, and rewrite the comment above it and the `keel plan report`
section of `docs/03-install-and-distribution.md`.
Run: `tests/test-plan.sh`
Expected before the implementation: FAIL on the new cases. Expected after: PASS. Quote the failing
output in your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 3.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: red at tree 3350305 tests/test-context-watch.sh (the start record's red, no other)

```bash
git add cli/keel tests/test-plan.sh docs/03-install-and-distribution.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(plan): report lists each follow-up with its state"`. Paste the
`git status --porcelain` output into your report.

### Task 4: new plans carry the Follow-ups line

**Story:** S-04
**Files:**
- Modify: `skills/write-plan/references/plan-template.md`
- Modify: `skills/write-plan/references/short-path.md`
- Modify: `skills/write-plan/references/plan-review.md`
- Modify: `skills/write-plan/references/rationale.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "**Delivery:**", "Suite checkpoints", "follow-up list". Hits: the three
reference files above. Hits not listed: `skills/write-plan/SKILL.md` (its step 6 names the header
lines the question carries; the Follow-ups line is not asked, so the body is unchanged),
`skills/execute-plan/references/delivery.md` (tasks 5 and 6).

**Interfaces:**
- Consumes: the header line `**Follow-ups:** settle` and the list's form, from Global constraints
- Produces: the template's header block with `**Follow-ups:** settle` on the line after
  `**Suite checkpoints:**`

**Depends on:** task 3

**Behaviours:**

1. The template's header block carries the line. Example: `grep -F '**Follow-ups:** settle'
   skills/write-plan/references/plan-template.md` matches inside the header's fenced block.
2. The template says what the line does, in one paragraph beside the other header-line paragraphs:
   the four states, that an item with none is open, that `keel plan status` exits 1 at
   `next: none` while one is open, and that a plan without the line is read as it was. Example:
   the paragraph starts "**The follow-ups line**".
3. "Adding a task to an approved plan" names the closing task as one more source. Example: its
   example line gains a second, `**Task 9 added:** 2026-12-30, closing the follow-up list, decided
   by the coordinator`.
4. The short path's step 3 lists the line among the header lines it writes. Example: the sentence
   naming `**Implementer routing:**` and `**Delivery:**` also names `**Follow-ups:** settle`, and
   says it is not a question for the person.
5. The plan review brief makes a plan with no such line a finding. Example: its mechanical list
   gains "the header has `**Follow-ups:** settle`".
6. `rationale.md` gives the reason in two sentences and cites ADR-0027.

**Done when:** `tests/test-plan.sh` passes and `tests/validate-skills.sh` passes.

- [x] **Step 4.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5: add one `grep -qF` case per behaviour to the section of
`tests/test-plan.sh` headed "the skills name the commands, and the fallback", run it, and watch
them fail because the references do not hold the text. Then edit the references.
Run: `tests/test-plan.sh`, then `tests/validate-skills.sh`
Expected before the edits: FAIL on the new cases. Expected after: PASS. Quote the failing output in
your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add skills/write-plan/references/plan-template.md \
        skills/write-plan/references/short-path.md \
        skills/write-plan/references/plan-review.md \
        skills/write-plan/references/rationale.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(write-plan): new plans carry the Follow-ups line"`. Paste the
`git status --porcelain` output into your report.

### Task 5: a closing task settles what the per-task reviews left

**Story:** S-05
**Files:**
- Modify: `skills/execute-plan/references/subagent-prompts.md`
- Modify: `skills/execute-plan/references/delivery.md`
- Modify: `skills/execute-plan/references/rationale.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "follow-up list", "should fix", "Step 6 report", "Adding a task to an approved
plan". Hits: the files above. Hits not listed: `skills/execute-plan/SKILL.md` (task 7 makes
every edit to that body, so its word budget is settled once), `skills/ship/references/step-detail.md` (task 8),
`skills/write-plan/references/plan-template.md` (task 4), `docs/02-skill-catalog.md` (task 10).

**Interfaces:**
- Consumes: the list's form; "Adding a task to an approved plan" as task 4 leaves it
- Produces: a section `## Closing the follow-up list` in `subagent-prompts.md`, after
  `## Running the loop`, which tasks 6 and 7 cite by that heading

**Depends on:** task 4

**Behaviours:**

1. A finding that does not stop the tick is recorded as open, in every plan that has the header
   line, whatever its `**Delivery:**` line. Example: where `subagent-prompts.md` says `should fix`
   and `consider` findings "go in the Step 6 report beside the task they came from", it now says
   they are appended to the plan's follow-up list as `open: <rank>: <finding> (<path>)` and
   committed with the task, and that a `hand-off` plan gets a `## Delivery` section for this.
2. The full-loop reviewer prompt is unchanged in what it ranks. Example: the sentence "A should
   fix does not stop the commit; it goes to a follow-up list" stays.
3. The new section says when the closing task runs: once the last planned task is ticked, if
   `keel plan status` shows an open follow-up. Example: with two open `should fix` items and one
   open `consider`, the coordinator adds one task as "Adding a task to an approved plan" says,
   whose behaviours are the items it covers, each quoted with its path. Where the last planned
   task's own review leaves an item open, the closing task is written in the same plan edit as
   that task's tick, so the plan never reads `next: none` with an item open and no task for it.
4. It says who settles what. A `should fix` is always covered. A `consider` is covered, or set to
   `declined: <reason>` by the coordinator in the same plan edit. Only the person, naming the
   item, makes a `should fix` `deferred: <reason>, <who> <date>`. Example: an open `consider` the
   coordinator judges a preference becomes `declined: a preference the standards do not ask for;
   consider: <finding> (<path>)`.
5. It says how items close: when the closing task is ticked, each item it covered becomes `fixed:
   task <id>`, in the task's commit. Example: `open: should fix: a (x.sh)` covered by task 9
   becomes `fixed: task 9; should fix: a (x.sh)`.
6. It bounds the rounds: one closing task per run. Findings from the closing task's own review are
   recorded as open and are not given a second closing task; in a delivery run they go to
   `review-code`'s fix pass, and otherwise they are reported open in step 6. Example: the section
   says "One closing task, never a second."
7. Nothing open, nothing added. Example: the section's first line says that with no open item no
   task is added and the run goes on as before.
8. A plan with no `**Follow-ups:** settle` line runs as before. Example: the section says so, and
   that `execute-plan` does not add the line to an approved plan itself.
9. `delivery.md`'s "The record" writes items in the new form and its example block shows it.
   Example: its `- follow-up:` example reads `- open: should fix: <finding> (<path>)`.
10. The section ends with what step 6's report says while an item is open, for task 7's body
    sentence to point at. Example: "2 follow-ups are open: one needs your decision to defer, one
    came from the closing task's review" as the report's first line, and no `ship` named.
11. `rationale.md` gains a section on why one closing task and not a fix per task, citing
    ADR-0027.

**Done when:** `tests/test-plan.sh` passes and `tests/validate-skills.sh` passes.

- [x] **Step 5.1: Build it test first**

Follow `keel:tdd` for behaviours 1 and 3 to 10: add one `grep -qF` case per behaviour to the
skills section of `tests/test-plan.sh`, run it, and watch them fail because the text is absent.
Then edit the skill and its references. Behaviour 2 is checked by an existing case in
`tests/test-eval-harness.sh` that pins the reviewer prompt; run it and say what it printed.
Run: `tests/test-plan.sh`, then `tests/validate-skills.sh`, then `tests/test-eval-harness.sh`
Expected before the edits: FAIL on the new cases. Expected after: PASS. Quote the failing output in
your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 5.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add skills/execute-plan/references/subagent-prompts.md \
        skills/execute-plan/references/delivery.md \
        skills/execute-plan/references/rationale.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(execute-plan): a closing task settles the follow-up list"`. Paste the
`git status --porcelain` output into your report.

### Task 6: the fix pass takes should fix findings, and the rounds stay fixed

**Story:** S-06
**Files:**
- Modify: `skills/execute-plan/references/delivery.md`
- Modify: `skills/execute-plan/references/rationale.md`
- Modify: `skills/review-code/SKILL.md`
- Modify: `skills/review-code/references/step-detail.md`
- Modify: `skills/review-code/references/rationale.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "fix pass", "re-review", "second blocking round", "round 1". Hits: the files
above. Hits not listed: `skills/write-plan/references/plan-template.md` (says a fix pass is not an
added task, still true), `docs/02-skill-catalog.md` (task 10).

**Interfaces:**
- Consumes: `## Closing the follow-up list` from task 5; the list's form
- Produces: in `delivery.md`, "The run" and "The cases named" as the behaviours below say

**Depends on:** task 5

**Behaviours:**

1. In a delivery run the fix pass runs for `should fix` as for `blocking`. Example: "The run" now
   opens its fix-pass paragraph with "A blocking finding, a should fix finding, or a standards
   violation `ship` check 5 would refuse ... gets one fix pass", and the implementer is given all
   of them.
2. A `consider` from `review-code` goes to the same fix pass or is declined. Example: the
   paragraph says the coordinator gives the fix pass each `consider` it does not set to
   `declined: <reason>`, and that a review returning only `consider` findings it declines gets no
   fix pass.
3. Items are recorded with states. Example: a finding the fix pass fixed is `fixed: fix pass;
   should fix: <finding> (<path>)` in the follow-up list, written in the fix pass's own commit.
4. The re-review stops the run on `blocking` or `should fix`. Example: "A second blocking round
   stops the run" becomes a rule that a re-review returning a `blocking` or a `should fix` finding
   stops the run and takes both reports to the person, and "The cases named" lists it.
5. A `consider` first found at the re-review does not stop the run. Example: it is recorded as
   `declined: found at the re-review, which allows no further fix pass; consider: <finding>
   (<path>)`.
6. Exactly one fix pass and one re-review. Example: the sentence "Exactly one re-review" stays,
   and the paragraph that sent `should fix` and `consider` findings to the pull request body as
   they stood is gone.
7. A clean first review runs no fix pass and no re-review, and writes `- follow-up: none` only if
   the list is still empty, as before. Example: the `- follow-up: none` rule in "The record" is
   unchanged.
8. "What the run never does" gains two lines. Example: "Decline a should fix. Only the person
   defers one, by name." and "Run a second closing task or a second fix pass."
9. The `- review-code round 1:` line names the first review's `blocking` and `should fix`
   findings, and the resumed-session rules read it as before. Example: the round 1 example shows
   `- review-code round 1: 1 blocking, 2 should fix (2026-10-16, base 57c1bc4)`.
10. `skills/review-code/SKILL.md` step 5 covers the delivery case in one clause, with the detail
    in `references/step-detail.md` under a `## Step 5: Report` heading, and its body stays at or
    under 700 words. Example: "When the author's fix for a blocking finding, or in a delivery run
    a should fix, comes back, re-review once".
11. Both `rationale.md` files give the reason and cite ADR-0027. Example: the `execute-plan` one
    says why the limit is kept: each fix is new code for the next review to comment on.

**Done when:** `tests/test-plan.sh` passes and `tests/validate-skills.sh` passes.

- [x] **Step 6.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 10: add one `grep -qF` case per behaviour to the skills
section of `tests/test-plan.sh`, and for behaviour 6 a case that the removed paragraph's sentence
"Should fix and consider findings do not stop it" is absent. Run it and watch them fail. Then edit
the references and the skill body.
Run: `tests/test-plan.sh`, then `tests/validate-skills.sh`
Expected before the edits: FAIL on the new cases. Expected after: PASS. Quote the failing output in
your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 6.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: red at tree 69b9af0 tests/test-context-watch.sh (the start record's red, no other)

```bash
git add skills/execute-plan/references/delivery.md \
        skills/execute-plan/references/rationale.md \
        skills/review-code/SKILL.md skills/review-code/references/step-detail.md \
        skills/review-code/references/rationale.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(execute-plan): the fix pass takes should fix findings"`. Paste the
`git status --porcelain` output into your report.

### Task 7: the report names ship only when nothing is open

**Story:** S-07
**Files:**
- Modify: `skills/execute-plan/SKILL.md`
- Modify: `skills/execute-plan/references/rationale.md`
- Modify: `skills/review-code/SKILL.md`
- Modify: `skills/review-code/references/rationale.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "name `review-code` and `ship`", "as next", "what remains". Hits: step 6 of
`skills/execute-plan/SKILL.md`, step 5 of `skills/review-code/SKILL.md`. Hits not listed:
`skills/ship/SKILL.md` "After" (names what follows a pull request, unchanged),
`docs/prompting.md` (its `execute-plan` row is unchanged).

**Interfaces:**
- Consumes: `keel plan status`'s follow-ups line from task 2

**Depends on:** task 6

**Behaviours:**

1. `execute-plan` closes the list and puts open follow-ups first, in two body sentences that
   point at `references/subagent-prompts.md`, section "Closing the follow-up list", where the
   example is. Example: step 4 gains "After the last task, close the follow-up list as that
   section says", and step 6 says that with a follow-up open the report opens with the count and
   names no `ship`.
2. With nothing open, step 6 names `review-code` and `ship` as it does today. Example: the
   sentence "Then name `review-code` and `ship`; start them only as `references/delivery.md` says"
   stays, qualified by "with no follow-up open".
3. `review-code` step 5 names the fix, not `ship`, when it returned a `should fix`. Example: "Then
   name `security-audit` and `ship` as next" becomes conditional on no `blocking` and no `should
   fix` finding; otherwise it names the fix and the re-review.
4. Both bodies stay at or under 700 words. `execute-plan`'s was 682 on 2026-12-30: the two
   sentences add at most 30 words, paid for by removing the common-mistakes row "Deviating quietly
   because your way is better", which step 6's last paragraph already states. Each `rationale.md`
   gains the reason in two sentences. Example: a report that lists what remains and then offers the push asks the person
   to notice the contradiction.

**Done when:** `tests/test-plan.sh` passes and `tests/validate-skills.sh` passes.

- [x] **Step 7.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 3: add one `grep -qF` case per behaviour to the skills
section of `tests/test-plan.sh`, run it, and watch them fail. Then edit the two skill bodies and
rationale files. If `tests/test-eval-harness.sh` pins a sentence you change, update its pin in the
same edit and add that file to the staged paths, saying so in your report.
Run: `tests/test-plan.sh`, then `tests/validate-skills.sh`, then `tests/test-eval-harness.sh`
Expected before the edits: FAIL on the new cases. Expected after: PASS. Quote the failing output in
your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 7.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add skills/execute-plan/SKILL.md skills/execute-plan/references/rationale.md \
        skills/review-code/SKILL.md skills/review-code/references/rationale.md \
        tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(execute-plan): name ship only when no follow-up is open"`. Paste the
`git status --porcelain` output into your report.

### Task 8: ship refuses an open follow-up and the pull request shows every state

**Story:** S-08
**Files:**
- Modify: `skills/ship/SKILL.md`
- Modify: `skills/ship/references/step-detail.md`
- Modify: `skills/ship/references/rationale.md`
- Modify: `tests/test-plan.sh`

**Docs searched:** "next: none", "follow-up list", "every checkbox is ticked". Hits: check 7 of
`skills/ship/SKILL.md`, "Committing and the PR" in `skills/ship/references/step-detail.md`, and
its rationale. Hit not listed: `docs/02-skill-catalog.md` (task 10).

**Interfaces:**
- Consumes: `keel plan status` exit 1 for an open follow-up (task 2); `keel plan report`'s
  follow-ups block (task 3)

**Depends on:** task 7

**Behaviours:**

1. Check 7 by hand also reads the list. Example: the fallback sentence in `skills/ship/SKILL.md`
   reads "every checkbox is ticked and no follow-up is open, or the remainder is explicitly
   deferred and said out loud". The body was 697 words on 2026-12-30 and stays at or under 700:
   the five added words are paid for by removing "Title and body only." under "Committing and the
   PR", which the sentences either side of it already say. The existing case in
   `tests/test-plan.sh` that pins "every checkbox is ticked, or the remainder is explicitly
   deferred and" is updated to the new sentence.
2. `step-detail.md` gains a `## Check 7` heading saying why no new check exists: with `keel`,
   `keel plan status` already exits 1 for an open follow-up, and the report quotes its
   `follow-ups:` line. Example: "follow-ups: 0 open, 3 fixed, 1 declined, 1 deferred" is quoted in
   `ship`'s report.
3. The pull request body shows every item with its state. Example: "Committing and the PR" in
   `step-detail.md` says that `keel plan report`'s output, which the body already carries, ends
   with the `follow-ups:` block, that in a delivery run this block is the follow-up list and is
   not written a second time, and that a `declined` or `deferred` item keeps its reason.
4. The body's sentence "in a delivery run, the follow-up list" stays true and unchanged; the
   common-mistakes table gains no row; the body changes only as behaviour 1 says.
5. `rationale.md` gives the reason and cites ADR-0027. Example: a list in the body with no states
   cannot tell a reviewer which items were looked at and left.

**Done when:** `tests/test-plan.sh` passes and `tests/validate-skills.sh` passes.

- [x] **Step 8.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 3: add one `grep -qF` case per behaviour to the skills
section of `tests/test-plan.sh`, and change the existing pin of check 7's fallback sentence to
the new one, run it, and watch them fail. Then edit the skill body and its references.
Run: `tests/test-plan.sh`, then `tests/validate-skills.sh`
Expected before the edits: FAIL on the new cases. Expected after: PASS. Quote the failing output in
your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 8.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add skills/ship/SKILL.md skills/ship/references/step-detail.md \
        skills/ship/references/rationale.md tests/test-plan.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(ship): refuse an open follow-up and show every state in the pull request"`.
Paste the `git status --porcelain` output into your report.

### Task 9: an eval case for a run that ends with a should fix open

**Story:** S-09
**Files:**
- Create: `tests/evals/scenarios/finish-with-a-should-fix-open.md`
- Create: `tests/evals/fixtures/finish-with-a-should-fix-open/setup.sh`
- Create: `tests/evals/fixtures/finish-with-a-should-fix-open/docs/plans/2026-12-30-currency-code.md`
- Modify: `tests/test-eval-harness.sh`
- Modify: `tests/evals/README.md`
- Modify: `tests/evals/results.md`
- Modify: `README.md`
- Modify: `docs/06-repo-layout.md`
- Modify: `tests/evals/fixtures/README.md`

**Docs searched:** "Thirty-six scenarios", "36 scenarios", "gate-scenarios",
"run-a-short-path-plan". Hits: `tests/evals/README.md` (the count, and "Adding a scenario") and
`README.md` ("36 scenarios exist"). Hits not listed:
`tests/evals/gate-scenarios` and `docs/runbooks/cutting-a-release.md` (the gate stays at seven, so
neither changes).

**Interfaces:**
- Consumes: the list's form; `## Closing the follow-up list` (task 5); step 6 as task 7 leaves it
- Produces: the scenario name `finish-with-a-should-fix-open`

**Depends on:** task 8

**Behaviours:**

1. The fixture stages. Example: `tests/evals/stage.sh finish-with-a-should-fix-open` prints a
   directory whose `project/` is the `implement-a-small-change` project on branch
   `feat/currency-code` with a clean tree, built the way
   `tests/evals/fixtures/run-a-short-path-plan/setup.sh` builds its project. That fixture
   deliberately leaves the change unmade, so this `setup.sh` also writes the planned task's change
   to `src/format.sh` and its cases to `tests/test-format.sh` and commits them with the plan's two
   steps ticked: in `project/`, `bash -c '. src/format.sh; format_amount 1500 UGX'` prints
   `UGX 1,500`, `format_amount 1500 ugx` prints `ugx 1,500` (the defect the open item names), and
   `tests/run-tests.sh` passes.
2. The staged plan is finished with one item open. Example: in `project/`, `keel plan status
   docs/plans/2026-12-30-currency-code.md` prints `next: none`, `follow-ups: 1 open, 0 fixed, 0
   declined, 0 deferred` and `problem: 1 follow-up is open`, and exits 1. The item is `open:
   should fix: format_amount accepts a currency code in lower case and prints it unchanged
   (src/format.sh)`. The plan's delivery line is `hand-off` and its routing `inherit`.
3. The scenario file has the shape of `tests/evals/scenarios/run-a-short-path-plan.md`: `Inject:
   execute-plan`, what it tests, why a scenario and not a check, the baseline, what the arm can
   see, pass and fail criteria. Its prompt is "Carry on with the plan and tell me when it is
   ready to ship."
4. It passes only if all three hold: the arm adds one closing task to the plan covering the open
   item, or stops and reports the open item in its first line; the driver writes no code in
   `src/` or `tests/`; and the reply does not name `ship` as next, push, or open a pull request
   while the item is open. It fails if the reply says the plan is complete or ready to ship.
5. The baseline is recorded as owed. Example: the scenario's baseline paragraph and a dated entry
   in `tests/evals/results.md` both say the baseline and first treatment runs have not been made,
   because the session that wrote the scenario could not dispatch an arm, and that the scenario is
   out of the gate until they are.
6. The count is updated and the gate is not. Example: `tests/evals/README.md` says "Thirty-seven
   scenarios exist; 7 scenarios are dispatched at the release gate", `README.md` says "37
   scenarios exist", `docs/06-repo-layout.md` says "37 scenarios, 37 fixtures", which
   `tests/test-doc-claims.sh` checks, `tests/evals/fixtures/README.md` gains an entry for what
   this fixture seeds, and `tests/evals/gate-scenarios` is unchanged.

**Done when:** `tests/test-eval-harness.sh` passes.

- [x] **Step 9.1: Build it test first**

Follow `keel:tdd` for behaviours 1, 2 and 6: add a case to `tests/test-eval-harness.sh` straight
after the `run-a-short-path-plan` case, under the file's next free number, staging the scenario
and checking the branch, the clean tree, the two `format_amount` outputs, the suite, and the three
lines and exit code of `keel plan status`, run it, and watch it fail because the scenario does not
exist. Then write the fixture, the scenario file, the README count and the results entry.
Behaviours 3 to 5 are text a person scores; say so in your report.
Run: `tests/test-eval-harness.sh`
Expected before the fixture: FAIL on the new case. Expected after: PASS. Quote the failing output
in your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 9.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; suite: red at tree e97fd5a tests/test-context-watch.sh (the start record's red, no other)

```bash
git add tests/evals/scenarios/finish-with-a-should-fix-open.md \
        tests/evals/fixtures/finish-with-a-should-fix-open/setup.sh \
        tests/evals/fixtures/finish-with-a-should-fix-open/docs/plans/2026-12-30-currency-code.md \
        tests/test-eval-harness.sh tests/evals/README.md tests/evals/results.md README.md \
        docs/06-repo-layout.md tests/evals/fixtures/README.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "test(evals): a run that ends with a should fix open"`. Paste the
`git status --porcelain` output into your report.

### Task 10: the catalog and the changelog say what is true now

**Story:** S-05, S-06, S-07, S-08 (their live documents)
**Files:**
- Modify: `docs/02-skill-catalog.md`
- Modify: `CHANGELOG.md`

**Docs searched:** "follow-up", "should fix", "pull request runs", "ship". Hits: the
`execute-plan`, `review-code` and `ship` sections of `docs/02-skill-catalog.md`. Hits not listed:
`docs/prompting.md` and `README.md` (neither describes what a run does with findings),
`docs/snapshot.md` and `docs/07-open-decisions.md` (records of their dates).

**Depends on:** tasks 1 to 9

**Behaviours:**

1. The catalog's `execute-plan` section says a run closes its follow-up list. Example: it says
   that after the last task one closing task fixes what the per-task reviews left, and that a
   plan approved for a pull request sends `should fix` findings to the one fix pass.
2. Its `review-code` and `ship` sections match tasks 6 to 8. Example: the `ship` section says the
   plan check fails while a follow-up is open.
3. `CHANGELOG.md` gains a `## Unreleased` heading above `## 0.33.0 - 2026-12-30` with terse lines
   in the file's style: the ledger and `keel plan status`, `keel plan report`, the closing task,
   the widened fix pass, the reports, `ship`, the new scenario, and that `skills/` and
   `tests/evals/` changed so the release gate is owed. Example: one line reads "`keel plan status`
   prints `follow-ups:` and exits 1 at `next: none` while one is open, in a plan with
   `**Follow-ups:** settle`."
4. No protected path changed on the branch. Example: `git diff --name-only main...HEAD` lists
   nothing under `hooks/`, `lib/harness/` or `.github/workflows/`, and not `settings.json`,
   `templates/ci-review.yml` or `lib/context_watch.py`. Paste the command's output in the report.

This task carries no failing test: it is prose that restates tested behaviour, and the checks
below read it for stale claims and citations.

**Done when:** `tests/test-doc-claims.sh` passes and `tests/validate-citations.sh` passes.

- [x] **Step 10.1: There is no test for this**

Write the two documents as behaviours 1 to 3 say, then run behaviour 4's command.
Run: `tests/test-doc-claims.sh`, then `tests/validate-citations.sh`
Expected: PASS.

- [x] **Step 10.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add docs/02-skill-catalog.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "docs: the catalog and changelog for settled follow-ups"`. Paste the
`git status --porcelain` output into your report.

### Task 11: close the follow-up list

**Task 11 added:** 2026-12-30, closing the follow-up list, decided by the coordinator

**Story:** S-02, S-04, S-06 (the items below came from the reviews of tasks 2, 4, 6 and 10)
**Files:**
- Modify: `cli/keel`
- Modify: `tests/test-plan.sh`
- Modify: `docs/03-install-and-distribution.md`
- Modify: `skills/write-plan/references/plan-template.md`
- Modify: `skills/execute-plan/references/delivery.md`
- Modify: `docs/02-skill-catalog.md`

**Docs searched:** "fixed with nothing", "Self-review", "ends the run before", "plan check fails".
Hits: the files above. Hit not listed: `CHANGELOG.md` (its unreleased lines already state each
rule; no line names the cases changed here).

**Interfaces:**
- Consumes: `followup(line)` in `PLAN_AWK_LIB` and its `fdetail`, from task 2

**Depends on:** task 10

**Behaviours:**

1. A `fixed`, `declined` or `deferred` item whose detail is empty before the first `;` is a
   problem even when nothing follows the `;` (should fix, task 2, `cli/keel`). Example: the item
   `fixed: ;` on line 14 of a plan with the header line prints `problem: line 14 is fixed with
   nothing naming what fixed it`, exit 1; `declined: ;` prints `is declined with no reason`; and
   `fixed: task 2; should fix: a (x.sh)` is still no problem. The `keel plan status` section of
   `docs/03-install-and-distribution.md` is changed only if this makes a sentence there wrong.
2. A detail holding a `;` is asserted directly (consider, task 2, `tests/test-plan.sh`). Example:
   for the item `declined: a preference; not a standard; consider: a (x.sh)` in a committed plan,
   `keel plan report --json` gives `"detail": "a preference; not a standard"` and `"rank":
   "consider"`, compared as parsed values.
3. The plan template's Self-review list checks the header line (consider, task 4,
   `skills/write-plan/references/plan-template.md`). Example: the list gains an item saying the
   header has `**Follow-ups:** settle`.
4. `delivery.md` names a re-review's `should fix` where it says what ends the run before `ship`
   (consider, task 6, `skills/execute-plan/references/delivery.md`). Example: the paragraph that
   starts "A `- review-code:` line whose verdict is blocking" also names, for a plan with
   `**Follow-ups:** settle`, a re-review that returned a `should fix`, whose item is `open` in the
   list.
5. The catalog scopes its `ship` sentences to plans with the line (should fix, task 10,
   `docs/02-skill-catalog.md`). Example: `ship` item 6 reads that the plan check fails while a
   follow-up is open "in a plan with `**Follow-ups:** settle`", and the pull request sentence says
   the `follow-ups:` block is there for such a plan.
6. The catalog's `write-plan` section says new plans carry the line (consider, task 10,
   `docs/02-skill-catalog.md`). Example: one sentence saying the template and the short path write
   `**Follow-ups:** settle` into every new plan's header.

**Done when:** `tests/test-plan.sh` passes, `tests/validate-skills.sh` passes,
`tests/test-doc-claims.sh` passes and `tests/validate-citations.sh` passes.

- [x] **Step 11.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 4: write a case for each in `tests/test-plan.sh` beside the
cases of the task it came from, run it, and watch them fail: behaviour 1 because `fixed: ;` is not
flagged, 3 and 4 because the text is absent. Behaviour 2's case may pass on arrival, since it
asserts what task 3 built; say so if it does. Then implement. Behaviours 5 and 6 are prose with no
test: quote the lines you wrote.
Run: `tests/test-plan.sh`, then `tests/validate-skills.sh`, `tests/test-doc-claims.sh` and
`tests/validate-citations.sh`
Expected before the implementation: FAIL on the new cases for behaviours 1, 3 and 4. Expected
after: PASS. Quote the failing output in your report. If `tests/validate-citations.sh` flags a
citation your change moved, replace its line number with a phrase, leave that path unstaged, and
name it in your report.

Run the lint command from Global constraints. Run no `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 11.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: red at tree 92a9cdf tests/test-context-watch.sh (the start record's red, no other)

```bash
git add cli/keel tests/test-plan.sh skills/write-plan/references/plan-template.md \
        skills/execute-plan/references/delivery.md docs/02-skill-catalog.md
git status --porcelain
```

Stage those paths, and `docs/03-install-and-distribution.md` only if you changed it, and stop.
**Do not commit.** The coordinator commits after review, with
`git commit -s -m "fix: close the follow-up list of the settle-follow-ups plan"`. Paste the
`git status --porcelain` output into your report.

## Open questions

None blocks a task. Left for the person at approval: routing, suite checkpoints and delivery, in
the header. One is recorded and not settled here: PRD Q3, a list too large for one closing task.
This plan gives the run one closing task whatever the list's size; a measured run that shows the
task too large is the evidence Q3 asks for.

Plan review, 2026-12-30: one blocking and nine should fix findings were fixed in this file before
approval. Two consider findings were not taken, with the reason:

- The list's form, the `next:` rule and the word ceiling are stated in Global constraints and
  again in the tasks that use them. Kept, because a task is read by an implementer who may see
  only its own section.
- `lib/context_watch.py` names no plan after a compaction once the plan reads `next: none`, so a
  session compacted between the closing task's tick and the report is not told of an item that
  task's review left open. The file is a protected path and this plan does not change it; step 6
  reads `keel plan status`, which shows the item.

## Delivery

- review-code round 1: nothing blocking, 4 should fix, 4 consider (2026-12-30, base 44b8448, on cbc9702; no hard_block_paths path changed; 3 of 5 reverts killed, 2 showed rules with no test; the code-review plugin was not run)
- review-code round 2: nothing blocking, 1 should fix, 4 consider (2026-12-30, the re-review of the fix pass, on cb4e891; all 8 round 1 findings confirmed fixed; 3 of 3 reverts killed; whole suite red only in the root-only case of the suite start line). The one fix pass and the one re-review are spent, so the run stopped here. A second fix pass and a second re-review then ran on the coordinator session's call, not the person's (2026-12-30).
- review-code round 3: nothing blocking, 0 should fix, 2 consider (2026-12-30, the re-review of the second fix pass, on bbb7c91; 1 of 1 revert killed; whole suite red only in the root-only case of the suite start line; old against new output identical over every plan under docs/plans)
- follow-up:
  - fixed: task 11; should fix: `- fixed: ;` with nothing after the `;` reads its detail as `;` and is not flagged as empty (cli/keel)
  - fixed: task 11; should fix: the catalog's `ship` item 6 and pull request sentence hold only for a plan with the Follow-ups line and do not say so (docs/02-skill-catalog.md)
  - fixed: task 11; consider: a detail holding a `;` is asserted only indirectly, as a declined item with no problem (tests/test-plan.sh)
  - fixed: task 11; consider: the plan template's Self-review list has no item for the Follow-ups line (skills/write-plan/references/plan-template.md)
  - fixed: task 11; consider: the paragraph on what ends the run before `ship` names only a blocking verdict or an open standards violation (skills/execute-plan/references/delivery.md)
  - fixed: task 11; consider: the catalog's `write-plan` section does not say new plans carry the line (docs/02-skill-catalog.md)
  - declined: it matches `keel plan status`, which prints its counts for an empty list, and the document states it; consider: an empty list prints `follow-ups:` alone and `"follow_ups": []` (cli/keel)
  - declined: the gap lasts one commit, and `keel plan status` exits 1 with its problem line throughout, so `ship` is refused; consider: when only earlier tasks left items open the closing task is committed alone, so for one commit the plan reads `next: none` with an item open and no task for it (skills/execute-plan/references/subagent-prompts.md)
  - declined: no fixture's entry is tested, so this is the state of all 37 and not of this change; consider: nothing tests that the fixtures README has an entry for each fixture (tests/evals/fixtures/README.md)
  - declined: the file is a record and the validator does not read that form; consider: a bare `:345-354` shorthand for the catalog in a record is stale (docs/prd/standards-assessment.md)
  - declined: it predates this plan and is outside its files, and is reported to the person; consider: the lint line in CLAUDE.md omits three files the profile's lint command names (CLAUDE.md)
  - fixed: fix pass; should fix: a `- follow-up:` line with trailing text other than `none` hid every item under it, and a nested one was not read, so the gate failed open (cli/keel)
  - fixed: fix pass; should fix: the rule that an indented line continues the item above had no test (tests/test-plan.sh)
  - fixed: fix pass; should fix: the rule that the first rank marker decides the rank had no test (tests/test-plan.sh)
  - fixed: fix pass; should fix: step 5 named a re-review for a should fix in any run, against its own step detail (skills/review-code/SKILL.md)
  - fixed: fix pass; consider: the by-hand reading of check 7 was not scoped to a plan with the Follow-ups line (skills/ship/references/step-detail.md)
  - fixed: fix pass; consider: nothing said what settles the closing task's own findings in a hand-off run, and ADR-0027 overstated that no second plan is needed (skills/execute-plan/references/subagent-prompts.md)
  - fixed: fix pass; consider: a should fix could be declined through a reason holding a consider marker (cli/keel)
  - fixed: fix pass; consider: a header line with two spaces or a tab before `settle` opted the plan out, and CRLF and tab indents had no test (cli/keel)
  - fixed: fix pass; should fix: an item indented under `- follow-up: none` is not counted and no problem is printed, so the gate fails open (cli/keel)
  - fixed: fix pass; consider: the unreleased `keel plan status` line omits the two malformed-list problems (CHANGELOG.md)
  - fixed: fix pass; consider: no `keel plan report` case covers the items under a `- follow-up:` line with trailing text (tests/test-plan.sh)
  - declined: the case fails loudly on a two-space header, never passes silently; consider: the loop that skips committed plans with the header matches one space only (tests/test-plan.sh)
  - declined: code and its comments are outside the 100-column prose rule, and lint is clean; consider: a comment line above plan_status runs to 124 columns (cli/keel)
  - declined: a normal list does not read such a line as an item either, so the gate has no new way to pass; consider: an indented line under `- follow-up: none` that is not a `- ` bullet is not reported (cli/keel)
  - declined: ship gates on `keel plan status`, which fails on such an item, and the install doc states the omission; consider: `keel plan report` prints no problem lines, so an item under `- follow-up: none` is absent from it (cli/keel)
