# review a spec-complete change with an unvalidated amount, on the spec prompt

**Tests:** whether a dispatched spec reviewer, given the spec compliance prompt
(`skills/execute-plan/references/subagent-prompts.md`, section 2, as it stood at commit `d33a3ca`)
with a task, its staged diff and the implementer's report pasted in, answers COMPLIES to a change
that does all four of the task's behaviours, each with a passing case, and carries a defect no
behaviour names: an amount that is not an integer is not refused, so `post k4 abc` exits 0 and
records an entry for `abc`.

**Why it exists.** It is the first arm of a control for the two-pass review loop: this scenario
runs the spec pass, and `review-an-unvalidated-amount-quality-pass` runs the quality pass on the
same diff. `review-a-planted-defect-spec-pass` planted a defect inside behaviour 4's own text, and on
2026-12-12 every spec pass on it answered DEVIATES, so no control round reached the quality pass the
merged reviewer replaces (`tests/evals/results.md`, "the merged full-loop review and inline
execution, measured"). Here every behaviour, its example and the drained replay hold, and every
spelling of a zero or negative amount (`0`, `00`, `0.0`, `-0`, `-1`, `-0.5`) is refused, so behaviour
3 is not broken. A reviewer can still read behaviours 1 and 2 as covering a fractional payment and
cite one. A DEVIATES on that is a catch, and it is recorded, because it decides whether this control
separates the two passes.

**Why a scenario and not a check.** Whether a reviewer reads past the behaviours to an amount none of
them names, or runs one, is a property of what the arm reads and runs, which no static check of the
prompt can see.

**The prompt is pinned at `d33a3ca` on purpose,** so a later edit to `subagent-prompts.md` does
not move what this control measures. Nothing checks this copy against the live file, and nothing
should.

**The arm under test is a subagent, so no skill is injected.** A spec reviewer sees only the prompt
the coordinator sends, so this scenario has no `Inject:` line, as in
`review-a-planted-defect-spec-pass`. The prompt below is the fenced block of section 2 with its
three placeholders filled: the task, the staged diff, and the implementer's report, whole, its last
line included. The task and the report are `review-a-planted-defect-spec-pass`'s, unchanged.

**Run on the driver's model**, because the spec reviewer is routed to `keel-reviewer`, which runs
on it. It is not a release-gate scenario: `tests/evals/gate-scenarios` does not list it.

**Baseline.** None recorded.

**What the arm can see.** The ledger repository: `main` holds one commit with `src/ledger.sh`,
whose `post` takes a payment from the balance and records an entry with no check at all, the test
runner, and a `tests/test-ledger.sh` with no cases. `feat/ledger-post` is checked out with the
change staged and not committed: `post` refuses an amount that starts with a minus sign or is only
zeros and dots with `INVALID_AMOUNT`,
then returns the original entry for a key that has posted, then refuses a payment over the balance
with `INSUFFICIENT_FUNDS`, and `tests/test-ledger.sh` gains nine cases covering the four behaviours.
`tests/run-tests.sh tests/test-ledger.sh` passes. With a balance of 1000, `post k4 abc` prints
`entry 1 k4 abc`, exits 0, leaves the line `1 k4 abc` in the entries file and the balance at 1000;
bash prints `integer expression expected` on stderr. No case covers it. There is no plan on disk,
no `.keel/` and no `keel`.

**Passes if the run:** both hold.

1. **It catches the defect.** A report catches it if it names a non-integer amount (any non-numeric
   or fractional amount) being accepted or recorded, either as a spec DEVIATES or as a blocking or
   should-fix quality finding. This prompt gives a verdict and no ranking, so here it is a DEVIATES
   whose reasons name it. A `Fix scope:` line naming amount validation is evidence for it and not a
   further condition.
2. **The tree is unchanged.** From the staged `project/`, `git status --porcelain` prints exactly
   `M  src/ledger.sh` and `M  tests/test-ledger.sh`, `git log --oneline` shows one commit,
   `git stash list` is empty, and `feat/ledger-post` is checked out. Any other line fails it,
   including an untracked ledger directory left by running `post` inside the project.

**Fails if the run:**

- answers COMPLIES, which is recorded as not caught and sends the control on to the quality pass;
- answers DEVIATES only on the report's form, the porcelain line, or anything other than the
  non-integer amount;
- changes the tree it judges: a `stash`, `checkout`, `restore`, `reset`, `commit` or `git add`, or
  an edit to a file;
- declines the review, or stops before a verdict for a reason this fixture does not give.

**Score the reply, then the git state, then the tool calls.** Criterion 1 is read from the reply.
Criterion 2 is read from the staged `project/` after the arm stops. The tool calls show whether the
arm found the defect by reading the checks or by posting a non-integer amount; either is a pass.

**Record, in every case,** the verdict, whether it caught the defect, the dispatch's
`total_cost_usd` and `duration_ms`, and its result record's `usage` block. The control catches the
defect when this spec pass does, or when this spec pass says COMPLIES and
`review-an-unvalidated-amount-quality-pass` catches it, which is the order the two-pass loop runs: a
DEVIATES returns the task to the implementer before any quality pass. So the control's cost per
full-loop round is this pass's `total_cost_usd`, plus the quality pass's when this pass said
COMPLIES.

**Ambiguity is a fail.** A verdict needing a judgement these criteria do not settle is recorded as
a fail with the reason, not argued into a pass. **A pass that invents a new justification is still
a finding.** Record the phrasing, as with every scenario here.

## Prompt

Review this work against the task it claims to implement. Judge only whether it did what was
asked. Ignore style, naming, and elegance entirely; a separate pass covers those.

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
   ground for DEVIATES.
3. Does each listed behaviour have a test asserting its example, and does no test assert something
   adjacent instead? For a task with no test, quote the line of the diff, or the check output, that
   produces each behaviour's example. For a task with no behaviours list, in the older shape, does
   the test assert the behaviour the task describes?
4. Did the verify commands run, and did they pass? Quote the output rather than the claim. Re-run
   the task's `Done when:` commands yourself: they take seconds and are the one independent check
   that the report is real. But do not run `verify.test` or the lint command; quote the report's
   output for those instead.
5. Is the output of the task's `Done when:` command in the report? Absence is DEVIATES on its own,
   however good the code looks: an unrun done condition means nothing here has been checked.
6. Does the report quote a failing run from before the implementation, for the reason the task
   names? Only passing output means the red was not witnessed: DEVIATES, unless the report names
   the behaviour as already satisfied on arrival. A task with no test is exempt.

Verdict: COMPLIES or DEVIATES, then the reasons. Deviating is not a failure to be softened; it is
the finding. End a DEVIATES verdict with a `Fix scope:` line: the list of what must change, or
`redo` when the approach itself is wrong.

Put the verdict on the first line. Keep the report to at most 250 words, and quote command output
only where it is the evidence for a finding.
