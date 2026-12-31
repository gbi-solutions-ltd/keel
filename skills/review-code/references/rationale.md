# Why `review-code`'s steps are as they are

The reasons behind `review-code`'s steps; the steps themselves are in [SKILL.md](../SKILL.md).

## Overview

A review that lists thirty things gets ignored, which is why the core principle is to rank
ruthlessly and say which findings block.

## Step 1: Establish what the change was meant to do

A review without the intent is proofreading.

## Step 2: Delegate to the plugin if it is there

The `code-review` plugin's multi-agent confidence scoring catches more than one inline read, which
is why its findings are the correctness pass when it is installed.

Step 3 runs either way, because a generic reviewer does not know this project's intent.

## Step 3: The pass that only we can do

The driver runs `profile.verify.test` itself because `keel:tdd` runs it once at a unit boundary,
and may run only the affected tests, so review is where the suite result is established rather than
inherited from an implementer.

The one exception is a plan-end checkpoint on the same tree, under the conditions in
[step-detail.md](step-detail.md#step-3-the-pass-that-only-we-can-do). The note names a tree, from
`git write-tree` with the task staged before the tick, because the suite runs before task and plan
are committed together, so no commit it could name is HEAD. When HEAD's tree differs from it only
in the plans directory, where the tick lands, the checkpoint ran on the code under review and a
second run would check nothing new.
`ship` still runs its own, so the final commit keeps one independent run. Bernard decided this on
2026-11-12; ADR-0017's `Amended` section records it.

The sensitive files are found by the command and not taken from the conversation, because a
sentence in chat is not a decision, and `keel plan risk` is what the review loop already uses.

Where the match makes every changed file sensitive, or the result is read as touching without
naming paths, the report counts every changed production file, since item 6 mutates only
production code.

The pass is dispatched and not run inline because a reviewer that watched the code being written
is anchored on it.

The brief carries the six checks because a dispatch without them reviews none of these.

The sixth check mutates every changed decision line on a sensitive path because those paths cost
most when a mistake lands.

Where step 2's plugin ran, this pass settles a conflict because it has read the plan, the
decisions and the standards.

## Step 5: Report

The re-review dispatches step 3's pass again with the last round's item 6 survivors because a fix
for a survivor is a new test whose power to fail is the whole point.

In a delivery run the re-review also follows a fix for a `should fix`, and a `should fix` it returns
at the last round goes to the person, because the run settles every follow-up before `ship` is named
and has a fixed number of rounds to do it in: each fix is new code for the next review to comment
on, so a rule that re-reviews until nothing is found has no last round
(`docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md`).

A delivery run may take a second round without the person when what the re-review found is small.
Files the first fix pass changed stand in for "small", because a list of files can be checked and
the size of a fix not yet written cannot. The number of rounds is still fixed, at two
(`docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`).

In a delivery run that `execute-plan` started, `ship` follows the review because the person chose
the pull request as the gate when they approved the plan.

With a `blocking` or a `should fix` finding the report names the fix and the re-review, because a
report that lists what to fix and then offers `ship` asks the author to notice the contradiction.
`ship` is named only once nothing above a `consider` stands, which is when a pull request is the
next step.
