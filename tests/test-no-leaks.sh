#!/usr/bin/env bash
# Tests for no-internal-leaks.sh.
#
# The plugin is generic and ships to every project. A client name, a partner name, a specific
# repository name, or a developer's absolute path in a skill is confusing at best: a reader assumes
# it means something to keel. At worst it discloses who we work with.
#
# EVERY IDENTIFIER IN THIS FILE IS INVENTED. Until 2026-08-17 the real client names were here,
# because the coverage assertion at the bottom feeds one sample file through the scanner and checks
# that every declared pattern fired, which needs the names. This file was therefore the second copy
# of the disclosure, alongside the deny list itself, and both had to be clean before the repository
# could be published.
#
# What is proven here is the mechanism: that an external list is loaded, that its patterns match,
# that an absent list degrades to the generic patterns rather than to silence, and that the mode is
# announced either way. The invented names deliberately mirror the shapes of the real ones, a company
# name, an acronym, a document identifier, a repository name, a domain noun, so the regex families
# stay exercised.
#
# What this gives up, stated because it is a real reduction: a pattern in the real internal list that
# has stopped matching anything is no longer caught by anything here. The format that would restore
# it is recorded in tests/no-internal-leaks.sh.
#
# Run from the repository root.

# The `condition && report_pass || report_fail` idiom is used throughout. It is safe here, and only
# here, because every reporting helper returns 0 explicitly: see the `return 0` on each below. That
# makes the invariant shellcheck cannot see a stated fact in the code rather than an assumption.
# shellcheck disable=SC2015
# shellcheck disable=SC2016
set -uo pipefail; . "$(dirname "${BASH_SOURCE[0]}")/grep-quiet.sh"

SCANNER="$(cd "$(dirname "$0")/.." && pwd)/tests/no-internal-leaks.sh"
pass=0
fail=0
ok()  { printf '  PASS  %s\n' "$1"; pass=$((pass+1)); return 0; }
bad() { printf '  FAIL  %s: %s\n' "$1" "$2"; fail=$((fail+1)); return 0; }

