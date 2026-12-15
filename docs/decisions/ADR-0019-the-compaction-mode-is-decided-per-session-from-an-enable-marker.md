# ADR-0019: The compaction mode is decided per session, from an enable marker and the session's start

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-14 |
| Deciders | Bernard Tebandeke, accepted 2026-12-14 |
| Requirements | FR-12, FR-15 of `docs/prd/auto-compact-retires-handoff.md`; CON-06 |
| Supersedes | none |

## Context

ADR-0018's new mode applies only on Claude Code 2.1.329 or later. A hook cannot learn the version
itself: `claude --version` can take 5 seconds, and a cached turn must read nothing new. And probe
P22 showed that writing `autoCompactWindow` while a session runs switches that session to a 1M
window until it restarts, so a session started before the write would compact near 967K with no
stop if it took the new mode. The dominant force: the mode must be fixed per session at its start,
not per project.

## Decision

The command that writes the window (`keel init`, `keel upgrade`, `keel doctor --fix`) checks the
version, as doctor already does, and on 2.1.329 or later writes an enable marker, `<epoch> <version>`,
to `$XDG_STATE_HOME/keel/auto-compact/<cwd>` (else under `~/.local/state`), keyed as `handoff-seen`
is. On a session's first event, `lib/context_watch.py` decides its mode: new when the marker exists
and the transcript's first timestamp is at or after the marker's time, and `KEEL_CONTEXT_HANDOFF` is
not `on`; old otherwise, including whenever anything cannot be read. The answer is stored in the
session's `mode` state file and never revisited. `keel doctor` removes the marker when the version
falls below 2.1.329.

## Alternatives considered

### A: The version doctor caches, plus the settings file's modification time

Two signals to keep in step, and any edit to `.claude/settings.local.json`, such as a permission
added by Claude Code itself, would read as a window write and put the next sessions into the old
mode for no reason.

### B: The event's `context_window_size` as a "new enough" signal

No state at all, but the field arrives only from 2.1.345, so 2.1.329 to 2.1.344 would never get the
new mode, and nothing in it tells a session started before the write from one started after, which
is the case CON-06 makes dangerous.

### C: A profile key set per project

`.keel/profile.json` is committed and shared, while the Claude Code version and the window are per
developer. One developer's upgrade would switch the mode for a teammate still on 2.1.300.

## Consequences

- A session never changes mode while it runs, matching how its real window behaves.
- A developer who upgrades Claude Code gets the new mode only at their next enabling command; doctor
  says so.
- A downgrade leaves new sessions in the new mode until doctor next runs.
- Any unreadable input decides the old mode, which keeps the stop: the safe direction.

## Amended

2026-12-14, by Bernard, before any code: keel has no `upgrade` command and `keel doctor` had no
`--fix`. The enabling commands are `keel init`, `keel new` and a new `keel doctor --fix`, which
makes only this repair. Where the Decision above says `keel upgrade`, read `keel new`.

2026-12-14, by Bernard, after the plan review and before any code: **the session's start is the
Claude Code process's start, not the transcript's first timestamp.** A process started before the
window was written keeps the 1M window it switched to (P22) across `/clear`, which starts a new
transcript in the same process, and across a session left idle at its first prompt, whose transcript
is created only then; keyed on the transcript, both would take the new mode and compact near 967K
with no stop. Hooks receive `CLAUDE_PID`, the Claude Code process, whose start `ps -o lstart=` gives
(probe P25). The mode is new when the marker's time is strictly before that start (the start is to the
second, so a process started in the marker's own second may have begun before the write, and is
old); no `CLAUDE_PID`, or a
start that cannot be read, decides the old mode. The marker is keyed on the project's real path
(`pwd -P`, `os.path.realpath`), so a symlinked path or a session started in it reads the same marker.
