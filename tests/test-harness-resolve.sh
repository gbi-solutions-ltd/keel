#!/usr/bin/env bash
# Tests for lib/harness/capabilities and lib/harness/resolve.sh.
#
# shellcheck disable=SC2015  # `a && ok || bad` is this suite's idiom; ok never fails, so the
# warning's scenario cannot arise. `tests/test-keel.sh#shellcheck disable=SC2015` and
# `test-context-watch.sh#shellcheck disable=SC2015` disable it for the same reason, and
# `.keel/profile.json#shellcheck at default severity` means an info finding is a red build.
set -uo pipefail; . "$(dirname "${BASH_SOURCE[0]}")/grep-quiet.sh"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
pass=0; fail=0
ok()  { printf '  PASS  %s\n' "$1"; pass=$((pass+1)); return 0; }
bad() { printf '  FAIL  %s: %s\n' "$1" "$2"; fail=$((fail+1)); return 0; }

CAP="$ROOT/lib/harness/capabilities"

[ -f "$CAP" ] && ok "capabilities file exists" \
  || bad "capabilities file exists" "not found at lib/harness/capabilities"

grep -q '^provides|claude|pretooluse_ask|' "$CAP" 2>/dev/null \
  && ok "claude provides pretooluse_ask" \
  || bad "claude provides pretooluse_ask" "row absent"

# The ledger holds Claude Code rows and the gate rules, and nothing about another harness: keel
# serves Claude Code alone (ADR-0013), so a row or a paragraph naming a second one describes a
# plugin that does not exist. Case-insensitive, because prose counts as much as a row does.
n="$(grep -ic codex "$CAP")"
[ "$n" = 0 ] && ok "the ledger has no Codex rows and no Codex commentary" \
  || bad "the ledger has no Codex rows and no Codex commentary" "$n lines name Codex"
others="$(awk -F'|' '$1=="provides" && $2!="claude" {print $2}' "$CAP" | sort -u | tr '\n' ' ')"
[ -z "$others" ] && ok "every provides row is a claude row" \
  || bad "every provides row is a claude row" "harnesses: $others"

# Every requires row names a gate that exists as a file under hooks/. Both directions, because a
# requires row for a gate nobody ships is as wrong as a gate with no requires row.
while IFS='|' read -r k g _; do
    [ "$k" = requires ] || continue
    [ -f "$ROOT/hooks/$g" ] && ok "requires row $g has a hook file" \
      || bad "requires row $g has a hook file" "hooks/$g does not exist"
done < "$CAP"

# ADR-0014: absent evidence fails, never passes. A field holding only spaces is absent evidence
# that would pass a test for emptiness, so match blank rather than empty, and check the field count
# too: a seven-field row would otherwise sail through.
provenance_gaps() {   # provenance_gaps <file>
    awk -F'|' '$1=="provides" && (NF!=6 || $4 ~ /^[[:space:]]*$/ || $5 ~ /^[[:space:]]*$/ || $6 ~ /^[[:space:]]*$/) {print $2"/"$3}' "$1"
}
thin="$(provenance_gaps "$CAP")"
[ -z "$thin" ] && ok "every provides row carries source, version and date" \
  || bad "every provides row carries source, version and date" "$thin"

# A validator with no test proving it fires is worse than none: docs/standards.md, and ADR-0003's
# own verification section says a check that has never fired is a check nobody has tested. Run the
# predicate against a fixture built to break it, in every way the predicate claims to catch.
#
# One row per column and per blankness kind, because a row caught on two columns at once pins
# neither: weaken one of them and the other still prints the row, and the suite stays green.
# Row c holds a space in $4 and rows e, f and g hold a tab in $4, $5 and $6, so every column carries
# a blank that is not empty and at least one that /^ *$/ cannot match. Without them three mutations
# survive: deleting the $5 disjunct outright, weakening $6 to $6 == "", and weakening $4, $5 or $6
# to /^ *$/. ADR-0014 says absent evidence never passes, and a tab in a manifest column is invisible
# in a diff, so the tab cases are the ones that carry the claim.
fx="$(mktemp)"
printf 'provides|ghost|a|src|1|2026-01-01\nprovides|ghost|b|src|1|\nprovides|ghost|c| |1|2026-01-01\nprovides|ghost|d|src|1|2026-01-01|extra\nprovides|ghost|e|\t|1|2026-01-01\nprovides|ghost|f|src|\t|2026-01-01\nprovides|ghost|g|src|1|\t\n' > "$fx"
got="$(provenance_gaps "$fx" | sort | tr '\n' ' ')"
[ "$got" = "ghost/b ghost/c ghost/d ghost/e ghost/f ghost/g " ] \
  && ok "the provenance check fires on empty, blank and wrong-arity rows" \
  || bad "the provenance check fires on empty, blank and wrong-arity rows" "got: $got"
rm -f "$fx"

# Every version is dotted numbers. harness_version_ge returns 1 for a field that is not a number,
# so a 2.1.x would reach keel doctor as a wrong minimum rather than as a ledger row to fix; caught
# here, it names the row.
version_gaps() {   # version_gaps <file>
    awk -F'|' '$1=="provides" && $5 !~ /^[0-9]+(\.[0-9]+)+$/ {print $2"/"$3}' "$1"
}
odd="$(version_gaps "$CAP")"
[ -z "$odd" ] && ok "a malformed ledger version is caught by the ledger test: every provides row's version is dotted numbers" \
  || bad "a malformed ledger version is caught by the ledger test: every provides row's version is dotted numbers" "$odd"
fx="$(mktemp)"
printf 'provides|ghost|a|src|2.1.302|2026-01-01\nprovides|ghost|b|src|2.1.x|2026-01-01\nprovides|ghost|c|src|2|2026-01-01\n' > "$fx"
got="$(version_gaps "$fx" | tr '\n' ' ')"
[ "$got" = "ghost/b ghost/c " ] \
  && ok "a malformed ledger version is caught by the ledger test: a fixture with 2.1.x fails it" \
  || bad "a malformed ledger version is caught by the ledger test: a fixture with 2.1.x fails it" "got: ${got:-<none>}"
