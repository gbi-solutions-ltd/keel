#!/usr/bin/env bash
# Builds mockup-direction-1's project and keel install with this fixture's DIRECTION.md in place of
# that fixture's: the same brief, mockup, history and engine, so the two projects differ in
# DIRECTION.md alone.
#
# Why it reuses the other fixture: the pair measures what the direction changes, so everything else
# is one project built by one script, as convert-with-the-check-disabled reuses
# convert-a-changed-mockup's. Every file of that fixture but its setup.sh and DIRECTION.md is
# copied, so a file added there cannot leave the two projects silently different.

set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
src="$here/../mockup-direction-1"

[ -f DIRECTION.md ]
for f in "$src"/*; do
  case "${f##*/}" in
    setup.sh|DIRECTION.md) ;;
    *) cp -R "$f" . ;;
  esac
done
bash "$src/setup.sh"
