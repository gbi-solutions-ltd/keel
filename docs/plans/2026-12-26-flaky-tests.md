# Flaky Tests: root causes and fixes

**Goal:** every flaky test this repository has shown, in CI or locally, is fixed at its cause.
**Asked by:** Bernard, 2026-12-25: "go over the work done on this branch and do a thorough code
review. fix the root causes for all our flakies. use the data from ci to find flakes. be
exhaustive."
**Skills:** `keel:review-code` for the branch review, `keel:debug` then `keel:tdd` for each flake.
**Branch:** `docs/mockup-design-and-speed`

## What the CI data holds

All 115 retained runs, every attempt, 2026-09-26 to 2026-12-15: 555 jobs, 15 of them red. Every
log of the 334 test jobs was read, the green ones for near misses.

| Failure | Jobs | Kind | State |
|---|---|---|---|
| `test-plan.sh` "concurrent ticks: 18 or 19 of 20 landed" | 8 Linux, 2026-11-01 to 11-16 | flake | Cause fixed in ef3d882 and e9e09db (`mkdir` of uutils coreutils 0.10.0 succeeds for two racing processes). No failure since |
| `test-keel-3.sh` "a session whose start cannot be read ...": `bin/keel: line 2035: printf: write error: Interrupted system call` | 1 macOS, 2026-12-15 | flake | Fixed here, F-1 |
| Lock trace, `mktemp` rule and race probe cases | 4, 2026-11-17 | deterministic, a throwaway probe branch | None needed |
| Mockup engine, 7 tests skipped | 2, 2026-11-23 | deterministic, no zsh on the runner | Fixed the same day |

## F-1: a builtin's write is interrupted when a process substitution's child exits

- Cause: macOS bash 3.2 installs its SIGCHLD handler without `SA_RESTART`. The child of
  `done < <(cmd)` is never waited for, so it can exit after the loop has read its last line. When
  that lands while the shell is asleep in a builtin's `write` to a pipe, the write returns EINTR,
  bash prints `write error: Interrupted system call`, and the output is lost.
- Proof: with a full pipe and a child that exits 0.3 seconds late, `printf` fails with the same
  message and 65536 of 70001 bytes arrive. The same script with `$( )`, which waits, is clean.
- It is a product bug: `keel doctor` can drop a line. `scan_push_mismatches` in `bin/keel` prints
  inside such a loop, so a lost write there hides a mismatched file from the push guard's scan.
- Proof on `keel doctor` itself: with the findings command exiting late and a pipe that is slow to
  drain, the code at 5759747 lost 2 finding lines to 6 interrupted writes in each of 3 runs. The
  fixed code lost none.
- Not observed: what made the runner's own write sleep.
- Sites at 5759747: 11 in `bin/keel`, 2 in `lib/harness/claude.sh`, 7 in
  `tests/supply-chain-scan.sh` and 4 in `tests/no-internal-leaks.sh`.
- Fix: none of them reads a process substitution now, and `tests/test-grep-quiet.sh` fails on one.

## F-2: a fresh stub's first run is spent inside a product deadline

- Cause: macOS checks a new or rewritten executable on its first run, and under load those checks
  queue for seconds (0.3 to 7.3 seconds measured on 2026-12-24). A test that writes a stub and first
  runs it through code with a deadline sees the deadline, not the stub.
- Deadlines: `ps` 2 s and `keel plan status` 5 s in `lib/context_watch.py`, the Claude Code version
  ask 5 s in `bin/keel`, git 5 s in `hooks/done-guard`, 7 s in `hooks/sensitive-guard`.
- Proof: the hook's own `ps` reader gave up on 5 of 24 cold stubs, 12 at a time, and on none of 24
  warmed ones.
- Fix: each of these is run once before the case that times it: `test-context-watch.sh`
  (`psshim/ps`, `pcx/bin/keel`), `keel-test-lib.sh` (`KEEL_CLAUDE`), `test-keel-3.sh`
  (`mw/bin/claude` rewritten per run, `fw/bin/claude`), `test-keel-4.sh` (`cv_stub/claude`,
  `counted`), `test-keel-fleet.sh` line 24, `test-cache-install.sh`, `test-done-guard.sh` 596,
  `test-sensitive-guard.sh` 589, 619, 634 (the last two as a6ab032 does).

