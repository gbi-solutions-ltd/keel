# PRD: context-watch measures against the auto-compact window

| | |
|---|---|
| Status | approved |
| Mode | from-idea |
| Author | Bernard, with Claude |
| Date | 2026-12-13 |
| Derived from | This conversation: the Claude Code 2.1.330 to 2.1.346 changelog review, and the `keel:debug` investigation that followed it |
| Approved by | Bernard, 2026-12-13. Revised 2026-12-14 after the probes in section 14, which Bernard chose to fix in PR #24: FR-01, FR-04, FR-05, CON-03 and A2 amended, FR-10 to FR-12 added |

> Requirement IDs are permanent. `write-user-stories` and `write-plan` trace to them.
> Retire an ID rather than renumbering.

## 1. Executive summary

keel's context watchdog has stopped working on 1M-window sessions. Claude Code 2.1.334 moved
auto-compaction on most 1M models to a window near 400K tokens, and every compaction since has
happened at about 367K. The watchdog still measures against the model's full window, so it would
warn at 700K and stop at 850K, and compaction always comes first. This PRD makes the watchdog
measure against the window that compaction actually uses. It also keeps `gates.context_window`
meaning what it means today. It is for anyone running keel in Claude Code, and it matters now because
the handoff the stop exists to produce has not been written before a single compaction since
3 December.

## 2. Problem statement

**What happens.** Across three keel projects on this machine, 22 auto-compactions happened between
2026-12-03 and 2026-12-13, all on `claude-opus-5-5` and all at 232K to 373K tokens, most at about
367K. 21 of them had no context-watch warning before them. The one that did (one project,
2026-12-10T14:04) was in a project with no `gates.context_window` at that time, where the watchdog
assumed a 200K window and fired at 71% of it, about 142K. The project's profile was raised to 500000
the next day, and it has not fired since.

**Why.** `window_for` (`lib/context_watch.py#def window_for(`) returns the model's full window, and
`hook()` takes the warn and stop percentages of that. On `claude-opus-5-5` the model string carries
no `1m` marker, so below 200K tokens the window is 200K (or the configured floor), and once a session
passes 200K, observation raises it to `LONG_WINDOW`, 1,000,000. From then on, 70% is 700K and 85%
is 850K. Claude Code compacts at its auto-compact window instead, which since 2.1.334 is near 400K on
most 1M models ("rolling out", per the 2.1.334 changelog entry). The full window is not the limit a
session runs into any more; the auto-compact window is.

**What Claude Code exposes.** Since 2.1.345, tool, permission and Stop hooks receive
`model` and `context_window.context_window_size`. A real PreToolUse payload captured on 2026-12-13
(Claude Code 2.1.346, `claude-opus-5-5`) carries `"context_window": {"context_window_size": 1000000}`:
the full window, not the auto-compact one. The 2.1.336 changelog entry on the status line confirms
the field is the full window ("for the full window, use `total_input_tokens / context_window_size`").
No hook field names the auto-compact window. It can be read from:

