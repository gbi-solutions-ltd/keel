# Review fixes for the mockup design direction branch Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** every blocking, should-fix and consider item of the 2026-12-24 review of branch
`feat/mockup-design-direction` is fixed.
**Stories:** S-07, S-08, S-10, S-12, S-14, S-15 (`docs/stories/mockup-design-and-speed.md`, epic
E-02; fixes inside their scope, directed by Bernard on 2026-12-24: "fix all blocking, should-fix and
consider items first"). Task 1 traces to no story: it repairs a suite case the review's run failed.
**ADRs:** ADR-0020 (Verification corrected by task 3), ADR-0022, ADR-0023 (amended by task 5)
**Architecture:** no new structure. Bernard chose on 2026-12-24 the answers tasks 5 and 6 carry for
review items 4 and 7.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Suite start:** red at tree d30a10e: tests/test-sensitive-guard.sh timing case only, which passes
alone 117 of 117; the plan-end run at d193e32 passed all 38. Tree d30a10e was HEAD's (now 45408c6),
and task 1 fixes the timing case. The branch was replayed on 2026-12-27: the runs and reds this plan
records were seen before that, and the commits it names now hold task 1's fix, from 14f786b, so the
red cannot be seen again at them.
**Commits that ask:** none (no task stages a `hard_block_paths` path)
**Delivery:** hand-off, after one re-review of the fixes by `review-code` (Bernard, 2026-12-24)
**Concurrent batches:** none.
- why: tasks 2 to 6 each change `CHANGELOG.md`.
- why: tasks 2 and 4 both change `lib/mockup-engine/scripts/inventory.mjs`.
- why: task 6 depends on task 2, and both change `lib/mockup-engine/scripts/lib/signoff.mjs`, its
  test and `skills/mockup/references/signoff.md`.
- why: task 5 depends on task 4, and both change `lib/mockup-engine/scripts/direction.mjs`, its test
  and `lib/mockup-engine/scripts/lib/direction-lists.mjs`.
- why: tasks 3 and 5 both change `skills/mockup/references/directions.md`; tasks 5 and 6 both
  change `skills/mockup/references/mockup-config.md`.
- why: `keel plan batches` finds tasks 1 and 2 apart by their files, but each last step stages in
  the shared tree and stops rather than committing in its own worktree, so they run in turn.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint
  `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  Typecheck, format and build are `null`.
- The engine's Node tests have no profile command of their own.
  - `tests/test-mockup-engine.sh` runs all of them.
  - One file runs with `(cd lib/mockup-engine/scripts && node --test test/<name>.test.mjs)`, the
    form that script uses.
  - The browser tests (`inventory.test.mjs`, `inventory-font.test.mjs`, `signoff.test.mjs`) need
    the toolchain: `node_modules` under `lib/mockup-engine/scripts`, and Playwright's Chromium.
  - Shellcheck covers no `.mjs`, JSON or Markdown file. A task that changes no shell file says so
    in its report instead of claiming a lint run.
- Suite checkpoints run `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/run-tests.sh`. Without it, a missing
  browser makes the engine suite print SKIP and pass (`tests/test-mockup-engine.sh`).
- Never start on `main`. Branch `feat/mockup-design-direction`.
- CON-01: tokens only in `tokens.css`, components by layer, the `MK.shell` contract. CON-02: no
  accessibility check weakened. CON-03: no dependency, lockfile or `toolchain.mjs` change. CON-04:
  nothing downloads. CON-05 and the user's rule: no em or en dash anywhere, code and comments
  included; a test that needs one writes it as the escape `\u2014`.
- ADR-0022: `direction.mjs` imports no package, only `node:` modules and engine files that import
  none, so it runs before a project's toolchain is installed.
- No task stages a `hard_block_paths` path (`hooks`, `lib/harness`, `settings.json`,
  `.github/workflows`, `templates/ci-review.yml`, `lib/context_watch.py`).
- Never `git add -A`, `git add .` or `git commit -a`. Stage named paths only. Each task's last step
  stages its named paths and stops; the coordinator commits after review.
- `tests/validate-citations.sh` counts as records `docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`,
  `docs/07-open-decisions.md`, `docs/harness-support.md`, the eval fixtures and the released
  entries of `CHANGELOG.md`. Repair the citations it flags; do not look for shifted citations in
  records.
- A task that changes shipped behaviour or shipped text says so under `## Unreleased` in
  `CHANGELOG.md`, as a new line or by correcting in place the Unreleased line it makes wrong, as the
  task says. Task 1 changes neither and adds nothing.
- `docs/standards.md`: a script parses under `/bin/bash` 3.2, macOS's own, and also runs there
  (CI's macOS job): no `EPOCHREALTIME`, no `date +%N`; time with `python3` or `perl -MTime::HiRes`.
- `docs/standards.md`: prose wraps at 100 columns; table rows and code blocks stay on one line.
- `docs/standards.md`: shipped prose (skills, references, comments in shipped scripts) states what
  is true now. No past-tense narration of the work; `CHANGELOG.md` holds the history.
- `docs/standards.md`: examples use generic names, never a real client or project.

---

### Task 1: The sensitive guard's deadline cases hold on a loaded machine

> Amended 2026-12-24 after debug Phase 1 (Bernard): the first plan blamed the event builder; the
> timings disproved it.

**Story:** none (kind `fix`; review item 6). It repairs a suite case; no story owns the suite. The
case "git outlasting the hook's deadline asks inside the hook's 10 seconds, saying so" failed in the
full suite at tree d30a10e, and its file passed run alone (117 passed, 0 failed). Cause, as found
2026-12-24: the case's freshly written `git` shim runs for the first time inside the hook (its first
`git show`), and macOS's first-run check of a new executable queues under parallel load (0.3 to 7.3
s across twelve simultaneous first runs), pushing the hook past 10 s. A warmed shim or
`/usr/bin/git` takes about 0.06 s. The hook's code is not at fault; the fix is in the test only.
**Files:**
- Modify: `tests/test-sensitive-guard.sh`

