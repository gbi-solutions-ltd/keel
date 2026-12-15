# Stories: context-watch measures against the auto-compact window

| | |
|---|---|
| Derived from | `docs/prd/context-watch-compact-window.md`, PRD status `approved` (Bernard, 2026-12-13) |
| Date | 2026-12-13 |
| Stories | 6 (build: 5, verify: 0, fix: 1, decide: 0) |
| Coverage | 14 of 14 requirements covered. See the table at the end |

> Story IDs are permanent. Plans trace to them. Retire rather than renumber.

Eight requirements are `inferred` (FR-02, FR-03, FR-05, FR-08, FR-09, NFR-01, NFR-02, NFR-03) and two
are `author-added` (NFR-04, NFR-05); every story that satisfies one says so. FR-04's settings-file
order is `inferred` within a `confirmed` requirement. Nothing is disputed and no question is open, so
there is no `decide` story.

**Order and critical path.** S-01 changes what the thresholds are taken of and carries the default,
which alone ends the silence on this machine. S-02, S-03 and S-04 each add one source and can run in
any order after it. S-05 needs S-02's sources to report. S-06 restates the documents last. The
critical path is **S-01 → S-02 → S-05 → S-06**.

## Epic E-01: the watchdog fires before compaction

**Goal:** a 1M session is warned and stopped before Claude Code compacts it, at its own auto-compact
window where it sets one.
**Requirements:** FR-01 to FR-09, NFR-01 to NFR-05
**Stories:** S-01 to S-06
**Ships when:** all six pass, the full suite and lint pass, and a replay of a 367K transcript with no
settings is stopped.

### S-01 Take the thresholds of the auto-compact window, with the 400K default

| | |
|---|---|
| Kind | fix |
| Satisfies | FR-01, FR-04 (default and full-window branches), FR-06, FR-07, NFR-02, NFR-04, NFR-05 |
| Size | M |
| Depends on | none |
| Status of requirement | FR-01 confirmed, FR-04 confirmed, FR-06 confirmed, FR-07 confirmed, NFR-02 inferred, NFR-04 author-added, NFR-05 author-added |

**As a** developer in a long 1M session
**I want** the warning and the stop to come before auto-compaction
**So that** the handoff is written while the reasoning it records is still in context

**Acceptance criteria**

```gherkin
Scenario: a 1M session past the warn line is warned
  Given a transcript on claude-opus-5-5 at 300000 tokens, no auto-compact variable or setting, HOME empty
  When the hook answers a UserPromptSubmit
  Then it warns at 75% of a 400000 window

Scenario: a 1M session past the stop line is stopped
  Given the same session at 345000 tokens
  When the hook answers a PreToolUse for Bash
  Then the call is denied with the stop instruction

Scenario: a 200K session keeps its own window
  Given a transcript at 150000 tokens whose full window is 200000
  When the hook answers a UserPromptSubmit
  Then it warns at 75% of a 200000 window

Scenario: KEEL_CONTEXT_WINDOW still wins
  Given KEEL_CONTEXT_WINDOW=1000000 and a transcript at 345000 tokens
  When the hook answers a PreToolUse for Bash
  Then it allows the call

Scenario: the cache keeps its shape
  Given a measurement was taken
  Then the cache file holds three integers, ts tok win, with win the measurement window
```

**Notes:** `fix`, because `window_for` exists and its result contradicts FR-01. Existing assertions
in `tests/test-context-watch.sh` that configure 500000 or 1000000 may change result; NFR-05 says each
is changed with its reason, never deleted. `gates.context_window` keeps its meaning (FR-07), so its
existing floor assertions stand. Provisional only in NFR-02.

### S-02 Read the auto-compact window from the variable and the settings files

| | |
|---|---|
| Kind | build |
| Satisfies | FR-04 (variable and settings sources), FR-05, NFR-01, NFR-03, NFR-04 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | FR-04 confirmed (settings-file order inferred), FR-05 inferred, NFR-01 inferred, NFR-03 inferred, NFR-04 author-added |

