# A mockup's names and links stay inside it Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** a name a mockup supplies is never a path, code or a prototype. Two are today. A locale
code in `strings/*.js` becomes a file name and part of the generated modules, so `../../x` is
written outside the app and a line break puts code in it. A message key such as `__proto__.x`
changes every object in the running script. Found while building
`2026-12-28-mockup-code-in-the-browser.md`. Its review added three: the page can hide a bad code
from the check, the import and the sign-off still follow a planted link, and a record in an app can
make `vendor-library` remove a file outside its copy. The names of screens, states and viewports are
already refused when they hold a separator (`screenProblems`, `2026-12-28-planted-links.md`).
**Stories:** none, short path: fixes come before the ship (Bernard, 2026-12-28)
**ADRs:** ADR-0025 (what comes back from the page is the mockup's to choose), ADR-0026 (a mockup is
opened in one place)
**Architecture:** each is fixed where the name is turned into something else: `readStrings` and
`nestMessages` in `import-mockup.mjs`, one look through the mockup before any command reads it
(`openMockup` in `lib/fixtures.mjs`), and `plantedLink` in the scripts that write.
**Implementer routing:** inline, by the coordinator. One `keel-reviewer` pass covers this change
with the two other plans of 2026-12-28 it came out of.
**Suite checkpoints:** at the end
**Suite start:** as `2026-12-28-mockup-code-in-the-browser.md`
**Commits that ask:** none (no step stages a `hard_block_paths` path)
**Delivery:** pull-request, with the rest of this branch
**Concurrent batches:** none.

**Second review (2026-12-28):** the re-review found that the sign-off still read, hashed and froze
through a link, and that `inventory` read through one into its report. Bernard chose to fix every
finding on this branch, then have one more review of these fixes alone. The rule he accepted: the
sign-off and `inventory` refuse a mockup with any link that leads out of it, so a mockup that shares
assets that way has them copied in first. Building it found three more of the same kind: a linked
`mockup.config.json` put a whole outside file in the report, a link that stays inside was frozen as
a link back to the original mockup, and `split-css` copied a linked sheet into the app.

