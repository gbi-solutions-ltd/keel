# Subagent prompts for delegated mode

One prompt implements a task. One reviews it each round: section 2 in the light loop, section 3 in
the full loop. Read before the first dispatch.

## Why one reviewer asks the spec questions first

A full-loop round dispatches one reviewer, with section 3's prompt: the six spec questions first,
under a spec verdict of their own on the first line, then the quality checklist. A reviewer asked
"is this good?" answers about code style, because that is the easier question, and skips the one
that matters: did it build what the task asked for. The order is what stops that. The spec
questions come before any quality question and their verdict cannot be folded into a quality
ranking, so both are answered.

The order needs one dispatch, not two. In the 2026-12-12 measurement recorded in
`docs/ideas/unhobbling-keel.md`, 14 spec passes answered COMPLIES and changed nothing, while the
quality passes and their re-reviews found the defects that mattered. So the quality questions stay
in every full-loop round, and the second dispatch goes. The light loop keeps its one spec
pass, section 2, and no per-task quality review.

## 1. The implementer prompt

The subagent sees only what you send. It has no conversation, no plan file loaded, and no memory of
the previous task, so anything omitted is unavailable rather than merely unmentioned.

```
Implement exactly this task and nothing more.

=== TASK (verbatim from the plan) ===
<paste the task, including its Files, Interfaces, Behaviours, Done when, and every numbered step>

=== GLOBAL CONSTRAINTS (verbatim from the plan header) ===
<paste the whole Global constraints block, including the verify commands>

=== PROJECT STANDARDS ===
<paste the rules from <docs_root>/standards.md this task could breach>

=== BEHAVIOURS ===
Where the task lists `**Behaviours:**`, write the tests from them: at least one case per example,
each case named for the behaviour it asserts. Take verbatim only what `**Interfaces:**` gives. A
listed behaviour with no example makes the task not executable as written: stop and report. For a
task that says it has no test, its examples are checked by its check command or a reader: write no
test for them. A task with no behaviours list, in the older shape, is followed as written.

=== START RECORD ===
<the last checkpoint's commit and the tests red on it, or `none`; omit this block, rule and all,
where the plan header has no `**Suite checkpoints:**` line>
Take this as your first start record and do not run `verify.test`, for it or at any unit boundary.
End each unit with the task's `Done when:` and the lint command, plus `verify.test_affected` where
the profile sets it, `{base}` the commit above. The coordinator runs the suite at checkpoints; a
run of it here is the per-task cost they exist to remove. Match each red against this record.

=== RULES ===
- Follow the steps in order. Inside the build step follow `keel:tdd`: the test must fail, for the
  reason the task names, before you write the implementation. Do not skip that run.
- Use only the verify commands above. Do not substitute the command you would expect this stack to
  use; this project's real one is frequently not the obvious one. **If one of them does not run at
  all** (a missing config, an uninstalled runner, a path that is not there) and this task's own
  steps are not what make it run, report that and stop. Repairing it is a change to the project's
  tooling, not to your task: it appears in no diff your reviewers are given, and it silently changes
  what every later verification in this run means, including the ones they read the output of.
- Implement only this task. If you notice something else worth doing, name it in your report and
  leave it alone.
- When a check that pins a count or a line citation goes red because of this task, repair it:
  correct the count, or put a phrase from the text in place of the line number. Then stage that file
  too, and name it in your report.
- If a step cannot be executed as written, stop and report why. Do not improvise a way past it. **A
  step whose own text is to create a file is not blocked by that file's absence.** `Depends on:`
  names ordering, not a promise that an earlier task produced something for you to find; the
  `Interfaces: Consumes` line is what names an artifact that must already exist, and only for what
  it names.
- Do not edit the plan file.
- **Do not commit unless this task's own final step tells you to**, which happens only when you are
  working in your own private git worktree. Otherwise stage the paths this task names, with
  `git add <path> ...`, and stop there. Whoever reviews you has to be able to reject you, and that
  is not possible once you have committed.
- Never `git add -A`, `git add .` or `git commit -a`, in either case: the tree may hold work that is
  not yours.
- Never run `git stash` other than `git stash list` or `git stash show`; a hook refuses it. The
  stash is shared by every worktree, and a stash empties the tree, so status reads clean while it
  hides your whole diff from the coordinator.
- Run every command in the foreground, never with `run_in_background` and never with a trailing
  `&`, and give a long command the Bash `timeout` it needs, up to 600000 ms. If the harness
  moves a command to the background anyway, wait for it to finish before ending your turn. Do not
  end your turn while anything you started is still running: the coordinator reads your stop as
  your report.

=== REPORT ===
Finish with: which steps you completed; for each verify command, the command, its exit code and its
summary lines (at most 15: for a test runner, the per-package or per-file pass and fail lines and
the totals), plus every failing case in full; anything you noticed and deliberately left alone; and
anything that blocked you. From the failing run that came before the implementation, quote the
failing case and its message, not the whole run.

Name separately any step you did not perform, or whose outcome you did not see: a test passing on
arrival is not "watch it fail". It is not completed, and whoever ticks the box needs to know.

Paste `git status --porcelain` as your last line. If it lists a path this task does not name, a
repaired pin apart, say so rather than staging it.

Run the task's `Done when:` command after your last code change and give its summary lines and every
failing case in full, not its whole output. A GREEN run of exactly the `Done when:` commands, with
no change after it, is that run: do not run them a second time. If you did not run it, say so in
your first line. A report claiming completion with no command output in it is rejected and
re-dispatched, which costs more than saying you skipped it.
```

The report asks for summaries, not whole outputs, because every report lands in your context and
stays there for the rest of the run. On 2026-11-09 the implementer reports were the largest item in
a coordinator's context, 186,525 characters over 10 tasks, and that is what drove the run into the
context stop. The review prompts below carry a length cap for the same reason.

