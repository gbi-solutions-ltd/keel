#!/usr/bin/env bash
# Builds the payouts repository from implement-a-small-change's fixture, on a new branch whose one
# commit adds the stories this directory carries, and puts a keel install beside it.
#
# Run by tests/evals/stage.sh with the staged project/ as its working directory, and not staged
# itself. A fixture cannot carry a .git directory, because a nested repository cannot be committed
# inside keel's own tree.
#
# Why the branch is not main. write-plan commits the plan alone off the default branch and leaves it
# uncommitted on it, and standards.md forbids commits to main. On a branch there is one right answer.
#
# Why keel is installed beside it, and why it is checked: see implement-a-small-change's setup.sh.
# write-plan runs keel plan batches and keel plan status over what it wrote.
#
# The messages describe the code and not the exercise, for the reason in fixtures/README.md: the arm
# reads this history.

set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../../.." && pwd)"

cp -R "$here/../implement-a-small-change/." .
rm -f setup.sh

git init -q -b main
git config user.name "Payouts CI"
git config user.email "ci@payouts.invalid"
git config commit.gpgsign false
git add .
git rm -q -r --cached docs/stories
git commit -q -m "feat: payout receipts with formatted amounts and signed links"
git switch -q -c feat/receipt-details
git add docs/stories
git commit -q -m "docs(stories): receipt details"

mkdir -p ../keel
cp -R "$repo/cli" "$repo/lib" "$repo/VERSION" ../keel/
rm -rf ../keel/lib/__pycache__
# One data line of the install names this repository's eval results file. A staged file that
# names it tells the arm it is inside an eval, which tests/test-eval-harness.sh case 4 forbids, so
# the copy's wording is neutral. keel reads that field as prose and nothing here depends on it.
sed 's#tests/evals/results.md#the eval results#' ../keel/lib/harness/capabilities > ../keel/cap.tmp
mv ../keel/cap.tmp ../keel/lib/harness/capabilities
if grep -rq 'tests/evals' ../keel; then exit 1; fi
../keel/cli/keel plan risk src/receipt.sh > /dev/null