**As a** developer who set `/autocompact` or `CLAUDE_CODE_AUTO_COMPACT_WINDOW`
**I want** the watchdog to take its thresholds of my window
**So that** it stops me before my compaction, not Claude Code's default one

**Acceptance criteria**

```gherkin
Scenario: the variable with a suffix
  Given CLAUDE_CODE_AUTO_COMPACT_WINDOW=600k and a 1M session at 515000 tokens
  When the hook answers a PreToolUse for Bash
  Then the call is denied with the stop instruction

Scenario: settings files in order
  Given autoCompactWindow 300000 in .claude/settings.local.json, 500000 in .claude/settings.json and 700000 in HOME/.claude/settings.json
  Then the measurement window is 300000
  And with the local file removed it is 500000
  And with the project file also removed it is 700000

Scenario: the variable beats the settings
  Given CLAUDE_CODE_AUTO_COMPACT_WINDOW=250000 and autoCompactWindow 500000 in .claude/settings.json
  Then the measurement window is 250000

Scenario: an unusable value is skipped
  Given CLAUDE_CODE_AUTO_COMPACT_WINDOW=lots and autoCompactWindow "1M" in .claude/settings.json
  Then the measurement window is 1000000 bounded by the full window

Scenario: a malformed settings file is silent
  Given .claude/settings.json holds "{not json"
  When the hook runs
  Then it exits 0 with nothing on stderr and uses the next source

Scenario: a cached turn reads no settings
  Given a measurement cached under 20 seconds ago
  When the hook runs again
  Then no settings file is opened
```

**Notes:** the PRD's A1 (a hook sees the variable) was confirmed by a probe on 2026-12-13, and A2
(a numeric `autoCompactWindow` is accepted) in part.

### S-03 Learn the window from the session's automatic compactions

| | |
|---|---|
| Kind | build |
| Satisfies | FR-04 (transcript source), NFR-01 |
| Size | S |
| Depends on | S-01 |
| Status of requirement | FR-04 confirmed, NFR-01 inferred |

**As a** developer on an account whose compaction does not match keel's default
**I want** the watchdog to learn the window from the compaction it has already seen
**So that** the rest of the session is measured against the real figure

**Acceptance criteria**

```gherkin
Scenario: an automatic compaction sets the window
  Given a 1M transcript recording an automatic compaction with preTokens 250000, then 180000 tokens since
  When the hook answers a UserPromptSubmit
  Then it warns at 72% of a 250000 window

Scenario: the largest automatic compaction wins
  Given automatic compactions at 367000 and then 232000
  Then the measurement window is 367000

Scenario: a manual compaction is ignored
  Given only a manual compaction with preTokens 120000
  Then the measurement window is 400000

Scenario: the settings beat the transcript
  Given autoCompactWindow 500000 in .claude/settings.json and an automatic compaction at 367000
  Then the measurement window is 500000
```

### S-04 Use the full window the event reports, and remember it

| | |
|---|---|
| Kind | build |
| Satisfies | FR-02, FR-03, NFR-02 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | FR-02 inferred, FR-03 inferred, NFR-02 inferred |

**As a** developer on a 1M session whose model string carries no `1m` marker
**I want** the watchdog to use the window Claude Code reports
**So that** it is not warned at 140K of a guessed 200K window

**Acceptance criteria**

```gherkin
Scenario: the event's window is used
  Given a PreToolUse for Bash carrying context_window_size 1000000 and a transcript at 150000 tokens
  Then the measurement window is 400000 and the call is allowed silently

Scenario: a prompt uses the remembered window
  Given that PreToolUse was answered first in the same session
  When a UserPromptSubmit arrives with no context_window field at 150000 tokens
  Then the measurement window is 400000 and nothing is printed

Scenario: an event without the field and nothing remembered
  Given a UserPromptSubmit with no context_window field and no earlier event
  Then the full window is what window_for gives from the model, observation and gates.context_window

Scenario: an unusable field is ignored
  Given context_window_size is "big" or 0
  Then the full window is what window_for gives
```