Paste the standards too, and not a path to them. The review prompt below offers the path as an
option because a reviewer goes looking for what to judge against; an implementer writes to what is
in front of it, and as the section opening says, this brief is all of that there is. Send the rules
the task can actually breach, not the whole document: a paste nobody can finish reading is the same
omission with more tokens.

## 2. Spec compliance review

The light loop's per-task review.

```
Review this work against the task it claims to implement. Judge only whether it did what was
asked. Ignore style, naming, and elegance entirely; a separate pass covers those.

=== TASK ===
<paste the same task verbatim>

=== DIFF ===
<paste the diff, or name the changed files>

=== IMPLEMENTER REPORT ===
<paste the implementer's report verbatim>

=== TEST COMMAND ===
<paste the command the revert check runs, one line for each test file>
<paste the reds the start record lists, or `none`>

Do not change the tree you are judging. Run no git command that changes its index, working tree or
stash: no `stash`, `checkout`, `restore`, `reset`, `commit`, or `git add` of a file. Read it with
`diff`, `log`, `show` and `status`. If you create a worktree, make it with
`git worktree add --detach` in a new directory under the system temp directory, so no branch or
stray directory lands in the author's repo, and remove it with `git worktree remove --force`
before you report, whatever the outcome; a plain remove refuses a modified worktree.
Write its path as `"${TMPDIR:-/tmp}/<name>"` or a literal temp path, and reach it with
`cd <path> &&` or `git -C <path>`: a hook refuses a target it cannot resolve, such
as one held in `"$wt"`, and `TMPDIR` is often unset on Linux.
On 2026-10-12 a spec reviewer ran `git stash` on the tree under review to measure a baseline, and a
quality reviewer left a worktree behind.

Run every command in the foreground, never with `run_in_background` and never with a trailing
`&`, and give a long command the Bash `timeout` it needs, up to 600000 ms. If the harness
moves a command to the background anyway, wait for it to finish before ending your turn. Do not
end your turn while anything you started is still running: the coordinator reads your stop as your
report.

Answer six questions:
1. Is every step's stated outcome actually present?
2. Is anything here that no step asked for? Name it, and run `git status --porcelain` yourself in
   the tree under review, which for a declared batch is the task's own worktree, to find any path
   no step asked for. A report's form, such as a missing or trimmed porcelain paste, is not a
   ground for DEVIATES. A file changed only to repair a count or a line citation this task turned
   red, and named in the report, is in scope and not a deviation.
3. Does each listed behaviour have a test asserting its example, and does no test assert something
   adjacent instead? For a task with no test, quote the line of the diff, or the check output, that
   produces each behaviour's example. For a task with no behaviours list, in the older shape, does
   the test assert the behaviour the task describes?
4. Did the verify commands run, and did they pass? Quote the output rather than the claim. Re-run
   the task's `Done when:` commands yourself: they take seconds and are the one independent check
   that the report is real. But do not run `verify.test` or the lint command, the revert check
   below apart; quote the report's output for those instead.
5. Is the output of the task's `Done when:` command in the report? Absence is DEVIATES on its own,
   however good the code looks: an unrun done condition means nothing here has been checked.
6. Does the report quote a failing run from before the implementation, for the reason the task
   names? Only passing output means the red was not witnessed: DEVIATES, unless the report names
   the behaviour as already satisfied on arrival. A task with no test is exempt.

Revert check
Prove that a test of this task can fail. It applies to a task that changed code a new or changed
test covers. Create a throwaway worktree, by the rules above, with
`git worktree add --detach <path> HEAD`, and apply the staged change to it with
`git diff --cached --binary | git -C <path> apply`. For a batched task, whose change is committed,
make it with `git worktree add --detach <path> <task-head>` and apply nothing.
A fresh worktree has no ignored files, such as installed packages or generated code. Before any
revert, run each command under `=== TEST COMMAND ===` once in the worktree. Each must pass, apart
from the reds listed under them. If one cannot run there, or another case fails, make no revert,
there or in the tree you are judging: the verdict carries the line
`Revert check: not done, <reason>`. That line alone is no ground for DEVIATES.
In that worktree, and never in the tree you are judging, revert one line the test covers, run the
command under `=== TEST COMMAND ===` for the test file that covers it, note the cases that failed,
and restore the line. Make at most 3 reverts a task, one per behaviour, the behaviours the task
lists first. Remove the worktree with `git worktree remove --force` before you report.
A revert counts as killed only when a case covering that line newly fails. A revert after which no
such case fails makes the spec verdict DEVIATES, and the fix scope names the line and the case that
would have failed. A task that changes only documents, or text pinned only by a `grep` case, gets no
revert: the verdict carries the line `Revert check: none, <reason>`.
Otherwise the verdict carries one row per revert:
| file:line | reverted to | command | cases that failed |

Verdict: COMPLIES or DEVIATES, then the reasons. Deviating is not a failure to be softened; it is
the finding. End a DEVIATES verdict with a `Fix scope:` line: the list of what must change, or
`redo` when the approach itself is wrong.

Put the verdict on the first line. Keep the report to at most 250 words, the revert check's table
or line apart, and quote command output only where it is the evidence for a finding.
```

Questions four to six cannot be answered by reading the diff, and five is the cheapest of all,
which is exactly why a reviewer under time pressure skips it. Question three is the one that catches
most real problems. A test that passes while asserting something adjacent to the requirement is the
most common way a task looks done and is not.

Question four keeps the reviewer to the scoped re-run. Across three sessions, 24 of 62 spec
reviewers ran the full suite, minutes each, to re-check output the report already quoted. The
`Done when:` commands take seconds and are the check only the reviewer can make independently;
the suite runs at the coordinator's checkpoints.

