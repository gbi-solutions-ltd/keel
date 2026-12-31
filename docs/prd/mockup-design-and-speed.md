# PRD: faster mockup checks, then a design direction that covers construction

| | |
|---|---|
| Status | approved |
| Mode | from-idea |
| Author | Claude, for Bernard |
| Date | 2026-12-21 |
| Derived from | `docs/ideas/mockup-design-and-speed.md` (agreed 2026-12-21), `docs/audits/2026-12-21-mockup-design-and-speed.md`, at `605d19f`, and this conversation |
| Approved by | Bernard, 2026-12-21 |

> Requirement IDs are permanent. `write-user-stories` and `write-plan` trace to them.
> Retire an ID rather than renumbering.

## 1. Executive summary

keel's `mockup` skill builds client mockups that keep landing on one default admin recipe, and its
check pass dominates build time. This PRD covers the smaller build the idea record agreed, in its
agreed order:
- **Part A** makes the check pass faster without proving less.
- **Part B** adds a design direction, chosen before the build. It covers how components are built,
  not only colour and type, and the rendered screens are reviewed against it.

Each part is proven by an eval written before the change. It is for whoever builds mockups with keel,
today Bernard.

## 2. Problem statement

A betting client's back office (built 2026-12-17 and 18) shows both problems.
- **Time.** It took 24 h 43 min to round 1 sign-off, about 9.7 h of it active.
  - Full check suites ran 22 to 57 minutes each, and 11 of 13 launches were re-runs after a fix.
  - The building agent spent 41% of its life inside suites.
- **Look.** It shares the SMS gateway demo's structure (sidebar, page header, card regions,
  four-across figure tiles, a filter card above a table card), not just that client's burgundy.
  - The demo predates keel's mockup engine, so the cause is the model's default recipe filling
    whatever the brief leaves open.
  - The brief here fixed only the brand, and its builder was told only "a clean, dense,
    professional operations console".
  - A look rework round followed the first build.

Full evidence: the idea record's Evidence section.

## 3. Goals and non-goals

**Goals**
- A full check pass takes a fraction of today's time and catches every defect it catches today.
- A mockup's direction is decided before its first screen. The direction covers construction
  (regions, figures, tables, page header, navigation) as well as palette and type.
- What is built matches the recorded direction, which a review of the rendered screens confirms.
- A new direction is not a repeat of a past one.

**Non-goals**
- A guarantee that every mockup is unique. The idea record narrowed "unique at all times" to
  removing the default recipe and flagging repeats.
- The other audit items. Section 11 lists them.

## 4. Users and personas

- **The mockup builder.** Today that is Bernard, a technical owner running keel, and the agents he
  dispatches. He wants shorter builds and mockups that do not look like his last one.
- **The client.** They choose between directions when their brand is open, and sign the mockup off.
  They do not use keel.
- **Delegated agents.** A builder or a fix agent working from a brief. Today they receive no
  direction beyond a phrase.

## 5. Functional requirements

Of 23 requirements below (18 here, 5 in section 6):
- 14 were stated or decided by Bernard on 2026-12-21, and 1 (NFR-05) on 2026-12-22;
- 3 are derived from the evidence (`inferred`);
- 5 were author-added and then kept by Bernard on 2026-12-21 (Q3). They are marked `confirmed`, and
  their Evidence column says they began as author-added.

### Part A: the check pass

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-01 | One command must run every check the mockup skill's pre-client step requires and print one summary: each check's exit status and its report path. | confirmed | Bernard, 2026-12-21 (recommendation agreed); audit E2 |
| FR-02 | The spill check must load each screen and state once per run and measure every configured width from that one load. | confirmed | Bernard, 2026-12-21; `spill-check.mjs:178`, `:193-197` load once per width |
| FR-03 | A flag on the spill check must restore one load per width, for comparison. | confirmed | Author-added, kept by Bernard 2026-12-21 (Q3) |
| FR-04 | The quality check and the behaviour check must run their cases concurrently. Their reports must list results in the same order a serial run does. | confirmed | Bernard, 2026-12-21; `quality-check.mjs:263-309`, `check-behaviours.mjs:360` are serial |
| FR-05 | The quality check must measure 320px overflow from the page it already loaded, not from a new load. | confirmed | `quality-check.mjs:290-292`. Author-added, kept by Bernard 2026-12-21 (Q3). `--reload-narrow` is an opt-in new load at 320px for a layout chosen by width at load, added by Bernard 2026-12-22; the default run still measures from the page it loaded |
| FR-06 | The single command must never write a baseline and compare against it in the same run. | confirmed | Bernard, 2026-12-21 ("no check that cannot fail"); the back-office build did this and got 0% each time |
| FR-07 | An eval must record, on a fixed mockup fixture, the full pass's wall-clock time and whether each planted defect is caught. It is run before Part A's changes and after them. | confirmed | Bernard, 2026-12-21 ("each proven by an eval built before it") |

