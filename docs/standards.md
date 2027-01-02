# Coding standards: keel

| | |
|---|---|
| Derived from | All 9 skills, 3 scripts, and 3 templates, at commit `2e698ff` |
| Date | 2026-08-11 |
| Enforced by | `tests/run-tests.sh`, which runs `tests/validate-skills.sh`, `tests/no-internal-leaks.sh`, `tests/supply-chain-scan.sh`, and `shellcheck` from the profile; and ruff over `lib/` in CI only |
| Departures from House defaults | Listed in the last section |

> Anything a linter can check is not in this file, by design. If you find a formatting rule here,
> move it into `tests/validate-skills.sh` and delete it from here.

## Already mechanical

These are checked by `tests/validate-skills.sh`, so they are not conventions you need to
remember. Listed only so you know what you are covered for:

frontmatter has `name` and `description`; the description starts with "Use when" and is under 260
<!-- keel:claim property=validated_word_ceiling harness=claude -->
characters; the body is within the 700 word ceiling of ADR-0011 and says how many words are left
once it is within 30 of it; no `@` links;
no hardcoded `docs/keel` path
in a skill or template; no `{{DOCS_ROOT}}` in a skill; relative links resolve; no em or en dashes.

Each of those rules exists because it was broken during development, usually by whoever had just
written it. That is why they are enforced rather than documented.

---

## Skills are markdown, and the body is a budget

**Rule:** a skill body is at most 700 words, a hard limit with no eval-arm exception, by ADR-0011.
`tests/validate-skills.sh` fails a body over 700 and warns from 671; never raise the number. Room
comes from taking out reasons, then duplicates a linked reference states in full, then step detail.

**Within 30 words of the ceiling the warning says how many are left**, added 2026-08-20 under
ADR-0001's 900 and kept by ADR-0011 at 700. A warning without the number reads the same at 671 as
at 699, and only the second is a body where the next edit fails the suite.
**`write-plan` was at 897 under the old ceiling, three words of headroom**, and `execute-plan` was
at 884 with sixteen; both were found by trying to edit them rather than by reading anything. The
warning reaches whoever is about to edit a body at the moment they run the suite.

**`write-plan`'s relocation was rejected on 2026-08-20 and revisited on 2026-09-04.** The earlier
reading was that all eight sections are instruction at the point of use, so the four mechanical
self-review checks in Step 5 would be skipped behind a link. What it missed is that those checks
were never only in the body: `references/plan-template.md` carries a six-item self-review that is a
superset of them, and `references/plan-review.md` already summarises them and holds the
measured-failure evidence verbatim. The body was restating a reference it tells the reader to open
at Step 3, so this was a deduplication rather than a relocation. Body 897 to 673.

**The earlier reasoning was not disproved, and half of it still stands.** Nobody has measured
whether a planner skips a check behind a link. Step 4's placeholder list stays in the body for
exactly that reason: unlike the self-review, it exists nowhere else. A section that exists only in
the body still belongs in it, and reaching for a reference is still about what a reader needs at one
step, not a way to buy words.

**Why:** the body loads on every invocation, so length has a real per-use cost, and a long enough
body gets skimmed rather than followed. The previous numbers were 400 and 600 under a hard 700, and
they failed in a specific way worth remembering: the targets were documented and unchecked while
the ceiling was enforced, so bodies went where the check was. By 2026-08-16 no skill met 400, four
were under 600, and fifteen of 24 sat within 20 words of the ceiling. **Bodies settle against
whatever number is enforced**, so the remedy is text that leaves the body, not another number.

**Example:** `skills/coding-standards/SKILL.md` is the case ADR-0001 took to show that moving
detail out has a floor: it carried 12 reference files and 17,816 words against a body of 683 then,
and with its reasons moved out carries 19 and 27,092 against 645 today, so the floor did not hold.
Reach for a reference because a reader needs it at one step, not as a way to buy words.

## Subagent briefs stay in the body, or the dispatching step says to read them