- `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, which accepts `k` and `M` suffixes, such as `400k`;
- `autoCompactWindow` in Claude Code's settings files;
- a past compaction: the transcript records each one with `compactMetadata.preTokens`, the occupancy
  at which it happened.

None of these is set on this machine (`autoCompactWindowsCache` in `~/.claude.json` is `null`), so
the 400K default is what applies here.

**What the floor did not cause.** `gates.context_window` is a floor on the full window, and once a
session passes 200K, observation raises the window past any floor below 1M. That is correct for the
full window, which really is 1M. The defect is measuring against the full window, not the floor.

## 3. Goals and non-goals

**Goals**

- On a 1M session in Claude Code's current default, the warning and the stop come before
  auto-compaction, not after.
- A session that sets its own auto-compact window gets thresholds taken of that window.
- No profile needs editing: every existing `gates.context_window` value keeps its meaning.

**Non-goals**

- Changing the warn and stop percentages, 70 and 85, or the profile keys that move them.
- Changing what the stop does: which tools it denies, the handoff it asks for, or when it lifts.
- Changing how occupancy is counted from the transcript.
- Detecting whether auto-compaction is switched off. See A4 and Out of scope.

## 4. Users and personas

| Who | What they are trying to do | What they know |
|---|---|---|
| A developer in a long session | Not lose their reasoning to a compaction mid-task | Only what the watchdog tells them, when it fires |
| A developer who set `/autocompact` or `CLAUDE_CODE_AUTO_COMPACT_WINDOW` | Compact earlier or later than the default | Their own setting, not keel's internals |
| The watchdog, as a consumer of the hook event, settings and transcript | Decide whether to stay silent, warn or stop | The event payload, the environment, the settings files, the transcript, the profile |
| `keel doctor` | Report the window the watchdog will measure against, and where it came from | The profile, the environment and the settings files; not a session's transcript |

## 5. Functional requirements

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-01 | The warn and stop thresholds must be taken as percentages of the measurement window, which is the point where Claude Code compacts (FR-10): the smaller of the full window (FR-02) and the auto-compact window (FR-04), less the compaction buffer. | confirmed | Option A, approved by Bernard 2026-12-13 |
| FR-02 | The full window must be the event's `context_window.context_window_size` when the event carries a positive integer there, and otherwise what `window_for` gives today from the model string, observation and `gates.context_window`. | inferred | The 2.1.345 payload field, seen in the 2026-12-13 probe. It is the full window, so it replaces a guess with a fact where it is present |
| FR-03 | A full window read from an event (FR-02) must be remembered for the session, so an event without the field, such as `UserPromptSubmit`, uses it too. | inferred | The 2.1.345 entry names tool, permission and Stop hooks only; `UserPromptSubmit` also runs this hook (`hooks/hooks.json`). Without this, a 1M session under 200K tokens would read a 200K window on prompts and a 1M one on tool calls |
| FR-04 | The auto-compact window must be the first of these that gives a positive number: `CLAUDE_CODE_AUTO_COMPACT_WINDOW`; `autoCompactWindow` from `.claude/settings.local.json`, then `.claude/settings.json` in the project, then the user settings file (`settings.json` in `$CLAUDE_CONFIG_DIR` where that variable is set, otherwise in the `.claude` directory under `HOME`), each file's own per-model value (FR-11) before its top-level one; the largest `compactMetadata.preTokens` among the automatic compactions (`trigger` `auto`) recorded in the session's transcript; 400000 when the full window is 1,000,000 or more; otherwise the full window. | confirmed | Order from the approved Option A. The 400000 default chosen by Bernard 2026-12-13 over "the full window". Settings-file precedence (local, project, user) is Claude Code's own and is `inferred` |
| FR-05 | Each source must accept what Claude Code accepts from it, and skip what it ignores, so the next source in FR-04 is used. `CLAUDE_CODE_AUTO_COMPACT_WINDOW`: a plain integer or the `k` and `M` suffixes, case-insensitive (`400k` is 400000), with a value below 100000 read as 100000. `autoCompactWindow`, top-level or per model: a JSON number with no fractional part, 100000 or more (`300000` and `300000.0`); a string (`"300k"`, `"300000"`, `"auto"`), a fraction (`300000.7`) or a value below 100000 is skipped. Every value is capped at the full window. | inferred | Revised 2026-12-14 from probes P1 to P12 and P19 (section 14); was: settings accept the variable's forms, which P3 and P4 falsified |
| FR-06 | `KEEL_CONTEXT_WINDOW` must remain the measurement window when set, used as set subject only to the existing 1,000,000 bound, and override FR-01 to FR-05. | confirmed | Its approved meaning in `docs/prd/context-window-at-init.md` FR-02 and FR-03: the deliberate override, which the test suite relies on |
| FR-07 | `gates.context_window` must keep its meaning: a floor on the full window. No existing profile is edited, and no `SCHEMA_VERSION` change. | confirmed | Bernard, 2026-12-13, "Keep: full-window floor" |
| FR-08 | `keel doctor` must report the auto-compact window it can see and its source (the variable, a named settings file, or the default), and say that a session's own compaction can lower it further. | inferred | The existing doctor window report (`bin/keel#context watchdog available`) names a window and a source; under FR-01 that window is no longer the one the thresholds use |
| FR-10 | The compaction buffer is 33000 tokens: Claude Code compacts when the context reaches the window less the buffer. The measurement window is the full or auto-compact window less 33000, except where FR-04 took it from a recorded compaction, whose `preTokens` is already the point it fired at, and except `KEEL_CONTEXT_WINDOW`, used as set (FR-06). Examples: no setting on a 1M session, 367000; `/autocompact 200k`, 167000; a 200K session, 167000. | inferred | Probe P13 and the buffer line under section 14's table: `/context` shows a 33k autocompact buffer at every window probed, and every recorded compaction under a 400K window fired near 367K. Added 2026-12-14, decided by Bernard (fix in PR #24) |
| FR-11 | A per-model `autoCompactWindow`, `modelSettings.<key>.autoCompactWindow`, must be read where `<key>` names the session's model: equal to the transcript's model id ignoring case and a `[1m]` tag, or a family alias (`opus`, `sonnet`, `haiku`, `fable`) that the model id names as `claude-<alias>-`. A per-model value Claude Code would skip (FR-05) falls through to the same file's top-level value. Where the model is unknown, per-model values are not read. Where two keys match, the exact id wins. | inferred | `/autocompact` saves per model (2.1.288). Probes P7 and P14 to P19. Added 2026-12-14, decided by Bernard (fix in PR #24); the tie between keys is unprobed |
| FR-12 | `keel doctor` must name each per-model auto-compact value it finds, with its key and file, and give the compaction point (FR-10) beside the window it reports for a 1M session. | inferred | FR-08 extended to FR-10 and FR-11. Added 2026-12-14 |
| FR-09 | Every place that documents which window the thresholds are taken of must say what FR-01 to FR-07 define: `window_for`'s docstring, the `gates.context_window` description in `templates/profile.schema.json` with `docs/profile-keys.md` regenerated from it, the doctor messages, and the watchdog section of `docs/05-token-and-memory-design.md`. | inferred | The project's rule that a change lands with the documents it makes wrong (`CLAUDE.md`, "Docs are part of the gate") |

