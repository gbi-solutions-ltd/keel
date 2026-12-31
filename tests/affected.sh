#!/usr/bin/env bash
# Runs the tests a change since a commit affects: verify.test_affected in .keel/profile.json.
# Usage: tests/affected.sh [--list] <base>
#
# The changed paths are the ones that differ from <base>, committed or not, and the untracked files
# git does not ignore. tests/affected-map.txt names the test files for each, and tests/run-tests.sh
# runs them through KEEL_TEST_FILES. A path no map line matches runs the whole suite, because
# nobody has said what it affects. --list prints what would run and runs nothing.
#
# A map line this cannot read, a missing map and a <base> that is no commit exit 2 and run nothing:
# read as "nothing affected", each would pass a change no test had seen.
#
# KEEL_AFFECTED_MAP names another map file and KEEL_AFFECTED_RUNNER another runner, so
# tests/test-affected.sh can run this inside a throwaway repository.

# -f: a map's globs are matched against paths, never expanded against the files here.
set -ufo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)" || exit 1
MAP="${KEEL_AFFECTED_MAP:-$HERE/affected-map.txt}"
RUNNER="${KEEL_AFFECTED_RUNNER:-$HERE/run-tests.sh}"

die() { printf '%s\n' "$1" >&2; exit 2; }

list=0
if [ "${1:-}" = --list ]; then list=1; shift; fi
[ $# -eq 1 ] || die "usage: tests/affected.sh [--list] <base>"
base="$(git rev-parse --verify --quiet "$1^{commit}")" || die "affected: $1 is not a commit here"
top="$(git rev-parse --show-toplevel)" || die "affected: no working tree here"

[ -f "$MAP" ] && [ -r "$MAP" ] || die "affected: cannot read the map $MAP"
globs=(); tests=(); n=0
while read -r glob named || [ -n "$glob" ]; do
    n=$((n+1))
    case "$glob" in ''|'#'*) continue ;; esac
    [ -n "$named" ] || die "affected: $MAP line $n names no test file: $glob"
    for t in $named; do
        case "$t" in
            *[*?[]*) die "affected: $MAP line $n names test files by a glob: $t" ;;
            tests/*.sh) ;;
            *) die "affected: $MAP line $n has something that is not a test file: $t" ;;
        esac
    done
    globs+=("$glob"); tests+=("$named")
done < "$MAP"

# --no-renames, so a file moved away counts under the path it left too. Git quotes a path with
# unusual characters, which then matches no line and runs everything.
changed="$(git -C "$top" diff --name-only --no-renames "$base" --)" \
    || die "affected: git diff failed"
untracked="$(git -C "$top" ls-files --others --exclude-standard)" \
    || die "affected: git ls-files failed"

files=""; unmapped=""; paths=0
while IFS= read -r path; do
    [ -n "$path" ] || continue
    paths=$((paths+1)); hit=0; i=0
    while [ "$i" -lt "${#globs[@]}" ]; do
        # shellcheck disable=SC2254
        # The glob is meant to match as a pattern.
        case "$path" in
            ${globs[$i]})
                hit=1
                for t in ${tests[$i]}; do
                    case " $files " in *" $t "*) ;; *) files="${files:+$files }$t" ;; esac
                done ;;
        esac
        i=$((i+1))
    done
    [ "$hit" -eq 1 ] || { unmapped="$path"; break; }
done <<EOT
$changed
$untracked
EOT

if [ "$paths" -eq 0 ]; then echo "affected: nothing changed"; exit 0; fi
if [ -n "$unmapped" ]; then
    printf 'all: %s has no mapping\n' "$unmapped"
    [ "$list" -eq 0 ] || exit 0
    unset KEEL_TEST_FILES
    exec "$RUNNER"
fi
if [ "$list" -eq 1 ]; then printf '%s\n' "$files" | tr ' ' '\n'; exit 0; fi
export KEEL_TEST_FILES="$files"
exec "$RUNNER"
