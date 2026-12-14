# Stories: keel lets Claude Code compact at 300K and retires the handoff

| | |
|---|---|
| Derived from | `docs/prd/auto-compact-retires-handoff.md`, PRD status `approved` (Bernard, 2026-12-14) |
| Date | 2026-12-14 |
| Stories | 9 (build: 8, verify: 0, fix: 0, decide: 1) |
| Coverage | 18 of 18 requirements covered. See the table at the end |

> Story IDs are permanent. Plans trace to them. Retire rather than renumber.

Five requirements are `inferred` (FR-09, FR-10, FR-11, NFR-02, and FR-12's rule; FR-12's version is
Bernard's) and four are `author-added` (FR-13, FR-14, NFR-01, NFR-03); every story that satisfies
one says so. The PRD's Q3, whether the author-added ones are wanted, was not answered at approval:
S-07 (FR-13 and FR-14) can be cancelled alone if it is answered no.

**Order and critical path.** S-01 is a `decide` story: the probes FR-08 requires before any build.
Its results, recorded 2026-12-14 in the PRD's section 14, confirm S-04's tool-event warning (A6) and
S-05's summary instructions (A3), and added FR-15 to S-03 (A2: a running session drops to a 1m window
when the file is written). S-02 then decides the mode and S-03
writes the window; S-04 to S-07 change what each mode does; S-08 records the reversal and restates
the documents. The critical path is **S-01 → S-02 → S-03 → S-04 → S-08**.

## Epic E-01: probe before building

**Goal:** the assumptions the new mode rests on are measured, not assumed.
**Requirements:** FR-08
**Stories:** S-01
**Ships when:** the PRD's Assumptions table records each result with the version and method.

### S-01 Run the probes the new mode rests on

| | |
|---|---|
| Kind | decide |
| Satisfies | FR-08 |
| Size | S |
| Depends on | none |
| Status of requirement | confirmed |

**As a** maintainer of keel
**I want** A1, A2, A3 and A6 measured on the installed Claude Code before any build
**So that** no story is built on a mechanism that does not work

**Acceptance criteria**

```gherkin
Scenario: the local window is used by an interactive session
  Given autoCompactWindow 300000 in a throwaway project's .claude/settings.local.json
  When an interactive session starts there
  Then /context shows a 300k window, and the result is recorded against A1

Scenario: a running session and the written window
  Given a session already running when the window is written
  When it is checked before and after a restart
  Then which one shows 300k is recorded against A2

Scenario: summary instructions on automatic compaction
  Given a PreCompact hook printing a marker instruction, and a session that reaches its window
  When it compacts automatically
  Then whether the marker's instruction shaped the summary is recorded against A3

Scenario: non-blocking context on a tool event
  Given a PreToolUse or PostToolUse hook returning context without a decision
  When a tool call runs
  Then whether the model received the context without the call being denied or asked is recorded against A6
```

**Notes:** probes run in a throwaway project with its own settings; none copies credentials into a
throwaway home. A probe that cannot be run is recorded as not run, with why. A3 needs a session
taken to compaction, which a 100000 window makes cheap.

## Epic E-02: the window is set where Claude Code supports it

**Goal:** a developer on Claude Code 2.1.329 or later compacts near 300K without choosing anything,
and one who chose a window keeps it.
**Requirements:** FR-01, FR-02, FR-11, FR-12, NFR-01, NFR-03
**Stories:** S-02, S-03
**Ships when:** both pass and doctor reports the mode in each case.

### S-02 Decide the mode from the Claude Code version

| | |
|---|---|
| Kind | build |
| Satisfies | FR-12, FR-11, NFR-03 |
| Size | M |
| Depends on | S-01 |
| Status of requirement | FR-12 confirmed (version), inferred (rule); FR-11 inferred; NFR-03 author-added |

**As a** developer
**I want** keel to know whether my Claude Code can compact at a project window
**So that** I get the new mode only where it works, and the old watchdog otherwise

**Acceptance criteria**

```gherkin
Scenario: a supporting version
  Given Claude Code 2.1.329
  When keel doctor runs
  Then it reports the new mode, the auto-compact window, its compaction point and who set it

Scenario: an older version
  Given Claude Code 2.1.328
  When keel doctor runs
  Then it reports the watchdog with its stop and handoff, as after PR #24

Scenario: an unknown version
  Given claude --version names no version, or times out
  Then keel treats the session as the older mode and doctor says why
```

**Notes:** how the hooks learn the mode without running `claude --version` on every event is a
design question for `design-architecture`.