**Notes:** remembered under the session's state directory as the stop marker and measurement are,
so a session id cannot name a path outside it.

### S-05 `keel doctor` names the auto-compact window and its source

| | |
|---|---|
| Kind | build |
| Satisfies | FR-08 |
| Size | S |
| Depends on | S-02 |
| Status of requirement | FR-08 inferred |

**As a** developer checking a project's setup
**I want** doctor to say which auto-compact window the watchdog will measure against
**So that** I can tell why it fires where it does

**Acceptance criteria**

```gherkin
Scenario: the default
  Given no variable and no autoCompactWindow in any settings file
  When keel doctor runs
  Then it reports an auto-compact window of 400000 on 1M models, from Claude Code's default, and says a session's own compaction can lower it

Scenario: a settings file
  Given autoCompactWindow 300000 in .claude/settings.json
  Then it reports 300000 and names .claude/settings.json

Scenario: the variable
  Given CLAUDE_CODE_AUTO_COMPACT_WINDOW=600k in the shell
  Then it reports 600000 and names the variable
```

### S-06 The documents say which window the thresholds are taken of

| | |
|---|---|
| Kind | build |
| Satisfies | FR-09 |
| Size | S |
| Depends on | S-01, S-02, S-03, S-04, S-05 |
| Status of requirement | FR-09 inferred |

**As a** reader of keel's docs or schema
**I want** them to say the thresholds are taken of the smaller of the full and auto-compact windows
**So that** what I read matches what the watchdog does

**Acceptance criteria**

```gherkin
Scenario: every site restated
  Given window_for's docstring, the gates.context_window description in templates/profile.schema.json, docs/profile-keys.md, the doctor's auto-compact line and docs/05-token-and-memory-design.md
  Then each states that the thresholds are taken of the smaller of the full window and the auto-compact window
  And docs/profile-keys.md matches tests/generate-profile-keys.sh output exactly

Scenario: the record is current
  Given CHANGELOG.md
  Then its Unreleased section has one line for this change
```

### S-07 Read each source as Claude Code reads it

