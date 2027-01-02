---
name: execute-plan
description: Use when an implementation plan exists and the user wants it built, and says to start building, execute the plan, or go ahead.
allowed-tools: [Read, Write, Edit, Bash, Grep, Glob, Agent, AskUserQuestion]
---

# Execute Plan

## Overview

Work through a plan task by task, verifying each before starting the next.

**Core principle:** the plan is the contract.

Why each step is as it is: [references/rationale.md](references/rationale.md). Read it before
changing a step.

## Step 1: Check the preconditions

Read the plan, the profile, and any ADR the plan cites.

Read [references/preconditions.md](references/preconditions.md) and **refuse to start when any
condition in its table holds**, and say which. Two carry exceptions, which it states.

Ask an open question as a choice
([../keel/references/asking-questions.md](../keel/references/asking-questions.md)), do not just
report it.

## Step 2: Review the plan critically

Read every task before starting any. Look for: a task depending on a file no task creates, a
name used in task 7 that task 3 defined differently, a step you cannot execute as written, a
behaviour with no example, and anything contradicting an accepted ADR.

Raise all of it now.

## Step 3: Pick the mode

**A plan of up to three tasks runs inline** when `keel plan risk` over its tasks' files prints
`loop: light`: you build it. **Any other plan is delegated**: you are the coordinator, you dispatch,
review, tick, commit and report, and you write no production code. The user's word or a line in the
plan overrides either. **Name the mode and why in one line.**

Ticking, stopping (step 5) and reporting (step 6) are yours in both modes.

In inline mode, run `keel plan risk --staged` before each commit. `loop: full` means that task gets
the full loop's review first.

In delegated mode, dispatch the task **verbatim** plus the plan's whole Global constraints block.
Then review as the references direct.

The three prompts, one implementer prompt, the light loop's spec prompt and the full loop's review
prompt, are in [references/subagent-prompts.md](references/subagent-prompts.md). Read it before the
first dispatch.

**Tasks the plan declares as a concurrent batch may be dispatched together**, each in its own
worktree, only if they meet the conditions in
[references/parallel-batches.md](references/parallel-batches.md); everything else is one task at a
time.

## Step 4: Execute, one task at a time

For each task: follow its steps exactly, run its `Done when:` command, then
hand over as the task specifies. Resume with `keel plan status`; tick with `keel plan tick`, or by
hand where `keel` cannot run or reports the plan unaddressable.

**REQUIRED SUB-SKILL:** `keel:tdd`.

Tick on output you read. Every step you did not perform or witness, including a file already on disk
when you arrived, gets its own note in the plan file now, before reporting back: recording status is not
a request you wait on, unlike fixing the underlying code, which is. A plan whose checkboxes lie is
worse than one with none, because the next person trusts it.

After the last task, close the follow-up list: `references/subagent-prompts.md`, "Closing the
follow-up list".

## Step 5: Stop when blocked

Stop immediately, and ask, when: a verification fails in a way you cannot explain, a step is
ambiguous, a dependency is missing, a `verify` command does not run, or the same failure
recurs twice.

**REQUIRED SUB-SKILL:** `keel:debug` for any failure this task caused, through Phase 3; a red
`keel:tdd`'s start record already lists is recorded beside the task, not debugged. In delegated mode
debug's Phase 4 goes back to an implementer as a re-dispatch carrying the explanation, never your
edit. Do not adjust the plan to make a failing step pass.

## Step 6: Report

Say which tasks completed, which were skipped and why, what deviated from the plan and why, and
what remains. With a follow-up open, the report opens with the count, never naming `ship`, even as
a later step. With none, name `review-code` and `ship`; start them only as `references/delivery.md`
says.

If you deviated from the plan, say so explicitly and, once the user has agreed the deviation, update
the plan file to match.

## Common mistakes

| Mistake | Instead |
|---|---|
| Leaving checkboxes unticked | The plan is the progress record |
| In delegated mode, making the small fix yourself | Re-dispatch |
