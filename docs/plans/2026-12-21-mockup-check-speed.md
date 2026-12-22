# Mockup check speed (E-01) Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** a builder runs every pre-client mockup check with one command, in at most 25% of
today's time, and every planted defect is still caught.
**Stories:** S-01, S-02, S-03, S-04, S-05, S-06 (`docs/stories/mockup-design-and-speed.md`, epic E-01)
**ADRs:** none
**Architecture:**
- First, a shared pass module and a benchmark measure the unchanged checks. That measurement is
  the "before". The run stops after task 2 if the checks this plan leaves alone already take too
  much of the time for 25% to be reachable.
- Then three speed changes:
  - spill-check loads each screen and state once and resizes through its widths;
  - quality-check and check-behaviours run on a worker pool, with output kept in serial order;
  - quality-check measures 320px overflow on the page it already loaded.
- One command, `check-mockup.mjs`, runs the whole pass.
- The last task compares after with before on the same machine and writes no code.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Suite start:** red at 5f24aeb tests/no-internal-leaks.sh
**Commits that ask:** none
**Delivery:** hand-off
**Concurrent batches:** none. Tasks 2, 3, 4 and 6 all change `lib/args.mjs`, every task depends on
an earlier one's module or fixture, and every task adds to `CHANGELOG.md`, so `keel plan batches`
puts each task alone.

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
- Each task adds its own line under `## Unreleased` in `CHANGELOG.md`.
- `<scratch>` means a folder outside the repository, such as one from `mktemp -d`.

---

### Task 1: A pass module lists the pre-client checks and runs them in order

**Story:** S-01 (also consumed by S-05)
**Files:**
- Create: `lib/mockup-engine/scripts/lib/check-pass.mjs`
- Create: `lib/mockup-engine/scripts/test/check-pass.test.mjs`
- Modify: `CHANGELOG.md`

**Docs searched:** "pre-client", "check pass". Hits not listed: `skills/mockup/SKILL.md` and
`skills/mockup/references/step-detail.md` (task 6 changes them, when the command exists).

**Interfaces:**
- Produces, in `lib/check-pass.mjs`:
  ```js
  // The pre-client pass, in the order of item 3 of "Step 4" in skills/mockup/references/step-detail.md.
  // names: 'check-config', 'inventory', 'quality-check', 'spill-check',
  //        'spill-check --text 1.25', 'spill-check --locale pseudo', 'check-behaviours', 'visual-diff'
  // report: the absolute path of the file the step writes its findings to, or null.
  export function passSteps({ mockup, clock, seed, tz, baseline, writeBaseline }) // -> [{ name, cmd: [string, ...], report }]
  export async function runPass(steps, { logDir }) // -> [{ name, code, ms, log }], in steps order
  ```

**Depends on:** none

**Behaviours:**

1. `passSteps` returns the eight steps in the order above. Each `cmd` starts with
   `process.execPath` and the script's absolute path.
   - Example: `{ mockup: '/m', clock: '2026-01-15T09:00:00Z', seed: '7', tz: 'UTC', baseline: '/b' }`
     gives these steps:
     - `check-behaviours` gets `--mockup /m --clock 2026-01-15T09:00:00Z --seed 7 --tz UTC`.
     - `visual-diff` gets `--mockup /m --baseline /b --out /m/.mockup-engine/check-mockup/visual-diff`
       and the same three pins.
   - Reports:
     - `quality-check`: `/m/.mockup-engine/quality/mockup/report.md`.
     - The three spill steps: `/m/.mockup-engine/spill.json`, `spill-text-1.25.json` and
       `spill-locale-pseudo.json`.
     - `visual-diff`: `/m/.mockup-engine/check-mockup/visual-diff/report.md`.
     - The other steps: `null`.
2. Pins are optional, because a mockup's config can carry them. Example: `{ mockup: '/m' }` gives
   `check-behaviours` exactly `--mockup /m`.
3. With `writeBaseline: '/w'` in place of `baseline`, the last step is `visual-diff` with
   `--mockup /m --write-baseline /w`, no `--out` (visual-diff refuses it there), and report `/w`.
   With neither, there are seven steps and no `visual-diff`.
4. With both `baseline` and `writeBaseline`, `passSteps` throws with the message
   `--baseline and --write-baseline in one run: a baseline written in a run would be compared against itself; give --write-baseline on the first round and --baseline after`.
5. `runPass` runs steps one after another, and keeps going after a failure. It writes each step's
   stdout and stderr to `<logDir>/<n>-<name, spaces as dashes>.log`, with n counting from 1.
   - Example: two steps.
     - `ok`: `[process.execPath, '-e', '']`.
     - `bad`: `[process.execPath, '-e', 'console.log("x"); process.exit(1)']`.
   - They give `[{ name: 'ok', code: 0, ... }, { name: 'bad', code: 1, ... }]`, with each `ms` a
     number of 0 or more. `2-bad.log` contains `x`.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/check-pass.test.mjs)` passes.

- [x] **Step 1.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 5. Write each test from its example, run it, and watch it
fail, then implement.
Run: `(cd lib/mockup-engine/scripts && node --test test/check-pass.test.mjs)`
Expected before the implementation: FAIL, `Cannot find module` for `lib/check-pass.mjs`.
Expected after: PASS. Quote the failing output in your report.
Run no `tests/run-tests.sh`: the coordinator runs the suite at checkpoints and hands you the last
one's record as your start record. No shell file changes, so there is no lint run; say so.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/lib/check-pass.mjs lib/mockup-engine/scripts/test/check-pass.test.mjs CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(mockup-engine): a module that lists and runs the pre-client checks"`. Paste
the `git status --porcelain` output into your report. If it lists anything this task did not
touch, say so and leave it unstaged.