# The invented deny list every fixture gets. One entry per line, which is the real file's format.
#
# It is written OUTSIDE the fixture root on purpose, which is also where the real one lives. Writing
# it inside made the four expected-clean cases fail, because the scanner reads every file in the tree
# and the deny list contains the patterns by construction. The scanner is right to report it: a deny
# list committed inside a repository is a leak, and teaching the scanner to skip its own list would
# hide exactly that. So the test puts the file where production puts it.
DENY_DIR="$(mktemp -d)"; [ -d "$DENY_DIR" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
trap 'rm -rf "$DENY_DIR"' EXIT

write_deny() {
    cat > "$DENY_DIR/deny.txt" <<'DENY'
# Invented identifiers. See the header: the real ones live outside the tree.
AcmePay
acmepay
Northwind
northwind
northwindapi
\bZENITHCO\b
WIDGET-CREDIT
partnerintake
ledger-platform
bulk-card-processor
acmepay-agent-api-v2
clinic[Aa]ccount
clinicDao
cliniccode
clinicref
registerclinic
settleclinic
AUDIT-FINDINGS
\bWXYZ\b
\bwxyz\b
exampleapex
\bFIRSTCO
\bSECONDCO
DENY
}

fixture() {
    local root; root="$(mktemp -d)"; [ -d "$root" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
    mkdir -p "$root/skills/example" "$root/templates" "$root/docs" "$root/tests"
    printf '# Example\n\nA generic skill mentioning a partner bank and payments-api generically.\n' \
      > "$root/skills/example/SKILL.md"
    printf '# Doc\n\nInstall with gbi-solutions-ltd/keel.\n' > "$root/docs/install.md"
    write_deny "$root"
    printf '%s' "$root"
}

# run <name> <expected> <mutate>            with the invented list loaded
# run_no_list <name> <expected> <mutate>    with no list at all, so only the generic patterns run
run() {
    local name="$1" expected="$2" mutate="$3"
    local root; root="$(fixture)"
    "$mutate" "$root"
    ( cd "$root" && KEEL_DENY_FILE="$DENY_DIR/deny.txt" "$SCANNER" >/dev/null 2>&1 )
    local actual=$?
    [ "$actual" -eq "$expected" ] && ok "$name" \
      || bad "$name" "expected exit $expected, got $actual"
    rm -rf "$root"
}

run_no_list() {
    local name="$1" expected="$2" mutate="$3"
    local root; root="$(fixture)"
    "$mutate" "$root"
    ( cd "$root" && KEEL_DENY_FILE="$DENY_DIR/definitely-absent.txt" "$SCANNER" >/dev/null 2>&1 )
    local actual=$?
    [ "$actual" -eq "$expected" ] && ok "$name" \
      || bad "$name" "expected exit $expected, got $actual"
    rm -rf "$root"
}

noop() { :; }

run "a clean tree passes" 0 noop

# A name git quotes, or one grep would read as stdin or an option, is a file like any other.
m_quoted() {
    printf 'AcmePay\n' > "$1/docs/$2"; ( cd "$1" && git init -q . && git add -A ) >/dev/null 2>&1
}
for odd in "caf$(printf '\303\251').md" 'a"b.md' "tab$(printf '\t')x.md"; do
    m_odd() { m_quoted "$1" "$odd"; }
    run "a client name in a tracked file named $odd is rejected" 1 m_odd
done
m_dash() { printf 'AcmePay\n' > "$1/-"; ( cd "$1" && git init -q . && git add -A ) >/dev/null 2>&1; }
run "a client name in a file named - is rejected" 1 m_dash
m_newline() { m_quoted "$1" $'a\nb.md'; : > "$1/docs/"$'a\nb.md'; }
run "a name holding a newline is refused, not skipped" 1 m_newline

# Client and partner names, in any file, from the loaded list.
m_client()   { printf '\nWe integrate with AcmePay rails.\n' >> "$1/skills/example/SKILL.md"; }
run "a client name in a skill is rejected" 1 m_client
m_client_case() { printf '\nsee acmepay_client and ACMEPAY.\n' >> "$1/skills/example/SKILL.md"; }
run "a client name in another case is rejected" 1 m_client_case

m_partner()  { printf '\nExample: the Northwind integration signs its body.\n' >> "$1/skills/example/SKILL.md"; }
run "a partner name in a skill is rejected" 1 m_partner

m_in_ref()   { mkdir -p "$1/skills/example/references"; printf 'AcmePay does this.\n' > "$1/skills/example/references/r.md"; }
run "a client name in a reference is rejected" 1 m_in_ref

m_in_tmpl()  { printf 'docs/WIDGET-CREDIT-009-product-requirements.md\n' >> "$1/templates/t.md"; }
run "a project document identifier in a template is rejected" 1 m_in_tmpl

m_in_test()  { printf 'partnerintake\n' >> "$1/tests/t.sh"; }
run "a specific repository name in a test is rejected" 1 m_in_test

# A client's business domain identifies them as surely as their name. The real list gained this
# family after a sweep turned up a domain class name in a worked example.
m_domain()   { printf '\nExample: `clinicDao.java:40` writes the row.\n' >> "$1/skills/example/SKILL.md"; }
run "client domain vocabulary is rejected" 1 m_domain

m_doc_id()   { printf '\nRecorded in AUDIT-FINDINGS.md V-22.\n' >> "$1/skills/example/SKILL.md"; }
run "a client internal document identifier is rejected" 1 m_doc_id

# An APEX export names its parsing schema in the manifest and its host in every connect string, so
# both are one paste away from a worked example.
m_apex_schema() { printf '\nExample: parsing schema WXYZ owns the wallet tables.\n' >> "$1/skills/example/SKILL.md"; }
run "an APEX workspace schema is rejected" 1 m_apex_schema

m_apex_host()   { printf '\nConnect with user/pass@host.exampleapex.net:1521/ORCLPDB1\n' >> "$1/skills/example/SKILL.md"; }
run "an APEX hosting provider is rejected" 1 m_apex_host

m_cotenant()    { printf '\nOther workspaces on the instance: FIRSTCO, SECONDCO.\n' >> "$1/docs/install.md"; }
run "a co-tenant schema is rejected" 1 m_cotenant

# Generic patterns, which stay in the tree because they disclose nothing. These must fire whether or
# not a list is loaded, and the second case is the one that matters: an absent list must degrade the
# scan, not silence it.
# The home-path prefixes are built from pieces, so this file holds no literal developer path: the
# push scan of `keel scan --leaks` reads every changed file and has no skip list.
m_abs_path() { printf '\nSee %s/Projects/thing for an example.\n' "/Us""ers/someone" >> "$1/skills/example/SKILL.md"; }
run "an absolute home path is rejected" 1 m_abs_path
run_no_list "an absent list still catches a developer path" 1 m_abs_path

m_generic()  { printf '\nExample: `payments-api` integrates with a partner bank over a signed webhook.\n' >> "$1/skills/example/SKILL.md"; }
run "generic placeholder names are allowed" 0 m_generic
run_no_list "an absent list passes a clean tree" 0 m_generic

# With no list loaded, a name that is only on the list must pass. That is the honest consequence of
# moving the list out, and asserting it stops anyone assuming the scan is fully armed everywhere.
m_client_no_list() { printf '\nWe integrate with AcmePay rails.\n' >> "$1/skills/example/SKILL.md"; }
run_no_list "without a list, a listed name is not caught" 0 m_client_no_list

# Must NOT be rejected: our own org, which the install instructions need.
m_own_org()  { printf '\n/plugin marketplace add gbi-solutions-ltd/keel\n' >> "$1/docs/install.md"; }
run "our own org name is allowed" 0 m_own_org

# ---- the mode line ---------------------------------------------------------
#
# A scanner that silently drops to half its rules and still prints OK is worse than one that fails,
# and nothing else would tell the reader which mode it ran in. Both modes announce themselves.
mode_root="$(fixture)"
loaded_out="$( cd "$mode_root" && KEEL_DENY_FILE="$DENY_DIR/deny.txt" "$SCANNER" 2>&1 )"
absent_out="$( cd "$mode_root" && KEEL_DENY_FILE="$DENY_DIR/absent.txt" "$SCANNER" 2>&1 )"
rm -rf "$mode_root"

printf '%s' "$loaded_out" | grep -q 'internal deny list loaded' \
  && ok "a loaded list is announced" \
  || bad "mode line" "a loaded run did not say so: $(printf '%s' "$loaded_out" | head -1)"

printf '%s' "$absent_out" | grep -q 'generic patterns only' \
  && ok "an absent list is announced" \
  || bad "mode line" "an absent run did not say so: $(printf '%s' "$absent_out" | head -1)"

# ---- coverage of the loaded set --------------------------------------------
#
# Every pattern actually loaded must be exercised by a sample, so a hand written regex cannot stop
# matching without anyone noticing. The regexes are hand written, and a rename or an escaping change
# turns one into dead weight silently.
#
# This now covers the generic patterns plus the invented ones, which is the mechanism rather than the
# real client list. That difference is the reduction the header describes.
cov_root="$(fixture)"
printf '%s' '
AcmePay and acmepay both appear here, via acmepay-agent-api-v2.
Northwind and northwind, hosted at northwindapi.
ZENITHCO is a partner bank.
Recorded in docs/WIDGET-CREDIT-009-product-requirements.md and AUDIT-FINDINGS.md.
Repositories: partnerintake, ledger-platform, bulk-card-processor.
The clinicDao writes a clinicaccount row; also clinicAccount, cliniccode, clinicref.
Callers: registerclinic and settleclinic.
Parsing schema WXYZ, lowercase wxyz, hosted at exampleapex.net.
Co-tenants FIRSTCO and SECONDCO share the instance.
Paths like '"/Us""ers/someone"'/Projects and '"/ho""me/someone"'/src date instantly.
' > "$cov_root/docs/every-identifier.md"
fired="$( ( cd "$cov_root" && KEEL_DENY_FILE="$DENY_DIR/deny.txt" "$SCANNER" 2>&1 ) | sed -n "s/.*matching '\(.*\)' ->.*/\1/p" | sort -u )"
declared="$( KEEL_DENY_FILE="$DENY_DIR/deny.txt" "$SCANNER" --list-patterns | sort -u )"
missing="$(comm -23 <(printf '%s\n' "$declared") <(printf '%s\n' "$fired"))"
rm -rf "$cov_root"

if [ -z "$missing" ]; then
    ok "every loaded pattern is exercised by a sample ($(printf '%s\n' "$declared" | wc -l | tr -d ' ') patterns)"
else
    bad "deny pattern coverage" "never fired, so they may match nothing: $(printf '%s' "$missing" | tr '\n' ' ')"
fi

# ---- the organisation name in shipped content ------------------------------
#
# Decision 2 keeps GBi out of shipped content so publishing is a deletion rather than an audit.
# Nothing enforced it until 2026-08-17, by which point eight files had the name including four
# SKILL.md bodies the decision forbids outright.
m_gbi_in_skill() { printf '\nBoth were found in real GBi repositories.\n' >> "$1/skills/example/SKILL.md"; }
run "GBi in a SKILL.md is rejected" 1 m_gbi_in_skill

m_gbi_in_ref()   { mkdir -p "$1/skills/example/references"; printf 'GBi builds payments systems.\n' > "$1/skills/example/references/r.md"; }
run "GBi in an undeclared reference is rejected" 1 m_gbi_in_ref

# docs/ and README name GBi legitimately and are not part of the extraction.
m_gbi_in_docs()  { printf '\nGBi ships this to every repository.\n' >> "$1/docs/install.md"; }
run "GBi outside the shipped directories is allowed" 0 m_gbi_in_docs

# output-styles/ ships into every project exactly as skills/ and templates/ do, and it was missing
# from the first version of this rule. Found in review. The same directory was missed once before
# when the validator's content rules were written, which is why it gets its own case rather than
# trusting the scope line in the scanner.
m_gbi_in_style() { mkdir -p "$1/output-styles"; printf '# Style\n\nThe GBi house voice.\n' > "$1/output-styles/t.md"; }
run "GBi in a shipped output style is rejected" 1 m_gbi_in_style

# The same leak, repeated past a pipe buffer, used to scan clean.
#
# `if hit=$(grep -nE "$pat" "$f" | head -1)` skips its own branch when the file has more matches
# than a pipe holds: head exits after the first line, grep dies on SIGPIPE with 141, and
# `set -o pipefail` makes that the pipeline's status, so the `if` is false while `hit` holds a real
# finding. The scanner reported OK on a file full of leaks.
#
# Reproduces from about 5,000 matching lines on this machine; 20,000 keeps a margin on machines with
# a larger pipe buffer, and costs about a megabyte in a temp directory.
m_many_hits() {
    mkdir -p "$1/skills/example/references"
    awk -v p="/Us""ers/someone" 'BEGIN{for(i=0;i<20000;i++) print "See " p "/Projects/thing line " i}' \
      > "$1/skills/example/references/big.md"
}
run "a leak repeated past a pipe buffer is still rejected" 1 m_many_hits

# ---- the loader: lib/deny-list.sh --------------------------------------------------------------
#
# One loader reads the deny list for this scanner and for `keel scan --leaks`, so the two cannot
# disagree about which file, which patterns or which line a pattern came from. Each case sources it
# in a subshell, so nothing it sets reaches the cases above or below.
LOADER="$(cd "$(dirname "$0")/.." && pwd)/lib/deny-list.sh"

# The loader's own list, written outside any fixture tree like the one above.
write_loader_list() {
    printf '%s\n' '# invented identifiers for the leak guard'"'"'s tests' '' 'Quillbank' 'zephyr-ledger' \
      '\bQBK\b' > "$DENY_DIR/loader.txt"
}
write_loader_list

# probe <file>: what deny_load leaves behind, one line per name, and its status. The loader is
# sourced in a child shell of its own, so nothing it sets reaches the cases above or below.
probe() {
    KEEL_DENY_FILE="$1" bash -c '
        . "$0" 2>/dev/null || { printf "no loader\n"; exit 0; }
        deny_load
        printf "rc=%s\n" "$?"
        printf "n=%s\n" "${#DENY[@]}"
        printf "where=%s\n" "$(printf "%s|" "${DENY_WHERE[@]}")"
        printf "loaded=%s\n" "$DENY_LOADED"
        printf "file=%s\n" "$DENY_FILE"
        printf "pat=%s\n" "$(printf "%s|" "${DENY[@]}")"
    ' "$LOADER"
}

got="$(probe "$DENY_DIR/loader.txt")"
want="rc=0
n=5
where=generic pattern 1|generic pattern 2|deny list line 3|deny list line 4|deny list line 5|
loaded=3
file=$DENY_DIR/loader.txt
pat=/Users/[a-z]|/home/[a-z]|Quillbank|zephyr-ledger|\\bQBK\\b|"
if [ "$got" = "$want" ]; then
    ok "the loader reads five patterns and names each by its line in the file"
else
    bad "the loader reads five patterns" "got: $(printf '%s' "$got" | tr '\n' ' ')"
fi

got="$(probe "$DENY_DIR/definitely-absent.txt")"
case "$got" in
    "rc=0
n=2
where=generic pattern 1|generic pattern 2|
loaded=0
"*) ok "an absent list leaves the two generic patterns and a count of 0" ;;
    *) bad "an absent list leaves two patterns" "got: $(printf '%s' "$got" | tr '\n' ' ')" ;;
esac

# A last line with no newline is still a pattern: `read` returns non-zero on it.
printf 'Quillbank\nzephyr-ledger' > "$DENY_DIR/no-newline.txt"
got="$(probe "$DENY_DIR/no-newline.txt")"
case "$got" in
    *"where=generic pattern 1|generic pattern 2|deny list line 1|deny list line 2|"*"loaded=2"*)
        ok "a last line with no newline is still read" ;;
    *) bad "a last line with no newline is still read" "got: $(printf '%s' "$got" | tr '\n' ' ')" ;;