### S-03 Write the 300K window for a developer who has none

| | |
|---|---|
| Kind | build |
| Satisfies | FR-01, FR-02, FR-15, NFR-01, NFR-03 |
| Size | M |
| Depends on | S-02 |
| Status of requirement | FR-01, FR-02 and FR-15 confirmed; NFR-01 and NFR-03 author-added |

**As a** developer on a supporting Claude Code
**I want** keel init, keel upgrade and keel doctor --fix to set my window to 300000
**So that** my sessions compact near 300K without my choosing it

**Acceptance criteria**

```gherkin
Scenario: nothing set
  Given a supporting version and no auto-compact window anywhere
  When keel doctor --fix runs
  Then .claude/settings.local.json holds autoCompactWindow 300000, with every other key it held kept

Scenario: the developer chose a window
  Given modelSettings claude-opus-5-5 250000 in the user settings file, or CLAUDE_CODE_AUTO_COMPACT_WINDOW set, or autoCompactWindow in either project file
  When keel init, keel upgrade or keel doctor --fix runs
  Then .claude/settings.local.json is not changed and doctor names the developer's window

Scenario: an older version
  Given Claude Code 2.1.328
  When keel doctor --fix runs
  Then no window is written

Scenario: a file keel must not touch
  Given .claude/settings.local.json that is not a JSON object, or a project where it is not git-ignored
  When keel doctor --fix runs
  Then the file is unchanged and doctor reports why

Scenario: sessions already running
  Given a session that started before keel wrote the window, and the command run inside it (CLAUDECODE set)
  Then the command says running sessions must be restarted, and this one now
  And until it restarts that session keeps the older mode's warn, stop and handoff

Scenario: no hook writes it
  When any keel hook runs
  Then .claude/settings.local.json is unchanged
```

## Epic E-03: compaction without a stop

**Goal:** in the new mode a session is warned once per cycle, never stopped, and keeps its place
across compaction; the older mode is unchanged.
**Requirements:** FR-03, FR-04, FR-05, FR-06, FR-09, FR-10, FR-13, FR-14, NFR-02, NFR-03
**Stories:** S-04 to S-07
**Ships when:** all four pass in both modes.

### S-04 Warn once per compaction cycle, and never stop

| | |
|---|---|
| Kind | build |
| Satisfies | FR-03, FR-04, FR-06, NFR-02, NFR-03 |
| Size | L |
| Depends on | S-02, S-01 (A6) |
| Status of requirement | FR-03, FR-04, FR-06 confirmed; NFR-02 inferred; NFR-03 author-added |

**As a** session running a long task
**I want** one warning with room to record decisions, and no stop
**So that** nothing durable is lost to compaction and my work is not interrupted

**Acceptance criteria**

```gherkin
Scenario: the warning on a prompt
  Given the new mode, a 300000 window and a session at 187000 tokens
  When a prompt is submitted
  Then one paragraph tells the session to move decisions to ADRs and everything else to its artifact

Scenario: the warning in an autonomous run
  Given the new mode and a session that reaches 187000 tokens with no prompt submitted
  When a tool call runs
  Then the same paragraph reaches the session, and the call is not denied or asked

Scenario: once per cycle
  Given the warning has been given
  When further prompts and tool calls run before compaction
  Then it is not given again
  And after a compaction it is given again when the session next reaches 187000

Scenario: no stop
  Given the new mode and a session at 266000 tokens
  When a tool call runs
  Then it is not denied

Scenario: the older mode is unchanged
  Given an older version
  Then the warn, stop and handoff behave as tests/test-context-watch.sh pins them after PR #24
```

**Notes:** the second scenario is built only as S-01's A6 result allows. If no tool event can carry
context, it goes back to Bernard before this story is planned.

### S-05 Tell the summary what to keep

| | |
|---|---|
| Kind | build |
| Satisfies | FR-05, FR-06, FR-09, NFR-03 |
| Size | M |
| Depends on | S-02, S-01 (A3) |
| Status of requirement | FR-05 and FR-06 confirmed; FR-09 inferred; NFR-03 author-added |

**As a** session about to be compacted
**I want** the summary told to keep my plan, its next step, my unrecorded decisions and my files
**So that** I continue from the right place

**Acceptance criteria**

```gherkin
Scenario: instructions in the new mode
  Given the new mode and a PreCompact event
  Then the hook prints instructions naming the plan file and next step where a plan run is in progress, unrecorded decisions, and the files being changed
  And the output is under 10000 characters
  And no .keel/handoff.md is written

Scenario: the older mode
  Given an older version and a PreCompact event
  Then the mechanical handoff is written as after PR #24
```