## 6. Non-functional requirements

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| NFR-01 | Settings files and the transcript's compaction records must be read only when the measurement is not served from the existing cache, so a cached turn costs what it costs today. | inferred | `_cached_measure` and the bash shortcut in `hooks/context-watch` exist so an ordinary turn reads nothing |
| NFR-02 | The cache line must stay `ts tok win`, three integers, with `win` the measurement window, so the bash shortcut in `hooks/context-watch` needs no change. | inferred | `hooks/context-watch`, "The same \"ts tok win\" line" |
| NFR-03 | A missing, unreadable or malformed settings file must be skipped silently, as an absent one is; it must never stop the hook or write to stderr. | inferred | CON-05 of the 2026-08-18 PRD: the watchdog is advisory and fails silently |
| NFR-04 | The test suite must never read the real user's settings file or environment variables: every test that reaches FR-04 sets `HOME` and the variable explicitly. | author-added | A test that passes or fails according to the machine it runs on proves nothing |
| NFR-05 | An existing assertion in `tests/test-context-watch.sh` that changes result under FR-01 must be changed in the same commit with its reason given, and none may be deleted to make the suite pass. | author-added | Fixtures that configure 500000 or 1000000 now measure against 400000 by default |

## 7. Constraints

| ID | Constraint | Imposed by |
|---|---|---|
| CON-01 | No hook event names the auto-compact window. It has to be inferred from settings, the environment, or a past compaction. | The 2026-12-13 probe, and the 2.1.345 changelog entry naming only `context_window_size` |
| CON-02 | Claude Code's 400K default is "rolling out". An account it has not reached still compacts at the full window, and its sessions will be warned at 280K and stopped at 340K, earlier than they need. The first compaction in such a session does not happen before the stop, so FR-04's `preTokens` source cannot correct it in that session. | The 2.1.334 changelog entry |
| CON-03 | Compaction fires 33000 tokens below the window it is configured at (FR-10), whatever that window is. Taking the thresholds of the window itself put the stop past the compaction for any window under about 220K (85% of 200K is 170K, compaction is at 167K), so they are taken of the compaction point. | The 22 compaction records; probe P13 and the buffer line in section 14. Revised 2026-12-14 |

