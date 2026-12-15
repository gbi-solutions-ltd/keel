# Architecture: keel lets Claude Code compact at 300K and retires the handoff

| | |
|---|---|
| Status | accepted |
| Mode | existing |
| Date | 2026-12-14 |
| Requirements | `docs/prd/auto-compact-retires-handoff.md` |
| Stories | `docs/stories/auto-compact-retires-handoff.md` |
| Extends | The context watchdog section of `docs/05-token-and-memory-design.md` (no design under `docs/architecture` covers the watchdog) |
| ADRs | ADR-0018, ADR-0019 |

## 1. Summary

The watchdog gains a second mode. A keel command (`init`, `new`, or `doctor --fix`, a new flag that makes only this repair) that finds
Claude Code 2.1.329 or later writes a 300000 `autoCompactWindow` into the developer's
`.claude/settings.local.json` where they have no window of their own, and writes an **enable
marker** with the time into keel's per-user state directory. Every hook then asks one question per
session, once: does the marker exist, and did this session's Claude Code process (`CLAUDE_PID`)
start after it? (ADR-0019, Amended.) If yes, the
session is in the new mode: one warning per compaction cycle on prompts and tool calls, no stop, no
handoff, summary instructions at PreCompact and the plan's place restored after compaction. If no,
the session behaves exactly as after PR #24. The plan in progress is found in the session's own
transcript.

## 2. Forces

| Force | Source | Weight |
|---|---|---|
| A session running when the window is written compacts near 967K until restarted | CON-06, probe P22 | **Dominant**: the mode must be per session, not per project |
| A hook cannot afford `claude --version` (up to 5 seconds) on any event, and a cached turn must read nothing new | NFR-01 of the PR #24 PRD; `_cached_measure` | **Dominant** |
| Older Claude Code versions keep PR #24's behaviour unchanged | FR-06 | Fixed |
| Two sessions in one repository must not see each other's plan or state | The `session:` line rule in docs/05 | High |
| Nothing a hook writes may land in the tree or be committed | docs/05, the handoff and marker sections | High |
| The watchdog fails silently | NFR-03 of the PR #24 PRD | Fixed |

## 3. Approaches considered

**Mode detection** (ADR-0019 records the choice).

