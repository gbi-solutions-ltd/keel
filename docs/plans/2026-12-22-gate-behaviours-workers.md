# Sharded gate behaviours workers Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** `gate-sharded.sh`'s behaviours phase opens one page per shard by default again, and a
variable sets how many.
**Stories:** S-17
**ADRs:** none
**Architecture:** the gate gains `BEH_WORKERS` (default 1), checked like `DIFF_WORKERS` and passed
as `--workers` to each `check-behaviours.mjs` shard only, never to the behaviours merge, which
refuses the flag. It follows the diff phase's `DIFF_SHARDS` and `DIFF_WORKERS` pair.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Suite start:** red at 3a00fce tests/no-internal-leaks.sh
**Commits that ask:** task 1, `.github/workflows/ci.yml`
**Delivery:** hand-off
**Concurrent batches:** none. The plan has one task.
why: task 1 has a Files block not in the strict form, so its paths are unknown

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
  - Shellcheck covers no `.mjs` file, and no file under `lib/mockup-engine/`: `gate-sharded.sh` is
    zsh and outside the lint list. A task that changes no linted file says so in its report
    instead of claiming a lint run.
- Suite checkpoints run `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/run-tests.sh`. Without it, a missing
  browser makes the engine suite print SKIP and pass (`tests/test-mockup-engine.sh`).
- Never start on `main`. Branch `docs/mockup-design-and-speed` or a branch from it.
- CON-05 and the user's standing rule: no em dash or en dash anywhere, code and comments included.
- `docs/standards.md`: prose wraps at 100 columns; table rows and code blocks stay on one line.
- `docs/standards.md`: shipped prose (skills, references, comments in shipped scripts) states what
  is true now. No past-tense narration of the work; `CHANGELOG.md` holds the history.
- Never `git add -A`, `git add .` or `git commit -a`. Stage named paths only.
- `tests/validate-citations.sh` counts as records `docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`,
  `docs/07-open-decisions.md`, `docs/harness-support.md`, the eval fixtures and the released
  entries of `CHANGELOG.md`. Repair the citations it flags; do not look for shifted citations in
  records.
- Each task adds its own line under `## Unreleased` in `CHANGELOG.md`.

---

### Task 1: The sharded gate's behaviours phase opens one page per shard unless told otherwise

**Story:** S-17 (kind `fix`)
**Files:**
- Modify: `lib/mockup-engine/scripts/gate-sharded.sh` (`BEH_WORKERS`, its check, the shard's
  `--workers`, the header comment)
- Test: `lib/mockup-engine/scripts/test/gate-sharded.test.mjs` (one new test case, and the
  header comment listing what the file covers)
- Modify: `skills/convert-mockup/references/large-ports.md` (the "Gating at scale" bullet)
- Modify: `.github/workflows/ci.yml` (the comment counting the gate's tests, line 115)
- Modify: `CHANGELOG.md`

**Docs searched:** "gate-sharded", "BEH_ARGS", "BEH_SHARDS", "DIFF_WORKERS", "--workers", "7 tests",
"at a time", "default of 4", "DIFF_WORKERS if". Hits not listed:
`skills/mockup/references/step-detail.md` lines 22 and 51 (the gate's OUT guard and that it shards;
neither names workers or a variable); `merge-shards.mjs` line 10, `lib/args.mjs` line 71 and
`test/args.test.mjs` line 137 (the gate passes `BEH_ARGS` to the shards and the merge, still true);
`dom-oracle.mjs` line 31 and `lib/baseline-report.mjs` line 39 (the OUT guard only);
`test/gate-sharded-phases.test.mjs` (the app and quality phases, unchanged);
`tests/test-run-tests.sh` line 111 ("7 tests" is fixture data, not this count).

**Interfaces:**
- Consumes: `check-behaviours.mjs --workers N`, an integer of 1 or more (`lib/args.mjs`, the
  `'check-behaviours'` entry)
- Produces: the gate variable `BEH_WORKERS`, read by `gate-sharded.sh` only

**Depends on:** none

**Behaviours:**

1. With `BEH_WORKERS` unset, each behaviours shard runs `check-behaviours.mjs` with
   `--workers 1`, and the behaviours merge is given no `--workers`. Example: `BEH_SHARDS=2` and no
   `BEH_WORKERS` start two `check-behaviours.mjs` runs whose arguments each contain `--workers 1`,
   and one `merge-shards.mjs behaviours` run whose arguments contain no `--workers`.
2. `BEH_WORKERS` sets the count per shard. Example: `BEH_SHARDS=2 BEH_WORKERS=3` start two
   `check-behaviours.mjs` runs whose arguments each contain `--workers 3`, and a merge whose
   arguments contain no `--workers`.
3. With the behaviours phase on, a `BEH_WORKERS` that is not an integer of 1 or more exits 2
   before anything runs. Example: on the real gate, with `OUT` absent beforehand, `BEH_WORKERS=0`
   (with the default `BEH_SHARDS=4`) exits 2 with
   `gate-sharded.sh: BEH_WORKERS must be an integer >= 1, got '0'` on stderr, and `OUT` still does
   not exist; `BEH_WORKERS=2x` the same with `got '2x'`. With the phase off it is not checked: in
   the stub copy described below, `BEH_SHARDS=0 BEH_WORKERS=0 BASELINE=<a temp folder>` runs the
   diff phase on the stubs and exits 0, and stderr does not contain `BEH_WORKERS`.
4. The documents state the variable. This behaviour has no test; the reviewer reads the diff:
   - `gate-sharded.sh`'s header comment lists `[BEH_WORKERS=1]` in its usage block; says
     `BEH_WORKERS` sets `check-behaviours.mjs`'s `--workers` in each behaviours shard (default 1,
     so `BEH_SHARDS` pages open at once) and goes to no merge; names `BEH_WORKERS` where it says to
     "lower the shard counts or DIFF_WORKERS if timings get flaky"; and names `BEH_WORKERS` with
     `DIFF_SHARDS` and `DIFF_WORKERS` among the counts that must be 1 or more, when `BEH_SHARDS` is
     above 0. The clause "so check-behaviours runs its default of 4 at a time here" is gone; in its
     place the comment says that `BEH_ARGS` also reach the behaviours merge, which refuses
     `--workers`, so the count per shard goes in `BEH_WORKERS`, not in `BEH_ARGS`.
   - `test/gate-sharded.test.mjs`'s header comment lists what the file covers now, the
     `BEH_WORKERS` case included, and names which test launches a browser (the behaviours phase
     test; the new case runs on stubs).
   - `large-ports.md`'s "Gating at scale" bullet names `BEH_WORKERS=1` (the gate's default) beside
     `DIFF_WORKERS=1` and `QUALITY_ARGS='--workers 1'`, says the count per shard goes in
     `BEH_WORKERS` rather than `BEH_ARGS` (whose merge refuses `--workers`), and its sentence on
     when the gate exits 2 covers a worker count that is not an integer of 1 or more, beside a
     shard count that is not a non-negative integer.
   - `.github/workflows/ci.yml` line 115 says `its 8 tests skip`, the number of `test(` cases in
     `test/gate-sharded.test.mjs` and `test/gate-sharded-phases.test.mjs` together after this task.
   - `CHANGELOG.md` has one line under `## Unreleased` naming `BEH_WORKERS` and its default.