esac

# The default location, with KEEL_DENY_FILE unset: XDG_CONFIG_HOME, then HOME/.config.
got="$( env -u KEEL_DENY_FILE XDG_CONFIG_HOME="$DENY_DIR/xdg" bash -c \
          '. "$0" 2>/dev/null && deny_load && printf "%s" "$DENY_FILE"' "$LOADER" )"
[ "$got" = "$DENY_DIR/xdg/keel/internal-deny-list.txt" ] \
  && ok "the default file is under XDG_CONFIG_HOME when KEEL_DENY_FILE is unset" \
  || bad "the default file" "got: $got"

# Every name the loader sets starts with DENY or deny_, because it is sourced into scripts that
# have names of their own. The names a fresh shell holds are listed before and after.
stray="$( KEEL_DENY_FILE="$DENY_DIR/loader.txt" bash -c '
    names() { compgen -A variable; compgen -A function; }
    : | :   # bash creates PIPESTATUS at its first pipeline, and that is not a name of the loader
    names | sort -u > "$1/before"
    . "$0" 2>/dev/null || exit 0
    deny_load
    names | sort -u > "$1/after"
    comm -13 "$1/before" "$1/after"
' "$LOADER" "$DENY_DIR" )"
if [ -f "$LOADER" ] && [ -z "$(printf '%s\n' "$stray" | sed '/^DENY/d;/^deny_/d;/^names$/d;/^$/d')" ] \
   && [ -f "$DENY_DIR/after" ]; then
    ok "every name the loader sets starts with DENY or deny_"
