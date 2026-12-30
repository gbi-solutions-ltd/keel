# ADR-0023: Past directions are kept per machine, as five fields and no names

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-21 |
| Deciders | Bernard Tebandeke, accepted 2026-12-22 (approach chosen 2026-12-21) |
| Requirements | FR-16, NFR-04 |
| Supersedes | none |
| Amended by | its own [Amended](#amended) section, 2026-12-24 |

## Context

FR-16 asks keel to flag a new direction whose archetype, colour family, fonts and layout type all
match one made before on this machine. NFR-04 forbids any client or project name in that record.
The repeat crosses projects, so the record cannot live in one project. keel already keeps per-user
state under `${XDG_STATE_HOME:-$HOME/.local/state}/keel/` (the auto-compact marker in `bin/keel`).

## Decision

`direction.mjs record` appends one JSON line to
`${XDG_STATE_HOME:-$HOME/.local/state}/keel/mockup-directions.jsonl`, built from exactly five fields:
the day, the recipe, the colour family, the sorted font families and the layout type. The colour
family is derived from `colours.primary` (its hue bucket, or `neutral` below a chroma floor), not
typed. `direction.mjs check` reports a candidate whose four comparable fields all match a line.
A missing or unreadable file fails open with a warning.

## Alternatives considered

### A: A record inside each project

Lost: a repeat is across clients, and a project cannot see another project's folder.

### B: A shared record in a repository or service

Lost: it would leave the machine, and NFR-04 plus CON-04 make anything beyond local state a larger
question than this requirement asks.

### C: Store the colour as typed by the builder

Lost: "burgundy" and "wine" would not match, so the check would miss the case it exists for.

**Why the chosen option won:** it is local, follows keel's existing state folder, and cannot hold a
name because the writer builds each line from five fields.

## Consequences

**Easier:** one file, readable with any JSON tool, deletable to reset. **Harder:** it covers one
machine; a second machine starts empty. **Must stay true:** only `record` writes the file.

## Verification

An engine test records a direction from a config holding a client name and asserts the line holds
the five fields and no other text.

## Amended

**2026-12-24, decided by Bernard Tebandeke: a font family that is not generic is stored as
`sha256:` and the first 12 hex characters of the sha256 of its lowercased name, and `recipe` and
`layoutType` are catalogue values.** A fixed brand's own face, such as "Acme Sans", names the
client, so a font name in clear would break NFR-04. A brand's own face is never written in clear,
and since the name is lowercased before it is hashed, `Fraunces` and `fraunces` compare equal. The
catalogue values are `RECIPES` and `LAYOUT_TYPES` in the engine's `scripts/lib/direction-lists.mjs`;
any other value is refused by the config schema and by `direction.mjs`. This changes "the sorted
font families" under Decision, which stands as written for the day it was decided: the line holds
their sorted hashes.

**2026-12-24, decided by Bernard Tebandeke: the font hashes stay unsalted.** A hash of a guessable
name, such as a brand face named for the client, can be confirmed by hashing the guess. A
per-machine salt was weighed and declined: the history is kept per machine, and anyone who can read
it can read the mockups it came from.
