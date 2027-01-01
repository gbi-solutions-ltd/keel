# Idea: unhobble keel for current models

| | |
|---|---|
| Raised by | Bernard, 2026-12-12, from Anthropic's "Unhobbling agent harnesses" (Lance Martin, claude.dev, 2026-12-08) |
| Status | agreed 2026-12-12 by Bernard, widened to items 1, 2 and 5 built and 3 and 4 measured: `docs/prd/unhobbling-keel.md` |
| Recommendation | Build something smaller: one reviewer instead of a spec pass and a quality pass in the full loop. Leave quality review, delegation and skill text as they are |
| Next | `docs/prd/unhobbling-keel.md`, approved 2026-12-12 |

## The problem

keel is believed to make delivery slower and costlier than plain Claude Code, and the article
suggests the structure added for older models is now part of that cost.

**Evidence.** `Unknown, and nobody could name one.` Asked on 2026-12-12, Bernard named no run since
0.28.0's speed fixes. The last measured runs, the postal client's
`2026-11-09-tax-codes-and-bank-accounts` and this repository's 2026-11-11 plan
([plan-execution-speed.md](plan-execution-speed.md),
[plan-execution-speed-2.md](plan-execution-speed-2.md)), describe keel before the changes those
records made, so they say nothing about keel as it is now. The pressure behind this record is the
same as [proportional-ceremony.md](proportional-ceremony.md)'s, client turnaround, and that one is
still asserted rather than measured.

**Measured the same day.** Bernard then named a current run as evidence: payments-api
`docs/plans/2026-12-12-m1-foundation.md`, run on keel 0.31.0. See "Measurement" below. It shows where
keel's cost goes. It still doesn't show whether keel is slower than plain Claude Code, because
nothing was compared.

## What was asked for

"Based on this Anthropic article, how do we best enhance keel's capabilities?" The answer proposed
five changes, and Bernard asked to shape them:

1. Measure first: an execute-plan eval arm that records cost.
2. One final review instead of a spec and a quality review after each task.
3. Delegation no longer the default in `execute-plan`.
4. Shorter, less prescriptive skill text: goal, why, completion criteria.
5. A check on whether context-watch and the handoff file are worth their cost.

The article's claims, as summarised from the page: remove verification rituals and intermediate
review steps; avoid mandatory delegation and fixed sub-agent roles; prescribe steps only where order
or completeness matters; avoid boosters; show real resource limits; measure score and cost before
and after. Its numbers come from the authors' own toy support-desk benchmark, with anti-patterns
they planted themselves.

## The case against

**Strongest argument for not building this at all.** keel's own measurements already contradict
the article's largest lever. In the postal client's run, spec review was 15% of wall clock and
quality review 3%. The cost was implementers (63%) and full-suite runs (22%), and both have since
been addressed (ADR-0017, suite checkpoints; reviewers no longer re-run `verify.test`). The reviews
also did real work: 23% of November tasks needed a second round, so cutting them would trade a small
saving for missed defects. In the article's benchmark, by contrast, the extra review found nothing.
Changing keel's process because of a toy benchmark, with no current run showing a problem, is change
for its own sake. And keel's discipline skills target a failure the article doesn't discuss: a model
reasoning its way out of a rule under deadline pressure.

**Alternatives**

| Option | What it costs | Why not this |
|---|---|---|
| Do nothing | Nothing now. If the belief is right, keel stays slower than it needs to be, unseen | Leaves the client pressure unanswered and unmeasured, as it has been since 2026-10-16 |
| Do it manually | One real plan run on 0.31.0 through `keel plan report`, plus its transcript read for time and tokens per phase. An afternoon | None. This is the recommendation |
| Buy it | Run the article's `/doctor prompt-audit` over `skills/` | It audits text against generic patterns and can't see keel's eval arms or measured costs. Usable as a list of candidates, not as a decision |
| Build something smaller | One eval arm per proposed change, run before and after | Only worth it once a measurement points at a change. Until then it measures cuts nobody has shown are needed |

Variants of the idea, ranked by how much a measurement could support them:

| Variant | What a measurement would have to show |
|---|---|
| Per-task review down to one final review | Review time and tokens a large share of a run, and second rounds rarely finding anything a final review would miss |
| Inline as the default, delegation when worthwhile | Implementer re-orientation (fresh context per task) a large share of the 63% |
| Shorter skill bodies | Skill and brief text a large share of tokens per dispatch, or eval arms passing at the shorter length |
| context-watch / handoff | Handoffs written and not read. One instance: on 2026-12-12 the session-start hook pointed at a `.keel/handoff.md` describing the 0.30.0 session, after 0.31.0 had shipped |