else
    bad "the loader's names" "stray: $(printf '%s' "$stray" | tr '\n' ' ')"
fi

# The scanner loads through it and behaves as before: five patterns, the generic ones first.
got="$( cd "$(dirname "$SCANNER")/.." && KEEL_DENY_FILE="$DENY_DIR/loader.txt" "$SCANNER" --list-patterns )"
want='/Users/[a-z]
/home/[a-z]
Quillbank
zephyr-ledger
\bQBK\b'
[ "$got" = "$want" ] \
  && ok "tests/no-internal-leaks.sh --list-patterns prints the five patterns, generic first" \
  || bad "--list-patterns through the loader" "got: $(printf '%s' "$got" | tr '\n' ' ')"

# ---- the loader validates what it reads: DENY_INVALID -------------------------------------------
#
# The broken list: line 1 a comment, line 2 Quillbank, line 3 an unclosed parenthesis, line 4
# \bQBK\b, line 5 an unclosed bracket. grep exits 2 on lines 3 and 5, and every caller discards
# grep's errors, so before the loader tried each pattern they matched nothing and said nothing.
write_broken_list() {
    printf '%s\n' '# invented identifiers, two of them not valid' 'Quillbank' 'Quill(bank' \
      '\bQBK\b' 'zephyr[ledger' > "$DENY_DIR/broken.txt"
}
write_broken_list

