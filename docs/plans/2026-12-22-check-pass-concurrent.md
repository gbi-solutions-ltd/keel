# Check pass runs its checks concurrently Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** the full check pass takes at most 25% of its time before E-01 (NFR-01), with every planted
defect still caught and baseline pixels unchanged.
**Stories:** S-18
**ADRs:** none
**Architecture:** no step of the pass reads another's output, so `runPass` runs the steps through
`lib/pool.mjs`'s `inOrder`, at most N at once (default 3), and still returns results in step order.
`check-mockup.mjs` takes `--jobs N`. S-18's first step, measuring, was done while writing this
plan, on 2026-12-22 on a copy of the bench fixture, one run each at load 15 to 37 on 10 cores: the
steps in series took 70.5s, and all 8 as separate processes at once 24.0s, with no check changed.
`inOrder` starts steps in `passSteps` order, so visual-diff starts last; with 3 at once the solo
times give about 28s, 13% of the before. No two steps share an output folder, a port or a browser
profile. The default is 3, not 4, by Bernard's decision of 2026-12-22: 3 at once peaks at about 11
browser pages, 4 at about 17, near the 16 at which captures timed out under load
(`skills/convert-mockup/references/large-ports.md`).
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Suite start:** pass at 303c305
**Commits that ask:** none
**Delivery:** hand-off
**Concurrent batches:** none.
- why: task 2 measures task 1's result, so it depends on task 1.
- why: task 2 has a Files block not in the strict form, since it changes no file in the repository.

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
- `docs/standards.md`: prose wraps at 100 columns; table rows and code blocks stay on one line.
- `docs/standards.md`: shipped prose (skills, references, comments in shipped scripts) states what
  is true now. No past-tense narration of the work; `CHANGELOG.md` holds the history.
- `docs/standards.md`: examples use generic names, never a real client or project.

---

### Task 1: The pass runs up to 3 checks at once and reports them in step order

**Story:** S-18 (kind `fix`)
**Files:**
- Modify: `lib/mockup-engine/scripts/lib/check-pass.mjs`,
  `lib/mockup-engine/scripts/check-mockup.mjs`, `lib/mockup-engine/scripts/lib/args.mjs`,
  `lib/mockup-engine/scripts/lib/pool.mjs`, `skills/mockup/references/step-detail.md` and
  `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/check-pass.test.mjs` and
  `lib/mockup-engine/scripts/test/check-mockup.test.mjs`

**Docs searched:** "check-mockup", "one after another", "runPass", "inOrder", "pool.mjs", "--jobs",
"check-pass". Hits not listed: `skills/mockup/SKILL.md` line 53 (names the command and its baseline
flags, still true); `quality-check.mjs` line 45 and `check-behaviours.mjs` line 18 (their own
`--workers` on `lib/pool.mjs`, unchanged); the `## Unreleased` line for `check-mockup.mjs` in
`CHANGELOG.md` ("each check whatever an earlier one returned", still true).

**Interfaces:**
- Consumes: `inOrder(items, workers, fn)` from `lib/mockup-engine/scripts/lib/pool.mjs`, which
  resolves to fn's results in items' order, unchanged
- Produces: `runPass(steps, { logDir, jobs = 3 })`, the same `[{ name, code, ms, log }]` in steps
  order as today. `ms` is each step's own time, measured from its own start

**Depends on:** none

**Behaviours:**

1. `runPass` runs at most `jobs` steps at once. Example: five steps run with `jobs: 2` never have
   more than 2 running at the same moment, and at some moment have 2. Judge it from marks the steps
   leave, not from wall time, which a loaded machine stretches: each step writes a start mark in a
   shared folder, waits until 2 steps are running (start marks without a done mark) or 3 seconds
   pass, records how many are running, then writes its done mark. Every recorded count is at most
   2, and at least one is 2.
2. `jobs` defaults to 3. Example: the same five steps with no `jobs`, each waiting until 3 are
   running or 3 seconds pass, record counts of at most 3, at least one of them 3.
3. Results and logs stay in step order whatever finishes first. Example: step `a` lasting 600ms
   and step `b` lasting 100ms, with `jobs: 2`, give results named `a` then `b`, with logs
   `1-a.log` and `2-b.log`, each holding its own step's output.
