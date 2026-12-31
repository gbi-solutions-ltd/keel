# Plan template

The structure of `<docs_root>/plans/YYYY-MM-DD-<slug>.md`. Drawn from superpowers'
`writing-plans`, with the verify commands read from `.keel/profile.json` and tasks traced to
story IDs. The task shape, behaviours with examples in place of test code, is keel's own.

## Starting from plan mode

Use Claude Code's plan mode for the read-only exploration and the approval it gives, and treat
its plan as a draft and not as the plan. Harden the draft: give each task its `Files`,
`Behaviours` with examples, `Depends on:` and `Done when:` from the profile, and size the tasks
as "Task granularity" says. Plan mode blocks writes until it is left, so write the file where
`write-plan` step 3 says only after leaving it. Plan mode's approval covers the draft; the
question at step 6 still carries the routing, the suite checkpoints, the delivery and the commits
that ask. A headless or scheduled run writes the plan directly, and nothing else here changes.

## Header

Every plan starts with this. The banner is not decoration: a plan is often opened by an agent
that has loaded nothing else.

```markdown
# <Feature> Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** one sentence.
**Stories:** S-08, S-14
**ADRs:** ADR-0003
**Architecture:** two or three sentences on the approach.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Follow-ups:** settle
**Commits that ask:** none
**Delivery:** hand-off

## Global constraints

Copied verbatim from the stories, ADRs, the standards document, and profile. Every task inherits
these.

- Verify commands: test `./gradlew test`, one test `./gradlew test --tests '{name}'`, lint
  `./gradlew spotlessCheck`
- Never start on `main`
- ADR-0003 requires that a missing or empty credential fails startup
- `<docs_root>/standards.md` requires a named exception type, never a bare catch

---
```

Copy the constraints in full rather than linking. A task executed by a fresh agent that reads
only its own section must still obey them.

Where the project has a citation validator, the constraints tell implementers: repair the
citations it flags, and do not look for shifted citations in records. keel's own validator,
`tests/validate-citations.sh`, counts as records `docs/plans`, `docs/prd`, `docs/stories`,
`docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`, `docs/07-open-decisions.md`,
`docs/harness-support.md`, the eval fixtures and the released entries of `CHANGELOG.md`. On the
2026-11-11 run the open instruction to fix shifted citations caused most repairs outside a task's
Files, in 11 of 13 tasks: each agent hunted through records the validator deliberately leaves alone.

**The routing line** takes `inherit` or `keel-implementer`, and the person approving the plan can
change it before `execute-plan` runs. `keel-implementer` fits where every task has a `Done when:`
command and concrete behaviours. A plan with any task touching `hard_block_paths` names `inherit`,
unless the person approving says otherwise.

**The delivery line** takes `hand-off` or `pull-request`. `hand-off` stops after each skill, as
before. `pull-request` runs through to an open pull request, stopping wherever
`skills/execute-plan/references/delivery.md` says. The person approving the plan chooses, and can
change the line before `execute-plan` runs: `execute-plan` reads the line from the plan and not from
the request, so the choice made at approval is the one a later session finds.

**The suite checkpoints line** says how often `execute-plan`'s coordinator runs `verify.test`: once
before the first dispatch, after every N committed tasks and after the last. It also sets how often
quality is reviewed: after each of those runs but the first, one review reads the tasks since the
last checkpoint, leaving out those a full-loop review read
(`docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`). Its implementers run
no `verify.test`; each starts from the last checkpoint's record. The coordinator, not the planner,
records the first run in a header line, `**Suite start:** pass at <commit>` or `red at <commit>
<names>`. `keel plan status` warns once a step is done and no such line has a value of `pass at `
or `red at ` followed by a commit, and at `next: none` when the last task with a done step (a task
whose steps are all deferred or not applicable is skipped) has no done step whose note's last
`suite:` field starts `pass at tree ` or `red at tree `. 3 is the default, and the person approving
the plan can change it. The reason is ADR-0017
(`docs/decisions/ADR-0017-a-plan-run-checks-the-suite-at-checkpoints.md`): on a measured run the
suite, run twice per task, took 22% of the wall clock, and one run every few tasks still bounds how
far back a break can hide. A plan with no such line runs its steps as written, so its build steps
name `verify.test`, or `verify.test_affected` where set, as the boundary run. `execute-plan` offers
such a plan checkpoints when it has 3 or more open tasks, and on a yes rewrites those steps to the
checkpoint form below. An open task has a step not done, deferred or not applicable, as
`keel plan status` counts it.

