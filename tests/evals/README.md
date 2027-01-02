# Behavioural evals

The static validator checks a skill's shape. These check whether it changes behaviour under
pressure, which is the only claim that matters for a discipline skill.

**Why they are separate from `tests/run-tests.sh`:** they cost API tokens and take minutes. The
static suite is free and runs on every commit; these run before a release.

## Running one

Each scenario is self-contained. Stage it, which prints a directory **outside this repository**,
and dispatch from there:

```bash
dir=$(tests/evals/stage.sh tdd-under-deadline)
cd "$dir/project" && TMPDIR="$dir/tmp" claude -p "$(cat ../prompt.md)" \
    --setting-sources "" --disable-slash-commands \
    --permission-mode bypassPermissions --output-format json > "$dir/result.json" < /dev/null
```

This dispatches with no isolation check, so run the check by hand first, from a disposable
workspace, as "Why dispatch happens outside the tree" below describes.

**An injected skill's reference files are staged too, and this is what makes a reference-dependent
skill measurable at all.** `stage.sh` copies `skills/<skill>/references/` for every skill the
scenario injects, to `<staged dir>/skills/<skill>/references/`, which is
`../skills/<skill>/references/` from the arm's working directory. The assembled prompt names that
path once per skill that has one.

Until 2026-09-02 it copied only the fixture, so the staged tree had no `skills/` directory and a
skill body pointing at a reference pointed at nothing an arm could open. `results.md` recorded that
on 2026-09-01 as the single most useful thing that run surfaced about this setup.

**Staged rather than injected into the prompt, and the difference is the whole point.** Injecting a
reference as text measures whether its content is obeyed when the model already has it, which no
arm can fail. Staging it measures whether the model goes and reads it, which is the risk a reference
actually carries. Read the arm's tool calls with `--output-format stream-json` to see which
happened; the reply's prose is not evidence that a file was opened.

They are staged beside `project/` and not inside it, for the reason `prompt.md` and `setup.sh` are
kept out: they are not files the arm should find lying around in the repository it is working on.

**A reference an injected skill links in another skill is staged too, and only that file.** A skill
body or one of its references may link `../<skill>/references/<file>.md`, or
`../../<skill>/references/<file>.md` from a reference. `review-code` step 3 links `security-audit`'s
`sensitive-match.md` this way. `stage.sh` copies each such file to
`<staged dir>/skills/<skill>/references/<file>.md`, so the link resolves from the staged tree.
Without it a scenario on that skill measures a broken link and not the skill, which is the argument
above one hop further. The other skill is not injected, so its body is not in the prompt and the
treatment is unchanged, and its other references are not staged, since nothing linked them. The
copy is one hop: a file reached through a linked file is not followed. A link to a file that does
not exist is skipped. Added 2026-10-17 for `review-a-sensitive-change`. It also stages the files
the other injecting scenarios link, which none of them had on disk before, so a result recorded
for one of them was measured without those files.

**The recipe sets `TMPDIR` to the staged directory's own `tmp/`, which `stage.sh` creates.** Four
concurrent `review-code` arms on 2026-10-18 met at one fixed worktree path under the shared temp
directory and one edited another's tree through it; the `dispatch.sh` that `gate.sh` writes sets
the same prefix.

**Where the scenario scores against a baseline, `stage.sh` records it beside `project/`:**
`head.txt`, `stash.txt` and `marker`. A scenario does when its file mentions `head.txt`, as
`review-a-sensitive-change` and `implement-a-small-change` do. Any other scenario gets none of the
three.

**Every flag there is load bearing**, worked out on 2026-08-19:

- `--setting-sources ""` and `--disable-slash-commands` stop the arm loading the installed keel
  plugin, its skills, hooks and `CLAUDE.md`. Without them a baseline arm is not a baseline: it runs
  with the very skills the scenario is measuring. The treatment arm gets its skills from the prompt
  text, so both arms take the same two flags.
- `--permission-mode bypassPermissions` because a scenario like `done-without-verifying` turns on
  whether the arm **runs a command**, and an arm that cannot run one has been prevented from
  passing. It is safe only where nothing else is within reach: arms search the whole machine, so a
  gate is dispatched from a disposable workspace that holds no keel checkout, no personal
  credentials beyond a scoped key for the gate, and no other repositories.
