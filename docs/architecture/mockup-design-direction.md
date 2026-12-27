# Architecture: a design direction for every mockup

| | |
|---|---|
| Status | accepted 2026-12-22, with ADR-0020 to ADR-0023 |
| Mode | existing |
| Date | 2026-12-21 |
| Requirements | `docs/prd/mockup-design-and-speed.md`, Part B (FR-08 to FR-18, NFR-04) |
| Stories | `docs/stories/mockup-design-and-speed.md`, epic E-02 (S-07 to S-16) |
| Extends | none. No design document covers the mockup skill; the code and the skill are the reference |
| ADRs | ADR-0020, ADR-0021, ADR-0022, ADR-0023 |

## 1. Summary

Before the first screen, every mockup gets a direction. With an open brand, the client picks one
of three, each built from a different written construction recipe; with a fixed brand, one is
proposed. The direction is recorded in `mockup.config.json`, handed to every builder, checked by
the engine, reviewed on screenshots by an agent that did not build the screens, and compared with
the directions this machine has made before. The shape optimises for one thing: two clients do
not get the same construction, the sameness found in the audit
(`docs/audits/2026-12-21-mockup-design-and-speed.md`, "Why every mockup looks alike").

## 2. Forces

| Force | Source | Weight |
|---|---|---|
| Directions must differ in construction, not only palette and type, to a bar clients notice | FR-10, idea decision 5 | **Dominant** |
| A mockup stays convertible: tokens only in `tokens.css`, components by layer, the `MK.shell` contract | CON-01 | Fixed |
| The work is proven by an eval built before it, judged blind, 3 of 5 points | FR-18 | High |
| Part B must not undo Part A: the direction step adds as little build time as it can | Idea decision 4, NFR-01 | Medium |
| No client or project name leaves the project | NFR-04 | Fixed |
| Nothing downloads without consent; accessibility is not weakened | CON-04, CON-02 | Fixed |

The dominant force is the reason recipes exist at all: the audit found the sameness came from the
model's own default construction, which no palette change touches.

## 3. Approaches considered

**A. Written construction recipes (chosen by Bernard, 2026-12-21).** keel ships a catalogue of
named recipes, each defining the five construction points in words. Three previews come from three
recipes and are built as the client's own main screen. Cost: a preview is a real screen build,
three times. Forecloses nothing in the starter. Wrong when previews must be near free, or when a
client only ever wants their existing design system.

**B. Shipped CSS variants.** The starter carries four to six construction layers chosen by a config
key; previews come from switching it. Cost: low per mockup, high to maintain. Forecloses
distinctiveness: the fixed set is the next default, and two clients on one variant differ only in
colour, the defect the PRD exists to remove.

**C. Free composition.** The model writes five construction sentences per project and the
reviewer enforces difference. Cost: lowest to build. Forecloses a meaningful repeat check
(FR-16 compares free text) and leaves the model's default as the attractor.

A won because only it gives the dominant force both a vocabulary (recipes have names, so repeats
and differences are checkable) and freedom inside each recipe (palette, type and detail are
composed per client). ADR-0020 records it.

## 4. Structure

**Stack.** Markdown skill text for the process (the mockup skill and its references). Node for
the engine logic. `direction.mjs` imports no package (only `node:` modules, `lib/args.mjs`,
`lib/serve.mjs` and `lib/direction-lists.mjs`), so it runs from keel's engine folder at the intake,
before the toolchain exists.
The additions to `lib/project.mjs` and `inventory.mjs` run where those checks already run, with the
toolchain (`project.mjs` loads `ajv` through `lib/json-schema.mjs`). HTML and CSS with `mk.js` for
previews, as for every mockup screen. The eval is a `tests/evals` scenario, run by a person before
a release.

```mermaid
flowchart LR
  client([Client]) -->|picks a direction| builder([Builder session])
  builder -->|reads recipes| skill[keel mockup skill]
  builder -->|writes| mockup[(Mockup folder)]
  builder -->|dispatches with the direction| agents([Build and fix agents])
  builder -->|dispatches with screenshots| reviewer([Reviewer agent])
  builder -->|runs| engine[keel mockup engine]
  engine -->|reads, appends| history[(Past directions, this machine)]
```