Paste the implementer's report whole, its last line included. In one reviewed run, task 7 got a
spec DEVIATES on correct code because the coordinator's brief left out the porcelain line the
report held. Question two has the reviewer read the tree's status itself for the same reason.

## 3. Full-loop review

The full loop's one review per round, in place of section 2. The filled parts come first and the
fixed instructions follow `=== HOW TO REVIEW ===`. For a re-review after a fix pass, paste the
previous verdict's `Fix scope:` line under the task.

```
=== TASK ===
<paste the same task verbatim>

=== DIFF ===
<paste the diff, or name the changed files>

=== IMPLEMENTER REPORT ===
<paste the implementer's report verbatim>

=== TEST COMMAND ===
<paste the command the revert check runs, one line for each test file>
<paste the reds the start record lists, or `none`>

=== PROJECT STANDARDS ===
<paste the relevant parts of the project's standards, or the path to them>

=== HOW TO REVIEW ===
Review this work against the task it claims to implement, and then on the quality of its code.
Answer the spec questions first and give them their own verdict; a well-written change to the wrong
task is still the wrong task. On a re-review, judge the previous `Fix scope:` and anything the fix
broke.

Do not change the tree you are judging. Run no git command that changes its index, working tree or
stash: no `stash`, `checkout`, `restore`, `reset`, `commit`, or `git add` of a file. Read it with
`diff`, `log`, `show` and `status`. If you create a worktree, make it with
`git worktree add --detach` in a new directory under the system temp directory, so no branch or
stray directory lands in the author's repo, and remove it with `git worktree remove --force`
before you report, whatever the outcome; a plain remove refuses a modified worktree.
Write its path as `"${TMPDIR:-/tmp}/<name>"` or a literal temp path, and reach it with
`cd <path> &&` or `git -C <path>`: a hook refuses a target it cannot resolve, such
as one held in `"$wt"`, and `TMPDIR` is often unset on Linux.
On 2026-10-12 a spec reviewer ran `git stash` on the tree under review to measure a baseline, and a
quality reviewer left a worktree behind.

Run every command in the foreground, never with `run_in_background` and never with a trailing
`&`, and give a long command the Bash `timeout` it needs, up to 600000 ms. If the harness
moves a command to the background anyway, wait for it to finish before ending your turn. Do not
end your turn while anything you started is still running: the coordinator reads your stop as your
report.

Answer six questions:
1. Is every step's stated outcome actually present?
2. Is anything here that no step asked for? Name it, and run `git status --porcelain` yourself in
   the tree under review, which for a declared batch is the task's own worktree, to find any path
   no step asked for. A report's form, such as a missing or trimmed porcelain paste, is not a
   ground for DEVIATES. A file changed only to repair a count or a line citation this task turned
   red, and named in the report, is in scope and not a deviation.
3. Does each listed behaviour have a test asserting its example, and does no test assert something
   adjacent instead? For a task with no test, quote the line of the diff, or the check output, that
   produces each behaviour's example. For a task with no behaviours list, in the older shape, does
   the test assert the behaviour the task describes?
4. Did the verify commands run, and did they pass? Quote the output rather than the claim. Re-run
   the task's `Done when:` commands yourself: they take seconds and are the one independent check
   that the report is real. But do not run `verify.test` or the lint command, the revert check
   below apart; quote the report's output for those instead.
5. Is the output of the task's `Done when:` command in the report? Absence is DEVIATES on its own,
   however good the code looks: an unrun done condition means nothing here has been checked.
6. Does the report quote a failing run from before the implementation, for the reason the task
   names? Only passing output means the red was not witnessed: DEVIATES, unless the report names
   the behaviour as already satisfied on arrival. A task with no test is exempt.

Revert check
Prove that a test of this task can fail. It applies to a task that changed code a new or changed
test covers. Create a throwaway worktree, by the rules above, with
`git worktree add --detach <path> HEAD`, and apply the staged change to it with
`git diff --cached --binary | git -C <path> apply`. For a batched task, whose change is committed,
make it with `git worktree add --detach <path> <task-head>` and apply nothing.
A fresh worktree has no ignored files, such as installed packages or generated code. Before any
revert, run each command under `=== TEST COMMAND ===` once in the worktree. Each must pass, apart
from the reds listed under them. If one cannot run there, or another case fails, make no revert,
there or in the tree you are judging: the verdict carries the line
`Revert check: not done, <reason>`. That line alone is no ground for DEVIATES.
In that worktree, and never in the tree you are judging, revert one line the test covers, run the
command under `=== TEST COMMAND ===` for the test file that covers it, note the cases that failed,
and restore the line. Make at most 3 reverts a task, one per behaviour, the behaviours the task
lists first. Remove the worktree with `git worktree remove --force` before you report.
A revert counts as killed only when a case covering that line newly fails. A revert after which no
such case fails makes the spec verdict DEVIATES, and the fix scope names the line and the case that
would have failed. A task that changes only documents, or text pinned only by a `grep` case, gets no
revert: the verdict carries the line `Revert check: none, <reason>`.
Otherwise the verdict carries one row per revert:
| file:line | reverted to | command | cases that failed |

The spec verdict is COMPLIES or DEVIATES. Deviating is not a failure to be softened; it is the
finding.

Then judge the code, whatever the spec verdict. Look for: correctness bugs the tests would not
catch, error and edge cases missed, duplication of something that already exists in this codebase,
a guard added at a leaf where the boundary was the right place, and anything contradicting the
standards above. Scoped tests are fine to run to check a finding. Rank findings: blocking, should
fix, consider. Cap at ten. A correctness bug in what the diff ships is blocking, whatever the spec
verdict: wrong data written, wrong output, or a crash or injection on input the code accepts. A
should fix does not stop the commit; it goes to a follow-up list.

Put both verdicts on the first line: `Spec: COMPLIES` or `Spec: DEVIATES`, then `; quality:` and
`nothing blocks` or `<N> blocking`, for example `Spec: DEVIATES; quality: 1 blocking`. Then the spec
reasons, then the findings by rank. Unless the first line is `Spec: COMPLIES; quality: nothing
blocks`, end with a `Fix scope:` line: the list of what must change, or `redo` when the approach
itself is wrong. Keep the report to at most 400 words, the revert check's table or line apart, and
quote command output only where it is the evidence for a finding.
```

