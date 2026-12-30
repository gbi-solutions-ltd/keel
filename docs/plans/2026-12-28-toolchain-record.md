# The toolchain is trusted by a record the project cannot supply Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** `toolchain.mjs --project` vouches only for a toolchain keel installed on this machine and
nothing changed since. It trusted `install.json`, a file in the project, so a repository could ship
its own scripts with a record to match (H-01, the audit of 2026-12-28).
**Stories:** none, short path: Bernard asked for the fix before shipping, 2026-12-28
**ADRs:** ADR-0024 (this change)
**Architecture:** the record moves from `<project>/.mockup-engine/toolchain/install.json` to
`<state>/keel/mockup-toolchains/<sha256>.json`, named by the hash of everything installed. `<state>`
is `$XDG_STATE_HOME` when absolute, else `$HOME/.local/state`, as `direction.mjs` reads it.
**Implementer routing:** inline, by the coordinator. The independent review is one `keel-reviewer`
pass over the staged diff, for spec and quality.
**Suite checkpoints:** at the end
**Suite start:** pass at tree 64cb41e, engine 702 of 702. `2026-12-28-planted-links.md` landed
since, with the engine suite green at 722 of 722 before its last review round
**Commits that ask:** none (no step stages a `hard_block_paths` path)
**Delivery:** pull-request, with the rest of this branch
**Concurrent batches:** none.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint
  `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  Typecheck, format and build are `null`.
- The suite runs with `KEEL_REQUIRE_MOCKUP_ENGINE=1`. Shellcheck covers no `.mjs`.
- Never start on `main`. Branch `feat/mockup-design-direction`.
- No test downloads anything: a stand-in `npm` and `playwright` copy what the machine has.
- No task edits `package.json` dependencies or the lockfile.
- No em dash or en dash anywhere. Never `git add -A`. Stage named paths only.
- A change to shipped behaviour adds its own line under `## Unreleased` in `CHANGELOG.md`.
- `docs/standards.md`: prose wraps at 100 columns. Shipped prose states what is true now. Examples
  use generic names.

### Task 1: The record is kept on the machine, by content

**Story:** none, short path (security audit 2026-12-28, H-01)
**Files:**
- Create: `docs/decisions/ADR-0024-the-toolchain-is-known-by-its-contents-on-this-machine.md`
- Modify: `lib/mockup-engine/scripts/toolchain.mjs`, `lib/mockup-engine/scripts/lib/browsers.mjs`,
  `lib/mockup-engine/scripts/lib/browsers-env.mjs`, `lib/mockup-engine/scripts/gate-sharded.sh` (its
  own path reaches node as an argument, not as code), `lib/mockup-engine/DEPENDENCIES.md`,
  `skills/mockup/SKILL.md`, `skills/convert-mockup/SKILL.md` and `CHANGELOG.md`
- Test: `lib/mockup-engine/scripts/test/toolchain.test.mjs` and `test/gate-sharded.test.mjs`

**Interfaces:**
- `folderHash(dir, { links, skip })` in `lib/browsers.mjs`: with `links`, a symbolic link counts by
  its target; `skip(path)` leaves out a file, never a link. Without them, as before: the
  hashes in `browsers.json` do not change.

**Depends on:** none

**Behaviours:**
1. **`--install` records what it installed on the machine, and nothing in the project.** After it,
   `<state>/keel/mockup-toolchains/` holds one file named by the hash, with `fingerprint`, `files`,
   `installedAt`, `runtime` and `browser`, no path and no project name. `install.json` is not
   written. `--project` then exits 0 and prints `S=`, and does so after the project folder is
   renamed.
2. **`--project` refuses (exit 2) a toolchain with no record.** It prints `the toolchain in this
   project is not one keel installed on this machine, or it changed since` and the install command,
   and no `S=` line.
   - A project that brings a genuine copy of the engine with an `install.json` holding the right
     fingerprint, and no record on the machine.
   - After an install: a changed script, a changed package file, a changed browser file, an added
     file, an added symbolic link, and a file replaced by a link to the same content.
   - After an install: a package's files folded into one whose name spells out the paths it
     replaces, with a backslash or a line break.
   - Not a change: `DEPENDENCIES_VALIDATED`, an empty file Playwright writes when it finds the
     libraries the browser needs, at the install or a later launch. As a link, it is a change.
3. **A toolchain from another engine version still says so,** with the install command: a record
   whose `fingerprint` is not this engine's.
4. **Neither mode goes through a link.** With `.mockup-engine`, or `toolchain` in it, a symbolic
   link, both exit 2 naming it, and nothing where it points is deleted or written. `npm-cache` and
   `npm-logs` are made afresh by an install, so a link there is not followed.
5. **A browser that is not the recorded one, or is missing, leaves no record,** so `--project`
   refuses it. The install still exits 1 on a mismatch and 2 on a missing one.
6. **The project does not choose the packages** (found by the review). With a project `package.json`
   whose `workspaces` names `.mockup-engine/toolchain/scripts`, `--install` installs the engine's own
   packages. When npm leaves anything not as locked, it exits 2 before Playwright runs.
7. **An install that cannot be recorded stops before it downloads,** with the folder it needs. A
   record that cannot be read counts as none.
8. **The toolchain loads no package from the project** (found while building this: a hash of the
   toolchain does not cover what node finds in the folders above it). With
   `<project>/node_modules/bufferutil` planted, neither `--install` nor any script that loads
   Playwright runs it.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/toolchain.test.mjs)` exits 0 with
`fail 0` and `skipped 0`, and `tests/validate-citations.sh` exits 0.

- [x] **Step 1.1: Build it test first** Note: red first: 4 of 15 for the record, 1 of 16 for the planted package, then 4 more after the review; every mutant of the decision lines killed; a real install into a scratch project ran inventory, quality-check and a baseline capture, changed no hashed file, and passed the preflight again
  Write one case per example and watch each fail for the reason named, then the code, then the
  documents. Break each decision line once and see a test fail. Then install for real into a scratch
  project, run a check from it, and run `--project` again: it must still pass.
- [x] **Step 1.2: Hand over** Note: routing: inline; Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; suite: pass at tree 0bbd8b49
  Stage the named paths and stop for the review. Then commit with `git commit -s -m
  "fix(mockup-engine): the toolchain is trusted by a record the project cannot supply"`, run the
  suite, and record its tree here.
