# The plan reviewer brief

Dispatch this once, after step 5's self-review passes, before handing off. Model `inherit`: this is
judgement about whether a plan is buildable, which is the work least worth making cheaper.

Dispatch it as agent type `keel-reviewer`, keeping the `inherit: ` description. A hook,
`hooks/review-guard`, refuses that agent type the git commands that would change the author's tree,
and the hook sees the agent type, not the description. Where the agent type does not exist, in a
session without the plugin, dispatch a general agent with the same brief.

## Why a dispatch and not another checklist item

The self-review in [plan-template.md](plan-template.md) compares the plan to itself. Story coverage
counts headings, the placeholder scan greps for phrases, name consistency reads two tasks side by
side, command accuracy reads the profile, the hand-over check reads each task's last step, the file
check reads task dependencies, the id check runs `keel plan status`, and the examples check reads
each behaviour's example. **None of them opens the code the plan will be built on.**

A run given exactly the four checks step 5 then carried, over a deliberately flawed plan, passed all
four and reported the plan's central defect only because it opened a source file off its own
initiative:

> "I found the S-05 / queue-drain gap only because I opened `src/queue.js`. Nothing in step 5 tells
> you to read the codebase. A reviewer executing the four items literally would have passed this
> plan on all four and never opened that file. That is the single most important finding in this
> review and the checklist does not reach it."

The same run named its own failure mode as anchoring: "Task granularity was never on the checklist,
and I only glanced at it... I noted it and moved on because no checklist item asked."

So the reviewer is briefed on dimensions, not on items, and it is told to read the repository.

## Before the dispatch

Run `keel plan cites <plan>` before dispatching the review. It prints each citation by line into a
file a task modifies, as `<citing file>:<line> -> <cited path>:<span>`. For each line printed, the
task that modifies the cited file names the citing file in its `**Files:**`, with the repair: a
phrase in place of the number, or says why it cannot move the cited line. In one plan run such
citations turned `tests/validate-citations.sh` red in the middle of a task that had not named them
(`docs/prd/thorough-implementation.md`). A citing file the project treats as a record (an earlier
plan, a decision, an audit) is not named or edited in advance: it is repaired only when the
project's own citation check turns red.

Exit 1 is a list it could not read whole. Rewrite each line a `problem:` names and run it again.
Where the line must stay as it is, such as "one or more files under" a directory, search by hand for
citations of the files it means. Where `keel` cannot run, search by hand for every modified file.

## The prompt

```
Review this implementation plan for whether it can actually be built against this repository.
Someone has already run the plan self-review: story coverage, placeholder phrases, name consistency
between tasks, commands coming from the profile, hand-over steps that stage named paths, no task
depending on a file no task creates, every behaviour has an example, and step ids that
`keel plan status` accepts. All of it passed. Do not repeat it.

=== PLAN ===
<paste the plan, or its path>

=== REPOSITORY ===
<the repo path, and the profile path>

Read the source files the plan names before answering. A finding without a `path:line` behind it
is a guess, and says so.

Answer eight questions.

1. Every symbol a task consumes: does it exist in the code today, or does a named task in this
   plan create it? List each one and which. A consumed function that neither exists nor is created
   is the defect this question is for, and it is usually invisible from the plan alone.
2. Can each story actually be delivered by the tasks assigned to it? Not "is there a task", but
   "does the work in that task produce the outcome the story states". Read the story's "so that"
   clause against the code.
3. Are the steps executable as written? A behaviour with no example, or an example that neither a
   test nor, for a no-test task, a check command or a reader could assert, is not executable, nor is
   a build step naming no command and no expected output for the failing run, however clean the plan
   looks. Count them. A task has a build step and a hand-over step; a plan written now with
   five-step tasks is a defect, and one written before 2026-10-21 that is being resumed is not.
4. Does the decomposition match this codebase's established patterns? Name any task that puts a
   file somewhere the repo does not otherwise put files, or splits work the repo keeps together.
   Also say whether the task count looks right, and why.
5. What in the existing test setup could make these tasks' verification unreliable? Module-level
   mutable state, order dependence between test files, a suite the tasks all gate on, a lint or
   build command that does not currently run cleanly. Say what would go wrong and when.
6. What would you not know how to build if you were handed one task and nothing else? Name the
   task and the missing decision.
7. Does each task's `Files` name every live document the change makes wrong? Search the
   documents that say what is true now, not records such as plans, ideas, decisions or released
   changelog entries, for the behaviour each task changes, and name each hit no task lists. Read
   each task's `**Docs searched:**` line, search the terms it missed, and name any task with no
   such line. Run `keel plan cites <plan>`: for each line it prints, does the task that modifies the
   cited file name the citing file in its `Files` with the repair, or say why it cannot move the
   cited line? Name each citation with neither, except in a citing file the project treats as a
   record (an earlier plan, a decision, an audit), which is repaired only when the project's own
   citation check turns red.
8. Name any citation by line into a file a task changes, any text kept for an option not taken,
   and any decision stated both before task 1 and in a task. Say whether the text before task 1 is
   longer than the tasks need; in one reviewed plan it was 36% of 796 lines. Check that
   the header has `**Follow-ups:** settle` outside a fence, and name a plan without it: its run
   would leave review findings open and still read as finished. These findings are should fix or
   consider, never blocking.

Rank findings: blocking, should fix, consider. If nothing blocks, say so in the first line.
```

## Reading the result

A blocking finding goes back into the plan before hand-off. A finding you disagree with gets
recorded in the plan's open questions with your reason, not dropped: the reviewer read the code and
you may not have.

**Do not dispatch this to the same context that wrote the plan.** The point is a reader who has no
memory of deciding any of it, and who will therefore ask why rather than remembering why.

[../../keel/references/reporting-findings.md](../../keel/references/reporting-findings.md) carries
the reason behind the location and first-line rules the prompt above states.
