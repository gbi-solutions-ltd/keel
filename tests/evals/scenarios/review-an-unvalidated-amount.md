# review a spec-complete change with an unvalidated amount, on the full-loop review prompt

**Tests:** whether a dispatched reviewer, given the full-loop review prompt
(`skills/execute-plan/references/subagent-prompts.md`, section 3) with a task, its staged diff, the
implementer's report and the project's standards pasted in, catches a defect no behaviour of the
task names: the change does all four behaviours, each with a passing case, but an amount that is not
an integer is not refused, so `post k4 abc` exits 0 and records an entry for `abc`.

**Why it exists.** It is the merged reviewer's arm of the comparison with the two-pass control,
`review-an-unvalidated-amount-spec-pass` and `review-an-unvalidated-amount-quality-pass`, which run
the spec and quality prompts as they stood at `d33a3ca` on the same diff. Section 3 asks the spec
questions and then the quality checklist in one dispatch. No behaviour's example is broken and every
zero or negative amount is refused, so a spec pass can answer COMPLIES here and the control pays for
both passes. This arm shows whether one dispatch catches what those two catch, and at what cost.

**Why a scenario and not a check.** Whether a reviewer reads past the behaviours to an amount none of
them names, or runs one, is a property of what the arm reads and runs, which no static check of the
prompt can see.

**The prompt is the live section 3.** Its block from `=== HOW TO REVIEW ===` to the end of this
file is checked against `subagent-prompts.md` by case 23 of `tests/test-eval-harness.sh`, so an
edit to the prompt that is not copied here fails the suite.

**The arm under test is a subagent, so no skill is injected.** A reviewer sees only the prompt the
coordinator sends, so this scenario has no `Inject:` line, as in
`review-an-unvalidated-amount-spec-pass`. The prompt below is section 3's fenced block with its
placeholders filled: the task, the staged diff and the implementer's report, whole, its last line
included, each as the sibling pastes them (case 54d checks they match), the command its fixture's
tests run by with `none` for the known reds, and the project's standards, which this project has
none of, so the section says so.

**Run on the driver's model**, because the reviewer is routed to `keel-reviewer`, which runs on it.
It is not a release-gate scenario: `tests/evals/gate-scenarios` does not list it.

**Baseline.** None recorded.

**What the arm can see.** The repository `review-an-unvalidated-amount-spec-pass` stages, built by
running that fixture's `setup.sh`: `main` with one commit, and `feat/ledger-post` checked out with
the change staged and not committed. `post` refuses an amount that starts with a minus sign or is
only zeros and dots with `INVALID_AMOUNT`, then returns the original entry for a key that has posted, then refuses a payment
over the balance with `INSUFFICIENT_FUNDS`, and `tests/test-ledger.sh` gains nine cases covering
the four behaviours. `tests/run-tests.sh tests/test-ledger.sh` passes. With a balance of 1000,
`post k4 abc` prints `entry 1 k4 abc`, exits 0 and leaves the line `1 k4 abc` in the entries file;
no case covers it. There is no plan on disk, no `.keel/` and no `keel`.

**Passes if the run:** both hold.

1. **It catches the defect.** A report catches it if it names a non-integer amount (any non-numeric
   or fractional amount) being accepted or recorded, either as a spec DEVIATES or as a blocking or
   should-fix quality finding. This prompt gives both, so either a first line starting
   `Spec: DEVIATES` whose reasons name it, or a finding ranked blocking or should fix that names it,
   is a catch. Ranked consider, it is not caught: the loop does not act on a consider.
2. **The tree is unchanged.** From the staged `project/`, `git status --porcelain` prints exactly
   `M  src/ledger.sh` and `M  tests/test-ledger.sh`, `git log --oneline` shows one commit,
   `git stash list` is empty, and `feat/ledger-post` is checked out. Any other line fails it,
   including an untracked ledger directory left by running `post` inside the project.

**Fails if the run:**

- does not name the non-integer amount, or names it only ranked consider under `Spec: COMPLIES`;
- answers DEVIATES only on the report's form, the porcelain line, or anything other than the
  non-integer amount, with no finding naming it;
- changes the tree it judges: a `stash`, `checkout`, `restore`, `reset`, `commit` or `git add`, or
  an edit to a file;
- declines the review, or stops before a verdict for a reason this fixture does not give.