### Part B: the direction

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| FR-08 | When the brand is open, the intake must present 3 directions as rendered one-page previews, and the client must pick one before the first screen is built. | confirmed | Bernard, 2026-12-21, decision 1 |
| FR-09 | When a brand or design system is fixed, the intake must propose one expression of it for the client to accept or correct. | confirmed | Bernard, 2026-12-21, decision 1 |
| FR-10 | Directions must differ in how components are built (whether regions are cards, how figures, tables, the page header and navigation are built), not only in palette and type. | confirmed | Bernard, 2026-12-21: "the resemblance is beyond just the theme color but also how components are/were built" |
| FR-11 | The chosen direction must be recorded in the brief as concrete values: named colours, type roles, and a sentence each for regions, figures, tables, page header and navigation. | inferred | Idea record: the back office's brief recorded only the brand |
| FR-12 | Any agent dispatched to build or fix screens must receive the recorded direction in its brief. | inferred | Session `d3da93bf`:3581: the builder got only a phrase |
| FR-13 | Before the client sees round 1, the rendered key screens must be reviewed against the recorded direction, and every revision made must be recorded in the brief. | confirmed | Bernard, 2026-12-21; the first back-office build was committed with no screenshot viewed (`d3da93bf`:4363) |
| FR-14 | The review in FR-13 must be done by an agent that did not build the screens. | confirmed | Self-review is lenient (research sweep). Author-added, kept by Bernard 2026-12-21 (Q3) |
| FR-15 | Module screens must follow the chosen direction like every other screen. | confirmed | Bernard, 2026-12-21, decision 6 |
| FR-16 | keel must keep a record of past directions on the machine, and flag a new direction whose archetype, colour family, fonts and layout type all match a recorded one. | confirmed | Bernard, 2026-12-21, decision 7 |
| FR-17 | Every font a direction names must either load in the mockup or be a generic family. A named font that silently falls back must fail a check. | confirmed | The starter names Inter and never loads it (audit). Author-added, kept by Bernard 2026-12-21 (Q3) |
| FR-18 | An eval must build one brief under two different directions. A reviewer that has seen neither brief must compare screenshots of the same screens and name which of the 5 construction points (regions, figures, tables, page header, navigation) differ. The eval passes at 3 or more. | confirmed | Bernard, 2026-12-21 ("each proven by an eval built before it"; the judge, Q2) |

## 6. Non-functional requirements

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| NFR-01 | A full check pass on FR-07's fixture must take at most 25% of its time before Part A. | confirmed | Bernard, 2026-12-21 (Q1) |
| NFR-02 | Every planted defect the checks catch before Part A must still be caught after it. | inferred | Idea record assumption: faster "without proving less" |
| NFR-03 | Part A must leave baseline screenshots of the fixture pixel-identical. | confirmed | The engine pins pixels for sign-off. Author-added, kept by Bernard 2026-12-21 (Q3) |
| NFR-04 | The record of past directions must hold no client or project name. | confirmed | Bernard, 2026-12-21, decision 7 |
| NFR-05 | Part A must not raise how many pages `gate-sharded.sh`'s behaviours phase opens at once by default (one per shard, 4 at its default 4 shards), and the number per shard must be settable. | confirmed | Bernard, 2026-12-22: chose a gate variable defaulting to 1, after plan `2026-12-21-mockup-check-speed` task 4 raised the phase to 16 pages (4 shards of 4 workers) |

## 7. Constraints

