# A mockup's code runs only in the browser Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** no script runs a mockup's JavaScript inside node. `inventory`, `import-mockup` and the
sign-off's contract check read `data/fixtures.js`, `strings/*.js`, `components/Icon.js` and
`components/AppLayout.js` through `node:vm`, which node documents as no security boundary: code in
one of them reaches `process`, and the machine. Found by the review of
`2026-12-28-toolchain-record.md`.
**Stories:** none, short path: fixes come before the ship (Bernard, 2026-12-28)
**ADRs:** ADR-0025 (this change)
**Architecture:** one child process, `lib/mockup-code.mjs`, opens an empty page in the pinned browser
with no network, evaluates the files there and prints JSON. Its callers stay synchronous
(`readMockupCode` in `lib/fixtures.mjs` starts it), so no caller of `signoffStatus` changes.
**Implementer routing:** inline, by the coordinator. The independent review is one `keel-reviewer`
pass over this change and the re-review of `2026-12-28-toolchain-record.md` together.
**Suite checkpoints:** at the end
**Suite start:** pass at tree 64cb41e; the engine suite was green at 729 of 729 on the toolchain fix
before its review
**Commits that ask:** none (no step stages a `hard_block_paths` path)
**Delivery:** pull-request, with the rest of this branch
**Concurrent batches:** none.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint
  `shellcheck -x bin/keel bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch hooks/sensitive-guard hooks/done-guard hooks/review-guard`.
  Typecheck, format and build are `null`.
- The suite runs with `KEEL_REQUIRE_MOCKUP_ENGINE=1`. Shellcheck covers no `.mjs`.
- No em dash or en dash anywhere. Never `git add -A`. Stage named paths only.
- A change to shipped behaviour adds its own line under `## Unreleased` in `CHANGELOG.md`.
- `docs/standards.md`: prose wraps at 100 columns. Examples use generic names.

### Task 1: The browser reads them

**Story:** none, short path (review of 2026-12-28)
**Files:**
- Create: `lib/mockup-engine/scripts/lib/mockup-code.mjs` and
  `docs/decisions/ADR-0025-a-mockups-code-runs-only-in-the-browser.md`
- Modify: `lib/mockup-engine/scripts/lib/fixtures.mjs`, `lib/mockup-engine/scripts/inventory.mjs`,
  `lib/mockup-engine/scripts/import-mockup.mjs`,
  `lib/mockup-engine/templates/sample-backend/backend.config.mjs`,
  `lib/mockup-engine/templates/sample-backend/README.md`,
  `skills/convert-mockup/references/sample-backend.md`,
  `skills/convert-mockup/references/stacks/react-vite.md`,
  `skills/convert-mockup/references/stacks/react-vite-patterns.md` and `CHANGELOG.md`. The comments
  that said "No browser" too: `check-config.mjs`, `lib/signoff.mjs`, six test files,
  `skills/mockup/references/mockup-config.md` and `skills/mockup/references/step-detail.md`
- Test: `lib/mockup-engine/scripts/test/mockup-code.test.mjs`

**Interfaces:**
- `readMockupCode(reader, input)` in `lib/fixtures.mjs`: `reader` is `fixtures`, `shapes`, `icons`,
  `nav` or `strings`; returns the value or throws an Error with the reason.

**Depends on:** none

**Behaviours:**
1. **Code in any of the four files reaches nothing of node's.** With
   `this.constructor.constructor('return process')()` or an `import()` rejection's constructor used to
   write a file, in each file, no file is written, by `import-mockup`, `inventory` or `signoff`. Nor
   does a request leave the page, by WebRTC either: the page gathers no address to send from. (The
   re-review of 2026-12-28 found UDP leaving some reads as the browser closed, which the first test
   could not see.)
2. **An honest mockup gives what it gave.** The engine's own fixtures for `import-mockup`, `inventory`
   and `signoff` give the same output byte for byte.
3. **A value that is not plain JSON is still refused by name,** such as
   `FIXTURES.rows[0].when: not plain JSON (a function, undefined, Date, NaN or class instance)`, and a
   file that throws or does not parse is still reported with its message.
4. **`node:vm` is used nowhere,** held by a test over the scripts, the templates and the skills.
   Added by the re-review, 2026-12-28: code that asks first whether `localStorage` or
   `sessionStorage` is there is answered no, as before this change, and an error with no message is
   still named.
5. **What a skill hands an app runs none of it either** (found while building). The sample backend
   seeds from `seed/fixtures.json`, and the React reference's format test compares with answers
   recorded in the browser. Both documented commands run on the starter mockup.

**Done when:** `(cd lib/mockup-engine/scripts && node --test test/mockup-code.test.mjs)` exits 0 with
`fail 0` and `skipped 0`, and `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/test-mockup-engine.sh` exits 0.

- [x] **Step 1.1: Build it test first** Note: each case watched failing for its reason; every decision line broken once and caught; the two documented commands rerun on the starter
  Write one case per example and watch each fail for the reason named, then the code, then the
  documents. Break each decision line once and see a test fail.
- [x] **Step 1.2: The re-review's findings, test first** Note: each case watched failing for its reason; the decision lines broken once and caught (three crash rethrows were not, see 1.3 of the names plan); in alternating runs a datagram left 13 of 40 reads before and 0 of 40 after, and 32 other ways out held
  WebRTC over UDP, guarded storage, an error with no message, and a test for each behaviour the
  re-review could break unseen.
- [x] **Step 1.3: Hand over** Note: routing: inline; Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; suite: pass at tree 0bbd8b49
  Stage the named paths and stop for the review. Then commit with
  `git commit -s -m "fix(mockup-engine): a mockup's code, names and links reach nothing outside it"`,
  one commit with `2026-12-28-mockup-names.md` because `import-mockup.mjs` holds both. Run the
  suite, and record its tree here.
- [x] **Step 1.4: The code review of the pull request, test first** Note: each case watched failing, and each decision line of the reader, the stop and the previews rule broken once and caught; Linux, Node 24; not witnessed: macOS, Windows; suite: pass at tree df3634f1
  Six findings, 2026-12-30, over the whole branch but `lib/sheets.mjs`. Each case is watched failing,
  then the code, then the documents:
  1. A mockup's script that never ends held `inventory`, `import-mockup` and the sign-off for good,
     and its browser went on after the command was stopped (`lib/mockup-code.mjs`, security).
  2. `check-mockup` stopped left the checks it had started running (`lib/check-pass.mjs`).
  3. The spill check missed a menu that a step opens and the page closes on a resize. Loading every
     screen with steps at each width was tried first: it took a copy of the starter from 7s to 29s,
     against FR-02 and NFR-01. So only a screen that is seen to have lost what its steps opened is
     loaded again.
  4. A path from the root, or through `..`, passed both rules on `previews/` (`underPreviews`,
     `lib/screens.mjs`).
  5. `direction.mjs` recorded a primary colour that is not `#rrggbb` as red.
  6. A font held as `data:` was reported as not loaded.
