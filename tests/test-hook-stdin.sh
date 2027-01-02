#!/usr/bin/env bash
# Every guard must read its event from a socket, because that is what Claude Code hands it.
#
# Claude Code 2.1.259 to 2.1.358 on Linux, headless and interactive, connects each hook's stdin to a
# socket. Linux refuses to open /dev/stdin when it is one ("No such device or address"), so
# `$(</dev/stdin)` gave the guards an empty event and each let everything through. Every other test
# of them uses a pipe, where that line works, so the suite was green throughout. Found 2027-01-01.

set -uo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
pass=0
fail=0

r="$(mktemp -d)"; [ -d "$r" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
trap 'rm -rf "$r"' EXIT
mkdir -p "$r/.keel" "$r/src/payments"
printf '{"verify": {"test": "npm test"}, "gates": {"done_verified": "required", "review_before_pr": "required"}, "hard_block_paths": ["src/payments"]}\n' \
    > "$r/.keel/profile.json"
git -C "$r" init -q
: > "$r/src/payments/a.js"; git -C "$r" add -A
printf '%s\n' '{"type":"user","message":{"role":"user","content":"go"}}' \
    '{"type":"assistant","message":{"role":"assistant","content":[{"type":"tool_use","name":"Edit","input":{"file_path":"src/payments/a.js"}}]}}' \
    > "$r/t.jsonl"

over_socket() {   # over_socket <hook> <event-json>; prints the hook's stdout, then its stderr
    python3 - "$ROOT_DIR/hooks/$1" "$r" "$2" <<'PY'
import os, socket, subprocess, sys
hook, cwd, event = sys.argv[1:]
ours, theirs = socket.socketpair()
env = {k: v for k, v in os.environ.items() if k not in ("CLAUDE_PROJECT_DIR", "CODEX_VERSION")}
p = subprocess.Popen([hook], stdin=theirs, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, cwd=cwd, env=env)
theirs.close()
try:
    ours.sendall(event.encode())
    ours.shutdown(socket.SHUT_WR)
except OSError:
    pass                            # the hook closed its end unread; what it printed says the rest
print(p.communicate(timeout=20)[0].decode())
PY
}

check() {   # check <name> <hook> <event-json> <pattern its output must hold>
    local out; out="$(over_socket "$2" "$3" 2>&1)"
    if [[ $out =~ $4 ]]; then printf '  PASS  %s\n' "$1"; pass=$((pass+1))
    else printf '  FAIL  %s (got: %s)\n' "$1" "${out:0:160}"; fail=$((fail+1)); fi
}

check "sensitive-guard asks about a commit that touches a declared path" sensitive-guard \
    "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"git commit -m x\"},\"cwd\":\"$r\"}" \
    '"permissionDecision": *"ask"'
check "review-guard refuses a subagent's stash" review-guard \
    "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"git stash\"},\"cwd\":\"$r\",\"agent_id\":\"a1\",\"agent_type\":\"general-purpose\"}" \
    '"permissionDecision": *"deny"'
check "done-guard holds a turn that edited code and ran no test" done-guard \
    "{\"hook_event_name\":\"Stop\",\"cwd\":\"$r\",\"transcript_path\":\"$r/t.jsonl\",\"stop_hook_active\":false}" \
    '"decision": *"block"'
check "pr-guard asks before a pull request nobody reviewed" pr-guard \
    "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"gh pr create\"},\"cwd\":\"$r\",\"transcript_path\":\"$r/t.jsonl\"}" \
    '"permissionDecision": *"ask"'

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