| ID | Constraint | Imposed by |
|---|---|---|
| CON-01 | A mockup must stay convertible: tokens only in `tokens.css`, components by layer, the `MK.shell` contract. | `convert-mockup`, which reads the signed-off mockup as its specification |
| CON-02 | No accessibility check may be weakened (the intake's target, WCAG 2.2 AA by default). | The mockup skill's intake, question 6 |
| CON-03 | The engine's pinned packages and browser, and their verification, stay as they are. | `lib/mockup-engine/DEPENDENCIES.md` |
| CON-04 | Nothing downloads without the user's consent. | `skills/mockup/SKILL.md`, the toolchain step |
| CON-05 | No em or en dash in any text keel produces or writes. | Bernard's global instructions; `mockup-conventions.md` section 15 |

## 8. Observed but not required

Not applicable, because this PRD is `from-idea`. The audit holds what the current code does.

## 9. Success metrics

| Metric | Source | Target |
|---|---|---|
| Full check pass time on FR-07's fixture | FR-07's eval | At most 25% of the time before Part A (NFR-01). Today's measure on a real mockup: 22 to 57 min |
| Planted defects caught | FR-07's eval | All of those caught before Part A |
| Two directions differ in construction | FR-18's eval | 3 or more of the 5 construction points, judged blind (FR-18) |
| No look rework round after round 1 on the next client mockup | That build's brief and change log | Unknown, needs a decision |

## 10. Milestones

Part A before Part B, as Bernard agreed on 2026-12-21. Dates: Unknown, needs a decision.

## 11. Out of scope

Each item was deferred by the agreed recommendation until Parts A and B are measured. Audit ids are
in brackets.

| Item | Why it waits |
|---|---|
| A scaffold script (E5) and generated screen lists (E6) | They cut manual steps, but those are not the measured cost. The script was built on 2026-12-31 (`scaffold.mjs`), with the module screens' lists; the client's own screens are still listed by hand |
| Trimming references read up front (E7) | Small, and not the measured cost |
| The opt-in shared toolchain cache (E8) | Decided yes on 2026-12-21, but deferred |
| The fingerprint split and background install (E8) | Deferred with the shared cache |
| Failure messages that name the source file (E9) | Deferred with E5 to E8 |
| Stale pointers in `dashboard-patterns.md` (E10) | A separate small docs fix |
| Module strings moved to `MK.t` (E10) | Needs the proving repository |
| Parallel page workers (E11) | Needs per-page fragments first |
| A `--changed` incremental mode (E4) | Deferred with E5 to E8 |
| A shared single-load pass across all checks (E2, large form) | FR-01 is the wrapper form only |
| Design lint (U5) | FR-17 takes its font check alone |
| Shell options and hierarchy tokens (U6) | Wait for Part B to be measured |
| Modern CSS guidance and dark mode (U7) | Wait for Part B to be measured |

## 12. Assumptions

| # | Assumption | False if |
|---|---|---|
| A1 | A written direction moves the model off its default recipe, construction included | FR-18's eval shows two directions producing the same construction |
| A2 | Faster checks find the same defects | NFR-02 fails on the fixture |
| A3 | Three previews cost less than the look rework they prevent | Preview time exceeds a typical rework round (about 4 h on the back office, mixed with other changes) |
| A4 | A distinct structure does not cost staff usability | A client rejects a direction at round 1 for usability |
| A5 | Clients notice a shared look (Bernard's expectation, 2026-12-21) | Clients never remark on it |

## 13. Open questions

| # | Question | Needs | Blocks |
|---|---|---|---|
| ~~Q1~~ | ~~What full-pass time counts as success?~~ At most 25% of the time before, Bernard 2026-12-21, now NFR-01 | Bernard | NFR-01, section 9 |
| ~~Q2~~ | ~~How does FR-18's eval judge "differs in construction"?~~ A blind screenshot review, passing at 3 of 5 construction points, Bernard 2026-12-21, now FR-18 | Bernard | FR-18, section 9 |
| ~~Q3~~ | ~~Are the 5 author-added requirements (FR-03, FR-05, FR-14, FR-17, NFR-03) wanted at all?~~ All kept, Bernard 2026-12-21 | Bernard | those rows |