## 8. Observed but not required

| Behaviour | Why it is not a requirement |
|---|---|
| Once a session passes 200K, `window_for` raises the window to 1M past any configured floor | Correct for the full window, which FR-07 keeps. It only silenced the watchdog because the thresholds were taken of the full window, which FR-01 ends |
| A project with no `gates.context_window` warns at 140K on a 1M session | The residual error recorded in `window_for` when the model string has no `1m` marker. FR-02 removes it on tool events, and FR-03 carries the fix to prompts |

## 9. Success metrics

The test suite is the measure, as in the 2026-08-18 PRD. All of:

| Measure | Source | Target |
|---|---|---|
| A 1M session at 300K tokens with no auto-compact setting is warned | New assertion in `tests/test-context-watch.sh` | Passes |
| A 1M session at 345K tokens with no auto-compact setting is stopped | New assertion, same file | Passes |
| `CLAUDE_CODE_AUTO_COMPACT_WINDOW=600k` moves the stop to 510K | New assertion, same file | Passes |
| `autoCompactWindow` in each of the three settings files is read, in FR-04's order | New assertions, same file | Passes |
| A transcript recording an automatic compaction at 250K measures the rest of the session against 250K | New assertion, same file | Passes |
| A manual `/compact` at 120K leaves the window unchanged | New assertion, same file | Passes |
| `KEEL_CONTEXT_WINDOW` still overrides everything | Existing assertions, same file | Pass |
| A `UserPromptSubmit` after a PreToolUse that carried `context_window_size` uses the same window | New assertion, same file | Passes |
| `keel doctor` names the auto-compact window and its source | New assertion in `tests/test-keel.sh` | Passes |
| Whole suite and lint | `tests/run-tests.sh`, the profile's lint command | Pass |

No live-session measurement is claimed, as before: the suite cannot prove what Claude Code sends.
The 2026-12-13 probe is the evidence for the payload's shape.

## 10. Milestones

Unknown, needs a decision. It ships in the next keel release after it merges.

## 11. Out of scope

| Excluded | Why |
|---|---|
| Detecting that auto-compaction is switched off | No documented setting name was found to read (A4). `KEEL_CONTEXT_WINDOW` is the override for such a session |
| `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` | It moves where compaction fires within the window. The default 85% stop is already below the observed trigger (CON-03); reading it is a separate change if a user needs it |
| A subagent's own `autoCompactWindow` | The hook already does nothing for a subagent (`hook()`, "A subagent is left alone") |
| Changing the percentages, the stop's behaviour or the handoff | Non-goals, section 3 |

## 12. Assumptions

| # | Assumption | Falsified if | Checked |
|---|---|---|---|
| A1 | A hook process sees `CLAUDE_CODE_AUTO_COMPACT_WINDOW` when the session does, including when it is set through a settings file's `env` block | Claude Code strips it from hook environments | Yes, 2026-12-13: a probe with `"env": {"CLAUDE_CODE_AUTO_COMPACT_WINDOW": "500k"}` in `--settings` saw `500k` in the PreToolUse hook's environment |
| A2 | `autoCompactWindow` in settings is a number or a suffixed string of the same form as the variable | It is an object or another form | Partly falsified, 2026-12-14: a number is used, a string of any form is ignored (P3, P4, P8). FR-05 revised |
| A3 | For an automatic compaction, `compactMetadata.preTokens` is the occupancy at which it fired. A manual `/compact` records the occupancy where the person chose to compact, which says nothing about the window, so FR-04 reads automatic ones only | It means something else | Yes, against 22 records: it matches the last assistant turn's measured tokens within 1% in every one but one (374,176 against 359,328) |
| A4 | Auto-compaction switched off is rare among keel users | Many users switch it off | No |
| A6 | The 33000 buffer is fixed across the Claude Code versions keel supports (2.1.302 and later) | An older version compacts at another distance from the window | No: probed on 2.1.346 only. Older sessions' records show 367K under 400K |
| A7 | A per-model value whose key matches no model the session uses is ignored, and an unreadable per-model value falls through to the top-level one | Claude Code treats either differently | Partly: P19 for the fall-through |
| A5 | 400K stays Claude Code's default for 1M models | The default moves again | No. FR-04 makes the default one constant, so a move is one edit |