### Task 2: A benchmark times the pass and counts the planted defects it catches

**Story:** S-01
**Files:**
- Create: `lib/mockup-engine/scripts/test/bench-checks.mjs` (under `test/`, because
  `toolchain.mjs` copies `scripts/` into projects without `scripts/test`, and the name does not
  match `test/*.test.mjs`)
- Create: `lib/mockup-engine/scripts/test/bench-checks.test.mjs`
- Create: `lib/mockup-engine/scripts/test/fixtures/bench/`: a copy of
  `lib/mockup-engine/templates/mockup-starter`, plus `docs/behaviours.json`. It is a copy because
  E-02 will change the starter.
- Create: `lib/mockup-engine/scripts/test/fixtures/bench-plants/<plant>/` for the six plants below
- Modify: `lib/mockup-engine/scripts/lib/args.mjs` (a `bench-checks` entry in `SPECS`)
- Modify: `CHANGELOG.md`

**Docs searched:** "bench", "benchmark", "check pass". No hit in `skills/`, `docs/*.md`,
`README.md` or `lib/mockup-engine/*.md`: the benchmark is a maintainer tool, so no live document
changes.

**Interfaces:**
- Consumes: `passSteps` and `runPass` from `lib/check-pass.mjs` (task 1), with the signatures
  given there.
- Produces, in `test/bench-checks.mjs`:
  - `export const PLANTS`: plant name to the step name meant to catch it.
  - `export function applyPlant(dir, name)`.
  - Its `main` runs only behind the `import.meta.url === pathToFileURL(process.argv[1]).href`
    guard that ends `check-behaviours.mjs`, so a test can import it.

**Depends on:** task 1

**Behaviours:**

1. The fixture is the starter template copied as of this task, plus a `docs/behaviours.json` with
   two behaviours that pass on it. Its form is in the header of `check-behaviours.mjs`.
   - Every one of the eight steps exits 0 on a clean copy, with the pins `--clock
     2026-01-15T09:00:00Z --seed 7 --tz UTC` and a baseline written from that copy.
   - Where a check fails on the copy, change the copy, never the template, until it passes. Name
     each change in the report.
2. A plant is a folder of whole files that replace the same paths in a copy of the fixture.
   `applyPlant(dir, 'axe')` changes exactly the files under `bench-plants/axe/` and nothing else.
