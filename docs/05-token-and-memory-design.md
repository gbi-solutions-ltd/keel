# Token Budget, Prompt Caching, and Memory

The founding requirement most likely to be quietly violated by the other thirteen. A
methodology that costs three times as many tokens per task is a methodology people turn off.

## How prompt caching actually constrains the design

Claude caches a **prefix** of the request. The cache hits only while the bytes at the front
are identical to last time. One changed character invalidates everything after it.

The always-loaded prefix in a Claude Code session is roughly:

```text
system prompt  ->  tool definitions  ->  skill descriptions  ->  CLAUDE.md  ->  hook injections  ->  conversation
                                         [ we control from here on ]
```

Two rules follow, and they are the whole design:

**Rule 1: nothing volatile in the prefix.** A timestamp, a git branch name, a session id,
a "you have 47 skills available today" counter, or the output of `git status` injected at
session start invalidates the cache on every single session, forever. gstack's preamble
runs bash and injects live values. It is a genuinely expensive choice and we are not
copying it.

**Rule 2: order by stability.** Most stable first. The CLAUDE.md managed block changes only
on upgrade, so it goes at the top. Project-specific notes people edit weekly go below it.

### Concretely, what this forbids

| Tempting | Why not | Do instead |
| ---------- | --------- | ------------ |
| Inject `git status` or the branch name at session start | Changes constantly, kills the cache | Let a skill run `git status` when it needs it |
| Inject "last session you were working on X" | Changes every session | Write it to `docs/keel/` and let a skill read it on demand |
| Inject the full skill list with descriptions | Already in the prefix via the skill mechanism, duplicating it doubles the cost | Inject a 250-word router pointer only |
| Put the whole coding standards doc in CLAUDE.md | Grows without bound, and 90% of it is irrelevant to any given task | `docs/keel/standards.md`, read by `coding-standards` and `review-code` |
| A skill that reads a config file into the prefix | Any config edit invalidates | Skill reads it at invocation time |

## Budget

| Layer | Target | Hard ceiling | Enforced by |
| ------- | -------- | -------------- | ------------- |
| CLAUDE.md managed block | 450 tokens | 700 | `keel doctor` |
| CLAUDE.md project section | 500 tokens | 1,200 | `context-budget` warns |
| SessionStart hook injection | 250 tokens | 400 | `tests/validate-skills.sh`, which also requires it to name every skill |
| Each skill `description` | 44 tokens, see below | 60 | `tests/validate-skills.sh`, at 216 chars |
| **All descriptions together** | 44 x skill count | **1,320** | `tests/validate-skills.sh`, which states the total on every run |
| Skill body | none, see below | 700 words | `tests/validate-skills.sh`, which warns within 30 of it |
| Skill reference files | unbounded | n/a | loaded on demand only |

**No band, per ADR-0011, and the history is the reason.** This table used to carry two: 400 words
for a single linear path and 600 for a skill that fans out or carries modes, both under a hard 700.
Measured across all 24 skills on 2026-08-16, **no skill met 400 and only four were under 600**,
while fifteen sat within 20 words of the ceiling and eight within six.

The targets were documented and unchecked; the ceiling was enforced. Bodies went where the check
was. ADR-0001's 900, with 700 as a warned target, drew bodies the same way, so ADR-0011 makes 700
the hard ceiling again, warned within 30, with no eval-arm exception and no target below it.

ADR-0001 held that moving substance into `references/` stopped at a floor near 680. ADR-0011 names
what leaves, in order: reasons, then duplicates a linked reference states in full, then step detail,
and the floor gave way: `coding-standards` carries **19 reference files and 27,092 words** in them
and its body is now 645, against 12, 17,816 and 683 when ADR-0001 measured it on 2026-08-16. A
body's floor is set by its step count, not by the reasons it carries.

What survives from the old reasoning is why a fan-out skill is irreducibly larger: a body that
dispatches subagents carries the per-agent briefs inline, because a brief in a reference file is one
the model may not have loaded when it builds the dispatch. `repo-snapshot`'s six-row table plus its
verbatim brief suffix is 175 words on its own. That is now an explanation of why bodies differ, not
a second budget line.

