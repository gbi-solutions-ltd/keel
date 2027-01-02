# Skill Catalog

27 skills. Each row below is a build specification: the name, the trigger conditions that
go in the `description` frontmatter, what it reads, what it writes, and which of the 14
founding requirements it satisfies.

The count comes from `skills/`, which is the authority, and every skill in it has a section below.
That was not true until 0.5.0: `incident-response` shipped at 0.3.0 with no entry here, and the gap
survived two releases because nothing checked. The router, the shipped cheatsheet and the
SessionStart injection are now checked against `skills/` mechanically. **This file is not**, so it
stays a discipline: a skill added without a section here is a skill nobody can look up.

## A convention every skill obeys: checks must not be stricter than correct output

Five times during development a mechanical check flagged output that was correct:

| Check | What it wrongly rejected |
| --- | --- |
| "every requirement contains `must`" | `No token may be logged`, a correctly phrased prohibition |
| "no story title contains `and`" | `upload and download`, one story because shipping half delivers nothing |
| "every `Run:` command is in `profile.verify`" | A `grep` used to enumerate config defaults |
| "no file contains `docs/keel`" | Prose naming the default, and template header comments |
| The same `Run:` rule again, reintroduced in `execute-plan` | The same `grep` |

The pattern is always the same: a proxy for the real rule is easier to check than the rule, so
the proxy gets written down and then rejects valid work. The costs are asymmetric. A check that
is too loose misses a defect; a check that is too strict teaches people to ignore checks, and
that is unrecoverable.

**So: when a check disagrees with output you believe is correct, the check is wrong until proven
otherwise.** Fix the check, and add the case to `tests/validate-skills.sh` as a must-not-reject
test so it cannot regress. The validator already carries two such cases.

## Standards that cut across several skills

Four cross-cutting concerns live in `coding-standards`' references because more than one skill needs
them, and duplicating them would guarantee drift:

| Concern | Reference | Also read by |
| --- | --- | --- |
| Logging, telemetry, traces | `references/observability.md` | `setup-deployment` when wiring the exporter, `debug` when reading an error log |
| Frontend components, theming, browser security | `references/frontend.md` | `review-code`, `security-audit`, `design-architecture` |
| House defaults: writing, secrets, errors, money, data, tests | `references/house-defaults.md` | every skill that writes code |
| Database-backed testing | `tdd/references/writing-good-tests.md` | `write-plan` when planning a `verify` story |

Two of these carry house-specific requirements worth naming here, because they are easy to miss:

**Error logs are written to be pasted into an agent CLI.** An `error` line names the failing
operation in domain terms, carries the identifiers needed to reproduce as fields, and includes a
`remediation` field naming the skill to use. Whoever is on call pastes the line and the right work
starts. A stable short string, not generated prose, so it stays greppable.

**Observability backend is configurable, defaulting to SigNoz.** `profile.observability.backend`
accepts `signoz`, `grafana`, `datadog`, or `none`. Instrumentation is OpenTelemetry regardless, so
the vendor sits behind the exporter and a switch is configuration rather than a rewrite.

## Coverage against the 14 founding requirements

| # | Requirement | Skills |
| --- | ------------- | -------- |
| 1 | TDD | `tdd`, enforced by `execute-plan` |
| 2 | PRD generation, new and existing | `write-prd`, fed by `repo-snapshot` |
| 3 | Skill generation from good workflows | `create-skill` |
| 4 | Project documentation | `write-docs`, `write-plan`, `design-architecture` |
| 5 | Security aware development, audit before ship | `security-audit` + `security-guidance` plugin hooks (Claude Code only) + `ship` gate |
| 6 | Deployment setup | `setup-deployment` |
| 7 | Implementation plan execution | `execute-plan` |
| 8 | Debugging and root cause analysis | `debug` |
| 9 | Coding standards derived and documented, the mechanical ones moved into the linter. Enforced at ship under `gates.coding_standards`, and per task in a delegated `execute-plan` run | `coding-standards`, checked against a diff by `review-code`, refused at `ship` gate item 5 per `skills/ship/references/standards-gate.md`, and a `blocking` quality finding stops the tick per `skills/execute-plan/references/subagent-prompts.md` |
| 10 | Architecture and stack choices | `design-architecture` |
| 11 | Repository snapshots | `repo-snapshot` |
| 12 | Review, refactor, performance | `review-code`, `refactor`, `optimize-performance` |
| 13 | User stories from PRDs | `write-user-stories` |
| 14 | Memory optimization and prompt caching | `context-budget`, plus the design in doc 05 |

---

## 0. Router

### `keel`