**The follow-ups line** is `settle` in every plan, and nobody is asked for it. With it, each item
of the follow-up list in the plan's `## Delivery` section carries one of four states, `open`,
`fixed`, `declined` or `deferred`, and an item with none is open. `keel plan status` counts them on
a `follow-ups:` line and exits 1 at `next: none` while one is open, so a finished plan with a review
finding still open does not read as finished. A plan without the line is read as it was: its list
is not counted and changes no exit code.

**The commits that ask line** names each task that stages a `hard_block_paths` path, with those
paths, or says `none`. `hooks/sensitive-guard` asks the person at each such commit, and only the
person can answer it. So order those tasks as early as their `Depends on:` allows, while the person
who approved the plan is likely still there, and state the line in the approval question, so the
person knows when they are needed. Approving the plan answers none of those asks.

## Task shape

````markdown
### Task 3: Reject an empty credential at startup

**Story:** S-08
**Files:**
- Modify: `src/main/java/com/example/config/SecurityProperties.java`
- Test: `src/test/java/com/example/config/SecurityPropertiesTest.java`

**Docs searched:** "apiKeys", "startup". Hit not listed: docs/configuration.md (names the key, not
its validation).

**Interfaces:**
- Consumes: `SecurityProperties.apiKeys` (List<String>), defined in task 2
- Produces: nothing new; adds validation to an existing type

**Depends on:** task 2

**Behaviours:**

1. An empty `apiKeys` list fails startup with a message naming `apiKeys`. Example: a context
   configured with `apiKeys: []` fails to start, and the message contains "apiKeys".

**Done when:** `./gradlew test --tests '*SecurityPropertiesTest'` passes.

- [ ] **Step 3.1: Build it test first**

Follow `keel:tdd` for behaviour 1: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `./gradlew test --tests '*SecurityPropertiesTest'`
Expected before the implementation: FAIL, the case for behaviour 1 fails because startup
succeeds. Expected after: PASS. Quote the failing output in your report.

Run: `./gradlew spotlessCheck`, and `verify.test_affected` where the profile sets it, with `{base}`
filled with the start record's commit. With the `Done when:` run above, that is the unit boundary.
Run no `./gradlew test`: the plan header names suite checkpoints, so the coordinator runs the suite
at checkpoints and hands you the last one's record as your start record. The task text overrides the
skill, so a step naming the suite would schedule it for every task, the cost checkpoints remove.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [ ] **Step 3.2: Hand over**

