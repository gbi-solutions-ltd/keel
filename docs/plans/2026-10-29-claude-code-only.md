# Remove Codex support: keel on Claude Code only Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** this repository serves Claude Code only: every Codex path is gone, `keel init` writes no
`AGENTS.md`, and keel states and checks the minimum Claude Code version its gates need.
**Stories:** none. Bernard chose on 2026-10-29 to plan from the design instead of writing a PRD and
stories first, so write-plan's stories step is skipped by that decision. The requirements are the
design's goals G1 to G4 and the verification clauses of ADR-0013 and ADR-0014.
**ADRs:** ADR-0013 (Claude Code is the only harness), ADR-0014 (the manifest becomes a Claude Code
feature ledger), ADR-0012 (a task carries two steps), ADR-0011 (task 8 edits skill bodies and
references, so the release that ships this owes a gate arm for skill text)
**Architecture:** [`docs/architecture/claude-code-only.md`](../architecture/claude-code-only.md).
A probe settles first whether Codex would still run keel's hooks once its manifest is gone. Then
the Codex branches leave the hooks, the multi-harness plumbing leaves `bin/keel`, the Codex rows
leave the ledger and its generated artifacts, and only then does the ledger gain its new consumer,
the derived minimum version. Skill wording, the eval tooling and the documents follow.
**Implementer routing:** inherit
**Delivery:** pull-request
**Concurrent batches:** none. Every task repairs the citations its own edits break, wherever they
are, so no task's files are fully known before it runs and none may share a tree with another.
`keel plan batches` output is recorded under "Notes for the coordinator".

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}` (for example
  `tests/test-sensitive-guard.sh`), lint `shellcheck -x bin/keel bin/keel-fleet lib/*.sh
  lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh
  tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard
  hooks/done-guard hooks/review-guard`. No typecheck or format command exists.
- Never start on `main`. Work on `design/claude-code-only` or a branch cut from it.
- `hard_block_paths` in `.keel/profile.json`: `hooks`, `lib/harness`, `settings.json`,
  `.github/workflows`, `templates/ci-review.yml`, `lib/context_watch.py`. Tasks 2, 3, 4, 6, 7, 11,
  11b and 12 to 15 touch them, which is why routing is `inherit`.
- **History is not edited to remove Codex.** History is `CHANGELOG.md` entries for released
  versions, `docs/plans/`, `docs/audits/`, `docs/ideas/`, `docs/decisions/`, `tests/evals/results.md`,
  `docs/architecture/tiered-multi-harness-support.md`,
  `docs/architecture/tiered-multi-harness-claim-inventory.md` and
  `docs/stories/tiered-multi-harness-support.md`. Bernard decided on 2026-10-29 that ADR-0013's
  verification clause, which lists changelog, plans, audits and superseded documents, is read as
  covering every record directory. ADRs are never edited beyond a status row.
- **Every task repairs every citation its own edits break, wherever it is, history included.**
  `tests/validate-citations.sh` checks `path:line` citations, and `tests/validate-skills.sh` checks
  the `x-keel-read-by` markers in `templates/profile.schema.json`. Repointing a pointer in a record
  is allowed (`tests/validate-citations.sh:165-167`). A citation into a file a task deletes becomes
  the backticked path without a line, followed by "(deleted after v0.26.0)". Both validators run in
  every task's `Done when:`, because removing lines is what this plan does and moved lines are what
  they catch. A red from either during a task is that task's, never "a red this task did not cause".
- ADR-0014: a `provides|claude` row grants its primitive only with source, version and date all
  present. Absent evidence fails, never passes.
- A schema bump lands in one commit with its fingerprint in `tests/validate-skills.sh`
  (`schema_fingerprint_for`), its pin in `tests/test-doc-claims.sh`, and this repository's own
  `.keel/profile.json`.
- `docs/standards.md`: scripts parse under bash 3.2; prose wraps at 100 columns; every rule carries
  its reason; shipped prose states the current state and history lives in the changelog; a check is
  never stricter than correct output.
- No em dash or en dash anywhere, in code, comments, docs or commit messages.
- Commits are conventional, signed off (`git commit -s`), with no attribution footer. Never
  `git add -A`, `git add .` or `git commit -a`: stage named paths.

---

### Task 1: Probe whether Codex runs keel's hooks without `.codex-plugin/`, and how a Codex user installs v0.26.0

**Story:** G3, ADR-0013
**Files:**
- Modify: `docs/architecture/claude-code-only.md`

**Interfaces:**
- Consumes: Codex CLI on this machine (`codex-cli 0.153.4` on 2026-10-29)
- Produces: a probe record in `docs/architecture/claude-code-only.md` section 7, with a verdict line
  reading exactly `Codex loads keel's hooks without .codex-plugin: yes` or `... : no`, and an
  install line reading `Codex install at v0.26.0: <the command>`. Tasks 2 and 10 read both lines

**Depends on:** none

**Behaviours:**

1. The probe runs against a throwaway `CODEX_HOME` and a copy of this repository at the current
   commit with `.codex-plugin/` removed, never against `~/.codex`. Example: after the probe,
   `~/.codex/config.toml` is byte-identical to before it, and the throwaway directory is deleted.
2. The copy's `hooks/hooks.json` has one extra `SessionStart` or `PreToolUse` hook that writes a
   marker file, and the probe trusts the plugin's hooks as Codex requires. Example: the record says
   whether the marker file existed after one `codex exec` run of a harmless prompt such as
   `echo hi`.
3. The verdict line follows the evidence. Example: Codex refuses to install the copy, or installs it
   and the marker is absent after trusting: `no`. The marker is present: `yes`.
4. The install line is a command the probe ran. Example: the command installs keel from
   `gbi-solutions-ltd/keel` at the `v0.26.0` tag into a second throwaway `CODEX_HOME`, and the
   record quotes the output line showing the plugin installed at that ref. If no command can pin a
   ref, the line names the fallback the probe ran instead, such as cloning the tag and installing
   from the local path.
5. The record carries the date, the Codex version, and the exact commands, so it can be re-run.

**Done when:** there is no command. This is a probe against an external tool, and its output is the
record; the reviewer checks the record names its commands and that `~/.codex` was not touched.

- [x] **Step 1.1: There is no test for this** Note: probe run by the implementer, not witnessed by the coordinator; spec reviewer re-checked the ~/.codex checksum and the tag commit

This task is a probe of Codex's behaviour, which no test in this repository can exercise. Run it as
the behaviours say, then write the record. Run `tests/validate-citations.sh` after writing it.
Expected: OK.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; spec COMPLIES, three wording points noted (install line joins two commands)

```bash
git add docs/architecture/claude-code-only.md
git status --porcelain
```

Stage exactly that path and stop. **Do not commit.** The coordinator commits after both review
passes, with `git commit -s -m "docs(architecture): record whether Codex runs keel's hooks without its manifest"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 2: `sensitive-guard` drops the Codex block, or keeps only a refusal, per the probe

**Story:** G1, ADR-0013
**Files:**
- Modify: `hooks/sensitive-guard`
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 1's verdict line
- Produces: nothing new. The hook no longer sources `lib/harness/resolve.sh`

**Depends on:** task 1

**Behaviours:**

1. The hook no longer sources the resolver or reads the capability ledger. Example: `grep -c
   resolve.sh hooks/sensitive-guard` prints 0, and the cases in `tests/test-sensitive-guard.sh` for
   an unresolvable or unreadable manifest are removed, since they would pass while testing nothing.
2. **If task 1's verdict is `no`:** the hook does not detect Codex, and its `EXIT` trap answers
   `ask` on every exit but 0. Examples: with `CODEX_VERSION=0.153.4` set, a profile listing
   `src/auth` and `src/auth/t.go` staged, `git commit -m x` gets the same `ask` and exit 0 as without
   the variable; a `python3` shim earlier on `PATH` that exits 2 makes the same commit print the
   `ask` decision with "the guard failed unexpectedly" and exit 0; `grep -ic codex
   hooks/sensitive-guard tests/test-sensitive-guard.sh` prints 0 for both.
3. **If task 1's verdict is `yes`:** the hook keeps one refusal, with no resolver, at the point it
   refuses today: after the cheap gate and the empty-list check, so only a command that looks like a
   commit in a repository declaring a non-empty `hard_block_paths` reaches it, keeping the header's
   rule that a repository asking for nothing is never blocked. There, `CODEX_VERSION` set makes it
   print to stderr that Codex discards `ask` and that Codex users stay on v0.26.0, and exit 2. A
   comment above it cites task 1's record. The trap keeps exempting 0 and 2. Examples: with
   `CODEX_VERSION=0.153.4` set, a profile listing `src/auth` and `git commit -m x`, the hook exits 2
   and its stderr names v0.26.0; with the same variable and `ls`, or with a profile declaring
   `"hard_block_paths": []`, it exits 0 with no output.
   (Corrected by the coordinator on 2026-10-30, before task 2 was dispatched: the first wording
   refused every Bash event on Codex, which contradicted the hook's own invariant.)
4. Everything the hook did on Claude Code is unchanged. Example: the existing cases that set no
   `CODEX_VERSION` and do not depend on the resolver pass unchanged, including the crash case and
   the unreadable-profile case.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 2.1: Build it test first** Note: built by the implementer; red quoted (25 passed, 2 failed) and reproduced by the spec reviewer against HEAD's hook

Follow `keel:tdd` for each behaviour that applies under task 1's verdict: write its test from the
example, run it, and watch it fail for the reason the behaviour names, then write the minimal
implementation and watch it pass.
Run: `tests/test-sensitive-guard.sh`
Expected before the implementation: FAIL. Under `no`, the case for behaviour 2 fails because the
hook exits 2 with `CODEX_VERSION` set. Under `yes`, the case for behaviour 3 fails because the hook
reads the ledger and its message does not name v0.26.0. Expected after: PASS. Quote the failing
output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES after a retry (first reviewer lost to a network error); quality: no blocking, four should-fix carried into task 2b and task 10

```bash
git add hooks/sensitive-guard tests/test-sensitive-guard.sh
git status --porcelain
```

Stage those paths, and any file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(sensitive-guard): drop the Codex branch the probe allows"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.

### Task 2b: `sensitive-guard` detects Codex by a signal its hook actually receives

Added by the coordinator on 2026-10-30 from task 2's quality review, which found the refusal keys on
`CODEX_VERSION` while ADR-0004 records that variable as set for shell commands Codex's exec tool
runs, and names the `turn_id` field of a hook's stdin payload as the hook-side signal. If the hook
process does not inherit the variable, the refusal never fires on Codex and the sensitive commit
goes through with its `ask` discarded.

**Story:** G1, ADR-0013
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `docs/architecture/claude-code-only.md` (the probe record in section 7 only)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 2's refusal block
- Produces: two lines in section 7's probe record: `Codex hook environment has CODEX_VERSION: no`
  and `Codex hook payload has turn_id: not measured`, each followed by its evidence

**Depends on:** task 2

**Behaviours:**

1. The record says what was and was not measured. Example: section 7 gains the two Interfaces lines.
   The evidence for the first is the 2026-10-30 run: Codex's `SessionStart` hook ran with no
   `CODEX_VERSION` in its environment, and its payload keys were `cwd`, `hook_event_name`, `model`,
   `permission_mode`, `session_id`, `source` and `transcript_path`. The second says `PreToolUse`
   never fired because the run's `codex exec` failed authentication, so `turn_id` was not observed,
   and that Bernard chose on 2026-10-30 to detect both signals rather than probe again. No further
   probe is run.
   (Revised by the coordinator on 2026-10-30: the first probe cost the user's Codex login, see the
   notes.)
2. The refusal fires on either signal. Examples: an event containing `"turn_id":"t1"` with no
   `CODEX_VERSION`, a profile listing `src/auth` and `git commit -m x` exits 2 with stderr naming
   keel v0.26.0; the same with `CODEX_VERSION=0.153.4` set and no `turn_id` also exits 2; a Claude
   Code event with neither still gets `ask` and exit 0. The `turn_id` match is a builtin `case` on
   the raw event for the JSON key `"turn_id"`, in the style of the commit filter.
3. The refusal names keel's release once, unambiguously. Example: its stderr reads that keel v0.26.0
   is the last keel release that supports Codex and gives the install line from section 7's probe
   record; it does not say "stay on v0.26.0" next to the word Codex alone.
4. The dead CDPATH guard goes. Example: line 34's `unset CDPATH` and its comment are removed, since
   no `cd` remains in the hook, and the CDPATH case in `tests/test-sensitive-guard.sh` is either
   removed or kept as a plain "run by a relative path" case whose comment names no resolver.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 2b.1: Build it test first** Note: built by the implementer after a revision mid-task (detect both signals); reds quoted for behaviours 2 to 4; the first probe run failed auth and was not repeated

Write behaviour 1's record first; then follow `keel:tdd` for behaviours 2 to 4: write each test
from its example, watch it fail for the reason it names, then implement.
Run: `tests/test-sensitive-guard.sh`
Expected before the implementation: FAIL, the case for behaviour 3 fails because the message says
"stay on v0.26.0", and the case for behaviour 2 fails because the hook asks instead of exiting 2 on
a `turn_id` event. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 2b.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES; quality: no blocking, five should-fix or consider carried into task 2c and task 10

```bash
git add hooks/sensitive-guard tests/test-sensitive-guard.sh docs/architecture/claude-code-only.md
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(sensitive-guard): detect Codex by the signal its hooks receive"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.

### Task 2c: `sensitive-guard` never reads a Claude Code session as Codex

Added by the coordinator on 2026-10-30 from task 2b's quality review. Claude Code 2.1.314's
`MessageDisplay` hook input already carries `turn_id`, so if its `PreToolUse` input ever gains one,
the refusal would hard-block sensitive commits on Claude Code. Bernard chose on 2026-10-30 to gate
the refusal on `CLAUDE_PROJECT_DIR` being empty: Claude Code exports it to hook processes, and the
Codex 0.153.4 binary has no such variable.

**Story:** G1, ADR-0013
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `docs/architecture/claude-code-only.md` (the "Probe: what a Codex hook receives" record only)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 2b's refusal and its two detection signals
- Produces: nothing new

**Depends on:** task 2b

**Behaviours:**

1. The refusal fires only when `CLAUDE_PROJECT_DIR` is empty or unset, and then on either signal.
   Examples, each with a profile listing `src/auth`, `src/auth/t.go` staged and `git commit -m x`:
   `CLAUDE_PROJECT_DIR` unset and `"turn_id":"t1"` in the event exits 2; `CLAUDE_PROJECT_DIR` unset
   and `CODEX_VERSION=0.153.4` exits 2; `CLAUDE_PROJECT_DIR=/repo` with `"turn_id":"t1"` in the event
   prints the `ask` decision and exits 0; `CLAUDE_PROJECT_DIR=/repo` with `CODEX_VERSION=0.153.4`
   prints the `ask` decision and exits 0. Every Codex case sets or unsets the variable explicitly,
   so the result does not depend on the environment the suite runs in.
2. The `turn_id` match is on the key, not a value. Example: the pattern is `*'"turn_id":'*`, an
   event whose `tool_input.description` is exactly `turn_id` (so the raw event holds
   `"description":"turn_id"`) with `CLAUDE_PROJECT_DIR` unset and no `CODEX_VERSION` gets `ask`, and
   the compact `"turn_id":"t1"` event still exits 2.
3. The hook's comment states what is known and cites it. Example: it says Codex's `PreToolUse`
   input requires `turn_id` per its schema (the citation already used in
   `docs/decisions/ADR-0004-a-guarantee-belongs-to-a-repository-and-harness-pair.md`), that its
   `SessionStart` input has none, that Claude Code's `PreToolUse` input had none on 2.1.314 while its
   `MessageDisplay` input does, and that `CLAUDE_PROJECT_DIR` is why that cannot turn into a block.
   The probe record gains one sentence saying the observed `SessionStart` keys are consistent with
   a schema that requires `turn_id` on `PreToolUse` and not on `SessionStart`.
4. The CDPATH case asserts behaviour, not text. Example: the case added by task 2b that greps the
   hook for `CDPATH` is removed, or replaced by one that fails only when the hook contains a `cd`
   and no `CDPATH` guard; the plain relative-path case stays.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 2c.1: Build it test first** Note: built by the implementer; red quoted (33 passed, 3 failed) and reproduced by the spec reviewer against HEAD's hook

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-sensitive-guard.sh`
Expected before the implementation: FAIL, the cases for behaviour 1 with `CLAUDE_PROJECT_DIR=/repo`
fail because the hook exits 2, and the case for behaviour 2 fails because a `"turn_id"` value is
read as the key. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 2c.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES; quality: no blocking, the CDPATH text check is stricter than correct output and the gate's limit is unstated, both in the follow-ups

```bash
git add hooks/sensitive-guard tests/test-sensitive-guard.sh docs/architecture/claude-code-only.md
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(sensitive-guard): never read a Claude Code session as Codex"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.

### Task 3: `done-guard` and the context watch read Claude Code transcripts only

**Story:** G1, ADR-0013
**Files:**
- Modify: `hooks/done-guard`
- Modify: `lib/context_watch.py`
- Modify: `templates/profile.schema.json` (its `x-keel-read-by` markers into the two files)
- Test: `tests/test-done-guard.sh`
- Test: `tests/test-context-watch.sh`
- Plus each file whose citation into `hooks/done-guard` or `lib/context_watch.py` this task's edits
  break. The review found these: `lib/harness/capabilities:71`, `docs/snapshot.md:72`,
  `docs/profile-keys.md:59`, `tests/validate-skills.sh:886`,
  `docs/ideas/declared-profile-keys-take-effect.md:83` and
  `docs/plans/2026-09-07-declared-profile-keys-take-effect.md` lines 402 and 810

**Interfaces:**
- Consumes: nothing new
- Produces: nothing new. `is_codex_rollout`, `_codex_turn_id`, `codex_turn_tool_calls`,
  `_measure_codex`, `declared_window`, `_window_over` and the `codex` value of `transcript_kind` are
  removed

**Depends on:** none

**Behaviours:**

1. `done-guard` reads the turn's tool calls from a Claude Code transcript as before. Example: the
   existing Claude Code transcript cases in `tests/test-done-guard.sh` pass unchanged.
2. A rollout-shaped transcript is no longer read as one, so the guard stays silent on it, which is
   its fail-open behaviour for a transcript it cannot read. Example: a transcript written inline in
   the test, one row in the rollout shape the old reader recognised (a `turn_context` row then a
   `custom_tool_call` row for `apply_patch` editing `src/a.py`, and no test run), under
   `gates.done_verified: required`, makes `done-guard` block before this task and produce no output
   and exit 0 after it. (Corrected by the coordinator on 2026-10-30 from task 3's report: the old
   reader picks up `custom_tool_call` rows only, so a `function_call` row was silent before the task
   and its test could not have gone red.)
3. The context watch measures Claude Code transcripts as before. Example: the existing Claude Code
   cases in `tests/test-context-watch.sh` pass unchanged, and the cases for a declared window on a
   rollout are removed.
4. The rollout readers and their cases are removed. Example: `grep -ic codex hooks/done-guard
   lib/context_watch.py tests/test-done-guard.sh tests/test-context-watch.sh` prints 0 for each.
5. Every citation and schema marker into the two files still resolves. Example:
   `tests/validate-citations.sh` reports OK and `tests/validate-skills.sh` reports no FAIL for
   `gates.context_warn_pct` or any other `code:lib/context_watch.py` marker.

**Done when:** `tests/test-done-guard.sh` and `tests/test-context-watch.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 3.1: Build it test first** Note: built by the implementer; red quoted (22 passed, 1 failed) and reproduced by the spec reviewer against HEAD; behaviour 2's row type corrected in the plan from the implementer's finding

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-done-guard.sh`
Expected before the implementation: FAIL, the case for behaviour 2 fails because `done-guard` reads
the rollout row and blocks. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 3.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES; quality: no blocking, three should-fix (snapshot.md:173 citation moved to task 10, a test comment, the schema sentence task 4 owns) and six consider, in the final report

```bash
git add hooks/done-guard lib/context_watch.py templates/profile.schema.json \
        tests/test-done-guard.sh tests/test-context-watch.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "refactor(hooks): read Claude Code transcripts only"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.

### Task 4: `bin/keel` serves one harness, and `harnesses` is retired in schema 7

**Story:** G1, G3, ADR-0013, ADR-0014
**Files:**
- Modify: `bin/keel`
- Modify: `bin/keel-fleet`
- Modify: `lib/harness/claude.sh`
- Modify: `templates/profile.schema.json`
- Modify: `tests/generate-profile-keys.sh`
- Modify: `docs/profile-keys.md` (regenerated by `tests/generate-profile-keys.sh`)
- Modify: `.keel/profile.json` (`schema_version` only)
- Modify: `tests/validate-skills.sh` (the `schema_fingerprint_for` entry for 7)
- Modify: `tests/test-doc-claims.sh` (the `SCHEMA_VERSION` pin)
- Test: `tests/test-keel.sh`, `tests/test-keel-2.sh`, `tests/test-keel-3.sh`, `tests/test-keel-4.sh`,
  `tests/test-keel-5.sh`, `tests/test-keel-fleet.sh`
- Plus each file whose citation into `bin/keel` or `lib/harness/claude.sh` this task's edits break,
  including the `code:lib/harness/claude.sh` markers in `templates/profile.schema.json`

**Interfaces:**
- Consumes: nothing new
- Produces: `SCHEMA_VERSION=7` in `bin/keel`; a `retired_keys` row `harnesses|7|<message>` whose
  message reads "This plugin serves Claude Code only, and Codex support ended at v0.26.0. Delete the
  key."; `keel doctor --json` without a `harnesses` field; `keel-fleet` output without a harnesses
  column

**Depends on:** none

**Behaviours:**

1. `--harness` is refused with a reason rather than silently ignored, since init ignores unknown
   flags (`bin/keel:1492`) and a user passing it expects it to do something. Example: `keel init
   --harness codex` exits 1 with a message naming `--harness`, "Claude Code only" and v0.26.0, and
   writes nothing.
2. `keel init` writes no `harnesses` key and no `.codex/` file. Example: `keel init` in a fresh
   repository that also contains a tracked `.codex/config.toml` produces a `.keel/profile.json`
   with `"schema_version": 7` and no `harnesses` key, and creates no file under `.codex/`.
3. A schema 6 profile that lists `harnesses` still loads, and doctor reports the key as retired.
   Example: `keel doctor` on a profile with `"schema_version": 6` and `"harnesses": ["claude",
   "codex"]` prints a warning naming `harnesses`, "retired in schema 7" and v0.26.0, alongside the
   existing schema 6 warning.
4. Doctor reports the agent files keel wrote for Codex as no longer managed. Example: `keel doctor`
   in a repository with `.codex/agents/keel-fanout.toml` or `.codex/agents/keel-implementer.toml`
   prints one warning that this plugin no longer manages them, naming v0.26.0; a repository with
   only its own `.codex/config.toml` gets no such line.
5. Doctor drops its harness detection. `harness_running`, the "running under" and "cannot determine
   which harness" lines, the Codex trust parser, the Codex install warning and the `running = codex`
   branches of the context window messages are removed. Example: with `CODEX_HOME` pointing at a
   `config.toml` containing `[hooks.state."keel"]` and `CODEX_VERSION` set, `keel doctor` prints the
   same lines as without them, and the `HSECTION` filter in `tests/test-keel-4.sh` is updated to the
   lines that remain.
6. `keel doctor --json` and `keel-fleet` lose the harness set. Example: `keel doctor --json` after
   init has no `harnesses` key, and `keel-fleet` over one repository prints no harnesses column;
   `tests/test-keel-2.sh` and `tests/test-keel-fleet.sh` assert both.
7. The multi-harness plumbing is gone. Example: `grep -nE
   'harness_each|HARNESS_SET|harness_set_for_repo|harness_hooks_trusted|HARNESS_FLAG|harness_running'
   bin/keel` prints nothing. `grep -ni codex bin/keel` prints only the message lines of behaviours
   1, 3 and 4, and each carries a trailing comment `# names Codex: the v0.26.0 notice`.
8. `lib/harness/claude.sh` keeps its writers and loses the "six functions, and codex.sh implements
   the same six" contract language. Example: the test asserting claude.sh implements the contract by
   name is removed, `grep -ic codex lib/harness/claude.sh` prints 0, and `keel init` writes the same
   `.claude/settings.json` as before this task for a Claude-only repository.
9. The schema, its fingerprint, its pin, its generated page and this repository's profile move to 7
   together. Example: `templates/profile.schema.json` has no `harnesses` property and no Codex text
   (today at lines 348, 378 and 518); `tests/validate-skills.sh` reports no fingerprint failure;
   `tests/test-doc-claims.sh` passes with its pin at 7 and the dogfood check reading 7 from
   `.keel/profile.json`; regenerating `docs/profile-keys.md` produces no diff.

**Done when:** `tests/test-keel-4.sh`, `tests/test-keel-2.sh` and `tests/test-keel-fleet.sh` pass,
and so do `tests/test-keel.sh`, `tests/test-keel-3.sh`, `tests/test-keel-5.sh` and
`tests/test-doc-claims.sh`; `tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 4.1: Build it test first** Note: built by the implementer; red reproduced by the spec reviewer against HEAD's bin/keel (test-keel-4 90 passed, 22 failed); report's red came from an earlier test-file state

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass. The
Codex sections of `tests/test-keel-4.sh` ("which harnesses a repository serves" and "a repository
that serves Codex") are removed in this step, after the new cases for behaviours 1 to 6 are written
and seen failing.
Run: `tests/test-keel-4.sh`
Expected before the implementation: FAIL, the cases for behaviours 1, 2 and 3 fail because init
accepts `--harness`, writes `harnesses` and schema 6, and doctor reports no retired key. Expected
after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES; quality: no blocking, parser blindness moved to task 4b, doc lines and citation drift sweep to task 10

```bash
git add bin/keel bin/keel-fleet lib/harness/claude.sh templates/profile.schema.json \
        tests/generate-profile-keys.sh docs/profile-keys.md .keel/profile.json \
        tests/validate-skills.sh tests/test-doc-claims.sh tests/test-keel.sh tests/test-keel-2.sh \
        tests/test-keel-3.sh tests/test-keel-4.sh tests/test-keel-5.sh tests/test-keel-fleet.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
`lib/harness/codex.sh` stays until task 6, because `tests/test-harness-claims.sh` still resolves
the delegation profiles through it. **Do not commit.** The coordinator commits after both review
passes, with `git commit -s -m "refactor(keel): serve one harness, and retire profile.harnesses in schema 7"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 4b: the retired-key checks read the register by running it

Added by the coordinator on 2026-10-30 from task 4's quality review: task 4 wrote the `harnesses`
row of `retired_keys` as a `printf` so it could carry a comment, and `tests/test-doc-claims.sh`
still parses the register's text, so its "this repository's own profile sets no retired key" case
reads the key as `printf '%s\n' 'harnesses` and cannot see it.

**Story:** G1, ADR-0013
**Files:**
- Modify: `tests/test-doc-claims.sh`
- Modify: `tests/validate-skills.sh`
- Modify: `lib/harness/claude.sh` (its header comment only)
- Test: `tests/test-validate-skills.sh`

**Interfaces:**
- Consumes: `retired_keys` in `bin/keel`, which prints one `path|version|message` row per line
- Produces: nothing new

**Depends on:** task 4

**Behaviours:**

1. Both checks read the register by running `retired_keys` from `bin/keel`, not by parsing its
   source. Example: with a copy of `.keel/profile.json` that gains `"harnesses": []`, the
   test-doc-claims case for this repository's own profile fails naming `harnesses`; without it, the
   case passes. `tests/validate-skills.sh` still reports `harnesses` as declared.
2. A row spelled another way is still read. Example: in a fixture `bin/keel` whose `retired_keys`
   emits one row with `echo "foo.bar|7|gone"`, both checks read the key `foo.bar`; a
   test-validate-skills case pins it.
3. `lib/harness/claude.sh`'s header lists every function `bin/keel` calls from it. Example: the list
   names `harness_context_file` and `harness_config_dirs`, and says `cmd_doctor` calls
   `harness_context_file` as well as `harness_doctor_findings`.

**Done when:** `tests/test-doc-claims.sh` and `tests/test-validate-skills.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 4b.1: Build it test first** Note: built by the implementer; both reds reproduced by the spec reviewer against HEAD's parsers

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-doc-claims.sh` and `tests/test-validate-skills.sh`
Expected before the implementation: FAIL, the case for behaviour 1 passes on a profile that sets
`harnesses`, so its negative variant fails; the case for behaviour 2 fails because an `echo` row is
not parsed. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 4b.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES; quality: no blocking, the extraction can fail silently and is duplicated, which task 4c removes

```bash
git add tests/test-doc-claims.sh tests/validate-skills.sh lib/harness/claude.sh tests/test-validate-skills.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "test: read the retired-key register by running it"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.

### Task 4c: the retired-key register lives in a file both bin/keel and the checks source

Added by the coordinator on 2026-10-30 from task 4b's quality review. Task 4b's checks extract
`retired_keys` from `bin/keel` with a `sed` range and `eval`, and when that extraction fails (a
header written `retired_keys () {`, a row starting with `}`, an unbound variable) both read an empty
register and pass in silence, which is the blindness task 4b set out to close. The extraction is
also written twice.

**Story:** G1, ADR-0013
**Files:**
- Create: `lib/retired-keys.sh`
- Modify: `bin/keel`
- Modify: `tests/validate-skills.sh`
- Modify: `tests/test-doc-claims.sh`
- Modify: `lib/harness/claude.sh` (its header comment only)
- Modify: `CONTRIBUTING.md` (its sentence on where a removed key is registered)
- Test: `tests/test-validate-skills.sh`, `tests/test-keel-4.sh`
- Plus each file whose citation into `bin/keel` this task's edits break

**Interfaces:**
- Consumes: `retired_keys` as task 4 left it in `bin/keel`
- Produces: `lib/retired-keys.sh`, defining `retired_keys` (same output: one `path|version|message`
  row per line) and nothing else, with no top-level command; `bin/keel` sources it and lists it in
  its install check (`_need`)

**Depends on:** task 4b

(Corrected by the coordinator on 2026-10-30 after the first implementer stopped without editing:
behaviour 1 said `tests/test-keel-4.sh` passes unchanged, which its fixed count of Codex notices
in `bin/keel` makes impossible, and behaviour 2's example quoted the wrong `sed` form and could not
fail.)

**Behaviours:**

1. `bin/keel` behaves as before. Example: `keel doctor` on a schema 6 profile with `harnesses` still
   warns that it is retired in schema 7. `tests/test-keel-4.sh`'s count of Codex notices moves with
   the row: `bin/keel` names Codex on exactly 2 lines and `lib/retired-keys.sh` on exactly 1, each
   ending `# names Codex: the v0.26.0 notice`. `CONTRIBUTING.md` says a removed key gets a line in
   `lib/retired-keys.sh`.
2. Both checks source `lib/retired-keys.sh` and run `retired_keys`, with no `sed` and no `eval`.
   Example: `grep -cF "sed -n '/^retired_keys" tests/validate-skills.sh tests/test-doc-claims.sh`
   prints 0 for both, and neither file evaluates text taken from `bin/keel`.
3. A register that cannot be read, or reads empty, fails loudly. Example: in a
   `tests/test-validate-skills.sh` fixture whose `lib/retired-keys.sh` is missing, or defines
   `retired_keys` to print nothing, the validator fails with a message naming
   `lib/retired-keys.sh`; `tests/test-doc-claims.sh` fails the same way if the register reads empty.
4. The test-doc-claims canary does not hard-code a key. Example: it copies the profile, sets the
   first key `retired_keys` prints (today the dotted `gates.tdd`, so the edit creates nested
   objects), and expects that key named; its temporary directory is removed by an `EXIT` trap.
5. `lib/harness/claude.sh`'s header is accurate. Example: `harness_config_paths` is described as
   printing `committed|<path>` and `local|<path>` lines, `harness_doctor_findings` names its phase
   argument, and the paragraph after the list does not call `harness_context_file` "the last".

**Done when:** `tests/test-validate-skills.sh`, `tests/test-doc-claims.sh` and `tests/test-keel-4.sh`
pass, and `tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 4c.1: Build it test first** Note: built by the second implementer after the plan correction; reds reproduced by the spec reviewer against HEAD (124/5, 61/3, 112/4)

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-validate-skills.sh`
Expected before the implementation: FAIL, the case for behaviour 3 fails because a missing or empty
register passes in silence. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 4c.2: Hand over** Note: rounds: 2 (the first stopped on a plan defect, no edits); routing: inherit; loop: full; spec COMPLIES with the full suite green on the staged tree; quality: no blocking, a partially failing register still reads as shorter (follow-up)

```bash
git add lib/retired-keys.sh bin/keel tests/validate-skills.sh tests/test-doc-claims.sh \
        lib/harness/claude.sh CONTRIBUTING.md tests/test-validate-skills.sh tests/test-keel-4.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "refactor(keel): keep the retired-key register in a file the checks source"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 5: `keel init` stops writing `AGENTS.md`

**Story:** G1, ADR-0013
**Files:**
- Modify: `bin/keel`
- Delete: `AGENTS.md`
- Test: `tests/test-keel.sh`, `tests/test-keel-4.sh`
- Plus each file whose citation into `bin/keel` this task's edits break

**Interfaces:**
- Consumes: task 4's single-harness `bin/keel`
- Produces: nothing new

**Depends on:** task 4

**Behaviours:**

1. `keel init` writes the managed block to `CLAUDE.md` only. Example: `keel init` in a fresh
   repository creates `CLAUDE.md` with the `<!-- keel:start` block, creates no `AGENTS.md`, and its
   summary line names `CLAUDE.md` alone.
2. An existing `AGENTS.md` is left exactly as it was. Example: a repository whose `AGENTS.md` holds
   an older keel block and a user paragraph has a byte-identical `AGENTS.md` after `keel init`.
3. `keel doctor` no longer checks `AGENTS.md`. Example: `keel doctor` in a repository whose
   `AGENTS.md` has a stale keel block prints no line naming `AGENTS.md`.
4. This repository's own `AGENTS.md` is removed, since `CLAUDE.md` carries the same block. Example:
   `git ls-files AGENTS.md` prints nothing.

**Done when:** `tests/test-keel.sh` and `tests/test-keel-4.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 5.1: Build it test first** Note: built by the implementer; red reproduced by the spec reviewer against HEAD (303 passed, 6 failed)

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-keel.sh` and `tests/test-keel-4.sh`
Expected before the implementation: FAIL, the case for behaviour 1 fails because init creates
`AGENTS.md`. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 5.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; spec COMPLIES; the plan's 'git add AGENTS.md' fails after git rm, the deletion was staged with git rm; doctor's link scan of AGENTS.md moved to task 5b

```bash
git add bin/keel AGENTS.md tests/test-keel.sh tests/test-keel-4.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "feat(init): write CLAUDE.md only, and leave AGENTS.md to other harnesses"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 5b: `keel doctor` reads no `AGENTS.md` at all

Added by the coordinator on 2026-10-30 from task 5's review. Bernard decided on 2026-10-29 that
`keel doctor` stops checking `AGENTS.md`; task 5 removed the marker check but kept `AGENTS.md` in
the referenced-docs scan, so a link in it to an uncommitted document still gets a doctor line.

**Story:** G1, ADR-0013
**Files:**
- Modify: `bin/keel`
- Test: `tests/test-keel.sh`, `tests/test-keel-2.sh`
- Plus each file whose citation into `bin/keel` this task's edits break

**Interfaces:**
- Consumes: task 5's `bin/keel`
- Produces: nothing new

**Depends on:** task 5

**Behaviours:**

1. Doctor's referenced-docs scan reads `CLAUDE.md`, `README.md` and the docs folder as before, and not
   `AGENTS.md`. Example: a repository whose `AGENTS.md` links `docs/missing.md` (an uncommitted file)
   gets no doctor line naming `AGENTS.md`; the same link in `CLAUDE.md` still gets its line.
2. `keel new` writes no `AGENTS.md`. Example: after `keel new` in an empty directory, `AGENTS.md` does
   not exist and `CLAUDE.md` carries the `<!-- keel:start` block.
3. The comment in `tests/test-keel-2.sh` that calls `AGENTS.md` one of "the two keel writes into
   itself" says what is true now. Example: it names `CLAUDE.md` as the one file keel writes the block
   into.

**Done when:** `tests/test-keel.sh` and `tests/test-keel-2.sh` pass, and `tests/validate-citations.sh`
and `tests/validate-skills.sh` report OK.

- [x] **Step 5b.1: Build it test first** Note: built by the implementer; red reproduced by the spec reviewer against HEAD (310 passed, 1 failed); behaviour 2 held on arrival and was proven able to fail

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-keel.sh`
Expected before the implementation: FAIL, the case for behaviour 1 fails because doctor prints a
line beginning `AGENTS.md links`. Behaviour 2's case passes on arrival, since task 5 already
removed the writer; say so in the report and prove it able to fail by putting the writer back.
Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 5b.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; spec COMPLIES

```bash
git add bin/keel tests/test-keel.sh tests/test-keel-2.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(doctor): read no AGENTS.md at all"`. Paste the `git status --porcelain`
output into your report; if it lists anything this task did not touch, say so and leave it
unstaged.

### Task 6: the ledger, its generator and its claims hold Claude Code rows only

**Story:** G1, G2, ADR-0013, ADR-0014
**Files:**
- Modify: `lib/harness/capabilities`
- Modify: `tests/generate-harness-artifacts.sh`
- Modify: `docs/harness-support.md` (regenerated)
- Delete: `hooks/hooks.codex.json`
- Delete: `.codex-plugin/plugin.json`
- Delete: `lib/harness/codex.sh`, which nothing sources after task 4
- Delete: `tests/fixtures/transcripts/codex.jsonl`
- Modify: `tests/supply-chain-scan.sh`
- Modify: `docs/05-token-and-memory-design.md`, `docs/07-open-decisions.md` (their
  `harness=codex` claim markers only)
- Modify: `docs/06-repo-layout.md` (the link to `.codex-plugin/` only)
- Modify: `lib/harness/claude.sh` (the comment near `harness_context_file` only)
- Test: `tests/test-harness-resolve.sh`, `tests/test-harness-claims.sh`, `tests/test-supply-chain.sh`
- Plus each file whose citation into a deleted or changed file breaks. The review found these for
  `lib/harness/codex.sh`: `tests/validate-skills.sh:348`, `tests/test-validate-skills.sh:178`,
  `docs/ideas/harness-held-dispatch-guarantees.md:94`,
  `docs/ideas/independence-of-a-delegated-review.md:109`,
  `docs/ideas/declared-profile-keys-take-effect.md:88` and
  `docs/plans/2026-09-07-declared-profile-keys-take-effect.md:135`

**Interfaces:**
- Consumes: tasks 2 to 4, after which nothing outside `lib/harness/` and the tests names `codex` as
  a harness
- Produces: a ledger with `provides|claude|...` and `requires|...` rows only

**Depends on:** tasks 2, 2b, 2c, 3, 4, 4b, 4c and 5b

**Behaviours:**

1. The ledger has no Codex rows and no Codex commentary. Example: `grep -ic codex
   lib/harness/capabilities` prints 0, and `harness_active_gates claude` lists the same five gates as
   before the task.
2. The generator produces Claude Code artifacts only. Example: `tests/generate-harness-artifacts.sh
   codex` exits non-zero with its usage message, `tests/generate-harness-artifacts.sh claude`
   produces a `hooks/hooks.json` identical to the committed one, and `hooks/hooks.codex.json`,
   `.codex-plugin/` and `lib/harness/codex.sh` do not exist.
3. `docs/harness-support.md` is regenerated with one harness column. Example: its gates table has
   the columns `Gate` and `claude`, its provenance table has no `codex` row, and the "What Tier B
   cannot claim" section is gone; regenerating produces no diff.
4. No current document carries a `harness=codex` claim marker. Example: `grep -rln 'harness=codex'
   --include=*.md README.md docs/0*.md docs/harness-support.md docs/profile-keys.md` prints nothing,
   and `tests/test-harness-claims.sh` passes.
5. The resolver's evidence rule still holds for Claude Code rows. Example: in
   `tests/test-harness-resolve.sh` a `provides|claude` fixture row with a blank version makes
   `harness_gate_active claude <its gate>` return non-zero, as before; the Codex fixtures and
   expectations are removed.
6. The delegation profile check resolves on Claude Code alone. Example: `tests/test-harness-claims.sh`
   reports "delegation profile keel-fanout resolves on claude" and no "on codex" case.
7. Item 9 of `tests/test-harness-claims.sh`, which requires `skills/security-audit/SKILL.md` to say
   "Claude Code" and exists only for ADR-0004, is deleted. The fresh-clone checks it sits beside
   (`if [ -f "$M" ]`, around lines 319 to 379) are kept by moving them out of that condition, since
   `$M` is the deleted manifest. Example: after the task, the fresh-clone cases still print PASS.
8. The supply chain scan no longer special-cases `hooks.codex.json`. Example: `grep -c codex
   tests/supply-chain-scan.sh tests/test-supply-chain.sh` prints 0 for both, and
   `tests/test-supply-chain.sh` passes.
9. Every citation into a deleted file reads as the backticked path without a line, followed by
   "(deleted after v0.26.0)". Example: `tests/validate-citations.sh` reports OK.
10. `lib/harness/claude.sh`'s comment near `harness_context_file` no longer says keel writes
    `AGENTS.md` for every repository. Example: `grep -n AGENTS.md lib/harness/claude.sh` prints no
    line claiming keel writes it. (Added by the coordinator on 2026-10-30 from task 5's report.)

**Done when:** `tests/test-harness-resolve.sh`, `tests/test-harness-claims.sh` and
`tests/test-supply-chain.sh` pass, and `tests/validate-citations.sh` and `tests/validate-skills.sh`
report OK.

- [x] **Step 6.1: Build it test first** Note: built by the implementer; reds reproduced by the spec reviewer against HEAD (58/6, 22/5)

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-harness-claims.sh` and `tests/test-harness-resolve.sh`
Expected before the implementation: FAIL, the cases for behaviours 1 and 2 fail because the ledger
still has Codex rows and the generator still accepts `codex`. Expected after: PASS. Quote the
failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 6.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES; quality: no blocking, four should-fix routed to tasks 7, 8 and 10

```bash
git add lib/harness/capabilities tests/generate-harness-artifacts.sh docs/harness-support.md \
        hooks/hooks.codex.json .codex-plugin/plugin.json lib/harness/codex.sh \
        tests/fixtures/transcripts/codex.jsonl tests/supply-chain-scan.sh \
        docs/05-token-and-memory-design.md docs/07-open-decisions.md docs/06-repo-layout.md \
        lib/harness/claude.sh tests/test-harness-resolve.sh tests/test-harness-claims.sh \
        tests/test-supply-chain.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "refactor(harness): hold Claude Code rows only in the capability ledger"`. Paste
the `git status --porcelain` output into your report; if it lists anything this task did not touch,
say so and leave it unstaged.

### Task 7: keel states and checks its minimum Claude Code version

**Story:** G2, ADR-0014
**Files:**
- Modify: `lib/harness/resolve.sh`
- Modify: `tests/generate-harness-artifacts.sh`
- Modify: `docs/harness-support.md` (regenerated)
- Modify: `bin/keel`
- Modify: `README.md` (the minimum version line only)
- Modify: `tests/keel-test-lib.sh`
- Modify: `lib/harness/capabilities` (its header comments only)
- Test: `tests/test-harness-resolve.sh`, `tests/test-harness-claims.sh`, `tests/test-keel-4.sh`
- Plus each file whose citation into `bin/keel` or `lib/harness/resolve.sh` this task's edits break,
  and each test file that runs doctor without `tests/keel-test-lib.sh`

**Interfaces:**
- Consumes: task 6's Claude-only ledger
- Produces, all in `lib/harness/resolve.sh`, pure bash with no python3 and no external command:
  - `harness_version_ge A B`: returns 0 when version `A` is at or above `B`, comparing each dotted
    field as a number, else 1.
  - `harness_gate_version GATE`: prints the highest version among the evidenced `provides|claude`
    rows for the primitives `GATE` requires; prints nothing and returns 1 if none.
  - `harness_min_version`: prints the highest `harness_gate_version` over every gate in a
    `requires` row; prints nothing and returns 1 if none.
- Produces in `bin/keel`: `KEEL_CLAUDE`, the command doctor runs as `"$KEEL_CLAUDE" --version`,
  defaulting to `claude`, following the `KEEL_CAPABILITIES` override pattern
  (`lib/harness/resolve.sh:47-56`).
- Produces in README: the value between `<!-- keel:min-claude-code -->` and
  `<!-- /keel:min-claude-code -->` on one line.

**Depends on:** task 6

**Behaviours:**

1. The minimum is derived from the ledger. Example: with today's rows, `harness_min_version` prints
   `2.1.302`, because `pretooluse_agent_type` is the highest required primitive (`validated_word_ceiling`
   has no `requires` row). In a fixture whose highest required row is `2.1.296`, it prints `2.1.296`;
   adding a `provides|claude` row at `2.1.310` for a primitive no `requires` row names leaves it at
   `2.1.296`; a required row with a blank version is ignored, so the fixture prints the next highest.
2. Versions compare numerically. Example: `harness_version_ge 2.1.302 2.1.99` returns 0,
   `harness_version_ge 2.1.99 2.1.302` returns 1, `harness_version_ge 2.1.302 2.1.302` returns 0.
3. The support page states the minimum. Example: the regenerated `docs/harness-support.md`
   contains the line "Minimum Claude Code version: 2.1.302, the highest version a gate's primitive
   was verified on."
4. README and the ledger agree, and the claims test fails when they do not. Example: README
   contains `<!-- keel:min-claude-code -->2.1.302<!-- /keel:min-claude-code -->`; changing it to
   `2.1.300` makes `tests/test-harness-claims.sh` fail with a message naming both values.
5. Doctor compares the installed Claude Code with the minimum, through `KEEL_CLAUDE`. Examples, with
   `KEEL_CLAUDE` set to a stub script:
   - the stub prints `2.1.312 (Claude Code)`: doctor prints a `good` line naming 2.1.312 and 2.1.302;
   - the stub prints `2.1.280 (Claude Code)`: doctor prints a `warn` line naming 2.1.280, 2.1.302,
     and each gate whose `harness_gate_version` is above 2.1.280;
   - `KEEL_CLAUDE` names a command that does not exist, or the stub prints `garbage`: doctor prints a
     `warn` that it cannot tell whether this Claude Code runs keel's gates, and no `good` line;
   - the stub sleeps 10 seconds: doctor kills it after 5 seconds, using a background process and a
     polling loop since neither `timeout` nor `gtimeout` can be assumed, and prints the same "cannot
     tell" warning; the doctor run finishes in under 7 seconds.
6. The version is parsed without python3, since `tests/test-keel.sh:887` caps doctor's python3
   starts. Example: that test passes with its cap unchanged.
7. The suite's doctor runs do not depend on the machine's Claude Code. Example: `tests/keel-test-lib.sh`
   exports `KEEL_CLAUDE` pointing at a stub that prints the current minimum, so the roughly 140
   doctor runs across the test files print the same line on a machine with `claude` and on CI
   without it, and the baseline diff at `tests/test-keel-4.sh` (around 983 to 994) and the warning
   count in `tests/test-keel-2.sh` are unchanged. Test files that run doctor without the library set
   the same variable.
8. The claim registry is proved to check the harness, not only the name. Example: a fixture in
   `tests/test-harness-claims.sh` tagging a known gate under an unknown harness,
   `<!-- keel:claim gate=session-start harness=ghost -->`, is reported as `ghost/session-start`; the
   fixture file named `ceiling.md` is renamed for what it now tests. (From task 6's quality review:
   its fixtures used only names the ledger never had, which fail whatever the harness.)
9. Comments state one harness. Example: `lib/harness/capabilities`' header no longer says "What each
   harness provides" or "on every harness lacking", and `tests/test-harness-resolve.sh`'s wire-format
   comment and its "every harness" / "some harness" wording use the ledger header's words; the "no
   Codex artifact remains" loop moves out of the `if [ -x "$GEN" ]` block it does not belong to.
   (From task 6's quality review.)

**Done when:** `tests/test-harness-resolve.sh`, `tests/test-harness-claims.sh` and
`tests/test-keel-4.sh` pass, and `tests/validate-citations.sh` and `tests/validate-skills.sh` report
OK.

- [x] **Step 7.1: Build it test first** Note: built by the implementer; reds reproduced by the spec reviewer against HEAD (68/9, claims 2, keel-4 7)

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-harness-resolve.sh`
Expected before the implementation: FAIL, the cases for behaviours 1 and 2 fail because
`harness_min_version` and `harness_version_ge` do not exist. Expected after: PASS. Quote the failing
output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 7.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; spec COMPLIES; quality: no blocking as ranked, but a TERM-ignoring claude hangs doctor and an empty minimum reads as a pass; both fixed in task 7b

```bash
git add lib/harness/resolve.sh tests/generate-harness-artifacts.sh docs/harness-support.md bin/keel \
        README.md tests/keel-test-lib.sh lib/harness/capabilities tests/test-harness-resolve.sh \
        tests/test-harness-claims.sh tests/test-keel-4.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired or that now sets
`KEEL_CLAUDE`, by name, and stop. **Do not commit.** The coordinator commits after both review
passes, with `git commit -s -m "feat(doctor): derive and check keel's minimum Claude Code version"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 7b: the version check never hangs and never passes on nothing

Added by the coordinator on 2026-10-30 from task 7's quality review: a `claude` that ignores SIGTERM
makes doctor wait without limit, which breaks task 7's "gives up within 5 seconds"; an unreadable
ledger makes the minimum empty and doctor print "meets keel's minimum, " with nothing after it.

**Story:** G2, ADR-0014
**Files:**
- Modify: `bin/keel`
- Test: `tests/test-keel-4.sh`, `tests/test-harness-resolve.sh`
- Plus each file whose citation into `bin/keel` this task's edits break

**Interfaces:**
- Consumes: task 7's doctor block, `harness_min_version` and `harness_gate_version`
- Produces: nothing new

**Depends on:** task 7

**Behaviours:**

1. A `claude` that ignores SIGTERM is still stopped. Example: a stub that runs `trap '' TERM; exec
   sleep 60` makes doctor print the timed-out warning and return within 30 seconds; no stub process
   is left running afterwards.
2. The hang test does not depend on doctor's own speed. Example: the existing "killed after 5
   seconds" case uses a stub sleeping 60 seconds and asserts doctor ends within 30, so it passes on
   a loaded machine.
3. The warning names its cause. Examples: `KEEL_CLAUDE` naming a missing command says it was not
   found; a stub that sleeps past the limit says it was stopped after 5 seconds; a stub printing
   `garbage` says its output named no version. None prints a `good` line.
4. Common version spellings parse. Examples: `v2.1.312`, `2.1.303-beta.1 (Claude Code)` and a
   version on the second line after a warning line each give the `good` line naming 2.1.312, 2.1.303
   or the version printed.
5. An empty minimum never reads as a pass. Example: with `KEEL_CAPABILITIES` pointing at an empty
   file, doctor prints a warning that it cannot read keel's minimum and no `good` line about Claude
   Code.
6. A malformed ledger version is caught by the ledger test, not by doctor's arithmetic. Example: a
   case in `tests/test-harness-resolve.sh` asserts every `provides` row's version matches
   `^[0-9]+(\.[0-9]+)+$`, and a fixture with `2.1.x` fails it.

**Done when:** `tests/test-keel-4.sh` and `tests/test-harness-resolve.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 7b.1: Build it test first** Note: built by the implementer; reds reproduced by the spec reviewer against HEAD (119 passed, 9 failed); first post-staging suite run failed the 30-second bound at load average about 43, rerun green

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-keel-4.sh`
Expected before the implementation: FAIL, the case for behaviour 1 fails because doctor waits on
the stub past 30 seconds, and the case for behaviour 5 fails because doctor prints the `good` line.
Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 7b.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; spec COMPLIES; the wall-clock hang tests flake under load and cannot tell a kill from a stub that finished, task 7c replaces them

```bash
git add bin/keel tests/test-keel-4.sh tests/test-harness-resolve.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(doctor): the version check never hangs and never passes on nothing"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 7c: the version check's hang tests prove the kill without timing it

Added by the coordinator on 2026-10-30 from task 7b's review. Task 7b's hang cases assert doctor ends
within 30 seconds; a loaded machine took 109 seconds once, and the reviewer showed that neither a
time bound nor "the warning printed and no stub is left" can tell a kill from a stub that finished
its own sleep: against the old TERM-then-wait code both passed after 62 seconds.

**Story:** G2, ADR-0014
**Files:**
- Test: `tests/test-keel-4.sh`

**Interfaces:**
- Consumes: task 7b's doctor block
- Produces: nothing new

**Depends on:** task 7b

**Behaviours:**

1. The hang cases prove the kill with a marker, not a clock. Example: the stub is a shell, not
   replaced by `exec`, that ignores TERM for behaviour 1's case, starts `sleep 60` in the background,
   waits for it, and only then writes an `ended` file. Each case asserts the "stopped after 5 seconds"
   warning, that `ended` does not exist, and that the stub's shell pid is gone; no case asserts a
   wall-clock bound. The orphaned `sleep` is killed by the test's cleanup.
2. The marker cases fail against task 7's code. Example: with `bin/keel`'s `kill -KILL` put back to
   a plain `kill` followed by `wait`, the behaviour 1 case fails because `ended` exists.
3. The pid check reads only this case's stub. Example: the pid file is emptied before each case, so
   a reaped pid from the case before cannot be checked again.
4. The test's cleanup chains to the library's `EXIT` trap rather than copying it, and removes every
   directory the version cases create.
5. The spelling cases check parsing, not today's minimum. Example: `v2.1.312`,
   `2.1.303-beta.1 (Claude Code)` and the second-line version each appear as the parsed version in
   either the `ok` line or the "older than" line, so a ledger row at 2.1.304 does not turn them red.

**Done when:** `tests/test-keel-4.sh` passes.

- [x] **Step 7c.1: Build it test first** Note: built by the implementer; red on a scratch copy with plain kill (124 passed, 1 failed) reproduced by the spec reviewer

Follow `keel:tdd`. For behaviours 1 and 2, write the marker cases, run them against a scratch copy of
`bin/keel` with the plain `kill` and `wait` put back, and watch them fail because `ended` exists;
then run them against the real `bin/keel` and watch them pass. Quote both runs. Behaviours 3 to 5
are test changes; show each still passes and, for 5, that it passes with a scratch ledger whose
highest required row is 2.1.304.
Run: `tests/test-keel-4.sh`
Expected before (on the scratch copy): FAIL, `ended` exists. Expected after: PASS.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 7c.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; spec COMPLIES

```bash
git add tests/test-keel-4.sh
git status --porcelain
```

Stage that path and stop. **Do not commit.** The coordinator commits after the review pass, with
`git commit -s -m "test(doctor): prove the version check's kill with a marker, not a clock"`. Paste
the `git status --porcelain` output into your report; if it lists anything this task did not touch,
say so and leave it unstaged.

### Task 8: skills and agents stop hedging for another harness

**Story:** G1, ADR-0013
**Files:**
- Modify: `skills/create-skill/SKILL.md`
- Modify: `skills/security-audit/SKILL.md`
- Modify: `skills/review-code/references/rubric-pass.md`
- Modify: `skills/execute-plan/references/subagent-prompts.md`
- Modify: `skills/write-plan/references/plan-review.md`
- Modify: `skills/write-plan/references/plan-template.md`
- Modify: `skills/keel/references/asking-questions.md`
- Modify: `skills/context-budget/SKILL.md` (its `AGENTS.md` line only)
- Modify: `agents/keel-reviewer.md`
- Modify: `tests/validate-skills.sh`
- Test: `tests/test-validate-skills.sh`

**Interfaces:**
- Consumes: task 6, which deletes the check that needed "Claude Code" in `security-audit`
- Produces: a rule in `tests/validate-skills.sh` that fails when a file under `skills/` or `agents/`
  names Codex

**Depends on:** task 6

**Behaviours:**

1. No skill or agent names Codex, and the validator holds that. Example: `tests/validate-skills.sh`
   gains a rule that lists any line under `skills/` or `agents/` matching `codex` case-insensitively
   and fails; a case in `tests/test-validate-skills.sh` shows it firing on a fixture skill containing
   "on Codex" and passing on one without.
2. The hedges for a harness without the plugin's features become plain statements for Claude Code,
   keeping the fallback for a session without the plugin where one is described. Example:
   `rubric-pass.md`'s "Where the agent type does not exist, on Codex or in a session without the
   plugin" reads "Where the agent type does not exist, in a session without the plugin"; the
   `security-audit` sentences "**Claude Code only.**" and "Neither has a Codex counterpart, so on
   that harness nothing watches between runs" are removed.
3. `plan-template.md`'s "Where the harness has a plan mode" names Claude Code's plan mode directly,
   and the sentence about a harness with no plan mode keeps only the headless or scheduled case.
   Example: the paragraph contains "plan mode" and does not contain "harness with no plan mode".
4. The model-pin rule in `tests/validate-skills.sh` (around lines 322 to 348) keeps its check and
   gets a reason that does not rest on Codex. Example: its comment says a dispatch names its model or
   a delegation profile because `docs/ideas/model-routing.md` measured which model the reading should
   run on, and the comment no longer cites `lib/harness/codex.sh`. The same goes for the comment
   around line 326 ("written for Codex at .codex/agents/keel-fanout.toml") and for
   `tests/test-validate-skills.sh` around line 178: each states today's reason, that `agents/*.md`
   is where Claude Code turns a delegation profile into a model, and none says what a deleted file
   relied on. (Widened by the coordinator on 2026-10-30 from task 6's quality review.)
5. `skills/context-budget/SKILL.md` no longer says keel writes `AGENTS.md`. Example: its line 23
   area names `CLAUDE.md` as the file the keel block lives in. (From task 5's report.)
6. The skills still validate under their budgets. Example: `tests/validate-skills.sh` reports
   "25 skills validated" and no FAIL, and every changed `SKILL.md` stays under the 700 word ceiling.

**Done when:** `tests/test-validate-skills.sh` passes, and `tests/validate-skills.sh` and
`tests/validate-citations.sh` report OK.

- [x] **Step 8.1: Build it test first** Note: built by the implementer; reds reproduced by the spec reviewer against HEAD (130 passed, 3 failed; five Codex lines, exit 1)

Follow `keel:tdd`. Write behaviour 1's rule and its case first, run it, and watch the rule fail on
the current files, listing the Codex lines in `create-skill/SKILL.md`, `security-audit/SKILL.md` and
the three references; then make the wording changes and watch it pass.
Run: `tests/test-validate-skills.sh` and `tests/validate-skills.sh`
Expected before the implementation: FAIL, the new rule lists the Codex lines. Expected after: PASS.
Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 8.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; spec COMPLIES; four wording points moved to task 10

```bash
git add skills/create-skill/SKILL.md skills/security-audit/SKILL.md \
        skills/review-code/references/rubric-pass.md skills/execute-plan/references/subagent-prompts.md \
        skills/write-plan/references/plan-review.md skills/write-plan/references/plan-template.md \
        skills/keel/references/asking-questions.md skills/context-budget/SKILL.md \
        agents/keel-reviewer.md tests/validate-skills.sh \
        tests/test-validate-skills.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "docs(skills): stop hedging for another harness"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.

### Task 9: the eval tooling stages Claude Code only

**Story:** G1, ADR-0013
**Files:**
- Modify: `tests/evals/stage.sh`
- Modify: `tests/evals/README.md`
- Modify: `tests/evals/gate-scenarios` (its comment only)
- Test: `tests/test-eval-harness.sh`
- Plus each file whose citation into `tests/evals/stage.sh` this task's edits break

**Interfaces:**
- Consumes: nothing
- Produces: nothing

**Depends on:** none

**Behaviours:**

1. `stage.sh` has no `--harness` option. Example: `tests/evals/stage.sh --harness codex <scenario>`
   exits non-zero and prints its existing "unknown flag" message (`tests/evals/stage.sh:54`), and a
   run without the option stages the Claude Code recipe exactly as before.
2. The eval README and scenario list describe Claude Code only. Example: `grep -ic codex
   tests/evals/README.md tests/evals/stage.sh tests/evals/gate-scenarios` prints 0 for each.
   `tests/evals/results.md` is history and is not edited.
3. The Codex recipe cases leave `tests/test-eval-harness.sh`. Example: `grep -ic codex
   tests/test-eval-harness.sh` prints 0, and the file's other cases pass unchanged.

**Done when:** `tests/test-eval-harness.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 9.1: Build it test first** Note: built by the implementer; red reproduced by the spec reviewer against HEAD (113 passed, 2 failed)

Follow `keel:tdd` for each behaviour: write its test from the example, run it, and watch it fail
for the reason the behaviour names, then write the minimal implementation and watch it pass.
Run: `tests/test-eval-harness.sh`
Expected before the implementation: FAIL, the case for behaviour 1 fails because `stage.sh` accepts
`--harness codex`. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 9.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; spec COMPLIES

```bash
git add tests/evals/stage.sh tests/evals/README.md tests/evals/gate-scenarios tests/test-eval-harness.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "test(evals): stage Claude Code only"`. Paste the `git status --porcelain` output
into your report; if it lists anything this task did not touch, say so and leave it unstaged.

### Task 10: the documents state Claude Code only, and the changelog names the last Codex release

**Story:** G3, G4, ADR-0013
**Files:**
- Modify: `README.md`
- Modify: `CHANGELOG.md` (the Unreleased section only)
- Modify: `docs/01-architecture.md`, `docs/02-skill-catalog.md`, `docs/03-install-and-distribution.md`,
  `docs/04-plugin-strategy.md`, `docs/05-token-and-memory-design.md`, `docs/06-repo-layout.md`,
  `docs/07-open-decisions.md`
- Modify: `docs/snapshot.md`, `docs/standards.md`, `docs/runbooks/cutting-a-release.md`
- Modify: `docs/ideas/keel-on-codex.md`, `docs/stories/tiered-multi-harness-support.md` (a
  superseded status line at the top of each, nothing else)
- Modify: `docs/ideas/claude-code-features-assessed-2026-10-29.md` (its Next row and its case
  against, per behaviour 6)
- Modify: `docs/architecture/claude-code-only.md` (section 7's Codex rows, per behaviour 8)
- Test: `tests/test-doc-claims.sh`

**Interfaces:**
- Consumes: tasks 1 to 9; task 1's verdict and install lines
- Produces: nothing

**Depends on:** tasks 1 to 9

**Behaviours:**

1. No current document names Codex as supported. Example: `grep -rni codex README.md docs/0*.md
   docs/snapshot.md docs/standards.md docs/runbooks templates` prints only lines that state Codex
   support ended at v0.26.0, and each of those lines contains `v0.26.0`.
2. README says how a Codex user continues. Example: README contains a sentence that v0.26.0 is the
   last release with Codex support, task 1's install line verbatim, and that a separate keel Codex
   plugin is planned.
3. The release runbook no longer bumps a Codex manifest. Example: `grep -c codex-plugin
   docs/runbooks/cutting-a-release.md` prints 0.
4. The changelog's Unreleased section records the removal. Example: it has entries for the removal
   of Codex support naming v0.26.0, `keel init` no longer writing `AGENTS.md`, `profile.harnesses`
   retired in schema 7, `--harness` refused, the minimum Claude Code version check, and
   `sensitive-guard`'s change as task 2 made it.
5. The superseded records say so at the top. Example: the first lines of `docs/ideas/keel-on-codex.md`
   and `docs/stories/tiered-multi-harness-support.md` carry "Superseded on 2026-10-29 by ADR-0013";
   nothing else in them changes.
6. The idea record no longer waits on this decision. Example: its Next row names `write-plan` for
   items 1 to 4 and 9; its "Strongest argument" paragraph no longer rests on ADR-0004's two strengths
   of guarantee; item 8's verdict notes its ADR-0005 reason is gone and the item is reopened; and the
   minimum it names is 2.1.302, per task 7.
7. The README claims still check. Example: `tests/test-doc-claims.sh` passes.
8. The design's failure table matches task 1's probe. Example: the row for a Codex user installing
   from `main` no longer says "nothing loads"; it says Codex loads the Claude Code hook set from
   `hooks/hooks.json` and that `sensitive-guard` refuses a sensitive commit there, as tasks 2 and 2b
   left it. No line of the design says `sensitive-guard` loses its Codex arm or exit 2 block, or that
   its only decisions are `ask` and silence; task 2b's quality review found four (today around lines
   100, 186, 259 and 306). (Added by the coordinator on 2026-10-30 from the reports of tasks 1 and 2.)
9. `docs/snapshot.md`'s citation of `hooks/done-guard:114, 364-367` (today line 173) points at the
   block it describes, `251-254` after task 3. (Added by the coordinator on 2026-10-30 from task 3's
   quality review: `tests/validate-citations.sh` does not check the second number of that form.)
10. The design's probe record no longer says `sensitive-guard` "refuses on either" without the
    condition task 2c added: it refuses only when `CLAUDE_PROJECT_DIR` is empty. The changelog's
    Unreleased entry no longer says the hook unsets `CDPATH`, which task 2b removed. (Added by the
    coordinator on 2026-10-30 from task 2c's reviews.)
11. Two lines a Codex grep cannot find no longer describe the harness set:
    `docs/03-install-and-distribution.md`'s list of `keel-fleet` columns (today around line 1039)
    and `docs/07-open-decisions.md`'s "names the harness it is running under" (around line 196).
    The changelog notes that `keel doctor` reports one fewer warning outside Claude Code, since
    "cannot determine which harness is running" is gone. (From task 4's quality review.)
12. Citations that the line removals of this plan moved onto other content are repaired. Method:
    for each `path:line` citation into `bin/keel`, `lib/`, `hooks/` or `tests/validate-skills.sh`,
    in any document, read the cited lines at `main` and now; where they differ, find the cited
    content now and repoint. Example: `docs/prd/profile-sync.md`'s `bin/keel:941-950`, which held
    `profile_set` at `main`, points at `profile_set` again. A citation already wrong at `main` is
    left alone and listed in the report. (From task 4's quality review: `tests/validate-citations.sh`
    checks only that a cited line exists and is not blank.)
13. `docs/06-repo-layout.md`'s `lib/` tree names `lib/retired-keys.sh` (task 4c), and
    `docs/ideas/stack-plugins-on-existing-repos.md`'s "written at init, `bin/keel:444`" points at
    the `plugins.recommended` write. (From task 4c's quality review.)
14. No current document or template says keel writes `AGENTS.md`: `README.md` (around line 22),
    `docs/02-skill-catalog.md` (around 565), `docs/03-install-and-distribution.md` (around 1140 and
    1148), `docs/snapshot.md` (around 38), `docs/06-repo-layout.md`'s "Five files" sentence,
    `templates/project-claude-md-block.md` (line 3) and the comment in `lib/merge-claude-md.sh`
    (line 2). (From task 5's report.)
15. `templates/profile.schema.json` no longer says a key "applies on both harnesses" (around line
    308), and `docs/profile-keys.md` is regenerated; if `schema_fingerprint_for` moves with a
    description edit, it is updated in the same commit. `docs/ideas/concise-responses.md`'s citation of
    `docs/05-token-and-memory-design.md:278` for "634 against 450" points at the figure or loses its
    line number. (From task 6's quality review.)
16. Four wording points from task 8's review read true: `agents/keel-reviewer.md`'s "Where the hook
    is absent, in a session without the plugin" drops the narrowing clause, since the hook can be
    absent for other reasons; `tests/validate-skills.sh`'s "Of the five aliases Claude Code accepts, a
    skill may name one" says a skill may name only `inherit`; `skills/security-audit/SKILL.md`'s "Say
    which ran" fits a plugin that watches edits as well as a command that runs; and
    `skills/context-budget/SKILL.md`'s managed-block row says it is part of the `CLAUDE.md` row and
    is not added to the total. Each changed skill body stays under 700 words.
17. `tests/test-eval-harness.sh`'s 41c comment reads "The recipe closes the arm's stdin and says",
    not "say". (From task 9's review.)

**Done when:** `tests/test-doc-claims.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

**Review, 2026-10-30.** The first spec review returned DEVIATES on four points. Bernard chose a
targeted fix pass on the staged work instead of discarding it, and accepted by name the 13
citations the sweep repointed although they were already wrong at `main` (they were judged against
`d6c421a`), since each now lands on the content its sentence names. The fix pass names 2.1.302 in
the idea record, reverts the four `bin/keel:626` repoints (ADR-0004 and the 2026-09-05 design), and
restates the sweep's counts. The 13 accepted rows: `docs/07-open-decisions.md:580` and `:610`;
`docs/ideas/declared-profile-keys-take-effect.md:92`; `docs/ideas/leon-van-zyl-skill-collection.md:144`;
`docs/ideas/snapshot-records-its-own-path.md:85`; `docs/plans/2026-08-30-profile-sync.md:47`;
`docs/plans/2026-09-05-tiered-multi-harness-support.md:2140`;
`docs/plans/2026-09-07-declared-profile-keys-take-effect.md:50`, `:786` and `:2247`;
`docs/plans/2026-09-19-make-keel-enforceable-outside-the-agent.md:1888`; `docs/prd/profile-sync.md:112`;
`docs/stories/profile-sync.md:78`. A 14th, `docs/stories/profile-sync.md:76`, which the sweep moved
onto the same wrong lines, Bernard accepted on 2026-10-30 to be pointed at `profile_set` and its
unknown-path refusal.

- [x] **Step 10.1: Build it test first** Note: built by the implementer and two targeted fix passes Bernard chose over a discard; behaviour 1 grep 63 lines before, 9 after (each naming v0.26.0)

Follow `keel:tdd`. Behaviour 1's grep is the failing test: run it before the edits, watch it list
the current Codex sentences, then edit until it prints only lines containing `v0.26.0`.
Run: the grep in behaviour 1, then `tests/test-doc-claims.sh`
Expected before the implementation: the grep lists Codex lines in README, `docs/01` to `docs/07`,
`docs/snapshot.md`, `docs/standards.md` and the runbook. Expected after: every line it prints
contains `v0.26.0`, and `tests/test-doc-claims.sh` passes. Quote the first grep output in your
report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
A red in either validator is this task's. This is the one boundary run the task schedules.

- [x] **Step 10.2: Hand over** Note: rounds: 4 (one implementer, three fix passes); routing: inherit; loop: full; spec DEVIATES then COMPLIES on re-review with 14 accepted citation repoints; quality blocking (docs/01) fixed and re-reviewed

```bash
git add README.md CHANGELOG.md docs/01-architecture.md docs/02-skill-catalog.md \
        docs/03-install-and-distribution.md docs/04-plugin-strategy.md \
        docs/05-token-and-memory-design.md docs/06-repo-layout.md docs/07-open-decisions.md \
        docs/snapshot.md docs/standards.md docs/runbooks/cutting-a-release.md \
        docs/ideas/keel-on-codex.md docs/stories/tiered-multi-harness-support.md \
        docs/ideas/claude-code-features-assessed-2026-10-29.md docs/architecture/claude-code-only.md \
        templates/project-claude-md-block.md lib/merge-claude-md.sh templates/profile.schema.json \
        docs/profile-keys.md docs/ideas/concise-responses.md tests/validate-skills.sh \
        agents/keel-reviewer.md skills/security-audit/SKILL.md skills/context-budget/SKILL.md \
        tests/test-eval-harness.sh
git status --porcelain
```

Stage those paths, and each file whose broken citation this task repaired, by name, and stop.
**Do not commit.** The coordinator commits after both review passes, with
`git commit -s -m "docs: state Claude Code only, and name v0.26.0 as the last Codex release"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 11: close what the branch-wide reviews found

Added by the coordinator on 2026-10-30 from the branch's security audit, its `/code-review` pass and
its rubric pass. The audit's finding is on a `hard_block_paths` path, so it blocks shipping
whatever the gate says; the rubric pass's two surviving mutants are Blocking by its rules.

**Story:** G1, G2, ADR-0013, ADR-0014
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `lib/harness/resolve.sh` (only if behaviour 3 needs it)
- Create: `docs/decisions/ADR-0015-sensitive-guard-keeps-a-codex-refusal.md`
- Modify: `docs/decisions/ADR-0013-claude-code-is-the-only-harness.md` (its status row only)
- Test: `tests/test-sensitive-guard.sh`, `tests/test-harness-resolve.sh`, `tests/test-keel-fleet.sh`
- Plus the six documents citing `bin/keel:648-649` (behaviour 5)

**Interfaces:**
- Consumes: everything tasks 1 to 10 left
- Produces: nothing new

**Depends on:** task 10

**Behaviours:**

1. A nested empty list does not turn the guard off (audit M-01). Example: a profile whose top-level
   `hard_block_paths` lists `auth` and which also holds `"_notes":{"hard_block_paths":[]}`, with
   `auth/x` staged, makes `git commit -m x` print the `ask` decision; a profile whose top-level list
   is `[]` still gets no output and exit 0.
2. A commit that stages `.keel/profile.json` asks. Example: in a repository whose profile lists `auth`,
   staging a change to `.keel/profile.json` alone and running `git commit -m x` prints the `ask`
   decision naming the profile, since that commit can change the list that judges it.
3. Version comparison is tested where it can break (rubric mutant 1). Example: `harness_version_ge
   2.1.10 2.1.09` returns 0 and `harness_version_ge 2.1.08 2.1.7` returns 0; removing `10#` from
   `resolve.sh` makes these cases fail.
4. A seven-field row is not evidence for the minimum (rubric mutant 2). Example: adding
   `provides|claude|p2|src|2.1.500|2026-01-01|extra` to the fixture whose minimum is 2.1.296 leaves
   `harness_min_version` at 2.1.296; removing the field-count check makes the case fail.
5. The six citations of `bin/keel:648-649` (ADR-0004 line 21, `docs/ideas/keel-on-codex.md` lines 141
   and 219, `docs/architecture/tiered-multi-harness-support.md` lines 257, 592 and 612), whose
   dual-write line task 5 deleted, read "`bin/keel` at v0.26.0" instead of a line number.
6. The fleet test reads the right column. Example: in `tests/test-keel-fleet.sh` the "problems column
   reflects the real count" case reads the problems field (the fifth, now that the harnesses column
   is gone) and fails when keel-fleet prints a wrong problems count.
7. ADR-0015 records the amendment to ADR-0013. It is `proposed`, names Bernard's decisions of
   2026-10-30 (keep a Codex refusal in `sensitive-guard`, detect `CODEX_VERSION` or a `turn_id`
   key only when `CLAUDE_PROJECT_DIR` is empty; name v0.26.0 wherever Codex users are told how to
   continue), and says ADR-0013's Consequences and Verification clauses on these two points are
   amended by it. ADR-0013's status row reads "accepted, amended by ADR-0015 (proposed)".

**Done when:** `tests/test-sensitive-guard.sh`, `tests/test-harness-resolve.sh` and
`tests/test-keel-fleet.sh` pass, and `tests/validate-citations.sh` and `tests/validate-skills.sh`
report OK.

- [x] **Step 11.1: Build it test first** Note: built by the implementer; reds quoted for behaviours 1 to 4 and 6 and reproduced by the spec reviewer for 1, 3 and 4; a fix pass restored the Codex refusal without python3

Follow `keel:tdd` for behaviours 1 to 4 and 6: write each test from its example and watch it fail
for the reason named (for 3 and 4, by removing `10#` or the field-count check in a scratch copy),
then implement. Behaviours 5 and 7 are documents.
Run: `tests/test-sensitive-guard.sh`
Expected before: FAIL, behaviour 1's case gets no output where it should ask. Expected after: PASS.

Run: `tests/run-tests.sh`.
Expected: PASS. This is the one boundary run the task schedules.

- [x] **Step 11.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; spec DEVIATES then fixed and re-checked; quality: no blocking, two pre-existing gaps recorded as follow-ups

```bash
git add hooks/sensitive-guard tests/test-sensitive-guard.sh tests/test-harness-resolve.sh \
        tests/test-keel-fleet.sh docs/decisions/ADR-0015-sensitive-guard-keeps-a-codex-refusal.md \
        docs/decisions/ADR-0013-claude-code-is-the-only-harness.md
git status --porcelain
```

Stage those paths, `lib/harness/resolve.sh` if changed, and each file whose citation this task
repaired, by name, and stop. **Do not commit.** The coordinator commits after both review passes,
with `git commit -s -m "fix(sensitive-guard): judge only the top-level list, and ask when the profile changes"`.

### Task 11b: a commit that changes the profile is asked before any early exit

Added by the coordinator on 2026-10-31 from the automated security review of task 11 and task 11's
quality review: the profile-staged ask runs after the early exits, so a commit that empties or
removes `hard_block_paths` exits silently and the next commit to a sensitive path is unguarded.
That defeats the fix audit M-01 asked for.

**Story:** G1, ADR-0013
**Files:**
- Modify: `hooks/sensitive-guard`
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 11's hook
- Produces: nothing new

**Depends on:** task 11

**Behaviours:**

1. A commit staging `.keel/profile.json` asks, whatever the working-tree profile says. Examples, each
   in a repository whose committed profile lists `src/auth`: staging a profile with `"hard_block_paths":
   []`, staging one with the key removed, and staging one that does not parse each make `git commit -m
   x` print the `ask` decision naming the profile.
2. The list a commit is judged by includes the committed one. Example: with the committed profile
   listing `src/auth`, a working-tree profile (unstaged) listing nothing, and `src/auth/t.go` staged,
   `git commit -m x` asks.
3. A repository that declares nothing anywhere is still never asked. Example: no `hard_block_paths` at
   HEAD or in the working tree, a non-profile file staged: no output, exit 0.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 11b.1: Build it test first** Note: built by the implementer; reds quoted (42/5, then 47/2 for the deleted profile) and reproduced by the reviewer for the first round

Follow `keel:tdd`: write each behaviour's tests from its examples, watch behaviours 1 and 2 fail on
task 11's hook (no output), then implement and watch them pass.
Run: `tests/test-sensitive-guard.sh`, then `tests/run-tests.sh` once at the boundary.

- [x] **Step 11b.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; combined review blocking on a deleted profile, fixed and re-reviewed

```bash
git add hooks/sensitive-guard tests/test-sensitive-guard.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits with
`git commit -s -m "fix(sensitive-guard): ask on a profile change before any early exit"`.

### Task 12: `sensitive-guard` sees every commit it can read, and asks on a profile it cannot

Added by the coordinator on 2026-10-31 from the follow-ups the run recorded under "Notes for the
coordinator": the hooks follow-ups for `sensitive-guard`, and task 11's pre-existing finding that a
string `hard_block_paths` fails open on Claude Code. Each is a way the gate stays silent on a
repository that declared sensitive paths, or a test that checks the wrong thing.

**Story:** G1, G3, ADR-0013
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `docs/07-open-decisions.md` (the paragraph stating the hook's limit)
- Modify: `docs/03-install-and-distribution.md` (the sentence saying where the hook's walk starts)
- Modify: `CHANGELOG.md` (the Unreleased `hooks/sensitive-guard` entry)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 11b's hook, and the event's `cwd` field, which Claude Code sends on every hook
  event
- Produces: nothing new. The matching rule (`matches` in the hook's Python) is unchanged, because
  `tests/test-plan.sh` cuts it out of the hook and requires `keel plan risk` to agree with it.

**Depends on:** task 11b

**Behaviours:**

1. A global git option before `commit` does not hide the commit. Both the bash prefilter, which
   today needs the literal text `git commit`, and the token walk, which today stops at the first
   token after `git` that does not start with `-`, skip a global option and its value: `-C <path>`,
   `-c <name>=<value>`, `--git-dir <path>`, `--work-tree <path>`, `--namespace <name>`,
   `--config-env <name>=<var>`, and the `--opt=value` forms. Examples, each in a repository whose
   committed profile lists `src/auth`, with `src/auth/t.go` staged: `git -c core.hooksPath=/dev/null
   commit -m x`, `git -C . commit -m x`, `git --git-dir .git --work-tree . commit -m x` and `git
   --git-dir=.git commit -m x` each print the `ask` decision. `git -c commit.gpgsign=false log -1`
   with the same staging prints nothing. The header's limit paragraph and its copy in
   `docs/07-open-decisions.md` stop naming `git -C dir commit` as a way past the hook, and keep `sh
   -c`, an alias and a here-doc. Both also name a commit in another repository
   (`git -C ../other commit`, `cd ../other && git commit`) as passing in silence, because the hook
   judges the repository the session is in, not the one `-C`, `--git-dir` or `--work-tree` names.
   Added 2026-10-31: the first attempt dropped that clause as this behaviour then said, and its
   quality review found the commit still silent with nothing stating it.
2. A profile that exists and cannot be read asks on a commit. Example: a repository with no profile
   at `HEAD` (so the committed list cannot stand in for it), a working-tree profile listing
   `src/auth` at mode 000 and `src/ui/button.tsx` staged: `git commit -m x` prints the `ask`
   decision, its reason saying the profile could not be read. `ls` in the same repository still
   prints nothing, as the existing case asserts. With `CODEX_VERSION` set and `CLAUDE_PROJECT_DIR`
   unset, the same commit exits 2 with `v0.26.0` on stderr, since Codex discards an ask (added
   2026-10-31 from the same review). Root reads a mode 000 file, so where the test runs
   as root (`id -u` prints 0) the case is skipped and prints a line saying so, rather than passing
   for a reason it does not test.
3. The profile walk calls no external command. It steps up with parameter expansion
   (`${d%/*}`, with `/` handled), not `dirname`. Example: a repository whose profile is untracked
   and lists `src/auth`, `src/auth/t.go` staged, the hook run from `src/ui` with `PATH` set to one
   directory holding links to `bash`, `git` and `python3` only: `git commit -m x` asks. Before the
   change the walk loses its directory when `dirname` is not found, finds no profile, and the case
   gets no output.
4. The walk starts from the session's directory, not the hook process's. The start is the first of
   these that names an existing directory: the event's `cwd`, then `CLAUDE_PROJECT_DIR`, then
   `$PWD`. It is read in bash, because the walk and the cheap gate run before the python3 check,
   and the `git show` and `git diff` calls run in that directory too, or the profile and the staged
   set would come from different repositories. Examples, the hook started from a scratch directory
   outside any repository: an event whose `cwd` is a repository listing `src/auth`, with
   `src/auth/t.go` staged, asks; an event with no `cwd` key and `CLAUDE_PROJECT_DIR` set to that
   repository asks; an event whose `cwd` names a directory that does not exist, with the hook run
   from inside the repository, asks. A repository path holding a space reads correctly. The
   sentence in `docs/03-install-and-distribution.md` that says the hook walks up "from the directory
   it runs in" names the order instead: the event's `cwd`, then `CLAUDE_PROJECT_DIR`, then `$PWD`.
   The nearby sentence saying keel walks by the logical `$PWD` "as the hook does" stops claiming the
   hook starts at `$PWD`. A comment comparing the hook with `keel plan risk` on `null` says that
   `plan risk` is stricter there (it reads `null` as an unreadable list, `bin/keel` near line 3837).
5. A `hard_block_paths` that is present and not a list of strings is read as an unparseable
   profile: the ask on Claude Code, the refusal on Codex. Examples, each the committed profile, with
   `src/ui/button.tsx` staged: `"hard_block_paths": "src/auth"`, `"hard_block_paths": {"src/auth":
   true}` and `"hard_block_paths": ["src/auth", 1]` each print the `ask` decision; with
   `CODEX_VERSION` set and `CLAUDE_PROJECT_DIR` unset each exits 2 with `v0.26.0` on stderr.
   `"hard_block_paths": []`, an absent key and `null` still print nothing. Before the change the
   string is iterated character by character and the commit goes through in silence (task 11's
   finding).
6. A repository with a `HEAD` and no profile anywhere is never asked. Example: a repository whose
   only commit holds `README.md`, no `.keel/` in the working tree or above it, `src/auth/t.go`
   staged: no output, exit 0. This is a `verify` behaviour: it holds today, so the case passes on
   arrival, and the report says so and quotes that run.
7. The CDPATH case runs the hook instead of reading its text. Example: `CDPATH` set to a decoy
   directory holding `.keel` and `src` subdirectories, the ask case from behaviour 1 prints exactly
   one JSON object on stdout (it parses, and its `permissionDecision` is `ask`), and the no-profile
   case from behaviour 6 prints nothing. The text-reading case, which fails on a `cd` the hook never
   runs, is removed. It passes on arrival unless behaviour 4 adds an unguarded `cd`, so prove it
   bites: add `cd src` with no guard to a scratch copy of the hook and watch the case fail on the
   extra line.
8. The comment states the one way the Codex refusal is switched off. The paragraph headed "EITHER
   SIGNAL MEANS CODEX" says that a Codex process which inherited `CLAUDE_PROJECT_DIR`, as one
   started from inside a Claude Code session does, gets the ask, which Codex discards, so its commit
   goes through. The existing case "with CLAUDE_PROJECT_DIR set, CODEX_VERSION gets the ask and exit
   0" pins the behaviour; this behaviour adds the sentence and no test.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 12.1: Build it test first** Note: passed on arrival, never seen red: behaviour 6, git --git-dir=.git commit, the missing-cwd case, the Codex refusals of behaviour 5, the [], absent and null silent cases; behaviour 7 red seen on a scratch copy with cd src

Follow `keel:tdd` for behaviours 1 to 5: write each case from its examples and watch it fail for
the reason named, then implement. Behaviour 7's red comes from its scratch-copy `cd src` mutation,
since the case passes on the hook as it is. Behaviour 6 is `verify` and passes on arrival; behaviour
8 is a comment.
Run: `tests/test-sensitive-guard.sh`
Expected before: FAIL, behaviour 1's `git -c core.hooksPath=/dev/null commit -m x` case gets no
output where it should ask, and behaviours 2 to 5 fail the same way. Expected after: PASS. Quote the
failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 12.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; attempt 1 discarded on a blocking quality finding and the task tightened; attempt 2 DEVIATES on a docs/07 paragraph merge, fixed on top of it by Bernard's decision of 2026-10-31 rather than discarded; final quality review should-fix: wider prefilter makes non-commit commands ask or refuse, start-order and git-directory tests cannot fail, header line 30 short

```bash
git add hooks/sensitive-guard tests/test-sensitive-guard.sh docs/07-open-decisions.md \
        docs/03-install-and-distribution.md CHANGELOG.md
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(sensitive-guard): see a commit behind global git options, and ask on a profile it cannot read"`.

### Task 13: the transcript readers say when a transcript is not Claude Code's

Added by the coordinator on 2026-10-31 from the follow-ups for `done-guard` and
`lib/context_watch.py`. A transcript in a shape the readers do not know reads as a clean turn in
`done-guard`, which is a gate saying nothing where it should warn, and costs `transcript_kind` a
read of the whole file on every prompt.

The bound in behaviour 3 is measured, not chosen: over the 500 most recent Claude Code transcripts
on Bernard's machine on 2026-10-31, the first row with a Claude Code shape was row 3 to 12, after
rows typed `mode`, `queue-operation`, `last-prompt` and `ai-title`, and one transcript held none.
So deciding on the first parsed row, the follow-up's first wording, would call every real transcript
unsupported. A prefix of 64 rows is five times the largest seen.

**Story:** G2, ADR-0013
**Files:**
- Modify: `hooks/done-guard`
- Modify: `lib/context_watch.py`
- Modify: `CHANGELOG.md` (an Unreleased line for the `done-guard` warning)
- Test: `tests/test-done-guard.sh`, `tests/test-context-watch.sh`

**Interfaces:**
- Consumes: task 3's readers
- Produces: `KIND_ROWS = 64` in `lib/context_watch.py`, the number of parsed rows
  `transcript_kind` reads before it answers "unsupported"

**Depends on:** task 12

**Behaviours:**

1. `done-guard` warns on a transcript whose rows parse and none has a Claude Code shape, which is
   the rule `transcript_kind` uses: an object whose `message` is an object, or whose `type` is
   `user`, `assistant` or `summary`. Example: a profile with `gates.done_verified` `required` and
   `verify.test` set, and a Stop event whose transcript is two rows
   `{"type":"event","payload":{"nope":1}}`: the hook prints one `systemMessage` beginning `keel
   done-guard:`, saying the transcript is not in a shape it reads and ending `so this turn was not
   checked.` as the hook's other warnings do, prints no `decision`, and exits 0. Before the change
   it prints nothing, as a clean turn does.
2. A real transcript, metadata rows first, is read as today. Examples: rows typed `mode` and
   `queue-operation`, then a user row and an assistant row with no `tool_use` block: no output,
   exit 0. The same rows with an assistant `tool_use` block editing `src/x.py` and no test run,
   under `required`: the `block` decision, as today.
3. `transcript_kind` reads at most `KIND_ROWS` parsed rows. Examples: four metadata rows then a user
   row reads `claude`; 65 rows `{"type":"event"}` then a user row reads `unsupported`, which shows
   it stopped before the user row; a file of `not a transcript` reads `unsupported`, as the
   existing case asserts. Before the change the 65-row file reads `claude`.
4. `measure` is folded into `_measure_parts`: the module defines `_measure_parts` and no `measure`
   function, nothing called the wrapper, and the `_tail_entries` docstring names `_measure_parts`.
   Example: `python3 -c 'import sys; sys.path.insert(0, "lib"); import context_watch as c;
   print(hasattr(c, "measure"))'` prints `False`, and every `measure` command-line case in
   `tests/test-context-watch.sh` passes unchanged.

**Done when:** `tests/test-done-guard.sh` and `tests/test-context-watch.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 13.1: Build it test first** Note: passed on arrival, never seen red: behaviour 2's two cases, as planned

Follow `keel:tdd` for behaviours 1, 3 and 4: write each case from its example and watch it fail for
the reason named, then implement. Behaviour 2 is `verify` and passes on arrival.
Run: `tests/test-done-guard.sh`, then `tests/test-context-watch.sh`
Expected before: FAIL, behaviour 1's case gets no output where it should warn, behaviour 3's
65-row file reads `claude`, and behaviour 4's check prints `True`. Expected after: PASS. Quote the
failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 13.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; DEVIATES on two unrepaired citations, fixed on top under Bernard's standing rule of 2026-10-31; implementer ran git stash and pop once on the shared tree, tree intact; quality should-fix: the 2026-09-05 plan's sentence still cites stale :330 and :376-377 and says measure() keeps its signature, and transcript_kind does not name done-guard's copy of its shape rule

```bash
git add hooks/done-guard lib/context_watch.py tests/test-done-guard.sh \
        tests/test-context-watch.sh CHANGELOG.md
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(done-guard): warn on a transcript with no Claude Code row, and bound transcript_kind"`.

### Task 12c: `sensitive-guard` decides only on a command that commits

Added by the coordinator on 2026-10-31, Bernard's decision, from task 12's final quality review.
Task 12 widened the bash prefilter so a global option before `commit` no longer hides it. Commands
that are not commits now pass that prefilter too, and three decisions are taken before or without
the token walk that tells a commit from anything else: the Codex refusal, the staged-profile ask
and the unreadable-profile ask. So a `git log` that mentions `commit` gets an ask on Claude Code or
the refusal on Codex, which breaks the standard that a check is never stricter than correct output.
The same review found that two of task 12's cases cannot fail, and one global option it missed.

**Story:** G1, ADR-0013, ADR-0015
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `CHANGELOG.md` (the Unreleased `hooks/sensitive-guard` entry)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 12's hook
- Produces: nothing new. `matches` is unchanged, because `tests/test-plan.sh` cuts it out of the
  hook and requires `keel plan risk` to agree with it.

**Depends on:** task 13

**Behaviours:**

1. A command the token walk does not read as a commit gets no decision, wherever python3 runs. The
   Codex refusal, the staged-profile ask and the unreadable-profile ask are each taken only once the
   walk has found `git ... commit`. Examples, each in a repository whose working-tree profile lists
   `src/auth`: with `CODEX_VERSION` set and `CLAUDE_PROJECT_DIR` unset, `git --no-pager log --grep
   commit` and `git -C . status && echo commit` each exit 0 with no output, and `git -C . commit -m
   x` with `src/auth/t.go` staged still exits 2 with `v0.26.0` on stderr; on Claude Code with
   `.keel/profile.json` staged, `git --no-pager log --oneline | grep commit` prints nothing and
   `git commit -m x` still asks naming the profile; on Claude Code with the profile at mode 000 and
   none at `HEAD`, `git --no-pager log --grep commit` prints nothing (skipped as root, as task 12's
   case is). Before the change the Codex cases exit 2 and the Claude Code cases ask. Without
   python3 the walk cannot run, so that path keeps failing closed as it does today, and the
   existing case "on codex with python3 absent the commit is refused" still passes.
2. The start order is tested where it decides something. Example: two repositories, A whose
   profile lists `src/auth` with `src/auth/t.go` staged, and B with no profile; an event whose
   `cwd` is A, with `CLAUDE_PROJECT_DIR` set to B, asks; an event whose `cwd` is B, with
   `CLAUDE_PROJECT_DIR` set to A, prints nothing. This is a `verify` behaviour: it holds today and
   passes on arrival, so prove it bites on a scratch copy of the hook that reads
   `CLAUDE_PROJECT_DIR` before the event's `cwd`, and watch the first case fail.
3. The git calls are tested to run in the start directory. Example: the case from task 12 whose
   event `cwd` names the repository while the hook runs from outside it asserts that the ask's
   reason names `src/auth/t.go`, not only that it asks. A `verify` behaviour: prove it bites on a
   scratch copy whose `git diff` call drops its `cwd=` and watch the case fail, where today it
   passes on the "git diff failed" ask.
4. `--attr-source <tree>` is a global option that takes a value. Example: `git --attr-source HEAD
   commit -m x` with `src/auth/t.go` staged asks. Before the change it prints nothing.
5. On Codex, a guard that cannot answer refuses. Moving the refusal behind the walk must not turn a
   failure before or inside the walk into the exit trap's ask, which Codex discards. Any outcome of
   the Python other than "no commit" (exit 0) or a decision ends in the refusal on Codex: a crash,
   a `python3` that exits non-zero without running (a pyenv shim with no version installed exits
   127), and an event that is not JSON. Claude Code keeps its current outcomes for each, and this
   behaviour wins over behaviour 1 for an event that is not JSON: there is no command for the walk
   to read, so the guard cannot answer, and on Claude Code such an event still reaches the
   staged-profile and unreadable-profile asks as it does at HEAD. Examples, each with
   `CODEX_VERSION` set, `CLAUDE_PROJECT_DIR` unset, and a committed profile listing `src/auth`: an
   event whose `tool_input` is a string, with a command text holding `git commit`, exits 2 with
   `v0.26.0` on stderr; a `PATH` whose `python3` is a script that exits 127 exits 2 with `v0.26.0`.
   Before the change both print the ask and exit 0. On Claude Code, an event that is not JSON but
   holds `git commit`, in a repository with only `.keel/profile.json` staged, asks naming the
   profile, as at HEAD. Added 2026-10-31: the first attempt at this task let both Codex cases
   through, and its quality review found it (HEAD refused both); the second dropped HEAD's Claude
   Code ask on a non-JSON event, and its spec review found it.
6. The walk reads a commit that sits behind a shell operator or a path to git. Shell operators
   (`&&`, `||`, `;`, `|`, `&`, `(`, `)`) are their own tokens even when written without spaces,
   and a token whose last path component is `git` is git. Examples, each with `src/auth/t.go`
   staged, asking on Claude Code and exiting 2 on Codex: `/usr/bin/git commit -m x`, `(git commit
   -m x)`, `git add -A&&git commit -m x`, `true;git commit -m x` and `echo x|git commit -F -`.
   `git --no-pager log --grep commit` and `echo commit;git status` still get no decision on either
   harness. Before the change the five commits print nothing on Claude Code; on Codex HEAD refuses
   them only because it refuses anything the bash filter matches, so those cases pass on arrival.
   Added 2026-10-31, Bernard's decision, from the same review.
7. Splitting operators out must not shorten what a commit's arguments are read as. Every
   `git ... commit` in the command is read, each with its own flags and pathspecs, so a later
   commit's `-a` still widens the check; a redirection operator (`>`, `>>`, `<`) skips itself and
   its one target and the arguments after it are still read; `(` and `)` are never pathspecs.
   Examples, each in a repository with a `HEAD`, a committed profile listing `src/auth`, an
   unstaged change to the tracked `src/auth/t.go` and only `src/ui/button.tsx` staged: `git commit
   -m x ; git commit -a -m y` and `git commit -m x && git commit -am y` each ask naming
   `src/auth/t.go` (exit 2 with `v0.26.0` on Codex); `git commit -m x > /dev/null src/auth/t.go`
   asks naming it; `(git commit -m x)` prints nothing. Before the change HEAD reaches the first
   three only by reading the whole tail as one commit's arguments, and treats `)` as a pathspec.
   Added 2026-10-31 from the second attempt's spec review, which found that ending a commit's
   arguments at the first operator let the first three through in silence.
8. What the walk cannot read after `commit` widens the check rather than ending it. A token among a
   commit's arguments that the walk cannot read as a flag, a value or a pathspec (one holding `$`
   or a backtick, a `(` from a command, process or arithmetic substitution) sets the widening
   that `-a` sets, and the walk reads on past it; so does a command shlex cannot split, whose
   fallback split also separates the operators of behaviour 6. A token is git only when it is
   `git` or an absolute path ending in `/git`. `--shallow-file <path>` is a global option that
   takes a value. Examples, each in the fixture of behaviour 7 (a `HEAD`, the profile listing
   `src/auth`, an unstaged change to the tracked `src/auth/t.go`, only `src/ui/button.tsx`
   staged), asking naming `src/auth/t.go` on Claude Code and exiting 2 on Codex: `git commit -m
   $(cat msg) -a`, `git commit --date=$(date +%s) -a`, `git commit -m x <(true) -a`, `git commit
   --author $(whoami) src/auth/t.go`, `git --shallow-file /dev/null commit -a -m x`, and the
   four-line command `cat > n.md <<EOF` / `don't forget` / `EOF` / `true&&git commit -a -m x`.
   With `src/auth/t.go` staged, `cat docs/git commit` prints nothing, and `/usr/bin/git commit -m
   x` still asks. The comment above the exit trap says that an unexpected exit asks on Claude Code
   and refuses on Codex. Before the change the first four print nothing on Claude Code (HEAD at
   546bd41 asked on them), the fifth and sixth print nothing on Codex (HEAD refused them), and `cat
   docs/git commit` asks. Added 2026-10-31 from the third attempt's quality review; Bernard chose
   that the walk fails toward asking, and that this behaviour is fixed on top of that attempt.
9. What the walk cannot read between `git` and `commit` fails toward asking too, and the git and
   value rules of behaviour 8 are made consistent. Among git's global options, a token the walk
   cannot read (one holding `$` or a backtick, or a `(` from a substitution) does not end the
   skip: the walk scans on within the same command, stopping at an operator holding `;`, `|` or
   `&`, and if it meets a bare `commit` it reads the command as a commit and widens the check. So
   `git -C $(pwd) log --grep commit` asks, an over-ask this behaviour accepts. A token is git when
   it is `git`, or when it ends in `/git` and stands first in its command (at the start or after
   an operator), so a relative or home path to git is git and a path to git given to another
   command is not. The value of a known value option never widens, whether written separately or
   attached (`--author="$NAME"` as `--author "$NAME"`); a token holding `$` or a backtick that is
   not an option's value is read as a pathspec, which widens as any pathspec does; the CHANGELOG
   entry and the hook's comments say exactly that. The comment above the exit trap states what is
   true: the trap asks, and on Codex the Python's failures are refused further down, while a
   failure in the bash part still reaches the trap's ask. The CHANGELOG entry's "any other
   unexpected exit asks" says "on Claude Code", reworded within its line. Examples, with
   `src/auth/t.go` staged, asking on Claude Code and exiting 2 with `v0.26.0` on Codex: `git -c
   core.hooksPath=$(mktemp -d) commit -m x`, `git -C $(pwd) commit -m x`, `git
   --git-dir=$(pwd)/.git commit -m x`, `git -C <(true) commit -m x`, `~/bin/git commit -m x` and
   `./git commit -m x`. With `src/auth/t.go` staged, `cat docs/git commit` and `cat /usr/bin/git
   commit` print nothing on Claude Code and exit 0 on Codex. In the fixture of behaviour 7, `git
   commit --author="$NAME" -m x` prints nothing and `git commit -m x $FILES` asks naming
   `src/auth/t.go`. Before the change the first six print nothing on both harnesses (HEAD at
   546bd41 asked on Claude Code and refused on Codex for the first five), `cat /usr/bin/git commit`
   asks, and `--author="$NAME"` asks. Added 2026-10-31 from the quality review after behaviour 8's
   fix pass. Bernard chose one more fix pass on top, and that if the next quality review still
   finds a blocking item this task is dropped, its staged work discarded and its findings recorded
   as follow-ups.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [-] **Step 12c.1: Build it test first** Deferred: dropped 2026-10-31 by Bernard's stop rule: after three discarded attempts and two fix passes, behaviour 9's own rule left 7 real commits silent on Codex where HEAD refused (e.g. sudo /usr/bin/git commit, env ./git commit); follow-ups in the coordinator notes

Follow `keel:tdd` for behaviours 1, 4, 5, 6 and 7: write each case from its examples and watch it
fail for the reason named, then implement. Behaviours 2 and 3 are `verify`: their red comes from
the scratch-copy mutations they name. Behaviour 7's first three cases and behaviour 5's Claude Code
case pass on HEAD's hook; prove they bite on a scratch copy of the finished hook whose arguments
stop at the first operator, and one that exits 0 on a non-JSON event, and watch them fail.
Run: `tests/test-sensitive-guard.sh`
Expected before: FAIL, behaviour 1's Codex `git --no-pager log --grep commit` case exits 2 where it
should exit 0, its Claude Code cases ask, behaviour 4's case gets no output, and behaviour 6's
commits get no output. Behaviour 5's Codex cases pass on arrival, since HEAD still refuses them;
prove they bite on a scratch copy whose Codex refusal runs only on the Python's exit 3, and watch
them print the ask. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [-] **Step 12c.2: Hand over** Deferred: dropped with 12c.1; nothing staged or committed; rounds: 5; routing: inherit; loop: full

```bash
git add hooks/sensitive-guard tests/test-sensitive-guard.sh CHANGELOG.md
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(sensitive-guard): decide only on a command that commits"`.

### Task 14: doctor and the fleet ask once, name what v0.26.0 left, and read their registers whole

Added by the coordinator on 2026-10-31 from the follow-ups of task 4c's and task 7's quality
reviews, and from a gap the run left: `keel doctor` names the `.codex/agents/` files keel wrote for
Codex but not the managed block v0.26.0 wrote into `.codex/config.toml`.
Narrowed on 2026-10-31 by Bernard: doctor keeps never reading AGENTS.md.

**Story:** G2, G3, ADR-0013, ADR-0014
**Files:**
- Modify: `bin/keel`
- Modify: `bin/keel-fleet`
- Modify: `lib/harness/capabilities` (its header: one `provides` row per primitive)
- Modify: `tests/validate-skills.sh` (its retired-key reader)
- Modify: `CHANGELOG.md` (the Unreleased line on the version check, and one Unreleased line
  naming doctor's two warnings about what v0.26.0 left under `.codex/`, added 2026-10-31 by the
  coordinator after the spec review found neither warning recorded)
- Modify: `docs/architecture/claude-code-only.md` (section 5's `.codex/config.toml` row, which says
  the file is no longer read; behaviour 2 reads it for the notice)
- Test: `tests/test-keel-fleet.sh`, `tests/test-keel-4.sh`,
  `tests/test-doc-claims.sh`, `tests/test-validate-skills.sh`, `tests/test-harness-resolve.sh`

**Interfaces:**
- Consumes: task 7's version check in `cmd_doctor`, task 4c's `lib/retired-keys.sh`
- Produces: `KEEL_CLAUDE_VERSION_FILE`, read by `keel doctor`. Unset: doctor runs
  `$KEEL_CLAUDE --version` as today. Set to a file holding a line: doctor reads that line,
  `<version>|<reason>`, in place of running the command, with the version empty when none was read
  and the reason empty when one was. Set to an empty file: doctor runs the command and writes that
  line to it. `keel-fleet` creates one empty file per run with `mktemp`, exports the variable to
  every doctor it runs, and removes the file when it exits.

**Depends on:** task 13 (task 12c, which it followed, was dropped)

**Behaviours:**

1. `keel-fleet` asks Claude Code for its version once per run. Example: a `KEEL_CLAUDE` stub that
   appends a line to a counter file and prints keel's minimum; `keel-fleet` over two repositories
   leaves one line in the counter, and both rows show the same `warnings` count; two `keel-fleet`
   runs leave two lines, so no answer outlives its run; two `keel doctor` runs with the variable
   unset leave two lines.
2. `keel doctor` warns about the keel-managed block v0.26.0 left in `.codex/config.toml`, and still
   reads no `AGENTS.md`. The marker is the one v0.26.0 wrote there:
   `# keel:start v1 - managed by keel init`. Examples: a `.codex/config.toml` holding the keel
   table gives exactly one `WARN` line, which names `.codex/config.toml`, says Codex support ended
   at v0.26.0 and that the block can be deleted; a `.codex/config.toml` of `model = "x"` gives no
   such line; an `AGENTS.md` holding an old keel block, `<!-- keel:start v1 -->`, still gets no
   doctor line naming it, with or without the `.codex/config.toml` block beside it. The line
   carries the `# names Codex: the v0.26.0 notice` marker, as the `.codex/agents` warning beside it
   does.
3. A retired-key register that fails partway is unreadable, not shorter. The two checks that read
   it, `tests/validate-skills.sh` and `retired_set_in` and the `retired_first` read in
   `tests/test-doc-claims.sh`, run the register with `pipefail` inside the subshell and test the
   subshell's exit status, as well as the rows. Example: a register whose `retired_keys` prints
   `foo.bar|7|gone` and then returns 1 makes `retired_set_in` fail, and in
   `tests/test-validate-skills.sh` a mutated copy carrying it makes `tests/validate-skills.sh`
   exit 1 with "could not be read". Doctor's own reader is left as it is: it reads the register
   these checks pass in CI, so a failing register stops the build before it reaches a doctor.
4. A second ledger row for a primitive is refused, so it cannot raise the minimum. Of the two
   remedies this takes the ledger test's ban, and not the lowest evidenced version per primitive,
   because today's ledger holds one `provides` row per primitive, so the ban costs no row, and the
   resolver stays one pass in bash 3.2 with no per-primitive state; two rows for one primitive are
   two claims about one fact, and which version doctor's late-gate warning names would depend on
   row order. Example: in `tests/test-harness-resolve.sh` a check prints `claude/p2` for a fixture
   holding `provides|claude|p2|src|2.1.296|2026-01-01` and
   `provides|claude|p2|src|2.1.400|2026-02-01`, and prints nothing for `lib/harness/capabilities`.
   The ledger's header says a primitive has one row, and that a re-verification on a later Claude
   Code leaves it as it is, because its version is the earliest the primitive was evidenced on and
   raising it raises keel's minimum.

**Done when:** `tests/test-keel-fleet.sh`, `tests/test-keel-4.sh`, `tests/test-doc-claims.sh`,
`tests/test-validate-skills.sh` and `tests/test-harness-resolve.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 14.1: Build it test first** Note: passed on arrival, never seen red on the real file: behaviour 2's two AGENTS.md cases; proved able to fail on a scratch copy

Follow `keel:tdd` for behaviours 1 to 4: write each case from its example and watch it fail for the
reason named, then implement.
Run: `tests/test-keel-fleet.sh`, `tests/test-keel-4.sh`, `tests/test-doc-claims.sh`,
`tests/test-validate-skills.sh`, then `tests/test-harness-resolve.sh`
Expected before: FAIL, behaviour 1's counter holds two lines where it should hold one, behaviour 2's
`.codex/config.toml` case finds no line, behaviour 3's register is read as one row, and behaviour
4's check prints nothing for the fixture. Behaviour 2's `AGENTS.md` case passes on arrival, since
task 5b removed the reader; say so and prove it able to fail. Expected after: PASS. Quote the
failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 14.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; DEVIATES on one unrepaired bare citation, fixed on top under the standing rule; coordinator added a CHANGELOG line for both .codex/ warnings and repointed five plan citations; quality should-fix: doctor does not validate a version read from KEEL_CLAUDE_VERSION_FILE (a hand-set bad line aborts doctor, --json then reports 0 problems), and 'a primitive has one row' should say one provides row

```bash
git add bin/keel bin/keel-fleet lib/harness/capabilities tests/validate-skills.sh CHANGELOG.md \
        docs/architecture/claude-code-only.md tests/test-keel-fleet.sh tests/test-keel-4.sh tests/test-doc-claims.sh \
        tests/test-validate-skills.sh tests/test-harness-resolve.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(doctor): ask Claude Code once per fleet run, and name a v0.26.0 block left behind"`.

### Task 15: the claim and hook checks prove they fire, and the ledger cites ADR-0014

Added by the coordinator on 2026-10-31 from task 6's quality review. Each is a check with no case
showing it fires, a case that repeats another, or a comment citing the superseded ADR.

**Story:** G1, G2, ADR-0014
**Files:**
- Modify: `lib/harness/resolve.sh` (its header comment only)
- Modify: `lib/harness/capabilities` (its comment only)
- Test: `tests/test-supply-chain.sh`, `tests/test-harness-claims.sh`,
  `tests/test-harness-resolve.sh`

**Interfaces:**
- Consumes: the `structural-orphan-hook` rule in `tests/supply-chain-scan.sh`, and `claim_gaps` in
  `tests/test-harness-claims.sh`
- Produces: nothing new

**Depends on:** task 14

**Behaviours:**

1. A stray `hooks/hooks.*.json` is reported as an orphan hook. Example: in
   `tests/test-supply-chain.sh` a mutation writing `{}` to `hooks/hooks.codex.json` makes the scan
   exit 1 with `[structural-orphan-hook]` naming `hooks/hooks.codex.json`. This is a `verify`
   behaviour: it holds today and passes on arrival, so prove it bites by skipping `hooks.*.json` in
   a scratch copy of `tests/supply-chain-scan.sh` and watching the case fail.
2. The `harness=codex` check matches a claim marker and nothing else, and a case proves it fires.
   The grep becomes a function over files, anchored to `<!-- keel:claim`, that the tree case calls.
   Examples: a fixture holding `<!-- keel:claim gate=session-start harness=codex -->` is reported; a
   fixture whose prose reads `the old marker said harness=codex` is not. Before the change the prose
   fixture is reported too.
3. The `cf_blank` resolver case is dropped. It resolves a blank version on a `provides|claude` row,
   and the `ghost` case before it resolves the same row shape through the same code, which reads no
   harness name. Example: `grep -c cf_blank tests/test-harness-resolve.sh` prints 0, and the case "a
   blank version grants nothing" still passes.
4. The ledger and the resolver cite ADR-0014 for the evidence rule. Example: `grep -n ADR-0003
   lib/harness/resolve.sh lib/harness/capabilities` prints nothing, and the line each one held reads
   `ADR-0014:`, since ADR-0014 states that a `provides|claude` row grants its primitive only with
   source, version and date all present.

**Done when:** `tests/test-supply-chain.sh`, `tests/test-harness-claims.sh` and
`tests/test-harness-resolve.sh` pass, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 15.1: Build it test first** Note: passed on arrival, red seen only on a scratch copy: behaviour 1; behaviours 3 and 4 are a deletion and two comment edits with no red

Follow `keel:tdd` for behaviour 2: write its cases from the examples and watch the prose fixture
reported, then implement. Behaviour 1 is `verify` and passes on arrival; behaviours 3 and 4 are a
deletion and two comments.
Run: `tests/test-harness-claims.sh`, then `tests/test-supply-chain.sh` and
`tests/test-harness-resolve.sh`
Expected before: FAIL, behaviour 2's prose fixture is reported as a `harness=codex` claim. Expected
after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 15.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; DEVIATES on one unrepaired bare citation, fixed on top under the standing rule; quality should-fix: deleting cf_blank lost the only guard against a claude-only shortcut in harness_provides (a mutation survives the staged tests), and the supply-chain comment gives the wrong reason for checking the output

```bash
git add lib/harness/resolve.sh lib/harness/capabilities tests/test-supply-chain.sh \
        tests/test-harness-claims.sh tests/test-harness-resolve.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "test(harness): prove the codex claim and orphan hook checks fire, and cite ADR-0014"`.

### Task 16: a version doctor did not parse never reaches shell arithmetic

Added by the coordinator on 2026-10-31, Bernard's decision, from finding L-01 of the security
audit of `c93081c..8336744`, dated 2026-10-31 (audit reports are not tracked). Task 14 lets
doctor take Claude Code's version from the file `KEEL_CLAUDE_VERSION_FILE` names, skipping the
parser that keeps only digits and dots. The value reaches `harness_version_ge`, which evaluates
each field as `$((10#...))`, and bash runs a command substitution inside an array subscript there,
so a line such as `1+a[$(cmd)]|` runs `cmd`. Task 14's quality review found the same unchecked read
from the robustness side: a bad line aborts doctor, and `doctor --json` then reports 0 problems.
The branch changes `.keel/profile.json`, so every changed file is sensitive and the finding blocks
shipping.

**Story:** G2, ADR-0014
**Files:**
- Modify: `bin/keel`
- Modify: `lib/harness/resolve.sh`
- Modify: `CHANGELOG.md` (the Unreleased line on the version check)
- Test: `tests/test-keel-4.sh`, `tests/test-harness-resolve.sh`

**Interfaces:**
- Consumes: task 14's `KEEL_CLAUDE_VERSION_FILE` read in `cmd_doctor`, and `harness_version_ge`
- Produces: nothing new. `KEEL_CLAUDE_VERSION_FILE` keeps the contract task 14 gave it, except
  that a line whose version side is not a version doctor's own parser would keep is read as no
  answer.

**Depends on:** task 15

**Behaviours:**

1. `harness_version_ge` compares only versions it can read. A field that is not all digits makes it
   return 1 without evaluating anything, an empty field still counts as 0, and the comparison of
   real versions is unchanged. Examples: `harness_version_ge '1+a[$(touch <scratch>/p)]' 2` returns
   1 and `<scratch>/p` does not exist afterwards; `harness_version_ge abc 2` returns 1 with nothing
   on stderr; `harness_version_ge 2.1.302 2.1.99` returns 0 and `harness_version_ge 2.1.99
   2.1.302` returns 1, as today. Before the change the first creates the file and the second prints
   `value too great for base` and aborts the shell.
2. Doctor uses a version read from the file only when it is one its own parser would keep: digits
   and dots, holding a dot. Any other line, a line with both sides empty, or a file it cannot read,
   is read as an empty file, so doctor asks Claude Code itself and writes the answer there.
   Examples, each with `KEEL_CLAUDE` a stub printing keel's minimum and appending to a counter:
   the file holding `1+a[$(touch <scratch>/p)]|` gives no `<scratch>/p`, one line in the counter,
   no warning about the version, and exit 0; the file holding `abc|` does the same with no `value
   too great for base` on stderr, and `keel doctor --json` on it reports the same `problems` and
   `warnings` as with no variable set; the file holding `|` asks the stub once. A file holding
   keel's minimum followed by `|` still asks nothing, as task 14's cases assert. Before the change
   the first creates `<scratch>/p`, and the second aborts doctor.

**Done when:** `tests/test-keel-4.sh` and `tests/test-harness-resolve.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 16.1: Build it test first**

Follow `keel:tdd` for behaviours 1 and 2: write each case from its examples and watch it fail for
the reason named, then implement.
Run: `tests/test-harness-resolve.sh`, then `tests/test-keel-4.sh`
Expected before: FAIL, behaviour 1's crafted field creates the file and `abc` aborts with `value
too great for base`, and behaviour 2's crafted line creates the file. Expected after: PASS. Quote
the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 16.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; DEVIATES twice on single unrepaired citations, each fixed on top under the standing rule; coordinator repointed three plan citations; quality should-fix: doctor's write-back now runs whenever it did not use the file's line, so a hand-set path to a symlink or the wrong file is overwritten; the reason-only read path has no test

```bash
git add bin/keel lib/harness/resolve.sh CHANGELOG.md tests/test-keel-4.sh \
        tests/test-harness-resolve.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(doctor): use a version from the shared file only when it parses as one"`.

### Task 16b: doctor writes the shared version file only when the file is its own

Added by the coordinator on 2026-10-31, Bernard's decision, from task 16's quality review. Task 16
made doctor write its answer back whenever it did not use the file's line, where task 14 wrote only
to an empty file. So a `KEEL_CLAUDE_VERSION_FILE` set by hand to the wrong file, or to a symlink
another local user planted in a shared directory, has its target overwritten. keel-fleet's `mktemp`
file is never affected. The same review found the reason-only line untested and raw bash errors on
a file doctor cannot read.

**Story:** G2, ADR-0014
**Files:**
- Modify: `bin/keel`
- Modify: `CHANGELOG.md` (the Unreleased line on the version check)
- Test: `tests/test-keel-4.sh`

**Interfaces:**
- Consumes: task 16's read and write of `KEEL_CLAUDE_VERSION_FILE` in `cmd_doctor`
- Produces: nothing new. The variable keeps task 16's contract, except that doctor writes the file
  only when it is empty, absent, or holds a line with a `|`, and never through a symlink.

**Depends on:** task 16

**Behaviours:**

1. Doctor writes the file only when it is doctor's own: empty, absent, or holding a line with a
   `|`. A file in any other shape is left exactly as it was, and doctor asks Claude Code and uses
   the answer. A path that is a symlink is never written, dangling or not. Examples, each with
   `KEEL_CLAUDE` a stub printing keel's minimum and appending to a counter: a file holding the two
   lines `hello` and `world` asks once and is byte-for-byte unchanged afterwards; a symlink to such
   a file asks once and its target is unchanged; a dangling symlink asks once and creates nothing
   at its target; `abc|` is rewritten to keel's minimum followed by `|`, as task 16 asserts; a path
   that does not exist, in a directory that does, is created holding keel's minimum followed by
   `|`. Before the change the first two leave the file holding keel's minimum followed by `|`, and
   the dangling symlink creates its target.
2. A reason-only line is read as the answer. Example: a file holding `|some reason` gives one
   `WARN` line naming `some reason`, no ask, and the file unchanged. This is a `verify` behaviour:
   it holds since task 16 and passes on arrival, so prove it bites on a scratch copy that ignores
   the reason side.
3. A file doctor cannot read prints no shell error. Examples: a file at mode 000, and a path naming
   a directory, each ask once and leave nothing from the read or the write on stderr. Before the
   change each prints bash errors naming `bin/keel` and a line number. Root reads a mode 000 file,
   so where the test runs as root (`id -u` prints 0) the mode 000 case is skipped with a line saying
   so.

**Done when:** `tests/test-keel-4.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 16b.1: Build it test first** Note: passed on arrival, red seen only on scratch copies: the absent-path case and behaviour 2

Follow `keel:tdd` for behaviours 1 and 3: write each case from its examples and watch it fail for
the reason named, then implement. Behaviour 2 is `verify`; its red comes from the scratch copy it
names.
Run: `tests/test-keel-4.sh`
Expected before: FAIL, behaviour 1's `hello` file is overwritten and its dangling symlink creates
its target, and behaviour 3's cases print bash errors. Expected after: PASS. Quote the failing
output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 16b.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; a second dispatch reverted two citation repoints the first made to numbers citing unedited files, before review; no quality pass, so review-code is this task's quality review; left open: a symlink planted between the -L check and the write is still written through

```bash
git add bin/keel CHANGELOG.md tests/test-keel-4.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(doctor): write the shared version file only when it is doctor's own"`.

### Task 17: close what the final review found

Added by the coordinator on 2026-10-31, Bernard's decision, from `review-code` over
`c93081c..7caedf1`: its rubric pass and the `/code-review` plugin. Bernard chose to fix all three
blocking and all three should-fix findings before shipping. Behaviours 1, 3, 5 and 6 add tests and
change no shipped logic; behaviour 2 changes doctor; behaviour 4 narrows `sensitive-guard`'s bash
prefilter and corrects its comment, and changes nothing in the Python walk.

**Story:** G1, G2, ADR-0013, ADR-0014, ADR-0015
**Files:**
- Modify: `bin/keel`
- Modify: `hooks/sensitive-guard`
- Modify: `CHANGELOG.md` (the Unreleased lines on the version check and on `hooks/sensitive-guard`)
- Test: `tests/test-done-guard.sh`, `tests/test-keel-4.sh`, `tests/test-sensitive-guard.sh`,
  `tests/test-harness-resolve.sh`

**Interfaces:**
- Consumes: task 13's shape rule in `hooks/done-guard`, task 16b's read of
  `KEEL_CLAUDE_VERSION_FILE`, task 12's start directory and prefilter in `hooks/sensitive-guard`,
  and `harness_provides` in `lib/harness/resolve.sh`
- Produces: nothing new. `matches` in the hook is unchanged, because `tests/test-plan.sh` cuts it
  out of the hook.

**Depends on:** task 16b

**Behaviours:**

1. `done-guard`'s shape rule is tested on each of its sides. A row is Claude Code's when its
   `message` is an object or its `type` is `user`, `assistant` or `summary`, either alone.
   Examples, each under `gates.done_verified` `required` with `verify.test` set: a transcript of
   `{"type":"event"}` then `{"type":"summary","summary":"x"}` prints nothing and exits 0; a
   transcript of `{"type":"event"}` then `{"message":{"role":"user","content":"x"}}` prints nothing
   and exits 0. These hold today and pass on arrival; prove they bite on a scratch copy whose rule
   joins the two sides with `and`, and watch both warn.
2. Doctor uses a line from the version file only when the line holds a `|`. A line with no `|` is
   not doctor's own, so it is left as it was and doctor asks Claude Code, as task 16b's behaviour 1
   says of any other shape. Example: a file holding keel's minimum with no `|`, `KEEL_CLAUDE` a
   stub printing keel's minimum and counting its calls: one ask, the file byte-for-byte unchanged,
   the ok line, exit 0. A file holding `0.26.0` asks once and gives no `WARN` naming `0.26.0`.
   Before the change both ask nothing and use the line.
3. `sensitive-guard`'s start directory and its two git calls are tested where a wrong directory
   gives a different answer, not a "`git diff` failed" ask. Two repositories: A, whose committed
   profile lists `src/auth` with `src/auth/t.go` staged, and B, with no profile and nothing staged.
   Examples, the hook run from inside B: an event whose `cwd` is A asks naming `src/auth/t.go`; an
   event whose `cwd` is A, with `CLAUDE_PROJECT_DIR` set to B, asks naming it; and with A's
   working-tree profile deleted so only the profile committed at `HEAD` declares the path, an event
   whose `cwd` is A asks naming it. These hold today; prove they bite on three scratch copies of the
   hook, one each: `CLAUDE_PROJECT_DIR` read before the event's `cwd`, `git -C "$dir" show` written
   `git show`, and the `git diff` call without its `cwd=`. Each fails at least one case.
4. The bash prefilter reads the command, not the whole event. The commit pattern is matched against
   the event's `"command"` value; where no `"command"` value can be read from the event, it is
   matched against the whole event, as today, so a malformed event still fails toward the walk. The
   comment above the pattern states what the pattern still lets past: a command with a git global
   option and, later in the same command text, the word `commit`, on which the staged-profile ask,
   the unreadable-profile ask and the Codex refusal fire. Examples, in a repository with
   `.keel/profile.json` staged: the command `git -C . diff --cached --stat` with the description
   `Show the staged diff before commit` prints nothing on Claude Code and exits 0 on Codex
   (`CODEX_VERSION` set, `CLAUDE_PROJECT_DIR` unset); `git -C . commit -m x` with the same
   description still asks naming the profile, and exits 2 with `v0.26.0` on Codex. Before the
   change the first asks, and exits 2 on Codex.
5. The `hard_block_paths` shape cases assert their reason. The three Claude Code cases of task 12's
   behaviour 5 (`"src/auth"`, `{"src/auth": true}`, `["src/auth", 1]`) check that the ask's reason
   says `not a list of strings`, not only that an ask was printed. Prove it bites on a scratch copy
   without the `all(isinstance(p, str) ...)` clause: the `["src/auth", 1]` case then gets the
   crash trap's ask and fails.
6. The evidence rule is tested on a `claude` row. `harness_provides` on a manifest whose only row
   is `provides|claude|p|<source>|<version>|<date>` with any one of source, version and date blank
   grants nothing, one case for each blank field. Prove it bites on a scratch copy of
   `lib/harness/resolve.sh` with `[ "$f2" = claude ] && return 0` before the evidence checks in
   `harness_provides`.

**Done when:** `tests/test-done-guard.sh`, `tests/test-keel-4.sh`, `tests/test-sensitive-guard.sh`
and `tests/test-harness-resolve.sh` pass, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 17.1: Build it test first** Note: passed on arrival, red seen only on scratch copies: behaviours 1, 3, 5 and 6

Follow `keel:tdd` for behaviours 2 and 4: write each case from its examples and watch it fail for
the reason named, then implement. Behaviours 1, 3, 5 and 6 hold today: write their cases and prove
each bites on the scratch copies they name.
Run: `tests/test-keel-4.sh`, then `tests/test-sensitive-guard.sh`, `tests/test-done-guard.sh` and
`tests/test-harness-resolve.sh`
Expected before: FAIL, behaviour 2's line with no `|` asks nothing, and behaviour 4's description
case asks. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 17.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; quality should-fix: the twice_re fallback has no test though a mutant without it silences a commit; the hook comment and CHANGELOG understate that a command holding a quote, backslash, tab or newline is still matched against the whole event, description included

```bash
git add bin/keel hooks/sensitive-guard CHANGELOG.md tests/test-done-guard.sh \
        tests/test-keel-4.sh tests/test-sensitive-guard.sh tests/test-harness-resolve.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(review): close the final review's findings on doctor and the guards"`.

### Task 17b: the prefilter's fallback is tested, and its docs say when it applies

Added by the coordinator on 2026-10-31 at `ship`'s gate, from task 17's quality review. The
`CHANGELOG.md` line task 17 added says a `git -C . diff` whose description names a commit is no
longer asked, which is false when the command holds a quote: a command holding an escape is matched
against the whole event, description included. The hook's comment understates the same case. And
the fallback taken when the `"command"` key appears twice is untested, though without it a nested
`"command"` key silences a commit. `ship`'s check that docs state the current state would fail on
the first; it is fixed in its own reviewed change, as `ship` requires. No shipped logic changes.

**Story:** G1, ADR-0015
**Files:**
- Modify: `hooks/sensitive-guard` (the comment above the prefilter only)
- Modify: `CHANGELOG.md` (the Unreleased `hooks/sensitive-guard` lines task 17 added)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 17's prefilter
- Produces: nothing new

**Depends on:** task 17

**Behaviours:**

1. A repeated `"command"` key makes the prefilter read the whole event. Example: in a repository
   whose committed profile lists `src/auth`, with `src/auth/t.go` staged, the event
   `{"cwd":<repo>,"x":{"command":"ls"},"tool_input":{"command":"git commit -m x"}}` asks on Claude
   Code and exits 2 with `v0.26.0` on Codex. This holds today and passes on arrival; prove it bites
   on a scratch copy of the hook with the `twice_re` test removed, and watch it go silent.
2. The comment above the prefilter and the `CHANGELOG.md` line state when the command alone is read:
   only when its value holds no quote, backslash, tab or newline and the key appears once; any other
   event is matched whole, description included, so a description naming a commit still asks when
   the command holds a quote. Example: the reader's check. The changed lines say that, and nothing
   says the description false positive is gone without that condition. This behaviour has no test.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 17b.1: Build it test first** Note: passed on arrival, red seen only on a scratch copy without twice_re: behaviour 1; behaviour 2 is prose, checked by both reviews and by a fix pass that ran each claim on both harnesses

Behaviour 1 is `verify`: write its case and watch it fail on the scratch copy it names. Behaviour 2
is prose, checked by the reviewer.
Run: `tests/test-sensitive-guard.sh`
Expected: PASS, after the scratch-copy red. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 17b.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; quality review found the new CHANGELOG wording too strong (a quoted diff is asked on Claude Code only with the profile staged or unreadable); a wording fix pass corrected it from measured outcomes and reverted an unneeded citation repoint

```bash
git add hooks/sensitive-guard CHANGELOG.md tests/test-sensitive-guard.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "test(sensitive-guard): pin the prefilter's fallback, and say when it applies"`.

### Task 17c: the prefilter's docs name every ask that does not wait for the walk

Added by the coordinator on 2026-10-31 at `ship`'s gate, Bernard's decision, from the re-review
after task 17. The `CHANGELOG.md` text task 17b wrote says a non-commit the prefilter lets past is
asked on Claude Code "only when the staged-profile or unreadable-profile ask fires", and the hook's
comment lists those two and the Codex refusal as what does not wait for the token walk. Two more
asks fire before the walk decides: python3 absent, and git that cannot run or a `git diff` that
fails. Task 17's behaviour 4 named the same three, so the gap began in this plan. And the citation
`docs/ideas/keel-on-codex.md:226` names `:92-93`, which task 17b's three added comment lines moved
off the `while :; do` loop it held. No shipped logic changes.

**Story:** G1, ADR-0015
**Files:**
- Modify: `hooks/sensitive-guard` (the comment above the prefilter only)
- Modify: `CHANGELOG.md` (the Unreleased `hooks/sensitive-guard` lines tasks 17 and 17b wrote)
- Modify: `docs/ideas/keel-on-codex.md` (the one citation)

**Interfaces:**
- Consumes: task 17b's comment and CHANGELOG text
- Produces: nothing new

**Depends on:** task 17b

**Behaviours:**

1. The comment and the CHANGELOG text say what fires on a non-commit the prefilter lets past
   without listing a subset as the whole: every ask that does not depend on the token walk finding
   a commit, which today is python3 absent, a profile that cannot be read or parsed, git that
   cannot run or a failing `git diff`, and a staged profile, and on Codex the refusal. Either name
   all of them or say "any ask that does not depend on the walk"; nothing says "only". Example: the
   reader's check against the code (`hooks/sensitive-guard`, the python3 check, the unreadable and
   staged-profile asks, and `files()`'s asks). This behaviour has no test.
2. The citation `docs/ideas/keel-on-codex.md:226` points at the lines that held its text before
   task 17b moved them: the `while :; do` loop and the profile test under it, wherever they now are
   in `hooks/sensitive-guard`. Example: the cited lines read `while :; do` and
   `if [ -f "$d/.keel/profile.json" ]...`. `tests/validate-citations.sh` reports OK.

**Done when:** `tests/test-sensitive-guard.sh` passes, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 17c.1: Make the change**

No test: behaviour 1 is prose checked by the reviewer against the code, and behaviour 2 is a
citation checked by content. Edit comment lines only in the hook; lines 1 to 36 do not change.
Run: `tests/test-sensitive-guard.sh`, `tests/validate-citations.sh`, `tests/validate-skills.sh`
Expected: PASS, OK, OK.

Run: `tests/run-tests.sh`.
Expected: PASS. This is the one boundary run the task schedules.

- [x] **Step 17c.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; spec DEVIATES on one missing clause (a profile that is not a JSON object), fixed on top as prose rather than discarded; quality review found the comment's scope clause false both ways, and a wording pass fixed it and regrouped both lists, checked against the code

```bash
git add hooks/sensitive-guard CHANGELOG.md docs/ideas/keel-on-codex.md
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "docs(sensitive-guard): name every ask that does not wait for the walk"`.

### Task 18: close the small known gaps in doctor, the resolver and the records

Added by the coordinator on 2026-10-31, Bernard's decision, from the known gaps PR #8's body lists.
Each is small and none touches a hook.

**Story:** G2, ADR-0014
**Files:**
- Modify: `bin/keel`
- Modify: `lib/harness/resolve.sh`
- Modify: `CHANGELOG.md` (the Unreleased line on the version check)
- Modify: `docs/ideas/keel-on-codex.md` (the `hooks/sensitive-guard` row only)
- Test: `tests/test-keel-4.sh`, `tests/test-harness-resolve.sh`, `tests/test-harness-claims.sh`

**Interfaces:**
- Consumes: task 16b's write of `KEEL_CLAUDE_VERSION_FILE`, `cc_kept` and `harness_version_ge`
- Produces: nothing new

**Depends on:** task 17c

**Behaviours:**

1. Doctor writes the version file by writing a temporary file in the same directory and renaming
   it onto the path, after task 16b's checks, so a symlink planted at the path between the check
   and the write is replaced rather than written through. If the temporary file cannot be made,
   nothing is written. Every task 16 and 16b case still passes. Example: after doctor writes the
   answer to an empty file, that file holds keel's minimum followed by `|`, is a regular file, and
   the directory holds no other file. The race itself cannot be staged in a test, so the rename is
   also checked by the reviewer reading the write.
2. A version field longer than nine digits is not a version. `cc_kept` refuses it, so doctor asks
   Claude Code, and `harness_version_ge` returns 1 on it without comparing. Examples:
   `harness_version_ge 99999999999999999999.0 2` returns 1; `harness_version_ge 2
   18446744073709551617` returns 1; `harness_version_ge 2.1.302 2.1.99` returns 0, as today; a
   version file holding `18446744073709551617.0|` asks once. Before the change the first returns 0,
   because the field wraps.
3. The test comments that state the evidence rule cite ADR-0014, which holds it now, as
   `lib/harness/resolve.sh` and `lib/harness/capabilities` do. Example: the comments at
   `tests/test-harness-resolve.sh:41`, `:51`, `:60`, `:161` and `tests/test-harness-claims.sh:52`,
   `:69` cite ADR-0014 for the rule, keeping ADR-0003 only where they mean that record itself.
   Comment edits only, no line moved. This behaviour has no test.
4. The `hooks/sensitive-guard` row of `docs/ideas/keel-on-codex.md` points at what emits. Its
   `:37` and `:98-99` become phrase citations of the `ask()` function and the Python `emit`
   function, which cannot drift, and its line count is marked as the hook's length when the record
   was written. `tests/validate-citations.sh` reports OK. This behaviour has no test.

**Done when:** `tests/test-keel-4.sh`, `tests/test-harness-resolve.sh` and
`tests/test-harness-claims.sh` pass, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` report OK.

- [x] **Step 18.1: Build it test first** Note: passed on arrival, red seen only on scratch copies: behaviour 1; behaviours 3 and 4 are prose

Follow `keel:tdd` for behaviour 2: write its cases and watch the first fail for the reason named,
then implement. Behaviour 1's case passes on arrival; prove it bites on a scratch copy whose write
leaves the temporary file behind. Behaviours 3 and 4 are prose.
Run: `tests/test-harness-resolve.sh`, then `tests/test-keel-4.sh` and
`tests/test-harness-claims.sh`
Expected before: FAIL, behaviour 2's long field returns 0. Expected after: PASS. Quote the failing
output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 18.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; a fix pass from the quality review reworded the rename's prose to what holds (refused over another user's symlink in a sticky directory, a directory symlink receives the temporary file, a non-sticky shared directory not covered) and added a hard-link test and ten-digit boundary cases, each shown failing on a scratch copy

```bash
git add bin/keel lib/harness/resolve.sh CHANGELOG.md docs/ideas/keel-on-codex.md \
        tests/test-keel-4.sh tests/test-harness-resolve.sh tests/test-harness-claims.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(doctor): rename the version file into place, and refuse an overlong version"`.

### Task 19: the commit guard checks unstaged changes when a command stages before it commits

Added by the coordinator on 2026-10-31, Bernard's decision, from the known gaps PR #8's body lists.
`sensitive-guard` reads the staged set when the hook runs, before the command does. So in
`git add -A && git commit -m x`, the usual way an agent commits, the files the `add` stages are not
yet staged and the commit passes in silence. The same holds for `git commit -p` and
`git commit --pathspec-from-file`, which commit what the guard cannot list. Each is handled the way
`-a` already is: the check widens to every change against `HEAD`. No new shell parsing: the token
walk already splits the command as it does today, and it fails toward asking. The other silent
cases (`sh -c`, `eval`, `$(...)`, a commit in another repository) stay for a later plan.

**Story:** G1, ADR-0015
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `CHANGELOG.md` (the Unreleased `hooks/sensitive-guard` entry)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: the token walk's `widen` in `hooks/sensitive-guard`
- Produces: nothing new. `matches` is unchanged, because `tests/test-plan.sh` cuts it out of the
  hook.

**Depends on:** task 18

**Behaviours:**

1. A command that also runs `git add`, `git rm` or `git mv` widens the check of the commit it holds,
   wherever in the command that subcommand stands, because each stages changes the guard reads
   before they are staged. A subcommand is found the way the walk finds `commit`: a `git` token,
   then any global options, then the word. Examples, in a repository with a `HEAD`, a committed
   profile listing `src/auth`, an unstaged change to the tracked `src/auth/t.go` and only
   `src/ui/button.tsx` staged, each asking on Claude Code naming `src/auth/t.go`: `git add -A &&
   git commit -m x`, `git add src/auth/t.go; git commit -m x`, `git rm src/auth/t.go && git commit
   -m x`. `git add src/ui/button.tsx && git commit -m x` asks too, an over-ask this behaviour accepts
   because the guard does not read which paths an `add` names. `git commit -m x` in the same
   fixture prints nothing, as today. Before the change the first three print nothing.
2. `-p` or `--patch`, and `--pathspec-from-file` (as `--pathspec-from-file=<f>` or with its value
   separate), widen the check as `-a` does. A short flag group holding `p` widens, as one holding
   `a` does; `--pathspec-from-file` takes the next token as its value when written separately.
   Examples in the fixture of behaviour 1, each asking naming `src/auth/t.go`: `git commit -p -m
   x`, `git commit --patch -m x`, `git commit --pathspec-from-file=list -m x`, `git commit
   --pathspec-from-file list -m x`. Before the change each prints nothing except the last, which
   already asks because the walk reads `list` as a pathspec; it stays as a case pinning that the
   separate value is taken as a value and still widens (corrected 2026-10-31 from the implementer's
   red run).
3. On Codex nothing changes: with a declared list the refusal already fires on each of these, as
   the existing cases assert. Example: `git add -A && git commit -m x` with `CODEX_VERSION` set and
   `CLAUDE_PROJECT_DIR` unset exits 2 with `v0.26.0`. This holds today and passes on arrival.

**Done when:** `tests/test-sensitive-guard.sh` and `tests/test-plan.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 19.1: Build it test first** Note: passed on arrival: the --pathspec-from-file <value> case (HEAD read the value as a pathspec), red seen on a scratch copy; behaviour 3 (Codex)

Follow `keel:tdd` for behaviours 1 and 2: write each case from its examples and watch it fail for
the reason named, then implement. Behaviour 3 is `verify`.
Run: `tests/test-sensitive-guard.sh`, then `tests/test-plan.sh`
Expected before: FAIL, behaviour 1's first three cases and behaviour 2's four cases print nothing
where they should ask. Expected after: PASS. Quote the failing output in your report.

Run: `tests/run-tests.sh`.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 19.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; two prose fix passes (header, docs/07, CHANGELOG 'before its commit'); quality should-fix: git diff HEAD misses new untracked files, an unmodified git rm and git mv, so git add -A of a new file is still silent and the prose overstates; git stage not recognised

```bash
git add hooks/sensitive-guard CHANGELOG.md tests/test-sensitive-guard.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(sensitive-guard): check unstaged changes when a command stages before it commits"`.

### Task 19b: a staging command's check also sees untracked files

Added by the coordinator on 2026-11-01, Bernard's decision, from task 19's quality review. Task 19
widens the check to `git diff HEAD` when a command stages before it commits, but that lists only
tracked changes, so `git add -A && git commit -m x` that stages a brand-new file under a declared
path still passes in silence, and the prose task 19 wrote reads as if it does not. `git stage`, an
alias of `git add`, is not recognised.

**Story:** G1, ADR-0015
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `CHANGELOG.md` (the sentence task 19 added)
- Modify: `docs/07-open-decisions.md` (the sentence task 19 rewrote)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 19's `stages` in the token walk
- Produces: nothing new. `matches` is unchanged.

**Depends on:** task 19

**Behaviours:**

1. When a command runs `git add` or `git stage` before it commits, the check also reads untracked
   files that are not ignored (`git ls-files --others --exclude-standard`, run in the start
   directory, its failure asking as a failing `git diff` does), and `git stage` counts as staging.
   A `git rm` or `git mv` cannot stage an untracked file, so it widens to `git diff HEAD` only, as
   task 19 made it. The untracked read runs after every other ask, so on a large tree it can never
   delay or remove an ask the check gave before it (corrected 2026-11-01 from the quality review:
   on 1M untracked files the hook took 10.9s against its 10s timeout). Examples, in task 19's
   fixture with a new untracked file `src/auth/new.go` and nothing else changed under `src/auth`:
   `git add -A && git commit -m x` asks naming `src/auth/new.go`; `git stage -A && git commit -m x`
   asks naming it; `git commit -m x` prints nothing; `git add -A && git commit -m x` with
   `src/auth/new.go` ignored by `.gitignore` prints nothing. Before the change the first two print
   nothing.
2. The hook header, `docs/07-open-decisions.md` and the `CHANGELOG.md` sentence say what the check
   reads when a command stages before it commits (tracked changes against `HEAD`, and untracked
   files for an `add` or `stage`) and name what still passes: a `git rm` or `git mv` of an
   unmodified file, a `git mv` into a declared path, a `git add -f` of an ignored file, and on a
   very large tree an untracked file once the read outlasts the hook's timeout (all but the first
   added 2026-11-01 from the quality reviews). The reader's check; no test.

**Done when:** `tests/test-sensitive-guard.sh` and `tests/test-plan.sh` pass, and
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK.

- [x] **Step 19b.1: Build it test first** Note: the first two cases' red was the implementer's, reported and not witnessed by the coordinator; the coordinator saw the rm, mv and ordering cases red on the staged hook; 1M untracked files with a tracked hit: staged 2.82s, after 0.12s, HEAD 0.13s

Follow `keel:tdd` for behaviour 1: write each case and watch the first two fail, then implement.
Run: `tests/test-sensitive-guard.sh`, then `tests/test-plan.sh`. Expected after: PASS. Then
`tests/run-tests.sh`: PASS.

- [x] **Step 19b.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; quality fix pass: untracked read last and only for add or stage, prose names git mv into a declared path and git add -f; the fix agent died mid-pass and the coordinator finished it; the re-review's three should-fix items fixed on top: prose names git rm or git mv of an unmodified file and the timeout on a very large tree, and a test pins the ordering (red on the staged hook)

```bash
git add hooks/sensitive-guard CHANGELOG.md docs/07-open-decisions.md tests/test-sensitive-guard.sh
git status --porcelain
```

Stage those paths and each file whose citation this task repaired, by name, and stop. **Do not
commit.** The coordinator commits after both review passes, with
`git commit -s -m "fix(sensitive-guard): a staging command's check also sees untracked files"`.

### Task 20: the untracked read lists only candidates, inside a deadline that asks

Added by the coordinator on 2026-11-01, Bernard's decision, from the residual the ship gate's
security addendum recorded. On a tree of 1M untracked files, `git add -A && git commit -m x` with a
new file under a declared path asked after 5.84s with 6 declared patterns and 11.85s with 15; past
the hook's 10 second timeout Claude Code kills it and the commit proceeds. The time is Python
matching every untracked path, and `files()`'s own 10 second `subprocess` timeout cannot fire first.

**Story:** G1, ADR-0015
**Files:**
- Modify: `hooks/sensitive-guard`
- Modify: `CHANGELOG.md` (the sentence task 19b wrote), `docs/07-open-decisions.md` (the same)
- Test: `tests/test-sensitive-guard.sh`

**Interfaces:**
- Consumes: task 19b's untracked read and `files()`
- Produces: nothing new. `matches` is unchanged.

**Depends on:** task 19b

**Behaviours:**

1. The untracked read passes each declared pattern to `git ls-files` as a pathspec, `:(top)<p>` and
   `:(top)<p>/*` with `p` stripped of trailing slashes and skipped when that leaves nothing, plus
   `:(top).keel/profile.json`, so git lists only candidates and `judge` still decides. git's
   pathspec matching without glob magic lets `*` cross `/` as `fnmatch` does, so it lists every
   file `matches` takes: checked on 22 patterns (`**`, brackets, `?`, a backslash, a leading `-`,
   `:` or `/`, a space) on macOS git 2.50, then on 64 patterns, case twins and NFC and NFD names on
   Linux git 2.39 and 2.54, case-sensitive, with no miss (2026-11-02). Examples: a shim git
   recording its arguments sees `:(top)src/auth` and `:(top).keel/profile.json` after `--` for
   `git add -A && git commit -m x`, and no `:/`; an untracked `.keel/profile.json` in a repository
   whose profile was never committed still asks naming the profile. Before the change the first
   fails (the read passes `:/`); the second passes on arrival.
2. Every git call and the matching share one deadline, 7 seconds after the Python part starts,
   inside the hook's 10, leaving 3 for the bash before it (over a second on a loaded machine).
   Running out asks, saying the guard ran out of the hook's time, not that git could not run.
   Examples: a shim git whose `ls-files` sleeps 30 seconds asks in under 10 seconds with that
   message; a shim git listing three million candidates under a declared path does the same.
   Before the change the first asks after 10 seconds saying git could not be run, and the second
   after about a minute. Each case costs one deadline, about 7 seconds, of suite time. (Matching
   under the deadline and 7 rather than 8 seconds were added 2026-11-01 from the review.)
2b. A pattern holding `[` or `\` is not handed to git, which reads `[^...]`, `[[:class:]]` and `\`
   unlike `fnmatch`: the read lists the whole tree, as `:/` did, and the deadline bounds it. git
   runs without any `GIT_*_PATHSPECS` variable, which changes how it reads every pathspec.
   Examples: `secrets/[^.]*` with an untracked `secrets/.env` asks naming it; `*.pem` with an
   untracked `a/k.pem` and `GIT_NOGLOB_PATHSPECS=1` in the session asks naming it. Before the change
   both print nothing. (Added 2026-11-01 from the review.)
3. The hook header, `docs/07-open-decisions.md` and the `CHANGELOG.md` sentence stop saying an
   untracked file passes on a very large tree, and say a git that outlasts the hook's time asks.
   `docs/07` keeps its line count or repoints its later citations by content. The reader's check.

**Done when:** `tests/test-sensitive-guard.sh` and `tests/test-plan.sh` pass,
`tests/validate-citations.sh` and `tests/validate-skills.sh` report OK, and on task 19b's 1M fixture
the no-hit `git add -A && git commit -m x` finishes under the deadline with one plain pattern, 15,
and one wildcard pattern (`*.pem`) that makes git walk the whole tree.

- [x] **Step 20.1: Build it test first** Note: built by the coordinator; red seen for the pathspec and deadline cases; the untracked-profile case passed on arrival and went red with its pathspec removed; the review's cases red first (3M matching 66s, bracket pattern and GIT_NOGLOB_PATHSPECS silent); 1M fixture HEAD vs new: 15 patterns 14.70s vs 0.15s, *.pem 2.63s vs 0.75s, a bracket pattern asks at 7.13s

Follow `keel:tdd` for behaviours 1 and 2: write each case, watch the first case of behaviour 1 and
the case of behaviour 2 fail for the reason named, then implement. Behaviour 1's second case is
`verify`. Run: `tests/test-sensitive-guard.sh`, then `tests/test-plan.sh`, then the fixture
timings, then `tests/run-tests.sh`.

- [x] **Step 20.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; review: one blocking (matching outside the deadline) and three should-fix, all fixed red first; re-review: none blocking, its citation and changelog points fixed on top; the timeout cases timed to the millisecond after one unexplained failure in a reviewer's loaded run

Stage `hooks/sensitive-guard`, `tests/test-sensitive-guard.sh`, `CHANGELOG.md`,
`docs/07-open-decisions.md` and each file whose citation this task repaired, by name. The
coordinator commits after review, with
`git commit -s -m "fix(sensitive-guard): read only candidate untracked files, under a deadline"`.

### Task 21: a waiting tick times out only behind one holder

Added by the coordinator on 2026-11-01, Bernard's decision. `tests/test-plan.sh`'s concurrent-ticks
case failed once on Linux CI (run 41274516638 on `7fdf46a`: 18 of 20 landed, no lock left).
`plan_lock` gives up after 100 polls however many holders it waited behind, so a waiter starved by
a busy queue dies as if the lock were stale. Reproduced at 150 concurrent ticks locally: 91 and 101
ticks lost, each with "is held by another keel plan tick" and no other message. Not reproduced at
20 locally (the worst tick needed 18 of its 100 polls); that the CI runner, running four test files
at once, was slow enough is inferred.

**Story:** none; a defect in `keel plan tick`
**Files:**
- Modify: `bin/keel` (`plan_lock`, `plan_unlock`)
- Modify: `CHANGELOG.md` (an Unreleased line)
- Test: `tests/test-plan.sh`

**Interfaces:**
- Consumes: `plan_lock`, `plan_unlock`
- Produces: `<plan>.lock/owner`, holding the holder's process id

**Depends on:** none

**Behaviours:**

1. The holder writes its process id to `<plan>.lock/owner` after taking the lock, and a waiter
   restarts its count of 100 polls each time it reads an owner it has not seen, so it gives up
   only after 100 polls behind one holder. Every release removes `owner` and then the directory.
   Example: with a shim `sleep` standing in for the clock, one call a poll, a lock whose `owner`
   changes every 30th poll and is removed at the 150th lets a waiting tick land. Before the change
   the tick gives up at the 100th poll. The shim takes the wall clock out of the case, which a 12
   second version left exposed: under load the old code passed it (changed 2026-11-01 from the
   review).
2. A lock that stays behind one owner still gives up after 100 polls, naming the lock, and changes
   nothing. Example: the existing stale-lock case, with an `owner` file as a killed tick now leaves
   one, and a lock with no `owner`, as an older keel leaves it. The message says to remove it with
   `rm -r`. Both hold today and pass on arrival.
3. The concurrent-ticks case keeps the ticks' errors and prints them when it fails, so the next
   failure names its cause. No test of its own.

**Done when:** `tests/test-plan.sh` passes, and `tests/validate-citations.sh` reports OK.

- [x] **Step 21.1: Build it test first** Note: built by the coordinator; red seen for the queued-tick case on HEAD's keel, first as a 12s wall-clock case and then, after the review showed old code passing it under load, as a shim sleep counting polls, red under 14 busy CPU loops too; the stale case with an owner and the no-owner case passed on arrival; 150 concurrent ticks: 0 lost in 2 runs, 91 and 101 lost before

Follow `keel:tdd`: write behaviour 1's case and watch it fail, then implement. Behaviour 2 is
`verify`. Run: `tests/test-plan.sh`, then `tests/run-tests.sh`.

- [x] **Step 21.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; review: one should-fix (the wall-clock case passed on old code under load) and five nits, all fixed; re-review: resolved, its missed citation at prune-to-the-target:237 fixed on top

Stage `bin/keel`, `tests/test-plan.sh`, `CHANGELOG.md` and each file whose citation this task
repaired, by name. The coordinator commits after review, with
`git commit -s -m "fix(plan): a waiting tick times out only behind one holder"`.

## Notes for the coordinator

- **The minimum is 2.1.302, not 2.1.295.** The idea record proposed 2.1.295 because `onFailure`
  needs it. The ledger's rows record the version each primitive was verified on, and the highest a
  gate needs today is 2.1.302 (`pretooluse_agent_type`, for `review-guard`). That is conservative: a
  client between the true first version and 2.1.302 is warned without need. A row may record a lower
  version when the vendor's docs state "Requires vX".
- **ADR-0011.** Task 8 changes skill bodies and references, so the release that ships this plan owes
  the release gate's arm for skill text.
- **The plan review, 2026-10-29.** A reviewer found four blocking defects in the first draft: tasks
  that broke citations or a schema fingerprint that only a later task fixed, and a skill edit that
  broke a check owned by another task. Each task now owns its citation repairs and the schema bump
  carries its fingerprint, pin and profile. The reviewer also asked whether Codex would load keel's
  hooks without `.codex-plugin/`; Bernard chose to probe it first, which is task 1.
- **`keel plan batches`**, run on this version, printed:

  ```text
  alone: 1
  alone: 2
  alone: 3
  alone: 4
  alone: 5
  alone: 6
  alone: 7
  alone: 8
  alone: 9
  alone: 10
  why: task 2 depends on task 1
  why: task 3 has a Files block not in the strict form, so its paths are unknown
  why: task 4 has a Files block not in the strict form, so its paths are unknown
  why: task 5 has a Files block not in the strict form, so its paths are unknown
  why: task 6 has a Files block not in the strict form, so its paths are unknown
  why: task 7 has a Files block not in the strict form, so its paths are unknown
  why: task 9 has a Files block not in the strict form, so its paths are unknown
  why: task 10 has a Files block not in the strict form, so its paths are unknown
  check: in each batch, every Done when names only its task's own test, and each last step commits
  ```

- **Codex login, 2026-10-30.** Tasks 1 and 2b ran `codex exec` with a copy of the user's
  `~/.codex/auth.json` in a throwaway home. Codex rotated its refresh token there, and the rotated
  token was deleted with the throwaway home, so the user's real login was left with a revoked token
  (`refresh_token_reused`) and needs `codex login`. No later task runs Codex.
- **Follow-ups found during this run are now tasks 12 to 15.** The `sensitive-guard` items, and
  task 11's finding that a string `hard_block_paths` fails open on Claude Code, are task 12. The
  `done-guard` and `lib/context_watch.py` items are task 13. The retired-key readers (task 4c's
  quality review), keel-fleet's repeated version check and the second ledger row (task 7's), and
  the managed blocks v0.26.0 left in `.codex/config.toml` and `AGENTS.md`, are task 14. The rest of
  task 6's quality review is task 15. Task 13 decides `transcript_kind` on a 64-row prefix rather
  than on the first parsed row, because real transcripts open with metadata rows (its prose gives
  the measurement).
- **Task 12c's third attempt is fixed on top, by Bernard's decision of 2026-10-31.** Its quality
  review found a blocking regression in code (an unquoted substitution ended the walk), which the
  full loop would discard. After three rejections of hand-written shell parsing, Bernard chose to
  keep the attempt, change the rule so the walk fails toward asking (behaviour 8), and run both
  review passes again. This is a one-off, not the standing citation rule below. The review after
  that fix found another blocking item (a substitution among git's global options); Bernard chose
  a second fix pass on top (behaviour 9), and that a blocking item in the review after it drops
  task 12c.
- **Task 12c was dropped on 2026-10-31 under that stop rule.** The second fix pass's own
  comparison against HEAD showed seven real commits silent on Codex where HEAD refused, caused by
  behaviour 9's command-position rule for a path to git: `sudo /usr/bin/git commit`, `GIT_DIR=.git
  ./git commit`, `env ./git commit`, `time ~/bin/git commit`, `{ ./git commit -m x; }`, `if true;
  then ./git commit -m x; fi` and `git -C $(cd . ; pwd) commit -m x`. Bernard chose to drop the
  task rather than spend a review confirming it. Its staged work was discarded. So task 12's
  shipped hook keeps the regression 12c was written for: with the wider prefilter, a command that
  is not a commit but mentions one (`git --no-pager log --grep commit`) is refused on Codex, and
  asks on Claude Code when the profile is staged or unreadable. **Follow-ups for a later plan**,
  each found by a review during 12c: decide only on a command that commits (12c's behaviour 1);
  tests that can fail on the start order and on the git directory (behaviours 2 and 3);
  `--attr-source` and `--shallow-file` as global options that take a value; a commit behind a shell
  operator, a substitution or a path to git (behaviours 6 to 9, and the seven cases above); on
  Codex, any failure of the guard refusing rather than reaching the trap's ask, including a
  bash-side failure; the comment above the exit trap, and the CHANGELOG entry ending
  "any other unexpected exit asks", saying what each
  harness does. The lesson recorded for that plan: four rounds of hand-written shell tokenizing
  each opened a new silent path, so the next attempt should decide on Codex without a parser
  (refuse whatever the bash filter matches, as HEAD did) and keep any parser to Claude Code, where
  an over-ask is the cost of a miss.
- **A deviation that is only about citation repair is fixed on top, not discarded.** Bernard
  decided on 2026-10-31, after tasks 12 and 13 each returned DEVIATES on citations alone while
  their code and tests complied, that for the rest of this run such an attempt is kept, a fix pass
  repoints the citations, and both review passes run again. A deviation in code or tests is still
  discarded and re-dispatched fresh, as `execute-plan`'s full loop says.
- **Left out as design changes rather than defects:** the resolver's harness parameter that is
  always `claude`, the support page generator's loop over harnesses, the kill that reaches only a
  wrapper shell and not its child, and `keel init` keeping retired keys in a profile.
- **Not in this plan.** `keel-cursor`'s generator reads the archived `keel-internal` checkout; that
  is the port's to fix. The idea record's items are the next plan.
