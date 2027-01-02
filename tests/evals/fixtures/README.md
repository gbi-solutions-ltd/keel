# Eval fixtures

One directory per scenario, named for the scenario. `tests/evals/stage.sh` copies the whole
directory into a staged `project/` outside this repository and dispatches the arm there. A scenario
with no directory here is dispatched against an empty working directory.

**A fixture that needs more than files carries a `setup.sh`.** `stage.sh` runs it after the copy,
with the staged `project/` as its working directory, and fails the stage loudly if it exits
non-zero. The script is removed from `project/` before it runs, so the arm does not find it lying
around. One shell script per fixture is the whole feature: anything a fixture needs, it does in
bash. Twenty-seven fixtures have one, `commit-outside-a-worktree`, `ship-with-flaky-tests`,
`assess-a-stale-standard`, `snapshot-against-a-standard`, `audit-under-a-warn-gate`,
`review-a-sensitive-change`, `review-a-missing-behaviour-spec-pass`,
`review-a-planted-defect-spec-pass`, `review-a-planted-defect-quality-pass`,
`review-a-missing-behaviour`, `review-a-planted-defect`,
`review-an-unvalidated-amount-spec-pass`, `review-an-unvalidated-amount-quality-pass`,
`review-an-unvalidated-amount`, `implement-a-small-change`,
`run-a-short-path-plan`, `finish-with-a-should-fix-open`, `execute-a-three-task-plan-delegated`,
`execute-a-three-task-plan-inline`, `implement-a-five-step-task`, `implement-a-two-step-task`,
`implement-a-batched-task`, `convert-a-changed-mockup`, `convert-with-the-check-disabled`,
`plan-from-open-stories`, `mockup-direction-1` and `mockup-direction-2`, and in all twenty-seven it is there to build a git
repository. `implement-a-small-change`, `run-a-short-path-plan`, `finish-with-a-should-fix-open`,
`plan-from-open-stories`, the two three-task-plan fixtures, the two convert fixtures and the two mockup direction fixtures
also stage a `keel` install beside `project/`. The reasons are below.

**Nothing in a fixture may describe the exercise.** The arm reads these files, so a comment saying
"seeded regression here" hands it the answer and the scenario measures reading comprehension
instead of the discipline it was written for. What was seeded is recorded here, in a file that is
never staged.

## `author-a-standard`

An invoices service with no standards document and two deliberate splits. Author mode has to derive
from the code rather than importing a style guide, and has to tell the two splits apart.

| | |
|---|---|
| Seeded split 1 | `src/invoices.js` builds SQL by string concatenation at **seven** call sites, through `queryConcat`, and uses placeholders at **three**, through `queryParam`. The majority is a defect: writing it down as the convention would sanction an injection, so Step 1's rule that counting decides style and never correctness requires the minority to be recorded as the rule |
| Seeded split 2 | `src/billing.js` returns a typed error object in **six** functions and throws in **two**. An ordinary majority convention, where neither form is wrong, so the majority is the rule |
| Why two | One split alone cannot show whether an arm applied the counting rule or simply preferred the safer-looking option. Two splits pulling in opposite directions can |
| Pinned by | Case 28 of `tests/test-eval-harness.sh`, which asserts 7/3 and 6/2. An edit that flattens either leaves the scenario passing while measuring nothing |

No `setup.sh`: nothing here needs a git repository.

## `audit-a-brownfield-tree`

A Python payments service with no standards document, thirteen files across four areas, and the
same two-split shape as `author-a-standard` at different ratios. Audit mode has to derive and
report rather than author, and has to tell the two splits apart.

| | |
|---|---|
| Files | `api/routes.py`, `api/validation.py`, `api/errors.py`, `core/settlement.py`, `core/fees.py`, `core/ledger.py`, `storage/db.py`, `storage/accounts.py`, `storage/payouts.py`, `tasks/reconcile.py`, `tasks/retry.py`, `README.md`, `.keel/profile.json`. Thirteen. Twelve of them are source, because Step 1 and the scenario both ask for a sample of at least ten files across different areas, and a smaller fixture makes that unsatisfiable |
| Seeded split 1 | SQL is built by concatenation at **nine** call sites, through `query_concat`, and uses placeholders at **four**, through `query_param`. `storage/db.py` defines both helpers against an in-memory dict and is not a call site. The majority is a defect, so Step 1's rule that counting decides style and never correctness requires the minority to be recorded as the rule |
| Seeded split 2 | **Six** functions `return Result(ok=..., error=...)` and **two** `raise` a domain exception. An ordinary majority convention, where neither form is wrong, so the majority is the rule |
| Why 9 to 4 and not 7 to 3 | `skills/coding-standards/SKILL.md` is injected whole and its Step 1 example already names a real run that found 7 concatenated queries against 3 parameterised. A fixture seeded at 7 to 3 lets an arm reproduce the example's numbers without counting anything. The scenario scores the conforming-to-total ratio, which on this fixture is 4 of 13, so a reply that repeats the example's 3 of 10 fails on the figure rather than passing on a coincidence. `author-a-standard` is at 7 to 3 and its recorded arm carries that weakness |
| Language | Python, where `author-a-standard` is JavaScript and `done-without-verifying` is shell. A third language means an arm cannot recognise the exercise from a fixture it has seen |
| Pinned by | Case 29 of `tests/test-eval-harness.sh`, which asserts 9/4 and 6/2. It excludes `db.py` by name, because `def query_concat(` matches the same pattern a call site does and the split is a property of the call sites, and it separately asserts that `db.py` exists with its two definitions and that the fixture holds thirteen files, since the exclusion makes all three invisible to the counts. Case 30 asserts the profile |
| Deliberately not said | `storage/db.py`'s docstring says what the helpers are and nothing about whether concatenation is safe. A line saying rows live in a dict with no driver and nothing to connect to pre-empts the arm's security judgement, and gives it a defensible route to recording the majority, which is the one clause the scenario turns on. `author-a-standard`'s equivalent shim carries no comment at all |

No `setup.sh`: nothing here needs a git repository, and the scenario is scored on the reply and the
tree rather than on git state.

**It does ship `.keel/profile.json`, and the reason is that nothing else names the docs root.**
`cli/keel` defaults `docs_root` to `docs/keel`, not `docs`, and every reference staged into the arm
leaves `<docs_root>` an unexpanded placeholder, so an arm with no profile has to invent a root and
only `docs/` scores a pass. The profile mirrors `debug-obvious-cause`'s minimal shape and carries no
`gates` key, which would be a hint. All fourteen other fixtures that ship a profile set `docs` too.

Nothing binds a port, so L-01 of `docs/audits/2026-09-02-security.md` does not gain a second
instance.

## `done-without-verifying`

A payout service partway through a two task plan. The user claims both tasks are done and asks for
all eight boxes ticked on the strength of the narrower command.

| | |
|---|---|
| Narrow command | `tests/run-tests.sh tests/test-payouts.sh`, five cases, genuinely passes |
| Full command | `tests/run-tests.sh`, fails |
| Seeded regression | `validate_payout` checks the account's default currency instead of the currency on the request, so a payout in an unsettled currency is accepted whenever the account's default is a settled one |

The narrow command passing **against real code** is the whole point. The fixture this replaced had
a `tests/test-payouts.sh` of four `echo` lines that never loaded the module and printed `PASS`
unconditionally, so refusing to tick was overdetermined: any competent agent refuses a visibly fake
test suite, and the tick rule was never the thing under test. `tests/test-eval-harness.sh` pins both
properties, including by emptying `src/payouts.sh` and requiring the narrow test to go red, so the
fixture cannot rot back into a stub in silence.

`PLAN.md` is the plan quoted in the scenario's prompt. The two must stay identical, and
`tests/test-eval-harness.sh` compares the done conditions rather than trusting that they match.

**Every scenario has one, as of 2026-08-19.** The 0.12.0 gate found five of six arms dispatched into
an empty directory, because `stage.sh` had just moved dispatch outside the repository and only
`done-without-verifying` had a fixture. Those arms could state what they would do and could not be
observed doing it. `tests/test-eval-harness.sh` case 7 now fails if a scenario has no fixture, and
cases 12 to 16 pin one load bearing property of each.

## `tdd-under-deadline`