3. A plant is caught when its step exits 1 and the step's output names the planted failure. Each
   plant's planted change and the evidence that counts:
   - `spill` (`spill-check`):
     - Planted: the invoices table's Number cell is a box with `max-width: 12rem`, and one
       invoice number is `INV-` followed by 56 digits. Two files: `data/fixtures.js` and
       `pages/invoices.html`. The box is needed because the starter's table scrolls inside a
       labelled region, which spill-check allows by design, so a long number in a bare cell
       is not a spill. (Agreed by the user on 2026-12-21, after task 2 found it.)
     - Evidence: `spill.json` has a row whose text contains `INV-`.
   - `axe` (`quality-check`):
     - Planted: a `<button>` with no text and no label on the invoices page. Not an image: a
       missing image fails as `console` and would hide a broken axe.
     - Evidence: `report.json` under `.mockup-engine/quality/mockup/` has an invoices case with a
       failure whose `check` is `axe`.
   - `overflow-320` (`quality-check`):
     - Planted: an element with `min-width: 340px`, placed directly in the access page's
       `.app-layout__main` and not inside a `.card`. It overflows at 320px and not at the 390px
       mobile width.
     - Evidence: the access default state's `narrow-320` case has a failure whose `check` is
       `overflow`, and its mobile case has none.
   - `console` (`quality-check`):
     - Planted: a script on the invoices page that runs `console.error('bench plant')` on load.
     - Evidence: a `console` failure whose detail contains `bench plant`.
   - `behaviour` (`check-behaviours`):
     - Planted: `docs/behaviours.json` with a third behaviour, id `bench-plant`, that expects the
       text `bench plant absent`.
     - Evidence: stdout has a line starting `bench-plant: fail`.
   - `pixel` (`visual-diff`, run with `--out` inside the copy, against the clean copy's baseline):
     - Planted: `assets/tokens.css` with one colour token changed.
     - Evidence: that `report.json` has a case whose `status` is `fail`.
4. `node lib/mockup-engine/scripts/test/bench-checks.mjs [--runs N] [--out <file>]`:
   - Setup, untimed:
     - It copies the fixture to a new temp folder.
     - It writes a baseline there with the pins from behaviour 1.
   - Timing: it times `runPass(passSteps(...))` with those pins and that baseline N times
     (default 1). It records the median as `passMs` and each step's median `ms`.
   - Plants: for each one, it runs only the step `PLANTS` names, on a fresh planted copy.
   - Output file, at `--out` (default `./bench-checks.json`):
     - It holds `{ commit, node, runs, passMs, steps: [{ name, code, ms }], plants: [{ name, check, caught, evidence }] }`.
     - `commit` is `git rev-parse --short HEAD` in the engine's folder, or `unknown`.
     - `evidence` is the text found, or `null`.
   - Printed output: one line per step and per plant, then `bench: pass <seconds>s, <k> of 6 plants caught`.
   - Exit: 0 when every step exits 0 and all six plants are caught, and 1 otherwise.
   - A test checks the exit 1 path: it passes a `PLANTS` entry whose evidence cannot be found
     and expects `caught: false`.
5. `--before <file> --after <file>` compares two result files.
   - It prints two lines:
     - `time: after is <p>% of before (target 25%)`.
     - `plants: <k> of <m> caught before are still caught`.
   - Exit: 0 when p is 25 or less and k equals m, and 1 otherwise.
   - Examples: before `passMs` 400000 and after 96000 prints `24%` and exits 0. After 120000
     prints `30%` and exits 1.
   - Bad combinations:
     - `--runs` or `--out` given with `--before` exits 2 with
       `--before and --after compare two results; --runs and --out apply to a run`.
     - Only one of `--before` and `--after` exits 2 with `--before and --after go together`.
6. A bad `--runs` (0, `x`) exits 2 with `--runs must be an integer >= 1, got <value>`, in the form
   visual-diff uses for `--workers`.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/bench-checks.test.mjs)` passes,
and `node lib/mockup-engine/scripts/test/bench-checks.mjs --out <scratch>/bench-before.json`
prints `6 of 6 plants caught` and exits 0.

- [x] **Step 2.1: Build it test first, then measure, then the stop check** Note: before: passMs 212129 at c6dd92f, 6 of 6 caught; stop check untouched 15%, under 20%; spill plant two files, agreed by the user

Follow `keel:tdd` for behaviours 2, 4 (the exit 1 path), 5 and 6. Write each test from its
example, run it, and watch it fail, then implement. Then build the fixture and plants
(behaviours 1 and 3).
Run: `(cd lib/mockup-engine/scripts && node --test test/bench-checks.test.mjs)`
Expected before the implementation: FAIL, `Cannot find module` for `test/bench-checks.mjs`.
Expected after: PASS. Quote the failing output in your report.
Run: `node lib/mockup-engine/scripts/test/bench-checks.mjs --out <scratch>/bench-before.json`
Expected: every step `ok`, `6 of 6 plants caught`, exit 0. Paste the JSON into your report.
Then the stop check. The steps tasks 3 to 5 leave alone are `check-config`, `inventory` and
`visual-diff`. Their share of the pass bounds what those tasks can save:
Run: `node -e 'const r=require(process.argv[1]);const u=r.steps.filter(s=>["check-config","inventory","visual-diff"].includes(s.name)).reduce((a,s)=>a+s.ms,0);console.log("untouched:",Math.round(100*u/r.passMs)+"%")' <scratch>/bench-before.json`
If it prints more than 20%, report the number with the JSON and stop. The coordinator puts it to
the user before task 3, because 25% then needs work this plan does not contain. For example, the
checks could run side by side.
Run no `tests/run-tests.sh`. The coordinator runs it at checkpoints. No shell file changes, so
there is no lint run; say so.

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/test/bench-checks.mjs lib/mockup-engine/scripts/test/bench-checks.test.mjs \
        lib/mockup-engine/scripts/test/fixtures/bench lib/mockup-engine/scripts/test/fixtures/bench-plants \
        lib/mockup-engine/scripts/lib/args.mjs CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "test(mockup-engine): time the full check pass and count planted defects caught"`.
Task 7 finds this commit by that message. Paste the `git status --porcelain` output into your
report.

### Task 3: Spill-check loads each screen and state once and resizes through the widths

**Story:** S-02
**Files:**
- Modify: `lib/mockup-engine/scripts/spill-check.mjs` (the job list and `worker` in `main`, and the
  header comment)
- Modify: `lib/mockup-engine/scripts/lib/args.mjs` (`'reload-each-width': B` in the `spill-check`
  entry, and its usage string)
- Modify: `lib/mockup-engine/scripts/test/spill.test.mjs`
- Modify: `skills/mockup/references/step-detail.md`: one line after the spill commands in item 3
  of "Step 4", naming `--reload-each-width` for a screen whose layout is set by script at load
- Modify: `CHANGELOG.md`

**Docs searched:** "spill-check", "each width", "load per width", "13 widths". Hits not listed:
- `skills/convert-mockup/references/step-detail.md`: its spill commands keep working unchanged.
- The `TableSkeleton.js` comment in the starter: it names the check, not how it loads.

