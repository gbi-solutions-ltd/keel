# ADR-0018: On Claude Code 2.1.329 and later, compaction replaces the stop and the handoff

| | |
|---|---|
| Status | proposed |
| Date | 2026-12-14 |
| Deciders | Bernard Tebandeke (asked for it 2026-12-14; acceptance pending) |
| Requirements | FR-03, FR-04, FR-05, FR-06, FR-07 of `docs/prd/auto-compact-retires-handoff.md` |
| Supersedes | none; reverses, for supporting versions only, the stop-and-handoff premise of the context watchdog in `docs/05-token-and-memory-design.md` |

## Context

docs/05's watchdog rests on one premise: compaction arrives without warning and rewrites the
session's memory, so keel stops the session near 85% of its window and has it write
`.keel/handoff.md` first. Five mechanisms exist to keep that file honest (the `session:` line, the
stop marker, the `handoff-seen` marker, PreCompact's keep-or-replace rule, the doctor's ignored
check), and the file itself is a risk docs/05 names: a git-ignored file that once held six decisions
recorded nowhere else.

Claude Code now lets a project set where compaction fires (`autoCompactWindow`, honoured in project
settings in pre-warmed sessions from 2.1.329), lets a PreCompact hook instruct the summary (probe
P23: it reaches automatic compactions), and lets tool events carry context without blocking (P24).
The dominant force: the stop interrupts work to protect against a compaction that can now be
placed, shaped and announced instead.

## Decision

On Claude Code 2.1.329 and later, in a session started after keel enabled the mode (ADR-0019), keel
sets a 300000 auto-compact window where the developer has none, warns once per compaction cycle at
70% of the compaction point to move durable decisions to their real homes (an ADR under
`decisions/`, everything else to its artifact), instructs the compaction summary, restores a plan
run's place afterwards, and never stops the session or writes a handoff. Older versions, and
sessions started before the mode was enabled, keep the stop and handoff exactly as after PR #24.

## Alternatives considered

### A: Keep the stop and handoff everywhere

Costs every long session a stop at 85% of its compaction point and a written file whose durable
content must be moved by hand later; the five mechanisms above stay. It loses because the stop's
only purpose, protecting against an unannounced compaction, is met by the warning plus the summary
instructions, without interrupting the work.

### B: Keep the handoff file, drop only the stop

PreCompact would still write `.keel/handoff.md` without a stop. It keeps the file's risk (durable
content in an ignored file) and its five mechanisms, and Claude Code's own summary already carries
what the mechanical render held. It loses on cost for no protection the summary instructions lack.

### C: Retire the stop and handoff for every version

Older versions compact at a window keel cannot set, without the instructions reaching the summary
in every case keel has probed. It loses on FR-06: those sessions would compact unannounced.

## Consequences

- A session in the new mode is never denied a tool call for context size.
- The rule "anything durable moves to its real home" moves from the handoff's discard step
  (`context-budget` step 7) to the warning, before compaction rather than after.
- keel carries two modes until the oldest supported Claude Code reaches 2.1.329; raising keel's
  minimum to 2.1.329 would let the old mode be removed by a later ADR.
- A developer can return to the old mode with `KEEL_CONTEXT_HANDOFF=on`.