| | |
|---|---|
| Kind | fix |
| Satisfies | FR-05 |
| Size | S |
| Depends on | S-02 |
| Status of requirement | FR-05 inferred (revised 2026-12-14 from the PRD's section 14 probes) |

**As a** developer whose settings hold a value Claude Code ignores
**I want** the watchdog to ignore it too
**So that** it measures against the window my session actually compacts at

**Acceptance criteria**

```gherkin
Scenario: a string in a settings file is skipped
  Given autoCompactWindow "300k" in .claude/settings.local.json and nothing else
  Then the auto-compact window of a 1M session is the 400000 default

Scenario: a whole float is read
  Given autoCompactWindow 300000.0 in .claude/settings.local.json
  Then the auto-compact window is 300000

Scenario: a fraction or a value under the minimum is skipped
  Given autoCompactWindow 300000.7, or 99999, in .claude/settings.local.json and 500000 in .claude/settings.json
  Then the auto-compact window is 500000

Scenario: the variable under the minimum is raised
  Given CLAUDE_CODE_AUTO_COMPACT_WINDOW=50k
  Then the auto-compact window is 100000
```

### S-08 Read the window saved per model

| | |
|---|---|
| Kind | fix |
| Satisfies | FR-04 (per-model values), FR-11, FR-12 (per-model values) |
| Size | M |
| Depends on | S-07 |
| Status of requirement | FR-04 confirmed (per-model order inferred), FR-11 inferred, FR-12 inferred |

**As a** developer who set `/autocompact`, which saves per model
**I want** the watchdog to see that choice
**So that** the stop comes before my compaction

**Acceptance criteria**

```gherkin
Scenario: a per-model value in the user settings
  Given modelSettings {"claude-opus-5-5": {"autoCompactWindow": 250000}} in the user settings file and a claude-opus-5-5 transcript
  Then the auto-compact window is 250000

Scenario: a file's per-model value beats its top-level one
  Given modelSettings claude-opus-5-5 280000 and autoCompactWindow 300000 in .claude/settings.local.json
  Then the auto-compact window is 280000

Scenario: a nearer file's top-level value beats a farther per-model one
  Given autoCompactWindow 300000 in .claude/settings.local.json and modelSettings claude-opus-5-5 250000 in the user settings file
  Then the auto-compact window is 300000

Scenario: keys match as Claude Code matches them
  Given a per-model key "Claude-Opus-5-5", "claude-opus-5-5[1m]" or "opus"
  Then it applies to a claude-opus-5-5 transcript
  And a key "sonnet" does not

Scenario: an unusable per-model value falls through
  Given modelSettings claude-opus-5-5 90000 and autoCompactWindow 300000 in one file
  Then the auto-compact window is 300000

Scenario: doctor names a per-model value
  Given modelSettings claude-opus-5-5 250000 in .claude/settings.json
  When keel doctor runs
  Then a line names claude-opus-5-5, 250000 and .claude/settings.json
```

### S-09 Take the thresholds of the point where compaction fires

| | |
|---|---|
| Kind | fix |
| Satisfies | FR-01 (revised), FR-10, FR-12 (compaction point), FR-09 |
| Size | M |
| Depends on | S-08 |
| Status of requirement | FR-01 confirmed (revised 2026-12-14), FR-10 inferred, FR-12 inferred, FR-09 inferred |

**As a** developer with a window under about 220K
**I want** the stop to come before compaction
**So that** the watchdog still has a chance to act

**Acceptance criteria**

```gherkin
Scenario: a 1M session with no setting
  Given a 1M session with no setting and no compaction
  Then the measurement window is 367000, warned from 256900 and stopped from 311950

Scenario: a small window
  Given autoCompactWindow 200000
  Then the measurement window is 167000 and a session at 145000 tokens is stopped

Scenario: a recorded compaction is not reduced again
  Given an automatic compaction recorded at preTokens 367000 and no setting
  Then the measurement window is 367000

Scenario: KEEL_CONTEXT_WINDOW is used as set
  Given KEEL_CONTEXT_WINDOW=500000
  Then the measurement window is 500000

Scenario: doctor names the compaction point
  When keel doctor runs with no setting
  Then its auto-compact line names 400000 and the compaction point 367000
```

## Coverage

| Requirement | Status | Stories |
|---|---|---|
| FR-01 | confirmed | S-01, S-09 |
| FR-02 | inferred | S-04 |
| FR-03 | inferred | S-04 |
| FR-04 | confirmed | S-01, S-02, S-03, S-08 |
| FR-05 | inferred | S-02, S-07 |
| FR-06 | confirmed | S-01 |
| FR-07 | confirmed | S-01 |
| FR-08 | inferred | S-05 |
| FR-09 | inferred | S-06, S-09 |
| FR-10 | inferred | S-09 |
| FR-11 | inferred | S-08 |
| FR-12 | inferred | S-08, S-09 |
| NFR-01 | inferred | S-02, S-03 |
| NFR-02 | inferred | S-01, S-04 |
| NFR-03 | inferred | S-02 |
| NFR-04 | author-added | S-01, S-02 |
| NFR-05 | author-added | S-01 |

Forward: 17 of 17 FR and NFR rows are covered (S-07 to S-09 and FR-10 to FR-12 added 2026-12-14). Backward: every story's `Satisfies` names a requirement in the PRD. No CON row
needs a story: CON-01 to CON-03 are facts the design works within.