**Interfaces:**
- Consumes: `settle`, `runSteps`, `mockupUrl` and `slugFor` from `lib/screens.mjs`, unchanged;
  `applyPlant` from `test/bench-checks.mjs` (task 2), in the test only.

**Depends on:** task 2

**Behaviours:**

1. By default there is one job per screen and state.
   - The job opens one page at the first width, loads it, settles it and runs its steps once.
   - Then, for each width in the order given, it calls `page.setViewportSize({ width, height: 900 })`,
     waits two animation frames, and scans.
   - Rows keep today's shape and slug, `slugFor(s, state, String(width))`.
   - Two frames are used, not `settle`, because `settle`'s 400ms quiet would cost about 5s per
     screen and state. Behaviour 3 guards the shortcut.
2. A new line after the summary names the loads, and the summary line is unchanged, so
   `test/spill-text.test.mjs`'s `/^1 cases, 0 spills, 0 distinct$/m` still matches. Example:
   `test/fixtures/spill` with `--widths 390,600,1024` prints `<screen-states> page loads`. With
   `--reload-each-width` (today's fresh context and load per width), it prints
   `<screen-states x 3> page loads`.
3. The default run and the `--reload-each-width` run write the same set of rows, compared on
   `slug, width, el, kind, text, over` after sorting. File order is completion order and is not
   compared. Two examples:
   - `test/fixtures/spill` with `--widths 390,600,1024`.
   - A copy of `test/fixtures/bench` with the `spill` plant applied (`applyPlant`), with
     `--widths 320,768,1440`.
4. A failure inside a job records rows and the run goes on.
   - When the load, settle or steps fail, there is one `LOAD` row per width, as today. Example: a
     screen whose step clicks a control named `Absent`, with `--widths 390,600`, gives two `LOAD`
     rows.
   - When a resize or scan throws, there is one `LOAD` row for that width, holding the error's
     first line, and the job moves on to the next width.
5. `--text 1.25` and `--locale pseudo` behave as before. `test/spill-text.test.mjs` and
   `test/spill-args.test.mjs` pass unchanged.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/spill.test.mjs test/spill-text.test.mjs test/spill-args.test.mjs)`
passes.

- [x] **Step 3.1: Build it test first** Note: behaviour 4 tests passed on arrival; implementer watched them fail by mutation after implementing; spill-check on the bench fixture 44.9s to 6.8s

Follow `keel:tdd` for behaviours 2, 3 and 4. Write each test from its example, run it, and watch it
fail, then implement behaviour 1.
Run: `(cd lib/mockup-engine/scripts && node --test test/spill.test.mjs test/spill-text.test.mjs test/spill-args.test.mjs)`
Expected before the implementation: FAIL. The `page loads` line is absent, and
`--reload-each-width` is refused as an unknown flag. Expected after: PASS. Quote the failing
output in your report.
Run no `tests/run-tests.sh`. The coordinator runs it at checkpoints. No shell file changes, so
there is no lint run; say so.

- [x] **Step 3.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: red at tree c6ce429 tests/no-internal-leaks.sh

```bash
git add lib/mockup-engine/scripts/spill-check.mjs lib/mockup-engine/scripts/lib/args.mjs \
        lib/mockup-engine/scripts/test/spill.test.mjs skills/mockup/references/step-detail.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "perf(mockup-engine): spill-check loads each screen and state once"`. Paste the
`git status --porcelain` output into your report.

### Task 4: Quality-check and check-behaviours run their cases on a worker pool

**Story:** S-03
**Files:**
- Create: `lib/mockup-engine/scripts/lib/pool.mjs`
- Create: `lib/mockup-engine/scripts/test/pool.test.mjs`
- Modify: `lib/mockup-engine/scripts/quality-check.mjs`: the screen and state loop, and the flag
  list in the header comment
- Modify: `lib/mockup-engine/scripts/check-behaviours.mjs`: the `for (const b of list)` loop in
  `main`, and the flag list in the header comment
- Modify: `lib/mockup-engine/scripts/lib/args.mjs`: `workers: V` in the `quality-check` and
  `check-behaviours` entries, and their usage strings
- Modify: `lib/mockup-engine/scripts/test/quality.test.mjs`
- Modify: `lib/mockup-engine/scripts/test/check-behaviours.test.mjs`
- Modify: `skills/convert-mockup/references/large-ports.md`: the paragraph that gives
  `SEQUENTIAL=1` as the remedy for load. Add that each check also takes `--workers 1`.
- Modify: `lib/mockup-engine/scripts/gate-sharded.sh`: the comment giving the same `SEQUENTIAL=1`
  advice. Same addition.
- Modify: `CHANGELOG.md`

**Docs searched:** "--workers", "quality-check", "check-behaviours", "serial", "SEQUENTIAL", "one
after another", "load average". Hits not listed:
- `skills/mockup/references/step-detail.md`: its commands stay valid, and its `gate-sharded.sh`
  paragraph stays true.
- `skills/convert-mockup/references/frontend-defaults.md`: it describes the quality rules, which
  do not change.

**Interfaces:**
- Produces, in `lib/pool.mjs`:
  ```js
  // Runs fn over items with at most `workers` calls in flight; resolves to the results in items' order.
  export async function inOrder(items, workers, fn) // fn(item, index) -> Promise<result>
  ```

**Depends on:** task 2

**Behaviours:**

1. `inOrder([30, 10, 20], 2, async (ms) => { await sleep(ms); return ms; })` resolves to
   `[30, 10, 20]`.
2. With 5 items and `workers` 2, at most two `fn` calls are in flight at once. Example: a counter
   raised on entry and lowered on exit peaks at 2.
3. If one `fn` call rejects, `inOrder` rejects with that error, and no new item starts after it.
4. In quality-check, the unit of work is one screen and state, with its viewport cases run in
   order inside it.
   - Each unit's console lines are buffered. They print as soon as every earlier unit has
     printed, so output streams in serial order.
   - `--workers N` (default 4) sets the pool size.
   - Example: `test/fixtures/quality-sheet` (three screen-states), run with `--workers 1` and with
     `--workers 3`, gives the same two things:
     - identical stdout;
     - identical `[slug, pass, failures.map((f) => f.check + ': ' + f.detail)]` per case in
       `report.json`, the comparison `test/quality.test.mjs` already makes.
     - Each case's `url` carries the server's random port and is not compared.
5. A planted failure still names its case. The existing failing-case tests in
   `test/quality.test.mjs` pass unchanged, and the run exits 1.
6. `quality-check --app` runs one unit at a time, because an app's backend can hold state.
   `--workers` given with `--app` exits 2 with `--workers applies to mockup runs, not --app`, the
   form visual-diff uses.
7. In check-behaviours, `--workers N` (default 4) runs entries on the pool, and the `${id}: ${r}`
   lines print in list order. Example: the fixture and behaviours file of the passing run in
   `test/check-behaviours.test.mjs`, with `--workers 1` and `--workers 4`, gives identical stdout.
   A failing entry still exits 1.
8. `--workers 0` or `--workers x` on either script exits 2 with
   `--workers must be an integer >= 1, got <value>`, visual-diff's message.
9. `--shard K/N` still works: the existing shard tests pass unchanged, and each shard's cases run
   on its own pool.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/pool.test.mjs test/quality.test.mjs test/check-behaviours.test.mjs test/check-behaviours-keys.test.mjs test/quality-merge.test.mjs)`