## F-3: a hang guard or a clock assertion too tight for a loaded machine

Each site at 5759747, and what it does now:

- `test-context-watch.sh`: `rd_lim` 2 s and `mk_lim` 5 s around python; the 5 s polls for a FIFO
  writer; the slow keel case's `took -lt 8`.
  Limits are a minute, and the slow stub sleeps for the bound it is judged by.
- `test-keel-4.sh`: the 5 s polls at 849 and 919. `test-plan.sh`: `secs -lt 5` at 1102 and the 10 s
  `rk_timed`. `test-run-tests.sh`: "runs exactly 2 at once" needs two stubs to overlap within 1 s.
  Now a count of polls, a minute, and a wait for the overlap.
- `test-plan.sh` 471, `test-done-guard.sh` 652 and `test-review-guard.sh` 669 and 693 timed a
  command by the clock. They read its processor time.
- `test-plan.sh` 1022 killed a tick after 10 s that makes 99 polls. It has a minute.
- `test-keel-5.sh` 868 wanted "about 1 minute" of a 3 second suite, which a loaded machine can
  measure as 9. It wants the phrase the measured seconds call for.

## Known from local runs, no CI failure

- `test-context-watch.sh` "mode: a marker a second before the parsed start gave: old": failed once
  at a load average of 110 on 2026-12-24.
- `test-sensitive-guard.sh` deadline cases: fixed on `feat/mockup-design-direction` in a6ab032, and
  here with the same lines, so they drop out when that branch is rebased.
- `test-keel-fleet.sh` ask count: fixed on this branch in 5759747.
- Near misses in green CI logs: `BrokenPipeError` from python in `test-done-guard.sh` (a payload
  written to a hook that has already exited, every run since 2026-09), and `tail: Broken pipe` in
  `test-eval-harness.sh` (13 Linux runs since 2026-12). Neither status is read, so neither can fail
  a case.

## Branch review, 605d19f...5759747

Two passes: the built-in code review at `high`, and the rubric review with 37 mutants (31 killed).
Nothing blocks. R-2 and R-4 were reproduced again by hand; the rest is as reported. Bernard asked on
2026-12-27 for R-1 to R-10 to be fixed on this branch. All ten are, each named by the line it had at
5759747. Story scope: S-02 (R-1, R-6), S-03 (R-7), S-04 (R-5), S-05 (R-2, R-3, R-4, R-8, R-9).

- R-1, should fix: `spill-check.mjs:210` scans two frames after a resize, so a layout moved by a
  debounced listener or a transition is read too early. With a 150 ms debounce it printed 0 spills
  where `--reload-each-width` found 5, and 13 where 2 are real. The docs name only layouts chosen
  at load or by steps.
  - Fixed: each width also waits for the page's timers of 500 ms or less, and for transitions and
    animations that end, for at most 2 s. A page with neither waits two frames, as before.
  - Not taken: `settle` at every width. On the bench fixture spill-check takes 6.8 s today, 21.0 s
    with it and 6.6 s with this fix.
- R-2, should fix: `check-mockup.mjs:40` and `:59` give a check killed by a signal `exit null` and
  exit 1, and name a report that may be an earlier run's. The header's contract is exit 2.
  - Fixed for a signal Node reports, such as SIGKILL: `killed by SIGKILL`, its log, and exit 2. Not
    for SIGTERM or SIGINT, see R-13.
- R-3, should fix: `check-mockup.mjs:40` names the PNG folder or `report.md` when visual-diff exits
  1 before it writes one; the reason is only in the log.
  - Fixed: a failed check names its report only when it wrote that file in this run. Seen on a real
    pass with an empty baseline folder and an earlier `report.md` left in place.
- R-4, should fix: `lib/mockup-engine/scripts/lib/check-pass.mjs:31` and `:45` test the baseline
  values for truth, so `--baseline ""` skips the pixel comparison and the pass can exit 0.
  - Fixed: an empty `--baseline` or `--write-baseline` exits 2 before any check runs.
- R-5, should fix: `quality-check.mjs:351` resizes to 320px with focus where the focus walk left it,
  so a tooltip shown on focus can fail narrow-320.
  - It takes a page that traps Tab, or a walk that hits its cap: elsewhere the walk ends with focus
    on nothing. That hid the opposite error, a page that focuses its own field at load and shows a
    hint too wide for 320px passed.
  - Fixed: focus goes back where the page had it before the walk.
