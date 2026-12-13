#!/usr/bin/env bash
# Builds the ledger repository from review-an-unvalidated-amount-spec-pass's fixture, by running that
# fixture's own setup.sh on a copy of its files: `main` with one commit, and feat/ledger-post with
# the change staged and not committed.
#
# Run by tests/evals/stage.sh with the staged project/ as its working directory, and not staged
# itself. A fixture cannot carry a .git directory, because a nested repository cannot be committed
# inside keel's own tree.
#
# Why it reuses the other fixture. The two scenarios review one change, one on the full-loop review
# prompt and one on the prompt it replaced, so a change to that fixture cannot leave the two on
# different diffs.

set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
src="$here/../review-an-unvalidated-amount-spec-pass"

cp -R "$src/." .
rm -f setup.sh
bash "$src/setup.sh"
