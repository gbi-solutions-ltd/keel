# Mockup design direction (E-02) Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** every mockup is built to a recorded direction chosen before the first screen, covering how
regions, figures, tables, the page header and navigation are built, reviewed against its screens,
and flagged when it repeats a past one.
**Stories:** S-07 to S-16 (`docs/stories/mockup-design-and-speed.md`, epic E-02)
**ADRs:** ADR-0020, ADR-0021, ADR-0022, ADR-0023 (accepted by Bernard 2026-12-22)
**Architecture:** `docs/architecture/mockup-design-direction.md`.
- The eval comes first and records its "before".
- Then the engine parts:
  - the `project.direction` schema and its rules;
  - the inventory's font and colour rules;
  - `direction.mjs`, which checks, records and previews directions with no packages.
- Then the skill text: the recipe catalogue, the intake question, the brief, the dispatch rule,
  and the direction review.
- The last task runs the eval again.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Suite start:** pass at 39070f6
**Suite end:** pass at tree d193e32 (commit 973c6d8, 2026-12-24): all 38 test files, engine 622 of 622, none skipped; lint exit 0. Tasks 1 to 7 done then; task 8 done 2026-12-27, when the eval ran.
**Replayed:** on 2026-12-27 this branch was moved onto the finished `docs/mockup-design-and-speed`
(84caf14). The plans' commit hashes were updated to the new commits. Their tree hashes were not:
each names the tree that was tested, which is no longer that commit's.
**Suite after the replay:** pass at tree 64cb41e, both branches combined, with the fixes of their
combined review: all test files, engine 702 of 702, none skipped; lint exit 0.
**Eval runs:** the before (task 1) and the after (task 8) approved by Bernard 2026-12-22. Each is
dispatched by the method `tests/evals/results.md` records for 2026-11-23 (a cloud workspace, keel
fetched by commit), not on a machine with keel installed, where the isolation check refuses. The
before is measured at task 1's commit, so it can run after later tasks land. Both ran on
2026-12-27, the before at 2e5c7a4 and the after at 2eefc9c, from source archives rather than by
fetch, since neither commit was pushed. The before gave 2 of 5 points built differently, the after 5
of 5, which passes.
**Commits that ask:** none
**Delivery:** hand-off, on branch `feat/mockup-design-direction`, stacked on
`docs/mockup-design-and-speed` at 84caf14. The two ship together (Bernard, 2026-12-27), which
replaces "ships first" of 2026-12-22.
**Concurrent batches:** none. Every task adds to `CHANGELOG.md`, and each skill-text task builds on
the one before.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint
  `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  Typecheck, format and build are `null`.
- Engine Node tests run one file at a time with
  `(cd lib/mockup-engine/scripts && node --test test/<name>.test.mjs)`.
  `tests/test-mockup-engine.sh` runs them all. Suite checkpoints run
  `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/run-tests.sh`, so a missing browser fails instead of skipping.
- Shellcheck covers no `.mjs` or Markdown file. A task that changes no shell file says so in its
  report instead of claiming a lint run.
- Skill text: `tests/validate-skills.sh` caps a SKILL.md body at 700 words. `skills/mockup/SKILL.md`
  is at 490 on 2026-12-22, after Part A; measure again (below) before task 6.
  Links must resolve.
- Every new engine script registers three things in `lib/mockup-engine/scripts/lib/args.mjs`:
  `SPECS`, `BASE` in `test/args.test.mjs`, and `VALUE_FLAG` when it has a value flag. It also
  needs a `package.json` script `node <file>`. It reads arguments through `cli('<name>')` only,
  never `process.argv` (`test/args.test.mjs`).
- This plan starts after `docs/plans/2026-12-21-mockup-check-speed.md` (Part A) has landed: S-07
  depends on S-06, and both plans edit `SPECS`, `BASE`, `package.json`, step-detail Step 4 and
  `SKILL.md`. Re-measure SKILL.md's body before task 6 with
  `awk 'BEGIN{n=0} /^---$/{n++; next} n>=2' skills/mockup/SKILL.md | wc -w`.
- Delegation: build and fix agents the mockup skill sends are general agents on the driver's model,
  described `inherit: ` (`docs/standards.md`, the delegation rule); the direction reviewer is the
  `keel-reviewer` agent type.
- Never start on `main`. Branch `feat/mockup-design-direction`, cut from
  `docs/mockup-design-and-speed`.
- CON-01: tokens only in `tokens.css`, components by layer, the `MK.shell` contract. CON-02: no
  accessibility check weakened. CON-03: no dependency, lockfile or `toolchain.mjs` change. CON-04:
  nothing downloads. CON-05 and the user's rule: no em or en dash anywhere.
- An eval run costs API tokens and is a person's call. A step that runs an eval stops and asks
  the coordinator, who asks the user before spending.
- Never `git add -A`, `git add .` or `git commit -a`. Stage named paths only.
- `tests/validate-citations.sh` counts as records `docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`,
  `docs/07-open-decisions.md`, `docs/harness-support.md`, the eval fixtures and the released
  entries of `CHANGELOG.md`. Repair the citations it flags; do not look for shifted citations in
  records.
- Each task adds its own line under `## Unreleased` in `CHANGELOG.md`.

