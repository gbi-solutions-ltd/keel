#!/usr/bin/env bash
# Refuse to ship project-specific identifiers in a generic plugin.
#
# keel installs into every project. A client name, a partner name, a specific repository name,
# or a developer's absolute path inside a skill is confusing before it is anything else: a reader
# assumes the name means something to keel. It also discloses who we work with, in a repository
# that may not stay private.
#
# Examples in skills should use obviously generic names, so nobody mistakes them for real systems:
# `payments-api`, "a partner bank", `PROD-042-requirements.md`.
#
# Usage: tests/no-internal-leaks.sh   (from the repository root)
# Exits 0 when clean, 1 on any match, and 1 before scanning when a deny list pattern is not a
# valid regular expression.
#
# NOTE, BEFORE THIS REPOSITORY IS EVER MADE PUBLIC: the deny list below is itself the disclosure.
# It is the one file that enumerates who we work with, and it necessarily contains the names in
# order to search for them. Fine while the repository is private. Before publishing, move DENY into
# a file outside the public tree and have this script read it, falling back to the generic patterns
# (paths, document identifiers) when it is absent. Recorded against decision 2 in
# docs/07-open-decisions.md.

# The `condition && report_pass || report_fail` idiom is used throughout. It is safe here, and only
# here, because every reporting helper returns 0 explicitly: see the `return 0` on each below. That
# makes the invariant shellcheck cannot see a stated fact in the code rather than an assumption.
# shellcheck disable=SC2015
set -uo pipefail; . "$(dirname "${BASH_SOURCE[0]}")/../lib/deny-list.sh"

errors=0
report() { printf 'FAIL  %s\n' "$1"; errors=$((errors+1)); return 0; }

# The generic patterns and the deny list file, and why the list lives outside this tree, are in
# lib/deny-list.sh, which loads them for this script and for `keel scan --leaks`.
deny_load
deny_mode="generic patterns only, no internal deny list at $DENY_FILE"
if [ -f "$DENY_FILE" ]; then
    deny_mode="internal deny list loaded from $DENY_FILE ($DENY_LOADED patterns)"
fi

# Decision 2 in docs/07-open-decisions.md keeps GBi-specific content inside named reference files,
# so a public release is deleting five files rather than auditing twenty. Nothing enforced it, and
# by 2026-08-17 the name had spread to eight more files, four of them SKILL.md bodies the decision
# says must never carry it inline. A decision with no check is a decision that has already drifted.
#
# Scoped to skills/, templates/ and output-styles/, which are what ships into a consuming project.
# README, docs/, CHANGELOG and the tests name GBi correctly and are not part of the extraction.
#
# `.claude-plugin/` is shipped and is deliberately NOT in scope, which is a judgement rather than an
# oversight: `owner.name` and `author.name` in those manifests are the marketplace owner, so the
# organisation is legitimately named there and a blanket rule would reject correct output. Their
# descriptions were checked by hand on 2026-08-17, when one still advertised "GBi internal AI
# engineering tooling" on a repository about to become public.
#
# output-styles/ was missing from that list when this rule was first written, which is the second
# time that directory has acquired a quietly different standard: tests/test-validate-skills.sh
# already carries a note about the first. The three ship together and validate-skills.sh has always
# treated them as one set, so this one does too.
#
# Deliberately not a DENY entry: DENY drives the coverage assertion in tests/test-no-leaks.sh, which
# fires every pattern from one sample under docs/, and this rule ignores docs/ by design.
#
# The pattern is `\bGBi`, the branded form in prose, and not `gbi-solutions`. The latter is correct
# inside templates/profile.schema.json and templates/keel-profile.example.json, which carry the
# canonical schema URL. That coupling is recorded in docs/runbooks/going-public.md instead.
#
# **Closed 2026-08-17 by removing what it was managing.** The allowlist held five reference files, on
# the theory that publishing would then be a deletion rather than an audit of twenty. Publishing
# turned out to need neither: all five are generic once the organisation's name comes out of their
# prose. So there is no allowlist and the rule is simply that shipped content names no organisation,
# which is stronger than decision 2 asked for and simpler to keep.

