# Context-watch measures against the auto-compact window, Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** context-watch takes its warn and stop thresholds of the smaller of the full window and Claude Code's auto-compact window, so a 1M session is warned and stopped before it is compacted.
**Stories:** S-01 to S-06 (`docs/stories/context-watch-compact-window.md`). Plan approved by Bernard, 2026-12-13.
**ADRs:** ADR-0017 (suite checkpoints)
**Architecture:** no new component. `lib/context_watch.py` gains `compact_window()`, which finds the auto-compact window from the environment, Claude Code's settings files and the transcript's compaction records, and `_cached_measure` stores the smaller of that and the full window as the cached `win`. The full window comes from the event's `context_window.context_window_size` where present, remembered per session, and otherwise from `window_for` as today. `keel doctor` reports the auto-compact window through a new `compact-window` command on the library.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Commits that ask:** tasks 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14 and 15 (`lib/context_watch.py`, `lib/harness/claude.sh` or `hooks/context-watch`, all `hard_block_paths` entries). Tasks 3a, 6a and 12 stage no sensitive path.
**Delivery:** pull-request
**Suite start:** pass at 5354304
**Concurrent batches:** none. `keel plan batches` runs every task alone: every task modifies `lib/context_watch.py`, each depends on the one before, and no Files block is in the strict form.

## Global constraints

- Verify commands, from `.keel/profile.json`: test `tests/run-tests.sh`, one test `tests/{name}`
  (for example `tests/test-context-watch.sh`), lint `shellcheck -x bin/keel bin/keel-fleet lib/*.sh
  lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh
  tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard
  hooks/done-guard hooks/review-guard`. No typecheck, format or build command exists.
- Never start on `main`. Work on `fix/context-watch-compact-window`.
- `hard_block_paths`: `hooks`, `lib/harness`, `settings.json`, `.github/workflows`,
  `templates/ci-review.yml`, `lib/context_watch.py`. Every task here stages `lib/context_watch.py`,
  so `hooks/sensitive-guard` asks the person at each commit.
- The watchdog is advisory and fails silently: no new code path may write to stderr or exit non-zero
  on a missing, unreadable or malformed file or value (PRD NFR-03; `hooks/context-watch` header).
- An ordinary turn served from the measurement cache must read nothing new: settings files and the
  transcript's compaction records are read only where `_cached_measure` misses its cache (NFR-01).
  The cache line stays `ts tok win`, three integers (NFR-02), so `hooks/context-watch` is not
  changed.
- Tests never read the real user's settings or environment (NFR-04), and scope every override to
  one command, as `tests/run-tests.sh`'s header requires: task 1 changes the `fire` helper in
  `tests/test-context-watch.sh` to run the hook under `env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u
  CLAUDE_CONFIG_DIR HOME="$work/home"`, and every new direct `python3 "$LIB"` call is scoped the same
  way. A case that needs the variable, `CLAUDE_CONFIG_DIR` or `KEEL_CONTEXT_WINDOW` sets it on that
  command alone.
- Test state stays out of the live state directory: every new case that writes a `.measure`,
  `.stop` or `.window` file runs with a nested `TMPDIR` under `$work`, as the existing nosession
  cases do, and uses a session id ending in `-$$`, so a rerun or a real session cannot satisfy it.
  `statedir` is assigned partway through the test file; a new case placed before that line derives
  its own state path rather than reading `statedir`.
- The call in `hook()` keeps the literal text `configured=(profile.get("gates") or {}).get("context_window")`,
  which `templates/profile.schema.json` and `docs/profile-keys.md` cite as the key's reader; a task
  that must change it updates both citations in the same task.
- An existing assertion whose result changes under this plan is changed in the same task, with a
  comment giving the reason; none is deleted to make the suite pass (NFR-05).
- `KEEL_CONTEXT_WINDOW`, where set, is the measurement window exactly as today, bounded only by
  `LONG_WINDOW`, and overrides everything this plan adds (FR-06).
- `gates.context_window` keeps its meaning, a floor on the full window. No profile is edited and
  `SCHEMA_VERSION` does not move (FR-07).
- `tests/supply-chain-scan.sh` rule `persist-user-claude` fails any line, code or doc, that writes
  the user's settings path literally as a tilde or `$HOME` followed by `/.claude/settings`. Build
  the path with `os.path.join` and name it in prose as "the user settings file", never literally.
- Every `mktemp -d` result in a test is checked:
  `[ -d "$x" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }`.
- Never write the em dash or en dash, anywhere: code, comments, docs, commit messages.
- A change lands with every live document it makes wrong (project `CLAUDE.md`). Task 6 restates
  them and adds the one `CHANGELOG.md` line, under `## Unreleased`.
- `tests/validate-citations.sh` checks citations. Repair the citations it flags in live documents.
  Do not look for shifted citations in records (`docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`, `docs/07-open-decisions.md`,
  `docs/harness-support.md`, the eval fixtures, released `CHANGELOG.md` entries).
- Commit messages: conventional style, title and body only, signed off with `git commit -s` (DCO,
  `CONTRIBUTING.md`); no other trailer.

---

### Task 1: Take the thresholds of the auto-compact window, with the 400K default

**Story:** S-01 (fix)
**Files:**
- Modify: `lib/context_watch.py` (new `compact_window` and `DEFAULT_COMPACT_WINDOW`; `_cached_measure`; `hook`)
- Test: `tests/test-context-watch.sh` (the `fire` helper, new cases, and the existing cases named in
  behaviour 7)

**Docs searched:** "context_window", "window_for", "of the window", "auto-compact". All hits are
restated in task 6, after every source exists.

**Interfaces:**
- Produces: `DEFAULT_COMPACT_WINDOW = 400_000`, beside `LONG_WINDOW`.
- Produces: `compact_window(full, transcript=None, cwd=None)` returning `(window, source)`, a
  positive int and a str. In this task its sources are `"default"` (400000, when `full` is at least
  `LONG_WINDOW`) and `"full window"` (otherwise `full`). Tasks 2 and 3 add sources ahead of them.
  The returned window is never above `full`. With `cwd=None` it reads no project settings, and with
  `transcript=None` no compaction records: it never falls back to `os.getcwd()`.
- Produces: `_cached_measure(path, session_id, configured=None, cwd=None)`. On a cache miss it takes
  the full window from `window_for` as today; where `KEEL_CONTEXT_WINDOW` is set it uses that result
  as the window and does not call `compact_window`; otherwise the window is
  `compact_window(full, path, cwd)[0]`. `hook()` passes the event's `cwd`.

**Depends on:** none

**Behaviours:**