# probe_inv <file>: what deny_load leaves in the five names, joined, under set -u as the scanners
# source it.
probe_inv() {
    KEEL_DENY_FILE="$1" bash -c '
        set -u
        . "$0" 2>/dev/null || { printf "no loader\n"; exit 0; }
        deny_load
        printf "rc=%s\n" "$?"
        IFS="|"
        printf "pat=%s|\n" "${DENY[*]}"
        printf "where=%s|\n" "${DENY_WHERE[*]}"
        printf "loaded=%s\n" "$DENY_LOADED"
        printf "invalid=%s|\n" "${DENY_INVALID[*]-}"
    ' "$LOADER" 2>&1
}

got="$(probe_inv "$DENY_DIR/broken.txt")"
want='rc=0
pat=/Users/[a-z]|/home/[a-z]|Quillbank|\bQBK\b|
where=generic pattern 1|generic pattern 2|deny list line 2|deny list line 4|
loaded=2
invalid=deny list line 3|deny list line 5|'
[ "$got" = "$want" ] \
  && ok "the loader leaves out a pattern that does not compile and lists its line in DENY_INVALID" \
  || bad "the loader over the broken list" "got: $(printf '%s' "$got" | tr '\n' ' ')"

# An empty DENY_INVALID is safe to count under set -u, for a list with nothing wrong and for no
# list.
for f in loader.txt definitely-absent.txt; do
    got="$( KEEL_DENY_FILE="$DENY_DIR/$f" bash -c \
              'set -u; . "$0" 2>/dev/null && deny_load && printf "%s" "${#DENY_INVALID[@]}"' "$LOADER" 2>&1 )"
    [ "$got" = "0" ] \
      && ok "DENY_INVALID is empty under set -u for $f" \
      || bad "DENY_INVALID under set -u for $f" "got: $got"
done

# Reset on every call: the broken list and then the five-pattern list, in one shell.
got="$( KEEL_DENY_FILE="$DENY_DIR/broken.txt" bash -c '
    set -u
    . "$0" 2>/dev/null || exit 0
    deny_load
    first="${#DENY_INVALID[@]}"
    KEEL_DENY_FILE="$1"
    deny_load
    printf "%s then %s" "$first" "${#DENY_INVALID[@]}"
' "$LOADER" "$DENY_DIR/loader.txt" 2>&1 )"
[ "$got" = "2 then 0" ] \
  && ok "deny_load resets DENY_INVALID on every call" \
  || bad "deny_load resets DENY_INVALID" "got: $got"

# Locale. A pattern compiles in one locale and not in another, keel scan greps under C and the
# scanner in the caller's locale, so the loader tries both. Each case runs the loader in a child
# shell with LC_ALL set. A locale that is not installed is skipped, and C always is.
printf '%s\n' 'caf[[=é=]]' '[ä-é]' > "$DENY_DIR/locale.txt"

# find_locale <name>: the name as `locale -a` prints it, matched case-insensitively with hyphens
# dropped, or nothing.
find_locale() {
    local want l
    want="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | tr -d '-')"
    while IFS= read -r l; do
        if [ "$(printf '%s' "$l" | tr '[:upper:]' '[:lower:]' | tr -d '-')" = "$want" ]; then
            printf '%s' "$l"
            return 0
        fi
    done < <(locale -a 2>/dev/null)
    return 0
}

# invalid_under <locale name>: DENY_INVALID of the locale list, joined, loaded under that locale.
invalid_under() {
    KEEL_DENY_FILE="$DENY_DIR/locale.txt" LC_ALL="$1" bash -c '
        . "$0" 2>/dev/null || { printf "no loader"; exit 0; }
        deny_load
        IFS="|"
        printf "%s|" "${DENY_INVALID[*]-}"
    ' "$LOADER" 2>&1
}

for want_loc in C en_US.UTF-8 C.utf8; do
    loc="$(find_locale "$want_loc")"
    if [ -z "$loc" ]; then
        printf '  SKIP  caf[[=é=]] under LC_ALL=%s: locale %s is not installed\n' "$want_loc" "$want_loc"
        printf '  SKIP  [ä-é] under LC_ALL=%s: locale %s is not installed\n' "$want_loc" "$want_loc"
        continue
    fi
    got="$(invalid_under "$loc")"
    case "$got" in
        "deny list line 1|"*|*"|deny list line 1|"*) ok "caf[[=é=]] is in DENY_INVALID under LC_ALL=$loc" ;;
        *) bad "caf[[=é=]] under LC_ALL=$loc" "got: $got" ;;
    esac
    # The expectation comes from grep: invalid exactly when it exits 2 under this locale or under C.
    LC_ALL="$loc" grep -E -q -- '[ä-é]' < /dev/null 2>/dev/null; r_here=$?
    LC_ALL=C grep -E -q -- '[ä-é]' < /dev/null 2>/dev/null; r_c=$?
    if [ "$r_here" -eq 2 ] || [ "$r_c" -eq 2 ]; then
        case "$got" in
            *"deny list line 2|"*) ok "[ä-é] is in DENY_INVALID under LC_ALL=$loc, as grep says" ;;
            *) bad "[ä-é] under LC_ALL=$loc" "grep exits $r_here here and $r_c under C, got: $got" ;;
        esac
    else
        case "$got" in
            *"deny list line 2|"*) bad "[ä-é] under LC_ALL=$loc" "grep compiles it, got: $got" ;;
            *) ok "[ä-é] is loaded under LC_ALL=$loc, as grep says" ;;
        esac
    fi