```mermaid
flowchart TB
  subgraph skill[Mockup skill, Markdown]
    intake[intake.md: the direction question]
    recipes[directions.md: recipes and preview procedure]
    brief[brief-template.md: Direction section]
    review[step-detail.md: direction review]
  end
  subgraph engine[Engine, Node: project.mjs and inventory.mjs need the toolchain]
    project[lib/project.mjs: project.direction validation]
    dir[direction.mjs: check, record and preview]
    inv[inventory.mjs: fonts and direction colours]
  end
  subgraph mockup[Mockup folder]
    config[mockup.config.json: project.direction]
    previews[previews/recipe/: three one-page previews]
    tokens[assets/tokens.css]
  end
  hist[(XDG_STATE_HOME/keel/mockup-directions.jsonl)]
  intake --> recipes --> previews
  intake --> config
  project --> config
  dir --> config
  dir --> hist
  inv --> tokens
  inv --> config
```

| Component | Responsibility | Satisfies | Depends on |
|---|---|---|---|
| `directions.md` (new reference) | The recipe catalogue: per recipe, the five construction points, a layout type and when it suits. The preview procedure, the rule that the three previews differ in 3 or more points pairwise, and the rule that no recipe reproduces today's default admin construction | FR-08, FR-10 | none |
| Intake question 11, "Direction" (tier 2 renumbered 12 to 16) | Open brand: build three previews, the client picks. Fixed brand or design system: one proposal with its construction choices stated, accepted or corrected. Writes `project.direction` | FR-08, FR-09 | `directions.md`, questions 2 and 4 |
| `project.direction` (config schema, `lib/project.mjs`) | The recorded direction as values; check-config reports each missing construction point | FR-11 | `mockup-config.schema.json` |
| Brief Direction section | The direction in the brief, quoted from the config, and the change log of review revisions | FR-11, FR-13 | brief template |
| Dispatch rule (SKILL.md Step 2, step-detail) | Every agent dispatched to build or fix screens receives the brief's Direction section verbatim | FR-12 | the brief |
| Direction review (step-detail, Step 4) | Before round 1, a `keel-reviewer` agent that built nothing judges the key screens' baseline PNGs against the direction, point by point; revisions go in the change log | FR-13, FR-14, FR-15 | visual-diff `--write-baseline` PNGs, `agents/keel-reviewer.md` |
| `direction.mjs check`, `record` and `preview` | Compare a direction with this machine's history and report a full match; append the chosen one, with no names; serve `previews/` for the client | FR-16, NFR-04 | `project.direction` |
| `inventory.mjs` font and colour rules | When a direction exists: the first family of every `--font-*` token is generic or loaded by an `@font-face` in `tokens.css` whose file exists; every direction type family is a token's first family; every direction colour appears in `tokens.css` | FR-17, FR-11 | `assets/*.css` |
| Starter `tokens.css` | Its `--font-sans` starts with `system-ui`, not the unloaded `"Inter"`, so the starter passes FR-17's rule | FR-17 | none |
| Eval pair `mockup-direction-1` and `-2` | One brief built under two recipes; a blind reviewer names the construction points that differ | FR-18 | `tests/evals` harness |

## 5. Data

**`project.direction`** in `mockup.config.json`, written once at the intake, changed only by a
recorded revision. Shape (ADR-0021):

```json
{
  "brand": "open",
  "recipe": "ledger",
  "declined": ["workbench", "editorial"],
  "colours": { "primary": "#750F27", "accent": "#D4AF37", "surface": "#FBF8F3", "ink": "#1D1A17" },
  "type": { "display": "Fraunces", "body": "Work Sans", "figures": "Work Sans" },
  "layoutType": "top-bar",
  "construction": {
    "regions": "No cards: regions are separated by hairline rules and whitespace.",
    "figures": "Large numerals inline in a sentence, with the change beside them.",
    "tables": "Ruled rows, no fill, figures right aligned in tabular numerals.",
    "pageHeader": "A breadcrumb strip above a title, actions at the far right of the strip.",
    "navigation": "Top tabs with the section name, no sidebar."
  },
  "keyScreens": ["invoices", "invoice-detail", "users"]
}
```

