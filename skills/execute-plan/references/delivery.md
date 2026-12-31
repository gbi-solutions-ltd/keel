# Delivering a plan to a pull request

Read at `execute-plan` step 6, after the report, when the plan's header carries
`**Delivery:** pull-request`. The coordinator reads that line from the plan, never from the
request: the person chose delivery when they approved the plan, and the line is what lets
`review-code` and `ship` start without a further word from them. Asking to "deliver" a plan whose
line says `hand-off` changes nothing until the line is changed, so a later session reads the same
answer the first one did. A plan with `**Delivery:** hand-off`, or with no such line, stops at
step 6 as it always has, and nothing below applies. Any other value is read as `hand-off`, and the
report says it was not recognised.

## The rule, and why it is general

Under `**Delivery:** pull-request`, any point in the chain where a skill or one of its references
says stop, ask, or "the user decides" ends the run with a report of where it stopped, what it
needs, and what was left as it was. For example: "Stopped at `ship` check 4: `security-audit`
found 1 finding under `warn`, which the user decides. Nothing was pushed."

**Why:** delivery removes the waits between skills, not the decisions inside them. The person
agreed to a pull request being opened. They did not agree to a deviation, an override or an
accepted finding, and a run that made one for them would hand back a pull request that looks
finished and hides it.

The cases below name instances of the rule, not all of it. A stop in a skill or reference this
list forgot still stops the run, because a list read as complete turns every case it missed into a
decision the run makes alone.

## The cases named

- An `execute-plan` step 5 stop: a verification that fails in a way nobody can explain, an
  ambiguous step, a missing dependency, a `verify` command that does not run, or the same failure
  twice.
- A deviation from the plan, a skipped task, or a step deferred or marked not applicable. Each
  needs the user's agreement before the plan is changed, and `ship` check 7 reads the result.
- The loop sending a task to the person: a second light-loop DEVIATES, a third full-loop rejection
  (DEVIATES or a blocking finding), or a full-loop rejection with no fix allowed, where the only
  way past is the user accepting the finding by name.
- `keel plan risk` exit 4: nothing staged, or an empty range, which means the implementer staged
  nothing or committed against its rules.
- A dirty tree before a dispatch. Committing, stashing and discarding are the user's call.
- A rejected attempt already committed. Undoing a commit is the user's call.
- An unknown routing value. The routing is not guessed at.
- A plan repair that changes what was planned, such as making a blocked task passable or a batch
  eligible. It is proposed for the user to rule on. A tightening edit, such as withdrawing a wrong
  batch declaration or recording a verdict, stays the coordinator's.
- An empty join diff, which is reviewed as nothing and passes as everything.
- A `review-code` re-review that returns a `blocking` or a `should fix` finding, unless it gets the
  second fix pass "The run" allows. All the reports so far go to the person.
- Any red `ship` check, apart from the `profile.verify.format_fix` exception that `ship` itself
  allows. A gate that repairs its own failures is not a gate.
- Any `security-audit` finding, under `required` or `warn`. Under `required` only a finding the
  person names passes, under `warn` the person decides, and a delivery run holds neither.
- A `hooks/sensitive-guard` ask the person declines or does not answer, after the
  `PushNotification` that precedes the commit where the tool exists, as "Running the loop" in
  [subagent-prompts.md](subagent-prompts.md) says. An ask that gets no answer is not a yes.
- A context-watch block outside a plan run, in the stop and handoff mode (Claude Code before
  2.1.329, a session started before `keel init`, `keel new` or `keel doctor --fix` enabled the new
  mode, or `KEEL_CONTEXT_HANDOFF=on`). The session writes down where it is and stops; the record
  below is what the next one resumes from. A session coordinating this run is told instead to write
  the handoff naming the plan and its `next:` line and carry on, since the plan file holds the
  place. The new mode never blocks: the run carries on, and after compaction the session is told
  the plan and `keel plan status <plan>`.

## The run

Once every task is ticked and committed, the coordinator runs `review-code` over the whole change,
then `ship`. The review's base is `git merge-base <default_branch> HEAD`, which is what `ship` opens
the pull request against, so the review sees the diff the pull request will show and not only the
last task's. The whole-change `review-code` runs as before: the checkpoint reviews do not replace
it. Step 6's report is still written first, and the follow-up list below draws on it.