**Rule:** detail belongs in `references/`, except a brief the skill dispatches to a subagent. That
stays in the body unless it would push the body past ADR-0011's 700 ceiling. Then the step that
dispatches links the brief and says to read it before building the call, and where the brief
carries checks the skill exists for, the body names them too.

**Why:** a brief in a reference file is one the model may not have loaded at the moment it builds
the dispatch. Progressive disclosure is right for reading and wrong for constructing a call. Three
briefs do not fit their bodies: `execute-plan`'s three prompts, `write-plan`'s plan review, and
`review-code`'s rubric pass, over 1,000 words against a body held under 700 words. For those, the
instruction at the step stands in for the brief being there, and the named checks let a driver that
skipped the brief see what its dispatch left out.

**Example:** `skills/repo-snapshot/SKILL.md` keeps its agent table inline and moves the eleven
output sections to `references/section-templates.md`. `skills/review-code/SKILL.md` step 3 says to
read `references/rubric-pass.md` before dispatching and names the six checks it carries.

## A check is never stricter than correct output

**Rule:** when a mechanical check disagrees with output you believe is correct, the check is wrong
until proven otherwise. Fix it, then pin the case in `tests/test-validate-skills.sh`.

**Why:** five times during development a proxy rule rejected valid work. Too loose misses a
defect; too strict teaches people to ignore checks, which is unrecoverable.

**Example:** `tests/test-validate-skills.sh` carries two must-not-reject cases: prose naming the
default docs root, and a template comment doing the same. See `docs/02-skill-catalog.md`.

## A check fails on what it cannot read

**Rule:** a check, gate or parser that reads a hand-written format reports a line it cannot read,
and exits non-zero on it. It never counts that line as empty or absent.

**Why:** over three review rounds on 2026-12-30, forms of the follow-up list came up that hid an
open item: `- follow-up: two items`, a nested list, and an item under `- follow-up: none`.
`keel plan status` read each as nothing open, so a gate passed with work open.

**Example:** `followup()` in `cli/keel` finds each of those forms, and `keel plan status` prints it
as a `problem: line <N> ...` line and exits 1.

## Prose wraps at 100 columns; tables do not

**Rule:** wrap prose at 100. Leave table rows and code blocks on one line however long.

**Why:** wrapped tables are unreadable in raw markdown, and this repository is read raw more often
than rendered.

**Example:** the longest line in `skills/` is 227 characters and is a table row. No prose line
exceeds 100.

## Every rule carries its reason, and its reason is usually a scar

**Rule:** a rule in a skill states why, preferably naming the failure that produced it.

**Why:** an unexplained rule gets relitigated or rationalised away under pressure, which is
exactly when it matters. A rule attached to a real failure survives.

**Example:** the coverage figure rule in `repo-snapshot` records that a committed report said
1.94% where the truth was 23.29%. The number is what makes the rule stick.

## Tests are bash, and the validator has its own tests

**Rule:** no test framework, no runtime dependency. A script that validates the repo gets tests
proving it catches what it claims.

**Why:** the CLI must run on any machine with no install step, so its tests must too. And a
validator that silently passes everything is worse than none.

**Example:** `tests/validate-skills.sh` is checked by `tests/test-validate-skills.sh`, 34 cases,
including both directions.

## Scripts parse under bash 3.2, which a heredoc inside `$( )` can break

**Rule:** a script must parse under `/bin/bash` 3.2, macOS's own. Read a long heredoc into a
variable first (`IFS= read -r -d '' script <<'PY' || true`), then capture the command fed from it.

**Why:** bash 3.2 scans a heredoc inside `$( )` for balanced backticks and quotes even when the
delimiter is quoted, so one backtick in a Python comment stops the whole file parsing. That shipped
in `hooks/review-guard`: every Bash call a keel reviewer made on stock macOS exited 2. CI's Linux
job, on bash 5, passed; only its macOS job failed.

**Example:** `tests/test-review-guard.sh` runs the hook under `/bin/bash` by name. The other
`$( ... <<'PY'` sites in `cli/keel` and `lib/` parse today only because their bodies happen to
balance.