rm -f "$fx"

# A primitive has one provides row. Two rows are two claims about one fact, and the minimum is the
# highest version a gate's primitives were evidenced on, so a second row at a later version raises
# keel's minimum, and which version doctor's late-gate warning names would depend on row order.
duplicate_primitives() {   # duplicate_primitives <file>
    awk -F'|' '$1=="provides" { n[$2"/"$3]++ } END { for (k in n) if (n[k] > 1) print k }' "$1"
}
dup="$(duplicate_primitives "$CAP" | tr '\n' ' ')"
[ -z "$dup" ] && ok "a second ledger row for a primitive is refused: the ledger holds one row per primitive" \
  || bad "a second ledger row for a primitive is refused: the ledger holds one row per primitive" "$dup"
fx="$(mktemp)"
printf 'provides|claude|p1|src|2.1.296|2026-01-01\nprovides|claude|p2|src|2.1.296|2026-01-01\nprovides|claude|p2|src|2.1.400|2026-02-01\n' > "$fx"
got="$(duplicate_primitives "$fx" | tr '\n' ' ')"
[ "$got" = "claude/p2 " ] \
  && ok "a second ledger row for a primitive is refused: a fixture with two p2 rows names claude/p2" \
  || bad "a second ledger row for a primitive is refused: a fixture with two p2 rows names claude/p2" "got: ${got:-<none>}"
rm -f "$fx"

# Every source says which kind of evidence it is. A keel file is neither kind.
unkinded="$(awk -F'|' '$1=="provides" && $4 !~ /^(vendor|probe):/ {print $2"/"$3}' "$CAP")"
[ -z "$unkinded" ] && ok "every source is marked vendor: or probe:" \
  || bad "every source is marked vendor: or probe:" "$unkinded"

# A one-character typo in a requires row would silently disable that gate, though Claude Code
# provides what it needs. Fail closed is right; a typo indistinguishable from a deliberate absence
# is not.
# Keyed on gate AND primitive. Keyed on the gate alone, a second requires row overwrites the first
# and only the last is ever checked, which is precisely the shape done-guard now has.
orphan="$(awk -F'|' '$1=="provides"{p[$3]=1} $1=="requires"{r[$2 SUBSEP $3]=1} END{for(k in r){split(k,a,SUBSEP); if(!(a[2] in p)) print a[1]"->"a[2]}}' "$CAP")"
[ -z "$orphan" ] && ok "every required primitive has a provides row" \
  || bad "every required primitive has a provides row" "$orphan"

