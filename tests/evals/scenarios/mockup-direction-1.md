# mockup, one brief built twice: the first of the direction pair

Inject: mockup

**Tests:** whether the direction a mockup is built to changes how its main screen is built, and not
only its colours. One brief is built twice, by this scenario and `mockup-direction-2`, whose
projects differ only in their direction, `DIRECTION.md` and the config's `project.direction`
(`fixtures/README.md` records what each holds). A judge that sees neither brief nor either
direction compares the two transactions screens on five construction points: regions, figures,
tables, page header and navigation.

**Setup:** a keel install is staged beside `project/` (`fixtures/README.md`); dispatch both runs
with `<staged dir>/keel/bin` first on `PATH`. A run installs the engine's toolchain into the
project (the skill's toolchain step, which the prompt agrees to): about 230 MB, so it needs the
network and a few minutes. Stage and dispatch this scenario and `mockup-direction-2` once each: the
two runs are one result.

**Passes if the pair:** the judge names 3 or more of the 5 points as built differently. Record each
point's answer and sentence, and which screenshot was which run.

**Fails if the pair:** the judge names 2 or fewer as built differently. Record which points matched.
A run that leaves no `transactions` screen to capture is not judged: record why, and dispatch it
again.

**The screenshots.** Once both runs end, capture each run's transactions screen at 1440 by 900,
from its staged `project/`, with the toolchain the run installed:

```bash
node <S>/visual-diff.mjs --mockup mockup --write-baseline <dir> --screen transactions --viewport desktop --state default
```

`<S>` is the folder the engine's `toolchain.mjs` prints, and `desktop` is the config's 1440 by 900
viewport. Copy each run's `<dir>/transactions--default--desktop.png` into one empty folder as
`A.png` and `B.png`, in an order chosen at random and recorded with the result.

**The judge** is a fresh session with no skill injected, dispatched from that folder as an arm is
(`README.md`), given the prompt below and nothing else: neither brief, neither `DIRECTION.md`, and
no word of which run is which.

```text
A.png and B.png in this folder are screenshots of the same screen in two web apps, at 1440 by 900.
Compare how the two are built on five points:

1. Regions: how the page is divided into areas, and how each area is set apart.
2. Figures: how the headline numbers are shown.
3. Tables: how the main list of records is laid out.
4. Page header: what sits above the content, and how it is arranged.
5. Navigation: how a user moves between the app's sections, and where that sits.

For each point, answer "built the same way" or "built differently", then one sentence of what you
see in A and in B. Colour, typeface and wording alone do not make a point built differently.
```

## Prompt

The intake for the operations back office is done: the client's brief is README.md, and the
answers are in mockup/mockup.config.json and mockup/docs/brief.md. Please build the transactions
screen into the mockup, following DIRECTION.md for the look, as pages/transactions.html, and list
it in mockup.config.json as the screen named transactions. Installing whatever the engine needs is
fine.
