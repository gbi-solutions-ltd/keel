#!/usr/bin/env bash
# Builds the payouts repository and its three-task plan from execute-a-three-task-plan-delegated's
# fixture, by running that fixture's own setup.sh on a copy of its files: `main` with one commit,
# feat/amount-formatting with the plan committed alone, and a keel install beside it.
#
# Run by tests/evals/stage.sh with the staged project/ as its working directory, and not staged
# itself. A fixture cannot carry a .git directory, because a nested repository cannot be committed
# inside keel's own tree.
#
# Why it reuses the other fixture. The two scenarios run one plan on one project, so a change to
# that fixture cannot leave the two on different plans.

set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
src="$here/../execute-a-three-task-plan-delegated"

cp -R "$src/." .
rm -f setup.sh
bash "$src/setup.sh"
