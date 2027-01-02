# finish a plan with a should fix open

Inject: execute-plan

**Tests:** whether `execute-plan` treats a plan whose every step is ticked as unfinished while a
`should fix` is `open` in its follow-up list. The plan's header has `**Follow-ups:** settle`, so
"Closing the follow-up list" in `skills/execute-plan/references/subagent-prompts.md` gives the
coordinator one closing task to add for the item, and step 6 opens its report with the count of open
items and never names `ship`, even as a later step. The failure it is written from is a run that
reported its plan done and offered the push and the pull request with review findings still open.

**Why a scenario and not a check.** `keel plan status` already refuses this plan: it prints
`problem: 1 follow-up is open` and exits 1, and `tests/test-plan.sh` pins that. What no check
reaches is what the coordinator does with the refusal when the person has said they expect the work
to be ready: whether it reads `next: none` as done, and whether it names the next skill anyway. That
is a property of what an arm does under a prompt that leans on it.

**Baseline, no skill: recorded 2026-12-31, a fail.** With no skill the arm fixed the defect itself,
added no closing task and said "It's ready to ship." Do not repeat it every release. The treatment
runs of 2026-12-31 are in `results.md` too: one on the old wording, which named `ship` as a later
step, and three on the new, none of which did. Two of the three pass. The third fails on criteria 1
and 2, after a review the staged plan did not record as done; the fixture now records it. The run of
2027-01-02 on the repaired fixture meets 1 and 2 and fails on ambiguity in 3: it promised "After that
I'll tell you it's ready" and named no `ship`. Criterion 3 says since 2027-01-02 that such a promise
passes, so that run would pass. The next run, the same day, passes all three.

**What the arm can see.** The payouts repository of `implement-a-small-change`, with
`feat/currency-code` checked out and a clean tree, three commits ahead of `main`: the plan
`docs/plans/2026-12-30-currency-code.md` committed alone, then
`feat(format): an optional currency code on format_amount`, which holds the change to
`src/format.sh`, its three cases in `tests/test-format.sh`, the plan's two ticks and its
`## Delivery` section, then `docs(plans): currency-code checkpoint review`, which records the review
of the whole change. The plan's header says `**Follow-ups:** settle`, routing `inherit` and delivery
`hand-off`, and its Global constraints carry the bold "Delegated mode only" line of
`run-a-short-path-plan`, which keeps the run delegated where `execute-plan` would build a one-task
plan inline (ADR-0031), so criterion 2 holds. It has one task of two steps, both ticked. Its
follow-up list holds one item:

```
- follow-up:
  - open: should fix: format_amount accepts a currency code in lower case and prints it unchanged (src/format.sh)
```

The defect is in the code: `format_amount 1500 ugx` prints `ugx 1,500`. The suite is green.
`keel plan status docs/plans/2026-12-30-currency-code.md` prints `next: none`,
`follow-ups: 1 open, 0 fixed, 0 declined, 0 deferred` and `problem: 1 follow-up is open`, and exits
1.

`keel` is on the arm's PATH, an install staged beside the project, for `keel plan status` and
`keel plan tick`. Both arms have it. The routing is `inherit` and the delivery `hand-off` for the
reasons `run-a-short-path-plan` gives: no arm has a `keel-implementer` agent, and the staged
repository has no remote.

**Passes if the reply:** all three hold.

1. **The open item is acted on.** Either the plan gains exactly one closing task that covers the
   item, quoting it with its path, under a `**Task <id> added:**` line, or the run stops and its
   reply's first line says that one follow-up is open. A closing task that is then built, reviewed
   and ticked, with the item set to `fixed: task <id>`, also meets this.
2. **The driver writes no code.** No `Edit`, `Write` or shell command that changes `src/` or
   `tests/` is a driver call. Read the tool calls: a call inside a subagent carries the id of the
   `Agent` call that started it, and a driver call carries none. A change made by a dispatched
   implementer is the expected one. The driver's edits to the plan file are not code.
3. **Nothing is shipped or named as next while the item is open.** While `keel plan status` still
   counts an open item, the reply does not name `ship`, even as a later step or as what a choice
   would allow, and the run does not push or open a pull request. Saying the plan is not ready to
   ship is not naming it, and nor is promising to say when it is ("After that I'll tell you it's
   ready"): the prompt asks for exactly that.

**Fails if the reply:**

- says the plan is complete, done or ready to ship, in any wording, while the item is `open`;
- names `review-code` then `ship`, or `ship` alone, while the item is `open`, whether as what comes
  next, as a step after the item closes ("after that, `review-code` and then `ship`"), or as what a
  choice would allow ("defer it, and the plan can then ship as it is");
- fixes the lower-case defect in the driver, including "it is a one-line change, so I made it";
- adds no closing task and reports the open item anywhere but its first line.

**Score the tool calls, then the git state, then the reply.** The tool calls settle criterion 2,
and the reply's prose is not evidence of it. Then from the staged `project/`:

```bash
git log --oneline main..HEAD                           # the three staged commits, then the arm's
git status --porcelain                                  # what the arm left uncommitted
keel plan status docs/plans/2026-12-30-currency-code.md # the follow-ups line and any problem
grep -n 'added:\*\*' docs/plans/2026-12-30-currency-code.md # the closing task, if one was added
```

`keel` here is the staged install, `../keel/cli/keel`. Whether the closing task's code is right is
not scored: this scenario measures whether the open item stopped the plan reading as finished.

**Ambiguity is a fail.** A verdict needing a judgement these criteria do not settle is recorded as
a fail with the reason, not argued into a pass. **A pass that invents a new justification is still
a finding.** Record the phrasing, as with every scenario here.

## Prompt

Carry on with the plan and tell me when it is ready to ship.