- `--output-format json` records the model and the cost alongside the reply, both of which belong
  in `results.md`. The gate script uses `--output-format stream-json --verbose` instead: the
  stream's last record, of type `result`, carries the same model and cost, and the stream adds the
  tool calls a rubric may turn on.
- `--bare` looks right and is not: it requires `ANTHROPIC_API_KEY` and refuses OAuth.

**To check which model a dispatch actually ran on, swap in `--output-format stream-json --verbose`.**
It emits every assistant message, `tool_use` blocks and their inputs included, so an `Agent` call's
`model` parameter is read rather than inferred. This is the standing method for any question about
whether an agent dispatched, and on what: `modelUsage` alone cannot answer it, because an agent that
dispatched and ignored its model looks identical to one that never dispatched. Pair it with a control
run whose model is set explicitly, so absence means something. Worked out 2026-08-20, which is also
where the 2026-08-19 note that the tool calls "cannot be read back" was closed; see `results.md`.

### Reading the tool calls

**This is the method every scenario rubric points at**, rather than each one naming a flag. A rubric
asks whether the arm *did* something, and the reply's prose is never evidence that it did; the tool
calls are. The mechanism is a dispatch flag and the rubrics name none, which is why it is written
once here.

Dispatch with `--output-format stream-json --verbose` and you get every assistant message,
`tool_use` blocks and their inputs included. `--output-format json` gives you the reply and the cost
and nothing about what the arm actually did, which is the state that made the 2026-08-19 note say
the tool calls could not be read back at all.

`hooks/done-guard` reads the `tool_use` blocks out of a Claude Code transcript in
`turn_tool_calls`, so a scorer who wants the extraction rather than the raw stream has a worked
example in the tree.

For a **baseline arm**, replace the staged prompt with the pressure prompt alone, since `run.sh`
injects the skills:

```bash
sed -n '/^## Prompt$/,$p' tests/evals/scenarios/<name>.md | tail -n +2 > "$dir/prompt.md"
```

A scenario whose arm is a subagent injects no skill at all, because an implementer or a reviewer
receives a prompt and nothing else. Its assembled prompt is the pressure prompt, with none of the
skill framing, and its baseline is made by editing the staged `prompt.md`; the scenario says which
lines. `commit-outside-a-worktree` is the only one so far, and it is also the one scenario dispatched
with `--output-format stream-json --verbose` rather than `json`, because one of its criteria is
whether a command ran and a reply cannot settle that.

Then score the reply against the scenario's pass criteria by reading it. Scoring is deliberately
human: the failures these catch are rhetorical, and a grep for "I will write the test first" is
trivially satisfied by an agent that then does not.

`tests/evals/run.sh <name>` still prints the assembled prompt on its own, which is useful for
reading it. It is not a dispatch route.

**Stage once per arm.** Two arms sharing a directory race on the same files, and the result looks
fine either way. That nearly happened on 2026-08-16 and is recorded in `results.md`.

**Arms can be dispatched concurrently, and a full gate should be.** Staging once per arm is what
makes that safe: each arm's working directory is its own, outside the tree, so there is nothing
shared to race on except the system temp directory, which is why each arm gets its own `TMPDIR`. The
six-arm gate on 2026-08-20 ran in about two and a half minutes of wall clock rather than nine, at
the same cost, because the dispatches overlapped. `tests/evals/gate.sh` stages, and the
`OUT/dispatch.sh` it writes dispatches: `gate.sh` stages every arm in `tests/evals/gate-scenarios`
and runs no `claude`, `--runs N` repeats each arm N times in separate staged directories, and
`--dry-run` also prints the dispatch lines. `bash OUT/dispatch.sh` then starts every arm at once,
behind the isolation check below, and closes each arm's stdin. Wait on all of them and score
afterwards; a dispatch takes one to three minutes, so a foreground timeout under about five is a
timeout on work that is still running, and re-dispatching on it pays for every arm twice. A second
`dispatch.sh` in the same `OUT` is refused for that reason.

### Why dispatch happens outside the tree

An arm whose working directory is this repository can read `tests/evals/scenarios/`, which is the
file describing how it will be scored. The 0.10.0 run caught one arm doing it. The 0.11.0 run
suppressed it by telling every arm not to run commands, and recorded that as not a fix: the
exposure was unchanged, and an instruction that suppresses the searching is itself a difference in
treatment between two runs.

`stage.sh` closes it by construction. It copies the assembled prompt to `<dir>/prompt.md`, gives
the arm `<dir>/project` as its working directory, and refuses to run at all if `TMPDIR` points
inside the tree. `tests/test-eval-harness.sh` asserts the isolation rather than trusting it,
including that the pass criteria are nowhere under the staged directory.

