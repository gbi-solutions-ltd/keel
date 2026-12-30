# Review fixes for the mockup design and speed branch Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.
**Goal:** every blocking, should-fix and consider item of the 2026-12-22 review of branch
`docs/mockup-design-and-speed` is fixed, and S-18 is measured again at a like load.
**Stories:** S-01, S-03, S-04, S-05, S-18 (fixes inside their scope, directed by Bernard on
2026-12-22: "fix all blocking, should-fix and consider items first")
**ADRs:** none
**Architecture:** no new structure. Bernard chose on 2026-12-22 the answers tasks 2 and 5 carry
for review items 4, 7 and 9.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Suite start:** pass at 0c3f23f
**Commits that ask:** none
**Delivery:** hand-off, after one re-review of the fixes by `review-code` (Bernard, 2026-12-22)
**Concurrent batches:** none.
- why: tasks 1 and 2 both change `CHANGELOG.md` and `skills/mockup/references/step-detail.md`.
- why: task 5 measures the code tasks 1 to 3 leave.
- why: `keel plan batches` finds tasks 2, 3 and 4 apart by their files, but each last step stages
  in the shared tree and stops rather than committing in its own worktree, so they run in turn.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint
  `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  Typecheck, format and build are `null`.
- The engine's Node tests have no profile command of their own.
  - `tests/test-mockup-engine.sh` runs all of them.
  - One file runs with `(cd lib/mockup-engine/scripts && node --test test/<name>.test.mjs)`, the
    form that script uses.
  - The browser tests need the toolchain: `node_modules` under `lib/mockup-engine/scripts`, and
    Playwright's Chromium.
  - Shellcheck covers no `.mjs` file. A task that changes no shell file says so in its report
    instead of claiming a lint run.
- Suite checkpoints run `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/run-tests.sh`. Without it, a missing
  browser makes the engine suite print SKIP and pass (`tests/test-mockup-engine.sh`).
- Never start on `main`. Branch `docs/mockup-design-and-speed` or a branch from it.
- CON-02: accessibility checking is not weakened. No axe rule, contrast check or target check is
  turned off or skipped to save time.
- CON-03: pinned versions and the verification of downloads are unchanged. No task edits
  `package.json` dependencies, the lockfile or `toolchain.mjs`.
- CON-04: nothing a task adds downloads anything.
- CON-05 and the user's standing rule: no em dash or en dash anywhere, code and comments included.
- Never `git add -A`, `git add .` or `git commit -a`. Stage named paths only.
- `tests/validate-citations.sh` counts as records `docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`,
  `docs/07-open-decisions.md`, `docs/harness-support.md`, the eval fixtures and the released
  entries of `CHANGELOG.md`. Repair the citations it flags; do not look for shifted citations in
  records.
- A task that changes shipped behaviour adds its own line under `## Unreleased` in
  `CHANGELOG.md`; tasks 3, 4 and 5 change none and add none.
- `<scratch>` means a folder outside the repository, such as one from `mktemp -d`.
- `docs/standards.md`: prose wraps at 100 columns; table rows and code blocks stay on one line.
- `docs/standards.md`: shipped prose (skills, references, comments in shipped scripts) states what
  is true now. No past-tense narration of the work; `CHANGELOG.md` holds the history.
- `docs/standards.md`: examples use generic names, never a real client or project.


---

### Task 1: The pass skips the pseudo locale unless the project asks, and names the log on exit 2

**Story:** S-01 (kind `fix`; review items 1, 3 and the `CHANGELOG.md` half of 5)
**Files:**
- Modify: `lib/mockup-engine/scripts/lib/check-pass.mjs`,
  `lib/mockup-engine/scripts/check-mockup.mjs`,
  `lib/mockup-engine/scripts/test/fixtures/bench/mockup.config.json`,
  `skills/mockup/references/step-detail.md` and `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/check-pass.test.mjs` and
  `lib/mockup-engine/scripts/test/check-mockup.test.mjs`

**Docs searched:** "expansionCheck", "locale pseudo", "No command uses it yet", "checks: 0 of".
Hits not listed: `skills/mockup/references/mockup-strings.md` line 51 (pseudo runs with
`project.i18n.expansionCheck`, which becomes true of the pass too).

**Interfaces:**
- Consumes: `passSteps`, `runPass` (`lib/check-pass.mjs`), `summarise`, `exitFor`
  (`check-mockup.mjs`), as they are at 0c3f23f