**Trigger:** the user types `/keel`, says "keel", asks which skill fits, or starts substantive
work where no skill has been picked yet.
**Reads:** `.keel/profile.json`.
**Writes:** nothing.
**Does:** routes to one skill and follows it. This is the only skill whose body is a table of
"if the request looks like X, invoke Y". Kept under 200 words because the `SessionStart`
hook injects a compressed version of it into every session.

Routing table lives in [`templates/prompting-cheatsheet.md`](../templates/prompting-cheatsheet.md),
which is the same content shipped to users, so rules and docs cannot drift apart.

---

## 1. Discover

### `repo-snapshot`

**Trigger:** "what is this repo", onboarding onto an unfamiliar codebase, before writing a
PRD for an existing system, or a periodic health check.
**Reads:** the codebase.
**Writes:** `<docs_root>/snapshot.md`.
**Does:** the ten-section analysis from `cursor-starter/documentation/repository-snapshot.md`:
overview, architecture, structure, features, dev setup, documentation assessment, missing
docs, technical debt, health metrics, prioritised recommendations.

**Two changes from the source prompt.** First, it dispatches parallel `Explore` subagents
per area (entry points, data layer, API surface, tests, CI, config) so the raw file reads
land in subagent context, not the main thread. On a large repo this is the difference
between a 200k-token session and a 30k-token one. Second, it ends by proposing
`.keel/profile.json` values it detected, so snapshot and init reinforce each other.

### `apex-export`

**Trigger:** an Oracle APEX application id arrives with a database connection, or someone asks to
read, export, or migrate an APEX application.
**Reads:** the APEX dictionary views, through `keel apex-export`.
**Writes:** `<docs_root>/apex/APP-<id>/`.
**Does:** probes the APEX version, asks the catalog which dictionary columns that version actually
has, selects the intersection, and writes one directory per page with the SQL and PL/SQL in their
own files beside a `page.md`. Plus `xref.tsv`, one line per database object use, which is the file
that makes the export worth producing: `grep TABLE_NAME xref.tsv` answers what a schema change
breaks.

**Why not the native export.** `f100.sql` is the obvious artifact and it is the wrong one. Every
reference in it is a 14 digit internal id, so grepping it for a table name finds nothing, and it
is routinely tens of megabytes. It is kept under `raw/` behind `--raw`, as something to diff
against when a rendered page and the truth disagree, and nothing reads it by default.

The dictionary views also need lower privileges than `APEX_EXPORT`: any schema associated with the
workspace can read them, where the export API wants `APEX_ADMINISTRATOR_ROLE`. Asking a client for
a read only user is a conversation that succeeds; asking for a DBA account is one that does not.

### `apex-port-plan`

**Trigger:** deciding whether or how to port an APEX application, or scoping the migration.
**Reads:** an export produced by `apex-export`.
**Writes:** `<docs_root>/apex/APP-<id>/PORT-ASSESSMENT.md`.
**Does:** dispatches six `Explore` agents over the export (data, logic, screens, auth,
integrations, gaps), challenges the difficulty bands the tool computed, and writes one assessment
that ends by routing to `write-prd`, `design-architecture`, or `write-plan`.

**The bands are deliberately arguable.** `apex-export` computes a per page score from component
counts and writes every contribution into `page.md` as a table. The skill's job is to revise them
against what the packages behind the page actually do, and to record each revision. A band that
nobody challenged is still a judgement, and the assessment says so rather than letting a computed
number pass as an assessed one.

### `write-prd`

**Trigger:** a product idea, a feature to specify, "write requirements", "we need a PRD",
or an existing PRD that needs improving.
**Reads:** the snapshot at `profile.artifacts.snapshot` if that is set, otherwise `<docs_root>/snapshot.md`; existing PRD if refactoring.
**Writes:** `<docs_root>/prd/<slug>.md`; in `revise`, the existing PRD in place.
**Does:** three modes, picked by what the user has.

| Mode | When | Source |
| ------ | ------ | -------- |
| `from-idea` | rough idea, nothing written | `cursor-starter/planning/prd-from-idea.md` |
| `from-repo` | existing system, no PRD | snapshot plus code reading, reverse-engineers intent then confirms |
| `revise` | a PRD exists but is weak | `cursor-starter/planning/prd-refactor-existing.md` |

The third mode is `revise`, not `refactor`, so the mode name cannot be confused with the
`refactor` skill.

All three run the questionnaire first, one question per message, following the `brainstorming`
pattern from superpowers. The hard gate: no design or code until the PRD is approved in writing. A
change one session can finish goes to `tdd` instead, and a bug to `debug`.

Sections: executive summary, problem statement, vision and goals, users and personas,
functional requirements, non-functional requirements, technical constraints, UX
considerations, success metrics, milestones, assumptions, out of scope, open questions.

