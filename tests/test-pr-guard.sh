#!/usr/bin/env bash
# Tests for hooks/pr-guard, which asks before a pull request is opened when no review ran.

set -uo pipefail

HOOK="$(cd "$(dirname "$0")/.." && pwd)/hooks/pr-guard"
pass=0
fail=0
ok()  { pass=$((pass + 1)); printf '  PASS  %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf '  FAIL  %s: %s\n' "$1" "$2"; }

w="$(mktemp -d)"; [ -d "$w" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
trap 'rm -rf "$w"' EXIT
mkdir -p "$w/top/pay/.keel" "$w/top/plain" "$w/off/.keel" "$w/warn/.keel" "$w/absent/.keel"
printf '{"gates": {"review_before_pr": "required"}}\n' > "$w/top/pay/.keel/profile.json"
printf '{"gates": {"review_before_pr": "off"}}\n'  > "$w/off/.keel/profile.json"
printf '{"gates": {"review_before_pr": "warn"}}\n' > "$w/warn/.keel/profile.json"
printf '{"gates": {"done_verified": "required"}}\n' > "$w/absent/.keel/profile.json"

# row TOOL INPUT-JSON: a transcript row in which Claude called TOOL.
row() { printf '{"type":"assistant","message":{"role":"assistant","content":[{"type":"tool_use","name":"%s","input":%s}]}}\n' "$1" "$2"; }
say_row() { printf '{"type":"user","message":{"role":"user","content":"%s"}}\n' "$1"; }
none="$w/none.jsonl"
{ say_row "open a PR without a review"; row Bash '{"command":"grep review-code README.md"}'; row Skill '{"skill":"keel:ship"}'; } > "$none"

# run DIR TRANSCRIPT COMMAND [TOOL]: the decision, or "silent", or "warn".
run() {
    local out
    out="$(python3 -c '
import json, sys
tool = sys.argv[4]
print(json.dumps({"tool_name": tool, "transcript_path": sys.argv[2], "cwd": sys.argv[1],
                  "tool_input": {"command": sys.argv[3]} if tool == "Bash" else {"title": sys.argv[3]}}))
' "$1" "$2" "$3" "${4:-Bash}" | ( cd "$1" && "$HOOK" ) 2>&1)"
    case "$out" in
        "") echo silent ;;
        *'"permissionDecision": "ask"'*) echo ask ;;
        *'"systemMessage"'*) echo warn ;;
        *) echo "$out" ;;
    esac
}
check() { if [ "$2" = "$3" ]; then ok "$1"; else bad "$1" "wanted $3, got $2"; fi; }
pay="$w/top/pay"

# What opens a pull request.
check "gh pr create with no review" "$(run "$pay" "$none" 'gh pr create --fill')" ask
check "after a push on the same line" "$(run "$pay" "$none" 'git push -u origin x && GH_TOKEN=a gh pr create -t x')" ask
check "gh with an option before pr" "$(run "$pay" "$none" 'gh -R a/b pr create')" ask
check "gh api posting to pulls" "$(run "$pay" "$none" 'gh api repos/a/b/pulls -X POST --input body.json')" ask
check "gh api with fields, which posts" "$(run "$pay" "$none" "gh api /repos/a/b/pulls -f title=x -f head=y")" ask
check "glab mr create" "$(run "$pay" "$none" 'glab mr create --fill')" ask
check "a connector's create_pull_request" "$(run "$pay" "$none" 'x' mcp__github__create_pull_request)" ask
# What does not.
check "gh pr view" "$(run "$pay" "$none" 'gh pr view 3')" silent
check "listing pulls" "$(run "$pay" "$none" 'gh api repos/a/b/pulls')" silent
check "listing pulls with a filter" "$(run "$pay" "$none" 'gh api -X GET repos/a/b/pulls -f state=open')" silent
check "a comment on a pull request" "$(run "$pay" "$none" 'gh api repos/a/b/pulls/3/comments -f body=x')" silent
check "a commit message that names it" "$(run "$pay" "$none" 'git commit -m "docs: gh pr create asks"')" silent
check "help" "$(run "$pay" "$none" 'gh pr create --help')" silent

# What counts as a review.
t="$w/t.jsonl"
reviewed() { check "$1 counts as a review" "$(run "$pay" "$t" 'gh pr create')" silent; }
row Skill '{"skill":"keel:review-code"}' > "$t";                                     reviewed "keel's review-code"
row Skill '{"skill":"code-review","args":"high"}' > "$t";                            reviewed "Claude Code's code-review"
row Agent '{"subagent_type":"keel:keel-reviewer","description":"Task 1"}' > "$t";     reviewed "keel's reviewer agent"
row Agent '{"subagent_type":"general-purpose","description":"Review the diff"}' > "$t"; reviewed "another agent told to review"
say_row '<command-name>/keel:review-code</command-name>' > "$t";                     reviewed "a review the person started"
printf '{"type":"assistant","mess\n' > "$t"; row Skill '{"skill":"keel:review-code"}' >> "$t"; reviewed "one after a broken row"

# Where it cannot tell, it asks.
check "no transcript to read" "$(run "$pay" "$w/gone.jsonl" 'gh pr create')" ask
# Where the gate is.
check "a subfolder of the project" "$(mkdir -p "$pay/src"; run "$pay/src" "$none" 'gh pr create')" ask
check "a session in the folder above, by cd" "$(run "$w/top" "$none" 'cd pay && gh pr create')" ask
check "a session in the folder above, by gh api" "$(run "$w/top" "$none" 'gh api repos/a/pay/pulls -f title=x')" ask
check "a project beside it with no gate, by cd" "$(run "$w/top" "$none" 'cd plain && gh pr create')" silent
check "from a project with no gate into one with it" "$(run "$w/absent" "$none" "cd '../top/pay' && gh pr create")" ask
check "warn says so and lets it through" "$(run "$w/warn" "$none" 'gh pr create')" warn
check "off" "$(run "$w/off" "$none" 'gh pr create')" silent
check "a project that never set it" "$(run "$w/absent" "$none" 'gh pr create')" silent
printf '{"gates": {"review_before_pr": "required"},\n' > "$w/off/.keel/profile.json"
check "a profile that does not parse" "$(run "$w/off" "$none" 'gh pr create')" ask
mkdir "$w/bin"; for tool in bash cat env; do ln -s "$(command -v "$tool")" "$w/bin/$tool"; done
check "no python3 to read the record with" \
  "$(printf '{"tool_input":{"command":"gh pr create"}}' | ( cd "$pay/src" && PATH="$w/bin" "$HOOK" ) | grep -c '"permissionDecision": "ask"')" 1
big="$(printf 'x%.0s' $(seq 1 200000))"
check "an event longer than one argument may be" \
  "$(printf '{"tool_name":"mcp__github__create_pull_request","transcript_path":"%s","cwd":"%s","tool_input":{"body":"%s"}}' "$none" "$pay" "$big" \
     | ( cd "$pay" && "$HOOK" ) | grep -c '"permissionDecision": "ask"')" 1

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