**Docs searched:** "ran out of the hook", "hook's deadline", "10 second". No hit in a live document
bar two unrelated request timeouts (`skills/convert-mockup/references/frontend-defaults.md`,
`skills/coding-standards/references/resilience.md`). This task changes no shipped behaviour.

**Interfaces:**
- Consumes: `hooks/sensitive-guard`, unchanged. Claude Code kills it at its 10 second timeout
  (`hooks/hooks.json`), and its Python body sets `DEADLINE = time.monotonic() + 7` before any git
  call it makes, leaving 3 seconds for the bash before it and the answer after. That bash makes the
  hook's first git call, `git -C "$dir" show HEAD:.keel/profile.json`, which is where a case's new
  shim first runs.

**Depends on:** none

**Behaviours:**

1. Both deadline cases, "git outlasting the hook's deadline asks inside the hook's 10 seconds,
   saying so" and "matching three million candidates asks inside the hook's 10 seconds, saying so",
   run each new shim once before their timer starts, so its first-run check falls outside the
   measure, with a comment that says why. Examples:
   - each case runs `PATH="$shim:$PATH" git --version >/dev/null` just before its `t0="$(now)"`;
   - red at 4e4b043: `tests/test-sensitive-guard.sh` run as twelve copies at once (the block in
     Step 1.1) fails the git case in most logs, 10 of 12 and 9 of 12 on 2026-12-24; after the fix
     the same block passes 12 of 12 for both cases.
2. The case can still fail: a hook that runs past 10 seconds still fails it. Example: in a scratch
   worktree holding the fixed test, the hook's `DEADLINE` raised from 7 to 12 seconds makes the case
   print `FAIL`. The tracked hook is never edited.

**Done when:** in the twelve-copy block of Step 1.1 both `grep -L` lines print nothing;
`tests/test-sensitive-guard.sh` alone exits 0, ending `117 passed, 0 failed`; the profile's lint
exits 0; and the bash 3.2 rule holds (`/bin/bash -n tests/test-sensitive-guard.sh` exits 0, and the
added lines use no `EPOCHREALTIME` or `date +%N`).

- [x] **Step 1.1: Warm the shims, then check under load** Note: cause found in debug Phase 1 (fresh shim first run queued by macOS under load), plan amended 1bcbc41 with Bernard; red 11 of 12 copies at 1bcbc41, after 12 of 12

`keel:debug` Phase 1 is done; its cause is in the Story line. Follow `keel:tdd`. Watch the red
first: before any change, run the twelve-copy block:

```bash
d=$(mktemp -d)
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do tests/test-sensitive-guard.sh > "$d/run-$i.log" 2>&1 & done
wait
grep -L "PASS  git outlasting the hook's deadline asks inside the hook's 10 seconds, saying so" "$d"/run-*.log
grep -L "PASS  matching three million candidates asks inside the hook's 10 seconds, saying so" "$d"/run-*.log
```

Expected before the change: the first `grep -L` lists at least one log; quote one `FAIL` line for
the case and give the count. If it lists none, report that with `uptime` and stop. Then add the
warm line to both cases, and run the same block again. Expected: both `grep -L` lines print
nothing. Then behaviour 2:

```bash
s=$(mktemp -d)
git worktree add --detach "$s/wt" HEAD
cp tests/test-sensitive-guard.sh "$s/wt/tests/test-sensitive-guard.sh"
perl -pi -e 's/DEADLINE = time\.monotonic\(\) \+ 7/DEADLINE = time.monotonic() + 12/' "$s/wt/hooks/sensitive-guard"
"$s/wt/tests/test-sensitive-guard.sh" | grep "hook's deadline"
git worktree remove --force "$s/wt"
```

Expected: the case prints `FAIL`.

Run: `tests/test-sensitive-guard.sh` alone, `/bin/bash -n tests/test-sensitive-guard.sh`, and the
profile's lint (this task changes a shell file). Expected: the file ends `117 passed, 0 failed` and
exits 0; the parse and the lint exit 0. Run no `tests/run-tests.sh`: the coordinator runs the suite
at its checkpoints.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add tests/test-sensitive-guard.sh
git status --porcelain
```

Stage exactly that path and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(sensitive-guard): the deadline cases hold on a loaded machine"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 2: Previews stay out of every check and the sign-off

**Story:** S-08 (kind `fix`; review item 1, blocking). ADR-0022 must stay true: "previews stay out
of `screens` and every check, and declined ones are removed at sign-off".
**Files:**
- Modify: `lib/mockup-engine/scripts/inventory.mjs`, `lib/mockup-engine/scripts/lib/signoff.mjs`,
  `lib/mockup-engine/scripts/signoff.mjs`, `skills/mockup/references/signoff.md` and
  `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/inventory.test.mjs` and
  `lib/mockup-engine/scripts/test/signoff-lib.test.mjs`

**Docs searched:** "previews/", "SKIP_DIRS", "frozen", "MANIFEST_VERSION", "manifestVersion",
"declined previews". Listed: `lib/mockup-engine/scripts/signoff.mjs`, whose header says each round
is compared under its own manifest rule "so an older round is not reported changed by files the
newer rule hashes (dotfiles)"; version 3 also leaves files out, so the sentence names both.
Hits not listed: `docs/02-skill-catalog.md` (names `previews/` among what the skill writes, still
true); `skills/mockup/references/intake.md` (a preview is not a screen, and the previews stay for
Step 2, still true); `skills/mockup/references/directions.md` (the preview procedure; its step 6
already deletes the declined previews at sign-off);
`skills/convert-mockup/references/large-ports.md` and
`skills/convert-mockup/references/stacks/vue-gotchas.md` (the frozen copy, unchanged); the two
Unreleased `CHANGELOG.md` lines naming `previews/` (`direction.mjs preview` and the catalogue,
unchanged). Record not edited: `docs/architecture/mockup-design-direction.md` line 165 says
previews are "Excluded from `screens` and every check", which this task makes true.

**Interfaces:**
- Consumes: `walkFiles` in `inventory.mjs`; `manifest(dir, { exclude, version })`, `SKIP_DIRS` and
  `MANIFEST_VERSION` in `lib/signoff.mjs`, as they are at 45408c6
- Produces: `MANIFEST_VERSION` 3. `manifest` keeps its arguments; under version 3 or more it leaves
  the mockup's top-level `previews/` out.

**Depends on:** none

**Behaviours:**

1. The inventory's dash rule reads no file under the mockup's top-level `previews/` folder. Example:
   a copy of `test/fixtures/inventory/clean` given a `project.direction` (brand `open`, recipe
   `ledger`, declined `["workbench"]`, colours primary `#750F27`, type `{}`, layoutType `top-bar`,
   construction sentences `a` to `e`, keyScreens `["home"]`), an `assets/tokens.css` holding
   `:root { --color-primary: #750f27; }`, and a `previews/ledger/index.html` holding `<p>A` an em
   dash `B</p>`: at 45408c6 inventory exits 1 with one lint, `dash` at
   `previews/ledger/index.html:1` (probed); after, it exits 0 with no lint.