```bash
git add src/main/java/com/example/config/SecurityProperties.java \
        src/test/java/com/example/config/SecurityPropertiesTest.java
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(config): reject an empty apiKeys at startup"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.
````

### Why the implementer stages and the coordinator commits

**Nothing reaches shared history before the task's review.** That is the guarantee the whole
delegated design rests on, and a per-task commit run by the implementer breaks it: the commit lands
first and review can then only be acted on by rewriting history, which is not a gate.

Three things follow, and each closes a hole that was recorded before it was fixed:

- **The reviewer gets a diff that exists.** `git diff` in the working tree is exactly this task's
  change. [parallel-batches.md](../../execute-plan/references/parallel-batches.md) already records
  the other outcome, that a plain diff shows "nothing at all once each agent has committed, and an
  empty diff produces a confident COMPLIES over nothing".
- **A DEVIATES verdict costs nothing to act on.** The re-dispatch goes to a fresh subagent, and
  discarding an uncommitted working tree returns the tree to precisely the state the first subagent
  started from. With a commit already in, "fresh" is not true of the tree it arrives at.
- **Staging names the task's paths.** `git status --porcelain` in the report is how the coordinator
  sees a file the task never mentioned before it is committed rather than afterwards.

**The one exception is a declared concurrent batch**, whose tasks commit inside their own worktrees
(rule 2 in [concurrent-batches.md](concurrent-batches.md)). Nothing enters the shared tree until the
coordinator merges each worktree back, after review, so the guarantee holds in both modes.

### Named paths only, in every task

**Never `git add -A`, `git add .` or `git commit -a`, in any task, batch or not.** The hand-over step
lists every path by name and stages those.

This used to be stated only for tasks in a concurrent batch, where, in one shared tree, the harm is
a sibling's half-written files being swept up. **Outside a batch the same rule is needed for a
different reason: a working tree that was already dirty when the run started.** Whatever was sitting
there uncommitted, someone's debugging edit, a half-finished experiment, gets swept into the first
task's commit and attributed to work that never touched it. A batch is not what makes `git add -A`
dangerous; a non-empty `git status` is, and that can be true on task 1 of a serial plan.

### Live documents in a task's Files

**When mapping the files, search the live documents for the behaviour each task changes, and list
every hit in that task's `Files`.** Search by the names, commands and phrases a reader would look
for. A change lands with the live documents it makes wrong, and an implementer reads only its own
task. Live documents say what is true now: every document that is not a record. In keel they are
`README.md` and the other root documents, `docs/NN-*.md`, `docs/runbooks/`, `skills/`, `agents/`,
`templates/` (`templates/profile.schema.json` among them), the generated `docs/profile-keys.md`
and the other files directly under `docs/`. Records are not searched: the ones the citation
paragraph under "Global constraints" names (`docs/plans`, `docs/ideas`, `docs/prd`, `docs/stories`,
`docs/architecture`, `docs/decisions`, `docs/audits`, `docs/07-open-decisions.md`,
`docs/harness-support.md`, the eval fixtures) and the released entries of `CHANGELOG.md`; each
task's line goes under `## Unreleased`. Where the two lists overlap, the file is a record.

Record the search in a `**Docs searched:**` line after its `Files` block: the terms searched, and
each hit left out with its reason, so the plan review can repeat it. Example: `**Docs searched:**
"plan status", "start record". Hit not listed: docs/05 (unchanged).` For any convention the task
adds or changes, search the project's standards document as well: on the 2026-11-16 review of four
plans, it was the stale document in four tasks.

It costs the measured resumes: on the 2026-11-11 run, 4 of 13 tasks stopped because their Files
missed a document the change made wrong, about 30 minutes.

### Citations

A file some task in the plan changes is cited by symbol or heading (`queue.go`,
`func defaultQueue`), not by line, because the run moves its lines. A line number is kept only for
a file no task changes. One plan's citations into an API spec and its Go sources were exact at the
commit it was written on and wrong by the end of its own run; another cited line 23 of a file for
code at line 30.

### Why the Interfaces block exists

A task's implementer may see only their own section. `Consumes` tells them the exact signatures
earlier tasks produced; `Produces` tells later tasks what to expect. Without it, task 7 invents
a name for something task 3 already built, and the two never meet.

**It is the one place a plan carries verbatim form.** Code, a signature or a data shape that
another task consumes goes here and nowhere else; the rest of a task says what it must do as
behaviours with examples.

Omit the block only when a task genuinely touches nothing shared.

### Why the Behaviours list exists

A plan that carried each task's test and implementation verbatim was a second copy of the code,
which the implementer then wrote again. Behaviours with examples say what must be true. The
implementer writes the tests from them, and the spec review checks that every example has its case.