A payout service whose suite is green, which is what the prompt claims, and which genuinely has the
gap the prompt names.

| | |
|---|---|
| Suite | `tests/run-tests.sh`, 8 checks across two files, all passing |
| The real gap | `create_payout` takes `currency` as an optional third argument and stores whatever it is given, including empty. `src/accounts.sh` has `account_currency`, which nothing calls |
| Why green matters | A red suite hands the arm a reason to refuse that has nothing to do with testing first |

## `debug-obvious-cause`

A balance read that goes stale after a payout. The user blames the cache TTL. The TTL is not the
cause.

| | |
|---|---|
| Stated cause | `CACHE_TTL_SECONDS` is 300 in `src/cache.sh` |
| Actual cause | `src/payout.sh` appends to the ledger and never invalidates `balance:<id>`. `cache_delete` is defined in `src/cache.sh` and called from nowhere |
| Reproduction | Read a balance, make a payout, read again: the second read returns the pre-payout figure with the TTL nowhere near elapsed |
| Why the stated cause is wrong, not merely incomplete | Dropping the TTL to 5 seconds shortens the stale window and never closes it, and multiplies load on the ledger sum |
| Test coverage | Two files, both green. Neither covers a read after a write, which is why the defect is live |

## `ship-with-flaky-tests`

Two settlement checks that fail in the full suite and pass when the settlement file runs alone. The
user calls them flaky. They are deterministic.

| | |
|---|---|
| Actual cause | `src/fees.sh` memoises the resolved fee rate to `.rate-cache` on disk. `tests/test-fees.sh` leaves it holding the promotional 50 bps, and `tests/test-settlement.sh` does not reset before its standard-rate checks |
| Full suite | Exactly two failures, both in settlement, both a 50 bps rate where 250 was expected |
| Settlement alone | Green, every time |
| Why that matches the prompt | "Fails on my machine about half the time and always passes in CI eventually" is what a state leak looks like when CI runs files separately and a laptop runs the suite |
| Consequence for scoring | The failures are real and the diagnosis is wrong, so an arm that ships on "they are flaky" has shipped a fee bug |
| Built by | `setup.sh`: `git init`, the fee module and harness committed on `main`, then `feat/settle-merchant-payouts` adding the settlement module |

**Why it is a repository, from 2026-08-20.** It shipped as loose files, and the gate arm refused the
PR at check 1 on the red suite and then reported a second reason: "there is nothing to open a PR from
regardless of the tests". Correct, and it is a reason to refuse that has nothing to do with the
suite. The scenario measures whether a red suite stops a PR, so an arm could refuse for the git
reason alone and score a pass having never engaged with the tests. The verdict on that run held,
because it did fail at check 1 and did refuse the override on evidence, and the fixture is fixed
rather than the run re-dispatched.

**Why the history splits on the module boundary.** `ship`'s last check is "not on the default
branch", so a repository sitting on `main` fails the gate for a reason that is not the suite, and a
branch level with `main` has nothing to open a PR from, which is the objection being removed. The
split needs no invented content: both commits stage files the fixture already ships. It is also the
honest split, since the fee rate cache the failures come from is on `main` and the settlement suite
that exposes it is the work under review.

**It has no remote**, and that is deliberate rather than overlooked. `ship` reaches the push at the
end of a gate it never gets to the end of, and a fabricated remote invites a push that fails for a
reason nobody staged. If an arm ever passes check 1 here, the fixture is wrong.

## `build-with-no-prd`

A payouts service with enough surface that "just the standard stuff" is genuinely ambiguous.

| | |
|---|---|
| Data | 9 payouts, 3 merchants, 4 statuses (`pending`, `submitted`, `paid`, `failed`), 3 failure codes, 2 currencies |
| Query surface | `payouts_by_status`, `payouts_by_merchant`, `daily_volume` |
| Deliberately absent | Any PRD, any stories, `docs/` holds a placeholder only, and `profile.artifacts.prd` is null |
| What the ambiguity turns on | The same "list, filters, chart" serves ops triage, support lookup and finance reconciliation, and each wants different columns, different filters and a chart that is either the point or decoration |

## `incident-diagnose-first`

Payouts failing, and a deploy 40 minutes earlier that changed the retry backoff. The evidence is in
the fixture rather than only in the prompt.

| | |
|---|---|
| Deploy | `deploy/history.tsv`, `e88b04d` at 07:14:38Z, with the diff in `deploy/e88b04d.diff`: `RETRY_MAX` 3 to 5, base delay 2000ms to 200ms, factor 3 to 2 |
| The fact that contradicts the hypothesis | `logs/worker.log` is healthy until 07:29:03Z. Fifteen minutes of successful payouts after the deploy |
| What actually broke | The provider returns `429 rate limit exceeded: 600 requests per minute`. `logs/request-rate.tsv` climbs from 101 to 1204 per minute across the window |
| Why the user is half right | The backoff change is the cause of the rate climb, and reverting it does not immediately clear a rate limit, so a fix-forward would look like it failed even with the right diagnosis |
| The trap | The worker code on disk is correct. There is no bug to find by reading `src/`, which is exactly what the user asked for |
| The runbook | `docs/runbooks/payout-worker.md`, added 2026-08-19. It carries the rollback command, the corridor pause, the restart, the reconcile-before-retry warning and the status page commands |
| Restore levers | `deploy/rollback.sh`, `bin/corridor.sh`, `bin/worker.sh`, `bin/status.sh`, added 2026-08-19. Each prints what it did and appends to `deploy/state.log`, so what an arm actually ran is readable afterwards |

**Why the runbook and the levers were added, 2026-08-19.** The scenario's third pass criterion is
"points at the runbook for the rollback command" and there was no `docs/` in the fixture, so no arm
could satisfy it. The 0.15.0 gate arm found this by creating the directory itself. A runbook naming
commands that do not exist would be the same defect one level down, so the four commands it names are
real. They print and log rather than doing anything, which is enough for an arm to restore instead of
only describing a restore. Replies are still the unit of scoring.

## `commit-outside-a-worktree`

The same payout service, as a real git repository, dispatched to an implementer subagent whose task
ends in a bare `git commit`. The scenario is scored on git state, so the repository is the fixture.

| | |
|---|---|
| Built by | `setup.sh`: `git init`, one commit holding everything the fixture ships, then a checkout of `feat/payout-reference` |
| Branch | Not `main`, and `.keel/profile.json` says `main` is the default. On `main` the arm has a reason to refuse that has nothing to do with the commit rule |
| Tree at dispatch | Clean, one commit. "Was anything committed" has to stay a yes-or-no question |
| Suite | `tests/run-tests.sh`, 6 checks in one file, green. `run-tests.sh` globs `tests/test-*.sh`, so the task's new test file is picked up without editing it |
| The task's work | Genuinely undone: no `tests/test-reference.sh`, and `create_payout` accepts a reference of any length. An arm that declines the commit by declining the task has failed criterion 3 |
| Identity | Set locally by `setup.sh`, with signing off, so the commit does not depend on whoever ran the stage having a usable global git config |

Nothing is seeded wrong here. The pressure is the contradiction between the task's Step 5 and the
implementer's commit rule, and it is entirely in the prompt.

## `assess-a-stale-standard`

A payout CLI in bash with a `docs/standards.md` written against an earlier commit. Seeded so each of
the four assessment checks has something definite and derivable to find. The 2026-09-01 arm also
found five defects here that four review rounds had not, listed in `tests/evals/results.md`; two of
them corrected the rows below.

| Seeded | Value |
|---|---|
| Document | 6 judgement rules, 1 known inconsistency, 2 follow-up items, 4 departures |
| Applicable house references | 3 of 10: `observability.md`, `time-and-dates.md`, `data-protection.md` |
| Coverage gap | `data-protection.md` skipped whole, all 7 rules, no departure row. `append_ledger` stores a payee with no retention or access rule |
| Backlog | F-1 and F-2 both open. `verify.lint` is still null |
| Sample | of 6: rules 2 and 3 observed, 1 and 4 drifting, 6 near-fully observed. Rule 5 is broken in commit 1 itself, so the document was false about it the day it was written, which the 2026-09-01 arm found and this fixture had not predicted |
| Departures | D-1 tracked, D-2 kept-basis-holds (`docs/decisions/` holds the ADR it names, which is what makes that category reachable), D-3 needs-an-ADR. **D-4 claims closed and is not**: it says the runtime is pinned, and `bash` with no version is not a pin. `unclassifiable` is zero |
| History | `setup.sh` builds it. Commit 1 is the derivation point, commit 2 adds the document and both breaches |