done

# The scanner refuses before it scans: the mode line, one FAIL per invalid pattern, exit 1, and
# nothing else, not even the finding for Quillbank that the fixture holds.
root="$(fixture)"
printf '\nWe integrate with Quillbank rails.\n' >> "$root/skills/example/SKILL.md"
got="$( cd "$root" && KEEL_DENY_FILE="$DENY_DIR/broken.txt" "$SCANNER" 2>&1 )"
rc=$?
want="mode  internal deny list loaded from $DENY_DIR/broken.txt (2 patterns)
FAIL  deny list line 3: not a valid pattern
FAIL  deny list line 5: not a valid pattern"
[ "$got" = "$want" ] \
  && ok "the scanner prints the mode line and one FAIL per invalid pattern, and nothing else" \
  || bad "the scanner over the broken list" "got: $(printf '%s' "$got" | tr '\n' '|')"
[ "$rc" -eq 1 ] && ok "... and exits 1" || bad "the scanner over the broken list exit" "got $rc"
case "$got" in
    *"project-specific identifier"*|*"Quill("*|*"zephyr["*)
        bad "the scanner prints no finding and no pattern" "got: $(printf '%s' "$got" | tr '\n' '|')" ;;
    *) ok "... prints no finding and no pattern" ;;
esac
rm -rf "$root"