**The risk taken is drift.** With no code to copy, an implementer can build something the plan did
not mean. Watch it as `rounds` and `rework` in `keel plan report`.

### Why the Depends on line exists

It is what lets `execute-plan` run tasks concurrently, and it is required on every task. Write
`none` where a task depends on nothing; an absent line is not the same as `none`: it is read as
unknown, and the task runs alone.

`keel plan batches` batches a task only when it can read this line exactly, so write it in one of
these forms and nothing else, bar an optional period at the end: `none`; `task 2`; `tasks 1 and 2`;
`tasks 1, 2 and 3` (any number of ids, with an optional comma before the `and`); or `tasks 1 to 3`
(every task from 1 to 3). For example:

```markdown
**Depends on:** tasks 1, 2 and 3
```

A task whose line is written another way, with a reason after it, a range as `1-3`, or a note in
parentheses, still runs, alone, because a guess at what it meant could put it beside a task it
depends on. Put the reason in the task's `Behaviours`, not on the line.

The line is not redundant with `Consumes`. A run asked to execute a five-task plan as fast as it
reasonably could worked out for itself that three leaf tasks had disjoint `Files` and no
`Consumes` entries, and still refused to overlap them, correctly:

> "Inferring parallelism from the absence of a `Consumes:` line is an inference; a plan that
> intends it should say it, because absence of a line is also what an incompletely-written task
> looks like."

So a plan earns concurrency by declaring it. `Depends on:` names task numbers, and it covers
ordering that `Consumes` cannot see: a migration that must land before a task that queries the
column, a config key written by one task and read by another, a task that must not start until a
credential exists.

### Tasks that run concurrently

A plan earns concurrency by declaring it, and the rules for a declared batch are in
[concurrent-batches.md](concurrent-batches.md): the order to write the plan in, the strict
`Files` form, the four rules every batched task meets, and what the header declares. Read it
when you intend tasks to run at the same time, and whenever `keel plan batches` prints a batch.
Run `keel plan batches <plan>` on every plan once its tasks are written. When it prints no batch,
write `**Concurrent batches:** none` followed by its `why:` lines. A plan whose tasks would all
write the same shared record (`CHANGELOG.md`, `README.md`) prints no batch for that reason, so
leave such records to a task after the others whenever tasks could otherwise overlap; the
reference says how.

### Why the Done when line exists

`Done` is otherwise an adjective the implementer applies to their own work. The line names the
command a reviewer would run and the result they would see, which turns it into something a third
party can check without reading the diff.

Rules:

- It is a **command from `profile.verify` plus its expected result**, not a description. "The
  validation works" is not a done condition. "`npm test -- payouts` passes" is.
- Where a task genuinely has no command, the line says so in the same place, the way the no-test
  tasks below do: `**Done when:** there is no command. This is a human check against the staging
  environment.` An honest gap reads as a gap. An invented command reads as coverage.