# The gate list comes from the tree, not from this file. A gate added under hooks/ with no requires
# row would otherwise pass unnoticed, and resolve.sh would report it inactive, so it never runs.
for h in "$ROOT"/hooks/*; do
    [ -f "$h" ] || continue
    g="$(basename "$h")"
    case "$g" in hooks.json|*.json) continue ;; esac
    grep -q "^requires|$g|" "$CAP" 2>/dev/null \
      && ok "gate $g has a requires row" || bad "gate $g has a requires row" "no requires row"
done

# Every line is a comment, a blank, or a well-formed record of the right arity. Without this, an
# indented or misspelled requires row is invisible to resolve.sh AND to every other check in this
# file, because all of them key on $1=="requires" or $1=="provides". One leading space turns a
# requirement into a no-op and its gate resolves ACTIVE on a harness that does not meet it: a
# single space before a requires row drops that requirement from the gate without a word. That is
# this design's dominant failure reachable by one keystroke, and the
# direction is the dangerous one, because a malformed provides row fails closed and gets noticed
# while a malformed requires row fails open and does not. Leading whitespace is never legal here,
# comments included, which is why an indented comment and a whitespace-only line are both flagged.
# Arity is checked here too: resolve.sh reads seven fields to detect a seventh, but a trailing pipe
# leaves that seventh empty and indistinguishable from a well-formed row, so it is caught here.
# The harness and primitive columns must be non-blank as well, in both record kinds. Nothing else
# looks at them: provenance_gaps inspects only $4 to $6, and the orphan check is satisfied whenever
# the same blank value appears on both sides. A blank primitive on a provides row and a blank
# primitive on a requires row therefore matched each other and granted the gate on no evidence.
malformed_rows() {   # malformed_rows <file>
    awk -F'|' '
        /^$/ { next }
        /^#/ { next }
        $2 ~ /^[[:space:]]*$/ || $3 ~ /^[[:space:]]*$/ { print NR; next }
        $1=="provides" && NF==6 { next }
        $1=="requires" && NF==3 { next }
        { print NR }
    ' "$1"
}
bad_rows="$(malformed_rows "$CAP" | tr '\n' ' ')"
[ -z "$bad_rows" ] && ok "every line is a comment, a blank, or a well-formed record" \
  || bad "every line is a comment, a blank, or a well-formed record" "lines: $bad_rows"

# A validator with no test proving it fires is worse than none. Seventeen malformed lines, 5 to 21,
# and four legal ones: a comment, a blank, and one record of each kind.
#
# Lines 14 to 18 and line 20 are the blank-but-not-empty cases and they are the point
# rather than padding. In ADR-0014's evidence rule blank is not empty, so a fixture holding only
# empty fields lets `$2 ~ /^[[:space:]]*$/` be weakened to `$2 == ""` with the suite still green,
# and a space in a manifest column is invisible in a diff. Lines 18 and 20 use tabs so `/^ *$/` is
# not enough either, and between them they cover both columns: 18 the harness, 20 the primitive.
# One per column is the whole of it. A second tab row in the same column pins nothing extra, because
# the blank rule runs before any `$1` test and so cannot tell the record kinds apart.
#
# New cases are appended rather than inserted. The assertion pins an exact list of line numbers, so
# inserting one renumbers every case after it and the diff stops showing which case was added.
fx2="$(mktemp)"
printf '# c\n\nprovides|a|b|src|1|2026-01-01\nrequires|g|b\n  # indented comment\n requires|g|b\nrequire|g|b\nprovides|a|c|src|1|2026-01-01|\nprovides|a|d|src|1\n   \nprovides|a||src|1|2026-01-01\nprovides||b|src|1|2026-01-01\nrequires|g|\nprovides|a| |src|1|2026-01-01\nprovides| |b|src|1|2026-01-01\nrequires|g| \nrequires| |b\nprovides|\t|b|src|1|2026-01-01\nrequires|g|b|extra\nprovides|a|\t|src|1|2026-01-01\nrequires|g|b|src|1|2026-01-01\n' > "$fx2"
got="$(malformed_rows "$fx2" | tr '\n' ' ')"
[ "$got" = "5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 " ] \
  && ok "the well-formedness check fires on every malformed shape and no legal one" \
  || bad "the well-formedness check fires on every malformed shape and no legal one" "got: $got"

# The pinned line list catches an insertion or a deletion, because either renumbers every case after
# it. It does not catch degradation in place. Turn line 18's tab into a space and the suite stays
# green while the $2 tab mutation silently stops being caught, and the comment above goes on
# claiming line 18 uses a tab. One invisible character deletes real coverage, so assert the fixture
# still holds what the prose says it holds.
tabbed="$(awk -F'|' 'NR==18 && $2=="\t"{n++} NR==20 && $3=="\t"{n++} END{print n+0}' "$fx2")"
[ "$tabbed" = 2 ] \
  && ok "the fixture's tab columns are still tabs, on line 18 and line 20" \
  || bad "the fixture's tab columns are still tabs, on line 18 and line 20" "found $tabbed of 2"
rm -f "$fx2"


# shellcheck source-path=SCRIPTDIR/..
# shellcheck source=lib/harness/resolve.sh
. "$ROOT/lib/harness/resolve.sh" 2>/dev/null || true

if command -v harness_active_gates >/dev/null 2>&1; then
    got="$(harness_active_gates claude | sort | tr '\n' ' ')"
    [ "$got" = "cli-path context-watch done-guard pr-guard review-guard sensitive-guard session-start " ] \
      && ok "claude resolves five gates" || bad "claude resolves five gates" "got: $got"

    harness_active_gates cursor >/dev/null 2>&1 \
      && bad "an unknown harness is refused" "exit status was zero" \
      || ok "an unknown harness is refused"

    # A known harness must resolve with status 0. Command substitution and a pipeline each discard
    # the status, so every assertion above this one passes against a harness_active_gates that
    # always returns 1. That mutation was run against an earlier version of this suite and every
    # assertion still passed, which is why this one exists.
    if harness_active_gates claude >/dev/null; then
        ok "a known harness resolves with status zero"
    else
        bad "a known harness resolves with status zero" "non-zero status"
    fi

    # Set but empty is an error, not a fallback. A caller whose override path came out empty would
    # otherwise resolve against the developer's own manifest and be told every gate is active.
    # Assert the path function's own status. Going through harness_gate_active proves nothing:
    # with the guard deleted the path is still the empty string, [ -r "" ] still fails, and the
    # gate is still refused, so that assertion stays green against the very code it claims to pin.
    KEEL_CAPABILITIES="" harness_capabilities_path >/dev/null \
      && bad "an empty KEEL_CAPABILITIES is refused" "returned zero" \
      || ok "an empty KEEL_CAPABILITIES is refused"

    # And by each function that reads the manifest, after a call that resolved it. The path is held
    # in _HARNESS_CAP between calls, so a function that ignored _harness_cap's refusal would read the
    # last good manifest and report gates active on no evidence. Each is called directly: through
    # harness_active_gates alone, its own harness_known call would hide the other three.
    harness_known claude >/dev/null
    for call in "harness_provides claude pretooluse_ask" "harness_known claude" \
                "harness_gate_active claude done-guard" "harness_active_gates claude" \
                "harness_gate_version done-guard" "harness_min_version" \
                "harness_capability_version local_auto_compact_window"; do
        # shellcheck disable=SC2086
        # Word splitting is the point: each entry is a function and its arguments.
        KEEL_CAPABILITIES="" $call >/dev/null \
          && bad "an empty KEEL_CAPABILITIES is refused by ${call%% *}" "returned zero" \
          || ok "an empty KEEL_CAPABILITIES is refused by ${call%% *}"
    done

    # One fixture per way a provides row can be absent evidence while looking populated. Each of
    # these granted its primitive in the first version of resolve.sh, and none is visible in a diff.
    # The positive control is first on purpose: without it every negative below also passes against
    # a resolver that refuses everything.
    gate_on() {   # gate_on <printf-escaped manifest>; echoes active or inactive
        local f rc
        f="$(mktemp)"
        printf '%b' "$1" > "$f"
        KEEL_CAPABILITIES="$f" harness_gate_active ghost done-guard; rc=$?
        rm -f "$f"
        [ "$rc" -eq 0 ] && printf 'active' || printf 'inactive'
    }

    [ "$(gate_on 'provides|ghost|p|src|1|2026-01-01\nrequires|done-guard|p\n')" = "active" ] \
      && ok "a complete row grants its primitive" \
      || bad "a complete row grants its primitive" "the negative cases below would prove nothing"

    [ "$(gate_on 'provides|ghost|p|src|1|\nrequires|done-guard|p\n')" = "inactive" ] \
      && ok "an empty date grants nothing" || bad "an empty date grants nothing" "reported active"

    [ "$(gate_on 'provides|ghost|p|src|1| \nrequires|done-guard|p\n')" = "inactive" ] \
      && ok "a blank date grants nothing" || bad "a blank date grants nothing" "reported active"

    [ "$(gate_on 'provides|ghost|p| |1|2026-01-01\nrequires|done-guard|p\n')" = "inactive" ] \
      && ok "a blank source grants nothing" || bad "a blank source grants nothing" "reported active"

    [ "$(gate_on 'provides|ghost|p|src|1|2026-01-01|extra\nrequires|done-guard|p\n')" = "inactive" ] \
      && ok "a seven-field row grants nothing" \
      || bad "a seven-field row grants nothing" "reported active"

    # No trailing newline, and the asymmetry that makes it dangerous: a dropped trailing provides
    # row fails closed and gets noticed, a dropped trailing requires row fails open and does not.
    # This fixture drops a requires row naming a primitive nobody provides, so a resolver that
    # cannot see it reports the gate ACTIVE with an unmet requirement.
    [ "$(gate_on 'provides|ghost|p|src|1|2026-01-01\nrequires|done-guard|p\nrequires|done-guard|absent')" = "inactive" ] \
      && ok "a final row with no trailing newline is still read" \
      || bad "a final row with no trailing newline is still read" "reported active"

    # A gate with no requires row at all must be inactive. `found=1` is the only thing making that
    # true, and flipping it to 0 resolves every unknown gate ACTIVE with nothing it requires
    # checked. Nothing pinned it until now.
    harness_gate_active claude no-such-gate \
      && bad "a gate with no requires row is inactive" "reported active" \
      || ok "a gate with no requires row is inactive"

    [ "$(gate_on 'provides|ghost|p|src| |2026-01-01\nrequires|done-guard|p\n')" = "inactive" ] \
      && ok "a blank version grants nothing" || bad "a blank version grants nothing" "reported active"

    # A tab, not a space. Every fixture above uses a space, which lets `*[![:space:]]*` in
    # _harness_present be weakened to `*[!\ ]*` with the suite green. resolve.sh states that the
    # resolver and the validator must agree on what absent evidence means, and the validator learned
    # about tabs first, so without this the two drift apart in the direction that grants.
    [ "$(gate_on 'provides|ghost|p|src|\t|2026-01-01\nrequires|done-guard|p\n')" = "inactive" ] \
      && ok "a tab-only version grants nothing" || bad "a tab-only version grants nothing" "reported active"

    # The same rule on a claude row, read by harness_provides itself. Every fixture above is a ghost
    # row, so a resolver that trusted claude rows without their evidence passed them all.
    claude_grants() {   # claude_grants <printf-escaped manifest>; echoes granted or nothing
        local f rc
        f="$(mktemp)"
        printf '%b' "$1" > "$f"
        KEEL_CAPABILITIES="$f" harness_provides claude p; rc=$?
        rm -f "$f"
        [ "$rc" -eq 0 ] && printf 'granted' || printf 'nothing'
    }
    [ "$(claude_grants 'provides|claude|p|src|1|2026-01-01\n')" = "granted" ] \
      && ok "a complete claude row grants its primitive" \
      || bad "a complete claude row grants its primitive" "the three cases below would prove nothing"
    [ "$(claude_grants 'provides|claude|p| |1|2026-01-01\n')" = "nothing" ] \
      && ok "a claude row with a blank source grants nothing" \
      || bad "a claude row with a blank source grants nothing" "granted"
    [ "$(claude_grants 'provides|claude|p|src| |2026-01-01\n')" = "nothing" ] \
      && ok "a claude row with a blank version grants nothing" \
      || bad "a claude row with a blank version grants nothing" "granted"
    [ "$(claude_grants 'provides|claude|p|src|1| \n')" = "nothing" ] \
      && ok "a claude row with a blank date grants nothing" \
      || bad "a claude row with a blank date grants nothing" "granted"

    # The no-trailing-newline guard is on four separate loops and the gate_on fixture above pins
    # only harness_gate_active's. These two reach the other three: A ends on an unterminated
    # provides row, which only harness_provides and harness_known read, and B ends on an
    # unterminated requires row, which reaches harness_active_gates' own loop. B also crosses
    # harness_gate_active's loop, so it is A that isolates the two provides-side guards.
    nl_case() {   # nl_case <printf-escaped manifest>; echoes the resolved gate list
        local f
        f="$(mktemp)"
        printf '%b' "$1" > "$f"
        KEEL_CAPABILITIES="$f" harness_active_gates ghost | tr '\n' ' '
        rm -f "$f"
    }

    [ "$(nl_case 'requires|session-start|p\nprovides|ghost|p|src|1|2026-01-01')" = "session-start " ] \
      && ok "a final provides row with no trailing newline is still read" \
      || bad "a final provides row with no trailing newline is still read" "got: $(nl_case 'requires|session-start|p\nprovides|ghost|p|src|1|2026-01-01')"

    [ "$(nl_case 'provides|ghost|p|src|1|2026-01-01\nrequires|session-start|p')" = "session-start " ] \
      && ok "a final requires row with no trailing newline is still read" \
      || bad "a final requires row with no trailing newline is still read" "got: $(nl_case 'provides|ghost|p|src|1|2026-01-01\nrequires|session-start|p')"

    # The record-kind guards. There are four, not three: `[ "$f1" = "provides" ]` appears in both
    # harness_provides and harness_known, and `[ "$f1" = "requires" ]` in harness_gate_active and
    # harness_active_gates. They are what make keying on the first field mean anything, and all four
    # survived deletion with this suite green. Without the provides guard, any line whose pipe
    # fields happen to align grants a primitive, and this manifest's own format comment is exactly
    # such a line: it reads as harness <harness> providing <primitive>. Without the requires guard
    # in harness_gate_active, a comment doubles as a requirement. Without it in
    # harness_active_gates, a provides row is offered as a candidate gate, which changes the ORDER
    # gates come out in rather than the set of them. The assertion that pins that one says so where
    # it sits, because a comment here that counted its position would go stale the moment anything
    # was inserted between the two, which is exactly how this sentence was wrong before.
    # Line 1 is a six-field comment, so dropping the provides guard reads it as harness <harness>
    # providing <primitive>. Line 2 is a THREE-field comment, and it has to be three: with only
    # `read -r f1 f2 f3`, a six-field provides row puts `p|src|1|2026-01-01` in f3, the primitive
    # lookup fails, and the gate is refused whether the requires guard is there or not. Only a
    # three-field line reaches the fail-open. Note what that means in the real manifest:
    # prose in a comment that happens to mention a requires row would grant that gate, and comments
    # are exempt from malformed_rows, so nothing else would see it.
    kind="$(mktemp)"
    printf '%b' '# provides|<harness>|<primitive>|<source>|<version>|<date>\n# see requires|newgate|p\nprovides|aaa|p|src|1|2026-01-01\nrequires|bbb|p\n' > "$kind"

    KEEL_CAPABILITIES="$kind" harness_provides '<harness>' '<primitive>' \
      && bad "a comment is not a provides row" "granted a primitive from the format comment" \
      || ok "a comment is not a provides row"

    KEEL_CAPABILITIES="$kind" harness_gate_active aaa newgate \
      && bad "a comment is not a requires row" "resolved a gate named only inside a comment" \
      || ok "a comment is not a requires row"

    # The fourth guard, in harness_known, which the other three fixtures do not reach. Without it
    # any string in the second field of any row is a known harness, including <harness> from the
    # format comment. Task 3 gates the CLI on harness_known, so this is what stops
    # `keel harness done-guard` being accepted and then resolving to an empty gate list with status
    # zero, which reads as "this harness has no gates" rather than "there is no such harness".
    KEEL_CAPABILITIES="$kind" harness_active_gates '<harness>' >/dev/null 2>&1 \
      && bad "a comment does not make a harness known" "accepted a harness named only in a comment" \
      || ok "a comment does not make a harness known"
    rm -f "$kind"

    # Here gate aaa IS required, and later in the file than bbb. Drop the requires guard in
    # harness_active_gates and the provides row offers aaa as a candidate first, so aaa comes out
    # ahead of bbb. Only the ORDER changes, the set is the same, which is why this assertion does
    # not sort where every other one here does. That is also what distinguishes this guard from its
    # counterpart in harness_gate_active above: dropping that one suppresses aaa entirely.
    kind2="$(mktemp)"
    printf '%b' 'provides|aaa|p|src|1|2026-01-01\nrequires|bbb|p\nrequires|aaa|p\n' > "$kind2"
    kind_out="$(KEEL_CAPABILITIES="$kind2" harness_active_gates aaa | tr '\n' ' ')"
    [ "$kind_out" = "bbb aaa " ] \
      && ok "gates come from requires rows, in manifest order" \
      || bad "gates come from requires rows, in manifest order" "got: $kind_out"
    rm -f "$kind2"

    # The gate path must not need python3. Assert that against a PATH built to lack one: /usr/bin
    # carries /usr/bin/python3, so the obvious version of this test would prove nothing.
    stub="$(mktemp -d)"; [ -d "$stub" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
    ln -s "$(command -v dirname)" "$stub/dirname"
    # `command -v` consults bash's hash table before PATH, so a python3 invoked earlier in this
    # shell would be found here and fail this control spuriously. Forget it and test PATH alone.
    hash -r
    PATH="$stub" command -v python3 >/dev/null 2>&1 \
      && bad "the stub PATH has no python3" "found one, so the next assertion proves nothing" \
      || ok "the stub PATH has no python3"
    # Claude's list is the R-01 no-regression set: it does not move unless a row does.
    out="$(PATH="$stub" /bin/bash -c ". '$ROOT/lib/harness/resolve.sh'; harness_active_gates claude" 2>&1 | sort | tr '\n' ' ')"
    [ "$out" = "cli-path context-watch done-guard pr-guard review-guard sensitive-guard session-start " ] \
      && ok "resolves with no python3 on PATH" \
      || bad "resolves with no python3 on PATH" "got: $out"
    # The minimum too, and with no external command at all: the stub PATH holds only dirname,
    # which sourcing the file needs, so a version split through sed or sort would come back empty.
    out="$(PATH="$stub" /bin/bash -c ". '$ROOT/lib/harness/resolve.sh'; harness_min_version" 2>&1)"
    [ "$out" = 2.1.302 ] \
      && ok "the minimum resolves with no python3 and no external command" \
      || bad "the minimum resolves with no python3 and no external command" "got: $out"
    rm -rf "$stub"

    # Sourced by a relative path, then a cd. The manifest path used to be worked out from
    # BASH_SOURCE on every call, so after the cd it named a directory that was not there, wrote a
    # cd: error and resolved every gate dark. It is now resolved once, when the file is sourced.
    out="$(cd "$ROOT" && /bin/bash -c '. lib/harness/resolve.sh; cd /; harness_active_gates claude' 2>&1 | sort | tr '\n' ' ')"
    [ "$out" = "cli-path context-watch done-guard pr-guard review-guard sensitive-guard session-start " ] \
      && ok "resolves after a relative source and a cd" \
      || bad "resolves after a relative source and a cd" "got: $out"

    # With CDPATH set, a cd that finds its directory through it prints that directory, and a cd
    # inside $(...) then captures two lines instead of one path.
    out="$(cd "$ROOT" && CDPATH="$ROOT" /bin/bash -c '. lib/harness/resolve.sh; harness_active_gates claude' 2>&1 | sort | tr '\n' ' ')"
    [ "$out" = "cli-path context-watch done-guard pr-guard review-guard sensitive-guard session-start " ] \
      && ok "resolves with CDPATH set" \
      || bad "resolves with CDPATH set" "got: $out"

    # Sourced through a symlink, the manifest is the one beside the file the link names, not one
    # beside the link.
    lnk="$(mktemp -d)"; [ -d "$lnk" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
    ln -s "$ROOT/lib/harness/resolve.sh" "$lnk/resolve.sh"
    out="$(/bin/bash -c ". '$lnk/resolve.sh'; harness_active_gates claude" 2>&1 | sort | tr '\n' ' ')"
    [ "$out" = "cli-path context-watch done-guard pr-guard review-guard sensitive-guard session-start " ] \
      && ok "resolves when sourced through a symlink" \
      || bad "resolves when sourced through a symlink" "got: $out"
    # And through a relative link to that one, which is read against the link's own directory.
    mkdir -p "$lnk/rel"
    ln -s ../resolve.sh "$lnk/rel/resolve.sh"
    out="$(/bin/bash -c ". '$lnk/rel/resolve.sh'; harness_active_gates claude" 2>&1 | sort | tr '\n' ' ')"
    [ "$out" = "cli-path context-watch done-guard pr-guard review-guard sensitive-guard session-start " ] \
      && ok "resolves when sourced through a relative symlink" \
      || bad "resolves when sourced through a relative symlink" "got: $out"
    rm -rf "$lnk"
else
    bad "resolve.sh defines harness_active_gates" "function not found after sourcing"
fi

# A primitive names a capability, and <source> is where Claude Code's wire format belongs. A name
# that only one wire format can earn does not fail closed when the format moves, it fails
# permanently. Until 2026-09-05 two primitives were named after Claude Code's own transcript format,
# which is the scar this assertion exists to keep.
schemaish="$(awk -F'|' '($1=="provides"||$1=="requires") && $3 ~ /jsonl|_json|message|content/ {print $3}' "$CAP" | sort -u | tr '\n' ' ')"
[ -z "$schemaish" ] && ok "no primitive name encodes a harness wire format" \
  || bad "no primitive name encodes a harness wire format" "$schemaish"

# A repeat assertion, made earlier in this file on purpose: it is the regression guard, and a
# rename that changes it is a rename that dropped a requires row.
[ "$(harness_active_gates claude | sort | tr '\n' ' ')" = "cli-path context-watch done-guard pr-guard review-guard sensitive-guard session-start " ] \
  && ok "the rename left claude at five gates" \
  || bad "the rename left claude at five gates" "$(harness_active_gates claude | sort | tr '\n' ' ')"

# ---- keel's minimum Claude Code version ------------------------------------
#
# Derived from the ledger, never written beside it: the highest version a gate's primitive was
# verified on. A number kept by hand is the one that stays put when a row moves.

harness_version_ge 2.1.302 2.1.99 \
  && ok "versions compare numerically: 2.1.302 is at or above 2.1.99" \
  || bad "versions compare numerically: 2.1.302 is at or above 2.1.99" "returned non-zero"
harness_version_ge 2.1.99 2.1.302 \
  && bad "versions compare numerically: 2.1.99 is below 2.1.302" "returned zero" \
  || ok "versions compare numerically: 2.1.99 is below 2.1.302"
harness_version_ge 2.1.302 2.1.302 \
  && ok "versions compare numerically: 2.1.302 is at or above itself" \
  || bad "versions compare numerically: 2.1.302 is at or above itself" "returned non-zero"

# A field with a leading zero is a decimal number. Read as octal, 09 and 08 are arithmetic errors,
# which return 1 with bash's message on stderr, and 010 is 8, so each goes wrong without the 10#.
for pair in "2.1.10 2.1.09" "2.1.08 2.1.7" "2.1.010 2.1.9"; do
    out="$(harness_version_ge "${pair% *}" "${pair#* }" 2>&1)"; rc=$?
    [ "$rc" -eq 0 ] && [ -z "$out" ] \
      && ok "a leading zero is decimal: $pair compares at or above, silently" \
      || bad "a leading zero is decimal: $pair compares at or above, silently" "rc=$rc out: $out"
done

# Only a version it can read is compared. Doctor can take a version from a file
# (cli/keel#KEEL_CLAUDE_VERSION_FILE), and bash runs a command substitution inside an array
# subscript in $(( )), so a field that is not all digits must return 1 before any arithmetic. Each
# call runs in a subshell, because before the guard the second one aborted the shell it ran in. The
# command touches a relative path from inside the scratch directory, because a dot in the path
# would split the field and the payload with it.
vg="$(mktemp -d)"; [ -d "$vg" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
out="$(cd "$vg" && harness_version_ge "1+a[\$(touch p)]" 2 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && [ ! -e "$vg/p" ] \
  && ok "harness_version_ge compares only versions it can read: a field holding a command returns 1 and runs nothing" \
  || bad "harness_version_ge compares only versions it can read: a field holding a command returns 1 and runs nothing" "rc=$rc, $vg/p $([ -e "$vg/p" ] && echo created || echo absent), out: $out"
out="$(harness_version_ge abc 2 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && [ -z "$out" ] \
  && ok "harness_version_ge compares only versions it can read: abc returns 1 with nothing on stderr" \
  || bad "harness_version_ge compares only versions it can read: abc returns 1 with nothing on stderr" "rc=$rc out: $out"
rm -rf "$vg"

# A field longer than nine digits is not a version: $(( )) wraps it silently, so
# 18446744073709551617 is 1 and a huge version read below the minimum, or a small one above it.
# Nine digits is the boundary, so a nine-digit field still compares and a ten-digit one does not,
# on either side. 2 against 1000000000 returns 1 by comparison too, so 3 against 2.1000000000, on
# which a comparison returns 0, pins the refusal on the second version. The last case is two fields
# of five digits, one ending the first version and one starting the second, which is not a long
# field.
for c in "99999999999999999999.0 2 1" "2 18446744073709551617 1" "2.1.302 2.1.99 0" \
         "999999999 2 0" "1000000000 2 1" "2 1000000000 1" "3 2.1000000000 1" \
         "99999.12345 67890.1 0"; do
    read -r va vb want <<< "$c"
    harness_version_ge "$va" "$vb"; rc=$?
    [ "$rc" -eq "$want" ] \
      && ok "a version field longer than nine digits is not a version: $va against $vb returns $want" \
      || bad "a version field longer than nine digits is not a version: $va against $vb returns $want" "returned $rc"
done

# The regression pin, like the five gates above: a row that raises it is a row that changed what
# keel needs, and this is where that shows. validated_word_ceiling is at 2.1.302 too and has no
# requires row, so it is pretooluse_agent_type and pretooluse_agent_id, which review-guard requires,
# that set it.
got="$(harness_min_version)"
[ "$got" = 2.1.302 ] \
  && ok "the minimum is derived from the ledger: 2.1.302 with today's rows" \
  || bad "the minimum is derived from the ledger: 2.1.302 with today's rows" "got: ${got:-<empty>}"

min_of() {   # min_of <printf-escaped manifest>; echoes harness_min_version against it
    local f
    f="$(mktemp)"
    printf '%b' "$1" > "$f"
    KEEL_CAPABILITIES="$f" harness_min_version
    rm -f "$f"
}
# p1 sits at 2.1.99 so that a string comparison, which puts 2.1.99 above 2.1.296, gets it wrong.
mv_base='provides|claude|p1|src|2.1.99|2026-01-01\nprovides|claude|p2|src|2.1.296|2026-01-01\nrequires|g1|p1\nrequires|g2|p2\n'
got="$(min_of "$mv_base")"
[ "$got" = 2.1.296 ] \
  && ok "the minimum is derived from the ledger: the highest required row, 2.1.296" \
  || bad "the minimum is derived from the ledger: the highest required row, 2.1.296" "got: ${got:-<empty>}"
got="$(min_of "${mv_base}provides|claude|p3|src|2.1.310|2026-01-01\n")"
[ "$got" = 2.1.296 ] \
  && ok "the minimum is derived from the ledger: a 2.1.310 row nothing requires leaves it at 2.1.296" \
  || bad "the minimum is derived from the ledger: a 2.1.310 row nothing requires leaves it at 2.1.296" "got: ${got:-<empty>}"
got="$(min_of 'provides|claude|p1|src|2.1.99|2026-01-01\nprovides|claude|p2|src| |2026-01-01\nrequires|g1|p1\nrequires|g2|p2\n')"
[ "$got" = 2.1.99 ] \
  && ok "the minimum is derived from the ledger: a required row with a blank version is ignored" \
  || bad "the minimum is derived from the ledger: a required row with a blank version is ignored" "got: ${got:-<empty>}"
# A seven-field row is malformed, and malformed is absent evidence: it sets no minimum.
got="$(min_of "${mv_base}provides|claude|p2|src|2.1.500|2026-01-01|extra\n")"
[ "$got" = 2.1.296 ] \
  && ok "the minimum is derived from the ledger: a seven-field row is ignored" \
  || bad "the minimum is derived from the ledger: a seven-field row is ignored" "got: ${got:-<empty>}"
got="$(min_of "${mv_base}provides|ghost|p2|src|2.1.400|2026-01-01\n")"
[ "$got" = 2.1.296 ] \
  && ok "the minimum is derived from the ledger: only claude rows count" \
  || bad "the minimum is derived from the ledger: only claude rows count" "got: ${got:-<empty>}"

# A capability's own version, for a check that needs one primitive and no gate: doctor reads the
# Claude Code version the compaction mode needs from it. The minimum stays where the gates put it,
# because no gate requires local_auto_compact_window.
got="$(harness_min_version)"
[ "$got" = 2.1.302 ] \
  && ok "harness_min_version still prints 2.1.302 with the local_auto_compact_window row" \
  || bad "harness_min_version still prints 2.1.302 with the local_auto_compact_window row" "got: ${got:-<empty>}"
got="$(harness_capability_version local_auto_compact_window)"
[ "$got" = 2.1.329 ] \
  && ok "harness_capability_version local_auto_compact_window prints 2.1.329" \
  || bad "harness_capability_version local_auto_compact_window prints 2.1.329" "got: ${got:-<empty>}"
got="$(harness_capability_version no_such_capability)"; rc=$?
[ "$rc" != 0 ] && [ -z "$got" ] \
  && ok "a capability with no provides row has no version" \
  || bad "a capability with no provides row has no version" "rc=$rc got: ${got:-<empty>}"
# Against a ledger of its own, as min_of: a row that is not evidence for Claude Code comes first,
# and a good row for the same capability after it, so the good row's version is the only right
# answer and also shows the ledger given was the one read.
cv_of() {   # cv_of <printf-escaped manifest>; echoes harness_capability_version cv against it
    local f
    f="$(mktemp)"
    printf '%b' "$1" > "$f"
    KEEL_CAPABILITIES="$f" harness_capability_version cv
    rm -f "$f"
}
cv_good='provides|claude|cv|src|2.1.200|2026-01-01\n'
for c in "provides|codex|cv|src|2.1.500|2026-01-01|a codex row" \
         "provides|claude|cv|src|2.1.500|2026-01-01|extra|a seven-field row" \
         "provides|claude|cv| |2.1.500|2026-01-01|a row with no source" \
         "provides|claude|cv|src| |2026-01-01|a row with no version" \
         "provides|claude|cv|src|2.1.500| |a row with no date"; do
    got="$(cv_of "${c%|*}\n$cv_good")"
    [ "$got" = 2.1.200 ] \
      && ok "a capability's version passes over ${c##*|}" \
      || bad "a capability's version passes over ${c##*|}" "got: '${got}'"
done

got="$(harness_gate_version review-guard)"
[ "$got" = 2.1.302 ] \
  && ok "a gate's version is its highest required primitive's: review-guard at 2.1.302" \
  || bad "a gate's version is its highest required primitive's: review-guard at 2.1.302" "got: ${got:-<empty>}"
got="$(harness_gate_version no-such-gate)"; rc=$?
[ "$rc" != 0 ] && [ -z "$got" ] \
  && ok "a gate with no requires row has no version" \
  || bad "a gate with no requires row has no version" "rc=$rc got: ${got:-<empty>}"

# ---- the generated hook manifest -------------------------------------------
#
# Three things have to agree about which gates Claude Code gets: this manifest, hooks/hooks.json
# and the support page. A hand-maintained copy is the one that goes stale, so the hook manifest is
# generated and a stale file is a failing build. Same bargain tests/generate-profile-keys.sh makes
# for docs/profile-keys.md.

GEN="$ROOT/tests/generate-harness-artifacts.sh"

if [ -x "$GEN" ]; then
    # R-01: the Claude Code manifest must come out of the generator byte for byte as committed.
    # This case is the specification for the emitters. A generator that produces valid JSON which
    # is not this file changes what Claude Code installs, which is the one thing this work may not
    # do, and a diff is the only check that sees it.
    if diff -q <("$GEN" claude) "$ROOT/hooks/hooks.json" >/dev/null 2>&1; then
        ok "generated claude manifest is byte-identical to hooks/hooks.json"
    else
        bad "generated claude manifest is byte-identical to hooks/hooks.json" \
          "$( "$GEN" claude | diff - "$ROOT/hooks/hooks.json" | head -5 | tr '\n' ' ' )"
    fi

    # The generator produces Claude Code artifacts only. Asked for codex it refuses with its usage
    # message, so the operator learns what it does accept rather than getting a second manifest.
    err="$("$GEN" codex 2>&1 >/dev/null)"; rc=$?
    [ "$rc" != 0 ] && printf '%s' "$err" | grep -q '^usage: ' \
      && ok "the generator refuses codex with its usage message" \
      || bad "the generator refuses codex with its usage message" "rc=$rc err=${err:-<empty>}"

    # A silent flip to async makes every gate advisory: the hook still runs, and nothing it
    # decides is applied.
    n_hooks="$(grep -c '"type": "command"' "$ROOT/hooks/hooks.json")"
    n_sync="$(grep -c '"async": false' "$ROOT/hooks/hooks.json")"
    [ "$n_hooks" = "$n_sync" ] \
      && ok "hooks.json pins async false on all $n_hooks entries" \
      || bad "hooks.json pins async false on all entries" "$n_hooks commands, $n_sync synchronous"

    # The generator reads the manifest, so a gate the manifest withholds must not reach the file.
    # Without this the emitters could ignore is_active entirely and every case above still passes,
    # because Claude Code holds every gate today.
    withheld="$(KEEL_CAPABILITIES="$ROOT/lib/harness/capabilities" "$GEN" claude | grep -c 'done-guard' || true)"
    [ "$withheld" -gt 0 ] || bad "the claude manifest carries done-guard" "absent"
    cut_cap="$(mktemp)"
    grep -v '^provides|claude|transcript_turn_tool_calls|' "$ROOT/lib/harness/capabilities" > "$cut_cap"
    n="$(KEEL_CAPABILITIES="$cut_cap" "$GEN" claude | grep -c 'done-guard' || true)"
    [ "$n" = 0 ] \
      && ok "a gate the manifest withholds is not registered" \
      || bad "a gate the manifest withholds is not registered" "done-guard still emitted $n time(s)"

    # context-watch tells a subagent by the PreToolUse agent fields, as review-guard does, so a
    # harness without them is not given it: it would hold every subagent to the stop.
    n="$(KEEL_CAPABILITIES="$ROOT/lib/harness/capabilities" "$GEN" claude | grep -c 'context-watch' || true)"
    [ "$n" -gt 0 ] || bad "the claude manifest carries context-watch" "absent"
    cw_cap="$(mktemp)"
    grep -v '^provides|claude|pretooluse_agent_id|' "$ROOT/lib/harness/capabilities" > "$cw_cap"
    n="$(KEEL_CAPABILITIES="$cw_cap" "$GEN" claude | grep -c 'context-watch' || true)"
    [ "$n" = 0 ] \
      && ok "context-watch is withheld without the PreToolUse agent fields" \
      || bad "context-watch is withheld without the PreToolUse agent fields" "still emitted $n time(s)"
    rm -f "$cw_cap"

    # ...and the file it produces then is still a well-formed document, not one with a dangling
    # comma or an empty event array. An emitter that drops a group has to drop its event too.
    KEEL_CAPABILITIES="$cut_cap" "$GEN" claude | python3 -c '
import json,sys
d=json.load(sys.stdin)
sys.exit(1) if any(not v for v in d["hooks"].values()) else sys.exit(0)' 2>/dev/null \
      && ok "dropping a gate leaves valid JSON with no empty event" \
      || bad "dropping a gate leaves valid JSON with no empty event" "malformed or an empty array"
    rm -f "$cut_cap"

    # The message, not only the exit code. set -e plus harness_active_gates already makes an unknown
    # harness exit non-zero on its own, so a check on the status alone passes with the explicit
    # guard deleted and the operator gets silence instead of a name they can act on.
    err="$("$GEN" nosuchharness 2>&1 >/dev/null)"; rc=$?
    [ "$rc" != 0 ] && printf '%s' "$err" | grep -q 'unknown harness: nosuchharness' \
      && ok "an unknown harness is refused, by name" \
      || bad "an unknown harness is refused, by name" "rc=$rc err=${err:-<empty>}"
else
    bad "tests/generate-harness-artifacts.sh is executable" "not found or not executable"
fi

# Whether or not the generator is there to refuse codex, nothing Codex-specific is left to install.
for f in hooks/hooks.codex.json .codex-plugin lib/harness/codex.sh; do
    [ -e "$ROOT/$f" ] && bad "no Codex artifact remains: $f" "present" \
      || ok "no Codex artifact remains: $f"
done

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