## 13. Open questions

| # | Question | Needs | Blocks |
|---|---|---|---|
| Q1 | ~~What does `gates.context_window` mean afterwards?~~ **Answered 2026-12-13: it stays a floor on the full window.** Now FR-07 | Answered | Was: FR-01 |
| Q2 | ~~With no setting and no compaction yet, what auto-compact window does a 1M session assume?~~ **Answered 2026-12-13: 400000.** Now FR-04, CON-02 | Answered | Was: FR-04 |
| Q3 | ~~Does FR-04 read the most recent automatic compaction or the largest?~~ **Answered 2026-12-13, after approval: the largest.** Automatic compactions fired at 232K, 248K and 312K in sessions whose others fired near 367K, and compaction never fires above the window, so the largest seen is the closest lower bound. FR-04 amended; the option not taken was "most recent" | Answered | Was: FR-04 |

## 14. Probes, 2026-12-14

Claude Code 2.1.346, model `claude-opus-5-5` (1M), run as `claude -p /context` in a throwaway
repository, reading the `Tokens: <used> / <window>` and `Autocompact buffer` rows. Settings files
named are the project's own unless the row says otherwise; the user file was an empty
`CLAUDE_CONFIG_DIR` except in P7.

| # | Configured | Window shown |
|---|---|---|
| P1 | nothing | 1m |
| P2 | local `autoCompactWindow: 300000` | 300k |
| P3 | local `"300k"` | 1m (ignored) |
| P4 | local `"300000"` | 1m (ignored) |
| P5 | local `300000.0` | 300k |
| P6 | local `300000.7` | 1m (ignored) |
| P7 | user per-model `claude-opus-5-5: 250000`, local top-level `300000` | 300k: a local top-level value beats the person's own per-model choice |
| P8 | local `"auto"` | 1m |
| P9 | local `99999`; local `100000` | 1m (ignored); 100k |
| P10 | variable `50k` or `50000` | 100k (raised to the minimum) |
| P11 | variable `2M` | 1m (capped) |
| P12 | variable `350k`, local `300000` | 350k |
| P13 | `CLAUDE_CODE_DISABLE_1M_CONTEXT=1` | 200k, buffer 33k |
| P14 | local `300000`, project top-level `250000` | 300k |
| P15 | local `300000`, project per-model `250000` | 300k |
| P16 | local per-model `280000` and top-level `300000` | 280k |
| P17 | local per-model key `Claude-Opus-5-5` or `claude-opus-5-5[1m]` | 250k (matched) |
| P18 | local per-model key `opus` | 250k (matched) |
| P19 | local per-model `"250k"`; per-model `90000` with top-level `300000` | 1m (ignored); 300k (fell through) |

| P20 | local `100000`, `200000` and `400000` in turn | 100k, 200k, 400k; buffer 33k at each |

The autocompact buffer was 33k at every window shown: 100k, 200k, 300k and 400k (P2, P20), 1m (P1)
and the 200k of P13.

P1 shows 1m, not the 400k default FR-04 assumes, although this account's own interactive sessions
compacted near 367K in all 22 records. Either `/context` in print mode does not show the rolled-out
default, or print-mode sessions do not get it (CON-02's rollout). The 400000 default and FR-10's
367000 for a 1M session with nothing set therefore rest on the 22 compaction records, not on these
probes.
