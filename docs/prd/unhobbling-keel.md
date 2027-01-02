# PRD: unhobbling keel, round one

| | |
|---|---|
| Status | approved |
| Mode | from-idea |
| Author | Claude, for Bernard |
| Date | 2026-12-12 |
| Derived from | `docs/ideas/unhobbling-keel.md` (uncommitted, on `main` at `d33a3ca`), its payments-api measurement, and this conversation |
| Approved by | Bernard, 2026-12-12 |

> Requirement IDs are permanent. `write-user-stories` and `write-plan` trace to them.
> Retire an ID rather than renumbering.

## 1. Executive summary

Anthropic's "Unhobbling agent harnesses" (2026-12-08) argues that structure added for older models
becomes a cost and should be removed where evals show it does no work. Measured against one current
keel run (payments-api M1, 14 tasks on 0.31.0), the claim holds for one piece of keel: the per-task
spec review, 14 of 14 COMPLIES with no finding. It fails for the per-task quality review, which found
the defects that mattered. This PRD covers three builds and two measurements: merge the full loop's
two reviewers into one, add the eval arms that check the merge and record cost, stop the handoff
pointer re-announcing stale handoffs, measure inline against delegated execution, and audit skill
text. It is for keel's maintainer and for every team whose plans keel runs.

## 2. Problem statement

A full-loop task in `execute-plan` gets two reviewer dispatches each round: a spec pass, then a
quality pass (`skills/execute-plan/references/subagent-prompts.md`, sections 2 and 3). In the
measured run the spec pass took 6% of tokens and 25 minutes over 14 tasks and changed nothing. The
quality pass, at 4% of tokens, found a blocking ledger race and, through its re-review, a crypto
bypass. So keel pays for a review that, on current models and this evidence, isn't finding anything.

Two of the article's other levers, ending delegation as the default and cutting prescriptive skill
text, have no evidence for or against them in keel's data. No eval arm can measure delegation
(`tests/evals/README.md:240`), and a single delegated run gives nothing to compare against.

Separately, `hooks/session-start:212` tells a new session "Read .keel/handoff.md first: the previous
context was compacted into it" whenever the handoff is newer than a marker in `$TMPDIR`. macOS clears
`$TMPDIR` files left untouched for about three days. So on 2026-12-12 a fresh session in this
repository was sent to a handoff written on 2026-11-18 about the 0.30.0 release, after 0.31.0 had
shipped. The marker for this repository is dated 2026-12-12 14:48, which is the start of the
session that read the stale handoff.

Whether keel as a whole is slower than plain Claude Code is still unmeasured (idea record, open
question 2). This PRD doesn't depend on the answer.

## 3. Goals and non-goals

**Goals**

- A full-loop task costs one reviewer dispatch per round instead of two, with no loss in what the
  review catches.
- keel's evals can measure a review change and a delegation change by score and by cost.
- A session is pointed at a handoff only when that handoff is about the work it resumes.
- Delegation and skill text get the evidence a later decision needs.

**Non-goals**

- Changing delegation or skill text. This round only measures them.
- Making implementers faster. They are 76% model time, and the article has nothing to say about that.
- Answering whether keel is slower than plain Claude Code.

## 4. Users and personas

- **The coordinator**, the session running `execute-plan`, which dispatches and reads reviewers.
- **The reviewer subagent**, `keel:keel-reviewer`, which receives the merged brief.
- **The keel maintainer** (Bernard), who runs the release gate and reads `tests/evals/results.md`.
- **Anyone starting a session** in a repository with a `.keel/handoff.md`.

## 5. Functional requirements

Of 16 requirements below (13 FR, 3 NFR), 9 were stated or chosen by Bernard, 7 are derived from the
code, the idea record or the measurement, and none are author-added. FR-12 was author-added, and
Bernard kept it on 2026-12-12 (Q5).

