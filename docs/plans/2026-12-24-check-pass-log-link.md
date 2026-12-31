# The check pass writes no log through a planted link Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** finding M-01 of the 2026-12-22 security audit of this branch is fixed: `check-mockup.mjs`
never writes a step's log through a symbolic link planted in the mockup folder. Task 2, added after
the plan-end suite, makes the ask count in `tests/test-keel-fleet.sh` hold under load.
**Stories:** none, short path: behaviours approved by Bernard, 2026-12-24
**ADRs:** none govern the change
**Architecture:** no new structure. This plan fixes the log writes the finding names, which this
branch added. The same class in the engine's older writers (`spill.json` at `spill-check.mjs:230`
and the other reports under `.mockup-engine`, all on `main` before this branch) is left to a
follow-up: the cleanup plan after both branches ship (Bernard, 2026-12-24).
**Implementer routing:** inherit
**Suite checkpoints:** at the end
**Suite start:** pass at 39070f6 (tree 694dbbb): all 38 test files, engine 579 of 579, none
skipped; lint clean. An earlier run that day, at a load average of 110, failed one timing case in
`tests/test-context-watch.sh`, which then passed 453 of 453 alone.
**Commits that ask:** none (no step stages a `hard_block_paths` path)
**Delivery:** hand-off, built now and committed on this branch; Bernard runs `ship` (Bernard,
2026-12-24)
**Concurrent batches:** none.
- why: `keel plan batches` finds tasks 1 and 2 apart by their files, but task 2 was added after
  task 1 was committed, so they run in turn.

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
  - Shellcheck covers no `.mjs` file. A task that changes no shell file says so in its report
    instead of claiming a lint run.
- Suite checkpoints run `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/run-tests.sh`. Without it, a missing
  browser makes the engine suite print SKIP and pass (`tests/test-mockup-engine.sh`).
- Never start on `main`. Branch `docs/mockup-design-and-speed`.
- CON-02: accessibility checking is not weakened. CON-03: no task edits `package.json`
  dependencies, the lockfile or `toolchain.mjs`. CON-04: nothing a task adds downloads anything.
- CON-05 and the user's standing rule: no em dash or en dash anywhere, code and comments included.
- No step stages a `hard_block_paths` path (`hooks`, `lib/harness`, `settings.json`,
  `.github/workflows`, `templates/ci-review.yml`, `lib/context_watch.py`).
- Never `git add -A`, `git add .` or `git commit -a`. Stage named paths only. The task's last step
  stages its named paths and stops; the coordinator commits after review.
- `tests/validate-citations.sh` counts as records `docs/plans`, `docs/prd`, `docs/stories`,
  `docs/architecture`, `docs/decisions`, `docs/audits`, `docs/ideas`,
  `docs/07-open-decisions.md`, `docs/harness-support.md`, the eval fixtures and the released
  entries of `CHANGELOG.md`. Repair the citations it flags; do not look for shifted citations in
  records.
- A change to shipped behaviour adds its own line under `## Unreleased` in `CHANGELOG.md`.
- `<scratch>` means a folder outside the repository, such as one from `mktemp -d` or `mkdtempSync`.
- `docs/standards.md`: prose wraps at 100 columns; table rows and code blocks stay on one line.
- `docs/standards.md`: shipped prose (skills, references, comments in shipped scripts) states what
  is true now. No past-tense narration of the work; `CHANGELOG.md` holds the history.
- `docs/standards.md`: examples use generic names, never a real client or project.

### Task 1: The check pass writes no log through a planted link

**Story:** none, short path (security audit 2026-12-22, finding M-01)
**Files:**
- Modify: `lib/mockup-engine/scripts/lib/check-pass.mjs`,
  `lib/mockup-engine/scripts/check-mockup.mjs` and `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/check-pass.test.mjs` and
  `lib/mockup-engine/scripts/test/check-mockup.test.mjs`

**Docs searched:** "check-mockup/", "<n>-<name>.log", "Exits 2". Hits not listed:
`skills/mockup/references/step-detail.md` item 3 names the log folder, still true. Record not
edited: `docs/audits/2026-12-22-security.md` (M-01 stays as found; the next audit reads the fix).

**Interfaces:**
- Consumes: `runPass(steps, { logDir, jobs })` in `lib/check-pass.mjs` and `main` in
  `check-mockup.mjs`, as they are at 39070f6. `runPass`'s signature and its result
  `[{ name, code, ms, log }]` do not change.

**Depends on:** none

**Behaviours:**
1. **A log path that already holds anything is replaced, never written through.** `runPass`
   removes what is at the log path, then creates the log with the `wx` flag, which fails rather
   than follow anything that appears in between.
   - `<scratch>/logs/1-probe.log` is a symbolic link to `<scratch>/target.txt`, which holds
     `ORIGINAL`. `runPass` with one step named `probe` that prints `written through the link`
     leaves `target.txt` holding exactly `ORIGINAL`, and `1-probe.log` is a regular file (not a
     link) holding `written through the link`.
   - An earlier run's regular `1-probe.log` holding `old` is replaced: after the run it holds only
     the new step's output.