2. Only the top-level folder is skipped. Examples:
   - with the em dash instead in a one-line `assets/previews/a.css`, the same copy lints `dash` at
     `assets/previews/a.css:1`;
   - a guard: with no `previews/` and the line `<!-- A`, an em dash, `B -->` appended to
     `pages/home.html` (its 23 lines end in a newline), it lints `dash` at `pages/home.html:24` and
     exits 1.
3. From manifest version 3 the sign-off freeze hashes no file under the top-level `previews/` and
   still hashes a nested folder of that name; versions 1 and 2 hash `previews/` as before. The skip
   applies only when the version is 3 or more, the walk is in the mockup's own folder, and the name
   is `previews`. It is not a `SKIP_DIRS` entry: `SKIP_DIRS` applies at every depth and under every
   version. Example: `signoff-lib.test.mjs`'s `mockup()` with `previews/ledger/index.html`,
   `previews/ledger/direction.json` and `assets/previews/a.png` added: the keys of
   `manifest(dir, { exclude: ['api/openapi.yaml'] })` are `assets/previews/a.png`,
   `data/fixtures.js` and `pages/a.html`; with `version: 2` they are those and
   `previews/ledger/direction.json` and `previews/ledger/index.html`.
4. Keeping the chosen preview, or deleting the declined ones, after a version 3 sign-off leaves the
   mockup signed. Examples:
   - a round recorded with `manifestVersion: 3` and that version's manifest, then
     `previews/ledger/index.html` written: `signoffStatus(dir, CONFIG).signed` is `true`; at
     45408c6 it is `false`, its problem naming `previews/ledger/index.html added`;
   - a round recorded the same way while `previews/workbench/index.html` exists, then that file
     deleted: `signed` is still `true`; at 45408c6 the problem names
     `previews/workbench/index.html removed`.
5. `MANIFEST_VERSION` becomes 3, and its comment says 3 also leaves the top-level `previews/` out. A
   round keeps being verified under the rule it records. Examples:
   - the existing case asserting `MANIFEST_VERSION` asserts 3;
   - the existing version 1 and version 2 cases pass unchanged;
   - a round recorded with `manifestVersion: 2` and the version 2 manifest while
     `previews/ledger/index.html` exists, then that file deleted: `signed` is `false`, the problem
     naming `previews/ledger/index.html removed`.
6. The documents state it. No test; the reviewer reads the diff:
   - `skills/mockup/references/signoff.md`, "Before signing off", gains item 6, appended after
     item 5 so the refusal sentence's "any of 2 to 4" stays right: with previews, delete each
     declined one, `previews/<recipe>/` for each recipe in `project.direction.declined`, before
     `signoff.mjs`; the chosen preview stays, and neither the checks nor the freeze read it.
   - Its "After sign-off" bullet on the freeze names the top-level `previews/` as never frozen from
     manifest version 3, and says a round recorded under version 1 or 2 is verified under its own
     rule.
   - The comment above `walkFiles` in `inventory.mjs` says the dash rule skips the top-level
     `previews/`. The freeze paragraph of `lib/signoff.mjs`'s header says the top-level `previews/`
     is left out from manifest version 3. The header of `scripts/signoff.mjs` says an older round is
     not reported changed by files the newer rule treats differently: dotfiles, hashed from 2, and
     the top-level `previews/`, left out from 3.
   - `CHANGELOG.md`, one new line under `## Unreleased`: sign-off rounds are hashed under manifest
     version 3, which leaves the mockup's top-level `previews/` folder out, and the inventory's dash
     rule reads no file in it, so keeping the chosen preview or deleting the declined ones changes
     nothing signed off; a round under version 1 or 2 is verified under its own rule; the sign-off
     reference deletes the declined previews before `signoff.mjs`.
   - The report quotes `docs/architecture/mockup-design-direction.md` line 165 and says whether it
     is now true. It is a record and is not edited.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/inventory.test.mjs test/signoff-lib.test.mjs test/signoff.test.mjs test/signoff-cli.test.mjs)`
passes, with `fail 0` and `skipped 0`.

- [x] **Step 2.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5: a case per example, each watched failing for the reason its
behaviour names, then the minimal implementation, then behaviour 6's documents.
Run: `(cd lib/mockup-engine/scripts && node --test test/inventory.test.mjs test/signoff-lib.test.mjs test/signoff.test.mjs test/signoff-cli.test.mjs)`
Expected before the implementation: FAIL. Behaviour 1 with the `dash` lint at
`previews/ledger/index.html:1` and exit 1; behaviour 3 because the default manifest lists the two
`previews/ledger/` files; behaviour 4 with `previews/ledger/index.html added` and
`previews/workbench/index.html removed`; behaviour 5's first case because `MANIFEST_VERSION` is 2.
The `assets/previews/a.css` case of behaviour 2 and the `assets/previews/a.png` half of behaviour 3
pass on arrival: watch each fail for one run with `previews` skipped at every depth (in
`SKIP_DIRS`, and in `walkFiles` at any level), then restore the top-level skip. The
`pages/home.html` case of behaviour 2 and the version 2 case of behaviour 5 are guards that pass
before and after. Expected after: PASS. Quote the failing output in your report.

Run: `tests/validate-citations.sh` and `tests/validate-skills.sh`. Run no lint (no shell file
changes) and no `tests/run-tests.sh`: the coordinator runs the suite at its checkpoints.
Expected: PASS, or reds this task did not cause, matched against the start record.

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; validate-skills failure in the report came from two plan links, fixed in 7402348

```bash
git add lib/mockup-engine/scripts/inventory.mjs \
        lib/mockup-engine/scripts/lib/signoff.mjs \
        lib/mockup-engine/scripts/signoff.mjs \
        lib/mockup-engine/scripts/test/inventory.test.mjs \
        lib/mockup-engine/scripts/test/signoff-lib.test.mjs \
        skills/mockup/references/signoff.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): previews stay out of the inventory's checks and the sign-off freeze"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 3: The chosen preview's fonts carry over, and the direction review names its model