Total always-loaded keel cost is **1,945 tokens at 25 skills** (measured 2026-09-02): 1,121 for the
descriptions, 469 for the CLAUDE.md block as this repository renders it, and 355 for the
SessionStart injection. It moved from 1,891 at 24 skills (2026-08-19) as skills were added and the
injection grew: `design-database` joining the router cost the descriptions 17 characters against
the 1 it had spare, paid for by trimming four phrases elsewhere, netting about 50 tokens for a
skill, which is what the mechanism below is meant to cost. The injection separately grew 4 tokens
when the hook started printing the version of the plugin copy the session loaded, the only way a
session can tell a cached 0.16.1 from a 0.17.0 it has already moved to: `CLAUDE_PLUGIN_ROOT`
reaches a plugin's own hooks and not `keel` on `PATH`, and on a developer machine those are
routinely different copies. For comparison, superpowers injects its entire `using-superpowers`
skill body at session start, which is around 900 tokens on its own, and gstack's tier-4 preamble
runs into several thousand.

**One line is over target and under ceiling, which is a decision rather than an oversight.** The
injection is at 356 tokens against a 250 target, because it names every skill, the count grew, and it
now also carries the brevity rule that ships on by default. It is checked mechanically, so the next
overrun fails a build instead of waiting for a token audit.

**The managed block met its target on 2026-08-19, by trimming rather than by moving the number.** It
had drifted to 598 tokens rendered, against a 450 target its own header declared, because
`tests/test-keel.sh` asserted only the 700 ceiling and nothing asserted the target. The template now
renders at 421 tokens on the `node-ts` fixture, a 30 percent cut with every rule intact: the section
headings became bold run-in leads and the prose was rewritten, which is where the words were.

**A rendered block is not one number, and the target applies to the rendered one.** The three verify
commands and the docs root are substituted per project, so a repository whose commands are long
renders a larger block than the fixture. This repository is the extreme case at 469 tokens, because
`verify.lint` is a single 160 character `shellcheck` invocation naming every file. That overrun is a
property of one profile value rather than of the template, and it is recorded in `docs/standards.md`.

**The descriptions are the line to watch, and since 2026-08-16 the only one bounded as a sum.** They
scale linearly with the skill count: at roughly 44 tokens each, another ten skills is another 440
tokens in every request forever. The per-skill ceiling never bounded this, and the gap was wider than
the growth it was there to catch. At 24 skills, every description sitting legally at 216 chars totals
1,440 tokens against the 1,066 actually measured, so a third of the budget could arrive with no skill
added and nothing anywhere saying a word.

The estimate is taken once over the summed characters, not per description and then added up.
Estimating each of 24 first truncates 24 times and lands about ten tokens under the real total, which
is a check leaning the wrong way: this is the number that says whether the count is too high, so it
should not quietly under-report.

<!-- keel:claim property=validated_word_ceiling harness=claude -->
**Every number in this section is a Claude Code number.** The mean, the ceiling and the budget
below were all derived against Claude Code's preload mechanism, which loads every description up
front and holds them for the session. `lib/harness/capabilities` carries `validated_word_ceiling`
as a `claude` row.

**The ceiling is 1,320, which is 30 skills at the measured 44-token mean.** The number is not chosen
for headroom, it is decision 6's own trigger: `docs/07-open-decisions.md` says to revisit skill
granularity **before** the count reaches 30. So the check fires at the point that decision already
named, and it fires for the reason this section gives, that when descriptions become the largest line
here the answer is fewer skills rather than shorter descriptions. A description trimmed below the
point where it states when to use the skill costs more in bad routing than it saves.

`tests/validate-skills.sh` states the total on every clean run, breach or not. A budget nobody sees
until it fails is one that gets breached by the change that had no idea it was near.

**The 40-token target was set before any skill existed, and it is not reachable.** A sweep at 0.5.0
removed every intra-description synonym across all 24 (merging "asked whether something is secure" with
"a vulnerability check is requested", dropping "migrate or port" to "port", and so on) and saved 55
tokens per request. The mean landed at 44, not 40, and the only four skills under 40 are the ones with
the narrowest trigger surface: `tdd`, `ship`, `execute-plan`, `write-user-stories`.

That is not padding, it is the job. A description carries the phrasings a user might actually use, and
four distinct triggers do not fit in 144 characters. **Three of the sweep's cuts had to be reverted**
because they removed a distinct trigger rather than a synonym: `security-audit` lost "asked whether
something is secure", which is the most natural way anyone raises it; `design-architecture` lost
"system structure", leaving only the narrower "service boundaries"; `refactor` lost "a file has grown
hard to change" as a standalone situation, which is not the same as "before adding a feature".

