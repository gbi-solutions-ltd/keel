# Step detail: Mock

Read the section for a step before doing that step. `S` is the scripts folder that
`toolchain.mjs --project` prints ("Before the first command" in the skill): the project's own
install of the engine.

## Step 4: the checks before the client sees it

1. **Behaviours.** Write `docs/behaviours.json`, what each screen must do that a screenshot cannot
   show (a submitted amount, a role's missing control, a value that fits at 320px). Its format,
   every assertion and an example: [mockup-behaviours.md](mockup-behaviours.md).
2. **A pinned baseline.** On the first round, capture every screen, state and viewport:
   `--write-baseline <dir>` writes `<name>--<state>--<viewport>.png` for each case and prints
   `baseline written: N cases (S screens) -> <dir>` (exit 0 when all are written). It honours
   `--screen`, `--state`, `--viewport`, `--skip`, `--clock`, `--seed` and `--tz` (default the
   config's `timezoneId`), and is refused (exit 2) with `--out`, `--app`, `--baseline`,
   `--expected` or `--shard`. On every later round, compare against it with `--baseline <dir>`; a
   difference is either the change you meant or a regression. A case with no baseline PNG fails
   the `--baseline` run and is listed; `--allow-missing-baseline` (baseline mode only) lists it as a
   warning instead. A PNG that matches no case of the config any more is a warning: its screen,
   state or viewport was removed or renamed and is no longer compared. If that was meant, delete the
   PNG; if not, put the case back in the config.
   Pass the same `--clock`, `--seed` and `--tz` each time, and keep them with the
   baseline. `--out` is emptied first, so one that is or contains the mockup, the current folder or
   home, or is or holds a git repository, is refused (exit 2). One guard does it
   (`lib/baseline-report.mjs` `outDirRefusal`), for `dom-oracle` and `gate-sharded.sh`'s `OUT` too.
   Every check refuses (exit 2) a folder it writes a report or baseline to when a symbolic link in
   the mockup leads there: remove the link, or name a folder outside the mockup where the check takes
   `--out`. `quality-check`, `visual-diff` and `dom-oracle` refuse a screen, state or viewport name
   holding a `/` or `\` too, and `check-config` reports it: it is part of a file name.
3. Then the checks, each clean before the client sees the mockup. One command runs them all, up to
   3 at once, every check whatever another returned, and prints a line per check, in step order,
   naming its report, else its log (in `<mockup>/.mockup-engine/check-mockup/`), and its log when it
   could not run, was stopped or failed before writing its report, then
   visual-diff's warnings, then `checks: <ok> of <run> ok`.
   The summary comes at the end; until then a line on stderr says as each check ends (`3 of 8 ended:
   quality-check: ok, 41.2s`).
   On a loaded machine (load average well above the core count), add `--jobs 1` to run them one at a
   time:

```bash
node S/check-mockup.mjs --mockup <mockup> --write-baseline <dir> --clock <iso> --seed <n> --tz <zone>  # first round
node S/check-mockup.mjs --mockup <mockup> --baseline <dir> --clock <iso> --seed <n> --tz <zone>        # later rounds
```

The two baseline flags are never given together: a baseline written in a run would be compared
against itself, so the command refuses them (exit 2) before any check runs, as it does an empty one
(an unset shell variable) and a `--mockup` that is not a folder. With neither, it runs the other
checks and prints visual-diff as skipped. It runs the pseudo locale only when the config sets
`project.i18n.expansionCheck`, and otherwise prints that check as skipped too. It exits 2 when a
check could not run or was stopped, else 1 when one failed, else 0. It passes neither
`--reload-narrow` nor `--reload-each-width`: for a screen whose layout is chosen by width at load or
when its steps run, run quality-check again alone with `--reload-narrow`, and spill-check with
`--reload-each-width`. After each resize spill-check waits, for at most 2 seconds, for a debounced
listener (a `setTimeout` of half a second or less) and for transitions. A screen its last line names
as `kept moving` (in the pass, the last line of its log) was measured while it moved: run that one,
and a screen whose layout moves some other way after a resize, with `--reload-each-width` too. A
screen whose steps open something the page closes on a resize, a menu for one, needs no flag:
spill-check sees that and loads that screen afresh at each width.
To fix one finding, rerun only its check:

```bash
node S/check-config.mjs <mockup>                               # the config and the open decisions, no page opened
node S/inventory.mjs <mockup>                                  # conventions and the config schema; exits 1 on lint not accepted in docs/inventory-accepted.json, or no pages; 2 with no config, a config that is not a JSON object, or a bad accepted file
node S/quality-check.mjs --mockup <mockup>                     # accessibility, contrast included
node S/quality-check.mjs --mockup <mockup> --reload-narrow     # when a screen's layout is chosen by width at load or by its steps: the 320px case loaded afresh at 320px
node S/spill-check.mjs --mockup <mockup>                       # content wider than its box, 320 to 1920px
node S/spill-check.mjs --mockup <mockup> --text 1.25           # again, with larger default text
node S/spill-check.mjs --mockup <mockup> --locale pseudo       # again, text about 40% longer (project.i18n.expansionCheck); screens with steps are left out and listed
node S/spill-check.mjs --mockup <mockup> --reload-each-width  # when a screen's layout is set by script at load, or moves late after a resize: the same check, loaded afresh at each width
node S/check-behaviours.mjs --mockup <mockup> --clock <iso> --seed <n>
node S/visual-diff.mjs --mockup <mockup> --write-baseline <dir> --clock <iso> --seed <n> --tz <zone>  # first round
node S/visual-diff.mjs --mockup <mockup> --baseline <dir> --clock <iso> --seed <n> --tz <zone>        # later rounds
```

Fix each finding at its cause (the component, token or fixture), never by hiding it. For a long
run, `S/gate-sharded.sh` runs the behaviours and the baseline diff in parallel shards and merges
them.

4. **The direction review, before round 1.** Once item 3's pass is clean and its baseline written,
   an agent that built none of the screens judges the key screens against the direction. Dispatch
   it as agent type `keel-reviewer`, model `inherit`, its description starting `inherit: `, with
   two things: the brief's `## Direction` section, and the path of each
   `project.direction.keyScreens` screen's default-state PNG at each viewport,
   `<dir>/<name>--default--<viewport>.png`. Its prompt asks, for each screen and each of the five
   construction points, `matches` or `drifts`, with one sentence on what was built.

   Each drift goes to a fix agent, sent by Step 2's rule, with the finding and the Direction
   section. Record each fix as a change log row (the direction revision rule in
   [brief-template.md](brief-template.md)), write the baseline again, and send the new PNGs for
   review again, so round 1's baseline shows the fixed screens.
   `check-mockup.mjs --write-baseline <dir>` writes it and runs every check again;
   `visual-diff.mjs --write-baseline <dir>` writes it alone. Either is a fresh first-round run: the
   one command refuses `--baseline` and `--write-baseline` together. After three rounds with
   findings left, stop and ask the user whether the direction or the screens change.

   Round 1 goes to the client only once a passing review is a change log row
   (`direction review passed after 2 review rounds`). With no reviewer to dispatch, round 1 waits:
   the builder never reviews its own screens.
