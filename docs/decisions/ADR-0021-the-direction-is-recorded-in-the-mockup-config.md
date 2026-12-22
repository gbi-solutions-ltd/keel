# ADR-0021: The direction is recorded in the mockup config, quoted in the brief

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-21 |
| Deciders | Bernard Tebandeke, accepted 2026-12-22 (approach chosen 2026-12-21) |
| Requirements | FR-11, FR-12, FR-16, FR-17 |
| Supersedes | none |

## Context

FR-11 asks for the direction as concrete values. S-10 needs a check to report a missing
construction point, FR-16 needs the recipe, colours, fonts and layout type in a form a script reads,
and FR-12 needs a text every dispatched agent receives. The intake already writes each answer to a
`project.*` block in `mockup.config.json` (`skills/mockup/references/intake.md`, tier 1), validated
in `lib/mockup-engine/scripts/lib/project.mjs`.

## Decision

The direction is a `project.direction` object in `mockup.config.json`, in the schema and validated
by `lib/project.mjs` (check-config reports a missing point). The brief's Direction section quotes it
for people and for agent dispatch. `inventory.mjs` reports a direction colour missing from
`tokens.css`, so the record and the rendered tokens cannot drift silently.

## Alternatives considered

### A: Prose in the brief only

A Direction section in `brief.md` and nothing in the config. Lost because a check would parse
Markdown written by hand, and the brief sits in the project's docs, outside the mockup folder the
engine reads.

### B: A separate `direction.json` in the mockup

Its own file and schema. Lost because it breaks the intake's one-block-per-answer pattern for no
gain, and adds a second config file every script must find.

**Why the chosen option won:** it follows the established intake pattern, and it is the only form
the engine can check without parsing prose.

## Consequences

**Easier:** completeness, repeat and font checks read one object. **Harder:** colours and fonts
exist in both the config and `tokens.css`; the inventory rule is what keeps them agreeing.
**Must stay true:** `tokens.css` remains what renders (CON-01); the config is the record.

## Verification

check-config fails on a direction missing a point, and inventory fails on a colour absent from
`tokens.css`, each proven by a planted case in the engine tests.