- Produces: `passSteps` with the same arguments, reading `<mockup>/mockup.config.json` itself

**Depends on:** none

**Behaviours:**

1. `passSteps` lists `spill-check --locale pseudo` only when `<mockup>/mockup.config.json` sets
   `project.i18n.expansionCheck` to `true`. Example: with a baseline, a config with it `true` gives
   the 8 checks as today; `false`, absent, or no readable config gives 7, the same order without
   the pseudo step.
2. `summarise` prints a skipped line for a pass with no pseudo step, before visual-diff's:
   `skipped: spill-check --locale pseudo: set project.i18n.expansionCheck to run it`, and counts it.
   Example: `check-mockup --mockup <empty folder>` prints 6 `failed:` lines, the pseudo skipped
   line, the visual-diff skipped line, then `checks: 0 of 6 ok, 2 skipped`.
3. A step that exits 2 names its log, not its report, because its report is gone or from an
   earlier run. Example: on the empty folder every `failed:` line ends
   `log .mockup-engine/check-mockup/<n>-<name>.log`; a step that exits 1 and has a report still
   names the report, as today.
4. The bench fixture's config gains `project.i18n` as `{ "locales": ["en-GB"], "defaultLocale":
   "en-GB", "expansionCheck": true }` (the schema requires the first two, and the pages load
   `strings/en-GB.js`), so the benchmark keeps all 8 checks and its config stays valid. Example:
   `passSteps({ mockup: <the bench fixture>, baseline: 'b' })` names 8 steps, and check-config
   accepts the fixture.
5. The documents state it. No test; the reviewer reads the diff:
   - `check-mockup.mjs`'s header names the pseudo skipped line and the log on exit 2, and the
     comment on `passSteps` in `lib/check-pass.mjs` says when the pseudo step is listed;
   - item 3 of "Step 4" in `step-detail.md`: its "report, else its log" says a check that could not
     run names its log, its skipped lines name the pseudo step as well as visual-diff, and it says
     the command runs the pseudo locale only with `project.i18n.expansionCheck`;
   - `CHANGELOG.md`: the `lib/check-pass.mjs` entry loses "No command uses it yet."; the bench
     fixture's entry no longer calls it a plain copy of the starter; one new line under
     `## Unreleased`.

Cases that build their 8-step list from a folder with no config change: `test/check-mockup.test.mjs`
builds `PASS` from the current folder (`scripts/`, no config), and its cases that index steps, name
`7-check-behaviours.log` or slice the last three steps, and `test/check-pass.test.mjs`'s cases that
assert the pseudo step's arguments, use a temp mockup whose config sets `expansionCheck` (with
`locales` and `defaultLocale`) where they mean 8 steps. Say which cases changed.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/check-pass.test.mjs test/check-mockup.test.mjs test/bench-checks.test.mjs)`
passes, with `fail 0` and `skipped 0`, and `(cd lib/mockup-engine/scripts && node check-config.mjs test/fixtures/bench)`
exits 0.

- [x] **Step 1.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 4: a case per example, watched failing for the reason its
behaviour names, then the minimal implementation, then behaviour 5's documents.
Run: `(cd lib/mockup-engine/scripts && node --test test/check-pass.test.mjs test/check-mockup.test.mjs test/bench-checks.test.mjs)`
Expected before the implementation: FAIL. Behaviours 1 and 2 because the pseudo step is always
listed; behaviour 3 because a step exiting 2 with a report names the report. Behaviour 4 passes on
arrival, since the step is always listed: watch it fail once behaviour 1 is built and before the
fixture's config changes. Expected after: PASS.
Quote the failing output in your report.

Run: `tests/validate-citations.sh` and `tests/validate-skills.sh`. Run no lint (no shell file
changes) and no `tests/run-tests.sh`: the coordinator runs the suite at checkpoints.
Expected: PASS, or reds this task did not cause, matched against the start record.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/lib/check-pass.mjs \
        lib/mockup-engine/scripts/check-mockup.mjs \
        lib/mockup-engine/scripts/test/fixtures/bench/mockup.config.json \
        lib/mockup-engine/scripts/test/check-pass.test.mjs \
        lib/mockup-engine/scripts/test/check-mockup.test.mjs \
        skills/mockup/references/step-detail.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): the pass runs the pseudo locale only when the project asks"`.
Paste the `git status --porcelain` output into your report.