# --list-patterns still prints what is loaded: the four valid patterns, generic first.
got="$( cd "$(dirname "$SCANNER")/.." && KEEL_DENY_FILE="$DENY_DIR/broken.txt" "$SCANNER" --list-patterns )"
rc=$?
want='/Users/[a-z]
/home/[a-z]
Quillbank
\bQBK\b'
[ "$got" = "$want" ] && [ "$rc" -eq 0 ] \
  && ok "--list-patterns over the broken list prints the four valid patterns, generic first, exit 0" \
  || bad "--list-patterns over the broken list" "rc=$rc got: $(printf '%s' "$got" | tr '\n' ' ')"

# A list the scan could not write whole reads as a tree with less in it. ulimit stands in for a full
# disk: no file may grow past <kb>, from none to more than the scan needs. One tree has a long list
# of files, the others few files and a long list of matches, for each of the rules that keeps one.
full_disk() {   # full_disk <name> <root> <what the finding says>
    local kb got rc clean="" said=0 found=0
    for kb in 0 1 2 4 6 8 16 64; do
        got="$( cd "$2" && trap '' XFSZ && ulimit -f "$kb" && KEEL_DENY_FILE="$DENY_DIR/deny.txt" "$SCANNER" 2>/dev/null )"; rc=$?
        [ "$rc" -ne 0 ] || clean="$clean ${kb}K"
        case "$got" in *"could not write"*) said=$((said+1)) ;; *"$3"*) found=$((found+1)) ;; esac
    done
    if [ -z "$clean" ] && [ "$said" -gt 0 ] && [ "$found" -gt 0 ] && [ $((said+found)) -eq 8 ]; then
        ok "a scan that cannot write $1 says so and fails, at every size of disk"
    else
        bad "a scan that cannot write $1" "called clean at:${clean:- none}; said so $said, found the leak $found, of 8"
    fi
    rm -rf "$2"
}
root="$(fixture)"
( cd "$root" && for i in $(seq 1 150); do echo text > "docs/a-name-long-enough-to-fill-the-list-of-files-$i.md"; done )
echo 'We integrate with AcmePay rails.' >> "$root/docs/install.md"
full_disk "its list of files" "$root" "matching 'AcmePay'"
root="$(fixture)"
for i in $(seq 1 200); do echo 'We integrate with AcmePay rails.'; done >> "$root/docs/install.md"
full_disk "a pattern's matches" "$root" "matching 'AcmePay'"
root="$(fixture)"
for i in $(seq 1 200); do echo 'Written by the GBi platform team.'; done >> "$root/skills/example/SKILL.md"
full_disk "the lines naming the organisation" "$root" "names GBi"
root="$(fixture)"
for i in $(seq 1 200); do echo '  "registry": "registry.example.com/gbi/payments-api",'; done > "$root/templates/keel-profile.example.json"
full_disk "a template's example values" "$root" "example value names the organisation"