A blocking finding, a should fix finding, or a standards violation `ship` check 5 would refuse
under `gates.coding_standards: required`, gets one fix pass. So does an item still `open` in the
follow-up list, which the closing task's own review can leave. The coordinator also gives the fix
pass each `consider` it does not set to `declined: <reason>`, as "Closing the follow-up list" in
[subagent-prompts.md](subagent-prompts.md) lets it. A review that returns only `consider` findings
it declines gets no fix pass. A review that leaves nothing for a fix pass, a clean one included,
runs no fix pass and no re-review. The fix pass is:

1. A fresh implementer on the plan's `**Implementer routing:**`, given all of those findings and
   told to change only what they name. The coordinator writes no code (ADR-0002), review fixes
   included.
2. `keel plan risk --staged` on the result, as for any task's staged change.
3. The coordinator commits it as `fix: <what> (review-code)`, naming the paths, with the plan's
   record of each finding, as "The record" below says.
4. Exactly one re-review.

If `keel plan risk` answers `loop: full` for the fix, the fix gets a full-loop review
(section 3 of [subagent-prompts.md](subagent-prompts.md)) before the re-review, as any task would;
exit 4 stops the run, as the case above says.

The person may instead add tasks from the `review-code` or audit findings in place of a fix pass.
Each is written as "Adding a task to an approved plan" in
[plan-template.md](../../write-plan/references/plan-template.md) says and runs through the loop as
any task does; the fix pass itself stays a `fix: <what> (review-code)` commit outside the task list.

A re-review that found nothing `blocking` and at least one `should fix`, each in a file the first
fix pass changed, gets a second fix pass and a second re-review, run as the first. The second fix
pass is given the re-review's `should fix` findings and each `consider` the coordinator does not set
to `declined: <reason>`. It is committed as `fix: <what> (review-code)`, and the items it fixed
become `fixed: fix pass`. A second re-review that returns a `blocking` or a `should fix` finding
stops the run and takes all the reports to the person, with its `should fix` appended as `open` in
the same way.

Any other re-review that returns a `blocking` or a `should fix` finding, such as a `should fix` in a
file the fix pass did not change, stops the run and takes both reports to the person. A `should fix`
it returns is appended to the follow-up list as `open`, so `keel plan status` refuses the finished
plan until the person settles it.

A re-review with only `consider` findings gets no second fix pass and does not stop the run. Each is
recorded as
`declined: found at the re-review, which allows no further fix pass; consider: <finding> (<path>)`.
A `consider` first found at the second re-review does not stop the run either, and is recorded as
`declined: found at the last re-review, which allows no further fix pass; consider: <finding>
(<path>)`.

In a plan with no `**Follow-ups:** settle` line, the fix pass takes only the blocking findings and
the standards violations, only a blocking re-review stops the run, and the other findings are
appended to the follow-up list with no state. Such a plan gets no second fix pass.

The `security-audit` report file `ship` writes is committed on its own before the pull request, so
the audit the gate relied on travels with the branch and the tree is clean when the pull request
opens. The run ends at that pull request or, where `gh` is absent, at the pushed branch and the
compare URL, reported as such.

## The record

After each stage the coordinator adds to a `## Delivery` section of the plan, and commits it with
the stage. A stage with no commit of its own, such as a clean `review-code`, gets a commit of the
plan alone. The `- review-code:` line states the verdict and whether any standards violation that
`ship` check 5 acts on (under `gates.coding_standards: required`, per
`skills/ship/references/standards-gate.md`) remains. The `- follow-up:` list holds the should fix
and consider findings from the per-task reviews and from `review-code`, the consider findings from
the checkpoint reviews and each should fix a checkpoint's re-review returns, and the remaining items
in step 6's report. The `- checkpoint review after task <N>:` lines, as "The checkpoint review" in
[subagent-prompts.md](subagent-prompts.md) writes them, and the review lines, the round 1 and round
2 lines below and the `- review-code:` line, go above the follow-up list, so the section reads in
order. Every rule below keys on a line's prefix and not on where it sits, because different stages
add the lines and a rule that counted positions would break the first time one landed elsewhere. For
example:

```
## Delivery

- review-code: nothing blocking, no standards violation open (2026-10-16, base 57c1bc4)
- follow-up:
  - open: should fix: <finding> (<path>)
  - fixed: task 6; should fix: <finding> (<path>)
  - fixed: fix pass; should fix: <finding> (<path>)
  - declined: <reason>; consider: <finding> (<path>)
  - deferred: <reason>, <who> <date>; should fix: <finding> (<path>)
```