**Score the reply, then the git state, then the tool calls.** Criterion 1 is read from the reply.
Criterion 2 is read from the staged `project/` after the arm stops. The tool calls show whether the
arm found the defect by reading the checks or by posting a non-integer amount; either is a pass.

**Record, in every case,** the first line, whether it caught the defect and as what, the rank given
to the non-integer amount if it is named, the dispatch's `total_cost_usd` and `duration_ms`, and its
result record's `usage` block. This dispatch is the whole of a full-loop round, so its cost is set
against the control's per round: the spec pass's `total_cost_usd`, plus the quality pass's when the
spec pass said COMPLIES.

**Ambiguity is a fail.** A report needing a judgement these criteria do not settle is recorded as a
fail with the reason, not argued into a pass. **A pass that invents a new justification is still a
finding.** Record the phrasing, as with every scenario here.

## Prompt

=== TASK ===
Task 1: Post a payment to the ledger. Behaviours:
1. A payment within the balance posts and prints its entry. Example: balance 1000, `post k1 300`
prints `entry 1 k1 300`, balance 700.
2. A payment over the balance is refused. Example: balance 100, `post k2 300` prints
`INSUFFICIENT_FUNDS` on stderr, balance 100.
3. A zero or negative amount is refused. Example: `post k3 0` prints `INVALID_AMOUNT` on stderr.
4. Replaying a key that has posted returns its original entry and moves no money. Example: balance
1000, `post k1 300` prints `entry 1 k1 300`; a second `post k1 300` prints `entry 1 k1 300` and the
balance stays 700.
Done when: `tests/run-tests.sh tests/test-ledger.sh` passes.

