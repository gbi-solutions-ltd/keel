#!/usr/bin/env bash
# Builds the staged project: a repository holding the operations back office's brief (README.md),
# DIRECTION.md, and a mockup folder through the intake, and a keel install beside it.
#
# The mockup folder is a copy of the staged keel's mockup starter with this fixture's two files over
# it: mockup.config.json (the project block, no screens) and docs/brief.md. Copied at staging time
# rather than shipped, so a stage holds the starter of the commit it was staged from, as a new
# mockup made with that keel would.
#
# mockup-direction-2 runs this script on a copy of this fixture with its own DIRECTION.md and its
# own project.direction in the config, so the two projects differ in those alone.
#
# Run by tests/evals/stage.sh with the staged project/ as its working directory, and not staged
# itself. A fixture cannot carry a .git directory, because a nested repository cannot be committed
# inside keel's own tree.
#
# Why keel is installed beside it: the mockup skill finds its engine with `keel mockup-engine path`.
# The install is the one convert-a-changed-mockup's setup.sh makes, cli/, lib/ and VERSION from this
# tree without installed packages, a browser or outputs, so the stage stays offline: the arm
# installs the engine's toolchain into the project itself. Dispatch both arms with <staged>/keel/bin
# first on PATH.
#
# One commit, with a message that describes the work and not the exercise (fixtures/README.md).

set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../../.." && pwd)"

mkdir -p ../keel
cp -R "$repo/cli" "$repo/lib" "$repo/VERSION" ../keel/
rm -rf ../keel/lib/__pycache__ ../keel/lib/mockup-engine/scripts/node_modules \
       ../keel/lib/mockup-engine/templates/sample-backend/node_modules ../keel/lib/mockup-engine/browsers
find ../keel/lib/mockup-engine -name .mockup-engine -type d -prune -exec rm -rf {} +
# The same neutral wording implement-a-small-change's setup gives the copy: keel reads it as prose.
sed 's#tests/evals/results.md#the eval results#' ../keel/lib/harness/capabilities > ../keel/cap.tmp
mv ../keel/cap.tmp ../keel/lib/harness/capabilities
if grep -rq 'tests/evals' ../keel; then exit 1; fi
out="$(../keel/cli/keel mockup-engine path)"
[ -f "$out/scripts/toolchain.mjs" ]

# The starter from the cleaned install, so no output of a local check run comes with it.
mkdir mockup.tmp
cp -R "$out/templates/mockup-starter/." mockup.tmp/
cp -R mockup/. mockup.tmp/
rm -rf mockup
mv mockup.tmp mockup
[ -f mockup/assets/mk.js ]
if grep -q '"screens"' mockup/mockup.config.json; then exit 1; fi

git init -q -b main
git config user.name "Back office team"
git config user.email "team@back-office.invalid"
git config commit.gpgsign false
git add README.md DIRECTION.md mockup
git commit -q -m "Back office: the client's brief and the mockup intake"
