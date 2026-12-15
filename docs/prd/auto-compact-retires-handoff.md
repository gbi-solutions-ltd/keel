# PRD: keel lets Claude Code compact at 300K and retires the handoff

| | |
|---|---|
| Status | approved |
| Mode | from-idea |
| Author | Bernard, with Claude |
| Date | 2026-12-14 |
| Derived from | This conversation, after PR #24 (context-watch measures against the auto-compact window), and the probes in section 14 of `docs/prd/context-watch-compact-window.md` |
| Approved by | Bernard, 2026-12-14. Q3 (the four author-added requirements) was not answered at approval, so they stand until struck |

> Requirement IDs are permanent. `write-user-stories` and `write-plan` trace to them.
> Retire an ID rather than renumbering.

## 1. Executive summary

keel's context watchdog stops a long session before compaction and makes it write
`.keel/handoff.md`, because compaction used to arrive without warning and rewrite the session's
memory. Claude Code now lets a project choose where compaction fires (`autoCompactWindow`), lets a
hook shape the compaction summary (PreCompact) and re-inject context after it (SessionStart
`compact`). Where the installed Claude Code supports that, keel sets a 300K window per developer,
gives one early warning to move durable decisions to their real homes, and lets compaction happen:
no stop, no handoff file. Older Claude Code versions keep today's watchdog and handoff unchanged.

## 2. Problem statement

The handoff workflow costs every long session a stop and a written file, and it duplicates work
Claude Code now does itself:

- The stop denies tool calls until a handoff is written, interrupting work at about 85% of the
  window, including in the middle of a task.
- The handoff is session state in a git-ignored file. Its own design admits the risk: "One handoff
  in this repository's own history carried six decisions recorded nowhere else"
  (`docs/05-token-and-memory-design.md`, the handoff section). The rule that saves it is "anything
  durable in a handoff moves to its real home before the file is discarded", which depends on
  someone running `context-budget` step 7.
- Five mechanisms exist only to keep the handoff honest: the `session:` line, the stop marker, the
  `handoff-seen` marker, the PreCompact keep-or-replace rule, and the doctor's committable check.

Claude Code compacts anyway, and the person cannot stop it from a hook. What keel can still decide
is when it fires, what the summary keeps, and what the session is told before and after.

## 3. Goals and non-goals

**Goals**
- A session on a supporting Claude Code compacts near 300K tokens and is never stopped by keel.
- Before it compacts, the session is told once, with room to act, to move durable decisions to
  ADRs and everything else to its artifact.
- After it compacts, the session knows where it was: the plan in progress, if any.
- Older Claude Code versions behave exactly as today.

**Non-goals**
- Triggering compaction from keel. No hook can (CON-02).
- Changing the watchdog for older versions. PR #24 is their fix.
- Choosing a window for a developer who already chose one (FR-02).

## 4. Users and personas

Developers running Claude Code sessions in a keel project, and the sessions themselves (the model
reads the warning and the re-injected context). The person maintaining keel reads doctor's report
of which mode is in force.

## 5. Functional requirements