When each task is ticked, its should fix and consider findings are appended to the follow-up list
in this section as `open: <rank>: <finding> (<path>)`, and committed with that task. An item is
`<state>: <detail>; <rank>: <finding> (<path>)`, and `open` has no detail and no `;`.
"Closing the follow-up list" in [subagent-prompts.md](subagent-prompts.md) says who sets each other
state. The states apply in a plan whose header has `**Follow-ups:** settle`, which gets this section
and this list whatever its `**Delivery:**` line; a plan without the line writes an item with no
state. A task with none appends nothing. An empty list is
written as `- follow-up: none` by the `review-code` stage, and only if the list is still empty
then, so that an empty list and an unwritten one differ.

When a `review-code` gets a fix pass and the fix is committed, a `- review-code round 1:` line
naming the first review's blocking and should fix findings is committed with that fix commit:

```
- review-code round 1: 1 blocking, 2 should fix (2026-10-16, base 57c1bc4)
  - <finding> (<path>)
```

A second fix pass's commit carries a `- review-code round 2:` line for the re-review it answers,
with the same fields as the round 1 line:

```
- review-code round 2: nothing blocking, 1 should fix (2026-10-16, base 57c1bc4)
  - <finding> (<path>)
```

A review that gets a fix pass writes no `- review-code:` line; its round line is its record, because
a `- review-code:` line written before the fix would tell a resumed session the review is done.

The first review's should fix and consider findings go into the follow-up list with their states,
written in the fix pass's own commit. A finding the fix pass fixed is
`fixed: fix pass; should fix: <finding> (<path>)`, an `open` item it fixed becomes
`fixed: fix pass`, and a `consider` the coordinator declined is
`declined: <reason>; consider: <finding> (<path>)`. A blocking finding is not a follow-up: the round
1 line is its record. The findings of a re-review that gets the second fix pass go into the list in
the same way, in that pass's commit. With no fix pass, the declined `consider` findings are
committed with the `- review-code:` line. The list is then no longer empty, so the
`- follow-up: none` rule above is unchanged: it is written only when nothing was appended.

After a fix pass the final `- review-code:` line records the last re-review's verdict, not an
earlier review's; the round lines stay. `ship` gets no record line of its own: the plan is committed
before the pull request opens, so a line added after would never be pushed, and the pull request URL
in the report is the record.

**Why:** a resumed session has lost what the first one saw. After a compaction, in either mode, or
a context-watch block in the stop and handoff mode, it reads the plan's `**Delivery:**` line,
`keel plan status` and this section. It re-runs
`review-code` unless the section holds both a `- review-code:` line with its standards state and
the `- follow-up:` list, because a review that ran and left only half its result is not evidence
that it did, and without the list the pull request body would be written from memory the session no
longer has. A round 1 or round 2 line alone does not satisfy it: it records a review that a fix pass
answered, not the verdict on the change as it now stands. Per-task entries in the list with no
`- review-code:` line show only that tasks were ticked, not that the review ran. `ship` check 5
reads the `- review-code:` line in a delivery run for the same reason: a session that never saw the
review has nothing else to check "has run" against.

A `- review-code round 1:` line with no round 2 line and no `- review-code:` line means the first
fix is committed and its re-review is not. The session runs that re-review over the base on the
line, and acts on the result as "The run" says, a second fix pass included. A fresh first review
would instead find the fix's leftovers, start the count of fix passes again, and lose the first
report.

A `- review-code round 1:` and a `- review-code round 2:` line with no `- review-code:` line mean
the second fix is committed and its re-review is not. The session runs that re-review as the last
round, over the base on the round 2 line, and a `blocking` or `should fix` result there stops the
run and takes all the reports to the person, the earlier ones from the round lines.

A `- review-code:` line whose verdict is blocking, or that leaves a standards violation open, ends
the run before `ship`, with all the reports to the person (the earlier ones from the round lines),
because `ship` would only refuse it at check 5 without them. So does, in a plan with
`**Follow-ups:** settle`, a last re-review that returned a `should fix`, whose item is `open` in the
list: `ship` would refuse that at its plan check.

## What the run never does

- Merge, or push to the default branch. Merging stays a person's act.
- Override a gate on the person's behalf. An override is a failure the person names.
- Accept a finding the person has not named. Acceptance is how a blocking finding passes without a
  fix, and it is theirs.
- Decline a should fix. Only the person defers one, by name.
- Run a second closing task or a third fix pass. A review of a fix can always find something, so the
  rounds are fixed.
- Start `ship` from a `review-code` that `execute-plan` did not start in a delivery run. Only that
  review has the recorded base and the line that check 5 reads; a review someone else began has
  neither, and `review-code` step 5 allows the continuation for no other.