# `--list-patterns` prints the deny list, one entry per line, and exits.
#
# It exists so tests/test-no-leaks.sh can assert that every pattern is still exercised by a sample,
# rather than parsing this file. A pattern nobody tests is a pattern that can stop matching without
# anyone noticing: the regexes here are hand written, and a rename or an escaping change turns one
# into dead weight silently. The test fails if any entry is never triggered.
if [ "${1:-}" = "--list-patterns" ]; then
    printf '%s\n' "${DENY[@]}"
    exit 0
fi

# Which mode this run is in, before any finding. A scanner that silently degrades to half its rules
# and still prints OK is worse than one that fails, and nothing else would tell the reader. Printed
# after --list-patterns so that stays machine readable.
printf 'mode  %s\n' "$deny_mode"

# A pattern grep cannot compile matches nothing and says nothing, so the scan below would call a
# tree clean while that name went unchecked. Refuse instead, naming the deny list line, never the
# pattern.
if [ "${#DENY_INVALID[@]}" -gt 0 ]; then
    for invalid_where in "${DENY_INVALID[@]}"; do
        printf 'FAIL  %s: not a valid pattern\n' "$invalid_where"
    done
    exit 1
fi

# Files this scanner should not read: itself and its tests, which must contain the patterns in
# order to test for them.
skip_file() {
    case "$1" in
        tests/no-internal-leaks.sh|tests/test-no-leaks.sh) return 0 ;;
        *) return 1 ;;
    esac
}

# Everything tracked, or everything present when not in a repo (so it works on a fixture).
# NUL-separated, never one name per line: without -z git quotes a name holding a byte outside
# printable ASCII, a tab, a double quote or a backslash, the quoted form matches no file on disk,
# and every such file went unscanned.
list_files() {
    if git rev-parse --git-dir >/dev/null 2>&1; then
        git ls-files -z
    else
        find . -type f -not -path './.git/*' -print0
    fi
}

# One grep per pattern over the whole candidate list, not one grep per pattern per file. The
# original did the latter: files times 27 DENY patterns, about 6,400 grep processes and 37 seconds
# on this repository. The candidate list (skip_file and the binary filter below, both unchanged) is
# built once here instead of being recomputed for every pattern.
CANDIDATES="$(mktemp)"; GBI_CANDIDATES="$(mktemp)"; WALK_LIST="$(mktemp)"
trap 'rm -f "$CANDIDATES" "$GBI_CANDIDATES" "$WALK_LIST"' EXIT

# A list cut short by a full disk reads as a tree with less in it, so a write that fails stops the
# scan. bash keeps a here-string in a temporary file too, and fails the loop that reads it, without
# running it, when it cannot write that file. Every loop below ends with status 0 otherwise.
unwritten() { report "the scan could not write its temporary files (is the disk full?), so it cannot say this tree is clean"; exit 1; }