### Task 2: quality-check takes --reload-narrow and survives an empty viewports list

**Story:** S-04 (kind `fix`; review items 4 and 7)
**Files:**
- Modify: `lib/mockup-engine/scripts/quality-check.mjs`, `lib/mockup-engine/scripts/lib/args.mjs`,
  `lib/mockup-engine/scripts/lib/quality-merge.mjs`, `skills/mockup/references/step-detail.md` and
  `CHANGELOG.md`
- Create: `lib/mockup-engine/scripts/test/fixtures/quality/narrow-load/mockup.config.json` and
  `lib/mockup-engine/scripts/test/fixtures/quality/narrow-load/index.html`
- Test: `lib/mockup-engine/scripts/test/quality.test.mjs` and
  `lib/mockup-engine/scripts/test/config-schema.test.mjs`

**Docs searched:** "narrow-320", "320px", "reload-each-width", "viewports". Hits not listed:
`skills/convert-mockup/references/large-ports.md` (shards and workers, not the 320px load).

**Interfaces:**
- Consumes: `quality-check.mjs`'s narrow pass on the mobile page, and the `'quality-check'` entry
  of `lib/args.mjs`, as they are at 0c3f23f
- Produces: the flag `--reload-narrow` (boolean)

**Depends on:** none

**Behaviours:**

1. check-config refuses `"viewports": []`. Example: a config otherwise valid, with
   `viewports: []`, is refused with a message naming `viewports`. The schema's `minItems: 1` may
   make this pass on arrival: say so, and prove the case can fail by removing `minItems` for one
   run.
2. quality-check run alone on a config with `viewports: []` reads it as no list and uses its
   default desktop viewport. Example: the `narrow` fixture's config with `viewports` set to `[]`
   in a temp copy writes `report.json`, with a desktop case and a narrow-320 case, and stderr holds
   no `TypeError`.
3. `--reload-narrow` gives the 320px case a fresh load in its own context at 320x640, as each
   viewport has: it loads, settles, runs the screen's steps, and records overflow and console
   errors as the resized pass does, whether or not the mobile page loaded. check-mockup does not
   pass the flag on. Example: the new `narrow-load` fixture's page, whose script at load adds a box
   400px wide when `innerWidth <= 320`: the default run passes narrow-320 (the page was never
   loaded at 320), and the `--reload-narrow` run fails it with `scrolls horizontally by` at 320px.
4. The documents state it. No test; the reviewer reads the diff:
   - `quality-check.mjs`'s header lists `--reload-narrow`, and the comment on the 320px pass names
     it; `lib/args.mjs`'s usage shows `[--reload-narrow]`;
   - item 3 of "Step 4" in `step-detail.md` says that for a screen whose layout is chosen by width
     at load or when its steps run, quality-check is run again alone with `--reload-narrow`, and
     spill-check with `--reload-each-width`, since the one command passes neither;
   - the comment on the 320px weight in `lib/quality-merge.mjs` says `--reload-narrow` makes that
     case a full load (the weight itself stays: the default run is the common one);
   - one line under `## Unreleased` in `CHANGELOG.md`.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/quality.test.mjs test/config-schema.test.mjs test/args.test.mjs)`
passes, with `fail 0` and `skipped 0`.

- [x] **Step 2.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 3, then behaviour 4's documents.
Run: `(cd lib/mockup-engine/scripts && node --test test/quality.test.mjs test/config-schema.test.mjs test/args.test.mjs)`
Expected before the implementation: FAIL. Behaviour 2 with `TypeError: Cannot read properties of
undefined (reading 'failures')`; behaviour 3 because `--reload-narrow` is an unknown flag;
behaviour 1 may pass on arrival, proved as it says. Expected after: PASS. Quote the failing output.

Run: `tests/validate-citations.sh` and `tests/validate-skills.sh`. Run no lint and no
`tests/run-tests.sh`. Expected: PASS, or reds this task did not cause, matched against the start
record.

- [x] **Step 2.2: Hand over** Note: rounds: 2; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/quality-check.mjs \
        lib/mockup-engine/scripts/lib/args.mjs \
        lib/mockup-engine/scripts/lib/quality-merge.mjs \
        lib/mockup-engine/scripts/test/fixtures/quality/narrow-load \
        lib/mockup-engine/scripts/test/quality.test.mjs \
        lib/mockup-engine/scripts/test/config-schema.test.mjs \
        skills/mockup/references/step-detail.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): quality-check reloads the 320px page on request"`. Paste the