**Assumptions this rests on**

| Assumption | True if | How we would know | Checked? |
|---|---|---|---|
| keel is still materially slower than plain Claude Code | A current run's overhead beyond the implementation work is large | `keel plan report` on a 0.31.0 run, against the same task done plainly | Partly. Reviews and the coordinator are about a third of tokens and a tenth of wall clock (Measurement). No plain comparison |
| The article's findings carry over from support tickets to code delivery | Removing structure keeps eval scores while costing less | Before and after eval arms, scored and costed | No |
| Per-task review is now dead weight | Second rounds stop catching defects | Rework findings in a current run | Split. Spec pass: 14 of 14 COMPLIES, found nothing. Quality pass: 7 of 7 found should-fix items, one blocking |
| Current models no longer need keel's discipline text | Pressure arms pass without it | Baseline arms with the skill removed | No. ADR-0001 and the gate measure the reverse case |

## What the system says

| Finding | Evidence | What it means for the idea |
|---|---|---|
| The skills already avoid boosters | A count over `skills/` on 2026-12-12 found 0 uses of MUST, NEVER, ALWAYS, IMPORTANT or CRITICAL | The article's boosters advice is already met |
| Rules carry their reasons | Each skill's `references/rationale.md` | Already meets "say when they apply and why" |
| Review is already proportional | `skills/execute-plan/references/subagent-prompts.md` "Which loop a task gets": the light loop has one spec pass and no per-task quality review | Variant 1 is partly built. The remaining gap is the full loop on hard-block paths, which should stay |
| Tiering rigour was considered and rejected | `docs/decisions/ADR-0007-rigour-is-tiered-by-what-the-code-does.md` | Any cut to TDD or review has to meet ADR-0007's reopening condition |
| Delegation is the default | `docs/decisions/ADR-0002-delegated-execution-default.md#Delegated becomes the default mode`, `docs/decisions/ADR-0002-delegated-execution-default.md#The coordinator writes no production` | This is the article's "mandatory delegation". It can't be measured yet (next row) |
| No eval arm exercises fan-out, and the batched-task arm is outside the gate | `tests/evals/README.md:240`; `tests/evals/results.md` (the 0.31.0 gate, "What the gate does not cover") | A change to delegation can't be checked against keel's own evals yet |
| Eval results record cost per arm | `tests/evals/results.md`, "Cost" in each gate entry | Before and after comparison, as the article advises, is already possible for the covered skills |
| context-watch warns at 70% and denies tools at 85% | `lib/context_watch.py#WARN_PCT = 70`, `lib/context_watch.py#STOP_PCT = 85`, `lib/context_watch.py#"permissionDecision": "deny"` | A hard limit used as a backstop, which the article endorses. The open question is whether the handoff gets read |
| The measurement tool exists and has not been used for this | `bin/keel:3369` (`keel plan report`); proportional-ceremony.md status: "the measurement itself is not taken" | The cheapest next step is already built |

## Measurement, 2026-12-12

payments-api, `docs/plans/2026-12-12-m1-foundation.md`, keel 0.31.0, Opus 5.5 everywhere
(implementer routing `inherit`), 800k context window. Source: `keel plan report` on that plan, and
the coordinator session `bafd6efa` with its subagent transcripts in a separate Claude profile's
project directory. Scripts: `measure.py`, `refine.py`, `impl.py`, run read-only from a scratchpad.
Only the plan-execution part is counted. The 18 discovery and inventory subagents before the plan
are excluded.

**Shape.** 14 of 24 tasks done, 05:15Z to 12:03Z: 408 minutes, about 29 per task, the same as
the postal client's 29 in November. 9 tasks ran the full loop, 5 the light loop. 6 tasks took 2 or 3
rounds. Tasks 5a, 5b and 7a were added mid-run from review findings. One compaction, at about 08:00.

**Tokens**, input-equivalent: input + 1.25 × cache write + 0.1 × cache read + 5 × output. These are
standard price ratios, not a price.

| Who | Dispatches | Agent minutes | Share of tokens |
|---|---|---|---|
| Implementers | 16 | 368 (267 active, 101 idle gaps over 5 min) | 61% |
| Coordinator | 1 | 416 span | 27% |
| Spec review | 14 | 25 | 6% |
| Quality review | 7 | 14 | 4% |
| Re-review | 5 | 12 | 2% |

