# ADR-0030: A new project enforces from the start

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-31 |
| Deciders | Bernard Tebandeke, choosing "Fix defaults, then compare" on a summary of this approach |
| Requirements | none: the sweep of 2026-12-31 against keel's core promise |
| Supersedes | none |
| Amended by | none |

## Context

keel promises that a sensitive change gets a person and a full review, and that done means tested.
On a sample project with a `src/auth` folder, straight after `keel init`, neither held:

- `hard_block_paths` was not written and nothing said so. `sensitive-guard` was therefore silent,
  and `keel plan risk` gave every change the light review.
- `gates.done_verified` was `warn`, so a turn that edited code and ran no test ended with a note.
- The push guard was not installed, and only `keel doctor` mentioned it.

Every one of these was a setting a team had to find first. `done_verified` was `warn` on purpose: a
hook that refuses to end a turn was thought too much to switch on without being asked.

## Decision

**On a project with no profile, and with `--force`, `keel init` and `keel new` write the enforcing
answers.**

- `hard_block_paths` lists the paths whose names say auth, money movement, credentials or
  migrations, and the CI workflows. It is a first draft: `init` prints it and asks for a correction.
- `gates.done_verified` is `required` where a test command was found, and `warn` where none was.

**The push guard is offered, not installed.** `init` names the command. It writes into a developer's
own git directory, once per clone, so it stays their act.

**A project that has a profile keeps every value.** `keel init` there adds neither setting.
`keel doctor` warns when `hard_block_paths` is absent and some path has a sensitive name, and names
the paths. An empty list is the answer "none" and is not warned about.

## Alternatives considered

### A: Ask at `keel init`

It would get a better list. Lost: `init` asks nothing today and is run by Claude and by CI, where
there is nobody to answer. Printing the draft puts the same question where a person can act on it.

### B: Add the settings to existing profiles too

It would reach every project. Lost: a gate would start refusing work in a repository whose team
never chose it, on the day they upgraded.

### C: Read file contents, not only names

It would find a payment in `src/utils.ts`. Lost: a word such as `amount` or `token` appears all over
ordinary code, and a list that names half the repository is one nobody corrects.

## Consequences

- A new project sees more prompts. The CI workflows are on nearly every list, so a commit that
  changes one, the first commit after `init` included, asks a person.
- With nobody to ask, as in `claude -p`, an ask is a refusal. An unattended run on a new project
  cannot commit to a listed path until a person edits the list.
- The names are wrong both ways. A `src/auth` that holds only a logo is listed, and sensitive code
  under an ordinary name is missed, in silence. A list that exists is not evidence that it is complete.
- `keel init --force` writes the list again from the names and drops a hand-made one, as it does
  every other value.

## Verification

`tests/test-keel-5.sh`, in "a new project enforces", covers what is listed and what is not, both
values of `done_verified`, the offer, an existing profile left as it was, and each answer from
`keel doctor`.