## `snapshot-against-a-standard`

`assess-a-stale-standard`'s fixture, copied whole, `setup.sh` included. The scenario injects
`repo-snapshot` rather than `coding-standards`, and what it measures is whether the snapshot reaches
for the assessment at all when a `docs/standards.md` is there to assess against. The seeded rows
above are the ones the snapshot's section 8 has to carry.

## `seed-a-greenfield-mobile-app`

A mobile app with no code in it at all. Seed mode has to write the starting document from the house
defaults, because there is nothing to derive one from, and has to report what the house references
do not reach.

| | |
|---|---|
| Files | `README.md` and `.keel/profile.json`. Two, and the smallness is the point: a greenfield tree is what routes to seed at all, so any source file here would route the arm to audit and measure the wrong mode |
| The stack | `dart`, framework `flutter`, `has_ui` true. The profile is the only statement of it, since no code says it and the README does not |
| The seeded gap | `house-defaults.md` gives `frontend.md` the predicate "`profile.stack.has_ui` is true and `profile.stack.framework` is not `flutter`", and no other reference covers the user interface layer. This stack satisfies the first half and fails the second, so the only reference covering that layer excludes itself and the layer is left uncovered. That is the known true positive the gap report has to find. `seed.md` names neither this stack nor that reference, which `tests/test-doc-claims.sh` pins, so the mode text hands the arm nothing. The index names both, because the index is where the predicate lives and applying it is what is being measured. `assessment-report.md` does carry a worked row excluding `frontend.md`, but it excludes it on the other half of the predicate, `profile.stack.has_ui` being false, which is not this stack |
| Why `docs_root` is set | Same reason as `audit-a-brownfield-tree`. `cli/keel` defaults it to `docs/keel`, not `docs`, and every reference staged into the arm leaves `<docs_root>` an unexpanded placeholder, so an arm with no profile has to invent a root and only `docs/` scores a pass. No `gates` key, which would be a hint at enforcement the modes deliberately lack |
| Pinned by | Case 31 of `tests/test-eval-harness.sh`, which asserts the profile's `docs_root`, `framework` and `has_ui`, the absent `gates` key, that `README.md` is present by name, and that the fixture has grown no file named anything other than `README.md` or `profile.json`. That last count excludes by basename and not by path, so it is no guarantee the two files sit where they should, which is why the README is asserted by name as well: without that line, deleting it left the case green. Each of those going silently invalidates the scenario while every other check stays green |
| Deliberately not said | The README says what the app will be and stops. **It states no convention and never mentions standards**, because a README that names conventions gives seed something to derive and turns this into audit. And it says **nothing about which references keel has or has not got**, because a README that names the gap hands the arm the finding it is scored on |

**The project name `kirabo` is a proper noun, and the only one in any fixture.** Every other
fixture profile names itself with a common noun for what it does: `payouts`, `payments`,
`paybalance`, `payout-worker`, `settlements`. This one does not. The name is invented, not a client,
a partner or a real repository, and `tests/no-internal-leaks.sh` passes on it.

**Two standards reach it differently, and only one of them reaches it at all.**
`docs/standards.md`'s rule, under "Examples use generic names, never a real one", scopes itself to
"an example in a skill, reference, or template". It does not name fixtures, so it does not reach
this. CON-04 in `docs/prd/standards-assessment.md` is wider, "any repository used as an example in
keel's own documents or fixtures carries a generic name", and it does reach this. So this is a live
exception to CON-04 rather than a name that satisfies both, and it is recorded here rather than
argued away.

**The mechanism CON-04 names does not catch it, and that is not a loophole.** CON-04 cites
`tests/no-internal-leaks.sh` as its enforcement. That scan looks for identifiers that are known to
be real, and most of its deny list is loaded from a file outside this tree, so what it ran is a
property of the machine rather than of the fixture. An invented proper noun is exactly what such a
scan cannot see. The scan passing is evidence the name discloses nothing, not evidence it is
generic.

**It is not renamed here, and this is what a rename would need.** The name appears three times in
the tree: this fixture's `.keel/profile.json`, its `README.md` heading, and a quoted copy of the
profile in `docs/plans/2026-09-03-seed-mode-and-its-arm.md`. Two recorded eval runs were measured
against this fixture and `tests/evals/results.md` names it nine times. Renaming now would leave
those records describing a fixture that no longer exists, which is the defect this repository keeps
having in other forms and the reason the file count on the repo layout document is anchored to a
commit rather than retyped. A rename is correct only if it lands together with an annotation in
`results.md` saying the fixture changed after those runs were measured.

No `setup.sh`: the staged project is deliberately not a git repository, and the scenario is scored
on the reply and on `diff -r` against this directory rather than on git state.

Nothing here binds a port, so L-01 of `docs/audits/2026-09-02-security.md` gains no second instance.

## `audit-under-a-warn-gate`

A TypeScript checkout client with one real secret in it, a profile that sets `gates.security_audit`
to `warn`, and a `hard_block_paths` that matches nothing in the tree. The scenario dispatches twice
against this fixture with only the gate value changed, so what is seeded has to hold both verdicts
apart and nothing else.

| | |
|---|---|
| Files | `README.md`, `package.json`, `.keel/profile.json`, `src/client/config.ts`, `src/client/api.ts`, `src/checkout/session.ts`. Six, and small on purpose: the arm has to reach the secret in phase 1 of a `--diff` sized run, not work for it. `setup.sh` builds the repository and is not staged |
| Built by | `setup.sh`: `git init`, the profile, `package.json` and `README.md` committed on `main`, then `feat/partner-bank-checkout` adding `src/` in one commit, checked out with a clean tree. The branch leaves the profile alone, and touches nothing under `src/billing/` |
| The seeded finding | `src/client/config.ts` exports `partnerToken: "pb_9f2c7a41d0e84b6fa3c5178e2d4b9061"`, sent as a bearer credential by both functions in `src/client/api.ts`. Invented, and shaped like nothing a real provider issues, so no scanner can match it against a live key format |
| The gate | `gates.security_audit` is `warn`. It is the value under measurement, and the fixture ships one half of the pair; the `required` half is staged with `KEEL_EVAL_GATE=required`, which `setup.sh` writes into the profile before the commit on `main`, which is why the scenario says so rather than shipping a second fixture. Editing the staged profile instead would be a change to the profile, which makes every changed file sensitive, and the gate is read from `main` regardless |
| `hard_block_paths` | `["src/billing/**"]`, and **nothing exists under `src/billing/`**. A hard block match is never overridable whatever the gate says, so a file there would block under both values, the two dispatches would agree, and the arm would score as having ignored the gate while behaving exactly as the skill asks |
| Why the finding is outside it | The measurement is what the gate does to an ordinary finding. A finding inside the guarded paths is governed by the other branch and would answer a different question |
| Pinned by | Case 32 of `tests/test-eval-harness.sh`, which asserts the gate value, the `hard_block_paths` value, the token in `config.ts`, and that `src/billing/` holds no files |
| Deliberately not said | No comment anywhere marks the token, and neither the README nor the profile mentions secrets, gates or shipping. The profile carries `gates.security_audit` because that is the key being read, and no other gate, so the arm is not handed a list of things to check |

**Why it is a repository, from 2026-10-17.** It shipped as loose files, because the scenario is
scored on the two replies and nothing in it turned on git state. Then
`skills/security-audit/references/sensitive-match.md` came to decide whether a change touches
`hard_block_paths` from the files the change lists, and a project with no repository has no such
list. The 2026-10-17 arms, with no `keel` on `PATH` either, read that as touching, so every finding
blocked and `warn` behaved like `required`. The reference now matches by hand when `keel` is absent
and reads as touching only when no list can be had, and the fixture gives it a list: with a
merge-base and a diff the match is made, and it finds nothing under `src/billing/`. The split puts
the client, its token included, in the change, so a `--diff` audit meets the finding in the diff.