## Evidence about the tooling comes from the tooling, not from the shell around it

**Rule:** when a result is evidence about what keel does, take it from the command itself. Use
`/usr/bin/grep` or `bash -c` rather than bare `grep`, use absolute paths in a background shell, read
the log rather than the exit line, and let a slow command finish before calling it hung.

**Why:** each of the three below produced a confident wrong answer, and a wrong answer about your
own tooling is worse than no answer, because it gets acted on. None of them is a bug in keel and
none can be linted, which is why they live here.

**Example, the shell's `grep` is not the one keel runs.** It resolves to a wrapper function from the
author's zsh snapshot. It reported `detect_datastores` returning nothing on a repository where it
correctly returns postgres and redis, which read as a real defect. It has since also failed on glob
handling for `--include` where `/usr/bin/grep` would not.

**Example, a background shell does not start in the repository.** `tests/run-tests.sh` launched from
one begins in the parent directory. Two runs reported `SUITE EXIT: 0` having never executed, because
`echo "SUITE EXIT: $?"` reported the status of the `echo` and masked the 127.

**Example, `keel doctor` here takes about 11 minutes and is silent for most of it.** It runs every
`verify` command, and `verify.test` is the whole suite, which itself invokes `keel doctor` against
generated fixtures. It prints nothing between `verify.test_one is set` and the suite finishing, and
`ps` is misleading in both directions because the `( eval "$c" )` subshell inherits doctor's own
command line. It was killed twice on 2026-08-16 in the belief it had hung, then completed on its own
with exit 0.

The suite on its own measured 473 seconds on 2026-08-16 and is variable: an earlier run the same
afternoon was still in the supply chain cases when a ten minute limit killed it. Give both a
generous allowance and run them in the background rather than against a default timeout, because a
run cut short at the timeout looks exactly like a failure and is not one.

## Documentation lands with the change, not after

**Rule:** a change is not done until `README.md`, `CHANGELOG.md`, and the plan are updated in the
same pull request: the same commit for a task run alone, the records task at the join for a batch.

**Why:** a status line claiming 3 of 19 when 5 exist makes every other claim in the file suspect,
and a batch's records wait for its records task: batched tasks each writing them conflict at merge.

**Example:** `docs/plans/2026-10-16-plans-declare-batches.md` writes its batch's records in task 3.

## Shipped prose states the current state, and history lives in the changelog

**Rule:** a skill, reference, template, or document under `docs/` describes what is true now. No
past-tense narration of the work, no sentence explaining why something is *not* the case, no
rejected option described by what happened to it. When feedback shows a section is wrong, delete it
and write it again from the code rather than amending the sentence that carried the wrong claim.
`CHANGELOG.md` holds the history, and a superseding ADR holds a reversed decision.

**Why:** a skill is read by an agent mid-task with a decision to make, and it is loaded on every
invocation forever. A sentence that only makes sense to someone who saw the review has to be decoded
before it can be used. A rule stating the failure that produced it is a different thing and stays:
that scar is what the reader acts on.

**Example:** `skills/write-docs/references/current-state-prose.md` carries the tells and the
rewrites; section 8 of `skills/review-code/references/rubric.md` checks for them in a diff.

---

## Examples use generic names, never a real one

**Rule:** an example in a skill, reference, or template uses an obviously generic name.
`payments-api`, "a partner bank", `PROD-042-requirements.md`. Never a client, a partner, a real
repository, or a developer's absolute path.

**Why:** this plugin installs into every project. A reader who meets a real client name in a skill
assumes it means something to keel, and spends time working out what. It also discloses who we
work with, in a repository that may not stay private.

**Example:** `tests/no-internal-leaks.sh` enforces it and found eight of my own leaks on its first
run, including a client's document identifiers sitting in the profile example that ships to every
project.

## The leak scanner only catches what it has been told about

**Rule:** work that touches a client system adds that client's identifiers to the `DENY` list in
`tests/no-internal-leaks.sh`, with a sample in `SAMPLES` in `tests/test-no-leaks.sh`, **in the same
commit as the work**. Names, schemas, hosts, repository names, and the business vocabulary that
identifies them without naming them.