**Every requirement carries a stable ID and a status.** IDs (`FR-01`, `NFR-01`, `CON-01`) are
what `write-user-stories` traces to and what `write-plan` proves coverage against, so they are
not decoration. Status is `confirmed`, `inferred`, or `disputed`.

**In `from-repo` mode every requirement starts as `inferred`** and must be confirmed by the
user or left visibly inferred. This is the mode's whole value: what the code does and what the
product requires are different things, and a PRD that promotes an accident to a requirement is
worse than no PRD. The gap between the two is the deliverable.

---

## 2. Define

### `write-user-stories`

**Trigger:** a PRD exists and needs breaking down, "write user stories", "create tickets",
"break this into epics".
**Reads:** `<docs_root>/prd/<slug>.md`.
**Writes:** `profile.artifacts.stories` if that is set, added to in place, otherwise `<docs_root>/stories/<slug>.md`.
**Does:** epics, then features, then tasks. Every story carries: the `As a / I want / So that`
statement, Gherkin acceptance criteria, a size estimate, dependencies, and the PRD
requirement ID it traces to. That traceability field is what lets `write-plan` prove
coverage later.

### `design-database`

**Trigger:** "design a schema", "review this database", "normalise these tables", "what column
type", indexes or partitioning for a database.
**Reads:** the schema, from the database where possible, plus row counts.
**Writes:** a schema review whose sections are all filled.
**Does:** owns schema design and review of an existing database, and hands off everything that
already has an owner: engine choice to `design-architecture`, query latency to
`optimize-performance`, the ERD to `mermaid-patterns.md`.

Its content is a required-sections template rather than review technique, and the reason is
measured. A `create-skill` Step 1 baseline on 2026-08-19, recorded in `tests/evals/results.md`,
found an unseeded 32 bit key three months from exhaustion, a PCI exposure and two double-payment
paths with no skill at all. What it omitted was the sweep: column types were never swept,
denormalisation went unmentioned, no ERD was drawn, and partitioning appeared once in passing. So
the skill fixes the shape of the output, not the reasoning, per `create-skill` Step 2.

### `design-architecture`

**Trigger:** "how should we build this", stack choice, system design, "what database",
service boundaries, or a significant structural change to an existing system.
**Reads:** PRD, stories, snapshot, `.keel/profile.json`.
**Writes:** `<docs_root>/architecture/<slug>.md` and one `<docs_root>/decisions/ADR-NNNN-<slug>.md`
per material choice.
**Does:** merges `architecture-design.md` and `tech-stack-selection.md` from cursor-starter,
because in practice they are one conversation. Produces:

- Context and container diagrams in mermaid (C4 levels 1 and 2)
- A sequence diagram per critical path
- Component responsibilities and interfaces
- Data model and storage choice with reasoning
- 2 to 3 candidate stacks with trade-offs, then a recommendation, never a silent pick
- Scalability, failure modes, and security architecture
- ADRs in the standard format: context, decision, status, consequences, alternatives rejected

**Plugin call:** consults `context7` for current library facts before recommending anything
with a fast-moving API surface. Recommending a version that no longer exists is the most
common failure mode here.

For an existing repo it must follow established patterns rather than propose a rewrite,
and any deviation gets its own ADR.

---

## 3. Plan

### `write-plan`

**Trigger:** an approved design or spec exists and work is about to start, the user asks for a plan, or a
change is too large or sensitive to build directly.
**Reads:** architecture doc, stories.
**Writes:** `profile.artifacts.plans` if that is set, otherwise `<docs_root>/plans/`, as `YYYY-MM-DD-<slug>.md`.
**Does:** superpowers' `writing-plans` with a task shape of keel's own, because it is the best
version of this that exists. Two steps per task: a build step that follows `keel:tdd`, and a
hand-over step. Exact file paths. Behaviours with examples in the plan, never "add error handling
here". Each task carries a `Consumes` and `Produces` interface block so a task executed in isolation
knows the signatures its neighbours use.

Every task has two steps: build it test first, following `keel:tdd`, and hand over, with the
failing run quoted in the report; only a task in a declared concurrent batch commits, in its own
worktree. Each task carries a `Depends on:` line, which lets
`execute-plan` overlap work; the plan declares every batch `keel plan batches` prints, so the
approver sees the overlap they approve. It also runs a short path for small work the user wants planned. The template and
the short path write `**Follow-ups:** settle` into every new plan's header.

Ends with a self-review pass: does every story map to a task, are there placeholders left, do the
type names used in task 7 match what task 3 defined. Those four are mechanical and run inline.
A dispatched plan review then covers what they cannot reach, because all four compare the plan to
itself and none of them opens the codebase the plan will be built on. The plan review runs
`keel plan cites`, before the dispatch and again in the reviewer: it lists the citations by line
into the files the plan modifies, and the task that moves one names its repair, unless the citing
file is a record.
Approval asks one question on routing, checkpoints, delivery and commits that ask; a pull request
runs `execute-plan` to one.

