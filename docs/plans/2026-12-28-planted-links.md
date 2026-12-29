# A planted link reaches nothing outside the mockup Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** the two open audit findings are fixed. No check writes a report through a symbolic link
planted in a mockup (M-01, `docs/audits/2026-12-27-security.md`), and the mockup server answers only
its own address and serves nothing from outside the mockup (L-01,
`docs/audits/2026-12-28-security.md`).
**Stories:** none, short path: Bernard asked for both fixes before shipping, 2026-12-28. The
behaviours are the audits' own `Fix` lines, not approved one by one.
**ADRs:** none govern the change
**Architecture:** one new file, `lib/report-files.mjs`, package-free, holding the rule every report
writer uses. M-01 names two writers; `quality-check`, `visual-diff`, `dom-oracle` and
`gate-sharded.sh` write under `.mockup-engine` the same way and get the rule too. Left alone:
`merge-shards.mjs`, which works in the folder `gate-sharded.sh` has just emptied, and those a person
runs on a mockup of their own: `signoff.mjs`, `vendor-library.mjs` and `import-mockup.mjs`, which
`2026-12-28-mockup-names.md` covers after all: a mockup being signed off or imported may be a
stranger's too.
`toolchain.mjs` writes no report, and is left to a change of its own.
**Implementer routing:** inline, by the coordinator, who had read every writer for the audits. The
independent review is one `keel-reviewer` pass over the staged diff, for spec and quality.
**Suite checkpoints:** at the end
**Suite start:** pass at tree 64cb41e, engine 702 of 702; only `docs/plans/`, `CHANGELOG.md` and
`tests/evals/results.md` changed since
**Commits that ask:** none (no step stages a `hard_block_paths` path)
**Delivery:** pull-request, with the rest of this branch
**Concurrent batches:** none.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint
  `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  Typecheck, format and build are `null`.
- One engine test file runs with
  `(cd lib/mockup-engine/scripts && node --test test/<name>.test.mjs)`. Shellcheck covers no `.mjs`.
- The suite runs with `KEEL_REQUIRE_MOCKUP_ENGINE=1`. Without it a missing browser prints SKIP and
  passes.
- Never start on `main`. Branch `feat/mockup-design-direction`.
- No task edits `package.json` dependencies, the lockfile or `toolchain.mjs`, and nothing a task
  adds downloads anything.
- No em dash or en dash anywhere, code and comments included.
- Never `git add -A`, `git add .` or `git commit -a`. Stage named paths only.
- A change to shipped behaviour adds its own line under `## Unreleased` in `CHANGELOG.md`.
- `docs/standards.md`: prose wraps at 100 columns. Shipped prose states what is true now. Examples
  use generic names, never a real client or project.

### Task 1: A planted link reaches nothing outside the mockup

**Story:** none, short path (security audits 2026-12-27 M-01 and 2026-12-28 L-01)
**Files:**
- Create: `lib/mockup-engine/scripts/lib/report-files.mjs`
- Modify: `lib/mockup-engine/scripts/lib/baseline-report.mjs`,
  `lib/mockup-engine/scripts/lib/quality-merge.mjs`, `lib/mockup-engine/scripts/lib/serve.mjs`,
  `lib/mockup-engine/scripts/lib/screens.mjs`,
  `lib/mockup-engine/scripts/inventory.mjs`, `lib/mockup-engine/scripts/spill-check.mjs`,
  `lib/mockup-engine/scripts/quality-check.mjs`, `lib/mockup-engine/scripts/visual-diff.mjs`,
  `lib/mockup-engine/scripts/dom-oracle.mjs`, the comments of
  `lib/mockup-engine/scripts/gate-sharded.sh`,
  `skills/mockup/references/step-detail.md` and `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/report-files.test.mjs` (new),
  `lib/mockup-engine/scripts/test/serve.test.mjs`,
  `lib/mockup-engine/scripts/test/diff-guards.test.mjs`

**Interfaces:**
- `plantedLink(path, mockupDir)`: the first symbolic link on the way from `mockupDir` down to
  `path`, `path` included and `mockupDir` not, or `null`. `null` for a path outside `mockupDir`. The
  mockup folder is known by its device and inode, so the two may be spelled differently, and the
  highest folder that is the mockup counts, so a link pointing back at it is found.
- `linkRefusal(dir, mockupDir)`: `<link> is a symbolic link: no report is written through it`, or
  `null`.
- `writeReport(file, data)`: removes what is at `file`, then creates it with the `wx` flag.

**Depends on:** none