**Why:** the scanner is a denylist. It is silent about every identifier nobody has entered, so it is
at its weakest exactly when it is most needed: the first commit after meeting a new client, when
their names are fresh in the working tree and in the agent's context. Building `apex-export` put a
workspace schema, a hosting provider and two co-tenant schemas into this repository's orbit, and the
scanner passed the whole time because it had never heard of any of them.

**How it is enforced.** Two halves, and only one is mechanical:

- **Rot is mechanical.** `tests/test-no-leaks.sh` asks the scanner for its patterns via
  `--list-patterns`, runs it over a file containing a sample of every one, and fails if any pattern
  never fires. A hand written regex that stops matching after a rename cannot go unnoticed, and a
  new `DENY` entry with no sample fails immediately. `tests/run-tests.sh` runs this, and CI runs
  `tests/run-tests.sh`.
- **Absence is not.** No test can know about a client nobody has written down. That step is
  judgement, it belongs to whoever did the work, and it is why this rule is written here rather than
  left to the suite.

**Note on the denylist as disclosure.** Adding a name records that we met them. The header of
`tests/no-internal-leaks.sh` already carries the plan for this: before the repository is ever made
public, move `DENY` into a file outside the tree and have the script read it, falling back to the
generic path and document-identifier patterns when it is absent. Adding entries raises the cost of
skipping that step; it does not change the plan.

## A denylist ships with the test that proves every rule still fires

**Rule:** a scanner built from hand-written patterns (`tests/no-internal-leaks.sh`,
`tests/supply-chain-scan.sh`) exposes its rule ids, and its test runs a sample of every one through
it and fails when any never fires.

**Why:** a denylist that matches nothing still reports OK, and still counts the dead rules in its
total. Nothing else notices. This is not hypothetical here: two supply chain rules were written with
an empty regex alternative, `(ba|z|k|)sh`, which GNU grep accepts and this machine's grep rejects
outright. Both matched nothing, the scan said clean, and the summary said 19 rules. The coverage
test is the only reason it was found.

**Example:** `tests/test-supply-chain.sh` compares `--list-rules` against the ids that fired over a
fixture containing a sample of each. `tests/supply-chain-scan.sh` additionally refuses to start when
any rule fails to compile, so the same class of failure is now loud rather than caught on a good day.

## An exception to a scanner is written on the line, with its reason

**Rule:** where a scanner is wrong about a specific line, append `supply-chain-scan: allow <reason>`
to that line. Never widen a pattern, and never add a file to the skip list, to make one line pass.

**Why:** widening a rule to accommodate one exception silently stops catching the real thing
everywhere else, and a skip list hides a whole file from every rule at once. A per-line suppression
is visible in the diff that introduces it, is printed on every run afterwards, and is counted in the
summary, so growth is something a reviewer sees rather than discovers.

**Example:** most suppressions sit in `tests/test-keel-3.sh` and `tests/test-keel-4.sh`, on the
lines of tests that must contain what they prove the push guard or `keel scan --push` rejects. A
suppression with no reason is itself a finding.

## One definition per verify command

**Rule:** a verify command is defined once, in `.keel/profile.json`, and both the local runner and
CI read it from there. Never restate it in a workflow file.

**Why:** restating guarantees drift, because only one copy gets updated. The lint step here ran
`shellcheck` in CI and `shellcheck -S warning` locally, so CI failed on 52 findings nobody had seen.
The first instinct on that is to distrust the pipeline.

**Example:** `.github/workflows/ci.yml` reads `verify.lint` with `jq`; `tests/run-tests.sh` reads the
same field. Changing the severity now changes both.

**Exception:** ruff over `lib/` runs in CI only, as the `Python lint` job, by the maintainer's
decision of 2026-09-25, so a contributor needs nothing new installed. It is not a verify command,
so there is no second copy to drift; the cost is that a ruff finding first appears in CI, and the
job installs ruff by hash from `.github/ruff-requirements.txt` and names its rule set, so that it
only ever reports the tree.