- R-6, should fix: `spill-check.mjs:235` prints `jobs.length` as page loads, so a reload at every
  width passes all 15 spill tests.
  - Fixed: the line counts the browser's own load events.
- R-7, should fix: no test fails when check-behaviours runs one at a time, or when either check's
  default `--workers` is 1 (FR-04).
  - Fixed: a case in each check's test counts the pages in flight, with `--workers 2` and without.
- R-8, consider: nothing tests that `--jobs` reaches `runPass` (`check-mockup.mjs:73`).
  - Fixed: a case runs the command with `--jobs 4` and sees 4 checks at once, past the default of 3.
- R-9, consider: a mistyped `--mockup` creates that folder
  (`lib/mockup-engine/scripts/lib/check-pass.mjs:68`).
  - Fixed: `check-mockup.mjs` exits 2 on a `--mockup` that is not a folder.
- R-10, consider: three commits of 2026-12-22 that put generic names where clients were named, in
  documents only, are in no plan of this branch.
  - Recorded here. 303c305 did it in three idea records and two November plans. The other two did it
    in this branch's own idea and PRD. They are no longer in the history: it was rewritten on
    2026-12-27, before any push, so that those two documents never name a client.
- Not taken: "the warm-up in test-keel-fleet.sh does not remove its flake". Cold, 30 of 40 stubs
  started at once took over 5 s; warmed, none took over 0.02 s.

## F-4: engine tests that lose a race on a slow machine

- `check-pass.test.mjs:160`: a step gives up after 3 s, so node starts further apart than that read
  as serial. `quality.test.mjs:201` and `visual-diff-workers.test.mjs:36`: a response held 400 ms is
  answered before the second page asks. They wait for the overlap. Starts 3.2 s apart, and a second
  page 1.5 s late, fail the old cases and pass the new ones.
- `diff-app-shard.test.mjs:105` needs 5 frames in 300 ms, and `:114` asserts under 3 s. It needs
  one step of growth, and the cap's own answer is the proof.
- Spawn limits of 20 s (`gate-sharded`, `diff-backlog`, `shard`, `visual-diff`) and 5 s locator
  waits (`mk`, `mk-i18n`, `moneyfield`).

  They are a minute or more, as are the test limits of `project` and `serve`.

## F-5: the engine's click step gives up when its first second runs out

Found by the stress run, in the code before these fixes and after them: `screens.test.mjs:23`, "a
click step reaches a control whose named element does not take the pointer", 3 of 10 suites.

- Cause: `clickStep` in `lib/mockup-engine/scripts/lib/screens.mjs` clicks with force when a trial
  click of 1 s reports that another element takes the pointer. When the second ends before the trial
  gets that far, it makes a normal click, which can never land, and fails after 30 s.
- It is a product bug, and needs no load: a field that shows over a second late fails every time.
- Fix: the normal click's failure is read the same way. A field shown 2.5 s late failed the old code
  with the stress run's own message, and passes.
- Accepted: whatever takes the pointer gets the click, a loading overlay that stays included, as a
  person's click would. At 5759747 that held for a control there from the start, and one that shows
  over a second late failed its step; now both pass it. Forcing only through an element that holds
  the control was not taken: a kit can lay its field beside its input and not around it.

## Proof that a changed assertion still fails

Each defect was planted in a copy: one job too many and never two at once (`test-run-tests.sh`), a
hook that waits for a slow keel (`test-context-watch.sh`), no writable check (`test-plan.sh`), a
quadratic tokeniser (`test-done-guard.sh`), a hook that spends 4 busy seconds
(`test-review-guard.sh`), a serial pool (`check-pass`, `quality`), serial captures
(`visual-diff-workers`), and a `layoutStable` that returns at once (`diff-app-shard`). Each failed.

For R-1 to R-9, 18 more, each failing its case: no wait for timers, or for transitions; a wait for
endless animations, or for any timer; a reload at every width; focus left by the walk, or dropped;
a default of 1 worker in each check, and check-behaviours one at a time; `--jobs` not passed on; a
signal's code kept; an earlier report, a folder, or any report on exit 1 named; an empty
`--baseline` or `--write-baseline` taken; no folder check.

