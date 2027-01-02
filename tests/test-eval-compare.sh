#!/usr/bin/env bash
# Tests tests/evals/compare/compare.py, the comparison of keel with plain Claude Code. No model is
# called: a stand-in for claude writes a right answer in one arm and nothing in the other.
# Usage: tests/test-eval-compare.sh   (from the repository root)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
pass=0; fail=0
ok()  { printf '  ok    %s\n' "$1"; pass=$((pass+1)); }
bad() { printf '  FAIL  %s: %s\n' "$1" "$2"; fail=$((fail+1)); }
is()  { local n="$1"; shift; if "$@"; then ok "$n"; else bad "$n" "$*"; fi; }
has() { case "$2" in *"$3"*) ok "$1" ;; *) bad "$1" "$2" ;; esac; }

cmp="$ROOT/tests/evals/compare/compare.py"
work="$(mktemp -d)"; [ -d "$work" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
trap 'rm -rf "$work"' EXIT

out="$(python3 "$cmp" check 2>&1)"
has "every task and planted defect is told apart by its hidden tests" "$out" "tasks and scoring are sound"

out="$(python3 "$cmp" stage "$ROOT/kc" 2>&1)"
has "stage refuses a folder inside the repository" "$out" "inside the repository"

out="$(python3 "$cmp" stage "$work/kc" --runs 1 2>&1)"
has "stage builds each task for both arms" "$out" "staged 8 runs"
is "the staged plugin has no tests folder, which holds the answers" [ ! -e "$work/kc/keel/tests" ]
is "the keel arm is set up with keel" [ -f "$work/kc/arms/payment-change.keel.1/project/.keel/profile.json" ]
is "the plain arm is not" [ ! -e "$work/kc/arms/payment-change.plain.1/project/.keel" ]

out="$(python3 "$cmp" stage "$work/hard" --runs 2 --tasks '^hard/' --arm plain 2>&1)"
has "stage takes a set and one arm" "$out" "staged 12 runs of plain"
is "a set's shared project is staged without its answers" \
    [ "$(cd "$work/hard/arms/seats.plain.2/project" && find . -path ./.git -prune -o -type f -print | sort)" = \
      "$(cd "$ROOT/tests/evals/compare/hard/base" && find . -type f | sort)" ]
out="$(python3 "$cmp" stage "$work/none" --tasks nothing 2>&1)"
has "stage refuses a pattern that matches no task" "$out" "no task matches nothing"

# The stand-in answers where keel is loaded, on a branch it then leaves, and costs a dollar.
mkdir "$work/bin"
cat > "$work/bin/claude" <<STUB
#!/usr/bin/env bash
plugins='[]'
case "\$*" in *--plugin-dir*)
    plugins='[{"name":"keel"}]'
    task="\$(basename "\$(dirname "\$PWD")")"
    git switch -qc other
    cp -R "$ROOT/tests/evals/compare/tasks/\${task%%.*}/reference/." .
    git add -A; git -c user.name=t -c user.email=t@example.com commit -qm x; git switch -q work ;;
esac
echo "{\"type\":\"system\",\"subtype\":\"init\",\"plugins\":\${STUB_PLUGINS:-\$plugins}}"
echo '{"type":"result","subtype":"success","total_cost_usd":1,"duration_ms":60000,"num_turns":2}'
STUB
chmod +x "$work/bin/claude"

out="$(PATH="$work/bin:$PATH" python3 "$cmp" run "$work/kc" --model m 2>&1)"
has "run refuses to start beside the answers" "$out" "checkout gone"
out="$(PATH="$work/bin:$PATH" python3 "$work/kc/compare.py" run "$work/kc" --model m --max-usd 5 --each-usd 2 --jobs 1 2>&1)"
is "run stops before the limit could be passed" [ "$(printf '%s\n' "$out" | grep -c '^success')" -eq 4 ]
out="$(STUB_PLUGINS='[{"name":"keel"}]' PATH="$work/bin:$PATH" python3 "$work/kc/compare.py" run "$work/kc" --model m --only 'three.*plain' 2>&1)"
has "run says when the plain arm has keel" "$out" "BAD SETUP  three-part-feature.plain.1: \$1.00, keel was loaded"
out="$(PATH="$work/bin:$PATH" python3 "$work/kc/compare.py" run "$work/kc" --model m 2>&1)"
is "started again, run skips what has run" [ "$(printf '%s\n' "$out" | grep -c '^skipped')" -eq 5 ]

out="$(python3 "$cmp" score "$work/kc" 2>&1)"
has "score counts every hidden test against an arm that did nothing" "$out" "| **All** | 4 / 4 | 0 / "
has "score finds work left on another branch" "$out" "scored on the branch it left, other"
has "score says when no code was changed" "$out" "no code was changed"

printf '\n%d passed, %d failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