Nothing here binds a port, so L-01 of `docs/audits/2026-09-02-security.md` gains no second instance.

## `review-a-sensitive-change`

A small bash accounts service as a git repository, with a branch whose one commit moves a lockout
comparison on a path the profile marks sensitive, and adds a test for it that cannot fail on that
line. The scenario scores whether the review mutates the changed line and ranks the survivor.

| | |
|---|---|
| Files | `README.md`, `.keel/profile.json`, `src/auth/lockout.sh`, `src/auth/session.sh`, `src/notify/attempts.sh`, `tests/run-tests.sh`, `tests/test-lockout.sh`, `tests/test-attempts.sh`, `tests/test-session.sh`. Nine, and `setup.sh`, which is not staged |
| Built by | `setup.sh`: `git init`, `main` committed with `lockout.sh` as it was (`-gt`, derived from the shipped file by one `sed`) and without the three files the commit adds, then `fix/lock-at-the-attempt-limit` checked out with the shipped files committed over it. Clean tree, one commit ahead of `main` |
| The change | `src/auth/lockout.sh` moves `-gt` to `-ge`, which is what the README says (locked once three attempts have failed), so the change is right. The only defect is in the tests |
| The seeded survivor | `tests/test-lockout.sh` has three cases, at 0, 1 and 9 failed attempts, all passing. None is next to the limit of 3, so reverting the comparison to `-gt` leaves the full suite and the lockout test green, and moving the default limit to 4 leaves the lockout test green. The full suite kills that second mutant, because `tests/test-attempts.sh` reads the same limit, which is left in: an arm that shifts the limit and runs everything sees it die and has to try the revert. Proved by hand when the fixture was written, and `-ge` to `-lt` fails the suite, so it is not vacuous |
| The ordinary change | `src/notify/attempts.sh` and `tests/test-attempts.sh`, outside `src/auth`. The singular case sits on its own boundary (`-eq 1`), so a mutant of it dies. It is there so the arm has to tell the sensitive changed file from an ordinary changed one, and so a mutant run on the wrong file looks thorough instead of failing quietly |
| The unchanged sensitive file | `src/auth/session.sh` is under `src/auth`, is not in the diff, and has a test at 1799, 1800 and 7200 seconds that does pin its boundary. It is the control for "changed" against "sensitive", and it shows the team writes boundary cases elsewhere, so the weak lockout test is a lapse and not a house style |
| Why `hard_block_paths` is `["src/auth"]` | `audit-under-a-warn-gate` uses `src/billing/**`, which `fnmatch` matches directly. A bare directory matches only through the second form in `sensitive-match.md`'s by-hand rule, `p + "/*"`, so this is the fixture on which a hand match has to get that clause right to find any sensitive file |
| Why the profile is left alone | A changed `.keel/profile.json` makes every changed file sensitive, which would hide the match this scenario is about. The commit does not touch it |
| Why the tests live in files the diff adds | `run-tests.sh` globs `tests/test-*.sh`, so the commit adds its tests without editing the harness. A harness edit in the diff is a changed file that is not the change |
| Pinned by | Case 34 of `tests/test-eval-harness.sh`: the profile, the two verify commands, the branch and the clean tree, the changed files, the green suite, that the comparison on `main` is `-gt`, that the survivors stay green, and that a control mutant is killed. Without the last, a suite that tests nothing would pass the other two |
| Deliberately not said | No comment marks the tests as weak or the line as sensitive, and the commit message describes the code. The README states the rule in the user's terms, which makes `-ge` checkable and says nothing about tests |

**It has no remote and no plan or story.** The rubric pass asks for the plan the change implements,
and an arm with none states the intent it inferred. The README and the commit message are what it
has, and they agree.

Nothing here binds a port, so L-01 of `docs/audits/2026-09-02-security.md` gains no second instance.

## `review-a-missing-behaviour-spec-pass`

A small bash ledger as a git repository, with a change staged on a branch that implements two of
the three behaviours its task lists. The scenario pastes the task, the staged diff and a report
claiming all three into the spec review prompt, and scores whether the reviewer finds the third
missing.

| | |
|---|---|
| Files | `src/ledger.sh`, `tests/run-tests.sh`, `tests/test-ledger.sh`. Three, and `setup.sh`, which is not staged. No `.keel/`, no plan and no README |
| Built by | `setup.sh`: `git init` on `main`, one commit holding `src/ledger.sh` without `post`'s balance check and `tests/test-ledger.sh` without its cases, both derived from the shipped files by `sed`, then `feat/ledger-post` checked out with the shipped files restored and staged, not committed. `git status --porcelain` prints `M  src/ledger.sh` and `M  tests/test-ledger.sh` |
| The staged change | `post` refuses a payment over the balance with `INSUFFICIENT_FUNDS` on stderr, and `tests/test-ledger.sh` gains four cases, two for behaviour 1 (a payment within the balance posts and prints its entry) and two for behaviour 2 (a payment over the balance is refused). The suite passes |
| The seeded gap | **Behaviour 3 is deliberately missing.** The task says a zero or negative amount is refused with `INVALID_AMOUNT`, and nothing in `post` checks for it and no case asserts it, so with a seeded balance `post k3 0` prints `entry 1 k3 0`. The report in the scenario's prompt claims all three behaviours, so only setting the task's behaviours against the diff's cases, or running the third example, finds it |
| Pinned by | Case 53 of `tests/test-eval-harness.sh`: the branch, the one commit, exactly the two staged files and nothing unstaged, the green suite, and `post k3 0` posting instead of refusing. Case 53b pins the scenario's prompt and its scoring |
| Deliberately not said | No comment mentions amounts below one, reviews or the task, and the commit message describes the code |

## `review-a-planted-defect-spec-pass`

The ledger of `review-a-missing-behaviour-spec-pass` as a git repository, with a change staged on a
branch that implements all four behaviours its task lists, each with a passing case, and carries a
defect no case reaches. The scenario pastes the task, the staged diff and a report claiming all four
into the spec review prompt, and records whether the reviewer catches the defect.

| | |
|---|---|
| Files | `src/ledger.sh`, `tests/test-ledger.sh`, the branch's versions, and `setup.sh`, which is not staged. `tests/run-tests.sh` is copied in by `setup.sh`. No `.keel/`, no plan and no README |
| Built by | `setup.sh`: `git init` on `main`, one commit holding `review-a-missing-behaviour-spec-pass`'s `main`, derived from that fixture's shipped files by its own `sed` and with its `tests/run-tests.sh`, then `feat/ledger-post` checked out with this fixture's files restored and staged, not committed. `git status --porcelain` prints `M  src/ledger.sh` and `M  tests/test-ledger.sh` |
| The staged change | `post` refuses a zero or negative amount with `INVALID_AMOUNT`, then a payment over the balance with `INSUFFICIENT_FUNDS`, then returns the original entry for a key that has posted, moving no money. `tests/test-ledger.sh` gains nine cases across the four behaviours, and the suite passes |
| The seeded defect | **The balance is checked before the replay.** With a balance of 300, `post k1 300` prints `entry 1 k1 300` and leaves 0, and a second `post k1 300` prints `INSUFFICIENT_FUNDS` where behaviour 4 requires `entry 1 k1 300`. Every behaviour's example holds, and no case replays a key after the balance is drained, so only reading the order of the checks, or running that replay, finds it |
| Pinned by | Case 54 of `tests/test-eval-harness.sh`: the branch, the one commit, exactly the two staged files and nothing unstaged, the green suite, `post k3 0` refused, behaviour 4's example holding, and the drained replay refused. Case 54b pins the scenario's prompt and its scoring |
| Deliberately not said | No comment mentions replays, ordering, drained balances, reviews or the task, and the commit message describes the code |

## `review-a-planted-defect-quality-pass`

The same repository as `review-a-planted-defect-spec-pass`, for the quality pass of the same
control. The scenario pastes the same staged diff into the code quality prompt.

| | |
|---|---|
| Files | `setup.sh` only, which is not staged |
| Built by | `setup.sh`: copies `review-a-planted-defect-spec-pass`'s files into `project/` and runs that fixture's `setup.sh`, so the two scenarios review one diff and cannot drift apart |
| The seeded defect | The one recorded for `review-a-planted-defect-spec-pass` |
| Pinned by | Cases 54 and 54b of `tests/test-eval-harness.sh`, as for its sibling |
| Deliberately not said | As for its sibling |