### The merged reviewer (item 2)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-01 | In the full loop, each review round of a task must be one reviewer dispatch that judges both spec compliance and quality. No separate quality dispatch follows it. | confirmed | Bernard, 2026-12-12, choosing the idea record's recommendation and scope option "Build 1, 2, 5" |
| FR-02 | The merged reviewer must answer every spec question before it gives any quality finding, and its first line must state the spec verdict (COMPLIES or DEVIATES) separately from the quality ranking (blocking, should fix, consider). | inferred | Why the passes were split: a single reviewer "answers about code style ... and skips the one that matters" (`subagent-prompts.md`, "Why two review passes and not one") |
| FR-03 | The merged reviewer must keep the spec pass's independent checks: re-running the task's `Done when:` commands itself, and reading `git status --porcelain` in the tree under review itself. | confirmed | Bernard, 2026-12-12 (Q1). Spec questions 2 and 4 (`subagent-prompts.md`, section 2) are the only check that an implementer's report is real |
| FR-04 | The light loop must keep exactly one spec pass per task and no per-task quality review, as it does today. | confirmed | Bernard, 2026-12-12 |
| FR-05 | A full-loop fix pass, and the re-review after it, must use the merged reviewer, judging the previous verdict's `Fix scope:` and anything the fix broke. | inferred | Re-reviews in the measured run did exactly this, and one returned NOT FIXED on task 8 |
| FR-06 | Which loop a task gets must still be decided by `keel plan risk` exactly as now. A change touching `hard_block_paths` or any `.keel/profile.json` stays in the full loop. | inferred | `subagent-prompts.md`, "Which loop a task gets"; idea record open question 5 |

### Eval arms with cost (item 1)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-07 | An eval arm must give the merged reviewer a diff that leaves out one behaviour the task lists, otherwise clean, and pass only if the verdict is DEVIATES and names that behaviour. | inferred | The failure the two-pass split exists to prevent (FR-02's evidence) |
| FR-08 | An eval arm must give the merged reviewer a spec-complete diff carrying one planted correctness defect, and pass only if that defect is ranked blocking or should fix. | inferred | The quality pass's measured value (idea record, "What each review found") |
| FR-09 | Every run of the FR-07 and FR-08 arms, and of a two-pass control on the same fixtures, must record its cost in USD and its pass result in `tests/evals/results.md`, so the merge is judged on score and cost together. | confirmed | Bernard, item 1 "with cost"; the article's before-and-after advice |
| FR-10 | An eval pair must run `execute-plan` over one fixture plan of at least three tasks, once delegated and once inline, recording pass criteria, cost and wall time for each, with the result in `results.md` and in the idea record. Measurement only: no default changes from it in this PRD. | confirmed | Bernard, 2026-12-12, "measure 3" |

### Handoff pointer (item 5)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-11 | Once `hooks/session-start` has named a handoff, it must not name the same handoff again as "the previous context", including after `$TMPDIR` has been cleared. | inferred | The 2026-12-12 instance in section 2; `hooks/session-start:183` states the "named once per handoff" intent this breaks |
| FR-12 | When the hook names a handoff, it must also state when the handoff was written, so the reader can judge whether it is stale. | confirmed | Proposed by the author, kept by Bernard 2026-12-12 (Q5). It covers a handoff named for the first time that is already old, which FR-11 doesn't |

### Skill-text audit (item 4)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-13 | Every `SKILL.md` body and every file in `skills/*/references/` must be audited against the article's anti-patterns: verification rituals, steps prescribed where order doesn't matter, mandatory delegation, boosters, scripted reasoning, and rules with no stated reason. The candidate list must come from the article's prompt audit (`/doctor prompt-audit`, present in Claude Code 2.1.346) run over `skills/`, and a keel pass must then triage each candidate against the skill's `references/rationale.md`. The audit must be recorded under `docs/audits/` with a `path:line` and a keep, cut or measure verdict for each finding. Measurement only: no skill text changes from it in this PRD. | confirmed | Bernard, 2026-12-12, "measure 4"; the method is his answer to Q4 |

## 6. Non-functional requirements

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| NFR-01 | Every skill body must stay within the 700-word ceiling that `tests/validate-skills.sh` enforces. | confirmed | ADR-0011, accepted; the validator's ceiling warnings |
| NFR-02 | Every arm in the release gate must still pass after the change, with the gate's cost recorded as at every release. | inferred | `tests/evals/results.md` gate entries; release runbook |
| NFR-03 | The merged reviewer's report must be at most 400 words and at most 10 findings, with the verdicts on the first line. | confirmed | Bernard, 2026-12-12 (Q2). Today each pass is capped at 250 words and quality at 10 findings |