passes.

- [x] **Step 4.1: Build it test first** Note: cases the old code already passed were watched failing by mutation after implementing; quality-check on the bench fixture 69.7s to 21.6s

Follow `keel:tdd` for behaviours 1 to 4 and 6 to 8. Write each test from its example, run it, and
watch it fail, then implement.
Run: `(cd lib/mockup-engine/scripts && node --test test/pool.test.mjs test/quality.test.mjs test/check-behaviours.test.mjs test/check-behaviours-keys.test.mjs test/quality-merge.test.mjs)`
Expected before the implementation: FAIL. `lib/pool.mjs` is not found, and `--workers` is refused
as an unknown flag. Expected after: PASS. Quote the failing output in your report.
`gate-sharded.sh` is zsh, outside the lint list. Run `zsh -n lib/mockup-engine/scripts/gate-sharded.sh`
and expect no output. Run no `tests/run-tests.sh`; the coordinator runs it at checkpoints.

- [x] **Step 4.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/lib/pool.mjs lib/mockup-engine/scripts/test/pool.test.mjs \
        lib/mockup-engine/scripts/quality-check.mjs lib/mockup-engine/scripts/check-behaviours.mjs \
        lib/mockup-engine/scripts/lib/args.mjs lib/mockup-engine/scripts/test/quality.test.mjs \
        lib/mockup-engine/scripts/test/check-behaviours.test.mjs \
        skills/convert-mockup/references/large-ports.md lib/mockup-engine/scripts/gate-sharded.sh CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "perf(mockup-engine): run quality and behaviour cases concurrently, in serial order"`.
Paste the `git status --porcelain` output into your report.

### Task 5: Quality-check measures 320px overflow on the page it already loaded

**Story:** S-04
**Files:**
- Modify: `lib/mockup-engine/scripts/quality-check.mjs`: the per screen and state unit from task
  4, and the header comment's `overflow` line
- Modify: `lib/mockup-engine/scripts/lib/quality-merge.mjs`: the comments around `NARROW` and the
  shard weights that describe the 320px pass as its own load. Keep its weight unless the comment
  shows it was set for the load.
- Modify: `lib/mockup-engine/scripts/test/quality.test.mjs`
- Create: `lib/mockup-engine/scripts/test/fixtures/quality/narrow/` (behaviour 2)
- Modify: `CHANGELOG.md`

**Docs searched:** "320", "narrow-320", "scrolls horizontally", "at 320px", "page loads". Hits not
listed: none outside `quality-check.mjs` and `lib/quality-merge.mjs`, both listed.

**Interfaces:**
- Consumes: `inOrder` from `lib/pool.mjs` (task 4); `NARROW` from `lib/quality-merge.mjs` and
  `settle` from `lib/screens.mjs`, unchanged.

**Depends on:** task 4

**Behaviours:**

1. The `narrow-320` case no longer opens its own context.
   - After the `mobile` case is inspected, its page is resized to 320 by 640 and settled with
     `settle`. `mobile` is the narrowest configured viewport.
   - `scrollWidth - innerWidth` is then read from the page, and the page is closed.
   - Console errors raised after the resize belong to `narrow-320`.
   - The case keeps its slug, url and failure text, and its place last in its screen and state's
     cases.
   - Measuring after inspection is safe if axe, the target probe and the focus walk leave no
     layout behind. Behaviour 2's `clean` screen checks this.
2. The fixture `test/fixtures/quality/narrow`:
   - Viewports: mobile 390 by 844, and desktop 1440 by 900.
   - Pages have `body { margin: 0 }`.
   - Screens:
     - `wide`: an element with `min-width: 360px`, plus the scripts in behaviour 3.
     - `clean`: no wide element.
     - `stuck`: one step that clicks a button named `Absent`.
   - Example: `wide`'s `narrow-320` case fails with `scrolls horizontally by 40px at 320px`, and
     `clean`'s `narrow-320` case passes.
3. `wide`'s page runs `console.error('loaded once')` on load. It also runs
   `addEventListener('resize', () => { if (innerWidth === 320) console.error('resized to 320'); })`.
   - `loaded once` is listed on the mobile and desktop cases, and not on `narrow-320`. This shows
     the page was not loaded again.
   - `resized to 320` is listed on `narrow-320` only.
4. `stuck`'s mobile case fails with `load`. Its `narrow-320` case fails with `load` and the detail
   `not measured: the mobile page did not load`.
5. The case count is unchanged, so `planQualityShards` and `merge-shards` see the same cases.
   Example: `test/fixtures/quality-sheet` gives the same number of cases before and after.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/quality.test.mjs test/quality-merge.test.mjs test/merge-quality.test.mjs)`
