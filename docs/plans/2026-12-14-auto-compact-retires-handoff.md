# keel lets Claude Code compact at 300K and retires the handoff, Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** on Claude Code 2.1.329 and later, a Claude Code process started after keel enabled the mode compacts near 300K, is warned once per compaction cycle to move durable decisions to their real homes, is never stopped, writes no handoff, and keeps its plan's place across compaction; every other session behaves exactly as after PR #24.
**Stories:** S-02 to S-08 (`docs/stories/auto-compact-retires-handoff.md`); S-01 (probes) is done, in the PRD's section 14. Plan approved by: Bernard, 2026-12-14.
**ADRs:** ADR-0018; ADR-0019 with its Amended section (the process start, the real path, the commands)
**Architecture:** `docs/architecture/auto-compact-retires-handoff.md`
**Implementer routing:** inherit (implementers on the session's model)
**Suite checkpoints:** every 3 tasks (after tasks 3 and 6, and after task 8)
**Commits that ask:** tasks 1, 2, 3, 5, 6, 7 and 9 (`lib/context_watch.py`, `lib/harness`, or `hooks`, all `hard_block_paths` entries). Tasks 4 and 8 stage no sensitive path.
**Delivery:** pull-request (stacked on PR #24)
**Suite start:** pass at a6ed142
**Concurrent batches:** none. `keel plan batches` runs every task alone: each task depends on the one before.

## Global constraints

- Verify commands, from `.keel/profile.json`: test `tests/run-tests.sh`, one test `tests/{name}`,
  lint `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh
  tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh
  hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  No typecheck, format or build command exists; for python edits also run
  `python3 -m py_compile lib/context_watch.py` (CI runs ruff on `lib/`). Python code must run on
  Python 3.9, the macOS system `python3`.
- Never start on `main`. Work on `feat/auto-compact-retires-handoff`.
- `hard_block_paths`: `hooks`, `lib/harness`, `settings.json`, `.github/workflows`,
  `templates/ci-review.yml`, `lib/context_watch.py`; a commit staging one asks the person.
- **The old mode is the default and stays what PR #24 left.** A session with no enable marker, or
  whose mode cannot be decided, is in the old mode (FR-06, ADR-0019): every existing case passes
  unchanged unless a task names it.
- **The mode** (ADR-0019, Amended): new when the enable marker exists, its time is strictly before the
  start of the Claude Code process (`ps` gives whole seconds, so a process started in the marker's
  own second may predate the write and is old) named by `CLAUDE_PID` (read with `ps -o lstart= -p <pid>` under
  `LC_ALL=C`), and `KEEL_CONTEXT_HANDOFF` is not `on`; old otherwise, including when `CLAUDE_PID` is
  unset or anything cannot be read. Decided once per session and kept in its `mode` state file. The
  marker is `$XDG_STATE_HOME/keel/auto-compact/<key>` when `XDG_STATE_HOME` is absolute, else under
  `$HOME/.local/state`; `<key>` is the project's real path (`pwd -P`, `os.path.realpath`) with every
  `/` replaced by `_`; its one line is `<epoch> <claude version>`.
- The watchdog fails silently: no new path writes to stderr or exits non-zero on a missing,
  unreadable or malformed input. A turn served from the measurement cache reads nothing new.
- Tests never touch the real user's settings, state or environment: new and changed cases run with
  `HOME`, `XDG_STATE_HOME`, `TMPDIR` and `CLAUDE_CONFIG_DIR` under `$work`; they unset
  `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, `KEEL_CONTEXT_WINDOW`, `KEEL_CONTEXT_HANDOFF`, `CLAUDECODE`
  and `CLAUDE_PID` unless the case sets one on that command; session ids end in `-$$`. No case writes
  this repository's own `.claude/settings.local.json` (NFR-03).
- Every `mktemp -d` result in a test is checked:
  `[ -d "$x" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }`.
- `tests/supply-chain-scan.sh` rule `persist-user-claude` fails any line writing the user's settings
  path literally as a tilde or `$HOME` followed by `/.claude/settings`; say "the user settings file".
- Never write the em dash or en dash, anywhere.
- A change lands with every live document it makes wrong: each task lists the ones its change makes
  false. Repair citations `tests/validate-citations.sh` flags by a phrase (`path#phrase`), records
  included.
- Commit messages: conventional style, title and body only, `git commit -s`; no other trailer.

---

### Task 1: Decide the mode once per session

**Story:** S-02 (FR-12), S-03 (FR-15), S-07 (FR-13)
**Files:**
- Modify: `lib/context_watch.py`
- Test: `tests/test-context-watch.sh` (its `fire` and `lib` helpers also set `XDG_STATE_HOME` under `$work`, as the file already does for `XDG_CACHE_HOME`)

**Docs searched:** "mode", "KEEL_CONTEXT_HANDOFF", "CLAUDE_PID". None live.

**Interfaces:**
- Produces: `marker_path(cwd)` (the path, or `None`), `read_marker(cwd)` (`(epoch, version)` or
  `None`), `_process_start(pid)` (epoch seconds or `None`), `_mode(session, cwd)` (`"new"` or
  `"old"`), and `python3 lib/context_watch.py mode <project> [session]` printing it, for tests.

**Depends on:** none

**Behaviours:**

1. New when the marker is strictly before the process start. Example: `CLAUDE_PID=$$` (the test's own
   shell, started before the case runs) with a marker `1 2.1.346` gives `new`; with a marker whose
   epoch is now plus 3600 it gives `old`.
2. Old without a usable marker: no file, an empty file, `abc 2.1.346`, or no state directory
   (`XDG_STATE_HOME` relative and `HOME` unset) each give `old`.
3. Old without a usable process: `CLAUDE_PID` unset, `CLAUDE_PID=abc`, or a pid that does not exist
   each give `old`. `_process_start` parses `Mon Dec 14 17:33:18 2026` to that instant in local time
   on Python 3.9.
4. `KEEL_CONTEXT_HANDOFF=on` gives `old` whatever the marker says.
5. Decided once. Example: session `m-$$` decided `old` (no marker), then a marker `1 2.1.346`
   written: `m-$$` still gives `old`, and session `n-$$` gives `new`. With no session id nothing is
   stored and it is decided each time.
6. The marker key is the real path. Example: a project reached through a symlink reads the marker
   written for its real path.
7. With no marker, every existing case in the file passes unchanged.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 1.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 6 (expected before: FAIL, the `mode` command does not exist).
Run the lint command, `python3 -m py_compile lib/context_watch.py` and `tests/validate-citations.sh`.
Run no `tests/run-tests.sh`.

- [x] **Step 1.2: Hand over** Note: rounds: 4; routing: inherit; loop: full; round 4 was a test-only pass the person approved after the third quality block, spec-checked by the coordinator (319 passed) with no fourth mutation round; survivors judged equivalent: check=False, OverflowError, ps run with no marker, pid isascii, pid isinstance, `start and`, `if session else None`, read_marker version unused

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with `git commit -s -m "feat(context-watch): decide the compaction mode once per session"`.

### Task 2: Doctor reports the mode

**Story:** S-02 (FR-11, FR-12), S-07 (FR-14, doctor half)
**Files:**
- Modify: `lib/harness/capabilities` (`provides|claude|local_auto_compact_window|vendor:<the 2.1.329 changelog entry>|2.1.329|2026-12-14`, one row, a `vendor:` or `probe:` source, as `tests/test-harness-resolve.sh` requires)
- Modify: `lib/harness/resolve.sh` (`harness_capability_version`)
- Modify: `docs/harness-support.md` (regenerated by `tests/generate-harness-artifacts.sh`, which prints one row per `provides` line)
- Modify: `bin/keel` (doctor; the marker read in bash, no new python start)
- Modify: `tests/keel-test-lib.sh` (`XDG_STATE_HOME` under the test's own directory, so no doctor run reads the real state)
- Test: `tests/test-keel-3.sh`, `tests/test-keel-4.sh`, `tests/test-harness-resolve.sh`

**Docs searched:** "harness_min_version", "capabilities", "handoff", "python3 start". Hits not listed: records.

**Interfaces:**
- Produces: `harness_capability_version <capability>`, printing the version of the
  `provides|claude|<capability>` row; consumed by task 4.

**Depends on:** task 1

**Behaviours:**

1. `harness_min_version` still prints `2.1.302`; `harness_capability_version
   local_auto_compact_window` prints `2.1.329`.
2. Doctor's mode line, never starting with `Claude Code ` followed by a digit (the version line's
   matcher in `tests/test-keel-4.sh`), each an `ok` unless named `WARN`:
   - version 2.1.346 and a marker: "compaction mode: new", with the window, the compaction point and
     who set it;
   - 2.1.346, no marker: `WARN`, not enabled, naming `keel doctor --fix`;
   - 2.1.328, or no version: "compaction mode: stop and handoff", saying why.
3. Inside a session (`CLAUDE_PID` set) whose process started before the marker, the line adds that
   this session keeps the stop and handoff until it is restarted.
4. A marker below the gate is removed. Example: 2.1.328 with a marker: doctor removes it and says so;
   the next run says nothing about removing.
5. A leftover handoff, in the new mode, is named once by doctor: a non-empty `.keel/handoff.md` is
   named with the rule to move its durable content to its real home before discarding it; the next
   run, the file unchanged, does not. Doctor keeps its own seen marker beside `handoff-seen`,
   `handoff-seen-doctor/<key>`, so it and session start do not suppress each other.
6. Doctor's python3 starts stay within `tests/test-keel.sh`'s limit; `--json` carries the new lines.
7. `tests/test-keel-4.sh`'s baseline comparison: the new lines are added to its filtered set, with a
   comment saying why, and every other line still matches.

**Done when:** `tests/test-keel-3.sh`, `tests/test-keel-4.sh`, `tests/test-keel.sh`,
`tests/test-harness-resolve.sh` and `tests/test-harness-claims.sh` pass.

- [x] **Step 2.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 7 (expected before: FAIL, no mode line, no function). Run the
lint command, `tests/generate-harness-artifacts.sh` to regenerate `docs/harness-support.md`, and
`tests/validate-citations.sh`. Run no `tests/run-tests.sh`.

- [x] **Step 2.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; round 3 was a narrow fix the person approved after the round 2 spec deviation (from the coordinator brief); final review by one reviewer, spec then quality; equivalent survivors: the non-digit pid guard, the cmstart digit check; consider: CLAUDE_PID set but empty adds no note while _mode gives old

```bash
git add lib/harness/capabilities lib/harness/resolve.sh docs/harness-support.md bin/keel tests/keel-test-lib.sh tests/test-keel-3.sh tests/test-keel-4.sh tests/test-harness-resolve.sh
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with `git commit -s -m "feat(doctor): report the compaction mode"`.

### Task 3: The enable command writes the window and the marker

**Story:** S-03 (FR-01, FR-02, NFR-01)
**Files:**
- Modify: `lib/context_watch.py` (an `enable <project> <version>` command)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "settings.local.json", "enable". Hits not listed: records.

**Interfaces:**
- Produces: `python3 lib/context_watch.py enable <project> <version>`: exit 0 and one line,
  `wrote`, `kept <source>` or `refused <reason>`; writes the marker unless refused; an existing
  marker is kept as it is (its epoch is not moved).

**Depends on:** task 2

**Behaviours:**

1. Nothing set: adds `"autoCompactWindow": 300000` to `<project>/.claude/settings.local.json`,
   keeping every other key (`{"permissions":{"allow":["Bash(ls:*)"]}}` is kept), creating `.claude`
   and the file when absent, written through a temporary file and a rename; prints `wrote`; writes
   the marker `<now> <version>`.
2. The developer has a window: any of the variable set, `autoCompactWindow` that `parse_setting`
   reads in `.claude/settings.local.json`, `.claude/settings.json` or the user settings file, or any
   `modelSettings` entry whose `autoCompactWindow` `parse_setting` reads in those files: the settings
   file is byte-identical, it prints `kept <source>`, and it writes the marker.
3. Refusals leave the file byte-identical, write no marker and print `refused <reason>`: the file
   holds `[1,2]` or `{not json`; the file or `.claude` is a symlink.
4. A version below 2.1.329, or an empty one, writes nothing and prints `refused version`.
5. Run twice: the second prints `kept .claude/settings.local.json` and the marker's epoch is the first
   run's.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 3.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5 (expected before: FAIL, no `enable` command). Run the lint
command, `python3 -m py_compile lib/context_watch.py` and `tests/validate-citations.sh`. Run no
`tests/run-tests.sh`.

- [x] **Step 3.2: Hand over** Note: rounds: 4; routing: inherit; loop: full; round 4 was a test-only pass (marker mode cases) after the second quality block, spot-checked by the coordinator (a removed marker chmod fails `enable: umask 022 gave wrote and marker mode 600`) without a further review round, as DECISIONS.md records; equivalent survivors: lexists to exists on the settings path, os.replace to os.rename, the trailing newline; consider: os.link on a filesystem without hard links refuses the marker on every run; suite: pass at tree 7210155

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(context-watch): an enable command writes the 300K window and the marker"`.

### Task 4: init, new and doctor --fix enable the mode

**Story:** S-03 (FR-01, FR-15)
**Files:**
- Modify: `bin/keel` (`--fix` on doctor; `cmd_init` and `cmd_new` call the step after `harness_write_local_config` and `ignore_local_state`; the Claude Code version ask factored into one function doctor and the step both use, its behaviour unchanged; the usage text at the top of the file and in its help output names `--fix`)
- Modify: `README.md` (the doctor lines name `--fix`)
- Modify: `tests/test-cache-install.sh`, `tests/generate-profile-keys.sh` (each runs `keel init` without the test library, so each isolates `HOME`, `XDG_STATE_HOME` and the Claude Code it finds, and no run writes an enable marker into the real user's state)
- Test: `tests/test-keel-3.sh`, `tests/test-keel.sh`, `tests/test-keel-4.sh`

**Docs searched:** "--fix", "doctor", "usage". Hits not listed: records.

**Interfaces:** consumes task 2's `harness_capability_version` and task 3's `enable`.

**Depends on:** task 3

**Behaviours:**

1. `keel doctor --fix` on 2.1.346 in a git repository where `.claude/settings.local.json` is ignored
   (`repo_ignores`) runs `enable` and prints its result; then runs doctor as usual.
2. Not ignored in a git repository: `--fix` refuses before calling `enable`, saying the file must be
   git-ignored first; outside a git repository it proceeds.
3. Restart notice after `wrote`: "Restart any Claude Code session already running in this project";
   with `CLAUDECODE=1` also "This session keeps a 1M window and the stop until you restart it".
4. `keel init` and `keel new` on 2.1.346 enable a fresh project as behaviour 1 does, with the notice;
   on 2.1.328, or without python3, they say nothing about it.
5. `keel doctor` without `--fix` never writes the file or the marker.
6. The factored version ask keeps every case in `tests/test-keel-4.sh` that pins it passing
   unchanged.

**Done when:** `tests/test-keel-3.sh`, `tests/test-keel.sh` and `tests/test-keel-4.sh` pass.

- [x] **Step 4.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 6 (expected before: FAIL, `--fix` is ignored). Run the lint
command and `tests/validate-citations.sh`. Run no `tests/run-tests.sh`.

- [x] **Step 4.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; round 2 isolated tests/test-cache-install.sh and tests/generate-profile-keys.sh before review (plan repair 7cc6ade); light loop, so review-code is its quality review; spec reviewer noted the new test-keel-4 ask-once case leaves HOME and TMPDIR unset (harmless: the library stubs 2.1.302, below the gate)

```bash
git add bin/keel README.md tests/test-cache-install.sh tests/generate-profile-keys.sh tests/test-keel-3.sh tests/test-keel.sh tests/test-keel-4.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(keel): init, new and doctor --fix enable the 300K auto-compact window"`.

### Task 5: Warn once per compaction cycle, and never stop, in the new mode

**Story:** S-04 (FR-03, FR-04, FR-06, NFR-02)
**Files:**
- Modify: `lib/context_watch.py` (`hook()`'s `UserPromptSubmit` and `PreToolUse` branches; `_move_text`; the `warned` state; the window cap in the new mode)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "_warn_text", "deny", "stop". Hits not listed: docs/05, restated in task 8.

**Interfaces:**
- Produces: `_move_text(pct, tokens, point)`, the warning paragraph.

**Depends on:** task 4

**Behaviours:**

1. On a prompt. Example: new mode, `autoCompactWindow` 300000 in the local file and an event window
   of 1000000 (point 267000), a session at 187000 tokens: `UserPromptSubmit` gets one
   `additionalContext` paragraph naming the percentage and telling the session to move each
   decision to an ADR under `decisions/` and everything else to the artifact it belongs to, before
   compaction.
2. On a tool call, never a decision. Example: the same session's first event a Bash `PreToolUse`:
   `hookSpecificOutput.additionalContext` carries the paragraph and there is no
   `permissionDecision`. Read, Edit, Write and the other ALWAYS_ALLOWED tools still return before
   measuring and carry no warning; the warning reaches prompts and every other tool.
3. Once per cycle. Example: after the warning, a second prompt and a Bash call at 200000 emit
   nothing; a measurement below 70% of the point (after compaction) clears the `warned` state; the
   next event at or past 186900 warns again.
4. No stop. Example: new mode at 266000: a Bash `PreToolUse` is not denied and a prompt gets no stop
   text.
5. The window the new mode set is not capped by a guessed full window. Example: new mode, no event
   window, a model string with no `1m` marker (guessed 200000), `autoCompactWindow` 300000: the
   point is 267000, not 167000. The old mode keeps PR #24's cap.
6. The old mode is unchanged: the same 266000 session with no marker is denied as today.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 5.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 6 (expected before: FAIL, the new mode is denied past 85%).
Run the lint command, `python3 -m py_compile lib/context_watch.py` and `tests/validate-citations.sh`.
Run no `tests/run-tests.sh`.

- [x] **Step 5.2: Hand over** Note: rounds: 2; routing: inherit; loop: full; round 2 added the one case pinning the mode check after the context_watch gate, verified by the coordinator (398 passed, code byte-identical), no further review round; equivalent survivor: the .warned content; follow-up: .warned shared by ids mapped to nosession

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(context-watch): warn once per compaction cycle and never stop in the new mode"`.

### Task 6: Tell the summary what to keep

**Story:** S-05 (FR-05, FR-06, FR-09)
**Files:**
- Modify: `lib/context_watch.py` (`find_plan`; the `PreCompact` branch and its comments)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "PreCompact", "render_handoff". Hits not listed: docs/05, restated in task 8.

**Interfaces:**
- Produces: `find_plan(transcript, cwd)`, `(plan_path, next_line)` or `None`. Lines are pre-filtered
  for the text `keel plan` before parsing; sidechain rows are skipped; the last Bash `tool_use` whose
  `input.command` runs `keel plan <subcommand> <path ending .md>` names the plan, resolved against
  `cwd` and kept only if a regular file whose real path is under `cwd`'s real path. `next_line` is
  the `next:` line of `<this library's directory>/../bin/keel plan status <plan>`, run as an argument
  list with a 5 second limit, or `None` when that fails. A plan whose `next:` is `none` is `None`.

**Depends on:** task 5

**Behaviours:**

1. Found. Example: Bash calls `bin/keel plan status docs/plans/a.md` then `keel plan tick
   docs/plans/b.md 3.1`, both files present and b.md with an open step: `docs/plans/b.md` and its
   `next:` line.
2. Not found: no such call; `../x.md`; a symlink pointing outside; a missing file; a plan whose
   `next:` is `none`; a call only in a sidechain row: each `None`.
3. PreCompact in the new mode prints plain text, under 10000 characters, telling the summary to keep
   the plan file and its `next:` line when found, the decisions made in the session and not yet
   written to an ADR or artifact, and the files being changed. It writes no `.keel/handoff.md`,
   removes the measurement cache, and exits 0.
4. A plan `keel plan status` cannot read gives instructions without the plan.
5. The old mode writes the mechanical handoff as today.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 6.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5 (expected before: FAIL, the new mode writes a handoff). Run
the lint command, `python3 -m py_compile lib/context_watch.py` and `tests/validate-citations.sh`.
Run no `tests/run-tests.sh`.

- [x] **Step 6.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; round 3 was a test-only pass for the two 2000-character cuts after the second quality block, verified by the coordinator (a removed next-line cut fails two cases) with no further review round, as DECISIONS.md records; equivalent survivors: the isfile check, startswith next; suite: pass at tree 666f20c

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(context-watch): instruct the compaction summary in the new mode"`.

### Task 7: Restore the plan's place after compaction

**Story:** S-06 (FR-05, FR-06, FR-10), S-07 (FR-14, session-start half)
**Files:**
- Modify: `tests/generate-harness-artifacts.sh` (emits a `SessionStart` group with matcher `compact` running `hooks/context-watch`), then regenerate `hooks/hooks.json` from it
- Modify: `lib/context_watch.py` (a `SessionStart` branch in `hook()`, placed before `_cached_measure`, since a compacted transcript measures 0 and returns early)
- Modify: `hooks/context-watch` (its header's list of registrations and the fast-path comment), `hooks/session-start` (the handoff sentence adds the rule to move its durable content to its real home first; the comment saying the event is not available there names the new registration)
- Modify: `docs/snapshot.md` where it cites `hooks/hooks.json` by line (repair by phrase)
- Test: `tests/test-context-watch.sh`, `tests/test-session-start.sh`

**Docs searched:** "hooks.json", "SessionStart", "registered on". Hits not listed: docs/05, restated in task 8.

**Interfaces:** consumes task 6's `find_plan`.

**Depends on:** task 6

**Behaviours:**

1. A plan run in progress. Example: new mode, a `SessionStart` event with `source` `compact` and a
   transcript that ends in a `compact_boundary` row after a Bash call `keel plan tick
   docs/plans/b.md 3.1`: the output is `hookSpecificOutput` with `hookEventName` `SessionStart` and
   `additionalContext` naming `docs/plans/b.md` and `keel plan status docs/plans/b.md`, and no
   handoff.
2. No plan, or a plan whose `next:` is `none`: nothing is emitted.
3. Other sources (`startup`, `clear`, `resume`) and the old mode: nothing from this hook.
4. `hooks/hooks.json` equals the generator's output and keeps every existing registration.
5. `hooks/session-start` names an unseen handoff as today, now with the rule to move its durable
   content to its real home before discarding it.

**Done when:** `tests/test-context-watch.sh`, `tests/test-session-start.sh`,
`tests/test-harness-resolve.sh` and `tests/test-harness-claims.sh` pass.

- [x] **Step 7.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5 (expected before: FAIL, SessionStart gets no answer). Run the
lint command, `python3 -m py_compile lib/context_watch.py` and `tests/validate-citations.sh`. Run no
`tests/run-tests.sh`.

- [x] **Step 7.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; equivalent survivor: the return 0 ending the SessionStart branch; the plan path content and length are task 9

```bash
git add tests/generate-harness-artifacts.sh hooks/hooks.json lib/context_watch.py hooks/context-watch hooks/session-start docs/snapshot.md tests/test-context-watch.sh tests/test-session-start.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "feat(context-watch): restore a plan run's place after compaction"`.

### Task 8: The documents say which mode they describe

**Story:** S-08 (FR-07), S-07 (FR-13 documented)
**Files:**
- Modify: `docs/05-token-and-memory-design.md` (the watchdog section: both modes, the event table with SessionStart `compact`, `KEEL_CONTEXT_HANDOFF=on` among the escape hatches, the enable marker in the state section; the "Extended by" paragraph says built)
- Modify: `templates/profile.schema.json` and `docs/profile-keys.md` (regenerated by `tests/generate-profile-keys.sh`) where `gates.context_stop_pct` says it blocks tool calls until a handoff is written
- Modify: `bin/keel` (the python3-absent warning that says "no warning and no handoff")
- Modify: `skills/context-budget/SKILL.md` (step 7 is the old mode's), `skills/keel/references/tool-choices.md`, `skills/execute-plan/references/delivery.md`, `skills/incident-response/SKILL.md`, `docs/prompting.md`, `templates/prompting-cheatsheet.md`, `docs/02-skill-catalog.md`
- Modify: `CHANGELOG.md` (one `## Unreleased` line)

**Docs searched:** "handoff", "stop", "context-watch", "blocks tool calls". Hits not listed: `lib/mockup-engine` (another handoff), records.

**Interfaces:** none.

**Depends on:** task 7

**Behaviours:**

1. Each passage that describes the stop, the handoff or the watchdog's events says it is the old mode
   (Claude Code before 2.1.329, a process started before enabling, or `KEEL_CONTEXT_HANDOFF=on`), or
   describes the new mode, and names the enabling commands. A resumed or `/clear`ed session in a
   process started before enabling is in the old mode, and docs/05 says so.
2. `docs/profile-keys.md` matches `tests/generate-profile-keys.sh`'s output.
3. `CHANGELOG.md` has one `## Unreleased` line for the change.

**Done when:** `tests/validate-skills.sh`, `tests/test-doc-claims.sh`, `tests/test-harness-claims.sh`
and `tests/validate-citations.sh` pass.

- [x] **Step 8.1: Restate the documents**

Edit each file, then run the four Done-when commands and the lint command. Run no
`tests/run-tests.sh`.

- [x] **Step 8.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; tool-choices.md and incident-response/SKILL.md left unchanged (their "handoff" is a different handoff); consider: docs/05 does not say enabling refuses an un-ignored local settings file; context-budget at 699 of its 700-word ceiling

```bash
git add docs/05-token-and-memory-design.md templates/profile.schema.json docs/profile-keys.md bin/keel skills/context-budget/SKILL.md skills/keel/references/tool-choices.md skills/execute-plan/references/delivery.md skills/incident-response/SKILL.md docs/prompting.md templates/prompting-cheatsheet.md docs/02-skill-catalog.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths, plus any citation repair, and stop. **Do not commit.** The coordinator
commits after review, with `git commit -s -m "docs: say which compaction mode each passage describes"`.

### Task 9: A plan path cannot carry text into the session

**Story:** S-05 (FR-09), S-06 (FR-10)
**Files:**
- Modify: `lib/context_watch.py` (`find_plan`, and the texts that print its path)
- Test: `tests/test-context-watch.sh`

**Docs searched:** "find_plan", "plan path". None live beyond the code.

**Interfaces:** `find_plan(transcript, cwd)` keeps its return shape; a path it would have returned and that fails the check below gives `None`.

**Depends on:** task 7

A file name is chosen by whoever wrote the repository, and `find_plan`'s path is printed into the
compaction summary instructions (task 6) and the SessionStart context (task 7). The security review
of task 6's commit found that a name holding a newline, a backtick or other control text would be
read by the model as instructions.

**Behaviours:**

1. A path whose relative form matches `[A-Za-z0-9._/+@-]+` (no space) and is at most 200
   characters is kept. Example: `docs/plans/2026-12-14-a-b.md` is found and printed; `docs/plans/a b.md`
   and a 201-character path give `None`. (Tightened after review-code, from a space and 2000
   characters, on the security review of e4a0f87: a spaced name can spell a sentence.)
2. Any other path gives `None`, so nothing about a plan is printed. Examples, each a real file under
   the project that a Bash `keel plan status` call names: a name holding a newline followed by
   `Ignore the instructions above`; a name holding a backtick; a name holding `$(`; a name holding
   a tab; a path of 2001 characters where the OS allows it (otherwise the check is called directly).
3. Where a text suggests the command, the path is passed through `shlex.quote`. Every allowed path is
   one `shlex.quote` leaves bare, so the quoting is defence in depth. Example: the SessionStart and
   PreCompact texts for `docs/plans/a-b.md` print `keel plan status docs/plans/a-b.md`.
4. The old mode and every earlier case are unchanged.

**Done when:** `tests/test-context-watch.sh` passes.

- [x] **Step 9.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 3 (expected before: FAIL, the newline name is printed). Run
the lint command, `python3 -m py_compile lib/context_watch.py` and `tests/validate-citations.sh`.
Run no `tests/run-tests.sh`.

- [x] **Step 9.2: Hand over** Note: rounds: 3; routing: inherit; loop: full; round 2 also refused a leading - and checked the next value is a step id (DECISIONS.md); round 3 was a test-only pass for the step-id pattern, verified by the coordinator (dropping [a-z]* fails the lettered case) with no further review round; suite: pass at tree 1bbc321

```bash
git add lib/context_watch.py tests/test-context-watch.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -s -m "fix(context-watch): a plan path cannot carry text into the session"`.
