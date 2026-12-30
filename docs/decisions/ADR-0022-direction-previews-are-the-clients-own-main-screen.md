# ADR-0022: Direction previews are the client's own main screen, and the chosen one is kept

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-21 |
| Deciders | Bernard Tebandeke, accepted 2026-12-22 (approach chosen 2026-12-21) |
| Requirements | FR-08, FR-09, FR-10 |
| Supersedes | none |

## Context

FR-08 asks for rendered one-page previews the client picks from before the first screen. The client
judges a look on something they recognise. Speed was the user's first priority (idea decision 4),
so preview work should not be thrown away.

## Decision

Each preview is the client's main screen, the one the brief names first, built in
`previews/<recipe>/` as a one-page copy of the starter with the recipe's tokens and layout
component, on fixtures shaped like the brief's data. It must show all five construction points; a
main screen without a table gains the brief's main list below it. The chosen preview's `tokens.css`
and layout component become the mockup's starting point. Previews are served by
`direction.mjs preview`, which imports no package, so no toolchain is needed.

## Alternatives considered

### A: Style tiles

One page per direction showing palette, type and a sample of each construction point, not a product
screen. Cheaper and shows the five points by construction. Lost because a client compares looks on
their own content, and tiles drift back into a generic template of their own.

### B: Screenshots of reference products

Lost: FR-08 asks for rendered previews of this mockup, and copying another product's look is not a
direction keel can stand behind.

**Why the chosen option won:** the client sees their own screen three ways, and the chosen build is
the first screen of the mockup, not throwaway work.

## Consequences

**Easier:** round 1 starts from a screen the client already chose. **Harder:** three screen builds
before the intake ends; they can run as three dispatched agents in parallel. **Must stay true:**
previews stay out of `screens` and every check, and declined ones are removed at sign-off.

## Verification

The brief records which preview was chosen and which were declined, and the chosen preview's tokens
are the mockup's (`git log` of `assets/tokens.css` starts from it).
