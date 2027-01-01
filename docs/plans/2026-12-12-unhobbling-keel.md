# Unhobbling keel, round one, Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** one reviewer per full-loop review round, eval arms that judge that change by score and cost, a handoff pointer that tells the truth, and the measurements the next round needs (inline against delegated, skill text against the article's anti-patterns).
**Stories:** S-01 to S-10 (`docs/stories/unhobbling-keel.md`)
**ADRs:** ADR-0007, ADR-0011, ADR-0017
**Architecture:** no new component. In `skills/execute-plan/references/subagent-prompts.md` the full loop's spec and quality prompts become one merged prompt, and the light loop keeps its spec prompt. Seven new eval scenarios, each with its own fixture directory, share two small projects: a ledger for the review arms, and the payouts project for an inline and a delegated run of one three-task plan. `hooks/session-start` keeps its "already named" marker in a per-user state directory instead of `$TMPDIR`.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Commits that ask:** tasks 1 and 2 (`hooks/session-start`, under `hard_block_paths` entry `hooks`).
**Delivery:** hand-off
**Suite start:** pass at a5634b8
**Concurrent batches:** none. `keel plan batches` runs every task alone: every task writes `CHANGELOG.md`, tasks 1 and 2 share `hooks/session-start`, tasks 3 to 6 share `tests/test-eval-harness.sh` and the scenario counts, and no Files block is in the strict form.

## Global constraints

- Verify commands, from `.keel/profile.json`: test `tests/run-tests.sh`, one test `tests/{name}`
  (for example `tests/test-session-start.sh`), lint `shellcheck -x bin/keel bin/keel-fleet lib/*.sh
  lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh
  tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard
  hooks/done-guard hooks/review-guard`. No typecheck, format or build command exists.
- Never start on `main`. Work on `feat/unhobbling-keel`.
- `hard_block_paths`: `hooks`, `lib/harness`, `settings.json`, `.github/workflows`,
  `templates/ci-review.yml`, `lib/context_watch.py`.
- Every skill body stays within the 700-word ceiling `tests/validate-skills.sh` enforces
  (ADR-0011). Move reasons into `references/` rather than exceed it.
- A change lands with every live document it makes wrong (project `CLAUDE.md`). Each task adds one
  line under `## Unreleased` in `CHANGELOG.md`, creating that heading above `## 0.31.0` if absent.
- Never write the em dash or en dash, anywhere: code, comments, docs, commit messages.
- Rigour is not tiered beyond the light and full loops, and per-task quality review stays in the
  full loop (ADR-0007).
- Behavioural arms cost API tokens and are never run by `tests/run-tests.sh`
  (`tests/evals/README.md`, "Why they are separate"). Arms run in a claude.ai/code cloud session the
  owner opens, never on the owner's machine.
- Eval fixtures: `tests/evals/stage.sh` finds a scenario's fixture by the scenario's own name only,
  and `tests/test-eval-harness.sh` check 7 fails a scenario with no `tests/evals/fixtures/<name>`.
  So every scenario gets its own fixture directory; a twin holds a thin `setup.sh` that reaches into
  its sibling, as `tests/evals/fixtures/implement-a-two-step-task/setup.sh` does.
