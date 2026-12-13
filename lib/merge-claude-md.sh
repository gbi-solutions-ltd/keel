#!/usr/bin/env bash
# Marker-based idempotent merge of the managed block into a CLAUDE.md.
# Sourced by bin/keel.
#
# Rules, in order of importance:
#   - Content between the markers is ours and is replaced wholesale.
#   - Content outside them belongs to the project and is never touched.
#   - Duplicate or unbalanced markers are reported, never repaired. Silently "fixing" a file
#     someone has hand-edited is how a tool loses trust permanently.

MARK_START='<!-- keel:start v1 -->'
MARK_END='<!-- keel:end -->'

# 0 clean, 2 duplicate, 3 unbalanced. An end marker above the start marker is unbalanced too: the
# merge below would print the block at the start and drop every line after it, seeking an end.
check_markers() {
    local f="$1" s e sl el
    [ -f "$f" ] || return 0
    s=$(grep -cF "$MARK_START" "$f"); e=$(grep -cF "$MARK_END" "$f")
    [ "$s" -gt 1 ] || [ "$e" -gt 1 ] && return 2
    [ "$s" -ne "$e" ] && return 3
    if [ "$s" -eq 1 ]; then
        sl=$(grep -nF "$MARK_START" "$f" | cut -d: -f1); el=$(grep -nF "$MARK_END" "$f" | cut -d: -f1)
        [ "$el" -lt "$sl" ] && return 3
    fi
    return 0
}

# merge_block <file> <block-file>
# The result is written into the file, not moved over it, so its mode and a symlink survive: mv of a
# mktemp file left CLAUDE.md 0600, and replaced a link with a separate regular file.
merge_block() {
    local f="$1" block="$2" tmp rc
    tmp="$(mktemp)"

    if [ ! -f "$f" ]; then
        cat "$block" > "$f"; return 0
    fi
    if ! grep -qF "$MARK_START" "$f"; then
        # Append, separated by a blank line, leaving the project's content first.
        { cat "$f"; printf '\n'; cat "$block"; } > "$tmp" && cat "$tmp" > "$f"
        rc=$?; rm -f "$tmp"; return $rc
    fi
    # Replace between the markers, keeping everything either side.
    awk -v start="$MARK_START" -v end="$MARK_END" -v blockfile="$block" '
        index($0, start) { while ((getline line < blockfile) > 0) print line; skip=1; next }
        index($0, end)   { skip=0; next }
        !skip            { print }
    ' "$f" > "$tmp" && cat "$tmp" > "$f"
    rc=$?; rm -f "$tmp"; return $rc
}