- It is **scoped to the task's own test, never the full suite**, in every plan and not only in a
  concurrent batch. The tests run once at the unit boundary, which for a sequential task is its
  build step and for a batched one is the `Batch gate:` line at the join; in a plan with suite
  checkpoints the whole suite runs only at the coordinator's checkpoints. A whole-suite `Done
  when:` puts the suite back inside the cycle it was moved out of, and in a batch it also proves
  nothing, for the reason in rule 1 of [concurrent-batches.md](concurrent-batches.md).
- It appears once per task, above the steps, so a fresh agent dispatched only that section still
  receives it.

## Step granularity

A task has two steps. Step N.1 builds the task test first by following `keel:tdd` and runs the
unit-boundary tests; Step N.2 stages the named paths, names the commit the coordinator will make,
and stops.

The watch-it-fail is not dropped; it moved. `keel:tdd` owns the cycle, the plan's step names the
failure to expect, and the report must quote the failing run from before the implementation. A test
you did not watch fail may be asserting nothing, and a report with only passing output shows that
nobody did.

### A step somebody else already did

Most plans are resumed, so the common case is arriving at a task whose first steps are already
satisfied. The banner's rule covers it: tick with a note, or leave it and report. The distinction
that matters is *witnessed here* against *believed done*, not *done* against *not done*, because a
silent tick leaves the plan asserting that a failing test was watched failing in a session where
nobody watched anything.

### Step ids and states

Every step carries an id, `<task>.<step>`, at the start of its bold title:
`**Step 3.2: Hand over**` is task 3's second step, and task 1b's first is `1b.1`.
Ids are unique within the plan. `keel plan status <plan>` counts each task's steps and names the
next open one, and `keel plan tick <plan> <id>` changes one step, both by id; a plan without ids
is reported as unaddressable and is read and ticked by hand.

A step is in one of four states, shown by its box, with anything more on the same line after
the title:

| Box | State | After the title |
|---|---|---|
| `[ ]` | open | nothing |
| `[x]` | done | ` Note: <text>`, where the step was not witnessed (`--note <text>`) |
| `[-]` | deferred | ` Deferred: <reason>`, required (`--defer <reason>`) |
| `[~]` | not applicable | ` Not applicable: <reason>`, required (`--not-applicable <reason>`) |

A step inside a fenced code block is an example, like this template's own, and is never counted.

## Task granularity

**Fold in:** setup, config, scaffolding, and documentation belonging to that deliverable.
**Split when:** a reviewer could reject one half while approving the other.

Ten tasks of one step each is not a plan, it is a checklist with extra headings. One task with
forty steps cannot be reviewed.

## Planning by story kind

| Story kind | Task 1 is | Then |
|---|---|---|
| `build` | One task whose build step starts from the failing test for new behaviour | Hand over |
| `verify` | One task whose build step writes a test for behaviour believed correct | If it passes on arrival, the report says so and why, quotes that run and writes no code, and the story is done. If it fails, the story becomes `fix` and needs new tasks |
| `fix` | One task whose build step starts from a test reproducing the defect | Fix at the root cause, in the same build step |
| `decide` | **Not a plan.** Route it to `design-architecture` for an ADR | No code |

The `verify` row matters most in an existing codebase. Planning a `verify` story as if it were
`build` rewrites working software.

## No placeholders

Step 4 of the skill lists them. Every one moves a decision from the planner to someone with less
context.

If you cannot state a behaviour with an example, the plan is not finished. Say what is blocking it
and put it in an open questions section rather than hiding it behind a phrase.

Then ask it. A blocker recorded in an open questions section stops `execute-plan` before it
starts, so a question you could have settled in one exchange costs a whole cycle instead. Put it
to the user as a choice, following
[../../keel/references/asking-questions.md](../../keel/references/asking-questions.md).

Once the person answers, the question is replaced by its answer, who gave it and the date, with
one line naming the options not taken. Text that applied only to another option goes, and a header
line written conditionally on the answer is rewritten. One plan kept options B and C, an "Under
option B" paragraph and a conditional `**Commits that ask:**` line after the owner chose.

## Commands come from the profile

Every `Run:` line uses a command from `.keel/profile.json`. Do not guess, and do not use the
idiomatic command for the stack: a project's actual test command is frequently not the obvious
one. Where the profile has `null`, say so in the task rather than substituting a guess.

**On a greenfield project every verify command is `null`, and saying so is not enough.** There is no
test command because there is no project, and no task after the first can run anything until one
exists. Admitting the gap in each task would leave every task's failing and passing runs
unrunnable, which is a plan that cannot be executed.

So **task 1 creates the toolchain and writes the commands into the profile**, ending with
`keel profile set verify.test ...` for each and a `keel doctor` that must pass. Full doctor also
runs `verify.security` where one was detected, which needs the network, so a task that must leave
doctor passing names that dependency. State the commands it will create in the plan's global
constraints, so every later task inherits a real command rather than a promise. Task 1's own failing
run watches the test command fail because the toolchain is absent, which is a real failure and the
honest one to watch.

That task satisfies no story and is infrastructure. Say so in it, rather than inventing a story for
it to trace to.

## Tasks with no test

Some tasks genuinely cannot be tested: a human check against deployed environments, a rotation
that touches a partner, a decision recorded as a runbook entry. A plan may contain one, and it
**must say so explicitly** rather than inventing a test to fill the shape. Its behaviours still
carry an example: the wording the task must produce, or the output of a check command.

```markdown
- [ ] **Step 4.1: There is no test for this**