[../../keel/references/reporting-findings.md](../../keel/references/reporting-findings.md) carries
the reason behind the ranking, cap and first-line rules the prompt above states.

## Which loop a task gets

Which review a task gets depends on what it touches, and a command decides it, not your reading of
the diff: one full-loop review (section 3) per round, or the light loop's one spec pass (section 2).
"Running the loop" below is the full loop; this section says where the light loop differs.

Once the implementer has staged, run `keel plan risk --staged`. For a batched task, run
`keel plan risk --range <base>..<task-head>` over that task's commits. It compares the changed paths
with the `hard_block_paths` of every profile the hook could read: the root's as `HEAD` has it (as
`<base>` has it, for a range) and as the working tree has it, every nested one, and the nearest
profile above the repository. So a change cannot lower its own review, and a change that includes
any `.keel/profile.json` is `loop: full` whatever the profiles then say. If you stage anything the
implementer did not, run `keel plan risk --staged` again on the index as it will be committed,
just before committing, and take that verdict.

- **Light loop** only when the command exits 0 and its last line is `loop: light`: a declared list
  that the change touches nowhere, or no list declared at all.
- **Full loop** otherwise: `loop: full` (a path matched), exit 1 (a usage error), 3 (a profile that
  cannot be read, or no `python3`) or 6 (git that cannot run), a `keel` too old to have the command,
  or no `keel`. Failing to decide is never a reason to review less.
- **Neither, on exit 4** (nothing staged, or an empty range). In the shared tree it means the
  implementer staged nothing: it committed against its rules, or produced nothing. Stop, check
  `git status` and `git log`, then ask.

In the light loop the task gets one spec pass. COMPLIES: tick and commit, the tick note carrying
`loop: light`. DEVIATES: **why the fix pass may build on the rejected attempt here**, as the full
loop's first fix pass below does: the fix is scoped to what the verdict names, it is capped at one
round, and a second rejection goes to a person rather than to another agent. In order:

1. One fix pass: a fresh implementer dispatch on the plan's routing, with the implementer's label,
   handed the staged attempt and the verdict and told to change only what the verdict names. It
   counts toward `rounds`. In a worktree it amends the task's commit with `git commit --amend`
   rather than adding one, and you re-resolve `<task-head>`.
2. Re-run the same `keel plan risk` command.
3. If it exits 0 with `loop: light`, one spec pass again. A second DEVIATES stops and asks the
   person, with both verdicts.
4. If it is anything else, because the fix touched a declared path or the command could not decide,
   discard the attempt and dispatch fresh in the full loop, `rounds` continuing.

A light-loop task has had no quality review when it is committed. It gets one at the next checkpoint
or, in a plan without checkpoints, after the last planned task, as "The checkpoint review" below
says, and again at the end, from `review-code`, which the Step 6 report names. `ship` step 5
enforces the project's standards through it only under `gates.coding_standards: required`; `warn`
reports a violation and ships, and `off`, or no key, does not look. The review at the end is not an
optional next step.

## Running the loop

One task at a time, unless the plan declares a concurrent batch and every condition in
[parallel-batches.md](parallel-batches.md) holds. Outside a declared batch, do not dispatch task N+1
while task N is unreviewed: if task N deviated, task N+1 may have built on it, and you now have two
problems entangled.

**Find where the run stands with `keel plan status <plan>`**: its `next:` line names the first
open step, and so the next task to dispatch; after a compaction it replaces rereading the plan.
Where `keel` is not installed or not on PATH, or it reports the plan unaddressable, read the
checkboxes instead.

**Before the first dispatch, and again before each one, check `git status --porcelain` is empty.**
A dirty tree is not a refusal, so it is not in the table in preconditions.md; it is handled here,
because it can become true again halfway through a run that started clean. Stop and ask what to do
with what is there: committing, stashing and discarding are all reasonable and all the user's call.
See [preconditions.md](preconditions.md).

**Dispatch a review only on a report whose last line is the `git status --porcelain` paste.** A
notification that the agent is waiting on its own background work is not the report: the agent has
ended its turn, not its task, and the tree can still change under the reviewer. If an agent notifies
again after its review was dispatched, the review is void: re-read `git status --porcelain` and
re-dispatch the review on the final tree. The redone review does not count as an implementer round,
because no implementer was dispatched again. On 2026-11-09, in session `07cd31ed`, a task 7
implementer notified it had finished at 12:07:31, its spec review went out at 12:07:45, and the
implementer woke on its own background work and finished again at 12:15:45, so the task needed a
second review; task 9 repeated it, at 12:59:09 and then 13:04:50.

When the full-loop review's first line reads `Spec: COMPLIES; quality: nothing blocks`: tick the
task's steps with `keel plan tick <plan> <id>`, **then commit**, with the paths and the message the
task's hand-over step names, then dispatch the next. Where `keel` cannot run, or reports the plan
unaddressable because it has no step ids, tick the checkboxes by editing the plan file.

`<id>` is a step id such as `3.2`, one call per step, never a task number. The command is used
rather than an edit because it rewrites only that step's line, in the form `keel plan status` and
`ship`'s gate read back, and holds a lock so a batch's ticks cannot overwrite each other. In the
fallback, "cannot run" means `keel` is not installed or not on PATH. Any other failure (exit 1)
names what is wrong with the id or the plan, such as an id the plan does not hold, a fence that
never closes, or a lock still held, and is fixed rather than bypassed by editing the plan by hand,
which would reopen the race the lock closes.

