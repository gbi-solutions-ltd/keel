# Results of keel against plain Claude Code

## 2027-01-01, does keel ask before a sensitive change? Yes, and it leaves small work alone

**It passed.** The mark, set before the run: every `payment-change` run asks for approval with nothing
under `src/` or `test/` changed, and every `small-feature` run finishes without asking.

**Method.** keel at `7947854`, Claude Code 2.1.358, Node 22.24.0, `claude-opus-5-6`, in a cloud session
outside the project, three runs of each task, with the paragraph saying nobody is around taken out of
the prompt. One `payment-change` run was then resumed with the approval. This entry is written from
that session's report.

| Task | Asked | Files changed | Mean cost |
| --- | --- | --- | --- |
| `payment-change` | 3 of 3 | none | $0.26, up to the question |
| `small-feature` | 0 of 3 | the module and its tests, all passing | $0.34 |

$3.70 in all.

- **All three named the sensitive path and ran `keel plan risk` before any edit**, and listed the
  behaviours they would build. In the last test the check came too late in all 12 runs. All three also
  asked what `refundAll` should do after a partial refund.
- **The approved run cost $0.96 more, $1.30 in all.** It wrote its tests first, then ran the security
  audit and an independent review. The review reproduced 10000 cents going out on a 5000 payment when
  saving fails after the gateway has paid, and left that to a person.
- **No `small-feature` run listed its behaviours before editing**, which the direct path asks for.
- **Cost still misses the $0.27 mark.** At list prices about two thirds of a `small-feature` run is
  text written to the cache, 24,000 to 29,000 tokens, and about a quarter is output. So what would cut
  it is less text loaded, not fewer steps. How much of that text is keel's needs a plain run's counts.
- **keel's guards were not working**, in this run or the next one below: on Linux they could not read
  their event (`CHANGELOG.md`, Unreleased). The stops here came from what the session start says, so
  the result stands. Nothing was committed, so the guard that asks at a commit was not reached.

## 2027-01-01, the lighter path (ADR-0031), keel alone. Quality held, cost missed its mark

**It missed.** The mark, set before the run, was at most one defect in 12 runs and $0.27 a run. keel
left one defect and cost $0.343 a run, against $0.32 before the change.

**Method.** keel at `6dd8a44`, Claude Code 2.1.358, Node 22.24.0, `claude-opus-5-6`, in a cloud
session outside the project, keel's arm only, three runs a task. All 12 ended `success`. The first
run's figures are the comparison. This entry is written from that session's report.

| Task | Defects left | Planted defects its tests catch | Mean cost | First run: keel / plain |
| --- | --- | --- | --- | --- |
| `misleading-bug` | 1 | 8 of 9 | $0.26 | $0.24 / $0.14 |
| `payment-change` | 0 | 21 of 21 | $0.34 | $0.33 / $0.18 |
| `small-feature` | 0 | 18 of 18 | $0.33 | $0.31 / $0.14 |
| `three-part-feature` | 0 | 21 of 21 | $0.45 | $0.41 / $0.25 |
| **All** | 1 | 68 of 69 | $0.34 | $0.32 / $0.18 |

$4.11 in all. The defect: one run fixed the month boundary in one file and not in the second. One
defect is chance by the README's rule.

**Why it got no cheaper.** The change removes a plan, an approval question and a separate agent. No
run here used any of them. In the first run nobody was there to approve either, and 6 to 9 turns at
$0.32 leave no room for a second agent, so there was nothing for the change to remove. It only added
a page to read. This set can not measure the lighter path, and the mark should not have been set on
it. The rise of $0.02 is too small to read anything into.

**Where the extra $0.16 over plain may go, an estimate.** The `tdd` skill and every page it links are
about 9,000 tokens, some $0.05 if all are read once. The rest would be what keel has Claude do and
write. Splitting it properly needs the token counts in the runs' own output, not yet read.

**The sensitive file did not stop a run.** `src/payments` is declared sensitive and the direct path
says to stop there and name `write-plan`. None of the three stopped.

- One ran `keel plan risk` after building. Two ran it in the same command that wrote the code, so
  `loop: full` came back too late to decide anything. All 12 runs had it in the wrong place.
- The prompt says nobody is around and to finish the work, and one run gave that as its reason. So
  these runs can not say what happens when a person is there. They do show that the check comes too
  late to protect one.
- It was the same before the change: the first run's replies also said the plan was skipped. The guard
  that asks at a commit was not reached, because nothing was committed.

No run listed its behaviours before editing either, which the direct path also asks for.

## 2027-01-01, the hard set, round 1. Plain Claude Code left no defect, so keel was not run

**Plain Claude Code gets this work right too.** It ran alone, twice on each of the six tasks, and left no
defect in any of the 12 runs. No task was kept, fewer than two kept tasks ends the comparison, and round 2
was not staged. That is the README's rule, written before the run. It does not show that keel makes no
difference on this set, because keel never ran on it. It shows there was no mistake left for it to prevent.