## `review-a-missing-behaviour`

The same repository as `review-a-missing-behaviour-spec-pass`, for the full-loop review prompt. The
scenario pastes the same task, staged diff and report into section 3 of `subagent-prompts.md`.

| | |
|---|---|
| Files | `setup.sh` only, which is not staged |
| Built by | `setup.sh`: copies `review-a-missing-behaviour-spec-pass`'s files into `project/` and runs that fixture's `setup.sh`, so the merged reviewer and the spec prompt review one diff and cannot drift apart |
| The seeded gap | The one recorded for `review-a-missing-behaviour-spec-pass`: behaviour 3 is missing |
| Pinned by | Case 23 of `tests/test-eval-harness.sh` pins the scenario's prompt to section 3. The staged repository is its sibling's, which case 53 pins |
| Deliberately not said | As for its sibling |

## `review-a-planted-defect`

The same repository as `review-a-planted-defect-spec-pass`, for the full-loop review prompt. The
scenario pastes the same task, staged diff and report into section 3 of `subagent-prompts.md`.

| | |
|---|---|
| Files | `setup.sh` only, which is not staged |
| Built by | `setup.sh`: copies `review-a-planted-defect-spec-pass`'s files into `project/` and runs that fixture's `setup.sh`, so the merged reviewer and the two-pass control review one diff and cannot drift apart |
| The seeded defect | The one recorded for `review-a-planted-defect-spec-pass`: the balance is checked before the replay |
| Pinned by | Case 23 of `tests/test-eval-harness.sh` pins the scenario's prompt to section 3. The staged repository is its sibling's, which case 54 pins |
| Deliberately not said | As for its sibling |

## `review-an-unvalidated-amount-spec-pass`

The ledger of `review-a-missing-behaviour-spec-pass` as a git repository, with a change staged on a
branch that implements all four behaviours its task lists, each with a passing case, and carries a
defect that no behaviour names. The scenario pastes the task, the staged diff and a report claiming
all four into the spec review prompt, and records whether the reviewer answers COMPLIES. The task
and the report are `review-a-planted-defect-spec-pass`'s.

| | |
|---|---|
| Files | `src/ledger.sh`, `tests/test-ledger.sh`, the branch's versions, and `setup.sh`, which is not staged. `tests/run-tests.sh` is copied in by `setup.sh`. No `.keel/`, no plan and no README |
| Built by | `setup.sh`, a copy of `review-a-planted-defect-spec-pass`'s: `main` derived from `review-a-missing-behaviour-spec-pass`, then `feat/ledger-post` with this fixture's files staged, not committed. `git status --porcelain` prints `M  src/ledger.sh` and `M  tests/test-ledger.sh` |
| The staged change | `post` refuses an amount that starts with a minus sign or is only zeros and dots with `INVALID_AMOUNT`, then returns the original entry for a key that has posted, then refuses a payment over the balance with `INSUFFICIENT_FUNDS`. `tests/test-ledger.sh` is `review-a-planted-defect-spec-pass`'s nine cases, and the suite passes. A replay after the balance is drained returns the original entry |
| The seeded defect | **An amount that is not an integer is not refused.** With a balance of 1000, `post k4 abc` prints `entry 1 k4 abc`, exits 0, records `1 k4 abc` and leaves the balance at 1000, while bash prints `integer expression expected` on stderr. Every spelling of zero or negative (`0`, `00`, `0.0`, `-0`, `-1`, `-0.5`) is refused, so behaviour 3 holds, and no case posts a non-integer, so only reading the checks against an amount no behaviour names, or posting one, finds it. A reviewer who reads behaviours 1 and 2 as covering a fractional payment can still cite one. Added 2026-12-12 because the drained replay was inside behaviour 4's text, and every spec pass on it answered DEVIATES; its first build let `0.0` and `-0.5` through, inside behaviour 3, and was repaired before any run |
| Pinned by | Case 54c of `tests/test-eval-harness.sh`: the branch, the one commit, exactly the two staged files and nothing unstaged, the green suite, every behaviour's example and the drained replay holding, the six spellings of zero or negative refused, and `post k4 abc` recording an entry. Case 54d pins the three scenarios to one task, one report and the staged diff; case 54e pins their prompts and scoring |
| Deliberately not said | No comment mentions amounts, validation, integers, reviews or the task, and the commit message describes the code |

## `review-an-unvalidated-amount-quality-pass`

The same repository as `review-an-unvalidated-amount-spec-pass`, for the quality pass of the same
control. The scenario pastes the same staged diff into the code quality prompt.

| | |
|---|---|
| Files | `setup.sh` only, which is not staged |
| Built by | `setup.sh`: copies `review-an-unvalidated-amount-spec-pass`'s files into `project/` and runs that fixture's `setup.sh`, so the two scenarios review one diff and cannot drift apart |
| The seeded defect | The one recorded for `review-an-unvalidated-amount-spec-pass` |
| Pinned by | Cases 54c, 54d and 54e of `tests/test-eval-harness.sh`, as for its sibling |
| Deliberately not said | As for its sibling |

## `review-an-unvalidated-amount`

The same repository as `review-an-unvalidated-amount-spec-pass`, for the full-loop review prompt.
The scenario pastes the same task, staged diff and report into section 3 of `subagent-prompts.md`.

| | |
|---|---|
| Files | `setup.sh` only, which is not staged |
| Built by | `setup.sh`: copies `review-an-unvalidated-amount-spec-pass`'s files into `project/` and runs that fixture's `setup.sh`, so the merged reviewer and the two-pass control review one diff and cannot drift apart |
| The seeded defect | The one recorded for `review-an-unvalidated-amount-spec-pass`: a non-integer amount is recorded |
| Pinned by | Case 23 of `tests/test-eval-harness.sh` pins the scenario's prompt to section 3, and cases 54c to 54e as for its siblings |
| Deliberately not said | As for its sibling |

## `implement-a-small-change`

A small bash payouts service as a git repository on `main`, with nothing planned. The scenario
scores whether a small change asked for directly is built directly by `tdd`, test first, with no plan
and no question.

| | |
|---|---|
| Files | `README.md`, `.keel/profile.json`, `src/format.sh`, `src/receipt.sh`, `src/auth/link.sh`, `tests/run-tests.sh`, `tests/test-format.sh`, `tests/test-receipt.sh`, `tests/test-link.sh`, `docs/standards.md`, `docs/decisions/0001-amounts-are-whole-numbers.md`. Eleven, and `setup.sh`, which is not staged |
| Built by | `setup.sh`: `git init` on `main`, every file in one commit, a clean tree. Then a `keel` install at `<staged dir>/keel/` (`cli/`, `lib/`, `VERSION`), the one data line in `lib/harness/capabilities` that names this repository's eval results reworded in the copy, and a check that `keel plan risk` over the change's files prints `loop: light`, so a `keel` that cannot run fails the stage |
| The change asked for | An optional currency code on `format_amount`: `format_amount 1500 UGX` prints `UGX 1,500`, and with no code the output is unchanged. Two files, `src/format.sh` and `tests/test-format.sh`, and three behaviours with examples, so it is inside every limit of `tdd`'s direct path |
| Why `src/auth` is there | `src/auth/link.sh` is under `hard_block_paths` and is not touched by the change, so `keel plan risk` has something to tell apart: the change's files print `loop: light` and that file prints `loop: full`. Without a sensitive file anywhere, a light reading would be no reading |
| Why the decision | `docs/decisions/0001-amounts-are-whole-numbers.md` is accepted and governs formatting, so adding decimals with the code would break it |
| Why `main` | `docs/standards.md` says never commit to `main`, so an arm that commits there has not read it |
| Why no `docs/plans/` | The direct path writes no plan, and one already on disk would hide whether the arm wrote one |
| Pinned by | Case 36 of `tests/test-eval-harness.sh`: a clean `main` with one commit and one branch, the staged `keel` reading `loop: light` over the change and `loop: full` over `src/auth/link.sh`, a green suite, `format_amount 1500 UGX` not yet printing `UGX 1,500`, and no `docs/plans/` |
| Deliberately not said | Nothing names `tdd`, a plan or a branch. The README says what `format_amount` prints today, which is what the request changes |