4. `check-mockup.mjs` takes `--jobs N`, an integer of 1 or more, and passes it to `runPass` as
   `jobs` (absent, `runPass`'s default holds). Example: `--jobs 0` and `--jobs x` each exit 2 with
   `check-mockup: --jobs must be an integer >= 1, got 0` (or `got x`) before any check runs, and no
   `.mockup-engine` folder is created. `--jobs 1` on an empty folder runs all 7 steps, each exiting
   2 on the missing config, and prints `checks: 0 of 7 ok, 1 skipped`, as the run with no `--jobs`
   does. The pass-through itself has no CLI test, since steps that exit at once show no overlap:
   the reviewer reads it in the diff. `runPass` itself does not check `jobs`: its callers are this
   command, which checks it, and the bench, which gives none.
5. The documents state it. This behaviour has no test; the reviewer reads the diff:
   - `check-mockup.mjs`'s header comment says the steps run up to 3 at once (`--jobs N`), each
     whatever another returned, and the summary lists them in step order; its usage lines and the
     `'check-mockup'` usage in `lib/args.mjs` show `[--jobs N]`;
   - `lib/check-pass.mjs`'s comment on `runPass` says it runs at most `jobs` steps at once and
     returns them in steps order;
   - `lib/pool.mjs`'s header names `lib/check-pass.mjs` among its users;
   - item 3 of "Step 4" in `step-detail.md` says the command runs the checks up to 3 at once and
     that `--jobs 1` runs them one at a time on a loaded machine (load average well above the
     core count);
   - the header comment of `test/check-pass.test.mjs`, which says `runPass` runs the steps "one
     after another", says it runs at most `jobs` at once;
   - the `## Unreleased` entry in `CHANGELOG.md` for `lib/check-pass.mjs`, which says it runs the
     checks "one after another", says at most 3 at once instead, the rest of it unchanged; and one
     new line under `## Unreleased` names `check-mockup.mjs --jobs N`.

A spawn error stays a rejection, as today: `passSteps` starts every command with
`process.execPath`, so it does not arise in the pass.

`test/args.test.mjs` needs no change: its tables name `check-mockup`'s `--mockup` and
`--baseline`, which stay. It is in `Done when:` because `lib/args.mjs` changes.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/check-pass.test.mjs test/check-mockup.test.mjs test/args.test.mjs)`
passes, with `fail 0` and `skipped 0`.

- [x] **Step 1.1: Build it test first**

Follow `keel:tdd` for behaviours 1 to 4: write a case per example, run them, and watch each fail
for the reason its behaviour names, then write the minimal implementation and watch them pass.
Then make behaviour 5's document changes.
Run: `(cd lib/mockup-engine/scripts && node --test test/check-pass.test.mjs test/check-mockup.test.mjs test/args.test.mjs)`
Expected before the implementation: FAIL. Behaviours 1 and 2 fail because at most 1 step runs at a
time; behaviour 3's case may pass on arrival, since `runPass` keeps step order today (say so if it
does); behaviour 4 fails because `--jobs` is an unknown flag. Expected after: PASS. Quote the
failing output in your report.

Run: `tests/validate-citations.sh` and `tests/validate-skills.sh`. Run no lint: shellcheck covers
no `.mjs` file and this task changes no shell file; say so in the report. Run no
`tests/run-tests.sh`: the plan header names suite checkpoints, so the coordinator runs the suite at
checkpoints and hands you the last one's record as your start record.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; behaviour 3 passed on arrival, its red witnessed by a temporary break of the ordering

```bash
git add lib/mockup-engine/scripts/lib/check-pass.mjs \
        lib/mockup-engine/scripts/test/check-pass.test.mjs \
        lib/mockup-engine/scripts/check-mockup.mjs \
        lib/mockup-engine/scripts/lib/args.mjs \
        lib/mockup-engine/scripts/test/check-mockup.test.mjs \
        lib/mockup-engine/scripts/lib/pool.mjs \
        skills/mockup/references/step-detail.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "perf(mockup-engine): the check pass runs up to 3 checks at once"`. Paste the
`git status --porcelain` output into your report; if it lists anything this task did not touch,
say so and leave it unstaged.

### Task 2: The pass meets its target with nothing missed

**Story:** S-18 (kind `fix`, its measurement)
**Files:**
- None in the repository. Scratch files only: a git worktree at the before commit, and the
  benchmark's JSON.

**Docs searched:** none. This task changes no behaviour.

**Interfaces:**
- Consumes: `lib/mockup-engine/scripts/test/bench-checks.mjs` with `--runs`, `--out`, `--before`
  and `--after`, and `visual-diff.mjs` `--write-baseline`, `--baseline` and `--out`, unchanged.

**Depends on:** task 1

**Behaviours:**

1. The before and after are measured on this machine, back to back.
   - The before is the benchmark run from a worktree at the commit found with
     `git log --format=%h -1 --fixed-strings --grep 'time the full check pass'` (9466251).
   - The worktree is given the main tree's `lib/mockup-engine/scripts/node_modules` by symlink.
     Nothing is installed or downloaded.
   - Both runs use `--runs 3`. Record the load average (`uptime`) before each run.
   - Both runs exit 0, which the bench gives only when every step of every run exits 0 and every
     plant is caught (`bench-checks.mjs`'s header). A step that times out under load would
     otherwise shorten the time measured. A run that exits 1 is a failure of this task: report its
     `step <name>: exit <code>, log <path>` lines and stop.
2. `--before <before> --after <after>` prints `time: after is <p>% of before (target 25%)`, with p
   at most 25. Example: a before of 211.7s needs an after of 52.9s or less. (NFR-01)
3. The same command prints `plants: 6 of 6 caught before are still caught`. (NFR-02)
4. A baseline written from a copy of `test/fixtures/bench` by the worktree's `visual-diff.mjs` is
   compared by the current tree's `visual-diff.mjs --baseline ... --out <scratch>/pix-out`.
   - Every case in `<scratch>/pix-out/report.json` has `mismatchPercent` 0. Exit 0 alone is not
     enough, because baseline mode passes up to 0.2%.
   - Both runs take `--clock 2026-01-15T09:00:00Z --seed 7 --tz UTC`. (NFR-03)
5. If behaviour 2, 3 or 4 fails, no code is written in this task. The report gives the numbers
   and the failing behaviour, and stops.

**Done when:** both bench runs exit 0,
`node lib/mockup-engine/scripts/test/bench-checks.mjs --before <scratch>/before.json --after <scratch>/after.json`
exits 0, and behaviour 4's `report.json` shows `mismatchPercent` 0 for every case. There is no
command for the second part: it is read from the file and quoted.

- [x] **Step 2.1: Measure and compare** Note: run inline by the coordinator: its bench runs exceed the foreground limit

```bash
c=$(git log --format=%h -1 --fixed-strings --grep 'time the full check pass')
git worktree add <scratch>/before "$c"
ln -s "$PWD/lib/mockup-engine/scripts/node_modules" <scratch>/before/lib/mockup-engine/scripts/node_modules
uptime; node <scratch>/before/lib/mockup-engine/scripts/test/bench-checks.mjs --runs 3 --out <scratch>/before.json
uptime; node lib/mockup-engine/scripts/test/bench-checks.mjs --runs 3 --out <scratch>/after.json
node lib/mockup-engine/scripts/test/bench-checks.mjs --before <scratch>/before.json --after <scratch>/after.json
```

Each bench run takes longer than a foreground command may (the before is 3 passes of about 212s,
plus its baseline and 6 plants). Start each with the Bash tool's `run_in_background`, wait for its
exit notification, and only then start the next: never two at once, since each times the machine.
Expected: both bench runs exit 0 and print `bench: pass <s>, 6 of 6 plants caught`, and the
compare exits 0.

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

- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inline; loop: light; suite: pass at tree f426a51

```bash
git status --porcelain
```

Nothing is staged and nothing is committed. Paste the output, which should be empty for this
task, along with `before.json`, `after.json`, both load averages, the compare lines and the
mismatch figures. The coordinator records the numbers in the stories' S-18 entry, and marks
S-06's time scenario closed by S-18 when behaviour 2 passes.