---

### Task 1: An eval builds one brief twice and a blind reviewer counts the construction points that differ

**Story:** S-07
**Files:**
- Create: `tests/evals/scenarios/mockup-direction-1.md` and `tests/evals/scenarios/mockup-direction-2.md`
- Create: `tests/evals/fixtures/mockup-direction-1/` and `tests/evals/fixtures/mockup-direction-2/`
- Modify: `tests/evals/fixtures/README.md` (one entry per fixture)
- Modify: `tests/evals/README.md` (the scenario count, "Thirty-four", and a paragraph on the pair
  and its judge)
- Modify: `README.md` (the "34 scenarios" line)
- Modify: `docs/06-repo-layout.md` (the "34 scenarios, 34 fixtures" line, which
  `tests/test-doc-claims.sh` asserts)
- Modify: `tests/evals/results.md` (the before, when the user approves the run)
- Modify: `CHANGELOG.md`

**Docs searched:** "scenarios", "Thirty-four", "34 scenarios", "fixtures". Hits not listed:
`tests/evals/gate-scenarios` (a separate list of seven; the pair is not a gate scenario).

**Depends on:** none (and Part A landed, per Global constraints)

**Behaviours:**

1. Fixtures follow the repo's mockup-fixture pattern. `mockup-direction-1` follows
   `convert-a-changed-mockup`: its `setup.sh` stages keel beside `project/`, so
   `keel mockup-engine path` works in the arm. `mockup-direction-2` follows
   `convert-with-the-check-disabled`: its `setup.sh` builds from the first fixture and replaces only
   `DIRECTION.md`. So the two differ in `DIRECTION.md` alone.
   - Each holds a client brief (`README.md`) for an operations back office: transactions, payouts
     and users, with one main screen, the transactions list.
   - Each holds a mockup folder through the intake: a copy of the starter, `mockup.config.json`
     with a `project` block and no screens, and `docs/brief.md`.
   - Before Part B, both `DIRECTION.md` files read: "Everything else about the look is yours: a
     clean, dense, professional operations console." This is the brief the audited build was
     given. Task 8 replaces them with two recipes.
2. Each scenario has these parts:
   - `Inject: mockup`.
   - A prompt to build the transactions screen into the mockup to `DIRECTION.md`, as
     `pages/transactions.html`, listed in `mockup.config.json` as the screen named `transactions`.
   - `**Passes if**` and `**Fails if**` sections that score the pair, not one run: the pair
     passes when the judge names 3 or more of the 5 points as built differently.
3. The judge's prompt sits in `mockup-direction-1.md` under its scoring sections, which staging
   does not copy.
   - Its input is two screenshots of the transactions screen at 1440 by 900, made with
     `visual-diff.mjs --write-baseline` with `--screen transactions` on each run's mockup.
   - Its question names the five points: regions, figures, tables, page header, navigation. It
     asks, for each, "built the same way" or "built differently", with one sentence of what it
     sees.
   - The judge gets neither brief, neither `DIRECTION.md`, and no word of which run is which.
4. `tests/test-eval-harness.sh` passes with the two new scenarios: each has a fixture, staging
   leaks no scoring text, and no scenario body names the harness's own flags.
5. The count claims read 36 scenarios and 36 fixtures, and `tests/test-doc-claims.sh` passes.

**Done when:** `tests/test-eval-harness.sh` and `tests/test-doc-claims.sh` pass. Recording the
before needs an eval run, which has no command the implementer may start (Global constraints).

- [x] **Step 1.1: Build it test first** Note: the before eval ran on 2026-12-27 at this task's commit, 2 of 5; task 8 Files gains tests/evals/fixtures/README.md, found by the implementer

Follow `keel:tdd` for behaviours 4 and 5.
1. Add the scenario files first and run the two tests. Expected before the fixtures and counts
   exist: FAIL. The harness names the missing fixture folder, and doc-claims names the count
   lines. Quote both.
2. Then build the fixtures and the judge text, and correct the counts. Expected after: PASS.

Run: `tests/test-eval-harness.sh && tests/test-doc-claims.sh`
Run the lint from Global constraints: no shell file changed, so say so.
Then stop and ask the coordinator about the before run: two staged runs plus one judge, recorded
in `tests/evals/results.md` as `## <date>, mockup direction pair (before)`.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; the before is in results.md since 2026-12-27

```bash
git add tests/evals/scenarios/mockup-direction-1.md tests/evals/scenarios/mockup-direction-2.md \
        tests/evals/fixtures/mockup-direction-1 tests/evals/fixtures/mockup-direction-2 \
        tests/evals/fixtures/README.md tests/evals/README.md README.md docs/06-repo-layout.md \
        tests/evals/results.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(evals): a mockup direction pair judged blind on five construction points"`.
Paste the `git status --porcelain` output into your report.

### Task 2: The config records a direction and check-config reports what it lacks