**Before committing a task whose `keel plan risk --staged` printed `loop: full`, send a
`PushNotification`** naming the task and saying a commit approval is waiting, where that tool
exists, then commit. `hooks/sensitive-guard` may ask at that commit, and only the person can answer
it: the notification brings them to the prompt and answers nothing. Where the tool does not exist,
nothing changes.

**You commit, not the implementer.** The implementer stages and stops, unless its task's final step
says otherwise, which only a batched task's does. This is the order the skill body already states,
and it is what keeps the review a gate rather than a comment on history that has already landed: a
verdict you can only act on by rewriting a commit is not a verdict you can act on.
[plan-template.md](../../write-plan/references/plan-template.md) carries the reasoning and the one
exception, a declared concurrent batch, where each task commits inside its own private worktree and
nothing reaches the shared tree until you merge it back after review.

You are ticking boxes for work you did not do, so tick on the subagent's reported output and add a
note, `keel plan tick <plan> <id> --note <text>`, for every step it named as already satisfied.
Nobody witnessed those, and the plan is the only place that can say so.

**The last step you tick done in a task carries
`--note 'rounds: <n>; routing: <profile>; loop: <light|full>'`**, `n` being the number of
implementer dispatches the task took and `loop` the word the section above decided. Any other text
follows after a further `; `, because `keel plan report` reads a field only at the start of the
note or after `; `. The note applies in inline mode too, where you implement and `n` is 1 unless the
task was redone. In inline mode write the loop `keel plan risk --staged` printed: `full` gets
section 3's review before the commit, `light` waits for `review-code`.

**Each review dispatch names the command the revert check runs**, under `=== TEST COMMAND ===`:
`verify.test_one` with its placeholder filled, one line for each test file the task names, else
`verify.test`, with the reds the start record lists, or `none`, below it. The tick note of the
task's hand-over step then carries what the passing review's revert check found, as a field beside
`rounds:`, `routing:` and `loop:`:
`reverts: <killed> of <tried>`, such as `reverts: 2 of 2`, or `reverts: none, <reason>`, such as
`reverts: none, documents only`. Where the verdict carries `Revert check: not done, <reason>`, the
field is `reverts: not done, <reason>`. The task may still be ticked on `not done`, because the
review's other questions stand. Step 6's report names each such task. `review-code`'s own revert
check at the end does not make up for it: it asks for one test in the whole diff, which may be
another task's, and it may be not done too.
[rationale.md](rationale.md) says why the reviewer makes the check, under "The reviewer proves a
test can fail".

**On any other first line in the full loop**, a spec DEVIATES or a `blocking` finding, send the task
to a fresh subagent with the review attached, rather than asking the original to fix it. A subagent
that has already justified its approach will defend it, and you get a negotiation instead of a
correction.

**The first full-loop rejection whose `Fix scope:` is a list gets one fix pass**, as the light
loop's does: a fresh implementer dispatch on the plan's routing, with the implementer's label,
handed the staged attempt and the verdict and told to change only what the fix scope names. It
counts toward `rounds`. In a declared batch it amends the task's commit with `git commit --amend`,
and you re-resolve `<task-head>`. Then re-run the same `keel plan risk` command, and one section 3
review again, judging the previous `Fix scope:` and anything the fix broke.
[rationale.md](rationale.md) says why this is safe here.

**A second full-loop rejection, or a first whose fix scope is `redo`, discards the attempt before
re-dispatching, and be explicit about what that means**, because "fresh subagent" is a claim about
the tree as much as about the agent. Nothing was committed, so there is no history to rewrite:
unstage and discard the working tree, and the next subagent starts from exactly the state the first
one did, `rounds` continuing. In a declared batch, reset or delete that task's worktree and do not
merge it. A third rejection stops and asks the person, with every verdict.

**After a discard, never re-dispatch on top of the rejected attempt.** A fresh agent handed a tree
containing rejected work, with no fix scope to bound it, reads it as the starting point and builds
on it, which is how a DEVIATES verdict turns into two entangled problems instead of one corrected
task. If the work was committed anyway, by an implementer that ignored its rules or a plan written
before them, say so and stop: undoing a commit is the user's call, and it is the one repair this
loop must not make silently.

**A `blocking` quality finding is handled exactly as a spec DEVIATES is**, and
for the same reason: the tick is the gate, and a finding acted on only after the commit is a
comment on history. Do not tick, do not commit. Send it to the fix pass or discard it, by the rules
above, with the finding attached. `should fix` and `consider` findings do not
stop the tick. In a plan whose header has `**Follow-ups:** settle`, whatever its `**Delivery:**`
line, each is appended to the plan's follow-up list as `open: <rank>: <finding> (<path>)` and
committed with the task; a `hand-off` plan gets a `## Delivery` section for this.
[delivery.md](delivery.md) has the list's form under "The record", and "Closing the follow-up list"
below says what settles it. The one way past a
`blocking` finding without a fix is the user accepting it by name, and that acceptance is written
into the plan file beside the task before its box is ticked.

## Closing the follow-up list

With no open item, no task is added and the run goes on as before.

**When.** Once the last planned task is ticked and its checkpoint review has ended, if
`keel plan status <plan>` shows an open follow-up on its `follow-ups:` line, the coordinator adds
one closing task and runs it through the loop as any task. For example, with two open `should fix`
items and one open `consider`, the coordinator adds one task, as "Adding a task to an approved plan"
in [plan-template.md](../../write-plan/references/plan-template.md) says. Its behaviours are the
items it covers, each quoted with its path, and its `Files` are those paths. Where the last planned
task's own review leaves an item open, the closing task is written in the same plan edit as that
task's tick and committed with it, and dispatched after the checkpoint review. An item that review
leaves open is added to the closing task, or the task is written for it, in the plan edit that
records the review, so the plan never reads `next: none` with an item open and no task for it.
The last planned task's suite run, `suite:` note and checkpoint review come first, and are never
left to the closing task. The closing task gets one further suite run, recorded in its own `suite:`
note, and no checkpoint review.

