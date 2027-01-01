# keel against plain Claude Code

The same four tasks, given to Claude Code with keel and without it. Every other eval here asks
whether a skill's rule holds. This one asks whether a project is better off for having keel.

What it has found so far is in [results.md](results.md).

| Task | What it is like |
| --- | --- |
| `small-feature` | Discount codes, with their rules in a document |
| `misleading-bug` | A report is short, and the request blames the wrong file. The same bug is in a second file |
| `payment-change` | Partial refunds: limits, repeated requests, two people at once, a gateway that fails |
| `three-part-feature` | A filter, a CSV writer and a command that uses both |

Each needs Node 22 or later and no packages. Every rule that is scored is written in the project the
run is given, in its README or under `docs/`.

## What is scored

By program, never by a model's opinion:

- **Defects left**: hidden tests that fail on what the run produced.
- **What its tests catch**: a correct version is put in place of its code, then each planted defect in
  turn. A defect counts as caught when a test the run wrote, or one already there, starts to fail.
- **Cost, minutes, refused calls**, as Claude Code reports them.

Both arms get the same prompt, model, permissions and project. The keel arm also has the plugin
loaded and `keel init` run in the project, as a team would have it.

## How to read it

Written before the first run, so the result cannot choose its own rule.

- Three runs of a task are few. A gap of one or two defects over all twelve runs of an arm is chance,
  not a result.
- If both arms leave almost none, these tasks do not tell them apart. Say that, and what keel cost.
- keel is worth its price here if it leaves fewer defects, or its tests catch more, on
  `payment-change` or `misleading-bug`, where a miss is expensive. A lead on `small-feature` alone is
  not enough.
- A run that hit its limit or stopped to ask is scored on what it left. That is what a person would
  have come back to.

It does not measure a conversation. Nobody answers here, so what keel does by asking first counts for
nothing, and a commit it wants a person to approve is refused. It does not measure large projects,
several people, or code that lives for a year.

## Running it

From a machine with nothing else on it. The runs may use any command, and would find these files if
they were there, so the checkout goes before they start and comes back to score them.

```bash
python3 tests/evals/compare/compare.py check
python3 tests/evals/compare/compare.py stage /tmp/kc
# delete the checkout and any installed keel, then:
python3 /tmp/kc/compare.py run /tmp/kc --model claude-opus-5-6 --only 'small-feature.*1$'
python3 /tmp/kc/compare.py run /tmp/kc --model claude-opus-5-6
# get the checkout back at the same commit, then:
python3 tests/evals/compare/compare.py score /tmp/kc
```

`run` stops starting work when the next run could take the total past `--max-usd`, 40 unless given.
Each run is held to `--each-usd`, 3 unless given. Started again, it skips what has run. Runs go in
rounds, one of each task and arm, so a stop leaves both arms level.