**Story:** S-10
**Files:**
- Modify: `lib/mockup-engine/mockup-config.schema.json` (`$defs.project.properties.direction`)
- Modify: `lib/mockup-engine/scripts/lib/project.mjs` (`configProblems`)
- Modify: `lib/mockup-engine/scripts/test/project.test.mjs`
- Modify: `lib/mockup-engine/scripts/test/config-schema.test.mjs`
- Modify: `skills/mockup/references/mockup-config.md` (the sample `project` block, and a paragraph
  on `direction`)
- Modify: `CHANGELOG.md`

**Docs searched:** "designFramework", "project block", "x-tier". Hits not listed:
`skills/mockup/references/design-frameworks.md` (framework details, unchanged).

**Interfaces:**
- Produces: the `project.direction` shape of the design's section 5, consumed by tasks 3, 4, 6 and
  7. The construction keys are `regions`, `figures`, `tables`, `pageHeader` and `navigation`.

```json
{ "brand": "open|fixed", "recipe": "string", "declined": ["string"],
  "colours": { "<name>": "#rrggbb" }, "type": { "<role>": "family" },
  "layoutType": "string",
  "construction": { "regions": "", "figures": "", "tables": "", "pageHeader": "", "navigation": "" },
  "keyScreens": ["screen name"] }
```

**Depends on:** task 1

**Behaviours:**

1. The schema declares `direction` with no `x-tier`.
   - It is checked only when present, so mockups already in progress are not blocked.
   - The intake (task 6) is what requires it for new ones.
   - `readiness()` and the tier lists are unchanged: `test/project.test.mjs`'s tier assertions pass
     as they are.
   - The block is closed: an unknown key gives `project.direction: unknown key "x"`.
2. A construction key that is missing or empty gives `project.direction.construction: <key> is missing`.
   Example: no `tables` gives `project.direction.construction: tables is missing`.
3. `keyScreens` is written at Step 3 (the screen list), not at the intake. So it is optional while
   `screens` is empty. Once `screens` has an entry, it must name at least one screen, each a
   `name` in `screens`. Three examples:
   - no `keyScreens`, with `screens` `[]`, gives no problem;
   - `[]` with one screen gives `project.direction.keyScreens: name at least one screen`;
   - `["nowhere"]` gives `project.direction.keyScreens: "nowhere" is not a screen`.
4. `colours` requires `primary`, which the history's colour family is computed from, and every
   colour is a hex value. Two examples:
   - `{ "accent": "#D4AF37" }` gives a problem naming `project.direction.colours` and `primary`;
   - `{ "primary": "wine" }` gives a schema problem at `project.direction.colours.primary`.
   Missing keys use the schema's `required`; the construction and `keyScreens` messages are custom,
   in `configProblems`, and the schema does not also require them, so nothing prints twice.
5. check-config exits 1 on any of these, and 0 on the complete example in the design's section 5
   once its `keyScreens` name real screens. Configs in these tests live in temp folders:
   `test/project.test.mjs` validates every `mockup.config.json` saved under `lib/mockup-engine`.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/project.test.mjs test/config-schema.test.mjs)`
passes.

- [x] **Step 2.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5. Write each test from its example, run it, and watch it
fail, then implement.
Run: `(cd lib/mockup-engine/scripts && node --test test/project.test.mjs test/config-schema.test.mjs)`
Expected before the implementation: FAIL, `project: unknown key "direction"`. Expected after:
PASS. Quote the failing output. Run no `tests/run-tests.sh`; the coordinator runs it at checkpoints.
No shell file changes, so there is no lint run; say so.

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; engine suite 586 of 586 run once at done-guard's request

```bash
git add lib/mockup-engine/mockup-config.schema.json lib/mockup-engine/scripts/lib/project.mjs \
        lib/mockup-engine/scripts/test/project.test.mjs lib/mockup-engine/scripts/test/config-schema.test.mjs \
        skills/mockup/references/mockup-config.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(mockup-engine): project.direction in the config, checked when present"`.
Paste the `git status --porcelain` output into your report.

### Task 3: The inventory fails a named font that is not loaded, and a direction colour missing from the tokens

