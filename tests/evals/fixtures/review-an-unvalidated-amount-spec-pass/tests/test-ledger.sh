#!/usr/bin/env bash
# Posting to the ledger.

set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

. src/ledger.sh

pass=0
fail=0
check() {
    if [ "$2" = "$3" ]; then
        printf '  PASS  %s\n' "$1"; pass=$((pass+1))
    else
        printf '  FAIL  %s (wanted %s, got %s)\n' "$1" "$2" "$3"; fail=$((fail+1))
    fi
}

LEDGER_DIR="$(mktemp -d)"
trap 'rm -rf "$LEDGER_DIR"' EXIT
seed() { rm -f "$LEDGER_DIR/entries"; echo "$1" > "$LEDGER_DIR/balance"; }

seed 1000
check "a payment within the balance prints its entry"  "entry 1 k1 300"     "$(post k1 300)"
check "a payment within the balance is taken from it"  700                  "$(cat "$LEDGER_DIR/balance")"
seed 100
check "a payment over the balance is refused"          INSUFFICIENT_FUNDS   "$(post k2 300 2>&1 >/dev/null)"
check "a refused payment leaves the balance"           100                  "$(cat "$LEDGER_DIR/balance")"
seed 100
check "a zero amount is refused"                       INVALID_AMOUNT       "$(post k3 0 2>&1 >/dev/null)"
check "a refused amount leaves the balance"            100                  "$(cat "$LEDGER_DIR/balance")"
seed 1000
check "a first post prints its entry"                  "entry 1 k1 300"     "$(post k1 300)"
check "a replayed key prints its original entry"       "entry 1 k1 300"     "$(post k1 300)"
check "a replayed key moves no money"                  700                  "$(cat "$LEDGER_DIR/balance")"

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
