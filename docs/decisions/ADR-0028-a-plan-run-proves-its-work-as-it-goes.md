# ADR-0028: A plan run proves its work as it goes

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-30 |
| Deciders | Bernard, on the requirements of 2026-12-30 |
| Requirements | FR-01 to FR-08, FR-14 and FR-15 of [the PRD](../prd/thorough-implementation.md) |
| Supersedes | none |
| Amended by | none |

## Context

The rule this changes: in the light loop a task's review judges the task against its spec and
nothing else. Nobody but the implementer sees a test fail, and the quality of the code is reviewed
once, by the `review-code` pass after the last task. A delivery run then takes one fix pass and one
re-review and stops ([ADR-0027](ADR-0027-a-plan-run-settles-its-follow-ups.md)).

What one run showed, on a plan of 11 tasks. Each number is that run's evidence and no more:

- All 11 tasks had been reviewed against their spec only, since every one was `loop: light`.
- The end review found nine findings over three rounds, in code that later tasks had already built
  on: 4 `should fix` and 4 `consider` in round 1, 1 and 4 in round 2, 0 and 2 in round 3.
- The end review reverted five lines the new tests were meant to cover. Two of five reverts left
  the tests green, so two rules had a test that could not fail.
- The re-review's one `should fix` was a ten-line fix in a file the fix pass had just changed. The
  rule of one fix pass stopped the run on it, and the coordinator session overruled the stop.

Two decisions bound the answer. The coordinator writes no production code, review fixes included
([ADR-0002](ADR-0002-delegated-execution-default.md)), so a fix is still an implementer's. And a
run must end: ADR-0027 fixed the number of rounds because a review of a fix can always find
something, and that reason holds here.

## Decision

**A task's review proves that one of its tests can fail, a quality review runs at each suite
checkpoint, and a delivery run may take a second fix pass only when the re-review found nothing
`blocking` and every `should fix` is in a file the first fix pass changed.**

The limits are fixed:

- At most 3 reverts a task. In a throwaway worktree the reviewer reverts one line the task's new
  test covers, runs `verify.test_one` (else `verify.test`), reports the cases that failed and
  restores the line. A revert that leaves the tests green is a deviation, and the task takes the
  loop's fix pass. A task that changes no code a test covers gets no revert check, and the verdict
  says so in one line. The tick note of the task's last step carries the count.
- One fix pass and one re-review per checkpoint review. The review covers the commits since the
  last checkpoint, by `review-code`'s rubric pass, and leaves out a task the full loop already
  reviewed. A `blocking` or `should fix` is fixed and re-reviewed before the next task is
  dispatched. A re-review that returns a `should fix` and nothing `blocking` appends each as `open`
  for the closing task and the run goes on, by the person's choice on 2026-12-30: a small leftover
  the run settles itself is not worth stopping it in the middle. One that returns a `blocking` stops
  the run for the person, since the next task would build on it. A `consider` enters the follow-up
  list as `open` and is left to the closing task. A run without checkpoints gets the review once,
  after the last task and before the closing task.
- Never a third fix pass. A delivery run's second fix pass has its own re-review, and what that
  re-review finds goes to the person as ADR-0027 says of the first. Where the condition for the
  second pass does not hold, the run stops after the first re-review, as before. The plan's
  `## Delivery` section records each round.

The end `review-code` pass still runs over the whole change.

## Alternatives considered

### A: A quality review per task

Lost: it takes about three times the reviewer runs of the checkpoint form on a plan with
checkpoints every 3 tasks. Bernard chose the checkpoint form on 2026-12-30. What it would have
bought is a finding in a checkpoint's first task being seen before the next two build on it, and
that is not measured.

### B: A mutation-testing tool

Lost: such a tool is written for one language and has to be installed, and a plan runs in a project
of any stack with the test command its profile names. A revert by hand needs only that command, and
`review-code` already makes one at the end of a run.

### C: An unbounded number of fix passes

Fix until the reviews are quiet.

Lost: a review of a fix can always find something, so the run has no last round. The second pass is
allowed because its condition is narrow and the count stays fixed at two.

## Consequences

**Easier:** a ticked task has a test that someone other than its author saw fail. A quality finding
is found while its code is at most one checkpoint old. A small `should fix` at the re-review, in a
file the fix pass just changed, no longer stops a delivery run for the person.

**Harder:** a plan with checkpoints every 3 tasks takes one more reviewer dispatch per checkpoint,
and a fix pass, a suite run and a re-review at each checkpoint whose review finds a `blocking` or a
`should fix`. A task's review runs the covering test once per revert, up to three times, which is
slow where one test file is slow. A plan with no checkpoints and every task `loop: full` changes
only by the revert check.

**What changes in ADR-0027:** its "one fix pass, one re-review" becomes at most two of each in a
delivery run. Its closing task, its states and its gate stand as written.

**Must stay true:** at most 3 reverts a task; one fix pass and one re-review per checkpoint review;
at most two fix passes and two re-reviews in a delivery run, never a third. The coordinator writes
none of the fixes.

## Verification

`tests/test-plan.sh` holds a case for each rule in the skill text that carries this decision, and
the case fails when the rule's sentence is removed.