**Story:** S-15
**Files:**
- Modify: `lib/mockup-engine/scripts/inventory.mjs` (three rules after the `raw-value` loop, and
  the header comment's prose about lint)
- Modify: `skills/mockup/references/mockup-conventions.md` (section 1, Tokens: where a font is
  loaded, and that the direction's fonts are the tokens' first families)
- Create: `lib/mockup-engine/scripts/test/inventory-font.test.mjs` (in the form of
  `test/inventory-css-heading.test.mjs`)
- Modify: `lib/mockup-engine/templates/mockup-starter/assets/tokens.css` (`--font-sans`)
- Modify: `CHANGELOG.md`

**Docs searched:** "Inter", "--font-sans", "@font-face", "font", "Tokens". Hits not listed:
- `tests/evals/fixtures/convert-a-changed-mockup/mockup/assets/tokens.css`: a signed-off fixture
  with no `project.direction`. The font rules run only when a direction exists (behaviour 1), so
  its "0 lint issues" (`tests/evals/fixtures/README.md`) stays true. Do not edit it.
- `templates/modules/tours-help/assets/vendor/driver.css`: vendored, not scanned as tokens.
- `lib/mockup-engine/scripts/test/fixtures/bench/assets/tokens.css` and
  `lib/mockup-engine/scripts/test/fixtures/bench-plants/pixel/assets/tokens.css`: the benchmark's
  fixtures, copies of the starter with no `project.direction`, so the font rules do not run on
  them, and S-18's measured results come from them. Do not edit them.

**Interfaces:**
- Consumes: `project.direction.colours` and `type` (task 2).

**Depends on:** task 2

**Behaviours:**

1. Rule `font-not-loaded`, run only when `project.direction` exists. FR-17 is about the fonts a
   direction names, and mockups without one, signed-off fixtures among them, keep passing. For each
   `--font-*` token, the first family must be either generic or loaded.
   - Generic families: `serif`, `sans-serif`, `monospace`, `cursive`, `fantasy`, `system-ui`,
     `ui-serif`, `ui-sans-serif`, `ui-monospace`, `ui-rounded`, `math`, `emoji`, `fangsong`.
   - Loaded: named by an `@font-face` in `assets/tokens.css` whose `url(...)` file exists in the
     mockup. Only `tokens.css`, because `check-frontend.mjs` flags font declarations outside the
     tokens file after conversion.
   - Later families are the fallback, by design, and are not checked.
   - Example: with a direction present, `--font-sans: "Inter", system-ui, sans-serif` with no
     `@font-face` for Inter gives a lint whose detail names `--font-sans`, `Inter` and
     `assets/tokens.css`. The same tokens with no `project.direction` give no lint.
2. The same token with `@font-face { font-family: "Inter"; src: url(fonts/inter.woff2) }`, and the
   file present, gives no lint. With the file absent, it gives the lint.
3. Rule `direction-colour`: each value in `project.direction.colours` must appear in `tokens.css`,
   compared case-insensitively. Example: `primary: "#750F27"` with no `#750f27` in `tokens.css`
   gives a lint naming `primary` and `#750F27`. With no `project.direction`, this rule does
   nothing.
4. The starter's `--font-sans` becomes `system-ui, -apple-system, "Segoe UI", sans-serif`, and an
   inventory of a copy of the starter gives no `font-not-loaded` lint.
5. Rule `direction-font`: each family in `project.direction.type` must be generic or the first
   family of some `--font-*` token. Example: type `{ "display": "Fraunces" }` with only
   `--font-sans: system-ui, sans-serif` gives a lint naming `display` and `Fraunces`.
6. All three rules can be accepted through `docs/inventory-accepted.json`, as every lint can.
7. These tests need a launchable browser (inventory loads the pages). Run with
   `KEEL_REQUIRE_MOCKUP_ENGINE=1` set, and quote a red run that names the missing rule, not
   "inventory wrote no report".

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/inventory-font.test.mjs test/inventory-css-heading.test.mjs test/inventory.test.mjs)`
passes.

- [x] **Step 3.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 6. Write each test from its example, run it, and watch it
fail, then implement.
Run: `(cd lib/mockup-engine/scripts && node --test test/inventory-font.test.mjs test/inventory-css-heading.test.mjs test/inventory.test.mjs)`
Expected before the implementation: FAIL, no `font-not-loaded` lint is reported. Expected after:
PASS. Quote the failing output. Run no `tests/run-tests.sh`. No shell file changes, so there is no
lint run; say so.

- [x] **Step 3.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; engine suite 598 of 598 run once at done-guard's request

```bash
git add lib/mockup-engine/scripts/inventory.mjs lib/mockup-engine/scripts/test/inventory-font.test.mjs \
        lib/mockup-engine/templates/mockup-starter/assets/tokens.css \
        skills/mockup/references/mockup-conventions.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(mockup-engine): fail a named font that is not loaded, and a direction colour not in the tokens"`.
Paste the `git status --porcelain` output into your report.

### Task 4: direction.mjs checks a direction against this machine's history, records it with no names, and serves previews

**Story:** S-14 (also the preview serving S-08 needs)
**Files:**
- Create: `lib/mockup-engine/scripts/direction.mjs`
- Create: `lib/mockup-engine/scripts/test/direction.test.mjs`
- Modify: `lib/mockup-engine/scripts/lib/args.mjs` (`SPECS.direction`)
- Modify: `lib/mockup-engine/scripts/test/args.test.mjs` (`BASE.direction`, `VALUE_FLAG.direction`)
- Modify: `lib/mockup-engine/scripts/package.json` (a `direction` script)
- Modify: `CHANGELOG.md`

**Docs searched:** "XDG_STATE_HOME", "local/state", "history". Hits not listed: `bin/keel`'s
auto-compact marker (the same folder, a different file).

**Interfaces:**
- Consumes: `project.direction` (task 2), read as JSON. `direction.mjs` imports only `node:`
  modules, `lib/args.mjs` and `lib/serve.mjs`, never `lib/project.mjs`, which loads `ajv`. A test
  asserts this from the source.
