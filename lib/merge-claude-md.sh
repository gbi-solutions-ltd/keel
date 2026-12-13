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

# True when $1 is a symlink whose final target lies outside the current directory, the repository
# root keel runs from. The merge writes through a link, so a cloned repository's CLAUDE.md linking
# into the home directory would have keel write there. A loop, or a target directory that does not
# resolve, counts as outside. `cd -P` resolves `..` on disk: as text, `sub/..` reads as here even
# when sub links elsewhere.
links_outside() {
    local p="$1" t n=0 root dir
    [ -L "$p" ] || return 1
    while [ -L "$p" ] && [ "$n" -lt 40 ]; do
        t="$(readlink "$p")"
        case "$t" in /*) p="$t" ;; *) p="$(dirname "$p")/$t" ;; esac
        n=$((n+1))
    done
    [ -L "$p" ] && return 0
    root="$(pwd -P)"
    dir="$(cd -P -- "$(dirname -- "$p")" 2>/dev/null && pwd -P)" || return 0
    case "$dir/" in "$root"/*) return 1 ;; *) return 0 ;; esac
}

# 0 clean, 2 duplicate, 3 unbalanced, 4 a link outside the repository. An end marker above the start
# marker, or on its line, is unbalanced too: the merge below would print the block at the start and
# drop every line after it, seeking an end.
check_markers() {
    local f="$1" s e sl el
    links_outside "$f" && return 4
    [ -f "$f" ] || return 0
    s=$(grep -cF "$MARK_START" "$f"); e=$(grep -cF "$MARK_END" "$f")
    [ "$s" -gt 1 ] || [ "$e" -gt 1 ] && return 2
    [ "$s" -ne "$e" ] && return 3
    if [ "$s" -eq 1 ]; then
        sl=$(grep -nF "$MARK_START" "$f" | cut -d: -f1); el=$(grep -nF "$MARK_END" "$f" | cut -d: -f1)
        [ "$el" -le "$sl" ] && return 3
    fi
    return 0
}

# The write truncates the file before filling it, so a failure part way (a full disk) leaves it
# short. The merged copy is then kept and named, not deleted with the original's content. Called
# only once the copy is complete: a failure building it leaves the file untouched and the copy
# partial, so that copy is simply removed.
write_merged() {   # write_merged <tmp> <file>
    if cat "$1" > "$2"; then rm -f "$1"; return 0; fi
    printf 'keel: writing %s failed; the merged copy is kept at %s\n' "$2" "$1" >&2
    return 1
}

# merge_block <file> <block-file>
# The result is written into the file, not moved over it, so its mode and a symlink survive: mv of a
# mktemp file left CLAUDE.md 0600, and replaced a link with a separate regular file.
merge_block() {
    local f="$1" block="$2" tmp
    if links_outside "$f"; then
        printf 'keel: %s links outside this repository; not writing through it\n' "$f" >&2
        return 4
    fi
    if [ ! -f "$f" ]; then
        cat "$block" > "$f"; return 0
    fi
    tmp="$(mktemp)"
    if ! grep -qF "$MARK_START" "$f"; then
        # Append, separated by a blank line, leaving the project's content first.
        { cat "$f"; printf '\n'; cat "$block"; } > "$tmp" || { rm -f "$tmp"; return 1; }
        write_merged "$tmp" "$f"; return
    fi
    # Replace between the markers, keeping everything either side.
    awk -v start="$MARK_START" -v end="$MARK_END" -v blockfile="$block" '
        index($0, start) { while ((getline line < blockfile) > 0) print line; skip=1; next }
        index($0, end)   { skip=0; next }
        !skip            { print }
    ' "$f" > "$tmp" || { rm -f "$tmp"; return 1; }
    write_merged "$tmp" "$f"
}