1. **Enable marker plus session start, chosen.** The command that writes the window already runs
   `claude --version`, so it records the result as a marker with the time; a hook compares the
   Claude Code process's start (`CLAUDE_PID`) with the marker's time (ADR-0019, Amended; first written as the transcript's first timestamp). Cost: one state file per developer
   and repository, and one transcript line read per session. It forecloses a hook ever noticing a
   Claude Code upgrade on its own: a developer who upgrades gets the new mode at their next
   `keel doctor --fix`, not before. Wrong if sessions routinely outlive a Claude Code downgrade.
2. **The version cached by doctor plus `settings.local.json`'s modification time.** Two signals to
   keep in step, and any edit to that file (a permission added) reads as a window write, putting
   new sessions back into the old mode for no reason. Lost on the false positive.
3. **The event's `context_window_size` as a "new enough" signal.** No state, but it exists only
   from 2.1.345, so 2.1.329 to 2.1.344 would never get the new mode, and it cannot see CON-06's
   running session at all. Lost on FR-15.

**Plan in progress.**

1. **Scan this session's transcript, chosen.** The last Bash tool call in the session matching
   `keel plan (status|tick|batches|risk) <plan>` names the plan; `keel plan status <plan>` gives
   its next step. Session-scoped by construction, no new state. Wrong if plan runs drive `keel
   plan` through something other than the session's own Bash calls.
2. **A per-repository marker written by `keel plan`.** Shared by every session in the repository,
   so a second session would be told about a plan it is not running. Lost on the isolation force.

**Doing nothing** (keeping the stop and handoff everywhere) lost on the PRD's problem statement:
the stop interrupts work that Claude Code's own compaction no longer needs interrupted.

## 4. Structure

Stack: unchanged. Bash for the hooks and `bin/keel`, Python 3 standard library for
`lib/context_watch.py`, JSON for settings and state. No new dependency.

```mermaid
flowchart LR
  dev([Developer]) -->|keel init / upgrade / doctor --fix| cli[bin/keel, bash]
  cli -->|claude --version| cc[Claude Code]
  cli -->|writes autoCompactWindow| local[(.claude/settings.local.json)]
  cli -->|writes enable marker| state[(keel state dir, per user)]
  cc -->|hook events| hooks[hooks/context-watch, hooks/session-start, bash]
  hooks --> lib[lib/context_watch.py, python3]
  lib -->|reads| state
  lib -->|reads| tx[(session transcript)]
  cc -->|reads at session start| local
```

| Component | Responsibility | Satisfies | Depends on |
|---|---|---|---|
| `bin/keel` auto-compact enable (in `init`, `new`, `doctor --fix`) | Check the version against 2.1.329; where the developer has no window (`compact-window` reports source `default` and no per-model line, and the variable is unset), add `autoCompactWindow: 300000` to `.claude/settings.local.json`, keeping every other key, refusing a file that is not a JSON object or not git-ignored; write the enable marker; print the restart notice | FR-01, FR-02, FR-12, FR-15, NFR-01 | doctor's version check, `compact-window` |
| `bin/keel doctor` mode report | Report the mode, window, compaction point and who set it; remove the marker when the version has fallen below 2.1.329; name a leftover handoff once | FR-11, FR-12, FR-14 | the enable marker |
| `_mode(session, cwd)` in `lib/context_watch.py` | `new` when the marker for `cwd` exists and the Claude Code process (`CLAUDE_PID`) started in a later second than its time, and `KEEL_CONTEXT_HANDOFF` is not `on`; otherwise `old`. Decided once per session and kept in the session's `mode` state file | FR-04, FR-06, FR-13, FR-15 | marker, transcript |
| Warning, new mode | At 70% of the compaction point, one paragraph as `additionalContext` on `UserPromptSubmit` and `PreToolUse`, never a decision (PostToolUse is not registered: PreToolUse already runs on every tool call, and a second hook process per call costs more than it adds); the session's `warned` state file holds it once per cycle and is cleared when a measurement falls below the threshold again (after compaction) | FR-03, FR-04, NFR-02 | `_cached_measure` |
| PreCompact, new mode | Print summary instructions, under 10,000 characters: the plan and its next step where one is found, decisions not yet in an ADR or artifact, the files being changed. Write no handoff | FR-05, FR-09 | plan finder |
| SessionStart `compact`, new mode | `hooks/context-watch` gains a SessionStart registration with matcher `compact` in `hooks/hooks.json`, since `hooks/session-start` reads no stdin and runs no python by design. Add the plan file and `keel plan status <plan>` where one is found; name no handoff | FR-05, FR-10 | plan finder |
| Plan finder in `lib/context_watch.py` | The last `keel plan ... <plan>` Bash call in the transcript, its path checked to exist under `cwd`; next step from `keel plan status` | FR-09, FR-10 | transcript, `bin/keel plan` |
| Old mode | Everything after PR #24, unchanged | FR-06 | |
| ADR-0018, docs/05 and the skills naming the handoff | Record the reversal; say which mode each passage describes | FR-07 | |

## 5. Data

| Item | Where | Written by | Read by | Lifecycle |
|---|---|---|---|---|
| `autoCompactWindow: 300000` | `.claude/settings.local.json` | the enable command, once | Claude Code at session start; `compact_window` | Stays until the developer removes it; keel never rewrites a value it did not write |
| Enable marker | `$XDG_STATE_HOME/keel/auto-compact/<cwd with / as _>`, else under `~/.local/state`, as `handoff-seen` is keyed | the enable command | `_mode`, doctor | One line `<epoch> <claude version>`. Removed by doctor on a downgrade |
| Session `mode` | the private state dir, `<session>.mode` | `_mode`, first event of a session | every later event | Derived once, never reconciled: a session keeps its mode until it ends |
| Session `warned` | `<session>.warned` | the warning | the warning | Cleared when a measurement is below 70% again |

The mode is derived and then stored per session. Nothing reconciles it, on purpose: CON-06 means a
session's real window is fixed at its start, so its mode must be too.

## 6. Critical paths

### Enabling

```mermaid
sequenceDiagram
  participant D as Developer or session
  participant K as bin/keel doctor --fix
  participant C as claude --version
  participant S as settings.local.json
  participant M as enable marker
  D->>K: run
  K->>C: version (5 s limit)
  alt below 2.1.329, unknown or timed out
    K-->>D: old mode, says why; nothing written
  else 2.1.329 or later
    alt developer has a window
      K->>M: write marker
    else none
      alt file not an object, or not git-ignored
        K-->>D: refuses, says why; no marker
      else
        K->>S: add autoCompactWindow 300000
        K->>M: write marker
      end
    end
    K-->>D: restart running sessions (this one now, if CLAUDECODE set)
  end
```

A failed marker write after a successful settings write leaves new sessions compacting at 267K in
the old mode, warned and stopped at 70% and 85% of 267K: safe, and doctor reports the missing marker.

### A tool call in the new mode

```mermaid
sequenceDiagram
  participant CC as Claude Code
  participant H as hooks/context-watch
  participant L as lib/context_watch.py
  CC->>H: PreToolUse
  H->>L: measure (cached under 20 s)
  L->>L: mode from <session>.mode, else decide and store
  alt old mode
    L-->>CC: as after PR #24 (may deny past 85%)
  else new, below 70% of the point
    L-->>CC: nothing
  else new, past 70%, not yet warned this cycle
    L-->>CC: additionalContext, the move-decisions paragraph; write warned
  else new, already warned
    L-->>CC: nothing
  end
```

An unreadable transcript, marker or state file decides `old`: the safe direction, since it keeps
the stop.

### Compaction in the new mode

PreCompact finds the plan in the transcript and prints the instructions; SessionStart `compact`
adds the plan and its status command. A plan path that no longer exists, or a `keel plan status`
that fails or exceeds 5 seconds, drops that part and keeps the rest.

## 7. Failure modes

| Failure | Detection | Behaviour | Recovery |
|---|---|---|---|
| A session started before the write | Claude Code process started before marker time | old mode for that session (closed: it keeps the stop) | restart, as the command said |
| Claude Code downgraded below 2.1.329 after enabling | doctor's version check | new sessions keep the new mode until doctor runs; the window may be ignored, so compaction comes at the default with only a warning | doctor removes the marker and says so |
| Folder not trusted, so Claude Code ignores the local file (CON-07) | not detectable by keel | new mode, warned at 70% of 267K while compaction comes at 367K: early, never late | none needed |
| Developer edits or removes keel's window | `compact_window` reads what is there | the point follows the file; mode unchanged | doctor reports the source |
| `CLAUDE_PID` unset, or its start unreadable | `ps` fails or prints nothing | old mode | none |
| Two sessions, one repository | per-session state, per-session transcript | each has its own mode, warning and plan | none |
| `KEEL_CONTEXT_HANDOFF=on` set | `_mode` | old mode | unset it |

## 8. Security architecture

The new inputs are a settings file keel writes and the session's transcript. Writing: keel adds one
key to a file the developer owns, refuses a file that is not a JSON object or not git-ignored, and
never writes through a symlink (the same `_read_settings` stat checks). The marker lives in the
per-user state directory, private to its user as the existing state files are. The plan path found
in a transcript is checked to be a file under the session's `cwd` before it is passed to `keel plan
status`, and is passed as an argument, never through a shell. Text the hooks add to the model's
context is keel's own, with the plan path and `next:` line the only values interpolated.

## 9. Operations

Nothing deploys: this ships in the plugin. `keel doctor` is the observability: it names the mode,
the window, the point, the source and any leftover handoff. Rollback is reverting the change; a
written `autoCompactWindow` then simply stays as the developer's setting, which the old mode
measures against correctly since PR #24.

## 10. Requirement coverage

| Requirement | Addressed by | Note |
|---|---|---|
| FR-01, FR-02, NFR-01 | enable command | |
| FR-03, NFR-02 | warning, new mode | Probe P24 confirms tool events carry it |
| FR-04 | `_mode`; PreToolUse never denies in the new mode | |
| FR-05 | PreCompact and SessionStart, new mode | |
| FR-06 | old mode | |
| FR-07 | ADR-0018 and the documents | |
| FR-08 | Done: probes P21 to P24 | |
| FR-09 | PreCompact, plan finder | Probe P23 |
| FR-10 | SessionStart `compact`, plan finder | |
| FR-11 | doctor mode report | |
| FR-12 | enable command, ADR-0019 | |
| FR-13 | `KEEL_CONTEXT_HANDOFF=on` | An environment switch, not a profile key: the choice is per developer, like the window |
| FR-14 | doctor and session-start, reusing `handoff-seen` | |
| FR-15 | `_mode`'s start-time rule; the command's notice | ADR-0019 |
| NFR-03 | every story's tests | |
| Everything else | `docs/05-token-and-memory-design.md` and the PR #24 design | Not touched |

## 11. Open questions

None blocking. Recorded as consequences: a developer who upgrades Claude Code past 2.1.329 gets the
new mode at their next `keel init`, `keel new` or `keel doctor --fix`, not automatically
(ADR-0019).

## Self-review

1. Every component names requirements from the PRD. 2. Every requirement appears in section 10.
3. Each critical path has its failure branches; every failure mode says which way it fails. 4. Two
material decisions, ADR-0018 and ADR-0019, both in the header. 5. No library version is named.
6. The mermaid blocks use flowchart and sequenceDiagram syntax only. 7. The stack is named in
section 4 and unchanged.
