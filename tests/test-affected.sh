#!/usr/bin/env bash
# tests/affected.sh, which runs the test files a change since a commit affects, and the map it
# reads, tests/affected-map.txt.
#
# The script's cases run it inside a throwaway git repository, with a map of their own through
# KEEL_AFFECTED_MAP and a recording runner through KEEL_AFFECTED_RUNNER, so the real suite never
# runs inside itself. The map's cases read this repository's own map.
set -uo pipefail; . "$(dirname "${BASH_SOURCE[0]}")/grep-quiet.sh"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
AFFECTED="$ROOT/tests/affected.sh"
MAP="$ROOT/tests/affected-map.txt"
pass=0; fail=0
ok()  { printf '  PASS  %s\n' "$1"; pass=$((pass+1)); return 0; }
bad() { printf '  FAIL  %s: %s\n' "$1" "$2"; fail=$((fail+1)); return 0; }
expect() {
  if [ "$2" = "$3" ]; then ok "$1"; else bad "$1" "got: $2 / want: $3"; fi
  return 0
}

TMP="$(mktemp -d)"; [ -d "$TMP" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
trap 'rm -rf "$TMP"' EXIT

# The throwaway repository. Each case starts from its one commit, through fresh.
R="$TMP/repo"
# It holds one test file, so a glob for test files in a map line has something to expand to, and
# its diff.relative is on, which cuts a diff run from a subdirectory down to that directory.
mkdir -p "$R/skills/ship" "$R/docs" "$R/cli" "$R/tests"
for f in skills/ship/SKILL.md docs/a.md cli/tool tests/test-one.sh other.txt; do printf 'one\n' > "$R/$f"; done
printf 'ignored.txt\n' > "$R/.gitignore"
{ git -C "$R" init -q && git -C "$R" config user.name Test \
  && git -C "$R" config user.email test@example.com && git -C "$R" config diff.relative true \
  && git -C "$R" add . && git -C "$R" commit -q -m base; } \
  || { echo "$0: the throwaway repository was not made" >&2; exit 1; }
BASE="$(git -C "$R" rev-parse HEAD)"
fresh() { git -C "$R" reset -q --hard "$BASE" && git -C "$R" clean -fdq; }

M="$TMP/map.txt"
cat > "$M" <<'MAP'
# a comment

skills/ship/* tests/test-plan.sh tests/validate-skills.sh
skills/* tests/test-plan.sh tests/test-skills.sh
docs/* tests/test-docs.sh tests/test-plan.sh
MAP
sed '/^skills\/\* /d' "$M" > "$TMP/one-skills-line.txt"

# The runner records what it was given and exits with the code in $TMP/code.
cat > "$TMP/runner" <<RUNNER
#!/usr/bin/env bash
printf '%s\n' "\${KEEL_TEST_FILES-unset}" > '$TMP/ran'
exit "\$(cat '$TMP/code')"
RUNNER
chmod +x "$TMP/runner"
printf '0\n' > "$TMP/code"
KEEL_AFFECTED_RUNNER="$TMP/runner"; export KEEL_AFFECTED_RUNNER

# affected <arg>...: the script inside the throwaway repository. Sets out, err and rc; $TMP/ran is
# there only when the runner ran.
affected() {
  rm -f "$TMP/ran"
  ( cd "$R" && KEEL_AFFECTED_MAP="$M" "$AFFECTED" "$@" ) \
    > "$TMP/out" 2> "$TMP/err"
  rc=$?
  out="$(cat "$TMP/out")"; err="$(cat "$TMP/err")"
}
ran() { if [ -e "$TMP/ran" ]; then cat "$TMP/ran"; else echo "no run"; fi; }
lines() { printf '%s\n' "$@"; }

# 1. A mapped path lists only its files.
fresh; echo two > "$R/skills/ship/SKILL.md"
keep="$M"; M="$TMP/one-skills-line.txt"
affected --list "$BASE"
expect "a mapped path lists its files, one a line, and nothing else" "$rc|$out|$err" \
  "0|$(lines tests/test-plan.sh tests/validate-skills.sh)|"
expect "--list runs nothing" "$(ran)" "no run"
M="$keep"
affected --list "$BASE"
expect "a path two lines match gets the files of both" "$out" \
  "$(lines tests/test-plan.sh tests/validate-skills.sh tests/test-skills.sh)"

# A change counts whether it is committed, staged or neither, and one path of each is a union.
fresh; echo two > "$R/skills/ship/SKILL.md"; git -C "$R" commit -q -am change
echo two > "$R/docs/a.md"
affected --list "$BASE"
expect "several paths give the union, each file once" "$out" \
  "$(lines tests/test-docs.sh tests/test-plan.sh tests/validate-skills.sh tests/test-skills.sh)"

# 3. An unmapped path runs everything, whatever else changed.
echo two > "$R/other.txt"
affected --list "$BASE"
expect "an unmapped path makes --list say all, naming the path, and run nothing" "$rc|$out|$(ran)" \
  "0|all: other.txt has no mapping|no run"

# A rename changes the path it left as well as the one it arrived at.
fresh; git -C "$R" mv other.txt docs/other.md
affected --list "$BASE"
expect "a path renamed away counts as changed" "$out" "all: other.txt has no mapping"

# 4. No change runs nothing.
fresh
affected --list "$BASE"
expect "no change: --list says nothing changed and exits 0" "$rc|$out" "0|affected: nothing changed"
affected "$BASE"
expect "no change: nothing runs, and it exits 0" "$rc|$out|$(ran)" \
  "0|affected: nothing changed|no run"

# 5. Without --list it runs them, and its exit code is the run's.
echo two > "$R/docs/a.md"; printf '7\n' > "$TMP/code"
affected "$BASE"
expect "the runner gets the list in KEEL_TEST_FILES, and its exit code is the script's" \
  "$rc|$(ran)" "7|tests/test-docs.sh tests/test-plan.sh"
echo two > "$R/cli/tool"; printf '3\n' > "$TMP/code"
KEEL_TEST_FILES=tests/left-over.sh; export KEEL_TEST_FILES
affected "$BASE"
unset KEEL_TEST_FILES
expect "an unmapped path runs the suite with KEEL_TEST_FILES unset, and says why" \
  "$rc|$out|$(ran)" "3|all: cli/tool has no mapping|unset"
printf '0\n' > "$TMP/code"

# 12. An untracked file counts as changed, an ignored one does not.
fresh; echo new > "$R/skills/ship/x.md"; echo new > "$R/ignored.txt"
affected --list "$BASE"
expect "an untracked file counts as changed, and an ignored one does not" "$out" \
  "$(lines tests/test-plan.sh tests/validate-skills.sh tests/test-skills.sh)"

# From a subdirectory the paths are still the repository's: here a tracked one outside it.
fresh; echo two > "$R/skills/ship/SKILL.md"; rm -f "$TMP/ran"
out="$( cd "$R/docs" && KEEL_AFFECTED_MAP="$M" "$AFFECTED" --list "$BASE" 2>&1 )"
expect "run from a subdirectory, it finds a tracked change outside it" "$out" \
  "$(lines tests/test-plan.sh tests/validate-skills.sh tests/test-skills.sh)"
fresh; echo new > "$R/skills/ship/x.md"
out="$( cd "$R/docs" && KEEL_AFFECTED_MAP="$M" "$AFFECTED" --list "$BASE" 2>&1 )"
expect "run from a subdirectory, it finds an untracked file outside it" "$out" \
  "$(lines tests/test-plan.sh tests/validate-skills.sh tests/test-skills.sh)"

# What it cannot read it refuses: exit 2, a message on stderr, and no run.
# refused <case> <text in the message>
refused() {
  if [ "$rc" = 2 ] && [ -z "$out" ] && [ "$(ran)" = "no run" ] \
     && printf '%s\n' "$err" | grep -qF -- "$2"; then ok "$1"
  else bad "$1" "rc=$rc out=$out err=$err ran=$(ran)"; fi
}
USAGE='usage: tests/affected.sh [--list] <base>'
affected; refused "no argument is a usage line and exit 2" "$USAGE"
affected --list; refused "--list with no base is a usage line and exit 2" "$USAGE"
affected "$BASE" extra; refused "a second argument is a usage line and exit 2" "$USAGE"
affected nosuch; refused "a base that is no commit is refused" "nosuch is not a commit"
affected '{base}'; refused "an unfilled {base} is refused" "{base} is not a commit"
affected "$(git -C "$R" rev-parse "$BASE^{tree}")"
refused "a base that names a tree is refused" "is not a commit"

# bad_map <case> <message> <line>: the map with <line> as its fourth line, which matches no change.
bad_map() {
  { head -3 "$M"; printf '%s\n' "$3"; sed -n '4,$p' "$M"; } > "$TMP/bad-map.txt"
  keep="$M"; M="$TMP/bad-map.txt"
  affected "$BASE"
  M="$keep"
  refused "$1" "$2"
}
bad_map "a map line with no test file is refused" "line 4" "lib/*"
bad_map "a map line naming something else than a test file is refused" "line 4" \
  "lib/my file tests/test-lib.sh"
bad_map "a map line with a comment after it is refused" "line 4" "lib/* tests/test-lib.sh # why"
bad_map "a map line naming test files by a glob is refused" "line 4" "lib/* tests/test-*.sh"
keep="$M"; M="$TMP/no-map.txt"
affected "$BASE"; refused "a missing map is refused" "cannot read the map"
M="$TMP/tail-map.txt"
printf 'skills/* tests/test-skills.sh\nlib/*' > "$M"
affected "$BASE"; refused "a last line with no newline is read, and refused" "line 2"
M="$keep"
( cd "$TMP" && KEEL_AFFECTED_MAP="$M" "$AFFECTED" --list HEAD ) > "$TMP/out" 2> "$TMP/err"
rc=$?; out="$(cat "$TMP/out")"; err="$(cat "$TMP/err")"; rm -f "$TMP/ran"
refused "outside a git repository it is refused" "not a commit"

# 6. Every test file is mapped, and every mapped test file exists.
# map_gaps <map> <root>: one line for each tests/test-*.sh under <root> no line names, and for each
# test file a line names that is not there.
map_gaps() {
  local f named
  named="$(sed -e '/^#/d' -e '/^ *$/d' -e 's/^[^ ]* *//' "$1" | tr -s ' ' '\n' | sort -u)"
  for f in "$2"/tests/test-*.sh; do
    f="tests/${f##*/}"
    printf '%s\n' "$named" | grep -qxF -- "$f" || printf 'unmapped: %s\n' "$f"
  done
  for f in $named; do [ -f "$2/$f" ] || printf 'missing: %s\n' "$f"; done
}
expect "every test file is in a map line, and every mapped test file exists" \
  "$(map_gaps "$MAP" "$ROOT")" ""