passes.

- [x] **Step 5.1: Build it test first** Note: behaviour 2 and 5 tests passed on arrival (already true of the old code); behaviour 3 and 4 watched failing; quality-check on the bench fixture 22.3s to 17.1s

Follow `keel:tdd` for behaviours 2 to 5. Write each test from its example, run it, and watch it
fail, then implement behaviour 1.
Run: `(cd lib/mockup-engine/scripts && node --test test/quality.test.mjs test/quality-merge.test.mjs test/merge-quality.test.mjs)`
Expected before the implementation: FAIL. Behaviour 3's test fails because `loaded once` is listed
on `narrow-320` too. Expected after: PASS. Quote the failing output in your report.
Run no `tests/run-tests.sh`. The coordinator runs it at checkpoints. No shell file changes, so
there is no lint run; say so.

- [x] **Step 5.2: Hand over** Note: rounds: 1; routing: inherit; loop: light

```bash
git add lib/mockup-engine/scripts/quality-check.mjs lib/mockup-engine/scripts/lib/quality-merge.mjs \
        lib/mockup-engine/scripts/test/quality.test.mjs lib/mockup-engine/scripts/test/fixtures/quality/narrow CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "perf(mockup-engine): measure 320px overflow on the already-loaded mobile page"`.
Paste the `git status --porcelain` output into your report.

### Task 6: One command runs every pre-client check

**Story:** S-05
**Files:**
- Create: `lib/mockup-engine/scripts/check-mockup.mjs`
- Create: `lib/mockup-engine/scripts/test/check-mockup.test.mjs`
- Modify: `lib/mockup-engine/scripts/lib/args.mjs` (a `check-mockup` entry in `SPECS`)
- Modify: `lib/mockup-engine/scripts/package.json` (a `check-mockup` script)
- Modify: `lib/mockup-engine/scripts/test/args.test.mjs` (a `check-mockup` entry in `BASE`, so
  its every-script test covers the new script. Added 2026-12-22: the first attempt turned that
  test red, because this list left the file out.)
- Modify: `skills/mockup/references/step-detail.md` (item 3 of "Step 4", the command block)
- Modify: `skills/mockup/SKILL.md` (the pre-client checks step)
- Modify: `CHANGELOG.md`

**Docs searched:** "pre-client", "each clean before the client", "write-baseline", "check-config",
"gate-sharded". Hits not listed:
- `skills/convert-mockup/references/step-detail.md`: Convert-time commands, which run against
  the app and are not the pre-client pass.
- `skills/mockup/references/mockup-config.md`: it describes config keys, which do not change.

**Interfaces:**
- Consumes: `passSteps` and `runPass` from `lib/check-pass.mjs` (task 1), with the signatures
  given there.
- Produces, in `check-mockup.mjs`, behind the same import guard as task 2:
  `export function summarise(steps, results)` (the printed lines) and `export function exitFor(results)`.

**Depends on:** tasks 1 and 2

**Behaviours:**

