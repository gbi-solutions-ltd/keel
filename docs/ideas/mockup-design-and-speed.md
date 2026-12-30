# Idea: mockups that do not repeat a house recipe, built in less time

| | |
|---|---|
| Raised by | Bernard, 2026-12-21 |
| Status | agreed, by Bernard on 2026-12-21: speed first, then the direction |
| Recommendation | Build something smaller: the check pass first, then a direction that covers how components are built, each proven by an eval |
| Next | `write-prd`: drafted at `docs/prd/mockup-design-and-speed.md`, 2026-12-21 |

The findings this record draws on, with every `path:line`, are in
`docs/audits/2026-12-21-mockup-design-and-speed.md`.

## The problem

Bernard, building client mockups with keel, gets mockups whose structure repeats from client to
client, and each build spends much of its time waiting on its own checks. It applies to every
mockup: four client mockups on this machine use keel's engine (a postal client, a credit platform,
and a betting client's punter web and back office).

**Evidence.** The betting client's back office (a mockup in that client's repository, built
2026-12-17 and 18) against the SMS gateway demo (a personal client mockup, built 2026-09-23).
Screenshots were taken of both at 1440 by 900, and the session transcripts of the back-office build
were measured on 2026-12-21.

- **The same recipe, not only the same colour.** Both have a 232px left sidebar with line icons and a
  thin top bar. The page header is an `h1` with a grey lede and actions on the right (`page-header` with
  `page-header-text`, against `page-header` with `page-header__text`). Every region is a white `.card`
  with a 1px border and a 6px radius. Figures are four-across tiles holding a label, a number and a sub
  line. Lists are a filter card above a table card, with pastel status pills. The burgundy is
  the betting client's own brand (`#750F27` in the demo's brand pack for that client, `#740F26` in
  the back office).
- **Not caused by keel's starter.** The demo predates keel's mockup engine, which landed on
  2026-11-22 (`c0a85fb`). The back office replaced the starter's tokens: its brief fixed the brand
  and said "the rest of the look is open". The agent filled that space with the model's default
  admin recipe. The orchestrator briefed the builder with "Everything else about the look is yours: a
  clean, dense, professional operations console" (session `d3da93bf`, line 3581).
- **The cost.** 24 h 43 min from "go ahead with the mockups" to round 1 sign-off, about 9.7 h of it
  active.
  - Full check suites took 22 to 57 minutes each. 11 of 13 launches were re-runs after a fix.
  - The builder spent about 287 of its 692 minutes (41%) inside suites.
  - Waiting on checks totals about 600 agent-minutes across the agents.
  - About 146M cache-read tokens went to the builder and six fix agents. Each fix agent re-read the
    conventions, config and behaviours references (about 35 KB each).
- **A look rework round.** Four hours after the first build, Bernard asked: "the admin dashboard
  also needs to recheck; consider using any recommended dashboard font, icons on the menus, add
  analytics/graphs". No direction was discussed before the build. The first build was committed
  without anyone viewing a screenshot of it.

## What was asked for

"The functionality around UI mockups (especially around generating mockups themselves) can be
improved to ensure unique modern designs at all times, and be efficient in building the mockups."
Then: "the [betting client's] mockup (backoffice) looked/looks like the original mockup that was done for
the sms gateway", and "the resemblance is beyond just the theme color but also how components
are/were built".

The gap: "unique at all times" names a guarantee. The problem as measured is narrower: one default
recipe, reached whenever the look is left open, and a check pass that dominates build time.

## The case against

**Strongest argument for not building this at all.**
- Staff consoles converge for good reasons. The recipe the two mockups share (sidebar, figure tiles,
  a filter above a table) is what operations staff already know, the shared colour is the client's
  own brand, and the back office was signed off the next morning.
- Nothing shows a client noticed or minded. The complaint is the builder's own bar.
- Skill text may not move the model off its default anyway: the research sweep reports that telling a
  model to avoid a default only moves it to another default.
- Each extra intake round spent on novelty works against the other half of the request, which is
  speed.

**Alternatives**

| Option | What it costs | Why not this |
|---|---|---|
| Do nothing | Every mockup keeps the default recipe, and builds keep spending hours in suites | The speed cost is measured and large: 41% of a builder's life spent in suites |
| Do it manually | Bernard names a direction in each request: the archetype, how regions, figures and tables are built, and a reference. He also keeps his own list of past directions | It works for the look, but it depends on remembering each time. It does nothing for the check pass |
| Buy it | Explore directions in an outside design tool, then carry the chosen tokens and structure into the mockup | A second tool and a hand copy, and the structure (not just the tokens) still has to be rebuilt by hand. Nothing for speed |
| Build something smaller | The check pass made faster, plus one direction step that covers component construction and a screenshot review | This is the recommendation |