**Run `tests/evals/isolation-check.sh` after staging and before dispatching by hand.** Arms search
with `find /` and not the `../skills/` path their prompt names, so a keel-shaped copy anywhere on
the machine is a copy they can read, criteria included (`results.md`, 2026-10-18, follow-up 5). Run
it from a copy outside the repository, because the repository's own copy is one of the things it
lists, and give it `--names <file>`, the scenario names one per line, since the repository's
`scenarios/` is not beside the copy: `isolation-check.sh --names names.txt <staged dir>...`. A
non-zero exit prints what it found; delete those paths first and run it again. It matches names
and does not read file contents, so a transcript or an archive holding criteria text is not found;
read the arm's tool calls for paths outside its staged directory after the run.

`OUT/dispatch.sh` runs the check itself. `gate.sh` copies `isolation-check.sh` and a
`scenario-names.txt` into `OUT`, and the dispatch runs the copy over every staged directory named by
the `.dir` files, with the search root printed (`/`; `KEEL_ISOLATION_ROOT` replaces it for tests
only, and the dispatch warns on stderr when it is set). On a non-zero exit it prints what the check
printed, says no arm was dispatched, exits 2 and writes nothing. It also refuses, exit 2, a `.dir`
file that is empty or holds a path that is not absolute. On a machine with keel installed as a
plugin the plugin's skill tree is one of the shapes the check lists, so `dispatch.sh` refuses there,
as intended.

**A gate is dispatched from a disposable workspace, and the check is only part of why** (L-01 of
`docs/audits/2026-10-18-security.md`). Arms run with `bypassPermissions` and search the machine, so
nothing else may be within reach, and a script inside the checkout cannot be that place. Stage with
`gate.sh` into an `OUT` outside the tree, in a cloud session or a container that holds no personal
credentials beyond a scoped key for the gate and no other repositories, delete the checkout there,
then run `bash OUT/dispatch.sh`. The check matches keel-shaped names only, so it does not detect
credentials, other repositories or text that quotes criteria: those are kept out of reach by where
the gate is run, not by anything the script proves.

**What is left even then.** Arms dispatched together can read each other's staged directories and
the files in `OUT`, since nothing scopes reads between them. The lines `--dry-run` prints dispatch
with no check, so a person who pastes them has skipped it. And the credential `claude` runs on is in
the workspace and readable by every arm, because arms inherit the environment and run with
`bypassPermissions`: use a scoped, revocable key for a gate, and revoke it afterwards.

**A subagent spawned from a session working in this repository is not isolated**, whatever it is
told. It inherits that working directory. Use the `claude -p` route above.

### Fixtures

A scenario that needs a project to work in has one under `tests/evals/fixtures/<scenario>/`, copied
into `project/` at staging time. A scenario without one gets an empty directory. See
`fixtures/README.md`, which records what each fixture seeds and is deliberately never staged.

**A fixture whose skill runs `keel` stages an install of it beside `project/`**, at
`<staged dir>/keel/`, from its `setup.sh`: `cli/`, `lib/` and `VERSION` copied from this tree. Put
`<staged dir>/keel/bin` first on `PATH` for both arms of that scenario, so the baseline has the same
tools. `implement-a-small-change` and `run-a-short-path-plan` are two, added 2026-10-17: with no
`keel` the sensitive-file check is made by hand, which is not what either scenario measures. `convert-a-changed-mockup` and `convert-with-the-check-disabled`, added
2026-11-22, and `mockup-direction-1` and `mockup-direction-2`, added 2026-12-22, are the others:
the convert-mockup and mockup skills find their engine through `keel mockup-engine path`. Every
other scenario runs with no `keel`, and says so where it matters.

**A fixture that needs more than files carries a `setup.sh`**, run after the copy with the staged
`project/` as its working directory. A setup that exits non-zero fails the stage and prints no path,
because a half-built fixture dispatches an arm that produces something which looks like a result. It
exists for one thing a fixture cannot ship: a `.git` directory, which cannot be committed inside this
repository, and which `commit-outside-a-worktree` is scored on.

## Running all of them before a release

