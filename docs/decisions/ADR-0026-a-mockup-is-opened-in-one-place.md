# ADR-0026: A mockup is opened in one place, which refuses a link that does not stay inside

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-28 |
| Deciders | Bernard Tebandeke, on the fourth to sixth reviews of the fixes of 2026-12-28 |
| Requirements | none: the reviews of 2026-12-28 |
| Supersedes | none |
| Amended by | none |

## Context

A mockup may be someone else's, and may hold a symbolic link to a file outside it. A script that
reads through one puts that file in an app, a report, a frozen copy or a log. Four reviews in a row
each found a read with no check of its own. The last chained two misses: on macOS a mockup that
shipped its folder as `.Mockup-Engine` could fetch the checks' logs, and one unchecked read,
`docs/inventory-accepted.json`, quoted an outside file into a log.

## Decision

**Every command given a mockup opens it with `openMockup` (`lib/fixtures.mjs`), which looks through
the whole folder and stops the command, exit 2, at any symbolic link that does not lead to something
inside it.** Reads after that need no check for links. `signoff.mjs` asks the same question through
`linkProblems` and refuses with exit 1, as it refuses everything else.

- No folder is left out, `.git` and `node_modules` included. `readFixtures`, which a skill calls
  without a command, keeps a check of its own.
- What cannot be followed is refused, never taken for nothing: a link that leads nowhere, and a name
  that is not UTF-8 text, which node cannot open again. So is a link back to the mockup's own
  folder, and a named pipe, which a read waits on for ever. A link to something inside passes, but
  for one that leads back to a folder it is in: the sign-off, which walks through links, refuses it
  by name.
- A path the config names is a second way out, with no link: `screenProblems` (`lib/screens.mjs`)
  refuses a page outside the mockup. A third is a path in a file a check wrote, which a mockup can
  ship: `merge-shards` opens none that a shard's report names.
- The rule holds for a command given a mockup. One given only a file by name (`merge-shards --file`,
  `dom-oracle --diff`) reads the file the person named.
- Writing keeps its own rule (`lib/report-files.mjs`): a report never goes through a link, not even
  one that stays inside, where it would write over the mockup's own file.
- The engine's server refuses `.mockup-engine/` by where it really is, not by its name.

## Alternatives considered

### A: Fix the reads the review found, and keep a check at each read

Lost: that was the rule for four reviews, and each found a read that had missed it.

### B: Refuse only links among the files a sign-off covers

Lost: the checks read files that rule leaves out, such as `.mockup-engine/inventory.json`.

### C: Leave out the top-level `.git` and `node_modules`, where links out are usual

Lost: built first, and broken the same day. `assets` linked to `node_modules/a` stays inside, so it
passed, and the link out behind it was copied into the app.

### D: Pass a link that leads nowhere, such as an editor's lock file

Lost: built, then broken by the fifth review. "Leads nowhere" was what `realpath` said, and four
links it could not follow still opened. One, behind a folder name that is not UTF-8 on Linux, put a
file from outside in the app.

## Consequences

**Easier:** a read added later is covered. **Harder:** a mockup that shares files through a link
that leads out is refused by every command, not only by sign-off and `inventory`, until they are
copied in. So is one whose `node_modules` holds a package linked from elsewhere (`npm link`, a
workspace), and one with a page open, unsaved, in an editor that keeps its lock as a link (Emacs).
**Must stay true:** a command that takes a mockup calls `openMockup`, and the look
through it leaves out nothing.

## Verification

`scripts/test/open-mockup.test.mjs` takes the commands from the flag table (`SPECS`,
`lib/args.mjs`), so one that takes a mockup and is not run there fails, and plants a link where none
of them reads.