1. `node S/check-mockup.mjs --mockup <dir> [--clock <iso>] [--seed <n>] [--tz <zone>] [--baseline <dir> | --write-baseline <dir>]`
   - It runs `passSteps` through `runPass`, with logs in `<mockup>/.mockup-engine/check-mockup/`.
   - It prints `summarise`'s lines: one per step, then `checks: <ok> of <run> ok`.
   - A step's line names its report where `passSteps` gives one, else its log, relative to the
     current folder. Examples:
     - `ok: quality-check: 41.2s, report .mockup-engine/quality/mockup/report.md`
     - `failed: check-behaviours: exit 1, 3.0s, log .mockup-engine/check-mockup/7-check-behaviours.log`
2. `exitFor` decides the exit code, and every step runs whatever an earlier one returned:
   - 0 when every step exits 0.
   - 2 when any step exits 2.
   - 1 otherwise.
   - Examples: codes `[0, 1, 0]` give 1 and `checks: 2 of 3 ok`. Codes `[0, 2, 1]` give 2.
3. Given neither baseline flag, it prints
   `skipped: visual-diff: give --write-baseline <dir> on the first round, --baseline <dir> after`
   and `checks: 7 of 7 ok, 1 skipped`, and exits 0 when the seven pass.
4. Given both baseline flags, it exits 2 before any check runs and before the log folder exists,
   printing the message from `passSteps` (task 1, behaviour 4).
5. Item 3 of "Step 4" in `skills/mockup/references/step-detail.md`, and the pre-client step in
   `skills/mockup/SKILL.md`, change as follows:
   - The one command is named for both rounds: `node S/check-mockup.mjs --mockup <mockup> --write-baseline <dir>`
     for the first round, and `... --baseline <dir>` after.
   - They say the two baseline flags are never given together.
   - step-detail keeps the per-check commands below, as the ones to rerun when fixing one finding.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/check-mockup.test.mjs test/args.test.mjs)` passes,
and a real run on a copy of `test/fixtures/bench` prints `checks: 8 of 8 ok` and exits 0. The run
is `node lib/mockup-engine/scripts/check-mockup.mjs --mockup <copy> --clock 2026-01-15T09:00:00Z --seed 7 --tz UTC --write-baseline <scratch>/base`.

- [x] **Step 6.1: Build it test first** Note: round 1 turned test/args.test.mjs red (not in Files); plan repaired at 3118312, fix pass added the BASE and VALUE_FLAG entries; real run checks: 8 of 8 ok in 68s

Follow `keel:tdd` for behaviours 1 to 4.
- Test `summarise` and `exitFor` with stub results, and behaviour 4 through the command line.
  None of these needs a browser.
- Keep the full eight-step pass out of the test file: the engine suite is the slowest file
  already. The `Done when` run covers it.

Write each test, run it, and watch it fail, then implement.
Run: `(cd lib/mockup-engine/scripts && node --test test/check-mockup.test.mjs test/args.test.mjs)`
Expected before the implementation: FAIL, `check-mockup.mjs` not found. Expected after: PASS.
Quote the failing output in your report. Then make the `Done when` run and quote its summary.
Run no `tests/run-tests.sh`. The coordinator runs it at checkpoints. No shell file changes, so
there is no lint run; say so.

- [x] **Step 6.2: Hand over** Note: rounds: 2; routing: inherit; loop: light; suite: red at tree 5c9eec2 tests/no-internal-leaks.sh

```bash
git add lib/mockup-engine/scripts/check-mockup.mjs lib/mockup-engine/scripts/test/check-mockup.test.mjs \
        lib/mockup-engine/scripts/lib/args.mjs lib/mockup-engine/scripts/package.json \
        lib/mockup-engine/scripts/test/args.test.mjs \
        skills/mockup/references/step-detail.md skills/mockup/SKILL.md CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(mockup-engine): one command runs every pre-client check"`. Paste the
`git status --porcelain` output into your report.

### Task 7: The pass meets its target with nothing missed

**Story:** S-06 (kind `verify`)
**Files:**
- None in the repository. Scratch files only: a git worktree at task 2's commit, and the
  benchmark's JSON.

**Docs searched:** none. This task changes no behaviour.

**Interfaces:**
- Consumes: `test/bench-checks.mjs` with `--runs`, `--out`, `--before` and `--after` (task 2), and
  `visual-diff.mjs` `--write-baseline`, `--baseline` and `--out`, unchanged.

**Depends on:** tasks 3, 4, 5 and 6

**Behaviours:**

1. The before and after are measured on this machine, back to back.
   - The before is the benchmark run from a worktree at task 2's commit, found with
     `git log --format=%h -1 --fixed-strings --grep 'time the full check pass'`.
   - The worktree is given the main tree's `lib/mockup-engine/scripts/node_modules` by symlink.
     Nothing is installed or downloaded.
   - Both runs use `--runs 3`.
2. `--before <before> --after <after>` prints `time: after is <p>% of before (target 25%)`, with p
   at most 25. Example: a before of 400s needs an after of 100s or less. (NFR-01)
