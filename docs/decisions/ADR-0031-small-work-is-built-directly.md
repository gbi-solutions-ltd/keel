# ADR-0031: Small work is built directly

| | |
|---|---|
| Status | accepted |
| Date | 2027-01-01 |
| Deciders | Bernard Tebandeke, choosing "Lighten small work" on a summary of this approach |
| Requirements | none: the comparison with plain Claude Code of 2027-01-01 |
| Supersedes | none |
| Amends | [ADR-0002](ADR-0002-delegated-execution-default.md), on the default mode of a short plan |
| Amended by | none |

## Context

- Plain Claude Code left no defect in 24 of 24 runs over ten tasks with clear requests, in one
  session, on up to about 600 lines. keel ran on four of those tasks, also with no defect, at 1.8
  times the cost (`tests/evals/compare/results.md`).
- A three-task plan met every criterion both ways, and delegated cost $1.60 against $0.75 inline,
  then $1.73 against $0.68 in a repeat (`tests/evals/results.md`).
- "Implement X" led to a written plan, an approval question, a separate implementer and a spec pass,
  whatever the size of X.

Not measured: a person approving, work over several sessions or people, and large codebases.

## Decision

1. **A change asked for directly is built directly, by `tdd`**, when it has at most 5 behaviours and
   `keel plan risk` finds no sensitive file. Nobody is asked to approve the behaviours. The
   report lists them, each with an example. Anything larger or sensitive goes to `write-plan` as before.
2. **A plan of up to three tasks with no sensitive file runs inline by default.** Every other plan
   is delegated. An inline task whose staged change turns out sensitive gets the full loop's review
   before its commit.
3. **Requirements, stories and plans are for work that spans sessions or people, or when asked
   for.** A new product or a large feature still meets the `write-prd` gate, which the person can
   decline.

4. **The session start names the sensitive paths** from `hard_block_paths`, so they are known before
   the first edit. A check the model has to run came back too late in all 12 runs of the first test.

The guards, the security audit, `review-code` and `ship` are unchanged.

## Alternatives considered

**Cut keel to its hooks.** Rejected: it removes parts neither comparison tested.

**Change nothing until long work is tested.** Rejected: the evidence on small work is clear, and
this does not touch long work.

**Inline at any length.** Rejected: only three-task plans were measured.

## Consequences

- On a small change nobody approves the behaviours first, so a misread request shows in the result.
- More rests on `hard_block_paths` being right. ADR-0030 drafts it for new projects; a project that
  has none gets the direct path for every change of 5 behaviours or fewer.
- An inline task with no sensitive file has no review of its own: `review-code` reads it at the end.
- `write-plan` has no behavioural scenario, because `implement-a-small-change` now measures `tdd`.
  Since 2027-01-02 `plan-from-open-stories` is one.

## Verification

Run on 2027-01-01, keel's arm on the four tasks of `tests/evals/compare/`, three runs each. The mark,
set before it, was at most one defect in the 12 runs and $0.27 a run. **Cost missed it**: one defect,
and $0.343 a run (`tests/evals/compare/results.md`).

- Those tasks never used a plan, an approval or a separate agent, so they could not show a saving.
- No run checked for a sensitive file before it edited one, and none listed its behaviours first.
  With a person there, this path could build a sensitive change that used to wait for approval.

Point 4 was added for the second finding. Second test, 2027-01-01, its mark set before it: with no word
in the prompt about nobody being around, three runs of `payment-change` each ask for approval with no
file under `src/` or `test/` changed, and three runs of `small-feature` each finish without asking.
**It passed**, three of three on both. The cost mark is still missed: `small-feature` was $0.34 a run.

Point 1 first asked for the list before the build. No recorded small change wrote one: six of six runs
on 2027-01-02, under two wordings, went straight to the test (`tests/evals/results.md`). So it was moved
to the report, where the last three runs already gave it. What that gives up: a misreading is caught
after the code is written, not before.
