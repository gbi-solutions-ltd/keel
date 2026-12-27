# Re-review fixes for the mockup design direction branch Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** the two should-fix items and two of the three consider items of the 2026-12-24
re-review of `docs/plans/2026-12-24-direction-review-fixes.md` are fixed.
**Stories:** none, short path: behaviours approved by Bernard Tebandeke, 2026-12-24
**ADRs:** ADR-0022 (its must-stay-true "previews stay out of `screens` and every check", which
behaviours 1 and 2 enforce), ADR-0023 (as amended 2026-12-24; unchanged here)
**Architecture:** no new structure. The re-review's fifth item, a per-machine salt for the font
hashes in the direction history, is not done: Bernard chose on 2026-12-24 to keep the unsalted form
ADR-0023's amendment records ("Keep unsalted").
**Implementer routing:** inherit
**Suite checkpoints:** at the end
**Suite start:** pass at tree 4c4c0ec (now commit d06af72, 2026-12-24): 38 test files, engine 649
of 649, none skipped; lint exit 0. HEAD 8ba1599 differs from it only by a plan note.
**Commits that ask:** none (no step stages a `hard_block_paths` path)
**Delivery:** hand-off (Bernard, 2026-12-24): build, commit on this branch and stop; Bernard
runs security-audit and ship, after docs/mockup-design-and-speed
**Concurrent batches:** none (one task).

## Global constraints

**Delegated mode only: do not run inline, because the spec pass is this plan's only per-task
review and no plan reviewer ran.**

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint
  `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  Typecheck, format and build are `null`.
- The engine's Node tests have no profile command of their own.
  - `tests/test-mockup-engine.sh` runs all of them.
  - One file runs with `(cd lib/mockup-engine/scripts && node --test test/<name>.test.mjs)`, the
    form that script uses.
  - The browser tests (`inventory.test.mjs`, `inventory-font.test.mjs`) need the toolchain:
    `node_modules` under `lib/mockup-engine/scripts`, and Playwright's Chromium.
  - Shellcheck covers no `.mjs`, JSON or Markdown file. A task that changes no shell file says so
    in its report instead of claiming a lint run.
- Suite checkpoints run `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/run-tests.sh`. Without it, a missing
  browser makes the engine suite print SKIP and pass (`tests/test-mockup-engine.sh`).
- Never start on `main`. Branch `feat/mockup-design-direction`.
- CON-01: tokens only in `tokens.css`, components by layer, the `MK.shell` contract. CON-02: no
  accessibility check weakened. CON-03: no dependency, lockfile or `toolchain.mjs` change. CON-04:
  nothing downloads. CON-05 and the user's rule: no em or en dash anywhere, code and comments
  included; a test that needs one writes it as the escape `\u2014`, and checks the staged files
  for a real one afterwards (an editing tool has once written the escape as the character).
- ADR-0022: `direction.mjs` imports no package, only `node:` modules and engine files that import
  none, so it runs before a project's toolchain is installed.
- No step stages a `hard_block_paths` path (`hooks`, `lib/harness`, `settings.json`,
  `.github/workflows`, `templates/ci-review.yml`, `lib/context_watch.py`).
- Never `git add -A`, `git add .` or `git commit -a`. Stage named paths only. The task's last step
  stages its named paths and stops; the coordinator commits after review.
- `tests/validate-citations.sh` counts as records `docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`,
  `docs/07-open-decisions.md`, `docs/harness-support.md`, the eval fixtures and the released
  entries of `CHANGELOG.md`. Repair the citations it flags; do not look for shifted citations in
  records.
- A change to shipped behaviour or shipped text says so under `## Unreleased` in `CHANGELOG.md`, as
  a new line or by correcting in place the Unreleased line it makes wrong, as the task says.