# The closing NUL is written last: a write that fails on a full disk shows in its status.
{ list_files; printf '\0'; } > "$WALK_LIST" || unwritten
while IFS= read -r -d '' f; do
    [ -n "$f" ] || continue
    f="${f#./}"
    # The lists below hold one path per line. A name that cannot go in them is refused, not skipped.
    case "$f" in
        *$'\n'*) report "$(printf '%q' "$f") has a newline in its name, which this scan cannot read. Rename it"; continue ;;
    esac
    skip_file "$f" && continue
    [ -f "$f" ] || continue
    # Skip binaries. ./ so that a file named - is a file and not grep's stdin.
    LC_ALL=C grep -qI . "./$f" 2>/dev/null || continue
    printf '%s\n' "$f" >> "$CANDIDATES" || unwritten
    case "$f" in
        skills/*|templates/*|output-styles/*) printf '%s\n' "$f" >> "$GBI_CANDIDATES" || unwritten ;;
    esac
done < "$WALK_LIST"

# Not `grep ... | head -1`. head exits after one line, grep dies on SIGPIPE with 141, and
# `set -o pipefail` makes that the pipeline's status, so a branch guarded that way would be skipped
# while a real finding exists: a file with more matches than a pipe buffer scanned clean. Reproduces
# from about 5,000 matching lines. Nothing below pipes a grep into anything that can exit early:
# each pattern's full output is captured before its loop starts, and the loop keeps only the
# first match per file per pattern in-shell, by skipping repeats of the filename it just reported.
if [ -s "$CANDIDATES" ]; then
    pi=0
    for pat in "${DENY[@]}"; do
        prev_f=""
        # A name is a name in any case. The two generic patterns are paths, whose case is part of them.
        gflags=-nHE; case "${DENY_WHERE[$pi]}" in deny*) gflags=-inHE ;; esac
        pi=$((pi+1))
        while IFS= read -r hit; do
            [ -n "$hit" ] || continue
            hit="${hit#./}"; f="${hit%%:*}"; rest="${hit#*:}"
            [ "$f" = "$prev_f" ] && continue
            prev_f="$f"
            line="${rest%%:*}"; text="${rest#*:}"
            report "$f: project-specific identifier matching '$pat' -> $line: $(printf '%s' "$text" | cut -c1-70)"
        done <<< "$(sed 's|^|./|' "$CANDIDATES" | tr '\n' '\0' | xargs -0 grep "$gflags" -- "$pat" 2>/dev/null)" || unwritten
    done
fi

# The GBi check, scoped to skills/, templates/ and output-styles/: see the header comment above for
# why. Pulled out of the per-file loop for the same reason as the DENY patterns above: one grep over
# the subset rather than one grep per file in it. Same first-match-per-file, same no-head-under-
# pipefail reasoning.
if [ -s "$GBI_CANDIDATES" ]; then
    prev_f=""
    while IFS= read -r hit; do
        [ -n "$hit" ] || continue
        hit="${hit#./}"; f="${hit%%:*}"; rest="${hit#*:}"
        [ "$f" = "$prev_f" ] && continue
        prev_f="$f"
        line="${rest%%:*}"; text="${rest#*:}"
        report "$f: names GBi. Shipped content carries no organisation name: decision 2 required it extractable, and 2026-08-17 removed the last of it -> $line: $(printf '%s' "$text" | cut -c1-70)"
    done <<< "$(sed 's|^|./|' "$GBI_CANDIDATES" | tr '\n' '\0' | xargs -0 grep -nHE -- '\bGBi' 2>/dev/null)" || unwritten
fi

# Example values in the shipped templates, which the two rules above cannot reach.
#
# WHY NEITHER EXISTING RULE CATCHES THIS CLASS. `templates/keel-profile.example.json` carried
# `europe-west1-docker.pkg.dev/gbi/payouts` as its registry: the organisation's name in a path
# segment, plus a project that does not exist. The DENY patterns are about clients and developer
# paths, and this is neither. The `\bGBi` rule is case-sensitive on purpose, for the reason at the
# top of this file, and lower-case `gbi` here is not a typo of the branded form: it is what a real
# Google Artifact Registry path looks like. Making that rule case-insensitive would be worse than
# the leak, because two lines above the offending value the same file carries
# `https://raw.githubusercontent.com/gbi-solutions-ltd/keel/...`, which is the real public
# repository and correct. A rule that fails on correct content is the too-strict failure
# CONTRIBUTING.md calls unrecoverable.
#
# So the rule is narrow by construction: in the shipped JSON templates, `gbi` in any case may
# appear only on a line declaring the schema. Everything else in those files is an example value,
# and CONTRIBUTING.md says examples use obviously generic names. Two files, one exemption, no
# judgement about what a path means.
for f in templates/keel-profile.example.json templates/profile.schema.json; do
    [ -f "$f" ] || continue
    while IFS= read -r hit; do
        [ -n "$hit" ] || continue
        line="${hit%%:*}"; text="${hit#*:}"
        # shellcheck disable=SC2016
        # `$schema` and `$id` are JSON keys being matched literally, not shell expansions. Single
        # quotes are what makes them literal, which is exactly what SC2016 is written to warn about
        # and exactly what is wanted here.
        case "$text" in *'"$schema"'*|*'"$id"'*) continue ;; esac
        report "$f: example value names the organisation -> $line: $(printf '%s' "$text" | cut -c1-70). Use a generic name: payments-api, example-project"
    done <<< "$(LC_ALL=C grep -niE 'gbi' "$f" 2>/dev/null)" || unwritten
done

if [ "$errors" -eq 0 ]; then
    printf 'OK    no project-specific identifiers\n'
    exit 0
fi
printf '\n%s leak(s). Replace with a generic name: payments-api, "a partner bank", PROD-042-requirements.md\n' "$errors"
exit 1