With R-1 to R-10 fixed, `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/run-tests.sh` passes, 601 of 601 engine
tests with none skipped, and so does the profile's lint command.

## Review of the uncommitted work, 2026-12-27

Two passes over the whole tree, R-1 to R-10 and F-1 to F-5: the built-in code review at `high`, and
the rubric review with 48 mutants (35 killed). R-11 and R-12 block. "Again" marks one the driver
reproduced as well. Each names the line it had in the reviewed tree. All eleven are fixed.

- R-11, blocking, again: `lib/mockup-engine/scripts/lib/screens.mjs:156` forces the click when the
  normal click's error names pointer events anywhere, its retry log included. A button covered, then
  uncovered and disabled, passes the step though its handler never ran. At 5759747 the step fails.
  - Fixed: the element must be visible and enabled when the click is forced. That covers the trial
    click's own second too, where 5759747 had the same fault. A field that shows late still costs
    its step 30 s.
- R-12, blocking, again, at 5759747 too: `check-mockup.mjs:89`, `check-behaviours.mjs:379` and
  `merge-shards.mjs:156` compare `import.meta.url` with `argv[1]`, so through a symbolic link they
  run nothing and exit 0. `check-mockup.mjs` is new on this branch.
  - Fixed: one `isMain` in `lib/args.mjs` resolves both paths, in those three and
    `test/bench-checks.mjs`.
- R-13, should fix, again: R-2 is partly fixed. Playwright handles SIGTERM and SIGINT, so
  spill-check exits 1 with a report of false spills, or 130, and the pass exits 1
  (`lib/mockup-engine/scripts/lib/check-pass.mjs:88`). With no `node_modules` it also exits 1.
  - Fixed: a check of the pass ends at once on a stop signal, with 143, 130 or 129; any code but 0
    and 1 makes the pass exit 2; packages not installed as locked exit 2 before any check. Not
    taken: Playwright's `handleSIGTERM: false`, which gave the same codes and left a browser profile
    folder behind each time. `dom-oracle`, `staging-run` and `perf-budget` are not in the pass and
    are as they were.
- R-14, should fix, again: a page that never goes still costs R-1's fix 2 s at every width, about 26
  s a screen: 11.6 s became 37.3 s with a 250 ms polling timer (`spill-check.mjs:94`). The wait can
  reach 2.5 s, leaves out `setInterval`, waits for scroll-driven animations, and says nothing when
  it gives up, so the header, skill and changelog promise more than it does.
  - Fixed: the wait gives up once for a page and names it, and its later widths wait half a second
    at most, long enough for a debounced listener. A page with a 250 ms polling timer takes 9.6 s at
    the 13 widths, 27.5 s with the full wait at each, and the bench fixture 6.3 s. The wait ends at
    2 s and skips scroll-driven animations; an interval is not waited for, and the documents say so.
    A timer set and then cleared still costs its own time, half a second a width at most.
- R-15, should fix, again: `tests/supply-chain-scan.sh:311` does not notice that it could not write
  its hits, or the file list at line 271, and reports a clean tree. On a full disk 5759747 does too;
  the new temporary files give it more places to happen.
  - Fixed: every list ends in a byte whose write is checked, and a failed one stops the scan. On a 2
    MB disk with a planted payload, at 18 levels of free space, 5759747 called the tree clean 6
    times, the reviewed tree 12 and this one never.
- R-16, should fix, again: `tests/test-done-guard.sh:656` fails where the locale writes decimals
  with a comma: awk prints `0,000`, which Python's `float` refuses. `tests/test-review-guard.sh:670`
  times a command the same way.
  - Fixed in both: the comma is turned to a point, and awk runs in the C locale. Both files pass
    under `fr_FR.UTF-8`, where `test-done-guard.sh` failed one case.
- R-17, should fix: no case fails without spill-check's 2 s cap, with its 500 ms bound at 160,
  without its `Math.max`, with timer arguments dropped, or without `after !== null` in the check
  pass.
  - Fixed: a case for each. `spill-late` debounces at 450 ms, passes the width through the timer and
    sets a shorter one after it; a page that re-arms a 250 ms timer must end; a check deletes its
    report.