- `docs/standards.md`: prose wraps at 100 columns; table rows and code blocks stay on one line.
- `docs/standards.md`: shipped prose (skills, references, comments in shipped scripts) states what
  is true now. No past-tense narration of the work; `CHANGELOG.md` holds the history.
- `docs/standards.md`: a check is never stricter than correct output.
- `docs/standards.md`: examples use generic names, never a real client or project.

### Task 1: Previews stay out of screens and pages, and the font rule skips every font keyword

**Story:** none, short path (re-review items 1 to 4 of 2026-12-24)
**Files:**
- Modify: `lib/mockup-engine/scripts/lib/project.mjs`, `lib/mockup-engine/scripts/inventory.mjs`,
  `skills/mockup/references/mockup-config.md`, `skills/mockup/references/mockup-conventions.md`,
  `skills/mockup/references/signoff.md` and `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/config-screens.test.mjs`,
  `lib/mockup-engine/scripts/test/inventory.test.mjs`,
  `lib/mockup-engine/scripts/test/inventory-font.test.mjs` and
  `lib/mockup-engine/scripts/test/direction.test.mjs`

**Docs searched:** "previews", "a single keyword", "change log row", "Direction section". Records
not edited: `docs/architecture/mockup-design-direction.md` (section 5's history example and line
116's "every `--font-*` token").

**Interfaces:**
- Consumes: `configProblems` in `lib/project.mjs` (check-config and the inventory's `config` rule
  print what it returns), each page result's `assetsLoaded` in `inventory.mjs` (the `href` or `src`
  of every `link[rel="stylesheet"]` and `script[src]`), `OTHER_FONT_KEYWORDS` in `inventory.mjs`
  and `historyLine` in `direction.mjs`, as they are at 8ba1599.

**Depends on:** none

**Behaviours:**
1. **A screen whose page is under the mockup's top-level `previews/` is a config problem.** The
   page is read without its query and without a leading `./`. `configProblems` returns
   `screens[<i>].page: <page> is under previews/, and a direction preview is never a screen`, so
   check-config exits 1 and the inventory reports it under its `config` rule.
   - `{ name: 'home', page: 'previews/ledger/index.html' }` as `screens[0]` gives exactly one
     problem, `screens[0].page: previews/ledger/index.html is under previews/, and a direction
     preview is never a screen`.
   - `./previews/ledger/index.html?as=admin` gives the same problem, naming the page as written.
   - `pages/previews.html` and `assets/previews/a.html` give none.
   - Documents: `mockup-config.md`'s paragraph after the screens example says a page under
     `previews/` is refused; one `CHANGELOG.md` line under `## Unreleased` covers behaviours 1
     and 2.
2. **The inventory lints a page that loads a stylesheet or script from the top-level
   `previews/`.** The rule is `previews-asset`, `where` is the page file, and the detail is
   `<href> is under previews/, which sign-off does not freeze: copy it into the mockup`. The href is
   resolved from the page's own folder, without its query.
   - `pages/home.html` loading `<link rel="stylesheet" href="../previews/ledger/assets/tokens.css">`
     gives exactly one `previews-asset` lint, at `pages/home.html`, and exit 1.
   - The same page loading `<script src="../previews/ledger/components/AppLayout.js"></script>`
     gives one `previews-asset` lint.
   - The clean fixture, whose pages load only `../assets/` and `../components/` files, gives none.
   - A page loading `../assets/previews/a.css` gives none.
   - Documents: `mockup-conventions.md` section 15, "Do not", gains a bullet: load a stylesheet or
     script from `previews/`; copy the chosen preview's files into the mockup
     (`previews-asset`). The inventory's file comment names the rule.