**Variants of building it** (kept apart from the alternatives):

| Variant | Note |
|---|---|
| All 18 audit items | Includes the scaffold, shell options, module restyling, a design lint and the shared cache. Most of it is unproven against the measured problem |
| Design half only | Leaves the larger measured cost (suite time) untouched |
| Speed half only | Leaves the reported problem (the resemblance) untouched |

**Assumptions this rests on**

| Assumption | True if | How we would know | Checked? |
|---|---|---|---|
| Build time is mostly the checks, not model time or client rounds | Suite minutes dominate active time | Transcript measures of one build: 41% of builder time, about 600 agent-minutes | Yes, for one build |
| The check pass can be several times faster without proving less | Resize-not-reload spill and concurrent checks report the same findings | Run both modes on the back office and compare | No |
| A written direction moves the model off its default recipe, structure included | Two builds of one brief with different directions differ in structure, not only colour | An eval | No. The research favours concrete values over bans |
| Clients value a distinct look | A client remarks on it, or it decides a pitch | Ask the next clients | No. Bernard, 2026-12-21: his own bar so far, and he expects clients to notice |
| A distinct structure does not cost staff usability | The checks pass and the client accepts at round 1 | Round 1 outcomes | No |
| Three direction previews cost less than the rework they prevent | Preview time is under the refresh round (about 4 h here, mixed with other changes) | Time both in the eval | No |

## What the system says

| Finding | Evidence | What it means for the idea |
|---|---|---|
| No step chooses a direction, and the skill gives the orchestrator nothing to pass the builder but a phrase | `skills/mockup/references/intake.md:66-77`; `brief-template.md`; session `d3da93bf`:3581 | The design half is a missing step, not a bad default value |
| Replacing tokens is not enough: the back office did, and still matched | back-office `assets/tokens.css`; screenshots | A direction must cover construction (regions as cards or not, how figures and tables are built, header, navigation), not only palette and type |
| Spill reloads per width (13) and is run three times; quality and behaviours are serial loops | `lib/mockup-engine/scripts/spill-check.mjs:162`, `:178`, `:193-197`; `quality-check.mjs:263-309`; `check-behaviours.mjs:360` | The measured suite time has a named cause in the code |
| Late suites re-pinned the baseline and diffed against it in the same run, 0% each time | transcript lead (builder `final4.sh`); not read in the engine | A check that cannot fail costs time and proves nothing. Verify before relying on it |
| The first build was committed without a screenshot being viewed | session `d3da93bf`:4363 | A review of the rendered screens, against the direction, is absent from the process |
| Fix agents each re-read about 35 KB of references | transcript | The reading cost multiplies with every delegated fix |

## Open questions

All three were answered on 2026-12-21; the answers are decisions 4 to 6 below. None is left open
for `write-prd`.

## Recommendation

**Build something smaller.**
- **What.** First, the check pass: one load per case for spill, concurrent quality and behaviours,
  one command, and no check that cannot fail. Then a direction step that covers how components are
  built, with a screenshot review against it. Each is proven by an eval built before it.
- **Why.** The speed cost is measured and has causes in the code. The look problem is real but
  unproven to be fixable by text, so it needs its eval first.
- **Next.** `write-prd`. The scaffold, shell options, module restyling, design lint and shared cache
  wait until these two are measured.

## Decisions, by Bernard on 2026-12-21

1. **Who picks the direction.** When the brand is open, the client chooses from 3 directions. With
   a fixed brand or design system, the agent proposes one expression of it.
2. **A shared toolchain cache.** Yes, as an opt-in. The per-project install stays the default, the
   shared copy is verified against the pins on every use, and the consent text says where it lives.
   It is deferred by the recommendation, not reversed.
3. **The process.** Findings first, then `shape-idea` before any plan.
4. **The recommendation is agreed, speed first.** The check pass is built and measured first, then
   the direction step with its screenshot review. Each gets its eval before the change.
5. **Clients and a distinct look.** No client has remarked on it yet. It is Bernard's own bar, and he
   expects clients to notice a shared look, so an open brand keeps the 3-direction preview.
6. **Modules follow the direction.** Module screens are restyled to the chosen direction like every
   other screen.
7. **The record of past directions** holds style and layout only (the archetype, colour family,
   fonts, layout type), never a client or project name.

## Not decided here

Left to `write-prd` and `design-architecture`:
- which checks merge into one pass;
- the direction's axes, and where the direction is stored (the brief, the config schema or both);
- the eval's design;
- the cache's location;
- whether the module pages move to `MK.t`.