### S-06 Restore the plan's place after compaction

| | |
|---|---|
| Kind | build |
| Satisfies | FR-05, FR-06, FR-10, NFR-03 |
| Size | S |
| Depends on | S-02 |
| Status of requirement | FR-05 and FR-06 confirmed; FR-10 inferred; NFR-03 author-added |

**As a** session that was just compacted during a plan run
**I want** the plan file and the command for its next step added to my context
**So that** the run resumes where it stood

**Acceptance criteria**

```gherkin
Scenario: a plan run in progress
  Given the new mode and a SessionStart event with source compact, during a plan run
  Then the added context names the plan file and `keel plan status <plan>`
  And no handoff is named

Scenario: no plan run
  Given the new mode and a SessionStart compact event with no plan run
  Then nothing about a plan or a handoff is added

Scenario: the older mode
  Given an older version
  Then session start names a new handoff as after PR #24
```

**Notes:** how keel knows a plan run is in progress is a design question.

### S-07 Leave a way back, and do not strand a handoff

| | |
|---|---|
| Kind | build |
| Satisfies | FR-13, FR-14, NFR-03 |
| Size | S |
| Depends on | S-04, S-05, S-06 |
| Status of requirement | FR-13, FR-14 and NFR-03 author-added (PRD Q3 open) |

**As a** developer who prefers the stop, or who upgrades with an unread handoff
**I want** one switch back to the old mode, and my leftover handoff named once
**So that** I can choose, and nothing in the old file is lost

**Acceptance criteria**

```gherkin
Scenario: the switch
  Given a supporting version and the switch set
  Then the warn, stop and handoff behave as in the older mode

Scenario: a leftover handoff
  Given the new mode first in force and a non-empty .keel/handoff.md
  When keel doctor or a session start runs
  Then the handoff is named once, with the rule to move its durable content before discarding it
  And it is not named again
```

## Epic E-04: the record says what changed

**Goal:** the reversal is recorded as a decision, and the documents describe both modes truly.
**Requirements:** FR-07
**Stories:** S-08
**Ships when:** the ADR is accepted and the documentation checks pass.

### S-08 Record the reversal and restate the documents

| | |
|---|---|
| Kind | build |
| Satisfies | FR-07 |
| Size | M |
| Depends on | S-03, S-04, S-05, S-06 |
| Status of requirement | confirmed |

**As a** reader of keel's design
**I want** an ADR saying why the stop and handoff are retired on supporting versions, and docs that match
**So that** nobody restores the handoff without knowing why it went

**Acceptance criteria**

```gherkin
Scenario: the ADR
  Given docs/decisions
  Then a new ADR records the reversal of docs/05's stop-and-handoff premise for 2.1.329 and later, its reasons and what stays for older versions

Scenario: the documents
  Given docs/05's watchdog and handoff sections, context-budget step 7, and the handoff mentions in skills/keel/references/tool-choices.md, skills/execute-plan/references/delivery.md, skills/incident-response, docs/prompting.md and the cheatsheet
  Then each says which mode it describes
  And CHANGELOG.md has one Unreleased line for the change
```

## Coverage

| Requirement | Status | Stories |
|---|---|---|
| FR-01 | confirmed | S-03 |
| FR-02 | confirmed | S-03 |
| FR-03 | confirmed | S-04 |
| FR-04 | confirmed | S-04 |
| FR-05 | confirmed | S-05, S-06 |
| FR-06 | confirmed | S-04, S-05, S-06 |
| FR-07 | confirmed | S-08 |
| FR-08 | confirmed | S-01 |
| FR-09 | inferred | S-05 |
| FR-10 | inferred | S-06 |
| FR-11 | inferred | S-02 |
| FR-12 | confirmed (version), inferred (rule) | S-02 |
| FR-13 | author-added | S-07 |
| FR-14 | author-added | S-07 |
| FR-15 | confirmed | S-03 |
| NFR-01 | author-added | S-03 |
| NFR-02 | inferred | S-04 |
| NFR-03 | author-added | S-02 to S-07 |

Forward: 18 of 18 FR and NFR rows are covered (FR-15 added 2026-12-14 after S-01's probe P22). Backward: every story's `Satisfies` names a
requirement in the PRD. No CON row needs a story: CON-01 to CON-05 are facts the design works
within.