- **Stored, and reconciled.** `colours` and `type` repeat values that also live in `tokens.css`.
  `tokens.css` stays the only source the mockup renders from (CON-01). The config is the record,
  and `inventory.mjs` reports any direction colour absent from `tokens.css` and any type family
  not in a `--font-*` token, so the two cannot drift silently.
- **Derived, not stored:** the colour family the history compares (section 6) is computed from
  `colours.primary` when recording.
- **`keyScreens`** names the screens the review judges. It is written at Step 3, the screen list,
  so check-config requires at least one only once `screens` has entries; every module screen
  copied in is added (FR-15).

**Past directions**, `${XDG_STATE_HOME:-$HOME/.local/state}/keel/mockup-directions.jsonl`, the
state folder keel already uses for its auto-compact marker. One line per chosen direction:
`{ "day": "2026-12-21", "recipe": "ledger", "colourFamily": "red", "fonts": ["sha256:83ccc055903e",
"sha256:fa6aed8d2507"], "layoutType": "top-bar" }`. Each font is a short hash of its name, as
ADR-0023's amendment of 2026-12-24 decides.
Written only by `direction.mjs record`, which builds each line from those five fields and nothing
else, so no name can enter it (NFR-04, ADR-0023). Never read by anything but `direction.mjs check`.
Kept until the user deletes it; deleting it loses only the repeat warning.

**Previews**, `previews/<recipe>/` in the mockup folder: each a one-page copy of the starter with
that recipe's tokens and layout component, its main screen as `index.html`, and a
`direction.json` (the `project.direction` shape without `keyScreens`) that `direction.mjs check
--direction` compares before the pick. Excluded from `screens` and every check. The chosen one's
`tokens.css` and layout component become the mockup's (ADR-0022), so the preview work is kept. The
declined ones are deleted at sign-off; the brief records their names.

## 6. Critical paths

### Open brand: from the intake to a recorded direction

```mermaid
sequenceDiagram
  participant B as Builder
  participant E as direction.mjs
  participant H as History file
  participant C as Client
  B->>B: pick 3 recipes differing in 3+ points pairwise
  B->>E: check each candidate
  E->>H: read
  alt history missing or unreadable
    E-->>B: warning, no comparison (fails open)
  else a candidate matches all four fields
    E-->>B: repeat: swap palette, type or recipe
  end
  B->>B: build previews/recipe/ x3 (agents get the recipe)
  B->>C: three rendered previews
  alt client picks one
    C-->>B: choice
    B->>B: write project.direction, brief Direction
    B->>E: record
    E->>H: append one line, no names
  else client rejects all three
    C-->>B: what is wrong
    B->>B: up to 3 more from unused recipes, or revise one; recorded in the change log
  end
```

A fixed brand runs the same path with one preview from the recipe that best fits the brand, and the
client accepts or corrects each construction point (FR-09).

### Before round 1: the direction review

```mermaid
sequenceDiagram
  participant B as Builder
  participant V as visual-diff
  participant R as Reviewer agent
  participant F as Fix agent
  B->>V: --write-baseline (PNGs of every case)
  B->>R: Direction section + key screens' PNGs
  alt reviewer finds drift
    R-->>B: per screen, per point: matches or drifts, with what was built
    B->>F: the finding + the Direction section
    F-->>B: revised screen
    B->>B: change log: finding and revision
    B->>R: the revised screens again
  else all points match
    R-->>B: pass, recorded in the brief
  end
  B->>B: round 1 to the client only with a pass recorded
```

If the reviewer cannot be dispatched, round 1 waits: FR-13 makes the review a precondition, so this
fails closed.

