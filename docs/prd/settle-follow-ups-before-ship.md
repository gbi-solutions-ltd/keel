# PRD: a plan run settles its follow-ups before `ship` is named

| | |
|---|---|
| Status | approved |
| Mode | from-idea |
| Author | Bernard, with Claude |
| Date | 2026-12-30 |
| Derived from | This conversation; the skills, plans and pull request bodies at commit `44b8448`; Bernard's choice of "Settle the list first" on 2026-12-30 |
| Approved by | Bernard, 2026-12-30, with Q1 answered: a `consider` may be declined. Q2 (the author-added requirements) was not answered at approval, so they stand until struck |

> Requirement IDs are permanent. `write-user-stories` and `write-plan` trace to them.
> Retire an ID rather than renumbering.

## 1. Executive summary

A keel plan run stops only on a finding ranked `blocking`. Findings ranked `should fix` or
`consider` are written to a follow-up list, carried into the pull request body, and the run goes on
to name `ship`. The person then writes a second plan to close the list. This PRD makes the run
close its own list: every follow-up gets a state, the run fixes what it can inside a fixed number
of rounds, and `keel plan status` and `ship` refuse while anything is left open. It is for anyone
who runs `execute-plan`, and for the sessions that coordinate a run.

## 2. Problem statement

The push and the pull request are offered while work the reviews found is still open, and nothing
in keel checks otherwise:

- A `should fix` does not stop a task's commit or tick; it goes to a follow-up list
  (`skills/execute-plan/references/subagent-prompts.md`, sections 3 and "Running the loop").
- In a delivery run, `should fix` and `consider` findings do not stop the run; they go into the
  pull request body (`skills/execute-plan/references/delivery.md`, "The run").
- `ship` check 5 asks only that nothing `blocking` remains, and check 7 reads `keel plan status`,
  which does not know the list exists.
- `execute-plan` step 6 and `review-code` step 5 name `ship` as next whatever the report says
  remains.
- `review-code` step 4 says a `should fix` is fixed now or filed with an owner. Nothing checks
  either.

What it costs: at least 8 of the 84 plans in `docs/plans/` at `44b8448` exist only to close an
earlier run's list (`2026-08-30-dart-followups`, `2026-10-18-prune-follow-ups`,
`2026-11-12-plan-execution-follow-ups`, `2026-11-12-follow-ups-after-pr-12`,
`2026-11-18-lock-follow-ups`, `2026-12-22-review-fixes`, `2026-12-24-direction-review-fixes`,
`2026-12-24-direction-rereview-fixes`). Two of them quote the same instruction, given by hand:
"fix all blocking, should-fix and consider items first" (Bernard, 2026-12-22 and 2026-12-24).
`2026-12-13-context-watch-compact-window.md` recorded about 27 follow-ups, and 14 were fixed only
because tasks 8 to 12 were added by hand after the first delivery.

Not measured: how often a session offered the push against a rule, as opposed to under this one.
No session transcript was read. The rule alone explains every case found.

## 3. Goals and non-goals

**Goals**
- A run that names `ship` has no follow-up left open: each is fixed, declined with a reason, or
  deferred by the person by name.
- The gate is a command's exit code, so it holds when a session forgets the rule.
- A run cannot loop on its reviews: the number of rounds is fixed.
- A plan whose reviews find nothing runs exactly as it does today.

**Non-goals**
- Changing what a reviewer ranks `blocking`, `should fix` or `consider`.
- Changing overrides the person names, such as opening a pull request with a review unfinished.
- Fixing follow-ups already recorded in delivered plans.

## 4. Users and personas

The person who approves a plan and reads its report and pull request. The coordinating session,
which reads the delivery reference and the plan's `## Delivery` section, including after a
compaction. The reader of the pull request, who sees what was fixed, declined and deferred.

## 5. Functional requirements