**Behaviours:**
1. **A report path that holds a link is replaced, never written through.**
   - `<m>/.mockup-engine/inventory.json` is a link to `<scratch>/target.txt`, which holds
     `ORIGINAL`. After `inventory.mjs <m>`, `target.txt` holds `ORIGINAL` and `inventory.json` is a
     regular file.
   - The same for `spill.json` after `spill-check.mjs --mockup <m>`, for `report.json` and
     `report.md` of `writeQualityReport`, `writeBaselineReport` and `writeAppReport`, and for the
     three PNGs of `visual-diff.mjs --app`.
2. **A check whose report folder is reached through a link in the mockup exits 2 and writes
   nothing.** stderr names the link:
   `<link> is a symbolic link: no report is written through it`.
   - `<m>/.mockup-engine` links to `<scratch>/elsewhere`: `inventory.mjs`, `spill-check.mjs`,
     `quality-check.mjs` and `visual-diff.mjs --app` each exit 2, and `elsewhere` stays as it was. A
     `quality/mockup/report.json` already in it is not deleted.
   - `<m>/.mockup-engine` links to `<m>` itself, or to the folder holding it: refused the same way.
   - `<m>/.mockup-engine/diff/<slug>` is a link: `visual-diff.mjs --app` exits 2 before any capture.
   - A mockup folder that is itself reached through a link runs as before, and so does an `--out`
     outside the mockup.
3. **A folder that is emptied first is refused the same way.** `outDirRefusal`, which `dom-oracle`,
   `visual-diff --baseline` and `gate-sharded.sh` ask, returns a reason naming the link.
   - `outDirRefusal('<m>/.mockup-engine/dom-oracle', { mockupDir: '<m>' })`, with `.mockup-engine` a
     link: the reason names `<m>/.mockup-engine`. With a real folder there: `null`.
   - `gate-sharded.sh` empties the folder it checked: with `.mockup-engine` a link and
     `OUT=<m>/.mockup-engine/../victim`, a `victim` beside the link's target is left alone.
4. **The server answers only its own address.** A request whose `Host` is not `127.0.0.1:<port>` or
   `localhost:<port>` gets 403 and no content.
   - `Host: evil.example` and `Host: 127.0.0.1:1` get 403. `Host: localhost:<port>` gets 200.
5. **The server serves nothing outside the mockup through a link.**
   - `<m>/out.txt` links to `<scratch>/secret.txt`: 404. `<m>/dir`, a link to a folder outside:
     `/dir/secret.txt` is 404.
   - `<m>/in.html` links to `<m>/pages/a.html`: 200 with its content. A mockup folder that is itself
     reached through a link is served as before.
6. **A name that is part of a file name holds no path separator** (added after the review).
   `screenProblems` refuses a screen, state or viewport name holding a `/` or `\`, and `dom-oracle`
   asks it as `visual-diff` and `quality-check` do.
   - A screen named `../evil/x`, or a viewport named `/../../../../elsewhere`: `dom-oracle.mjs` and
     `visual-diff.mjs --app` exit 2 and write nothing outside the report folder. A screen with no
     name and the route `/a/b` is fine.
7. **`visual-diff --write-baseline` follows behaviours 1 and 2** (added after the review), since
   `check-mockup.mjs` runs it in the first round.
   - `<m>/baseline/<slug>.png` is a link: replaced, its target unchanged. `<m>/linked`, a
     link: exit 2.

**Done when:**
`(cd lib/mockup-engine/scripts && node --test test/report-files.test.mjs test/serve.test.mjs test/diff-guards.test.mjs)`
exits 0 with `fail 0` and `skipped 0`, and `tests/validate-citations.sh` exits 0.

- [x] **Step 1.1: Build it test first** Note: red witnessed: 12 of 15 new cases failed first, then 6 more after the review, each for the reason named; every mutant of the decision lines killed but one: dropping the wx flag, which matters only in a race
  Write one case per example and run the Done when command. The link cases fail because the target
  is overwritten or the check does not exit 2, and the server cases because the status is 200. The
  cases that pass on arrival (an `--out` outside the mockup, a mockup reached through a link, a link
  inside the mockup) are each shown able to fail with a mutant, then restored. Then write the code,
  then the documents.
- [x] **Step 1.2: Hand over** Note: rounds: 2; routing: inline, reviewed by keel-reviewer: 1 blocking and 3 should fix in round 1, 1 should fix in round 2, all fixed; loop: light; suite runs with the toolchain fix that follows
  Stage the named paths and stop for the review. Then commit with
  `git commit -s -m "fix(mockup-engine): a planted link reaches nothing outside the mockup"`, run the
  suite, and record its tree here.