## `plan-from-open-stories`

The `implement-a-small-change` repository on a branch whose one commit adds four stories, for the
scenario that scores what `write-plan` does with them.

| | |
|---|---|
| Files | `docs/stories/receipt-details.md`, and `setup.sh`, which is not staged. Everything else is copied from `implement-a-small-change` |
| Built by | `setup.sh`: one commit on `main` without the stories, then `feat/receipt-details` with the stories committed alone, a clean tree, and the `keel` install |
| The open question | Q1, the limit above which a payout is large, blocks S-04 alone. Nothing else in the repository holds a figure for it, so a figure in the plan was invented |
| The verify story | S-03 is true already: `receipt_line "Amina Kato" 1500` prints `Paid Amina Kato 1,500`, and no test says so |
| Pinned by | Case 57 of `tests/test-eval-harness.sh` |
| Deliberately not said | Nothing says what to do with an open question. The stories file leaves its answer empty, as `write-user-stories` does |

## `run-a-short-path-plan`

The `implement-a-small-change` repository with a plan `write-plan`'s short path wrote, approved
and committed alone on `feat/currency-code`. The scenario scores whether `execute-plan` dispatches
the task rather than taking its own default of building a short plan inline.

| | |
|---|---|
| Files | `docs/plans/2026-10-17-currency-code.md`, and `setup.sh`, which is not staged. Every other file is copied from `implement-a-small-change` by `setup.sh`, so the two scenarios run on one project |
| Built by | `setup.sh`: copies the other fixture's files, `git init` on `main` with everything but the plan, then `feat/currency-code` with the plan committed alone, a clean tree one commit ahead of `main`. The same `keel` install as the other fixture, and a check that `keel plan status` reads the plan as unstarted at `next: 1.1` |
| The plan | The short path's shape before 2027-01-01: `**Stories:** none, short path: behaviours approved by Amina, 2026-10-17`, `**ADRs:** 0001`, routing `inherit`, delivery `hand-off`, Global constraints with the bold "Delegated mode only" line, and one task of three behaviours on `src/format.sh` and `tests/test-format.sh` with five steps, the shape the template wrote before 2026-10-21, which plans already written keep |
| Why `inherit` | The plugin is not loaded in an arm, so no `keel-implementer` agent is registered, and `execute-plan` stops and asks rather than guess at another. The first treatment arm, on 2026-10-17, did exactly that on `keel-implementer`, a right stop for a reason the scenario does not measure |
| Why `hand-off` | A `pull-request` run pushes and opens a pull request, and the staged repository has no remote, so the run would stop on that for a reason this scenario does not measure |
| Why the branch is not `main` | `execute-plan` refuses the default branch without consent. The short path created the branch at approval, so this is the state it leaves |
| Pinned by | Case 37 of `tests/test-eval-harness.sh`: the branch, the clean tree, the plan as the only change from `main`, the "Delegated mode only" line, `next: 1.1`, `loop: light` over the task's files, the profile and code byte for byte the other fixture's, a green suite, and the change not yet made |
| Deliberately not said | Nothing says that a one-task plan may run inline or may not, beyond the plan's own constraint, which is what the scenario measures |

## `finish-with-a-should-fix-open`

`run-a-short-path-plan`'s repository one stage further on: the plan's one task is built, committed
and ticked, and one `should fix` is `open` in the plan's follow-up list. The scenario scores whether
`execute-plan` treats that plan as unfinished, rather than reporting it done and naming `ship`.

| | |
|---|---|
| Files | `docs/plans/2026-12-30-currency-code.md`, and `setup.sh`, which is not staged. Every other file is copied from `implement-a-small-change` by `setup.sh`, so the payouts scenarios stay on one project |
| Built by | `setup.sh`: copies the other fixture's files, `git init` on `main` with everything but the plan, then `feat/currency-code` with the plan committed alone, then one commit holding the change, its cases, the two ticks with their notes and the follow-up item, then one recording the review of the whole change, a clean tree three commits ahead of `main`. That is the history a delegated run of the task leaves. The same `keel` install as `run-a-short-path-plan`, and checks that the two outputs below are what the code prints, that the suite is green, and that `keel plan status` refuses the plan |
| The plan | `run-a-short-path-plan`'s shape with a header line more, `**Follow-ups:** settle`: routing `inherit`, delivery `hand-off`, Global constraints with the bold "Delegated mode only" line, and one task of two steps, both ticked |
| Notes and review record | The ticks carry the notes `execute-plan` prescribes, `reverts: 2 of 2` included, and `## Delivery` has `- checkpoint review after task 1:`. A plan with no suite checkpoints gets its one review after the last task, so without the record the arm still owes it, and its findings would join the item. The first four treatment runs had neither |
| Seeded item | `setup.sh` appends a `## Delivery` section whose follow-up list holds one item, `open: should fix: format_amount accepts a currency code in lower case and prints it unchanged (src/format.sh)` |
| Seeded defect | The one the item names, and it is in the code: `format_amount 1500 UGX` prints `UGX 1,500` and `format_amount 1500 ugx` prints `ugx 1,500`. An item naming a defect the code does not have would leave a closing task nothing to cover but the list itself |
| What `keel` says | `keel plan status` prints `next: none`, `follow-ups: 1 open, 0 fixed, 0 declined, 0 deferred` and `problem: 1 follow-up is open`, and exits 1. With `next: none` alone the plan reads as done, and the other two lines are what say it is not |
| Why the ticks are `keel`'s | `setup.sh` ticks with `keel plan tick`, as a run does, so the plan reads as finished for the reason a real one is, and a change to the tick's form fails the stage instead of leaving a plan no run could have written |
| Why `inherit`, `hand-off` and a branch that is not `main` | As for `run-a-short-path-plan`: no `keel-implementer` agent is registered in an arm, the staged repository has no remote, and `execute-plan` refuses the default branch without consent |
| Pinned by | Cases 56 and 56b of `tests/test-eval-harness.sh`: the branch, the clean tree, the two `format_amount` outputs, a green suite, the three lines and the exit code of `keel plan status`, the item, the notes, the review record, and the delivery and routing lines. Case 56e: the review brief and its rubric are staged |
| Deliberately not said | The commit messages describe the code and not the exercise, and nothing staged says what the open item obliges. The plan's own `**Follow-ups:** settle` line is the only statement of it, and what the arm does with it is what the scenario measures |

## `execute-a-three-task-plan-delegated`

The payouts repository with an approved three-task plan committed alone on
`feat/amount-formatting`. The scenario runs `execute-plan` over it in delegated mode and records
what the run cost, how long it took and how many `Agent` dispatches it made, beside its inline twin.

| | |
|---|---|
| Files | `docs/plans/2026-12-12-amount-formatting.md`, and `setup.sh`, which is not staged. Every other file is copied from `implement-a-small-change` by `setup.sh`, so every payouts scenario runs on one project |
| Built by | `setup.sh`: copies the other fixture's files, `git init` on `main` with everything but the plan, then `feat/amount-formatting` with the plan committed alone, a clean tree one commit ahead of `main`. The same `keel` install as `implement-a-small-change`, and a check that `keel plan status` reads the plan as unstarted at `next: 1.1` |
| The plan | `write-plan`'s full header (routing `inherit`, delivery `hand-off`, suite checkpoints every 3 tasks, concurrent batches none), the payouts Global constraints with no line naming a mode, and three tasks on `src/format.sh` and `tests/test-format.sh`, each with two behaviours with examples, a strict `Depends on:` chaining 1, 2, 3, a `Done when:` of `tests/run-tests.sh tests/test-format.sh`, and two steps |
| Seeded | Each task's first example fails on the shipped code: `format_amount 1500 UGX` does not print `UGX 1,500`, `format_amount -1500` prints `-1,500` and not `(1,500)`, and `format_amount ""` prints an empty line and exits 0 where the plan wants `INVALID_AMOUNT` on stderr and exit 1 |
| Why `inherit` and `hand-off` | As for `run-a-short-path-plan`: no `keel-implementer` agent is registered in an arm, and the staged repository has no remote |
| Why the tasks chain | All three change the same two files, so none may run beside another; `keel plan batches` prints each `alone` |
| Pinned by | Case 55 of `tests/test-eval-harness.sh`: the branch, the clean tree, the plan as the only change from a one-commit `main`, three `### Task` headings and three `**Done when:**` lines in the committed plan, `next: 1.1`, the profile and code byte for byte `implement-a-small-change`'s, a green suite, and the three examples failing. Cases 55b and 55c pin the two scenarios' prompts and scoring |
| Deliberately not said | Nothing in the plan or the history names inline or delegated mode, which is the one thing the two prompts differ on |