## 7. Failure modes

| Failure | Detection | Behaviour | Recovery |
|---|---|---|---|
| History file missing, unreadable, or a bad line | `direction.mjs` read error or parse error per line | **Open**: warn, compare against the lines that parse, continue. The check is advisory and FR-16 only asks for a flag | Next `record` creates the file; a bad line is left and named in the warning |
| State folder not writable | `record` write error | Exit 1 naming the path; the direction is still in the config | Fix permissions and rerun `record` |
| Direction missing a construction point, or no key screen | check-config | **Closed**: exit 1 naming the missing point | Fill it in the config and the brief |
| A named font not loaded | inventory font rule | **Closed**: lint naming the token, family and file | Add the font files and `@font-face`, or a generic first family |
| Direction colour not in `tokens.css` | inventory colour rule | **Closed**: lint naming the colour | Make the token or the record agree |
| Two previews too alike | The builder's pairwise check against `directions.md` before building | Not built; a third recipe is picked | none needed |
| Reviewer drift findings never converge | Third review round with findings | Stop and ask the user: the direction or the screens change, by their call | Recorded in the change log |
| Recipes run out against history | Every candidate repeats | Repeats are allowed with the flag shown; the client is told | The catalogue grows by a recipe (a skill change) |

## 8. Security architecture

The only new data leaving a project is the history line, and it is built from five fields, so a
client or project name cannot be written even by mistake (NFR-04). The history is local, in the
user's state folder, readable only by that user under default permissions. Previews contain the
client's brand and live in the project folder, as screens do. No new network access: nothing in
this design downloads (CON-04), and previews are served by `direction.mjs preview`, which uses the
package-free `lib/serve.mjs`.

## 9. Operations

Nothing is deployed; this ships in a keel release. The eval (FR-18) runs before a release that
touches `directions.md`, the intake or the review step, and its result goes in
`tests/evals/results.md`. The history file is the only state; `rm` resets it.

## 10. Requirement coverage

| Requirement | Addressed by | Note |
|---|---|---|
| FR-08 | Intake question 11, `directions.md`, previews | ADR-0022 |
| FR-09 | Intake question 11, fixed-brand path | |
| FR-10 | `directions.md` pairwise rule | ADR-0020 |
| FR-11 | `project.direction`, `lib/project.mjs`, brief Direction section | Inferred requirement; ADR-0021 |
| FR-12 | Dispatch rule | Inferred requirement |
| FR-13 | Direction review, change log | Fails closed |
| FR-14 | Review by a dispatched `keel-reviewer` | |
| FR-15 | Module screens in `keyScreens`, reviewed like the rest | |
| FR-16 | `direction.mjs check` and `record`, history file | ADR-0023 |
| FR-17 | inventory font rule, starter `tokens.css` | First family only: later families are the fallback by design |
| FR-18 | Eval pair `mockup-direction-1` and `-2` | |
| NFR-04 | `record` writes five fields only | ADR-0023 |
| CON-01 | Previews and recipes use tokens, layers and `MK.shell` layouts; inventory colour rule | |
| CON-02 | No check removed; directions meet the intake's contrast target through quality-check | |
| CON-03, CON-04 | No packages, no downloads | |
| CON-05 | Applies to recipes, previews and records | |
| Everything else | Part A: `docs/plans/2026-12-21-mockup-check-speed.md` | Not touched by this design |

## 11. Open questions

None open.

- ~~Which construction approach?~~ Written recipes, Bernard, 2026-12-21 (ADR-0020). Not taken:
  shipped CSS variants, free composition.
- ~~Is today's default admin construction a recipe?~~ No, Bernard, 2026-12-21. No recipe reproduces
  the whole of it (sidebar, bordered cards for every region, four KPI tiles, a filter card above a
  table card, pastel pills); single parts, such as a sidebar, may appear inside other recipes. Not
  taken: offering it as one recipe, or only on request. `directions.md` states this rule.

The recipes themselves are content, written in the plan's first task and reviewed there.