3. **A `--font-*` token whose first part is a keyword of any CSS Fonts Level 4 property, or of
   font smoothing, gives no font lint.** `OTHER_FONT_KEYWORDS` gains, beyond its 36 at 8ba1599:
   `auto`, `ex-height`, `cap-height`, `ch-width`, `ic-width`, `ic-height`, `from-font`, `weight`,
   `style`, `position`, `common-ligatures`, `no-common-ligatures`, `discretionary-ligatures`,
   `no-discretionary-ligatures`, `historical-ligatures`, `no-historical-ligatures`, `contextual`,
   `no-contextual`, `sub`, `super`, `petite-caps`, `all-petite-caps`, `unicase`, `titling-caps`,
   `diagonal-fractions`, `stacked-fractions`, `ordinal`, `slashed-zero`, `historical-forms`,
   `jis78`, `jis83`, `jis90`, `jis04`, `simplified`, `traditional`, `full-width`,
   `proportional-width`, `ruby`, `text`, `unicode`, `light`, `dark`, `antialiased`,
   `subpixel-antialiased` and `grayscale`.
   - `--font-kerning: auto`, `--font-smoothing: antialiased`,
     `--font-variant-ligatures: no-common-ligatures` and `--font-palette: dark` each give no lint,
     each its own case in `inventory-font.test.mjs`'s shared run, and the run's "exactly two hits"
     case still lists only `--font-display` and `--font-system`.
   - `--font-display: "Fraunces", serif` still gives one `font-not-loaded` lint.
   - Documents: the four places that describe the skip as "a keyword of another font property
     (bold, italic)", with or without "single", say instead "a keyword of a CSS Fonts Level 4
     property or of font smoothing (`bold`, `italic`, `auto`, `antialiased`)": the file comment
     of `inventory.mjs`, `mockup-conventions.md` section 1, the header of
     `inventory-font.test.mjs`, and the Unreleased `font-not-loaded` line of `CHANGELOG.md`,
     corrected in place.
4. **`historyLine` keeps one hash for two fields naming one family in different case.**
   - `historyLine({ ...LEDGER, type: { display: 'Fraunces', body: 'FRAUNCES' } }, '2026-12-21')`
     gives `fonts` `['sha256:fa6aed8d2507']`.
   - This holds at 8ba1599, so the case passes on arrival. It must fail with the `new Set` in
     `historyLine` (around the hashes) removed: show that run, then restore the line.
5. **A direction changed after sign-off reaches the next round's build agents.** In
   `signoff.md`'s "After sign-off" bullet that ends "A tier 1 answer that changes is also a change
   log row in the brief.", a sentence follows: a changed `project.direction` is also a change log
   row, and the brief's `## Direction` section is quoted again from it before any agent builds the
   next round. No test: the step's output is that sentence.

**Done when:**
`(cd lib/mockup-engine/scripts && node --test test/config-screens.test.mjs test/inventory.test.mjs test/inventory-font.test.mjs test/direction.test.mjs)`
exits 0 with `fail 0` and `skipped 0`, and `tests/validate-citations.sh` and
`tests/validate-skills.sh` each exit 0.

- [x] **Step 1.1: Build it test first** Note: behaviour 4 passed on arrival and was shown failing with the new Set removed; red run 9 of 81 for behaviours 1 to 3
  Write the cases for behaviours 1 to 4, one per example, and run the Done when command: the cases
  for behaviours 1, 2 and 3 fail for the reasons the behaviours name, and behaviour 4's passes
  (show it failing with the `new Set` removed, then restore). Then change `lib/project.mjs` and
  `inventory.mjs`, the least that passes. Then write every document the behaviours name. Run the
  Done when command after the last change and quote its summary lines.
- [x] **Step 1.2: Hand over** Note: rounds: 2 (round 2 added the CHANGELOG sentence for behaviour 5, which the global constraints require); routing: inherit; loop: light; suite: pass at tree 2e74151 (now commit 3ad86a0): all 38 test files, engine 662 of 662, none skipped; lint exit 0
  Stage the ten named paths by name and stop. The coordinator commits after review with
  `git commit -m "fix(mockup-engine): previews stay out of screens and pages, and the font rule skips every font keyword"`.