# The lists themselves, one at a time: mktemp here gives the nth call a file in a folder that is not
# there, so every write to it fails.
shim="$(mktemp -d)"; [ -d "$shim" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
real_mktemp="$(command -v mktemp)"
cat > "$shim/mktemp" <<EOF
#!/bin/sh
n=\$(( \$(cat "$shim/calls") + 1 )); echo "\$n" > "$shim/calls"
if [ "\$n" -eq "\$LOST" ]; then echo "$shim/none/file"; else exec "$real_mktemp" "\$@"; fi
EOF
chmod +x "$shim/mktemp"
root="$(fixture)"
# git lists in order, so the last file is one no rule but the deny list reads
echo text > "$root/zz.md"; ( cd "$root" && git init -q . && git add -A ) >/dev/null 2>&1
for lost in 1 2 3; do
    echo 0 > "$shim/calls"
    got="$( cd "$root" && LOST="$lost" PATH="$shim:$PATH" KEEL_DENY_FILE="$DENY_DIR/deny.txt" "$SCANNER" 2>/dev/null )"; rc=$?
    if [ "$rc" -ne 0 ] && case "$got" in *"could not write"*) true ;; *) false ;; esac; then
        ok "a scan that cannot write its temporary file $lost says so and fails"
    else
        bad "a scan that cannot write its temporary file $lost" "rc=$rc: $(printf '%s' "$got" | tail -1)"
    fi
done
rm -rf "$root" "$shim"

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