### `execute-plan`

**Trigger:** a plan file exists and the user says go.
**Reads:** the plan, `.keel/profile.json`.
**Writes:** code, commits, and checked boxes back into the plan file.
**Does:** two modes, picked by the plan's size and what it touches.

- **Delegated, for more than three tasks or any sensitive one:** a fresh subagent per task, from superpowers'
  `subagent-driven-development`; `keel plan risk` picks one review per round, spec questions then
  quality (full loop), or one spec pass (light). Implementation noise stays in subagents. Where the
  plan declares a concurrent batch, its tasks are dispatched together, each in its own worktree. The
  coordinator dispatches, reviews, ticks, commits and reports, and writes no production code at any
  size: every reviewer is fed the subagent's diff, so a coordinator's own edit is the only change in
  the run nobody reviews.
- **Inline, for up to three tasks with no sensitive file:** executes them in the current session.
  A task whose staged change turns out sensitive gets the full loop's review before its commit. The
  user or the plan can choose either mode, and the run names its mode and why
  (`docs/decisions/ADR-0031-small-work-is-built-directly.md`).

Stops and asks rather than guessing when it hits a blocker, a failing verification it cannot
explain, or an instruction it does not understand. Never starts on the default branch without
consent. A plan approved for a pull request runs on through `review-code` and `ship`.

Each task's review proves that a test can fail. In a throwaway worktree the reviewer reverts a line
the task's new test covers, at most 3 a task, and runs the one-test command: a revert after which
no case covering the line newly fails is a spec deviation. Where the command cannot run there, the
check is not done and the task may still be ticked. The tick note records which as `reverts:`
(`docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md`).

At each suite checkpoint after the plan's start, one quality review reads the tasks since the last
one, leaving out those the full loop reviewed. A `blocking` or `should fix` finding is fixed and
re-reviewed once before the next task. A re-review that returns a `blocking` stops the run until the
person answers; a `should fix` it returns waits, as a `consider` does, for the closing task. A run
without checkpoints gets the review once, before the closing task, and `review-code` still reads the
whole change at the end (the same ADR).

A run closes its follow-up list, in a plan whose header has `**Follow-ups:** settle`. Each
`should fix` and `consider` finding from a task's review, each `consider` from a checkpoint review
and each `should fix` its re-review returns, enters the list in the plan's `## Delivery` section as
`open`. After the last task, one closing task fixes what those reviews left: every open
`should fix`, and every open `consider` the coordinator does not set to `declined` with a reason.
Only the person defers a `should fix`, by name. A plan approved for a pull request sends
`should fix` findings, with the blocking ones, to a fix pass and a re-review. A re-review that finds
nothing `blocking`, and `should fix` only in files that fix pass changed, gets a second fix pass and
re-review (ADR-0028); any other that returns either stops the run. There is never a second closing
task or a third fix pass. While an item is open the report opens with the count and never names
`ship`, even as a later step
(`docs/decisions/ADR-0027-a-plan-run-settles-its-follow-ups.md`).

**REQUIRED SUB-SKILL:** `tdd` for every task, `debug` through Phase 3 for a failure the task caused.

---

## 4. Build

### `mockup`

**Trigger:** a client mockup or prototype of a web app, a screen or a state, or a change to one
under review.
**Reads:** existing records for the project's decisions (intake), the starter and the opted-in
modules in `lib/mockup-engine/templates/`.
**Writes:** a plain HTML mockup that is framework shaped, its `mockup.config.json`,
`docs/behaviours.json`, the direction previews in `previews/`, the brief with its Direction
section, and the sign-off record that freezes it by hash. Outside the project it writes one file
only: this machine's history of chosen directions, `~/.local/state/keel/mockup-directions.jsonl`,
one line each with no names.
**Does:** asks the intake's questions before the first screen, the last of them the direction (how
regions, figures, tables, the page header and navigation are built), settled on previews of the
client's main screen: three to pick from for an open brand, one proposal for a fixed one. Builds to
the conventions, handing every build and fix agent the direction verbatim, runs the engine's checks
(inventory, quality, spill, behaviours, a pinned baseline), has a fresh agent review the key screens
against the direction, and signs off.

### `convert-mockup`

**Trigger:** turning a signed-off mockup into a React, Vue or Next.js app, in a new or an
existing repository, and taking it through the production bar.
**Reads:** the sign-off package.
**Writes:** `<docs_root>/mockups/<name>/conversion-plan.md` and its component map, the app, and
`gaps.md`.
**Does:** stops for approval of the plan, scaffolds from `lib/mockup-engine/templates/app-scaffold`,
ports slice by slice (a slice may go to the `keel-port-worker` agent), and verifies against the
mockup until the visual diff, the DOM oracle and the quality check pass, without raising a
threshold. Then the production bar: headers, performance, contract drift, a staging run, gaps owned
and dated, a security audit and a deploy.