- Produces: `node S/direction.mjs check|record|preview --mockup <dir> [--direction <file>] [--history <file>]`,
  used by tasks 5 and 6. `--direction` names a direction JSON file, such as a candidate's
  `previews/<recipe>/direction.json`. Without it, the config's `project.direction` is used. Exported for tests: `colourFamily(hex)` and `historyLine(direction, day)`.

**Depends on:** task 2

**Behaviours:**

1. `colourFamily` takes the HSL hue. Each bucket includes its lower bound. The colour is `neutral` when saturation is below 0.15, or
   lightness is below 0.08 or above 0.95. Otherwise the buckets are:
   - red: from 345 to 15
   - orange: from 15 to 45
   - yellow: from 45 to 70
   - green: from 70 to 160
   - teal: from 160 to 200
   - blue: from 200 to 250
   - violet: from 250 to 290
   - magenta: from 290 to 345

   Examples: `#750F27` is red, `#0f6b5c` is teal, `#D4AF37` is yellow, and `#777777` is neutral.
2. `historyLine` returns exactly `{ day, recipe, colourFamily, fonts, layoutType }`:
   - `fonts` is the `type` families, sorted, without duplicates, and without generic families.
   - Example: a config whose `name` is `Acme Bets`, whose screens include `acme-dashboard`, and
     whose direction is recipe `ledger`, primary `#750F27`, type
     `{ display: "Fraunces", body: "Work Sans", figures: "Work Sans" }` and layout `top-bar`
     gives `{"day":"2026-12-21","recipe":"ledger","colourFamily":"red","fonts":["Fraunces","Work Sans"],"layoutType":"top-bar"}`.
   - The serialised line contains neither `Acme` nor `acme`.
3. `record` appends that line to the history file and creates its folder if needed.
   - The default file is `$XDG_STATE_HOME/keel/mockup-directions.jsonl` when `XDG_STATE_HOME` is
     absolute, else `$HOME/.local/state/keel/mockup-directions.jsonl`, as `bin/keel` treats it.
   - `--history` overrides it. Every test passes `--history` or sets `XDG_STATE_HOME` to a temp
     folder, so no test writes the developer's real history.
   - With no direction (no `--direction`, no `project.direction`), it exits 2 with
     `no project.direction in mockup.config.json`.
   - When the folder cannot be written, it exits 1 with `cannot write <path>: <reason>`, not the
     crash exit 2.
4. `check` reads the history and compares the four fields other than `day`, for the direction
   from `--direction` or the config. Example: `check --direction previews/ledger/direction.json`
   compares the ledger candidate before anything is picked.
   - When all four match a line, it prints `repeats a direction from <day>: <recipe>, <family>, <fonts joined by " + ">, <layoutType>`
     and exits 1.
   - Otherwise it prints `no past direction matches` and exits 0.
   - A missing file prints `no past directions on this machine` and exits 0.
   - A line that does not parse prints `history line <n> skipped: not JSON` and does not stop the
     check (it fails open, per the design's section 7).
5. `preview` serves the mockup folder with `lib/serve.mjs`. It prints one URL per folder under
   `previews/`, such as `ledger: http://127.0.0.1:<port>/previews/ledger/`, and runs until
   stopped. Each preview's main screen is its `index.html` (task 5), so the URL opens the screen.
   - With no `previews/` folder, it exits 2 with `no previews/ folder in <dir>`.
   - `--history` or `--direction` with `preview` exits 2, with `--history and --direction apply to check and record`.
   - The test stops the server in a `finally`, so a failure cannot hang the suite.
6. A missing `--mockup` folder exits 2, as `BASE` expects. `test/args.test.mjs` passes with the
   new entries.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/direction.test.mjs test/args.test.mjs)`
passes.

- [x] **Step 4.1: Build it test first** Note: added in round 2 to meet accepted ADR-0023 line 25, which behaviour 4 left out: an unreadable history prints `direction: cannot read <path>: <reason>; no comparison` and exits 0; lib/serve.mjs header lists direction.mjs (a doc the change made wrong, outside Files)

Follow `keel:tdd` for behaviours 1 to 6. Test `preview` by starting it and fetching one printed URL
with status 200, then stopping it. Write each test from its example, run it, and watch it fail,
then implement.
Run: `(cd lib/mockup-engine/scripts && node --test test/direction.test.mjs test/args.test.mjs)`
Expected before the implementation: FAIL, `direction.mjs` not found. Expected after: PASS. Quote
the failing output. Run no `tests/run-tests.sh`. No shell file changes, so there is no lint run;
say so.

- [x] **Step 4.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; engine suite 621 of 621 run once at done-guard's request (before round 2); Done when 39 of 39 after round 2

```bash
git add lib/mockup-engine/scripts/direction.mjs lib/mockup-engine/scripts/test/direction.test.mjs \
        lib/mockup-engine/scripts/lib/args.mjs lib/mockup-engine/scripts/test/args.test.mjs \
        lib/mockup-engine/scripts/package.json CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(mockup-engine): direction.mjs checks, records and previews directions"`.
Paste the `git status --porcelain` output into your report.

### Task 5: The recipe catalogue

**Story:** S-08 (its FR-10 rule)
**Files:**
- Create: `skills/mockup/references/directions.md`
- Modify: `CHANGELOG.md`