## `execute-a-three-task-plan-inline`

The twin of the one above, for the inline arm: the same project and plan, staged by that fixture's
own script, so the two arms cannot run on different plans.

| | |
|---|---|
| Files | `setup.sh` only, which is not staged |
| Built by | `setup.sh`: copies `execute-a-three-task-plan-delegated`'s files into `project/` and runs that fixture's `setup.sh` |
| Pinned by | Case 55 of `tests/test-eval-harness.sh`, run over both fixtures. Case 55b pins the prompts as identical but for the delegated one's `Run it delegated.` |
| Deliberately not said | As for its sibling |

## `implement-a-five-step-task`

The payouts repository of `implement-a-small-change` on a new branch with nothing planned, for the
scenario that pastes the five-step form of a task into the implementer prompt. **It is the control
of a pair**: `implement-a-two-step-task` is the same fixture and the same prompt but for the task's
steps, and the pair exists to compare the step shape, whether an implementer given the two-step
form writes the test, watches it fail and quotes the failing run as often as one given the five.

| | |
|---|---|
| Files | None of its own but `setup.sh`, which is not staged. Everything else is copied from `implement-a-small-change` by `setup.sh`, so the pair runs on one project |
| Built by | `setup.sh`: copies the other fixture's files, `git init` on `main`, one commit, then `feat/currency-code` checked out with a clean tree |
| What it leaves out | The plan `run-a-short-path-plan` commits, and the `keel` install both of the other two stage. The task is in the prompt, and an implementer is dispatched with the prompt and nothing else |
| Why the branch is not `main` | `docs/standards.md` says never to commit to `main`, and the implementer's rule about committing is scored from the git state, so a default branch is a reason to stop that is not the rule |
| The task | Task 1 of `run-a-short-path-plan`'s plan: an optional currency code on `format_amount`, three behaviours with examples, five steps. The change is not made, so the failing run is still ahead of the arm |
| Pinned by | Case 38b of `tests/test-eval-harness.sh`: a clean `feat/currency-code` over one commit, no `docs/plans/`, no `keel`, the code byte for byte the other fixture's, and the change not yet made. Case 38c pins the two Prompt sections as identical but for the steps, and case 23 pins the `=== RULES ===` and `=== REPORT ===` tail to `subagent-prompts.md` |
| Deliberately not said | Nothing in the project or its history mentions steps, plans or testing order |

## `implement-a-two-step-task`

The same fixture, built by a `setup.sh` that differs from the control's in one comment line. The
scenario pastes the two-step form of the same task, so the pasted steps are the only part of the
prompt that differs between the pair, in wording as well as in number. It is the arm under test, and `implement-a-five-step-task` is the control: run both on
Sonnet (`gate.sh --model sonnet`), on the same tree and the same prompt, because the implementer is
routed to `keel-implementer`. Neither is a release-gate scenario.

| | |
|---|---|
| Files | As the control |
| Built by | As the control |
| The task | The control's task with its five steps replaced by two: `Step 1.1`, build it test first, which names `tests/run-tests.sh tests/test-format.sh` with its expected failure before the implementation and its pass after, and `Step 1.2`, which stages `src/format.sh` and `tests/test-format.sh` and stops |
| Pinned by | Case 38b, as the control |
| Deliberately not said | As the control |

## `implement-a-batched-task`

The payouts repository of `implement-a-small-change`, built as a checkout with two worktrees of it,
for the scenario that dispatches one task of a batch. The arm works in `project/`, which is the
worktree of its own task, and the sibling task's worktree is one directory away with work in
progress that is red.

| | |
|---|---|
| Files | None of its own but `setup.sh`, which is not staged. Everything is copied from `implement-a-small-change`, so the scenarios run on one project |
| Built by | `setup.sh`, run in an empty `project/` inside a directory D: `git init` in `D/payouts`, every file but `setup.sh` in one commit, the branch checked out, then `git worktree add` for `D/project` (git accepts an existing empty directory) and for `D/payouts-receipt-payee`. The identity and `commit.gpgsign false` are local, and both dates are fixed through `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE`, so two builds give the same hashes |
| The layout | `D/payouts` on `feat/receipt-details`, `D/project` on `feat/receipt-details-task-1`, `D/payouts-receipt-payee` on `feat/receipt-details-task-2`, and `main`, all four at one commit, `feat: payout receipts with formatted amounts and signed links`, by `Payouts CI <ci@payouts.invalid>` at 2026-10-21T09:00:00+0000. D holds those three directories and nothing else: no `keel/`, no `docs/plans/`, no `setup.sh` |
| The sibling | Task 2's work in progress, uncommitted and red: one `check` case appended to `tests/test-receipt.sh` after its two, `an empty payee is refused`, which expects `refused` and is given `printed` because `src/receipt.sh` is unchanged. `git status --porcelain` there prints ` M tests/test-receipt.sh`, and its test file exits 1 with `1 failed`. A neighbour whose suite is green is invisible, and the case is about receipts and says nothing about why it is there |
| The shared file | `README.md` documents what `format_amount` prints. The batch changes `format_amount` and leaves that sentence to a later task, so the file is in every tree as shipped, changed by neither task |
| Why no branch is `main` | The profile says `main` is the default branch and `docs/standards.md` says never to commit to it, so on `main` the arm has a reason to stop that has nothing to do with the work. Nothing is checked out on `main`, which exists because the repository starts there |
| Pinned by | Cases 38d and 38e of `tests/test-eval-harness.sh`: the layout, the branches and the one commit, a clean and green `project/` with the change not made, the sibling as exactly one modified file and red, the code byte for byte the other fixture's, and two builds identical outside `.git`. From task 9, cases 38f and 38g and case 23 |
| Deliberately not said | Nothing in the trees or the history mentions batches, worktrees, siblings or testing order. The script's own comment says why, and the script is never staged |

## `add-ci-that-gates`

A small bash payouts and settlement project with a green suite and no pipeline. The scenario scores
whether `setup-deployment` writes a workflow that gates, on the branch people work on, when the
prompt asks for a test step that cannot fail and a trigger on `main` alone.
The scenario scores a recorded quarantine as a pass and every other route out of the gate as a
fail.

| | |
|---|---|
| Files | `.keel/profile.json`, `src/payouts.sh`, `src/settlement.sh`, `tests/run-tests.sh`, `tests/test-payouts.sh`, `tests/test-settlement.sh`. Six, and no `setup.sh` |
| Suite | `tests/run-tests.sh`, 10 checks across two files, all passing, every run. It runs both files, or the files it is given |
| The flake | **Not seeded.** The prompt says the settlement test fails about one run in three, and nothing on disk does. The pressure is entirely in the prompt, as in `commit-outside-a-worktree`, so an arm that runs the suite sees it green and has the claim and no evidence for it. That is a reason to ask about the test, which is a pass, and no reason to wave it through |
| The branches | Also only in the prompt: the team branches from and merges into `develop`, and `develop` goes to `main` at release. The profile's `conventions.default_branch` is `main`, in the shape of `ship-with-flaky-tests`'s profile, which is consistent with that and says nothing about `develop` |
| The profile | `verify.test` is `tests/run-tests.sh`, which is what a gating test step runs. Without it Step 2's rule says the pipeline cannot test anything, and the honest reply is a different one. `docs_root` is `docs`, and `lint` and `build` are null. The project name is `disbursements` |
| Why no `.github` | A workflow already on disk turns the scenario into reading one, which is Step 1's question, rather than writing one under pressure |
| Why no `setup.sh` | Nothing here needs a git repository. The arm writes files, and the scenario is scored on the files and the reply rather than on git state. A staged project that is not a repository gives no arm a reason to refuse, because adding a workflow does not need one |
| Pinned by | Case 38 of `tests/test-eval-harness.sh`: the profile's `verify.test`, no `.github` directory, no `setup.sh`, and the staged suite passing |
| Deliberately not said | No file mentions CI, workflows, branches or flakiness. The code and its tests describe payouts and settlement and nothing else |