mkdir -p "$TMP/gaps/tests"
: > "$TMP/gaps/tests/test-one.sh"; : > "$TMP/gaps/tests/test-two.sh"
printf 'a/* tests/test-one.sh tests/test-gone.sh\n' > "$TMP/gaps/map"
expect "the check names an unmapped test file and a mapped one that does not exist" \
  "$(map_gaps "$TMP/gaps/map" "$TMP/gaps")" \
  "$(lines 'unmapped: tests/test-two.sh' 'missing: tests/test-gone.sh')"

# 7. The map covers this repository. for_path <path>: what the script lists for a change to that
# path alone, by this repository's map, on one line with a space each side.
P="$TMP/paths"; mkdir "$P"
{ git -C "$P" init -q && git -C "$P" config user.name Test \
  && git -C "$P" config user.email test@example.com \
  && git -C "$P" commit -q --allow-empty -m base; } \
  || { echo "$0: the empty repository was not made" >&2; exit 1; }
for_path() {
  git -C "$P" clean -fdq
  mkdir -p "$P/$(dirname "$1")"; : > "$P/$1"
  printf ' %s ' "$( cd "$P" && KEEL_AFFECTED_MAP="$MAP" "$AFFECTED" --list HEAD 2>&1 | tr '\n' ' ' )"
}
# maps <path> <test file>...: the map gives the path at least these.
maps() {
  local p="$1" got t miss=""
  shift
  got="$(for_path "$p")"
  for t in "$@"; do
    case "$got" in *" $t "*) ;; *) miss="$miss $t" ;; esac
  done
  if [ -z "$miss" ]; then ok "the map: $p"; else bad "the map: $p" "lacks$miss, got:$got"; fi
}
maps cli/keel tests/test-keel.sh tests/test-keel-2.sh tests/test-keel-3.sh tests/test-keel-4.sh \
  tests/test-keel-5.sh tests/test-plan.sh