## Review

Either Bernard Tebandeke or `gfsekamanya` reviews a skill change; both are not required. **No skill
change is merged by its own author unreviewed**, which is the property the two-reviewer rule exists
to guarantee. A skill affects every repository with the plugin installed, so it is not a solo
change even when it is a one-line change.

## Departures from House defaults

| Default | This project | Why |
|---|---|---|
| Strict type checking on | Not applicable | No typed language here. Skills are markdown, scripts are bash |
| A bug fix ships with a test that reproduced it | Applies to `tests/`, not to skills | A skill's equivalent is a behavioural eval, which needs the Phase 6 harness. Recorded as a real gap in `CHANGELOG.md` |
| Migrations forward-only | Not applicable | No database |
| Scripts are bash, and `python3` is optional | `keel apex-export` requires `python3` and fails loudly without it | The work is parsing megabytes of JSON out of a database client, intersecting a wanted column list against a live catalog, and writing a file tree. Every bash version of that is a worse version of what the standard library already does. A half working export is worse than none, because the artifact's whole value is that an agent trusts what it reads. `apex_missing_deps` in `lib/apex-export.sh` names what is missing rather than degrading |
| The managed CLAUDE.md block meets its 450-token target | This repository renders it at about 469 tokens, over the target and under the 700 ceiling | See below. Recorded 2026-08-16, narrowed 2026-08-19 when the template itself came inside the target |

The eval gap is temporary and has an end condition, tracked in `CHANGELOG.md`. The `python3`
departure is permanent and scoped to one command; nothing else in `cli/keel` gained a hard
dependency. The subagent status line, inlined from `lib/subagent_statusline.py` into
`settings.json`, also runs on `python3` and is not a hard dependency: without it the command exits
non-zero, and the 2.1.296 client answers by showing the default rows (read from its source, not
probed).

**The template is no longer the reason, and the original reasoning was wrong.** Task 7.5 recorded
this on the argument that closing the gap "means removing about a quarter of the block, and the block
is rules end to end with no summary prose to cut, so a trim of that size deletes a rule rather than
words". That was tested on 2026-08-19 and did not hold. The template went from 598 to 421 rendered
tokens, a 30 percent cut, with all of its rules intact: the `###` headings became bold run-in leads
and the prose was rewritten. The words were there; nobody had tried to find them, because
`tests/test-keel.sh` asserted only the 700 ceiling and a target nothing asserts is a comment.

**What remains is a property of this profile, not of the template.** A rendered block substitutes the
three verify commands and the docs root, so its size varies per project. This repository's
`verify.lint` is a single 160 character `shellcheck` invocation naming every file it checks, and
`verify.typecheck` is null, which renders an explanatory line rather than nothing. Those two put 198
characters of commands in a block where the fixture has 37, which is the whole of the 48 token
difference between 421 and 469. A project with ordinary verify commands is inside the target.

**Its end condition:** this closes when `verify.lint` becomes short, by moving the file list into a
script that CI and the profile both call. That is a change to how this repository lints rather than
to what keel ships, which is why it is not folded into the template work. Until then `keel doctor`
warns here and nowhere that installs keel normally, the 700 ceiling still fails, and the figure is
re-measured at each release rather than assumed. A block that grows past 700 is not covered.

**Closed 2026-09-19. Three skills named their dispatch model without announcing it, historically.**
The rule in "A dispatch names its model" is unconditional and stays that way. `apex-port-plan`,
`write-plan`, `shape-idea` and `security-audit` carried the clause, four of the seven delegating
skills; `repo-snapshot`, `port-assess` and `write-docs` did not, which was found on 2026-08-20 by a
run that dispatched six correctly pinned `sonnet` agents and announced nothing.

**What blocked each, measured 2026-08-20.** `repo-snapshot` was 699 words and `port-assess` 699, one
word each under ADR-0001's 700-word target, and the clause cost about eight. `write-docs` was 738,
already over the target and inside the 900 ceiling, so any addition carried an ADR-0001 obligation
to re-run its eval arm at the new length. The clause was cut from these three when the pin was
added, on the argument recorded above that the announcement costs nothing. It did not.