2. **`runPass` refuses a log folder that is, or sits in, a symbolic link.** Before any step runs,
   if the log folder or the folder holding it is a symbolic link, `runPass` rejects with
   `<that path> is a symbolic link: no log is written through it`, and no step runs.
   - `logDir` `<scratch>/m/.mockup-engine/check-mockup`, where `<scratch>/m/.mockup-engine` is a
     link to `<scratch>/elsewhere`: the rejection names `<scratch>/m/.mockup-engine`, a step that
     would write `<scratch>/ran` never runs, and `<scratch>/elsewhere` stays empty.
   - The same when `check-mockup` itself is the link and `.mockup-engine` is a real folder: the
     rejection names `.../.mockup-engine/check-mockup`.
   - A plain `logDir` under `os.tmpdir()` runs as before, though on macOS `/var` is itself a
     link: only the log folder and the folder holding it are looked at, never their ancestors.
3. **`check-mockup.mjs` exits 2 on that refusal, before any check runs.** It prints
   `check-mockup: <the rejection's message>` on stderr and no `checks:` line.
   - `node check-mockup.mjs --mockup <scratch>/m`, with `<scratch>/m/mockup.config.json` holding
     `{}` and `<scratch>/m/.mockup-engine` a link to `<scratch>/elsewhere`, exits 2, its stderr
     names `<scratch>/m/.mockup-engine`, its stdout holds no `checks:` line, and
     `<scratch>/elsewhere` stays empty.
   - Documents: the header of `check-mockup.mjs` adds the refusal to its exit 2 cases ("2 before
     any check runs on a bad flag, no --mockup, both baseline flags, or a log folder that is a
     symbolic link"), the comment on `runPass` says how a log is created and what it refuses, and
     one `CHANGELOG.md` line under `## Unreleased` says it.

**Done when:**
`(cd lib/mockup-engine/scripts && node --test test/check-pass.test.mjs test/check-mockup.test.mjs)`
exits 0 with `fail 0` and `skipped 0`, and `tests/validate-citations.sh` exits 0.

- [x] **Step 1.1: Build it test first** Note: red witnessed: 4 cases failed at fc51d9f; behaviour 3's link case failed on the missing stderr refusal, not on an exit other than 2 as this step predicted, since the unchanged code already exits 2 on a {} config (spec reviewer reproduced it); the tmpdir case was shown able to fail only after the change; the mutant wx to w survives, no example covers a link appearing between the remove and the open
  Write one case per example of behaviours 1 to 3 and run the Done when command: the link cases of
  behaviours 1, 2 and 3 fail for the reasons the behaviours name (the target overwritten, no
  rejection, an exit other than 2). The cases that pass on arrival (an earlier regular log
  replaced, a plain `tmpdir` folder) are each shown able to fail with a mutant, then restored.
  Then change `lib/check-pass.mjs` and `check-mockup.mjs`, the least that passes, then the
  documents. Run the Done when command after the last change and quote its summary lines.
- [x] **Step 1.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; suite: red at tree 198d6bb tests/test-keel-fleet.sh 'keel-fleet asks Claude Code for its version once per run' two repositories and second run cases, not on the start record and not caused by this task: the test's freshly written counted stub is killed by doctor's 5 second ask on its first run under load, 11 of 36 concurrent copies at fc51d9f fail, 0 of 36 with the stub run once first, the file alone passes 19 of 19; engine 585 of 585, lint clean
  Stage the five named paths by name and stop. The coordinator commits after review with
  `git commit -m "fix(mockup-engine): the check pass writes no log through a planted link"`.

### Task 2: The keel-fleet ask count is not lost to a cold stub

**Task 2 added:** 2026-12-24, from the plan-end suite red at tree 198d6bb, decided by Bernard
**Story:** none, short path (a test that fails under load, found at this plan's suite checkpoint)
**Files:**
- Modify: `tests/test-keel-fleet.sh`
- Test: `tests/test-keel-fleet.sh`

**Docs searched:** "asks Claude Code for its version once per run", "counted", "KEEL_CLAUDE".
`bin/keel`'s comment on `claude_version_ask` (the 5 second ask) stays true; no shipped behaviour
changes, so no `CHANGELOG.md` line.

**Interfaces:** none.

**Depends on:** none

**Cause, found by `keel:debug` on 2026-12-24:** the block "keel-fleet asks Claude Code for its
version once per run" writes a new stub, `counted`, and its first run is inside `keel doctor`'s
version ask, which kills the command after 5 seconds (`claude_version_ask` in `bin/keel`). Under
load the first run of a newly written executable can be held past that, so doctor kills the stub
before it appends to the counter: the first fleet run counts 0 asks and the second counts 1 in
total. With the stub run once before the count, the held first run happens outside doctor's ask.
Measured on the code at fc51d9f: 36 copies at once, 11 of 36 failed both cases; with the stub run
once first, 0 of 36 failed, at a load average of 90.

**Behaviours:**
1. **The `counted` stub runs once, and the counter is emptied, before the first fleet run counts
   asks.** The four cases keep their names and their counts.
   - 36 copies of `tests/test-keel-fleet.sh` started at once from the repository root at e817103:
     at least one log holds the line below. After the change, no log of 36 holds a `FAIL` line,
     and each ends `19 passed, 0 failed`.
     ```
     FAIL  keel-fleet asks Claude Code for its version once per run: two repositories, one ask: 0 asks
     ```
   - The asserted counts are unchanged: 1 ask for two repositories, 2 after a second run, and 2 for
     two doctor runs with `KEEL_CLAUDE_VERSION_FILE` unset. The warm-up run is not among them.
   - The comment above the block says the stub is run once before counting, and why: its first run
     can be held past doctor's 5 second ask under load, and a killed stub counts nothing.
   - `docs/standards.md`: scripts parse under bash 3.2.

**Done when:**
`tests/test-keel-fleet.sh` exits 0 with `19 passed, 0 failed`; the lint command exits 0; and this
command, run from the repository root in the foreground (its `&` is waited for inside it), prints
`0`:
```
d="$(mktemp -d)"; for i in $(seq 1 36); do tests/test-keel-fleet.sh > "$d/$i.log" 2>&1 & done; wait; grep -l 'FAIL' "$d"/*.log | wc -l | tr -d ' '
```

- [x] **Step 2.1: Build it test first** Note: red witnessed: 17 of 36 copies failed at 7bbd68d before the change, on the example line; the spec reviewer saw 8 of 36 on the unchanged file; after the change 36 of 36 passed (implementer and reviewer)
  Run the 36 copies command above before any change and report the count it prints and one failing
  line. The red is a count of 1 or more. If three runs in a row print `0`, stop and report the three
  counts and the load average (`uptime`) of each, without changing the file. Then make the change,
  the least that passes, and run the three Done when commands after the last change and quote their
  summary lines.
- [x] **Step 2.2: Hand over** Note: rounds: 1; routing: inherit; loop: light; a first run at tree fe5fc3c is void, the machine slept 3.7 hours inside it and cases timed out; suite: pass at tree c1de0d2
  Stage `tests/test-keel-fleet.sh` by name and stop. The coordinator commits after review with
  `git commit -m "test(keel-fleet): the ask count runs its stub once before counting"`.

## Follow-ups found during the run

Bernard chose on 2026-12-24 to gather these in one cleanup plan after this branch and
`feat/mockup-design-direction` ship.
- The M-01 class in the engine's older writers: `spill-check.mjs:230` (`spill.json`), the
  `inventory` reports and the `quality-check` and `visual-diff` reports still write through a
  planted link. Run by `check-mockup.mjs`, a linked `.mockup-engine` or `check-mockup` folder is
  refused, but a link at a report file or a subfolder such as `.mockup-engine/quality` is not, and
  the scripts run on their own check nothing.
- Task 1: a directory at a log path makes `rmSync` throw, which `check-mockup.mjs` reports as a
  crash (exit 2). No example covers it.
- Task 1: the mutant `wx` to `w` survives, since no example covers a link appearing between the
  remove and the open.
- Task 2: the comment above the keel-fleet ask block keeps a past-tense line ("a fleet of forty
  repositories asked forty times").
- Suite start: `tests/test-context-watch.sh` case "mode: a marker a second before the parsed start
  gave: old" failed once at a load average of 110 and passed alone, the same class of load flake.
- `CLAUDE.md`'s lint line lacks `tests/evals/gate.sh`, `tests/evals/isolation-check.sh` and
  `hooks/review-guard`, which `.keel/profile.json` names.
- On `feat/mockup-design-direction`: `docs/01-architecture.md` and `docs/02-skill-catalog.md` do
  not mention the direction review; eval fixture text is stale (`openapi.yaml:7` "intake question
  11", the fixtures README's "ten fixtures", the gate-scenarios comment count); `direction.mjs`
  exits 2 on a candidate `direction.json` with no colours rather than reporting it; the
  `previews-asset` rule misses images, CSS `@import`, font `url()` and root-relative links into
  `previews/`; the font rule flags multi-keyword values such as `--font-synthesis: weight style`.

**Closed 2026-12-31** by a sweep of the mockup engine's plans. The report writers, `direction.mjs`,
root-relative links and "ten fixtures" were already fixed. The sweep fixed the font rule, images
under `previews/`, a folder at a log path, the keel-fleet comment, the lint line and the two
documents; CSS `@import` and `url()` into `previews/` are refused by `check-config`. Left as they
are, with the reason:
- The mutant `wx` to `w`: only a link appearing between the remove and the open tells them apart.
- `openapi.yaml:7` in the fixture `convert-a-changed-mockup`, "intake question 11": the file is
  frozen by hash in that fixture's `docs/signoff.json`, as a client's would be.
