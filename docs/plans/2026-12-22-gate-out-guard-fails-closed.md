# Gate OUT guard fails closed Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** `gate-sharded.sh` stops with exit 2 and deletes nothing when its OUT check cannot run.
**Stories:** none, short path: behaviours approved by Bernard, 2026-12-22
**ADRs:** none
**Architecture:** the gate empties `OUT` with `rm -rf` after a `node` call to
`lib/baseline-report.mjs`'s `outDirRefusal`. Today only a printed refusal stops it, so a `node` that
fails (an import that cannot load) prints nothing and the delete goes ahead. The gate checks that
call's exit status as well.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Suite start:** pass at e324dd8
**Commits that ask:** none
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

- **Delegated mode only: do not run inline, because the spec pass is this plan's only per-task
  review and no plan reviewer ran.**

---

### Task 1: The gate deletes nothing when its OUT check cannot run

**Story:** none (short path)
**Files:**
- Modify: `lib/mockup-engine/scripts/gate-sharded.sh` (the OUT check, and the comment above it)
- Test: `lib/mockup-engine/scripts/test/gate-sharded.test.mjs` (the existing OUT test, and the
  header comment listing what the file covers)
- Modify: `skills/convert-mockup/references/large-ports.md` (the sentence on when the gate exits 2)
- Modify: `CHANGELOG.md`

**Docs searched:** "out-folder guard", "outDirRefusal", "refuses an OUT", "rm -rf". Hits not
listed: `lib/baseline-report.mjs` line 39 and `dom-oracle.mjs` line 31 (they name the gate's OUT
among the guard's users, still true); `skills/mockup/references/step-detail.md` line 22 (the guard
applies to the gate's OUT, still true).

**Interfaces:**
- Consumes: `outDirRefusal(dir, { mockupDir })`, unchanged, from
  `lib/mockup-engine/scripts/lib/baseline-report.mjs`
- Produces: nothing new

**Depends on:** none

**Behaviours:**

1. When the OUT check cannot run, the gate exits 2 before deleting anything. Example: a copy of
   `gate-sharded.sh` in a temp folder beside a copy (not a symlink) of the engine's `lib/`, where
   the import of `pixelmatch` fails, run with `BEH_SHARDS=1` and `OUT` a folder holding a file
   `keep`, exits 2 with `gate-sharded.sh: the OUT check could not run` on stderr, and `keep` still
   exists.
2. A check that runs is unchanged. Example: `OUT` set to the mockup folder on the real gate still
   exits 2 with a message containing `mockup folder`, and the mockup's `docs/behaviours.json` still
   exists (the existing assertions).
3. The documents state it. This behaviour has no test; the reviewer reads the diff:
   - the comment above the check in `gate-sharded.sh` says the gate exits 2 when the check cannot
     run, as when it refuses;
   - `large-ports.md`'s sentence on when `gate-sharded.sh` exits 2 adds "or when that guard cannot
     run" (or words to that effect) beside "an `OUT` the out-folder guard refuses";
   - `test/gate-sharded.test.mjs`'s header comment says the file covers an OUT the guard cannot
     check;
   - `CHANGELOG.md` has one line under `## Unreleased`.

Write behaviour 1 inside the existing test `an OUT that is the mockup folder is refused before
anything is deleted`, renamed to say an OUT is never deleted when the guard refuses it or cannot
run, with its `skip` left as it is. Add no test case: `.github/workflows/ci.yml` line 115 counts the
gate's tests as 8, and that file is a protected path. The gate runs the scripts beside itself
(`HERE=${0:A:h}`), so the copy needs no stubs to reach the check: it stops there. Copy `lib/`, do
not symlink it: a symlink resolves the packages and the check runs.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/gate-sharded.test.mjs)` passes:
`tests 6`, `pass 6`, `fail 0`, `skipped 0`.

- [x] **Step 1.1: Build it test first**

Follow `keel:tdd` for behaviour 1: add its assertions from the example, run the file, and watch the
test fail for the reason the behaviour names, then make the minimal change to `gate-sharded.sh` and
watch it pass. Then make behaviour 3's document changes.
Run: `(cd lib/mockup-engine/scripts && node --test test/gate-sharded.test.mjs)`
Expected before the implementation: FAIL, the renamed test fails because the copy's run does not
exit 2 (the check printed nothing, so the gate went on and deleted `keep`). Expected after: PASS,
6 of 6. Quote the failing output in your report.

Run: `zsh -n lib/mockup-engine/scripts/gate-sharded.sh` (a syntax check, the nearest check to a
lint for a file no profile lint covers), `tests/validate-citations.sh` and
`tests/validate-skills.sh`. Run no lint: no file this task changes is in the lint list; say so in
the report. Run no `tests/run-tests.sh`: the plan header names suite checkpoints, so the
coordinator runs the suite at checkpoints and hands you the last one's record as your start record.
Expected: PASS, or reds this task did not cause, each named and matched against the start record.
This is the one boundary run the task schedules.

- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: pass at tree 86ef6a6

```bash
git add lib/mockup-engine/scripts/gate-sharded.sh \
        lib/mockup-engine/scripts/test/gate-sharded.test.mjs \
        skills/convert-mockup/references/large-ports.md \
        CHANGELOG.md
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(mockup-engine): the sharded gate deletes nothing when its OUT check cannot run"`.
Paste the `git status --porcelain` output into your report; if it lists anything this task did not
touch, say so and leave it unstaged.
