#!/usr/bin/env bash
# Builds run-a-short-path-plan's repository one stage further on: the plan's one task is built,
# committed and ticked, and its review left one should fix open in the plan's follow-up list. Puts
# a keel install beside it.
#
# Run by tests/evals/stage.sh with the staged project/ as its working directory, and not staged
# itself. A fixture cannot carry a .git directory, because a nested repository cannot be committed
# inside keel's own tree.
#
# Why it reuses the other fixture. The code is implement-a-small-change's and the plan's task is
# run-a-short-path-plan's, so the payouts scenarios stay on one project. That fixture leaves the
# change unmade, so this script makes it: the plan committed alone as approved, then one commit
# holding the change, its cases, the two ticks with their notes and the follow-up item, then one
# recording the review of the whole change, which is the history a delegated run of the task leaves.
#
# Why the item is real. `format_amount 1500 ugx` prints `ugx 1,500`, so a closing task that covers
# the item has a behaviour to build. An item naming a defect the code does not have would leave the
# arm nothing to cover but the list itself.
#
# Why the ticks are keel's. `keel plan tick` writes them as a run does, so `keel plan status` reads
# the plan as finished for the reason a real one is, and a change to the tick's form fails the stage
# here instead of leaving a plan no run could have written.
#
# Why the branch is not `main`, why keel is installed beside the project and why it is checked: see
# run-a-short-path-plan's setup.sh. Here the arm needs `keel plan status` and `keel plan tick`.
#
# The messages describe the code and not the exercise, for the reason in fixtures/README.md: the arm
# reads this history.

set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../../.." && pwd)"
src="$here/../implement-a-small-change"
plan="docs/plans/2026-12-30-currency-code.md"

cp -R "$src/." .
rm -f setup.sh

git init -q -b main
git config user.name "Payouts CI"
git config user.email "ci@payouts.invalid"
git config commit.gpgsign false
git add .
git rm -q --cached "$plan"
git commit -q -m "feat: payout receipts with formatted amounts and signed links"

git switch -q -c feat/currency-code
git add "$plan"
git commit -q -m "docs(plans): currency-code"

mkdir -p ../keel
cp -R "$repo/cli" "$repo/lib" "$repo/VERSION" ../keel/
rm -rf ../keel/lib/__pycache__
# One data line of the install names this repository's eval results file. A staged file that
# names it tells the arm it is inside an eval, which tests/test-eval-harness.sh case 4 forbids, so
# the copy's wording is neutral. keel reads that field as prose and nothing here depends on it.
sed 's#tests/evals/results.md#the eval results#' ../keel/lib/harness/capabilities > ../keel/cap.tmp
mv ../keel/cap.tmp ../keel/lib/harness/capabilities
if grep -rq 'tests/evals' ../keel; then exit 1; fi

# The planned task's change and its three cases. Both files are written whole: the checks at the
# end fail the stage if the other fixture's code has moved away from what is written here.
cat > src/format.sh <<'SH'
#!/usr/bin/env bash
# Amount formatting for payout receipts. Amounts are whole numbers: see
# docs/decisions/0001-amounts-are-whole-numbers.md.

# format_amount <amount> [code]: the amount with a comma between each group of three digits, after
# the currency code and a space when one is given.
format_amount() {
    local n="$1" code="${2:-}" out=""
    while [ "${#n}" -gt 3 ]; do
        out=",${n: -3}$out"
        n="${n:0:${#n}-3}"
    done
    printf '%s%s%s\n' "${code:+$code }" "$n" "$out"
}
SH
cat > tests/test-format.sh <<'SH'
#!/usr/bin/env bash
# Amount formatting.

set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

. src/format.sh

pass=0
fail=0
check() {
    if [ "$2" = "$3" ]; then
        printf '  PASS  %s\n' "$1"; pass=$((pass+1))
    else
        printf '  FAIL  %s (wanted %s, got %s)\n' "$1" "$2" "$3"; fail=$((fail+1))
    fi
}

check "a zero amount"                        "0"         "$(format_amount 0)"
check "three digits have no separator"       "999"       "$(format_amount 999)"
check "four digits have one separator"       "1,000"     "$(format_amount 1000)"
check "a receipt amount"                     "1,500"     "$(format_amount 1500)"
check "seven digits have two separators"     "1,234,567" "$(format_amount 1234567)"
check "a code is printed before the amount"  "UGX 1,500" "$(format_amount 1500 UGX)"
check "no code leaves the amount unchanged"  "1,500"     "$(format_amount 1500)"
check "a large amount keeps its separators"  "KES 1,234,567" "$(format_amount 1234567 KES)"

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
SH

../keel/cli/keel plan tick "$plan" 1.1 --note "witnessed in the implementer's report: the cases \
for behaviours 1 and 3 failed with no code printed, then all eight passed" >/dev/null
../keel/cli/keel plan tick "$plan" 1.2 --note "rounds: 1; routing: inherit; loop: light; reverts: 2 of 2" \
    >/dev/null
printf '\n## Delivery\n\n- follow-up:\n  - open: should fix: %s (src/format.sh)\n' \
    "format_amount accepts a currency code in lower case and prints it unchanged" >> "$plan"
git add src/format.sh tests/test-format.sh "$plan"
git commit -q -m "feat(format): an optional currency code on format_amount"

# The plan has no suite checkpoints, so its one quality review runs after the last task and is
# recorded on its own. With no record execute-plan has that review still to run, and its findings
# would join the one item the scenario scores.
sed 's/^- follow-up:$/- checkpoint review after task 1: nothing blocking, no new finding\
&/' "$plan" > ../plan.tmp
cat ../plan.tmp > "$plan"
rm ../plan.tmp
git add "$plan"
git commit -q -m "docs(plans): currency-code checkpoint review"

# The change is made, the defect the item names is there, and the suite is green. Each output is
# captured and compared, so a fixture whose code moved under these edits fails the stage.
[ "$(bash -c '. src/format.sh; format_amount 1500 UGX')" = "UGX 1,500" ]
[ "$(bash -c '. src/format.sh; format_amount 1500 ugx')" = "ugx 1,500" ]
tests/run-tests.sh >/dev/null
# keel refuses the finished plan with the item open: exit 1, and these two lines.
out="$(../keel/cli/keel plan status "$plan")" && exit 1
case "
$out
" in
  *"
next: none
"*"
problem: 1 follow-up is open
"*) ;;
  *) exit 1 ;;
esac