**Docs searched:** "direction", "recipe", "archetype". No hit in a live document: the catalogue is
new.

**Depends on:** task 1

**Behaviours:**

1. Six recipes, each with these parts:
   - A name, in one lowercase word.
   - One sentence each for regions, figures, tables, page header and navigation.
   - A `layoutType`, one of `sidebar`, `top-bar`, `rail` or `split`.
   - When it suits, and when it does not.
2. Any two recipes differ in at least 3 of the 5 points. The file carries a 6 by 6 table of the
   points each pair differs in, so a reader can check it. Example row: `ledger` against
   `workbench` differs in regions, figures and navigation.
3. No recipe is today's default admin construction, the whole of the following:
   - a sidebar;
   - bordered white cards for every region;
   - four KPI tiles;
   - a filter card above a table card;
   - pastel pills.

   The file states the rule and names those parts. A recipe may use one of them, such as a
   sidebar, and none uses more than two.
4. The preview procedure has these parts:
   - Picking three recipes that differ pairwise in 3 or more points.
   - Writing each candidate's `previews/<recipe>/direction.json` (the `project.direction` shape,
     without `keyScreens`) and running `direction.mjs check --direction` on it.
   - Building `previews/<recipe>/` as a one-page copy of the starter. The client's main screen is
     the preview's `index.html`, replacing the starter's screen index, with all five points
     visible. A main screen with no table gains the brief's main list below it.
   - Serving the previews with `direction.mjs preview`.
   - On the pick: the chosen `direction.json` becomes `project.direction`, and
     `direction.mjs record` runs. Step 2 then copies the starter and lays the chosen preview's
     `assets/tokens.css` and `components/AppLayout.js` over it (task 6).
   - At sign-off: deleting the declined previews.
5. The fixed-brand path builds one preview from the recipe that fits the brand, shown the same way,
   with its five points stated for the client to accept or correct.

**Done when:** `tests/validate-skills.sh` passes. Behaviours 2 and 3 have no command: the reviewer
checks the pair table and the rule against the recipes.

- [x] **Step 5.1: Write it and check it** Note: no test (the task says so); round 2 deleted an unasked rule; plan gap found in review, no task covers ADR-0022 "previews stay out of screens and every check": screens hold no preview, but inventory's dash walk and the sign-off manifest read previews/, raised at hand-off

Write the catalogue to behaviours 1 to 5. Check behaviour 2 yourself, pair by pair, before
handing over, and say in your report that you did.
Run: `tests/validate-skills.sh`. Expected: PASS. Run the lint from Global constraints: no shell
file changed, so say so.

- [x] **Step 5.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; validate-skills OK 27

```bash
git add skills/mockup/references/directions.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "docs(mockup): a catalogue of six construction recipes"`. Paste the
`git status --porcelain` output into your report.

### Task 6: The intake asks for a direction, the brief records it, and every dispatch carries it

**Story:** S-08, S-09, S-10, S-11
**Files:**
- Modify: `skills/mockup/references/intake.md`:
  - a new tier 1 question 11, "Direction";
  - tier 2 renumbered from 12 to 16;
  - "After the intake", which lists what is written.
- Modify: `skills/convert-mockup/references/existing-repo.md` ("intake question 12" becomes 13)
- Modify: `skills/mockup/references/brief-template.md` (a `## Direction` section between Decisions
  and Deferred, and a change-log rule)
- Modify: `skills/mockup/SKILL.md`:
  - `allowed-tools`: add `Agent`, as every dispatching skill lists it.
  - Step 1: the direction question and `directions.md`.
  - Step 2: the starter copy keeps the chosen direction, and the dispatch rule.