- R-18, should fix: three tests no longer hold their bound. `screens.test.mjs:23` passes, in 66 s,
  without the quick forced click; `tests/test-context-watch.sh:3264` passes with a plan deadline of
  30 s, past the 10 s hook limit; `diff-app-shard.test.mjs:114` passes with a cap 20 times longer.
  - Fixed: the quick click's step has no timeout to fall back on; the slow plan's stub leaves a mark
    at 9 s; the layout cap runs on the page's own clock, moved by hand.
- R-19, should fix: two guards are not held by a test. No case fails without the `|| die` at
  `bin/keel:2090`, and `tests/test-grep-quiet.sh:544` does not look at nested scripts, such as
  `gate-sharded.sh`, though `docs/standards.md` says it reads every shipped one.
  - Fixed: a commit whose folder's tree object is missing must be refused, and the rule reads every
    tracked `.sh` under `lib/` for any process substitution, not only a redirected one.
- R-20, should fix: the comment at `bin/keel:1739` names a `< <( )` that is gone;
  `spill.test.mjs:226` asserts a clock time and `check-mockup.test.mjs:237` gives up after 20 s,
  both against the standard this change adds.
  - Fixed: the comment; the clock time, by asserting that the page is not named as moving; and the
    limit, a minute now.
- R-21, consider, at 5759747 too: "at most jobs steps at once" in `check-pass.test.mjs` passed 6 of
  25 runs with one job too many.
  - Fixed: the first step to see enough looks on for a second. One job too many failed 25 of 25
    runs.

Mutants for these, each failing its case: no quick forced click; no enabled check (seen red before
the fix); `spill-check` with no cap, a 160 ms bound, no `Math.max`, timer arguments dropped, no
`playState`, timeline or endless test, any timer waited for, a page's giving up forgotten, no wait
for timers or for motion; a deleted report counted as written; one job too many; no `|| die`; a
process substitution in a nested script; a plan deadline of 30 s; a layout cap 20 times longer, half
as long, or never reached. Two lines have no case: the cap on the wait's own sleep, worth half a
second, and the scan's check that its rules were read, which guards bash's own temporary file.

## Re-review of the fixes, 2026-12-27

One rubric pass over the tree with R-11 to R-21 fixed. Nothing blocks. R-11 and R-12 are fixed, each
held by a case that fails without it. What it found, and what was done:

- Should fix: `tests/no-internal-leaks.sh` had R-15's fault, from F-1's own change: with no room for
  a here-string's temporary file it skipped the loop and printed OK. Fixed: a loop that could not
  run, or a list not written, stops the scan. `bin/keel`'s here-strings were read for the same
  fault: the push scan refuses, or checks more, where one fails.
- Should fix: `inventory` is in the pass, and exited 1 with a false finding when stopped. Fixed as
  R-13; the note there that it was not in the pass was wrong, and is corrected.
- Should fix: the late control under an overlay that stays, now accepted in F-5.
- Consider: a page that polls and debounces its layout was read too early at its later widths.
  Fixed, see R-14.
- Consider: no case for the pointer test in `clickStep`, for a script imported with no file, or for
  a stop in visual-diff's app mode. Each has one now.
- Consider: a processor time that could not be read passed as under its limit in
  `test-review-guard.sh`. Fixed: it fails.
- Not taken: the disabled button case leans on 700 ms against a trial of 1 s. A slow machine can
  only make it pass without reaching the forced click, never fail.

Each new line was removed in turn and failed a case, but for the empty time check, which is in a
test.

## Stress runs, 2026-12-27

A 10-core Mac, on copies of the tree. "Before" is 5759747.

| Run | Load average | Before | After |
|---|---|---|---|
| 32 shell test files, 6 copies each, 30 at once | about 300 | 6 of 192 failed, all `test-review-guard.sh` clocks | 0 of 192 |
| Engine suite, 14 files at once, twice | 15 | 0 of 2 | 0 of 2 |
| Engine suite, 5 at once, 16 files each | 400 to 585 | 2 of 5, F-5 | 1 of 5, F-5; with F-5 fixed, 0 of 10 |

The runs caught the `test-review-guard.sh` clocks and F-5. They did not show F-1, F-2, F-4 or the
rest of F-3 in the old code, so the proof for those is the planted cause each section names. The
`test-plan.sh` 1022 and `test-keel-5.sh` 868 changes came after the shell runs.
