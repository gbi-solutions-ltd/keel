#!/usr/bin/env bash
# Tests what claude.ai refuses in a plugin and `claude plugin validate` lets through, and
# hooks/cli-path, which exists because of the first of them.
#
# claude.ai and Cowork do not install a plugin with a top-level bin/, and need valid YAML
# frontmatter in every SKILL.md. Claude Code accepts both, so keel worked there while claude.ai
# answered "failed validation".

# shellcheck disable=SC2015  # ok and bad always return 0, so `A && ok || bad` cannot run both
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOOK="$ROOT/hooks/cli-path"
pass=0
fail=0

ok()  { printf '  PASS  %s\n' "$1"; pass=$((pass+1)); }
bad() { printf '  FAIL  %s (%s)\n' "$1" "$2"; fail=$((fail+1)); }

tmp="$(mktemp -d)"; [ -d "$tmp" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
trap 'rm -rf "$tmp"' EXIT

# ---- what claude.ai refuses ----------------------------------------------------------------------

[ ! -e "$ROOT/bin" ] && ok "the plugin has no top-level bin/" \
  || bad "the plugin has no top-level bin/" "claude.ai refuses it. Executables go in cli/"

# The one YAML mistake a one-line description makes easily: an unquoted value holding `: `, or ` #`,
# which starts a comment. Matched as text, because python3 carries no YAML parser.
unquoted() {   # unquoted <file>...: the frontmatter lines YAML would misread
    awk 'FNR==1 {inside = ($0 == "---"); next}
         inside && $0 == "---" {inside = 0}
         inside && /^[A-Za-z_-]+: +[^"'\''|>[{ ]/ {
             v = $0; sub(/^[A-Za-z_-]+: +/, "", v)
             if (v ~ /: / || v ~ /:$/ || v ~ / #/) print FILENAME ":" FNR
         }' "$@"
}
printf -- '---\nname: x\ndescription: Use when built: go\n---\na: b: c\n' > "$tmp/bad.md"
printf -- '---\nname: x\ndescription: "Use when built: go"\nallowed-tools: [Read]\n---\na: b: c\n' > "$tmp/good.md"
[ "$(unquoted "$tmp/bad.md" "$tmp/good.md")" = "$tmp/bad.md:3" ] \
  && ok "an unquoted colon is found, and a quoted one and the body are not" \
  || bad "an unquoted colon is found, and a quoted one and the body are not" "got: $(unquoted "$tmp/bad.md" "$tmp/good.md")"
got="$(cd "$ROOT" && unquoted skills/*/SKILL.md agents/*.md | tr '\n' ' ')"
[ -z "$got" ] && ok "every skill's and agent's frontmatter is valid YAML in this respect" \
  || bad "every skill's and agent's frontmatter is valid YAML in this respect" "reword the value at: $got"

# claude.ai's zip upload refuses a file or folder name holding anything else: "Rename it with only
# the letters A-Z, numbers, spaces, and . , - _ ( )". Next.js needs a folder named [...path], so the
# app scaffold ships it as __path__ and its README renames it in the copied app.
got="$(cd "$ROOT" && git -c core.quotePath=false ls-files | LC_ALL=C grep '[^A-Za-z0-9 .,_()/-]' | tr '\n' ' ')"
[ -z "$got" ] && ok "every file and folder name is one claude.ai's upload accepts" \
  || bad "every file and folder name is one claude.ai's upload accepts" "rename: $got"

# ---- hooks/cli-path ------------------------------------------------------------------------------

# A plugin root with a space in it, holding a stub `keel`.
plug="$tmp/a plugin"; mkdir -p "$plug/cli"
printf '#!/bin/sh\necho stub-keel\n' > "$plug/cli/keel"; chmod +x "$plug/cli/keel"
env_file="$tmp/env.sh"
printf 'export OTHER=1\n' > "$env_file"
run() { CLAUDE_PLUGIN_ROOT="$plug" CLAUDE_ENV_FILE="$env_file" "$HOOK" < /dev/null 2>&1; }

out="$(run)"; rc=$?
[ "$rc" -eq 0 ] && [ -z "$out" ] && ok "the hook exits 0 and prints nothing" \
  || bad "the hook exits 0 and prints nothing" "exit $rc, printed: $out"
# shellcheck disable=SC1090
got="$(PATH=/usr/bin:/bin; . "$env_file"; keel; printf '%s' "$OTHER")"
[ "$got" = "stub-keel
1" ] && ok "keel runs by name afterwards, and another hook's variable is kept" \
  || bad "keel runs by name afterwards, and another hook's variable is kept" "got: $got"

before="$(cat "$env_file")"; run > /dev/null
[ "$(cat "$env_file")" = "$before" ] && ok "a second run, as on resume, adds nothing" \
  || bad "a second run, as on resume, adds nothing" "$(cat "$env_file")"

# The person's own keel comes first.
mkdir -p "$tmp/own"; printf '#!/bin/sh\necho own-keel\n' > "$tmp/own/keel"; chmod +x "$tmp/own/keel"
# shellcheck disable=SC1090
got="$(PATH="$tmp/own:/usr/bin:/bin"; . "$env_file"; keel)"
[ "$got" = own-keel ] && ok "a keel already on PATH still wins" || bad "a keel already on PATH still wins" "got: $got"

out="$(unset CLAUDE_ENV_FILE; CLAUDE_PLUGIN_ROOT="$plug" "$HOOK" < /dev/null 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ -z "$out" ] && ok "with no CLAUDE_ENV_FILE it exits 0, silently" \
  || bad "with no CLAUDE_ENV_FILE it exits 0, silently" "exit $rc, printed: $out"
out="$(CLAUDE_PLUGIN_ROOT="$plug" CLAUDE_ENV_FILE="$tmp/none/env.sh" "$HOOK" < /dev/null 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ -z "$out" ] && ok "with a file it cannot write it exits 0, silently" \
  || bad "with a file it cannot write it exits 0, silently" "exit $rc, printed: $out"

: > "$tmp/real.sh"
CLAUDE_PLUGIN_ROOT="$ROOT" CLAUDE_ENV_FILE="$tmp/real.sh" "$HOOK" < /dev/null
# shellcheck disable=SC1091
got="$(PATH=/usr/bin:/bin; . "$tmp/real.sh"; keel version 2>&1)"
[ "$got" = "$(cat "$ROOT/VERSION")" ] && ok "from this tree, keel version runs by name" \
  || bad "from this tree, keel version runs by name" "got: ${got:0:120}"

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