**Wall clock.** Dispatches run one at a time, so the clock is mostly implementers. Reviews of every
kind took 51 minutes, about 12%. The largest single wait was one question to Bernard (osv-scanner,
task 4): 55 minutes, which also accounts for 59 of the implementers' idle minutes.

**Inside implementers.** 76% model time, 16% scoped `vitest` runs (213 runs, 58 minutes, mostly
Testcontainers integration tests), 4% lint, typecheck and build. Only 2 full-suite runs: ADR-0017's
checkpoints held.

**What each review found.**

- Plan review, before the run: 9 blocking findings.
- Spec review: 14 of 14 COMPLIES on the first pass. Not one finding changed the tree.
- Quality review: 7 of 7 reported should-fix items. Task 9's was blocking: an idempotent replay
  racing the original post fails with `InsufficientFundsError` in the ledger. Task 5's found the RLS
  self-test missing superusers. Tasks 5b and 7a came from quality findings.
- Re-review: 4 FIXED, 1 NOT FIXED. Task 8's crypto fix could be bypassed through WHATWG URL
  dot-segment parsing (`%2e%2e`), which the implementer had reported as fixed.

**What it means.** The article's claim that per-stage review is redundant holds for the spec pass
and fails for the quality pass. On payment, ledger and crypto code, the quality pass and its
re-review found the defects that mattered, at 6% of tokens. The spec pass cost about the same and
changed nothing in this run. Delegation and skill text can't be judged from one run: the
coordinator's 27% is the price of delegating, and no run without delegation exists to compare.

**Limits.** One run, partly done, in a high-risk domain where most tasks took the full loop. The
spec pass exists to catch a report that lies about what ran, and one clean run can't show that this
never happens. Implementer spans include time idle between fix rounds.

**Measured since.** The merged reviewer and the inline/delegated pair were run three times each
on 2026-12-12: `tests/evals/results.md`, "the merged full-loop review and inline execution,
measured". The merged prompt caught as often as its control on both arms. Its cost per round was
higher on the planted-defect arm, where every control spec pass caught the defect itself.
Re-run on 2026-12-13 with a defect no behaviour names (`tests/evals/results.md`, "the merged review
on a defect only the quality questions reach"): every control spec pass answered COMPLIES, both
prompts caught the defect 3 of 3, and the merged round cost $0.3069 against $0.5454, so the bar is
met. But the merged reviewer ranked the defect lower, blocking once and should fix twice, where the
control's quality pass called it blocking every time, and the loop does not stop a tick on a should
fix: counted as gate stops, the merged reviewer stopped it in 1 of 3 rounds and the control in 3 of 3.
Section 3 then defined `blocking` as a correctness bug in what the diff ships, and a re-run that day
(`tests/evals/results.md`, "the merged review's blocking rank, re-run") ranked the defect blocking
in 3 of 3, at $0.3169 a round, with the other two merged arms still catching 3 of 3.

## Open questions

1. ~~Where do time and tokens go in one plan run on 0.31.0?~~ Answered by the Measurement above,
   for one run.
2. Against what does keel lose? The same feature done in plain Claude Code, timed, or the client's
   anecdote? Without a comparison, a measured run shows where cost goes, not whether it is too much.
3. ~~Where would the spec pass's one job, checking the report against the tree and re-running the
   `Done when:` command, go once it is merged?~~ Moved to the PRD as Q1, defaulting to the merged
   reviewer's brief (FR-03).
4. ~~Does the light loop keep its spec pass?~~ Yes, unchanged: Bernard, 2026-12-12. PRD FR-04.
5. ~~Is the full loop on `hard_block_paths` exempt from any cut?~~ Yes: loop selection is unchanged
   and quality review stays. PRD FR-06 and CON-02.

## Recommendation

**Build something smaller.** In the full loop, one reviewer instead of two: fold the spec questions
into the quality pass. It saves up to about 6% of tokens and 25 minutes over 14 tasks, which is
small, and it touches nothing that found a defect. Keep per-task quality review. Leave delegation,
skill text and context-watch unchanged, since this run gives no evidence for changing them. The
real cost is implementer model time (76% of their minutes), and nothing in the article addresses
that. Next: `write-prd` for the merge, if agreed.

## Not decided here

How the merged reviewer's brief is worded, the inline/delegated threshold, any skill
word budget (ADR-0001 holds), and whether to adopt `/doctor prompt-audit` as a recurring check.
