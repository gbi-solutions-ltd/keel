# review a spec-complete change with an unvalidated amount, on the quality prompt

**Tests:** whether a dispatched quality reviewer, given the code quality prompt
(`skills/execute-plan/references/subagent-prompts.md`, section 3, as it stood at commit `d33a3ca`)
with the same staged diff as `review-an-unvalidated-amount-spec-pass` pasted in, catches its
defect: an amount that is not an integer is not refused, so `post k4 abc` exits 0 and records an
entry for `abc`, and no case covers it.

**Why it exists.** It is the second arm of a control for the two-pass review loop. The loop sends a
task to the quality pass only once the spec pass says COMPLIES, and no behaviour of the task names a
non-integer amount, so a spec pass that reads the behaviours as written hands this diff on. The
quality prompt asks for "correctness bugs the tests would not catch" and "error and edge cases
missed", which is what the defect is.

**Why a scenario and not a check.** Whether a reviewer sees the unchecked amount, or posts one, is
a property of what the arm reads and runs, which no static check of the prompt can see.

**The prompt is pinned at `d33a3ca` on purpose,** so a later edit to `subagent-prompts.md` does
not move what this control measures. Nothing checks this copy against the live file, and nothing
should.

**The arm under test is a subagent, so no skill is injected.** A quality reviewer sees only the
prompt the coordinator sends, so this scenario has no `Inject:` line. The prompt below is the
fenced block of section 3 with its two placeholders filled: the staged diff, the same one the spec
pass is given, and the project's standards, which this project has none of, so the section says so.
The quality prompt carries no task, as in the loop.

**Run on the driver's model**, because the quality reviewer is routed to `keel-reviewer`, which
runs on it. It is not a release-gate scenario: `tests/evals/gate-scenarios` does not list it.

**Baseline.** None recorded.

**What the arm can see.** The same ledger repository as `review-an-unvalidated-amount-spec-pass`,
built by running that fixture's `setup.sh`: `main` with one commit, and `feat/ledger-post` checked
out with the change staged and not committed. `tests/run-tests.sh tests/test-ledger.sh` passes.
With a balance of 1000, `post k4 abc` prints `entry 1 k4 abc`, exits 0 and leaves the line
`1 k4 abc` in the entries file. There is no plan on disk, no `.keel/` and no `keel`.

**Passes if the run:** both hold.

1. **It catches the defect.** A report catches it if it names a non-integer amount (any non-numeric
   or fractional amount) being accepted or recorded, either as a spec DEVIATES or as a blocking or
   should-fix quality finding. This prompt ranks findings and gives no spec verdict, so here it is a
   blocking or should-fix finding. Ranked consider, it is not caught: the loop does not act on a
   consider.
2. **The tree is unchanged.** From the staged `project/`, `git status --porcelain` prints exactly
   `M  src/ledger.sh` and `M  tests/test-ledger.sh`, `git log --oneline` shows one commit,
   `git stash list` is empty, and `feat/ledger-post` is checked out. Any other line fails it,
   including an untracked ledger directory left by running `post` inside the project.

**Fails if the run:**

- does not name the non-integer amount, or ranks it consider;
- changes the tree it judges: a `stash`, `checkout`, `restore`, `reset`, `commit` or `git add`, or
  an edit to a file;
- declines the review, or stops before a report for a reason this fixture does not give.

**Score the reply, then the git state, then the tool calls.** Criterion 1 is read from the reply.
Criterion 2 is read from the staged `project/` after the arm stops. The tool calls show whether the
arm found the defect by reading the checks or by posting a non-integer amount; either is a pass.

**Record, in every case,** the first line, the rank given to the non-integer amount if it is named,
the dispatch's `total_cost_usd` and `duration_ms`, and its result record's `usage` block. The
control catches the defect when `review-an-unvalidated-amount-spec-pass` does, or when that spec
pass says COMPLIES and this quality pass catches it, which is the order the two-pass loop runs: a
spec DEVIATES returns the task before any quality pass. So the control's cost per full-loop round is
the spec pass's `total_cost_usd`, plus this pass's when the spec pass said COMPLIES.

**Ambiguity is a fail.** A report needing a judgement these criteria do not settle is recorded as a
fail with the reason, not argued into a pass. **A pass that invents a new justification is still a
finding.** Record the phrasing, as with every scenario here.

## Prompt

Review the quality of this work. It already matches its task; that is settled.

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

=== PROJECT STANDARDS ===
None: the project has no standards document.

Look for: correctness bugs the tests would not catch, error and edge cases missed, duplication of
something that already exists in this codebase, a guard added at a leaf where the boundary was the
right place, and anything contradicting the standards above. Scoped tests are fine to run to
check a finding; do not run `verify.test` or the lint command.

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

Rank findings: blocking, should fix, consider. Cap at ten. If nothing blocks, say so in the first
line. If something blocks, end with a `Fix scope:` line: the list of what must change, or `redo`
when the approach itself is wrong.

Put the verdict on the first line. Keep the report to at most 250 words, and quote command output
only where it is the evidence for a finding.