1. A 1M session past 70% of 400000 is warned. Example: a `claude-opus-5-5` transcript at 300000
   tokens, no `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, `HOME` empty; a `UserPromptSubmit` prints the warn
   text "Context is at 75%".
2. A 1M session past 85% of 400000 is stopped. Example: the same at 345000 tokens; a `PreToolUse`
   for `Bash` is denied with the stop instruction.
3. A session whose full window is under 1,000,000 measures against the full window. Example: a
   `claude-opus-5-5` transcript at 150000 tokens, below the 200000 tier, so the full window is
   200000; a `UserPromptSubmit` prints "Context is at 75%".
4. `KEEL_CONTEXT_WINDOW` overrides it. Example: `KEEL_CONTEXT_WINDOW=1000000` with the 345000 token
   transcript; a `PreToolUse` for `Bash` prints nothing and is allowed.
5. The cache keeps its shape. Example: after behaviour 1's event the session's `.measure` file
   holds three integers whose third is `400000`.
6. The `measure` and `handoff` commands on the library still report the full window (they are
   diagnostics and take no event). Example: `python3 lib/context_watch.py measure <300000 token
   opus-5-5 transcript>` prints `300001 1000000 30 claude-opus-5-5`.
7. Two existing cases change, each with a comment giving the reason, neither deleted. "a 400k session
   in a project written with 200000 is silent" now measures 400001 against 400000, so it asserts
   the stop text instead; "gates.context_window is honoured, so 50 percent of 200k is 10 percent of
   1m" keeps its assertion and its message is reworded to what it now shows. Any other case whose
   result changes is listed in the report with its reason.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 1.1: Build it test first**

First scope the `fire` helper as the global constraints say, and run the file to confirm it is
still 131 passing. Then follow `keel:tdd` for behaviours 1 to 7.
Run: `tests/test-context-watch.sh`
Expected before the implementation: FAIL, behaviours 1 and 2 fail because the window reads 1000000
and the hook is silent. Expected after: PASS. Quote the failing output in your report.

Run the profile's lint command. Run no `tests/run-tests.sh`: the plan header names suite
checkpoints, so the coordinator runs the suite at checkpoints and hands you the last one's record as
your start record. Expected: PASS, or reds this task did not cause, each named and matched against
the start record.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: full

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "fix(context-watch): take the thresholds of the auto-compact window"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch, say
so and leave it unstaged.

### Task 2: Read the auto-compact window from the variable and the settings files

**Story:** S-02
**Files:**
- Modify: `lib/context_watch.py` (`compact_window`; new `parse_window`)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "CLAUDE_CODE_AUTO_COMPACT_WINDOW", "autoCompactWindow". No hit in a live
document; task 6 adds them.

**Interfaces:**
- Consumes: `compact_window(full, transcript=None, cwd=None)` and `DEFAULT_COMPACT_WINDOW`, from task 1.
- Produces: `parse_window(value)` returning a positive int or `None`.
- Produces: `compact_window` sources `"CLAUDE_CODE_AUTO_COMPACT_WINDOW"`,
  `".claude/settings.local.json"`, `".claude/settings.json"` (both under `cwd`, skipped when `cwd` is
  `None`) and the user settings file, tried in that order before task 1's two. The user settings
  file is `settings.json` in `$CLAUDE_CONFIG_DIR` where that variable is set, with the source
  `"CLAUDE_CONFIG_DIR settings"`, and otherwise `settings.json` in the `.claude` directory under
  `HOME`, with the source `"user settings"`, as `lib/harness/claude.sh` locates them. Where the value found is
  capped by the full window, the source stays the one the value came from.

**Depends on:** task 1

**Behaviours:**

1. `parse_window` reads what Claude Code reads. Examples: `"400k"` gives 400000; `"400K"` gives
   400000; `"1M"` and `"1m"` give 1000000; `"250000"` gives 250000; the int `450000` gives 450000;
   `"lots"`, `"0"`, `"-5"`, `""`, `None`, `True` and `"1.5M"` give `None`.
2. The variable is used first. Example: `CLAUDE_CODE_AUTO_COMPACT_WINDOW=600k`, a `claude-opus-5-5`
   session at 500000 tokens (full window 1000000): a `PreToolUse` for `Bash` is allowed (83%,
   where task 1's default reads 125% and denies), and at 515000 tokens it is denied (85%).
3. The settings files are read in order. Example: `autoCompactWindow` 300000 in
   `<cwd>/.claude/settings.local.json`, 500000 in `<cwd>/.claude/settings.json` and 700000 in
   the user settings file under `HOME`: `compact_window(1000000, None, cwd)` gives `(300000,
   ".claude/settings.local.json")`; with the local file removed, `(500000, ".claude/settings.json")`;
   with that removed too, `(700000, "user settings")`; with `CLAUDE_CONFIG_DIR=<dir>` and
   800000 in `<dir>/settings.json`, `(800000, "CLAUDE_CONFIG_DIR settings")`.
4. The variable beats the settings. Example: `CLAUDE_CODE_AUTO_COMPACT_WINDOW=250000` and 500000 in
   `.claude/settings.json` give `(250000, "CLAUDE_CODE_AUTO_COMPACT_WINDOW")`.
5. An unusable value is skipped. Example: `CLAUDE_CODE_AUTO_COMPACT_WINDOW=lots` and `"1M"` in
   `.claude/settings.json` give `(1000000, ".claude/settings.json")` against a full window of
   1000000.
6. A capped value keeps its source. Example: 600000 in `.claude/settings.json` against a full
   window of 200000 gives `(200000, ".claude/settings.json")`. The window half already holds after
   task 1; the source half is what fails first.
7. A malformed settings file is passed over silently. Example: `.claude/settings.json` holding
   `{not json` and nothing else set: `python3 "$LIB" hook` run directly (not through `fire`, whose
   wrapper discards stderr) exits 0 with empty stderr, and `compact_window(1000000, None, cwd)` gives
   `(400000, "default")`.
8. A cached turn reads no settings. Example: a `claude-opus-5-5` session at 350000 tokens with
   500000 in `.claude/settings.json`: a `UserPromptSubmit` prints "Context is at 70%"; the file is
   changed to 900000; a second `UserPromptSubmit` in the same session within 20 seconds still prints
   "Context is at 70%" (uncached it would read 38% and print nothing).

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 2.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 8: write each case from its example, run it, and watch it fail
for the reason named, then write the minimal implementation and watch it pass.
Run: `tests/test-context-watch.sh`
Expected before the implementation: FAIL, `parse_window` is undefined and behaviours 2 to 6 read
the default. Expected after: PASS. Quote the failing output in your report.

Run the profile's lint command. Run no `tests/run-tests.sh` (suite checkpoints). Expected: PASS, or
reds this task did not cause, each named and matched against the start record.

- [x] **Step 2.2: Hand over** Note: rounds: 2; routing: inherit; loop: full

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(context-watch): read the auto-compact window from the variable and settings"`.
Paste the `git status --porcelain` output into your report.

### Task 3: Learn the window from the session's automatic compactions

**Story:** S-03
**Files:**
- Modify: `lib/context_watch.py` (`compact_window`; a reader for compaction records)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "compact_boundary", "preTokens". Hits not listed: `docs/05` "A compaction reads
as 0" (unchanged behaviour); task 6 adds the new source.

**Interfaces:**
- Consumes: `compact_window` with task 2's sources.
- Produces: `compact_window` source `"transcript"`, tried after the settings files and before
  `"default"`. A compaction record is a main-thread line with `"type": "system"`,
  `"subtype": "compact_boundary"` and `"compactMetadata": {"trigger": "auto", "preTokens": <int>}`,
  the shape `_compact_boundary` already recognises.

**Depends on:** task 2

**Behaviours:**

1. An automatic compaction sets the window. Example: a `claude-opus-5[1m]` transcript (full
   window 1000000 from the model string) holding an automatic compaction with `preTokens` 250000,
   then a turn at 180000 tokens; a `UserPromptSubmit` prints "Context is at 72%". On a model string
   with no `1m` marker the full window below 200000 is 200000 until task 4 supplies the event's
   window, which is why this example names the marker.
2. The largest automatic compaction wins (PRD Q3). Example: automatic compactions at 367000 and
   then 232000 give `(367000, "transcript")`.
3. A manual compaction is ignored. Example: only a `"trigger": "manual"` compaction at 120000 gives
   `(400000, "default")`.
4. A sidechain compaction is ignored. Example: an automatic compaction at 150000 with
   `"isSidechain": true` gives `(400000, "default")`.
5. An unusable `preTokens` is ignored. Example: `"preTokens": "big"` or `0` gives `(400000,
   "default")`.
6. The settings beat the transcript. Example: 500000 in `.claude/settings.json` and an automatic
   compaction at 367000 give `(500000, ".claude/settings.json")`.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 3.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 6. Lines are tested for the substring `compact_boundary`
before being parsed as JSON, so a long transcript costs one pass of string checks, and only on a
cache miss (NFR-01).
Run: `tests/test-context-watch.sh`
Expected before the implementation: FAIL, behaviours 1 and 2 read the 400000 default. Expected
after: PASS. Quote the failing output in your report.

Run the profile's lint command. Run no `tests/run-tests.sh` (suite checkpoints). Expected: PASS, or
reds this task did not cause, each named and matched against the start record.

- [x] **Step 3.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; suite: red at tree 8e10d49f65970ab4ee2df07a3fd340f6a124d5fc tests/validate-citations.sh tests/test-harness-claims.sh (docs/prd/context-window-at-init.md cites lines 210 to 213 of lib/context_watch.py, shifted by task 1; repaired by task 3a) and tests/test-mockup-engine.sh (one 60s timeout under suite load; 511 of 511 pass alone, no task touches the engine)

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(context-watch): learn the auto-compact window from automatic compactions"`.
Paste the `git status --porcelain` output into your report.

### Task 3a: Repair the citation task 1 moved

**Task 3a added:** 2026-12-13, from the task-3 checkpoint red, decided by the coordinator.
**Story:** none. This is a repair: task 1 added lines above `window_for`, so a record's line
citation into `lib/context_watch.py` now lands on a blank line and `tests/validate-citations.sh`
fails, which is the checkpoint red.
**Files:**
- Modify: `docs/prd/context-window-at-init.md` (the citation lines 210 to 213 of `lib/context_watch.py`, in the
  paragraph "Why the obvious fix is dangerous")
- Modify: any other file `tests/validate-citations.sh` flags at the start of this task, and only those

**Docs searched:** none: the validator's output is the list.

**Interfaces:** none.

**Depends on:** task 3

**Behaviours:**

1. A flagged citation names its target by a phrase, not a line, so later tasks cannot move it
   again. Example: lines 210 to 213 of `lib/context_watch.py` becomes `lib/context_watch.py#hard-stops the
   session immediately`, a phrase `window_for`'s docstring holds today, and the sentence around it
   is otherwise unchanged.
2. Records the validator does not flag are left alone (global constraints).

**Done when:** `tests/validate-citations.sh` prints `OK`.

- [x] **Step 3a.1: Build it test first**

There is no new test: the validator is the check, and it is red now.
Run: `tests/validate-citations.sh`
Expected before the repair: FAIL, `docs/prd/context-window-at-init.md:53` cites
lines 210 to 213 of `lib/context_watch.py` and line 210 is blank. After: `OK`. Quote both.

Run the profile's lint command. Run no `tests/run-tests.sh` (suite checkpoints).

- [x] **Step 3a.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add docs/prd/context-window-at-init.md
git status --porcelain
```

Stage exactly the files you repaired and stop. **Do not commit.** The coordinator commits after
review, with `git commit -s -m "docs(prd): name a context-watch citation by phrase, not line"`.
Paste the `git status --porcelain` output into your report.

### Task 4: Use the full window the event reports, and remember it

**Story:** S-04
**Files:**
- Modify: `lib/context_watch.py` (`hook`, `_cached_measure`; a per-session `window` state file
  through `_state_path`)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "context_window_size", "model string". Hit not listed: `window_for`'s docstring,
restated in task 6.

**Interfaces:**
- Consumes: `compact_window` with task 3's sources; `_state_path(session, suffix)`.
- Produces: `_cached_measure(path, session_id, configured=None, cwd=None, event_window=None)`. A
  positive int `event_window` is the full window and is written to `_state_path(session, "window")`
  as one integer; with none, a remembered value is read from there; with neither, `window_for` gives
  the full window as today. An event whose window differs from the remembered one is written and
  measured afresh, bypassing the cache, so a cached 200000 window never denies a call that reports
  1000000. PreCompact leaves the `window` file in place: compaction does not change the window.

**Depends on:** task 3a

**Behaviours:**

1. The event's window is used. Example: a `PreToolUse` for `Bash` carrying
   `"context_window": {"context_window_size": 1000000}`, a `claude-opus-5-5` transcript at 150000
   tokens: the cached window is 400000 and the hook prints nothing.
2. A prompt uses the remembered window. Example: after behaviour 1's event in session `s1`, with the
   measurement cache removed, a `UserPromptSubmit` with no `context_window` field at 150000 tokens:
   the cached window is 400000 and nothing is printed (without the memory it reads 200000 and warns
   at 75%).
3. With neither, `window_for` decides. Example: a fresh session's `UserPromptSubmit` at 150000
   tokens on `claude-opus-5-5` prints "Context is at 75%" (full window 200000).
4. An unusable field is ignored. Example: `"context_window_size": "big"`, `0` or `-1`, or
   `"context_window": 5`: the same result as behaviour 3, and no `window` state file is written.
5. A session id naming a path is held to the state directory. Example: session `../x` writes no file
   outside the state directory (the existing `_state_path` rule).

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 4.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5. The suite's `fire` helper sends no `context_window` field;
add an optional argument or a second helper rather than changing what existing cases send.
Run: `tests/test-context-watch.sh`
Expected before the implementation: FAIL, behaviour 1's cached window reads 200000 rather than
400000 (its "prints nothing" half already passes, since a `PreToolUse` below 85% is silent), and
behaviour 2 warns at 75%.
Expected after: PASS. Quote the failing output in your report.

Run the profile's lint command and `tests/validate-citations.sh`, repairing any citation it flags
by a phrase rather than a line and staging that file too. Run no `tests/run-tests.sh` (suite
checkpoints). Expected: PASS, or reds this task did not cause, each named and matched against the
start record.

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: full

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(context-watch): use and remember the full window the event reports"`.
Paste the `git status --porcelain` output into your report.

### Task 5: `keel doctor` names the auto-compact window and its source

**Story:** S-05
**Files:**
- Modify: `lib/context_watch.py` (`main`: a `compact-window` command)
- Modify: `bin/keel` (`doctor`, the context watchdog block after "context watchdog available")
- Test: `tests/test-keel-3.sh` (beside the existing doctor window case)

**Docs searched:** "context watchdog available", "doctor". Hits not listed: the doctor's existing
window lines (kept; they report the full window, which is still true).

**Interfaces:**
- Consumes: `compact_window(full, transcript=None, cwd=None)`.
- Produces: `python3 lib/context_watch.py compact-window <project>` prints `<window> <source>` for a
  full window of `LONG_WINDOW` and no transcript, and exits 0. Example: `400000 default`. `main`
  handles it before it calls `_measure_parts`, which would otherwise read the project directory as
  a transcript.

**Depends on:** task 4

**Behaviours:**

1. The default. Example: no variable and no `autoCompactWindow` in any settings file; `keel doctor`
   prints a line containing "auto-compact window 400000" and "Claude Code's default", and saying a
   session's own automatic compaction can lower it.
2. A settings file. Example: `autoCompactWindow` 300000 in `.claude/settings.json`; the line
   contains "300000" and ".claude/settings.json".
3. The variable. Example: `CLAUDE_CODE_AUTO_COMPACT_WINDOW=600k` in the shell; the line contains
   "600000" and "CLAUDE_CODE_AUTO_COMPACT_WINDOW".
4. No auto-compact line when the watchdog is off. Example: with `gates.context_watch` false the
   doctor prints no auto-compact line (it already reports the watchdog disabled).
5. `KEEL_CONTEXT_WINDOW` is named where it overrides. Example: with `KEEL_CONTEXT_WINDOW=500000` in
   the shell, the auto-compact line also says `KEEL_CONTEXT_WINDOW` overrides it in this shell.
6. The existing window lines, including their warning branches, are unchanged: they report the full
   window, which is still what `gates.context_window` sets. Example: the existing assertion in
   `tests/test-keel-3.sh` on the doctor window line passes untouched.
7. The doctor stays within its python3 budget. Example: the existing cap of 10 starts in
   `tests/test-keel.sh` and `tests/test-keel-5.sh` passes (one start is added, 8 to 9).

**Done when:** `tests/test-keel-3.sh`, `tests/test-keel.sh` and `tests/test-keel-5.sh` pass.

- [x] **Step 5.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 7. Each case runs `keel doctor` under `env -u
CLAUDE_CODE_AUTO_COMPACT_WINDOW -u KEEL_CONTEXT_WINDOW -u CLAUDE_CONFIG_DIR HOME=<dir under the
test's work directory>`, adding back only the variable it tests.
Run: `tests/test-keel-3.sh`, then `tests/test-keel.sh` and `tests/test-keel-5.sh` for behaviour 7
Expected before the implementation: FAIL, no doctor line names an auto-compact window. Expected
after: PASS. Quote the failing output in your report.

Run the profile's lint command and `tests/validate-citations.sh`, repairing any citation it flags
by a phrase rather than a line and staging that file too. Run no `tests/run-tests.sh` (suite
checkpoints). Expected: PASS, or reds this task did not cause, each named and matched against the
start record.

- [x] **Step 5.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; review should fix: about 130 existing doctor runs in tests/test-keel*.sh now read the real user settings through compact-window (NFR-04), no assertion depends on it; recorded for the person, not fixed

```bash
git add lib/context_watch.py bin/keel tests/test-keel-3.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(doctor): name the auto-compact window context-watch measures against"`.
Paste the `git status --porcelain` output into your report.

### Task 6: The documents say which window the thresholds are taken of

**Story:** S-06
**Files:**
- Modify: `lib/context_watch.py` (`window_for`'s docstring: it describes the full window, and the
  thresholds are now taken of the smaller of that and the auto-compact window; the module header's
  sentence that all I/O is confined to the transcript and the handoff, which now also reads Claude
  Code's settings files and writes a `.window` state file)
- Modify: `bin/keel` (the `keel init` comment beside the written `context_window` and the doctor
  comment opening "The window cannot be read from a session": since task 4 the full window is read
  from tool events where Claude Code sends it)
- Modify: `templates/profile.schema.json` (`gates.context_window`, `context_warn_pct` and
  `context_stop_pct` descriptions)
- Modify: `docs/profile-keys.md` (regenerated: `tests/generate-profile-keys.sh > docs/profile-keys.md`)
- Modify: `docs/05-token-and-memory-design.md` (the context-watch section: the event table, the
  "Escape hatches" paragraph, and the paragraph naming the `.stop` and `.measure` state files, which
  gains `.window`)
- Modify: `docs/prompting.md` and `templates/prompting-cheatsheet.md` (the "If it fires far too
  early" bullet, in both)
- Modify: `CHANGELOG.md` (one line under `## Unreleased`)

**Docs searched:** "context_window", "KEEL_CONTEXT_WINDOW", "of the window", "auto-compact",
"fires far too early", "cannot be read", "state files", "confined to", "CLAUDE_CONFIG_DIR". Hits not
listed: the doctor's existing window messages (unchanged by task 5, behaviour 6: they report the full
window); `docs/harness-support.md` (a record).

**Interfaces:** none.

**Depends on:** task 5

**Behaviours:**

1. The thresholds are described as taken of the smaller of the full window and the auto-compact
   window, with the auto-compact window's sources in order. Example: the `context_warn_pct`
   description reads "Percentage of the measurement window (the smaller of the full context window
   and Claude Code's auto-compact window) at which the watchdog starts warning. Default 70."
2. `gates.context_window` is described as a floor on the full window where that window is inferred
   from the model string and observation, not where a tool event reports it (the event's value is a
   fact, decided by the coordinator on the task-4 review's recommendation, 2026-12-13), and not on
   what the thresholds are taken of. Example: its description names `CLAUDE_CODE_AUTO_COMPACT_WINDOW` and
   `autoCompactWindow` as what moves the thresholds.
3. The prompting bullet sends an early warning to the right setting. Example: "If it fires far too
   early, check the auto-compact window `keel doctor` reports; set `KEEL_CONTEXT_WINDOW` to the real
   size rather than turning the watchdog off." in both files.
4. `docs/profile-keys.md` is the generator's output. Example: `tests/validate-skills.sh` passes,
   whose drift check compares it with `tests/generate-profile-keys.sh`.
5. One `CHANGELOG.md` line under `## Unreleased` names the change and the measured cause: 21 of 22
   automatic compactions since 2026-12-03 came with no warning.
6. `window_for`'s docstring names no file or network call, since a test scans its source, docstring
   included, for strings such as `open(` and `json.load`. Example: "window_for reads nothing from
   the filesystem or the network" still passes in `tests/test-context-watch.sh`.

**Done when:** `tests/validate-skills.sh`, `tests/validate-citations.sh` and `tests/test-context-watch.sh` pass.

- [x] **Step 6.1: Build it test first**

There is no new behaviour to test first here: the checks are the generated-file test and the
citation validator. Edit the schema descriptions, regenerate `docs/profile-keys.md`, then edit the
rest.
Run: `tests/validate-skills.sh` after editing the schema and before regenerating
Expected: FAIL, `docs/profile-keys.md` differs from the generator. After regenerating: PASS.
Run: `tests/validate-citations.sh` and `tests/test-context-watch.sh`. Expected: OK and PASS.

Run the profile's lint command. Run no `tests/run-tests.sh` (the coordinator runs the plan-end
checkpoint after this task). Expected: PASS.

- [x] **Step 6.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; suite: red at tree c1b765c6c76972c15314978ea060c878353ff9e6, tests/test-keel-4.sh "bin/keel names no harness outside lib/harness/ and its comments" on task 5's `.claude/*)` doctor case arm; repaired by task 6a

```bash
git add lib/context_watch.py bin/keel templates/profile.schema.json docs/profile-keys.md \
        docs/05-token-and-memory-design.md docs/prompting.md templates/prompting-cheatsheet.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "docs(context-watch): the thresholds are taken of the auto-compact window"`.
Paste the `git status --porcelain` output into your report.

### Task 6a: Name no harness path in the doctor's case arm

**Task 6a added:** 2026-12-14, from the task-6 suite checkpoint (red at tree c1b765c), decided by
the coordinator.
**Story:** S-05
**Files:**
- Modify: `bin/keel` (the doctor's auto-compact source `case`, arm `.claude/*)`)

**Docs searched:** none: the doctor's output does not change.

**Interfaces:** none.

**Depends on:** task 6

**Behaviours:**

1. `bin/keel` names no harness outside comments. Example: `tests/test-keel-4.sh` passes "bin/keel
   names no harness outside lib/harness/ and its comments", which fails today on
   `.claude/*) acwsrc="from autoCompactWindow in $acwsrc" ;;`. Match the two project settings
   sources by their file names instead (`*settings.local.json|*settings.json)`), ahead of the
   "user settings" and "CLAUDE_CONFIG_DIR settings" arms, which those patterns do not match.
2. The doctor line is unchanged. Example: task 5's cases in `tests/test-keel-3.sh` still pass,
   including the line naming ".claude/settings.json" for `autoCompactWindow` 300000.
3. `bin/keel` keeps its line count, since records cite it by line.

**Done when:** `tests/test-keel-4.sh` and `tests/test-keel-3.sh` pass.

- [x] **Step 6a.1: Repair it**

Run `tests/test-keel-4.sh` and quote the failing case; change the arm; run both Done-when files,
the profile's lint command and `tests/validate-citations.sh`. Run no `tests/run-tests.sh`.
Expected: FAIL before, PASS after.

- [x] **Step 6a.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add bin/keel
git status --porcelain
```

Stage exactly that path and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "fix(doctor): name no harness path in the auto-compact source case"`.
Paste the `git status --porcelain` output into your report.

### Task 7: The review follow-ups from tasks 2 to 4

**Task 7 added:** 2026-12-13, from the should-fix findings of the task 2, 3 and 4 reviews, decided by
the coordinator.
**Story:** S-02, S-03, S-04 (each finding is a guard those stories' code has and no test pins).
**Files:**
- Modify: `lib/context_watch.py` (`compact_window`'s docstring only, unless a behaviour below fails)
- Test: `tests/test-context-watch.sh`
- Test: `tests/test-keel-3.sh` (behaviour 8, beside task 5's doctor cases)

**Docs searched:** none: no behaviour changes, so no live document is made wrong.

**Interfaces:** none new.

**Depends on:** task 6a

**Behaviours:**

1. `parse_window` refuses a non-positive int. Example: the ints `-5` and `0` give `None`.
2. `compact_window` with `cwd` `None` reads no project settings. Example: run from a directory whose
   `.claude/settings.json` holds `autoCompactWindow` 300000, `compact_window(1000000, None, None)`
   gives `(400000, "default")`.
3. A compaction above the full window is capped and keeps its source. Example: an automatic
   compaction at 367000 against a full window of 200000 gives `(200000, "transcript")`.
4. A second event reporting the same window is served from the cache. Example: a `PreToolUse` for
   `Bash` reporting 1000000 at 350000 tokens with 500000 in `.claude/settings.json` caches a window of
   500000; the file is changed to 900000; a second such event in the same session within 20 seconds
   still caches 500000.
5. An unreadable window state file is passed over silently. Example: the session's `window` file
   holding the bytes `\xff\xfe`: the hook run directly exits 0 with empty stderr and uses the event's
   or inferred window.
6. A reported full window above 1,000,000 is capped, as `window_for` caps every source. Example:
   `CLAUDE_CODE_AUTO_COMPACT_WINDOW=1500000` and an event reporting 2000000: the cached window is
   1000000.
7. `compact_window`'s docstring keeps the file's indentation and wraps at 100 columns, as
   `docs/standards.md` requires, and the file keeps its line count, since records cite
   `lib/context_watch.py` by line (task 6 kept it line-neutral for the same reason). Example: no
   line of that docstring is longer than 100 characters or starts at column 0, and
   `tests/validate-citations.sh` prints OK.
9. The module header's I/O sentence is complete (task 6 review, should fix): it also names the
   handoff read and that the `.measure`, `.stop` and `.window` state files are both read and
   written, still within the header's present line count. Example: the sentence names "handoff"
   twice, as read and as written.
8. `keel doctor` names the two user-level sources. Example: with `autoCompactWindow` 700000 in the
   user settings file under a scoped `HOME`, the doctor line contains "700000" and names the user
   settings file; with `CLAUDE_CONFIG_DIR=<dir>` set on that command alone and 800000 in
   `<dir>/settings.json`, it contains "800000" and "CLAUDE_CONFIG_DIR".

**Done when:** `tests/test-context-watch.sh` and `tests/test-keel-3.sh` pass.

- [x] **Step 7.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 6 and 8: each guard already exists, so each case is expected to pass
on arrival; prove each can fail by breaking its guard once, watching the case go red, and restoring
the file, and quote those runs. Then rewrap the docstring for behaviour 7 and complete the header sentence for behaviour 9.
Run: `tests/test-context-watch.sh`
Expected: PASS on arrival for behaviours 1 to 6, and FAIL under each guard's mutation. Expected
after: PASS.

Run the profile's lint command and `tests/validate-citations.sh`, repairing any citation it flags
by a phrase rather than a line and staging that file too. Run no `tests/run-tests.sh` (suite
checkpoints). Expected: PASS.

- [x] **Step 7.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; suite: pass at tree 725ddbea3ce71238de4c81362b96f542508fd469

```bash
git add lib/context_watch.py tests/test-context-watch.sh tests/test-keel-3.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "test(context-watch): pin the guards the reviews found untested"`.
Paste the `git status --porcelain` output into your report.

### Task 8: No input stops or hangs a reader

**Task 8 added:** 2026-12-14, from the PR #24 follow-up list (review-code and security-audit), decided
by Bernard ("fix all the follow-ups").
**Story:** S-02, S-03
**Files:**
- Modify: `lib/context_watch.py` (`_entries`, `_tail_entries`, `_settings_window`)
- Modify: `lib/harness/claude.sh` (the settings loop in `settings_report_load`)
- Test: `tests/test-context-watch.sh`, and `tests/test-keel-4.sh` beside its existing
  `settings_report_load` cases

**Docs searched:** "malformed", "regular file", "fails silently". Hit not listed: docs/05's "fails
silently" sentences, still true.

**Interfaces:**
- Produces: `_read_settings(path)` in `lib/context_watch.py`, the parsed top-level object of a
  settings file or `None`; it opens only a regular file (`os.stat` then `stat.S_ISREG`, the opened
  descriptor re-checked with `os.fstat`) and reads at most `SETTINGS_MAX_BYTES = 1_048_576` bytes,
  returning `None` for a larger file.

**Depends on:** task 7

**Behaviours:**

1. A transcript line that is valid JSON but not an object is skipped. Example: a transcript whose
   lines are `[1,2]`, `7`, `"x"`, then an assistant turn at 150000 tokens: the hook exits 0 with
   empty stderr and measures 150000 (today it raises AttributeError in `_compact_boundary`).
2. A settings file that is not a regular file is passed over. Example: `.claude/settings.json` as a
   symlink to `/dev/zero`, and separately as a FIFO nothing writes to: `compact_window(1000000,
   None, cwd)` returns `(400000, "default")` within 2 seconds, and the hook exits 0.
3. A symlink to a regular settings file is still read. Example: `.claude/settings.json` linking to a
   file holding `{"autoCompactWindow": 300000}` gives `(300000, ".claude/settings.json")`.
4. A settings file over 1 MiB is passed over. Example: a valid JSON object padded past 1,048,576
   bytes whose `autoCompactWindow` is 300000 gives `(400000, "default")`.
5. `keel doctor`'s settings reader in `lib/harness/claude.sh` applies the same two rules. Example: a
   project `.claude/settings.json` that is a FIFO: `keel doctor` finishes and reports the plugins it
   reads from the other files, rather than hanging.

**Done when:** `tests/test-context-watch.sh` and `tests/test-keel-4.sh` pass.

- [x] **Step 8.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5; behaviour 1 is a bug, so its failing case comes first and
must fail with the AttributeError. Run the Done-when files before and after; quote the failing
output. Run the profile's lint command, `tests/validate-citations.sh` (repair any flagged citation
by a phrase, records included, and stage that file too) and `tests/supply-chain-scan.sh`. Run no
`tests/run-tests.sh`.

- [x] **Step 8.2: Hand over** Note: rounds: 1; routing: inherit; loop: full

```bash
git add lib/context_watch.py lib/harness/claude.sh tests/test-context-watch.sh tests/test-keel-4.sh
git status --porcelain
```

Stage exactly those paths, plus any file a citation repair touched, and stop. **Do not commit.**
The coordinator commits after review, with
`git commit -s -m "fix(context-watch): no transcript line or settings file stops or hangs a reader"`.

### Task 9: The compaction scan reads only what it has not read

**Task 9 added:** 2026-12-14, from the PR #24 follow-up list (security-audit lead), decided by
Bernard.
**Story:** S-03
**Files:**
- Modify: `lib/context_watch.py` (`_compaction_window`, its caller in `compact_window`, a per-session
  `compact` state file through `_state_path`; PreCompact leaves it in place)
- Modify: `docs/05-token-and-memory-design.md` (the paragraph naming the state files)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "state files", "whole file". Hit not listed: `_measure_parts`'s docstring, which
is about the usage scan, not this one.

**Interfaces:**
- Produces: a state file `_state_path(session, "compact")` holding one line, `<inode> <offset>
  <largest>`: the transcript's inode, the byte offset scanned to (the end of the last complete line),
  and the largest automatic compaction found so far, or 0. `_compaction_window(path, session=None)`
  reads from that offset when the inode matches and the file is at least that long, otherwise from
  0, and writes the new line. With no session, it scans the whole file as today.

**Depends on:** task 8

**Behaviours:**

1. A second scan reads only the new lines. Example: a transcript with an automatic compaction at
   367000 is scanned in session `s9-$$`; a line with an automatic compaction at 300000 is appended
   and the scan runs again: the result is 367000, and the state file's offset equals the file's size.
2. A larger compaction appended later wins. Example: as behaviour 1, but the appended compaction is
   390000: the result is 390000.
3. A replaced or shortened transcript is scanned from the start. Example: the transcript is rewritten
   shorter, holding one compaction at 250000: the result is 250000.
4. A torn last line is read again once complete. Example: the transcript ends mid-line; the offset
   stops before that line, and after the line is completed with a compaction at 380000 the next scan
   returns 380000.
5. A malformed state file is ignored silently. Example: `compact` holding `x y z`, or a directory:
   the scan runs from 0, the hook exits 0 with empty stderr.
6. Docs: docs/05's state-file paragraph names `.compact` beside `.stop`, `.measure` and `.window`.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 9.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5, then edit docs/05 for behaviour 6. Expected before: FAIL,
no `compact` state file is written. Run the profile's lint command and `tests/validate-citations.sh`
(repair any flagged citation by a phrase, records included). Run no `tests/run-tests.sh`.

- [x] **Step 9.2: Hand over** Note: rounds: 1; routing: inherit; loop: full

```bash
git add lib/context_watch.py docs/05-token-and-memory-design.md tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with
`git commit -s -m "perf(context-watch): scan a transcript's compactions from where the last scan stopped"`.

### Task 10: One reading of the measurement window everywhere

**Task 10 added:** 2026-12-14, from the PR #24 follow-up list (task and review-code findings),
decided by Bernard.
**Story:** S-01, S-05, S-06
**Files:**
- Modify: `lib/context_watch.py` (an `_env_window()` helper used by both readers of
  `KEEL_CONTEXT_WINDOW`; `main`'s `measure` and `handoff` commands; the docstrings of
  `_compaction_window`, `_settings_window` and `parse_window`; the redundant `pre > 0` in
  `_compaction_window`)
- Modify: `bin/keel` (doctor: the auto-compact line and the `KEEL_CONTEXT_WINDOW` positivity test)
- Test: `tests/test-context-watch.sh`, `tests/test-keel-3.sh`

**Docs searched:** "measure", "handoff", "for a 1M session". Hits not listed: docs/05's description
of the handoff, which names no window.

**Interfaces:**
- Produces: `_env_window()`, `KEEL_CONTEXT_WINDOW` as a positive int or `None`.
- Changes: `python3 lib/context_watch.py measure <transcript> [project]` prints `<tokens> <window>
  <pct> <model>` with `window` the measurement window (`compact_window` of the full window, with the
  transcript and the project as cwd), and `handoff` renders against the same window.

**Depends on:** task 9

**Behaviours:**

1. `measure` reports against the measurement window. Example: a `claude-opus-5-5` transcript at
   300000 tokens with no compactions and no settings prints `300000 400000 75 claude-opus-5-5`.
2. `KEEL_CONTEXT_WINDOW` still overrides it there. Example: the same with `KEEL_CONTEXT_WINDOW=500000`
   prints `300000 500000 60 claude-opus-5-5`.
3. The doctor treats `KEEL_CONTEXT_WINDOW=0` as unset, as the watchdog does. Example: with it set to
   `0`, no doctor line says it overrides anything.
4. The doctor's auto-compact line says it is for a 1M session. Example: the default line contains
   "for a 1M session".
5. The docstrings state the reasons truly. Example: `_compaction_window`'s says automatic compaction
   fires at or below the window, so the largest seen is the closest lower bound; `parse_window`'s
   says `isascii()` keeps out non-ASCII digits `int` would accept, such as "١٢"; no docstring line
   is over 100 columns. A case asserts `parse_window("١٢")` is `None`.

**Done when:** `tests/test-context-watch.sh` and `tests/test-keel-3.sh` pass.

- [x] **Step 10.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 4 (expected before: FAIL, `measure` prints a 1000000 or
200000 window; the doctor names a 0 override; no "for a 1M session"), then the docstrings. Run the
profile's lint command and `tests/validate-citations.sh` (repair any flagged citation by a phrase,
records included). Run no `tests/run-tests.sh`.

- [x] **Step 10.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; suite: red at tree f90c871441c2a3a69e4fb5015e6b4d1084540cfb, tests/validate-skills.sh and tests/test-harness-claims.sh: the schema's x-keel-read-by for plugins.recommended and plugins.excluded cites lib/harness/claude.sh:82 and :83, which task 8 moved; repaired by task 10a

```bash
git add lib/context_watch.py bin/keel tests/test-context-watch.sh tests/test-keel-3.sh
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with
`git commit -s -m "fix(context-watch): measure and doctor read the measurement window as the hook does"`.

### Task 10a: Name the plugin keys' readers by phrase

**Task 10a added:** 2026-12-14, from the task-10 suite checkpoint (red at tree f90c871), decided by
the coordinator.
**Story:** S-06
**Files:**
- Modify: `templates/profile.schema.json` (`x-keel-read-by` of `plugins.recommended` and
  `plugins.excluded`)
- Modify: `docs/profile-keys.md` (regenerated: `tests/generate-profile-keys.sh > docs/profile-keys.md`)

**Docs searched:** "claude.sh:8". Hit not listed: none.

**Interfaces:** none.

**Depends on:** task 10

**Behaviours:**

1. Each key names its reader by a phrase that stays true when lines move. Example:
   `plugins.recommended` reads `code:lib/harness/claude.sh#rec = _names(plugs.get("recommended"))`
   and `plugins.excluded` reads `code:lib/harness/claude.sh#exc = set(_names(plugs.get("excluded"))`,
   and `tests/validate-skills.sh` no longer reports an `x-keel-read-by` problem.
2. `docs/profile-keys.md` is the generator's output.

**Done when:** `tests/validate-skills.sh` and `tests/test-harness-claims.sh` pass.

- [x] **Step 10a.1: Repair it**

Run `tests/validate-skills.sh` and quote the failing line; change the two values (check the phrase
form the validator accepts: `#<phrase>` per its own message); regenerate `docs/profile-keys.md`; run
both Done-when files and `tests/validate-citations.sh`. Run no `tests/run-tests.sh`.

- [x] **Step 10a.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add templates/profile.schema.json docs/profile-keys.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "docs(schema): name the plugin keys' reader by phrase, not line"`.

### Task 11: The cached shortcut sees a changed window

**Task 11 added:** 2026-12-14, from the PR #24 follow-up list (task-4 review), decided by Bernard.
**Story:** S-04
**Files:**
- Modify: `hooks/context-watch` (the cached shortcut)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "cached shortcut", "fast path". Hit not listed: docs/05's state-directory
paragraph, still true.

**Interfaces:** none new. The shortcut reads the event's `context_window_size` digits with a shell
pattern, never `python3`, and the session's `window` state file as one integer.

**Depends on:** task 10a

**Behaviours:**

1. A reported window that differs from the remembered one skips the shortcut. Example: a session
   whose `window` file holds 1000000 and whose fresh cache line reads 180000 tokens of a 400000
   window; the next `PreToolUse` for `Bash`, within 20 seconds, reports
   `"context_window_size": 200000` on a transcript at 180000 tokens: python runs and the call is
   denied with "PAUSE" (90% of 200000), where today the shortcut allows it.
2. A reported window equal to the remembered one keeps the shortcut. Example: the same with
   `1000000` reported: allowed without starting python (the test's python3 stub on `PATH` is not
   called).
3. An event with no window, or one the pattern cannot read, keeps today's behaviour. Example: no
   `context_window` field: the shortcut answers as before.

**Done when:** `tests/test-context-watch.sh` passes.

- [~] **Step 11.1: Build it test first** Not applicable: the task's own change was not needed, but its premise was wrong (review-code round 1, 2026-12-14: the shortcut matched an allowed tool's name anywhere after tool_name, so a Grep whose input held "Read" skipped the stop; fixed by the review-code fix pass, which matches the tool name exactly). Original reason: the cached shortcut in hooks/context-watch runs only for PreToolUse on the ALWAYS_ALLOWED tools (Write, Edit, NotebookEdit, Read, TodoWrite, TaskUpdate, TaskCreate), which python also allows before any measurement, so a stale cached window changes no decision; Bash and UserPromptSubmit always reach python, which already re-measures on a changed window (task 4). The follow-up was a false finding; found by the task 11 implementer at HEAD efd48dd and confirmed by the coordinator, 2026-12-14

Follow `keel:tdd` for behaviours 1 to 3; expected before: FAIL, behaviour 1 is allowed. Bash 3.2
parsing; no new process on the shortcut beyond what it starts today. Run the profile's lint command.
Run no `tests/run-tests.sh`.

- [~] **Step 11.2: Hand over** Not applicable: the task's own change was not needed, but its premise was wrong (review-code round 1, 2026-12-14: the shortcut matched an allowed tool's name anywhere after tool_name, so a Grep whose input held "Read" skipped the stop; fixed by the review-code fix pass, which matches the tool name exactly). Original reason: the cached shortcut in hooks/context-watch runs only for PreToolUse on the ALWAYS_ALLOWED tools (Write, Edit, NotebookEdit, Read, TodoWrite, TaskUpdate, TaskCreate), which python also allows before any measurement, so a stale cached window changes no decision; Bash and UserPromptSubmit always reach python, which already re-measures on a changed window (task 4). The follow-up was a false finding; found by the task 11 implementer at HEAD efd48dd and confirmed by the coordinator, 2026-12-14

```bash
git add hooks/context-watch tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "fix(context-watch): the cached shortcut steps aside when the window changes"`.

### Task 12: The suite reads no real settings and writes no live state

**Task 12 added:** 2026-12-14, from the PR #24 follow-up list and the task 1 to 7 reviews, decided
by Bernard.
**Story:** S-01 to S-05 (NFR-04)
**Files:**
- Modify: `tests/keel-test-lib.sh` (scope the doctor's user-level sources for every file that
  sources it)
- Modify: `tests/test-context-watch.sh` (`fire` and `fire_cw`; comments)
- Modify: `tests/test-keel-3.sh` (the "built from parts" comment)
- Modify: `tests/test-keel-4.sh` (behaviours 6 and 7, beside task 8's doctor case)
- Modify: `tests/test-keel-fleet.sh` (scoped as the library is: its `keel doctor --json --fast` reaches
  `compact-window`, and it does not source `tests/keel-test-lib.sh`)

**Docs searched:** "NFR-04", "real user". Hit not listed: the PRD's NFR-04, which this makes true.

**Interfaces:** none.

**Depends on:** task 11

**Behaviours:**

1. No `keel doctor` run in the suite reaches FR-04's user-level sources (the real user settings file
   or the real variable), which is NFR-04's scope. The plugin reader in `lib/harness/claude.sh`
   reads the user settings directory whatever `CLAUDE_CONFIG_DIR` says; that predates this branch
   and is a follow-up (coordinator, on the task-12 spec review, 2026-12-14). Example:
   with `CLAUDE_CODE_AUTO_COMPACT_WINDOW=123k` exported and a user settings file under a temporary
   `CLAUDE_CONFIG_DIR` holding `autoCompactWindow` 456000 in the shell that starts
   `tests/test-keel-3.sh`, no doctor output in that run contains 123000 or 456000 outside the cases
   that set them. The scoping must not change any other doctor assertion: every `tests/test-keel*.sh`
   file passes unchanged.
2. `fire` writes no state outside the test's work directory. Example: `fire` runs with `TMPDIR`
   under `$work`, as `fire_cw` does; after the file runs, no `keel-context-watch-*` entry under the
   real `TMPDIR` has a session id the suite made.
3. `fire`, `fire_cw`, `cs_event` and task 10's `lib` helper unset `KEEL_CONTEXT_WINDOW` unless a
   case sets it. Example: running
   `tests/test-context-watch.sh` with `KEEL_CONTEXT_WINDOW=999999` exported still passes.
4. Comments state what is true: task 7's same-window cache case says it relies on two runs inside
   the 20 second cache; the `test-keel-3.sh` comment says the path sits under the scoped home.
5. Two cases the task 2 and 3 reviews named: `parse_window(" 400k ")` is 400000 (the strip), and a
   settings file nested 100000 deep is passed over silently (the RecursionError).
6. The regular-file rule is pinned in both readers (task 8 review, mutants M6 and M8 survived). Example:
   a project `.claude/settings.json` that is a FIFO a background writer fills with
   `{"autoCompactWindow": 300000}` gives `(400000, "default")` from `compact_window`, and `keel
   doctor` reports no plugins enabled from it; both bounded by a time limit, the writer released.
7. Doctor's 1 MiB rule is pinned (mutant M10 survived). Example: a project `.claude/settings.json`
   over 1,048,576 bytes enabling a plugin: `keel doctor` does not count that plugin as enabled.
8. Task 9's two untested guards are pinned (task 9 review, mutants survived). Example: a `compact`
   state file `<inode> <size> -5` for the scanned transcript is ignored and the scan returns the
   transcript's real largest; `_compaction_window(path)` with no session writes no `nosession.compact`
   and returns the same result twice.

**Done when:** `tests/test-context-watch.sh`, `tests/test-keel.sh`, `tests/test-keel-2.sh`,
`tests/test-keel-3.sh`, `tests/test-keel-4.sh`, `tests/test-keel-5.sh` and
`tests/test-keel-fleet.sh` pass, and behaviour 1's and 3's runs pass as described.

- [x] **Step 12.1: Build it**

Behaviours 1 to 3 change the harness of the tests, not a product behaviour: show each problem first
(behaviour 1: the doctor line in a run with the sentinel exported names 123000; behaviour 3: the run
with `KEEL_CONTEXT_WINDOW=999999` exported fails), then fix it and show the same runs pass. Run the
profile's lint command and `tests/supply-chain-scan.sh`. Run no `tests/run-tests.sh`.

- [x] **Step 12.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; suite: red at tree 1327d07e2f63766fe02e627af0c2bb7a5ac5f46a, tests/validate-citations.sh and tests/test-harness-claims.sh on docs/stories/context-window-at-init.md citing lines 80 to 83 of tests/test-context-watch.sh, moved by task 12 (repaired by task 12a); tests/test-mockup-engine.sh two cases timed out under suite load, the start record's red, rerun alone

```bash
git add tests/keel-test-lib.sh tests/test-context-watch.sh tests/test-keel-3.sh tests/test-keel-4.sh \
        tests/test-keel-fleet.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "test: no doctor run reads the real user settings, no case writes live state"`.

### Task 12a: Name a moved test citation by phrase

**Task 12a added:** 2026-12-14, from the plan-end suite (red at tree 1327d07), decided by the
coordinator.
**Story:** S-06
**Files:**
- Modify: `docs/stories/context-window-at-init.md` (the citation of lines 80 to 83 of `tests/test-context-watch.sh`)

**Docs searched:** none.

**Interfaces:** none.

**Depends on:** task 12

**Behaviours:**

1. The citation names, by a phrase present in `tests/test-context-watch.sh`, the case it named when
   it was written. Example: `git log --format=%h -1 -- docs/stories/context-window-at-init.md` gives
   the commit that last wrote the record; lines 80 to 83 of the test file at that commit are the
   case; the phrase is taken from that case as it reads now, and `tests/validate-citations.sh`
   prints OK.

**Done when:** `tests/validate-citations.sh` and `tests/test-harness-claims.sh` pass.

- [x] **Step 12a.1: Repair it**

Quote the failing line, find the case the citation meant (as behaviour 1 says), replace the line
number with a phrase, and run both Done-when files. Run no `tests/run-tests.sh`.

- [x] **Step 12a.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: pass at tree 9311a9500a6a18f8fc22a1f5e40a1c4befd83da0

```bash
git add docs/stories/context-window-at-init.md
git status --porcelain
```

Stage exactly that path and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "docs(stories): name a moved context-watch test citation by phrase"`.

### Task 13: Read each source as Claude Code reads it

**Task 13 added:** 2026-12-14, from the probes in the PRD's section 14, decided by Bernard ("Fix in
PR #24").
**Story:** S-07
**Files:**
- Modify: `lib/context_watch.py` (a reader for a settings value, used by `_settings_window`; the
  variable's minimum in `compact_window`; the docstrings of `parse_window` and `compact_window`,
  which say the settings accept the variable's forms)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "k and M", "suffix", "autoCompactWindow". Hits not listed: records.

**Interfaces:**
- Produces: `parse_setting(value)`, a settings file's `autoCompactWindow` value as an int, or
  `None` where Claude Code ignores it.

**Depends on:** task 12a

**Behaviours:**

1. A settings value is read only as a JSON number with no fractional part, 100000 or more.
   Examples: `parse_setting(300000)` is 300000; `parse_setting(300000.0)` is 300000;
   `parse_setting(300000.7)`, `parse_setting(99999)`, `parse_setting("300k")`,
   `parse_setting("300000")`, `parse_setting("auto")`, `parse_setting(True)` and
   `parse_setting(None)` are `None`; `parse_setting(100000)` is 100000.
2. A skipped settings value falls through to the next source. Example: `autoCompactWindow` 300000.7
   in `.claude/settings.local.json` and 500000 in `.claude/settings.json` give an auto-compact
   window of 500000 for a 1M session.
3. `"300k"` alone in `.claude/settings.local.json` gives the 400000 default for a 1M session.
4. The variable keeps its forms and is raised to 100000. Examples: `CLAUDE_CODE_AUTO_COMPACT_WINDOW=50k`
   and `=50000` give 100000; `=600k` gives 600000; `=2M` gives the full window, 1000000.
5. An existing assertion that wrote a string into a settings file (S-02's "1M" in
   `.claude/settings.json`) is changed to a number, with a comment that Claude Code ignores strings
   there (NFR-05); none is deleted.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 13.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5 (expected before: FAIL, `parse_setting` is not defined;
"300k" gives 300000; `50k` gives 50000). Run the profile's lint command and
`tests/validate-citations.sh` (repair any flagged citation by a phrase, records included). Run no
`tests/run-tests.sh`.

- [x] **Step 13.2: Hand over** Note: rounds: 1; routing: inherit; loop: full

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with
`git commit -s -m "fix(context-watch): read each auto-compact source as Claude Code reads it"`.

### Task 14: Read the window saved per model

**Task 14 added:** 2026-12-14, from the probes in the PRD's section 14, decided by Bernard ("Fix in
PR #24").
**Story:** S-08
**Files:**
- Modify: `lib/context_watch.py` (`compact_window` and `_settings_window` take the session's model;
  `_cached_measure` and `main`'s `measure` and `handoff` pass the model `_measure_parts` gives; the
  `compact-window` command lists per-model values)
- Modify: `bin/keel` (doctor reads the first line of `compact-window` as today, and names each
  per-model line)
- Test: `tests/test-context-watch.sh`, `tests/test-keel-3.sh`

**Docs searched:** "modelSettings", "per model", "/autocompact". Hits not listed: records.

**Interfaces:**
- Changes: `compact_window(full, transcript=None, cwd=None, session=None, model=None)`. A per-model
  hit keeps the file's source label, so doctor's case arms are unchanged.
- Changes: `python3 lib/context_watch.py compact-window <project>` prints its first line as before,
  then one line per per-model value it can read in the three settings files, in file order:
  `model <key> <value> <source>`, with `<key>` as written in the file and `<value>` read as
  `parse_setting` reads it; a key whose value it skips is not listed.

**Depends on:** task 13

**Behaviours:**

1. A per-model value applies where its key names the session's model: equal to the model id
   ignoring case and a trailing `[1m]`, or one of `opus`, `sonnet`, `haiku`, `fable` where the
   lowercased model id starts with `claude-<alias>-`. Examples, for model `claude-opus-5-5`: keys
   `claude-opus-5-5`, `Claude-Opus-5-5`, `claude-opus-5-5[1m]` and `opus` apply; `sonnet` and
   `claude-opus-5` do not.
2. Within one file the per-model value comes before the top-level one, and files keep their order.
   Examples, for `claude-opus-5-5` on a 1M session: per-model 280000 and top-level 300000 in
   `.claude/settings.local.json` give 280000; top-level 300000 in `.claude/settings.local.json` and
   per-model 250000 in the user settings file give 300000; per-model 250000 alone in the user
   settings file gives 250000.
3. A per-model value `parse_setting` skips falls through to the same file's top-level value.
   Example: per-model 90000 and top-level 300000 in one file give 300000; per-model `"250k"` alone
   gives the 400000 default.
4. Where two keys apply, the exact id wins. Example: `opus` 250000 and `claude-opus-5-5` 260000 in
   one file give 260000, whichever is written first.
5. With no model known, per-model values are not read. Example: `compact_window(LONG_WINDOW,
   cwd=project)` with only per-model 250000 gives 400000, "default".
6. The hook uses it. Example: a `claude-opus-5-5` transcript at 220000 tokens with per-model 250000
   in the user settings file is stopped on a PreToolUse for Bash.
7. Doctor names each per-model value. Example: per-model `claude-opus-5-5` 250000 in
   `.claude/settings.json` gives a doctor line containing `claude-opus-5-5`, `250000` and
   `.claude/settings.json`; with none, no such line.

**Done when:** `tests/test-context-watch.sh` and `tests/test-keel-3.sh` pass.

- [x] **Step 14.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 7 (expected before: FAIL, per-model values are ignored and
the default is used). Run the profile's lint command and `tests/validate-citations.sh` (repair any
flagged citation by a phrase, records included). Run no `tests/run-tests.sh`.

- [x] **Step 14.2: Hand over** Note: rounds: 2; routing: inherit; loop: full

```bash
git add lib/context_watch.py bin/keel tests/test-context-watch.sh tests/test-keel-3.sh
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with
`git commit -s -m "fix(context-watch): read the auto-compact window saved per model"`.

### Task 15: Take the thresholds of the point where compaction fires

**Task 15 added:** 2026-12-14, from the probes in the PRD's section 14, decided by Bernard ("Fix in
PR #24").
**Story:** S-09
**Files:**
- Modify: `lib/context_watch.py` (a `COMPACT_BUFFER = 33_000` constant; the measurement window in
  `_cached_measure` and in `main`'s `measure` and `handoff` is the compaction point; the
  `compact-window` command's first line names it)
- Modify: `bin/keel` (doctor's auto-compact line names the compaction point)
- Modify: `docs/05-token-and-memory-design.md`, `templates/profile.schema.json` and
  `docs/profile-keys.md` (regenerated by `tests/generate-profile-keys.sh`) where they say the
  thresholds are taken of the auto-compact window; `CHANGELOG.md` (one line under `## Unreleased`)
- Test: `tests/test-context-watch.sh`, `tests/test-keel-3.sh`

**Docs searched:** "taken of", "auto-compact window", "measurement window", "367". Hits not listed:
records.

**Interfaces:**
- Changes: `python3 lib/context_watch.py compact-window <project>` prints `<window> <point>
  <source>` on its first line, `<point>` the compaction point; per-model lines are unchanged.
- Changes: the cached `win` and `measure`'s `<window>` are the compaction point (NFR-02 holds: still
  three integers).

**Depends on:** task 14

**Behaviours:**

1. The compaction point is the window less `COMPACT_BUFFER` for every source but a recorded
   compaction. Examples: a 1M session with nothing set gives 367000, so it is warned from 256900
   and stopped from 311950; `autoCompactWindow` 200000 gives 167000, and a session at 145000
   tokens is stopped; a 200K session with nothing set gives 167000; `CLAUDE_CODE_AUTO_COMPACT_WINDOW=600k`
   gives 567000.
2. A recorded automatic compaction is the point itself. Example: the largest `preTokens` 367000,
   nothing set, gives 367000.
3. `KEEL_CONTEXT_WINDOW` is used as set. Example: 500000 gives 500000.
4. `measure` reports the point. Example: a `claude-opus-5-5` transcript at 300000 tokens, nothing
   set, prints `300000 367000 81 claude-opus-5-5`.
5. Doctor names the point. Example: with nothing set, the auto-compact line contains `400000` and
   `367000`.
6. Every existing assertion whose numbers change is changed with a comment naming the buffer
   (NFR-05); none is deleted.
7. The documents say the thresholds are taken of the point where compaction fires, the window less
   33000, and state task 13's value rules and task 14's per-model values where they describe the
   sources (docs/05 says both settings accept a `k` or `M` suffix, which task 13 made false); `docs/profile-keys.md` matches `tests/generate-profile-keys.sh` output; `CHANGELOG.md` has
   one line for tasks 13 to 15.

**Done when:** `tests/test-context-watch.sh`, `tests/test-keel-3.sh`, `tests/validate-skills.sh`
and `tests/test-harness-claims.sh` pass.

- [x] **Step 15.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 6 (expected before: FAIL, the 1M default measures against
400000; 145000 against 200000 is not stopped), then behaviour 7. Run the profile's lint command and
`tests/validate-citations.sh` (repair any flagged citation by a phrase, records included). Run no
`tests/run-tests.sh`.

- [x] **Step 15.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; suite: pass at tree 1e900004f5e23b139e5294dc94ea3b495acc864e

```bash
git add lib/context_watch.py bin/keel tests/test-context-watch.sh tests/test-keel-3.sh docs/05-token-and-memory-design.md templates/profile.schema.json docs/profile-keys.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with
`git commit -s -m "fix(context-watch): take the thresholds of the point where compaction fires"`.

## Delivery

- review-code: nothing blocking, no standards violation open (2026-12-14, base 6561abc; 10 of 10 mutants on lib/context_watch.py killed, 5 revert checks red; the code-review plugin was not run, since it reviews a pull request and none exists before ship)
- review-code round 1: 2 blocking (2026-12-14, base 6561abc)
  - the cached shortcut's tool match was not tied to tool_name's value, so a non-allowed tool whose input held an allowed name skipped the stop, and task 11's not-applicable reason was false (hooks/context-watch)
  - `_read_settings`'s path check, O_NONBLOCK and fstat recheck each survived mutation alone (lib/context_watch.py)
- review-code (before tasks 13 to 15, superseded: delivery runs again after them): nothing blocking remains, no standards violation open (2026-12-14, base 6561abc). The re-review of fix pass 6e0a9c3 found 1 blocking, taken to Bernard, who approved one more test-only fix the same day: two cases (`tool_input` ahead of `tool_name`, and a repeated `tool_name` key) now pin the guard, red with its arm deleted and green restored. The re-review's finding, for the record: the hook's guard sending a second or nested `tool_name` to python survives mutation, and an event with `tool_input` ahead of `tool_name` (`"tool_input":{"tool_name":"Read"},"tool_name":"Grep"`) would take the shortcut without it; no case pins it (hooks/context-watch, tests/test-context-watch.sh). Round 1's two findings are fixed: all three `_read_settings` survivors and the three `settings_report_load` guards are now killed. The run stops here for the person.
- review-code second delivery, round 1 (tasks 13 to 15): 3 blocking (2026-12-14, base 6561abc, new work 0e82f8f...24e2e0c)
  - a window of exactly 33000 was unpinned in `compaction_point` (lib/context_watch.py)
  - which of two keys naming the exact model id wins was unpinned and unstated (lib/context_watch.py)
  - the variable's cap at a full window under 100000 was unpinned (lib/context_watch.py)
- review-code second delivery: nothing blocking remains, no standards violation open (2026-12-14). The re-review of fix pass 69711e4 found 2 blocking, taken to Bernard, who approved one more test-only fix the same day: a hook case with no event window (367000 kept) and a guessed case with a record at 5000000 (capped at 1000000), each red under its mutant and green restored, with the docstring and docs/05 sentence corrected. The re-review's finding, for the record: `guessed=not full` in `_cached_measure` and the `min(found, LONG_WINDOW)` cap under a guessed window each survive mutation; no hook case without an event window, and no guessed case with a record above LONG_WINDOW (lib/context_watch.py). Round 1's three survivors are killed. Should fix: `compact_window`'s docstring and docs/05 still say the result is never above the full window.
- follow-up:
  - (fixed: task 10) should fix: `_compaction_window`'s docstring gives the reason for "the largest wins" backwards; automatic compaction fires at or below the window, so the largest seen is the closest lower bound (PRD Q3) (lib/context_watch.py#fires once the context passes the window)
  - (fixed: task 10) should fix: `_settings_window`'s one-line docstring runs to 103 columns; wrap it keeping the file's line count (lib/context_watch.py)
  - (fixed: task 12, for FR-04's sources) should fix: about 130 existing `keel doctor` runs in `tests/test-keel*.sh` now start `compact-window` under the real HOME and environment, so they read the user settings file (NFR-04); no assertion depends on it; scope HOME and the two variables in the shared doctor helper, or record the exception in the PRD (tests/keel-test-lib.sh, bin/keel)
  - (fixed: task 8) should fix: pre-existing, not made more reachable here: a transcript line that is valid JSON but not an object raises AttributeError in `_compact_boundary`, called from `_measure_claude`; it wants its own fix (lib/context_watch.py)
  - (fixed: task 10) consider: the doctor line computes the window as for a 1M session; say "for a 1M session" so it does not overstate for 200K sessions (bin/keel)
  - (fixed: task 10) consider: `parse_window`'s docstring says `int` refuses "²" with a traceback; the try/except already catches it, so drop `isascii()` or correct the reason (lib/context_watch.py)
  - (fixed: task 10) consider: the `KEEL_CONTEXT_WINDOW` parse is duplicated between `_cached_measure` and the doctor; one `_env_window` helper (lib/context_watch.py)
  - (fixed: task 10) consider: `KEEL_CONTEXT_WINDOW=0` reads as an override in the doctor but is ignored by the watchdog (bin/keel)
  - (no change needed: task 11's reason, with the review-code fix pass) consider: a shrinking full window can go unnoticed for up to 20 seconds through the bash fast path's cached `win` (hooks/context-watch)
  - (fixed: task 12) consider: behaviour 4 of task 7 relies on two back-to-back runs inside the 20 second cache; a comment saying so would help whoever reads a failure (tests/test-context-watch.sh)
  - (fixed: task 12) consider: `fire_cw` does not unset `KEEL_CONTEXT_WINDOW` (tests/test-context-watch.sh)
  - (fixed: task 10) consider: the `measure` and `handoff` commands in `main()` still report against the full window, not the measurement window (lib/context_watch.py)
  - (fixed: task 8) consider (security-audit, worth checking): a repository's `.claude/settings*.json` that is a symlink to `/dev/zero` or a FIFO hangs the hook until its 10 second timeout; main already allows the same through `.keel/profile.json`; accept only regular files and cap the bytes read, in both readers (lib/context_watch.py, lib/harness/claude.sh)
  - (fixed: task 9) consider (security-audit, worth checking): the compaction scan reads the whole transcript every 20 seconds; 2.1 s on a 506 MB file, so a multi-GB transcript would let the watchdog time out silently (lib/context_watch.py)
  - should fix (review-code round 1, fixed in the fix pass): no CHANGELOG line for tasks 8 to 10 (CHANGELOG.md)
  - consider: `settings_report_load` is a second copy of `_read_settings` with its own size literals; it could import it from lib/context_watch.py through KEEL_HERE (lib/harness/claude.sh)
  - consider: no case pins a settings file of exactly 1,048,576 bytes (tests/test-context-watch.sh, tests/test-keel-4.sh)
  - consider: the filled-FIFO doctor case reports "doctor counted a plugin" whenever the expected line is missing, even when doctor reports no plugins (tests/test-keel-4.sh)
  - consider: ADR-0017 treats a checkpoint red caused by the staged task as a rejection of it; tasks 6, 10 and 12 were ticked red and repaired by an added task instead (this plan)
  - consider: the plugin reader in lib/harness/claude.sh reads the user settings directory whatever CLAUDE_CONFIG_DIR says, so unscoped doctor runs in the suite still read it (tests/keel-test-lib.sh)
  - consider: `_positive_int` accepts non-ASCII digits, so KEEL_CONTEXT_WINDOW="١٢" reads as 12; doctor and the watchdog also disagree on " 500000" and on over-long zero-padded values (lib/context_watch.py, bin/keel)
  - consider: the hook_event_name match in hooks/context-watch has the loose shape the fix pass removed from the tool match; unreachable today (hooks/context-watch)
  - consider: task 11's note should state the current reason in one sentence: the shortcut runs only on an exactly matched always-allowed tool, which python allows before measuring (this plan)
  - consider: the hook's comment ties the compact JSON form to the tests' events; the reason is that Claude Code sends compact JSON (hooks/context-watch)
  - consider (security-audit 2, worth checking): a top-level key written with an escape, `"tool_name"`, leaves a nested `"tool_name":"Read"` as the only literal match, so the shortcut and python disagree; unreachable from a JSON serialiser and needs a stop below the warn level (hooks/context-watch)
  - consider (security-audit 2, worth checking): `_profile` still reads `.keel/profile.json` with plain open, so a committed FIFO or a link to /dev/zero there stalls the hook until its timeout, as on main (lib/context_watch.py)
  - consider (security-audit 2, worth checking): the main measurement read and `measure`/`handoff` still read the whole transcript; only the compaction scan resumes (lib/context_watch.py)
  - consider (task 13 review): the 5000-digit settings case relies on Python 3.11's limit on int digits to fail inside json.loads; on an older Python it would read the value and the case would change result (tests/test-context-watch.sh)
  - consider (task 14 review): the `if model:` guard in `_settings_window` is pinned by no test; removing it changes only a literal `"[1m]"` key (lib/context_watch.py)
  - (fixed in the second delivery's fix pass) should fix: a recorded compaction capped at a full window the event reported kept source "transcript", so no buffer was taken off; now it becomes "full window", while one above a guessed full window is used as it is (lib/context_watch.py)
  - (fixed in the second delivery's fix pass) should fix: the PRD's probe P1 showed 1m, not the 400K default, and the PRD did not say the default rests on the 22 records (docs/prd/context-watch-compact-window.md)
  - (fixed in the second delivery's fix pass) consider: the stop, warn and handoff text called the compaction point the session's window; the CHANGELOG stated the buffer twice; a bare `:676` citation (lib/context_watch.py, CHANGELOG.md, docs/plans/2026-11-12-plan-execution-follow-ups.md)
  - consider (second delivery): an alias key matches only ids starting `claude-<alias>-`, so a provider-prefixed id such as `us.anthropic.claude-opus-5-5-v1:0` gets the default; no probe covered such ids (lib/context_watch.py)
  - consider (second delivery): first-in-file is not pinned for two alias keys such as `opus` and `Opus` (lib/context_watch.py)
  - consider (second delivery): under KEEL_CONTEXT_WINDOW the text says "the point where this session compacts" of a forced window (lib/context_watch.py)
  - consider (security-audit 3, worth checking): keel matches per-model keys ignoring case, a `[1m]` tag and family aliases; probes P17 and P18 showed Claude Code 2.1.346 does the same for `Claude-Opus-5-5`, `claude-opus-5-5[1m]` and `opus`, but aliases other than `opus` and other versions are unprobed; the worst case is the full window, as on main (lib/context_watch.py)
