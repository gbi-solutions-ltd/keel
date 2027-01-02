# ADR-0033: A pull request without a review asks

| | |
|---|---|
| Status | accepted |
| Date | 2027-01-02 |
| Deciders | Bernard Tebandeke, choosing "All eleven" on a card that named this among the fixes |
| Requirements | none: the review of what keel had put off after 0.35.0 |
| Supersedes | none |
| Amended by | none |

## Context

keel's promise is that code is reviewed before it reaches a pull request. Its skills say so: `tdd`,
`execute-plan` and `ship` each end in a review. Nothing held it. A session that skipped the skill, or
was asked only to open a pull request, opened one nobody had read, and nothing said so.

## Decision

**A hook asks a person before a pull request is opened in a session where no review ran.**
`hooks/pr-guard` runs on `gh pr create`, `glab mr create`, a `gh api` call that posts to a
repository's pulls, and a connector's tool for the same. It reads the session's transcript for a
skill, an agent or a typed command that says review.

- `gates.review_before_pr` is `required` (ask), `warn` (say so, let it through) or `off`.
- A new project gets `required`. Re-running `keel init` on an existing one writes `warn`, as it does
  for `done_verified` ([ADR-0030](ADR-0030-a-new-project-enforces-from-the-start.md)). Until then
  the key is absent and the hook is silent. Schema version 8.
- It asks where it cannot tell. A person is there to answer, unlike at the end of a turn.

## Alternatives considered

### A: Refuse instead of asking

Stronger. Lost: a review can have run in another session or been done by a person, and a change can
need none. Only a person knows, and a refusal would have no honest way through.

### B: Judge the review: which commits it read and what it found

It would catch a review of an older version. Lost: the findings are prose, and a fix after a review
is ordinary, so the hook would ask on most good pull requests and be switched off.

### C: Leave it to a review in CI

`keel ci-review install` does that, after the pull request is open. It is opt-in and costs money on
each run. The two work together.

## Consequences

- A session that reviews and then opens the pull request sees nothing.
- A pull request for a change reviewed elsewhere asks once.
- A review counts when it starts, so one abandoned half way counts. A pull request opened by a
  script or on the website is not seen.