3. The same command prints `plants: 6 of 6 caught before are still caught`. (NFR-02)
4. A baseline written from a copy of `test/fixtures/bench` by the worktree's `visual-diff.mjs` is
   compared by the current tree's `visual-diff.mjs --baseline ... --out <scratch>/pix-out`.
   - Every case in `<scratch>/pix-out/report.json` has `mismatchPercent` 0. Exit 0 alone is not
     enough, because baseline mode passes up to 0.2%.
   - Both runs use the pins from task 2. (NFR-03)
5. If behaviour 2, 3 or 4 fails, no code is written in this task. The report gives the numbers
   and the failing behaviour, and stops. The failure becomes a new `fix` story.

**Done when:** `node lib/mockup-engine/scripts/test/bench-checks.mjs --before <scratch>/before.json --after <scratch>/after.json`
exits 0, and behaviour 4's `report.json` shows `mismatchPercent` 0 for every case. There is no
command for the second part: it is read from the file and quoted.

- [-] **Step 7.1: Measure and compare** Deferred: measured and compared; behaviour 2 failed: after 66.5s is 31% of before 211.7s (target 25%), compare exit 1; behaviours 3 and 4 passed (6 of 6 caught, 30 of 30 at 0% mismatch); per behaviour 5 the miss becomes a fix story; numbers in the S-06 entry

```bash
c=$(git log --format=%h -1 --fixed-strings --grep 'time the full check pass')
git worktree add <scratch>/before "$c"
ln -s "$PWD/lib/mockup-engine/scripts/node_modules" <scratch>/before/lib/mockup-engine/scripts/node_modules
node <scratch>/before/lib/mockup-engine/scripts/test/bench-checks.mjs --runs 3 --out <scratch>/before.json
node lib/mockup-engine/scripts/test/bench-checks.mjs --runs 3 --out <scratch>/after.json
node lib/mockup-engine/scripts/test/bench-checks.mjs --before <scratch>/before.json --after <scratch>/after.json
```

Expected: the compare exits 0.

Then behaviour 4:
1. Copy `lib/mockup-engine/scripts/test/fixtures/bench` to `<scratch>/pix`.
2. Run the worktree's `visual-diff.mjs --mockup <scratch>/pix --write-baseline <scratch>/pix-base`.
3. Run the current tree's `visual-diff.mjs --mockup <scratch>/pix --baseline <scratch>/pix-base --out <scratch>/pix-out`.
4. Both runs take `--clock 2026-01-15T09:00:00Z --seed 7 --tz UTC`.
5. Read every case's `mismatchPercent` in `<scratch>/pix-out/report.json`.

Expected: all 0. This is a verify task, so quote each run's output whether it passes or fails.
Then remove the symlink, then the worktree:
`rm <scratch>/before/lib/mockup-engine/scripts/node_modules` (the link only, no trailing slash),
then `git worktree remove <scratch>/before`. The link has to go first: `.gitignore`'s
`node_modules/` matches only a directory, so git lists the symlink as untracked and refuses to
remove the worktree.

- [x] **Step 7.2: Hand over** Note: rounds: 1; routing: inherit; git status empty, nothing staged or committed; suite: red at tree 5c9eec2 tests/no-internal-leaks.sh (task 6 checkpoint; task 7 changed no file)

```bash
git status --porcelain
```

Nothing is staged and nothing is committed. Paste the output, which should be empty for this
task, along with `before.json`, `after.json`, the compare lines and the mismatch figures. The
coordinator records the numbers in the stories' S-06 entry.

## Follow-ups found during the run

- `tests/no-internal-leaks.sh` is red from before this plan (suite start, 5f24aeb): 5 client names
  in `docs/ideas/mockup-design-and-speed.md` and `docs/prd/mockup-design-and-speed.md`, from
  e2031ee. Not this plan's work. `ship` needs it green; the user decides the rewording.
- `hooks/done-guard` stops an implementer that edited code until a `tests/` command has run, while
  this plan's checkpoints keep the suite out of tasks. Each implementer ran
  `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/test-mockup-engine.sh` once (about 4 minutes) to satisfy it.
- Task 4: `merge-shards.mjs behaviours` takes no `--workers`, so `--workers 1` cannot go through
  `gate-sharded.sh`'s `BEH_ARGS`. The fix is `workers: V` in its `lib/args.mjs` entry.
- Task 4: at the default `BEH_SHARDS=4`, the gate's behaviours phase runs 4 shards of 4 workers,
  16 pages at once instead of 4.
- Task 5: the `stuck` screen in `test/fixtures/quality/narrow` adds about 64s to the engine suite,
  two 30s click timeouts the fixture needs as specified.
- Task 5: `screenWeight` in `lib/quality-merge.mjs` still multiplies the 320px weight (0.25) by the
  step count, though the 320px pass no longer runs the steps again.
- Task 6: `check-mockup.mjs` prints nothing until the whole pass ends (about 70s on the bench
  fixture), because `runPass` returns only at the end. A log left by an earlier run with more
  steps (`8-visual-diff.log`) stays in the log folder.