So the target is 44, measured rather than guessed, and the 60 ceiling is what the validator enforces.
A description over 60 tokens is carrying a workflow summary, which is a separate defect the "Use when"
rule already forbids.

## Progressive disclosure

The mechanism that makes 27 skills cost what 27 descriptions cost.

```text
Always loaded         ->  24 descriptions (~1,066 tokens, ceiling 1,320)
On invocation         ->  one SKILL.md body (~500 tokens)
On explicit need      ->  that skill's references/*.md (500 to 3,000 tokens)
Never automatic       ->  docs/keel/* (read only when a skill asks for it)
```

Enforced by two rules in every skill:

- **No `@file` links.** `@` force-loads at parse time. Use a relative markdown link and a
  sentence saying when to read it.
- **Reference files carry the detail, bodies carry the decisions.** If a section is
  "here are 40 OWASP checks", it is a reference file. If it is "stop and ask when X", it
  is the body.

## Subagent delegation as a context strategy

The largest single saving of **main-thread context** available, and it is why `repo-snapshot`
and `execute-plan` are built the way they are. It is not a saving of money, and the section
title is the accurate one: this is a context strategy.

Reading twenty files to answer one question costs 40,000 tokens in the main context, and
those tokens stay for the rest of the session. The same work in a subagent costs 40,000
tokens in a context that is discarded, and returns a 400-token answer.

**The arithmetic above understates what the subagent spends.** It counts the delegated read as
the same 40,000 tokens, but a subagent starts cold and re-reads what the main thread already
holds. Measured on `repo-snapshot` 2026-08-20: the six-agent fan-out re-read 1,737,695 cache
tokens to return 39,852, and the same 187-file tree read inline cost **$1.48 less in total**
than delegating it. Reading those files inline cost the main thread $0.55 more, which is inside
the run-to-run noise floor; delegating the same reading cost $2.03. See
`tests/evals/results.md`.

The context claim on this page is **untested in either direction** and is not what that run
measured. The money reading of it is measured and false at that size.

Skills that must delegate:

| Skill | What it delegates |
| ------- | ------------------- |
| `repo-snapshot` | One `Explore` agent per area, in parallel. Returns findings, not file contents |
| `execute-plan` (delegated mode) | One agent per task. Implementation noise never enters the main thread |
| `security-audit --full` | One agent per phase |
| `review-code` | The `code-review` plugin already does this internally |

The cost is real and should be stated: a subagent cannot ask you a question mid-task, and
it does not see the conversation. Delegate discovery and mechanical execution. Do not
delegate judgement.

## Project memory

`docs/keel/` is the memory. It is on disk, committed, human-readable, and loaded on demand.
Nothing is auto-injected.

```text
docs/keel/
  snapshot.md            # what this repo is. Regenerated quarterly or on major change
  standards.md           # conventions. Read by coding-standards and review-code
  ideas/                 # shaped ideas, including the ones decided against. Read by write-prd
  prd/                   # requirements
  stories/               # user stories
  architecture/          # system design
  decisions/             # ADRs, append-only, never edited after acceptance
  plans/                 # implementation plans, checkboxes ticked as work proceeds
  port/                  # port assessments for a non-APEX codebase
  runbooks/              # operational docs
  audits/                # security and standards audit history
  context-audit.md       # output of context-budget
```

Why files and not a database or a vector store: it survives `/clear`, it survives a new
engineer, it diffs in PRs, and it needs no infrastructure. The recall mechanism is a skill
knowing which path to read, which is deterministic and free.

**Rule: append-only where history matters.** ADRs and audits are never edited, only
superseded. A decision reversed in March is more useful than a decision doc that was
silently rewritten.

## The context watchdog, which is the part that does not depend on anyone remembering

Everything above is a budget. A budget assumes somebody is watching the number, and in a long
session nobody is: the context fills, compaction runs, and the reasoning that produced the current
state is summarised into a paragraph. The work continues on a worse foundation and the cost lands on
whoever picks it up next.