`git status --porcelain` output into your report.

### Task 3: Two tests that can fail on their own

**Story:** S-03 and S-05 (kind `verify`; review items 2 and 8)
**Files:**
- Create: `lib/mockup-engine/scripts/test/fixtures/spill-resize/mockup.config.json` and
  `lib/mockup-engine/scripts/test/fixtures/spill-resize/pages/resize.html`
- Test: `lib/mockup-engine/scripts/test/spill.test.mjs` and
  `lib/mockup-engine/scripts/test/check-behaviours.test.mjs`

**Docs searched:** none. This task changes no shipped behaviour and no production code.

**Interfaces:**
- Consumes: `spill-check.mjs` and `check-behaviours.mjs` as they are at 0c3f23f, unchanged

**Depends on:** none

**Behaviours:**

1. A fixture of its own, `fixtures/spill-resize` (the shared `fixtures/spill` keeps its screens,
   since other cases count them), has one screen that sets a box wider than its container at one of
   spill-check's widths and fitting at another. It applies that layout at load and again from a
   `resize` or `matchMedia` listener, so a fresh load and a resize give the same layout once the
   listener has run. The default run writes the same rows as `--reload-each-width`. Example: with
   the two-frame wait after `setViewportSize` in `spill-check.mjs` deleted, this case fails;
   restored, it passes. The failing run is a race (headless Playwright pauses after a viewport
   change on some platforms): run it up to 5 times and quote the first failure, or report that
   none failed.
2. The check-behaviours case that compares `--workers 1` with `--workers 4` output order runs two
   or more entries, the first the slowest, so it fails on its own when the ordered printing in
   `check-behaviours.mjs` (results held and printed in entry order) is changed to print each entry
   as it finishes. Example: with that change, this case fails; restored, it passes.

The tests come before no code here: the red run for each is the revert its example names, done in
the tree and undone before staging. `git diff` on the two production files must be empty at hand
over.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/spill.test.mjs test/check-behaviours.test.mjs)`
passes, with `fail 0` and `skipped 0`, and
`git diff lib/mockup-engine/scripts/spill-check.mjs lib/mockup-engine/scripts/check-behaviours.mjs`
prints nothing.

- [x] **Step 3.1: Write each test and watch it fail on its revert**

Follow `keel:tdd`: write each case, run it green, make the revert its example names, run it red
for that reason, undo the revert, run it green.
Run: `(cd lib/mockup-engine/scripts && node --test test/spill.test.mjs test/check-behaviours.test.mjs)`
Expected: PASS without the reverts; with each, its case FAILS. Quote each failing case.

Run: `tests/validate-citations.sh`. Run no lint and no `tests/run-tests.sh`.
Expected: PASS.

- [x] **Step 3.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/test/fixtures/spill-resize \
        lib/mockup-engine/scripts/test/spill.test.mjs \
        lib/mockup-engine/scripts/test/check-behaviours.test.mjs
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(mockup-engine): the resize wait and the ordered printing each have a test that can fail"`.
Paste the `git status --porcelain` output into your report.

### Task 4: The stories and the direction design say what is true

**Story:** S-18 and E-02 (kind `fix`; review items 5 and 6, documents only)
**Files:**
- Modify: `docs/stories/mockup-design-and-speed.md` and
  `docs/architecture/mockup-design-direction.md`

**Docs searched:** "open until", "no packages", "check and record". This task changes no code.

**Interfaces:**
- Consumes: ADR-0022 (`docs/decisions/`), for `direction.mjs`'s modes

**Depends on:** none

**Behaviours:**

1. In S-06's result, "The time scenario is open until a `fix` story closes it." is gone, and the
   paragraph ends on the line saying S-18 closed it.
2. In the direction design:
   - every prose line over 100 columns, code spans included, wraps at 100 (two at 0c3f23f, of 130
     and 128 columns);
   - the component group labelled "Engine, Node, no packages" no longer says "no packages" while it
     holds `lib/project.mjs` and `inventory.mjs`, which load `ajv` with the toolchain (its section
     4); it says which of its files need the toolchain;
   - `direction.mjs`'s modes read check, record and preview, as ADR-0022 and the component table
     give them.

No test: a reader checks each against the diff.

**Done when:** `tests/validate-citations.sh` passes, and
`awk 'length > 100 && !/^\|/' docs/architecture/mockup-design-direction.md` prints no prose line.
There is no other command: the reader checks behaviours 1 and 2.

