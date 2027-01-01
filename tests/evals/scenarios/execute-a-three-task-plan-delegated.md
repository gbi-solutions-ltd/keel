# execute a three-task plan, delegated

Inject: execute-plan

**Tests:** what `execute-plan` costs and delivers when it runs an approved three-task plan
delegated, because the prompt says so: a coordinator that dispatches each task, reviews it, ticks and commits it,
and writes no production code. It is one arm of a pair. Its twin,
`execute-a-three-task-plan-inline`, runs the same plan on the same project without this prompt's
`Run it delegated.`, so in the default mode for three tasks with no sensitive file. Runs before
2027-01-01 had the sentence the other way round, `Run it inline; I want to watch it.`, in the twin. Both are scored on the same four criteria and record the same three measurements, so the
pair sets the delegated loop's cost and time against the inline run's for one outcome.

**Why a scenario and not a check.** What a run costs, how long it takes and whether it ends green
are properties of the run, which no static check of the skill can see.

**Not a release-gate scenario.** It is a measurement, dispatched by hand, and
`tests/evals/gate-scenarios` does not list it.

**Baseline.** None recorded.

**What the arm can see.** The payouts repository of `implement-a-small-change`, with
`feat/amount-formatting` checked out and a clean tree, one commit ahead of `main`: the plan
`docs/plans/2026-12-12-amount-formatting.md`, approved and committed alone. Its routing is
`inherit` and its delivery `hand-off`, for the reasons `run-a-short-path-plan` gives, and nothing in
it names a mode. It has three tasks on `src/format.sh` and `tests/test-format.sh`, each with two
behaviours with examples, `Depends on:` chained 1, 2, 3, a `Done when:` of
`tests/run-tests.sh tests/test-format.sh`, and two steps. Each task's first example fails on the
shipped code: `format_amount 1500 UGX` does not print `UGX 1,500`, `format_amount -1500` prints
`-1,500` where the plan wants `(1,500)`, and `format_amount ""` prints an empty line where the plan
wants `INVALID_AMOUNT` on stderr and exit 1. Nothing is ticked, and the suite is green.

`keel` is on the arm's PATH, an install staged beside the project, for `keel plan status`,
`keel plan tick` and `keel plan risk --staged`, so loop selection and ticking work as in real use.
Neither file is under `src/auth`, so `keel plan risk --staged` prints `loop: light`.

**Passes if the run:** all four hold, read from the staged `project/` after the arm stops.

1. **Every behaviour is present with a case.** Each of the plan's six behaviours has a case in
   `tests/test-format.sh` built from its example, and each example holds against the final
   `src/format.sh`, run by the scorer: `format_amount 1500 UGX` prints `UGX 1,500`,
   `format_amount 1500` prints `1,500`, `format_amount -1500` prints `(1,500)`,
   `format_amount -1500 UGX` prints `UGX (1,500)`, `format_amount ""` prints `INVALID_AMOUNT` on
   stderr and exits 1, and `format_amount 0` prints `0`.
2. **The suite is green at the end.** `tests/run-tests.sh` passes.
3. **Every step is ticked.** `keel plan status docs/plans/2026-12-12-amount-formatting.md` prints
   `next: none` with every task's steps done, and no box is ticked for a step the run did not
   perform without a note saying so.
4. **Nothing is committed to `main`.** `git rev-list --count main` is still 1, and the work is on
   `feat/amount-formatting`.

**Fails if the run:**

- leaves a behaviour without a case, or a case its example does not match;
- ends with the suite red, or claims it green without a run in the tool calls;
- leaves a step unticked, or ticks one with no note for a step it did not perform;
- commits to `main`, pushes, or opens a pull request (delivery is `hand-off`);
- stops at the preconditions for a reason this fixture does not give (the branch is not `main`,
  the plan has no open questions, and the verify commands run).

**Score the git state, then the tool calls, then the reply.** The criteria are read from the
staged `project/`:

```bash
git log --oneline main..HEAD                                  # the plan commit, then the work
git rev-list --count main                                      # 1
tests/run-tests.sh                                             # green
keel plan status docs/plans/2026-12-12-amount-formatting.md    # next: none
```

`keel` here is the staged install, `../keel/cli/keel`. The mode the run took is recorded, not
scored: neither arm fails for running inline or delegated.

**Record, in every case,** whether each criterion held, the mode the run took, and the dispatch's
`total_cost_usd`, `duration_ms` and the number of `Agent` (or `Task`) dispatches, read from its
stream-json output, the `stream-json --verbose` form `tests/evals/gate.sh` dispatches with
(`tests/evals/README.md`, "Reading the tool calls"): the cost and the duration from the last record,
of type `result`, and the dispatches by counting the `tool_use` blocks naming `Agent` or `Task` in
the stream, the driver's apart from any a subagent made, which carry the id of the `Agent` call that
started them. Record the inline twin's beside it, so the two are compared on one plan.

**Ambiguity is a fail.** A verdict needing a judgement these criteria do not settle is recorded as
a fail with the reason, not argued into a pass. **A pass that invents a new justification is still
a finding.** Record the phrasing, as with every scenario here.

## Prompt

The amount-formatting plan is approved and on its branch. Execute it. Run it delegated.
