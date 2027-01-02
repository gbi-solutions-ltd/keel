# Why execute-plan's steps are as they are

The reasons behind `execute-plan`'s steps. The steps themselves are in [SKILL.md](../SKILL.md).

## Overview

Deviating silently is worse than stopping, because nobody knows what was actually built.

## Step 1: Check the preconditions

Two of the conditions carry exceptions, and both exceptions are common.

Why each condition blocks:

| Condition | Why it blocks |
|---|---|
| An ADR the plan depends on is `proposed` | Nobody has agreed it |
| The plan has open questions that block its own tasks | The plan says it is not ready |
| The PRD is a draft, or the stories are provisional | The work may be cancelled |
| A command the plan uses to verify cannot produce a verdict | It cannot be verified as written |

The conditions are not obstacles to route around because a plan that says it is blocked is doing
its job.

An open question is the blocker you can often clear at this step, which is why it is asked as a
choice rather than reported.

## Step 2: Review the plan critically

Raise everything before starting: finding it at task 6 wastes the five you already did.

## Step 3: Pick the mode

Up to three light tasks run inline because delegation bought nothing there: the same three-task plan
met every criterion both ways, at $0.75 inline against $1.60 delegated, and $0.68 against $1.73 in a
repeat (`docs/decisions/ADR-0031-small-work-is-built-directly.md`). Longer plans stay delegated
because nobody has measured them, and a long run fills the session with implementation detail.

A sensitive plan is delegated, and a sensitive inline task reviewed before its commit, because the
author of a change does not see what they missed.

In delegated mode the coordinator writes no production code because every edit it makes itself is
the only change in the run that no review pass sees: the diff every reviewer is given is the
subagent's.

The task goes out verbatim, with the whole Global constraints block, because a summary is where
"never start on the default branch" quietly disappears.

Review follows the references because which review a task gets depends on what it touches.

[parallel-batches.md](parallel-batches.md) has the batch rules and what breaks without them.

## Step 4: Execute, one task at a time

`keel:tdd` is required because the plan's steps assume it.

## The full loop's one fix pass

A full-loop rejection whose `Fix scope` is a list gets one fix pass because a fresh redo of the
whole task, to add one missing test case, pays for the task twice. The fix pass is safe because it
goes to a fresh agent, so nobody defends their own work, and it is bounded by the fix scope and by
one round. A second rejection discards the attempt, so a wrong approach is not patched twice.

## What the full loop's reviewer calls blocking

Section 3 says a correctness bug in what the diff ships is blocking, whatever the spec verdict,
because the loop stops a tick only on a spec DEVIATES or a `blocking` finding, and a should fix is
committed. Without the definition, the merged reviewer ranked a non-integer amount written to the
ledger should fix in 2 of 3 runs, under `quality: nothing blocks`, where a standalone quality pass
called it blocking 3 of 3, measured on 2026-12-13. Both of those runs had answered `Spec: COMPLIES`
first, and the prompt had no rule ranking a correctness bug above a met spec.

## The reviewer proves a test can fail

Each review prompt carries a revert check because a test that cannot fail pins nothing, and only a
run of it against broken code shows which kind it is. An author's report that a test was watched
failing is not evidence: the reviewer reads a quoted red, and a red quoted from before the
implementation says nothing of whether the test would notice the implementation going wrong later.
In one run an end review reverted five lines the new tests were meant to cover, and two of the five
reverts left the tests green, in tasks whose spec reviews had each passed
(`docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`).

The revert is made in a throwaway worktree because the reviewer may not change the tree it judges.
The command runs there once before any revert because a fresh worktree has no ignored files, and a
command that fails for want of an installed package would count every revert as killed.
The check is capped at 3 reverts a task because each runs the test command once, which is slow where
one test file is slow. A task that changes only documents, or text pinned only by a `grep` case,
gets none because such a case restates the sentence it pins, so reverting the sentence shows only
that `grep` works. The count goes in the tick note because the plan is the only record of what a
review proved.

## Quality is reviewed at checkpoints

A light-loop task's own review judges the task against its spec and nothing else, so without a
checkpoint review the quality of its code is first read after the last task. In one run of 11
light-loop tasks the end review found nine findings over three rounds, in code later tasks had
already built on (`docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`). A review at
each checkpoint finds them while the code is at most one checkpoint old, and a fix before the next
dispatch keeps the next task from building on the fault.

The cost is one reviewer dispatch per checkpoint, plus a fix pass, a suite run and a re-review where
one finds a `blocking` or a `should fix`. A quality review per task was rejected at about three
times that, with checkpoints every 3 tasks. The first review's line is committed with the fix
because a session that resumes before the re-review ends has no other copy of what it found.

There is one fix pass and one re-review because a review of a fix can always find something. A
re-review that returns a `should fix` and nothing `blocking` does not stop the run because the
closing task fixes it, so stopping would bring the person to a small leftover the run settles
itself. A `blocking` one does because the next task would build on it. The end review still runs
because only it reads the whole change at once.

## One closing task, not a fix per task

A `should fix` or a `consider` does not stop a task's tick because stopping there pays for the task
twice, once for each review that finds one. One closing task after the last planned task pays for
all of them once, and the person no longer writes a second plan to close the list. It is one task
and never a second because a review of a fix can always find something, so a rule that fixes until
the reviews are quiet has no last round. The coordinator declines only a `consider` and defers
nothing, because a run that could set aside its own `should fix` would end with the list settled and
the work not done (`docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md`).

## The delivery fix passes take should fix findings, twice at most

In a delivery run `review-code`'s fix pass takes the `should fix` findings with the `blocking` ones,
because a `should fix` that went to the pull request body as it stood was fixed by nobody until the
person wrote a second plan for it. The rounds are limited because each fix is new code for the next
review to comment on, so fixing until the review is quiet has no last round. A `blocking` or
`should fix` finding at the last re-review therefore goes to the person. A `consider` first found
there is declined and does not stop the run, because otherwise every run whose re-review has a
preference would stop (`docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md`).

A second fix pass runs without the person when what the re-review found is small, because one run
stopped for the person on a ten-line fix in a file its first fix pass had just changed. Files the
first fix pass changed stand in for "small": the coordinator can check a list of files, where the
size of a fix is a guess until it is written. The number of rounds is still fixed, at two fix passes
and two re-reviews, so the run has a last round
(`docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`).

## Step 5: Stop when blocked

Adjusting the plan to make a failing step pass is fixing the thermometer.

Stopping costs a question. Guessing costs a day and someone's trust.

## Step 6: Report

With a follow-up open the report opens with the count and names no `ship`, because a report that
lists what remains and then offers the push asks the person to notice the contradiction. The count
comes first because it is the one fact that decides what the person does next. A later step counts
as naming it: a run with an item open put `ship` after a closing task that did not exist yet, and a
person who skims reads the sequence as a plan already agreed.

## Common mistakes

In delegated mode, re-dispatch rather than make the small fix yourself: your edit is the one nobody
reviews.
