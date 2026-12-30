# ADR-0020: A mockup direction is built from written construction recipes

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-21 |
| Deciders | Bernard Tebandeke, accepted 2026-12-22 (approach chosen 2026-12-21) |
| Requirements | FR-08, FR-10, FR-16, FR-18 |
| Supersedes | none |

## Context

The audit (`docs/audits/2026-12-21-mockup-design-and-speed.md`) found that two client mockups built
months apart, on different starters and brands, share their construction: a 232px sidebar, a page
header with a muted lede, white bordered cards for every region, four KPI tiles, a filter card
above a table card, pastel pills. The cause is the model's default recipe, not keel's tokens, so a
palette change does not touch it. FR-10 requires directions to differ in construction, and FR-16
needs a repeat to be detectable, which needs names to compare. The dominant force is
distinctiveness to a bar clients notice (idea decision 5).

## Decision

keel ships a catalogue of named construction recipes in `skills/mockup/references/directions.md`.
Each defines, in words, how regions, figures, tables, the page header and navigation are built,
plus a layout type and when it suits. A direction is one recipe plus a palette and type composed
for the client. The three previews for an open brand come from three recipes that differ pairwise
in at least 3 of the 5 points. No recipe reproduces the default construction the audit found
(Bernard, 2026-12-21); a single part of it, such as a sidebar, may appear inside another recipe.

## Alternatives considered

### A: Shipped CSS variants in the starter

Four to six construction layers in real CSS and layout components, chosen by a config key. Previews
cost almost nothing. Lost because the fixed set becomes the next default: two clients on one
variant differ only in colour, which is the defect FR-10 removes.

### B: Free composition per project

The model writes the five construction sentences fresh each time. Lost because FR-16 then compares
free text, which cannot say two directions match, and because nothing pulls the model away from its
default recipe, the attractor the audit found.

### C: Do nothing

Keep the brand question as is. Lost: the audit's instance is the evidence that the current intake
produces the same construction for different clients.

**Why the chosen option won:** recipes give the dominant force a vocabulary (names to compare and
to judge by) while leaving the palette, type and detail free inside each recipe.

## Consequences

**Easier:** the repeat check compares a recipe name; the blind eval judges the same five points the
recipes define; agents receive a concrete construction instead of "clean and professional".

**Harder:** each preview is a real screen build, three per open-brand mockup. The catalogue is
content that needs writing well and growing.

**Forecloses:** near-free previews by switching a variant.

**Must stay true:** recipes stay different enough that any three can differ in 3 of 5 points; the
catalogue grows when the history shows every recipe in recent use.

## Verification

The `mockup-direction-1` and `mockup-direction-2` eval pair (FR-18) passes at 3 or more points
differing. A failure there, or the history showing one recipe in most recent mockups, means
revisiting this.