**The engine is Node, installed per project.** Both skills start with
`lib/mockup-engine/scripts/toolchain.mjs`: an LTS Node of a tested line, and the project's own copy
of the engine, its locked packages and its hashed browser, downloaded only after the user agrees
(`lib/mockup-engine/DEPENDENCIES.md`).

### `tdd`

**Trigger:** writing implementation code for any feature, bugfix or behaviour change, asked for
directly or as a plan task. A direct change is checked for size and sensitive files first, and sent
to `write-plan` where it has either.
**Reads:** `.keel/profile.json` for `verify.test`, `verify.test_one` and `verify.test_affected`.
**Writes:** tests, then code.
**Does:** superpowers' `test-driven-development`, adapted to read the test command from the profile
instead of guessing. Keeps the iron law, the rationalisation table, and the red flags list, all of
which are load-bearing under pressure. The boundary runs `verify.test_affected` when set; under
`execute-plan` in a plan with suite checkpoints it runs the task's `Done when:` and lint instead.

Adds one thing superpowers lacks: an explicit exception path. Throwaway spikes, generated
code, and pure config are exempt, but the exemption must be stated out loud and the spike
deleted before the real implementation starts.

### `coding-standards`

**Trigger:** "what are our conventions", "does the code still follow our standards", a new
contributor or a new service, review feedback about style, or before the first commit in an
unfamiliar repo.
**Reads:** the codebase, `.keel/profile.json`, existing lint and format configs.
**Writes:** `<docs_root>/standards.md`, `<docs_root>/audits/YYYY-MM-DD-standards.md`,
`<docs_root>/audits/YYYY-MM-DD-standards-audit.md`, and lint or format config when missing.
**Does:** four distinct jobs.

1. **Derive.** Infer the repo's actual conventions from the code rather than imposing a
   generic style guide, then write them down. Naming, file layout, error handling, logging,
   test structure, commit format, dependency policy.
2. **Enforce.** Wire the mechanical parts into linters, formatters, and CI so they stop
   being a prompting problem. Anything a regex can check should never be a skill
   instruction. What remains in `standards.md` is only the judgement calls.
3. **Assess.** Given a `standards.md` that already exists, check it against the tree and write a
   dated report to `<docs_root>/audits/YYYY-MM-DD-standards.md`. Five checks, always all five, in
   one order: house-defaults coverage, the house defaults themselves as check 1b reported straight
   after check 1, the follow-up backlog, a judgement sample, the departures ledger. It never edits
   the document it is checking.
4. **Audit.** Given code and no `standards.md`, derive what the tree already does and write a dated
   report to `<docs_root>/audits/YYYY-MM-DD-standards-audit.md`. The `-audit` suffix keeps it off
   assess's path, so the two modes cannot overwrite each other on the same day. The report is a
   derivation and not an agreed standard, it says so in its own header, and audit writes nothing
   else.

Also emits the house-wide defaults: conventional commits, no secrets in code, structured
logging, no `any` escape hatches without a comment explaining why.

### `debug`

**Trigger:** any bug, test failure, unexpected behaviour, build failure, or integration problem,
before proposing any fix.
**Reads:** logs, stack traces, git history.
**Writes:** a failing test that reproduces the bug, then the fix.
**Does:** superpowers' four-phase `systematic-debugging`. Root cause investigation, pattern
analysis, single hypothesis and minimal test, then implementation. Iron law: no fixes
before investigation. Circuit breaker: after three failed fixes, stop and question the
architecture rather than attempting a fourth.

Includes the multi-component evidence-gathering technique, which is the highest-value part
for our services: instrument every boundary, run once, and let the evidence say which layer
broke instead of guessing.

**Capability:** when a language server plugin is installed, use its diagnostics and
find-references rather than grep. It is both faster and correct.

The marker is `Capability` and not `Plugin call` on purpose. A language server ships no skill, no
command and no MCP server, so there is nothing for a body to name and nothing for
`tests/validate-skills.sh` to check. `refactor` had the same row in
`docs/04-plugin-strategy.md`'s wiring map and it was removed there for this reason. Distinguishing
the two markers is what lets the check parse every `Plugin call` without a special case.

---

## 5. Verify

### `review-code`