**Story:** S-08, S-12 and S-07 (kind `fix`, documents only; review items 2, 5 and 9)
**Files:**
- Modify: `skills/mockup/SKILL.md`, `skills/mockup/references/directions.md`,
  `skills/mockup/references/intake.md`,
  `docs/decisions/ADR-0020-a-mockup-direction-is-built-from-written-construction-recipes.md` and
  `CHANGELOG.md`

**Docs searched:** "chosen preview", "AppLayout.js", "assets/fonts", "keel-reviewer",
"mockup-two-directions". Hits not listed: `skills/mockup/references/mockup-conventions.md` (where a
font file lives, `assets/fonts/`, and what the layout component holds, still true);
`skills/mockup/references/step-detail.md` Step 4 item 4 (already names the agent type, model and
label: it is the brief this task points to); the `keel-reviewer` lines in
`skills/review-code/references/rubric-pass.md`,
`skills/execute-plan/references/subagent-prompts.md`,
`skills/write-plan/references/plan-review.md`, `agents/keel-reviewer.md` and
`docs/06-repo-layout.md` (other reviews); the Unreleased `CHANGELOG.md` line on the direction
review (still true). Record not edited: ADR-0022's Decision names the chosen preview's `tokens.css`
and layout component, not its fonts; the skill text carries the fonts.

**Interfaces:**
- Consumes: `skills/mockup/references/step-detail.md` Step 4 item 4, the direction review's brief,
  as it is at 45408c6

**Depends on:** none

**Behaviours:**

1. The three places that carry the chosen preview over the starter copy name its `assets/fonts/`
   with its `assets/tokens.css` and `components/AppLayout.js`, and say a preview with no
   `assets/fonts/` (generic families only) carries none:
   - `SKILL.md`, "Step 2: Build";
   - `directions.md`, "Three previews for an open brand", step 5;
   - `intake.md`, the tier 1 table's row 11, the "Changes in the mockup" cell. That is the cell
     naming `assets/tokens.css` today; the Writes cell holds `project.direction` and is unchanged.

   Example: a preview whose `assets/tokens.css` loads `url(fonts/display.woff2)` brings
   `assets/fonts/display.woff2` into the mockup with its tokens, so the inventory's
   `font-not-loaded` does not fire on the first build. `/usr/bin/grep -c 'assets/fonts/'` prints 1
   or more on each of the three files (0 on each at 45408c6).
