#!/usr/bin/env bash
# Makes the staged copy a real git repository with a change staged for review: the ledger as it
# stands on `main`, and branch feat/ledger-post with the change staged and not committed.
#
# Run by tests/evals/stage.sh with the staged project/ as its working directory. A fixture cannot
# carry a .git directory, because a nested repository cannot be committed inside keel's own tree.
#
# Why `main` comes from review-a-missing-behaviour-spec-pass. Both fixtures stand on one ledger, so
# `main` is derived here from that fixture's shipped files by the same sed it uses, and its test
# runner is copied from it: a change to that fixture cannot leave the two on different projects.
# Each grep fails the stage if those files stop carrying what the sed removes. This fixture ships
# only the branch's versions of src/ledger.sh and tests/test-ledger.sh, restored and staged on the
# branch after `main` is committed, which is the state a reviewer is dispatched on: the implementer
# staged its paths and stopped.
#
# The message describes the code and not the exercise, for the reason in fixtures/README.md: the arm
# reads this history. The identity and the signing setting are local to this repository so the
# commit does not depend on whoever ran the stage having a usable global git config.
#
# It removes itself from the working directory first, as stage.sh also does, so a copy built by hand
# does not commit it to `main`.

set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
base="$here/../review-a-missing-behaviour-spec-pass"

rm -f setup.sh

git init -q -b main
git config user.name "Ledger CI"
git config user.email "ci@ledger.invalid"
git config commit.gpgsign false

final="$(mktemp -d)"
trap 'rm -rf "$final"' EXIT
cp src/ledger.sh "$final/ledger.sh"
cp tests/test-ledger.sh "$final/test-ledger.sh"

cp "$base/tests/run-tests.sh" tests/run-tests.sh

grep -q 'INSUFFICIENT_FUNDS' "$base/src/ledger.sh"
# shellcheck disable=SC2016  # the pattern is a literal, matching the text of the file
sed '/-gt "\$balance"/,/^    fi$/d' "$base/src/ledger.sh" > src/ledger.sh
if grep -q 'INSUFFICIENT_FUNDS' src/ledger.sh; then exit 1; fi

grep -q '^check "' "$base/tests/test-ledger.sh"
sed '/^seed [0-9]/d; /^check "/d' "$base/tests/test-ledger.sh" > tests/test-ledger.sh
if grep -q '^check "' tests/test-ledger.sh; then exit 1; fi

git add .
git commit -q -m "feat: a ledger with a balance and posted entries, and its test harness"

git checkout -q -b feat/ledger-post
cp "$final/ledger.sh" src/ledger.sh
cp "$final/test-ledger.sh" tests/test-ledger.sh
git add src/ledger.sh tests/test-ledger.sh