Write behaviours 1 to 3 as exactly one new test case in `test/gate-sharded.test.mjs`, with
`{ skip: !hasZsh && 'no zsh' }` as the other cases have, so the gate's tests number 8 and all 8
skip without zsh. Put behaviour 1's assertion first, so the run before the implementation fails on
it.
- **The stub copy.** The gate runs the scripts beside itself (`HERE=${0:A:h}`), so a copy of
  `gate-sharded.sh` in a temp folder, beside stub `check-behaviours.mjs`, `merge-shards.mjs` and
  `visual-diff.mjs` that record their arguments and exit 0, shows what each run was given with no
  browser. `gate()` spawns the real gate's path, so the stub runs need their own spawn.
- **Symlink `lib/`, do not copy it.** The gate imports `lib/baseline-report.mjs` for its OUT guard,
  and that module imports `pixelmatch` and `pngjs`, which a copy in the temp folder cannot find:
  the import fails and the guard is skipped. A symlink to the engine's `lib/` resolves them.
- **Behaviour 3's refusals** run against the real gate, with `OUT` removed first or set to a folder
  of their own: the earlier tests leave `TMP/out` behind, and tests in one file run in order.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/gate-sharded.test.mjs)` passes:
`tests 6`, `pass 6`, `fail 0`, `skipped 0`.

- [x] **Step 1.1: Build it test first** Note: red witnessed at the first assertion (shard args none, not 1); the later assertions seen red by breaking each gate line they cover

Follow `keel:tdd` for behaviours 1 to 3: write the one new test case from their examples, run it,
and watch it fail for the reason the behaviours name, then write the minimal change to
`gate-sharded.sh` and watch it pass. Then make behaviour 4's document changes.
Run: `(cd lib/mockup-engine/scripts && node --test test/gate-sharded.test.mjs)`
Expected before the implementation: FAIL, the new case fails at its first assertion because a
shard's arguments contain no `--workers 1` (behaviour 1). Expected after: PASS, 6 of 6.
Quote the failing output in your report.

Run: `zsh -n lib/mockup-engine/scripts/gate-sharded.sh` (a syntax check, the nearest check to a
lint for a file no profile lint covers), `tests/validate-citations.sh` and
`tests/validate-skills.sh`. Run no lint: no file this task changes is in the lint list; say so in
the report. Run no `tests/run-tests.sh`: the plan header names suite checkpoints, so the
coordinator runs the suite at checkpoints and hands you the last one's record as your start record.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: full; suite: red at tree c0bbf1a tests/no-internal-leaks.sh

```bash
git add lib/mockup-engine/scripts/gate-sharded.sh \
        lib/mockup-engine/scripts/test/gate-sharded.test.mjs \
        skills/convert-mockup/references/large-ports.md \
        .github/workflows/ci.yml \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): the sharded gate opens one behaviours page per shard by default"`.
That commit stages `.github/workflows/ci.yml`, so `hooks/sensitive-guard` asks the person at it.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.

## Follow-ups found while planning

- The plan reviewer found that `gate-sharded.sh` lines 67 to 69 fail open: when the OUT guard's
  `node` import fails, `refusal` comes back empty and the gate goes on to `rm -rf $OUT`. In a copy
  of the gate without the engine's packages, `OUT=<the mockup>` deleted the mockup folder. Outside
  S-17; it needs its own story.
- With `QUALITY_SHARDS=N` the gate's quality phase opens N x 4 pages, since `quality-check.mjs`
  gained a pool of 4. Bernard decided on 2026-12-22 to leave it: the phase is off by default, and
  `QUALITY_ARGS='--workers 1'` lowers it, as the gate's comment says.
- The OUT guard that fails open is fixed by plan `2026-12-22-gate-out-guard-fails-closed`.