2. `SKILL.md` "Step 4" names the direction review's routing and points to its brief, by
   `docs/standards.md` ("A dispatch names its model, and says so"; "Subagent briefs stay in the
   body, or the dispatching step says to read them"): the `keel-reviewer` agent runs with model
   `inherit`, its description starting `inherit: `, and the step says to read
   `references/step-detail.md` Step 4 item 4 before dispatching it. Example: the sentence naming
   `keel-reviewer` in Step 4 contains `inherit: ` and a link to `references/step-detail.md`.
3. The body stays within ADR-0011's ceiling. Example:
   `awk 'BEGIN{n=0} /^---$/{n++; next} n>=2' skills/mockup/SKILL.md | wc -w` prints at most 700
   (616 at 45408c6; `tests/validate-skills.sh` warns from 671).
4. ADR-0020's Verification names the eval as the pair it is. Example: it reads "The
   `mockup-direction-1` and `mockup-direction-2` eval pair (FR-18) passes at 3 or more points
   differing", and `/usr/bin/grep -c mockup-two-directions` on the ADR prints 0.
5. `CHANGELOG.md`, in place: the Unreleased line on the intake, which says Step 2 lays the chosen
   preview's `assets/tokens.css` and `components/AppLayout.js` over the starter copy, names its
   `assets/fonts/` too.

**Done when:** `tests/validate-skills.sh` and `tests/validate-citations.sh` pass, and the `awk` in
behaviour 3 prints at most 700. There is no other command: the reader checks behaviours 1, 2, 4 and
5 against the diff.

- [x] **Step 3.1: Edit the documents** Note: no test (the task says so)

There is no test for this: the change is skill text, a record and a changelog line. Make
behaviours 1 to 5's edits.
Run: `tests/validate-skills.sh`, `tests/validate-citations.sh`, the `awk` in behaviour 3, and the
`grep` commands in behaviours 1 and 4.
Expected: PASS; the count at most 700, quoted in the report; each `grep` as its behaviour says. Run
no lint (no shell file changes) and no `tests/run-tests.sh`.

- [x] **Step 3.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; SKILL.md body 648 words

```bash
git add skills/mockup/SKILL.md \
        skills/mockup/references/directions.md \
        skills/mockup/references/intake.md \
        docs/decisions/ADR-0020-a-mockup-direction-is-built-from-written-construction-recipes.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "docs(mockup): the chosen preview's fonts carry over, and the direction review names its model"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 4: The font rule checks only family lists, from one generic list

**Story:** S-15 and S-14 (kind `fix`; review items 3 and 10)
**Files:**
- Create: `lib/mockup-engine/scripts/lib/direction-lists.mjs`
- Modify: `lib/mockup-engine/scripts/inventory.mjs`, `lib/mockup-engine/scripts/direction.mjs`,
  `skills/mockup/references/mockup-conventions.md` and `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/inventory-font.test.mjs` and
  `lib/mockup-engine/scripts/test/direction.test.mjs`

**Docs searched:** "font-not-loaded", "first family", "--font-", "imports no package". Hits not
listed: the Unreleased `CHANGELOG.md` line on `direction.mjs` ("which imports no package", still
true: the new module imports nothing). Record not edited: ADR-0022 says `direction.mjs preview`
imports no package, still true.

**Interfaces:**
- Produces: `lib/mockup-engine/scripts/lib/direction-lists.mjs`, which has no import statement and
  exports this list in this form (a header comment may precede it):

  ```js
  export const GENERIC_FONTS = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong'];
  ```

  `inventory.mjs` and `direction.mjs` read it. Task 5 adds two more exports to this file and reads
  `GENERIC_FONTS` in `direction.mjs`'s `historyLine`.
- Consumes: the font rules in `inventory.mjs` (`font-not-loaded`, `direction-font`) and
  `historyLine` in `direction.mjs`, as they are at 45408c6

**Depends on:** none

**Behaviours:**

1. One generic list: `inventory.mjs` and `direction.mjs` import `GENERIC_FONTS` from
   `./lib/direction-lists.mjs` and keep no copy of their own. Example:
   `/usr/bin/grep -rl fangsong lib/mockup-engine/scripts --include='*.mjs' --exclude-dir=node_modules --exclude-dir=test`
   prints only `lib/mockup-engine/scripts/lib/direction-lists.mjs` (at 45408c6 it prints
   `direction.mjs` and `inventory.mjs`). The existing generic cases pass unchanged: `historyLine`
   still leaves out `system-ui` and `monospace`, and `--font-sans: system-ui, "Inter", sans-serif`
   still gives no `font-not-loaded`.
2. `direction.mjs` still imports no package. The case in `direction.test.mjs` that lists what
   `direction.mjs` may import admits `./lib/direction-lists.mjs` beside `./lib/args.mjs` and
   `./lib/serve.mjs`, and also asserts that `lib/direction-lists.mjs` holds no import statement and
   no `import(`. That case changes: it names each file `direction.mjs` may import, so it cannot pass
   unchanged once the import is added. Example: the case passes; with a line importing `ajv` added
   to `lib/direction-lists.mjs` for one run, it fails naming that file.
3. `font-not-loaded` and `direction-font` read only the `--font-*` tokens that hold a family list.
   Take the first comma-separated part of the token's value, trimmed. The token is not a family
   list, and is not checked, when that part is:
   - a function call: letters or hyphens, then `(`, as in `var(` or `clamp(`;
   - a number: an optional `+` or `-`, an optional dot, then a digit, as in `650`, `0.875rem`,
     `.75rem` or `-0.01em`;
   - compared case-insensitively, one of these keywords of another font property: `inherit`,
     `initial`, `unset`, `revert`, `revert-layer`, `none`, `normal`, `bold`, `bolder`, `lighter`,
     `italic`, `oblique`, `small-caps`, `all-small-caps`, `tabular-nums`, `lining-nums`,
     `oldstyle-nums`, `proportional-nums`, `xx-small`, `x-small`, `small`, `medium`, `large`,
     `x-large`, `xx-large`, `xxx-large`, `smaller`, `larger`, `ultra-condensed`,
     `extra-condensed`, `condensed`, `semi-condensed`, `semi-expanded`, `expanded`,
     `extra-expanded`, `ultra-expanded`.

   Every other `--font-*` token is a family list and is checked as now. Examples, each with a
   `project.direction` and no `@font-face`:
   - `--font-body: var(--font-sans)` gives no lint;
   - `--font-weight-semibold: 650` gives no lint;
   - `--font-size-sm: 0.875rem` gives no lint;
   - `--font-size-xs: .75rem` gives no lint;
   - `--font-weight-bold: bold` gives no lint;
   - `--font-style-emphasis: italic` gives no lint;
   - `--font-tracking: -0.01em` gives no lint;
   - `--font-size-fluid: clamp(1rem, 2vw, 1.25rem)` gives no lint;
   - `--font-display: "Fraunces", serif` still gives one `font-not-loaded`, naming
     `--font-display` and `Fraunces`;
   - `--font-system: -apple-system, sans-serif` still gives one `font-not-loaded`, naming
     `-apple-system`.

   One inventory run may carry all ten beside `--font-sans: system-ui, sans-serif`: its
   `font-not-loaded` hits are exactly two, on `--font-display` and `--font-system`. The reason is
   `docs/standards.md`: a check is never stricter than correct output.
4. The documents state it. No test; the reviewer reads the diff:
   - `mockup-conventions.md` section 1, the bullet on loading a font: each `--font-*` token that
     holds a family list names a loaded family or a generic one first; a `var()` or other function,
     a number, or a single keyword of another font property (`bold`, `italic`) is not checked. The
     bullet also says a `font-feature-settings` value such as `"tnum"` is named outside `--font-*`,
     as the starter names sizes `--text-*` and weights `--weight-*`. The bullet after it says the
     inventory fails a family list's first family that is neither generic nor loaded.
   - `inventory.mjs`'s file comment, its "The direction:" paragraph, says the same;
     `direction.mjs`'s header names `lib/direction-lists.mjs` among what it imports;
     `inventory-font.test.mjs`'s header names the tokens that are not checked.
   - `CHANGELOG.md`, in place: the Unreleased line naming `font-not-loaded` says the rule fails a
     `--font-*` token holding a family list whose first family is neither generic nor loaded, and
     that a `var()` or other function, a number, or a single keyword of another font property
     (`bold`, `italic`) is not checked.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/inventory-font.test.mjs test/direction.test.mjs)`
passes, with `fail 0` and `skipped 0`, and the `grep` in behaviour 1 prints only
`lib/mockup-engine/scripts/lib/direction-lists.mjs`.

- [x] **Step 4.1: Build it test first**

Follow `keel:tdd` for behaviours 2 and 3: a case per example, each watched failing for the reason
its behaviour names, then the minimal implementation; then behaviour 1's move and behaviour 4's
documents.
Run: `(cd lib/mockup-engine/scripts && node --test test/inventory-font.test.mjs test/direction.test.mjs)`
Expected before the implementation: FAIL. Behaviour 3's run reports `font-not-loaded` on
`--font-body`, `--font-weight-semibold`, `--font-size-sm`, `--font-size-xs`, `--font-weight-bold`,
`--font-style-emphasis`, `--font-tracking` and `--font-size-fluid`, as well as on `--font-display`
and `--font-system`; behaviour 2's new assertion fails because `lib/direction-lists.mjs` does not
exist. Behaviour 1 is a move: its cases pass before and after, and its `grep` names the two copies
before. Expected after: PASS. Quote the failing output in your report.

Run: `tests/validate-citations.sh` and `tests/validate-skills.sh`. Run no lint (no shell file
changes) and no `tests/run-tests.sh`: the coordinator runs the suite at its checkpoints.
Expected: PASS, or reds this task did not cause, matched against the start record.

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/lib/direction-lists.mjs \
        lib/mockup-engine/scripts/inventory.mjs \
        lib/mockup-engine/scripts/direction.mjs \
        lib/mockup-engine/scripts/test/inventory-font.test.mjs \
        lib/mockup-engine/scripts/test/direction.test.mjs \
        skills/mockup/references/mockup-conventions.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): the font rule checks only family lists, from one generic list"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 5: The direction history holds no font name, and recipe and layoutType are catalogue values

**Story:** S-14 (kind `fix`; review items 4 and 8). Bernard chose on 2026-12-24: "Enums + hashed
fonts". NFR-04 forbids a client or project name in the history, and ADR-0023 says it "cannot hold a
name"; a fixed brand's own face, such as "Acme Sans", names the client.
**Files:**
- Modify: `lib/mockup-engine/scripts/lib/direction-lists.mjs`,
  `lib/mockup-engine/mockup-config.schema.json`, `lib/mockup-engine/scripts/direction.mjs`,
  `skills/mockup/references/directions.md`, `skills/mockup/references/mockup-config.md`,
  `docs/decisions/ADR-0023-past-directions-are-kept-per-machine-without-names.md` and
  `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/direction.test.mjs`,
  `lib/mockup-engine/scripts/test/config-schema.test.mjs` and
  `lib/mockup-engine/scripts/test/project.test.mjs`

**Docs searched:** "layoutType", "recipe", "mockup-directions.jsonl", "no names", "A recipe added".
Hits not listed: `directions.md`'s per-recipe `layoutType` lines (each already one of the four);
`docs/02-skill-catalog.md` and `intake.md` (the history line has no names, which this task keeps
true); `skills/mockup/references/brief-template.md` (its example recipe and layout type are
catalogue values). Records not edited: `docs/architecture/mockup-design-direction.md` section 5
shows a history line with plain font names; `docs/prd/mockup-design-and-speed.md` states FR-16 and
NFR-04, which the change keeps true; ADR-0023's amendment states the change.

**Interfaces:**
- Consumes: `GENERIC_FONTS` (the 13 CSS generic families), exported by
  `lib/mockup-engine/scripts/lib/direction-lists.mjs`, which imports nothing and which
  `direction.mjs` already imports, created in task 4; `historyLine(direction, day)` in
  `direction.mjs`
- Produces: two more exports in `lib/direction-lists.mjs`, still with no import:
  `RECIPES`, `['ledger', 'workbench', 'editorial', 'inbox', 'query', 'portal']`, in the order of
  `directions.md`; and `LAYOUT_TYPES`, `['sidebar', 'top-bar', 'rail', 'split']`. `historyLine`
  keeps its arguments, its `fonts` a sorted list of strings `sha256:<12 lowercase hex>`.
  `direction.mjs check` and `record` exit 2 on a recipe or layoutType outside the lists.

**Depends on:** task 4

**Behaviours:**

1. The schema takes only catalogue values: `project.direction.recipe` has `enum` equal to
   `RECIPES` and `layoutType` has `enum` equal to `LAYOUT_TYPES`, in the same order. A case in
   `config-schema.test.mjs` reads both from the schema, under
   `$defs.project.properties.direction.properties`, and asserts each deep-equals its list imported
   from `lib/direction-lists.mjs`. Example: at 45408c6 the case fails, since neither field has an
   `enum` and neither list exists; after, it passes.
2. check-config refuses a recipe or layout type outside the lists. Example, in
   `project.test.mjs`'s case 'check-config: an incomplete direction exits 1, the complete one exits
   0', two more bad directions: its `fullDirection()` with recipe `acme` exits 1 printing
   `config: project.direction.recipe: "acme" is not one of ledger, workbench, editorial, inbox, query, portal`;
   with layoutType `diagonal` it prints
   `config: project.direction.layoutType: "diagonal" is not one of sidebar, top-bar, rail, split`.
3. `direction.mjs check` and `record` refuse the same, since `direction.mjs` cannot load ajv:
   exit 2, after the direction is read and before the history is read or written, with the line
   `direction: recipe "acme" is not one of ledger, workbench, editorial, inbox, query, portal` or
   `direction: layoutType "diagonal" is not one of sidebar, top-bar, rail, split` on stderr. The
   recipe is checked first. Examples:
   - `record --mockup <dir> --history <file>` on a config whose direction has recipe `acme` exits
     2 with the recipe line, and `<file>` does not exist afterwards;
   - `check` on the same, with a history holding one line, exits 2 with the recipe line and prints
     neither `repeats a direction` nor `no past direction matches`;
   - `check --direction <file>` on a candidate with layoutType `diagonal` exits 2 with the
     layoutType line.
4. The history line holds each non-generic font as `sha256:` plus the first 12 hex characters of
   the sha256 of its lowercased name. Generic families are left out, as now, so nothing of theirs is
   hashed; the list is deduplicated and sorted. No font name is written, and case does not change
   the hash. Examples:
   - `historyLine(LEDGER, '2026-12-21')`, with display `Fraunces` and body and figures
     `Work Sans`, is
     `{"day":"2026-12-21","recipe":"ledger","colourFamily":"red","fonts":["sha256:83ccc055903e","sha256:fa6aed8d2507"],"layoutType":"top-bar"}`;
   - type display `Fraunces` and type display `FRAUNCES` both give `fonts`
     `["sha256:fa6aed8d2507"]`;
   - `record` on a config whose `type.display` is `Acme Sans` writes, and prints, a line that
     matches no `/acme/i` (that font's entry is `sha256:6d13a6d4095e`).

   A history line written on this branch before the change, with plain names, no longer matches a
   candidate: accepted, because the history is unreleased (its feature is under `## Unreleased`,
   after v0.32.0). The report says so; no code reads the old form.
5. The repeat message names the candidate's own fonts, from its direction, not the hashes: its
   distinct non-generic `type` families, sorted, joined by ` + `, as now. Example: a history line
   `{"day":"2026-01-05","recipe":"ledger","colourFamily":"red","fonts":["sha256:83ccc055903e","sha256:fa6aed8d2507"],"layoutType":"top-bar"}`
   and the `LEDGER` config: `check` exits 1 printing
   `repeats a direction from 2026-01-05: ledger, red, Fraunces + Work Sans, top-bar`.
6. A missing `--mockup` folder is named. The case 'a --mockup folder that does not exist exits 2, in
   every subcommand' also asserts, for each of `check`, `record` and `preview`, a whole line
   `direction: missing ` followed by the case's `no-such-folder` path, so neither the line naming
   `no-such-folder/mockup.config.json` nor `direction: no previews/ folder in` and that path passes
   it. Example: it passes on arrival; with the folder check in `direction.mjs`'s `main` (the
   `existsSync(dir)` test before the subcommand runs) removed for one run, it fails for each
   subcommand.
7. Cases whose expected values change with the hashed form, and only those: `LEDGER_LINE` and
   `LEDGER_PAST` in `direction.test.mjs` take the hashed `fonts` above, which changes 'historyLine
   is exactly day, recipe, colourFamily, fonts and layoutType, and names no client', 'record appends
   the line to --history, creating its folder, with no name from the config' and the `check` cases
   built on `LEDGER_PAST`; 'historyLine fonts are sorted, without duplicates, and without generic
   families' expects `["sha256:83ccc055903e", "sha256:fa6aed8d2507"]`. Say which cases changed.
8. The documents state it. No test; the reviewer reads the diff:
   - ADR-0023, in ADR-0017's amendment form: a header row after Supersedes,
     `| Amended by | its own [Amended](#amended) section, 2026-12-24 |`, and a closing
     `## Amended` section after Verification whose entry opens in bold, "**2026-12-24, decided by
     Bernard Tebandeke: a font family that is not generic is stored as `sha256:` and the first 12
     hex characters of the sha256 of its lowercased name, and `recipe` and `layoutType` are
     catalogue values.**", then says a brand's own face is never written in clear, `Fraunces` and
     `fraunces` compare equal, and the catalogue values are `RECIPES` and `LAYOUT_TYPES` in the
     engine's `scripts/lib/direction-lists.mjs`, any other value refused by the config schema and
     by `direction.mjs`.
   - `directions.md`, "How the recipes differ": after "A recipe added to this file keeps that true",
     it says such a recipe is also added to `RECIPES` in
     `<engine>/scripts/lib/direction-lists.mjs` and to the config schema's `recipe` enum, which a
     test holds equal.
   - `mockup-config.md`, the `project.direction` paragraph: the `recipe` is one of the six in
     [directions.md](../../skills/mockup/references/directions.md), the `layoutType` one of `sidebar`, `top-bar`, `rail` or
     `split`, and check-config and the inventory report any other value.
   - The schema's `recipe` and `layoutType` descriptions name their lists; `direction.mjs`'s header
     says `record` stores each non-generic font as a hash and lists the refusal among its exit 2
     causes; the header comment of `lib/direction-lists.mjs` names the schema enums its two new
     lists are held equal to.
   - `CHANGELOG.md`, in place under `## Unreleased`: the `direction.mjs` line says each non-generic
     font is stored as a short hash of its lowercased name, and that `check` and `record` refuse a
     recipe or layout type outside the catalogue (exit 2); the `project.direction` line says the
     recipe is one of the six catalogue names and the layout type one of the four.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/direction.test.mjs test/config-schema.test.mjs test/project.test.mjs)`
passes, with `fail 0` and `skipped 0`.

- [x] **Step 5.1: Build it test first** Note: behaviour 7 expectation changes made in the red step, before the implementation (step order only; the spec review judged the outcome unchanged)

Follow `keel:tdd` for behaviours 1 to 6: a case per example, each watched failing for the reason its
behaviour names, then the minimal implementation, then behaviours 7 and 8.
Run: `(cd lib/mockup-engine/scripts && node --test test/direction.test.mjs test/config-schema.test.mjs test/project.test.mjs)`
Expected before the implementation: FAIL. Behaviour 1 because neither list is exported and the
schema has no `enum`; behaviour 2 because check-config exits 0 on recipe `acme`; behaviour 3
because `record` exits 0 and writes the line; behaviour 4 because `fonts` holds the names
(`Acme Sans` in the line, `Fraunces` and `FRAUNCES` apart); behaviour 5 because a hashed history
line does not match a candidate whose `fonts` are names. Behaviour 6 passes on arrival: prove it
with the one-run removal its example names. Expected after: PASS. Quote the failing output in your
report.

Run: `tests/validate-citations.sh` and `tests/validate-skills.sh`. Run no lint (no shell file
changes) and no `tests/run-tests.sh`: the coordinator runs the suite at its checkpoints.
Expected: PASS, or reds this task did not cause, matched against the start record.

- [x] **Step 5.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/lib/direction-lists.mjs \
        lib/mockup-engine/mockup-config.schema.json \
        lib/mockup-engine/scripts/direction.mjs \
        lib/mockup-engine/scripts/test/direction.test.mjs \
        lib/mockup-engine/scripts/test/config-schema.test.mjs \
        lib/mockup-engine/scripts/test/project.test.mjs \
        skills/mockup/references/directions.md \
        skills/mockup/references/mockup-config.md \
        docs/decisions/ADR-0023-past-directions-are-kept-per-machine-without-names.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): the direction history holds no font name, and recipe and layoutType are catalogue values"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

### Task 6: Sign-off freezes the direction

**Story:** S-10 (kind `fix`; review item 7). Bernard chose on 2026-12-24: "Freeze the direction".
**Files:**
- Modify: `lib/mockup-engine/scripts/lib/signoff.mjs`, `skills/mockup/references/signoff.md`,
  `skills/mockup/references/mockup-config.md` and `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/signoff-lib.test.mjs`

**Docs searched:** "design part", "designConfig", "tier 1 answers", "new round", "frozen". Hits not
listed: `skills/mockup/SKILL.md` Step 5 and its mistakes table (a later change is a new round, still
true); `skills/convert-mockup/references/production-bar.md`, `api-integration.md` and
`step-detail.md` (contract rounds and the brief, unchanged);
`skills/convert-mockup/references/large-ports.md` (the frozen copy, unchanged).

**Interfaces:**
- Consumes: `designConfig(config)`, `designConfigDiff(before, after)` and `signoffStatus(dir,
  config)` in `lib/signoff.mjs`, whose `MANIFEST_VERSION` is 3 and whose `manifest` leaves the
  mockup's top-level `previews/` out under version 3 (task 2)
- Produces: `designConfig` output that holds `project.direction` when the config has one

**Depends on:** task 2

**Behaviours:**

1. `designConfig` keeps `project.direction` whole, beside the tier 1 answers. Example: with `D` a
   complete direction (brand `open`, recipe `ledger`, declined `["workbench"]`, colours primary
   `#750F27`, type display `Fraunces`, layoutType `top-bar`, five construction sentences,
   keyScreens `["a"]`), `designConfig` of `signoff-lib.test.mjs`'s `CONFIG` with `project`
   `{ contract: { source: 'drafted' }, direction: D }` deep-equals
   `{ name: 'x', timezoneId: 'Europe/Paris', screens: [{ name: 'a', page: 'pages/a.html' }], project: { direction: D } }`.
   The contract is tier 2 and stays out, as now.
2. An edit to the direction after sign-off unsigns the mockup. Example: a round recorded with that
   config's `designConfig`, then the config's `project.direction.construction.tables` changed to
   `Spacious two-line rows.`: `signoffStatus` on the changed config has `signed` `false`, and its
   problems include
   `mockup changed since sign-off round 1: mockup.config.json project.direction (sign the change off as round 2)`.
3. A config with no direction gives the same design part as before. Example:
   `designConfig(CONFIG)` deep-equals
   `{ name: 'x', timezoneId: 'Europe/Paris', screens: [{ name: 'a', page: 'pages/a.html' }] }`,
   and `signoff.test.mjs`'s 'an answered starter with a drafted contract signs off, and the gate
   then passes' passes unchanged.
4. A round recorded on this branch before the change, for a config with a direction, now reports
   `project.direction` changed: accepted, because the direction is unreleased (under
   `## Unreleased`, after v0.32.0). The report says so; no code tolerates the old record.
5. The documents state it. No test; the reviewer reads the diff:
   - `lib/signoff.mjs`: the comment on `designConfig` says it keeps the tier 1 answers and, when
     present, `project.direction`, which has no tier and is design; the comment on `DESIGN_KEYS`
     agrees.
   - `skills/mockup/references/signoff.md`, "After sign-off": the config is frozen by its design
     part, which names `project.direction` after the tier 1 answers.
   - `skills/mockup/references/mockup-config.md`, the `project.direction` paragraph: sign-off
     freezes it, so a change after sign-off is a new round ([signoff.md](../../skills/mockup/references/signoff.md)).
   - `CHANGELOG.md`, one new line under `## Unreleased`: sign-off freezes `project.direction` with
     the config's design part, so a change to it after sign-off shows as
     `mockup.config.json project.direction` and needs a new round; a config with no direction is
     frozen as before.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/signoff-lib.test.mjs test/signoff.test.mjs test/signoff-cli.test.mjs)`
passes, with `fail 0` and `skipped 0`.

- [x] **Step 6.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 3: a case per example, each watched failing for the reason its
behaviour names, then the minimal implementation, then behaviour 5's documents.
Run: `(cd lib/mockup-engine/scripts && node --test test/signoff-lib.test.mjs test/signoff.test.mjs test/signoff-cli.test.mjs)`
Expected before the implementation: FAIL. Behaviour 1 because `designConfig` leaves the direction
out (no `project` key at all); behaviour 2 because the mockup stays signed. Behaviour 3 passes
before and after: it pins that nothing else moved. Expected after: PASS. Quote the failing output
in your report.

Run: `tests/validate-citations.sh` and `tests/validate-skills.sh`. Run no lint (no shell file
changes) and no `tests/run-tests.sh`: the coordinator runs the suite at its checkpoints.
Expected: PASS, or reds this task did not cause, matched against the start record.

- [x] **Step 6.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: pass at tree 4c4c0ec (now commit d06af72): all 38 test files, engine 649 of 649, none skipped; lint exit 0

```bash
git add lib/mockup-engine/scripts/lib/signoff.mjs \
        lib/mockup-engine/scripts/test/signoff-lib.test.mjs \
        skills/mockup/references/signoff.md \
        skills/mockup/references/mockup-config.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): sign-off freezes project.direction"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.