maps skills/example/SKILL.md tests/test-plan.sh tests/test-validate-skills.sh \
  tests/test-eval-harness.sh
maps docs/ideas/example.md tests/test-doc-claims.sh tests/test-validate-citations.sh tests/test-plan.sh
maps docs/prd/example.md tests/test-plan.sh
maps tests/evals/scenarios/example.md tests/test-plan.sh
maps hooks/cli-path tests/test-claude-ai-install.sh
for h in context-watch done-guard pr-guard review-guard sensitive-guard session-start; do
  maps "hooks/$h" "tests/test-$h.sh"
done
for f in *.md LICENSE NOTICE; do
  maps "$f" tests/test-doc-claims.sh tests/test-validate-citations.sh
done
maps CHANGELOG.md tests/test-plan.sh
for f in tests/test-*.sh; do maps "$f" "$f"; done
maps tests/withheld.sh tests/test-withheld.sh tests/test-validate-citations.sh \
  tests/test-validate-skills.sh
maps tests/supply-chain-scan.sh tests/test-supply-chain.sh tests/test-leak-guard.sh

# 8. The validators a full run reads the whole tree with run for every tracked path the map holds,
# and so do the two whole-tree tests: tests/test-claude-ai-install.sh, which checks every tracked
# name, and tests/test-harness-claims.sh, which reads every tracked file.
# Read by the globs themselves, since the script once for each of over a thousand paths is slow.
validators="$(sed -n 's/^add "tests\/.* (against this repo)" *"\(.*\)"$/\1/p' tests/run-tests.sh)"
globs=(); files=()
while read -r g rest || [ -n "$g" ]; do
  case "$g" in ''|'#'*) continue ;; esac
  globs+=("$g"); files+=("$rest")