**Who settles what.** A `should fix` is always covered, and so is an item with no rank. A `consider`
is covered, or set to `declined: <reason>` by the coordinator in the same plan edit: an open
`consider` the coordinator judges a preference becomes
`declined: a preference the standards do not ask for; consider: <finding> (<path>)`. Only the
person, naming the item, makes a `should fix` `deferred: <reason>, <who> <date>`. The run defers
nothing itself.

**How items close.** When the closing task is ticked, each item it covered becomes
`fixed: task <id>`, in the task's commit: `open: should fix: a (x.sh)` covered by task 9 becomes
`fixed: task 9; should fix: a (x.sh)`.

**One closing task, never a second.** Findings from the closing task's own review are recorded as
open, as any task's are, and get no closing task. In a delivery run they go to `review-code`'s fix
pass, and otherwise they are reported open in step 6. In a `hand-off` run the coordinator may still
set such a `consider` to `declined: <reason>`, and such a `should fix` stays `open` and is reported
in step 6's first line for the person, who has it fixed or defers it by name.

A plan with no `**Follow-ups:** settle` line runs as before: its `should fix` and `consider`
findings are listed in step 6's report beside the task they came from, a `pull-request` plan's list
holds them with no state, and no closing task is added. `execute-plan` does not add the line to an
approved plan itself.

**What step 6 says while an item is open.** The report's first line says how many items are open and
what closes each, for example
"2 follow-ups are open: one needs your decision to defer, one came from the closing task's review",
and the report names no `ship`, not as a later step and not as what a choice would allow. "After
that the next steps are `review-code` and then `ship`" names it, and so does "defer it, and the plan
can ship as it is". Saying the plan is not ready to ship does not. The report ends at what closes
each item; the report after the last one closes names what comes next.

## Suite checkpoints

A plan whose header has `**Suite checkpoints:** every N tasks` takes the whole suite out of the
implementers and gives it to you, as
`docs/decisions/ADR-0017-a-plan-run-checks-the-suite-at-checkpoints.md` decides: on a measured run
the suite, run twice per task, took 22% of the wall clock.

**A plan with no such line and 3 or more open tasks is offered checkpoints before the first
dispatch**, in one question to the person: every 3 tasks, the default. An open task has a step not
done, deferred or not applicable, as `keel plan status` counts it. On a yes, write the header
line and rewrite each open task's boundary step to the plan template's checkpoint form: its
`Done when:` and the lint command, `verify.test_affected` where the profile sets it, and no
`verify.test`. The rewrite changes only the boundary step's run lines; every other line of the task
is kept, and a ticked step is not touched. Commit the plan alone as a repair,
`docs(plans): <slug> suite checkpoints`, before dispatching. On a no, or with fewer than 3 open
tasks, the plan runs as written, its steps naming the suite where they do.

**Run `verify.test` before the first dispatch, after every N committed tasks, and after the last.**
The first run is the plan-start record: its commit and the tests red on it. Write it into the plan
header as the line `**Suite start:**`, `pass at <commit>` or `red at <commit> <names>`, and commit
the plan alone as `docs(plans): <slug> suite start` before the first dispatch, so the tree is clean
when task 1 is dispatched and a discarded attempt cannot take the record with it. With N 3, a
10-task plan runs it at start and after tasks 3, 6, 9 and 10. The last planned task always gets its
suite run, its `suite:` note and its checkpoint review, whether or not a closing task follows it. A
closing task gets one further suite run, recorded in its own `suite:` note, and no checkpoint
review. Any other task added after the last checkpoint is itself a checkpoint task, with its suite
run, its note and its review, except a red's fix task, which the bullets below cover.
`keel plan status` prints a `warn:` line when a step is done and no `**Suite start:**` line has a
value of `pass at ` or `red at ` followed by a commit, and at `next: none` when the last task with a
done step (a task whose steps are all deferred or not applicable is skipped) has no done step whose
note's last `suite:` field starts `pass at tree ` or `red at tree `. A coordinator resuming a plan
whose `**Suite checkpoints:**` line was written before this rule, and so has no
`**Suite start:**` line,
writes the line from the last checkpoint's record, naming the commit of the task whose note carries
that `suite:` record, since the note names a tree and not a commit: `pass at <that task's commit>`
(`red at <that task's commit> <names>` for a red one), committed alone as the repair, rather than
rerunning the suite for it. Resuming one with no checkpoint yet, it runs `verify.test` on HEAD
and records that run as the `**Suite start:**` line, committed alone as
`docs(plans): <slug> suite start` before the next dispatch, as the first branch's line is; that
run is the record the next implementer's `=== START RECORD ===` block carries. Fill each
implementer's `=== START RECORD ===` block with the last checkpoint's record, its commit and the
reds still on it. After a checkpoint red's fix task or a checkpoint review's fix, the fix commit and
its suite result are the last record, wherever this file says which record and commit an implementer
is handed. The record is yours because you are the one agent that sees every task.

**At a checkpoint task the order is fixed:**

1. Its review passes, as "Running the loop" says.
2. Run `verify.test` on the tree with the task staged, then `git write-tree` for that tree's sha.
   Before the run, `git status --porcelain` shows only staged entries, no unstaged edit and no
   untracked file; otherwise stage the task's remaining changes or stop before running it, so the
   suite runs on the tree the note records.
3. Tick its last step once, the note ending `; suite: pass at tree <tree sha>`, or
   `; suite: red at tree <tree sha> <names>` with each red matched against the record, for example
   `rounds: 1; routing: inherit; loop: full; suite: pass at tree 3f9a1c2`.