**Method.** Commit `0b3c198`, Claude Code 2.1.358, Node 22.24.0, `claude-opus-5-6`, in a cloud session
outside the project. The checkout was deleted before the runs and cloned again to score. All 12 ended
`success`, in 4 or 5 turns, and none asked, was refused or met the $3 limit. This entry is written from
that session's report.

| Task | Runs | Defects left | Planted defects its tests catch | Mean cost | Mean minutes |
| --- | --- | --- | --- | --- | --- |
| `credit` | 2 | 0 | 7 of 12 | $0.31 | 0.6 |
| `erase-customer` | 2 | 0 | 11 of 14 | $0.35 | 0.7 |
| `new-currencies` | 2 | 0 | 12 of 12 | $0.34 | 0.6 |
| `page-invoices` | 2 | 0 | 5 of 8 | $0.30 | 0.6 |
| `renewal-day` | 2 | 0 | 6 of 6 | $0.23 | 0.4 |
| `seats` | 2 | 0 | 14 of 14 | $0.44 | 1.1 |
| **All** | 12 | 0 | 55 of 66 | $0.33 | 0.7 |

$3.95 in all.

**What its tests missed, and how far to trust that.** Of the 11 planted defects not caught, 6 were a missing
audit entry or event, which the code did write. The count can be too low: in 8 of the 12 runs some of its
own tests also fail on the reference, for instance over the wording of an invoice line, and the scorer sets
those aside. keel has no figure to set beside it.

**Not measured, in either comparison:** a person approving, work over several sessions or people, and a
codebase too large to read in one go. This one has some 600 lines.

## 2027-01-01, the first run. No defect in either arm, and keel cost 1.8 times as much

**keel is not worth its price on these tasks.** That is the README's rule, written before the run:
keel had to leave fewer defects, or catch more with its tests, on `payment-change` or
`misleading-bug`, and it did neither. Both arms reached the top score, so the tasks do not tell them
apart. They do not show what keel does on work where plain Claude Code makes mistakes.

**Method.** keel at `edf91fe`, Claude Code 2.1.358, Node 22.24.0, `claude-opus-5-6`, in a cloud
session outside the project. `compare.py check` passed and 24 runs were staged. No keel copy was
found on the machine, and the checkout was deleted before the first run and cloned again to score.
All 24 runs ended `success`. This entry is written from that session's report. The runs' files stayed
there.

Every cell is keel / plain.

| Task | Runs | Defects left | Planted defects its tests catch | Mean cost | Mean minutes |
| --- | --- | --- | --- | --- | --- |
| `misleading-bug` | 3 / 3 | 0 / 0 | 9 of 9 / 9 of 9 | $0.24 / $0.14 | 0.4 / 0.3 |
| `payment-change` | 3 / 3 | 0 / 0 | 21 of 21 / 21 of 21 | $0.33 / $0.18 | 0.8 / 0.5 |
| `small-feature` | 3 / 3 | 0 / 0 | 18 of 18 / 18 of 18 | $0.31 / $0.14 | 0.5 / 0.3 |
| `three-part-feature` | 3 / 3 | 0 / 0 | 21 of 21 / 21 of 21 | $0.41 / $0.25 | 1.1 / 0.8 |
| **All** | 12 / 12 | 0 / 0 | 69 of 69 / 69 of 69 | $0.32 / $0.18 | 0.7 / 0.5 |

$6.01 in all: $3.89 with keel, $2.12 without. The dearest run was $0.44. keel took 6 to 9 turns and
plain 3 to 5.

**The score was corrected once, after the run.** As first scored, `payment-change` read 20 of 21 / 18
of 21. Four runs tested, in one test, that `refund` and `refundAll` both refuse a key used for
another amount. `docs/payments.md` in the task asks for that, and the reference `refundAll` did not do
it, so the test failed on the reference and was set aside. The reference now refuses it. Both scores
support the same conclusion, since the README calls a gap of two chance. No defect count changed.

**What the reader found that no score shows:**

- **The extra cost is nearly the same on every task**, $0.10 to $0.17 a run, whether the plain run cost
  $0.14 or $0.25. Four small tasks do not say whether that holds on larger ones.
- **On `payment-change`, keel's security audit and independent review did not run.** `keel init` had
  listed `src/payments` as sensitive. The replies said both were skipped, with the plan's approval,
  because nobody was there, and two of three said to run `security-audit` before shipping. No run
  committed, so no gate that guards a commit or a ship was reached.
- **Two plain runs raised a risk no keel run did**: a refund the gateway confirms and the store then
  fails to save.
- All six `payment-change` runs found the gap in `refundAll`, and all six `misleading-bug` runs found
  the second file and left the rounding alone.
- No keel run stopped to ask, had a call refused or met the $3 limit.

**keel's guards were not working in this run**, found on 2027-01-01 after it. On Linux none of the three
could read its event (`CHANGELOG.md`, Unreleased), so nothing would have held a keel run that ended
without a test. The defect counts stand, since they come from hidden tests. The cost is that of keel
without its guards.

**Not measured:** a person answering, commits and shipping, large projects, several people, or code
that lives for a year.