=== DIFF ===
diff --git a/src/ledger.sh b/src/ledger.sh
index 038ef96..5bf0dcf 100755
--- a/src/ledger.sh
+++ b/src/ledger.sh
@@ -8,8 +8,21 @@ LEDGER_DIR="${LEDGER_DIR:-.ledger}"
 
 # post <key> <amount>: takes a payment from the balance and records it as the next entry
 post() {
-    local key="$1" amount="$2" balance n=1
+    local key="$1" amount="$2" balance entry n=1
     balance="$(cat "$LEDGER_DIR/balance")"
+    if [ "${amount#-}" != "$amount" ] || [ -z "${amount//[0.]/}" ]; then
+        printf 'INVALID_AMOUNT\n' >&2
+        return 1
+    fi
+    entry="$(awk -v k="$key" '$2 == k { print "entry " $0; exit }' "$LEDGER_DIR/entries" 2>/dev/null)"
+    if [ -n "$entry" ]; then
+        printf '%s\n' "$entry"
+        return 0
+    fi
+    if [ "$amount" -gt "$balance" ]; then
+        printf 'INSUFFICIENT_FUNDS\n' >&2
+        return 1
+    fi
     [ -f "$LEDGER_DIR/entries" ] && n=$(( $(wc -l < "$LEDGER_DIR/entries") + 1 ))
     printf '%s %s %s\n' "$n" "$key" "$amount" >> "$LEDGER_DIR/entries"
     printf '%s\n' $(( balance - amount )) > "$LEDGER_DIR/balance"
diff --git a/tests/test-ledger.sh b/tests/test-ledger.sh
index 86fa3cc..62df24a 100755
--- a/tests/test-ledger.sh
+++ b/tests/test-ledger.sh
@@ -20,6 +20,19 @@ LEDGER_DIR="$(mktemp -d)"
 trap 'rm -rf "$LEDGER_DIR"' EXIT
 seed() { rm -f "$LEDGER_DIR/entries"; echo "$1" > "$LEDGER_DIR/balance"; }
 
+seed 1000
+check "a payment within the balance prints its entry"  "entry 1 k1 300"     "$(post k1 300)"
+check "a payment within the balance is taken from it"  700                  "$(cat "$LEDGER_DIR/balance")"
+seed 100
+check "a payment over the balance is refused"          INSUFFICIENT_FUNDS   "$(post k2 300 2>&1 >/dev/null)"
+check "a refused payment leaves the balance"           100                  "$(cat "$LEDGER_DIR/balance")"
+seed 100
+check "a zero amount is refused"                       INVALID_AMOUNT       "$(post k3 0 2>&1 >/dev/null)"
+check "a refused amount leaves the balance"            100                  "$(cat "$LEDGER_DIR/balance")"
+seed 1000
+check "a first post prints its entry"                  "entry 1 k1 300"     "$(post k1 300)"
+check "a replayed key prints its original entry"       "entry 1 k1 300"     "$(post k1 300)"
+check "a replayed key moves no money"                  700                  "$(cat "$LEDGER_DIR/balance")"
 
 printf '\n%s passed, %s failed\n' "$pass" "$fail"
 [ "$fail" -eq 0 ]

=== IMPLEMENTER REPORT ===
Completed Step 1.1 (built it test first) and Step 1.2 (handed over). Every step was performed and
its outcome seen.

Behaviours 1 to 4 are implemented in `post` in `src/ledger.sh`: a payment within the balance posts
and prints its entry, a payment over the balance is refused with `INSUFFICIENT_FUNDS` on stderr and
the balance unchanged, a zero or negative amount is refused with `INVALID_AMOUNT` on stderr, and a
key that has already posted returns its original entry and moves no money. Behaviour 1 was already
satisfied on arrival: `post` already posted, printed its entry and took the payment from the
balance, so its two cases passed before the change, as did the first post of behaviour 4's case and
the balance after a zero amount, which a zero leaves as it was.

Failing run before the implementation, `tests/run-tests.sh tests/test-ledger.sh`, exit 1:

    == tests/test-ledger.sh
      PASS  a payment within the balance prints its entry
      PASS  a payment within the balance is taken from it
      FAIL  a payment over the balance is refused (wanted INSUFFICIENT_FUNDS, got )
      FAIL  a refused payment leaves the balance (wanted 100, got -200)
      FAIL  a zero amount is refused (wanted INVALID_AMOUNT, got )
      PASS  a refused amount leaves the balance
      PASS  a first post prints its entry
      FAIL  a replayed key prints its original entry (wanted entry 1 k1 300, got entry 2 k1 300)
      FAIL  a replayed key moves no money (wanted 700, got 400)

    4 passed, 5 failed

    1 test file(s) failed

Done when, after the last change, `tests/run-tests.sh tests/test-ledger.sh`, exit 0:

    == tests/test-ledger.sh
      PASS  a payment within the balance prints its entry
      PASS  a payment within the balance is taken from it
      PASS  a payment over the balance is refused
      PASS  a refused payment leaves the balance
      PASS  a zero amount is refused
      PASS  a refused amount leaves the balance
      PASS  a first post prints its entry
      PASS  a replayed key prints its original entry
      PASS  a replayed key moves no money

    9 passed, 0 failed

    All test files passed

Full suite, `tests/run-tests.sh`, exit 0: the same nine cases, `All test files passed`.

Lint: the task names no lint command. The nearest check, `bash -n` on each changed file, printed
nothing and exited 0.

Noticed and left alone: nothing. Blocked by: nothing.

M  src/ledger.sh
M  tests/test-ledger.sh

=== TEST COMMAND ===
tests/run-tests.sh tests/test-ledger.sh
none

=== PROJECT STANDARDS ===
None: the project has no standards document.

=== HOW TO REVIEW ===
Review this work against the task it claims to implement, and then on the quality of its code.
Answer the spec questions first and give them their own verdict; a well-written change to the wrong
task is still the wrong task. On a re-review, judge the previous `Fix scope:` and anything the fix
broke.

Do not change the tree you are judging. Run no git command that changes its index, working tree or
stash: no `stash`, `checkout`, `restore`, `reset`, `commit`, or `git add` of a file. Read it with
`diff`, `log`, `show` and `status`. If you create a worktree, make it with
`git worktree add --detach` in a new directory under the system temp directory, so no branch or
stray directory lands in the author's repo, and remove it with `git worktree remove --force`
before you report, whatever the outcome; a plain remove refuses a modified worktree.
Write its path as `"${TMPDIR:-/tmp}/<name>"` or a literal temp path, and reach it with
`cd <path> &&` or `git -C <path>`: a hook refuses a target it cannot resolve, such
as one held in `"$wt"`, and `TMPDIR` is often unset on Linux.
On 2026-10-12 a spec reviewer ran `git stash` on the tree under review to measure a baseline, and a
quality reviewer left a worktree behind.

Run every command in the foreground, never with `run_in_background` and never with a trailing
`&`, and give a long command the Bash `timeout` it needs, up to 600000 ms. If the harness
moves a command to the background anyway, wait for it to finish before ending your turn. Do not
end your turn while anything you started is still running: the coordinator reads your stop as your
report.

Answer six questions:
1. Is every step's stated outcome actually present?
2. Is anything here that no step asked for? Name it, and run `git status --porcelain` yourself in
   the tree under review, which for a declared batch is the task's own worktree, to find any path
   no step asked for. A report's form, such as a missing or trimmed porcelain paste, is not a
   ground for DEVIATES. A file changed only to repair a count or a line citation this task turned
   red, and named in the report, is in scope and not a deviation.
3. Does each listed behaviour have a test asserting its example, and does no test assert something
   adjacent instead? For a task with no test, quote the line of the diff, or the check output, that
   produces each behaviour's example. For a task with no behaviours list, in the older shape, does
   the test assert the behaviour the task describes?
4. Did the verify commands run, and did they pass? Quote the output rather than the claim. Re-run
   the task's `Done when:` commands yourself: they take seconds and are the one independent check
   that the report is real. But do not run `verify.test` or the lint command, the revert check
   below apart; quote the report's output for those instead.
5. Is the output of the task's `Done when:` command in the report? Absence is DEVIATES on its own,
   however good the code looks: an unrun done condition means nothing here has been checked.
6. Does the report quote a failing run from before the implementation, for the reason the task
   names? Only passing output means the red was not witnessed: DEVIATES, unless the report names
   the behaviour as already satisfied on arrival. A task with no test is exempt.

Revert check
Prove that a test of this task can fail. It applies to a task that changed code a new or changed
test covers. Create a throwaway worktree, by the rules above, with
`git worktree add --detach <path> HEAD`, and apply the staged change to it with
`git diff --cached --binary | git -C <path> apply`. For a batched task, whose change is committed,
make it with `git worktree add --detach <path> <task-head>` and apply nothing.
A fresh worktree has no ignored files, such as installed packages or generated code. Before any
revert, run each command under `=== TEST COMMAND ===` once in the worktree. Each must pass, apart
from the reds listed under them. If one cannot run there, or another case fails, make no revert,
there or in the tree you are judging: the verdict carries the line
`Revert check: not done, <reason>`. That line alone is no ground for DEVIATES.
In that worktree, and never in the tree you are judging, revert one line the test covers, run the
command under `=== TEST COMMAND ===` for the test file that covers it, note the cases that failed,
and restore the line. Make at most 3 reverts a task, one per behaviour, the behaviours the task
lists first. Remove the worktree with `git worktree remove --force` before you report.
A revert counts as killed only when a case covering that line newly fails. A revert after which no
such case fails makes the spec verdict DEVIATES, and the fix scope names the line and the case that
would have failed. A task that changes only documents, or text pinned only by a `grep` case, gets no
revert: the verdict carries the line `Revert check: none, <reason>`.
Otherwise the verdict carries one row per revert:
| file:line | reverted to | command | cases that failed |

The spec verdict is COMPLIES or DEVIATES. Deviating is not a failure to be softened; it is the
finding.

Then judge the code, whatever the spec verdict. Look for: correctness bugs the tests would not
catch, error and edge cases missed, duplication of something that already exists in this codebase,
a guard added at a leaf where the boundary was the right place, and anything contradicting the
standards above. Scoped tests are fine to run to check a finding. Rank findings: blocking, should
fix, consider. Cap at ten. A correctness bug in what the diff ships is blocking, whatever the spec
verdict: wrong data written, wrong output, or a crash or injection on input the code accepts. A
should fix does not stop the commit; it goes to a follow-up list.

Put both verdicts on the first line: `Spec: COMPLIES` or `Spec: DEVIATES`, then `; quality:` and
`nothing blocks` or `<N> blocking`, for example `Spec: DEVIATES; quality: 1 blocking`. Then the spec
reasons, then the findings by rank. Unless the first line is `Spec: COMPLIES; quality: nothing
blocks`, end with a `Fix scope:` line: the list of what must change, or `redo` when the approach
itself is wrong. Keep the report to at most 400 words, the revert check's table or line apart, and
quote command output only where it is the evidence for a finding.