Of 18 requirements below, 9 were stated by Bernard (`confirmed`), 5 are derived from Claude Code's
documented hooks or the probes (`inferred`; FR-12's version was then chosen by Bernard), and 4 are `author-added`. The author-added ones are
listed in Open questions as a single question: are they wanted at all?

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-01 | Where the installed Claude Code supports a project auto-compact window (FR-12), keel must set `autoCompactWindow` to 300000 in the project's `.claude/settings.local.json`, the per-developer file, when `keel init`, `keel new` or `keel doctor --fix` runs, and at no other time: no hook writes it. `keel doctor` without `--fix` reports a project not yet enabled and names `--fix`. | confirmed | Bernard, 2026-12-14: "auto compact around 300k"; "a per-developer setting in `.claude/settings.local.json`"; written by init, upgrade and doctor --fix only (Q2). keel has no `upgrade` command and doctor had no `--fix`: on 2026-12-14 Bernard chose `init`, `new` and a new `doctor --fix` that makes only this repair |
| FR-02 | keel must not write FR-01's value when the developer already has an auto-compact window: `CLAUDE_CODE_AUTO_COMPACT_WINDOW` set, or an `autoCompactWindow` Claude Code would read (top-level or under `modelSettings`) in the project's local or shared settings or the user settings file. | confirmed | Bernard, 2026-12-14, "Respect theirs, don't write". Probe P7: a local top-level value beats the developer's own per-model `/autocompact` choice, so writing would override it silently |
| FR-03 | One non-blocking warning must be given in each compaction cycle (again after each compaction) when the session reaches 70% of the compaction point (the window less 33000; 186,900 tokens for 300K), telling the session to move durable decisions to their real homes: a decision to an ADR under `decisions/`, everything else to the artifact it belongs to. It must reach a session that submits no prompt in that range, such as an autonomous plan run, so it is carried on a tool event as well as on `UserPromptSubmit` (A6). | confirmed | Bernard, 2026-12-14: one non-blocking warning, "move durable decisions to their real homes"; 70% of the compaction point chosen over 85% of the window, which left about 12K tokens of room |
| FR-04 | In the new mode keel must deny no tool call for context size: no stop. | confirmed | Bernard, 2026-12-14, "with no blocking" |
| FR-05 | In the new mode keel must not write `.keel/handoff.md`, at PreCompact or anywhere else, and must not name a handoff at session start. | confirmed | Bernard, 2026-12-14: "we do away with the handoff workflow" |
| FR-06 | Where Claude Code does not support FR-01, `gates.context_window`, the warn and stop thresholds, the stop and the handoff must behave exactly as they do after PR #24. | confirmed | Bernard, 2026-12-14: "gates.context_window would then only be kept for older claude versions" |
| FR-07 | An ADR must record that docs/05's premise, that keel stops a session and has it write a handoff before compaction, is reversed for supporting versions, and why. | confirmed | Bernard, 2026-12-14, agreed default |
| FR-08 | Before any build task, the open probes in Assumptions A1 to A3 and A6 must be run and their results written into this PRD. | confirmed | Bernard, 2026-12-14, "probe first". Section 14 of `docs/prd/context-watch-compact-window.md` already answers precedence (P7, P14 to P16) and the value rules (P2 to P12) |
| FR-09 | keel's PreCompact hook must print instructions for the compaction summary: keep the plan file being executed and its `next:` step, decisions made but not yet written to an ADR or artifact, and the files being changed. Its output must stay under Claude Code's 10,000 character cap. | inferred | PreCompact stdout at exit 0 becomes summary instructions (Claude Code hooks documentation; 2.1.314 caps it at 10,000 characters). Bernard listed it in the feasibility assessment |
| FR-10 | keel's SessionStart hook on `compact` must add, after compaction, the plan in progress and the command that gives its next step (`keel plan status <plan>`), when a plan run was in progress. | inferred | SessionStart `compact` output is added to the compacted context (Claude Code hooks documentation) |
| FR-11 | `keel doctor` must report which mode is in force, the auto-compact window, its compaction point, and who set it (keel's line, the developer's own setting, the variable, or Claude Code's default). | inferred | PR #24's doctor line, extended to the mode |
| FR-12 | The new mode must be on only for a Claude Code version known to honour `autoCompactWindow` in `.claude/settings.local.json`; keel must decide it from the version, not assume it: 2.1.329 or later. | confirmed (version), inferred (rule) | 2.1.329 fixed pre-warmed sessions ignoring the project's `.claude/settings.json` value; keel's minimum is 2.1.302. Bernard chose 2.1.329 on 2026-12-14 over 2.1.345 and 2.1.346 (Q1) |
| FR-13 | A developer must be able to keep the stop and handoff on a supporting version: one profile or environment switch returns FR-06's behaviour. | author-added | None asked for it. Cheap to delete: nothing else depends on it |
| FR-14 | When the new mode is first in force in a project holding a non-empty `.keel/handoff.md`, `keel doctor` and the session-start hook must name it once, with the rule that its durable content moves to its real home before it is discarded. | author-added | docs/05: an ignored handoff without that rule "turns a scratch file into a shredder". Cheap to delete if handoffs are always emptied before upgrading |
| FR-15 | After FR-01 writes the window, the command must tell the developer that sessions already running must be restarted, and, when it runs inside a Claude Code session (`CLAUDECODE` set), that this session must be restarted now. A session that started before the write must keep the older mode's warn, stop and handoff until it restarts, since it compacts near 967K (CON-06). | confirmed | Bernard, 2026-12-14, "Write, then say restart", after probe P22. How a hook tells such a session apart is a design question |

## 6. Non-functional requirements

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| NFR-01 | keel must write `.claude/settings.local.json` only by adding or keeping its one key: every other key is preserved, a file that is not a JSON object is left untouched and reported, and the file must be git-ignored before keel writes it. | author-added | The file holds the developer's own permissions and settings; `keel doctor` already checks the harness's local config is ignored (`bin/keel`, `harness_config_paths`) |
| NFR-02 | The warning (FR-03) must be one short paragraph appended to the event, never to the prompt prefix, and silent below its threshold. | inferred | docs/05 rule 1 (nothing volatile in the prefix) and "It does not violate rule 1" |
| NFR-03 | The test suite must cover both modes, and never read the real user's settings or write the real project's `.claude/settings.local.json`. | author-added | PR #24's NFR-04 and task 12 |

## 7. Constraints

| ID | Constraint | Imposed by |
|---|---|---|
| CON-01 | `autoCompactWindow` is honoured only as a whole JSON number of 100000 or more, capped at the model's window. A string is ignored. | Claude Code; probes P2 to P9 and P19 |
| CON-02 | No hook can trigger compaction. keel can only set where it fires and shape what it keeps. | Claude Code hooks documentation |
| CON-03 | Compaction fires 33000 tokens below the window, so 300K compacts at 267000. | Probes P13 and P20; the 22 compaction records |
| CON-04 | A top-level value in `.claude/settings.local.json` beats a per-model value in the user settings file. | Probe P7 |
| CON-05 | PreCompact output over 10,000 characters is cut. | Claude Code 2.1.314 |
| CON-06 | Writing `.claude/settings.local.json` while a session runs switches that session to a 1m auto-compact window until it restarts (A2). keel commands are often run by a session itself, so FR-01's write can disable compaction near 300K for the very session that ran it. | Claude Code 2.1.346; probe P22 |
| CON-07 | Claude Code loads `.claude/settings.local.json` only in a folder the person has trusted (its trust prompt says so). | Claude Code 2.1.346 |

## 8. Observed but not required

Not applicable: this PRD is `from-idea`. The behaviours it retires are listed in section 11's last
row instead.

## 9. Success metrics

`Unknown, needs a decision` beyond the test suite. Candidates: no session on a supporting version
stopped by keel; the share of compactions preceded by FR-03's warning, from transcripts.

## 10. Milestones

`Unknown, needs a decision`.

## 11. Out of scope

| Excluded | Why |
|---|---|
| Triggering compaction | Impossible (CON-02) |
| A window other than 300000 by default | Bernard chose 300K; FR-02 leaves any developer's own choice alone |
| The mockup engine's "handoff" (`lib/mockup-engine`) | A different concept with the same word |
| Older versions' watchdog | FR-06 keeps it as PR #24 leaves it |
| What the new mode retires, listed so stories can cover removal | The PreToolUse stop; PreCompact's mechanical handoff; session-start's handoff pointer and `handoff-seen` marker; `context-budget` step 7; doctor's handoff-ignored check; the handoff sections of docs/05; mentions in `skills/keel/references/tool-choices.md`, `skills/execute-plan/references/delivery.md`, `skills/incident-response`, `docs/prompting.md` and the cheatsheet. Each stays for FR-06's mode |

## 12. Assumptions

| # | Assumption | Falsified if | Checked |
|---|---|---|---|
| A1 | A session started after keel writes `.claude/settings.local.json` uses the window, including a pre-warmed one | The value is ignored at startup on the gated version | Yes on 2.1.346 (P21 in section 14): a new interactive session showed `43.1k/300k`. Only in a folder the person has trusted (CON-07). 2.1.329 to 2.1.345 unprobed |
| A2 | A window written by a keel command while a session runs takes effect from that session's next start | A restarted session keeps compacting at 400K | **Falsified in part**, 2.1.346 (P22, reproduced): the next start does use 300K, but the running session switched at once from its 400k default to a **1m** window and kept it, so it would compact near 967K until restarted. CON-06 |
| A3 | PreCompact's instructions reach the summary on automatic compaction, not only on `/compact` | Automatic compaction ignores them | Yes, 2.1.346 (P23): the hook received `trigger: auto`, and all three automatic summaries carried its marker line |
| A6 | A PreToolUse or PostToolUse hook can add non-blocking context the model reads, without denying or asking | Only `UserPromptSubmit` and SessionStart context reach the model | Yes, 2.1.346 (P24): `additionalContext` with no decision, from PreToolUse and from PostToolUse on Bash, both reached the model and the call ran |
| A4 | Moving decisions at about 187K, with about 80K tokens of room, is enough for a session to write its ADRs | Sessions routinely run out of room | No |
| A5 | `.claude/settings.local.json` is git-ignored in keel projects | A project commits it | Partly: `keel doctor` checks the harness's local config |

## 13. Open questions

| # | Question | Needs | Blocks |
|---|---|---|---|
| Q1 | ~~Which Claude Code version gates the new mode?~~ **Answered 2026-12-14: 2.1.329.** Now FR-12. Only 2.1.346 was probed, so A1 carries the risk for 2.1.329 to 2.1.345 | Answered | Was: FR-12 |
| Q2 | ~~When does keel write FR-01's line?~~ **Answered 2026-12-14: by `keel init`, `keel upgrade` and `keel doctor --fix`, never by a hook.** Now FR-01. The options not taken were the session-start hook and `doctor --fix` alone | Answered | Was: FR-01 |
| Q3 | Are the four `author-added` requirements wanted at all: FR-13 (a switch back to the handoff), FR-14 (name a leftover handoff once), NFR-01 (preserve the file and require it ignored), NFR-03 (tests for both modes)? | Bernard | Nothing; each can be struck alone |
| Q4 | ~~Does FR-03's warning repeat after each compaction, or fire once per session?~~ **Answered 2026-12-14: once per compaction cycle.** Now FR-03 | Answered | Was: FR-03 |

## 14. Probes, 2026-12-14 (story S-01)

Claude Code 2.1.346 with `--model haiku`, in throwaway git repositories under the session's
scratch directory, with hook scripts in `.claude/settings.local.json`. No credentials were copied.

| # | What | Result |
|---|---|---|
| P21 | Interactive session, driven through a pseudo-terminal, `/context` with nothing set; then a new session after `autoCompactWindow: 300000` was written to the local file | `43.1k/400k` with nothing set: the interactive default is 400k, where print mode showed 1m (`docs/prd/context-watch-compact-window.md` P1). The new session showed `43.1k/300k` |
| P22 | The same running session, `/context` again after the file was written, then once more after 5 seconds; run twice | "Auto-compact window: 1m" both times, both runs. The running session was not restarted |
| P23 | `autoCompactWindow: 100000` and a PreCompact hook printing "the summary must contain the exact line KEEL-MARKER-7731"; a print-mode session reading five 90 KB files | Three automatic compactions, `preTokens` 68717, 69424 and 69820 (the point is 67000: compaction fires on the first turn past it); the hook input carried `trigger: auto`; each `isCompactSummary` message contained the marker |
| P24 | PreToolUse and PostToolUse hooks on Bash returning only `hookSpecificOutput.additionalContext` with code words; one `echo hi` | The command ran once, not denied or asked; the model reported both code words with the hook that sent each |
| P25 | A UserPromptSubmit hook recording its environment and parent process, print mode | `CLAUDE_PID` set to the Claude Code process, which is also the hook's parent; `ps -o lstart= -p $CLAUDE_PID` gave its start to the second; `CLAUDE_CODE_SESSION_ID` and `CLAUDE_PROJECT_DIR` also set |
