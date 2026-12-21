# ADR-0023: Past directions are kept per machine, as five fields and no names

| | |
|---|---|
| Status | proposed |
| Date | 2026-12-21 |
| Deciders | keel maintainer (Bernard); the five fields follow his decision 7 of 2026-12-21 |
| Requirements | FR-16, NFR-04 |
| Supersedes | none |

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