**Trigger:** "review this", before opening a PR, after finishing a task, or on request for
a second opinion on a diff.
**Reads:** the diff, `<docs_root>/standards.md`, the plan if one exists.
**Writes:** findings, ranked by severity. It does not change the code: "Do not rewrite it yourself; the author fixes it."
**Does:** delegates to the `code-review` plugin when installed, because its multi-agent
confidence-scored review beats a single inline pass, and dispatches its own rubric pass to a
subagent on `inherit` either way, so that pass is not run by the context that wrote the code. Both
passes stand and the rubric pass settles a conflict. The rubric covers correctness, standards, test
coverage and honesty, error handling, performance, security, simplicity. Where the diff adds or
changes a check, gate or parser, the pass feeds it input in a form it does not expect, and input it
cannot read that passes silently is `blocking`.

The house-specific additions the generic plugin will not know about: does the diff match the plan,
does every changed line trace to the request (Karpathy's surgical-changes test), were the tests
written first, is any accepted decision contradicted, and has a test been proved able to fail. A
change to a sensitive path gets one mutant per changed decision line, and a survivor blocks.

It names `security-audit` and `ship` as next only with no `blocking` and no `should fix` finding.
With a `blocking` finding it names the fix and the re-review; with a `should fix` and nothing
blocking it names the fix, and the re-review only in a delivery run. A fix for a blocking finding is
re-reviewed once. In a delivery run that `execute-plan` started, under a plan with
`**Follow-ups:** settle`, a fix for a `should fix` alone is re-reviewed too, and a second round of
fix and re-review follows only where the re-review found nothing `blocking` and each `should fix` is
in a file the first fix pass changed. Any other re-review that returns a `blocking` or a
`should fix` finding goes to the person with all the reports. A `consider` first found at the last
re-review does not stop the run.

### `security-audit`

**Trigger:** before shipping, "is this secure", any auth, payments, PII, secrets, or
external input work, on a schedule, or on request.
**Reads:** the diff or the whole repo, `.keel/profile.json`, and `keel plan risk` for the match.
**Writes:** `<docs_root>/audits/YYYY-MM-DD-security.md`.
**Does:** two scopes.

- `--diff` (the default, and what the `ship` gate calls): only changed code. Fast enough to
  run on every PR.
- `--full`: the whole repo. Monthly, or on a new engagement.

Phases, ordered by where breaches actually come from: secrets in git history, dependency
and supply chain, CI/CD pipeline and env var exposure, then OWASP Top 10 against the code,
then a STRIDE threat model of the architecture, then auth and authorisation specifically.

Two rules that keep it useful rather than noisy: every finding needs a concrete exploit scenario and
a file:line, and findings below a confidence threshold are dropped rather than listed as "consider
reviewing". A report of forty maybes gets ignored; a report of three real ones gets fixed.

**Plugin calls, Claude Code only:** `security-guidance` for its hook-level coverage on every edit, and the
built-in `/security-review` command as a cross-check on the diff.

Because the house works in payments, this skill also carries a payments-specific checklist: idempotency
on money-moving endpoints, webhook signature verification, amount and currency handling,
PII at rest and in logs, and audit trail completeness.

Two rules govern how the audit is conducted rather than what it looks for. **Parallel reviewers are
briefed on their own phase and nothing else**, because agreement between agents that can see each
other is an echo rather than corroboration. **Nothing in an audit modifies what is being audited**:
no configuration edit, no install, no migration, and no write request sent to find out what it
does. A check that needed a change in order to pass was not run, and it belongs under "Not covered"
by its real name.

### `refactor`

**Trigger:** "clean this up", code that is hard to change, duplication, a file that has
grown too large, or preparation before adding a feature to messy code.
**Reads:** the target code and its tests. Not `<docs_root>/standards.md`, which this line claimed
until 2026-09-01: nothing under `skills/refactor/` mentions it.
**Writes:** refactored code, same behaviour.
**Does:** the non-negotiable precondition first: tests must exist and pass before touching
anything. If they do not, write them first via `tdd`, and that is the whole task for now.
Then assess, propose a staged sequence with a commit per stage, and verify green after each.

Explicitly bounded by Karpathy's surgical-changes rule. Refactoring the file you were asked
about is the job; refactoring its neighbours is not.

### `optimize-performance`

**Trigger:** "this is slow", latency or throughput targets missed, high resource use, or a
performance regression.
**Reads:** the code, any profiling data, `.keel/profile.json`.
**Writes:** a benchmark, then the optimisation.
**Does:** measure first, always. The skill refuses to change code before a baseline exists,
because an unmeasured optimisation is a guess with extra steps. Sequence: reproduce, measure,
profile, find the actual bottleneck, form one hypothesis, change one thing, re-measure,
keep or revert.

Covers the layers from cursor-starter's performance prompt: query and index, N+1, caching
strategy and invalidation, payload size, concurrency, memory, and frontend bundle and render
cost where applicable.

---

## 6. Ship

### `setup-deployment`

**Trigger:** a new service with no pipeline, "add CI", "dockerise this", "how do we deploy",
or a deployment that needs fixing.
**Reads:** `.keel/profile.json`, architecture doc.
**Writes:** `.github/workflows/*.yml`, `Dockerfile`, `.dockerignore`, `compose.yaml`,
`.env.example`, `<docs_root>/runbooks/deploy.md`.
**Does:** a complete pipeline rather than a starting point. Build, test, lint, typecheck,
security scan, image build, push, deploy per environment, smoke test, rollback procedure.

Environment and secrets handling is the part most teams get wrong, so it is explicit:
what lives in env vars, what lives in the secret manager, what is safe to log, and how a
new environment gets provisioned.

The runbook is a deliverable, not an afterthought. It covers deploying, rolling back,
reading logs, common failures, and who to call.

`references/release-operations.md` covers the three moments either side of that pipeline: recording
every resource a provisioning run creates, as it creates it; deciding, per variable, whether a
configuration value is copied, transformed, regenerated, refused or asked for; and deciding whether
a release worked, against the running system rather than the repository.

### `ship`

**Trigger:** "ship it", "open a PR", "push it for review", work believed complete.
**Reads:** everything.
**Writes:** a commit, a branch, a PR.
**Does:** a gate, not a convenience. It runs the checklist and refuses to open a PR while
anything is red.

1. All tests pass, and new code has new tests
2. Lint, format, and typecheck clean
3. `security-audit --diff` per `gates.security_audit`: `required` blocks, `warn` asks, `off` skips,
   except on a hard-block path, and a diff changing either key is gated by the default branch's
   values
4. `review-code` run and blocking findings resolved
5. Docs updated when behaviour changed
6. `keel plan status <plan>` prints `next: none` and exits 0. In a plan with
   `**Follow-ups:** settle` the plan check fails while a follow-up is open, as it does on an
   unticked step, and the report quotes the `follow-ups:` line.
   Where `keel` cannot run, the plan is read by hand: every checkbox ticked and no follow-up open,
   or the remainder explicitly deferred
7. Commit message follows the convention, with no attribution footers

Then it writes a PR body from the plan and the diff: what changed, why, how it was tested,
risk, and rollback. When the branch changed a plan, the body carries `keel plan report <plan>`'s
output, whose `follow-ups:` block, there for a plan with `**Follow-ups:** settle`, shows each
follow-up with its state and, for a `declined` or `deferred` one, its reason.

---

## 7. Document

### `write-docs`

**Trigger:** "write the README", "document this", onboarding material, a runbook, an API
reference, or a process flow diagram.
**Reads:** the codebase and every artifact in `<docs_root>/`.
**Writes:** depends on the document type.
**Does:** one skill covering six document types, because they share the same research step
and differ only in output shape.

| Type | Output | Notes |
| ------ | -------- | ------- |
| README | `README.md` | From `cursor-starter/documentation/readme-generator.md`. Quickstart must be verified by actually running it |
| Runbook | `<docs_root>/runbooks/<topic>.md` | Operational, written for 3am. Symptoms, diagnosis, actions, escalation |
| Process flow | mermaid in the relevant doc | Sequence, flowchart, state, and ER diagrams. Every non-trivial flow gets one |
| API reference | `<docs_root>/api/` | Generated from code and OpenAPI where possible, hand-written only where not |
| ADR | `<docs_root>/decisions/ADR-NNNN-*.md` | Also written by `design-architecture` |
| Onboarding | `<docs_root>/onboarding.md` | Built on top of `repo-snapshot` output |

Diagrams are mermaid, always, because they render in GitHub and GitLab, they diff as text,
and the model writes them reliably. No image files.

A generator is preferred wherever one exists: OpenAPI from the framework's decorators, code docs
from JSDoc or docstrings, release notes from Conventional Commits. Hand-written prose covers only
what no generator can produce.

Every document states the current state rather than the review history that produced it.
`references/current-state-prose.md` carries the tells and the rewrites, and section 8 of
`review-code`'s rubric checks a diff for them.

`references/claims-audit.md` is the other direction: auditing what a repository already claims
about itself rather than writing something new. **It produces findings, not a document**, so there
is no output path to look for, and fixing what it finds is a separate ask. It sweeps the README,
the docs root, public copy, an API reference, a changelog, a privacy page and the project's own
configuration, and it covers discoverability artifacts (a sitemap, `robots.txt`, `llms.txt`, page
metadata) as machine-readable claims about which routes exist. Ranking and keyword advice are out
of scope and the reference says so.

---

## 8. Meta

### `create-skill`

**Trigger:** a workflow just went well and should be repeatable, "make this a skill",
"we do this every time", or a recurring correction the user is tired of making.
**Reads:** the session transcript.
**Writes:** a new skill directory in the keel repo, as a branch and a PR.
**Does:** superpowers' `writing-skills` discipline, which is TDD applied to process docs.

1. Establish the baseline. Run the scenario against a subagent **without** the skill and
   record exactly how it fails, and what it says while rationalising.
2. Write the minimum skill that addresses those specific failures.
3. Re-run. The subagent should now comply.
4. Close the loopholes the re-run exposes, and repeat.

The rule that saves the most pain: match the form to the failure. A discipline failure,
where the model knows the rule and skips it under pressure, needs prohibitions plus a
rationalisation table. A shaping failure, where the output has the wrong structure, needs a
positive recipe instead, and prohibitions actively make it worse.

**Plugin call, Claude Code only:** hands off to `skill-creator` for its eval harness, variance
benchmarking, and packaging scripts. Our skill owns the capture and the authoring discipline; theirs
owns the measurement.

### `context-budget`

**Trigger:** long sessions, repeated compaction, "this is using too many tokens", a slow or
forgetful session, or a periodic audit.
**Reads:** `CLAUDE.md`, `.claude/settings.json`, `.keel/`, skill sizes.
**Writes:** `<docs_root>/context-audit.md`, and fixes.
**Does:** the practices in [doc 05](05-token-and-memory-design.md). Measures what is in the
always-loaded prefix, flags anything volatile that breaks the prompt cache, checks skill
bodies against the word budget, finds `@` links that force-load, and proposes moving
detail from `CLAUDE.md` into on-demand skills or `<docs_root>/`. Also empties `.keel/handoff.md`
before it is discarded, since that file is git-ignored and anything durable left in it is lost.
Only the stop and handoff mode writes it: Claude Code before 2.1.329, a session started before
`keel init`, `keel new` or `keel doctor --fix` enabled the new mode, or `KEEL_CONTEXT_HANDOFF=on`.

**Plugin call, Claude Code only:** `claude-md-management` for its CLAUDE.md quality rubric.

### `incident-response`

**Trigger:** production is broken now, an outage is in progress, customers are affected, or the
user is on call and does not know where to start. Fires before `debug`.
**Reads:** `<docs_root>/runbooks/`, logs, dashboards, the recent deploy history.
**Writes:** `<docs_root>/incidents/YYYY-MM-DD-<slug>.md`, opened during the incident rather than
after.
**Does:** inverts `debug` deliberately. Restoring outranks explaining, so it acts on the most
reversible route available before the cause is known, opens the record in the first two minutes,
reconciles before any bulk retry, and hands off to `debug` for the root cause once service is back.

**Why it exists.** Produced by `create-skill`, and its baseline **did not fail** at the thing it was
going to teach: a capable agent already rolled back competently. What the baseline lacked was
anything durable written down, any use of the runbook that existed, and any handoff to a root cause
analysis. The skill is written around those three, which is why it is mostly about the record and the
handoff rather than about restoring.

### `shape-idea`

**Trigger:** a rough idea, "help me think this through", "is this worth building", or a
solution described with no problem stated.
**Reads:** the code and docs that bear on the idea. Delegates wide reading.
**Writes:** `<docs_root>/ideas/<slug>.md`.
**Does:** finds the problem under the proposed solution, checks the idea against the system
with citations, then writes the case against it before any recommendation: the strongest
argument for not building it, alternatives including doing nothing, and the assumptions it
rests on. Ends on one recommendation and stops. `write-prd --from-idea` reads the record and
asks nothing it settles.

**Why it exists.** A baseline pushed back well without any skill, so the skill is not about
teaching pushback. It is about the four things the baseline did badly: it wrote nothing
durable, it produced a sprint plan for an idea with no requirements, it asked five questions
in one closing wall, and it deliberately buried its own strongest objection inside the plan.
Its own words: "opening by dismissing the premise tends to end the conversation instead of
improving the idea."

### `port-assess`

**Trigger:** "should we port this service", scoping a rewrite, moving off a stack, or wanting
the risks of a migration before committing. For Oracle APEX, `apex-port-plan` instead.
**Reads:** `<docs_root>/snapshot.md` and the codebase. One `Explore` agent per concern.
**Writes:** `<docs_root>/port/<service>-assessment.md`.
**Does:** proves the snapshot describes the checked-out tree before anything else, names every
part of the target stack with no source to port from, verifies wire-format claims by running
both sides and diffing, then sweeps a second time for inputs nothing opened and records that
ledger in the document. Every claim marked verified, inferred or estimated.

**Why each step exists.** All four came from runs, not from design. A baseline read a snapshot
describing a different branch. "Port to NestJS and React" was put to a service with no UI at
all. The obvious Node replacement for a Java serialiser dropped null fields, producing
identical meaning, different bytes, and a rejected signature on every request with an absent
optional field. And two separate runs judged a document from a grep count or its filename, then
said so afterwards, unprompted.