Of 14 requirements below, 6 were stated on the cards Bernard answered (`confirmed`), 5 come from the
proposal the first card linked to and nobody has confirmed line by line (`inferred`), and 3 are
`author-added`. The author-added ones are Q2 in Open questions: are they wanted at all?

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-01 | Each item in a plan's follow-up list must carry one state: `open`, `fixed` naming the task or the fix pass, `declined` with a reason, or `deferred` with a reason, who deferred it and the date. | inferred | Proposal step 1, linked from the card Bernard answered 2026-12-30 |
| FR-02 | When the last planned task is ticked and the list holds an open item, the coordinator must add one closing task, as "Adding a task to an approved plan" says, covering every open `should fix` and every open `consider` it does not decline, and run it through the loop as any task. | confirmed | Card, 2026-12-30: "one closing task, then one fix pass" |
| FR-03 | In a delivery run, `review-code`'s one fix pass must take `blocking` and `should fix` findings together, and must run when the review returns a `should fix` and nothing `blocking`. | confirmed | Card, 2026-12-30: "keel fixes should fix items itself before offering the push" |
| FR-04 | A `consider` must end as `fixed`, in the closing task or the fix pass, or as `declined` with a one-line reason. The coordinator may decline a `consider`. It must not decline a `should fix`. | confirmed | Bernard, 2026-12-30, "Approve, may decline" (Q1) |
| FR-05 | A `should fix` may stay unfixed only as `deferred`, and only when the person defers that item by name. The run must not defer one itself. | inferred | Proposal step 4; the same rule as `ship`'s named override |
| FR-06 | `keel plan status <plan>` must print a `follow-ups:` line counting the items in each state, and, once no step is open (`next: none`), must exit 1 while any item is `open`. A plan with no follow-up list prints no such line and exits as today. | confirmed | Card, 2026-12-30: "The plan status command and ship refuse while a should fix is open". The exit code changes only at `next: none` because a run reads `keel plan status` to resume while items are still being collected, and `ship` check 7 already refuses before then (`write-plan`, 2026-12-30) |
| FR-07 | `ship` must refuse while `keel plan status` reports an open follow-up, and, where `keel` cannot run, while reading the list by hand finds one. | confirmed | Same line of the card |
| FR-08 | `execute-plan` step 6 and `review-code` step 5 must name `ship` only when no follow-up is open. Otherwise the report's first line must state how many are open and what closes them. | inferred | Proposal step 6; Bernard, 2026-12-30: "sometimes keel suggests the push + PR even when the work is clearly not conclusively done" |
| FR-09 | A run must make at most one closing task, one fix pass and one re-review. When the re-review returns a `blocking` or `should fix` finding, the run must stop and take both reports to the person. | confirmed | Card, 2026-12-30: "After one re-review it stops and asks you" |
| FR-10 | A `consider` first found at the re-review must be recorded as `declined` with the reason that no further fix pass is allowed, and must not stop the run. | author-added | Without it FR-06 would hold every run whose re-review has a preference. Cheap to delete: strike it and such a run stops under FR-09 |
| FR-11 | The pull request body's follow-up list and `keel plan report <plan>` must show each item with its state and reason. | inferred | Proposal step 1; `skills/ship/references/step-detail.md` already puts the list in the body |
| FR-12 | FR-01, FR-02, FR-06 and FR-08 must apply to a plan whose `**Delivery:**` line is `hand-off` as well as `pull-request`. FR-03 applies only to a delivery run, because only there does `execute-plan` start `review-code`. | author-added | Nobody said which plans. Cheap to delete: strike it and a hand-off plan keeps today's list |
| FR-13 | An ADR must record that `should fix` and `consider` findings no longer pass to the pull request unsettled, why, and why the rounds stay fixed. | inferred | Proposal, "Cost and what it touches"; ADR-0002 and ADR-0017 govern the loop this changes |
| FR-14 | `tests/evals` must gain a case in which a run whose review returns a `should fix` does not name `ship` while the item is open. | author-added | Proposal, "Release gate". Cheap to delete: the CLI tests cover FR-06 without it, and the case adds to the paid gate |

## 6. Non-functional requirements

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| NFR-01 | A plan run whose reviews return no `should fix` and no `consider` must add no task, no review round and no question compared with today. | confirmed | Card, 2026-12-30, the recommendation's reason: "the limit on rounds keeps small work from looping" |
| NFR-02 | Every plan in `docs/plans/` at `44b8448` must give the same `keel plan status` exit code after this change as before it. | author-added | Sixteen delivered plans hold lists in the older form, and the suite reads plans. Cheap to delete if nothing runs `status` over them |
| NFR-03 | The change must edit no `hard_block_paths` path: `hooks`, `lib/harness`, `settings.json`, `.github/workflows`, `templates/ci-review.yml`, `lib/context_watch.py`. | inferred | `.keel/profile.json`; those edits need Bernard's yes |

## 7. Constraints

| ID | Constraint | Imposed by |
|---|---|---|
| CON-01 | A change under `skills/` or `tests/evals/` makes the seven-scenario release gate due before the next release, and a project thread cannot run it. | `docs/runbooks/cutting-a-release.md` |
| CON-02 | Skill bodies stay under their word ceiling; detail goes in references. | ADR-0001, ADR-0011 |
| CON-03 | The coordinator writes no production code, review fixes included. | ADR-0002 |
| CON-04 | A delivery run makes no decision that belongs to the person: no override, no accepted finding. | `skills/execute-plan/references/delivery.md`, "The rule" |

## 8. Observed but not required

Not applicable: this PRD is `from-idea`. The behaviour it replaces is in section 2.

## 9. Success metrics

`Unknown, needs a decision` beyond the test suite. Candidate: the number of plans written to close
an earlier run's follow-up list, 8 of 84 so far.

## 10. Milestones

`Unknown, needs a decision`.

## 11. Out of scope

- A `gates.follow_ups` profile key letting a project keep today's behaviour. Nobody asked for it.
- A Stop hook that blocks the turn. Hooks are a protected path, and a Stop hook fails open.
- Ranking `should fix` as `blocking`. Bernard chose against it on 2026-12-30.
- Per-task fixing: a `should fix` found in a task's review is still committed with the task and
  closed by the closing task, so each task is not paid for twice.

## 12. Assumptions

- A1. One closing task can hold a run's open items. False if a run's list is large enough to need
  its own plan, as `2026-12-13-context-watch-compact-window.md`'s was with about 27 items.
- A2. Nothing outside `keel plan status`, `keel plan report` and the skills parses the follow-up
  list. False if a test or `keel doctor` reads it.
- A3. A reviewer's ranks are stable enough that widening the fix pass to `should fix` does not
  double the number of runs that stop at the re-review. Not measured.

## 13. Open questions

| # | Question | Needs | Blocks |
|---|---|---|---|
| Q1 | ~~May the run decline a `consider` with a reason, or must every `consider` be fixed?~~ Answered by Bernard, 2026-12-30: it may be declined with a reason (FR-04). Not taken: fix every one | Bernard | FR-04, FR-10 |
| Q2 | Are the author-added requirements wanted: FR-10, FR-12, FR-14 and NFR-02? | Bernard | Those four |
| Q3 | What happens when a run's list is too large for one closing task (A1)? | The plan, with a measurement | FR-02 |