**Closed by the label form, not by the stream.** The eval harness can read the dispatch model out of
`--output-format stream-json`, which is why the pin was never in doubt; that reaches whoever runs an
arm and nobody else, so it never discharged this departure. What closed it: the announcement moved
from a spoken sentence to the dispatch's own `description` (see above), which is at least as cheap
to say. All three now carry it: `repo-snapshot` and `port-assess` each freed the words at their next
edit rather than waiting on a task of their own, and `write-docs` stayed at its already-discharged
756 words by trimming the same count it spent, which kept its eval arm valid under ADR-0001's rule
of the time, that an arm discharges the length it ran at.

**This repository branches and reviews like any other.** Work goes on a branch, lands through a
pull request, and `ship`'s check 8 applies here with no exception. Every commit on `main` arrives as
a merge.

## The renderer is pure, and that is a testable property

**Rule:** `lib/apex_render.py` never opens a connection or spawns a process. All I/O lives in
`lib/apex_export.py`.

**Why:** it is what lets `tests/test-apex-export.sh` drive the entire rendering path from a
committed capture fixture with no Oracle instance anywhere. Thirty three cases run in CI on a
runner that has never seen a database.

**Example:** the test asserts the property directly, by grepping `apex_render.py` for `subprocess`
and `run_sqlcl`. Without that case the split erodes on the first convenient import and the offline
suite quietly stops proving anything about a live run.

## A gate is never weakened so this repository can pass it

**Rule:** where keel's own gate refuses this repository, the repository changes or the refusal is
recorded as a departure with an end condition. The gate does not move.

**Why:** every gate here is also advice given to every project with the plugin installed. A check
relaxed so its author can ship is worth nothing to the next reader, who has no way to tell which
rules were meant and which were negotiated. This is the one rule that keeps the rest honest, and it
is why the departures table above exists at all rather than being quietly empty.

## A dispatch names its model, and says so

**Rule:** a skill that dispatches a subagent names the routing at the dispatch site and leads the
dispatch's own `description` with it: `<profile>: <task>`, the profile named exactly as the body
names it. Wide mechanical reading goes to the delegation profile `keel-fanout`. Anything writing
code under a gate, or judging another agent's verdict, stays `inherit`, labelled the same way and
never omitted: an unlabelled dispatch is ambiguous between inherited and forgotten, and the reader
cannot tell which from the transcript alone.
**One exception, since 2026-10-16 (ADR-0008):** an implementer whose plan names `keel-implementer`
as its routing runs on the delegation profile `keel-implementer`, labelled `keel-implementer: `.
Only the implementer: every review, spec pass and plan review stays `inherit` whatever the plan
says, and a plan that names nothing keeps its implementer on `inherit`.
`tests/validate-skills.sh` fails a dispatch that names no routing at all, since 2026-08-20, and
since 2026-09-06 fails a body that names a vendor model alias at all.

**The announcement moved from a spoken line to the dispatch's own label on 2026-09-19.** It used to
mean a sentence in the reply, said once and easy to scroll past. The harness renders a dispatch as
`Agent(<description>)`, and that label sits beside the call it names for as long as the transcript
does, which a sentence elsewhere does not: a person watching a run on a top-tier model could not
otherwise see that one step of it ran on a cheaper one, which is the wrong thing to be invisible for
a plugin whose whole proposition is that the standard of work is known. Leading the description
rather than trailing it matters for the same reason a trailing tag would fail: a narrow pane
truncates the end of a label first, which is exactly when the model name matters most.
**Confirmed on Claude Code**, where `description` is the exact string the harness renders. Landed
in all eight delegating skills:
`apex-port-plan`, `shape-idea`, `write-plan`, `security-audit`, `repo-snapshot`, `port-assess`,
`review-code` and `write-docs`, plus `execute-plan`'s `references/subagent-prompts.md` and `references/parallel-batches.md`.

