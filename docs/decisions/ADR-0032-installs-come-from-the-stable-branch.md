# ADR-0032: Installs come from the stable branch

| | |
|---|---|
| Status | accepted |
| Date | 2027-01-02 |
| Deciders | Bernard Tebandeke, choosing the `stable` branch over naming each tag in a second pull request |
| Requirements | none |
| Supersedes | none |
| Amended by | none |

## Context

The marketplace entry's `source` was `./`, the marketplace's own clone, which is `main`. A new install
got every merged change at once, labelled with the version of the last release, and someone already on
that version got nothing. Two different copies could both say 0.34.1, and new users ran skill changes
that had not been through the release gate.

Three facts limit the choice. The release tag is created when the release is published, after the
version bump has merged. `main` takes a change only with another account's approval. claude.ai's
organisation sync accepts only `github`, `url`, `git-subdir` and relative sources.

## Decision

**The entry's source is this repository's `stable` branch, over HTTPS**, and `stable` is the commit of
the latest published release. The release runbook moves it as the last step, by a push that is never
forced. The type is `url` and not `github`, because Claude Code's documentation says an install from
`/plugin` of a `github` source fails for a user with no GitHub SSH key.

## Alternatives rejected

- **Name the tag in the release's own pull request.** Between the merge and the publication the tag
  does not exist, and an install or update then fails.
- **Name the tag in a second pull request after publication.** It works, at the cost of a second
  approval for every release.
- **A workflow that moves `stable` when a release is published.** It needs a token that can write to
  this public repository, and GitHub may refuse it a commit that changes a workflow file. Worth
  revisiting if the manual step is ever missed.
- **A zip attached to the release.** claude.ai's organisation sync does not accept that source type.

## Consequences

- A release reaches nobody until `stable` moves. The runbook has the step, a check and a symptom row.
- `stable` must exist before this change merges, and must never be deleted: installs and updates fail
  without it. An installed copy keeps working.
- A local clone added as a marketplace installs the release. `claude --plugin-dir` runs the clone.
- A change to the marketplace file still takes effect when it merges to `main`.

## Evidence

2027-01-02, Claude Code 2.1.358, with the real commits served from a local copy of this repository: a
fresh install took 0.34.1 at the release's commit and not a file that was only on `main`; a version
bump on `main` alone offered no update; moving `stable` and running `claude plugin update` installed
the new version; with `stable` deleted the update failed and the installed copy stayed. Not tried: an
install on claude.ai.