**Fourth review (2026-12-28):** the reviewer chained two reads that had missed their own check.
Bernard chose one check where a mockup is opened over a check at each read, and asked for the work
to go on until nothing is left open. It replaces the rule of the second review: any link that leads
out stops every command, wherever it is. After the fifth review, so does one that leads nowhere.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/{name}`, lint `shellcheck -x bin/keel
  bin/keel-fleet lib/*.sh lib/harness/*.sh tests/*.sh tests/evals/run.sh tests/evals/stage.sh
  tests/evals/gate.sh tests/evals/isolation-check.sh hooks/session-start hooks/context-watch
  hooks/sensitive-guard hooks/done-guard hooks/review-guard`. Typecheck, format and build are
  `null`.
- The suite runs with `KEEL_REQUIRE_MOCKUP_ENGINE=1`. Shellcheck covers no `.mjs`.
- No em dash or en dash anywhere. Never `git add -A`. Stage named paths only.
- A change to shipped behaviour adds its own line under `## Unreleased` in `CHANGELOG.md`.
- `docs/standards.md`: prose wraps at 100 columns. Examples use generic names.

### Task 1: The names and the links

**Story:** none, short path (found 2026-12-28)
**Files:**
- Modify: `lib/mockup-engine/scripts/import-mockup.mjs`,
  `lib/mockup-engine/scripts/lib/fixtures.mjs`, `lib/mockup-engine/scripts/signoff.mjs`,
  `lib/mockup-engine/scripts/vendor-library.mjs`, `lib/mockup-engine/scripts/lib/report-files.mjs`
  (a comment) and `CHANGELOG.md`
- Modify, second review: `lib/mockup-engine/scripts/lib/signoff.mjs`,
  `lib/mockup-engine/scripts/inventory.mjs`, `lib/mockup-engine/scripts/split-css.mjs` and
  `skills/mockup/references/signoff.md`
- Modify, third and fourth reviews: `check-behaviours`, `check-config`, `check-mockup`, `direction`,
  `dom-oracle`, `merge-shards`, `perf-budget`, `quality-check`, `spill-check` and `visual-diff`,
  each `lib/mockup-engine/scripts/<name>.mjs`; `lib/serve.mjs`, `lib/target.mjs` and
  `lib/mockup-code.mjs` there; and `skills/convert-mockup/references/stacks/react-vite-patterns.md`
- Modify, fifth review: `lib/mockup-engine/scripts/lib/screens.mjs` and
  `lib/mockup-engine/scripts/gate-sharded.sh`
- Create, sixth review: `lib/mockup-engine/scripts/lib/sheets.mjs` and its
  `lib/mockup-engine/scripts/test/sheets.test.mjs`
- Modify, thirteenth and fourteenth reviews: `skills/mockup/references/mockup-conventions.md`, and
  in `skills/convert-mockup/references/` `design-frameworks-fallback.md`, `existing-repo.md`,
  `stacks/vue.md` and `step-detail.md`
- Create, fourth review: `lib/mockup-engine/scripts/test/open-mockup.test.mjs` and
  `docs/decisions/ADR-0026-a-mockup-is-opened-in-one-place.md`
- Test: `import-strings`, `import-mockup`, `signoff`, `signoff-lib`, `signoff-cli`, `inventory`,
  `split-css`, `vendor-library`, `open-mockup`, `serve`, `target`, `mockup-code`, `report-files`,
  `check-mockup`, `diff-guards`, `gate-sharded`, `diff-backlog` and `spill`, each
  `lib/mockup-engine/scripts/test/<name>.test.mjs`

**Depends on:** none

**Behaviours:**
1. **A locale code that is no locale code is refused, with nothing written.** `../../../../out` and
   `en'\ncode//` exit 1 with `strings: "<code>" is not a locale code`; `en`, `en-GB`, `zh-Hant-TW`
   and `en_GB` import as before.
2. **A message key changes no object but its own.** `__proto__.x` and `constructor.prototype.x`
   leave `({}).x` undefined, and an honest `actions.constructor` imports.
3. **A page that lies about its codes gains nothing.** With `Array.prototype.push` or `toJSON`
   replaced so that `../../../../out` is missing from the list, and that code as the config's
   default locale, no `out.ts` is written.
4. **No link leads out of the mockup.** `assets/tokens.css` linked to a file elsewhere makes the
   import exit 2 with `assets/tokens.css leads outside the mockup through a symbolic link`, and a
   linked `docs/` makes the sign-off exit 1 with nothing written. A link that stays inside works.
5. **A vendored copy is written and removed only inside itself.** A record naming
   `../../../notes.txt`, or a link in the copy, exits 1, and `notes.txt` stays.
6. **The sign-off freezes only the mockup's own files, as files.** With `assets/img`, the contract
   or `mockup.config.json` linked to something elsewhere, `signoff` exits 1 naming the link, and
   nothing is written or frozen; a round signed before is no longer valid while the link is there. A
   link that stays inside is frozen as the file it leads to.
7. **Every command given a mockup stops at a link that does not lead to something inside it**,
   before it reads or writes anything, and names it: exit 2, and `signoff` 1. `gate-sharded.sh`
   stops before it empties `OUT`. It is found wherever it is and however it is spelled
   (`docs/inventory-accepted.JSON`, `previews/`, `.mockup-engine/`, `node_modules/`). A command that
   takes a mockup and is not in the test fails it.
8. **No check quotes a file outside the mockup**, through a link or from a `target.path` whose
   `package.json` does not parse. A file the caller names elsewhere is still read.
9. **A page reads nothing the checks wrote.** `/.mockup-engine/a.log` is a 404, by its path, in
   another letter case, through a link in the mockup, and when the mockup came with its own
   `.Mockup-Engine/`. An honest `..img/` is served.
10. **What cannot be followed is refused by name**, by every command: a link that leads nowhere,
   one back to the mockup's own folder, and a name that is not UTF-8 text. So is a record with no
   list of rounds, by `signoff`. A file or a record that cannot be read is still a crash (exit 2).
11. **A config's page stays in the mockup.** `../x.html`, `/../x.html` and `pages/x/../../../x.html`
   are refused by name, by `check-config`, `signoff`, `dom-oracle`, `quality-check` and
   `visual-diff`; `pages/../index.html` and `..pages/a.html` are not. `spill-check` and `inventory`
   get the server's 404 for it, and fail.
12. **A stylesheet handed to an app names only what goes with it, and no class in the mockup's text
   names a file but a plain one.** `import-mockup` and `split-css` exit 1, writing nothing, and
   `check-config` and `signoff` exit 1, on a path that leaves `assets/`, however it is written, on a
   script, on a path after a package's name in `@plugin`, on an `@import` of a sheet that is not
   copied beside it, on `tailwindcss` without `source(none)`, on CSS that is not on the reader's
   list, and on `bg-[url(../../x)]`, or a class that calls a function not on the list, in any file
   but a `.css` that Tailwind would scan, a picture too, or in what the import writes. There
   Tailwind 3 is asked as well as 4. So do the two commands that write a mockup's answers into an
   app as JSON. The import exits 1 as well on a package that the app's `package.json` does not have.
   `@import "./tokens.css"`, `@source "../components"`, `@plugin "@scope/name"`, `content: "/"`, a
   grain texture in a `data:` url and a remote url pass.
13. **A walk ends.** `signoff` refuses by name a link inside to a folder it is in, and links that
   lead to more than 10,000 files. Every command refuses a named pipe by name. A folder reached by
   two links is not a circle.
14. **A merge opens no file a shard's report names,** and `merge-shards` opens its mockup in all
   four forms.

**Done when:** `node --test` in `lib/mockup-engine/scripts` over the test files above exits 0
with `fail 0`, and `KEEL_REQUIRE_MOCKUP_ENGINE=1 tests/test-mockup-engine.sh` exits 0.

- [x] **Step 1.1: Build it test first** Note: each case watched failing for its reason; every
  decision line broken once and caught Write one case per example and watch each fail for the reason
  named, then the code, then the changelog line. Break each decision line once and see a test fail.
- [x] **Step 1.2: The second review's findings, test first** Note: each case watched failing for its
  reason, or its check broken once and caught; the re-review's attack scripts rerun and refused
  Behaviours 6 and 7, and a test for each check the re-review could remove unseen: a sibling folder
  such as `m-evil`, a linked `.vendored.json`, and a locale code with a line break before a path.
- [x] **Step 1.3: The third review's findings, test first** Note: the reviewer's log attack sent
  outside text before and nothing after, with either fix alone; the decision lines broken once and
  caught, but for four guarded reads the fourth review found with no test; step 1.4 removes them
  Review of tree 121ee2f2, 2026-12-28. Blocking: `check-behaviours`, `visual-diff` and
  `check-config` read a linked `docs/*.json` or config, and the parser's message put a piece of it
  in a log under `.mockup-engine/`, which a page of the same run fetched. Also: a dangling link
  crashed the sign-off and hid its other refusals; a link out in `previews/` crashed it for a round
  under rule 1 or 2; no test held the crash rethrows; "opens no port" is false (it gathers no
  address and sends nothing); the documents promised more than the files the freeze covers; the
  frozen copy lost the executable bit; a link to the mockup's own root was called outside; a header
  line was not wrapped.
- [x] **Step 1.4: The fourth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree acb4e168, 2026-12-28; the full suite was green on it. Bernard chose one check where
  a mockup is opened over a check at each read (ADR-0026). Blocking: `serve.mjs` compares the name
  `.mockup-engine`, so a mockup's own `.Mockup-Engine` is served on macOS; `inventory` reads
  `docs/inventory-accepted.json` unchecked. Done, each with a test:
  - `openMockup` and `linksOut` in `lib/fixtures.mjs`, called by every command (`signoff` uses
    `linksOut`, exit 1); then plain reads in the commands, `readNamedFile` and `inventory`'s own
    `manifest` call and `readMockupFile` gone. The first build left out the top-level `.git` and
    `node_modules`; an automated review reached outside through `assets` linked to `node_modules/a`,
    reproduced twice, so nothing is left out.
  - `serve.mjs`: by real path, in any spelling (`.Mockup-Engine`, U+212A for `k`), and an honest
    `..img/` is served.
  - `insideMockup`: only ENOENT, ELOOP and ENOTDIR mean "leads nowhere"; anything else is a crash,
    and so is a `docs/signoff.json` that cannot be read.
  - `signoff` on a record of `{}` refuses by name beside its other refusals.
  - `lib/target.mjs`: a `package.json` that does not parse is not quoted.
  - `lib/mockup-code.mjs`: `localStorage` and `sessionStorage` can be assigned.
  - `react-vite-patterns.md`: its script opens the mockup with `openMockup`.
  - Documents: `CHANGELOG.md`, `signoff.md` item 6, the headers, behaviours 4 and 6 to 10 and the
    Files list here.
- [x] **Step 1.5: The fifth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree bcd2ed76, 2026-12-28; the full suite was green on it. Blocking: the look through
  the mockup passed what it could not resolve. On Linux a folder whose name is not valid UTF-8 could
  not be opened by the name node gives it, so the link out in it was never seen; a link into a macOS
  resource fork, a long chain on musl and `/dev/stdin` fail `realpath` and still open. And
  `dom-oracle` read a `screens[].page` that leaves the mockup by `..`. Done, each with a test:
  - `openMockup` refuses every link that does not lead to something inside the mockup: out, nowhere,
    or back to the mockup's own folder. A name that is not text is refused too.
  - `screenProblems` refuses a page outside the mockup, so every script that checks the screens
    does.
  - `gate-sharded.sh` opens the mockup before it empties `OUT`.
  - The headers of the ten scripts that did not say so name the refusal.
  Kept as it is: a file the person names with no mockup given is read as named (ADR-0026).
- [x] **Step 1.6: The sixth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree d4cd11e8, 2026-12-28; the full suite was green on it. Two findings were shown by
  running them, and 1 and 9 block. Done, each with a test that failed first:
  1. `screenProblems` tested the page alone and `dom-oracle` reads `join(mockup, page)`, so
     `/../x.html` passed. Test `join('.', page)`, the path that is read.
  2. No test ran a script on a page outside: run `dom-oracle`, `quality-check` and `visual-diff` on
     one, each exit 2 by name.
  3. `merge-shards diff` and `app` took `--mockup` and never opened it: open it once in `main`, for
     all four. They also read the expected-diffs file that a shard's `report.json` names: the shard
     writes its entries (`shard.expectedDiffs`) and the merge opens no file a report names. A real
     shard run is merged in both modes in `diff-app-shard`.
  4. `serve.mjs` threw on `/index.html/..namedfork/rsrc` (macOS, no link needed): 404 for what it
     cannot place.
  5. A link inside to a folder it is in (`assets/img/up` to `..`) sent the sign-off's walk round
     until ELOOP: `manifest` refuses it by name, two links that lead to each other included.
  6. `signoff` looks at the links before it looks for the config.
  7. `spill-check` said `0 spills` for a page that is not there: a LOAD row, exit 1.
  8. A named pipe in a mockup hung the sign-off: `linkProblems` refuses one by name. Not a socket,
     which git's file monitor keeps in `.git/`.
  9. A stylesheet the import copies was the app's build's to follow. Shown with Vite 8.4.4: a
     relative `@import`, an absolute `url()` and an `image-set()` string each put a file from
     outside in `dist/`. Shown with the Tailwind 4.3.4 CLI: `@plugin "./evil.mjs"` ran in node, and
     `url(evil.mjs)` had made the import copy it. On `main` too. The rule is in ADR-0025; it is one
     function in `lib/`, used by `import-mockup --only css` and by `split-css`, whose modules a
     build follows as well (`composes: x from "../../x.css"`).
     The first form of it read a path as one build does, and attacks on it before the review passed
     (`@plugin x./evil.mjsx`, `@import "./x.svg"`, `url(a.png?/../../x.png)`), so it lets through
     only plain forms. Steps 1.7 and 1.8 replace it.
- [x] **Step 1.7: The seventh review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree 9cd7345d, 2026-12-28; the full suite was green on it (779 engine tests). Items 1 to
  8 of step 1.6 held. The stylesheet rule did not: it searched for paths, and builds do not agree on
  where a rule, a comment or a function name starts. Each was shown with a real build. Done, each
  with a test that failed first:
  1. `lib/sheets.mjs` is a strict reader (ADR-0025): the sheet is cut into tokens, each construct is
     on a list, and anything else is refused with its line. It closes: webpack's `!!loader!file` in
     a `url()` (ran a script on Next 15 and 16); `@plugin\../../x.mjsx;`, `\/*` and `url (x")`
     hiding an at-rule (ran a script); `xurlx(../x.png)` and `url.x(` in css-loader;
     `theme(--u)rl(`, `--value([*])rl(` and `@source inline("{u,x}rl(...)")` in Tailwind; `@value`
     as a macro; `url(@/../../assets/u.png)`; and a script named `evil.png` in `@plugin`.
  2. Found while fixing it: Tailwind makes CSS of any text it scans, so with a plain
     `@import "tailwindcss"`, `class="bg-[url(../../../notes.txt)]"` in a page of a mockup kept in
     the app's folder put that file in `dist/`, and so did the same text in the generated strings
     with `@source "../locales"`. So the mockup's own sheet needs `source(none)`, and
     `handOverProblems` reads every file Tailwind would scan for such a class, and the import each
     module it writes. What Tailwind scans was asked of Tailwind 4.3.4 itself: any extension but a
     short list, linked folders and `Node_Modules`. The eighth and ninth reviews corrected what is
     read.
  3. `split-css` reads each module's final text before any is written.
  4. Honest sheets that were refused pass: the inside of a quoted `data:` URL, a `url()` in a
     comment between rules, `@custom-variant x (&[href^="/"])`. `check-config` and `signoff` report
     what the import would refuse.
  5. On Windows `path.join` gave backslashes, so every `url()` was refused and `..\x.html` passed as
     a page: `posix` is used, and the reader joins nothing. Not run on Windows.
  6. `manifest` took 87 s on 18 folders that each hold two links to the next: it refuses by name
     past 10,000 files reached through links, in about two seconds.
  7. The reader stops at 20 problems (a sheet of 1.3 MB with 100,000 took 158 s to report).
  8. Random input the rule accepts was put through the builds themselves, which found five more
     ways, each with a case now: `@apply bg-[theme(--i)/**/-set("../x.png"_1x)]`; a comment left
     open in a class, `bg-red-500/[/**/rl(../x)u/*]`; a class whose plain `url()` was cut out of the
     text the rule reads; `[@container_style(--x:url(../x.png))]:flex`, which Turbopack and
     Lightning CSS follow; and two classes that make a comment between them, `[--a:u/theme(--zz,*)]`
     and `[--b:theme(--zz,2*)/rl(../x.png)]`. The last is why a value may not start or end with `/`
     or `*` (ADR-0025).
- [x] **Step 1.8: The eighth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree c23a527c, 2026-12-28; the full suite was green on it. Nine findings blocked, shown
  with Next 16, Vite 7 and 8 and Tailwind 4.2 and 4.3. The class rule searched for bad text, so it
  is now a list of the functions a class may call (ADR-0025). Done, each with a test that failed
  first:
  1. `@plugin "web/mockups/m/assets/evil.mjs"` ran a script in a workspace: a package's name, with
     no path. An `@import` may name one `.css` file at a package's top.
  2. `bg-(--x,url(../x.png))` was not read at all: the `(` forms of a class are.
  3. `urlx(../x.png)`, `[--1:url(../x.png)]` and `xurl('data:a/b,url(../x.png)')` in a class passed.
  4. A folder `x.png/`, a file `.css` and a file `node_modules` were skipped, and Tailwind scans
     them. Asked again of its scanner, by 635 names: none it reads is skipped.
  5. The recipes that write `tests/mockup-oracle.json` and `seed/fixtures.json` did not read them
     for classes. Both were run on the starter mockup, honest (exit 0) and hostile (exit 1).
  6. `type("x, ../../x.png ,y")` in an `image-set()`, and `url("data:image/svg+xml,url(../x.png)")`
     in one, had Vite open the path: a plain type, and no data in an `image-set()`.
  7. A comment after a block in a custom property hid a `url()`: no block there.
  8. `@source inline("[background:u/*x]")` opened a comment: no `*` in the list.
  9. Four lines of the rule could be weakened unseen, and some shapes took longer than their length:
     a word of more than 1,000 characters is refused.
  10. Found while running it again: a remote address was trusted by its start. Tailwind opened
      `@import "//tmp/x.css"` from the root of the disk, and Vite `url("HTTPS://x/../../../o.png")`
      as a path. An address is in lower case, with no `..`, and an `@import` needs its `https:`.
      Every random run had held such a path for safe, so they were corrected and made again.
  Random input found no way through that rule, and the ninth review found six: its generator had not
  written them. A theme value that names itself (`--s: theme(--s)`) hangs Tailwind, which publishes
  nothing, so it is not refused.
- [x] **Step 1.9: The ninth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree faa73f95, 2026-12-28; the full suite was green on it (785 engine tests). Six
  findings blocked, each shown with Next 16 or Vite 7. Done, each with a test that failed first:
  1. `bg-[url(#a),url+(../x.png)]`, `url\_(`, `url\,(` and a name of more than 40 characters passed:
     the whole name is read, back to a real separator (ADR-0025).
  2. `theme(--url).(../x.png)` in a sheet: no bracket after what Tailwind writes without a
     separator between.
  3. `u/theme(--zz,)*x` opened a comment: no empty fallback, and no empty value in `@theme`, where a
     comment alone did the same.
  4. `@source "../components/.{.,x}/.{.,x}/private"` left the app: a brace holds plain names.
  5. `supports( source(none))`, or a tab before `source(none)`, had Tailwind scan the whole app:
     the import of Tailwind's sheet is held to one plain form.
  6. `@import "mockup/evil.css"` read an unchecked sheet of the mockup in an app with a `baseUrl`: a
     package is not a folder on the mockup's path. The same is asked of `@plugin` and `@config`.
  7. An app whose sheet has `@source "../../mockups/**/*.{html,js}"` reads `.mockup-engine/` for
     all its `.gitignore`: it is read, but for the engine that is running. Asked again of Tailwind
     4.2.2, 4.3.3 and 4.3.4 with 31 ways to write such a line: `.lock` and `.log` files and the
     files directly in `.git` and `node_modules` are read by some, so by the engine too. What the
     checks had left in 20 mockups on this machine raised one false alarm, in a git store kept
     there.
  8. Two shapes of a class took 90 s: a class with a function's name of over 100 characters is
     refused before the name is read.
  9. Google Fonts' address of a variable font has `14..32` in it: a `..` is refused where no letter
     or digit follows it. Its opposite was found then: `https://x/a%2f..%2fb.png` is refused.
  10. Ten CSS functions that name no file are on the list too (`ray()`, `shape()` and the like).
  11. Found while fixing it: a plugin may open what an option names, so a plugin's options hold no
      path and no function.
  12. Found by a new random run that asks Tailwind what each `@import`, `@tailwind` and `@source`
      line scans: `layer(a) layer source(none)` had it scan the whole app, so a `layer` stands
      first, once.
  Random input that the rule accepts, against what the builds make of it, 2026-12-29: 14.4 million
  classes, 10.4 million sheets, 442,000 themes, 249,000 builds of a sheet with classes, 91,000
  `source()` lines (274,000 builds in three versions of Tailwind) and 1.5 million paths. None got
  through, and the tenth review found five that these runs could not have written (step 1.10).
  With the generator the ninth review broke the last rule with, that rule leaks 12 times within
  30 s, and this one not in 32 minutes. Three edits came after most of these runs: one refuses more
  (`..%2f`), and two drop a part that changed nothing when it was broken. The `source()` lines were
  run on the rule as it stands. The first run of themes had accepted nothing, for its own first
  lines are now refused: it was corrected and made again.
  303 broken lines of the rule, 303 caught. Hostile shapes of 400,000 characters take under a
  second. False alarms as before: 52 of 1,441 published sheets and 22 of 137,258 texts. The ninth
  review's attacks were made again from `check-config` to the import: refused, and nothing written.
  Not run: Windows, Rspack.
- [x] **Step 1.10: The tenth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree 988ac99a, 2026-12-29; the full suite was green on it (786 engine tests). Six
  findings blocked, each shown with Next 16 or Vite 7. Done, each with a test that failed first:
  1. `/*{} @plugin "../../mockups/m/assets/evil.mjs"; \*/` ran a script: Tailwind up to 4.3.3 reads
     on past `\*/`. A comment does not end so, nor hold `@plugin` or `@config` with a quoted name.
  2. Folders called `_cacache` were passed over, and Tailwind reads them. They are read, and the
     engine's install removes npm's cache, whose text raised false alarms.
  3. `bg-[color-mix(in_oklab,url_50%,currentcolor)(../../o.png)]`, and the same in a sheet:
     Tailwind writes an argument where a `color-mix()` or a `var()` stood, as it does for `theme()`.
  4. `content: "\75rl(../../o.png)"`: the optimiser undoes the escape, and Vite looks into strings.
     So strings and classes are read with their escapes undone.
  5. `url('data:image/svg+xml,<svg fill="url(../../o.png)"/>')`: Vite looks through both quotes.
  6. `rgb(205 133 63)rl(../../o.png)`: the optimiser writes `perurl(`, which css-loader follows. No
     name stands directly after a function.
  7. A second rule, for five reviews in a row had each found one more way to put a `url(` together:
     no part of a path that leaves its folder stands anywhere else in a sheet or a class (ADR-0025).
  8. The documents said that no way through was left. They say now what the runs can show.
  9. `@custom-variant any-hover (@media (hover: hover));` was refused, and passes.
  10. Found by a new random run, half of it with paths the second rule does not see, so that the
      first is tried alone: `bg-linear-[]x)...]`, for Tailwind reads on past an empty bracket;
      `[--x:url(#g),color-mix(...)*(x)]`; `--color-url: url`, which Tailwind writes before a
      bracket, so the bare word is no value; and `[--x:url(#g)rl&<('x')]:flex`, a property written
      as a variant, whose own name in the selector css-loader reads as one with its value.
  11. Found by breaking each line: `%2f` before a long word passed the second rule.
  Random input that the rule accepts, against what the builds make of it, optimised too, 2026-12-29,
  on the rule as it stands: 11.9 million classes, 3.7 million sheets, 179,000 themes, 151,000 builds
  of a sheet with classes, 202,000 `source()` lines (607,000 builds in three versions of Tailwind)
  and 776,000 paths. None opened a file outside. Of those, 6.9 million classes and 787,000 sheets
  had only paths the second rule does not see: the first rule alone let no build open one. With the
  parts of the first rule that look for names taken out, the second alone let none of 4.3 million
  classes and 832,000 sheets open a file outside. The same generator got past the rule of the tenth
  review 12 times within 20 s. It writes what the reviews found, and the eleventh review found two
  ways through that it could not have written (step 1.11).
  452 broken lines of the rule, 452 caught. Hostile shapes of 400,000 characters take under a
  second. 52 of 1,441 published sheets are refused, as before, and 42 of 137,258 texts, none for a
  class someone wrote. The attacks of the ninth and tenth reviews were made again from
  `check-config` to the import: refused, and nothing written. Not run: Windows, Rspack.
- [x] **Step 1.11: The eleventh review's findings, and Tailwind's own code read, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Two findings blocked, each shown with a real build. As every review had found one more way, the
  code of Tailwind 4.2.2 to 4.3.4, css-loader and Vite was then read for each place where text is
  replaced, joined or dropped, and that found more. Done, each with a test that failed first:
  1. `shadow-[0_0_u$'rl$'(...)]`: Tailwind 4.2.2 puts a shadow's colour in with a replacement where
     `$'` stands for the text after it, so `url(` and `../` come out of parts. No `$'`, `$&`, `$$`
     or `` $` `` stands in a class or a sheet, but at the end of a string that is a whole value.
  2. `bg-[+url(_/abs/o.png)]`: a `_` is a space in any function but one named `url` alone, and Vite
     trims it. A class's path is read both ways, and `url(` counts as one where nothing touches it.
  3. Found by reading: `--x: theme(--u /* ) \75rl(../../o.png) */)`. In a custom property a comment
     is text to Tailwind, its bracket closes the function, and the path stands outside the comment.
     It published on both versions. A comment in a custom property holds plain words alone.
  4. Found by reading: Tailwind cuts a value at the first `!important`, in a string or a bracket
     too, and what was to be closed after it stays open. It stands at the end of a value alone.
  5. Found by reading: Tailwind up to 4.3.3 drops what is before a bracket that closes nothing, as
     in `calc([)x])`. A class with one is refused.
  6. The second rule did not read every place: a class without a bracket, a string in `[`, `file:`
     and a path from the root after a mark, a comment that holds a path in a function. It does now,
     and an `@apply` is read by the rule for classes too.
  7. Refused in error, and passes: `translate(-50%,-50%)rotate(45deg)`, which optimisers write; a
     name such as `curl` or `data-url`; `calc(var(--w)+(--spacing(4)))`.
  8. A block in a `@plugin` block took quadratic time, and is refused: Tailwind takes none.
  9. `assets/node_modules/a.svg` was copied unread, and is refused.
  Random input that the rule of this step accepts, 2026-12-29: 17.2 million classes, 3.4 million
  sheets, 162,000 themes, 141,000 builds of a sheet with classes, 189,000 `source()` lines (567,000
  builds) and 614,000 paths, and none opened a file outside. Of those, 2.6 million classes and
  996,000 sheets had only paths the second rule does not see. The second rule alone, over 7.7
  million classes and 412,000 sheets, let one through that names no real file. The runs could not
  write what the twelfth review found (step 1.12). 621 broken lines of the rule, 621 caught.
- [x] **Step 1.12: The twelfth review's finding, and what it led to, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree 2ce890b9, 2026-12-29. One finding blocked, shown with Next 16 on webpack. Done,
  each with a test that failed first:
  1. `shadow-[0url~pkg/a.svg_0_~pkg/a.svg,url(#a)]`: up to 4.2.2 the colour goes to the first place
     its text stands, so `0urlvar(--tw-shadow-color, ~pkg/a.svg)` comes out, and css-loader drops
     all before the last `~`. It published a file of a package. No word in a class goes on after
     `url` or `image-set`, and a `~` or a `!` that makes such a path is refused in all places the
     second rule reads.
  2. Found by a random run with that shape: `bg-[url(_data:image/png,~pkg/a.svg)]` and
     `bg-[url(_https://a.example/~pkg/a.svg)]` published the same file with any Tailwind, for a path
     was read without its first `_` alone. It is read as it is written, and neither a `data:` nor an
     address holds a `~`.
  3. Found by building it: `bg-[url(pkg/a.svg)]`. Where the app has no such file, Next with
     Turbopack takes it for a package. A picture's path in a class starts with `./`. A sheet was
     left as it was, for the import copies its pictures beside it. That was not enough (step 1.13).
  Random input that the rule of this step accepts, 2026-12-29, with a generator that writes these
  shapes and leaks within seconds on the rule before: 15.0 million classes, 2.7 million sheets,
  130,000 themes, 106,000 builds of a sheet with classes, 121,000 `source()` lines (364,000 builds)
  and 414,000 paths, and none opened a file outside. Of those, 1.8 million classes and 713,000
  sheets had only paths the second rule does not see. The second rule alone, over 1.1 million
  classes and 318,000 sheets, let none through that names a file outside or a package, but a path
  from the root of one part (`/x`, ADR-0025). It had let `~_p/a.png` through in a class, which is
  closed with a case; 3.7 million classes and 291,000 sheets were run after that, the rest before,
  and the rule only takes less since. 684 broken lines of the rule, 684 caught. The 74 attack
  folders of the last four reviews and of this step were given to `check-config` and the import
  again: 64 refused with nothing written, nine that are empty or name nothing outside, and one in a
  folder under `node_modules` that ADR-0025 says is not read. Of 1,405 sheets on this machine 52 are
  refused and of 137,258 texts 43, none of them new. Not run: Windows, Rspack.
- [x] **Step 1.13: The thirteenth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree 0a6adeae, 2026-12-29. Four findings blocked, each shown with a real build. Done,
  each with a test that failed first:
  1. `image-set("ab, /server.key , cd.png" .5x)`, or a new line before `1x`: Vite and Tailwind cut
     the name at its commas and open the middle one, so the app's own `server.key` was published. A
     name in an `image-set()` holds no comma and no space, and its size starts with a digit after
     plain spaces. No path has a slash after a comma or a space, so that no cut leaves one from the
     root.
  2. `split-css` put `url(zpkg/evil.svg)` in a module two folders from the picture, and Turbopack
     and Vite took it for a package. It copies each picture a block names beside its module now, and
     stops when one is not there. An honest `url(img/x.png)` in a split component had never been
     found.
  3. An app that imports the sheet from another folder: Tailwind leaves a `url()` as it is beside an
     `image-set()`, in a `cross-fade()` and in the text of an at-rule, so `zpkg/evil.svg` was a
     package's again. The import and `split-css` write `./` before each path of a sheet. It is not
     asked of the designer (ADR-0025, H).
  4. `@apply [x1:url(zpkg/evil.svg)]`: a property with a digit, `_` or `.` in its name was not read
     as one. In an `@apply` any name is.
  5. A `~` or an attribute's `../` was let through in the text of any at-rule before a `{`, where a
     `@container style()` holds a value. Only what is a selector is let through.
  6. `[_@container_style(...)]:flex` was read as a selector, and `var(--url_ab)` still let Tailwind
     join a colour to `url`. Both are refused.
  The generator and its judge could not see these shapes: the judge took `.5x` for a size, and a
  path with no `./` for the mockup's own. Both are corrected, and the rule before leaks 12 times
  within a second. Random input on the rule of this step, 2026-12-29: 6.0 million classes, 1.1
  million sheets, 128,000 themes, 107,000 builds of a sheet with classes, 149,000 `source()` lines
  (446,000 builds) and 486,000 paths, and none opened a file outside or took a path with no `./` in
  a sheet. Of those, 4.4 million classes and 698,000 sheets had only paths the second rule does not
  see. The second rule alone, over 685,000 classes and 773,000 sheets, let none through that names a
  file outside, but a path from the root of one part and a package's bare name, as ADR-0025 says.
  752 broken lines of the rule, 752 caught, after 24 that no case held were closed with one or taken
  out. The reviewer's 26 inputs were built again with all four builds, and split components too:
  nothing from outside, and where a picture was taken it was the mockup's own. 100 attack folders of
  the last five reviews and of step 1.12 were given to `check-config` and the import: 83 refused
  with nothing written, 16 that are empty or name nothing outside, and the one of step 1.12 that is
  not read. Of 1,405 sheets 52 are refused and of 137,258 texts 43, none of them new. Not run:
  Windows, Rspack.
- [x] **Step 1.14: The fourteenth review's findings, test first** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the tests were seen failing first by the sessions that wrote them, not again here
  Review of tree 0ee95600, 2026-12-29. Three findings blocked, each shown with a real build. Done,
  each with a test that failed first:
  1. `a@[background:url(../../o.png)]: we answer`: an `@[...]` with a colon and a space after it is
     no variant, and Tailwind takes the class from its `[`. It is read from there now.
  2. `[--a :url(...)]` with a no-break space for the space, and `[-:url(...)]`: names that Tailwind
     takes for a property's and the rule did not. Only the plain spaces and a colon end a name now.
  3. `split-css` put a picture with a class in its bytes in the components' folder, and the mockup's
     own `@source "../components/.../img/*"` had Tailwind read it. An `@source` no longer ends where
     it may name a picture, and every file is read for classes, whatever it is called.
  4. An app's own `@source "../mockups/m/pages/*"` reads pictures as well, and `.scss` is read in a
     folder that an ignore file names. All is read now but `.css`, which the scanner never read.
  5. Tailwind 3 takes `[x1:url(...)]` for a class. What the import writes has no `url()` after a `[`
     in one word now. The mockup's folder is not covered for an app on Tailwind 3 that scans it, and
     ADR-0025 says so.
  6. `split-css` checked only `components.css`. It asks the same as the import, before it writes.
  7. `vue.md` said the copied sheets are byte copies to be compared with `cmp`.
  8. A folder where a sheet names a picture crashed both commands, `split-css` after it had written.
     It is reported as not there.
  9. `split-css` writes over a picture that is there already, as over a module. Kept, and its header
     says so.
  10. 100,000 brackets before a `selector()` took 15 seconds. Each open bracket now says whether it
      is in one.
  Found while closing 4: a third of honest pictures have bytes that look like a class with a
  function in it, and a real mockup was refused 82 times for git objects and a font cache in its
  `.mockup-engine/`, as it was before. In a file that is not UTF-8 a word counts only with what a
  build follows in it. The generator could not write an odd property name or text beside a class. It
  does now, and the rule before leaks 12 times in 20 seconds.
  Found while proving the tests: a class whose shadow has a name of more than 35 letters was not
  seen in the bytes of a picture, and the speed cases measured the clock, so a busy machine could
  fail them. They measure the process's own time now, 0.5 seconds of 1.5 for the slowest.
  Found by reading the new part as an attacker would: in the bytes of a picture a name with a
  comment in it was not seen, `bg-[ur/**/l(...)]`, nor one that `[a:ur/*]` starts and `[b:*/l(...)]`
  ends, nor a shadow after a variant. The generator splits names so now, over one to four classes,
  and the rule before leaks at once. A first cure looked for the last part of a name and refused a
  real mockup for 7 screenshots in its reports. This one looks for the first part, and refuses none.
  Shown: the review's folders through `check-config`, the import and `split-css`: exit 1, nothing
  written. Random runs on the final rule, with those of classes, bytes, Tailwind 3 and `@source`
  also made without the new part of the rule, which leaked at once: 12.7 million classes built by
  Tailwind 4.2.2, 4.3.3 and 4.3.4, 48 million more read as bytes, 358,000 built by Tailwind 3.4.17
  from what the import writes, 2.9 million sheets, 53,000 `@source` patterns against the real
  scanner and 13.9 million paths: no leak. All 829 broken lines were caught before the rule for
  bytes changed, and all 134 of the parts changed in this step after it; the run of all 853 on the
  last version was stopped before it ended. Honest input, against the rule before: no more refused
  of 1,405 sheets, 137,258 scripts, pages and documents, and 40,253 pictures, fonts, PDFs and
  reports, of which none is refused. 13 real mockups: none refused, up to 11 seconds for one with
  1.9 GB of reports.
- [x] **Step 1.15: Hand over** Note: suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; the review it waited for is step 1.16
  Stage the named paths and stop for the review. Then commit with `git
  commit -s -m "fix(mockup-engine): a mockup's code, names and links reach nothing outside it"`, one
  commit with `2026-12-28-mockup-code-in-the-browser.md` because `import-mockup.mjs` holds both. Run
  the suite, and record its tree here.
  Paused 2026-12-29 and committed before the review, at the person's request, to be finished in
  another session. The fifteenth review, of tree cb039ae5, was stopped before it reported. The whole
  suite last passed on tree 0e75fdf5, before the rule for bytes changed; the run after it was
  stopped. On cb039ae5: `sheets`, `split-css` and `import-mockup` 36 of 36 on macOS, `sheets` and
  `split-css` 22 of 22 on Linux, shellcheck exit 0. Step 1.16 did the rest.
- [x] **Step 1.16: The fifteenth review's findings, test first** Note: rounds: 28 (14 before this step, 14 in it); routing: inline; findings fixed; suite green on tree 0bbd8b49, Linux, Node 24, 804 of 804 engine tests; not run on macOS or Windows; no review found nothing blocking, the last was stopped before it reported, and the fixes of 36, 37 and the SVG handlers had no independent review; the person chose to open the pull request with that stated; suite: pass at tree 0bbd8b49
  Reviews of the tree of 0d7f0d66 and of each fix after it, 2026-12-29, on Linux with real builds:
  Next.js 16.5.3 on webpack and Turbopack, Vite 7.3.8 and 8.4.6, webpack 5.114.5 with vue-loader,
  Tailwind 3.4.17, 3.4.19, 4.2.2, 4.2.4, 4.3.3 and 4.3.5. Thirty-seven findings blocked. Done,
  each with a test that failed first:
  1. In the bytes of a picture `bg-[color-mix(in_oklab,ur_50%,currentcolor)l(../x.png)]` and the
     same with `--alpha()` published a file from outside in all six builds: Tailwind writes the
     argument there. Both count now, and so does a `../` in any function.
  2. `[x1:theme(zz,ur)l(../x.png)]` in a fixture, for Tailwind 3 writes a fallback, and
     `[x1:ur/**/l(...)]`.
  3. `@import "./mockups/m/assets/evil.css"`: Vite opens a sheet it does not find from the folder it
     runs in, and Less ran a script. Only the four sheets that are copied may be named.
  4. `@import url("service-account.json")` published the app's own file where a `baseUrl` is set,
     and `@plugin "seed"` ran the app's `seed.js`. A package has to be in the app's `package.json`.
  5. `[x1:screen(sm)constructor()l(../x.png)_ur]`: Tailwind 3 looks a function up on a plain object.
  6. `/*# sourceMappingURL=../x.txt */` in a class: postcss before 8.5.12 opens that file, and an
     error quoted its start. Refused in what the import writes and in a picture, as in a sheet.
  7. ``[x1:`}@import_'../x.js!./main.js';b{c:d]`` ran a script of the mockup's in a build with
     vue-loader. Tailwind 3 takes a backtick for a quote, so a class can end its rule.
  8. `[@layer_a;@import_'../x.css'/*'x*/;b]:flex`: a quote in a comment hid the end of a variant.
  9. ``[x1:/*_url('data:a/b,*/;}@import')/../../x.css';b{c:d]``: the `url()` was cut out as an own
     one before the rest was read, and css-loader brought in a file from outside.
  10. `bg-[ur<alpha-value>(x.key)]/[l]`: Tailwind 3 writes the `l` there, and with a `baseUrl` that
      names a file of the app's.
  11. `[@xvalue_a_from_'mockups/m/assets/x.css']:flex` in an `@apply`, on Tailwind 4: a build of CSS
      modules takes any at-rule with `value` in its name for a `@value`, and the sheet it brought in
      ran a script of the mockup's. In a picture, a file from outside. A class may be under six
      at-rules alone now.
  12. `src("../x.png")`, which webpack's own CSS opens, hidden by a quote in a comment.
  13. `var(--x from "../x.css")`, which webpack's own CSS modules open. `compose-with` was found
      then, by searching the code of the build tools for each name they follow.
  14. `/* webpackX: ... */` before the sheet's own `url()`: webpack's own CSS (`experiments.css`)
      ran it as JavaScript in a build of an imported app. The builds of Next.js, Vite and css-loader
      do not.
  15. `//# sourceMappingURL=../x.map` at the end of a fixture's string, with U+2028 after it: Vite's
      dev server opened that map, and served the file from outside that the map named.
  16. `url("data:application/manifest+json;base64,...")`: webpack, with a page as its entry, opened
      and published the files that the manifest named. Only a picture's or a font's type is let
      through.
  17. `//# sourceMappingURL =../x.map`, with a space before the `=`, which source-map-loader takes,
      in a fixture and in a sheet.
  18. `url("a.cur?x.less")` and `url("b.PNG?v=1.css")`: Vite 5's dev server read the picture as a
      sheet, ran a script of the mockup's through Less, and served a file from outside. vue-loader
      ran a `b.svg?vue&lang=js`. A query is a version alone now.
  19. `content: "//# sourceMappingURL=data:application/json;base64,..."`: Create React App's build
      and Vite's dev server, 5 to 8, looked for a source map in a string and in an address as well,
      and published or served the file from outside that it named. The comment may name a `.map`
      alone now, for a copied picture could be the map.
  20. `&#39;),url&#40;&#46;&#46;/x.png` in an SVG as `data:`: cssnano 7 undid the escapes, and
      webpack and Next.js published the file.
  21. `url("data:image/png;base64,....less")`: Rspack 2.3.7 matched it to the app's rule for Less,
      and a script of the mockup's ran.
  22. A string in a fixture with `/* __next_internal_client_entry_do_not_use__ ... auto */`: Next.js
      14, 15 and 16 on webpack wrote what was in it as code, and `next build` ran it.
  23. `theme("--color-red-500 / 50%);background:\\75 rl(...")` in a sheet: Tailwind 4 takes the
      quotes off and writes the rest as CSS. Vite 5 to 8 and Next.js published a file from outside.
  24. `@apply bg-[ur<alpha-value>(service-account.json)]/[l]`, finding 10 in a sheet: Next.js on
      Turbopack with a `baseUrl` published the app's own file. An `@apply` of `[_x:...]` was not
      read as a class at all.
  25. `'),u<metadata/>rl(.<metadata/>./x.png),x('` in a `<style>` of an SVG as `data:`: cssnano 5 to
      7 took the elements out and wrote a `url()`. webpack, Next.js and Vite 8 published the file.
  26. `:import ("data:text/css;base64,...")`, with a space: webpack's own CSS published two files
      from outside, and ran a copied picture as a loader.
  27. A copied SVG with `<image href="../x.png">` or a `<style type="text/less">`: Parcel 2.16.4
      published the file, and ran a script through Less. No other build is known to.
  28. `image-set(url("img/a.svg") 1x)` with `),"../../x.png",url(#a` in the SVG's `<desc>`: Vite 6,
      7 and 8, with no plugin, write a small SVG into the sheet as text and cut it into names. `vite
      build` published the file.
  29. `im<metadata/>age-set(` in an SVG as `data:`: Vite 8 with cssnano 5 to 7 published the file.
  30. Finding 27 was closed by a list of what to refuse, and `url&lpar;`, `ur<!-- -->l(`,
      `&commat;import`, a `srcset` with two names and `type="less"` passed it in Parcel. An SVG is
      read by a list of what is let through now.
  31. The reader of finding 30 ended a comment, a `<?...?>` and an attribute where Parcel's parser
      does not: `<!-- --!><image href="../x.png"/><!-- -->` published the file, and with a `<style>`
      there ran a script. Each has one spelling now, in which no two parsers differ.
  32. `url("img/a.svg")` beside an `image-set()` of a picture, with `image-set(../../x.png)` in the
      SVG's `<desc>`: Vite 6, 7 and 8, with no plugin, published the file. Finding 28 refused an SVG
      only inside the `image-set()`.
  33. `url(https://a.example/%29,url%28x.json%29,url%28#)`: cssnano 5 to 7 undoes the escapes of an
      address's path and writes it with no quotes, so it becomes three. Next.js, webpack and Vite 8
      published the file, from any folder in webpack, and Next.js and webpack ran a picture of the
      mockup's as a script. A class did the same. Wide brackets in the host and `%29` there did it
      too, which was found while fixing it.
  34. A tab in an SVG as `data:`, `im<tab>age-set(`, with `;base64` anywhere in it: cssnano takes
      the tab out, and Vite 8 published the file. Two line ends in an attribute of any SVG as text
      did the same, found while fixing it. Fixed with it: an `image&#45;set(` in the text of a
      copied SVG was let through.
  35. `:im{&port("./img/a.png"){}}`: nesting makes `:import("./img/a.png")` of it, and webpack with
      css-loader read the picture as a sheet of CSS modules, so an `@import` in it brought a file
      from outside into the build. The reviewer had it with postcss-nested, and a script run in the
      same way. Tailwind 4 with no other plugin did it for `@apply [&port('./img/a.png')]:flex` in a
      rule of `:im`, found while fixing it. `split-css` writes such modules.
  36. `--u:url` or `var(--u,ur)` with `var(--b)` right after it: `postcss-custom-properties` writes
      the texts side by side. A stock Create React App build published a file from outside the app
      and ran a picture of the mockup's as a script, and webpack, Next.js and Vite 8 with
      `postcss-preset-env` published the file. The rule let a `var(` stand after a `)` on purpose,
      for Lightning CSS writes it. `var(--u)+l(x.json)` and a class did the same.
  37. `@custom-variant x (@media print, &port ("./a.png"))`: an `@` in the list switched the rule of
      finding 35 off for all of it. With Tailwind 4.2, postcss-nested and webpack's own CSS a file
      from outside was published.
  Findings 2, 5, 7 to 10 and 12 were one: the rule for Tailwind 3 followed how a class is built. It
  asks now for what a build opens a file for, wherever it stands after a `[`, and what makes such a
  name.
  Fixed as well: `bg-[url(./a.png)]` in a fixture, an `@apply` with a space after a function and the
  margin boxes of `@page` were refused. Two inputs took more than the square of their size, up to 44
  seconds at 950 KB, and take 1.2; a third came with finding 14 and was closed too. The two commands
  that write JSON asked for Tailwind 4 only. A `package.json` that does not parse crashed the
  import, also one that needs none of it. Documents: `check-config` cannot tell two things that the
  import refuses, a skill did not say that a package has to be in the app first, and ADR-0025 gave
  counts of an older rule.
  A run of the generator found that Vite moves the text `@import` to the top of the built sheet,
  also out of a class's own `url("data:...")`. That breaks how the page looks and opens no file, and
  a sheet of the mockup's may do that anyway, so it stays.
  Not changed: brackets in brackets take up to 3 seconds before they are refused. A mockup that
  someone changes during the import, and a file of the app's called as a package it declares, are in
  ADR-0025 as not covered.
  Fixed as well, found by an automated review of the commit: a copied SVG could have an `onload` or
  an animation of its `href`, which run where someone opens the picture itself.
  Shown: the full suite and shellcheck are green on Linux with these fixes. Of 6,041 SVG files on
  that machine 6 are refused, two of them inputs of the reviews.
  Still open: no review has found nothing blocking. Fourteen were made and each found something. The
  next one was stopped before it reported, so no independent review has read the fixes of findings
  36 and 37, and more findings are likely. The build of finding 37 was not made again after its fix;
  its tests are at the level of the sheet.
  Not run: Windows, macOS, `npm audit signatures` (its host is blocked there), Rspack, Rsbuild and
  Parcel on the last fixes, and `postcss-modules` and Lightning CSS's own CSS modules at all.
