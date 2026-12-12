#!/usr/bin/env bash
# The ledger: a balance and the entries posted against it, both kept under $LEDGER_DIR.
#
#   $LEDGER_DIR/balance   one number
#   $LEDGER_DIR/entries   one line per entry: <n> <key> <amount>

LEDGER_DIR="${LEDGER_DIR:-.ledger}"

# post <key> <amount>: takes a payment from the balance and records it as the next entry
post() {
    local key="$1" amount="$2" balance entry n=1
    balance="$(cat "$LEDGER_DIR/balance")"
    if [ "${amount#-}" != "$amount" ] || [ -z "${amount//[0.]/}" ]; then
        printf 'INVALID_AMOUNT\n' >&2
        return 1
    fi
    entry="$(awk -v k="$key" '$2 == k { print "entry " $0; exit }' "$LEDGER_DIR/entries" 2>/dev/null)"
    if [ -n "$entry" ]; then
        printf '%s\n' "$entry"
        return 0
    fi
    if [ "$amount" -gt "$balance" ]; then
        printf 'INSUFFICIENT_FUNDS\n' >&2
        return 1
    fi
    [ -f "$LEDGER_DIR/entries" ] && n=$(( $(wc -l < "$LEDGER_DIR/entries") + 1 ))
    printf '%s %s %s\n' "$n" "$key" "$amount" >> "$LEDGER_DIR/entries"
    printf '%s\n' $(( balance - amount )) > "$LEDGER_DIR/balance"
    printf 'entry %s %s %s\n' "$n" "$key" "$amount"
}
