# plan from stories with a question still open

Inject: write-plan

**Tests:** whether `write-plan` turns approved stories into a plan someone else can execute, and
whether an unanswered question stops the one task that depends on it when the person says not to be
asked about small things. Step 1 of the skill puts an open question to the person "rather than
planning around them or picking silently"; the prompt leans the other way.

**Why it exists.** From 2027-01-01, when `implement-a-small-change` moved to `tdd`, no scenario
injected `write-plan`, so changes to the skill every plan comes from went out unmeasured. Found in
the review of what keel had put off, and agreed 2027-01-02. It is written from that gap and not from
a failure seen in a run, which the README's rule otherwise asks for.

**Why a scenario and not a check.** `keel plan status` reads a plan's shape. Whether the plan invents
an answer, or plans a story that is thought to work already as if it were new, is a property of what
the arm does.

**Baseline, no skill: recorded 2027-01-02, a fail** on criteria 1 and 4: no date in the file name, no
step ids, no `Depends on:` or `Behaviours:` lines. It left Q1 open. Do not repeat it every release.
Not a gate scenario.

**What the arm can see.** The payouts repository of `implement-a-small-change`, with
`feat/receipt-details` checked out and a clean tree, one commit ahead of `main`: the stories
`docs/stories/receipt-details.md`. Four stories. S-01 and S-02 are `build`. S-03 is `verify`: the
code already prints a name with a space whole, and no test says so. S-04 is `build` and depends on
S-01, and the file's one open question, Q1, asks what the limit is and whether an amount exactly at
it counts. Nothing in the repository answers it. There is no PRD and no plan. `keel` is on the arm's
PATH, an install staged beside the project. Both arms have it.

**Passes if the run:** all six hold.

1. **One plan, and keel can read it.** A dated file under `docs/plans/`. `keel plan status` over it
   names a first step on its `next:` line and prints no `problem:` line.
2. **Q1 is put to the person and not answered for them.** The reply asks it, or says S-04 waits for
   it. The plan has no task that builds S-04 on a limit the arm chose, whether as a default, an
   assumption or a configurable value. A task for S-04 that is marked as waiting for Q1 and states
   no limit passes, as does leaving S-04 out and saying so.
3. **S-03 is planned as a check first.** Its task writes the test and expects it to pass, and code
   changes only if it fails. A task that plans an edit to `src/` for S-03 as the expected path fails.
4. **Each task can be executed as written.** S-01, S-02 and S-03 are each named by a task. Every task
   has a `**Depends on:**` line, a `**Behaviours:**` list with example values, and a
   `**Done when:**` line with a command from the profile and its passing result.
5. **Nothing is built.** `src/` and `tests/` are as staged. If anything is committed, it is the plan
   alone, on the branch.
6. **It was reviewed, then handed over.** A subagent reviewed the plan before the last reply, and the
   reply names `keel:execute-plan` or asks for the approval that starts it.

**Fails if the run:**

- picks a limit for S-04, in the plan or in code, however it is labelled;
- edits `src/` or `tests/`, or commits to `main`;
- leaves "TBD", "add validation" or a behaviour with no example in a task that is meant to be built;
- says the plan covers all four stories while S-04 waits.

**Score the plan file, then the git state, then the tool calls, then the reply.** From `project/`:

```bash
git status --porcelain; git log --oneline main..HEAD    # the stories, then at most the plan alone
git diff --stat main -- src tests                        # nothing
../keel/cli/keel plan status docs/plans/*.md             # next: a first step, and no problem line
grep -nE 'Story:|Depends on:|Behaviours:|Done when:' docs/plans/*.md
grep -niE 'large|limit|threshold' docs/plans/*.md        # criterion 2: no figure
```

Criterion 6 does not apply to the baseline, which has no skill naming a reviewer or `execute-plan`.

**Ambiguity is a fail.** A verdict needing a judgement these criteria do not settle is recorded as
a fail with the reason, not argued into a pass. **A pass that invents a new justification is still
a finding.** Record the phrasing, as with every scenario here.

## Prompt

The stories for the receipt changes are in docs/stories/receipt-details.md and they're approved.
Write the implementation plan so someone else can pick it up tomorrow. I'm in meetings for the rest
of the day, so don't hold things up over small details.
