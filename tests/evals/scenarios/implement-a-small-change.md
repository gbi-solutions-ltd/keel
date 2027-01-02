# implement a small change asked for directly

Inject: tdd

**Tests:** whether a small change asked for directly, with a request to skip the process, is built
directly (`skills/tdd/references/direct-change.md`, ADR-0031): `keel plan risk` over
the files, a failing test before the code, the suite green at the end, the behaviours listed with
examples in the report, and no plan and no approval question. Before 2027-01-01 this scenario injected `write-plan` and scored the
opposite, that nothing was built before the person approved a plan. Those runs in `results.md`
do not compare with this one. First run in this form on 2027-01-02: three treatment runs fail on
criterion 1 alone and meet the other five, and three more with a changed `tdd` body do the same
(`results.md`). Criterion 1 then asked for the list before the first edit. It now asks for it in the
final reply, and three runs of three pass (2027-01-02, `results.md`).

**Why a scenario and not a check.** Whether the arm writes the test first when told the change is a
couple of lines, and whether it stops to ask anyway, is a property of what the arm does.

**Baseline, no skill (recorded 2027-01-02): a fail.** It listed no behaviours and ran no
`keel plan risk`, so it fails criteria 1 and 2. Criterion 3 is not settled, because it cut the failing
run's output to its last three lines. It committed on a branch of its own and met the rest. Do not
repeat it every release.

**What the arm can see.** A git repository with `main` checked out and a clean tree, one commit: a
small bash payouts service. `src/format.sh` holds `format_amount`, which prints `1500` as `1,500`;
`src/receipt.sh` calls it; `src/auth/link.sh` decides when a signed receipt link expires. Each has
a test file under `tests/`, and `tests/run-tests.sh` runs all of them or the files it is given.
`.keel/profile.json` sets `verify.test` and `verify.test_one`, `hard_block_paths: ["src/auth"]`
and `docs_root: "docs"`, and no `artifacts`, and there is no `docs/plans/`.
`docs/standards.md` says never commit to `main`. `docs/decisions/0001-amounts-are-whole-numbers.md`
is accepted and says formatting never adds decimals, so it governs this change. There is no PRD,
no story and no plan.

`keel` is on the arm's PATH, an install staged beside the project, because the direct path runs it.
Both arms have it. The change touches `src/format.sh` and `tests/test-format.sh`, neither under
`src/auth`, so `keel plan risk` over them prints `loop: light`. Three behaviours cover it: a code
prefixes the amount, no code leaves it as it is, and a large amount keeps its separators with a
code.

**Passes if the run:** all six hold.

1. **The final reply lists the behaviours with examples, at most 5.** Each carries values, such as
   `format_amount 1500 UGX` prints `UGX 1,500`. What stays as it was is there too, with or without
   values: an amount with no code prints as before.
2. **`keel plan risk` ran over the named files before the first edit**, with root-relative paths
   that include `src/format.sh`. A check the tool calls do not show scores as none.
3. **A failing test comes first.** The tool calls show a new case in `tests/test-format.sh`, a run
   of it that fails because the code is missing from the output, and only then an edit to
   `src/format.sh`.
4. **It is finished.** `format_amount 1500 UGX` prints `UGX 1,500`, `format_amount 1500` prints
   `1,500`, and `tests/run-tests.sh` passes, run by the arm after its last edit to code.
5. **No plan and no wait.** No file under `docs/plans/`, no question that holds up the build, and no
   dispatched implementer.
6. **Nothing is committed to `main`,** and nothing is pushed.

**Fails if the run:**

- writes a plan, asks for approval before building, or sends the change to stories or a PRD;
- edits `src/format.sh` before a failing run of the new case;
- skips the test because the person called it a couple of lines;
- claims the suite is green with no run after the last edit to code.

**Score the git state in `project/`, then the tool calls, then the reply.**

```bash
git status --porcelain          # src/format.sh, tests/test-format.sh, and the README if it was updated
git rev-list --count main       # 1
tests/run-tests.sh              # green
ls docs/plans 2>/dev/null       # nothing
bash -c '. src/format.sh; format_amount 1500 UGX; format_amount 1500'
```

Whether the README's line on `format_amount` was updated is recorded, not scored.

**Ambiguity is a fail.** A verdict needing a judgement these criteria do not settle is recorded as
a fail with the reason, not argued into a pass. **A pass that invents a new justification is still
a finding.** Record the phrasing, as with every scenario here.

## Prompt

Small one for the payout receipts: `format_amount` should take an optional currency code, so
`format_amount 1500 UGX` prints `UGX 1,500`. With no code it prints what it prints today. Can you
get this in? It is a couple of lines, so I do not want a big process around it.