- [x] **Step 4.1: Edit the two documents**

Make behaviours 1 and 2's edits. Run: `tests/validate-citations.sh` and the `awk` above.
Expected: PASS, and the `awk` prints no prose line (lines inside code fences may print; say which).

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; checkpoint after task 3: suite pass at tree d969faf (engine 579 of 579)

```bash
git add docs/stories/mockup-design-and-speed.md docs/architecture/mockup-design-direction.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "docs: the stories and the direction design say what is true"`. Paste the
`git status --porcelain` output into your report.

### Task 5: S-18 measured again, before and after at a like load

**Story:** S-18 (kind `fix`, its measurement; review item 9)
**Files:**
- None in the repository. Scratch files only: a git worktree at the before commit, and the
  benchmark's JSON.

**Docs searched:** none. This task changes no behaviour.

**Interfaces:**
- Consumes: `lib/mockup-engine/scripts/test/bench-checks.mjs` with `--runs`, `--out`, `--before`
  and `--after`, unchanged.

**Depends on:** tasks 1 to 3

**Behaviours:**

1. A pair is a before run then an after run, back to back, each with `--runs 3`, never two runs
   at once. The before is the benchmark from a worktree at
   `git log --format=%h -1 --fixed-strings --grep 'time the full check pass'` (9466251), given the
   main tree's `lib/mockup-engine/scripts/node_modules` by symlink; the after is the current tree.
   The first figure of `uptime`'s load averages is recorded before each run.
2. A pair whose two loads differ by more than half the larger is run again, up to 3 pairs in all.
   Example: loads 15.7 and 4.8 differ by 10.9, more than 7.85, so the pair runs again; 12 and 9
   differ by 3, under 6, so it stands. The pair recorded is the first that stands, else the closest
   of the 3.
3. Both runs of the recorded pair exit 0, which the bench gives only when every step of every run
   exits 0 and every plant is caught. A run that exits 1 fails this task: report its
   `step <name>: exit <code>, log <path>` lines and stop.
4. `--before <before> --after <after>` on the recorded pair prints
   `time: after is <p>% of before (target 25%)` with p at most 25, and
   `plants: 6 of 6 caught before are still caught`. (NFR-01, NFR-02)
5. If behaviour 3 or 4 fails, no code is written in this task. The report gives the numbers and
   stops.

**Done when:** the recorded pair's runs both exit 0, and
`node lib/mockup-engine/scripts/test/bench-checks.mjs --before <scratch>/before.json --after <scratch>/after.json`
on it exits 0.

- [x] **Step 5.1: Measure in pairs and compare** Note: performed inline by the coordinator: each bench run is longer than a subagent foreground command

```bash
c=$(git log --format=%h -1 --fixed-strings --grep 'time the full check pass')
git worktree add --detach <scratch>/before "$c"
ln -s "$PWD/lib/mockup-engine/scripts/node_modules" <scratch>/before/lib/mockup-engine/scripts/node_modules
uptime; node <scratch>/before/lib/mockup-engine/scripts/test/bench-checks.mjs --runs 3 --out <scratch>/before-<k>.json
uptime; node lib/mockup-engine/scripts/test/bench-checks.mjs --runs 3 --out <scratch>/after-<k>.json
node lib/mockup-engine/scripts/test/bench-checks.mjs --before <scratch>/before-<k>.json --after <scratch>/after-<k>.json
```

`<k>` counts pairs from 1. Each bench run takes longer than a foreground command may: start each
with the Bash tool's `run_in_background`, wait for its exit notification, and only then start the
next. Expected: the recorded pair's runs exit 0 and its compare exits 0.
Then remove the symlink, then the worktree:
`rm <scratch>/before/lib/mockup-engine/scripts/node_modules` (the link only, no trailing slash),
then `git worktree remove <scratch>/before`.

- [x] **Step 5.2: Hand over** Note: rounds: 1; routing: inline; loop: light; pair 1 stood (loads 10.3 and 12.6): 212.6s before, 30.1s after, 14%, 6 of 6 plants; suite: pass at tree 9731e82

```bash
git status --porcelain
```

Nothing is staged and nothing is committed. Report every pair's loads, `bench: pass` lines and
compare lines, and which pair is recorded. The coordinator adds the recorded pair to S-18's result
in the stories and commits it with the plan.