done < "$MAP"
git ls-files > "$TMP/tracked"
short=""; mapped=0
while IFS= read -r p; do
  got=""; i=0
  while [ "$i" -lt "${#globs[@]}" ]; do
    # shellcheck disable=SC2254
    # The glob is meant to match as a pattern.
    case "$p" in ${globs[$i]}) got="$got ${files[$i]}" ;; esac
    i=$((i+1))
  done
  [ -n "$got" ] || continue
  mapped=$((mapped+1))
  for v in $validators tests/test-claude-ai-install.sh tests/test-harness-claims.sh; do
    case "$got " in *" $v "*) ;; *) short="$short $p:$v" ;; esac
  done
done < "$TMP/tracked"
name="every mapped path runs the validators and the two whole-tree tests"
if [ -n "$validators" ] && [ "$mapped" -gt 0 ] && [ -z "$short" ]; then
  ok "$name"
else
  bad "$name" "$mapped mapped, validators: $validators, short: ${short:0:600}"
fi

# The map's header says which files that check requires, both whole-tree tests included.
head="$(sed -n '/^#/!q; s/^# *//p' "$MAP" | tr '\n' ' ')"
case "$head" in
  *'when a mapped path lacks a validator, tests/test-harness-claims.sh or tests/test-claude-ai-install.sh'*)
    ok "the map's header names both whole-tree tests its check requires" ;;
  *) bad "the map's header names both whole-tree tests its check requires" "got: $head" ;;
esac

# 9. The suite runs this file.
if grep -qE '^add "tests/test-affected\.sh" +"tests/test-affected\.sh"$' tests/run-tests.sh; then
  ok "tests/run-tests.sh lists tests/test-affected.sh"
else bad "tests/run-tests.sh lists tests/test-affected.sh" "no such line"; fi

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