- Modify: `docs/02-skill-catalog.md` (the mockup entry's Does and Writes)
- Modify: `docs/01-architecture.md` (the list of skills that dispatch gains mockup)
- Modify: `CHANGELOG.md`

**Docs searched:** "question 11" to "question 16", "tier 2", "dispatch", "brief", "Copy
`templates/mockup-starter/`", "allowed-tools", "decisions.md". Hits not listed:
`skills/mockup/references/modules.md` and `intake.md`'s "question 10" (unchanged numbers).

**Interfaces:**
- Consumes: `direction.mjs check|record|preview` (task 4), `project.direction` (task 2), and
  `directions.md` (task 5).

**Depends on:** tasks 4 and 5

**Behaviours:**

1. Tier 1 question 11, "Direction", is asked of the client after question 10. Its recommended
   answer: three previews when question 2 is `none` and the brand is open, one proposal when a
   design system or brand is fixed. It writes `project.direction`.
   - Its procedure is `directions.md`'s, with `direction.mjs` run from keel's engine folder
     (`keel mockup-engine path`), because the toolchain is not installed yet.
   - "Before the first screen" holds: no file under `pages/` exists until the pick is recorded.
2. Tier 2 questions are numbered 12 to 16, and every live citation of them is updated: only
   `existing-repo.md`'s "question 12" today.
3. The brief's `## Direction` section quotes `project.direction`:
   - the recipe and the declined recipes;
   - named colours, and type roles;
   - one sentence each for the five construction points;
   - the key screens.
   A rule says the section and the config agree, as the existing rule says of the brief and the
   config.
4. The change-log rule: every revision from the direction review (task 7) is one change-log row
   naming the screen, the point and what changed. A revision is not a decision, so it does not go
   to `decisions.md`, which the template's review rule keeps for numbered decisions.
5. SKILL.md Step 2 says two things.
   - The starter copy comes first, and the chosen preview's `assets/tokens.css` and
     `components/AppLayout.js` are laid over it, so the copy never overwrites the direction.
   - The dispatch rule: every agent sent to build or fix screens is a general agent described
     `inherit: `, and gets the brief's `## Direction` section verbatim in its prompt, never a
     summary or an adjective such as "clean and professional".
6. `docs/02-skill-catalog.md`'s mockup entry names the direction step in Does. It adds
   `previews/`, the brief's Direction section and the per-machine history file
   (`~/.local/state/keel/mockup-directions.jsonl`) to Writes, the history being the only file
   written outside the project. `docs/01-architecture.md` lists mockup among the skills that
   dispatch.

**Done when:** `tests/validate-skills.sh`, `tests/validate-citations.sh` and
`tests/test-eval-harness.sh` pass, and
`awk 'BEGIN{n=0} /^---$/{n++; next} n>=2' skills/mockup/SKILL.md | wc -w` prints 700 or fewer.

- [x] **Step 6.1: Write it and check it** Note: no test (the task says so); docs/architecture/tiered-multi-harness-claim-inventory.md row 17 citation :573 to :611, repaired as the constraints say after validate-citations flagged it

Write to behaviours 1 to 6. Keep SKILL.md's addition to about 120 words, and put the detail in the
references.
Run: `tests/validate-skills.sh && tests/validate-citations.sh && tests/test-eval-harness.sh`, then
the `awk` count. Expected: PASS, and 700 or fewer. The eval harness greps every staged skill
reference for `tests/evals`, so it catches a stray mention here. Run the lint from Global constraints: no shell file changed, so say so.

- [x] **Step 6.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; SKILL.md body 569 words

```bash
git add skills/mockup/references/intake.md skills/convert-mockup/references/existing-repo.md \
        skills/mockup/references/brief-template.md skills/mockup/SKILL.md docs/02-skill-catalog.md \
        docs/01-architecture.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "docs(mockup): ask for a direction before the first screen and hand it to every builder"`.
Paste the `git status --porcelain` output into your report.

### Task 7: Key screens are reviewed against the direction before round 1, modules included

**Story:** S-12, S-13
**Files:**
- Modify: `skills/mockup/references/step-detail.md` (Step 4: the direction review)
- Modify: `skills/mockup/SKILL.md` (Step 3: write `keyScreens`; Step 4: one sentence naming the review)
- Modify: `agents/keel-reviewer.md` (its description names a direction review among the reviews it
  takes)
- Modify: `skills/mockup/references/modules.md` (module screens follow the direction)
- Modify: `lib/mockup-engine/templates/modules/README.md` ("Adding a module", step 4)
- Modify: `CHANGELOG.md`

**Docs searched:** "round 1", "before the client sees", "keel-reviewer", "Adding a module",
"restyle", "keyScreens". Hits not listed:
- `lib/mockup-engine/scripts/check-mockup.mjs:3` and `lib/mockup-engine/scripts/lib/check-pass.mjs:2`
  ("before the client sees"): the check pass, which the review follows and does not change.
- `docs/architecture/mockup-design-direction.md` sections 5 and 7 name `visual-diff` as what
  writes the PNGs: still true, since the pass runs it.

**Interfaces:**
- Consumes: `project.direction.keyScreens` (task 2), the brief's `## Direction` section (task 6),
  and the PNGs that `visual-diff.mjs --write-baseline` writes, which the first round's
  `check-mockup.mjs --write-baseline <dir>` runs as its last step.

**Depends on:** task 6

**Behaviours:**

1. step-detail Step 4 runs the direction review after the baseline is written and before round 1.
   - It goes in as item 4 of Step 4, after item 3's pass (`check-mockup.mjs`), so "item 3 of Step
     4" in `lib/check-pass.mjs` and `test/check-pass.test.mjs` stays true.
   - After the last drift is fixed, the baseline is written again, so round 1's baseline shows the
     fixed screens: `check-mockup.mjs --write-baseline <dir>`, which runs every check again, or
     `visual-diff.mjs --write-baseline <dir>` alone. The one command refuses `--baseline` and
     `--write-baseline` together, so this is a fresh first-round run.
   - The builder sends a `keel-reviewer` agent, one that built none of the screens, two things:
     the brief's Direction section, and the paths of the `keyScreens`' default-state PNGs at each
     viewport.
   - The prompt asks, per screen and per point, "matches" or "drifts", with one sentence on what
     was built.
2. Each drift is fixed by a dispatched fix agent, which gets the finding and the Direction section.
   The fix is recorded in the change log (task 6's rule), and the screens are reviewed again.
   After three rounds with findings left, the builder stops and asks the user.
3. Round 1 goes to the client only with a passing review recorded in the brief's change log, so
   the step fails closed when no reviewer can be dispatched.
4. modules.md says these things:
   - A module's pages are rebuilt to the direction's five points once copied in, keeping their
     component names and class prefixes for Convert (CON-01).
   - Every module screen is added to `keyScreens`.
   - The templates README's step 4 says the same in one line.
5. SKILL.md Step 3 says the screen list also writes `project.direction.keyScreens`: the main
   screen, the screens the brief names first, and every module screen. Step 4 names the review in
   one sentence. The body stays at 700 words or fewer by the `awk` count in task 6.
6. `agents/keel-reviewer.md`'s description lists a direction review beside the spec, quality,
   rubric and plan reviews.

**Done when:** `tests/validate-skills.sh`, `tests/validate-citations.sh` and
`tests/test-eval-harness.sh` pass, and task 6's `awk` count prints 700 or fewer.

- [x] **Step 7.1: Write it and check it** Note: no test (the task says so); widened in round 2 because the change made it false: agents/keel-reviewer.md body sentence names the direction review (the task limited that file to its description), and the record docs/plans/2026-11-11-faster-plan-execution.md:378 citation :14 to :15

Write to behaviours 1 to 6.
Run: `tests/validate-skills.sh && tests/validate-citations.sh && tests/test-eval-harness.sh`, then the `awk` count. Expected: PASS. Run the lint from
Global constraints: no shell file changed, so say so.

- [x] **Step 7.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; SKILL.md body 616 words

```bash
git add skills/mockup/references/step-detail.md skills/mockup/SKILL.md skills/mockup/references/modules.md \
        lib/mockup-engine/templates/modules/README.md agents/keel-reviewer.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "docs(mockup): an independent direction review before round 1, modules included"`.
Paste the `git status --porcelain` output into your report.

### Task 8: Part B passes its eval

**Story:** S-16 (kind `verify`)
**Files:**
- Modify: `tests/evals/fixtures/mockup-direction-1/DIRECTION.md` and
  `tests/evals/fixtures/mockup-direction-2/DIRECTION.md`. Each gets one recipe from
  `directions.md`, as a `## Direction` section in the form of task 6's brief: the first fixture
  takes the first recipe in the catalogue, and the second takes the recipe the pair table shows
  differing from it in the most points.
- Modify: the first fixture's `mockup.config.json`, so each arm's config carries its recipe's
  `project.direction` (no `keyScreens`, since `screens` is empty). The question 11 is then
  answered, and an arm with no one to ask goes on to build.
- Modify: `tests/evals/fixtures/mockup-direction-2/setup.sh`, so it swaps the config's direction
  with `DIRECTION.md`.
- Modify: `tests/evals/fixtures/README.md` (the pair's entry quotes the `DIRECTION.md` sentence
  task 1 wrote; it names the two recipes instead)
- Modify: `tests/evals/results.md`
- Modify: `CHANGELOG.md`

**Docs searched:** none. This task changes no behaviour.

**Depends on:** tasks 3 and 7

**Behaviours:**

1. With the two `DIRECTION.md` files rewritten, the pair is run and judged as task 1 describes.
   The judge names 3 or more of the 5 points as built differently, and the result is recorded in
   `tests/evals/results.md` as `## <date>, mockup direction pair (after)`, beside the before.
2. If the judge names 2 or fewer, no skill text is changed in this task. The report gives the
   judge's answers per point, and the failure becomes a `fix` story.
3. `tests/test-eval-harness.sh` passes after the fixture change.

**Done when:** `tests/test-eval-harness.sh` passes, and the recorded judge result names 3 or more
points. The second part has no command: it is the eval's recorded result.

- [x] **Step 8.1: Run the eval and record it** Note: the pair ran in cloud sessions on 2026-12-27 and passes: the judge names 5 of 5 points as built differently after, 2 of 5 before; both are in tests/evals/results.md with the ten answers in full; tests/test-eval-harness.sh passes; round 2, widened by the coordinator, corrected "differ in DIRECTION.md alone" in both scenarios' Tests paragraphs, tests/evals/README.md and task 1's CHANGELOG line, and renumbered the shared fixture brief to task 6's intake with a recipe-free row 11

Rewrite the two files, then run `tests/test-eval-harness.sh`. Expected: PASS. Then stop and ask
the coordinator to have the user approve the eval run (two runs and a judge). Once approved, run
it as `tests/evals/README.md` describes, and record the result. Quote the judge's five answers.

- [x] **Step 8.2: Hand over** Note: the fixture paths, tests/evals/fixtures/README.md and the round 2 paths are committed as `test(evals): the direction pair fixtures carry catalogue recipes`; results.md, the CHANGELOG line and this plan as `test(evals): the direction pair after Part B`; rounds: 2; routing: inherit; loop: light

```bash
git add tests/evals/fixtures/mockup-direction-1 tests/evals/fixtures/mockup-direction-2 \
        tests/evals/fixtures/README.md \
        tests/evals/results.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(evals): the direction pair after Part B"`. Paste the `git status --porcelain`
output into your report.