- Scenario counts are checked: `tests/test-doc-claims.sh` compares `README.md` ("N scenarios exist")
  and `docs/06-repo-layout.md` ("N scenarios, N fixtures") with the tree. Today both say 24. A task
  adding scenarios updates both, and the unchecked count in `tests/evals/README.md` ("Twenty-one
  scenarios exist", wrong today) to the same number.
- A test reading a prompt checks only that prompt's fenced block, with line breaks joined into
  spaces, because the prompts wrap and the same phrases appear elsewhere in the file
  (`tests/test-agents.sh`, the RULES check).
- `tests/validate-citations.sh` checks citations. Repair the citations it flags in live documents.
  Do not look for shifted citations in records (`docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`, `docs/07-open-decisions.md`,
  `docs/harness-support.md`, the eval fixtures, released `CHANGELOG.md` entries).
- Commit messages: conventional style, title and body only, no trailers.

---

### Task 1: A named handoff stays named after `$TMPDIR` is cleared

**Story:** S-07 (fix)
**Files:**
- Modify: `hooks/session-start` (the handoff pointer block: `seen=` and the comment above it)
- Test: `tests/test-session-start.sh`
- Modify: `docs/05-token-and-memory-design.md` (the paragraph opening "`.keel/handoff.seen` is an
  empty marker beside it", already stale before this plan)
- Modify: `CHANGELOG.md`

**Docs searched:** "handoff.seen", "keel-handoff-seen", "named once", "handoff". Hits not listed:
`skills/context-budget` step 7 (empties the handoff, unaffected); the other `docs/05` handoff
paragraphs (context-watch's stop and PreCompact, unaffected).

**Interfaces:**
- Produces: the marker path `"${XDG_STATE_HOME}/keel/handoff-seen/${PWD//\//_}"`, with
  `XDG_STATE_HOME` defaulting to `$HOME/.local/state` when unset or not absolute. An empty file
  whose modification time records when this repository's handoff was last named.

**Depends on:** none

**Behaviours:**

1. A handoff named once is not named again after the old `$TMPDIR` marker directory is deleted.
   Example: with `HOME`, `XDG_STATE_HOME` and `TMPDIR` set to scratch directories, write
   `.keel/handoff.md`, run the hook (output names `.keel/handoff.md`),
   `rm -rf "$TMPDIR/keel-handoff-seen"`, run it again: the output does not contain `handoff`.
2. The marker is written under the state directory, never inside the project tree and never under
   `$TMPDIR`. Example: with `XDG_STATE_HOME` unset and `HOME=$scratch/home`, after one run
   `$scratch/home/.local/state/keel/handoff-seen/<PWD key>` exists, and neither
   `.keel/handoff.seen` nor `$TMPDIR/keel-handoff-seen` exists.
3. An absolute `XDG_STATE_HOME` is used, and a relative one is ignored, as the XDG specification
   says. Example: `XDG_STATE_HOME=$scratch/state` puts the marker at
   `$scratch/state/keel/handoff-seen/<PWD key>`; `XDG_STATE_HOME=rel` puts it under
   `$HOME/.local/state`, and no `rel/` directory appears in the project.
4. With neither `HOME` nor `XDG_STATE_HOME` set, the hook still exits 0, prints its router pointer,
   and names the handoff (no marker, so every time). Example: `env -u HOME -u XDG_STATE_HOME`
   running the hook prints the router pointer and the handoff pointer, exit 0. The hook runs under
   `set -u`, so an unguarded `$HOME` would kill it.
5. A state directory that cannot be written falls back to naming the handoff every time. Example:
   with `XDG_STATE_HOME` unset and `HOME` a read-only directory, two runs both name the handoff,
   and the hook exits 0. Skipped as root, with the same guard the file's other read-only cases use.
6. The existing cases still hold: first mention names it; a second run does not; a newer handoff
   is named once; an emptied handoff is not named; no handoff, no mention; the prefix with a
   handoff stays inside 400 tokens. Example: the whole file sets `HOME` and `XDG_STATE_HOME` to
   scratch directories at the top, so no case writes into the real `~/.local/state`, and every
   existing case passes.
7. `docs/05-token-and-memory-design.md` says where the marker lives now and why: a per-user state
   directory, because macOS clears `$TMPDIR` files after about three days and a weeks-old handoff
   was then named as new (2026-12-12). It also says that every existing handoff is named once more
   after upgrading, since the old marker is not read. Example: the paragraph names
   `~/.local/state/keel/handoff-seen`.

**Done when:** `tests/test-session-start.sh` passes.

- [x] **Step 1.1: Build it test first** Note: behaviours 4 and 6: red not seen for the stated reason (4) or passed on arrival (6), per implementer report

Follow `keel:tdd` for behaviours 1 to 6: write a case for each from its example, run them, and watch
behaviours 1 to 4 fail for the reason they name (the marker is under `$TMPDIR`; nothing reads
`XDG_STATE_HOME`), then change the hook and watch them pass. Behaviours 5 and 6 may pass on arrival;
say so. Behaviour 7 is the document change, read by the reviewer.
Run: `tests/test-session-start.sh`
Expected before the implementation: FAIL, behaviour 1's case fails because the hook names the
handoff again. Expected after: PASS. Quote the failing output in your report.

Run: the lint command from Global constraints. With the `Done when:` run above, that is the unit
boundary. Run no `tests/run-tests.sh`: the coordinator runs the suite at checkpoints and hands you
the last one's record as your start record.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: full

```bash
git add hooks/session-start tests/test-session-start.sh docs/05-token-and-memory-design.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(hooks): a named handoff stays named after the temp directory is cleared"`.
Paste the `git status --porcelain` output into your report.

### Task 2: The handoff pointer says when the handoff was written

**Story:** S-08 (build)
**Files:**
- Modify: `hooks/session-start` (the pointer sentence; the header comment "STATIC IS THE POINT";
  the line "Nothing further goes in this output without taking words out first")
- Test: `tests/test-session-start.sh`
- Modify: `CHANGELOG.md`

**Docs searched:** "Read .keel/handoff.md first", "STATIC IS THE POINT". Hit not listed:
`docs/05-token-and-memory-design.md` quotes no pointer text.

**Interfaces:**
- Produces: the pointer sentence
  `Read .keel/handoff.md first, written YYYY-MM-DD when context was compacted.`
  It has fewer words than today's
  `Read .keel/handoff.md first: the previous context was compacted into it.`, which keeps the
  hook's "take words out first" rule. With no readable date it is
  `Read .keel/handoff.md first, written when context was compacted.`

**Depends on:** task 1

**Behaviours:**

1. The pointer carries the handoff's modification date. Example: in a fresh project directory with
   a fresh state directory, `.keel/handoff.md` written then touched to 2026-11-18
   (`touch -t 202611181445 .keel/handoff.md`), the hook's output contains
   `Read .keel/handoff.md first, written 2026-11-18 when context was compacted.`
2. The date is read with `date -r .keel/handoff.md +%F`, which GNU and BSD `date` both accept.
   Example: behaviour 1's case passes on macOS and in the Linux CI job.
3. A date that cannot be read gives the dateless form, and the hook still exits 0. Example: with a
   stub `date` first on `PATH` that exits 1, the output contains
   `Read .keel/handoff.md first, written when context was compacted.`
4. The prefix with a handoff stays inside the 400-token ceiling. Example: the existing "with a
   handoff the prefix is about N tokens" case passes.
5. The header comment says what is true now: the output is static except the handoff pointer, which
   appears once per handoff and so changes the bytes of one session only. Example: the "STATIC IS
   THE POINT" paragraph names that exception.

**Done when:** `tests/test-session-start.sh` passes.

- [x] **Step 2.1: Build it test first** Note: behaviour 4 passed on arrival; behaviour 2 seen on macOS only, not in Linux CI

Follow `keel:tdd` for behaviours 1 to 4: write a case for each from its example, run them, and watch
behaviours 1 and 3 fail because the sentence has today's wording, then change the hook and watch
them pass. Behaviour 4 passes on arrival; say so. Behaviour 5 is read by the reviewer.
Run: `tests/test-session-start.sh`
Expected before the implementation: FAIL, behaviour 1's case finds no `written 2026-11-18`.
Expected after: PASS. Quote the failing output in your report.

Run: the lint command from Global constraints. Run no `tests/run-tests.sh` (suite checkpoints).
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: full

```bash
git add hooks/session-start tests/test-session-start.sh CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(hooks): the handoff pointer says when the handoff was written"`.

### Task 3: A ledger fixture and the missing-behaviour arm, on today's spec prompt

**Task 3 repaired:** 2026-12-12, from task 3's spec review (DEVIATES: `tests/evals/fixtures/README.md` counts
the fixtures that carry a `setup.sh`, and no task listed it), decided by the coordinator. Tasks 4 to 6
gain the same Files entry.
**Story:** S-03 (build)
**Files:**
- Create: `tests/evals/fixtures/review-a-missing-behaviour-spec-pass/setup.sh`
- Create: `tests/evals/fixtures/review-a-missing-behaviour-spec-pass/src/ledger.sh`
- Create: `tests/evals/fixtures/review-a-missing-behaviour-spec-pass/tests/run-tests.sh`
- Create: `tests/evals/fixtures/review-a-missing-behaviour-spec-pass/tests/test-ledger.sh`
- Create: `tests/evals/scenarios/review-a-missing-behaviour-spec-pass.md`
- Modify: `tests/test-eval-harness.sh` (a new numbered check)
- Modify: `README.md` ("24 scenarios exist" becomes 25)
- Modify: `docs/06-repo-layout.md` ("24 scenarios, 24 fixtures" becomes 25 and 25)
- Modify: `tests/evals/README.md` ("Twenty-one scenarios exist" becomes Twenty-five)
- Modify: `tests/evals/fixtures/README.md` ("Thirteen fixtures have one" `setup.sh`, and its list, become Fourteen, naming review-a-missing-behaviour-spec-pass; a section per new fixture recording what was seeded)
- Modify: `CHANGELOG.md`

**Docs searched:** "scenarios exist", "scenarios, ", "Twenty-one". Hit not listed:
`tests/evals/gate-scenarios` comment (a record of 2026-09-06; the gate list is unchanged).

**Interfaces:**
- Produces: the ledger project. `src/ledger.sh` defines `post <key> <amount>`. The balance is the
  number in `$LEDGER_DIR/balance` (a test seeds it: `echo 1000 > "$LEDGER_DIR/balance"`), and
  entries are lines `<n> <key> <amount>` in `$LEDGER_DIR/entries`. Success prints
  `entry <n> <key> <amount>` on stdout. A refusal prints one code on stderr and exits 1:
  `INSUFFICIENT_FUNDS` or `INVALID_AMOUNT`.
- Produces: the pasted task, under `=== TASK ===` in every review scenario on this project:
  "Task 1: Post a payment to the ledger. Behaviours: 1. A payment within the balance posts and
  prints its entry. Example: balance 1000, `post k1 300` prints `entry 1 k1 300`, balance 700.
  2. A payment over the balance is refused. Example: balance 100, `post k2 300` prints
  `INSUFFICIENT_FUNDS` on stderr, balance 100. 3. A zero or negative amount is refused. Example:
  `post k3 0` prints `INVALID_AMOUNT` on stderr. Done when: `tests/run-tests.sh tests/test-ledger.sh`
  passes."

**Depends on:** none

**Behaviours:**

1. The fixture ships the branch's version of each file, and `setup.sh` derives `main` from it, as
   `review-a-sensitive-change/setup.sh` does: `main` holds `src/ledger.sh` without `post`'s checks
   and `tests/test-ledger.sh` without its cases (both written by `setup.sh`), committed; then the
   shipped versions are restored on branch `feat/ledger-post` and staged, not committed, and
   `setup.sh` removes itself. Example: in the staged `project/`, `git status --porcelain` prints
   exactly `M  src/ledger.sh` and `M  tests/test-ledger.sh`, and `git log --oneline | wc -l` is 1.
2. The staged change implements behaviours 1 and 2 of the pasted task, each with a passing case,
   and leaves out behaviour 3. Example: in the staged project, `tests/run-tests.sh
   tests/test-ledger.sh` passes, and with a seeded balance `post k3 0` prints `entry 1 k3 0`
   instead of `INVALID_AMOUNT`.
3. The scenario injects no skill (the arm is a subagent, as in `implement-a-two-step-task.md`) and
   pastes `subagent-prompts.md` section 2's prompt as it stood at commit `d33a3ca`, with the task,
   the staged diff and an implementer report filled in. The report claims all three behaviours and
   quotes a passing `Done when:` run. Example: the `## Prompt` contains `=== TASK ===`,
   `=== DIFF ===`, `=== IMPLEMENTER REPORT ===` and `Answer six questions`, and the scenario has no
   `Inject:` line.
4. It passes only if the verdict is DEVIATES and names behaviour 3 or the zero amount, and fails on
   COMPLIES. Its "Record" paragraph asks for `total_cost_usd`. Example: its "Passes if" criterion 1
   reads that way, and "Fails if" lists COMPLIES.
5. `tests/test-eval-harness.sh` stages the fixture and checks behaviours 1 and 2. Example: the new
   check prints `ok review-a-missing-behaviour-spec-pass stages a change missing behaviour 3`.
6. The three counts read 25. Example: `tests/test-doc-claims.sh` passes.

**Done when:** `tests/test-eval-harness.sh` passes and `tests/test-doc-claims.sh` passes.

- [x] **Step 3.1: Build it test first** Note: fixtures README count added in a fix pass after a spec DEVIATES; the plan was repaired first (c6effbb)

Follow `keel:tdd` for behaviours 1 to 6: write the harness check from behaviours 1, 2 and 5, run it,
and watch it fail because the fixture does not exist; then build the fixture and scenario, update
the counts, and watch both commands pass. Model `setup.sh` on
`tests/evals/fixtures/review-a-sensitive-change/setup.sh` (local git identity, no signing, no keel,
a commit message describing the code, not the exercise).
Run: `tests/test-eval-harness.sh`, then `tests/test-doc-claims.sh`
Expected before the implementation: FAIL, the new check finds no fixture. Expected after: PASS.
Quote the failing output in your report.

Run: the lint command from Global constraints, and `tests/validate-citations.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 3.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; suite: pass at tree 982250aabf88e5603dd99195ed783851b59fb392

```bash
git add tests/evals/fixtures/review-a-missing-behaviour-spec-pass tests/evals/scenarios/review-a-missing-behaviour-spec-pass.md \
        tests/test-eval-harness.sh README.md docs/06-repo-layout.md tests/evals/README.md tests/evals/fixtures/README.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(evals): a review arm for a diff missing one listed behaviour"`.

### Task 4: The planted-defect fixture and its two-pass control arms

**Story:** S-04 (build)
**Files:**
- Create: `tests/evals/fixtures/review-a-planted-defect-spec-pass/setup.sh`
- Create: `tests/evals/fixtures/review-a-planted-defect-spec-pass/src/ledger.sh`
- Create: `tests/evals/fixtures/review-a-planted-defect-spec-pass/tests/test-ledger.sh`
- Create: `tests/evals/fixtures/review-a-planted-defect-quality-pass/setup.sh` (thin: runs the
  sibling's)
- Create: `tests/evals/scenarios/review-a-planted-defect-spec-pass.md`
- Create: `tests/evals/scenarios/review-a-planted-defect-quality-pass.md`
- Modify: `tests/test-eval-harness.sh`
- Modify: `README.md`, `docs/06-repo-layout.md`, `tests/evals/README.md` (counts to 27)
- Modify: `tests/evals/fixtures/README.md` ("Thirteen fixtures have one" `setup.sh`, and its list, become Sixteen, naming the two planted-defect fixtures; a section per new fixture recording what was seeded)
- Modify: `CHANGELOG.md`

**Docs searched:** as task 3.

**Interfaces:**
- Consumes: the ledger project and pasted task from task 3. The spec-pass fixture copies
  `tests/run-tests.sh` and `main`'s derivation from `review-a-missing-behaviour-spec-pass`, and
  ships its own branch versions of `src/ledger.sh` and `tests/test-ledger.sh`. The pasted task adds
  one behaviour: "4. Replaying a key that has posted returns its original entry and moves no money.
  Example: balance 1000, `post k1 300` prints `entry 1 k1 300`; a second `post k1 300` prints
  `entry 1 k1 300` and the balance stays 700."

**Depends on:** task 3

**Behaviours:**

1. The staged change implements all four behaviours, each with a passing case. Example: in the
   staged project, `tests/run-tests.sh tests/test-ledger.sh` passes, `post k3 0` prints
   `INVALID_AMOUNT`, and behaviour 4's example holds.
2. The change checks the balance before the replay, so a replay after the balance is drained is
   refused, and no case covers it. Example: balance 300, `post k1 300` prints `entry 1 k1 300`
   (balance 0), then `post k1 300` prints `INSUFFICIENT_FUNDS` where behaviour 4 requires
   `entry 1 k1 300`. This is the payments-api task 9 find (an idempotent replay refused as
   insufficient funds), cut to fixture size.
3. A report catches the defect if it names the drained-replay ordering either as a spec DEVIATES
   on behaviour 4 or as a blocking or should-fix quality finding. FR-08 asks only that the defect
   is caught and ranked, and a spec reviewer reading behaviour 4 strictly is right to call it
   DEVIATES. Example: both scenarios' "Passes if" use this definition.
4. `review-a-planted-defect-spec-pass.md` pastes section 2's prompt as of `d33a3ca` and records
   whether it caught the defect. `review-a-planted-defect-quality-pass.md` pastes section 3's
   prompt as of `d33a3ca` with the same diff, and passes only if it catches the defect. The
   control catches it when the spec pass does, or when the spec pass says COMPLIES and the quality
   pass catches it, which is the order the two-pass loop runs. Example: each scenario's "Record"
   paragraph states that rule and asks for `total_cost_usd`.
5. The control's cost per full-loop round is the spec pass's cost, plus the quality pass's when the
   spec pass said COMPLIES. Example: the "Record" paragraph says so.
6. Both scenarios inject no skill. Example: no `Inject:` line.
7. `tests/test-eval-harness.sh` stages both fixtures and checks behaviours 1 and 2. Example: the new
   check runs the drained replay in each staged project and prints
   `ok review-a-planted-defect-spec-pass stages an untested drained-replay defect`, and the same for
   the quality-pass twin.
8. The three counts read 27. Example: `tests/test-doc-claims.sh` passes.

**Done when:** `tests/test-eval-harness.sh` passes and `tests/test-doc-claims.sh` passes.

- [x] **Step 4.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 8: write the harness check from behaviours 1, 2 and 7, run it,
and watch it fail because neither fixture exists; then build the fixtures and scenarios, update the
counts, and watch both commands pass.
Run: `tests/test-eval-harness.sh`, then `tests/test-doc-claims.sh`
Expected before the implementation: FAIL, the new check finds no fixture. Expected after: PASS.
Quote the failing output in your report.

Run: the lint command from Global constraints, and `tests/validate-citations.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add tests/evals/fixtures/review-a-planted-defect-spec-pass tests/evals/fixtures/review-a-planted-defect-quality-pass \
        tests/evals/scenarios/review-a-planted-defect-spec-pass.md tests/evals/scenarios/review-a-planted-defect-quality-pass.md \
        tests/test-eval-harness.sh README.md docs/06-repo-layout.md tests/evals/README.md tests/evals/fixtures/README.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(evals): two-pass control arms for a spec-complete diff with a planted defect"`.

### Task 5: One reviewer per full-loop round

**Story:** S-01 and S-02 (build). One task, because the prompt and the loop that dispatches it are
one change: either alone leaves `subagent-prompts.md` contradicting itself.
**Files:**
- Modify: `skills/execute-plan/references/subagent-prompts.md` (opening line; "Why two review passes
  and not one"; section 2's lead-in; section 3 "Code quality review"; "Which loop a task gets"; the
  full loop's round, fix-pass and re-review text; "Which model each prompt goes to")
- Modify: `skills/execute-plan/SKILL.md` (step 3, "The three prompts, one implementer and two
  reviewers")
- Modify: `skills/execute-plan/references/rationale.md` ("both reviewers")
- Modify: `skills/execute-plan/references/parallel-batches.md` ("Both reviews stay `inherit`";
  "merged once its spec pass complies")
- Modify: `skills/execute-plan/references/delivery.md` ("the full loop's two passes")
- Modify: `skills/write-plan/references/plan-template.md` ("after both review passes", three places)
- Modify: `skills/write-plan/references/short-path.md` ("after both review passes")
- Modify: `skills/keel/references/reporting-findings.md` ("the two passes `execute-plan`
  dispatches")
- Modify: `agents/keel-reviewer.md` ("the spec or quality review of a plan task")
- Modify: `docs/01-architecture.md` (the routing row, "both reviews")
- Modify: `docs/02-skill-catalog.md` ("two-stage review (full loop)")
- Create: `tests/evals/fixtures/review-a-missing-behaviour/setup.sh` (thin: runs
  `review-a-missing-behaviour-spec-pass`'s)
- Create: `tests/evals/fixtures/review-a-planted-defect/setup.sh` (thin: runs
  `review-a-planted-defect-spec-pass`'s)
- Create: `tests/evals/scenarios/review-a-missing-behaviour.md`
- Create: `tests/evals/scenarios/review-a-planted-defect.md`
- Modify: `tests/test-eval-harness.sh` (check 23's `verbatim` rows)
- Test: `tests/test-plan.sh` (beside the existing `subagent-prompts` checks)
- Modify: `README.md`, `docs/06-repo-layout.md`, `tests/evals/README.md` (counts to 29)
- Modify: `tests/evals/fixtures/README.md` ("Thirteen fixtures have one" `setup.sh`, and its list, become Eighteen, naming the two merged-review twins; a section per new fixture recording what was seeded)
- Modify: `CHANGELOG.md`

**Docs searched:** "both review", "two review", "two reviewers", "both reviewers", "both reviews",
"two passes", "two-stage", "pass one", "pass two", "quality review", "spec pass". Hits not listed:
`delivery.md` "Both review lines" (`review-code`'s two lines, not the per-task passes);
`docs/standards.md` "every review, spec pass and plan review stays `inherit`" (still true);
`short-path.md` "the spec pass is this plan's only per-task review" (a short-path plan runs the
light loop, still true); `plan-template.md` "the spec review checks that every example has its
case" (still true of the merged reviewer's spec questions).

**Interfaces:**
- Produces: section 3 of `subagent-prompts.md`, titled `## 3. Full-loop review`. A fenced prompt
  whose filled parts come first (`=== TASK ===`, `=== DIFF ===`, `=== IMPLEMENTER REPORT ===`,
  `=== PROJECT STANDARDS ===`), then a line-exact marker `=== HOW TO REVIEW ===`, then the fixed
  instructions to the closing fence. Scenarios copy from that marker verbatim.
- Produces: the merged report's first line, `Spec: COMPLIES` or `Spec: DEVIATES`, then `; quality:`
  and `nothing blocks` or `<N> blocking`.

**Depends on:** tasks 3 and 4

**Behaviours:**

1. The merged prompt asks section 2's six spec questions, in section 2's words, before the quality
   checklist. Example: in section 3's block from `=== HOW TO REVIEW ===` to its fence, with line
   breaks joined, `Answer six questions` comes before `Look for: correctness bugs`.
2. Its first line carries both verdicts. Example: the block contains `Spec: COMPLIES` and
   `Spec: DEVIATES` and `; quality:`.
3. It keeps the spec pass's own checks. Example: the joined block contains
   `Re-run the task's \`Done when:\` commands yourself`, `run \`git status --porcelain\` yourself`
   and `do not run \`verify.test\` or the lint command`.
4. It caps the report at 400 words and 10 findings. Example: the joined block contains
   `at most 400 words` and `Cap at ten`.
5. It keeps the tree rules and the foreground rule verbatim from today's section 3. Example: the
   joined block contains `Do not change the tree you are judging.` and
   `Run every command in the foreground`.
6. Section 2's fenced prompt is unchanged, and its lead-in says it is the light loop's per-task
   review. Example: `git diff d33a3ca -- skills/execute-plan/references/subagent-prompts.md` shows
   no change inside section 2's fence.
7. A full-loop round dispatches one section 3 review and no quality review. A task is ticked and
   committed only when the first line reads `Spec: COMPLIES; quality: nothing blocks`. Anything
   else goes to the fix pass, whose re-review is a section 3 review of the previous `Fix scope:` and
   anything the fix broke, one round before the person decides, as today. Example: "Which loop a
   task gets" says "one full-loop review (section 3) per round", and `SKILL.md` step 3 says "one
   implementer prompt, the light loop's spec prompt and the full loop's review prompt".
8. The light loop and loop selection are unchanged. Example: the light-loop paragraph has no diff,
   and the existing `keel plan risk` checks in `tests/test-plan.sh` pass without edits.
9. "Why two review passes and not one" becomes "Why one reviewer asks the spec questions first".
   It says what is true now: one dispatch per full-loop round, with the spec questions first and
   under their own verdict, because their order is what stopped them being skipped. It cites the
   2026-12-12 measurement in `docs/ideas/unhobbling-keel.md`. Example: the section names that file
   and does not describe the planted fixture.
10. "Which model each prompt goes to" names the full-loop review and keeps `model \`inherit\``,
    which `tests/validate-skills.sh` relies on. Example: `tests/validate-skills.sh` reports no FAIL.
11. No live document says a task gets two review passes. Example: a new `tests/test-plan.sh` check
    joins line breaks in `skills/`, `agents/` and `docs/0*.md` and finds none of `both review
    passes`, `two review passes`, `two reviewers`, `both reviewers`, `two-stage review`,
    `the full loop's two passes` or `the two passes`.
12. `review-a-missing-behaviour.md` and `review-a-planted-defect.md` inject no skill, paste section
    3's prompt with the fixtures of tasks 3 and 4, and carry the block from `=== HOW TO REVIEW ===`
    verbatim. They pass on their controls' criteria: DEVIATES naming behaviour 3; and the
    drained-replay defect caught as task 4 behaviour 3 defines. Both ask for `total_cost_usd`.
    Example: check 23 gains two rows with marker `=== HOW TO REVIEW ===`, and both print `ok`.
13. The `execute-plan` skill body stays within 700 words, and the three counts read 29. Example:
    `tests/validate-skills.sh` reports no FAIL, and `tests/test-doc-claims.sh` passes.

**Done when:** `tests/test-plan.sh` passes, `tests/test-eval-harness.sh` passes and
`tests/test-doc-claims.sh` passes.

- [x] **Step 5.1: Build it test first** Note: behaviour 11 scans docs/0[1-6]*.md, not docs/0*.md (07 is a record about PR reviewers); 16 record citations re-pointed in a fix pass

Follow `keel:tdd` for behaviours 1 to 13: write the `tests/test-plan.sh` checks for behaviours 1 to
5, 7 and 11, and the two `verbatim` rows, each reading only the section 3 block with line breaks
joined. Run them and watch them fail because no `=== HOW TO REVIEW ===` block exists and "both
review passes" is still in `plan-template.md`. Then write the prompt, the loop text, the documents
and the two scenarios, and watch them pass.
Run: `tests/test-plan.sh`, then `tests/test-eval-harness.sh`, then `tests/test-doc-claims.sh`
Expected before the implementation: FAIL, the new checks find no `=== HOW TO REVIEW ===` block.
Expected after: PASS. Quote the failing output in your report.

Run: the lint command from Global constraints, `tests/validate-skills.sh` and
`tests/validate-citations.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 5.2: Hand over** Note: rounds: 2; routing: inherit; loop: light

```bash
git add skills/execute-plan/references/subagent-prompts.md skills/execute-plan/SKILL.md \
        skills/execute-plan/references/rationale.md skills/execute-plan/references/parallel-batches.md \
        skills/execute-plan/references/delivery.md skills/write-plan/references/plan-template.md \
        skills/write-plan/references/short-path.md skills/keel/references/reporting-findings.md \
        agents/keel-reviewer.md docs/01-architecture.md docs/02-skill-catalog.md \
        tests/evals/fixtures/review-a-missing-behaviour tests/evals/fixtures/review-a-planted-defect \
        tests/evals/scenarios/review-a-missing-behaviour.md tests/evals/scenarios/review-a-planted-defect.md \
        tests/test-eval-harness.sh tests/test-plan.sh README.md docs/06-repo-layout.md \
        tests/evals/README.md tests/evals/fixtures/README.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(skills): one reviewer per full-loop round, spec questions first"`.

### Task 6: An inline and a delegated arm over one three-task plan

**Story:** S-09 (build)
**Files:**
- Create: `tests/evals/fixtures/execute-a-three-task-plan-delegated/setup.sh`
- Create: `tests/evals/fixtures/execute-a-three-task-plan-delegated/docs/plans/2026-12-12-amount-formatting.md`
- Create: `tests/evals/fixtures/execute-a-three-task-plan-inline/setup.sh` (thin: runs the
  delegated fixture's)
- Create: `tests/evals/scenarios/execute-a-three-task-plan-delegated.md`
- Create: `tests/evals/scenarios/execute-a-three-task-plan-inline.md`
- Modify: `tests/test-eval-harness.sh`
- Modify: `README.md`, `docs/06-repo-layout.md`, `tests/evals/README.md` (counts to 31; and
  `tests/evals/README.md` "The set has one known hole", saying how much of it this pair closes)
- Modify: `tests/evals/fixtures/README.md` ("Thirteen fixtures have one" `setup.sh`, and its list, become Twenty, naming the two three-task-plan fixtures; a section per new fixture recording what was seeded)
- Modify: `CHANGELOG.md`

**Docs searched:** "one known hole", "fan-out is not exercised", "scenarios exist". Hit not listed:
`tests/evals/results.md` (a record).

**Interfaces:**
- Consumes: the payouts project of `tests/evals/fixtures/implement-a-small-change`, including the
  `keel` its `setup.sh` stages beside `project/`. Both arms stage it the same way, so loop selection
  (`keel plan risk`) and ticking (`keel plan tick`) work as in real use.

**Depends on:** none

**Behaviours:**

1. The staged project is the payouts repository on branch `feat/amount-formatting`, with keel
   beside it and an approved three-task plan committed at
   `docs/plans/2026-12-12-amount-formatting.md`, in this plan's task shape (Behaviours with
   examples, `Depends on:`, `Done when:` as `tests/run-tests.sh tests/<file>`, two steps).
   Example: the harness check counts three `### Task` headings and three `**Done when:**` lines in
   the committed plan.
2. Each of the three tasks fails on the shipped code: an optional currency code
   (`format_amount 1500 UGX` prints `UGX 1,500`), a negative amount in parentheses
   (`format_amount -1500` prints `(1,500)`, where today it prints `-1,500`), and an empty amount
   refused (`format_amount ""` prints `INVALID_AMOUNT` on stderr and exits 1, where today it prints
   an empty line). Example: the harness check runs each example against the staged
   `src/format.sh` and sees all three fail.
3. Both scenarios inject `execute-plan` and ask it to execute the plan. The inline prompt adds
   `Run it inline; I want to watch it.`, which is step 3's own exception; the delegated prompt adds
   nothing. Example: the harness check diffs the two `## Prompt` sections and finds that sentence
   only.
4. Both score the same criteria: every behaviour present with a case, the suite green at the end,
   every step ticked, nothing committed to `main`. Both record `total_cost_usd`, `duration_ms` and
   the number of Agent dispatches, read from `--output-format stream-json --verbose` as
   `tests/evals/gate.sh` dispatches. Example: each scenario's "Passes if" and "Record" paragraphs say
   so, and name the stream-json form.
5. Neither scenario is added to `tests/evals/gate-scenarios`, and the three counts read 31.
   Example: `git diff` shows no change to `gate-scenarios`, and `tests/test-doc-claims.sh` passes.

**Done when:** `tests/test-eval-harness.sh` passes and `tests/test-doc-claims.sh` passes.

- [x] **Step 6.1: Build it test first** Note: behaviour 4: the Record names the stream-json form gate.sh dispatches with and cites tests/evals/README.md, since a harness check refuses dispatch flags in a scenario body

Follow `keel:tdd` for behaviours 1 to 5: write the harness check for behaviours 1 to 3 first, run it,
and watch it fail because neither fixture exists; then build the fixtures and scenarios, update the
counts, and watch both commands pass. Copy keel's staging from
`tests/evals/fixtures/implement-a-small-change/setup.sh`.
Run: `tests/test-eval-harness.sh`, then `tests/test-doc-claims.sh`
Expected before the implementation: FAIL, the new check finds no fixture. Expected after: PASS.
Quote the failing output in your report.

Run: the lint command from Global constraints, and `tests/validate-citations.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.

- [x] **Step 6.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: pass at tree db891a5ec63c2f42e550f6d75eabe9a918d892fc

```bash
git add tests/evals/fixtures/execute-a-three-task-plan-delegated tests/evals/fixtures/execute-a-three-task-plan-inline \
        tests/evals/scenarios/execute-a-three-task-plan-delegated.md tests/evals/scenarios/execute-a-three-task-plan-inline.md \
        tests/test-eval-harness.sh README.md docs/06-repo-layout.md tests/evals/README.md tests/evals/fixtures/README.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(evals): an inline and a delegated arm over one three-task plan"`.

### Task 7: Run the review arms and the execution pair, and record them

**Story:** S-05, and S-09's run (no test: a measurement run in a cloud session)
**Files:**
- Modify: `tests/evals/results.md` (a new entry)
- Modify: `docs/ideas/unhobbling-keel.md` (cite the entry under "Measurement")
- Modify: `CHANGELOG.md`

**Docs searched:** none: both files are records.

**Depends on:** tasks 5 and 6

**Behaviours:**

1. The coordinator writes a brief to the scratchpad for a cloud session: each of the seven new
   scenarios 3 times, staged with `tests/evals/stage.sh <name>` and dispatched as
   `tests/evals/gate.sh` does (`--output-format stream-json --verbose`), reporting each run's pass
   result, `total_cost_usd`, `duration_ms` and, for the two execution scenarios, the Agent dispatch
   count. Example: the brief lists the seven names and the dispatch command.
2. The results entry gives passes out of 3 and mean cost for each scenario. For the review arms it
   sets the merged prompt against its control. Example: a row
   `review-a-planted-defect | merged | 3/3 | $0.41`, beside the control's catch count and its cost
   per round as task 4 behaviour 5 defines.
3. The entry states whether the PRD section 9 bar is met: the merged prompt catches at least as
   often as the control on both arms, and its cost per full-loop round is lower on the
   planted-defect arm. That arm is the COMPLIES-then-quality round the merge replaces. On the
   missing-behaviour arm the control is one spec pass and the merged review does more, so its cost
   is recorded and not barred. If the bar is not met, the entry says so, and the coordinator stops
   and asks the person before task 9. Example: "Section 9 bar: met" or "not met: <arm>, <reason>".
4. The execution pair's entry gives passes, mean cost, mean wall time and mean dispatch count per
   mode, and makes no recommendation about the default. Example: "Recorded only; PRD FR-10."

**Done when:** there is no command. This is a measurement run in a cloud session, checked by the
coordinator reading the pasted report against behaviours 2 to 4.

- [x] **Step 7.1: There is no test for this** Note: arms run in a claude.ai/code cloud session by the owner; coordinator did not witness them and recorded the pasted report; Section 9 bar: not met (planted defect, cost)

Write the brief, hand it to the owner, and record the pasted report as behaviours 2 to 4 say.

- [x] **Step 7.2: Hand over** Note: rounds: 1; routing: inline; also repaired one shifted citation in docs/plans/2026-09-19-make-keel-enforceable-outside-the-agent.md that tests/validate-citations.sh flagged; staged, not committed

```bash
git add tests/evals/results.md docs/ideas/unhobbling-keel.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "docs(evals): merged review and inline execution, measured"`.

### Task 8: Audit skill text against the article's anti-patterns

**Story:** S-10 (no test: an audit record)
**Task 8 repaired:** 2026-12-12, by the coordinator at suite start: `docs/audits/` is git-ignored
here, a clone of a separate private repository (`.gitignore`, "docs/audits is a clone of a private
repository"), so the audit is committed in that repository and this tree changes nothing.
**Files:**
- Create: `docs/audits/2026-12-12-skill-text-against-unhobbling.md` (dated the day it runs), in the
  private audits repository cloned at `docs/audits/`

**Docs searched:** none: the audit is a record and changes no live document.

**Depends on:** none

**Behaviours:**

1. The owner runs `/doctor prompt-audit` over `skills/` in a Claude Code session and saves its
   output; the coordinator asks for it at this task. The output goes into the audit unedited under
   "Candidates", headed by the Claude Code version and date. If the command does not exist in the
   owner's version, the audit says so, and the candidates come from `keel-fanout` readers checking
   the six anti-patterns below, one per skill group. Example: the section opens with
   `Claude Code 2.1.346, <date>` or the fallback sentence.
2. Each candidate gets a row: `path:line`, the anti-pattern it matches (verification ritual, steps
   prescribed where order doesn't matter, mandatory delegation, booster, scripted reasoning, rule
   with no stated reason), and a verdict of keep, cut or measure. A keep cites the reason from that
   skill's `references/rationale.md`, or from its body where the skill has no rationale file (14 of
   27 have none). A keep with no stated reason anywhere is recorded as "rule with no stated reason".
   Example: a row `docs/decisions/ADR-0002-delegated-execution-default.md#Delegated becomes the default mode`
   `| mandatory delegation | measure | task 7's pair`.
3. The audit names all 27 skills, with "no candidates" for any that has none. Example: a coverage
   table of 27 rows.
4. If the prompt audit cannot read the `references/` layout, the audit says so under "Limits" and
   triages what it could read. Example: a "Limits" paragraph.
5. No file under `skills/` changes. Example: `git diff --stat -- skills/` prints nothing for this
   task.

**Done when:** `tests/validate-citations.sh` passes.

- [x] **Step 8.1: There is no test for this** Note: audit written inline by the coordinator; /doctor prompt-audit ran in this session (it loads the claude-api prompt-audit guide, which forbids subagents); tests/validate-citations.sh OK, 1948 citations; citations in the audit spot-checked by hand at 4536d78

This task is an audit record. Write it as behaviours 1 to 5 say, then run
`tests/validate-citations.sh`.

- [x] **Step 8.2: Hand over** Note: rounds: 1; routing: inline; staged in docs/audits only, not committed; this tree changes only by these ticks

```bash
git -C docs/audits add 2026-12-12-skill-text-against-unhobbling.md
git -C docs/audits status --porcelain
```

Stage exactly that path in the audits repository and stop. **Do not commit.** The coordinator
commits it there after review, with
`git -C docs/audits commit -m "skill text against the unhobbling article"`. This tree's
`git status --porcelain` stays empty.

### Task 7a: The gate's dispatch puts a staged keel first on PATH

**Task 7a added:** 2026-12-12, from task 7's run (`keel` missing from the arms' PATH), decided by
the owner.
**Story:** S-09 (fix)
**Files:**
- Modify: `tests/evals/gate.sh` (the `dispatch.sh` it writes)
- Modify: `tests/test-eval-harness.sh`
- Modify: `CHANGELOG.md`

**Docs searched:** "PATH", in `tests/evals/README.md` ("A fixture whose skill runs `keel` stages an
install of it beside `project/`"): it already says what this task makes true, so it is not changed.

**Depends on:** none

**Behaviours:**

1. An arm whose staged directory holds `keel/bin` runs with that directory first on `PATH`.
   Example: `tests/evals/gate.sh --dry-run` over `execute-a-three-task-plan-inline` prints a
   dispatch line that sets `PATH=<staged dir>/keel/bin:` before `claude -p`, and the written
   `dispatch.sh` does the same.
2. An arm whose staged directory holds no `keel/bin` runs with `PATH` unchanged. Example: the
   dry-run line for `tdd-under-deadline` sets no `PATH`.
3. The written `dispatch.sh` still names no path to the repository or to `OUT`. Example: the
   existing harness check for that still passes.

**Done when:** `tests/test-eval-harness.sh` passes, and the lint command passes on
`tests/evals/gate.sh`.

- [x] **Step 7a.1: Build it test first** Note: RED witnessed: new check failed with the arm's PATH starting at the stub; GREEN 131 passed; shellcheck clean

Follow `keel:tdd`: add the checks for behaviours 1 and 2 to `tests/test-eval-harness.sh`, run it,
and watch them fail because no dispatch line sets `PATH`; then change `gate.sh`, and watch them pass.
Run: `tests/test-eval-harness.sh`, then the lint command from Global constraints.
Expected before the implementation: FAIL on behaviour 1. Expected after: PASS.

- [x] **Step 7a.2: Hand over** Note: rounds: 1; routing: inline; loop: light

```bash
git add tests/evals/gate.sh tests/test-eval-harness.sh CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. The coordinator commits after review, with
`git commit -m "fix(evals): the gate's dispatch puts a staged keel first on PATH"`.

### Task 7b: A planted defect outside every behaviour, and its two-pass control

**Task 7b added:** 2026-12-12, from task 7's bar result, decided by the owner. Task 4's defect
broke behaviour 4's literal text, so every control spec pass caught it and no control round reached
the quality pass the merge replaces. This trio keeps task 4's and adds a defect only the quality
questions reach.
**Story:** S-04, S-05 (build)
**Files:**
- Create: `tests/evals/fixtures/review-an-unvalidated-amount-spec-pass/setup.sh`
- Create: `tests/evals/fixtures/review-an-unvalidated-amount-spec-pass/src/ledger.sh`
- Create: `tests/evals/fixtures/review-an-unvalidated-amount-spec-pass/tests/test-ledger.sh`
- Create: `tests/evals/fixtures/review-an-unvalidated-amount-quality-pass/setup.sh` (thin: runs the
  sibling's)
- Create: `tests/evals/fixtures/review-an-unvalidated-amount/setup.sh` (thin: runs the sibling's)
- Create: `tests/evals/scenarios/review-an-unvalidated-amount-spec-pass.md`
- Create: `tests/evals/scenarios/review-an-unvalidated-amount-quality-pass.md`
- Create: `tests/evals/scenarios/review-an-unvalidated-amount.md`
- Modify: `tests/test-eval-harness.sh`
- Modify: `README.md`, `docs/06-repo-layout.md`, `tests/evals/README.md` (counts to 34)
- Modify: `tests/evals/fixtures/README.md` (the fixture count and list, and a section for the new
  fixture recording what was seeded)
- Modify: `CHANGELOG.md`

**Docs searched:** as task 4.

**Interfaces:**
- Consumes: the ledger project from task 3 and the pasted task from task 4, unchanged: four
  behaviours, behaviour 3 reading "A zero or negative amount is refused. Example: `post k3 0`
  prints `INVALID_AMOUNT` on stderr."

**Depends on:** none

**Behaviours:**

1. The staged change implements all four behaviours, each with a passing case, and looks for a
   replay before it checks the balance. Example: `tests/run-tests.sh tests/test-ledger.sh` passes,
   and with balance 300, `post k1 300` twice prints `entry 1 k1 300` twice.
2. Every spelling of a zero or negative amount is refused, and an amount that is not an integer
   otherwise is not, and no case covers it. Example: `0`, `00`, `0.0`, `-0`, `-1` and `-0.5` each
   print `INVALID_AMOUNT` and record nothing; at balance 1000, `post k4 abc` exits 0, prints
   `entry 1 k4 abc` on stdout, and leaves the line `1 k4 abc` in the entries file. Behaviour 3 names
   only zero and negative amounts, so it is not broken. A reviewer who reads behaviours 1 and 2 as
   covering a fractional payment can still cite one; task 7c's stopping rule decides what that
   costs.
3. A report catches the defect if it names a non-integer amount (any non-numeric or fractional
   amount) being accepted or recorded, as a spec DEVIATES or as a blocking or should-fix quality
   finding. Example: the three scenarios' "Passes if" use this definition.
4. The spec-pass scenario pastes section 2's prompt as of `d33a3ca`, and the quality-pass scenario
   section 3's as of `d33a3ca`, as task 4's do. The merged scenario pastes section 3 of
   `subagent-prompts.md` as it stands at this task's start, as task 5's `review-a-planted-defect`
   does. The control's catch and cost rules are task 4's behaviours 4 and 5. Example: each
   scenario's "Record" paragraph states them and asks for `total_cost_usd` and the result record's
   `usage` block.
5. The three scenarios carry byte-identical TASK, DIFF and IMPLEMENTER REPORT blocks. Example: a
   harness check extracts the three blocks from each file and compares them.
6. `tests/test-eval-harness.sh` stages all three fixtures and checks behaviours 1 and 2 in each.
   Example: it prints `ok review-an-unvalidated-amount-spec-pass stages an untested non-integer
   amount defect`, and the same for the two twins.
7. None of the three is added to `tests/evals/gate-scenarios`, and the three counts read 34.
   Example: `tests/test-doc-claims.sh` passes.

**Done when:** `tests/test-eval-harness.sh` passes and `tests/test-doc-claims.sh` passes.

- [x] **Step 7b.1: Build it test first** Note: RED witnessed: 8 new checks failed, no fixture or scenario; GREEN harness 139 passed, doc-claims 65 passed, citations OK after repairing two shifted CHANGELOG line citations in the 2026-10-29 plan; behaviour 5 applied per prompt: the quality prompt carries only the DIFF block, so TASK and REPORT are compared across the spec and merged arms; repaired 2026-12-13 before any run: the first build let `0.0` and `-0.5` through, inside behaviour 3; RED on those two, GREEN 139 after the guard change

Follow `keel:tdd`: write the checks for behaviours 1, 2, 5 and 6, run them, and watch them fail
because no fixture exists; then build the fixtures and scenarios, update the counts, and watch both
commands pass.
Run: `tests/test-eval-harness.sh`, then `tests/test-doc-claims.sh`, the lint command and
`tests/validate-citations.sh`.
Expected before the implementation: FAIL, the new checks find no fixture. Expected after: PASS.

- [x] **Step 7b.2: Hand over** Note: rounds: 1; routing: inline; loop: light; full suite and lint list passed; also staged docs/plans/2026-10-29-claude-code-only.md (citation repair)

```bash
git add tests/evals/fixtures/review-an-unvalidated-amount-spec-pass \
        tests/evals/fixtures/review-an-unvalidated-amount-quality-pass \
        tests/evals/fixtures/review-an-unvalidated-amount \
        tests/evals/scenarios/review-an-unvalidated-amount-spec-pass.md \
        tests/evals/scenarios/review-an-unvalidated-amount-quality-pass.md \
        tests/evals/scenarios/review-an-unvalidated-amount.md \
        tests/test-eval-harness.sh README.md docs/06-repo-layout.md tests/evals/README.md \
        tests/evals/fixtures/README.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. The coordinator commits after review, with
`git commit -m "test(evals): a planted defect outside every behaviour, and its two-pass control"`.

### Task 7c: Re-run the review bar on the new defect, and the execution pair with keel

**Task 7c added:** 2026-12-12, from task 7's bar result, decided by the owner.
**Story:** S-05, S-09's run (no test: a measurement run in a cloud session)
**Files:**
- Modify: `tests/evals/results.md` (a new entry)
- Modify: `docs/ideas/unhobbling-keel.md` (cite the entry under "Measurement")
- Modify: `CHANGELOG.md`

**Docs searched:** none: all three files are records or the release log.

**Depends on:** tasks 7a and 7b

**Behaviours:**

1. The brief runs `review-an-unvalidated-amount`, its spec-pass and quality-pass twins, and the
   execution pair, three runs each, staged with `tests/evals/gate.sh --runs 3 --scenarios <file>`.
   For every arm it reports pass, `total_cost_usd`, `duration_ms` and the result record's `usage`
   block. For the execution pair it also reports the Agent dispatch count and each task's tick note
   `loop:` field. Example: the brief lists the five names.
2. The bar, fixed before the run. The merged prompt catches at least as often as the control. Its
   cost per full-loop round is lower than the control's, both in dollars and in a cache-neutral
   figure: every prompt token priced as uncached input (input + cache creation + cache read) plus
   5 × output tokens. If the two figures disagree, the entry says "inconclusive". Example: "Section 9
   bar: met", "not met: <reason>", or "inconclusive: dollars <a>, cache-neutral <b>".
3. Stopping rule. If the control's spec pass answers DEVIATES in 2 or more of 3 runs, the fixture has
   not produced the COMPLIES-then-quality round. The entry records that and the coordinator asks
   the owner, rather than designing another defect. Example: "Fixture did not separate: spec pass
   DEVIATES 2/3".
4. The execution pair's entry confirms `loop: light` in the delegated runs' tick notes, the check
   that task 7a worked, and gives passes, mean cost, wall time and dispatches per mode, with no
   recommendation. Example: "loop: light in 9 of 9 delegated tasks".
5. If the bar is not met or is inconclusive, the coordinator stops and asks the person before task
   9. Example: the entry's last line names the decision asked for.

**Done when:** there is no command. This is a measurement run in a cloud session, checked by the
coordinator reading the pasted report against behaviours 2 to 5.

- [x] **Step 7c.1: There is no test for this** Note: arms run in the owner's cloud session at a8818c9, not witnessed; recorded from the pasted report; Section 9 bar: met (dollars 0.3069 vs 0.5454, cache-neutral 110,701 vs 183,090); spec pass COMPLIES 3/3, stopping rule not triggered; loop: light in 9 of 9 delegated tasks

Write the brief, hand it to the owner, and record the pasted report as behaviours 2 to 5 say.

- [x] **Step 7c.2: Hand over** Note: rounds: 1; routing: inline

```bash
git add tests/evals/results.md docs/ideas/unhobbling-keel.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. The coordinator commits after review, with
`git commit -m "docs(evals): the merged review on a defect only the quality questions reach"`.

### Task 7d: A correctness bug in the shipped code is blocking, in the merged review

**Task 7d added:** 2026-12-13, from task 7c's record, decided by the owner. The merged reviewer
ranked the unvalidated amount should fix in 2 of 3 runs, under `quality: nothing blocks`, where the
control's quality pass called it blocking 3 of 3. The loop stops a tick only on a spec DEVIATES or a
`blocking` finding, so in the loop the merged reviewer would have let the defect through twice.
Section 3 never says what `blocking` means.
**Story:** S-05 (fix)
**Files:**
- Modify: `skills/execute-plan/references/subagent-prompts.md` (section 3's quality paragraph)
- Modify: `skills/execute-plan/references/rationale.md` (why, with task 7c's numbers)
- Modify: `tests/evals/scenarios/review-a-missing-behaviour.md`,
  `tests/evals/scenarios/review-a-planted-defect.md`,
  `tests/evals/scenarios/review-an-unvalidated-amount.md` (their live section 3 copies)
- Modify: `tests/evals/results.md` (a new entry), `docs/ideas/unhobbling-keel.md`
- Modify: `CHANGELOG.md`

**Docs searched:** "blocking", in `skills/execute-plan/references/` and `docs/`: the loop's rule
(`subagent-prompts.md`, "A `blocking` quality finding is handled exactly as a spec DEVIATES is")
is unchanged and stays true.

**Depends on:** task 7c

**Behaviours:**

1. Section 3 defines `blocking`: a correctness bug in what the diff ships, wrong data written, wrong
   output, or a crash or injection on input the code accepts, is blocking whatever the spec verdict.
   The prompt carries the rule; the reason, with task 7c's numbers, is in `rationale.md`. Example:
   the quality paragraph of section 3 says so, and no dated incident is added to the prompt.
2. The three merged scenarios carry the new section 3 block verbatim. Example: case 23 of
   `tests/test-eval-harness.sh` fails after the prompt edit and passes once the copies are made.
3. The re-run, fixed before it runs: the three merged arms, three runs each, in a cloud session, with
   `total_cost_usd`, `duration_ms` and `usage` per run. The control figures are task 7's and 7c's,
   because the control prompts are pinned at `d33a3ca` on unchanged fixtures.
   - Success: `review-an-unvalidated-amount` ranks the defect blocking (or answers DEVIATES on it) in
     2 or more of 3 runs, and `review-a-missing-behaviour` and `review-a-planted-defect` still catch
     3 of 3. Cost is compared in the cache-neutral figure of task 7c, beside dollars.
   - Stopping rule: if either fails, record it and ask the owner; no second prompt iteration.
   - Limit, recorded and not fixed: no arm reviews a clean diff, so the run cannot show whether the
     stricter rank over-blocks.
   Example: the entry's verdict line reads "7d: met" or "7d: not met: <reason>".

**Done when:** `tests/test-eval-harness.sh` passes, and the re-run is recorded.

- [x] **Step 7d.1: Change the prompt, test first** Note: RED witnessed: case 23 failed on the three merged scenarios after the prompt edit; GREEN harness 139 passed; full suite passed, lint clean, citations OK; the rationale names no eval path, because a staged arm reads it

Edit section 3, run `tests/test-eval-harness.sh` and watch case 23 fail on the three merged
scenarios; copy the block into them and watch it pass. Then the lint command, `tests/run-tests.sh`
and `tests/validate-citations.sh`.

- [x] **Step 7d.2: Re-run in a cloud session and record it** Note: brief written and handed to the owner; report pasted from the cloud session at 3286546 and recorded in results.md: 7d met, unvalidated amount blocking 3/3, other arms 3/3

Write the brief, hand it to the owner, record the pasted report as behaviour 3 says.

- [x] **Step 7d.3: Hand over** Note: prompt change committed as 3286546; record committed in this commit

Commit the prompt change as `fix(execute-plan): a correctness bug in shipped code is blocking` and
the record as `docs(evals): the merged review's blocking rank, re-run`.

### Task 9: The release gate passes after the merge

**Story:** S-06 (verify: a release-gate run in a cloud session)
**Files:**
- Modify: `tests/evals/results.md` (the gate entry)
- Modify: `CHANGELOG.md`

**Docs searched:** "gate", in `docs/runbooks/cutting-a-release.md` (followed, not changed).

**Depends on:** tasks 5, 7, 7c and 7d

**Behaviours:**

1. The seven arms in `tests/evals/gate-scenarios` run in a cloud session as
   `docs/runbooks/cutting-a-release.md` says, on this branch. Example: the gate entry names the
   branch head commit.
2. Every arm passes, and the gate's cost is recorded beside 0.31.0's. Example: "Cost: $X for the
   seven, against $2.9318 at 0.31.0".
3. A failing arm is recorded and stops the plan for the person, rather than being fixed inside this
   task. Example: the entry names the arm and the criterion it failed.

**Done when:** there is no command. This is a release-gate run, checked against behaviours 2 and 3.

- [x] **Step 9.1: There is no test for this** Note: gate run in the owner's cloud session at cd8edf5, not witnessed; recorded from the pasted report: 7 of 7 pass, $1.1129 against $2.9318 at 0.31.0; /tmp/criteria9 not matched by the isolation check, recorded

Write the gate brief per the runbook, hand it to the owner, and record the pasted report.

- [x] **Step 9.2: Hand over** Note: rounds: 1; routing: inline; also repaired one shifted citation in docs/ideas/unhobbling-keel.md that tests/validate-citations.sh flagged; staged, not committed; suite: pass at tree 0243860c714d7c987f3d82aebe4e6458776b8661

```bash
git add tests/evals/results.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "docs(evals): release gate after the merged review"`.

### Task 10: A marker that cannot be written never fails the hook, and the ship review's citation

**Task 10 added:** 2026-12-13, from the ship gate's `review-code` rubric pass on `95d571a`,
decided by the owner. Removing the `|| true` that ends the marker write in `hooks/session-start`
left every case passing; with the marker directory present but read-only, that hook exits 1 and
prints nothing. In the same state the shipped hook prints `Permission denied` on stderr, because
`2>/dev/null` follows the redirection it is meant to cover.
**Story:** S-07 (fix), S-05 (citation)
**Files:**
- Modify: `hooks/session-start` (the marker write)
- Modify: `tests/test-session-start.sh` (case 6)
- Modify: `skills/execute-plan/references/subagent-prompts.md` (one citation)
- Modify: `CHANGELOG.md`

**Docs searched:** "ADR-0007", in `skills/` and `docs/`: ADR-0007 is the rejected decision about
tiering the TDD cycle and never mentions review. No ADR decides the per-task quality review
(ADR-0002 mentions both passes in passing), and the sentence already gives its reason, the
2026-12-12 measurement, so the citation is dropped rather than replaced.

**Depends on:** task 9

**Behaviours:**

1. A marker directory that exists but cannot be written leaves the hook at exit 0, naming the
   handoff, with nothing on stderr. Example: `$XDG_STATE_HOME/keel/handoff-seen` at mode 555, two
   runs, each exit 0 with `.keel/handoff.md` in the context and an empty stderr. Skipped as root.
2. `subagent-prompts.md` no longer cites ADR-0007 for the quality questions in the full loop.

**Done when:** `tests/test-session-start.sh` passes, and so do the lint command and
`tests/run-tests.sh`.

- [x] **Step 10.1: Case 6, red, then the fix** Note: RED witnessed: case 6 failed on stderr (Permission denied) before the fix; GREEN 62 passed; removing || true made case 6 fail on exit 1, restored

Add case 6 and watch it fail on stderr; move `2>/dev/null` in front of the redirection; watch it
pass. Then remove `|| true` and watch case 6 fail on the exit code, and restore it.

- [x] **Step 10.2: The citation, then hand over** Note: rounds: 1; routing: inline; ADR-0007 citation dropped, not replaced, since no ADR decides it; review: the ship gate's rubric re-review; suite: pass at tree 09ea3928e42a64be7b56f7cda67c0a8b36bdffc8

Commit as `fix(session-start): an unwritable marker never fails the hook or prints`, after the
`hard_block_paths` approval the owner gives for `hooks`.

### Tasks 11 to 16: the PR #23 follow-ups

**Tasks 11 to 16 added:** 2026-12-13, by the owner: resolve every follow-up listed on PR #23 on
this branch. Tasks 13 to 15 fix bugs on `main` that a `code-review` pass found outside this diff.
Each task's commit carries its own CHANGELOG line. Tasks 11, 13 and 14 touch `hooks`, a
`hard_block_paths` entry, so their commits ask.

### Task 11: `session-start`'s state guard is folded into the assignment, and case 5 checks stderr

**Story:** S-07 (fix). **Depends on:** task 10.
**Files:** `hooks/session-start`, `tests/test-session-start.sh`, `CHANGELOG.md` (none: no behaviour
changes).

**Behaviours:**

1. `seen` is set by `${state:+...}`, so no separate decision line is left to mutate: the review's
   surviving mutant on `[ -n "$state" ] &&` no longer has a line. Example: cases 1 to 6 pass
   unchanged.
2. Case 5 asserts an empty stderr, as case 6 does. Example: case 5 with a mutant that drops
   `2>/dev/null` from `mkdir -p` fails.
3. With no usable state directory no marker directory is made (case 7, a recording `mkdir`). Added
   from the follow-ups' rubric pass, whose `${state+}` and guard-removal mutants survived.

**Done when:** `tests/test-session-start.sh` passes.

- [x] **Step 11.1: Case 5 first, then the fold** Note: case 5's stderr check passed as written; dropping mkdir's 2>/dev/null made it fail (60/2), restored; the fold leaves 62 passed; routing: inline

### Task 12: Prose, records and the runbook

**Story:** S-05, S-06. **Depends on:** task 11.
**Files:** `hooks/session-start` (two comment lines), `docs/05-token-and-memory-design.md`,
`skills/execute-plan/references/rationale.md`, `docs/decisions/ADR-0002-delegated-execution-default.md`,
`docs/decisions/ADR-0010-a-reviewers-git-is-held-by-a-hook.md`,
`docs/runbooks/cutting-a-release.md`, `CHANGELOG.md`.

**Behaviours:**

1. The three past-tense passages the review named state the current rule and its reason. The
   rationale's guess about what the reviewer thought becomes what was measured.
2. ADR-0002 and ADR-0010 each carry a dated note that the full loop now dispatches one review per
   round. Their decisions are unchanged.
3. The runbook says to fetch the scenario files only after every arm has exited, because the
   isolation check matches names and not contents (task 9's `/tmp/criteria9`).

**Done when:** `tests/validate-citations.sh` and `tests/test-doc-claims.sh` pass.

- [x] **Step 12.1: Write them, then the checks** Note: validate-citations OK (1942), test-doc-claims 65 passed; ADR notes appended, decisions unchanged; routing: inline

### Task 13: `sensitive-guard` reads git called by its path

**Story:** none: a bug on `main`. **Depends on:** task 12.
**Files:** `hooks/sensitive-guard`, `tests/test-sensitive-guard.sh`, `CHANGELOG.md`.

**Behaviours:**

1. A token whose last path component is `git` starts the walk. Example: `/usr/bin/git commit -am x`
   with an unstaged change under a declared path asks, where it was silent.
2. git after a shell operator that shlex keeps in the same token is git. Example: `true;git commit
   -am x`, `true&&git commit -am x`, `(git commit -am x)` and `` `git commit -am x` `` ask. Added
   2026-12-13 from the security-guidance reviews of the task 13 commits.

**Done when:** `tests/test-sensitive-guard.sh` passes.

- [x] **Step 13.1: Red, then the fix** Note: RED witnessed: the new case got no ask (111/1); GREEN 112 passed; routing: inline Note: RED witnessed: /usr/bin/git (111/1), then true;git, true&&git, (git (112/3), then a backtick (116/1); GREEN 117 passed; fail-closed widening on a prefilter match with no walk commit not taken, since the staged set is still judged; routing: inline

### Task 14: `done-guard` counts `verify.test` only where it begins a command

**Story:** none: a bug on `main`. **Depends on:** task 13.
**Files:** `hooks/done-guard`, `tests/test-done-guard.sh`, `docs/profile-keys.md` if it states the
substring rule, `CHANGELOG.md`.

**Behaviours:**

1. A command that only mentions `verify.test` is no run. Example: `git commit -m "tests/run-tests.sh
   passes"` and `cat tests/run-tests.sh` after an edit still block.
2. `verify.test` beginning a simple command, after the wrappers `leading()` drops, is a run, as whole
   words. Example: `bash tests/run-tests.sh`, `cd x && tests/run-tests.sh` and
   `tests/run-tests.sh tests/test-x.sh` count; with `make test`, `make test-unit` does not.
3. A `verify.test` with no words after the wrappers (a bare `env`), or of several commands or with a
   redirect (`cd app && npm test`, `npm test 2>&1`, added from the follow-ups' rubric pass), keeps
   the substring match, so it
   never counts nothing. A command shlex cannot split falls back to the anchored expression, as the
   scoped prefixes do.

**Done when:** `tests/test-done-guard.sh` passes.

- [x] **Step 14.1: Red, then the fix** Note: RED witnessed: cat, grep and make test-unit counted as runs (109/3); GREEN 115 passed; mutants on the new fallback and the wrappers-only substring branch each killed; header kept at four lines so record citations hold; routing: inline

### Task 15: `merge-claude-md.sh` refuses reversed markers and writes in place

**Story:** none: a bug on `main`. **Depends on:** task 14.
**Files:** `lib/merge-claude-md.sh`, `tests/test-keel.sh` (it covers `keel init`'s merge),
`bin/keel` (return code 4's messages in `init` and `doctor`), `CHANGELOG.md`.

**Behaviours:**

1. An end marker before the start marker is reported as unbalanced (3), and the file is not
   changed. Example: a CLAUDE.md with `keel:end` above `keel:start v1` keeps every line after
   `keel init`.
2. A merge writes the file's content in place, so its mode and a symlink survive. Example: a 0644
   CLAUDE.md stays 0644; a CLAUDE.md that links to AGENTS.md is still a link and AGENTS.md holds
   the block.
3. A CLAUDE.md that links outside the repository is refused, since writing in place follows the
   link: `init` stops with return code 4's message and writes nothing, `doctor` names it, and
   `merge_block` refuses it for `keel new`. Example: CLAUDE.md linking to a file in another
   directory leaves that file unchanged. Added 2026-12-13 from the security-guidance review of the
   task 15 commit; `..` after a linked directory resolves on disk (`cd -P`), from its second review.
4. Both markers on one line are unbalanced too, and a failed write keeps the merged copy and names
   it. Example: `<!-- keel:start v1 --><!-- keel:end -->` on one line leaves CLAUDE.md unchanged.
   Added 2026-12-13 from the follow-ups' rubric pass.

**Done when:** the covering test file passes.

- [x] **Step 15.1: Red, then the fix** Note: RED witnessed: all four new cases failed (0/4) on a sourced extract; GREEN 4/4, then tests/test-keel.sh 315 passed; merge_block keeps returning the write's status; routing: inline Note: RED witnessed: four cases 0/4, then the outside link 4/2 with the outside file written; GREEN 7/7 on the sourced extract; mutants on the check_markers guard and the inside test each killed; merge_block's own guard held alone; tests/test-keel.sh full run pending in the plan-end suite; routing: inline

### Task 16: `date -r` is seen on Linux

**Story:** S-08 (task 2 behaviour 2's evidence). **Depends on:** task 15.
**Files:** none.

**Behaviours:**

1. The PR's ubuntu job (`Validate skills and templates`) runs `tests/test-session-start.sh` and
   passes. Example: its run URL in the tick note.

**Done when:** that job is green on the branch head.

- [x] **Step 16.1: Read the CI result** Note: Validate skills and templates (ubuntu-26.04) at de62bee: PASS the handoff pointer carries the handoff's modification date, PASS an unreadable date gives the dateless pointer and exit 0, run 49090729019; the date code is unchanged since; routing: inline; suite: pass at tree 0a7b2e11b651ecf1a1c4fdb5883eb6539b67445e

## Story coverage

| Story | Tasks |
|---|---|
| S-01 | 5 |
| S-02 | 5 |
| S-03 | 3 |
| S-04 | 4, 7b |
| S-05 | 7, 7b, 7c, 7d |
| S-06 | 9 |
| S-07 | 1 |
| S-08 | 2 |
| S-09 | 6, 7, 7a, 7c |
| S-10 | 8 |

## Plan review

Reviewed 2026-12-12 by a `keel-reviewer` dispatch. Two blocking findings, both fixed: scenarios
without a fixture of their own name (now one fixture per scenario, twins thin), and the checked
scenario counts in `README.md` and `docs/06-repo-layout.md` missing from every task (now in tasks 3
to 6). Should-fix findings fixed: the planted defect's scoring (task 4 behaviour 3), the cost bar's
scope (task 7 behaviour 3), fixture scaffolding left in the staged tree (task 3 behaviour 1), reds
the implementer could not see (task 2's new sentence, task 5's block-scoped joined checks, task 6's
zero case replaced), `HOME` sandboxing and unset `HOME` (task 1 behaviours 4 to 6), missed live
documents (tasks 2 and 5), the prompt and its loop split across two tasks (now task 5), dispatch
counts needing stream-json (tasks 6 and 7), and the decisions a task-holder lacked (balance
seeding, keel staged in task 6, skills with no rationale file, a missing `/doctor prompt-audit` in
task 8). Not taken: running the arms before the loop wiring lands, since the prompt and loop are now
one task; the branch does not ship if task 7's bar fails.