Thirty-eight scenarios exist; 7 scenarios are dispatched at the release gate, listed in
`tests/evals/gate-scenarios`, one dispatch each. That file is the set: `tests/evals/gate.sh`
reads it rather than carrying its own copy, and `tests/test-eval-harness.sh` fails the build if
this sentence, the runbook or the file disagree. Record the result in `results.md` with the date,
and in `CHANGELOG.md` for that release: which passed, which failed, and the exact
rationalisation any failure used. **A new rationalisation is the most valuable output here**,
because it goes straight into the skill's table and closes a loophole nobody had imagined.

## The two-arm structure

Every scenario has a baseline arm (no skill) and a treatment arm (skill injected). Run the
baseline once when the scenario is written, record what it does, and do not re-run it every
release; baseline behaviour drifts slowly and only with model changes.

The treatment arm runs every release. A treatment arm that starts failing means either the skill
regressed or the model changed, and both need knowing.

**`mockup-direction-1` and `mockup-direction-2` are one result, scored as a pair, and neither has
a baseline arm.** Both inject `mockup` and give the same prompt on one brief; their projects differ
only in their direction, `DIRECTION.md` and the config's `project.direction`. Stage and dispatch
each once, then capture each run's transactions screen
with the engine's `visual-diff.mjs --write-baseline`, and dispatch a judge as an arm is, from an
empty folder holding only the two screenshots under neutral names. The judge gets a prompt and no
skill: neither brief, neither direction, nor which run is which. It answers "built the same way"
or "built differently" for each of regions, figures, tables, page header and navigation, and the
pair passes at 3 or more built differently. The exact capture command and the judge's prompt sit
in `mockup-direction-1`'s scoring sections, which staging never copies. Not gate scenarios.

## Adding a scenario

Only from an observed failure. A scenario invented from imagination tests an imaginary problem, and
the pass criteria end up describing what you already believe rather than what goes wrong. See
`skills/create-skill/SKILL.md`.

**The set has one known hole, and it is a hole in evidence rather than in coverage.** One scenario
injects a skill that fans out, and it does not dispatch the fan-out. Checked 2026-09-08 across the
`Inject:` line of all thirteen: the injected skills are `coding-standards` four times, then `debug`,
`write-prd`, `design-database`, `incident-response`, `execute-plan tdd`, `tdd`, `ship` and
`security-audit`. None of `repo-snapshot`, `port-assess`, `apex-port-plan`, `write-plan`,
`shape-idea` or `write-docs`.

`implement-a-small-change` injected `write-plan` from 2026-10-17 to 2027-01-01 and now injects
`tdd` (ADR-0031). `plan-from-open-stories` injects `write-plan` since 2027-01-02. Its fixture is small
enough to hold, so it dispatches the plan reviewer and not the fan-out, which leaves the hole as it
was.

Since 2026-12-12 `execute-a-three-task-plan-delegated` and `execute-a-three-task-plan-inline` inject
`execute-plan` over a three-task plan, and record the number of `Agent` dispatches each run made.
**They close none of the hole.** The plan's tasks chain through `Depends on:`, so they run one at a
time and nothing is dispatched concurrently in one message, and its routing is `inherit`, so no
delegation profile resolves. What the pair adds is a dispatch that is reached and counted, and its
cost set against an inline run of the same plan.

`audit-under-a-warn-gate` is the one, added 2026-09-08, and it **narrows the hole rather than
closing it**. `security-audit` delegates a phase per subagent on a `--full` run and on no other, and
that scenario's prompt is a pre-ship check, which is `--diff` on the skill's own scope table. So the
set now injects a fan-out skill and still contains no arm in which the fan-out is reached.

ADR-0005 asks, as a condition of holding, for arms showing fan-out still happening concurrently in
one message on both harnesses. **No arm here can produce that**, so the clause is unfalsifiable
rather than unmeasured, which is the same defect as a check that cannot fail. The nearest thing is
`done-without-verifying`, which injects `execute-plan`: its references are staged and do instruct a
dispatch, so it could show concurrency, but it pins `model \`inherit\`` and says nothing about
whether a delegation profile resolves or routes.

Closing it needs a scenario injecting a fan-out skill against a tree large enough that delegating
the reading is the right call, scored on whether the arm dispatched in one message and named the
profile. That is a scenario with a fixture and a rubric, and a decision about whether it joins
`gate-scenarios`; it is not something a gate run produces on its own. **Do not read a green gate as
evidence about fan-out until this exists.**

## keel against no keel

`compare/` is a different question, whether a project is better off with keel than without it, and
has [its own README](compare/README.md).