**Two compaction modes, decided once per session** (`docs/architecture/auto-compact-retires-handoff.md`,
ADR-0018, ADR-0019). In the **new mode**, Claude Code compacts under a 300000 auto-compact window keel
set and the watchdog warns once per compaction cycle and never stops the session. `keel init`,
`keel new` and `keel doctor --fix` enable it on Claude Code 2.1.329 or later: each writes
`autoCompactWindow: 300000` to the project's `.claude/settings.local.json` (unless the developer
already sets a window) and the enable marker described under the state directory below. A session
is in the new mode when that marker exists, the session's Claude Code process (`CLAUDE_PID`)
started in a later second than the marker was written, and `KEEL_CONTEXT_HANDOFF` is not `on`.
Every other session is in the **stop and handoff mode**: Claude Code before 2.1.329, a project
never enabled, a process started before enabling (a resumed or `/clear`ed session in that process
included, since `/clear` keeps the process and its window), a start or marker that cannot be read,
and `KEEL_CONTEXT_HANDOFF=on`. A running session reaches the new mode only by restarting Claude
Code. `keel doctor` reports the mode and why.

<!-- keel:claim gate=context-watch harness=claude -->
`hooks/context-watch` measures it instead. Registered on four events:

| Event | Stop and handoff mode | New mode |
| --- | --- | --- |
| `UserPromptSubmit` | Silent below 70% of the measurement window. Between 70 and 85, one short warning naming the number. Past 85, the stop instruction | Silent below 70% of the measurement window. Past it, one warning per compaction cycle to move decisions to ADRs and everything else to its artifact before compaction |
| `PreToolUse` | Nothing below 85% of the measurement window. Past it, denies tool calls until a handoff is written | The same once-per-cycle warning as `additionalContext`, never a denial |
| `PreCompact` | Writes a mechanical handoff before the session's own memory is rewritten, unless the session wrote one since the stop fired carrying its `session:` line | Prints instructions for Claude Code's summary to keep the plan being run and its `next:` step, decisions not yet in an ADR or artifact, and the files being changed. Writes no handoff |
| `SessionStart` (`compact`) | Nothing | Names the plan the session was running and `keel plan status <plan>`, which gives its place again. Names no handoff |

The `warned` state file holds a cycle's warning and goes when a measurement falls below the
threshold again, as it does after compaction. `PreToolUse` never warns or denies on `Write`,
`Edit`, `NotebookEdit`, `Read`, `TodoWrite`, `TaskCreate` or `TaskUpdate`.