**On Claude Code the model is shown as well as stated, since 2026-10-13.** <!-- keel:claim property=subagent_row_model harness=claude -->
keel's `settings.json` sets a subagent status line that writes each running subagent's resolved
model after its description, when the description starts with a label keel's dispatches write:
`inherit: `, `keel-fanout: ` or `keel-implementer: `, as written above. A row labelled
`keel-fanout: ` that runs on the main model is then visible to the person the label is for. Only
those rows are overridden, because a status line replaces the whole row: another plugin's subagent,
or one the user started, keeps its default row (per the vendor docs, not observed: "omit a task's id
to keep the default rendering", and every probed row was labelled or overridden). The label is
matched at the start of the description once control characters are dropped from it, because that is
the text drawn; label text later in a description, or a label missing its space,
does not count. `LABELS` in
`lib/subagent_statusline.py` must name each dispatch profile the standard defines, so a new profile
needs an entry there or its rows keep the default rendering. As read from the client's source, the
row leads with the agent's name, or its type when it has no name, so for an unnamed agent the same
row shows whether a `keel-fanout: ` dispatch ran as the `keel-fanout` agent, but only while the lead
is shown, and the lead is the first thing a narrow pane takes away. On a narrow pane a row gives way
in this order: the lead is shortened with an ellipsis if the room left keeps at least three of its
characters, and dropped otherwise; then the token count is dropped; then the end of the label is cut
with an ellipsis, and only when no form of the row holds the whole label; the model is never cut. So
a label that fits whole is never cut, and a wider pane never shortens it. It shows and does not
judge: a flag would have to know how Claude Code resolves a profile. A row it overrides loses the
default row's live progress summary, elapsed time and queued count. The command is the script
inlined, generated from `lib/subagent_statusline.py` by
`tests/generate-harness-artifacts.sh subagent-settings`, because `${CLAUDE_PLUGIN_ROOT}` does not
resolve in a plugin `settings.json` and a path to the script would have nothing to start from. A
user's own `subagentStatusLine` taking precedence over the plugin's is from the vendor docs and was
not probed. claude.ai refuses a plugin whose command here is over 2,000 characters or holds a
newline, so the generator leaves comments and docstrings out and passes the script to `exec` as one
string. `tests/test-subagent-statusline.sh` checks both. Observed on macOS with `--plugin-dir`, in a
captured pseudo-terminal session, for background agents. A run by hand did not show the model while
the agents ran, and why is unexplained; foreground agents, a named agent, an installed plugin and
Windows were not observed. The probe ran an earlier version of the script as a plain `python3 -c`
command with a logging prelude; the shipped command leaves out comments and docstrings, runs through
`exec`, and adds `-I`, the text cleaning (of the description, name, agent type and model), the label
gate and the narrow-pane order, which have run only under `sh -c` in the test suite.

**On Claude Code the `keel-fanout` agent file denies the `Edit`, `Write` and `NotebookEdit` tools, since 2026-10-13.** <!-- keel:claim property=agent_tool_denylist harness=claude -->
Its agent file sets `disallowedTools: Edit, Write, NotebookEdit`, because a fan-out reports leads
and a reader that edits is a writer nobody reviewed. A tool not named there, such as an MCP write
tool, stays available to it. Bash stays too, because fan-out reading runs `git log` and `grep`, so
a Bash command could still change a file. Nothing pins that a dispatch whose description starts
`keel-fanout: ` selects this agent, so one that falls back to another agent type is not restricted.

**A body names a delegation profile, not a model alias.** It used to be an alias: `sonnet` for the
fan-outs, `inherit` for judgement. A body now names a **delegation profile**, and `agents/*.md` is
where Claude Code turns a profile into a model, so the measured choice lives in one file per
profile. Only `inherit` survives as a word a body may name, and it is **not** the neutral
replacement for the other four: it means the driver's model, which is the deliberate pin on
judgement work and the opposite of what a fan-out wants. Reading it as neutral inverts the routing
decision. Full model ids remain excluded, and where a profile resolves is Claude Code's business
rather than a skill body's.

**Why:** a session's model cannot be changed by a plugin, a hook, or the model itself. Checked
2026-08-16 against the Claude Code hooks documentation: no hook event exposes model selection. So
delegation is the only routing available, and it is not free, because a subagent starts cold and
re-reads context the main thread already holds. The payoff therefore depends on the work being
**long and mechanical**, not on it being **simple**, which is why nothing here keys on guessed
complexity: a router that did would be wrong in the direction nobody notices, since a cheap model
doing a poor job produces plausible output rather than an error.

Which model each profile should resolve to is still open, recorded as open question 3 in
`docs/ideas/model-routing.md`, which is also the standing evidence that a cheaper model passes every
structural check and is wrong twice as often.
The announcement was asked
for directly and was originally recorded here as costing nothing. **Corrected 2026-08-20:** it costs
body words, and in three skills there are none to spare. The rule stays as written and the shortfall
is a departure, listed in the departures table with its end condition.

**Where the words came from.** `repo-snapshot` and `port-assess` had one and three words of
headroom under ADR-0001's 700-word warning, so the dispatch sentences were tightened to fit the pin
rather than the pin being dropped or the ceiling crossed. The announcement clause, in its
2026-09-19 label form, now appears in all eight delegating skills and in
`skills/execute-plan/references/subagent-prompts.md` and `parallel-batches.md`.
**Corrected 2026-08-20:** this paragraph said two skills and did not name them, and the count was
checkable in one grep. The three that lacked it, `repo-snapshot`, `port-assess` and `write-docs`,
are closed above.

**The pin fires, measured 2026-08-20.** A dispatch run under `--output-format stream-json` shows the
`model` parameter on every `tool_use` block. That day a `repo-snapshot` run on a 189-file tree
dispatched six `Explore` agents all carrying `model: "sonnet"`, and `claude-sonnet-5` did more output
than the dispatcher. So the routing half of this rule is verified rather than assumed, which it had
never been. Detail in `tests/evals/results.md`, 2026-08-20.

**The stream does not replace the announcement, and the reason is who reads each.** `stream-json` is
available to whoever runs an eval arm. It is not available to a developer in an interactive session.
On Claude Code, since 2026-10-13, the subagent status line shows the resolved model of each running
row that carries a keel label (observed for background agents, as set out above); where a row does
not show it, the developer has no way to see which model a dispatch went to except by being told.
There that line is their only cost signal, and routing cheap work to a cheap model is worth little to a
team that cannot see it happening. The measurement above therefore closes an open question about the
pin; it buys no relief from the announcement, and the shortfall below is a departure rather than a
design.

## A shipped script reads no process substitution

**Rule:** no process substitution, `<(command)` or `>(command)`, in `cli/`, `hooks/`, `lib/` or the
two scanners in `tests/`. Read `"$(command)"` through a here-string, use `for` over `$(command)`
where the output is numbers or hashes, or a file where the list is NUL-separated.

**Why:** nothing waits for a process substitution's command, so it can exit during a later `printf`.
bash 3.2 does not restart a write its exit interrupts: the line is lost, with `write error:
Interrupted system call`. It failed CI's macOS job once in 115 runs, and in the pre-push scan the
lost line would be a file to refuse.

**Example:** `tests/test-grep-quiet.sh` fails on any shipped script that holds one.

## A test waits for what it asserts, never for a time

**Rule:** a test of overlap, order or a time limit waits for the event itself. A limit that only
stops a hang is a minute or more. A cost is asserted in processor time or as a ratio, not by the
clock. A stub that must answer inside one of keel's own limits is run once before the case.

**Why:** a loaded machine starts two processes seconds apart, and macOS checks each new executable
on its first run, one at a time: of 40 stubs first run together, 30 took over 5 seconds, and run
again none took over 0.02. Every flaky test found in December 2026 but one was one of these.

**Example:** `stub()` in `tests/test-run-tests.sh` runs each stub with an argument that exits before
its body, and `peak()` there waits for the second job instead of holding for a second.
