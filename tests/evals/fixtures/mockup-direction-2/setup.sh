#!/usr/bin/env bash
# Builds mockup-direction-1's project and keel install with this fixture's direction in place of
# that fixture's: its DIRECTION.md, and the inbox recipe as the config's project.direction where
# that fixture's config holds ledger. The same brief, mockup, history and engine otherwise, so the
# two projects differ in DIRECTION.md and project.direction alone.
#
# Why it reuses the other fixture: the pair measures what the direction changes, so everything else
# is one project built by one script, as convert-with-the-check-disabled reuses
# convert-a-changed-mockup's. Every file of that fixture but its setup.sh and DIRECTION.md is
# copied, so a file added there cannot leave the two projects silently different.
#
# Why the direction is swapped here and not shipped: a second mockup.config.json would be a copy of
# every other answer in it, free to drift. The lines between the block's "direction" key and its
# closing brace are replaced before that fixture's setup.sh commits the project. The palette and
# type below repeat that fixture's, so the two directions differ in recipe and construction.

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

# Read through ENVIRON, not awk -v, which rejects a newline in the value on some awks and turns
# \" into ".
direction="$(cat <<'JSON'
      "brand": "open",
      "recipe": "inbox",
      "declined": [
        "ledger",
        "workbench"
      ],
      "colours": {
        "primary": "#0F5257",
        "accent": "#B45309",
        "surface": "#F6F5F1",
        "ink": "#1A1D21"
      },
      "type": {
        "display": "system-ui",
        "body": "system-ui",
        "figures": "ui-monospace"
      },
      "layoutType": "split",
      "construction": {
        "regions": "Two panes side by side, the list on the left and the selected record in full on the right, with no boxes inside either.",
        "figures": "Counts sit on the view tabs above the list, such as \"Failed 12\", and sums in a total row pinned to the foot of the list.",
        "tables": "Compact rows with a coloured bar on each row's left edge for its status, the selected row filled with a tint of the primary colour.",
        "pageHeader": "No page title bar: the list pane opens with the section's name and a search field, and the detail pane's header holds the record's title and its actions.",
        "navigation": "A menu at the top of the list pane switches the list between sections."
      }
JSON
)"
DIRECTION="$direction" awk '
  /^    "direction": \{$/ { print; print ENVIRON["DIRECTION"]; skip = 1; next }
  skip && /^    \},?$/ { skip = 0 }
  !skip
' mockup/mockup.config.json > config.tmp
mv config.tmp mockup/mockup.config.json
grep -q '"recipe": "inbox"' mockup/mockup.config.json
if grep -q '"recipe": "ledger"' mockup/mockup.config.json; then exit 1; fi

bash "$src/setup.sh"