**The thresholds are taken of the point where compaction fires.** Claude Code compacts 33000 tokens
below its auto-compact window, at every window probed on 2.1.346, so the measurement window is the
auto-compact window less 33000: 367000 for a 1M session with nothing set, 167000 for a 200K one. A
compaction recorded in the transcript is already that point and is used as it is. One above a full
window a tool event reported was not made within it, so that window less 33000 is used instead; one
above a full window inferred from the model string proves the window is larger, and is used as it
is. The full window is the `context_window_size` a tool event reports, remembered for the session so
a prompt uses it too; with none reported, it is inferred from the model string and observation, with
`gates.context_window` as a floor. Claude Code compacts a 1M session near 400K, long before 70% of
1M, so the auto-compact window is the first usable value of the sources below, never above a full
window a tool event reported nor above 1,000,000: `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, a plain
integer or one with a `k` or `M` suffix, raised to 100000; `autoCompactWindow` in the project's
`.claude/settings.local.json`, then `.claude/settings.json`, then the user settings file
(`settings.json` under `CLAUDE_CONFIG_DIR` where that is set), where it is read only as a JSON number
with no fractional part and 100000 or more, any string ignored, and where, within each file, a
`modelSettings` entry for the session's model (its id, ignoring case and a trailing `[1m]`, or the
`opus`, `sonnet`, `haiku` or `fable` family it names) comes before the file's own value; the largest
automatic compaction recorded in the session's transcript; 400000 when the full window is 1,000,000
or more; otherwise the full window. In the new mode, a window the variable or a settings file sets
is capped at 1,000,000 rather than at a full window only inferred, since the developer or keel set
it and a guess is no evidence against it. `KEEL_CONTEXT_WINDOW`, where set, is the measurement
window, used as set, and overrides all of these. `keel doctor` names the auto-compact window it can
see, its
source and the point where compaction fires, and each per-model value with its file.

**Occupancy is read, not estimated.** Claude Code's transcript records the usage the API reported for
each request, so the last main-thread assistant turn gives the answer directly:

```text
input_tokens + cache_creation_input_tokens + cache_read_input_tokens + output_tokens
```

The cache fields are the entire measurement, and missing them is the obvious mistake. On a long
session `input_tokens` is routinely 1, because everything before the last message is a cache read. A
watchdog reading `input_tokens` alone reports a session at 99% of its window as using one token.

**A compaction reads as 0.** A main-thread `compact_boundary` entry after the last usage row means
that row measured a context compaction has since ended, so occupancy reads as 0, with no warning
and no stop, until a new assistant turn carries usage. Read as current, the old row would stop a
session compaction had just emptied. A boundary in the transcript's tail settles the measurement
there, so the whole file is not read on every event between the compaction and the next turn.

**Sidechain entries are excluded.** A subagent's context is discarded when it returns, which is the
whole reason for the delegation table above. Counting its usage would report the main thread as full
because a subagent read twenty files, and the watchdog would punish exactly the behaviour this
document recommends.

<!-- keel:claim gate=context-watch harness=claude -->
**A subagent is left alone.** An event carrying a non-empty `agent_type` and a non-empty
`agent_id` comes from a subagent, told apart as `hooks/review-guard` tells one, and the watchdog
answers it with nothing and writes no state for it. Its context is its own and is discarded when
it returns, and no field on its event is known to name its own transcript, so the transcript the
event names measures its coordinator. Either field alone is the main session, watched as any main
session is: one started with `--agent` carries `agent_type` and no `agent_id`.

**It does not violate rule 1.** The hook is silent below the warn threshold, so an ordinary session
emits nothing. What it does emit is appended after the conversation rather than into the prefix, so
no cached bytes move either way. This is the one place a volatile value is acceptable, and only
because of where it lands.

**The stop is a pause, not a wall.** It exists only in the stop and handoff mode, where `Write`,
`Edit` and `Read` stay available past the threshold, because a session told to write a handoff
while writing is refused cannot comply. The block lifts as
soon as the handoff is refreshed. A wall would be turned off permanently after the first time it cost
somebody an hour, and then nothing would be watching at all.

**Escape hatches**, per decision 3: `KEEL_CONTEXT_WATCH=off` for a shell, `gates.context_watch: false`
for a project, `gates.context_warn_pct` and `gates.context_stop_pct` to move the thresholds (only
the first has an effect in the new mode, which has no stop), `KEEL_CONTEXT_WINDOW` to set the measurement window
when the point keel works out is not the one a session compacts at, and `KEEL_CONTEXT_HANDOFF=on`
to keep every session started from that environment in the stop and handoff mode whatever keel
enabled. 85 is a judgement, not a fact about any model.

**The handoff lands in `.keel/handoff.md`, git-ignored, and not in the docs tree.** Only the stop
and handoff mode writes one; in a project enabled for the new mode, `keel doctor` names a leftover
handoff once, so its durable content is moved before it is discarded. It is session state rather
than project knowledge: it is stale the moment work resumes, and a file the tooling writes into a
committed tree is swept into the next commit by `git add -A`, which happened twice
before this moved. `.keel/` is where keel's own state already lives, beside `profile.json`, and
`keel doctor` fails if the file is committable.

The rule that makes ignoring it safe, and which is why the stop instruction and the written template
both carry it: **anything durable in a handoff moves to its real home before the file is discarded**,
a decision to an ADR under `decisions/`, everything else to the artifact it belongs to. One handoff
in this repository's own history carried six decisions recorded nowhere else. Ignoring the file
without that rule turns a scratch file into a shredder.

The accepted cost, stated so nobody rediscovers it as a bug: an ignored handoff does not travel. A
teammate picking up the branch from GitHub gets the branch without the note, and `git add -f` covers
the rare case where sharing it is wanted.

<!-- keel:claim gate=session-start harness=claude -->
**An empty marker under `~/.local/state/keel/handoff-seen`, one per repository, exists because
nothing deletes a handoff.** The `session-start` gate fires on startup and clear as well as compact,
so naming the file whenever it is present made the pointer permanent: from the first compaction
onward every session in that repository was told the previous context had been compacted into it and
sent to a summary of a conversation it never had. The marker is written when the file is named and
compared by modification time, so a handoff is announced once and a new compaction is announced
again. An empty handoff is not named at all, which is what makes `context-budget` step 7 emptying it
the way to clear the pointer rather than a no-op. The pointer does not depend on the mode, so a
handoff left from the stop and handoff mode is named once in a new-mode session too.

The marker sits in the per-user state directory, `$XDG_STATE_HOME/keel/handoff-seen` when that
variable is an absolute path and `~/.local/state/keel/handoff-seen` otherwise, keyed on the
repository's path. It is outside the tree because `git add -A` can commit a marker there, and a
later checkout resets its modification time past an unread handoff, swallowing the pointer. It is
not under `$TMPDIR` because macOS clears files there after about three days, which names a
weeks-old handoff to a new session as new. With no usable state directory, or one that cannot be written, there is
no marker and the handoff is named every time, the safe direction. The marker under `$TMPDIR` is not
read, so every existing handoff is named once more after upgrading.

**A plan run carries on past the stop.** This is the stop and handoff mode; in the new mode there
is no stop, and the summary instructions and `SessionStart` in the table above carry a plan run's
place through compaction. The stop instruction keeps its four steps for an ordinary session, which
ends with telling the person to `/clear`. When coordinating a `keel:execute-plan`
run, the session is told to write the handoff naming the plan file and the `next:` line of
`keel plan status <plan>`, and then to carry on with the run, because compaction is safe when the
plan file holds the place. After compaction the run resumes from `keel plan status <plan>`, since
the handoff's `next:` line records only where the run stood at the stop and the run moves on after
it. `PreCompact` keeps a handoff written since the stop fired rather than replacing it with the
mechanical render, which would lose that `next:` line, and then removes the stop marker, so a later
stop in the same session blocks again until a newer handoff is written. Every session in the project
writes the same `.keel/handoff.md`, so the stop text asks for a line reading `session: <id>`, and
`PreCompact` keeps only a handoff that is newer than the marker and carries this session's line;
another session's handoff is replaced by the render. The line may carry a leading `-` or `*`,
surrounding backticks, a capital S or no space after the colon, and the id must match whole, so
`s-1` does not keep the handoff of `s-10`. A session with no id has no line to ask for, so for it a
handoff newer than the marker is enough. `PreCompact` also removes the
session's measurement cache, which describes the context compaction is about to end, so the first
event after compaction measures again rather than reusing that figure for up to 20 seconds. When the
marker cannot be removed, `PreCompact` sets its mtime to now, so the kept handoff is older than it
and the next stop blocks until a new one is written. Only when that touch fails as well is a line
naming the marker written to the library's stderr, and compaction still goes ahead; the hook sends
that stderr to `/dev/null`, so the line is not shown in a session. The `.stop`, `.measure`,
`.window`, `.compact`, `.mode` and `.warned` state files, `.window` holding the full window a tool
event reported, `.compact` the transcript's inode, the byte offset the last compaction scan reached
and the largest automatic compaction it found, so the next scan reads only what was appended since,
`.mode` the session's compaction mode, decided at its first event and kept until it ends, and
`.warned` the new mode's warning for the current compaction cycle, are named from the session id,
and an id holding `/`, `\`, `..` or a NUL is read as `nosession`, so no id names a
file outside the state directory.

<!-- keel:claim gate=context-watch harness=claude -->
**The state directory is private to its user.** The state files live in
`$TMPDIR/keel-context-watch-<euid>` (`/tmp` when `TMPDIR` is unset or empty), made with mode
`0700`, or, when it fails its check, in `${XDG_CACHE_HOME:-$HOME/.cache}/keel-context-watch`,
checked the same way. A directory is used only when `lstat` shows a real directory, not a symlink,
owned by this effective user at mode `0700`. One that is ours at any other mode is refused, not
tightened, because a symlink planted in it while it was loose would survive a chmod, and the
fallback is used instead. The check assumes the state directory's parent is sticky, as `/tmp` is,
or private to the user, so nobody else can rename or replace the directory after it passes. The
euid is predictable, so on a shared `/tmp` another local user can make the name first, as a
directory of their own or a symlink, and wait for the watchdog to write through it. Running without
state is no answer to that: with no stop marker, `PreCompact` writes the mechanical render over the
session's own handoff and a plan run loses its `next:` line. An unset `HOME` falls back to the
home directory from the user database; only a fallback that still does not resolve to an absolute
path, as for a user with no entry there, is skipped. Only when both directories fail does the
watchdog run without state files. The cached shortcut in bash reads only the `$TMPDIR` location,
and only when it is a real directory this user owns (`-d`, not `-L`, and `-O`) and the cache file in
it is a regular file this user owns, held to the same test; anything else falls through to python.

**The enable marker is per developer and per project, outside the tree.** `keel init`, `keel new`
and `keel doctor --fix` write it, on Claude Code 2.1.329 or later, at
`$XDG_STATE_HOME/keel/auto-compact/<key>` when that variable is an absolute path and under
`~/.local/state` otherwise, `<key>` being the project's real path (`pwd -P`) with every `/` replaced
by `_`, so a symlinked path reads the same marker. Its one line is `<epoch> <claude version>`, and a
marker already there is kept, so its time does not move. It is outside the tree because the Claude
Code version, and so the mode, is each developer's own. `keel doctor` removes it when Claude Code
is older than 2.1.329, so sessions started after a downgrade keep the stop and handoff. With no
usable state directory there is no marker and every session is in the stop and handoff mode.

## Session hygiene, the part skills cannot enforce

`context-budget` documents this and the prompting cheatsheet repeats it, because it is
the user's lever, not the model's:

- `/clear` between unrelated tasks. The artifact chain means nothing is lost.
- Start a task by pointing at its plan file, not by re-explaining the project.
- Prefer "read `docs/keel/architecture/payouts.md` then do X" over pasting the architecture.
- Long debugging sessions accumulate dead ends. Once the root cause is found, `/clear` and
  fix in a fresh session with just the finding.

## Reply length is output cost, and it was ungoverned

Everything above budgets **input**: what sits in the prefix of every request. Reply length is
**output**, and until 2026-08-16 nothing here addressed it, even though the same request that
carries the block also carries however many tokens the model chooses to write back.

<!-- keel:claim gate=session-start harness=claude -->
**The rule is on by default and it is not free.** `hooks/session-start` selects one paragraph from
`conventions.response_style` and `conventions.explain_level` together, and from `outputStyle` in
the `.claude/settings.json` and `.claude/settings.local.json` beside the profile, so there are five
forms and not two. The local file wins when it sets the key, and the user-level settings file in
the home directory is not read. Every form also carries the loaded plugin's version since
2026-09-02. Measured 2026-11-02 against `VERSION` 0.27.0:

| `response_style` | `explain_level` | Injected | Chars | Tokens |
| --- | --- | --- | --- | --- |
| `terse` | `technical` | the brevity paragraph | 1,279 | 355 |
| `terse` | `plain` | brevity and define-on-first-use | 1,278 | 355 |
| `verbose` | `technical` | nothing | 1,077 | 299 |
| `verbose` | `plain` | define-on-first-use | 1,268 | 352 |
| `terse`, with `"outputStyle": "keel:keel terse"` set | `technical` | nothing, the style carries the brevity rule | 1,077 | 299 |

**These figures moved twice and the table did not follow the first time**, which is worth recording
because NFR-05 exists to stop exactly that. It carried the 2026-08-18 measurement (1,284 / 1,283 /
1,082 / 1,273) until 2026-09-02, through the 2026-08-30 trim that cut every form by 18 characters
when `design-database` joined the router. The prose above records that trim; this table did not.
A figure with a date on it is trusted long after the date stops meaning anything.

**The version line costs 13 characters, not 12**, and the arithmetic misleads in a way worth
naming: the string is `keel 0.17.0`, eleven characters, plus a newline the hook's `escape` renders
as a two-character `\n` in the JSON. Someone counting the literal gets twelve and concludes there
is more room than there is. The hook drops any `VERSION` longer than twelve characters for the same
reason, which is what the nineteen characters NFR-01 left will bear. Twelve is chosen rather than a
rounder number because it is the largest that fits, and it accommodates a pre-release:
`0.17.0-rc.12` is twelve and puts the worst form at 1,285 exactly.

The profile defaults cost **355** against a 250 target and a 400 ceiling. That is 55 tokens of
input in every request of every session, spent to shorten output in some of them, and the
direction of that trade has never been measured. It was taken as an explicit instruction on
2026-08-16, not as an inference, and it is recorded here rather than buried because the 45 tokens
of remaining headroom are now the tightest budget in this document. **Six characters of that
headroom are what is left**, since NFR-01 caps every form at 1,285 and the worst is 1,279.
`tests/validate-skills.sh` fails at 1,286 rather than 1,285, because 1285 times 10 over 36
truncates to 356 and 356 is not over 356. A project `keel init` set up pays 299 rather than 355,
because init also selects the keel terse style, which carries the brevity rule.

`NFR-01` of `docs/prd/plain-language-chat.md` holds every combination at or under 356 for exactly
that reason, so adding a dial did not spend the headroom. The sensitive paths did, on 2027-01-01: a
project with `hard_block_paths` <!-- keel:claim gate=session-start harness=claude --> gets one more line, at most about 150 characters, bounded by the 400
ceiling and not by `NFR-01` (ADR-0031). In a session after a compaction, which also carries the
handoff pointer, the two together can pass 400. `tests/validate-skills.sh` measures all
five rather than whichever one the local profile and settings select.

`output-styles/keel-terse.md` ships with the plugin and costs zero against these budgets, and
selecting it takes the 202-character brevity paragraph out of the prefix. `keel init` selects it
for the project by writing `"outputStyle": "keel:keel terse"` into `.claude/settings.json`, so it
applies beside the per-request prefix in every keel repository, and `/config` selects it for a
non-keel one. A teammate without keel loaded gets no error, only no style, because Claude Code
falls back silently on a style name it cannot resolve. The managed block was never an option for
either: it sits in every request, and its budget is the tightest in the table.

**What it governs.** Chat only. The rule it encodes is that artifact detail and reply length are
separate dials: a PRD or a plan is as long as its skill requires, and the reply stops restating it.
The statements keel's gates depend on are exempt by name, because they are all short and a brevity
instruction would otherwise trade them away first.

**Three limits, stated rather than discovered.**

1. **It does not reach subagents.** A subagent runs its own system prompt and the SessionStart
   injection is the main thread's, so a delegated report comes back at whatever length that agent
   chose. `repo-snapshot`, `port-assess`, `apex-port-plan`, `shape-idea` and `execute-plan` all
   delegate, so fan-out work is unaffected by either mechanism.
2. **keel's share of reply length has never been measured.** Open question 1 in
   `docs/ideas/concise-responses.md`: if keel is a small fraction of it, the saving is small and the
   value is the artifact-versus-chat rule rather than the tokens.
3. **Nothing enforces it.** Unlike every budget in the table above, there is no check. A reply is
   not a file, so `keel doctor` cannot size one.

## Measuring it

`context-budget` produces `docs/keel/context-audit.md`. The three keel-owned rows below are this
plugin's real figures. The block row was re-measured on 2026-08-19 after the template was trimmed;
the other two are unchanged since 2026-08-16. The project rows are one repository's and vary. The
descriptions row carries two numbers, because they answer different questions. Its budget is derived
at the per-skill target of 44 times the skill count, so it moves every time a skill is added and says
whether the descriptions are the right size; the fixed 1,320 ceiling beside it says whether there are
too many of them. `tests/validate-skills.sh` enforces the second:

```markdown
# Context audit, 2026-08-16

## Always loaded
| Source                             | Tokens | Budget | Status |
|------------------------------------|--------|--------|--------|
| CLAUDE.md keel block               |    469 |    450 | OVER   |
| CLAUDE.md project                  |  1,890 |    500 | OVER   |
| SessionStart injection             |    356 |    250 | OVER   |
| Skill descriptions (24, ceil 1,320)|  1,066 |  1,056 | OVER   |
| Total                              |  3,781 |  2,256 | OVER   |

## Cache hazards
- CLAUDE.md line 84 embeds a "last updated" date. Changing it invalidates the cache
  for every request. Remove it or move it below the managed block.

## Recommendations
1. Move the 40-line deployment section out of CLAUDE.md into
   docs/keel/runbooks/deploy.md. Saves ~1,100 tokens per request.
2. Three skills are over the 700-word target: security-audit, setup-deployment,
   write-docs. Each needs a passing eval arm at that length, per ADR-0001.
```

Token counts come from the Anthropic count-tokens endpoint where an API key is available,
and a `chars / 3.6` estimate otherwise, which is close enough for budgeting.