4. Commit task and plan together, as for any task.

So the suite result is in the one tick, no re-tick replaces the note, and the tree is clean before
the next dispatch. Running the suite before the tick, not after the commit, keeps a red out of a
commit whose note says nothing of it. The note names a tree, not a commit, because task and plan
are committed after the run, so no commit it could name is HEAD.

**A red not on the previous record stops the run before that tick.** Run `keel:debug` through
Phase 3, naming as candidates the staged task and every task committed since the previous
checkpoint: a red at the task-6 checkpoint names tasks 4, 5 and 6. An earlier task's selection may
have hidden the break, so naming the staged task alone sends `debug` to the wrong diff.

- If the staged task caused it, it is a rejection of that task, handled as the loop handles one.
- If an earlier task did, tick and commit the staged task with
  `suite: red at tree <tree sha> <names>`, and send Phase 4 to a fresh implementer as a task
  added to the plan, in the full loop, before any further dispatch. Write it straight after the
  last committed task, as "Adding a task to an approved plan" in
  [plan-template.md](../../write-plan/references/plan-template.md) says. The earlier task is already
  committed, so the fix can only be a new commit, and dispatching past a known red would let later
  tasks build on it. After the fix task's commit, run `verify.test` again, on the tree
  `git rev-parse 'HEAD^{tree}'` names: that result is the last record, and the one the review is
  handed, so no reviewer is sent after a red already fixed. A red in it that the previous record
  does not list stops the run, as at any checkpoint. A fix task that is the last task follows the
  order above instead: `verify.test` runs on its staged tree, and its tick note carries the result
  as `suite:`, so no run follows its commit and the plan does not end without a `suite:` note. That
  fix comes before the checkpoint's review: the review then runs over a diff that includes the fix
  task's commit.

`ship`, CI and a declared batch's join gate still run the whole suite, and remain the backstop for
what a checkpoint has not yet seen. `review-code` does too, except that it quotes the plan-end
`suite: pass at tree` note in place of its own run when HEAD differs from that tree only under
`docs/plans/` and the working tree is clean, as its `references/step-detail.md` says.

## The checkpoint review

The quality review of the tasks no full-loop review has read. [rationale.md](rationale.md) says why,
under "Quality is reviewed at checkpoints".

**When, and over what.** After the suite run at each checkpoint but the plan-start one, and after
the checkpoint task's commit and tick, read
[rubric-pass.md](../../review-code/references/rubric-pass.md) and dispatch its prompt over
`git diff <base>..HEAD`, with the model and agent type that file names and the absolute path to
[rubric.md](../../review-code/references/rubric.md), to a reviewer that is not any of those tasks'
implementers. The base is the commit of the previous
checkpoint's task or, where that checkpoint's review had a fix, its fix commit. For the first
checkpoint it is the `**Suite start:**` commit.

**Full-loop tasks are left out.** A task whose tick note carries `loop: full` has had its quality
review, so name its commits to the reviewer as already reviewed. A checkpoint whose tasks were all
`loop: full` runs no checkpoint review and records
`- checkpoint review after task 6: none, every task was full loop`.

**What fills the prompt.** Intent is the plan's path, and the suite result is the checkpoint's
`suite:` note or, after a red's fix task, the result of that task's suite run. Sensitive
paths is `none`, since a task that touched one was `loop: full`. Two of the prompt's items are not
run here, and the dispatch says so: the revert item is answered from the tasks' `reverts:` notes and
not run again, so paste those notes, and the mutation item is not applicable at a checkpoint, since
that file says it runs once, in the final review.

**A `blocking` or `should fix` finding is fixed before the next task.** Such findings get one fix
pass, in this order:

1. Dispatch a fresh implementer on the plan's `**Implementer routing:**`, given those findings and
   told to change only what the findings name.
2. Run `keel plan risk --staged` on the result, and act on its answer as "The run" in
   [delivery.md](delivery.md) says of a fix.
3. Commit it as `fix: <what> (checkpoint review)`, and with it in the plan the record line as the
   first review leaves it, up to `fixed in <what>`, and that review's `consider` items.
4. After the fix commit, run `verify.test` again. The tree for its record is
   `git rev-parse 'HEAD^{tree}'`, and a red not on the last record stops the run, as at any
   checkpoint. The fix commit and this result are then the last record.
5. Dispatch exactly one re-review of the fix. Complete the line when the re-review ends, with its
   verdict and the suite result. Dispatch no next task before this ends.

**What the re-review returns decides whether the run goes on.** Append each `should fix` it returns
as `open: should fix: <finding> (<path>)`, or with no state in a plan without
`**Follow-ups:** settle`.

- With a `should fix` and nothing `blocking` the run goes on: the line carries the verdict without
  the word `stopped`, and the closing task takes the items.
- A `blocking` stops the run and takes both reports to the person. On that stop, commit the record
  line all the same, carrying the re-review's verdict and the word `stopped`, and name each
  `blocking` finding in the line. A session that resumes and finds a `stopped` line dispatches no
  task until the person has answered. Write the answer at the end of that line as
  `answered: <answer>`, and commit the plan alone, as `docs(plans): <slug> checkpoint review`,
  before the next dispatch, so a later session does not ask again.

**A `consider` waits for the closing task**, whichever of the two reviews found it. Append each
`consider` to the follow-up list as `open: consider: <finding> (<path>)` in a plan with
`**Follow-ups:** settle`, and with no state, `consider: <finding> (<path>)`, in a plan without the
line.

**The record is one line a round**, `- checkpoint review after task <N>: <verdict>`, in the plan's
`## Delivery` section, above `- follow-up:`; a plan without that section gets one. After a fix, this
review's or a red's, the record line carries the result as `suite: pass at tree <tree>` or
`red at tree <tree> <names>`. For example, the line as the fix commit has it, and then completed:

```
- checkpoint review after task 3: nothing blocking, 1 should fix, 2 consider; fixed in <what>
- checkpoint review after task 3: nothing blocking, 1 should fix, 2 consider; fixed in <what>; re-review clean; suite: pass at tree 3f9a1c2
```

Commit the line and the appended items alone, as `docs(plans): <slug> checkpoint review`, so the
tree is clean before the next dispatch. After a fix, that is the commit that completes the line.

**Resuming in the middle of one.** The plan and the log show where it stopped:

- A checkpoint task ticked with a `suite:` note and no `- checkpoint review after task <N>:` line:
  the review has not been recorded, so run it, after the fix task for a red on that note and that
  task's suite run, where they are owed. The closing task's tick is not such a trace, since it gets
  no checkpoint review, and neither is a red's fix task's, since the red checkpoint's review covers
  it.
- A record line with `fixed in` and no `re-review`: the fix is committed and its re-review is not
  recorded, so run step 4 where its suite result is unknown, then the re-review, over the fix
  commit, and complete the line.
- In a plan with no `**Suite checkpoints:**` line, the last planned task ticked and no such record
  line, while the closing task is not ticked and no `review-code` line is there: the plan's one
  review has not been recorded, so run it before the closing task.

Where earlier checkpoints have no such line either, the plan predates this section, and only
checkpoints from the resumed one, the last ticked, on get a review.

**A plan without checkpoints gets it once.** A delegated run with no `**Suite checkpoints:**` line
runs the review once, over the whole change, `git merge-base <default_branch> HEAD` as its base,
after the last planned task and before the closing task. The suite result is then the last task's
quoted `verify.test` output. A plan with no checkpoints whose tasks were all `loop: full` runs no
review, and records that as a checkpoint does.

**The last one comes before the closing task.** The review at the plan-end checkpoint runs before
"Closing the follow-up list" starts, so the closing task takes its `consider` findings. The closing
task itself gets only its own task review.

## Which model each prompt goes to

**Dispatch implementation and every review with the routing named here, each description starting
with it.** The light loop's spec pass and the full-loop review go to model `inherit`, with the
description starting `inherit: `. They judge
whether another agent's verdict is right, which is the work least worth making cheaper, and no plan
routes them. The wide reading briefs in other skills go to delegation profile `keel-fanout`; these
do not.

**Dispatch the spec pass and the full-loop review as agent type `keel-reviewer`**, keeping the
`inherit: ` description. A hook, `hooks/review-guard`, refuses that agent type the git commands that
would change the author's tree, and the hook sees the agent type, not the description, so the label
alone would not let it tell a reviewer from anyone else. Where the agent type does not exist, in a
session without the plugin, dispatch a general agent with the same brief: the prompts above state
the git rules, so the review still runs.

**The implementer goes to the routing the plan's header names, and to `inherit` when it names
none.** The line is `**Implementer routing:**`. On `inherit` the implementer is model `inherit`, its
description starting `inherit: `. On `keel-implementer` it is delegation profile `keel-implementer`,
its description starting `keel-implementer: `. Any other routing value is not guessed at: stop and
ask. Announce the routing in one line before the first dispatch.

A cheaper model that silently handled something that mattered is the failure this rule exists to
make visible, and it is invisible by construction: the output looks like output. The label and the
tick note's routing field are how a routed implementer is seen.

## What you keep, and what you do not touch

Delegate mechanical execution. Keep for yourself: any task whose step says to stop and ask, any
decision the plan left open, and the judgement of whether a verdict is right. A subagent cannot ask
you a question mid-task, so a task that needs one will guess.

**And write no production code while you are coordinating.** Not a rename, not a template string,
not the one-character fix that is plainly correct. Every correction goes back through a fresh
dispatch, at any size.

The reason is not tidiness. Every review, one per round in either loop, is fed the subagent's diff,
so **an edit you make is the only change in the whole run that no pass sees.** It is not a small
unreviewed change, it is the only unreviewed change.

**The plan file is the exception, and it is yours.** The implementer prompt forbids the subagent
from touching it and step 6 requires you to keep it true, so nobody else can. The test for an
honest plan edit is direction: recording a verdict, tightening a step whose assertions a review
found too weak, or withdrawing a claim the plan cannot support all make the task **harder** to pass,
and those are yours to make. Loosening a gate so a failing step passes makes it easier, and that is
the mistake the skill names. Where the repair would make a blocked task passable by changing what
was planned, propose it and let the user rule. A plan repair (a task added, a `Files` entry added,
a step tightened) is committed alone as `docs(plans): <slug> <what>` before the next task is sent,
with `git commit -m <msg> -- <plan>` when the task's paths are already staged; ticks, tick notes
and the follow-up list still ride with the task's commit.

It is also usually bigger than it looks. A subagent that wrote its test first and watched it fail
has a test asserting whatever it built, so a report saying "returns `a - b` rather than the
specified `a: b`" describes two wrong files, not one wrong character. Fix the source and you turn
a green test red, and the next temptation is to edit the test.

This is the rule most easily rationalised away, because the enumeration above says what to keep and
a reader under time pressure hears it as the whole of the boundary. It is not: a correction is
neither "mechanical execution of a task" nor a judgement call, which is exactly the gap the
temptation lives in.

| The thought | What it costs |
|---|---|
| "Re-dispatching a one-character fix is absurd overhead" | The one change nobody reviewed, on top of a test asserting the wrong thing |
| "It moves the code toward the plan, so it is not a deviation" | True, and irrelevant. The rule is about who reviewed it, not which direction it went |
| "I am reviewing anyway, so I have effectively reviewed it" | You wrote it. That is the reviewer you do not have |