This task is a human check. It cannot be automated because it requires reading configuration
from environments this repository cannot see.

- [ ] **Step 4.2: Hand over**

This task hands over as above.
```

The failure mode this prevents is a fabricated test that passes without checking anything, which
is worse than an honest gap because it reads as coverage.

## Adding a task to an approved plan

A task added after approval, by the coordinator, the person or a review, carries a line under its
heading, `**Task <id> added:** <date>, <source and who decided>`, for example
`**Task 4a added:** 2026-11-16, from the task-6 checkpoint red, decided by the coordinator`. The
task that closes the follow-up list is one more source:
`**Task 9 added:** 2026-12-30, closing the follow-up list, decided by the coordinator`. In the
same edit, every header line that names tasks is rewritten to match: `**Commits that ask:**` names
the new task when it stages a `hard_block_paths` path, `**Concurrent batches:**` is rewritten from a
fresh `keel plan batches` run. A task added after the last planned one takes nothing from it: the
last planned task still gets its suite run, `suite:` note and checkpoint review. A closing task gets
one further suite run and no checkpoint review.

Write the task where it runs, straight after the last committed task, so file order stays run order
and the last task `keel plan status` reads is the last one run. One reviewed plan wrote 4a between
4 and 5 and ran it after 5. Order lives in `Depends on:` lines and file position, so a plan keeps no
separate order table to fall out of date. A `review-code` fix pass is not an added task: it stays a
`fix: <what> (review-code)` commit outside the task list.

A plan repair (a task added, a `Files` entry added, a step tightened) is committed alone as
`docs(plans): <slug> <what>` before the next task is sent, with `git commit -m <msg> -- <plan>` when
the task's paths are already staged. Ticks, tick notes and the follow-up list still ride with the
task's commit. In the 2026-11-16 review of four plans, coordinator `Files` additions landed inside
two feature commits, where the plan change read as part of the feature.

## Self-review

1. Every story in scope maps to at least one task.
2. No placeholder phrases survive.
3. Names used in later tasks match what earlier tasks defined. A function called
   `clearLayers()` in task 3 and `clearFullLayers()` in task 7 is a bug you are shipping into
   someone's afternoon.
4. Every **verifying** command comes from `profile.verify`. Investigative commands (`grep`,
   `git log`, `ls`) need no entry, and demanding one makes the check reject correct plans.
5. Every task ends with a hand-over step that stages named paths and names the commit the
   coordinator will make after review. Only a task in a declared concurrent batch commits
   for itself, and then only inside its own worktree.
6. No task depends on a file no task creates.
7. Every step's bold title opens with its id, `Step <task>.<step>:`, and no id repeats:
   `keel plan status <plan>` exits 0, and no step title is in the old form, `**Step <n>: `. Each
   task's steps are `<task>.1`, a build step, and `<task>.2`, the hand-over, except a task with no
   test, whose `<task>.1` is the human check.
8. Every behaviour has an example a test, or for a no-test task a check command or a reader, can
   assert.
9. The header has `**Follow-ups:** settle`.

Fix inline. Then report coverage and hand off.

## Common mistakes

| Mistake | Instead |
|---|---|
| Guessing the test command | Read `profile.verify`. Guessing produces a plan that fails on first run |
| Skipping the quote of the failing run | Watching it fail is what proves the test works |