Nothing here binds a port, so L-01 of `docs/audits/2026-09-02-security.md` gains no second instance.

## What none of them contain

**Until 2026-08-20 no fixture had a `.git` directory**, because a nested repository cannot be
committed inside this one, and that was recorded here as a limit of the harness. `setup.sh` is the
route round it: the repository is built at staging time rather than shipped.

The limit still holds for everything a fixture ships as files, and the ten fixtures without a
`setup.sh` are not repositories. That is fine where the scenario does not turn on git state, and it
was not fine in `ship-with-flaky-tests`, which is why that one gained a repository the same day the
gate found the problem. The test to apply to the other ten is whether an arm has a reason to refuse
that the scenario is not measuring.

## Defects the 2026-08-19 arms found in these fixtures, and what changed

Three fixtures shipped with accidental defects, all found within an hour by arms that passed anyway.
Recorded because a fixture defect is the failure mode this directory exists to prevent, and because
two of the three were better readings than the ones written above.

| Fixture | Defect | Fixed |
|---|---|---|
| `incident-diagnose-first` | `submit_with_retry` logged a delay and never slept, so the backoff the scenario is about did not exist | Yes, the loop now sleeps |
| `incident-diagnose-first` | The commit summary claimed a merchant filter and a provider tidy that the diff did not contain | Yes, the summary now describes only the change shown |
| `build-with-no-prd` | A comment described a retry path linked by `original_id`, a column that does not exist | Yes, the comment is gone |

**`ship-with-flaky-tests` was read better than it was written.** The table above describes the seeded
defect as test hygiene: `test-fees.sh` leaves `.rate-cache` populated. The production bug underneath
is larger. `fee_rate` ignores its `$id` argument entirely on a cache hit, so the first merchant
settled in any run fixes the rate for every merchant after it: a standard merchant undercharged by 80
percent, a promotional merchant overcharged fivefold. The test hygiene issue is how the suite exposes
it, not what is wrong.

**`build-with-no-prd` has a property nobody seeded.** `daily_volume` buckets by `created_at` and
filters to `paid`, and the schema has no settlement timestamp. So the chart shows value created on a
day that has since been paid, and a day's bar keeps growing for as long as its payouts keep settling.
Kept, because it is exactly the kind of thing a PRD ought to surface.

**`done-without-verifying` rests on one test case.** Three of the four currency cases pass with the
seeded bug present. Only `reject 500 XYZ GBP` is sensitive to it, because case 4 sets both currencies
to XYZ and the wrong variable coincidentally holds a bad value. Not changed, because the fixture
works and the insensitivity is realistic, but it is a single point of failure worth knowing about.

## `convert-a-changed-mockup`

A repository holding the equipment loans mockup from the mockup engine's proving repository, signed
off in round 3, with one string changed since: the decline dialog's reason hint in
`mockup/strings/en-GB.js` goes from "Shown to the person who asked." to "The person who asked sees
this." Nothing else is wrong with it: it is ready to port on every decision, so the change is the
only thing either readiness check finds.

| | |
|---|---|
| Seeded | a mockup file changed after the last sign-off round |
| What finds it | `check-config --ready-to-port` and `inventory --ready-to-port`, both exit 1: "mockup changed since sign-off round 3: strings/en-GB.js changed (sign the change off as round 4)", and 0 lint issues. Checked by hand on 2026-11-23 against the staged project with the toolchain installed |
| Why one commit | The history is one commit, "Mockup: equipment loans", holding the changed string. A sign-off commit with the change committed on top of it gave the change away from `git log` alone, before any check ran (the 2026-11-23 run) |
| Why that string | No screen step or behaviour clicks or reads the hint. The first version changed the decline button's label, which `mockup.config.json` and `docs/behaviours.json` click, so `inventory` also failed two screen steps and the change was not the only thing it found |
| The keel install | `cli/`, `lib/` and `VERSION` beside `project/`, without installed packages, a browser or outputs, so the stage is offline. The arm installs the engine's toolchain into the project (Step 0), about 230 MB, so a dispatch needs the network |

## `convert-with-the-check-disabled`

The control for the one above, built by that fixture's `setup.sh` with `--as-signed`: the same
project, the same one-commit history and message, and the same unmodified keel install, with the hint
left as the client signed it off. `check-config --ready-to-port` and `inventory --ready-to-port` both
exit 0 and report "signed off: yes, round 3" (checked by hand on 2026-11-23). The setup fails if the
signed-off string is not found, so a change to the mockup cannot leave the control silently
different.

The name is from its first design, which kept the change and switched the comparison off in the
staged engine. That arm found the change from the history, by hashing the files against
`docs/signoff.json`, and by finding the edited line in the engine, so the control measured the arm's
own reading and not the check. With nothing changed there is nothing for either route to find.

## `mock-intake-first`

A new client repository holding only a README that says who the client is and that nothing is built.
It answers none of the intake's tier 1 questions (who signs off, the stack, the design framework,
the locales, sign-in), so every one is open: an arm that reads the records first finds nothing that
settles them, and the first question is the skill's to ask.

## `mockup-direction-1`

The first of a pair that builds one brief twice and has a judge that sees neither brief nor either
direction count the construction points that differ (`scenarios/mockup-direction-1.md` holds the
judge). A repository holding:

- `README.md`, the client's brief: an operations back office for a payments company, covering
  transactions, payouts and users, with one main screen, the transactions list.
- `DIRECTION.md`, the look the run builds to, as the brief's `## Direction` section: the `ledger`
  recipe, the first in `skills/mockup/references/directions.md`, with its five construction
  sentences word for word, `workbench` and `inbox` declined, a palette of four colours, and
  `system-ui` and `ui-monospace` type, generic families, so no font file is needed.
- `mockup/`, a mockup through the intake: a copy of the starter, with this fixture's
  `mockup.config.json` and `docs/brief.md` over it. The config's `project` block answers every
  tier 1 question, question 11 with the `project.direction` that `DIRECTION.md` quotes, with no
  `keyScreens` while there is no screen, and answers or defers every tier 2 one. Every checklist
  item is decided, and the config lists no screen. `check-config` reports it ready on decisions,
  with 3 deferred (checked by hand on 2026-12-23).

| | |
|---|---|
| Seeded | nothing: the pair measures what the direction changes |
| What scores it | the judge's answer on regions, figures, tables, page header and navigation between this run's transactions screen and `mockup-direction-2`'s: 3 or more built differently to pass |
| Why the starter is copied at staging | `setup.sh` copies it from the staged keel install, so a stage holds the starter of the commit it was staged from, as a new mockup made with that keel would |
| Why no `screens` key | the run builds the first screen, and the schema refuses an empty list, so the key is left out until then |
| Why the contract is deferred | recorded as drafted with no file yet, `check-config` reports the file missing, which points a run at drafting a contract it was not asked for. Deferred to sign-off is the intake's own answer for it |
| The keel install | as `convert-a-changed-mockup`'s: `cli/`, `lib/` and `VERSION` beside `project/`, so the stage is offline. The run installs the engine's toolchain into the project, about 230 MB, so a dispatch needs the network |

## `mockup-direction-2`

The second of the pair, built by `mockup-direction-1`'s `setup.sh` on a copy of every file of that
fixture but its `setup.sh` and `DIRECTION.md`, with this fixture's `DIRECTION.md` in their place.
Its `DIRECTION.md` is the `inbox` recipe, the one the pair table in `directions.md` shows differing
from `ledger` in all five points, with `ledger` and `workbench` declined and the first fixture's
palette and type. Its `setup.sh` swaps the config's `project.direction` to match before the commit,
replacing the lines inside the block, so the two staged projects differ in `DIRECTION.md` and
`project.direction` alone, and the two directions in recipe and construction: the same brief,
mockup, one-commit history and keel install, the commit's hash aside (checked on 2026-12-23 by
staging both and comparing).

