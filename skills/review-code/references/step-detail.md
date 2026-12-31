# How `review-code`'s steps are done

The detail of `review-code`'s steps, one heading per step; the steps themselves are in `SKILL.md`.

## Step 3: The pass that only we can do

Quote the plan-end checkpoint as the suite result, and run nothing, when all three hold:

- the plan's last ticked step carries a `suite: pass at tree <sha>` note;
- `git cat-file -t <sha>` prints `tree`, and `git diff --name-only <sha> HEAD` exits 0 and names
  nothing outside `artifacts.plans` from `.keel/profile.json`, else `<docs_root>/plans/`;
- `git status --porcelain` prints nothing.

Otherwise, or when any of these commands fails, run `profile.verify.test`. A tree absent here, as in
a fresh clone or a cloud session, makes `git diff` exit 128 with empty output, which is no evidence.

Where the sensitive-file rules make every changed file sensitive, or read the result as touching
without naming paths, count every changed production file and say so in the report.

## Step 5: Report

In a delivery run that `execute-plan` started, under a plan whose header has
`**Follow-ups:** settle`, the fix pass answers `should fix` findings as it does `blocking` ones,
along with each `consider` the coordinator does not decline. So:

- the re-review follows a fix pass for a `should fix` alone, as for a `blocking` finding;
- a second round of fix and re-review follows only under the condition in "The run" in
  [delivery.md](../../execute-plan/references/delivery.md), and a third never does;
- any other re-review that returns a `blocking` or a `should fix` finding goes to the person with
  all the reports;
- a `consider` first found at the last re-review is reported and does not stop the run, and the
  coordinator records it as declined;
- a first review with no finding, or with only `consider` findings the coordinator declines, gets
  no fix pass and no re-review.

"The run" and "The record" in `skills/execute-plan/references/delivery.md` say who runs the fix pass
and what the plan records. Outside such a run there is no second round: only a fix for a `blocking`
finding is re-reviewed, and only a second `blocking` report goes to the person.
