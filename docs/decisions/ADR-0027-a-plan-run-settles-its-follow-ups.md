# ADR-0027: A plan run settles its follow-ups before `ship` is named

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-30 |
| Deciders | Bernard, on the requirements of 2026-12-30 |
| Requirements | FR-01 to FR-13 of [the PRD](../prd/settle-follow-ups-before-ship.md) |
| Supersedes | none |
| Amended by | [ADR-0028](ADR-0028-a-plan-run-proves-its-work-as-it-goes.md), for the number of fix passes and re-reviews in a delivery run |

## Context

The rule this replaces: a plan run stops only on a finding ranked `blocking`. A `should fix` or a
`consider` goes to the plan's follow-up list and from there into the pull request body, and the run
names `ship` whatever the list holds. `ship` asks only that nothing `blocking` remains, and
`keel plan status` does not read the list. Nothing checks that a `should fix` is fixed or filed.

Its cost: the push and the pull request are offered while work the reviews found is open, and the
person writes a second plan to close the list. At least 8 of 84 plans in `docs/plans/` were written
to close an earlier run's list. One plan recorded about 27 follow-ups, and 14 of them were fixed
only because five tasks were added by hand after its first delivery.

Two decisions bound the answer. The coordinator writes no production code, review fixes included
([ADR-0002](ADR-0002-delegated-execution-default.md)), so a fix is a task or a fix pass. And a run
must end: a review of a fix can always find something, so a rule that fixes until the reviews are
quiet has no last round.

## Decision

**Every follow-up ends `fixed`, `declined` or `deferred` before `ship` is named, within one closing
task, one fix pass and one re-review.**

Each item in the list carries one state, and who may set it is fixed:

- `open` is how an item enters the list. Nobody sets it later.
- `fixed` names what fixed it, `task <id>` or `fix pass`. The coordinator writes it in the commit
  that carries the fix. The fix is an implementer's, never the coordinator's.
- `declined` carries a one-line reason. The coordinator may decline a `consider`. Nobody declines a
  `should fix`. An item with no rank counts as a `should fix`.
- `deferred` carries a reason, who deferred it and the date. A `should fix` is deferred only by the
  person, by name. The run defers nothing itself.

The rounds are fixed:

- When the last planned task is ticked and an item is open, the coordinator adds one closing task
  covering every open `should fix` and every open `consider` it does not decline, and runs it
  through the loop as any task.
- In a delivery run, the one fix pass takes `blocking` and `should fix` findings together, and runs
  when the review returns a `should fix` and nothing `blocking`.
- After one re-review the run stops. A `blocking` or `should fix` found there goes to the person
  with both reports. A `consider` first found there is `declined`, with the reason that no further
  fix pass is allowed, and does not stop the run.

The gate is an exit code, so it holds when a session forgets the rule. `keel plan status` prints a
`follow-ups:` line counting the items in each state and, once no step is open, exits 1 while any
item is `open`. `ship` refuses on that, and where `keel` cannot run, on reading the list by hand.
`execute-plan` and `review-code` name `ship` only when nothing is open. Otherwise the report's
first line says how many items are open and what closes them.

The rule holds for a `hand-off` plan as for a `pull-request` one, but for the fix pass, which only
a delivery run has. It holds only in a plan whose header carries `**Follow-ups:** settle`. A plan
without that line, which is every plan delivered before this one, is read as before.

## Alternatives considered

### A: Rank `should fix` as `blocking`

Lost: it stops the run at every task whose review has a `should fix`, so each such task is paid for
twice, and it changes what a reviewer's ranks mean. Here a `should fix` is still committed with its
task, and the closing task pays for all of them once.

### B: A gate with no fixing

`keel plan status` and `ship` refuse while an item is open, and the run fixes nothing.

Lost: the person still writes the second plan. The refusal moves the cost to a later moment and
removes none of it.

### C: A Stop hook that blocks the turn while an item is open

Lost: a Stop hook fails open, so it is not a gate, and `hooks/` is a protected path. An exit code
that `ship` already reads needs neither.

## Consequences

**Easier:** a run that names `ship` has no open follow-up, and the pull request body shows each
item with its state and reason. A second plan is needed only for what the closing task's own review
leaves in a `hand-off` run. A plan whose reviews find nothing runs with no added task, review round
or question.

**Harder:** a run whose reviews find something takes one more task, with its implementer and its
reviews. A re-review that returns a `should fix` now stops the run, where it used to pass to the
pull request. A `consider` found at the re-review is declined unread by an implementer. A list too
large for one closing task still needs its own plan.

**Must stay true:** the run makes at most one closing task, one fix pass and one re-review. The run
never declines or defers a `should fix`. `keel plan status` keeps its `next:` line as it is, since
the context watch reads it.

## Verification

`tests/test-plan.sh` holds the cases for the `follow-ups:` line and for the exit code of
`keel plan status`.