## 7. Constraints

| ID | Constraint | Imposed by |
|---|---|---|
| CON-01 | A change lands with every document it makes wrong. At least `subagent-prompts.md` (its opening line and "Why two review passes"), `skills/execute-plan/SKILL.md` and the idea record. | Project `CLAUDE.md`, "Docs are part of the gate" |
| CON-02 | Rigour isn't tiered beyond the existing light and full loops, and per-task quality review in the full loop stays. | ADR-0007 (rejected tiering), and the measurement |
| CON-03 | Behavioural arms cost API tokens and run before a release, not in `tests/run-tests.sh`. | `tests/evals/README.md`, "Why they are separate" |
| CON-04 | A reviewer never changes the tree it judges. | `hooks/review-guard`; the reviewer prompts' git rules |

## 8. Observed but not required

Not applicable: `from-idea` mode. The one defect found in the code, the handoff marker, is a
requirement (FR-11), not a behaviour to keep.

## 9. Success metrics

| Metric | Target | Source |
|---|---|---|
| Reviewer dispatches per full-loop review round | 1, down from 2 | Subagent descriptions in a plan run's transcripts, as measured on 2026-12-12 |
| FR-07 and FR-08 pass rate | At least the two-pass control's, on the same fixtures | `results.md` |
| Review cost per full-loop task | Lower than the control, with no fixed percentage, together with the pass-rate row above | FR-09; Bernard, 2026-12-12 (Q3) |
| Stale handoff announcements | None after the first, with `$TMPDIR` cleared | FR-11's test |

## 10. Milestones

`Unknown, needs a decision`. None given.

## 11. Out of scope

- **Changing "Delegated is the default"** (`docs/decisions/ADR-0002-delegated-execution-default.md#Delegated becomes the default mode`).
  FR-10 measures it first.
- **Rewriting skill text.** FR-13 produces the list. A later PRD decides what to do with it.
- **Removing per-task quality review**, or the light loop's spec pass. The measurement says keep the
  first, and Bernard kept the second.
- **context-watch thresholds** (70% warn, 85% stop). They work as a backstop, which the article
  endorses, and there is no evidence against them.
- **Implementer speed.** It is the largest cost and needs its own idea record.
- **Comparing keel with plain Claude Code.** Idea record, open question 2.

## 12. Assumptions

| # | Assumption | Wrong if |
|---|---|---|
| A1 | One reviewer can answer the spec questions as reliably as a dedicated pass, when they come first and get their own verdict line | FR-07 passes less often than the two-pass control |
| A2 | The spec pass found nothing in payments-api because the implementers were good, not because the run was unusual | A later full-loop run shows spec DEVIATES that a quality pass would have missed |
| A3 | Fixture plans in an eval can show the difference between inline and delegated execution | FR-10's pair can't be scored: both arms pass or fail together on every run |
| A4 | A durable "named" record can be kept without committing scratch state to git | The only workable record is in the tree, where `hooks/session-start:204` says a marker once caused a defect |

## 13. Open questions

| # | Question | Needs | Blocks |
|---|---|---|---|
| Q1 | ~~Where does the spec pass's independent check go?~~ The merged reviewer's brief: Bernard, 2026-12-12. FR-03 | Bernard | FR-03 |
| Q2 | ~~Word cap for the merged report?~~ 400 words and 10 findings: Bernard, 2026-12-12. NFR-03 | Bernard | FR-02 |
| Q3 | ~~How much cost reduction counts as success for the merge?~~ Any cut with no loss in pass rate: Bernard, 2026-12-12. Section 9 | Bernard | Section 9 |
| Q4 | ~~Who runs FR-13's audit?~~ The prompt audit produces candidates, then keel triages them: Bernard, 2026-12-12. FR-13 | Bernard | FR-13 |
| Q5 | ~~Is FR-12 wanted at all?~~ Yes, kept: Bernard, 2026-12-12 | Bernard | FR-12 |
