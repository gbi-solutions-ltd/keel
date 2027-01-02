#!/usr/bin/env bash
# Tests for `keel plan status`, `keel plan tick`, `keel plan report`, `keel plan risk`,
# `keel plan batches` and `keel plan cites`. Run from the repository root.
#
# Every case writes its own plan into a temporary directory. The one case that reads a committed
# plan, one written before step ids existed, only reads it.
#
# The `condition && ok || bad` idiom is safe here, and only here, because both helpers return 0.
# shellcheck disable=SC2015
# Single quotes are deliberate throughout: the fixtures are literal markdown, backticks included.
# shellcheck disable=SC2016
set -uo pipefail; . "$(dirname "${BASH_SOURCE[0]}")/grep-quiet.sh"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KEEL="$ROOT/cli/keel"
pass=0
fail=0

ok()  { printf '  PASS  %s\n' "$1"; pass=$((pass+1)); return 0; }
bad() { printf '  FAIL  %s: %s\n' "$1" "$2"; fail=$((fail+1)); return 0; }

d="$(mktemp -d)"; [ -d "$d" ] || { echo "$0: mktemp -d failed" >&2; kill $$; exit 1; }

# mkplan <file> <line>...: a plan holding a heading and then the given lines, one per argument.
mkplan() {
    local f="$1"; shift
    { printf '# A plan\n\n### Task 1: a task\n\n'; printf '%s\n' "$@"; } > "$f"
}

# ---- status: counts per task, and the next open step ----------------------------------------

p="$d/counts.md"
mkplan "$p" \
  '- [x] **Step 1.1: Write the failing test**' \
  '- [x] **Step 1.2: Run it and watch it fail**' \
  '- [ ] **Step 1.3: Write the minimal implementation**' \
  '- [ ] **Step 2.1: Write the failing test**' \
  '- [ ] **Step 2.2: Run it and watch it fail**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' \
  'task 1: 2 done, 1 open, 0 deferred, 0 not applicable' \
  'task 2: 0 done, 2 open, 0 deferred, 0 not applicable' \
  'next: 1.3')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status counts each task's steps and names the first open one" \
  || bad "status counts" "rc=$rc, got: $out"

p="$d/all-done.md"
mkplan "$p" '- [x] **Step 1.1: Write the failing test**' '- [X] **Step 1.2: Run it and watch it fail**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "next: none" ] \
  && case "$out" in *"task 1: 2 done, 0 open"*) true ;; *) false ;; esac \
  && ok "status says no step is open when every step is done, [X] included" \
  || bad "status all done" "rc=$rc, got: $out"

p="$d/parked.md"
mkplan "$p" \
  '- [x] **Step 1.1: a**' \
  '- [-] **Step 1.2: b** Deferred: moved to the follow-up plan' \
  '- [~] **Step 1.3: c** Not applicable: no behaviour to test' \
  '- [ ] **Step 1.4: d**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
case "$out" in
  *"task 1: 1 done, 1 open, 1 deferred, 1 not applicable"*) ok "status counts deferred and not-applicable steps apart" ;;
  *) bad "status parked" "rc=$rc, got: $out" ;;
esac

# ---- status: the plan-start and plan-end suite records ---------------------------------------

CK='**Suite checkpoints:** every 3 tasks'
SW='warn: no **Suite start:** line, so the plan-start suite run is not recorded'
p="$d/suite-no-start.md"
mkplan "$p" "$CK" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' \
  '- [ ] **Step 2.1: c**' '- [ ] **Step 2.2: d**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' \
  'task 1: 1 done, 1 open, 0 deferred, 0 not applicable' \
  'task 2: 0 done, 2 open, 0 deferred, 0 not applicable' \
  'next: 1.2' "$SW")"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status warns of a started checkpoint plan with no Suite start line, after next:" \
  || bad "status suite start missing" "rc=$rc, got: $out"

p="$d/suite-start.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [ ] **Step 1.2: b**' '- [ ] **Step 2.1: c**' '- [ ] **Step 2.2: d**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "next: 1.2" ] \
  && ! printf '%s\n' "$out" | grep -q '^warn:' \
  && ok "status prints no warn line when the Suite start line is there" \
  || bad "status suite start present" "rc=$rc, got: $out"

# A Suite start line silences the warn only with a value of "pass at " or "red at "
# followed by a commit.
p="$d/suite-start-bare.md"
mkplan "$p" "$CK" '**Suite start:**' '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "$SW" ] \
  && ok "status warns when the Suite start line has no pass at or red at value" \
  || bad "status suite start bare" "rc=$rc, got: $out"

p="$d/suite-start-red.md"
mkplan "$p" "$CK" '**Suite start:** red at 3f9a1c2 test-x' '' '- [x] **Step 1.1: a**' \
  '- [ ] **Step 1.2: b**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && ! printf '%s\n' "$out" | grep -q '^warn:' \
  && ok "status prints no warn line when the Suite start line is red at a commit" \
  || bad "status suite start red" "rc=$rc, got: $out"

p="$d/suite-not-started.md"
mkplan "$p" "$CK" '' '- [ ] **Step 1.1: a**' '- [ ] **Step 1.2: b**' \
  '- [-] **Step 2.1: c** Deferred: later' '- [~] **Step 2.2: d** Not applicable: none'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "next: 1.1" ] \
  && ! printf '%s\n' "$out" | grep -q '^warn:' \
  && ok "status prints no warn line for a checkpoint plan with no step done" \
  || bad "status suite not started" "rc=$rc, got: $out"

EW='warn: task 2 is the last task and carries no suite: note, so the plan-end suite run is not recorded'
p="$d/suite-no-end.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [x] **Step 1.2: b** Note: rounds: 1; suite: pass at tree 1111111' \
  '- [x] **Step 2.1: c**' '- [x] **Step 2.2: d** Note: rounds: 1; loop: light'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' \
  'task 1: 2 done, 0 open, 0 deferred, 0 not applicable' \
  'task 2: 2 done, 0 open, 0 deferred, 0 not applicable' \
  'next: none' "$EW")"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status warns when the last task carries no suite: note at next: none" \
  || bad "status suite end missing" "rc=$rc, got: $out"

p="$d/suite-end.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [x] **Step 1.2: b**' '- [x] **Step 2.1: c**' \
  '- [x] **Step 2.2: d** Note: rounds: 1; suite: pass at tree abc123'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "next: none" ] \
  && ! printf '%s\n' "$out" | grep -q '^warn:' \
  && ok "status prints no warn line when the last task's note has suite: pass at tree" \
  || bad "status suite end present" "rc=$rc, got: $out"

# A suite field is read as plan report reads one: in the note, at its start or after "; ".
p="$d/suite-end-not-field.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [x] **Step 2.1: c suite: pass at tree abc123**' \
  '- [x] **Step 2.2: d** Note: rounds: 1; presuite: pass at tree abc123'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "$EW" ] \
  && ok "status reads suite: only as a note field, not in a title or inside another field" \
  || bad "status suite end not a field" "rc=$rc, got: $out"

p="$d/suite-end-skip.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [x] **Step 2.1: c** Note: rounds: 1' \
  '- [-] **Step 3.1: e** Deferred: moved' '- [~] **Step 3.2: f** Not applicable: none'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "$EW" ] \
  && ok "status skips a last task with no done step for the one before it" \
  || bad "status suite end skip" "rc=$rc, got: $out"

p="$d/suite-end-red.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [x] **Step 2.1: c** Note: rounds: 1; suite: red at tree abc123 test-x'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "next: none" ] \
  && ! printf '%s\n' "$out" | grep -q '^warn:' \
  && ok "status prints no warn line when the last task's note has suite: red at tree" \
  || bad "status suite end red" "rc=$rc, got: $out"

# The last suite field counts, as plan report reads its fields.
p="$d/suite-end-last-field.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [x] **Step 2.1: c** Note: rounds: 1; suite: pass at tree abc; suite: pending'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "$EW" ] \
  && ok "status reads the last suite: field of a note, as plan report does" \
  || bad "status suite end last field" "rc=$rc, got: $out"

# The note is the text after the last " Note: ", so a title holding one is not read as the note.
p="$d/suite-end-note-in-title.md"
mkplan "$p" "$CK" '**Suite start:** pass at 3f9a1c2' '' '- [x] **Step 1.1: a**' \
  '- [x] **Step 2.1: c ** Note: suite: pass at tree abc123 x** Note: rounds: 1'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "$EW" ] \
  && ok "status reads the note after the last Note: marker, not one in the step title" \
  || bad "status suite end note in title" "rc=$rc, got: $out"

p="$d/suite-none.md"
mkplan "$p" '- [x] **Step 1.1: a** Note: rounds: 1' '- [x] **Step 2.1: c** Note: loop: light'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 1 done, 0 open, 0 deferred, 0 not applicable' \
  'task 2: 1 done, 0 open, 0 deferred, 0 not applicable' 'next: none')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status prints no warn line for a plan with no Suite checkpoints line" \
  || bad "status suite no checkpoints" "rc=$rc, got: $out"

p="$d/suite-fenced.md"
mkplan "$p" '```markdown' "$CK" '```' '' '- [x] **Step 1.1: a** Note: rounds: 1' \
  '- [x] **Step 2.1: c** Note: loop: light'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status ignores a Suite checkpoints line inside a fence" \
  || bad "status suite fenced checkpoints" "rc=$rc, got: $out"

p="$d/suite-problem.md"
mkplan "$p" "$CK" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.1: b**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 1 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.1' "$SW" \
  'problem: step 1.1 appears more than once')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status puts warn lines before problem lines and keeps exit 1" \
  || bad "status suite warn and problem" "rc=$rc, got: $out"

# A step inside a fenced code block is an example, as the template's own are. The ```` fence holds
# a ``` one, which must not close it, and an indented fence follows. The last lines pin a fence
# closed by a CRLF line and an inline span of backticks at the start of a line, neither of which
# may hide a step.
p="$d/fenced.md"
mkplan "$p" \
  '- [ ] **Step 1.1: a**' \
  '````markdown' \
  '- [ ] **Step 9.1: an example inside a fence**' \
  '```bash' \
  '- [x] **Step 9.2: still inside the outer fence**' \
  '```' \
  '- [ ] **Step 9.9: after the inner example, still inside**' \
  '````' \
  '   ```bash' \
  '- [ ] **Step 9.3: inside an indented fence**' \
  '   ```' \
  '- [x] **Step 1.2: b**' \
  '```bash' \
  '- [ ] **Step 9.4: inside a fence whose closing line ends in CR**' \
  $'```\r' \
  '```` ```bash ```` is inline code at the start of a line, not a fence' \
  '- [x] **Step 1.3: counted after both**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 2 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.1')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] && ok "status never counts a step inside a fenced code block" \
  || bad "status fenced" "rc=$rc, got: $out"

# A fence may open on a list item's line, as CommonMark allows. Missed, its indented closing line
# would open a phantom fence that hides every step up to the next bare ```, the open one included.
p="$d/list-fence.md"
mkplan "$p" \
  '- [x] **Step 1.1: a**' \
  '1. ```bash' \
  '   tests/run-tests.sh' \
  '   ```' \
  '- [ ] **Step 1.2: b**' \
  '```bash' \
  'tests/test-plan.sh' \
  '```' \
  '- [x] **Step 1.3: c**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 2 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.2')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] && ok "status sees a fence opened on a list item's line" \
  || bad "status list-item fence" "rc=$rc, got: $out"
out="$("$KEEL" plan tick "$p" 1.2 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 1.2: b**' "$p" \
  && ok "tick finds a step after a fence opened on a list item's line" \
  || bad "tick list-item fence" "rc=$rc out=$out"

# A fence opened in a list item closes when the item ends, as CommonMark has it, so one never
# closed does not swallow the steps after its item.
p="$d/list-fence-open.md"
mkplan "$p" \
  '- [x] **Step 1.1: a**' \
  '- ``` opens a fence, as CommonMark has it' \
  '- [ ] **Step 1.2: b**' \
  '```bash' \
  'x' \
  '```' \
  '- [x] **Step 1.3: c**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 2 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.2')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] && ok "a fence opened in a list item closes when the item ends" \
  || bad "status list-item fence left open" "rc=$rc, got: $out"

# Only a list item ends the item early: a closing fence indented less than the item's content, at
# column 0 or after a tab, still closes the fence, rather than opening a new one that hides steps.
p="$d/list-fence-col0.md"
mkplan "$p" '- [x] **Step 1.1: a**' '- ```bash' '  x' '```' '- [ ] **Step 1.2: b**' \
  '```bash' 'y' '```' '- [x] **Step 1.3: c**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "a list item's fence closed at column 0 hides no step" \
  || bad "status list-item fence closed at column 0" "rc=$rc, got: $out"

p="$d/list-fence-tab.md"
mkplan "$p" '- [x] **Step 1.1: a**' '1. ```bash' $'\tx' $'\t```' '- [ ] **Step 1.2: b**' \
  '```bash' 'y' '```' '- [x] **Step 1.3: c**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "a list item's fence closed after a tab hides no step" \
  || bad "status list-item fence closed after a tab" "rc=$rc, got: $out"

# Indentation is compared in columns, a tab reaching the next multiple of four, as CommonMark
# counts it. A box indented by a tab inside a fence opened at `- ` is four columns in, past the
# item's content at two, so it is content, not an open box; counted as one character, it ended the
# fence and read as one. After `-<TAB>` the item's content starts at column four, so a box indented
# two spaces ends the item and its fence and is an open box status must show; counted in
# characters, the content started at two and the box was hidden in the fence, which the next step
# then ended.
p="$d/list-fence-tabbox.md"
mkplan "$p" '- [x] **Step 1.1: a**' '- ```markdown' $'\t- [ ] an example box' '  ```' \
  '- [ ] **Step 1.2: b**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 1 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.2')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "a box indented by a tab inside a list item's fence is content, counted in columns" \
  || bad "status list-item fence tab content" "rc=$rc, got: $out"
p="$d/list-fence-tabmark.md"
mkplan "$p" '- [x] **Step 1.1: a**' $'-\t```markdown' '  - [ ] an open box' \
  '- [ ] **Step 1.2: b**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 1 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.2' \
  'problem: line 7 is an open checkbox that is not a step keel can read')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "a fence opened after a marker and a tab ends with its item, counted in columns" \
  || bad "status list-item fence after a marker tab" "rc=$rc, got: $out"

# itemfence_plan <file> <b|c>: three tasks, task 2 depending on task 1 and sharing src/b.js with
# task 3. Task 1 holds a fence opened on its own indented line inside a list item: in b, an example
# whose inner fences sit at the outer fence's indent, so its last ``` opens a new fence; in c, a
# fence with no closer.
itemfence_plan() {
    { printf '%s\n' '# P' '' '### Task 1: one' '' '**Files:**' '- Create: `src/a.js`' '' \
        '**Depends on:** none' '' '**Done when:** x' '' '- [ ] **Step 1.1: Write it**' ''
      if [ "$2" = b ]; then
          printf '%s\n' '2. **Write the final step as a commit.** Like this:' '' '   ```markdown' \
            '   - [ ] **Step 1.5: Commit**' '' '   You are in your own worktree.' '' '   ```bash' \
            '   git add src/format.js test/format.test.js' \
            '   git commit -m "feat(format): normalise whitespace"' '   ```' '   ```' '' \
            '- [ ] **Step 1.2: more**' ''
      else
          printf '%s\n' '  ```bash' '  make' ''
      fi
      printf '%s\n' '### Task 2: two' '' '**Files:**' '- Modify: `src/b.js`' '' \
        '**Depends on:** task 1' '' '**Done when:** x' '' '- [ ] **Step 2.1: do**' '' \
        '```bash' 'make' '```' '' '### Task 3: three' '' '**Files:**' '- Modify: `src/b.js`' '' \
        '**Depends on:** none' '' '**Done when:** x' '' '- [ ] **Step 3.1: do**'; } > "$1"
}

# A fence opened on its own indented line inside a list item belongs to the item, as CommonMark has
# it: it closes on a closer at most three columns past the item's content, and one left open ends
# where the item does, at a non-blank line indented less than the item's content. Read otherwise,
# the example's last ``` (b) or the missing closer (c) opened a fence that hid task 2 and its open
# step from status, and so from ship's gate.
for v in b c; do
    p="$d/itemfence-$v.md"
    itemfence_plan "$p" "$v"
    out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
    n1=1; [ "$v" = b ] && n1=2
    want="$(printf '%s\n' "task 1: 0 done, $n1 open, 0 deferred, 0 not applicable" \
      'task 2: 0 done, 1 open, 0 deferred, 0 not applicable' \
      'task 3: 0 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.1')"
    [ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
      && ok "status lists every task after a fence opened inside a list item ($v)" \
      || bad "status item fence $v" "rc=$rc, got: $out"
done

# fence4_plan <file>: three tasks, the first holding the template's nested-fence example, a fenced
# step whose own fence is indented six columns inside a fence indented two.
fence4_plan() {
    printf '%s\n' '# P' '' '### Task 1: a' '' '**Depends on:** none' '**Files:**' \
      '- Modify: `a.sh`' '' '**Done when:** x' '' \
      '- [ ] **Step 1.1: Write the step form.** A step with a command looks like:' '' \
      '  ```markdown' '  - [ ] **Step 9.1: Run it**' '' '      ```bash' '      bin/x' '      ```' \
      '  ```' '' '### Task 2: b' '' '**Depends on:** task 1' '**Files:**' '- Modify: `c.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 2.1: Run**' '' '  ```bash' '  make' '  ```' '' \
      '### Task 3: c' '' '**Depends on:** none' '**Files:**' '- Modify: `c.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 3.1: do**' > "$1"
}
# icb_plan <file>: four tasks, the first holding an indented code block whose first line is ```.
# Indented four columns, that line is code, not a fence, so the bare ``` after task 3 opens one
# and the next closes it.
icb_plan() {
    printf '%s\n' '# P' '' '### Task 1: t' '' '**Depends on:** none' '**Files:**' \
      '- Modify: `a.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 1.1: do**' '' 'Example:' '' '    ```' '    x' '' \
      '### Task 2: t' '' '**Depends on:** task 1' '**Files:**' '- Modify: `c.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 2.1: do**' '' \
      '### Task 3: t' '' '**Depends on:** none' '**Files:**' '- Modify: `c.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 3.1: do**' '' '```' 'y' '```' \
      '### Task 4: t' '' '**Depends on:** none' '**Files:**' '- Modify: `e.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 4.1: do**' > "$1"
}

# closer4_plan <file>: three tasks, the first holding a fence outside any list item whose content
# is a line of three backticks indented four spaces, then the real closer; task 2 holds a later
# fence, and task 3 follows it, depending on nothing and sharing c.sh with task 2.
closer4_plan() {
    printf '%s\n' '# P' '' '### Task 1: t' '' '**Depends on:** none' '**Files:**' \
      '- Modify: `a.sh`' '' '**Done when:** x' '' 'Example:' '' '```' 'x' '    ```' '```' '' \
      '- [ ] **Step 1.1: do**' '' \
      '### Task 2: t' '' '**Depends on:** task 1' '**Files:**' '- Modify: `c.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 2.1: do**' '' '```' 'make' '```' '' \
      '### Task 3: t' '' '**Depends on:** none' '**Files:**' '- Modify: `c.sh`' '' \
      '**Done when:** x' '' '- [ ] **Step 3.1: do**' > "$1"
}

# A fence opens only when indented at most three columns, and closes only on the same character,
# at least as long, indented at most three columns past the item it opened in, as CommonMark has
# it. A fence line indented further inside an open fence is content: read as a closer, the outer
# closer then opened a phantom fence that hid task 2 and its open step from status, and so from
# ship's gate, which reads status.
p="$d/fence4.md"
fence4_plan "$p"
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 2: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 3: 0 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.1')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status lists a task after a fence nested four columns deep, with its open step" \
  || bad "status nested fence" "rc=$rc, got: $out"
out="$("$KEEL" plan tick "$p" 2.1 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 2.1: Run**' "$p" \
  && ok "tick finds a step after a fence nested four columns deep" \
  || bad "tick nested fence" "rc=$rc out=$out"
p="$d/icb.md"
icb_plan "$p"
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 2: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 3: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 4: 0 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.1')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status reads a fence line indented four columns as code, not a fence" \
  || bad "status indented code block" "rc=$rc, got: $out"
# Outside a list item a fence closes only on a closer indented at most three columns, so a ``` four
# spaces in is content. Read as the closer, the real closer would open a fence, the later fence's
# closer another that never closes, and task 3 and its open step would be hidden.
p="$d/closer4.md"
closer4_plan "$p"
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 2: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 3: 0 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.1')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status reads a closer indented four columns outside a list item as content" \
  || bad "status closer indented four" "rc=$rc, got: $out"

# NFR-01: under a second on the largest plan shape, about 35,000 words over 2,000 lines.
p="$d/large.md"
{
    printf '# A large plan\n\n'
    t=1
    while [ "$t" -le 40 ]; do
        printf '### Task %s: a task\n\n' "$t"
        s=1
        while [ "$s" -le 5 ]; do
            printf -- '- [ ] **Step %s.%s: a step**\n\n' "$t" "$s"
            i=1
            while [ "$i" -le 9 ]; do
                printf 'Prose standing in for the code and the reasoning a real step carries, at about the density of these plans.\n'
                i=$((i+1))
            done
            printf '\n'
            s=$((s+1))
        done
        printf '```bash\n- [ ] **Step 99.1: inside a fence**\n```\n\n'
        t=$((t+1))
    done
} > "$p"
lines="$(wc -l < "$p" | tr -d ' ')"; words="$(wc -w < "$p" | tr -d ' ')"
# Processor time, not the clock's, which a loaded machine stretches.
secs="$(python3 -c 'import resource, subprocess, sys
subprocess.run(sys.argv[1:], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
r = resource.getrusage(resource.RUSAGE_CHILDREN)
print("%.3f" % (r.ru_utime + r.ru_stime))' "$KEEL" plan status "$p")"
last="$("$KEEL" plan status "$p" 2>&1 | tail -1)"
[ "$lines" -ge 2000 ] && [ "$words" -ge 35000 ] && [ "$last" = "next: 1.1" ] \
  && awk -v s="$secs" 'BEGIN { exit !(s < 1) }' \
  && ok "status reads a $lines-line, $words-word plan in ${secs}s of processor time" \
  || bad "status speed" "lines=$lines words=$words secs=$secs last=$last"

# Captured before matching: `keel --help | grep -q` fails under pipefail when grep exits early.
help="$("$KEEL" --help 2>&1)"
case "$help" in
  *'plan status <plan>'*) ok "keel --help lists plan status" ;;
  *) bad "help" "keel --help does not list 'plan status <plan>'" ;;
esac

# ---- status: a parked step needs its reason, and an id names one step ------------------------

p="$d/no-reason.md"
mkplan "$p" '- [x] **Step 2.1: a**' '- [ ] **Step 2.2: b**' '- [-] **Step 2.3: c** Deferred: ' \
  '- [-] **Step 2.4: d** Deferred: '$'\t''later'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -ne 0 ] \
  && case "$out" in *"problem: step 2.3 is deferred with no reason"*"problem: step 2.4 is deferred with no reason"*) true ;; *) false ;; esac \
  && ok "status names a deferred step with no reason and exits non-zero" \
  || bad "status deferred no reason" "rc=$rc, got: $out"

p="$d/na-no-reason.md"
mkplan "$p" '- [~] **Step 1.4: d** Not applicable: '
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"problem: step 1.4 is not applicable with no reason"*) true ;; *) false ;; esac \
  && ok "status names a not-applicable step whose reason is empty and exits non-zero" \
  || bad "status not applicable no reason" "rc=$rc, got: $out"

p="$d/reasons.md"
mkplan "$p" \
  '- [-] **Step 1.1: a** Deferred: moved to the follow-up plan' \
  '- [~] **Step 1.2: b** Not applicable: no behaviour to test'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && case "$out" in *problem*) false ;; *) true ;; esac \
  && ok "status accepts parked steps that carry their reasons" \
  || bad "status reasons" "rc=$rc, got: $out"

p="$d/repeat.md"
mkplan "$p" '- [ ] **Step 1.1: a**' '- [ ] **Step 1.1: a again**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"problem: step 1.1 appears more than once"*) true ;; *) false ;; esac \
  && ok "status names an id that appears twice and exits non-zero" \
  || bad "status repeated id" "rc=$rc, got: $out"

# An open checkbox the parser cannot read as a step would be invisible to status, and ship's gate
# reads status: an old-style box and an indented step are both open work. mkplan's header is four
# lines, so the boxes are lines 6 to 11. GFM renders `*`, `+` and numbered task items as checkboxes
# too, and a box inside a quote is still one.
p="$d/unreadable.md"
mkplan "$p" '- [x] **Step 1.1: a**' '- [ ] **Finding 1: an old-style box**' '   - [ ] **Step 1.2: indented**' \
  '* [ ] **Step 1.3: a star bullet**' '+ [ ] **Step 1.4: a plus bullet**' \
  '1. [ ] **Step 1.5: a numbered item**' '> - [ ] **Step 1.6: inside a quote**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -ne 0 ] \
  && case "$out" in *"problem: line 6 is an open checkbox"*"problem: line 7 is an open checkbox"*"problem: line 8 is an open checkbox"*"problem: line 9 is an open checkbox"*"problem: line 10 is an open checkbox"*"problem: line 11 is an open checkbox"*) true ;; *) false ;; esac \
  && ok "status names each open checkbox it cannot read as a step and exits non-zero" \
  || bad "status unreadable checkbox" "rc=$rc, got: $out"

# A fence that never closes hides every step after it, so status would read an unfinished plan as
# done. It is named as a problem, with the line it opened on.
p="$d/unclosed.md"
mkplan "$p" '- [x] **Step 1.1: a**' '```bash' '- [ ] **Step 1.2: hidden**'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && case "$out" in *"problem: line 6 opens a fence that never closes"*) true ;; *) false ;; esac \
  && ok "status names a fence that never closes and exits non-zero" \
  || bad "status unclosed fence" "rc=$rc, got: $out"

# ---- status: the follow-up list of a plan that settles it -------------------------------------

# A plan whose header has `**Follow-ups:** settle` gets its follow-up list counted, and is not
# finished while an item is open. mkplan's header is four lines, so FU is line 5 of each plan.
FU='**Follow-ups:** settle'
T1='task 1: 1 done, 0 open, 0 deferred, 0 not applicable'
T2='task 1: 1 done, 1 open, 0 deferred, 0 not applicable'
p="$d/fu-open-done.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - open: should fix: a (x.sh)' '  - fixed: task 2; consider: b (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 1 open, 1 fixed, 0 declined, 0 deferred' \
  'problem: 1 follow-up is open')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status fails a finished plan with an open follow-up" \
  || bad "status follow-up open, plan done" "rc=$rc, got: $out"

p="$d/fu-open-two.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - open: should fix: a (x.sh)' '  - open: consider: b (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 2 open, 0 fixed, 0 declined, 0 deferred' \
  'problem: 2 follow-ups are open')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status names more than one open follow-up in the plural" \
  || bad "status follow-ups open, plural" "rc=$rc, got: $out"

p="$d/fu-open-unfinished.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up:' '  - open: should fix: a (x.sh)' '  - fixed: task 2; consider: b (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 1 open, 1 fixed, 0 declined, 0 deferred')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status passes an unfinished plan with an open follow-up" \
  || bad "status follow-up open, plan unfinished" "rc=$rc, got: $out"

p="$d/fu-settled.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - fixed: fix pass; should fix: a (x.sh)' '  - declined: a preference; consider: b (x.sh)' \
  '  - deferred: needs the vendor, Amina 2026-12-30; should fix: c (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 1 fixed, 1 declined, 1 deferred')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status passes a finished plan whose follow-ups are all settled" \
  || bad "status follow-ups settled" "rc=$rc, got: $out"

p="$d/fu-no-state.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up:' '  - should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 1 open, 0 fixed, 0 declined, 0 deferred')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status counts a follow-up with no state as open" \
  || bad "status follow-up with no state" "rc=$rc, got: $out"

# Only a consider can be declined, and that holds while a step is still open. The items are lines
# 13 and 14: the first has no rank, so it is treated as a should fix.
p="$d/fu-declined-rank.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up:' '  - declined: later; update the runbook' \
  '  - declined: not worth it; should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 0 open, 0 fixed, 2 declined, 0 deferred' \
  'problem: line 13 declines an item that is not a consider, which only the person can defer' \
  'problem: line 14 declines an item that is not a consider, which only the person can defer')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status refuses a declined follow-up that is not a consider, with a step still open" \
  || bad "status follow-up declined, not a consider" "rc=$rc, got: $out"

# A state with no detail: the items are lines 13 to 16, and the last one's detail is a tab.
p="$d/fu-no-detail.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up:' '  - declined: ; consider: a' '  - deferred: ; should fix: a' \
  '  - fixed: ; should fix: a' '  - deferred: '$'\t'' ; should fix: a'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 0 open, 1 fixed, 1 declined, 2 deferred' \
  'problem: line 13 is declined with no reason' \
  'problem: line 14 is deferred with no reason' \
  'problem: line 15 is fixed with nothing naming what fixed it' \
  'problem: line 16 is deferred with no reason')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status refuses a follow-up state with no detail, one of spaces and tabs included" \
  || bad "status follow-up state with no detail" "rc=$rc, got: $out"

# A `;` with nothing after it still ends the detail, so an empty detail before it is a problem. The
# items are lines 13 to 15; the last has no rank, so declining it is a problem of its own.
p="$d/fu-bare-semicolon.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up:' '  - fixed: task 2; should fix: a (x.sh)' '  - fixed: ;' '  - declined: ;'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 0 open, 2 fixed, 1 declined, 0 deferred' \
  'problem: line 14 is fixed with nothing naming what fixed it' \
  'problem: line 15 is declined with no reason' \
  'problem: line 15 declines an item that is not a consider, which only the person can defer')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status refuses a state whose detail is empty before a ; that nothing follows" \
  || bad "status follow-up state with a bare semicolon" "rc=$rc, got: $out"

# A rank straight after the state is the item's rank and no detail, so each such item is a problem.
# The items are lines 13 to 17.
p="$d/fu-rank-as-detail.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up:' '  - fixed: should fix: a' '  - deferred: should fix: a' '  - deferred: consider: a' \
  '  - declined: consider: a' '  - declined: should fix: a'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
for want in "13 is fixed with nothing naming what fixed it" "14 is deferred with no reason" \
            "15 is deferred with no reason" "16 is declined with no reason" "17 is declined with no reason
problem: line 17 declines an item that is not a consider, which only the person can defer"; do
  n="${want%% *}"
  [ "$rc" -eq 1 ] && [ "$(printf '%s\n' "$out" | grep "^problem: line $n ")" = "problem: line $want" ] \
    && ok "status reads a rank straight after the state as no detail, line $n" \
    || bad "status rank as detail, line $n" "rc=$rc, got: $out"
done

# The detail ends at the rank, not at its own first `; `: read short, this item would have no rank
# and would be refused as a declined should fix.
p="$d/fu-detail-semicolon.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - declined: a preference; not a standard; consider: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 0 fixed, 1 declined, 0 deferred')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status reads a follow-up detail that holds a semicolon up to the rank" \
  || bad "status follow-up detail with a semicolon" "rc=$rc, got: $out"

# Only the list is read.
p="$d/fu-none.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up: none'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 0 fixed, 0 declined, 0 deferred')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status counts an empty follow-up list, written as none" \
  || bad "status follow-up none" "rc=$rc, got: $out"

p="$d/fu-no-list.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- review-code: nothing blocking'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status prints no follow-ups line for a plan with no follow-up list" \
  || bad "status no follow-up list" "rc=$rc, got: $out"

p="$d/fu-fenced.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '```' '- follow-up:' \
  '  - open: should fix: a (x.sh)' '```'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status does not read a follow-up list inside a fence" \
  || bad "status fenced follow-up list" "rc=$rc, got: $out"

# A list outside the section is not counted. It and each state line under it are problems, since
# nothing else says they are not read.
p="$d/fu-outside.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '- follow-up:' '  - open: should fix: a (x.sh)' '' \
  '## Delivery' '' '- review-code: nothing blocking' '' '## Notes' '' '- follow-up:' \
  '  - open: should fix: b (x.sh)'
L='looks like the "- follow-up:" line and is not that line in the "## Delivery" section, so its list is not read'
I='is a follow-up item outside the follow-up list, which is not read'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' "problem: line 9 $L" "problem: line 10 $I" \
  "problem: line 18 $L" "problem: line 19 $I")"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status reports a follow-up list outside the Delivery section, and does not count it" \
  || bad "status follow-up list outside Delivery" "rc=$rc, got: $out"

p="$d/fu-list-ends.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - fixed: task 1; should fix: a (x.sh)' '- review-code round 1: 1 blocking' \
  '  - open: should fix: b (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 1 fixed, 0 declined, 0 deferred' \
  "problem: line 14 $I")"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status ends the follow-up list at the next line not indented under it, and reports an item after it" \
  || bad "status follow-up list end" "rc=$rc, got: $out"

# fumiss <name> <problem>... -- <line>...: a finished plan with the header line, whose lines after
# its step are these, gets exactly these problems, each `<line of the plan> <text>`, and exits 1, or
# 0 with none. The first of the lines is line 9.
fumiss() {
    local name="$1" got want=""; shift
    while [ "$1" != -- ]; do want="${want}problem: line $1"$'\n'; shift; done
    shift
    mkplan "$d/fumiss.md" "$FU" '' '- [x] **Step 1.1: a**' '' "$@"
    out="$("$KEEL" plan status "$d/fumiss.md" 2>&1)"; rc=$?
    got="$(printf '%s\n' "$out" | grep '^problem:')"
    [ "$got" = "${want%$'\n'}" ] && [ "$rc" -eq $((${#want} > 0)) ] \
      && ok "status: $name" || bad "status: $name" "rc=$rc, got: $out"
}
D='## Delivery'; F='- follow-up:'
E='is a follow-up list with no items; write "- follow-up: none" if there are none'
N='is a follow-up item indented under another item, which is not read'
H='looks like the "## Delivery" heading and is not it, so what it holds is not read'

# A state line the list does not hold is a problem wherever it is, whatever opens it.
fumiss "an item not indented under the list line is reported" "11 $I" "10 $E" -- \
  "$D" "$F" '- open: should fix: a (x)'
fumiss "a state line under an item with no bullet is reported" "12 $I" -- \
  "$D" "$F" '  - fixed: task 1; should fix: a (x)' '    open: should fix: b (x)'
fumiss "a state line in the list with no bullet is reported" "11 $I" "10 $E" -- "$D" "$F" '  open: should fix: b (x)'
fumiss "an item after an unindented line of text is reported" "12 $I" "10 $E" -- \
  "$D" "$F" 'Some text.' '  - open: should fix: a (x)'
fumiss "a bullet under a line of text beside the list is that line's" -- \
  "$D" 'Reviews:' '  - it read 3 files' '- follow-up: none' 'Reviews of the fix:' '  - it read 3 files' '  * and ran 2'
fumiss "a state line in another form under an item is reported" "12 $I" -- \
  "$D" "$F" '  - fixed: task 1; should fix: a (x)' '    - **Open:** should fix: b (x)'
fumiss "a bullet under a record after the list is that record's" -- \
  "$D" '- follow-up: none' 'Some text.' '- review-code: clean' '  - it read 3 files'
fumiss "a state with no rank in the section is reported" "11 $I" "12 $I" -- \
  "$D" '- review-code: clean' '  - open: a (x)' '- fixed: task 1'
fumiss "a state line outside the section needs a rank" -- \
  'fixed: the loop' '- declined: it is a preference' '- open: a question' "$D" '- follow-up: none'
fumiss "a settled state with a rank is reported outside the section" "9 $I" "10 $I" "11 $I" -- \
  '- fixed: task 1; should fix: a (x)' '- declined: no; consider: b (x)' '- deferred: no, A 2026-12-30; should fix: c (x)'

# A finished plan's empty list says it is empty, so a line under it that is no item in any form this
# reads cannot pass as none open. A plan still running may not have filled its list.
i=0
for s in '- fix the race (x)' '- [open] should fix: a' '- (open) should fix: a' '- open should fix: a' \
         '- opened: should fix: a' '- open - should fix - a' '' 'Some text.'; do
    i=$((i+1)); fumiss "a list with no items, form $i, is reported" "10 $E" -- "$D" "$F" "$s"
done
fumiss "a list with no items is reported beside one with items" \
  '11 has text after "- follow-up:" that is not "none"' "10 $E" -- \
  "$D" "$F" '- follow-up: see below' '  - fixed: task 1; should fix: a (x)'
mkplan "$p" "$FU" '' '- [ ] **Step 1.1: a**' '' "$D" '' "$F" '- fix the race (x)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && ! printf '%s\n' "$out" | grep -q '^problem:' \
  && ok "status reports no list with no items while a step is open" \
  || bad "status list with no items, step open" "rc=$rc, got: $out"
i=0
for s in '- open: should fix: a' '* open: consider: a' '+ open: should fix: a' '12. open: should fix: a' \
         '3) open: should fix: a' 'open: should fix: a' '      open: should fix: a' $'\topen:\tshould  fix: a' \
         '- Open: Should fix: a' '- **open:** should fix: a' '- **Open**: *consider*: a' '- - open: should fix: a' \
         '- [x] open: should fix: a' '• open: should fix: a' '### open: should-fix: a' '- open : consider : a'; do
    i=$((i+1)); fumiss "state line form $i outside the section is reported" "9 $I" -- "$s"
    fumiss "state line form $i before the list is reported" "10 $I" -- "$D" "$s" '- follow-up: none'
done
fumiss "a quoted or tabled state line is reported in the section only" "12 $I" "13 $I" -- \
  '> open: should fix: a' '| open: should fix: a |' "$D" '> - open: should fix: a' '| open: should fix: a |'

# With no state an item is open, so a rank alone is one too, but for a line that is an item's or a
# record's own text, and for a record's findings above the list.
fumiss "an unindented item with a rank and no state is reported" "10 $I" "13 $I" -- \
  "$D" '- should fix: a (x)' "$F" '  - fixed: task 1; should fix: b (x)' 'consider: c (x)'
fumiss "a bullet with a rank and no state under an item is reported" "12 $N" -- \
  "$D" "$F" '  - fixed: task 1; should fix: b (x)' '    - should fix: a (x)'
fumiss "a bullet with a rank and no state under a record after the list is reported" "13 $I" -- \
  "$D" "$F" '  - fixed: task 1; should fix: b (x)' '- review-code: 1 should fix' '  - should fix: a (x)'
fumiss "a record above the list may name its findings, and an item may wrap before its rank" -- \
  "$D" '- review-code: 1 should fix' '  - should fix: a (x)' "$F" '  - fixed: task 1;' '    should fix: b (x)'

# A line that opens with a backtick, or is inside a fence, is no state line.
fumiss "a state line that opens with a backtick, or in a fence, is no problem" -- \
  '- `open: should fix: a` is an item, and so is' '`open: should fix: a`.' '```' '- open: should fix: a' '- follow-up:' '## Delivery log' '```' '- say `open: should fix: a`' \
  "$D" '- `open: should fix: a` was quoted' '- follow-up: none'
fumiss "a backtick on the line above hides no item" "10 $I" "13 $I" -- \
  'A stray ` here.' 'open: should fix: a' "$D" '- review-code: a stray ` here' '  open: should fix: a' '- follow-up: none'
fumiss "a state line in quote marks or brackets is reported" "9 $I" "10 $I" "11 $I" -- \
  '- "open: should fix: a"' "- 'open: should fix: a'" '- (open: should fix: a)'
fumiss "prose that names a state or a rank is no problem" -- \
  'The run is' 'open: it goes on.' '- Fixed: each width waits.' '- it is open: should fix: is a rank' \
  '- opened: should fix: a' "$D" '- review-code round 1: nothing blocking, 2 should fix, 1 consider; fixed in 5688373' \
  '- follow-ups taken as tasks 4 and 5: all' '- the list is a' '  follow-up: of the record' '- follow-up: none'

# A near miss of the list line.
i=0
for s in '* follow-up:' '- Follow-up:' '- follow-ups:' '1. follow-up:' '- followup: none' '- follow up:' \
         'follow-up:' '- **Follow-up:**' '- follow-up (2):' '- follow-up' '-  follow-up:' '### Follow-ups' \
         '- follow-up : a' '  * follow-ups:' '> - follow-up:'; do
    i=$((i+1)); fumiss "list line near miss $i is reported" "10 $L" -- "$D" "$s"
done
fumiss "a list line outside the section is reported, and one with no list is not" "9 $L" -- \
  '- **Follow-ups:**' '- follow-up: none' '**Follow-up:** item 7' 'follow-up:' '## Follow-ups' '- follow-up'

# A near miss of the heading, where the plan has no heading that is it.
i=0
for s in '### Delivery' '# Delivery' '## Delivery log' '## delivery' '## DELIVERY' '##Delivery' '## Delivery:' \
         ' ## Delivery' '## **Delivery**' '## 5. Delivery'; do
    i=$((i+1)); fumiss "heading near miss $i is reported" "9 $H" -- "$s" '- review-code: clean'
    fumiss "heading near miss $i is no problem beside the heading" -- "$s" '- review-code: clean' "$D" '- follow-up: none'
done
mkplan "$p" "$FU" '' '- [ ] **Step 1.1: a**' '' '### Delivery guarantees' '' 'Each message arrives once.'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && ! printf '%s\n' "$out" | grep -q '^problem:' \
  && ok "status reports no near miss of the heading while a step is open" \
  || bad "status heading near miss, step open" "rc=$rc, got: $out"
fumiss "a heading that only holds the word is no problem" -- '### Task 2: Delivery' '## Deliverying' '## The delivery'
fumiss "a list under a near miss of the heading is reported whole" "11 $L" "12 $I" "9 $H" -- \
  '### Delivery' '' "$F" '  - open: should fix: a (x)'
fumiss "a CRLF near miss is read as its LF form" "10 $I" "9 $H" -- '## Delivery log'$'\r' '- open: should fix: a'$'\r'

# The install document gives each of these problems.
fdoc="$(tr '\n' ' ' < "$ROOT/docs/03-install-and-distribution.md" | tr -s ' ')"
for s in "$I" "$E" "$L" "$H" "$N"; do
    case "$fdoc" in *"\`problem: line <N> $s\`"*) true ;; *) false ;; esac \
      && ok "the install document gives: $s" || bad "the install document gives: $s" "it does not"
done

# Without the header line none of it is a problem.
mkplan "$p" '- [x] **Step 1.1: a**' '' '### Delivery' '' '* follow-up:' '- open: should fix: a (x)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$out" = "$(printf '%s\n' "$T1" 'next: none')" ] \
  && ok "status reports no line it did not read in a plan without the header line" \
  || bad "status unread lines, no header line" "rc=$rc, got: $out"

# A `- follow-up:` line with text after it that is not `none` is a problem at any time, and the
# items under it are still counted, so a malformed list cannot hide an open item.
p="$d/fu-trailing-done.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up: two items' \
  '  - open: should fix: a (x.sh)' '  - open: should fix: b (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 2 open, 0 fixed, 0 declined, 0 deferred' \
  'problem: line 11 has text after "- follow-up:" that is not "none"' \
  'problem: 2 follow-ups are open')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status reports text after - follow-up: that is not none, and still counts the items under it" \
  || bad "status follow-up line with trailing text" "rc=$rc, got: $out"

p="$d/fu-trailing-open.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up: see below' '  - fixed: task 2; should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 0 open, 1 fixed, 0 declined, 0 deferred' \
  'problem: line 12 has text after "- follow-up:" that is not "none"')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status reports text after - follow-up: with a step still open" \
  || bad "status follow-up line with trailing text, plan unfinished" "rc=$rc, got: $out"

# A `- follow-up:` line indented under another bullet is not a list keel reads, and says so.
p="$d/fu-nested.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- review-code: nothing blocking' \
  '  - follow-up:' '    - open: should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' \
  'problem: line 12 is a follow-up list nested under another item, which is not read' \
  "problem: line 13 $I")"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status reports a follow-up list nested under another item" \
  || bad "status nested follow-up list" "rc=$rc, got: $out"

# An item under `- follow-up: none` is a problem at any time, once for each, and is not counted, so
# a list that says it is empty cannot hide an open item. A line indented further than the first
# such item continues it.
p="$d/fu-none-item-done.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up: none' \
  '  - open: should fix: a (x.sh)' '    - a note on it' '  - fixed: task 1; should fix: b (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 0 fixed, 0 declined, 0 deferred' \
  'problem: line 12 is an item under "- follow-up: none"' \
  'problem: line 14 is an item under "- follow-up: none"')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status reports each item under - follow-up: none, and does not count it" \
  || bad "status item under follow-up: none" "rc=$rc, got: $out"

p="$d/fu-none-item-open.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' \
  '- follow-up: none' '  - open: should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 0 open, 0 fixed, 0 declined, 0 deferred' \
  'problem: line 13 is an item under "- follow-up: none"')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status reports an item under - follow-up: none with a step still open" \
  || bad "status item under follow-up: none, plan unfinished" "rc=$rc, got: $out"

p="$d/fu-none-alone.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up: none' \
  '- review-code round 1: nothing blocking' '  - it read 3 files'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 0 fixed, 0 declined, 0 deferred')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status reports no problem for - follow-up: none with nothing under it" \
  || bad "status follow-up: none alone" "rc=$rc, got: $out"

p="$d/fu-none-item-noheader.md"
mkplan "$p" '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up: none' \
  '  - open: should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status prints nothing for an item under - follow-up: none in a plan without the header line" \
  || bad "status item under follow-up: none, no header line" "rc=$rc, got: $out"

# A line indented further than the first item continues the item above it, a bullet included, unless
# the bullet's text starts with a state: then it is an item in the wrong place, and says so.
p="$d/fu-continued.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - fixed: task 2; should fix: a (x.sh)' '    - a note on it' '    * openly discussed' '    1. first'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 1 fixed, 0 declined, 0 deferred')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status reads a bullet indented under a follow-up item as its continuation" \
  || bad "status bullet under a follow-up item" "rc=$rc, got: $out"

hit=""
for h in '- open:' '- fixed:' '- declined:' '- deferred:' '* open:' '+ open:' '1. open:' '2) open:' "$(printf -- '-\topen:')"; do
  mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '## Delivery' '' '- follow-up:' \
    '  - fixed: task 2; should fix: a (x.sh)' "    $h should fix: x"
  out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
  want="$(printf '%s\n' "$T2" 'next: 1.2' 'follow-ups: 0 open, 1 fixed, 0 declined, 0 deferred' \
    'problem: line 14 is a follow-up item indented under another item, which is not read')"
  [ "$rc" -eq 1 ] && [ "$out" = "$want" ] || hit="$hit [$h] rc=$rc, got: $out"
done
[ -z "$hit" ] \
  && ok "status reports a bullet with a state indented under a follow-up item, whatever its marker" \
  || bad "status item nested under a follow-up item" "$hit"

# A bullet in the list's position that is not a `- ` line is not an item keel reads, and says so, the
# first line of the list included.
hit=""
for h in '*' '+' '1.' '2)' "$(printf -- '-\t')"; do
  mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
    "  $h open: should fix: a (x.sh)" '  - fixed: task 2; should fix: b (x.sh)' "  $h a finding"
  out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
  want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 1 fixed, 0 declined, 0 deferred' \
    'problem: line 12 is a bullet in the follow-up list that is not a "- " item, which is not read' \
    'problem: line 14 is a bullet in the follow-up list that is not a "- " item, which is not read')"
  [ "$rc" -eq 1 ] && [ "$out" = "$want" ] || hit="$hit [$h] rc=$rc, got: $out"
done
[ -z "$hit" ] \
  && ok "status reports a bullet in the follow-up list that is not a - item, whatever its marker" \
  || bad "status follow-up bullet with another marker" "$hit"

mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up: none' \
  '  * open: should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 0 fixed, 0 declined, 0 deferred' \
  'problem: line 12 is an item under "- follow-up: none"')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status reports a bullet of any marker under - follow-up: none" \
  || bad "status other bullet under follow-up: none" "rc=$rc, got: $out"

mkplan "$p" '- [x] **Step 1.1: a**' '' '## Delivery' '' '* follow-up notes' '  * open: a' '- follow-up:' \
  '  * open: should fix: a (x.sh)' '    - open: b'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$out" = "$(printf '%s\n' "$T1" 'next: none')" ] \
  && ok "status reports no such bullet in a plan without the header line" \
  || bad "status other bullet, no header line" "rc=$rc, got: $out"

# A should fix cannot be declined through the reason of a consider.
p="$d/fu-declined-both.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - declined: nope; consider: later; should fix: real finding'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 0 open, 0 fixed, 1 declined, 0 deferred' \
  'problem: line 12 declines an item that is not a consider, which only the person can defer')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status refuses a declined item whose text holds a should fix after a consider" \
  || bad "status declined consider holding a should fix" "rc=$rc, got: $out"

# The header line is read with any run of spaces or tabs before `settle`.
want="$(printf '%s\n' "$T1" 'next: none' 'follow-ups: 1 open, 0 fixed, 0 declined, 0 deferred' \
  'problem: 1 follow-up is open')"
p="$d/fu-header-blanks.md"; hit=""
for h in '**Follow-ups:**  settle' "$(printf '**Follow-ups:**\tsettle')"; do
  mkplan "$p" "$h" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
    '  - open: should fix: a (x.sh)'
  out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
  [ "$rc" -eq 1 ] && [ "$out" = "$want" ] || hit="$hit [$h] rc=$rc, got: $out"
done
[ -z "$hit" ] \
  && ok "status reads the Follow-ups header line with two spaces, or a tab, before settle" \
  || bad "status Follow-ups header with two spaces or a tab" "$hit"

# A plan with CRLF line endings reads as its LF form does.
p="$d/fu-crlf.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - open: should fix: a (x.sh)'
awk '{ printf "%s\r\n", $0 }' "$p" > "$p.crlf"
out="$("$KEEL" plan status "$p.crlf" 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] && [ "$("$KEEL" plan status "$p" 2>&1)" = "$want" ] \
  && ok "status reads the follow-up list of a plan with CRLF line endings as its LF form" \
  || bad "status follow-ups, CRLF" "rc=$rc, got: $out"

p="$d/fu-tab-item.md"
mkplan "$p" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  "$(printf '\t- open: should fix: a (x.sh)')"
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status counts a follow-up item indented with a tab" \
  || bad "status follow-up item indented with a tab" "rc=$rc, got: $out"

# The follow-ups line comes after the warn lines and before the problem lines, and changes neither.
p="$d/fu-warn.md"
mkplan "$p" "$FU" "$CK" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - open: should fix: a (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none' "$SW" \
  'warn: task 1 is the last task and carries no suite: note, so the plan-end suite run is not recorded' \
  'follow-ups: 1 open, 0 fixed, 0 declined, 0 deferred' 'problem: 1 follow-up is open')"
[ "$rc" -eq 1 ] && [ "$out" = "$want" ] \
  && ok "status puts the follow-ups line after the warn lines and before the problem lines" \
  || bad "status follow-ups after warn" "rc=$rc, got: $out"

# A plan without the header line is read as it was: its list is not a ledger.
p="$d/fu-no-header.md"
mkplan "$p" '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - open: should fix: a (x.sh)' '  - fixed: task 2; consider: b (x.sh)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' "$T1" 'next: none')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && ok "status leaves a plan without the Follow-ups header line unchanged" \
  || bad "status follow-ups without the header" "rc=$rc, got: $out"

n=0; hit=""
for f in "$ROOT"/docs/plans/*.md; do
  grep -q '^\*\*Follow-ups:\*\* settle' "$f" && continue
  n=$((n+1))
  "$KEEL" plan status "$f" 2>&1 | grep -qE '^follow-ups:|^problem:.*follow-up' && hit="$hit ${f##*/}"
done
[ "$n" -gt 0 ] && [ -z "$hit" ] \
  && ok "status prints nothing about follow-ups for a committed plan without the header line" \
  || bad "status committed plans without the header" "$n read, named follow-ups:$hit"

# ---- tick: one step, and only its line --------------------------------------------------------

p="$d/tick.md"
mkplan "$p" '- [x] **Step 1b.1: Write the failing test**' '- [ ] **Step 1b.2: Run it and watch it fail**' \
  '- [ ] **Step 1b.3: Write the minimal implementation**'
cp "$p" "$d/tick.before"
out="$("$KEEL" plan tick "$p" 1b.2 2>&1)"; rc=$?
want="$(sed 's/^- \[ \] \*\*Step 1b\.2: /- [x] **Step 1b.2: /' "$d/tick.before")"
[ "$rc" -eq 0 ] && [ "$(cat "$p")" = "$want" ] \
  && ok "tick marks one step done and changes no other line" \
  || bad "tick" "rc=$rc out=$out, plan now: $(cat "$p")"

p="$d/note.md"
mkplan "$p" '- [ ] **Step 3.1: Write the failing test**'
"$KEEL" plan tick "$p" 3.1 --note 'file already on disk on arrival, \t kept literally' >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 3.1: Write the failing test** Note: file already on disk on arrival, \t kept literally' "$p" \
  && ok "tick --note writes the note after the step's title, backslashes untouched" \
  || bad "tick --note" "rc=$rc, plan now: $(cat "$p")"

p="$d/missing.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/missing.before"
out="$("$KEEL" plan tick "$p" 9.9 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/missing.before" && case "$out" in *"no step 9.9"*) true ;; *) false ;; esac \
  && ok "tick on an id the plan does not hold changes nothing and names it" \
  || bad "tick missing id" "rc=$rc out=$out"

p="$d/again.md"
mkplan "$p" '- [x] **Step 1.1: a** Note: seen in the log'
cp "$p" "$d/again.before"
"$KEEL" plan tick "$p" 1.1 >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && cmp -s "$p" "$d/again.before" \
  && ok "tick on a step already done leaves it done, once, its note kept" \
  || bad "tick again" "rc=$rc, plan now: $(cat "$p")"

p="$d/twice.md"
mkplan "$p" '- [ ] **Step 1.1: a**' '- [ ] **Step 1.1: a again**'
cp "$p" "$d/twice.before"
out="$("$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/twice.before" && case "$out" in *"appears more than once"*) true ;; *) false ;; esac \
  && ok "tick refuses an id that names two steps" \
  || bad "tick repeated id" "rc=$rc out=$out"

p="$d/newline.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/newline.before"
"$KEEL" plan tick "$p" 1.1 --note "$(printf 'two\nlines')" >/dev/null 2>&1; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/newline.before" \
  && ok "tick refuses a note holding a newline, which would split the step's line" \
  || bad "tick newline note" "rc=$rc, plan now: $(cat "$p")"

# ---- tick: several ids under one lock ---------------------------------------------------------

p="$d/several.md"
mkplan "$p" '- [ ] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '- [ ] **Step 1.3: c**'
cp "$p" "$d/several.before"
out="$("$KEEL" plan tick "$p" 1.1 1.2 --note x 2>&1)"; rc=$?
want="$(sed -e 's/^- \[ \] \*\*Step 1\.1: a\*\*$/- [x] **Step 1.1: a** Note: x/' \
  -e 's/^- \[ \] \*\*Step 1\.2: b\*\*$/- [x] **Step 1.2: b** Note: x/' "$d/several.before")"
[ "$rc" -eq 0 ] && [ "$(cat "$p")" = "$want" ] && [ ! -e "$p.lock" ] \
  && ok "tick with several ids changes each, with the same note, and no other line" \
  || bad "tick several ids" "rc=$rc out=$out, plan now: $(cat "$p")"

p="$d/several-missing.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/several-missing.before"
out="$("$KEEL" plan tick "$p" 1.1 9.9 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/several-missing.before" \
  && case "$out" in *"no step 9.9"*) true ;; *) false ;; esac \
  && ok "tick with an unknown id among several changes nothing and names it" \
  || bad "tick several ids, one missing" "rc=$rc out=$out, plan now: $(cat "$p")"

# Ids reach awk one a line, so an argument holding a newline would be split into two ids and tick
# both steps; it must be refused as not one id.
p="$d/several-newline.md"
mkplan "$p" '- [ ] **Step 1.1: a**' '- [ ] **Step 1.2: b**'
cp "$p" "$d/several-newline.before"
out="$("$KEEL" plan tick "$p" "$(printf '1.1\n1.2')" 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/several-newline.before" \
  && case "$out" in *"an id must be one line"*) true ;; *) false ;; esac \
  && ok "tick refuses an id holding a newline as not one id and changes nothing" \
  || bad "tick newline id" "rc=$rc out=$out, plan now: $(cat "$p")"

help="$("$KEEL" --help 2>&1)"
case "$help" in
  *'plan tick <plan> <id> [<id> ...]'*) ok "keel --help lists plan tick with several ids" ;;
  *) bad "help" "keel --help does not list 'plan tick <plan> <id> [<id> ...]'" ;;
esac
grep -qF -e 'keel plan tick <plan> <id> [<id> ...]' "$ROOT/docs/03-install-and-distribution.md" \
  && ok "the install document's usage line shows several ids" \
  || bad "doc usage" \
       "docs/03-install-and-distribution.md lacks 'keel plan tick <plan> <id> [<id> ...]'"

# A tick that cannot write the plan must fail: reporting success would leave the step unticked while
# the caller moves on. Root can write a read-only file, so the case is skipped there.
if [ "$(id -u)" -eq 0 ]; then
  printf '  SKIP  %s\n' "tick on a plan it cannot write exits non-zero and leaves it as it was (root)"
else
  p="$d/readonly.md"
  mkplan "$p" '- [ ] **Step 1.1: a**'
  cp "$p" "$d/readonly.before"
  chmod 444 "$p"; "$KEEL" plan tick "$p" 1.1 >/dev/null 2>&1; rc=$?; chmod 644 "$p"
  [ "$rc" -ne 0 ] && cmp -s "$p" "$d/readonly.before" \
    && ok "tick on a plan it cannot write exits non-zero and leaves it as it was" \
    || bad "tick read-only plan" "rc=$rc, plan now: $(cat "$p")"
fi

# A CRLF plan keeps its line endings: the note goes before the line's CR, or the CR would sit in the
# middle of the line and the note would follow it.
p="$d/crlf.md"
printf '# A plan\r\n\r\n### Task 1: a task\r\n\r\n- [ ] **Step 1.1: a**\r\n' > "$p"
"$KEEL" plan tick "$p" 1.1 --note 'seen' >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && [ "$(grep -cxF -e "- [x] **Step 1.1: a** Note: seen$(printf '\r')" "$p")" -eq 1 ] \
  && ok "tick on a CRLF plan keeps the note before the line's CR" \
  || bad "tick CRLF plan" "rc=$rc, plan now: $(od -c "$p")"

# A step inside a fenced block is an example, never a step, so tick passes over it: ticking it
# would rewrite the example, and counting it would make the real step's id look repeated.
p="$d/fenced.md"
mkplan "$p" '- [ ] **Step 1.1: real**' '```markdown' '- [ ] **Step 1.1: an example**' '```'
"$KEEL" plan tick "$p" 1.1 >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 1.1: real**' "$p" \
  && grep -qxF -e '- [ ] **Step 1.1: an example**' "$p" \
  && ok "tick never ticks a step inside a fenced example" \
  || bad "tick fenced example" "rc=$rc, plan now: $(cat "$p")"

# ---- tick: park a step, only with its reason --------------------------------------------------

p="$d/defer.md"
mkplan "$p" '- [ ] **Step 6.2: Commit**'
"$KEEL" plan tick "$p" 6.2 --defer 'moved to the follow-up plan' >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [-] **Step 6.2: Commit** Deferred: moved to the follow-up plan' "$p" \
  && ok "tick --defer parks the step with its reason" \
  || bad "tick --defer" "rc=$rc, plan now: $(cat "$p")"

p="$d/na.md"
mkplan "$p" '- [ ] **Step 4.2: Run it and watch it fail**'
"$KEEL" plan tick "$p" 4.2 --not-applicable 'no behaviour to test' >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [~] **Step 4.2: Run it and watch it fail** Not applicable: no behaviour to test' "$p" \
  && ok "tick --not-applicable parks the step with its reason" \
  || bad "tick --not-applicable" "rc=$rc, plan now: $(cat "$p")"

p="$d/defer-bare.md"
mkplan "$p" '- [ ] **Step 6.2: Commit**'
cp "$p" "$d/defer-bare.before"
out="$("$KEEL" plan tick "$p" 6.2 --defer 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/defer-bare.before" && case "$out" in *"a reason is required"*) true ;; *) false ;; esac \
  && ok "tick --defer with no reason changes nothing and says one is required" \
  || bad "tick --defer bare" "rc=$rc out=$out"

p="$d/undefer.md"
mkplan "$p" '- [-] **Step 6.2: Commit** Deferred: moved to the follow-up plan'
"$KEEL" plan tick "$p" 6.2 >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 6.2: Commit**' "$p" \
  && ok "ticking a deferred step done drops its deferral reason" \
  || bad "tick undefer" "rc=$rc, plan now: $(cat "$p")"

# A reason that starts with a blank is refused, since status reads it as no reason: tick must not
# write a line that status then flags.
p="$d/defer-blank.md"
mkplan "$p" '- [ ] **Step 6.2: Commit**'
cp "$p" "$d/defer-blank.before"
out="$("$KEEL" plan tick "$p" 6.2 --defer ' ' 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/defer-blank.before" && case "$out" in *"a reason is required"*) true ;; *) false ;; esac \
  && ok "tick --defer with a reason that is only a space changes nothing and says one is required" \
  || bad "tick --defer blank" "rc=$rc out=$out"

# A not-applicable step needs its reason as much as a deferred one: without it, it reads as
# forgotten.
p="$d/na-bare.md"
mkplan "$p" '- [ ] **Step 4.2: Run it and watch it fail**'
cp "$p" "$d/na-bare.before"
out="$("$KEEL" plan tick "$p" 4.2 --not-applicable 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/na-bare.before" && case "$out" in *"a reason is required"*) true ;; *) false ;; esac \
  && ok "tick --not-applicable with no reason changes nothing and says one is required" \
  || bad "tick --not-applicable bare" "rc=$rc out=$out"

# Ticking a not-applicable step done drops its reason, as for a deferred one: the reason no longer
# describes a step that was done.
p="$d/un-na.md"
mkplan "$p" '- [~] **Step 4.2: Run it and watch it fail** Not applicable: no behaviour to test'
"$KEEL" plan tick "$p" 4.2 >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 4.2: Run it and watch it fail**' "$p" \
  && ok "ticking a not-applicable step done drops its reason" \
  || bad "tick un-not-applicable" "rc=$rc, plan now: $(cat "$p")"

# Parking replaces anything after the title, a note included: the note described the step as done,
# which it no longer is.
p="$d/park-note.md"
mkplan "$p" '- [x] **Step 3.1: a** Note: file was on disk'
"$KEEL" plan tick "$p" 3.1 --defer 'moved to the follow-up plan' >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [-] **Step 3.1: a** Deferred: moved to the follow-up plan' "$p" \
  && ok "parking a step replaces its note with the reason" \
  || bad "tick park over note" "rc=$rc, plan now: $(cat "$p")"

# A title may hold `**`, as a glob does: the title ends at the `**` that ends the line or opens a
# note or reason, or parking would rewrite the rest of the title as if it were a tail.
p="$d/glob-title.md"
mkplan "$p" '- [ ] **Step 1.1: Run `**/*.md` glob**'
"$KEEL" plan tick "$p" 1.1 --defer later >/dev/null 2>&1; rc=$?
out="$("$KEEL" plan status "$p" 2>&1)"; src=$?
[ "$rc" -eq 0 ] && [ "$src" -eq 0 ] \
  && grep -qxF -e '- [-] **Step 1.1: Run `**/*.md` glob** Deferred: later' "$p" \
  && ok "parking a step whose title holds ** keeps the whole title" \
  || bad "tick park glob title" "rc=$rc status rc=$src out=$out, plan now: $(cat "$p")"

p="$d/glob-note.md"
mkplan "$p" '- [ ] **Step 1.1: Run `**/*.md` glob**'
"$KEEL" plan tick "$p" 1.1 --note seen >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 1.1: Run `**/*.md` glob** Note: seen' "$p" \
  && ok "a done tick with a note on a title that holds ** keeps the whole title" \
  || bad "tick note glob title" "rc=$rc, plan now: $(cat "$p")"

# A tail that opens no note or reason still ends the title at the first **, so a parked step whose
# reason lacks its prefix stays a step and is flagged, rather than vanishing from the gate.
p="$d/bad-tail.md"
mkplan "$p" '- [x] **Step 1.1: a**' '- [-] **Step 1.2: b** moved to later' \
  '- [x] **Step 1.3: c** (seen)'
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 1 ] \
  && case "$out" in *"problem: step 1.2 is deferred with no reason"*) true ;; *) false ;; esac \
  && ok "status flags a parked step whose tail is not a reason" \
  || bad "status bad tail" "rc=$rc, got: $out"

# ---- a plan without step ids --------------------------------------------------------------------

# A committed plan written before the ids, read only.
old="$ROOT/docs/plans/2026-09-27-push-scan-reads-pushed-commits.md"
out="$("$KEEL" plan status "$old" 2>&1)"; rc=$?
[ "$rc" -eq 3 ] && case "$out" in *unaddressable*) true ;; *) false ;; esac \
  && ok "status reports a plan without step ids as unaddressable, exit 3" \
  || bad "status unaddressable" "rc=$rc, got: $out"

p="$d/old.md"
mkplan "$p" '- [ ] **Step 1: Write the failing test**' '- [ ] **Step 2: Run it and watch it fail**'
cp "$p" "$d/old.before"
out="$("$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -eq 3 ] && cmp -s "$p" "$d/old.before" && case "$out" in *unaddressable*) true ;; *) false ;; esac \
  && ok "tick on a plan without step ids changes nothing, says so, and exits 3" \
  || bad "tick unaddressable" "rc=$rc out=$out"

# An unclosed fence hides the steps after it, so the plan is reported for its fence, not as id-less:
# calling it id-less sends the reader to hand-check lines that render as a code block.
p="$d/unclosed-only.md"
printf '# P\n\n```bash\n- [ ] **Step 1.1: a**\n' > "$p"
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && case "$out" in *"problem: line 3 opens a fence that never closes"*) true ;; *) false ;; esac \
  && case "$out" in *unaddressable*) false ;; *) true ;; esac \
  && ok "status on a plan whose only step follows an unclosed fence reports the fence, exit 1" \
  || bad "status unclosed fence, no steps" "rc=$rc, got: $out"

# Tick on the same plan names the fence too, for the same reason, and changes nothing.
cp "$p" "$d/unclosed-only.before"
out="$("$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && cmp -s "$p" "$d/unclosed-only.before" \
  && case "$out" in *"fence that never closes"*) true ;; *) false ;; esac \
  && case "$out" in *unaddressable*) false ;; *) true ;; esac \
  && ok "tick on a plan whose only step follows an unclosed fence changes nothing and names it" \
  || bad "tick unclosed fence, no steps" "rc=$rc out=$out"

# ---- tick: concurrent ticks all land ------------------------------------------------------------

# Twenty ticks on one plan, started together. Without a lock each reads the plan before the others
# write it and drops their changes, so every tick landing shows the lock held each in turn.
# The lock must not rest on mkdir: uutils mkdir, as Ubuntu 26.04 ships it, can report success to two
# processes racing to create one path, so both would hold the lock. A shim mkdir that exits 0 and
# creates nothing, as that race can, is first on PATH for the ticks alone, so a lock taken with
# mkdir lets them collide.
p="$d/batch.md"
{ printf '# A plan\n\n'; i=1; while [ "$i" -le 20 ]; do printf -- '- [ ] **Step 1.%s: a step**\n' "$i"; i=$((i+1)); done; } > "$p"
shim="$d/shim-mkdir"
mkdir "$shim"
printf '%s\n' '#!/bin/sh' 'exit 0' > "$shim/mkdir"
chmod 755 "$shim/mkdir"
i=1
# Their errors are kept, so a failure names its cause: one on CI showed only a count.
# The lock trace is kept too, because a timestamp is too coarse to order a race and the trace's line
# order is: the failure seen twice on Linux CI was never reproduced locally.
while [ "$i" -le 20 ]; do
  PATH="$shim:$PATH" KEEL_PLAN_LOCK_TRACE="$d/batch.trace" \
    "$KEEL" plan tick "$p" "1.$i" >/dev/null 2>>"$d/batch.err" &
  i=$((i+1))
done
wait
n="$(grep -c '^- \[x\] \*\*Step 1\.' "$p")"
# A waiter that sees the lock change hands between its failed create and its look keeps waiting,
# so no tick reports the lock as one it cannot create.
# Nor does a waiter that reads a holder's pid just as it releases report that holder as not running.
[ "$n" -eq 20 ] && [ ! -e "$p.lock" ] && ! grep -q 'cannot create' "$d/batch.err" \
  && ! grep -q 'not running' "$d/batch.err" \
  && ok "twenty ticks started together all land, and the lock is gone after" \
  || bad "concurrent ticks" "$n/20 landed; lock left: $([ -e "$p.lock" ] && echo yes || echo no); \
errors: $(sort "$d/batch.err" | uniq -c | tr '\n' ' '); \
trace: $(tr '\n' ';' < "$d/batch.trace" 2>&1)"

# A busy queue is not a stale lock: a waiter counts its polls only behind one holder, so it lands
# however many it waited behind. A shim sleep stands in for the clock, one call a poll, so a loaded
# machine cannot stretch the count: every 30th call writes a new holder's pid, as a queue would,
# and the 150th releases the lock, past the 100 polls a waiter gives one holder. Without
# KEEL_TEST_ROTATE it only counts, a holder that never changes. The holders' pids are those of
# running processes, five backgrounded sleeps, since a dead holder ends the wait at once; they are
# killed after the lock cases. With KEEL_TEST_FLIP the shim instead releases the lock on even calls
# and gives it to a running holder on odd ones, until the 150th call releases it for good. It
# raises its own soft file size limit first, so it can write under a tick's limit of 0.
sl="$d/sleepshim"
mkdir "$sl"
# Resolved before PATH holds the shim, or the shim finds itself and never sleeps.
real_sleep="$(command -v sleep)"
holders=""
i=1
while [ "$i" -le 5 ]; do
  "$real_sleep" 1000 >/dev/null 2>&1 &
  holders="$holders $!"
  i=$((i + 1))
done
# However the run ends they are stopped: an EXIT trap kills them, and INT and TERM end the run
# through it. It is cleared once the lock cases have stopped them, so it never kills a reused pid.
trap 'kill $holders 2>/dev/null' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# shellcheck disable=SC2016  # the shim's own variables, expanded when it runs
printf '%s\n' '#!/bin/sh' 'ulimit -S -f unlimited 2>/dev/null' \
  'n=0; [ -f "$KEEL_TEST_POLLS" ] && read -r n < "$KEEL_TEST_POLLS"' \
  'n=$((n + 1)); echo "$n" > "$KEEL_TEST_POLLS"' \
  'if [ -n "$KEEL_TEST_ROTATE" ] && [ $((n % 30)) -eq 0 ]; then' \
  '  set -- $KEEL_TEST_HOLDERS; shift $((n / 30 - 1)); echo "$1" > "$KEEL_TEST_LOCK"; fi' \
  'if [ -n "$KEEL_TEST_ROTATE" ] && [ "$n" -ge 150 ]; then rm -f "$KEEL_TEST_LOCK"; fi' \
  'if [ -n "$KEEL_TEST_FLIP" ] && [ "$n" -lt 150 ] && [ $((n % 2)) -eq 1 ]; then' \
  '  set -- $KEEL_TEST_HOLDERS; echo "$1" > "$KEEL_TEST_LOCK"; else' \
  '  [ -z "$KEEL_TEST_FLIP" ] || rm -f "$KEEL_TEST_LOCK"; fi' \
  'exec "$KEEL_TEST_SLEEP" 0.01' > "$sl/sleep"
chmod 755 "$sl/sleep"
p="$d/queue.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
echo 1 > "$p.lock"
out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/queue.polls" \
  KEEL_TEST_LOCK="$p.lock" KEEL_TEST_HOLDERS="$holders" KEEL_TEST_ROTATE=1 \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 1.1: a**' "$p" && [ ! -e "$p.lock" ] \
  && ok "a tick behind a lock changing hands waits for it, past 100 polls" \
  || bad "queued tick" "rc=$rc out=$out"

# "cannot create" counts only polls in a row that found nothing at the lock's path, so a held poll
# resets it. Under a soft file size limit of 0, with SIGXFSZ ignored, every create's pid write fails
# and leaves nothing, while the shim holds the lock on odd calls and releases it on even ones, then
# for good at its 150th. Without the reset the tick gives up near call 175; with it, after call 249,
# 100 polls after the release, while the 75 held polls stay short of the held limit.
p="$d/flip.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/flip.before"
out="$(trap '' XFSZ; ulimit -S -f 0; PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" \
  KEEL_TEST_POLLS="$d/flip.polls" KEEL_TEST_LOCK="$p.lock" KEEL_TEST_HOLDERS="$holders" \
  KEEL_TEST_FLIP=1 "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/flip.before" && [ ! -e "$p.lock" ] && [ ! -L "$p.lock" ] \
  && [ "$(cat "$d/flip.polls" 2>/dev/null || echo 0)" -ge 249 ] \
  && case "$out" in *"cannot create"*) true ;; *) false ;; esac \
  && ! printf '%s\n' "$out" | grep -qxE '[0-9]+' \
  && ok "a lock held and absent in turn is called uncreatable only after 100 absent polls in a row" \
  || bad "lock held and absent in turn" "rc=$rc polls=$(cat "$d/flip.polls" 2>&1) out=$out"

# A holder that is not running on this machine, as a killed tick leaves its lock, ends the wait at
# once: the tick names the lock and the pid, says to remove it, and changes nothing. A finished
# background job's pid stands in for the killed tick's.
"$real_sleep" 0 &
dead=$!
wait "$dead"
p="$d/dead.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/dead.before"
echo "$dead" > "$p.lock"
out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/dead.polls" \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/dead.before" && [ "$(cat "$p.lock" 2>/dev/null)" = "$dead" ] \
  && [ "$(cat "$d/dead.polls" 2>/dev/null || echo 0)" -le 1 ] \
  && case "$out" in *"$dead"*"not running on this machine"*"rm -f $p.lock"*) true ;; *) false ;; esac \
  && ok "a tick behind a holder that is not running names it at once, and changes nothing" \
  || bad "dead holder" "rc=$rc polls=$(cat "$d/dead.polls" 2>&1) out=$out"
rm -f "$p.lock"

# Without a ps that answers, a holder kill -0 cannot reach is not judged dead, since kill -0 also
# fails for another user's running process: a shim ps that exits 127, as a missing one does, leaves
# the tick waiting the full 100 polls behind the dead pid.
psshim="$d/psshim"
mkdir "$psshim"
printf '%s\n' '#!/bin/sh' 'exit 127' > "$psshim/ps"
chmod 755 "$psshim/ps"
p="$d/nops.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/nops.before"
echo "$dead" > "$p.lock"
out="$(PATH="$psshim:$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/nops.polls" \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/nops.before" && [ "$(cat "$d/nops.polls" 2>&1)" = 99 ] \
  && case "$out" in *"is held"*"rm -f $p.lock"*) true ;; *) false ;; esac \
  && case "$out" in *"not running"*) false ;; *) true ;; esac \
  && ok "a tick whose ps does not answer waits the full 100 polls behind a dead pid" \
  || bad "no ps" "rc=$rc polls=$(cat "$d/nops.polls" 2>&1) out=$out"
rm -f "$p.lock"

# A ps whose -p does not work, exiting 1 for every pid as a ps without -p would, is not trusted to
# judge a holder dead: a shim ps exits 1 even for the tick's own pid, so the tick waits the full 100
# polls behind the dead pid.
psbad="$d/psbad"
mkdir "$psbad"
printf '%s\n' '#!/bin/sh' 'exit 1' > "$psbad/ps"
chmod 755 "$psbad/ps"
p="$d/badps.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/badps.before"
echo "$dead" > "$p.lock"
out="$(PATH="$psbad:$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/badps.polls" \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/badps.before" && [ "$(cat "$d/badps.polls" 2>&1)" = 99 ] \
  && case "$out" in *"is held"*"rm -f $p.lock"*) true ;; *) false ;; esac \
  && case "$out" in *"not running"*) false ;; *) true ;; esac \
  && ok "a tick whose ps -p exits 1 for its own pid waits the full 100 polls behind a dead pid" \
  || bad "ps -p not working" "rc=$rc polls=$(cat "$d/badps.polls" 2>&1) out=$out"
rm -f "$p.lock"

# A running holder is waited on the full 100 polls, whether kill -0 reaches it (a backgrounded
# sleep) or refuses it with EPERM, as for pid 1 to a user other than root, where ps -p finds it.
for holder in "${holders# }" 1; do
  holder="${holder%% *}"
  p="$d/live-$holder.md"
  mkplan "$p" '- [ ] **Step 1.1: a**'
  cp "$p" "$d/live-$holder.before"
  echo "$holder" > "$p.lock"
  out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/live-$holder.polls" \
    "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
  [ "$rc" -ne 0 ] && cmp -s "$p" "$d/live-$holder.before" \
    && [ "$(cat "$d/live-$holder.polls" 2>&1)" = 99 ] \
    && case "$out" in *"is held"*"rm -f $p.lock"*) true ;; *) false ;; esac \
    && case "$out" in *"not running"*) false ;; *) true ;; esac \
    && ok "a tick behind running holder pid $holder waits the full 100 polls" \
    || bad "live holder $holder" "rc=$rc polls=$(cat "$d/live-$holder.polls" 2>&1) out=$out"
  rm -f "$p.lock"
done

# An empty lock, as a tick killed between creating it and writing its pid leaves it, counts as one
# holder: the tick gives up after 100 polls, naming the lock, and changes nothing.
p="$d/noowner.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/noowner.before"
: > "$p.lock"
out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/noowner.polls" \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/noowner.before" && case "$out" in *"$p.lock"*) true ;; *) false ;; esac \
  && ok "tick facing a lock with no owner gives up naming it, and changes nothing" \
  || bad "lock with no owner" "rc=$rc out=$out"
rm -f "$p.lock"
# The limit is 100 polls behind one holder, with a sleep between each, so the shim counts 99.
[ "$(cat "$d/noowner.polls" 2>&1)" = 99 ] \
  && ok "a tick behind one holder gives up after exactly 100 polls" \
  || bad "poll limit" "sleeps counted: $(cat "$d/noowner.polls" 2>&1)"

# Anything already at the lock's path is a held lock, not only a regular file: set -C refuses only
# a regular file, so a symlink to /dev/null would let every tick take the lock at once.
p="$d/symlink.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/symlink.before"
ln -s /dev/null "$p.lock"
out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/symlink.polls" \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/symlink.before" && [ -L "$p.lock" ] \
  && case "$out" in *"$p.lock"*) true ;; *) false ;; esac \
  && ok "tick facing a symlink at the lock's path gives up naming it, and changes nothing" \
  || bad "symlink lock" "rc=$rc out=$out"
rm -f "$p.lock"

# A FIFO at the lock's path is held too, and the waiter never opens it, which would block the tick.
# The tick runs in the background and is killed if it has not given up within a minute.
p="$d/fifo.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/fifo.before"
mkfifo "$p.lock"
PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/fifo.polls" \
  "$KEEL" plan tick "$p" 1.1 >"$d/fifo.out" 2>&1 &
fpid=$!
i=0
while kill -0 "$fpid" 2>/dev/null && [ "$i" -lt 600 ]; do "$real_sleep" 0.1; i=$((i + 1)); done
kill "$fpid" 2>/dev/null && hung=yes || hung=no
wait "$fpid"; rc=$?
out="$(cat "$d/fifo.out")"
[ "$hung" = no ] && [ "$rc" -ne 0 ] && cmp -s "$p" "$d/fifo.before" \
  && case "$out" in *"$p.lock"*) true ;; *) false ;; esac \
  && ok "tick facing a FIFO at the lock's path gives up naming it, without blocking on it" \
  || bad "FIFO lock" "hung=$hung rc=$rc out=$out"
rm -f "$p.lock"

# A create that keeps failing with no lock there is not a held lock, even in a writable directory:
# a lock name one past the longest a file name can be fails every create, and nothing is left.
p="$d/$(printf '%0248d' 0).md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/longname.before"
out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/longname.polls" \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/longname.before" && [ ! -e "$p.lock" ] && [ ! -L "$p.lock" ] \
  && case "$out" in *"cannot create"*) true ;; *) false ;; esac \
  && case "$out" in *"is held"*) false ;; *) true ;; esac \
  && ok "tick whose lock cannot be created in a writable directory says so, not that it is held" \
  || bad "lock create fails, nothing there" "rc=$rc out=$out"
rm -f "$p"

# A create that succeeds with a pid write that fails, as on a full disk, leaves no empty lock that
# would read as held: the tick removes what it made and says the lock cannot be created. A file
# size limit of 0, with SIGXFSZ ignored so the write fails rather than killing the tick, stands in
# for the full disk; the plan is written before the limit is set, and the shim counts its polls
# into /dev/null, which the limit does not reach.
p="$d/nopid.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/nopid.before"
out="$(trap '' XFSZ; ulimit -f 0; PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" \
  KEEL_TEST_POLLS=/dev/null "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/nopid.before" && [ ! -e "$p.lock" ] && [ ! -L "$p.lock" ] \
  && case "$out" in *"cannot create"*) true ;; *) false ;; esac \
  && ! printf '%s\n' "$out" | grep -qxE '[0-9]+' \
  && ok "tick whose pid cannot be written leaves no lock and says it cannot be created" \
  || bad "pid write fails" "rc=$rc lock left: $([ -e "$p.lock" ] && echo yes || echo no) out=$out"
rm -f "$p.lock"

# A directory at the lock's path, as an older keel leaves it, is a held lock: the tick gives up
# after 100 polls with the command that removes a directory.
p="$d/olddir.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/olddir.before"
mkdir "$p.lock"
out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/olddir.polls" \
  "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/olddir.before" \
  && case "$out" in *"rm -r $p.lock"*) true ;; *) false ;; esac \
  && ok "tick facing a directory lock from an older keel gives up naming it, and changes nothing" \
  || bad "directory lock" "rc=$rc out=$out"
rmdir "$p.lock"

# A lock whose holder is still running: the tick waits, then names the lock and changes nothing.
# The holder is one of the running sleeps, since a made-up pid may name no process at all.
p="$d/stale.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/stale.before"
echo "${holders##* }" > "$p.lock"
out="$("$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -ne 0 ] && cmp -s "$p" "$d/stale.before" && case "$out" in *"rm -f $p.lock"*) true ;; *) false ;; esac \
  && ok "tick facing a held lock gives up naming it, and changes nothing" \
  || bad "stale lock" "rc=$rc out=$out"
rm -f "$p.lock"

# A lock that cannot be created is not a lock that is held: waiting ten seconds and then blaming a
# killed tick sends the reader after a lock that does not exist. The shim sleep leaves a
# file if it polls at all. Root can write any directory.
if [ "$(id -u)" -eq 0 ]; then
  printf '  SKIP  %s\n' "tick that cannot create its lock fails at once, saying so (root)"
else
  mkdir "$d/rodir"
  p="$d/rodir/plan.md"
  mkplan "$p" '- [ ] **Step 1.1: a**'
  cp "$p" "$d/rodir.before"
  chmod 555 "$d/rodir"
  out="$(PATH="$sl:$PATH" KEEL_TEST_SLEEP="$real_sleep" KEEL_TEST_POLLS="$d/rodir.polls" \
    "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
  chmod 755 "$d/rodir"
  [ "$rc" -ne 0 ] && cmp -s "$p" "$d/rodir.before" && [ ! -e "$d/rodir.polls" ] \
    && case "$out" in *"cannot create"*) true ;; *) false ;; esac \
    && case "$out" in *"is held"*) false ;; *) true ;; esac \
    && ok "tick that cannot create its lock fails at once, saying so" \
    || bad "lock cannot be created" "rc=$rc polls=$(cat "$d/rodir.polls" 2>/dev/null || echo 0) out=$out"
fi

# A tick removes only the lock it holds: once released, another tick may hold it. A shim rm has
# another holder take the lock right after the tick's own release, so a second removal would show.
# Only a call naming the lock is touched; any other rm, such as the tick's temporary file, is the
# real one, resolved before PATH holds the shim.
real_rm="$(command -v rm)"
shim="$d/shim"
mkdir "$shim"
printf '%s\n' '#!/bin/sh' 'lock=""; for a; do [ "$a" = "$KEEL_TEST_LOCK" ] && lock=1; done' \
  '"$KEEL_TEST_RM" "$@" || exit $?' '[ -n "$lock" ] || exit 0' '[ -e "$KEEL_TEST_MARK" ] && exit 0' \
  ': > "$KEEL_TEST_MARK"' 'echo 999 > "$KEEL_TEST_LOCK"' > "$shim/rm"
chmod 755 "$shim/rm"
p="$d/relock.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
PATH="$shim:$PATH" KEEL_TEST_RM="$real_rm" KEEL_TEST_LOCK="$p.lock" KEEL_TEST_MARK="$d/mark" \
  "$KEEL" plan tick "$p" 1.1 >/dev/null 2>&1; rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 1.1: a**' "$p" && [ -f "$p.lock" ] \
  && ok "a tick removes only the lock it holds" \
  || bad "tick removes only its lock" "rc=$rc, lock left: $([ -f "$p.lock" ] && echo yes || echo no)"
rm -f "$p.lock"

# A tick releases the lock only while it still holds the tick's pid: one removed or taken while
# held is left as it is, and the tick says so and fails, since its write was not exclusive. A shim
# mktemp has another holder take the lock while the tick holds it, then runs the real mktemp, so
# the tick releases through plan_unlock, or with no real mktemp named exits 1, so the tick dies and
# its EXIT trap releases.
real_mktemp="$(command -v mktemp)"
shim="$d/shim-takelock"
mkdir "$shim"
printf '%s\n' '#!/bin/sh' 'echo 999 > "$KEEL_TEST_LOCK"' \
  '[ -n "$KEEL_TEST_MKTEMP" ] && exec "$KEEL_TEST_MKTEMP" "$@"' 'exit 1' > "$shim/mktemp"
chmod 755 "$shim/mktemp"
for how in unlock exit; do
  real=""; [ "$how" = unlock ] && real="$real_mktemp"
  p="$d/taken-$how.md"
  mkplan "$p" '- [ ] **Step 1.1: a**'
  out="$(PATH="$shim:$PATH" KEEL_TEST_LOCK="$p.lock" KEEL_TEST_MKTEMP="$real" \
    "$KEEL" plan tick "$p" 1.1 2>&1 >/dev/null)"; rc=$?
  [ "$rc" -ne 0 ] && [ "$(cat "$p.lock" 2>/dev/null)" = 999 ] \
    && case "$out" in *"$p.lock"*"no longer this tick's"*"if this tick wrote the plan, the write was \
not exclusive"*) true ;; *) false ;; esac \
    && ok "a tick whose lock was taken while held leaves it and fails, saying so ($how)" \
    || bad "lock taken while held ($how)" "rc=$rc lock: $(cat "$p.lock" 2>&1) out=$out"
  rm -f "$p.lock"
done

# The running holders the lock cases used are stopped, so the suite leaves nothing running.
# shellcheck disable=SC2086  # one pid a word
kill $holders 2>/dev/null
# shellcheck disable=SC2086
wait $holders 2>/dev/null
trap - EXIT INT TERM

# ---- tick: the lock leaves a trace when asked ---------------------------------------------------

# With KEEL_PLAN_LOCK_TRACE naming a file, a tick appends a line as it takes the lock, one before it
# releases it and one after, each naming its process id. The order of the lines is the evidence for
# a race, so one tick's three lines must come in that order and agree on the id.
p="$d/trace.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
KEEL_PLAN_LOCK_TRACE="$d/trace.log" "$KEEL" plan tick "$p" 1.1 >/dev/null 2>&1; rc=$?
tpid="$(awk 'NR == 1 { print $2 }' "$d/trace.log" 2>/dev/null)"
[ "$rc" -eq 0 ] && [ -n "$tpid" ] \
  && [ "$(cat "$d/trace.log")" = "acquire $tpid"$'\n'"release $tpid"$'\n'"released $tpid" ] \
  && ok "a tick with a lock trace set writes acquire, release and released, with one process id" \
  || bad "lock trace" "rc=$rc, trace: $(cat "$d/trace.log" 2>&1)"

# With the variable unset, nothing is written: ordinary ticks pay nothing for the trace. The tick
# runs in a directory holding only its plan, which must hold only the plan after.
mkdir "$d/notrace"
p="$d/notrace/plan.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
(unset KEEL_PLAN_LOCK_TRACE; cd "$d/notrace" && "$KEEL" plan tick "$p" 1.1 >/dev/null 2>&1); rc=$?
[ "$rc" -eq 0 ] && grep -qxF -e '- [x] **Step 1.1: a**' "$p" \
  && [ "$(find "$d/notrace" -mindepth 1)" = "$p" ] \
  && ok "a tick with no lock trace set writes no trace" \
  || bad "no lock trace" "rc=$rc, directory holds: $(find "$d/notrace" -mindepth 1 | tr '\n' ' ')"

# A release whose rm fails is traced as release-failed with rm's error, in place of released, and
# the error still reaches stderr. A shim rm fails on the lock, saying so, and leaves it; any other
# rm is the real one.
shim="$d/shim-rmfail"
mkdir "$shim"
printf '%s\n' '#!/bin/sh' 'for a; do' \
  '  [ "$a" = "$KEEL_TEST_LOCK" ] && { echo "rm: $a: shim refused" >&2; exit 1; }' 'done' \
  'exec "$KEEL_TEST_RM" "$@"' > "$shim/rm"
chmod 755 "$shim/rm"
p="$d/tracefail.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
out="$(PATH="$shim:$PATH" KEEL_TEST_RM="$real_rm" KEEL_TEST_LOCK="$p.lock" \
  KEEL_PLAN_LOCK_TRACE="$d/tracefail.log" "$KEEL" plan tick "$p" 1.1 2>&1 >/dev/null)"
tpid="$(awk 'NR == 1 { print $2 }' "$d/tracefail.log" 2>/dev/null)"
[ -n "$tpid" ] && case "$out" in *"shim refused"*) true ;; *) false ;; esac \
  && [ "$(cat "$d/tracefail.log")" = "acquire $tpid"$'\n'"release $tpid"$'\n'"release-failed \
$tpid rm: $p.lock: shim refused" ] \
  && ok "a release whose rm fails is traced as release-failed with its error, still on stderr" \
  || bad "lock trace release-failed" "stderr: $out, trace: $(cat "$d/tracefail.log" 2>&1)"
rm -f "$p.lock"

# A tick whose plan write landed but whose lock cannot be removed fails, keeps its tick, and leaves
# rm's error on stderr, since the lock left behind would block the next tick. No trace is set, so
# this is plan_unlock's untraced rm, under the same shim.
p="$d/unlockfail.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
out="$(unset KEEL_PLAN_LOCK_TRACE; PATH="$shim:$PATH" KEEL_TEST_RM="$real_rm" \
  KEEL_TEST_LOCK="$p.lock" "$KEEL" plan tick "$p" 1.1 2>&1 >/dev/null)"; rc=$?
[ "$rc" -ne 0 ] && grep -qxF -e '- [x] **Step 1.1: a**' "$p" && [ -f "$p.lock" ] \
  && case "$out" in *"shim refused"*) true ;; *) false ;; esac \
  && ok "a tick whose lock cannot be removed fails, its tick kept and rm's error on stderr" \
  || bad "unlock failure" "rc=$rc, stderr: $out, lock: $(ls -d "$p.lock" 2>&1)"
rm -f "$p.lock"

# A tick that dies holding the lock is released by its EXIT trap, which traces that too. A shim
# mktemp fails, so the tick dies after taking the lock; first it keeps what the lock held, which
# must be a regular file holding the tick's pid.
shim="$d/shim-mktemp"
mkdir "$shim"
printf '%s\n' '#!/bin/sh' '[ -f "$KEEL_TEST_LOCK" ] && cat "$KEEL_TEST_LOCK" > "$KEEL_TEST_SEEN"' \
  'exit 1' > "$shim/mktemp"
chmod 755 "$shim/mktemp"
p="$d/tracedie.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
PATH="$shim:$PATH" KEEL_TEST_LOCK="$p.lock" KEEL_TEST_SEEN="$d/tracedie.seen" \
  KEEL_PLAN_LOCK_TRACE="$d/tracedie.log" "$KEEL" plan tick "$p" 1.1 >/dev/null 2>&1
rc=$?
tpid="$(awk 'NR == 1 { print $2 }' "$d/tracedie.log" 2>/dev/null)"
[ "$rc" -ne 0 ] && [ -n "$tpid" ] && [ ! -e "$p.lock" ] \
  && [ "$(cat "$d/tracedie.seen" 2>/dev/null)" = "$tpid" ] \
  && [ "$(cat "$d/tracedie.log")" = "acquire $tpid"$'\n'"exit-released $tpid" ] \
  && ok "a tick that dies holding the lock traces its EXIT trap's release" \
  || bad "lock trace on exit" "rc=$rc, trace: $(cat "$d/tracedie.log" 2>&1), \
lock held: $(cat "$d/tracedie.seen" 2>&1)"

# A release that finds the lock no longer the tick's is traced as release-not-ours with what the
# lock held, in place of released or exit-released. The shim is the one that takes the lock above.
for how in unlock exit; do
  real=""; [ "$how" = unlock ] && real="$real_mktemp"
  p="$d/tracetaken-$how.md"
  mkplan "$p" '- [ ] **Step 1.1: a**'
  out="$(PATH="$d/shim-takelock:$PATH" KEEL_TEST_LOCK="$p.lock" KEEL_TEST_MKTEMP="$real" \
    KEEL_PLAN_LOCK_TRACE="$d/tracetaken-$how.log" "$KEEL" plan tick "$p" 1.1 2>&1 >/dev/null)"; rc=$?
  tpid="$(awk 'NR == 1 { print $2 }' "$d/tracetaken-$how.log" 2>/dev/null)"
  want="acquire $tpid"$'\n'
  [ "$how" = unlock ] && want="${want}release $tpid"$'\n'
  [ "$rc" -ne 0 ] && [ -n "$tpid" ] \
    && [ "$(cat "$d/tracetaken-$how.log")" = "${want}release-not-ours $tpid 999" ] \
    && case "$out" in *"if this tick wrote the plan, the write was not exclusive"*) true ;; \
      *) false ;; esac \
    && ok "a release finding the lock taken is traced as release-not-ours ($how)" \
    || bad "lock trace release-not-ours ($how)" "rc=$rc, trace: $(cat "$d/tracetaken-$how.log" 2>&1) out=$out"
  rm -f "$p.lock"
done

# ---- tick: a failed write never costs the plan --------------------------------------------------

# Busybox awk exits 0 on a write that failed for a full disk, leaving the temporary copy empty or
# short. A shim awk does that for the tick's program only, which alone reads PLAN_ID, so copying
# that back would empty the plan.
shim="$d/shim-awk"
mkdir "$shim"
printf '%s\n' '#!/bin/sh' 'for a in "$@"; do case "$a" in *PLAN_ID*) exit 0 ;; esac; done' \
  'exec "$KEEL_TEST_AWK" "$@"' > "$shim/awk"
chmod 755 "$shim/awk"
real_awk="$(command -v awk)"
p="$d/short.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
cp "$p" "$d/short.before"
out="$(PATH="$shim:$PATH" KEEL_TEST_AWK="$real_awk" "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && cmp -s "$p" "$d/short.before" \
  && case "$out" in *"came out incomplete"*) true ;; *) false ;; esac \
  && ok "tick whose ticked copy comes out incomplete leaves the plan as it was" \
  || bad "tick incomplete copy" "rc=$rc out=$out, plan now: $(cat "$p")"

# A copy back that fails has already truncated the plan, so the ticked copy is the only complete one
# and is kept. A shim cat exits 1 without writing. It fails every call, because the copy back is the
# only cat a tick runs. macOS mktemp ignores TMPDIR, so the kept copy is found from the message and
# removed after, wherever it is.
shim="$d/shim-cat"
mkdir "$shim" "$d/tmpdir"
printf '%s\n' '#!/bin/sh' 'exit 1' > "$shim/cat"
chmod 755 "$shim/cat"
p="$d/nocopy.md"
mkplan "$p" '- [ ] **Step 1.1: a**'
out="$(PATH="$shim:$PATH" TMPDIR="$d/tmpdir" "$KEEL" plan tick "$p" 1.1 2>&1)"; rc=$?
kept="${out##*kept at }"
[ "$rc" -eq 1 ] && case "$out" in *"ticked copy is kept at /"*) true ;; *) false ;; esac \
  && [ -f "$kept" ] && grep -qxF -e '- [x] **Step 1.1: a**' "$kept" && [ ! -e "$p.lock" ] \
  && ok "tick whose copy back fails keeps the ticked copy, names it, and releases the lock" \
  || bad "tick failed copy back" \
       "rc=$rc out=$out, lock left: $([ -e "$p.lock" ] && echo yes || echo no)"
case "$kept" in /*) rm -f "$kept" ;; esac

# ---- report: lead time and rework from git ------------------------------------------------------

# rrepo <dir>: an empty repository, as tests/keel-test-lib.sh builds them.
rrepo() {
    mkdir -p "$1"
    ( cd "$1" && git init -q -b main . && git config user.email t@t.t && git config user.name t ) \
      || bad "fixture repository" "could not create $1"
}

# rcommit <repo> <author date> <title> [<body>]: commits the tree as it stands. The committer date
# is fixed and unlike every author date, so a report that read the committer time, which a rebase
# rewrites, would print the wrong time. An empty commit is allowed, for a rework that edits no plan.
# A commit that fails is a FAIL of its own, so a fixture that did not build cannot pass by luck.
rcommit() {
    local r="$1" when="$2"
    ( cd "$r" && git add . \
      && GIT_AUTHOR_DATE="$when" GIT_COMMITTER_DATE="2026-11-01T00:00:00+0000" \
         git commit -q --allow-empty -m "$3" ${4:+-m "$4"} ) \
      || { bad "fixture commit" "git add or commit failed in $r for: $3"; return 1; }
}

# rgit <repo> <author date> <git args>...: any other history-building git command, with the same
# dates and the same loudness, for branches and merges.
rgit() {
    local r="$1" when="$2"; shift 2
    ( cd "$r" && GIT_AUTHOR_DATE="$when" GIT_COMMITTER_DATE="2026-11-01T00:00:00+0000" git "$@" >/dev/null ) \
      || bad "fixture git" "git $* failed in $r"
}

# jget <json> <python expression over d>: one value out of a report's JSON.
jget() { printf '%s' "$1" | python3 -c 'import json, sys; d = json.load(sys.stdin); print('"$2"')' 2>&1; }

r="$d/rrepo"; rrepo "$r"; mkdir -p "$r/docs/plans"; p="$r/docs/plans/p.md"
printf '%s\n' '# A plan' '' '**Implementer routing:** keel-implementer' '' '### Task 1: a' '' \
  '- [ ] **Step 1.1: a**' '- [ ] **Step 1.2: b**' '' '### Task 2: c' '' '- [ ] **Step 2.1: c**' > "$p"
rcommit "$r" "2026-10-16T09:00:00+0000" "docs(plans): add p"
"$KEEL" plan tick "$p" 1.1 --note 'rounds: 1; routing: keel-implementer (by hand)' >/dev/null
rcommit "$r" "2026-10-16T10:00:00+0000" "tick 1.1"
"$KEEL" plan tick "$p" 1.2 --note 'rounds: 2; routing: keel-implementer' >/dev/null
rcommit "$r" "2026-10-16T10:30:00+0000" "tick 1.2"

# An uncommitted tick: the report reads the committed copy only.
"$KEEL" plan tick "$p" 2.1 >/dev/null
out="$("$KEEL" plan report "$p" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && printf '%s\n' "$out" | grep -qxF 'planned: 2026-10-16T09:00:00Z' \
  && ok "report prints planned as the author time of the commit that added the plan" \
  || bad "report planned" "rc=$rc, got: $out"
printf '%s\n' "$out" | grep -qF 'task 1: done 2026-10-16T10:30:00Z' \
  && ok "report prints a task's time as the author time of its last closing commit" \
  || bad "report task time" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 1: done 2026-10-16T10:30:00Z, rounds 2, routing keel-implementer' \
  && ok "report takes the last rounds and the last routing from the task's done steps" \
  || bad "report rounds and routing" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 2: open' \
  && ok "report prints a task with an open step as open, an uncommitted tick unread" \
  || bad "report open task" "got: $out"
printf '%s\n' "$out" | grep -qxF 'delivered: not yet' && printf '%s\n' "$out" | grep -qxF 'lead time: not yet' \
  && ok "report prints delivered and lead time as not yet while a step is open" \
  || bad "report not delivered" "got: $out"
printf '%s\n' "$out" | grep -qxF 'planned routing: keel-implementer' \
  && ok "report prints the plan's Implementer routing header" \
  || bad "report planned routing" "got: $out"
printf '%s\n' "$out" | grep -qxF 'rework: 0' \
  && ok "report prints rework: 0 when no commit reworks the plan" \
  || bad "report rework none" "got: $out"

js="$("$KEEL" plan report "$p" --json 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && printf '%s' "$js" | python3 -m json.tool >/dev/null 2>&1 \
  && [ "$(jget "$js" 'd["delivered"], d["lead_time_hours"], d["tasks"][1]["done"], d["tasks"][1]["rounds"], d["tasks"][1]["routing"]')" = "None None None None None" ] \
  && ok "report --json is valid JSON and holds null where the text says not yet or unknown" \
  || bad "report json nulls" "rc=$rc, got: $js"

# The same plan from a subdirectory by a relative path.
sub="$( cd "$r/docs" && "$KEEL" plan report plans/p.md 2>&1 )"
[ "$sub" = "$out" ] \
  && ok "report run from a subdirectory with a relative path reports the same" \
  || bad "report subdirectory" "got: $sub"

# Committed, the tick shows, and the lead time is delivered minus planned: 09:00 to 13:20.
rcommit "$r" "2026-10-16T13:20:00+0000" "tick 2.1"
out="$("$KEEL" plan report "$p" 2>&1)"; rc=$?
printf '%s\n' "$out" | grep -qxF 'task 2: done 2026-10-16T13:20:00Z, rounds unknown, routing unknown' \
  && ok "report prints rounds unknown and routing unknown for a task whose notes hold neither" \
  || bad "report unknown" "rc=$rc, got: $out"
printf '%s\n' "$out" | grep -qxF 'delivered: 2026-10-16T13:20:00Z' \
  && ok "report prints delivered as the latest task time once every step is closed" \
  || bad "report delivered" "got: $out"
printf '%s\n' "$out" | grep -qxF 'lead time: 4.3h' \
  && ok "report prints lead time in hours to one decimal" \
  || bad "report lead time" "got: $out"
js="$("$KEEL" plan report "$p" --json 2>&1)"
[ "$(jget "$js" 'd["delivered"], d["lead_time_hours"], d["tasks"][0]["rounds"], d["tasks"][0]["routing"], d["tasks"][1]["routing"]')" = "2026-10-16T13:20:00Z 4.3 2 keel-implementer None" ] \
  && ok "report --json carries the same facts as the text" \
  || bad "report json facts" "got: $js"

# Rework: a commit reachable from HEAD with the line `Reworks <plan path>`, root-relative.
rcommit "$r" "2026-10-17T09:00:00+0000" "fix: first" "Reworks docs/plans/p.md"; h1="$(git -C "$r" rev-parse --short HEAD)"
rcommit "$r" "2026-10-17T10:00:00+0000" "fix: other plan" "Reworks docs/plans/other.md"
rcommit "$r" "2026-10-17T11:00:00+0000" "fix: second" "A line before it.

Reworks docs/plans/p.md
A line after it."; h2="$(git -C "$r" rev-parse --short HEAD)"
rcommit "$r" "2026-10-17T12:00:00+0000" "fix: prefix only" "Reworks docs/plans/p.md.bak"
out="$("$KEEL" plan report "$p" 2>&1)"
printf '%s\n' "$out" | grep -qxF "rework: 2 ($h2 $h1)" \
  && ok "report counts the commits that rework this plan, with their hashes, and no other plan's" \
  || bad "report rework" "want rework: 2 ($h2 $h1), got: $out"
# Commits after the last tick that leave the plan alone, two or more in a row, move no time.
printf '%s\n' "$out" | grep -qxF 'task 2: done 2026-10-16T13:20:00Z, rounds unknown, routing unknown' \
  && printf '%s\n' "$out" | grep -qxF 'delivered: 2026-10-16T13:20:00Z' \
  && printf '%s\n' "$out" | grep -qxF 'lead time: 4.3h' \
  && ok "report keeps its times when later commits leave the plan alone" \
  || bad "report later commits" "got: $out"
js="$("$KEEL" plan report "$p" --json 2>&1)"
[ "$(jget "$js" 'd["rework"]["count"], " ".join(d["rework"]["commits"])')" = "2 $h2 $h1" ] \
  && ok "report --json carries the rework count and hashes" \
  || bad "report json rework" "got: $js"

# A plan without the header is planned at inherit.
r2="$d/rrepo2"; rrepo "$r2"; p2="$r2/plan.md"
mkplan "$p2" '- [x] **Step 1.1: a**' '- [x] **Step 1.2: b**'
rcommit "$r2" "2026-10-16T09:00:00+0000" "add"
out="$("$KEEL" plan report "$p2" 2>&1)"; rc=$?
printf '%s\n' "$out" | grep -qxF 'planned routing: inherit (not stated)' \
  && ok "report prints inherit (not stated) when the plan names no routing" \
  || bad "report no routing" "rc=$rc, got: $out"
# A step closed in the commit that adds the plan is closed at that commit.
printf '%s\n' "$out" | grep -qxF 'task 1: done 2026-10-16T09:00:00Z, rounds unknown, routing unknown' \
  && printf '%s\n' "$out" | grep -qxF 'lead time: 0.0h' \
  && ok "report counts a step closed in the adding commit as closed at that commit" \
  || bad "report closed on add" "got: $out"

# Deferred and not-applicable steps leave open as a done one does.
r3="$d/rrepo3"; rrepo "$r3"; p3="$r3/plan.md"
mkplan "$p3" '- [ ] **Step 1.1: a**' '- [ ] **Step 1.2: b**'
rcommit "$r3" "2026-10-16T09:00:00+0000" "add"
"$KEEL" plan tick "$p3" 1.1 --defer 'moved on' >/dev/null
rcommit "$r3" "2026-10-16T10:00:00+0000" "defer 1.1"
"$KEEL" plan tick "$p3" 1.2 --not-applicable 'nothing to test' >/dev/null
rcommit "$r3" "2026-10-16T11:00:00+0000" "park 1.2"
out="$("$KEEL" plan report "$p3" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'delivered: 2026-10-16T11:00:00Z' \
  && ok "report counts a deferred or not-applicable step as closed" \
  || bad "report parked steps" "got: $out"

# A step closed, reopened and closed again counts from the last close.
r4="$d/rrepo4"; rrepo "$r4"; p4="$r4/plan.md"
mkplan "$p4" '- [ ] **Step 1.1: a**'
rcommit "$r4" "2026-10-16T09:00:00+0000" "add"
"$KEEL" plan tick "$p4" 1.1 >/dev/null
rcommit "$r4" "2026-10-16T10:00:00+0000" "close"
sed 's/^- \[x\]/- [ ]/' "$p4" > "$p4.new" && mv "$p4.new" "$p4"
rcommit "$r4" "2026-10-16T11:00:00+0000" "reopen"
"$KEEL" plan tick "$p4" 1.1 >/dev/null
rcommit "$r4" "2026-10-16T12:00:00+0000" "close again"
out="$("$KEEL" plan report "$p4" 2>&1)"
printf '%s\n' "$out" | grep -qF 'task 1: done 2026-10-16T12:00:00Z' \
  && ok "report dates a task from the last time its step left open, not the first" \
  || bad "report reopened step" "got: $out"

# Renames are not followed: the plan is planned when it appeared under its present name.
( cd "$r4" && git mv plan.md renamed.md )
rcommit "$r4" "2026-10-16T15:00:00+0000" "rename"
out="$("$KEEL" plan report "$r4/renamed.md" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'planned: 2026-10-16T15:00:00Z' \
  && ok "report does not follow a rename: planned is when the present name appeared" \
  || bad "report rename" "got: $out"

# Errors: a missing file, a plan without step ids, and a plan with no history.
out="$("$KEEL" plan report "$d/absent.md" 2>&1)"; rc=$?
[ "$rc" -eq 1 ] && case "$out" in *"$d/absent.md"*) true ;; *) false ;; esac \
  && ok "report on a missing file exits 1 naming it" \
  || bad "report missing" "rc=$rc, got: $out"

r5="$d/rrepo5"; rrepo "$r5"; p5="$r5/old.md"
mkplan "$p5" '- [ ] **Step 1: Write the failing test**'
rcommit "$r5" "2026-10-16T09:00:00+0000" "add"
out="$("$KEEL" plan report "$p5" 2>&1)"; rc=$?
[ "$rc" -eq 3 ] && case "$out" in *unaddressable*) true ;; *) false ;; esac \
  && ok "report on a plan without step ids exits 3" \
  || bad "report unaddressable" "rc=$rc, got: $out"

mkplan "$r5/new.md" '- [ ] **Step 1.1: a**'
out="$("$KEEL" plan report "$r5/new.md" 2>&1)"; rc=$?
[ "$rc" -eq 4 ] && case "$out" in *"no history yet"*) true ;; *) false ;; esac \
  && ok "report on a plan that is not committed exits 4, saying it has no history yet" \
  || bad "report uncommitted" "rc=$rc, got: $out"
( cd "$r5" && git add new.md )
out="$("$KEEL" plan report "$r5/new.md" 2>&1)"; rc=$?
[ "$rc" -eq 4 ] && case "$out" in *"no history yet"*) true ;; *) false ;; esac \
  && ok "report on a plan that is staged but not committed exits 4" \
  || bad "report staged only" "rc=$rc, got: $out"

# Parallel worktrees merged back: a task closes where its step closed, not where the merge landed.
r6="$d/rrepo6"; rrepo "$r6"; p6="$r6/plan.md"
printf '%s\n' '# A plan' '' '### Task 1: a' '' '- [ ] **Step 1.1: a**' '' '### Task 2: b' '' '- [ ] **Step 2.1: b**' > "$p6"
rcommit "$r6" "2026-10-16T09:00:00+0000" "add"
rgit "$r6" "2026-10-16T09:00:00+0000" checkout -q -b a
"$KEEL" plan tick "$p6" 1.1 >/dev/null
rcommit "$r6" "2026-10-16T10:00:00+0000" "tick 1.1 on a"
rgit "$r6" "2026-10-16T10:00:00+0000" checkout -q main
rgit "$r6" "2026-10-16T10:00:00+0000" checkout -q -b b
"$KEEL" plan tick "$p6" 2.1 >/dev/null
rcommit "$r6" "2026-10-16T11:00:00+0000" "tick 2.1 on b"
rgit "$r6" "2026-10-16T11:00:00+0000" checkout -q main
rgit "$r6" "2026-10-16T15:00:00+0000" merge -q --no-ff -m "merge a and b" a b
out="$("$KEEL" plan report "$p6" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'planned: 2026-10-16T09:00:00Z' \
  && printf '%s\n' "$out" | grep -qF 'task 1: done 2026-10-16T10:00:00Z' \
  && printf '%s\n' "$out" | grep -qF 'task 2: done 2026-10-16T11:00:00Z' \
  && printf '%s\n' "$out" | grep -qxF 'delivered: 2026-10-16T11:00:00Z' \
  && printf '%s\n' "$out" | grep -qxF 'lead time: 2.0h' \
  && ok "report dates a task from the commit that closed its step, not the merge that brought it in" \
  || bad "report parallel merge" "got: $out"

# The same, merged one branch at a time, the first merge fast-forwarding nothing.
r7="$d/rrepo7"; rrepo "$r7"; p7="$r7/plan.md"
cp "$p6" "$p7"; sed 's/^- \[x\]/- [ ]/' "$p7" > "$p7.new" && mv "$p7.new" "$p7"
rcommit "$r7" "2026-10-16T09:00:00+0000" "add"
rgit "$r7" "2026-10-16T09:00:00+0000" checkout -q -b a
"$KEEL" plan tick "$p7" 1.1 >/dev/null
rcommit "$r7" "2026-10-16T10:00:00+0000" "tick 1.1 on a"
rgit "$r7" "2026-10-16T10:00:00+0000" checkout -q main
rgit "$r7" "2026-10-16T10:00:00+0000" checkout -q -b b
"$KEEL" plan tick "$p7" 2.1 >/dev/null
rcommit "$r7" "2026-10-16T11:00:00+0000" "tick 2.1 on b"
rgit "$r7" "2026-10-16T11:00:00+0000" checkout -q main
rgit "$r7" "2026-10-16T14:00:00+0000" merge -q --no-ff -m "merge a" a
rgit "$r7" "2026-10-16T15:00:00+0000" merge -q --no-ff -m "merge b" b
out="$("$KEEL" plan report "$p7" 2>&1)"
printf '%s\n' "$out" | grep -qF 'task 1: done 2026-10-16T10:00:00Z' \
  && printf '%s\n' "$out" | grep -qF 'task 2: done 2026-10-16T11:00:00Z' \
  && ok "report dates each task from its own branch when the branches are merged one after the other" \
  || bad "report sequential merges" "got: $out"

# The plan's path is a literal path, never a pattern: d/p[1].md is not d/p1.md.
r8="$d/rrepo8"; rrepo "$r8"; mkdir -p "$r8/d"
mkplan "$r8/d/p1.md" '- [ ] **Step 1.1: a**'
rcommit "$r8" "2026-10-16T09:00:00+0000" "add p1"
mkplan "$r8/d/p[1].md" '- [ ] **Step 1.1: a**'
rcommit "$r8" "2026-10-16T10:00:00+0000" "add p[1]"
out="$("$KEEL" plan report "$r8/d/p[1].md" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'planned: 2026-10-16T10:00:00Z' \
  && ok "report reads the plan path literally: d/p[1].md is not d/p1.md" \
  || bad "report literal path" "got: $out"
out="$("$KEEL" plan report "$r8/d/p1.md" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'planned: 2026-10-16T09:00:00Z' \
  && ok "report still reads d/p1.md as itself beside d/p[1].md" \
  || bad "report literal path, the plain name" "got: $out"

# A path with a non-ASCII name is exact, in the history walk and in the rework line.
r9="$d/rrepo9"; rrepo "$r9"; mkdir -p "$r9/d"
mkplan "$r9/d/plän.md" '- [ ] **Step 1.1: a**'
rcommit "$r9" "2026-10-16T09:00:00+0000" "add"
"$KEEL" plan tick "$r9/d/plän.md" 1.1 >/dev/null
rcommit "$r9" "2026-10-16T10:00:00+0000" "tick"
rcommit "$r9" "2026-10-17T09:00:00+0000" "fix" "Reworks d/plän.md"
out="$("$KEEL" plan report "$r9/d/plän.md" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && printf '%s\n' "$out" | grep -qxF 'planned: 2026-10-16T09:00:00Z' \
  && printf '%s\n' "$out" | grep -qF 'task 1: done 2026-10-16T10:00:00Z' \
  && printf '%s\n' "$out" | grep -qE '^rework: 1 \(' \
  && ok "report handles a plan whose path is not ASCII" \
  || bad "report non-ASCII path" "rc=$rc, got: $out"

# A shallow clone has lost the commits the times come from, so the report refuses.
sh="$d/shallow"
git clone -q --depth 1 "file://$r" "$sh" 2>/dev/null || bad "fixture clone" "git clone --depth 1 failed"
out="$("$KEEL" plan report "$sh/docs/plans/p.md" 2>&1)"; rc=$?
[ "$rc" -eq 5 ] && case "$out" in *shallow*) true ;; *) false ;; esac \
  && ok "report on a shallow clone exits 5, saying so" \
  || bad "report shallow" "rc=$rc, got: $out"

# Note fields begin the note or follow "; ": a longer word or a sentence does not make one.
r10="$d/rrepo10"; rrepo "$r10"; p10="$r10/plan.md"
{ printf '# A plan\n\n'
  printf '### Task %s: t\n\n- [ ] **Step %s.1: s**\n\n' 1 1 2 2 3 3 4 4 5 5 6 6; } > "$p10"
rcommit "$r10" "2026-10-16T09:00:00+0000" "add"
"$KEEL" plan tick "$p10" 1.1 --note 'routing: keel-implementer (sonnet, by hand); rounds: 2' >/dev/null
"$KEEL" plan tick "$p10" 2.1 --note 'subrounds: 3' >/dev/null
"$KEEL" plan tick "$p10" 3.1 --note 'Implementer routing: x' >/dev/null
"$KEEL" plan tick "$p10" 4.1 --note 'see rounds: 9 and routing: y above' >/dev/null
"$KEEL" plan tick "$p10" 5.1 --defer 'rounds: 9; routing: z' >/dev/null
"$KEEL" plan tick "$p10" 6.1 --note 'rounds: 4; Implementer routing: x; routing: a; routing: keel-implementer' >/dev/null
rcommit "$r10" "2026-10-16T10:00:00+0000" "tick all"
out="$("$KEEL" plan report "$p10" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'task 1: done 2026-10-16T10:00:00Z, rounds 2, routing keel-implementer (sonnet, by hand)' \
  && ok "report reads routing written before rounds, its text running to the next semicolon" \
  || bad "report routing before rounds" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 2: done 2026-10-16T10:00:00Z, rounds unknown, routing unknown' \
  && ok "report does not read subrounds: as rounds:" \
  || bad "report subrounds" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 3: done 2026-10-16T10:00:00Z, rounds unknown, routing unknown' \
  && ok "report does not read Implementer routing: as routing:" \
  || bad "report Implementer routing" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 4: done 2026-10-16T10:00:00Z, rounds unknown, routing unknown' \
  && ok "report does not read a field out of the middle of a sentence" \
  || bad "report fields in prose" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 5: done 2026-10-16T10:00:00Z, rounds unknown, routing unknown' \
  && ok "report does not read a deferred step's reason for rounds or routing" \
  || bad "report deferred reason" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 6: done 2026-10-16T10:00:00Z, rounds 4, routing keel-implementer' \
  && ok "report takes the last of a field written twice in one note" \
  || bad "report last field" "got: $out"

# The note is the text after the last " Note: ", as plan tick writes it, so a step with text after
# its title still has its fields read, and that step text is never read as fields.
r10b="$d/rrepo10b"; rrepo "$r10b"; p10b="$r10b/plan.md"
{ printf '# A plan\n\n'
  printf '### Task 1: t\n\n- [ ] **Step 1.1: Check.** `bash t.sh`, then commit\n\n'
  printf '### Task 2: t\n\n- [ ] **Step 2.1: Check.** do it; routing: bogus\n\n'; } > "$p10b"
rcommit "$r10b" "2026-10-16T09:00:00+0000" "add"
"$KEEL" plan tick "$p10b" 1.1 --note 'rounds: 2; routing: keel-implementer' >/dev/null
"$KEEL" plan tick "$p10b" 2.1 >/dev/null
rcommit "$r10b" "2026-10-16T10:00:00+0000" "tick all"
out="$("$KEEL" plan report "$p10b" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'task 1: done 2026-10-16T10:00:00Z, rounds 2, routing keel-implementer' \
  && ok "report reads a tick note that follows step text after the title" \
  || bad "report note after step text" "got: $out"
printf '%s\n' "$out" | grep -qxF 'task 2: done 2026-10-16T10:00:00Z, rounds unknown, routing unknown' \
  && ok "report does not read fields out of step text when the step has no note" \
  || bad "report fields in step text" "got: $out"

# An author offset is shown in UTC: 12:00 at +0300 is 09:00Z, and 15:20 at +0300 is 12:20Z.
r11="$d/rrepo11"; rrepo "$r11"; p11="$r11/plan.md"
mkplan "$p11" '- [ ] **Step 1.1: a**'
rcommit "$r11" "2026-10-16T12:00:00+0300" "add"
"$KEEL" plan tick "$p11" 1.1 >/dev/null
rcommit "$r11" "2026-10-16T15:20:00+0300" "tick"
out="$("$KEEL" plan report "$p11" 2>&1)"
printf '%s\n' "$out" | grep -qxF 'planned: 2026-10-16T09:00:00Z' \
  && printf '%s\n' "$out" | grep -qF 'task 1: done 2026-10-16T12:20:00Z' \
  && printf '%s\n' "$out" | grep -qxF 'lead time: 3.3h' \
  && ok "report shows an author time at a non-zero offset in UTC" \
  || bad "report offset" "got: $out"

# ---- report: the follow-up list of a plan that settles it ---------------------------------------

# The report ends with the follow-up list of the committed copy, each item as the plan has it, and
# --json carries the same items read into state, detail, rank and finding.
rfu="$d/rrepofu"; rrepo "$rfu"
pf="$rfu/settled.md"
mkplan "$pf" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - fixed: task 2; should fix: a (x.sh)' '  - declined: a preference; consider: b (x.sh)'
# An item with no state, and one with no rank.
mkplan "$rfu/bare.md" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - should fix: c (y.sh)' '  - deferred: next release, the owner 2026-12-30; update the runbook'
# A finding that holds a double quote and a backslash.
mkplan "$rfu/quoted.md" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - open: should fix: say "x" and a\b (x.sh)'
# A detail that holds a `;`.
mkplan "$rfu/semi.md" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - declined: a preference; not a standard; consider: a (x.sh)'
# A finding that holds the other rank's marker after its own: the first marker ends the detail.
mkplan "$rfu/rank.md" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - fixed: task 2; consider: a; should fix: b (x.sh)' \
  '  - fixed: task 3; should fix: c; consider: d (x.sh)'
# A rank straight after the state is no detail.
mkplan "$rfu/nodetail.md" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - fixed: should fix: a (x.sh)' '  - deferred: consider: b (x.sh)'
# A `- follow-up:` line with text after it that is not `none`: its items are still listed.
mkplan "$rfu/trailing.md" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' \
  '- follow-up: two items' '  - open: should fix: a (x.sh)' '  - fixed: task 2; consider: b (x.sh)'
mkplan "$rfu/nolist.md" "$FU" '' '- [x] **Step 1.1: a**'
mkplan "$rfu/noheader.md" '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up:' \
  '  - fixed: task 2; should fix: a (x.sh)'
mkplan "$rfu/empty.md" "$FU" '' '- [x] **Step 1.1: a**' '' '## Delivery' '' '- follow-up: none'
rcommit "$rfu" "2026-10-16T09:00:00+0000" "add"

want="$(printf '%s\n' 'rework: 0' 'follow-ups:' '  fixed: task 2; should fix: a (x.sh)' \
  '  declined: a preference; consider: b (x.sh)')"
out="$("$KEEL" plan report "$pf" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -4)" = "$want" ] \
  && ok "report ends with follow-ups: and each item as the plan has it, indented two spaces" \
  || bad "report follow-ups text" "rc=$rc, got: $out"

js="$("$KEEL" plan report "$pf" --json 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(jget "$js" 'd["follow_ups"]')" = "[{'state': 'fixed', 'detail': 'task 2', 'rank': 'should fix', 'finding': 'a (x.sh)'}, {'state': 'declined', 'detail': 'a preference', 'rank': 'consider', 'finding': 'b (x.sh)'}]" ] \
  && ok "report --json carries follow_ups, each with state, detail, rank and finding" \
  || bad "report json follow_ups" "rc=$rc, got: $js"

js="$("$KEEL" plan report "$rfu/bare.md" --json 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(jget "$js" 'd["follow_ups"][0]')" = "{'state': 'open', 'detail': '', 'rank': 'should fix', 'finding': 'c (y.sh)'}" ] \
  && ok "report --json gives an item with no state the state open and an empty detail" \
  || bad "report json follow-up with no state" "rc=$rc, got: $js"
[ "$(jget "$js" 'd["follow_ups"][1]')" = "{'state': 'deferred', 'detail': 'next release, the owner 2026-12-30', 'rank': '', 'finding': 'update the runbook'}" ] \
  && ok "report --json gives an item with no rank an empty rank" \
  || bad "report json follow-up with no rank" "got: $js"

js="$("$KEEL" plan report "$rfu/semi.md" --json 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(jget "$js" 'd["follow_ups"][0]["detail"]')" = 'a preference; not a standard' ] \
  && [ "$(jget "$js" 'd["follow_ups"][0]["rank"]')" = 'consider' ] \
  && ok "report --json reads a detail that holds a semicolon whole, and the rank after it" \
  || bad "report json follow-up detail with a semicolon" "rc=$rc, got: $js"

js="$("$KEEL" plan report "$rfu/rank.md" --json 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(jget "$js" 'd["follow_ups"][0]')" = "{'state': 'fixed', 'detail': 'task 2', 'rank': 'consider', 'finding': 'a; should fix: b (x.sh)'}" ] \
  && [ "$(jget "$js" 'd["follow_ups"][1]')" = "{'state': 'fixed', 'detail': 'task 3', 'rank': 'should fix', 'finding': 'c; consider: d (x.sh)'}" ] \
  && ok "report --json ranks an item by the first rank marker, the other rank's in its finding unread" \
  || bad "report json follow-up rank, first marker" "rc=$rc, got: $js"

js="$("$KEEL" plan report "$rfu/nodetail.md" --json 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(jget "$js" 'd["follow_ups"]')" = "[{'state': 'fixed', 'detail': '', 'rank': 'should fix', 'finding': 'a (x.sh)'}, {'state': 'deferred', 'detail': '', 'rank': 'consider', 'finding': 'b (x.sh)'}]" ] \
  && ok "report --json lists an item whose rank is straight after its state with that rank and no detail" \
  || bad "report json follow-up rank with no detail" "rc=$rc, got: $js"

out="$("$KEEL" plan report "$rfu/trailing.md" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -3)" = "$(printf '%s\n' 'follow-ups:' \
  '  open: should fix: a (x.sh)' '  fixed: task 2; consider: b (x.sh)')" ] \
  && ok "report lists the items under a - follow-up: line with text after it that is not none" \
  || bad "report follow-ups under a line with trailing text" "rc=$rc, got: $out"

# The committed copy is read: an item added to the working tree is not shown.
printf '%s\n' '  - open: should fix: not committed (z.sh)' >> "$pf"
out="$("$KEEL" plan report "$pf" 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -4)" = "$want" ] \
  && ok "report shows the follow-ups of the committed copy, an uncommitted item unread" \
  || bad "report follow-ups uncommitted" "rc=$rc, got: $out"
js="$("$KEEL" plan report "$pf" --json 2>&1)"
[ "$(jget "$js" 'len(d["follow_ups"])')" = "2" ] \
  && ok "report --json leaves out a follow-up that is not committed" \
  || bad "report json follow-ups uncommitted" "got: $js"

# No list, or no header line, changes nothing.
for f in nolist noheader; do
    out="$("$KEEL" plan report "$rfu/$f.md" 2>&1)"; rc=$?
    want4="$(printf '%s\n' 'planned: 2026-10-16T09:00:00Z' 'planned routing: inherit (not stated)' \
      'task 1: done 2026-10-16T09:00:00Z, rounds unknown, routing unknown' \
      'delivered: 2026-10-16T09:00:00Z' 'lead time: 0.0h' 'rework: 0')"
    [ "$rc" -eq 0 ] && [ "$out" = "$want4" ] \
      && ok "report prints no follow-ups block for a plan with $f" \
      || bad "report text, $f" "rc=$rc, got: $out"
    js="$("$KEEL" plan report "$rfu/$f.md" --json 2>&1)"; rc=$?
    [ "$rc" -eq 0 ] && [ "$(jget "$js" '"follow_ups" in d')" = "False" ] \
      && ok "report --json has no follow_ups key for a plan with $f" \
      || bad "report json, $f" "rc=$rc, got: $js"
done

# A list with no item, in a plan with the header line, is an empty block and an empty array.
out="$("$KEEL" plan report "$rfu/empty.md" 2>&1)"; rc=$?
js="$("$KEEL" plan report "$rfu/empty.md" --json 2>&1)"
[ "$rc" -eq 0 ] && [ "$(printf '%s\n' "$out" | tail -1)" = "follow-ups:" ] \
  && [ "$(jget "$js" 'd["follow_ups"]')" = "[]" ] \
  && ok "report prints follow-ups: alone, and an empty follow_ups, for a list with no item" \
  || bad "report empty follow-up list" "rc=$rc, got: $out and $js"

# A finding's double quote and backslash are escaped, as the report's other strings are.
js="$("$KEEL" plan report "$rfu/quoted.md" --json 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && printf '%s' "$js" | python3 -m json.tool >/dev/null 2>&1 \
  && [ "$(jget "$js" 'd["follow_ups"][0]["finding"]')" = 'say "x" and a\b (x.sh)' ] \
  && ok "report --json escapes a double quote and a backslash in a finding" \
  || bad "report json follow-up escaping" "rc=$rc, got: $js"

help="$("$KEEL" --help 2>&1)"
case "$help" in
  *'plan report <plan>'*) ok "keel --help lists plan report" ;;
  *) bad "help" "keel --help does not list 'plan report <plan>'" ;;
esac

# ---- risk: which review loop a change gets ------------------------------------------------------

nl=$'\n'

# rkrepo <dir> [<pattern>...]: a repository with one commit whose profile declares the patterns as
# hard_block_paths, or declares no list at all when there are none. json.dumps writes the list, so a
# pattern with a space in it is exact. Every step that fails is a FAIL of its own, so a fixture that
# did not build cannot make a case pass by luck.
rkrepo() {
    local r="$1"; shift
    rrepo "$r"
    mkdir -p "$r/.keel" "$r/docs" "$r/src/ui" || bad "fixture directories" "mkdir failed in $r"
    if [ "$#" -gt 0 ]; then
        python3 -c 'import json, sys; print(json.dumps({"hard_block_paths": sys.argv[1:]}))' "$@" \
          > "$r/.keel/profile.json"
    else
        printf '{"project": {"name": "t"}}\n' > "$r/.keel/profile.json"
    fi || bad "fixture profile" "could not write the profile in $r"
    printf 'x\n' > "$r/README" || bad "fixture file" "could not write README in $r"
    rcommit "$r" "2026-10-16T09:00:00+0000" "init"
}

# rkwrite <repo> <path>...: writes each file, parent directories included.
rkwrite() {
    local r="$1" f; shift
    for f in "$@"; do
        mkdir -p "$r/$(dirname "$f")" && printf 'x\n' > "$r/$f" \
          || bad "fixture file" "could not write $f in $r"
    done
}

# rkstage <repo> <path>...: writes each file and stages it.
rkstage() {
    local r="$1"
    rkwrite "$@"; shift
    ( cd "$r" && git add -- "$@" ) || bad "fixture stage" "git add failed in $r"
}

# rkprofile <repo> <json>|-: commits the profile as given, or with none for -. It commits whatever
# else is staged, so a case calls it before it stages the change under test. --staged reads the
# profile as HEAD has it, so a case that needs a given list at HEAD has to commit it.
rkprofile() {
    local r="$1" j="$2"
    if [ "$j" = "-" ]; then rm -f "$r/.keel/profile.json"; else printf '%s\n' "$j" > "$r/.keel/profile.json"; fi \
      || { bad "fixture profile" "could not write the profile in $r"; return 1; }
    rcommit "$r" "2026-10-16T09:30:00+0000" "profile"
}

# rk <dir> <args>...: runs `keel plan risk` from <dir>, stdout and stderr together so a case sees
# every line, and leaves them in rk_out and rk_rc, because a pipe or a substitution would lose the
# exit code.
rk() {
    local dir="$1"; shift
    rk_out="$(cd "$dir" && "$KEEL" plan risk "$@" 2>&1)"; rk_rc=$?
}

# rk_split <dir> <args>...: like rk, but stdout alone in rk_out and stderr alone in rk_err, for the
# cases that read the one line risk writes on stderr.
rk_split() {
    local dir="$1"; shift
    rk_out="$(cd "$dir" && "$KEEL" plan risk "$@" 2>"$d/rk.err")"; rk_rc=$?
    rk_err="$(cat "$d/rk.err")"
}

# rk_timed <dir> <args>...: like rk, under a one minute limit, for a case that would hang. The
# limit is timeout, or gtimeout, or perl's alarm where neither exists, as on a stock macOS. With
# RK_SPLIT set, stdout and stderr are kept apart, as rk_split does.
rk_timed() {
    local dir="$1"; shift
    if command -v timeout >/dev/null 2>&1; then rk_lim=(timeout 60)
    elif command -v gtimeout >/dev/null 2>&1; then rk_lim=(gtimeout 60)
    else rk_lim=(perl -e 'alarm 60; exec @ARGV or die "exec: $!"'); fi
    if [ -n "${RK_SPLIT:-}" ]; then
        rk_out="$(cd "$dir" && "${rk_lim[@]}" "$KEEL" plan risk "$@" 2>"$d/rk.err")"; rk_rc=$?
        rk_err="$(cat "$d/rk.err")"
    else
        rk_out="$(cd "$dir" && "${rk_lim[@]}" "$KEEL" plan risk "$@" 2>&1)"; rk_rc=$?
    fi
}

# rk_noloop: true when the last run printed no `loop:` line, which is what a caller reads to decide.
rk_noloop() { ! printf '%s\n' "$rk_out" | grep -q '^loop:'; }

# 1 to 3: the rule on explicit paths, from the root and from a subdirectory. Paths are named from
# the repository root wherever keel runs, as git names them.
rk0="$d/rk0"; rkrepo "$rk0" 'src/payments' '*/auth/*'
for where in "$rk0" "$rk0/src/ui"; do
    lbl="${where#"$d"/}"
    rk "$where" src/payments/fee.sh
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
      && ok "risk: a path under a declared directory prints it, then loop: full (run in $lbl)" \
      || bad "risk directory pattern ($lbl)" "rc=$rk_rc, got: $rk_out"
    rk "$where" lib/auth/token.go
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "lib/auth/token.go${nl}loop: full" ] \
      && ok "risk: a path matching a declared glob prints it, then loop: full (run in $lbl)" \
      || bad "risk glob pattern ($lbl)" "rc=$rk_rc, got: $rk_out"
    rk "$where" docs/readme.md src/ui/form.ts
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "loop: light" ] \
      && ok "risk: paths matching nothing print loop: light alone (run in $lbl)" \
      || bad "risk light ($lbl)" "rc=$rk_rc, got: $rk_out"
    rk "$where" docs/readme.md src/payments/fee.sh src/ui/form.ts
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
      && ok "risk: mixed paths print only the matching one, then loop: full (run in $lbl)" \
      || bad "risk mixed ($lbl)" "rc=$rk_rc, got: $rk_out"
done
rk "$rk0" -- src/payments/fee.sh
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
  && ok "risk: -- ends the options, so paths follow it" \
  || bad "risk double dash" "rc=$rk_rc, got: $rk_out"
rk "$rk0" ./src/payments//fee.sh
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
  && ok "risk: a path spelled ./a//b is matched as a/b, so a spelling cannot read as light" \
  || bad "risk path spelling" "rc=$rk_rc, got: $rk_out"

# 4: staged. A rename out of a declared path names the old path, from the root and a subdirectory.
rk1="$d/rk1"; rkrepo "$rk1" 'src/payments'
rkstage "$rk1" src/payments/fee.sh
rcommit "$rk1" "2026-10-16T10:00:00+0000" "add fee"
( cd "$rk1" && git mv src/payments/fee.sh docs/fee.sh ) || bad "fixture rename" "git mv failed in $rk1"
for where in "$rk1" "$rk1/src/ui"; do
    lbl="${where#"$d"/}"
    rk "$where"
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
      && ok "risk: a staged rename out of a declared path names the old path, by default (run in $lbl)" \
      || bad "risk staged rename ($lbl)" "rc=$rk_rc, got: $rk_out"
    rk "$where" --staged
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
      && ok "risk: --staged is the default (run in $lbl)" \
      || bad "risk --staged ($lbl)" "rc=$rk_rc, got: $rk_out"
done
rk2="$d/rk2"; rkrepo "$rk2" 'src/payments'
rkstage "$rk2" src/payments/fee.sh
rcommit "$rk2" "2026-10-16T10:00:00+0000" "add fee"
printf 'changed\n' > "$rk2/src/payments/fee.sh" || bad "fixture edit" "could not edit fee.sh in $rk2"
rk "$rk2"
[ "$rk_rc" -eq 4 ] && rk_noloop && case "$rk_out" in *staged*) true ;; *) false ;; esac \
  && ok "risk: nothing staged exits 4 with no loop: line, an unstaged edit not counted" \
  || bad "risk nothing staged" "rc=$rk_rc, got: $rk_out"
rkstage "$rk2" docs/a.md
rk "$rk2"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "loop: light" ] \
  && ok "risk: reads the index, so an unstaged edit to a declared path does not make a staged change full" \
  || bad "risk index not working tree" "rc=$rk_rc, got: $rk_out"

# 5: a range reads the commits between, renames included. An empty range exits 4.
rk3="$d/rk3"; rkrepo "$rk3" 'src/payments'
rkstage "$rk3" src/payments/fee.sh
rcommit "$rk3" "2026-10-16T10:00:00+0000" "add fee"
rkstage "$rk3" docs/a.md
rcommit "$rk3" "2026-10-16T11:00:00+0000" "add doc"
( cd "$rk3" && git mv src/payments/fee.sh docs/fee.sh ) || bad "fixture rename" "git mv failed in $rk3"
rcommit "$rk3" "2026-10-16T12:00:00+0000" "move fee"
for where in "$rk3" "$rk3/src/ui"; do
    lbl="${where#"$d"/}"
    rk "$where" --range HEAD~2..HEAD~1
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "loop: light" ] \
      && ok "risk: --range over a change that touches nothing declared prints loop: light (run in $lbl)" \
      || bad "risk range light ($lbl)" "rc=$rk_rc, got: $rk_out"
    rk "$where" --range HEAD~3..HEAD~2
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
      && ok "risk: --range over a change that adds a declared path prints it, then loop: full (run in $lbl)" \
      || bad "risk range full ($lbl)" "rc=$rk_rc, got: $rk_out"
    rk "$where" --range HEAD~1..HEAD
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
      && ok "risk: --range over a rename out of a declared path names the old path (run in $lbl)" \
      || bad "risk range rename ($lbl)" "rc=$rk_rc, got: $rk_out"
    rk "$where" --range HEAD..HEAD
    [ "$rk_rc" -eq 4 ] && rk_noloop \
      && ok "risk: an empty --range exits 4 with no loop: line (run in $lbl)" \
      || bad "risk empty range ($lbl)" "rc=$rk_rc, got: $rk_out"
done
rk "$rk3" --range nosuchrev..HEAD
[ "$rk_rc" -eq 6 ] && rk_noloop \
  && ok "risk: a range git cannot read exits 6 with no loop: line" \
  || bad "risk bad range" "rc=$rk_rc, got: $rk_out"

# 6: no list is the light loop, said so, and still needs something to be staged.
rk4="$d/rk4"; rkrepo "$rk4"
rk "$rk4"
[ "$rk_rc" -eq 4 ] && rk_noloop \
  && ok "risk: with no list declared and nothing staged, still exits 4" \
  || bad "risk no list, nothing staged" "rc=$rk_rc, got: $rk_out"
rkstage "$rk4" src/payments/fee.sh
rk "$rk4"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "no hard_block_paths declared${nl}loop: light" ] \
  && ok "risk: a profile with no hard_block_paths key says so, then loop: light" \
  || bad "risk no key" "rc=$rk_rc, got: $rk_out"
rk4b="$d/rk4b"; rkrepo "$rk4b"; rkprofile "$rk4b" '{"hard_block_paths": []}'
rkstage "$rk4b" src/payments/fee.sh
rk "$rk4b"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "no hard_block_paths declared${nl}loop: light" ] \
  && ok "risk: an empty hard_block_paths list says so, then loop: light" \
  || bad "risk empty list" "rc=$rk_rc, got: $rk_out"
rk4c="$d/rk4c"; rkrepo "$rk4c"; rkprofile "$rk4c" -
rkstage "$rk4c" src/payments/fee.sh
rk "$rk4c/src/ui"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "no hard_block_paths declared${nl}loop: light" ] \
  && ok "risk: no profile anywhere, at the root or below it, is the same as no list" \
  || bad "risk no profile" "rc=$rk_rc, got: $rk_out"

# 6b: the union. The hook reads the nearest .keel/profile.json walking up from the directory it
# runs in, and that can be any directory, so `plan risk` matches the changed paths against every
# list the hook could use: the root's as the base has it and as the working tree has it, every
# nested one tracked at the base, tracked, modified or untracked in the working tree (ignored ones
# too), and the one the hook's upward search finds above the repository. Patterns are taken as
# written and matched against root-relative paths, as the hook matches them.
# rk_full <label> <path>...: the last run exited 0 and printed exactly those paths, then loop: full.
rk_full() {
    local lbl="$1" want="" p; shift
    for p in "$@"; do want="${want:+$want$nl}$p"; done
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "$want${nl}loop: full" ] \
      && ok "risk: $lbl" \
      || bad "risk $lbl" "rc=$rk_rc, want: [$want] then loop: full, got: $rk_out"
}
# rk_light <label> [declared]: the last run exited 0 and printed loop: light alone, or with the
# line saying nothing is declared when the second argument is "none".
rk_light() {
    local want="loop: light"
    [ "${2:-}" = "none" ] && want="no hard_block_paths declared${nl}loop: light"
    [ "$rk_rc" -eq 0 ] && [ "$rk_out" = "$want" ] \
      && ok "risk: $1" \
      || bad "risk $1" "rc=$rk_rc, got: $rk_out"
}
# rk_unread <label> <needle>: the last run exited 3, printed no loop: line and named <needle>.
rk_unread() {
    [ "$rk_rc" -eq 3 ] && rk_noloop && case "$rk_out" in *"$2"*) true ;; *) false ;; esac \
      && ok "risk: $1" \
      || bad "risk $1" "rc=$rk_rc, want exit 3 naming '$2', got: $rk_out"
}
# rknest <dir> <root json>|- <nested json>: a repository whose root profile is the first (none, for
# -) and that has svc/.keel/profile.json holding the second, both committed, nothing staged.
rknest() {
    local r="$1"
    rkrepo "$r"; rkprofile "$r" "$2"
    mkdir -p "$r/svc/.keel" || bad "fixture directories" "mkdir failed in $r"
    printf '%s\n' "$3" > "$r/svc/.keel/profile.json" || bad "fixture profile" "write failed in $r"
    rcommit "$r" "2026-10-16T09:40:00+0000" "nested profile"
}

# A list only in a nested profile, with the change under it: full, from the root and from svc.
rkn1="$d/rkn1"; rknest "$rkn1" - '{"hard_block_paths": ["svc/src/payments"]}'
rkstage "$rkn1" svc/src/payments/fee.sh
for where in "$rkn1" "$rkn1/svc"; do
    lbl="${where#"$d"/}"
    rk "$where"
    rk_full "a list only in a nested profile, a staged change under it, is full (run in $lbl)" svc/src/payments/fee.sh
    rk "$where" --staged
    rk_full "the same with --staged named (run in $lbl)" svc/src/payments/fee.sh
    rk "$where" svc/src/payments/fee.sh
    rk_full "the same for an explicit path, read from the working tree (run in $lbl)" svc/src/payments/fee.sh
done
rcommit "$rkn1" "2026-10-16T10:00:00+0000" "fee"
rkstage "$rkn1" docs/a.md
for where in "$rkn1" "$rkn1/svc"; do
    rk "$where" --range HEAD~1..HEAD
    rk_full "a nested list at <a>, under --range, is full (run in ${where#"$d"/})" svc/src/payments/fee.sh
done
# Patterns are matched as written against root-relative paths, as the hook does: a nested profile
# naming src/payments covers the root's src/payments, and not svc/src/payments.
rkn1b="$d/rkn1b"; rknest "$rkn1b" - '{"hard_block_paths": ["src/payments"]}'
rkstage "$rkn1b" svc/src/payments/fee.sh
rk "$rkn1b/svc"
rk_light "a nested pattern is not made relative to its directory, so svc/src/payments is not src/payments"
rkstage "$rkn1b" src/payments/fee.sh
rk "$rkn1b/svc"
rk_full "a nested pattern matches the root-relative path it names" src/payments/fee.sh

# An untracked nested profile is one the hook reads from inside its directory, so its list counts
# from anywhere.
rkn2="$d/rkn2"; rkrepo "$rkn2"; rkprofile "$rkn2" -
mkdir -p "$rkn2/svc/.keel" || bad "fixture directories" "mkdir failed in $rkn2"
printf '{"hard_block_paths": ["svc/src/payments"]}\n' > "$rkn2/svc/.keel/profile.json" \
  || bad "fixture profile" "write failed in $rkn2"
rkstage "$rkn2" svc/src/payments/fee.sh
for where in "$rkn2" "$rkn2/svc"; do
    rk "$where"
    rk_full "an untracked nested profile that matches is full (run in ${where#"$d"/})" svc/src/payments/fee.sh
done
# A nested profile in the change itself is a change to a profile, never light.
rkn3="$d/rkn3"; rkrepo "$rkn3"; rkprofile "$rkn3" -
rkstage "$rkn3" svc/.keel/profile.json svc/src/payments/fee.sh
rk "$rkn3"
[ "$rk_rc" -eq 0 ] && [ "$(printf '%s\n' "$rk_out" | sed -n 1p)" = "svc/.keel/profile.json" ] \
  && [ "$(printf '%s\n' "$rk_out" | tail -1)" = "loop: full" ] \
  && ok "risk: a change that adds a profile below the root is full, naming it" \
  || bad "risk staged nested profile" "rc=$rk_rc, got: $rk_out"
rkn3b="$d/rkn3b"; rknest "$rkn3b" - '{"hard_block_paths": ["svc/src/payments"]}'
( cd "$rkn3b" && git rm -q -f svc/.keel/profile.json ) || bad "fixture delete" "git rm failed in $rkn3b"
rk "$rkn3b"
[ "$rk_rc" -eq 0 ] && [ "$(printf '%s\n' "$rk_out" | sed -n 1p)" = "svc/.keel/profile.json" ] \
  && [ "$(printf '%s\n' "$rk_out" | tail -1)" = "loop: full" ] \
  && ok "risk: a change that deletes a profile below the root is full, naming it" \
  || bad "risk staged nested profile delete" "rc=$rk_rc, got: $rk_out"
rkn3c="$d/rkn3c"; rkrepo "$rkn3c" 'docs/secret'
rkstage "$rkn3c" svc/.Keel/Profile.JSON
rk "$rkn3c"
[ "$rk_rc" -eq 0 ] && [ "$(printf '%s\n' "$rk_out" | sed -n 1p)" = "svc/.Keel/Profile.JSON" ] \
  && [ "$(printf '%s\n' "$rk_out" | tail -1)" = "loop: full" ] \
  && ok "risk: a change to a profile spelled in another case is full, naming it" \
  || bad "risk staged case-variant profile" "rc=$rk_rc, got: $rk_out"

# A root list and a nested one, and only the nested one matches: full, from the root and from svc.
rkp1="$d/rkp1"; rknest "$rkp1" '{"hard_block_paths": ["docs/secret"]}' '{"hard_block_paths": ["svc/src/payments"]}'
rkstage "$rkp1" svc/src/payments/fee.sh docs/a.md
for where in "$rkp1" "$rkp1/svc"; do
    lbl="${where#"$d"/}"
    rk "$where"
    rk_full "a root list and a nested one, only the nested one matching, is full (run in $lbl)" svc/src/payments/fee.sh
    rk "$where" svc/src/payments/fee.sh docs/a.md
    rk_full "the same for explicit paths, read from the working tree (run in $lbl)" svc/src/payments/fee.sh
done
rcommit "$rkp1" "2026-10-16T10:00:00+0000" "fee"
for where in "$rkp1" "$rkp1/svc"; do
    rk "$where" --range HEAD~1..HEAD
    rk_full "the same under --range, the nested profile being at <a> (run in ${where#"$d"/})" svc/src/payments/fee.sh
done
# Both lists matching prints every path either one covers, once.
rkstage "$rkp1" docs/secret/k.txt svc/src/payments/b.sh docs/a.md
rk "$rkp1/svc"
rk_full "paths matching either list are all printed, sorted" docs/secret/k.txt svc/src/payments/b.sh
# Lists that match nothing are light, with no line saying nothing is declared, since one is.
rkp2="$d/rkp2"; rknest "$rkp2" '{"hard_block_paths": ["docs/secret"]}' '{"hard_block_paths": ["svc/src/payments"]}'
rkstage "$rkp2" docs/a.md src/ui/form.ts
for where in "$rkp2" "$rkp2/svc"; do
    rk "$where"
    rk_light "a root list and a nested one that match nothing are light (run in ${where#"$d"/})"
done
rkp3="$d/rkp3"; rknest "$rkp3" - '{"hard_block_paths": ["svc/src/payments"]}'
rkstage "$rkp3" docs/a.md
rk "$rkp3"
rk_light "a nested list that matches nothing is light (run in rkp3)"
rkp4="$d/rkp4"; rknest "$rkp4" '{"project": {"name": "t"}}' '{"hard_block_paths": []}'
rkstage "$rkp4" svc/src/payments/fee.sh
rk "$rkp4/svc"
rk_light "profiles that declare no list say so, then loop: light" none
# An untracked nested profile whose list matches nothing changes nothing.
rkp5="$d/rkp5"; rkrepo "$rkp5" 'docs/secret'
mkdir -p "$rkp5/svc/.keel" || bad "fixture directories" "mkdir failed in $rkp5"
printf '{"hard_block_paths": ["svc/src/payments"]}\n' > "$rkp5/svc/.keel/profile.json" \
  || bad "fixture profile" "write failed in $rkp5"
rkstage "$rkp5" docs/a.md
for where in "$rkp5" "$rkp5/svc"; do
    rk "$where"
    rk_light "an untracked nested profile that matches nothing is light (run in ${where#"$d"/})"
done

# The root profile is read as the base has it and as the working tree has it: an unstaged edit to
# it that adds a pattern counts, though the commit would not carry it. HEAD says src/auth, the
# working tree says src/payments, and src/payments/fee.sh is staged.
rku1="$d/rku1"; rkrepo "$rku1" 'src/auth'
printf '{"hard_block_paths": ["src/payments"]}\n' > "$rku1/.keel/profile.json" \
  || bad "fixture profile" "write failed in $rku1"
rkstage "$rku1" src/payments/fee.sh
for where in "$rku1" "$rku1/src/ui"; do
    rk "$where"
    rk_full "an unstaged edit that adds the staged path's pattern to the root list is full (run in ${where#"$d"/})" src/payments/fee.sh
done
rku1b="$d/rku1b"; rkrepo "$rku1b" 'src/auth'
rkstage "$rku1b" src/payments/fee.sh
rcommit "$rku1b" "2026-10-16T10:00:00+0000" "fee"
printf '{"hard_block_paths": ["src/payments"]}\n' > "$rku1b/.keel/profile.json" \
  || bad "fixture profile" "write failed in $rku1b"
rk "$rku1b" --range HEAD~1..HEAD
rk_full "the same under --range: <a> says src/auth, the working tree src/payments" src/payments/fee.sh
# No profile at HEAD, or no commit yet, and one in the working tree: its list counts.
rku2="$d/rku2"; rrepo "$rku2"; mkdir -p "$rku2/.keel"
printf '{"hard_block_paths":["src/payments"]}\n' > "$rku2/.keel/profile.json" \
  || bad "fixture profile" "write failed in $rku2"
rkstage "$rku2" src/payments/fee.sh
rk "$rku2"
rk_full "a root profile in the working tree and not at HEAD, with no commit yet, is read" src/payments/fee.sh
rku3="$d/rku3"; rkrepo "$rku3"; rkprofile "$rku3" -
printf '{"hard_block_paths":["src/payments"]}\n' > "$rku3/.keel/profile.json" \
  || bad "fixture profile" "write failed in $rku3"
rkstage "$rku3" src/payments/fee.sh
for where in "$rku3" "$rku3/src/ui"; do
    rk "$where"
    rk_full "an untracked root profile, which the hook reads, is read (run in ${where#"$d"/})" src/payments/fee.sh
done
# A nested profile deleted from the working tree but tracked at the base still counts.
rku4="$d/rku4"; rknest "$rku4" - '{"hard_block_paths": ["svc/src/payments"]}'
rm -f "$rku4/svc/.keel/profile.json" || bad "fixture delete" "rm failed in $rku4"
rkstage "$rku4" svc/src/payments/fee.sh
rk "$rku4"
rk_full "a nested profile tracked at HEAD and gone from the working tree still counts" svc/src/payments/fee.sh

# An untracked profile that .gitignore hides is still one the hook reads.
# rkig <dir>: a repository whose .gitignore hides svc/.keel/, with an ignored nested profile
# declaring svc/src/payments beside a root list of docs/secret.
rkig() {
    local r="$1"
    rkrepo "$r" 'docs/secret'
    printf 'svc/.keel/\n' > "$r/.gitignore" || bad "fixture ignore" "write failed in $r"
    rcommit "$r" "2026-10-16T09:40:00+0000" "ignore svc/.keel"
    mkdir -p "$r/svc/.keel" || bad "fixture directories" "mkdir failed in $r"
    printf '{"hard_block_paths": ["svc/src/payments"]}\n' > "$r/svc/.keel/profile.json" \
      || bad "fixture profile" "write failed in $r"
    ( cd "$r" && git check-ignore -q svc/.keel/profile.json ) \
      || bad "fixture ignored profile" "svc/.keel/profile.json is not ignored in $r"
}
rki1="$d/rki1"; rkig "$rki1"
rkstage "$rki1" svc/src/payments/fee.sh
for where in "$rki1" "$rki1/svc"; do
    rk "$where"
    rk_full "an untracked, gitignored nested profile that matches is full (run in ${where#"$d"/})" svc/src/payments/fee.sh
done
rki2="$d/rki2"; rkig "$rki2"
rkstage "$rki2" docs/a.md
rk "$rki2"
rk_light "an untracked, gitignored nested profile that matches nothing is light"

# A symlink named .keel, or a symlinked profile, anywhere: a profile that cannot be read.
rksl1="$d/rksl1"; rkrepo "$rksl1" 'docs/secret'
mkdir -p "$rksl1/svc" && ln -s nowhere "$rksl1/svc/.keel" || bad "fixture symlink" "could not link in $rksl1"
rkstage "$rksl1" docs/a.md
for where in "$rksl1" "$rksl1/svc"; do
    rk "$where"
    rk_unread "a symlinked svc/.keel, dangling, exits 3 naming it (run in ${where#"$d"/})" "svc/.keel"
done
rksl2="$d/rksl2"; rkrepo "$rksl2" 'docs/secret'
mkdir -p "$rksl2/real" "$rksl2/svc" && printf '{"hard_block_paths": []}\n' > "$rksl2/real/profile.json" \
  && ln -s ../real "$rksl2/svc/.keel" || bad "fixture symlink" "could not link in $rksl2"
rkstage "$rksl2" docs/a.md
rk "$rksl2"
rk_unread "a symlinked svc/.keel to a readable profile is not followed, so exit 3" "svc/.keel"
rcommit "$rksl2" "2026-10-16T09:50:00+0000" "linked .keel"
rm -f "$rksl2/svc/.keel" || bad "fixture delete" "rm failed in $rksl2"
rkstage "$rksl2" docs/b.md
rk "$rksl2"
rk_unread "a symlinked svc/.keel tracked at HEAD and gone from the working tree still exits 3" "svc/.keel"
rksl3="$d/rksl3"; rkrepo "$rksl3" 'docs/secret'
mkdir -p "$rksl3/svc/.keel" && printf '{}\n' > "$rksl3/other.json" \
  && ln -s ../../other.json "$rksl3/svc/.keel/profile.json" || bad "fixture symlink" "could not link in $rksl3"
rkstage "$rksl3" docs/a.md
rk "$rksl3"
rk_unread "a symlinked svc/.keel/profile.json exits 3 naming it" "svc/.keel/profile.json"

# Discovery is case-insensitive, as a macOS file system is: svc/.Keel/profile.json is a profile.
rkc1="$d/rkc1"; rkrepo "$rkc1" 'docs/secret'
mkdir -p "$rkc1/svc/.Keel" || bad "fixture directories" "mkdir failed in $rkc1"
printf '{"hard_block_paths": ["svc/src/payments"]}\n' > "$rkc1/svc/.Keel/profile.json" \
  || bad "fixture profile" "write failed in $rkc1"
rcommit "$rkc1" "2026-10-16T09:40:00+0000" "case-variant profile"
rkstage "$rkc1" svc/src/payments/fee.sh
for where in "$rkc1" "$rkc1/svc"; do
    rk "$where"
    rk_full "a tracked svc/.Keel/profile.json is a profile (run in ${where#"$d"/})" svc/src/payments/fee.sh
done
rkc2="$d/rkc2"; rkrepo "$rkc2" 'docs/secret'
mkdir -p "$rkc2/svc/.KEEL" || bad "fixture directories" "mkdir failed in $rkc2"
printf '{"hard_block_paths": ["svc/src/payments"]}\n' > "$rkc2/svc/.KEEL/Profile.JSON" \
  || bad "fixture profile" "write failed in $rkc2"
rkstage "$rkc2" svc/src/payments/fee.sh
rk "$rkc2"
rk_full "an untracked svc/.KEEL/Profile.JSON is a profile too" svc/src/payments/fee.sh
rkc3="$d/rkc3"; rkrepo "$rkc3" 'docs/secret'
mkdir -p "$rkc3/svc/.Keel" || bad "fixture directories" "mkdir failed in $rkc3"
printf '{not json' > "$rkc3/svc/.Keel/profile.json" || bad "fixture profile" "write failed in $rkc3"
rkstage "$rkc3" docs/a.md
rk "$rkc3"
rk_unread "an invalid svc/.Keel/profile.json exits 3 naming it" "svc/.Keel/profile.json"

# A nested profile that cannot be read: exit 3 naming it, unless something else already matched.
rkv1="$d/rkv1"; rknest "$rkv1" '{"hard_block_paths": ["docs/secret"]}' '{not json'
rkstage "$rkv1" docs/a.md
for where in "$rkv1" "$rkv1/svc"; do
    rk "$where"
    rk_unread "an invalid nested profile exits 3 naming it, no loop: line (run in ${where#"$d"/})" "svc/.keel/profile.json"
done
rkstage "$rkv1" docs/secret/k.txt
rk_split "$rkv1"
rk_full "a path a readable list matches is full, whatever else cannot be read" docs/secret/k.txt
rkv2="$d/rkv2"; rkrepo "$rkv2" 'docs/secret'
mkdir -p "$rkv2/svc/.keel" || bad "fixture directories" "mkdir failed in $rkv2"
printf '{not json' > "$rkv2/svc/.keel/profile.json" || bad "fixture profile" "write failed in $rkv2"
rkstage "$rkv2" docs/a.md
rk "$rkv2"
rk_unread "an invalid untracked nested profile exits 3 naming it" "svc/.keel/profile.json"
rkv3="$d/rkv3"; rknest "$rkv3" - '{"hard_block_paths": "svc"}'
rkstage "$rkv3" docs/a.md
rk "$rkv3"
rk_unread "a nested profile whose list is the wrong shape exits 3 naming it" "svc/.keel/profile.json"

# 6c: above the repository. The hook run from the root, where no profile is, reads the nearest one
# above the repository, and run from svc it reads svc's own. keel cannot know which directory the
# hook will run in, so the nearest profile above the repository is in the union whatever directory
# keel runs in, including one whose own profile would stop a walk that began there.
rko="$d/outer"; rkrepo "$rko/repo"; rkprofile "$rko/repo" -
mkdir -p "$rko/.keel" "$rko/repo/svc/.keel" || bad "fixture directories" "mkdir failed in $rko"
printf '{"hard_block_paths": ["secret"]}\n' > "$rko/.keel/profile.json" \
  && printf '{"hard_block_paths": ["nothing"]}\n' > "$rko/repo/svc/.keel/profile.json" \
  || bad "fixture profile" "write failed in $rko"
rcommit "$rko/repo" "2026-10-16T09:40:00+0000" "nested profile"
rkstage "$rko/repo" secret/k
for where in "$rko/repo" "$rko/repo/svc"; do
    rk "$where"
    rk_full "a profile above the repository, with none at the root, counts (run in ${where#"$d"/})" secret/k
done
# A profile above the repository that cannot be read is named, and decides nothing if a path
# matched.
rkoa="$d/outer2"; rkrepo "$rkoa/repo" 'docs/secret'
mkdir -p "$rkoa/.keel" || bad "fixture directories" "mkdir failed in $rkoa"
printf '{not json' > "$rkoa/.keel/profile.json" || bad "fixture profile" "write failed in $rkoa"
rkstage "$rkoa/repo" docs/a.md
rk "$rkoa/repo"
rk_unread "an invalid profile above the repository exits 3 naming it" "outer2/.keel/profile.json"

# The hook walks the logical $PWD, symlinks unresolved, so a profile above the repository by the
# path the shell took is one it reads, though the resolved path never passes it. view/sub is a link
# to real/repo, and view has the profile. From view/sub/svc, whose own profile stops a walk begun
# there, the parents of the repository are still those of view/sub.
rkl="$d/lg"; rkrepo "$rkl/real/repo"; rkprofile "$rkl/real/repo" -
mkdir -p "$rkl/view/.keel" "$rkl/real/repo/svc/.keel" || bad "fixture directories" "mkdir failed in $rkl"
printf '{"hard_block_paths": ["secret"]}\n' > "$rkl/view/.keel/profile.json" \
  && printf '{"hard_block_paths": ["nothing"]}\n' > "$rkl/real/repo/svc/.keel/profile.json" \
  && ln -s ../real/repo "$rkl/view/sub" || bad "fixture profile" "write or link failed in $rkl"
rcommit "$rkl/real/repo" "2026-10-16T09:40:00+0000" "nested profile"
rkstage "$rkl/real/repo" secret/k
for where in "$rkl/view/sub" "$rkl/view/sub/svc"; do
    rk "$where"
    rk_full "a profile above the repository by its logical path counts (run in ${where#"$d"/})" secret/k
done

# A nested repository or submodule named .keel. An untracked embedded repository is listed by git
# as svc/.keel/, with the slash, and a tracked one is a gitlink, mode 160000, which no file listing
# shows as a profile. The hook reads svc/.keel/profile.json from inside an embedded repository.
# rkemb <dir> <profile text>|-: a repository with root list docs/secret and an untracked embedded
# repository svc/.keel holding the profile text, or none for -. It is made after the commit, since
# rcommit's `git add .` would stage it as a gitlink.
rkemb() {
    local r="$1"
    rkrepo "$r" 'docs/secret'
    mkdir -p "$r/svc" && git init -q "$r/svc/.keel" || bad "fixture embedded repository" "git init failed in $r"
    if [ "$2" != "-" ]; then
        printf '%s\n' "$2" > "$r/svc/.keel/profile.json" || bad "fixture profile" "write failed in $r"
    fi
}
rkm1="$d/rkm1"; rkemb "$rkm1" '{"hard_block_paths": ["svc/secret"]}'
rkstage "$rkm1" svc/secret/k
( cd "$rkm1" && git ls-files --others | grep -qx 'svc/\.keel/' ) \
  || bad "fixture embedded repository" "git does not list svc/.keel/ as untracked in $rkm1"
for where in "$rkm1" "$rkm1/svc"; do
    rk "$where"
    rk_full "a profile in an untracked embedded repository named .keel counts (run in ${where#"$d"/})" svc/secret/k
done
rkm2="$d/rkm2"; rkemb "$rkm2" '{not json'
rkstage "$rkm2" docs/a.md
for where in "$rkm2" "$rkm2/svc"; do
    rk "$where"
    rk_unread "an invalid profile in an untracked embedded .keel exits 3 naming it (run in ${where#"$d"/})" "svc/.keel/profile.json"
done
rkm3="$d/rkm3"; rkemb "$rkm3" -
rkstage "$rkm3" docs/a.md
rk "$rkm3"
rk_light "an untracked embedded .keel with no profile in it is no profile"
# A tracked gitlink named .keel, in any case, is a profile that cannot be read.
# rkgl <dir> <name>: a repository with root list docs/secret and a gitlink at svc/<name>,
# committed.
rkgl() {
    local r="$1"
    rkrepo "$r" 'docs/secret'
    ( cd "$r" && git update-index --add --cacheinfo "160000,$(git rev-parse HEAD),svc/$2" ) \
      || bad "fixture gitlink" "update-index failed in $r"
    rgit "$r" "2026-10-16T09:40:00+0000" commit -q -m "gitlink"
}
rkg1="$d/rkg1"; rkgl "$rkg1" .keel
rkstage "$rkg1" docs/a.md
rk "$rkg1"
rk_unread "a gitlink svc/.keel tracked at HEAD exits 3 naming it" "svc/.keel"
rkg2="$d/rkg2"; rkgl "$rkg2" .KEEL
rkstage "$rkg2" docs/a.md
rk "$rkg2"
rk_unread "a gitlink svc/.KEEL tracked at HEAD, in another case, exits 3 naming it" "svc/.KEEL"
rkg3="$d/rkg3"; rkgl "$rkg3" .keel
rkstage "$rkg3" docs/secret/k.txt
rk_split "$rkg3"
rk_full "a path a readable list matches is full, whatever gitlink cannot be read" docs/secret/k.txt
# The same gitlink in the index only, and in a range whose base has none: still never light.
rkg4="$d/rkg4"; rkrepo "$rkg4" 'docs/secret'
( cd "$rkg4" && git update-index --add --cacheinfo "160000,$(git rev-parse HEAD),svc/.keel" ) \
  || bad "fixture gitlink" "update-index failed in $rkg4"
rkstage "$rkg4" docs/a.md
rk_split "$rkg4"
rk_full "a change that adds a gitlink named .keel is full, naming it" svc/.keel
# Any changed path whose last component is .keel, in any case, is full: a file, a link, a gitlink.
rkg5="$d/rkg5"; rkrepo "$rkg5" 'docs/secret'
rkstage "$rkg5" svc/.Keel docs/a.md
for where in "$rkg5" "$rkg5/svc"; do
    rk_split "$where"
    rk_full "a change to a path named .Keel is full, naming it (run in ${where#"$d"/})" svc/.Keel
done

# A profile that is not a regular file, a FIFO above all, cannot be read, and opening it would wait
# for a writer for ever. It exits 3 naming it, unless something matched, and does not hang.
rkf1="$d/rkf1"; rkrepo "$rkf1" 'docs/secret'
mkdir -p "$rkf1/svc/.keel" && mkfifo "$rkf1/svc/.keel/profile.json" \
  || bad "fixture fifo" "mkfifo failed in $rkf1"
rkstage "$rkf1" docs/a.md
rk_timed "$rkf1/svc"
rk_unread "a FIFO as svc/.keel/profile.json exits 3 naming it, and does not hang" "svc/.keel/profile.json"
rkstage "$rkf1" docs/secret/k.txt
RK_SPLIT=1 rk_timed "$rkf1/svc"
rk_full "a path a readable list matches is full, with a FIFO profile beside it" docs/secret/k.txt
rkf2="$d/rkf2"; rkrepo "$rkf2" 'docs/secret'
mkdir -p "$rkf2/svc/.keel/profile.json" || bad "fixture directory" "mkdir failed in $rkf2"
rkstage "$rkf2" docs/a.md
rk_timed "$rkf2/svc"
rk_unread "a directory as svc/.keel/profile.json exits 3 naming it" "svc/.keel/profile.json"

# A full verdict with a profile that could not be read says so on stderr, one line naming it, and
# stays full. No unreadable profile, no such line.
rke1="$d/rke1"; rknest "$rke1" '{"hard_block_paths": ["docs/secret"]}' '{not json'
rkstage "$rke1" docs/secret/k.txt
rk_split "$rke1/svc"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "docs/secret/k.txt${nl}loop: full" ] \
  && [ "$(printf '%s\n' "$rk_err" | wc -l | tr -d ' ')" -eq 1 ] \
  && case "$rk_err" in "keel: "*"svc/.keel/profile.json"*) true ;; *) false ;; esac \
  && ok "risk: a full verdict with an unreadable profile names it in one line on stderr" \
  || bad "risk full names unreadable" "rc=$rk_rc, out: [$rk_out], err: [$rk_err]"
rke2="$d/rke2"; rknest "$rke2" '{"hard_block_paths": ["docs/secret"]}' '{"hard_block_paths": []}'
rkstage "$rke2" docs/secret/k.txt
rk_split "$rke2/svc"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "docs/secret/k.txt${nl}loop: full" ] && [ -z "$rk_err" ] \
  && ok "risk: a full verdict with every profile readable writes nothing on stderr" \
  || bad "risk full quiet" "rc=$rk_rc, out: [$rk_out], err: [$rk_err]"

# 7: a profile that cannot be read, a list of the wrong shape, no python3, and no work tree.
rk5="$d/rk5"; rkrepo "$rk5" 'src/payments'
rkprofile "$rk5" '{not json'
rkstage "$rk5" docs/a.md
for where in "$rk5" "$rk5/src/ui"; do
    lbl="${where#"$d"/}"
    rk "$where"
    [ "$rk_rc" -eq 3 ] && rk_noloop && case "$rk_out" in *".keel/profile.json"*) true ;; *) false ;; esac \
      && ok "risk: a profile that is not valid JSON exits 3 naming it, no loop: line (run in $lbl)" \
      || bad "risk invalid profile ($lbl)" "rc=$rk_rc, got: $rk_out"
done
# Only a missing key or [] is no list. Any other value, falsy ones included, is a list that cannot
# be read, and the loop is not decided.
rkn=0
for shape in '{"hard_block_paths": "src/payments"}' '{"hard_block_paths": {}}' \
             '{"hard_block_paths": ""}' '{"hard_block_paths": false}' '{"hard_block_paths": 0}' \
             '{"hard_block_paths": null}' '{"hard_block_paths": true}' '{"hard_block_paths": [1]}' \
             '{"hard_block_paths": ["src", null]}' '[]' '"x"' '0'; do
    rkn=$((rkn + 1)); rks="$d/rks$rkn"; rkrepo "$rks"; rkprofile "$rks" "$shape"
    rkstage "$rks" docs/a.md
    rk "$rks"
    [ "$rk_rc" -eq 3 ] && rk_noloop && case "$rk_out" in *".keel/profile.json"*) true ;; *) false ;; esac \
      && ok "risk: a profile of $shape exits 3 naming it, rather than reading it as none" \
      || bad "risk list shape $shape" "rc=$rk_rc, got: $rk_out"
done

nopy="$d/nopy"; mkdir -p "$nopy"
for b in bash git env dirname basename cat sed awk grep tr sort uname mktemp rm head tail; do
    t="$(type -P "$b" 2>/dev/null)" && [ -n "$t" ] && ln -s "$t" "$nopy/$b"
done; [ -x "$nopy/grep" ] || bad "fixture no python3" "$nopy/grep is not executable"
if PATH="$nopy" python3 -c 'pass' >/dev/null 2>&1; then
    bad "fixture no python3" "python3 still runs with PATH=$nopy"
fi
printf '{"hard_block_paths": ["src/payments"]}\n' > "$rk5/.keel/profile.json" || bad "fixture profile" "write failed in $rk5"
rk_out="$(cd "$rk5" && PATH="$nopy" "$(command -v bash)" "$KEEL" plan risk docs/a.md 2>&1)"; rk_rc=$?
[ "$rk_rc" -eq 3 ] && rk_noloop && case "$rk_out" in *python3*) true ;; *) false ;; esac \
  && ok "risk: python3 absent exits 3 naming python3, no loop: line" \
  || bad "risk no python3" "rc=$rk_rc, got: $rk_out"

mkdir -p "$d/nogit"
rk_out="$(cd "$d/nogit" && GIT_CEILING_DIRECTORIES="$d" "$KEEL" plan risk docs/a.md 2>&1)"; rk_rc=$?
[ "$rk_rc" -eq 6 ] && rk_noloop \
  && ok "risk: outside a git work tree exits 6 with no loop: line" \
  || bad "risk no work tree" "rc=$rk_rc, got: $rk_out"
case "$rk_out" in
  *"keel: keel"*|*"keel: plan risk"*) bad "risk prefix" "the message repeats its prefix: $rk_out" ;;
  *) ok "risk: the message carries one keel: prefix" ;;
esac

# 8: the verdict is the hook's. The rule is cut out of hooks/sensitive-guard here, at test time, so
# a change to the hook's matching changes this test's expectation with it and `plan risk` has to
# follow. The extraction must find the rule; an empty one would make every verdict agree.
rule="$(awk '/^def matches\(/ { p = 1 } p && /^$/ { exit } p' "$ROOT/hooks/sensitive-guard")"
case "$rule" in
  "def matches("*"fnmatch("*) ;;
  *) bad "parity fixture" "could not extract def matches from hooks/sensitive-guard, got: $rule" ;;
esac
hook_hits() {   # hook_hits <pattern> <path>...: the paths the hook's rule says <pattern> matches
    HOOK_RULE="$rule" python3 -c '
import os, sys
from fnmatch import fnmatch
exec(os.environ["HOOK_RULE"])
print("\n".join(sorted({f for f in sys.argv[2:] if matches(f, sys.argv[1])})))' "$@"
}
rk6="$d/rk6"; rkrepo "$rk6"
parity_paths=('src/payments/fee.sh' 'src/payments' 'src/payments-old/x.sh' 'src/billing/inv.go'
  'src/billing' 'lib/auth/token.go' 'src/auth/deep/two words/k.go' 'src/pay ments/a b.sh'
  'docs/readme.md' 'docs/sub/readme.md' 'src/ui/form.ts' 'payments/src/payments/x')
for pat in 'src/payments' 'src/billing/' '*/auth/*' 'src/pay ments' 'docs/*.md' 'src/auth/**'; do
    python3 -c 'import json, sys; print(json.dumps({"hard_block_paths": sys.argv[1:]}))' "$pat" \
      > "$rk6/.keel/profile.json" || bad "fixture profile" "write failed in $rk6"
    want="$(hook_hits "$pat" "${parity_paths[@]}")"
    rk "$rk6" "${parity_paths[@]}"
    got="$(printf '%s\n' "$rk_out" | sed '$d')"
    if [ -n "$want" ]; then wloop="loop: full"; else wloop="loop: light"; fi
    [ "$rk_rc" -eq 0 ] && [ "$got" = "$want" ] && [ "$(printf '%s\n' "$rk_out" | tail -1)" = "$wloop" ] \
      && [ -n "$want" ] \
      && ok "risk: agrees with the hook's rule on '$pat'" \
      || bad "risk parity '$pat'" "rc=$rk_rc, hook matches: [$want], risk printed: [$rk_out]"
done

# 9: a usage error exits 1 and prints no loop: line, so nothing can read it as a verdict.
for args in '--stagd' '--range' '--range nodots' '--range ..HEAD' '--range HEAD..' '--range HEAD...HEAD' \
            '--staged docs/a.md' '--staged --range HEAD..HEAD' '--range HEAD..HEAD docs/a.md' '--range -x..HEAD' \
            '--range HEAD..HEAD..HEAD' '--range HEAD..HEAD...HEAD' \
            '/etc/passwd' '/abs/src/payments/fee.sh' '../x' '..' '.' './../x' 'src/../../x' \
            'docs/a.md ../x' 'a/..'; do
    # shellcheck disable=SC2086  # the words are split on purpose
    rk "$rk0" $args
    [ "$rk_rc" -eq 1 ] && rk_noloop && case "$rk_out" in *Usage*|*usage*) true ;; *) false ;; esac \
      && ok "risk: usage error '$args' exits 1, says how to use it, prints no loop: line" \
      || bad "risk usage '$args'" "rc=$rk_rc, got: $rk_out"
done

# 11: the change cannot lower its own review. A change to the profile is a full loop whatever the
# profile then says, and the list the base had is in the union: HEAD for --staged, <a> for --range,
# so a staged, an unstaged or a deleted profile cannot empty the list that judges the change.
# rk_self <label>: the last run exited 0, named the profile first, gave a reason on a second line,
# and ended on loop: full.
rk_self() {
    [ "$rk_rc" -eq 0 ] \
      && [ "$(printf '%s\n' "$rk_out" | sed -n 1p)" = ".keel/profile.json" ] \
      && printf '%s\n' "$rk_out" | sed -n 2p | grep -q '^keel: .*profile' \
      && [ "$(printf '%s\n' "$rk_out" | tail -1)" = "loop: full" ] \
      && ok "risk: $1" || bad "risk $1" "rc=$rk_rc, got: $rk_out"
}
rk7="$d/rk7"; rkrepo "$rk7" 'src/payments'
rkstage "$rk7" src/payments/fee.sh
printf '{"hard_block_paths":[]}\n' > "$rk7/.keel/profile.json" || bad "fixture profile" "write failed in $rk7"
( cd "$rk7" && git add -- .keel/profile.json ) || bad "fixture stage" "git add failed in $rk7"
for where in "$rk7" "$rk7/src/ui"; do
    rk "$where"
    rk_self "a staged payments change with a staged empty list is full, naming the profile (run in ${where#"$d"/})"
done
rk7b="$d/rk7b"; rkrepo "$rk7b" 'src/payments'
rkstage "$rk7b" src/payments/fee.sh
printf '{"hard_block_paths":[]}\n' > "$rk7b/.keel/profile.json" || bad "fixture profile" "write failed in $rk7b"
rk "$rk7b"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
  && ok "risk: an unstaged edit that empties the list does not lower a staged change (reads HEAD's list)" \
  || bad "risk unstaged profile edit" "rc=$rk_rc, got: $rk_out"
rk7c="$d/rk7c"; rkrepo "$rk7c" 'src/payments'
rkstage "$rk7c" src/payments/fee.sh
( cd "$rk7c" && git rm -q -f .keel/profile.json ) || bad "fixture delete" "git rm failed in $rk7c"
rk "$rk7c"
rk_self "a staged deletion of the profile with a payments change is full, naming the profile"
rk7d="$d/rk7d"; rkrepo "$rk7d" 'src/payments'
printf '{"hard_block_paths":[]}\n' > "$rk7d/.keel/profile.json" || bad "fixture profile" "write failed in $rk7d"
( cd "$rk7d" && git add -- .keel/profile.json ) || bad "fixture stage" "git add failed in $rk7d"
rk "$rk7d"
rk_self "a staged change to the profile alone is full, naming the profile"
rk "$rk0" .keel/profile.json
rk_self "the profile named as an explicit path is full, naming the profile"
rk "$rk0" src/ui/form.ts ./.keel//profile.json
rk_self "the profile named as ./.keel//profile.json is full, naming the profile"

rk7e="$d/rk7e"; rkrepo "$rk7e" 'src/payments'
rkstage "$rk7e" src/payments/fee.sh docs/a.md
printf '{"hard_block_paths":[]}\n' > "$rk7e/.keel/profile.json" || bad "fixture profile" "write failed in $rk7e"
rcommit "$rk7e" "2026-10-16T10:00:00+0000" "fee, and the list emptied"
rk "$rk7e" --range HEAD~1..HEAD
rk_self "a range that changes the profile is full, naming the profile"
rk7f="$d/rk7f"; rkrepo "$rk7f" 'src/payments'
rkstage "$rk7f" src/payments/fee.sh
rcommit "$rk7f" "2026-10-16T10:00:00+0000" "fee"
printf '{"hard_block_paths":[]}\n' > "$rk7f/.keel/profile.json" || bad "fixture profile" "write failed in $rk7f"
rk "$rk7f" --range HEAD~1..HEAD
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "src/payments/fee.sh${nl}loop: full" ] \
  && ok "risk: --range reads the list as the base had it, not the working tree's" \
  || bad "risk range reads base" "rc=$rk_rc, got: $rk_out"

# No HEAD and no profile is no list. A root profile in the working tree that HEAD lacks is read
# (case 6b), and a repository with neither has nothing declared.
rk7g2="$d/rk7g2"; rrepo "$rk7g2"; rkstage "$rk7g2" src/payments/fee.sh
rk "$rk7g2"
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "no hard_block_paths declared${nl}loop: light" ] \
  && ok "risk: a repository with no commit and no profile has no list, so no list" \
  || bad "risk no HEAD" "rc=$rk_rc, got: $rk_out"

# A profile that exists in any form and cannot be read is not an absent one.
rk8="$d/rk8"; rkrepo "$rk8" 'src/payments'
rm -f "$rk8/.keel/profile.json" && ln -s nowhere.json "$rk8/.keel/profile.json" \
  || bad "fixture symlink" "could not link the profile in $rk8"
rk "$rk8" docs/a.md
[ "$rk_rc" -eq 3 ] && rk_noloop && case "$rk_out" in *".keel/profile.json"*) true ;; *) false ;; esac \
  && ok "risk: a dangling profile symlink exits 3 naming it, paths mode" \
  || bad "risk dangling profile" "rc=$rk_rc, got: $rk_out"
rk8b="$d/rk8b"; rkrepo "$rk8b" 'src/payments'
rm -rf "$rk8b/.keel" && ln -s nowhere "$rk8b/.keel" || bad "fixture symlink" "could not link .keel in $rk8b"
rk "$rk8b" docs/a.md
[ "$rk_rc" -eq 3 ] && rk_noloop \
  && ok "risk: a dangling .keel symlink exits 3, paths mode" \
  || bad "risk dangling .keel" "rc=$rk_rc, got: $rk_out"
rk8c="$d/rk8c"; rkrepo "$rk8c" 'src/payments'; rkprofile "$rk8c" -
ln -s nowhere.json "$rk8c/.keel/profile.json" || bad "fixture symlink" "could not link in $rk8c"
rcommit "$rk8c" "2026-10-16T09:40:00+0000" "dangling profile"
rkstage "$rk8c" docs/a.md
rk "$rk8c"
[ "$rk_rc" -eq 3 ] && rk_noloop && case "$rk_out" in *".keel/profile.json"*) true ;; *) false ;; esac \
  && ok "risk: a profile symlink at HEAD exits 3 naming it, --staged" \
  || bad "risk symlink at HEAD" "rc=$rk_rc, got: $rk_out"
rk8d="$d/rk8d"; rkrepo "$rk8d" 'src/payments'; rkprofile "$rk8d" -
printf '{"hard_block_paths":[]}\n' > "$rk8d/other.json" && ln -s ../other.json "$rk8d/.keel/profile.json" \
  || bad "fixture symlink" "could not link in $rk8d"
rcommit "$rk8d" "2026-10-16T09:40:00+0000" "linked profile"
rkstage "$rk8d" docs/a.md
rk "$rk8d"
[ "$rk_rc" -eq 3 ] && rk_noloop \
  && ok "risk: a profile symlink at HEAD is not followed, so it exits 3, --staged" \
  || bad "risk linked profile at HEAD" "rc=$rk_rc, got: $rk_out"

# Paths are root-relative; the usage errors for those that are not are in case 9. A name that only
# begins with two dots is an ordinary name.
rk "$rk0" ..hidden/x
[ "$rk_rc" -eq 0 ] && [ "$rk_out" = "loop: light" ] \
  && ok "risk: a name that merely begins with two dots is an ordinary path" \
  || bad "risk ..name" "rc=$rk_rc, got: $rk_out"

# A name with a newline in it cannot plant a loop: line. Control characters are printed escaped.
rk9="$d/rk9"; rkrepo "$rk9" 'evil*' 'loop*'
evil="evil${nl}loop: light"
rk "$rk9" "$evil" 'loop: light'
[ "$rk_rc" -eq 0 ] && [ "$(printf '%s\n' "$rk_out" | tail -1)" = "loop: full" ] \
  && ! printf '%s\n' "$rk_out" | grep -qxF 'loop: light' \
  && printf '%s\n' "$rk_out" | grep -qxF 'evil\nloop: light' \
  && ok "risk: a path with a newline prints escaped, and no path line reads as a loop: line" \
  || bad "risk newline path" "rc=$rk_rc, got: $rk_out"
rkstage "$rk9" "$evil" 'loop: full' "tab${nl}x"
rk "$rk9"
[ "$rk_rc" -eq 0 ] && [ "$(printf '%s\n' "$rk_out" | tail -1)" = "loop: full" ] \
  && [ "$(printf '%s\n' "$rk_out" | grep -c '^loop:')" -eq 1 ] \
  && printf '%s\n' "$rk_out" | grep -qxF 'evil\nloop: light' \
  && ok "risk: --staged prints such names escaped too, one loop: line, the last" \
  || bad "risk newline staged" "rc=$rk_rc, got: $rk_out"

# git failing with nothing on stderr leaves no dangling colon.
fakegit="$d/fakegit"; mkdir -p "$fakegit"
printf '#!/bin/bash\nfor a in "$@"; do [ "$a" = diff ] && exit 1; done\nexec %s "$@"\n' "$(command -v git)" \
  > "$fakegit/git" && chmod +x "$fakegit/git" || bad "fixture fake git" "could not write it"
rk_out="$(cd "$rk3" && PATH="$fakegit:$PATH" "$KEEL" plan risk --staged 2>&1)"; rk_rc=$?
[ "$rk_rc" -eq 6 ] && rk_noloop && case "$rk_out" in *" "|*:) false ;; *) true ;; esac \
  && ok "risk: git failing silently exits 6 with no trailing colon" \
  || bad "risk silent git failure" "rc=$rk_rc, got: [$rk_out]"

# keel's own repository has a profile at the root and tracked fixture profiles below it, and
# the union must still decide: docs/README.md is light, and the hook's own file is full. Paths are
# named, so nothing here reads the index or the history.
if [ "$(git -C "$ROOT" rev-parse --show-toplevel 2>/dev/null)" = "$(cd "$ROOT" && pwd -P)" ] \
   && grep -q '"hooks"' "$ROOT/.keel/profile.json" 2>/dev/null; then
    rk "$ROOT" docs/README.md
    rk_light "keel's own repository, with its nested fixture profiles, is light for docs/README.md"
    rk "$ROOT" hooks/sensitive-guard
    rk_full "keel's own repository is full for hooks/sensitive-guard" hooks/sensitive-guard
else
    printf '  SKIP  risk: keel'"'"'s own repository (not a git checkout declaring hooks)\n'
fi

# 10: the report carries the loop beside rounds and routing, anchored the same way.
rl="$d/rloop"; rrepo "$rl"; pl="$rl/plan.md"
{ printf '# A plan\n\n'
  printf '### Task %s: t\n\n- [ ] **Step %s.1: s**\n\n' 1 1 2 2 3 3 4 4 5 5 6 6 7 7; } > "$pl"
rcommit "$rl" "2026-10-16T09:00:00+0000" "add"
"$KEEL" plan tick "$pl" 1.1 --note 'rounds: 1; routing: keel-implementer; loop: light' >/dev/null
"$KEEL" plan tick "$pl" 2.1 --note 'rounds: 2; routing: inherit; loop: full' >/dev/null
"$KEEL" plan tick "$pl" 3.1 --note 'rounds: 1; routing: x' >/dev/null
"$KEEL" plan tick "$pl" 4.1 --note 'see loop: full above; subloop: full' >/dev/null
"$KEEL" plan tick "$pl" 5.1 --note 'loop: light; loop: full' >/dev/null
"$KEEL" plan tick "$pl" 6.1 --note 'loop: heavy' >/dev/null
rcommit "$rl" "2026-10-16T10:00:00+0000" "tick six"
out="$("$KEEL" plan report "$pl" 2>&1)"; rc=$?
t="done 2026-10-16T10:00:00Z"
[ "$rc" -eq 0 ] \
  && printf '%s\n' "$out" | grep -qxF "task 1: $t, rounds 1, routing keel-implementer, loop light" \
  && printf '%s\n' "$out" | grep -qxF "task 2: $t, rounds 2, routing inherit, loop full" \
  && ok "report prints , loop light or , loop full after routing when the done step's note has it" \
  || bad "report loop" "rc=$rc, got: $out"
printf '%s\n' "$out" | grep -qxF "task 3: $t, rounds 1, routing x" \
  && ok "report prints no loop for a task whose notes hold none" \
  || bad "report no loop" "got: $out"
printf '%s\n' "$out" | grep -qxF "task 4: $t, rounds unknown, routing unknown" \
  && ok "report does not read loop: from prose or from subloop:" \
  || bad "report loop anchoring" "got: $out"
printf '%s\n' "$out" | grep -qxF "task 5: $t, rounds unknown, routing unknown, loop full" \
  && ok "report takes the last loop: in the note" \
  || bad "report last loop" "got: $out"
printf '%s\n' "$out" | grep -qxF "task 6: $t, rounds unknown, routing unknown" \
  && ok "report ignores a loop that is neither light nor full" \
  || bad "report loop value" "got: $out"
printf '%s\n' "$out" | grep -qxF "task 7: open" \
  && ok "report prints an open task as open, with no loop" \
  || bad "report open task loop" "got: $out"
js="$("$KEEL" plan report "$pl" --json 2>&1)"
[ "$(jget "$js" '[t["loop"] for t in d["tasks"]]')" = "['light', 'full', None, None, 'full', None, None]" ] \
  && ok "report --json carries loop, or null" \
  || bad "report json loop" "got: $js"

# ---- batches: which tasks of a plan may run at the same time -------------------------------------

# task <id> <depends> <file>...: one task section for `plan batches`. A depends of - writes no
# Depends on line, and no file writes no Files block, so each rule can be left out on its own.
task() {
    local id="$1" dep="$2" f; shift 2
    printf '### Task %s: a task\n\n' "$id"
    [ "$dep" = "-" ] || printf '**Depends on:** %s\n' "$dep"
    if [ "$#" -gt 0 ]; then
        printf '**Files:**\n'
        for f in "$@"; do printf -- '- Modify: `%s`\n' "$f"; done
    fi
    printf '\n'
}

# noread <subcommand> <plan>: `keel plan <subcommand>` on the plan with its read permission off, its
# output in nr_out and its exit code in nr_rc. Root reads such a file, so as root the command runs as
# another user, and where that cannot be done nr_rc is skip.
noread() {
    local as=()
    if [ "$(id -u)" -eq 0 ]; then
        as=(setpriv --reuid 65534 --clear-groups)
        chmod 755 "$d"
        "${as[@]}" "$KEEL" --help >/dev/null 2>&1 || { nr_rc=skip; return 0; }
    fi
    chmod 000 "$2"
    nr_out="$(cd "$(dirname "$2")" && ${as[@]+"${as[@]}"} "$KEEL" plan "$1" "$2" 2>&1)"; nr_rc=$?
    chmod 644 "$2"
}
# noread_is <subcommand>: the last noread exited 1 with one line naming the plan.
noread_is() {
    if [ "$nr_rc" = skip ]; then
        printf '  SKIP  %s: a plan that cannot be read exits 1 naming it (running as root, with no setpriv)\n' "$1"
    elif [ "$nr_rc" -eq 1 ] && [ "$nr_out" = "keel: cannot read the plan: $d/noread.md" ]; then
        ok "$1: a plan that cannot be read exits 1 naming it"
    else
        bad "$1: a plan that cannot be read exits 1 naming it" "rc=$nr_rc, got: $nr_out"
    fi
}
mkplan "$d/noread.md" '**Depends on:** none'
noread batches "$d/noread.md"; noread_is batches

# bt <plan>...: `keel plan batches` on the plan, its output and exit code in bt_out and bt_rc.
bt() { bt_out="$("$KEEL" plan batches "$@" 2>&1)"; bt_rc=$?; }
CHECK="check: in each batch, every Done when names only its task's own test, and each last step commits"
# The two reasons a line outside the strict form gets (behaviours 1 and 2).
SDEP="has a Depends on line not in the strict form, so its order is unknown"
SFILES="has a Files block not in the strict form, so its paths are unknown"

# 1, 2: tasks are read in plan order, and the example of the task prints as written.
p="$d/bt-example.md"
{ printf '# A plan\n\n## Tasks\n\n'
  task 1 none a.md; task 2 none b.md; task 3 'tasks 1 and 2' c.md; task 4 'tasks 1 and 3' d.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2' 'alone: 3' 'alone: 4' \
  'why: task 3 depends on task 1 and task 2' 'why: task 4 depends on task 3' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: two free tasks batch, and a dependent runs after them, each dependency named once" \
  || bad "batches example" "rc=$bt_rc, got: $bt_out"

# The Depends on forms of the task, seen through which dependencies the reason names. Tasks 1 to 3
# are free and disjoint, so they share a batch and task 4 is held back by exactly what it names.
# The Depends on forms of the task, seen through which dependencies the reason names. Tasks 1 to 3
# are free and disjoint, so they share a batch and task 4 is held back by exactly what it names.
# Only the strict forms are read: the same ids written another way run the task alone (below).
for case_ in \
  'tasks 1 and 2|task 1 and task 2' \
  'tasks 3 and 1|task 1 and task 3' \
  'tasks 1 to 3|task 1, task 2 and task 3' \
  'tasks 1, 2 and 3|task 1, task 2 and task 3' \
  'tasks 1, 2, and 3|task 1, task 2 and task 3' \
  'tasks 1, 2 and 3.|task 1, task 2 and task 3' \
  'Tasks 1 and 3|task 1 and task 3' \
  'TASK 2|task 2' \
  'task 3.|task 3' \
  '  task 1  |task 1'; do
    dep="${case_%%|*}"; reason="${case_#*|}"
    p="$d/bt-dep.md"
    { task 1 none a.md; task 2 none b.md; task 3 none c.md; task 4 "$dep" d.md; } > "$p"
    bt "$p"
    printf '%s\n' "$bt_out" | grep -qxF "why: task 4 depends on $reason" \
      && ok "batches: Depends on '$dep' names $reason" \
      || bad "batches depends form $dep" "rc=$bt_rc, got: $bt_out"
done
p="$d/bt-dep-many.md"
{ task 1 none a.md; task 2 none b.md; task 3 none c.md; task 4 none d.md; task 5 none e.md
  task 6 'tasks 1, 2, 3 and 4' f.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2 3 4 5' 'alone: 6' \
  'why: task 6 depends on task 1, task 2, task 3 and task 4' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: any number of ids before 'and' are read, and an unnamed task is not a dependency" \
  || bad "batches many ids" "rc=$bt_rc, got: $bt_out"
p="$d/bt-dep0.md"
{ task 0 none a.md; task 4 none b.md; task 5 none c.md; task 6 'tasks 0 to 5' d.md; } > "$p"
bt "$p"
printf '%s\n' "$bt_out" | grep -qxF "why: task 6 depends on task 0, task 4 and task 5" \
  && ok "batches: 'tasks 0 to 5' is every task between them in plan order, ids need not be consecutive" \
  || bad "batches tasks 0 to 5" "rc=$bt_rc, got: $bt_out"
p="$d/bt-dep-missing.md"
{ task 1 none a.md; task 2 'tasks 1 to 9' b.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' \
  'why: task 2 depends on task 9, which this plan does not have above it' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a range ending at a task the plan does not have runs alone, naming it" \
  || bad "batches range to a missing task" "rc=$bt_rc, got: $bt_out"
# A range written with a hyphen runs its task alone: read as its first task only, task 3 here
# would batch with task 2, which it depends on.
p="$d/bt-hyphen.md"
{ task 1 none a.md; task 2 'task 1' b.md; task 3 'tasks 1-2' c.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' 'why: task 2 depends on task 1' \
  'why: task 3 has a Depends on line not in the strict form, so its order is unknown' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a task depending on 'tasks 1-2' runs alone, so never batches with task 2" \
  || bad "batches hyphen range" "rc=$bt_rc, got: $bt_out"
# Every other separator between two ids is not in the strict form either, so the task runs alone
# and never batches with task 2. An en or em dash is built with a printf escape so this file holds
# no literal dash. It runs under a UTF-8 locale, where macOS awk's byte-wise substr splits a dash
# and a regex match on the lone byte is fatal, which a C locale hides. The locale is the first of
# C.UTF-8 and en_US.UTF-8 that the machine has, because macOS may lack C.UTF-8, and a locale that
# does not exist falls back to C without a word. A locale exists when its charmap reads UTF-8.
# With neither, each case whose separator holds a non-ASCII byte is skipped by name, because under
# C it would pass for the wrong reason; the ASCII separators still run, under C, since they do
# not depend on the locale.
dash_loc=""
for dash_try in C.UTF-8 en_US.UTF-8; do
    if [ "$(LC_ALL=$dash_try locale charmap 2>/dev/null)" = "UTF-8" ]; then
        dash_loc="$dash_try"; break
    fi
done
unset dash_try
for dep in "$(printf 'tasks 1\342\200\2232')" "$(printf 'tasks 1\342\200\2242')" 'tasks 1..2' \
  'tasks 1~2' 'tasks 1; 2' 'tasks 1 or 2' 'tasks 1 and/or 2' 'tasks 1 through 2' 'tasks 1 thru 2' \
  'tasks 1 & 2' 'tasks 1/2' 'tasks 1, 2' 'tasks 1 - 2'; do
    if [ -z "$dash_loc" ] && [ -n "$(printf '%s' "$dep" | LC_ALL=C tr -d '\000-\177')" ]; then
        printf '  SKIP  batches separator %s: needs UTF-8, and neither %s nor %s exists here\n' \
          "'$dep'" C.UTF-8 en_US.UTF-8
        continue
    fi
    p="$d/bt-sep.md"
    { task 1 none a.md; task 2 'task 1' b.md; task 3 "$dep" c.md; } > "$p"
    LC_ALL=${dash_loc:-C} bt "$p"
    want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' 'why: task 2 depends on task 1' \
      "why: task 3 $SDEP" "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: a task depending on '$dep' runs alone (LC_ALL=${dash_loc:-C})" \
      || bad "batches separator $dep (LC_ALL=${dash_loc:-C})" "rc=$bt_rc, got: $bt_out"
done
# none is no dependency only as the whole line, with surrounding spaces and one trailing period.
p="$d/bt-none.md"
{ task 1 'none.' a.md; task 2 '  none  ' b.md; task 3 'task 1' c.md; } > "$p"
bt "$p"
[ "$(printf '%s\n' "$bt_out" | head -2 | tr '\n' '|')" = "batch: 1 2|alone: 3|" ] \
  && ok "batches: a Depends on of exactly none, with spaces or a trailing period, is none" \
  || bad "batches none" "rc=$bt_rc, got: $bt_out"
p="$d/bt-case.md"
{ task 1 none a.md; task 2A none b.md; task 3 'Tasks 1 and 2a' c.md; } > "$p"
bt "$p"
printf '%s\n' "$bt_out" | grep -qxF "why: task 3 depends on task 1 and task 2A" \
  && ok "batches: ids are digits then letters, compared without regard to case, shown as headed" \
  || bad "batches id case" "rc=$bt_rc, got: $bt_out"
p="$d/bt-letter.md"
{ task 1 none a.md; task 1b 'task 1' b.md; task 1c 'task 1' c.md; } > "$p"
bt "$p"
[ "$(printf '%s\n' "$bt_out" | head -2 | tr '\n' '|')" = "alone: 1|batch: 1b 1c|" ] \
  && ok "batches: a letter id such as 1b is a task, and tasks depending on one task batch together" \
  || bad "batches letter id" "rc=$bt_rc, got: $bt_out"
p="$d/bt-letter-list.md"
{ task 1 none a.md; task 1b none b.md; task 2A none c.md; task 3 'tasks 1b and 2A' d.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 1b 2A' 'alone: 3' 'why: task 3 depends on task 1b and task 2A' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: ids with letters read in the strict list form" \
  || bad "batches letter ids in a list" "rc=$bt_rc, got: $bt_out"

# An id on more than one heading, compared without case, names no one task, so every task with it
# runs alone, and so does a task depending on it, whose dependency cannot be resolved. Read as the
# first heading with that id, task 5 here would batch with the second, which it depends on.
SDUP="shares its id with another task, so its dependents cannot be placed"
p="$d/bt-dupcase.md"
{ task 1 none a.md; task 2A none b.md; task 3 'task 1' c.md; task 2a none d.md
  task 5 'task 2a' e.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2A' 'alone: 3' 'alone: 2a' 'alone: 5' \
  "why: task 2A $SDUP" "why: task 2a $SDUP" \
   \
  'why: task 5 depends on task 2a, which more than one task has as its id, so its order is unknown' \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: ids that differ only in case are one id, so each task with it runs alone" \
  || bad "batches duplicate id case" "rc=$bt_rc, got: $bt_out"
p="$d/bt-dup.md"
{ task 1 none a.md; task 2 none b.md; task 3 'task 1' c.md; task 2 none d.md
  task 5 'task 2' e.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' 'alone: 2' 'alone: 5' \
  "why: task 2 $SDUP" "why: task 2 $SDUP" \
  'why: task 5 depends on task 2, which more than one task has as its id, so its order is unknown' \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a heading id written twice runs both alone, and a task depending on it" \
  || bad "batches duplicate id" "rc=$bt_rc, got: $bt_out"

# A heading the command does not read hides a task, which could then batch with a task that edits
# its files or runs before it, so every task in the plan runs alone, with one why naming the line.
# Task 3 here edits the hidden task's file. Lowercase, a deeper heading and a double space were safe
# before, by another rule, and are caught by this one too.
for h in '### Task 2 - b' '## Task 2: b' '### Task 2. b' '### Task 2 : b' '### Task two: b' \
  '### Task: 2 b' '### task 2: b' '#### Task 2: b' '###  Task 2: b' '### TASK 2: b' \
  '  ### Task 2: b' '   ### Task 2: b' '> ### Task 2: b' '>### Task 2: b' ' > ## Task 2: b'; do
    p="$d/bt-heading.md"
    { task 1 none a.md
      printf '%s\n\n**Depends on:** none\n**Files:**\n- Modify: `b.md`\n\n' "$h"
      printf -- '**Done when:** x\n\n- [ ] **Step 2.1: do**\n\n'
      task 3 none b.md; } > "$p"
    bt "$p"
    want="$(printf '%s\n' 'alone: 1' 'alone: 3' \
      "why: the heading '$h' is not one this command reads, so every task runs alone, since a task it cannot see could run out of order" \
      "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: an unread heading '$h' runs every task alone" \
      || bad "batches unread heading $h" "rc=$bt_rc, got: $bt_out"
done
HIDWHY="is not one this command reads, so every task runs alone, since a task it cannot see could"
HIDWHY="$HIDWHY run out of order"
# A tab after the #s still makes a heading, as CommonMark has it, so `###<TAB>Task 2: two` is a
# task this reader does not read. In r2 task 3 edits the hidden task 2's file and batched with task
# 4; in q3 the hidden heading is followed by no Files block, and tasks 1 and 3 batched.
p="$d/bt-tab-r2.md"
printf '%s\n' '# P' '' '### Task 1: one' '' '**Files:**' '- Modify: `src/a.js`' '' \
  '**Depends on:** none' '' '**Done when:** x' '' '- [ ] **Step 1.1: do**' '' $'###\tTask 2: two' \
  '' '**Files:**' '- Modify: `src/b.js`' '' '**Depends on:** task 1' '' '**Done when:** x' '' \
  '- [ ] do it' '' '### Task 3: three' '' '**Files:**' '- Modify: `src/b.js`' '' \
  '**Depends on:** none' '' '**Done when:** x' '' '- [ ] **Step 3.1: do**' '' '### Task 4: four' \
  '' '**Files:**' '- Modify: `src/c.js`' '' '**Depends on:** none' '' '**Done when:** x' '' \
  '- [ ] **Step 4.1: do**' > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 3' 'alone: 4' "why: the heading '"$'###\tTask 2: two'"' $HIDWHY" \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a task heading with a tab after its #s runs every task alone (r2)" \
  || bad "batches tab heading r2" "rc=$bt_rc, got: $bt_out"
p="$d/bt-tab-q3.md"
printf '%s\n' '# P' '' '### Task 1: one' '' '**Files:**' '- Modify: `src/a.js`' '' \
  '**Depends on:** none' '' $'###\tTask 2: two' '' '**Steps:** none' '' '**Done when:** x' '' \
  '- [ ] **Step 1.1: do**' '' '### Task 3: three' '' '**Files:**' '- Modify: `src/b.js`' '' \
  '**Depends on:** none' '' '**Done when:** x' '' '- [ ] **Step 3.1: do**' > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 3' "why: the heading '"$'###\tTask 2: two'"' $HIDWHY" \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a task heading with a tab after its #s runs every task alone (q3)" \
  || bad "batches tab heading q3" "rc=$bt_rc, got: $bt_out"
# Case, up to three leading spaces and a quote do not hide a heading from the check either: in
# these two plans task 3 edits the hidden task 2's file, and before the check saw them it batched
# beside it.
p="$d/bt-upper.md"
printf '%s\n' '# P' '' '### Task 1: t' '' '**Depends on:** none' '**Files:**' '- Modify: `a.sh`' \
  '' '**Done when:** x' '' '- [ ] **Step 1.1: do**' '' '### TASK 2: t' '' '**Depends on:** task 1' \
  '**Files:**' '- Modify: `c.sh`' '' '### Task 3: t' '' '**Depends on:** none' '**Files:**' \
  '- Modify: `c.sh`' '' '**Done when:** x' '' '- [ ] **Step 3.1: do**' '' '### Task 4: t' '' \
  '**Depends on:** none' '**Files:**' '- Modify: `d.sh`' '' '**Done when:** x' '' \
  '- [ ] **Step 4.1: do**' > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 3' 'alone: 4' \
  "why: the heading '### TASK 2: t' $HIDWHY" \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: an upper-case task heading runs every task alone" \
  || bad "batches upper-case heading" "rc=$bt_rc, got: $bt_out"
p="$d/bt-bq.md"
printf '%s\n' '# P' '' '### Task 1: t' '' '**Depends on:** none' '**Files:**' '- Modify: `a.sh`' \
  '' '**Done when:** x' '' '- [ ] **Step 1.1: do**' '' '> ### Task 2: t' '>' \
  '> **Depends on:** task 1' \
  '> **Files:**' '> - Modify: `c.sh`' '>' '> - [ ] **Step 2.1: do**' '' '### Task 3: t' '' \
  '**Depends on:** none' '**Files:**' '- Modify: `c.sh`' '' '**Done when:** x' '' \
  '- [ ] **Step 3.1: do**' > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 3' \
  "why: the heading '> ### Task 2: t' $HIDWHY" \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a task heading inside a quote runs every task alone" \
  || bad "batches quoted heading" "rc=$bt_rc, got: $bt_out"
# A step whose task has no heading the command reads is a task it cannot see, for the same reason.
p="$d/bt-orphan-step.md"
{ task 1 none a.md
  printf '**Task 2: b**\n\n**Done when:** x\n\n- [ ] **Step 2.1: do**\n\n'
  task 3 none b.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 3' \
  "why: step 2.1 names task 2, which has no heading this command reads, so every task runs alone, since a task it cannot see could run out of order" \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a step whose task has no heading runs every task alone" \
  || bad "batches orphan step" "rc=$bt_rc, got: $bt_out"
bt "$p" --json
case "$bt_out" in *'"why": [{"task": "", "reason": "step 2.1 names task 2, '*) true ;; *) false ;; esac \
  && ok "batches --json: a reason for the whole plan has an empty task" \
  || bad "batches orphan step json" "rc=$bt_rc, got: $bt_out"
# A step and a heading the command reads, ids differing only in case, are one task.
p="$d/bt-step-case.md"
{ printf '### Task 1A: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `a.md`\n\n'
  printf -- '**Done when:** x\n\n- [ ] **Step 1a.1: do**\n\n'; task 2 none b.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1A 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a step id matches its heading without regard to case" \
  || bad "batches step id case" "rc=$bt_rc, got: $bt_out"

# A range is every task whose number lies between its ends as well as every task between them in
# plan order, because plans are not always in number order. Here task 2 sits below task 3, and
# read in plan order alone task 4 would batch with task 2, which it depends on.
p="$d/bt-range-order.md"
{ task 1 none a.md; task 3 none b.md; task 2 'task 3' c.md; task 4 'tasks 1 to 3' d.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 3' 'alone: 2' 'alone: 4' 'why: task 2 depends on task 3' \
  'why: task 4 depends on task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a range takes every task numbered between its ends, wherever it is in the plan" \
  || bad "batches range number order" "rc=$bt_rc, got: $bt_out"
# A task numbered inside the range but below the task cannot be a dependency it waits for, so the
# range's meaning is not known and the task runs alone.
p="$d/bt-range-below.md"
{ task 1 none a.md; task 3 none b.md; task 4 'tasks 1 to 3' d.md; task 2 none c.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 3' 'alone: 4' 'alone: 2' \
  'why: task 4 has a range that reaches a task below it, so its order is unknown' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a range that reaches a task below its own runs alone" \
  || bad "batches range below" "rc=$bt_rc, got: $bt_out"

# Section edges: a fenced heading and label are examples, and the next heading ends a section, so
# the Depends on line under it is not task 2's second one.
p="$d/bt-edges.md"
{ printf '# A plan\n\n```\n### Task 9: an example\n```\n\n'
  task 1 none a.md; task 2 none b.md
  printf '## What this plan does not build\n\n**Depends on:** task 1\n\n'; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a fenced heading is no task, and a later ## section is not read into the last task" \
  || bad "batches section edges" "rc=$bt_rc, got: $bt_out"
# A fence that never closes hides every line after it, so a task after it cannot be seen and could
# run beside one it depends on or shares a file with: every task runs alone, under one why naming
# the line that opens the fence, and --json carries it with an empty task. Before this read tasks 1
# and 2 batched and task 3, which shares a.sh with task 1, was not scheduled at all. The fence opens
# at column 0, then indented after a paragraph, where no list item bounds it.
for fence in '```bash' '  ```bash'; do
    p="$d/bt-unclosed.md"
    { task 1 none a.sh; task 2 none b.sh
      printf '**Done when:** x\n\nExample:\n\n%s\nmake\n\n' "$fence"; task 3 none a.sh; } > "$p"
    ln="$(grep -n -xF -e "$fence" "$p" | head -1 | cut -d: -f1)"
    why="the fence opened at line $ln, '$fence', never closes, so every task runs alone, since a"
    why="$why task it hides could run out of order"
    bt "$p"
    want="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: $why" "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: a fence that never closes runs every task alone ($fence)" \
      || bad "batches unclosed fence $fence" "rc=$bt_rc, got: $bt_out"
    bt "$p" --json
    case "$bt_out" in
      *'"why": [{"task": "", "reason": "'"$why"'"}]'*)
        ok "batches --json: a fence that never closes is one reason with an empty task ($fence)" ;;
      *) bad "batches --json unclosed fence $fence" "rc=$bt_rc, got: $bt_out" ;;
    esac
done
# A Files-like line after the first task heading but outside every task's section, as under a ##
# heading between two tasks or after the last, names paths the reader cannot give to one task, so
# every task runs alone, under one why naming the line. Before this read tasks 1 and 2 batched,
# though the first form gives task 1 the file task 2 modifies.
for orphan in '**Files:**|- Modify: `b.sh`' '- Modify: `b.sh`' '> **Test files:** `b.sh`'; do
    for where in between after; do
        p="$d/bt-orphan-files.md"
        { printf '# P\n\n## Phase 1\n\n'; task 1 none a.sh
          [ "$where" = after ] && task 2 none b.sh
          printf '## Phase 1 notes\n\n'; printf '%s\n' "$orphan" | tr '|' '\n'; printf '\n'
          [ "$where" = between ] && { printf '## Phase 2\n\n'; task 2 none b.sh; }; } > "$p"
        bt "$p"
        first="${orphan%%|*}"
        why="why: the line '$first' names files outside any task, so every task runs alone,"
        why="$why since this command cannot tell which task it belongs to"
        want="$(printf '%s\n' 'alone: 1' 'alone: 2' "$why" "$CHECK")"
        [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
          && ok "batches: a Files line outside any task ($where) runs every task alone ($orphan)" \
          || bad "batches orphan files $where $orphan" "rc=$bt_rc, got: $bt_out"
    done
done
p="$d/bt-fenced-label.md"
{ printf '### Task 1: a task\n\n```\n**Depends on:** none\n**Files:**\n- `a.md`\n```\n\n'
  task 2 none b.md; } > "$p"
bt "$p"
printf '%s\n' "$bt_out" | grep -qxF "why: task 1 has no Depends on line, so its order is unknown" \
  && ok "batches: a Depends on line inside a fenced block is an example, never read" \
  || bad "batches fenced label" "rc=$bt_rc, got: $bt_out"
# The fence reader is shared with status: a nested fence line indented four columns is content,
# so task 2 is seen and task 3 never batches before it; a ``` in an indented code block opens none.
p="$d/bt-fence4.md"
fence4_plan "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' 'why: task 2 depends on task 1' \
  'why: task 3 shares c.sh with task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a fence nested four columns deep hides no task, so task 3 runs after task 2" \
  || bad "batches nested fence" "rc=$bt_rc, got: $bt_out"
p="$d/bt-icb.md"
icb_plan "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'batch: 3 4' 'why: task 2 depends on task 1' \
  'why: task 3 shares c.sh with task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a fence line in an indented code block opens no fence, so no task is hidden" \
  || bad "batches indented code block" "rc=$bt_rc, got: $bt_out"
p="$d/bt-closer4.md"
closer4_plan "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' 'why: task 2 depends on task 1' \
  'why: task 3 shares c.sh with task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a closer indented four columns outside a list item hides no task" \
  || bad "batches closer indented four" "rc=$bt_rc, got: $bt_out"
# A fence opened inside a list item ends with the item (see itemfence_plan), so task 2 is seen: it
# runs after task 1, and task 3, which shares src/b.js with it, never batches with task 1 before it.
for v in b c; do
    p="$d/bt-itemfence-$v.md"
    itemfence_plan "$p" "$v"
    bt "$p"
    want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' 'why: task 2 depends on task 1' \
      'why: task 3 shares src/b.js with task 2' "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: a fence opened inside a list item hides no task ($v)" \
      || bad "batches item fence $v" "rc=$bt_rc, got: $bt_out"
done

# The Files block (behaviour 2): from the label to the next blank line, **Label:** line or section
# end. Task 1 names its path in a list item, task 2 has prose after the blank line, task 3's block
# is ended by the label under it, and task 4's by a blank line before that label, so the prose and
# the Interfaces lists are not read as paths.
p="$d/bt-files.md"
{ printf '### Task 1: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `a.md`\n\n'
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `b.md`\n\nProse naming `a.md`.\n\n'
  printf '### Task 3: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `c.md`\n**Interfaces:**\n- Uses `a.md`\n\n'
  printf '### Task 4: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `d.md`\n\n**Interfaces:**\n- Uses `a.md`\n\n'; } > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2 3 4' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: the Files block ends at a blank line or a ** label, and what follows is not read" \
  || bad "batches files block extent" "rc=$bt_rc, got: $bt_out"
p="$d/bt-files-same.md"
{ task 1 none a.md; task 2 none a.md; } > "$p"
bt "$p"
printf '%s\n' "$bt_out" | grep -qxF "why: task 2 shares a.md with task 1" \
  && ok "batches: a path in a Files list item counts" \
  || bad "batches files list item" "rc=$bt_rc, got: $bt_out"

# ftask <id> <depends> <line>...: a task whose Files block is the given lines as written, one per
# argument, so a form task() would never write can be tried. fstrict and floose put it beside the
# clean task 1: a strict block batches with it, and one that is not runs alone with the Files why.
ftask() {
    local id="$1" dep="$2" l; shift 2
    printf '### Task %s: a task\n\n**Depends on:** %s\n**Files:**\n' "$id" "$dep"
    for l in "$@"; do printf '%s\n' "$l"; done
    printf '\n'
}
fstrict() {
    local label="$1" p="$d/bt-fs.md"; shift
    { task 1 none a.md; ftask 2 none "$@"; } > "$p"
    bt "$p"
    want="$(printf '%s\n' 'batch: 1 2' "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: a Files block with $label is strict" \
      || bad "batches strict files $label" "rc=$bt_rc, got: $bt_out"
}
floose() {
    local label="$1" p="$d/bt-fl.md"; shift
    { task 1 none a.md; ftask 2 none "$@"; } > "$p"
    bt "$p"
    want="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 2 $SFILES" "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: a Files block with $label runs alone" \
      || bad "batches loose files $label" "rc=$bt_rc, got: $bt_out"
}
fstrict 'one path' '- Modify: `b.md`'
fstrict 'each of the five words' '- Create: `b.md`' '- Modify: `c.md`' '- Delete: `d.md`' \
  '- Test: `e.md`' '- Rename: `f.md`'
fstrict 'a parenthesised note before the colon' \
  '- Create (if the body cannot hold the detail): `b.md`'
fstrict 'paths separated by commas and a final and' '- Modify: `b.md`, `c.md` and `d.md`'
fstrict 'a comma before the final and' '- Modify: `b.md`, `c.md`, and `d.md`'
fstrict 'two paths joined by and' '- Modify: `b.md` and `c.md`'
fstrict 'a continuation line' '- Modify: `b.md`, `c.md`,' '  `d.md`'
fstrict 'a continuation line after and' '- Modify: `b.md`, `c.md` and' '  `d.md`'
fstrict 'a continuation line after a comma and and' '- Modify: `b.md`, `c.md`, and' '  `d.md`'
fstrict 'a continuation of several lines' '- Modify: `b.md`,' '  `c.md`,' '  `d.md`'
fstrict 'every allowed path character' '- Modify: `Lib/@scope+x/a_b-c.d.md`'
fstrict 'a hidden directory' '- Modify: `.hidden/x.md`'
fstrict 'trailing spaces on a line' '- Modify: `b.md`   '
fstrict 'a name that only starts with dots' '- Modify: `a/..b/.c/d.md`'
# A rename names both paths joined by `and`, so it batches with an unrelated task and shares with a
# task naming either path. Written with `to`, it is outside the form, so the task runs alone.
for rp in src/old.js src/new.js; do
    p="$d/bt-rename.md"
    { ftask 1 none '- Rename: `src/old.js` and `src/new.js`'; task 2 none b.md
      task 3 none "$rp"; } > "$p"
    bt "$p"
    want="$(printf '%s\n' 'batch: 1 2' 'alone: 3' "why: task 3 shares $rp with task 1" "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: a rename joined by and batches, and shares $rp" \
      || bad "batches rename $rp" "rc=$bt_rc, got: $bt_out"
done
# The label alone, with trailing spaces, is the strict label line.
p="$d/bt-fs-label.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**   \n- Modify: `b.md`\n\n'; } > "$p"
bt "$p"
[ "$(printf '%s\n' "$bt_out" | head -1)" = "batch: 1 2" ] \
  && ok "batches: a Files label with only spaces after it is the strict label line" \
  || bad "batches files label spaces" "rc=$bt_rc, got: $bt_out"

# Prose, notes, links and any word or separator outside the strict form.
floose 'prose' 'Edits b.md and c.md.'
floose 'prose before the list' 'These files change:' '- Modify: `b.md`'
floose 'a note after the path' '- Modify: `b.md` (new file)'
floose 'a note after the path with a line range' '- Modify: `b.md` (lines 3-9)'
floose 'a markdown link' '- Modify: [b.md](b.md)'
floose 'a path outside backticks' '- Modify: b.md'
floose 'a path with a link and backticks' '- Modify: [`b.md`](b.md)'
floose 'a word that is not one of the five' '- Update: `b.md`'
floose 'a lower case word' '- modify: `b.md`'
floose 'no word' '- `b.md`'
floose 'a star bullet' '* Modify: `b.md`'
floose 'an indented list item' '  - Modify: `b.md`'
floose 'no space after the colon' '- Modify:`b.md`'
floose 'two spaces after the colon' '- Modify:  `b.md`'
floose 'a space before the colon' '- Modify : `b.md`'
floose 'an empty note' '- Create (): `b.md`'
floose 'a nested note' '- Create (a (b)): `b.md`'
floose 'a note holding a path' '- Create (see `c.md`): `b.md`'
floose 'a note after the colon' '- Create: (see c.md) `b.md`'
floose 'a semicolon between paths' '- Modify: `b.md`; `c.md`'
floose 'and twice' '- Modify: `b.md` and `c.md` and `d.md`'
floose 'and before a comma' '- Modify: `b.md` and `c.md`, `d.md`'
floose 'no space after the comma' '- Modify: `b.md`,`c.md`'
floose 'a trailing comma and no continuation' '- Modify: `b.md`,'
floose 'a trailing and and no continuation' '- Modify: `b.md` and'
floose 'a dangling comma, and an unindented continuation' '- Modify: `b.md`,' '`c.md`'
floose 'a continuation after a complete line' '- Modify: `b.md`' '  `c.md`'
floose 'a continuation after and with two paths' '- Modify: `b.md` and' '  `c.md`, `d.md`'
floose 'a continuation that holds prose' '- Modify: `b.md`,' '  and `c.md`'
floose 'a continuation straight after the label' '  `b.md`'
floose 'a bold line' '**new** `b.md`'
floose 'a quoted list item' '> - Modify: `b.md`'
floose 'a space in a path' '- Modify: `b c.md`'
floose 'a colon in a path' '- Modify: `b.md:3`'
floose 'a # in a path' '- Modify: `b.md#phrase`'
floose 'a backslash in a path' '- Modify: `b\c.md`'
floose 'a brace in a path' '- Modify: `b{1}.md`'
floose 'a * in a path' '- Modify: `b*.md`'
floose 'a ? in a path' '- Modify: `b?.md`'
floose 'a [ in a path' '- Modify: `b[1].md`'
floose 'a comma in a path' '- Modify: `b,c.md`'
floose 'a parenthesis in a path' '- Modify: `b(1).md`'
floose 'a dollar in a path' '- Modify: `b$.md`'
floose 'a tilde in a path' '- Modify: `~/b.md`'
floose 'a non-ASCII letter in a path' "$(printf -- '- Modify: `caf\303\251.md`')"
floose 'a leading slash' '- Modify: `/b.md`'
floose 'a // in a path' '- Modify: `a//b.md`'
floose 'a /./ in a path' '- Modify: `a/./b.md`'
floose 'a /../ in a path' '- Modify: `a/../b.md`'
floose 'a leading ./' '- Modify: `./b.md`'
floose 'a leading ../' '- Modify: `../b.md`'
floose 'a trailing /.' '- Modify: `a/.`'
floose 'a path that is a dot' '- Modify: `.`'
floose 'a path that is two dots' '- Modify: `..`'
floose 'a trailing slash' '- Modify: `skills/x/`'
floose 'an empty path' '- Modify: ``'
floose 'an unclosed backtick' '- Modify: `b.md'
floose 'a fenced block inside it' '- Modify: `b.md`' '```' '- Modify: `c.md`' '```'
floose 'only prose and no list' 'Nothing is changed here.'
floose 'a rename written with to' '- Rename: `src/old.js` to `src/new.js`'
# A path on a continuation line counts toward sharing.
p="$d/bt-fs-share.md"
{ task 1 none d.md; ftask 2 none '- Modify: `b.md`, `c.md`,' '  `d.md`'; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'why: task 2 shares d.md with task 1' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a path on a continuation line is a path of the task" \
  || bad "batches continuation shares" "rc=$bt_rc, got: $bt_out"

# The label line carries nothing else, and a block that is ambiguous runs alone.
p="$d/bt-fl-label.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:** `b.md`\n\n'; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 2 $SFILES" "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a path on the Files label's own line is not the strict form, so the task runs alone" \
  || bad "batches files label line" "rc=$bt_rc, got: $bt_out"
# A line outside the block that may name paths is quoted with its line number, so the writer can
# find it.
for item in '- Modify: `c.md`' '* Modify: `c.md`' '1. Modify: `c.md`' '  - Modify: `c.md`'; do
    p="$d/bt-fl-after-blank.md"
    { task 1 none a.md
      printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `b.md`\n\n%s\n\n' "$item"; } > "$p"
    bt "$p"
    wantq="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 2 $SFILES (line 13: '$item')" "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantq" ] \
      && ok "batches: a list item after a blank line, before the next label, runs alone ($item)" \
      || bad "batches list after blank $item" "rc=$bt_rc, got: $bt_out"
done
p="$d/bt-fl-after-blank2.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `b.md`\n\nA word.\n\n- Modify: `c.md`\n\n'; } > "$p"
bt "$p"
wantq="$(printf '%s\n' 'alone: 1' 'alone: 2' \
  "why: task 2 $SFILES (line 15: '- Modify: \`c.md\`')" "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantq" ] \
  && ok "batches: a list item after a blank line and prose still runs alone, until a label" \
  || bad "batches list after prose" "rc=$bt_rc, got: $bt_out"
p="$d/bt-fl-twofiles.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `b.md`\n**Files:**\n- Modify: `c.md`\n\n'; } > "$p"
bt "$p"
wantq="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 2 $SFILES (line 12: '**Files:**')" \
  "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantq" ] \
  && ok "batches: a second Files label runs the task alone, since its paths would be unread" \
  || bad "batches two files labels" "rc=$bt_rc, got: $bt_out"
# A second Files-like label, in any case, or a Files-like list item outside the Files block, holds
# paths the block does not, so the task runs alone, and the reason quotes the first such line with
# its number. In each plan task 1 also creates tests/shared.sh, which task 2 modifies, so read any
# other way it would batch beside task 2. Each case is the line number, a tab, and the lines after
# the Files block, joined by |, of which the first non-blank one at that number is quoted.
for case_ in $'8\t**Files (tests):**|- Create: `tests/shared.sh`' \
  $'9\t|**Test files:**|- Create: `tests/shared.sh`' \
  $'9\t|**test FILES:**|- Create: `tests/shared.sh`' \
  $'10\t|**Interfaces:**|- Create: `tests/shared.sh`' \
  $'10\t|**Interfaces:**|* modify (later): `tests/shared.sh`' \
  $'11\t|**Done when:** x||- Test: `tests/shared.sh` passes' \
  $'10\t|**Behaviours:**|1. Test: an empty list fails.' \
  $'10\t|**Behaviours:**|- Modify `tests/shared.sh`: also' \
  $'10\t|**Behaviours:**|- Test\t: `tests/shared.sh`' \
  $'10\t|**Interfaces:**|> **Files:** `tests/shared.sh`' $'9\t|> **Files:** `tests/shared.sh`' \
  $'10\t|**Interfaces:**|- **Files:** `tests/shared.sh`' \
  $'10\t|**Interfaces:**|> 1. **Test files:** x' \
  $'9\t|**File:**|- Create: `tests/shared.sh`'; do
    n="${case_%%$'\t'*}"; extra="${case_#*$'\t'}"
    p="$d/bt-files-extra.md"
    { printf '# P\n\n### Task 1: t\n\n**Depends on:** none\n**Files:**\n- Modify: `a.sh`\n'
      printf '%s\n' "$extra" | tr '|' '\n'
      printf '\n'; task 2 none tests/shared.sh; } > "$p"
    q="$(sed -n "${n}p" "$p")"
    wantq="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 1 $SFILES (line $n: '$q')" "$CHECK")"
    bt "$p"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantq" ] \
      && ok "batches: a Files-like line outside the Files block runs the task alone ($extra)" \
      || bad "batches files-like line $extra" "rc=$bt_rc, got: $bt_out"
done
# A list item counts only when its word is exactly Create, Modify, Delete, Test or Rename, and so
# not followed by more letters, with a colon later on the line, so a longer word is prose and the
# task still batches.
for extra in '- Tests: `tests/shared.sh` passes' '- Testing: `tests/shared.sh`' \
  '- Created by: `tests/shared.sh`'; do
    p="$d/bt-files-word.md"
    { printf '# P\n\n### Task 1: t\n\n**Depends on:** none\n**Files:**\n- Modify: `a.sh`\n\n'
      printf '**Done when:** x\n\n%s\n\n' "$extra"; task 2 none tests/shared.sh; } > "$p"
    bt "$p"
    wantw="$(printf '%s\n' 'batch: 1 2' "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantw" ] \
      && ok "batches: a list item opening with a longer word is not Files-like ($extra)" \
      || bad "batches files-like word $extra" "rc=$bt_rc, got: $bt_out"
done
# A label counts as Files-like only when `file` or `files` is a whole word in its name, so a word
# that merely holds it (`Profile`, `Filename`, `Profiler`) names no path and the task still batches.
for extra in '**Profile key record:** a record keyed by `tests/shared.sh`' \
  '- **Profile key record:** keeps the record' '> **Filename:** x' '**Profiler:**'; do
    p="$d/bt-files-label.md"
    { printf '# P\n\n### Task 1: t\n\n**Depends on:** none\n**Files:**\n- Modify: `a.sh`\n\n'
      printf '**Done when:** x\n\n%s\n\n' "$extra"; task 2 none tests/shared.sh; } > "$p"
    bt "$p"
    wantw="$(printf '%s\n' 'batch: 1 2' "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantw" ] \
      && ok "batches: a label holding file inside another word is not Files-like ($extra)" \
      || bad "batches files-label word $extra" "rc=$bt_rc, got: $bt_out"
done
# An indented line after the blank that ends the Files block, before the next label, continues the
# block's last item as a Markdown paragraph, so it may hold a path.
p="$d/bt-files-cont.md"
printf '%s\n' '# P' '' '### Task 1: t' '' '**Depends on:** none' '**Files:**' '- Modify: `a.sh`' \
  '' '  and `shared.sh`, for its import' '' '**Done when:** x' '' '- [ ] **Step 1.1: do**' '' \
  '### Task 2: t' '' '**Depends on:** none' '**Files:**' '- Modify: `shared.sh`' '' \
  '**Done when:** x' '' '- [ ] **Step 2.1: do**' > "$p"
bt "$p"
wantq="$(printf '%s\n' 'alone: 1' 'alone: 2' \
  "why: task 1 $SFILES (line 9: '  and \`shared.sh\`, for its import')" "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantq" ] \
  && ok "batches: an indented line after the Files block, before the next label, runs alone" \
  || bad "batches files continuation paragraph" "rc=$bt_rc, got: $bt_out"
p="$d/bt-fl-pending.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `b.md`,\n**Interfaces:**\n- Uses `c.md`\n\n'; } > "$p"
bt "$p"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a list ending on a comma with no continuation before a label runs alone" \
  || bad "batches pending separator" "rc=$bt_rc, got: $bt_out"
p="$d/bt-fl-fenced.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `b.md`\n\n```\n- Modify: `c.md`\n```\n\n'; } > "$p"
bt "$p"
wantq="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 2 $SFILES (line 13: '\`\`\`')" "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$wantq" ] \
  && ok "batches: a fenced block between the Files block and the next label runs the task alone" \
  || bad "batches fence after files" "rc=$bt_rc, got: $bt_out"
# A second Depends on line would be unread, so the task runs alone.
p="$d/bt-twodeps.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Depends on:** task 1\n**Files:**\n- Modify: `b.md`\n\n'; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 2 $SDEP" "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a second Depends on line runs the task alone, since it would be unread" \
  || bad "batches two depends lines" "rc=$bt_rc, got: $bt_out"

# The label alone with no list under it names no paths, so it counts as no Files block.
p="$d/bt-files-none.md"
{ task 1 none a.md
  printf '### Task 2: a task\n\n**Depends on:** none\n**Files:**\n\nProse only.\n\n'; } > "$p"
bt "$p"
printf '%s\n' "$bt_out" | grep -qxF "why: task 2 has no Files block, so its paths are unknown" \
  && ok "batches: a Files label with no list under it counts as no Files block" \
  || bad "batches files label alone" "rc=$bt_rc, got: $bt_out"

# One file written another way is not read as that file: every such form is outside the strict
# form, so its task runs alone and no cutting of the path can read it wrong. Task 2 names the clean
# form and is not held back by a task whose paths are unknown.
for case_ in 'a.sh:1-5|a.sh' './a.sh|a.sh' 'a.sh#phrase|a.sh' 'a.sh::test_a|a.sh' \
  'a.sh:foo()|a.sh' 'a.sh:L4|a.sh' 'a.sh (lines 3-9)|a.sh' 'lib//x.sh|lib/x.sh' \
  'lib/./x.sh|lib/x.sh' '/lib/x.sh|lib/x.sh' '../lib/x.sh|lib/x.sh'; do
    p1="${case_%%|*}"; p2="${case_#*|}"
    p="$d/bt-norm.md"
    { task 1 none "$p1"; task 2 none "$p2"; } > "$p"
    bt "$p"
    want="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: task 1 $SFILES" "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: \`$p1\` is not read as \`$p2\`: its task runs alone" \
      || bad "batches path form $p1 $p2" "rc=$bt_rc, got: $bt_out"
done

# 3: a shared path splits a batch and says which. Plan order is kept: task 3 never joins task 1.
p="$d/bt-shared.md"
{ task 1 none CHANGELOG.md; task 2 none CHANGELOG.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'why: task 2 shares CHANGELOG.md with task 1' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: tasks naming one path run alone, and the reason names the path and the task" \
  || bad "batches shared path" "rc=$bt_rc, got: $bt_out"
p="$d/bt-order.md"
{ task 1 none a.md; task 2 none a.md; task 3 none c.md; } > "$p"
bt "$p"
[ "$(printf '%s\n' "$bt_out" | head -2 | tr '\n' '|')" = "alone: 1|batch: 2 3|" ] \
  && ok "batches: a task never moves above one before it, so 3 joins 2 and not 1" \
  || bad "batches plan order" "rc=$bt_rc, got: $bt_out"
# Behaviour 3: on a case-insensitive file system App.tsx and app.tsx are one file, so two paths that
# differ only in case are shared, and the reason shows the later task's spelling.
p="$d/bt-pathcase.md"
{ task 1 none src/App.tsx; task 2 none src/app.tsx; task 3 none DOCS/a.md; task 4 none docs/A.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'batch: 2 3' 'alone: 4' 'why: task 2 shares src/app.tsx with task 1' \
  'why: task 4 shares docs/A.md with task 3' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: paths that differ only in case are one path" \
  || bad "batches path case" "rc=$bt_rc, got: $bt_out"

# A directory written without its trailing slash is a legal strict path, so it is shared with every
# path under it, in either order and without regard to case; a name that only starts with it is not.
p="$d/bt-prefix.md"
{ task 1 none skills/x; task 2 none skills/x/a.md; task 3 none skills/xy.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'batch: 2 3' 'why: task 2 shares skills/x with task 1' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a directory path is shared with the paths under it, and not with a longer name" \
  || bad "batches directory prefix" "rc=$bt_rc, got: $bt_out"
p="$d/bt-prefix2.md"
{ task 1 none skills/x/a.md; task 2 none Skills/X; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'why: task 2 shares Skills/X with task 1' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a directory path later in the plan is shared with a file under it, in any case" \
  || bad "batches directory prefix later" "rc=$bt_rc, got: $bt_out"

# 4: unbatchable tasks run alone, each with its reason. Task 1 is free, task 2 is the subject.
unb() {  # unb <label> <task 2 text> <reason after "why: ">
    local p="$d/bt-unb.md"
    { task 1 none a.md; printf '%s\n' "$2"; } > "$p"
    bt "$p"
    want="$(printf '%s\n' 'alone: 1' 'alone: 2' "why: $3" "$CHECK")"
    [ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
      && ok "batches: $1" || bad "batches unbatchable $1" "rc=$bt_rc, got: $bt_out"
}
unb "no Depends on line runs alone" "$(task 2 - b.md)" \
    "task 2 has no Depends on line, so its order is unknown"
unb "a dependency the plan does not have runs alone" "$(task 2 'task 9' b.md)" \
    "task 2 depends on task 9, which this plan does not have above it"
p="$d/bt-below.md"
{ task 1 none a.md; task 2 'task 3' b.md; task 3 none c.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' \
  'why: task 2 depends on task 3, which this plan does not have above it' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a dependency on a task below runs alone" \
  || bad "batches dependency below" "rc=$bt_rc, got: $bt_out"
unb "no Files block runs alone" "$(task 2 none)" \
    "task 2 has no Files block, so its paths are unknown"
unb "a directory runs alone" "$(task 2 none skills/x/)" "task 2 $SFILES"
for pat in 'skills/*.md' 'skills/a?.md' 'skills/[ab].md'; do
    unb "the pattern $pat runs alone" "$(task 2 none "$pat")" "task 2 $SFILES"
done
for cfg in package-lock.json pnpm-lock.yaml yarn.lock package.json Cargo.lock Cargo.toml go.mod go.sum \
    poetry.lock uv.lock pyproject.toml requirements.txt requirements-dev.txt Gemfile Gemfile.lock \
    composer.json composer.lock pubspec.yaml pubspec.lock .eslintrc .eslintrc.json eslint.config.js \
    .prettierrc .prettierrc.yml prettier.config.js biome.json ruff.toml .ruff.toml .editorconfig \
    .golangci.yml rustfmt.toml .rubocop.yml tsconfig.json tsconfig.app.json .github/workflows/ci.yml \
    .circleci/config.yml .gitlab-ci.yml Jenkinsfile azure-pipelines.yml bitbucket-pipelines.yml \
    .keel/profile.json web/package.json svc/api/go.mod; do
    unb "$cfg is shared config and runs alone" "$(task 2 none "$cfg")" \
        "task 2 edits shared config $cfg"
done
unb "Package.json is shared config whatever its case" "$(task 2 none Package.json)" \
    "task 2 edits shared config Package.json"
unb ".GitHub/Workflows/ci.yml is shared config whatever its case" \
    "$(task 2 none .GitHub/Workflows/ci.yml)" "task 2 edits shared config .GitHub/Workflows/ci.yml"
p="$d/bt-notcfg.md"
{ task 1 none docs/package.json.md; task 2 none docs/tsconfig.md; task 3 none lib/requirements.sh; } > "$p"
bt "$p"
[ "$(printf '%s\n' "$bt_out" | head -1)" = "batch: 1 2 3" ] \
  && ok "batches: a name that only resembles shared config is not shared config" \
  || bad "batches not config" "rc=$bt_rc, got: $bt_out"

# The reason a task gets is one: no Depends on line wins over its files (task 2), and an unknown
# dependency wins over its files too (task 3).
p="$d/bt-onewhy.md"
{ task 1 none a.md; task 2 - package.json; task 3 'task 9' package.json; } > "$p"
bt "$p"
[ "$(printf '%s\n' "$bt_out" | grep -c '^why:')" -eq 2 ] \
  && printf '%s\n' "$bt_out" | grep -qxF "why: task 2 has no Depends on line, so its order is unknown" \
  && printf '%s\n' "$bt_out" | grep -qxF "why: task 3 depends on task 9, which this plan does not have above it" \
  && ok "batches: a task with several faults gets one why line" \
  || bad "batches one why" "rc=$bt_rc, got: $bt_out"

# Behaviour 1: a Depends on line outside the strict form runs its task alone with one why, whatever
# it says. Each of these was once read as some ids, or as none, and the reading was wrong somewhere.
# Task 1 is free and task 2 is the subject.
for dep in 'story 4' '' 'task #1' 'TBD' 'the schema task' 'Task one' 'T1' \
  'tasks 1 (schema) and 2 (API)' 'tasks 1-2' 'task 1 and task two' "none (needs task 2's table)" \
  'task 1, with row 3 of its results' 'none, but see task 1' 'None' 'NONE' 'none..' 'none .' \
  'none and task 1' 'Task 1 (the schema)' 'task 1 and 2' 'tasks 1' 'tasks 1, 2' 'tasks 1, and 2' \
  'tasks 1 to' 'tasks 1 to 1' 'tasks 2 to 1' 'tasks 1 and 2 and 3' 'tasks 1,2 and 3' \
  'tasks 1 , 2 and 3' 'task  1' 'tasks 1  and 2' 'tasks 1 AND 2' 'tasks 1 To 2' 'task' 'tasks' \
  'task 1,' 'task 1:' 'task 1;' 'Tasks: 1 and 2' 'task 1 task 2' 'task 1.5' 'task 1b2' 'task -1' \
  'task 01x!' $'task\t1' $'task 1\t' $'tasks 1 and\t2' 'see task 1' 'task 1..' 'task 1 .'; do
    unb "Depends on '$dep' is not in the strict form and runs alone" "$(task 2 "$dep" b.md)" \
        "task 2 $SDEP"
done
p="$d/bt-unread-json.md"
{ task 1 none a.md; task 2 'story 4' b.md; } > "$p"
bt "$p" --json
printf '%s' "$bt_out" | grep -qF '"why": [{"task": "2", "reason": "task 2 has a Depends on line not in the strict form, so its order is unknown"}]' \
  && printf '%s' "$bt_out" | grep -qF '"steps": [{"alone": "1"}, {"alone": "2"}]' \
  && ok "batches --json carries the strict-form Depends on reason" \
  || bad "batches json strict form" "rc=$bt_rc, got: $bt_out"

# A task after a lone unbatchable task is checked against it: its dependency on it, or a path it
# shares with it, is its why. Task 2 is shared config, so it runs alone and has its own reason.
p="$d/bt-after-alone.md"
{ task 1 none a.md; task 2 none package.json; task 3 'task 2' c.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'alone: 3' \
  'why: task 2 edits shared config package.json' 'why: task 3 depends on task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a task depending on a lone unbatchable task before it gets its why" \
  || bad "batches after alone dependency" "rc=$bt_rc, got: $bt_out"
p="$d/bt-after-alone-path.md"
{ task 1 none a.md; task 2 - b.md; task 3 none b.md; task 4 none d.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'batch: 3 4' \
  'why: task 2 has no Depends on line, so its order is unknown' 'why: task 3 shares b.md with task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a task sharing a path with a lone unbatchable task before it gets its why" \
  || bad "batches after alone path" "rc=$bt_rc, got: $bt_out"
# With nothing to hold it back from the lone task, the next task gets no why of its own.
p="$d/bt-after-alone-free.md"
{ task 1 none a.md; task 2 - b.md; task 3 none c.md; task 4 none d.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'batch: 3 4' \
  'why: task 2 has no Depends on line, so its order is unknown' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a free task after a lone unbatchable one has no reason of its own, and gets no why" \
  || bad "batches after alone free" "rc=$bt_rc, got: $bt_out"

# 5: the check line is always printed, and one task prints alone.
p="$d/bt-one.md"
{ task 1 none a.md; } > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a plan with one task prints alone and the check line" \
  || bad "batches one task" "rc=$bt_rc, got: $bt_out"

# 6: --json carries the steps, reasons and check, and needs no python3.
p="$d/bt-example.md"
bt "$p" --json
want='{"steps": [{"batch": ["1", "2"]}, {"alone": "3"}, {"alone": "4"}], "why": [{"task": "3", "reason": "task 3 depends on task 1 and task 2"}, {"task": "4", "reason": "task 4 depends on task 3"}], "check": "in each batch, every Done when names only its task'"'"'s own test, and each last step commits"}'
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches --json prints steps, why and check as one object" \
  || bad "batches json" "rc=$bt_rc, got: $bt_out"
bt --json "$p"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: --json may come before the plan" \
  || bad "batches json first" "rc=$bt_rc, got: $bt_out"
bt_out="$(PATH="$nopy" "$(command -v bash)" "$KEEL" plan batches "$p" --json 2>&1)"; bt_rc=$?
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches --json runs with no python3 on the path" \
  || bad "batches json no python3" "rc=$bt_rc, got: $bt_out"
printf '%s' "$bt_out" | python3 -m json.tool >/dev/null 2>&1 \
  && ok "batches --json is valid JSON" || bad "batches json valid" "got: $bt_out"
p="$d/bt-json-esc.md"
{ task 1 none 'a"b\c.md'; task 2 none a.md; } > "$p"
bt "$p" --json
printf '%s' "$bt_out" | python3 -c 'import json, sys; d = json.load(sys.stdin); sys.exit(0 if d["why"][0]["reason"] == "task 1 has a Files block not in the strict form, so its paths are unknown" else 1)' 2>/dev/null \
  && ok "batches --json stays valid JSON when a path held a quote and a backslash, and the task runs alone" \
  || bad "batches json escape" "rc=$bt_rc, got: $bt_out"
p="$d/bt-json-nowhy.md"
{ task 1 none a.md; task 2 none b.md; } > "$p"
bt "$p" --json
[ "$bt_out" = '{"steps": [{"batch": ["1", "2"]}], "why": [], "check": "in each batch, every Done when names only its task'"'"'s own test, and each last step commits"}' ] \
  && ok "batches --json with nothing to explain prints an empty why list" \
  || bad "batches json no why" "rc=$bt_rc, got: $bt_out"

# A plan with CRLF line endings reads the same.
p="$d/bt-crlf.md"
{ task 1 none a.md; task 2 none a.md; } | awk '{ printf "%s\r\n", $0 }' > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'why: task 2 shares a.md with task 1' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a CRLF plan reads as an LF one" \
  || bad "batches crlf" "rc=$bt_rc, got: $bt_out"
# A CRLF plan reads the strict forms too: a continuation line and a Depends on line with a period.
p="$d/bt-crlf-strict.md"
{ task 1 'none.' a.md
  printf '### Task 2: a task\n\n**Depends on:** none.\n**Files:**\n- Modify: `b.md`,\n  `a.md`\n\n'; } \
  | awk '{ printf "%s\r\n", $0 }' > "$p"
bt "$p"
want="$(printf '%s\n' 'alone: 1' 'alone: 2' 'why: task 2 shares a.md with task 1' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a CRLF plan reads a continuation line and a trailing period" \
  || bad "batches crlf strict" "rc=$bt_rc, got: $bt_out"
# A CRLF blank line still ends a Files block. Read as a line holding a CR, it would not, and the
# prose after it would be read as task 1's paths and stop a batch that is safe.
p="$d/bt-crlf-blank.md"
{ printf '### Task 1: a task\n\n**Depends on:** none\n**Files:**\n- Modify: `a.md`\n\n'
  printf 'Prose naming `b.md`.\n\n'; task 2 none b.md; } | awk '{ printf "%s\r\n", $0 }' > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: a CRLF blank line ends a Files block" \
  || bad "batches crlf blank" "rc=$bt_rc, got: $bt_out"

# 7: errors.
u='usage: keel plan batches <plan> [--json]'
for args in "" "--json" "--bogus $d/bt-one.md" "$d/bt-one.md $d/bt-example.md" "$d/bt-one.md --json --bogus"; do
    # shellcheck disable=SC2086  # the words of args are the arguments
    bt $args
    [ "$bt_rc" -eq 1 ] && case "$bt_out" in *"$u"*) true ;; *) false ;; esac \
      && ok "batches: arguments '${args#"$d"/}' exit 1 with the usage line" \
      || bad "batches usage $args" "rc=$bt_rc, got: $bt_out"
done
bt "$d/no-such-plan.md"
[ "$bt_rc" -eq 1 ] && case "$bt_out" in *"no such plan: $d/no-such-plan.md"*) true ;; *) false ;; esac \
  && ok "batches: a missing plan exits 1 naming it" \
  || bad "batches missing" "rc=$bt_rc, got: $bt_out"
p="$d/bt-notasks.md"
printf '# A plan\n\n## Tasks\n\n- [ ] **Step 1.1: a**\n\n```\n### Task 1: only an example\n```\n' > "$p"
bt "$p"
[ "$bt_rc" -eq 3 ] && case "$bt_out" in *"no ### Task heading"*) true ;; *) false ;; esac \
  && ok "batches: a plan with no ### Task heading exits 3 saying so" \
  || bad "batches no tasks" "rc=$bt_rc, got: $bt_out"
bt "$p" --json
[ "$bt_rc" -eq 3 ] && case "$bt_out" in *"no ### Task heading"*) true ;; *) false ;; esac \
  && ok "batches --json: a plan with no ### Task heading exits 3 and prints no object" \
  || bad "batches no tasks json" "rc=$bt_rc, got: $bt_out"

# Every committed plan reads without a shell error: 0 with an object of lines, or 3 for a plan with
# no task headings. Only the plans are read, as the one case on a committed plan above does.
bad_plans=""
for p in "$ROOT"/docs/plans/*.md; do
    bt "$p"
    case "$bt_rc" in
        0) case "$bt_out" in "$CHECK"|*$'\n'"$CHECK") ;; *) bad_plans="$bad_plans ${p##*/}" ;; esac ;;
        3) case "$bt_out" in "keel: "*"no ### Task heading"*) ;; *) bad_plans="$bad_plans ${p##*/}" ;; esac ;;
        *) bad_plans="$bad_plans ${p##*/}" ;;
    esac
done
[ -z "$bad_plans" ] \
  && ok "batches: every plan in docs/plans exits 0 ending in the check line, or 3 saying so" \
  || bad "batches committed plans" "not read cleanly:$bad_plans"

# 8: documented.
bt_out="$("$KEEL" plan nosuch 2>&1)"
case "$bt_out" in *'status, tick, report, risk, batches or cites'*) true ;; *) false ;; esac \
  && ok "batches: the unknown-subcommand message names batches and cites" \
  || bad "batches subcommand message" "got: $bt_out"
help="$("$KEEL" --help 2>&1)"
[ "$(printf '%s\n' "$help" | grep -n 'plan batches <plan> \[--json\]' | cut -d: -f1)" \
  = "$(( $(printf '%s\n' "$help" | grep -n '^  plan risk ' | cut -d: -f1) + 1 ))" ] \
  && ok "batches: keel --help lists plan batches right after plan risk" \
  || bad "batches help" "$help"
grep -qF 'batches' <(sed -n 1,3p "$ROOT/tests/test-plan.sh") \
  && ok "batches: this file's header names batches" \
  || bad "batches test header" "the first lines do not name batches"
grep -qF 'keel plan batches <plan> [--json]' "$ROOT/docs/03-install-and-distribution.md" \
  && ok "batches: docs/03-install-and-distribution.md has its section" \
  || bad "batches docs" "docs/03-install-and-distribution.md does not name the command"

# Plans copy the template's example lines, so the template's example task, and the example it gives
# of each strict line, are themselves in the strict form: neither gets a strict-form why.
tpl="$ROOT/skills/write-plan/references/plan-template.md"; cb="${tpl%/*}/concurrent-batches.md"
p="$d/bt-template.md"
{ task 1 none a.md; task 2 none b.md
  awk '/^### Task 3: Reject an empty credential at startup/ { on = 1 } /^- \[ \] \*\*Step 3\.1/ { on = 0 } on' "$tpl"
} > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2' 'alone: 3' 'why: task 3 depends on task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: the template's example task is in the strict form" \
  || bad "batches template example task" "rc=$bt_rc, got: $bt_out"
p="$d/bt-template-lines.md"
{ task 1 none a.md; task 2 none b.md
  printf '### Task 3: a task\n\n'
  awk '/^\*\*Depends on:\*\* tasks 1 and 2$/ { on = 1 } on && /^```/ { on = 0 } on' "$cb"
  printf '\n'
} > "$p"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2' 'alone: 3' 'why: task 3 depends on task 1 and task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] && grep -qF -- '- Test: `test/format.test.js`' "$p" \
  && ok "batches: the template's example Depends on and Files lines are in the strict form" \
  || bad "batches template example lines" "rc=$bt_rc, got: $bt_out"
# The template's rule-2 example, a step that commits, holds a fenced command inside a fenced step.
# Copied into a plan as written, read from the template so this case follows it, it must hide no
# task: tasks 2 and 3 after it are seen by status and by batches, where task 3 shares b.md with 2.
p="$d/bt-template-commit.md"
{ printf '%s\n' '# P' '' '### Task 1: a task' '' '**Depends on:** none' '**Files:**' \
    '- Modify: `a.md`' '' '**Done when:** x' '' '- [ ] **Step 1.1: a**' ''
  awk '/^2\. \*\*Write the final step as a commit/ { on = 1 }
       /^   The rule under "Named paths only, in every task"/ { on = 0 } on' "$cb"
  printf '%s\n' '- [ ] **Step 1.2: b**' '' '### Task 2: a task' '' '**Depends on:** none' \
    '**Files:**' '- Modify: `b.md`' '' '**Done when:** x' '' '- [ ] **Step 2.1: c**' '' \
    '### Task 3: a task' '' '**Depends on:** none' '**Files:**' '- Modify: `b.md`' '' \
    '**Done when:** x' '' '- [ ] **Step 3.1: d**'; } > "$p"
out="$("$KEEL" plan status "$p" 2>&1)"; rc=$?
want="$(printf '%s\n' 'task 1: 0 done, 2 open, 0 deferred, 0 not applicable' \
  'task 2: 0 done, 1 open, 0 deferred, 0 not applicable' \
  'task 3: 0 done, 1 open, 0 deferred, 0 not applicable' 'next: 1.1')"
[ "$rc" -eq 0 ] && [ "$out" = "$want" ] \
  && grep -qF 'git commit -m "feat(format): normalise whitespace"' "$p" \
  && ok "status: the template's commit example hides no task after it" \
  || bad "status template commit example" "rc=$rc, got: $out"
bt "$p"
want="$(printf '%s\n' 'batch: 1 2' 'alone: 3' 'why: task 3 shares b.md with task 2' "$CHECK")"
[ "$bt_rc" -eq 0 ] && [ "$bt_out" = "$want" ] \
  && ok "batches: the template's commit example hides no task after it" \
  || bad "batches template commit example" "rc=$bt_rc, got: $bt_out"

# ---- the skills name the commands, and the fallback -----------------------------------------------

f="$ROOT/skills/execute-plan/SKILL.md"
grep -qF 'Resume with `keel plan status`; tick with `keel plan tick`, or by' "$f" \
  && grep -qF 'hand where `keel` cannot run or reports the plan unaddressable.' "$f" \
  && ok "execute-plan resumes and ticks with the commands, by hand where keel cannot run" \
  || bad "execute-plan" "Step 4 does not name keel plan status, keel plan tick and the fallback"

f="$ROOT/skills/execute-plan/references/subagent-prompts.md"
grep -qF 'task'"'"'s steps with `keel plan tick <plan> <id>`' "$f" \
  && grep -qF '`keel plan tick <plan> <id> --note <text>`' "$f" \
  && grep -qF 'unaddressable' "$f" \
  && grep -qF 'keel plan status <plan>' "$f" \
  && grep -qF 'one call per step' "$f" \
  && grep -qF 'not installed or not on PATH' "$f" \
  && ok "subagent-prompts ticks with keel plan tick, notes with --note, and names the fallback" \
  || bad "subagent-prompts" "the tick instructions do not name keel plan tick, --note and the fallback"

grep -qF '`**Suite start:**`' "$f" \
  && grep -qF 'docs(plans): <slug> suite start' "$f" \
  && grep -qF 'The last planned task always gets its' "$f" \
  && ok "subagent-prompts keeps the plan-start record in the Suite start line" \
  || bad "subagent-prompts suite start" "the Suite checkpoints section does not name the Suite start line"

grep -qF 'committed alone as' "$f" \
  && ok "subagent-prompts commits a plan repair alone" \
  || bad "subagent-prompts plan repair" "the plan file paragraph does not commit a plan repair alone"

grep -qF 'Adding a task to an approved plan' "$f" \
  && ok "subagent-prompts points an appended fix task to the added-task section" \
  || bad "subagent-prompts added task" "the checkpoint rule does not name Adding a task to an approved plan"

grep -qF "that task's commit" "$f" \
  && grep -qF 'no checkpoint yet' "$f" \
  && ok "subagent-prompts resumes from a real commit, or a run on HEAD with no checkpoint yet" \
  || bad "subagent-prompts resume" "the resume sentence names no task's commit and no case with no checkpoint yet"

grep -qF 'suite start` before the next dispatch' "$f" \
  && grep -qF 'run is the record the next implementer' "$f" \
  && ok "subagent-prompts commits a no-checkpoint resume run as suite start and carries it" \
  || bad "subagent-prompts resume suite start" \
    "the no-checkpoint resume run is not committed as suite start or not carried in START RECORD"

grep -qF 'run `git status --porcelain` yourself' "$f" \
  && ok "subagent-prompts has the spec reviewer read the tree's status itself" \
  || bad "subagent-prompts spec status" "spec question 2 does not have the reviewer run git status --porcelain itself"

grep -qF 'its last line included' "$f" \
  && ok "subagent-prompts hands the spec reviewer the whole report" \
  || bad "subagent-prompts whole report" "the spec prompt's notes do not paste the report whole, its last line included"

# The full loop's one review per round: section 3's fixed instructions, from its line-exact
# `=== HOW TO REVIEW ===` marker to the fence that closes the prompt, with line breaks joined and
# spaces squeezed, because the prompt wraps and the same phrases appear in section 2 above it.
fr="$(awk '$0=="=== HOW TO REVIEW ==="{f=1} f && $0=="```"{exit} f' "$f" | tr '\n' ' ' | tr -s ' ')"
fr_has() { case "$fr" in *"$1"*) return 0 ;; esac; return 1; }
fr_q="$(awk -v s="$fr" 'BEGIN{print index(s, "Answer six questions")}')"
fr_l="$(awk -v s="$fr" 'BEGIN{print index(s, "Look for: correctness bugs")}')"
[ -n "$fr" ] && [ "$fr_q" -gt 0 ] && [ "$fr_l" -gt "$fr_q" ] \
  && ok "full-loop review asks the six spec questions before the quality checklist" \
  || bad "full-loop review spec first" "no HOW TO REVIEW block, or spec questions at $fr_q, checklist at $fr_l"
fr_has 'Spec: COMPLIES' && fr_has 'Spec: DEVIATES' && fr_has '; quality:' \
  && ok "full-loop review's first line carries the spec verdict and the quality ranking" \
  || bad "full-loop review first line" "the block does not name Spec: COMPLIES, Spec: DEVIATES and ; quality:"
fr_has 'Re-run the task'"'"'s `Done when:` commands yourself' && fr_has 'run `git status --porcelain` yourself' \
  && fr_has 'do not run `verify.test` or the lint command' \
  && ok "full-loop review keeps the spec pass's own checks" \
  || bad "full-loop review own checks" "the block does not re-run Done when, read porcelain itself, and skip verify.test and lint"
fr_has 'at most 400 words' && fr_has 'Cap at ten' \
  && ok "full-loop review caps the report at 400 words and ten findings" \
  || bad "full-loop review cap" "the block does not say at most 400 words and Cap at ten"
fr_has 'Do not change the tree you are judging.' && fr_has 'Run every command in the foreground' \
  && ok "full-loop review keeps the tree rules and the foreground rule" \
  || bad "full-loop review tree rules" "the block does not carry the tree rules and the foreground rule"

loops="$(awk '/^## Which loop a task gets$/{f=1; next} /^## /{f=0} f' "$f" | tr '\n' ' ' | tr -s ' ')"
case "$loops" in *'one full-loop review (section 3) per round'*) true ;; *) false ;; esac \
  && tr '\n' ' ' < "$ROOT/skills/execute-plan/SKILL.md" | tr -s ' ' \
     | grep -qF "one implementer prompt, the light loop's spec prompt and the full loop's review prompt" \
  && ok "a full-loop round dispatches one section 3 review, and SKILL.md names the three prompts" \
  || bad "full-loop round" "Which loop a task gets or SKILL.md step 3 does not name one full-loop review per round"

# No live document says a task gets two review passes. docs/07-open-decisions.md is left out: it is
# a record, and its "two reviewers" are a skill change's pull request reviewers, not a task's passes.
two_hits=""
while IFS= read -r tf; do
    tj="$(tr '\n' ' ' < "$tf" | tr -s ' ')"
    for tp in 'both review passes' 'two review passes' 'two reviewers' 'both reviewers' \
              'two-stage review' "the full loop's two passes" 'the two passes'; do
        case "$tj" in *"$tp"*) two_hits="$two_hits ${tf#"$ROOT"/}:'$tp'" ;; esac
    done
done < <(find "$ROOT/skills" "$ROOT/agents" -type f -name '*.md'; ls "$ROOT"/docs/0[1-6]*.md)
[ -z "$two_hits" ] \
  && ok "no live document says a task gets two review passes" \
  || bad "two review passes" "$two_hits"

# ---- the closing task settles what the per-task reviews left ---------------------------------------

f="$ROOT/skills/execute-plan/references/subagent-prompts.md"
rl="$(awk '/^## Running the loop$/{f=1; next} /^## /{f=0} f' "$f" | tr '\n' ' ' | tr -s ' ')"
rl_has() { case "$rl" in *"$1"*) return 0 ;; esac; return 1; }
cl="$(awk '/^## Closing the follow-up list$/{f=1; next} /^## /{f=0} f' "$f" | tr '\n' ' ' | tr -s ' ')"
cl_has() { case "$cl" in *"$1"*) return 0 ;; esac; return 1; }

rl_has 'whatever its `**Delivery:**` line' \
  && rl_has 'appended to the plan'"'"'s follow-up list as `open: <rank>: <finding> (<path>)` and committed with the task' \
  && rl_has 'a `hand-off` plan gets a `## Delivery` section for this' \
  && ! rl_has 'they go in the Step 6 report beside the task they came from' \
  && ok "a finding that does not stop the tick is recorded as open, whatever the Delivery line" \
  || bad "finding recorded as open" \
    "Running the loop does not append should fix and consider findings to the follow-up list as open: <rank>: <finding> (<path>)"

[ "$(grep -n '^## ' "$f" | grep -A1 ':## Running the loop$' | sed -n 2p | cut -d: -f2-)" = '## Closing the follow-up list' ] \
  && cl_has 'Once the last planned task is ticked' \
  && cl_has '`keel plan status <plan>` shows an open follow-up' \
  && cl_has 'with two open `should fix` items and one open `consider`, the coordinator adds one task' \
  && cl_has 'Adding a task to an approved plan' && cl_has 'each quoted with its path' \
  && cl_has 'in the same plan edit as that task'"'"'s tick' \
  && cl_has '`next: none` with an item open and no task for it' \
  && ok "the closing task runs once the last planned task is ticked, if a follow-up is open" \
  || bad "closing task when" \
    "no Closing the follow-up list section after Running the loop saying when the one closing task is added"

cl_has 'A `should fix` is always covered' && cl_has '`declined: <reason>`' \
  && cl_has 'by the coordinator in the same plan edit' && cl_has 'Only the person, naming the item' \
  && cl_has '`deferred: <reason>, <who> <date>`' \
  && cl_has '`declined: a preference the standards do not ask for; consider: <finding> (<path>)`' \
  && ok "the closing section says who covers, declines and defers an item" \
  || bad "closing task who settles" \
    "the section does not say a should fix is always covered, a consider covered or declined, and only the person defers"

cl_has 'becomes `fixed: task <id>`' && cl_has 'in the task'"'"'s commit' \
  && cl_has '`open: should fix: a (x.sh)` covered by task 9 becomes `fixed: task 9; should fix: a (x.sh)`' \
  && ok "a covered item becomes fixed: task <id> in the closing task's commit" \
  || bad "closing task fixed" "the section does not say each covered item becomes fixed: task <id> when the task is ticked"

cl_has 'One closing task, never a second.' && cl_has 'recorded as open' \
  && cl_has '`review-code`'"'"'s fix pass' && cl_has 'reported open in step 6' \
  && ok "one closing task per run, and its own review's findings get no second" \
  || bad "closing task rounds" "the section does not say One closing task, never a second, and where its review's findings go"

cl_has 'In a `hand-off` run the coordinator may still set such a `consider` to `declined: <reason>`' \
  && cl_has 'such a `should fix` stays `open` and is reported in step 6'"'"'s first line for the person, who has it fixed or defers it by name' \
  && ok "in a hand-off run the closing task's own findings are declined by the coordinator or left to the person" \
  || bad "closing task hand-off findings" "the section does not say what settles the closing task's own findings in a hand-off run"

[ "$(awk '/^## Closing the follow-up list$/{f=1; next} f && NF {print; exit}' "$f")" \
    = 'With no open item, no task is added and the run goes on as before.' ] \
  && ok "nothing open, nothing added: the closing section's first line says so" \
  || bad "closing task nothing open" "the section's first line does not say that with no open item no task is added"

cl_has 'A plan with no `**Follow-ups:** settle` line runs as before' \
  && cl_has '`execute-plan` does not add the line to an approved plan itself' \
  && ok "a plan with no Follow-ups line runs as before, and execute-plan does not add the line" \
  || bad "closing task no line" "the section does not say a plan with no **Follow-ups:** settle line runs as before"

cl_end="$(awk '/^## Closing the follow-up list$/{f=1; next} /^## /{f=0}
               f && !NF { if (p != "") last = p; p = ""; next } f { p = p " " $0 }
               END { if (p != "") last = p; print last }' "$f" | tr -s ' ')"
case "$cl_end" in
    *'"2 follow-ups are open: one needs your decision to defer, one came from the closing task'"'"'s review"'*) true ;;
    *) false ;;
esac \
  && case "$cl_end" in *"report's first line"*'names no `ship`, not as a later step and not as what a choice would allow'*) true ;; *) false ;; esac \
  && case "$cl_end" in *'Saying the plan is not ready to ship does not'*) true ;; *) false ;; esac \
  && ok "the closing section ends with what step 6's report says while an item is open" \
  || bad "closing task report" \
    "the section does not end with the report's first line while an item is open, naming no ship even as a later step; got: $cl_end"

f="$ROOT/skills/execute-plan/references/delivery.md"
grep -qF 'Adding a task to an approved plan' "$f" \
  && ok "delivery points tasks added from review findings to the added-task section" \
  || bad "delivery added task" "The run does not name Adding a task to an approved plan"

# The record's example block holds a `## Delivery` line, so a heading ends the section only outside a fence.
rec="$(awk '/^```/{c=!c} /^## The record$/{f=1; next} !c && /^## /{f=0} f' "$f" | tr '\n' ' ' | tr -s ' ')"
case "$rec" in *'appended to the follow-up list in this section as `open: <rank>: <finding> (<path>)`'*) true ;; *) false ;; esac \
  && grep -qxF '  - open: should fix: <finding> (<path>)' "$f" \
  && ! grep -qxF '  - should fix: <finding> (<path>)' "$f" \
  && ok "delivery's record writes a follow-up as open: <rank>: <finding> (<path>)" \
  || bad "delivery record form" "The record or its example block does not write - open: should fix: <finding> (<path>)"

# ---- the fix pass takes should fix findings, and the rounds stay fixed ------------------------------

# A section of delivery.md on one line. A heading ends it only outside a fence, as for "The record".
dl_sec() {
    awk -v h="## $1" '/^```/{c=!c} !c && $0 == h {f=1; next} !c && /^## /{f=0} f' "$f" | tr '\n' ' ' | tr -s ' '
}
dl_run="$(dl_sec 'The run')"
dl_cases="$(dl_sec 'The cases named')"
dl_never="$(dl_sec 'What the run never does')"
dl_all="$(tr '\n' ' ' < "$f" | tr -s ' ')"

printf '%s' "$dl_run" | grep -qF 'A blocking finding, a should fix finding, or a standards violation `ship` check 5 would refuse' \
  && printf '%s' "$dl_run" | grep -qF 'gets one fix pass' \
  && printf '%s' "$dl_run" | grep -qF 'given all of those findings' \
  && ok "in a delivery run the fix pass runs for should fix as for blocking" \
  || bad "fix pass takes should fix" \
    "The run does not open its fix-pass paragraph with a blocking finding, a should fix finding, or a standards violation"

printf '%s' "$dl_run" | grep -qF 'each `consider` it does not set to `declined: <reason>`' \
  && printf '%s' "$dl_run" | grep -qF 'only `consider` findings it declines gets no fix pass' \
  && ok "a consider from review-code goes to the same fix pass or is declined" \
  || bad "fix pass consider" \
    "The run does not give the fix pass each consider not declined, or run none for a review of declined considers only"

printf '%s' "$rec" | grep -qF '`fixed: fix pass; should fix: <finding> (<path>)`' \
  && printf '%s' "$rec" | grep -qF 'written in the fix pass'"'"'s own commit' \
  && ok "a finding the fix pass fixed is recorded as fixed: fix pass, in the fix pass's own commit" \
  || bad "fix pass states" \
    "The record does not write fixed: fix pass; should fix: <finding> (<path>) in the fix pass's own commit"

printf '%s' "$dl_run" | grep -qF 'Any other re-review that returns a `blocking` or a `should fix` finding, such as a `should fix` in a file the fix pass did not change, stops the run and takes both reports to the person' \
  && printf '%s' "$dl_cases" | grep -qF 're-review that returns a `blocking` or a `should fix` finding, unless it gets the second fix pass "The run" allows' \
  && ! printf '%s' "$dl_all" | grep -qF 'second blocking round' \
  && ok "the re-review stops the run on blocking or should fix, and The cases named lists it" \
  || bad "re-review stops" \
    "The run and The cases named do not say any other re-review returning a blocking or a should fix finding stops the run"

printf '%s' "$dl_run" | grep -qF 'A re-review with only `consider` findings gets no second fix pass and does not stop the run.' \
  && printf '%s' "$dl_run" | grep -qF 'Each is recorded as `declined: found at the re-review, which allows no further fix pass; consider: <finding> (<path>)`' \
  && ok "a re-review with only consider findings declines each, stops nothing and gets no second fix pass" \
  || bad "re-review consider" \
    "The run does not decline each consider of such a re-review as found at the re-review, or gives it a second fix pass"

printf '%s' "$dl_run" | grep -qF 'Exactly one re-review' \
  && ! printf '%s' "$dl_all" | grep -qF 'Should fix and consider findings do not stop it' \
  && ok "each fix pass gets exactly one re-review, and no finding goes to the pull request body as it stood" \
  || bad "rounds fixed" \
    "Exactly one re-review is gone, or delivery.md still says Should fix and consider findings do not stop it"

printf '%s' "$dl_run" | grep -qF 'runs no fix pass and no re-review' \
  && printf '%s' "$rec" | grep -qF 'written as `- follow-up: none` by the `review-code` stage, and only if the list is still empty' \
  && ok "a clean first review runs no fix pass and no re-review, and the follow-up: none rule is unchanged" \
  || bad "clean first review" \
    "The run does not say a clean first review runs no fix pass and no re-review, or the - follow-up: none rule changed"

printf '%s' "$dl_never" | grep -qF 'Decline a should fix. Only the person defers one, by name.' \
  && printf '%s' "$dl_never" | grep -qF 'Run a second closing task or a third fix pass.' \
  && ok "the run never declines a should fix, nor runs a second closing task or a third fix pass" \
  || bad "never does" "What the run never does lacks the lines on declining a should fix, a second closing task and a third fix pass"

printf '%s' "$rec" | grep -qF 'A `- review-code:` line whose verdict is blocking' \
  && printf '%s' "$rec" | grep -qF 'in a plan with `**Follow-ups:** settle`, a last re-review that returned a `should fix`, whose item is `open` in the list' \
  && ok "the record names the last re-review's should fix among what ends the run before ship" \
  || bad "re-review should fix ends the run" \
    "The record's paragraph on what ends the run before ship does not name a last re-review that returned a should fix"

grep -qxF -- '- review-code round 1: 1 blocking, 2 should fix (2026-10-16, base 57c1bc4)' "$f" \
  && printf '%s' "$rec" | grep -qF 'naming the first review'"'"'s blocking and should fix findings' \
  && printf '%s' "$rec" | grep -qF 'A `- review-code round 1:` line with no round 2 line and no `- review-code:` line means the first fix is committed and its re-review is not.' \
  && ok "the round 1 line names the first review's blocking and should fix findings, and marks the first re-review as due" \
  || bad "round 1 line" \
    "The record's round 1 line does not name blocking and should fix findings, or the resumed-session rule is gone"

rc_skill="$ROOT/skills/review-code/SKILL.md"
rc_words="$(awk 'NR == 1 && /^---$/ { fm = 1; next } fm && /^---$/ { fm = 0; next } !fm' "$rc_skill" | wc -w | tr -d ' ')"
tr '\n' ' ' < "$rc_skill" | tr -s ' ' \
    | grep -qF 'When the author'"'"'s fix for a blocking finding, or in a delivery run a should fix, comes back, re-review once' \
  && grep -qF 'references/step-detail.md#step-5-report' "$rc_skill" \
  && grep -qxF '## Step 5: Report' "$ROOT/skills/review-code/references/step-detail.md" \
  && [ "$rc_words" -le 670 ] \
  && ok "review-code step 5 covers the delivery case in one clause, with the detail in step-detail.md" \
  || bad "review-code step 5" \
    "step 5 does not re-review a delivery run's should fix, step-detail.md has no ## Step 5: Report, or the body is $rc_words words"

tr '\n' ' ' < "$ROOT/skills/execute-plan/references/rationale.md" | tr -s ' ' \
    | grep -qF 'each fix is new code for the next review to comment on' \
  && awk '/^## Step 5: Report$/{f=1; next} /^## /{f=0} f' "$ROOT/skills/review-code/references/rationale.md" \
    | grep -qF 'ADR-0027-a-plan-run-settles-its-follow-ups.md' \
  && grep -qF 'ADR-0027-a-plan-run-settles-its-follow-ups.md' "$ROOT/skills/execute-plan/references/rationale.md" \
  && ok "both rationale files give the reason for the fixed rounds and cite ADR-0027" \
  || bad "fix pass rationale" \
    "execute-plan's rationale does not say each fix is new code for the next review, or review-code's step 5 does not cite ADR-0027"

# ---- a small second fix pass runs without the person (ADR-0028) -------------------------------------

[ "$(printf '%s' "$dl_all" | grep -oF 'in a file the first fix pass changed' | wc -l | tr -d ' ')" = 1 ] \
  && ok "the condition for a second fix pass is stated once in delivery.md" \
  || bad "second fix pass condition once" "delivery.md does not state 'in a file the first fix pass changed' exactly once"

grep -qxF -- '- review-code round 2: nothing blocking, 1 should fix (2026-10-16, base 57c1bc4)' "$f" \
  && ok "the round 2 example line has the round 1 line's fields" \
  || bad "round 2 example line" "The record has no example - review-code round 2: line with a verdict, a date and a base"

# One sentence a case, so that removing any one of them turns a case red. Each row is the text the
# sentence is read from, what it settles, and the words that must be there.
rc_detail="$ROOT/skills/review-code/references/step-detail.md"
rc_whole="$(tr '\n' ' ' < "$rc_skill" | tr -s ' ')"
rc_det5="$(awk '/^## Step 5: Report$/{f=1; next} /^## /{f=0} f' "$rc_detail" | tr '\n' ' ' | tr -s ' ')"
rc_why5="$(awk '/^## Step 5: Report$/{f=1; next} /^## /{f=0} f' \
             "$ROOT/skills/review-code/references/rationale.md" | tr '\n' ' ' | tr -s ' ')"
ep_why="$(awk '/^## The delivery fix passes take should fix findings/{f=1; next} /^## /{f=0} f' \
            "$ROOT/skills/execute-plan/references/rationale.md" | tr '\n' ' ' | tr -s ' ')"
gate="$(tr '\n' ' ' < "$ROOT/skills/ship/references/standards-gate.md" | tr -s ' ')"
while IFS='|' read -r where what want; do
    case "$where" in
        run)    text="$dl_run" ;;
        cases)  text="$dl_cases" ;;
        never)  text="$dl_never" ;;
        record) text="$rec" ;;
        body)   text="$rc_whole" ;;
        detail) text="$rc_det5" ;;
        rcwhy)  text="$rc_why5" ;;
        epwhy)  text="$ep_why" ;;
        gate)   text="$gate" ;;
        *)      text="" ;;
    esac
    case "$text" in *"$want"*) true ;; *) false ;; esac \
      && ok "$what" || bad "$what" "the $where text does not say: $want"
done <<'PINS'
run|a small second fix pass runs under one condition|A re-review that found nothing `blocking` and at least one `should fix`, each in a file the first fix pass changed, gets a second fix pass and a second re-review, run as the first.
run|a should fix the first re-review leaves with the person is appended as open|A `should fix` it returns is appended to the follow-up list as `open`
run|the second fix pass takes what the first would|The second fix pass is given the re-review's `should fix` findings and each `consider` the coordinator does not set to `declined: <reason>`.
run|the second fix pass is committed as the first is, and its items become fixed: fix pass|It is committed as `fix: <what> (review-code)`, and the items it fixed become `fixed: fix pass`.
run|a second re-review that finds blocking or should fix stops the run with all the reports|A second re-review that returns a `blocking` or a `should fix` finding stops the run and takes all the reports to the person, with its `should fix` appended as `open` in the same way.
run|a consider first found at the last re-review has its own reason|A `consider` first found at the second re-review does not stop the run either, and is recorded as `declined: found at the last re-review, which allows no further fix pass; consider: <finding> (<path>)`.
run|a plan without the Follow-ups line keeps its fix pass as it was|In a plan with no `**Follow-ups:** settle` line, the fix pass takes only the blocking findings and the standards violations, only a blocking re-review stops the run, and the other findings are appended to the follow-up list with no state.
run|a plan without the Follow-ups line gets no second fix pass|Such a plan gets no second fix pass.
cases|every report so far goes to the person when a re-review stops the run|All the reports so far go to the person.
run|the person may add tasks in place of either fix pass|The person may instead add tasks from the `review-code` or audit findings in place of a fix pass.
never|the rounds stay fixed|A review of a fix can always find something, so the rounds are fixed.
record|a second fix pass commits a round 2 line with the round 1 line's fields|A second fix pass's commit carries a `- review-code round 2:` line for the re-review it answers, with the same fields as the round 1 line
record|a review that gets a fix pass has its round line as its record|A review that gets a fix pass writes no `- review-code:` line; its round line is its record
record|the first re-review's findings are recorded in the second fix pass's commit|The findings of a re-review that gets the second fix pass go into the list in the same way, in that pass's commit.
record|the final line records the last re-review|After a fix pass the final `- review-code:` line records the last re-review's verdict, not an earlier review's; the round lines stay.
record|a round line alone is no evidence the review ran on the final change|A round 1 or round 2 line alone does not satisfy it
record|a session resumed after the first fix runs its re-review and acts on it as The run says|The session runs that re-review over the base on the line, and acts on the result as "The run" says, a second fix pass included.
record|rounds 1 and 2 with no final line mean the second re-review is due|A `- review-code round 1:` and a `- review-code round 2:` line with no `- review-code:` line mean the second fix is committed and its re-review is not.
record|a session resumed after the second fix runs the last round|The session runs that re-review as the last round, over the base on the round 2 line
record|the resumed last round stops the run with all the reports|a `blocking` or `should fix` result there stops the run and takes all the reports to the person, the earlier ones from the round lines.
record|a resumed session starts no fresh first review|A fresh first review would instead find the fix's leftovers, start the count of fix passes again, and lose the first report.
record|a final line that ends the run takes every report to the person|ends the run before `ship`, with all the reports to the person (the earlier ones from the round lines)
body|the review-code body excepts a delivery run's second round and links the detail|take both reports to the person rather than start another round, except where a delivery run allows a second. The delivery case and its condition: [references/step-detail.md](references/step-detail.md#step-5-report).
detail|a fix pass answers should fix findings, and each consider not declined|the fix pass answers `should fix` findings as it does `blocking` ones, along with each `consider` the coordinator does not decline.
detail|the step detail allows a second round only under delivery.md's condition|a second round of fix and re-review follows only under the condition in "The run" in [delivery.md](../../execute-plan/references/delivery.md), and a third never does
detail|the step detail sends any other re-review to the person|any other re-review that returns a `blocking` or a `should fix` finding goes to the person with all the reports
detail|the step detail declines a consider at the last re-review|a `consider` first found at the last re-review is reported and does not stop the run
detail|outside a delivery run there is no second round|Outside such a run there is no second round: only a fix for a `blocking` finding is re-reviewed, and only a second `blocking` report goes to the person.
rcwhy|review-code's rationale cites ADR-0028|docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md
rcwhy|review-code's rationale says what stands in for small|Files the first fix pass changed stand in for "small"
rcwhy|review-code's rationale says the number of rounds is still fixed|The number of rounds is still fixed
epwhy|execute-plan's rationale cites ADR-0028|docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md
epwhy|execute-plan's rationale says what stands in for small|Files the first fix pass changed stand in for "small"
epwhy|execute-plan's rationale says the number of rounds is still fixed|The number of rounds is still fixed
gate|the standards gate reads the final line, not round 1 or round 2|(the final one, not round 1 or round 2)
PINS

# The report names ship only when nothing is open. Each step is read whole, on one line.
step() { awk -v h="$2" '$0 == h {f=1; next} /^## /{f=0} f' "$1" | tr '\n' ' ' | tr -s ' '; }
ep_skill="$ROOT/skills/execute-plan/SKILL.md"
ep4="$(step "$ep_skill" '## Step 4: Execute, one task at a time')"
ep6="$(step "$ep_skill" '## Step 6: Report')"
rc5="$(step "$rc_skill" '## Step 5: Report')"

case "$ep4" in
    *'After the last task, close the follow-up list'*'`references/subagent-prompts.md`'*'"Closing the follow-up list"'*) true ;;
    *) false ;;
esac \
  && printf '%s' "$ep6" | grep -qF 'With a follow-up open, the report opens with the count, never naming `ship`, even as a later step.' \
  && grep -qxF '## Closing the follow-up list' "$ROOT/skills/execute-plan/references/subagent-prompts.md" \
  && ok "execute-plan closes the list after the last task and puts open follow-ups first, naming no ship even as a later step" \
  || bad "execute-plan open follow-ups" \
    "step 4 does not close the follow-up list as subagent-prompts.md says, or step 6 does not open with the count and name no ship, even as a later step; step 6: $ep6"

printf '%s' "$ep6" | grep -qF 'With none, name `review-code` and `ship`; start them only as `references/delivery.md` says.' \
  && ok "with no follow-up open, execute-plan step 6 names review-code and ship" \
  || bad "execute-plan nothing open" \
    "step 6 does not name review-code and ship with no follow-up open; got: $ep6"

printf '%s' "$rc5" | grep -qF 'With no `blocking` and no `should fix` finding, name `security-audit` and `ship` as next. With a `blocking` finding, name the fix and the re-review; with a `should fix` and nothing blocking, name the fix, and the re-review only in a delivery run.' \
  && ok "review-code step 5 names the fix, not ship, for a should fix, and the re-review only where one runs" \
  || bad "review-code should fix" \
    "step 5 names security-audit and ship whatever it found, or a re-review that does not run; got: $rc5"

f="$ROOT/skills/write-plan/references/plan-template.md"
grep -qF 'header line, `**Suite start:** pass at <commit>`' "$f" \
  && ok "plan-template names the Suite start line" \
  || bad "plan-template suite start" "the suite checkpoints paragraph does not name the Suite start line"

grep -qF 'Adding a task to an approved plan' "$f" \
  && grep -qF '**Task <id> added:**' "$f" \
  && ok "plan-template has a section for a task added to an approved plan, with its added line" \
  || bad "plan-template added task" "no Adding a task to an approved plan section naming the **Task <id> added:** line"

grep -qF 'committed alone as' "$f" \
  && ok "plan-template commits a plan repair alone" \
  || bad "plan-template plan repair" "the added-task section does not commit a plan repair alone"

grep -qF 'a `**Docs searched:**` line after its `Files` block' "$f" \
  && grep -qF 'the project'"'"'s standards document' "$f" \
  && ok "plan-template records each task's docs search, the standards document included" \
  || bad "plan-template docs searched" "the live documents section does not require a **Docs searched:** line"

awk '/^### Task 3: Reject an empty credential at startup/ { on = 1 } /^\*\*Depends on:\*\*/ { on = 0 } on' "$f" \
  | grep -q '^\*\*Docs searched:\*\* ' \
  && ok "plan-template's example task carries a Docs searched line after its Files block" \
  || bad "plan-template example docs searched" "the example task has no **Docs searched:** line before Depends on"

grep -qF 'cited by symbol or heading' "$f" \
  && ok "plan-template cites a file a task changes by symbol or heading" \
  || bad "plan-template citations" "no Citations section citing a changing file by symbol or heading"

grep -qF 'replaced by its answer' "$f" \
  && ok "plan-template replaces an answered open question by its answer" \
  || bad "plan-template answered question" "No placeholders does not replace an answered question by its answer"

f="$ROOT/skills/write-plan/references/plan-review.md"
grep -qF 'each task'"'"'s `**Docs searched:**` line' "$f" \
  && ok "plan-review question 7 reads each task's Docs searched line" \
  || bad "plan-review docs searched" "question 7 does not read each task's **Docs searched:** line"

grep -qF 'Answer eight questions' "$f" \
  && grep -qF 'option not taken' "$f" \
  && ok "plan-review question 8 reviews stale citations, dead options and the header's size" \
  || bad "plan-review question 8" "the prompt does not answer eight questions naming text kept for an option not taken"

grep -qF 'the header has `**Follow-ups:** settle`' "$f" \
  && ok "plan-review makes a plan with no Follow-ups line a finding" \
  || bad "plan-review follow-ups line" "the prompt does not check that the header has **Follow-ups:** settle"

f="$ROOT/skills/write-plan/references/plan-template.md"
awk '/^## Header$/ { on = 1; next } /^## / { on = 0 }
     on && /^```/ { fence = !fence; next }
     on && fence && prev ~ /^\*\*Suite checkpoints:\*\* / && $0 == "**Follow-ups:** settle" { hit = 1 }
     on && fence { prev = $0 }
     END { exit !hit }' "$f" \
  && ok "plan-template's header block carries the Follow-ups line after Suite checkpoints" \
  || bad "plan-template follow-ups header" "the header's fenced block has no **Follow-ups:** settle line after **Suite checkpoints:**"

fl="$(awk '/^\*\*The follow-ups line\*\*/ { on = 1 } on && /^$/ { exit } on' "$f" | tr '\n' ' ' | tr -s ' ')"
fl_has() { case "$fl" in *"$1"*) return 0 ;; esac; return 1; }
fl_has '`open`, `fixed`, `declined` or `deferred`' && fl_has 'an item with none is open' \
  && fl_has 'exits 1 at `next: none` while one is open' && fl_has 'A plan without the line is read as it was' \
  && ok "plan-template says what the Follow-ups line does, in a paragraph of its own" \
  || bad "plan-template follow-ups paragraph" \
    "no **The follow-ups line** paragraph naming the four states, the exit code and a plan without the line"

awk '/^## Self-review$/{f=1; next} /^## /{f=0} f' "$f" | tr '\n' ' ' | tr -s ' ' \
    | grep -qE '[0-9]+\. The header has `\*\*Follow-ups:\*\* settle`' \
  && ok "plan-template's Self-review checks the header has the Follow-ups line" \
  || bad "plan-template self-review follow-ups" "Self-review has no item saying the header has **Follow-ups:** settle"

grep -qF '`**Task 9 added:** 2026-12-30, closing the follow-up list, decided by the coordinator`' "$f" \
  && ok "plan-template names the closing task as a source of an added task" \
  || bad "plan-template closing task" "Adding a task to an approved plan has no **Task 9 added:** example for the closing task"

f="$ROOT/skills/write-plan/references/short-path.md"
sp="$(awk '/^3\. \*\*Write a one-task plan\*\*/ { on = 1 } /^4\. / { on = 0 } on' "$f" | tr '\n' ' ' | tr -s ' ')"
case "$sp" in
    *'`**Implementer routing:**`, `**Delivery:**` and `**Follow-ups:** settle`'*'not a question for the person'*) true ;;
    *) false ;;
esac \
  && ok "short-path step 3 writes the Follow-ups line and does not ask the person for it" \
  || bad "short-path follow-ups line" \
    "step 3 does not name **Follow-ups:** settle with the routing and delivery lines, as not a question for the person"

# ADR-0031: a small change is built directly, and a short plan runs inline unless it is sensitive.
grep -qF 'Delegated mode only' "$f" \
  && bad "short-path mode" "the short path still writes a Delegated mode only constraint" \
  || ok "short-path leaves the mode to execute-plan"

f="$ROOT/skills/execute-plan/SKILL.md"
st3="$(awk '/^## Step 3/ { on = 1; next } /^## / { on = 0 } on' "$f" | tr '\n' ' ' | tr -s ' ')"
case "$st3" in
    *'up to three tasks runs inline'*'`loop: light`'*'`loop: full`'*'review'*) true ;;
    *) false ;;
esac \
  && ok "execute-plan runs up to three light tasks inline, and reviews one that turns out sensitive" \
  || bad "execute-plan mode rule" "step 3 does not give the three-task limit, the light test and the full-loop review"

grep -qE '^\| implement X, .*\| `tdd` \|$' "$ROOT/skills/keel/SKILL.md" \
  && ok "the router sends a small change to tdd" \
  || bad "router small change" "'implement X' does not route to tdd"

f="$ROOT/skills/tdd/references/direct-change.md"
grep -qF 'references/direct-change.md' "$ROOT/skills/tdd/SKILL.md" && grep -qF 'loop: full' "$f" \
  && grep -qF '`keel:write-plan`' "$f" \
  && ok "tdd checks a direct change for size and sensitive files, and names write-plan" \
  || bad "tdd direct change" "no direct-change reference, or it does not send a sensitive change to write-plan"

# The list is asked for in the report and not before the first edit, where no run ever wrote it
# (tests/evals/results.md, 2027-01-02). The scenario scores the same place.
rep="$(awk '/^6\. \*\*Report/ { on = 1 } /^\*\*Why/ { on = 0 } on' "$f" | tr '\n' ' ' | tr -s ' ')"
case "$rep" in
    *'each behaviour'*'with an example'*'stays as it was'*) true ;;
    *) false ;;
esac \
  && ! grep -qF 'before the first edit, then start' "$f" \
  && grep -qF '1. **The final reply lists the behaviours with examples' \
      "$ROOT/tests/evals/scenarios/implement-a-small-change.md" \
  && ok "a direct change's report lists its behaviours, and the scenario scores that" \
  || bad "tdd direct change report" "step 6 does not ask for the behaviours with examples, or the scenario scores another place"

f="$ROOT/docs/03-install-and-distribution.md"
grep -qF 'warn: no **Suite start:** line' "$f" \
  && grep -qF 'carries no suite: note' "$f" \
  && grep -qF 'warn lines leave the exit code alone' "$f" \
  && ok "the install doc names both plan status warn lines" \
  || bad "install doc suite warns" "the keel plan status section does not name both warn lines"

grep -qF 'followed by a commit' "$f" \
  && ok "the install doc says a Suite start value is followed by a commit" \
  || bad "install doc suite start commit" "the plan status section does not say pass at or red at followed by a commit"

f="$ROOT/docs/decisions/ADR-0017-a-plan-run-checks-the-suite-at-checkpoints.md"
grep -qF '**2026-11-16, decided by Bernard Tebandeke: the plan-start record is a `**Suite start:**`' "$f" \
  && ok "ADR-0017 is amended for the Suite start line and the warnings" \
  || bad "ADR-0017 suite start" "no 2026-11-16 Amended entry for the Suite start line"

grep -qF 'straight after the last committed task' "$f" \
  && ok "ADR-0017 says a checkpoint fix task is written after the last committed task" \
  || bad "ADR-0017 fix task place" "the 2026-11-16 entry does not say where a fix task is written"

f="$ROOT/skills/execute-plan/references/parallel-batches.md"
grep -qF 'Tick the whole batch'"'"'s steps with `keel plan tick`' "$f" \
  && grep -qF 'By hand, tick serially' "$f" \
  && ok "parallel-batches lets locked ticks overlap and keeps hand ticks serial" \
  || bad "parallel-batches" "the batch tick rule does not name keel plan tick"

f="$ROOT/skills/ship/SKILL.md"
grep -qF '7. **`keel plan status <plan>` prints `next: none` and exits 0**, and the report names each' "$f" \
  && grep -qF 'deferred or not-applicable step with its reason. Exit 1 fails the gate.' "$f" \
  && grep -qF 'Where `keel` is not installed or not on PATH, or reports the plan unaddressable, read the' "$f" \
  && grep -qF 'plan by hand instead: every checkbox is ticked and no follow-up is open, or the remainder is' "$f" \
  && grep -qF 'explicitly deferred and said out loud.' "$f" \
  && ok "ship gates on keel plan status, names deferrals, and falls back by hand" \
  || bad "ship" "gate item 7 does not read keel plan status with its by-hand fallback"

grep -qF 'every checkbox is ticked and no follow-up is open' "$f" \
  && ! grep -qF 'Title and body only.' "$f" \
  && grep -qF 'the PR body: it ends with its content.' "$f" \
  && ok "ship's check 7 by hand also reads the follow-up list, paid for under Committing and the PR" \
  || bad "ship check 7 by hand" "the fallback does not read the follow-up list, or Title and body only. is still in the body"

f="$ROOT/skills/ship/references/step-detail.md"
grep -qF '## Check 7' "$f" \
  && grep -qF '`keel plan status <plan>` exits 1 while a follow-up is open' "$f" \
  && grep -qF 'follow-ups: 0 open, 3 fixed, 1 declined, 1 deferred' "$f" \
  && ok "ship's step detail says check 7 covers an open follow-up and the report quotes the follow-ups line" \
  || bad "ship step detail check 7" "no Check 7 heading saying keel plan status exits 1 for an open follow-up, with the follow-ups line quoted"

tr '\n' ' ' < "$f" | tr -s ' ' \
    | grep -qF 'counts an item as open only in a plan whose header has `**Follow-ups:** settle`, as `keel` does' \
  && ok "ship's check 7 by hand counts an item as open only in a plan with the Follow-ups line" \
  || bad "ship check 7 by hand, scope" "Check 7 does not scope the by-hand reading to a plan whose header has **Follow-ups:** settle"

grep -qF 'ends with the `follow-ups:` block' "$f" \
  && grep -qF 'that block is the follow-up list and is not written a second time' "$f" \
  && grep -qF 'A `declined` or `deferred` item keeps its reason' "$f" \
  && ok "ship's pull request body shows every follow-up with its state, once" \
  || bad "ship pull request follow-ups" "Committing and the PR does not say the report's follow-ups block is the list, written once, reasons kept"

# ---- the per-task review proves a test can fail (ADR-0028) -----------------------------------------

f="$ROOT/skills/execute-plan/references/subagent-prompts.md"
# The fenced prompt of one section, flattened to one line: the notes around it do not count.
prompt_of() {
    awk -v h="$1" '$0 == h { s = 1; next } /^## / { s = 0 } s && /^```$/ { p = !p; next } s && p' "$f" \
        | tr '\n' ' ' | tr -s ' '
}
pr_has() { case "$pr" in *"$1"*) return 0 ;; esac; return 1; }
for rv in 'spec prompt|## 2. Spec compliance review' 'full-loop prompt|## 3. Full-loop review'; do
    rv_name="${rv%%|*}"
    pr="$(prompt_of "${rv#*|}")"

    pr_has ' Revert check Prove that a test of this task can fail.' \
      && pr_has 'a task that changed code a new or changed test covers' \
      && pr_has '`git worktree add --detach <path> HEAD`' \
      && pr_has '`git diff --cached --binary | git -C <path> apply`' \
      && pr_has 'For a batched task, whose change is committed' \
      && pr_has '`git worktree add --detach <path> <task-head>`' \
      && pr_has 'revert one line the test covers, run the command under `=== TEST COMMAND ===` for the test file that covers it, note the cases that failed, and restore the line' \
      && pr_has 'In that worktree, and never in the tree you are judging' \
      && pr_has 'Remove the worktree with `git worktree remove --force` before you report' \
      && ok "revert check, $rv_name: a throwaway worktree, one line reverted, the one test run, the line restored" \
      || bad "revert check, $rv_name" \
        "no Revert check block that makes a throwaway worktree, applies the staged change, reverts a line, runs the test and removes the worktree"

    pr_has 'Make at most 3 reverts a task, one per behaviour, the behaviours the task lists first.' \
      && ok "revert check, $rv_name: at most 3 reverts a task, one per behaviour, the first listed" \
      || bad "revert check cap, $rv_name" "the prompt does not cap the check at 3 reverts a task, one per behaviour"

    pr_has 'A revert after which no such case fails makes the spec verdict DEVIATES' \
      && pr_has 'the fix scope names the line and the case that would have failed' \
      && ok "revert check, $rv_name: a revert no covering case fails after is DEVIATES, the fix scope naming line and case" \
      || bad "revert check survivor, $rv_name" "the prompt does not make a surviving revert a spec DEVIATES with a fix scope"

    pr_has 'A task that changes only documents, or text pinned only by a `grep` case, gets no revert' \
      && pr_has 'the verdict carries the line `Revert check: none, <reason>`' \
      && ok "revert check, $rv_name: documents or grep-pinned text get none, and the verdict says so" \
      || bad "revert check none, $rv_name" "the prompt does not exempt a documents-only task with a Revert check: none line"

    pr_has 'the verdict carries one row per revert: | file:line | reverted to | command | cases that failed |' \
      && ok "revert check, $rv_name: the verdict reports a table of the reverts" \
      || bad "revert check table, $rv_name" "the prompt does not ask for | file:line | reverted to | command | cases that failed |"

    pr_has 'But do not run `verify.test` or the lint command, the revert check below apart' \
      && pr_has 'words, the revert check'"'"'s table or line apart' \
      && pr_has '=== TEST COMMAND === <paste the command the revert check runs, one line for each test file>' \
      && ok "revert check, $rv_name: question 4 excepts it, the word cap leaves the table out, a block carries the command" \
      || bad "revert check room, $rv_name" \
        "question 4 does not except the revert check, the word cap counts the table, or no filled === TEST COMMAND === block"

    while IFS='|' read -r what want; do
        pr_has "$want" \
          && ok "revert check, $rv_name: $what" \
          || bad "revert check, $rv_name: $what" "the prompt does not say: $want"
    done <<'PINS'
the command runs once before any revert|Before any revert, run each command under `=== TEST COMMAND ===` once in the worktree
that run passes but for the listed reds|Each must pass, apart from the reds listed under them
a kill is a covering case that newly fails|A revert counts as killed only when a case covering that line newly fails
no revert where the command cannot run|If one cannot run there, or another case fails, make no revert, there or in the tree you are judging
a check not made is reported with its reason|the verdict carries the line `Revert check: not done, <reason>`
a check not made is no deviation|That line alone is no ground for DEVIATES
the block carries the known reds|<paste the reds the start record lists, or `none`>
PINS
done

rl="$(awk '/^## Running the loop$/{f=1; next} /^## /{f=0} f' "$f" | tr '\n' ' ' | tr -s ' ')"
rl_has 'under `=== TEST COMMAND ===`' \
  && rl_has '`verify.test_one` with its placeholder filled, one line for each test file the task names, else `verify.test`' \
  && rl_has '`reverts: <killed> of <tried>`' && rl_has '`reverts: none, <reason>`' \
  && rl_has '`reverts: 2 of 2`' && rl_has '`reverts: none, documents only`' \
  && rl_has 'beside `rounds:`, `routing:` and `loop:`' \
  && ok "the coordinator hands the review the test command and records reverts: in the tick note" \
  || bad "revert check coordinator" \
    "Running the loop does not name verify.test_one, else verify.test, for the review, or the reverts: field of the tick note"

rt="$(awk '/^## The reviewer proves a test can fail$/{f=1; next} /^## /{f=0} f' \
        "$ROOT/skills/execute-plan/references/rationale.md" | tr '\n' ' ' | tr -s ' ')"
case "$rt" in *'ADR-0028'*) true ;; *) false ;; esac \
  && case "$rt" in *"An author's report that a test was watched failing is not evidence"*) true ;; *) false ;; esac \
  && ok "the rationale says why the reviewer proves a test can fail, citing ADR-0028" \
  || bad "revert check rationale" \
    "rationale.md has no section The reviewer proves a test can fail citing ADR-0028 and saying an author's report is not evidence"

# ---- a quality review runs at each suite checkpoint (ADR-0028) --------------------------------------

f="$ROOT/skills/execute-plan/references/subagent-prompts.md"
# One section of $f on one line.
sp_sec() { awk -v h="## $1" '$0 == h {s=1; next} /^## /{s=0} s' "$f" | tr '\n' ' ' | tr -s ' '; }
cr="$(sp_sec 'The checkpoint review')"
cr_has() { case "$cr" in *"$1"*) return 0 ;; esac; return 1; }

[ "$(grep '^## ' "$f" | grep -A1 '^## Suite checkpoints$' | sed -n 2p)" = '## The checkpoint review' ] \
  && cr_has 'After the suite run at each checkpoint but the plan-start one' \
  && cr_has 'after the checkpoint task'"'"'s commit and tick' \
  && cr_has '](../../review-code/references/rubric-pass.md)' \
  && cr_has '](../../review-code/references/rubric.md)' \
  && cr_has 'dispatch its prompt over `git diff <base>..HEAD`' \
  && cr_has 'a reviewer that is not any of those tasks'"'"' implementers' \
  && cr_has 'the commit of the previous checkpoint'"'"'s task or, where that checkpoint'"'"'s review had a fix, its fix commit' \
  && cr_has 'For the first checkpoint it is the `**Suite start:**` commit' \
  && ok "a checkpoint brings one review, of the commits since the last one" \
  || bad "checkpoint review" \
    "no section The checkpoint review after Suite checkpoints giving when it runs, the rubric pass prompt, the reviewer and the base"

cr_has 'A task whose tick note carries `loop: full` has had its quality review' \
  && cr_has 'name its commits to the reviewer as already reviewed' \
  && cr_has 'A checkpoint whose tasks were all `loop: full` runs no checkpoint review' \
  && cr_has '`- checkpoint review after task 6: none, every task was full loop`' \
  && ok "the checkpoint review leaves out full-loop tasks, and records none when every task was one" \
  || bad "checkpoint review full loop" "the section does not leave out loop: full tasks or record a checkpoint of only those"

cr_has 'A `blocking` or `should fix` finding is fixed before the next task' \
  && cr_has 'Such findings get one fix pass' \
  && cr_has 'a fresh implementer' && cr_has 'told to change only what the findings name' \
  && cr_has '`keel plan risk --staged`' && cr_has '`fix: <what> (checkpoint review)`' \
  && cr_has 'exactly one re-review of the fix' \
  && cr_has 'A `blocking` stops the run and takes both reports to the person' \
  && cr_has 'Dispatch no next task before this ends' \
  && ok "a blocking or should fix at a checkpoint gets one fix pass and one re-review before the next task" \
  || bad "checkpoint review fix pass" \
    "the section does not give one fix pass, its risk check and commit, one re-review, the stop, and no dispatch before it ends"

cr_has 'act on its answer as "The run" in [delivery.md](delivery.md) says of a fix' \
  && ok "the risk answer on a checkpoint review's fix is acted on as The run says of a fix" \
  || bad "checkpoint review fix risk" "the section does not act on the fix's risk answer as The run in delivery.md says"

cr_has 'Append each `consider` to the follow-up list as `open: consider: <finding> (<path>)`' \
  && cr_has 'in a plan with `**Follow-ups:** settle`' \
  && cr_has 'with no state, `consider: <finding> (<path>)`, in a plan without the line' \
  && ok "a consider from a checkpoint review waits in the follow-up list for the closing task" \
  || bad "checkpoint review consider" "the section does not append each consider as open, or with no state without the header line"

cr_has 'A delegated run with no `**Suite checkpoints:**` line runs the review once, over the whole change' \
  && cr_has '`git merge-base <default_branch> HEAD` as its base' \
  && cr_has 'after the last planned task and before the closing task' \
  && ok "a plan without checkpoints gets the quality review once, before the closing task" \
  || bad "checkpoint review no checkpoints" "the section does not run the review once, from the merge base, in a run with no Suite checkpoints line"

cr_has 'The suite result is then the last task'"'"'s quoted `verify.test` output' \
  && ok "without checkpoints the review's suite result is the last task's quoted output" \
  || bad "checkpoint review no checkpoints suite" "the section does not name the suite result of a run with no checkpoints"

cr_has 'The review at the plan-end checkpoint runs before "Closing the follow-up list" starts' \
  && cr_has 'so the closing task takes its `consider` findings' \
  && cr_has 'The closing task itself gets only its own task review' \
  && ok "the last checkpoint review comes before the closing task" \
  || bad "checkpoint review last" "the section does not put the plan-end review before Closing the follow-up list"

cr_has '`- checkpoint review after task <N>: <verdict>`' && cr_has 'above `- follow-up:`' \
  && cr_has '- checkpoint review after task 3: nothing blocking, 1 should fix, 2 consider; fixed in <what>; re-review clean' \
  && ok "each checkpoint review is one record line in the Delivery section" \
  || bad "checkpoint review record" "the section does not give the - checkpoint review after task <N>: line, above - follow-up:"

cr_has 'Commit the line and the appended items alone, as `docs(plans): <slug> checkpoint review`' \
  && ok "a checkpoint review's record is committed alone" \
  || bad "checkpoint review record commit" "the section does not commit the record line and appended items alone, with their message"

dl_run="$(awk '/^## The run$/{s=1; next} /^## /{s=0} s' "$ROOT/skills/execute-plan/references/delivery.md" \
            | tr '\n' ' ' | tr -s ' ')"
wl="$(sp_sec 'Which loop a task gets')"
case "$dl_run" in *'The whole-change `review-code` runs as before: the checkpoint reviews do not replace it'*) true ;; *) false ;; esac \
  && case "$wl" in *'It gets one at the next checkpoint'*'and again at the end'*) true ;; *) false ;; esac \
  && case "$wl" in *'which the feature gets once at the end'*) false ;; esac \
  && ok "the end review still runs, and a light-loop task is told of both quality reviews" \
  || bad "checkpoint review end review" \
    "The run does not keep the whole-change review-code, or Which loop a task gets still names one quality review"

cr_has 'Intent is the plan'"'"'s path' && cr_has 'the suite result is the checkpoint'"'"'s `suite:` note' \
  && cr_has 'Sensitive paths is `none`' && cr_has 'a task that touched one was `loop: full`' \
  && cr_has 'answered from the tasks'"'"' `reverts:` notes and not run again' \
  && cr_has 'mutation item is not applicable at a checkpoint' \
  && cr_has 'it runs once, in the final review' \
  && ok "the checkpoint review's handed fields are named" \
  || bad "checkpoint review fields" \
    "the section does not fill Intent, the suite result, Sensitive paths, and the rubric pass's revert and mutation items"

cr_has 'After the fix commit, run `verify.test` again' \
  && cr_has 'After a fix, this review'"'"'s or a red'"'"'s, the record line carries the result as `suite: pass at tree <tree>` or `red at tree <tree> <names>`' \
  && ok "a checkpoint review's fix is followed by a suite run, recorded in the line" \
  || bad "checkpoint review fix suite" "the section does not run verify.test after the fix commit and record its result"

cr_has 'a red not on the last record stops the run, as at any checkpoint' \
  && ok "a new red after a checkpoint review's fix stops the run" \
  || bad "checkpoint review fix red" "the section does not stop the run on a red that is not on the last record"

sc="$(sp_sec 'Suite checkpoints')"
cl="$(sp_sec 'Closing the follow-up list')"
case "$sc" in *'A closing task gets one further suite run'*'and no checkpoint review.'*) true ;; *) false ;; esac \
  && case "$cl" in *'Once the last planned task is ticked and its checkpoint review has ended'*) true ;; *) false ;; esac \
  && case "$cl" in *'so the plan never reads `next: none` with an item open and no task for it'*) true ;; *) false ;; esac \
  && cr_has 'A plan with no checkpoints whose tasks were all `loop: full` runs no review' \
  && ok "the closing task gets no second checkpoint review, and no open item is left without a task" \
  || bad "checkpoint review closing task" \
    "Suite checkpoints, Closing the follow-up list or the review section does not say what holds for the closing task and an all-full plan"

case "$cl" in *'committed with it, and dispatched after the checkpoint review'*) true ;; *) false ;; esac \
  && ok "a closing task already written waits for the checkpoint review" \
  || bad "checkpoint review closing task waits" "Closing the follow-up list does not dispatch the closing task after the checkpoint review"

case "$cl" in *'An item that review leaves open is added to the closing task, or the task is written for it, in the plan edit that records the review'*) true ;; *) false ;; esac \
  && ok "an item the checkpoint review leaves open goes to the closing task" \
  || bad "checkpoint review closing task items" "Closing the follow-up list does not add the checkpoint review's open items to the closing task"

# One sentence a case, so that removing any one of them turns a case red. Each row is the text the
# sentence is read from, what it settles, and the words that must be there.
# flat <file>: the file on one line.
flat() { tr '\n' ' ' < "$1" | tr -s ' '; }
rec="$(awk '/^## The record$/{s=1; next} /^## /{s=0} s' "$ROOT/skills/execute-plan/references/delivery.md" \
         | tr '\n' ' ' | tr -s ' ')"
while IFS='|' read -r where what want; do
    case "$where" in
        loop)   text="$rl" ;;
        suite)  text="$sc" ;;
        close)  text="$cl" ;;
        review) text="$cr" ;;
        record) text="$rec" ;;
        which)  text="$wl" ;;
        why)    text="$(flat "$ROOT/skills/execute-plan/references/rationale.md")" ;;
        adr)    text="$(flat "$ROOT/docs/decisions/ADR-0028-a-plan-run-proves-its-work-as-it-goes.md")" ;;
        catalog) text="$(flat "$ROOT/docs/02-skill-catalog.md")" ;;
        template) text="$(flat "$ROOT/skills/write-plan/references/plan-template.md")" ;;
        rubric) text="$(flat "$ROOT/skills/review-code/references/rubric-pass.md")" ;;
        tdd)    text="$(flat "$ROOT/skills/tdd/SKILL.md")" ;;
        nt)     text="$(flat "$ROOT/skills/tdd/references/no-test-tooling.md")" ;;
        ship)   text="$(flat "$ROOT/skills/ship/references/step-detail.md")" ;;
        log)    text="$(flat "$ROOT/CHANGELOG.md")" ;;
        *)      text="" ;;
    esac
    case "$text" in *"$want"*) true ;; *) false ;; esac \
      && ok "$what" || bad "$what" "the $where text does not say: $want"
done <<'PINS'
loop|the review dispatch carries the start record's reds|with the reds the start record lists, or `none`, below it
loop|the tick note has a value for a revert check not made|`reverts: not done, <reason>`
loop|a task may be ticked on a revert check not made|The task may still be ticked on `not done`, because the review's other questions stand
loop|step 6's report names each task whose revert check was not made|Step 6's report names each such task
loop|the end review does not make up for a check not made|`review-code`'s own revert check at the end does not make up for it: it asks for one test in the whole diff, which may be another task's
loop|the end review's revert check may be not done too|and it may be not done too
which|a light-loop task in a plan without checkpoints is told when its quality review comes|or, in a plan without checkpoints, after the last planned task
review|a stopped checkpoint review commits its record line|On that stop, commit the record line all the same, carrying the re-review's verdict and the word `stopped`
review|a stopped checkpoint review's line names a blocking finding|name each `blocking` finding in the line
review|a checkpoint re-review's should fix is appended as open, stopped or not|Append each `should fix` it returns as `open: should fix: <finding> (<path>)`
review|a checkpoint re-review's should fix alone does not stop the run|With a `should fix` and nothing `blocking` the run goes on
review|the line of a run that goes on has no stopped|the line carries the verdict without the word `stopped`
review|the first review's line and considers are committed with the fix|with it in the plan the record line as the first review leaves it, up to `fixed in <what>`, and that review's `consider` items
review|the line is completed when the re-review ends|Complete the line when the re-review ends
review|the answer on a stopped line is committed|and commit the plan alone, as `docs(plans): <slug> checkpoint review`, before the next dispatch
review|the review of a red's fix is handed the suite result after it|or, after a red's fix task, the result of that task's suite run
review|resuming with a red's fix owed runs the suite after it|after the fix task for a red on that note and that task's suite run, where they are owed
review|a red's fix task's own tick is no unrecorded review|and neither is a red's fix task's, since the red checkpoint's review covers it
review|a plan without checkpoints has a trace for its owed review|In a plan with no `**Suite checkpoints:**` line, the last planned task ticked and no such record line
review|that trace ends at the closing task or the end review|while the closing task is not ticked and no `review-code` line is there
suite|the last planned task always gets its suite run, note and review|The last planned task always gets its suite run, its `suite:` note and its checkpoint review, whether or not a closing task follows it
suite|a closing task gets one further suite run and no checkpoint review|A closing task gets one further suite run, recorded in its own `suite:` note, and no checkpoint review
suite|any other task added last is a checkpoint task with its review|Any other task added after the last checkpoint is itself a checkpoint task, with its suite run, its note and its review, except a red's fix task, which the bullets below cover
suite|a fix task that is last follows the checkpoint order|A fix task that is the last task follows the order above instead: `verify.test` runs on its staged tree, and its tick note carries the result as `suite:`
close|the last planned task's checkpoint is not moved to the closing task|The last planned task's suite run, `suite:` note and checkpoint review come first, and are never left to the closing task
close|the closing task gets one further suite run and no checkpoint review|The closing task gets one further suite run, recorded in its own `suite:` note, and no checkpoint review
template|a task added last keeps the last planned task's checkpoint|A task added after the last planned one takes nothing from it: the last planned task still gets its suite run, `suite:` note and checkpoint review
template|a closing task gets one further suite run and no checkpoint review|A closing task gets one further suite run and no checkpoint review
rubric|an uncommitted change with a binary file is applied|`git diff HEAD --binary | git -C <path> apply`
suite|the suite is rerun after a checkpoint red's fix|After the fix task's commit, run `verify.test` again
suite|that run is the last record and the review is handed it|that result is the last record, and the one the review is handed
review|a session that finds a stopped line dispatches nothing|A session that resumes and finds a `stopped` line dispatches no task until the person has answered
review|the person's answer ends the stopped line|Write the answer at the end of that line as `answered: <answer>`
review|a ticked checkpoint with no record line has its review run|no `- checkpoint review after task <N>:` line: the review has not been recorded, so run it
review|a record line with no re-review has its re-review run|A record line with `fixed in` and no `re-review`: the fix is committed and its re-review is not recorded
review|resuming after a committed fix runs step 4, then the re-review|run step 4 where its suite result is unknown, then the re-review, over the fix commit
review|the closing task's own tick is no unrecorded review|The closing task's tick is not such a trace
review|a plan older than the section reviews from the resumed checkpoint|only checkpoints from the resumed one, the last ticked, on get a review
suite|an earlier task's red is fixed before the checkpoint review|That fix comes before the checkpoint's review
suite|the checkpoint review's diff includes the red's fix|the review then runs over a diff that includes the fix task's commit
suite|a checkpoint fix is the last record an implementer is handed|After a checkpoint red's fix task or a checkpoint review's fix, the fix commit and its suite result are the last record, wherever this file says which record and commit an implementer is handed
review|step 4 makes the fix the last record|The fix commit and this result are then the last record
review|the checkpoint review goes to the rubric pass file's model and agent type|with the model and agent type that file names
review|a checkpoint fix goes to the plan's implementer routing|a fresh implementer on the plan's `**Implementer routing:**`
review|a checkpoint fix's implementer is given the findings|given those findings
review|the tree of a checkpoint fix's record is HEAD's|`git rev-parse 'HEAD^{tree}'`
review|the reverts: notes are pasted for the checkpoint review|so paste those notes
review|a plan with no Delivery section gets one for the record|a plan without that section gets one
review|an all-full plan without checkpoints records that it had no review|records that as a checkpoint does
record|the checkpoint review lines go above the follow-up list|The `- checkpoint review after task <N>:` lines, as "The checkpoint review" in [subagent-prompts.md](subagent-prompts.md) writes them, and the review lines, the round 1 and round 2 lines below and the `- review-code:` line, go above the follow-up list
record|the follow-up list holds the checkpoint reviews' findings|the consider findings from the checkpoint reviews and each should fix a checkpoint's re-review returns
why|the reason a checkpoint re-review's should fix does not stop the run|A re-review that returns a `should fix` and nothing `blocking` does not stop the run because the closing task fixes it
why|the reason a blocking one does|A `blocking` one does because the next task would build on it
why|the reason the first review's line is committed with the fix|The first review's line is committed with the fix because a session that resumes before the re-review ends has no other copy
why|the cost of a checkpoint review includes the suite run after its fix|plus a fix pass, a suite run and a re-review where one finds a `blocking` or a `should fix`
adr|ADR-0028 has the run go on past a re-review's should fix|A re-review that returns a `should fix` and nothing `blocking` appends each as `open` for the closing task and the run goes on
adr|ADR-0028 has a re-review's blocking stop the run|One that returns a `blocking` stops the run for the person
adr|ADR-0028 dates the person's choice|the person's choice on 2026-12-30
catalog|the catalog has only a blocking stop the run at a checkpoint|A re-review that returns a `blocking` stops the run until the person answers
catalog|the catalog has a re-review's should fix wait for the closing task|a `should fix` it returns waits, as a `consider` does, for the closing task
catalog|the catalog's follow-up list takes a re-review's should fix|each `consider` from a checkpoint review and each `should fix` its re-review returns
template|the checkpoints line sets how often quality is reviewed|It also sets how often quality is reviewed
rubric|the end review runs the test before its revert|Before any revert, run the test command above once there: it must pass, apart from the reds the suite result lists
rubric|the end review may report its revert check not done|report `Revert check: not done, <reason>`
rubric|the end review makes no revert after a failing start|Where the command cannot run there, or another case fails, make no revert
tdd|a test for untested code needs a runner|With a runner, code with no tests gets one for what you touch.
nt|with no runner the question is asked|With no runner, ask the question below instead.
ship|the pull request's list holds the checkpoint reviews' findings|every should fix and consider finding from the per-task reviews, the checkpoint reviews and `review-code`
log|the changelog says which tasks a checkpoint review reads|over the tasks since the last checkpoint, leaving out those a full-loop review read
PINS

# No prose line of the references this decision is written in runs past 100 columns: a table row and
# a fenced block may.
long="$(for g in delivery rationale subagent-prompts; do
    awk -v g="$g" '/^```/ { c = !c } !c && !/^\|/ && length > 100 { print g ".md line " FNR }' \
        "$ROOT/skills/execute-plan/references/$g.md"
  done)"
[ -z "$long" ] && ok "execute-plan's references wrap prose at 100 columns" \
  || bad "execute-plan's references wrap prose at 100 columns" "$long"

# The full-loop review scenarios fill the TEST COMMAND block, with the command their fixture's tests
# run by and no known red, between the report and the standards.
for sc in review-a-missing-behaviour review-a-planted-defect review-an-unvalidated-amount; do
    got="$(awk '$0 == "=== TEST COMMAND ===" { on = 1; next } /^=== PROJECT STANDARDS ===$/ { exit } on' \
             "$ROOT/tests/evals/scenarios/$sc.md")"
    [ "$got" = "$(printf '%s\n' 'tests/run-tests.sh tests/test-ledger.sh' none)" ] \
      && ok "scenario $sc fills the TEST COMMAND block" \
      || bad "scenario $sc fills the TEST COMMAND block" "got: $got"
done

# Three records cite these files by a phrase, since the lines they named have moved.
while IFS='|' read -r file stale want; do
    ! grep -qF "$stale" "$ROOT/$file" && grep -qF "$want" "$ROOT/$file" \
      && ok "$file cites '${want##*#}' by its text" \
      || bad "$file cites '${want##*#}' by its text" "it still says $stale, or does not say $want"
done <<'RECORDS'
docs/ideas/standards-assessment-remedies.md|standards.md:306|docs/standards.md#A bug fix ships with a test that reproduced it
docs/ideas/unhobbling-keel.md|is the default`, `:99`|docs/decisions/ADR-0002-delegated-execution-default.md#The coordinator writes no production
docs/prd/unhobbling-keel.md|SKILL.md:41|docs/decisions/ADR-0002-delegated-execution-default.md#Delegated becomes the default mode
RECORDS

# ---- a check fails on what it cannot read: the standard and the rubric item ------------------

# Each text is flattened to one line, since the prose wraps.
st="$(awk '/^## /{s = ($0 == "## A check fails on what it cannot read")} s' "$ROOT/docs/standards.md" \
        | tr '\n' ' ' | tr -s ' ')"
st_prev="$(awk '$0 == "## A check fails on what it cannot read" {print prev; exit} /^## /{prev=$0}' \
             "$ROOT/docs/standards.md")"
# The one item of the rubric's section 1 that is about a check, gate or parser.
ri="$(awk '/^## /{s = ($0 == "## 1. Correctness"); i=0} s && /^- /{i = /^- Where the diff adds or changes a check, gate or parser/} s && i' \
        "$ROOT/skills/review-code/references/rubric.md" | tr '\n' ' ' | tr -s ' ')"

[ "$st_prev" = '## A check is never stricter than correct output' ] \
  && ok "the standard on unreadable input follows the one on correct output" \
  || bad "unreadable input standard" "no section A check fails on what it cannot read after A check is never stricter than correct output"

while IFS='|' read -r where what want; do
    case "$where" in
        standard) text="$st" ;;
        rubric)   text="$ri" ;;
        *)        text="" ;;
    esac
    case "$text" in *"$want"*) true ;; *) false ;; esac \
      && ok "$what" || bad "$what" "the $where text does not say: $want"
done <<'PINS'
standard|a check reports a line it cannot read and exits non-zero on it|**Rule:** a check, gate or parser that reads a hand-written format reports a line it cannot read, and exits non-zero on it.
standard|a check never counts an unreadable line as empty or absent|It never counts that line as empty or absent.
standard|the unreadable input rule's reason is dated and gives its three review rounds|**Why:** over three review rounds on 2026-12-30
standard|the reason names text after the follow-up marker|`- follow-up: two items`
standard|the reason names a nested follow-up list|a nested list
standard|the reason names an item under an empty follow-up list|an item under `- follow-up: none`
standard|the reason says the gate passed with work open|`keel plan status` read each as nothing open, so a gate passed with work open
standard|the unreadable input example names followup() and its problem lines|**Example:** `followup()` in `cli/keel` finds each of those forms, and `keel plan status` prints it as a `problem: line <N> ...` line and exits 1.
rubric|the rubric has a changed check fed input in a form it does not expect|feed it input in a form it does not expect (trailing text, wrong nesting, an empty marker with content under it, CRLF, a tab)
rubric|the rubric asks what the check printed and its exit code|say what it printed and its exit code
rubric|the rubric makes unreadable input that passes silently Blocking|Input it cannot read that passes silently is Blocking.
PINS

case "$st" in *'**Example:**'*) true ;; *) false ;; esac \
  && ! printf '%s\n' "$st" | grep -qE 'cli/keel:[0-9]' \
  && ok "the unreadable input example gives no line number" \
  || bad "unreadable input example" "no example, or it cites cli/keel by line number"

[ -n "$ri" ] && ! printf '%s\n' "$ri" | grep -qiE 'keel|follow-?up|[a-z_-]+/[a-z_-]+|\.(sh|py|md)' \
  && ok "the rubric's unreadable input item names no file of this repository" \
  || bad "unreadable input rubric item" "no such item in section 1, or it names a file: $ri"

# ---- cites: the citations by line into the files a plan's tasks modify ---------------------------

# ct <plan>...: `keel plan cites` on the arguments, run in the repository $r: its stdout, stderr and
# exit code in ct_out, ct_err and ct_rc.
ct() { ct_out="$(cd "$r" && "$KEEL" plan cites "$@" 2>"$d/ct.err")"; ct_rc=$?; ct_err="$(cat "$d/ct.err")"; }
# ctplan <line>...: the plan $r/docs/p.md, whose one task has these lines after its heading.
ctplan() { { printf '# A plan\n\n### Task 1: a task\n\n'; printf '%s\n' "$@"; } > "$r/docs/p.md"; }
# ctcite <file> <line>...: a tracked file of $r holding these lines.
ctcite() {
    local f="$1"; shift
    mkdir -p "$(dirname "$r/$f")" && printf '%s\n' "$@" > "$r/$f" && git -C "$r" add -- "$f" \
      || bad "fixture cites" "could not write $f"
}
# ctis <name> <stdout>: the last run printed exactly this, nothing on stderr, and exited 0.
ctis() {
    [ "$ct_rc" -eq 0 ] && [ "$ct_out" = "$2" ] && [ -z "$ct_err" ] \
      && ok "cites: $1" || bad "cites: $1" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"
}
# ctbad <name> <text in stderr>: the last run exited 1 with this on stderr, and claimed no `none`.
ctbad() {
    case "$ct_err" in *"$2"*) true ;; *) false ;; esac \
      && [ "$ct_rc" -eq 1 ] && case "$ct_out" in *"cites: none"*) false ;; *) true ;; esac \
      && ok "cites: $1" || bad "cites: $1" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"
}

r="$d/ct"; rrepo "$r"
mkdir -p "$r/lib" "$r/docs"; printf 'x\n' > "$r/lib/a.sh"; printf 'x\n' > "$r/lib/b.sh"
for t in 1 2 3 4; do printf 'x\n' > "$r/lib/$t.sh"; done
A='lib/a.sh'
ctplan '**Files:**' "- Modify: \`$A\`" '- Create: `lib/b.sh`' '' '- [ ] **Step 1.1: a**'
ctcite docs/notes.md one two three four five six "see $A:12"
rcommit "$r" 2026-11-01T00:00:00+0000 'a plan and its notes'
ct docs/p.md
ctis "a citation into a modified file is listed with its file and line" "docs/notes.md:7 -> $A:12"
[ "$ct_rc" -eq 0 ] && [ -z "$(git -C "$r" status --porcelain)" ] \
  && ok "cites: the run leaves the work tree as it was" \
  || bad "cites: the run leaves the work tree as it was" "rc=$ct_rc, status: $(git -C "$r" status --porcelain)"
out="$(cd "$d" && "$KEEL" plan cites ct/docs/p.md 2>&1)"; rc=$?
[ "$rc" -eq 0 ] && [ "$out" = "docs/notes.md:7 -> $A:12" ] \
  && ok "cites: the plan's repository is searched from any directory" \
  || bad "cites: the plan's repository is searched from any directory" "rc=$rc, got: $out"

ctcite docs/notes.md "see $A:12-15"; ct docs/p.md
ctis "a span is kept" "docs/notes.md:1 -> $A:12-15"
ctcite docs/notes.md "$A:12, $A:3-4 and $A:12"; ct docs/p.md
ctis "each citation on a line is listed, and a repeated one once" \
    "$(printf 'docs/notes.md:1 -> %s\n' "$A:12" "$A:3-4")"
ctcite docs/notes.md '```' "$A:5" '```'; ctcite bin/run "x $A:6"; ct docs/p.md
ctis "fenced text and code are searched, and the lines are sorted" \
    "$(printf '%s\n' "bin/run:1 -> $A:6" "docs/notes.md:2 -> $A:5")"
git -C "$r" rm -qf bin/run

ctcite docs/notes.md 'see lib/b.sh:3'; ct docs/p.md
ctis "a created file is not a modified one, and nothing cited prints cites: none" "cites: none"
{ printf '# A plan\n\n'; for t in 1 2; do
    printf '### Task %s: a task\n\n**Files:**\n- Modify: `lib/%s.sh`\n\n**Depends on:** none\n\n' "$t" "$t"
  done; } > "$r/docs/p.md"
ctcite docs/notes.md lib/1.sh:1 lib/2.sh:2; ct docs/p.md
ctis "every task's Files list is read" \
    "$(printf '%s\n' 'docs/notes.md:1 -> lib/1.sh:1' 'docs/notes.md:2 -> lib/2.sh:2')"

ctplan '**Files:**' "- Modify: \`$A\`" '' "The loop at $A:12."
ctcite docs/notes.md nothing; printf '%s\n' "$A:12" > "$r/docs/untracked.md"
ct docs/p.md
ctis "the plan itself is searched, and an untracked file is not" "docs/p.md:8 -> $A:12"
rm -f "$r/docs/untracked.md"

ctplan '**Files:**' "- Modify: \`$A\`"
ctcite docs/notes.md "other/$A:12" "$A.bak:12" "x$A:12" "/$A:12" "../../$A:12"; ct docs/p.md
ctis "a path is matched whole" "cites: none"
ctcite lib/notes.md 'a.sh:12' './a.sh:13' '../lib/a.sh:14'; ctcite docs/notes.md '../lib/a.sh:15' 'a.sh:16'
ct docs/p.md
ctis "a path relative to the citing file's directory is matched" \
    "$(printf '%s\n' "docs/notes.md:1 -> $A:15" "lib/notes.md:1 -> $A:12" "lib/notes.md:2 -> $A:13" \
        "lib/notes.md:3 -> $A:14")"
ctcite a.sh x; ct docs/p.md
case "$ct_out" in *'lib/notes.md:1 '*) false ;; *'lib/notes.md:2 '*) false ;; *) true ;; esac \
  && [ "$ct_rc" -eq 0 ] && case "$ct_out" in *"lib/notes.md:3 -> $A:14"*) true ;; *) false ;; esac \
  && ok "cites: a path that names a file from the root is that file" \
  || bad "cites: a path that names a file from the root is that file" "rc=$ct_rc, got: $ct_out"
git -C "$r" rm -qf a.sh lib/notes.md
ctcite docs/notes.md nothing
ctcite 'docs/a=b c.md' "$A:2"; ct docs/p.md
ctis "a citing file with a space and an equals sign in its name is read" "docs/a=b c.md:1 -> $A:2"
git -C "$r" rm -qf 'docs/a=b c.md'
printf 'docs/bin.md binary\n' > "$r/.gitattributes"; ctcite docs/bin.md "$A:2"; ct docs/p.md
ctis "a file git calls binary is read" "docs/bin.md:1 -> $A:2"
git -C "$r" rm -qf docs/bin.md; rm -f "$r/.gitattributes"

# The Modify forms plans use.
ctcite docs/notes.md lib/1.sh:1 lib/2.sh:2 lib/3.sh:3 lib/4.sh:4
want="$(printf 'docs/notes.md:%s\n' '1 -> lib/1.sh:1' '2 -> lib/2.sh:2' '3 -> lib/3.sh:3')"
ctplan '**Files:**' '- Modify: `lib/1.sh` (the loop (twice)), `lib/2.sh`,' '  `lib/3.sh` (see' '  `lib/4.sh`)'
ct docs/p.md; ctis "one item names several paths over two lines, each with a note" "$want"
ctplan '**Files:**' '' '- Modify (by repair): `lib/1.sh`' '' '* Modify: `lib/2.sh` and `lib/3.sh`'
ct docs/p.md; ctis "a blank line does not end a Files list" "$want"
ctplan '> **Files:**' '> - Modify: `lib/1.sh`, `lib/2.sh`, and `lib/3.sh`.'
ct docs/p.md; ctis "a quoted Files list is read" "$want"
ctplan '**Files:**' '- Modify: `lib/1.sh`, `lib/2.sh`, `lib/3.sh`' '' 'A closing word.' '' '- a list of its own'
awk '{ printf "%s\r\n", $0 }' "$r/docs/p.md" > "$d/crlf.md"; cp "$d/crlf.md" "$r/docs/p.md"
ct docs/p.md; ctis "a CRLF plan is read, and a paragraph after a blank line ends the list" "$want"
ctplan '**Files:** none. This task changes no file.' '' '```' '**Files:**' '- Modify: `lib/1.sh`' '```'
ct docs/p.md; ctis "a Files label that says none, and a fenced example, name no file" "cites: none"

ctplan '**Files:**' '' '- Modify: `lib/1.sh`' '' '- Modify: `lib/2.sh`,' '`lib/3.sh`'
ct docs/p.md; ctis "an item after a blank line runs on to an unindented line" "$want"
ctplan '**Files:**' '- Modify: `./lib/1.sh`, `lib/2.sh`, `lib/3.sh`' '' '```' '```' '' '- a list of its own'
ct docs/p.md; ctis "a fence after a blank line ends a Files list, and a path led by ./ is read" "$want"
ctplan '**Files:**' '- Modify, because this changes how it runs: `lib/1.sh`, `lib/2.sh`, `lib/3.sh`'
ct docs/p.md; ctis "a reason before the colon is read as part of the label" "$want"
ctplan '**Files:**' '- Modify: `lib/1.sh`, `lib/2.sh`, `lib/3.sh`' '#### Notes' '- a list of its own'
ct docs/p.md; ctis "a heading ends a Files list" "$want"
git -C "$r" config grep.column true; git -C "$r" config color.grep always; ct docs/p.md
ctis "the reader's own git grep settings change nothing" "$want"
git -C "$r" config --unset grep.column; git -C "$r" config --unset color.grep

# A line it cannot read is a problem and exit 1, never `cites: none`.
ctplan '**Files:**' '- Modify: `lib/1.sh`' '- `lib/2.sh`'; ct docs/p.md
ctbad "an item with no Create, Modify, Delete, Test or Rename is a problem" 'problem: line 7 is in a Files list'
[ "$ct_out" = 'docs/notes.md:1 -> lib/1.sh:1' ] \
  && ok "cites: what was found is printed beside a problem" \
  || bad "cites: what was found is printed beside a problem" "got: $ct_out"
mkdir -p "$r/lib/sub" "$r/cli"; printf 'x\n' > "$r/README.md"; printf 'x\n' > "$r/cli/keel"
while IFS='|' read -r what line; do
    ctplan '**Files:**' "$line"; ct docs/p.md
    ctbad "$what is a problem" 'problem: line 6 '
done <<'FORMS'
a second change after a which clause|- Test: `lib/8.sh`, which is new, and extend `lib/1.sh`
a second change after a full stop|- Create: `lib/8.sh`. Then rework `./lib/1.sh`
an unquoted path|- Modify: `lib/8.sh` and lib/1.sh
a path with no backticks|- Modify: lib/1.sh
an unclosed backtick|- Modify: `lib/1.sh
an unclosed note|- Modify: `lib/8.sh` (and `lib/1.sh`
an empty Modify item|- Modify:
a Modify item with no colon|- Modify `lib/1.sh`
an item that creates or modifies|- Create or modify: `lib/1.sh`
a Modify inside a Create item|- Create: `lib/8.sh`; Modify: `lib/1.sh`
a Modify of a path not in the tree inside a Create item|- Create: `lib/8.sh`; Modify: `lib/7.sh`
a second verb in a Create item|- Create: `lib/8.sh`, modify `lib/1.sh`
a second verb after a note|- Test (new): `lib/8.sh` (the cases) and also modifies `lib/1.sh`
an extended file after a created one|- Create: `lib/8.sh`, extend `lib/1.sh`
a rewritten file after a renamed one|- Rename: `lib/8.sh` to `lib/9.sh`; rewrite `lib/1.sh`
a second change with no backticks|- Create: `lib/8.sh`, and rewrite lib/1.sh
a second change with no backticks that ends a sentence|- Test: `lib/8.sh`. Then extend README.md.
a second change where neither path has backticks|- Create: lib/8.sh, and rewrite ./lib/1.sh
a second change with backticks after a bare path|- Create: `lib/8.sh`, extend lib/none.sh and `lib/1.sh`
a second change to a file at the root|- Test: `lib/8.sh`, and rework `README.md`
a second change to a path with no extension|- Delete: `lib/8.sh` and the caller in `cli/keel`
a Create item that opens a note and never closes it|- Create: `lib/8.sh` (new, modify `lib/1.sh`
an absolute path outside the repository|- Modify: `/etc/x.sh`
a path that leaves the repository|- Modify: `../x.sh`
a path that leaves the repository part way|- Modify: `lib/../../x.sh`
a path that is the repository itself|- Modify: `lib/..`
a line range in a path|- Modify: `lib/a.sh:3-9`
a pattern|- Modify: `lib/*.sh`
a directory|- Modify: `lib/sub`
an item that opens with some other label|- **Also:** `lib/1.sh`
an item that creates or modifies one named thing|- Create or modify the loop: `lib/1.sh`
a directory with its slash|- Modify: `lib/`
FORMS
ctplan '**Files:** `lib/1.sh`'; ct docs/p.md
ctbad "text after the Files label is a problem" 'problem: line 5 has text after the Files label'
ctplan '**Files:** none' 'but `lib/1.sh`'; ct docs/p.md
ctbad "a line under a Files label that says none is a problem" 'problem: line 6 is in a Files list and belongs to no item'
ctplan '**Files:**' '' '**Depends on:** none'; ct docs/p.md
ctbad "a Files list with nothing in it is a problem" 'problem: line 5 opens a Files list with nothing in it'
ctplan '**Files:**' '' '```' '- Modify: `lib/1.sh`' '```'; ct docs/p.md
ctbad "a fence in a Files list is a problem" 'problem: line 7 is a fence in a Files list'
for line in '- Modify: `lib/1.sh`' '- **Modify:** `lib/1.sh`' '- Modify (twice): `lib/1.sh`'; do
    ctplan '**Files changed:**' "$line"; ct docs/p.md
    ctbad "'${line% *}' outside a Files list is a problem" 'problem: line 6 is a Modify item outside a Files list'
done
ctplan '**Files:**' '- Modify: `lib/8.sh`' '' '  and lib/1.sh'; ct docs/p.md
ctbad "an indented paragraph after a blank line belongs to its item" 'problem: line 6 is a Modify item with text'
ctplan '**Files:**' '- Create: `lib/8.sh`' '' '```' '### Task 2: b' '**Files:**' '- Modify: `lib/1.sh`'; ct docs/p.md
ctbad "a fence that never closes is a problem" 'problem: line 8 opens a fence that never closes'

# A files list under any label but `**Files:**`, alone in its task and beside a list that is read.
while IFS= read -r line; do
    set -- "$line"; case "$line" in *'`'*) ;; *) set -- "$line" '- `lib/1.sh`' ;; esac
    ctplan "$@"; ct docs/p.md
    ctbad "'${line%% \`*}' alone in a task is a problem" 'problem: line 5 is a label or heading for files'
    ctplan '**Files:**' '- Create: `lib/8.sh`' '' "$@"; ct docs/p.md
    ctbad "'${line%% \`*}' beside a Files list is a problem" 'problem: line 8 is a label or heading for files'
done <<'LABELS'
**Files to edit:**
**Files (all):**
**Files :**
Files:
Files to edit:
### Files
**Test files:** `lib/1.sh`
**Also modifies:** `lib/1.sh`
**Files**
**Files** `lib/1.sh`
**Modified files**
files:
files: `lib/1.sh`
### Modified files
#### The files it changes
LABELS
# A heading `plan batches` names as one it cannot read is named here too, and hides no list above it.
while IFS= read -r line; do
    ctplan '**Files:** none' '' "$line" '' '**Files:** none'; ct docs/p.md
    ctbad "the heading '$line' is a problem" 'problem: line 7 is a task heading that is not ### Task <id>:'
    bt "$r/docs/p.md"; case "$bt_out" in *"the heading '$line' is not one"*) true ;; *) false ;; esac \
      && ok "batches: the heading '$line' is one it cannot read" \
      || bad "batches: the heading '$line' is one it cannot read" "got: $bt_out"
done <<'HEADS'
### Task 2 - b
## Task 2: b
### TASK 2: b
> ### Task 2: b
HEADS
ctplan 'It changes the loop.' '' '### Task 2 - b' '' '**Files:** none'; ct docs/p.md
ctbad "a list under a heading it cannot read is not the task's above it" 'problem: line 3 is a task with no **Files:** list'
ctplan '**Files:** none' '' '### Tasks 2 and 3, later' '' '#### Tasking'; ct docs/p.md
ctis "a heading that only starts with the letters of task is no problem" "cites: none"

ctplan 'It changes the loop.' '' '### Task 2: b' '' '**Files:** none'; ct docs/p.md
ctbad "a task with no Files list is a problem" 'problem: line 3 is a task with no **Files:** list'
case "$ct_err" in *'line 7'*) false ;; *) true ;; esac \
  && ok "cites: a task that says '**Files:** none' has its list" \
  || bad "cites: a task that says '**Files:** none' has its list" "stderr: $ct_err"
ctplan 'It changes the loop.' '' '## Notes' '' '**Files:** none'; ct docs/p.md
ctbad "a list after the last task is not that task's" 'problem: line 3 is a task with no **Files:** list'
ctplan '**Files:**' '- Create: `lib/8.sh` (to modify `lib/1.sh` later)' '- Test: the cases that modify nothing' \
    '' 'files: a wrapped sentence.' '**Profile key record:** `lib/1.sh`' '' '**Two files** hold the loop.' \
    '' '#### The profile' \
    '' '### Task 2: the files' '' '**Files:**' '- Create: `lib/8.sh`, for the changes to `keel` and the loop' '- Rename: `lib/8.sh` to `lib/2.sh`' \
    '- Test: `lib/6.sh`, `lib/7.sh` (new),' '  and `lib/8.sh`' '- Test: `lib/8.sh` run with `--all`' \
    '- Test: the cases over `1-9`; `lib/1.sh`' '- Test: `lib/1.sh`, which reads `lib/2.sh` and `x` twice; `lib/3.sh`' \
    '- Test: `lib/1.sh` and its `lib/2.sh`' '- Delete: lib/1.sh' '- Test: `lib/8.sh`, lib/1.sh and lib/2.sh' \
    '- Test: `lib/8.sh`, which reads lib/1.sh' '- Create: `lib/8.sh`, beside lib/none.sh and xlib/1.sh' \
    '- Create: `lib/8.sh` (then lib/1.sh)' '- Create: `lib/8.sh`, as in /lib/1.sh' '- Test: `lib/1.sh`. It uses `if/else`, `lib/sub/` and `/lib/1.sh`' \
    '' '**It holds a file.** `lib/1.sh` is one.'; ct docs/p.md
ctis "a note, prose and a label that only holds the letters of file are no problem" "cites: none"
{ printf '# A plan\n\n**File structure:** one new file.\n\n## Files\n\n### Task 1: a\n\n**Files:** none\n'; } > "$r/docs/p.md"
ct docs/p.md; ctis "a label or heading for files before the first task is no problem" "cites: none"

# A path outside the repository matches no citation that also leaves it.
ctcite docs/notes.md '../../other.sh:3' '/etc/x.sh:4'; ctplan '**Files:**' '- Modify: `../x.sh`'; ct docs/p.md
[ "$ct_rc" -eq 1 ] && [ -z "$ct_out" ] \
  && ok "cites: a path that leaves the repository matches no citation" \
  || bad "cites: a path that leaves the repository matches no citation" "rc=$ct_rc, got: $ct_out"
ctplan '**Files:**' "- Modify: \`$r/lib/1.sh\`"; ct docs/p.md
ctbad "an absolute path inside the repository is a problem" "names $r/lib/1.sh, which is not a path inside the repository"
ctcite docs/notes.md lib/1.sh:1; ctplan '**Files:**' '- Modify: `lib/../lib/1.sh`'; ct docs/p.md
ctis "a path that turns back inside the repository is read" "docs/notes.md:1 -> lib/1.sh:1"

# A path that names no file is noted, unless this task or an earlier one creates it.
ctplan '**Files:**' '- Modify: `lib/typo.sh`' '- Modify: `lib/1.sh`' '- Modify: `lib/typo.sh`'; ct docs/p.md
[ "$ct_rc" -eq 0 ] && [ "$ct_out" = "docs/notes.md:1 -> lib/1.sh:1" ] \
  && [ "$ct_err" = 'note: lib/typo.sh is not in the tree, so nothing can cite it yet' ] \
  && ok "cites: a path that names no file is noted once on stderr" \
  || bad "cites: a path that names no file is noted once on stderr" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"
ctplan '**Files:**' '- Modify: `lib/8.sh`' '- Create: `./lib/8.sh`' '' '### Task 2: b' '' '**Files:**' '- Modify: `lib/8.sh`'
ct docs/p.md; ctis "a path the same task or an earlier one creates is not noted" "cites: none"
ctplan '**Files:**' '- Modify: `lib/8.sh`' '' '### Task 2: b' '' '**Files:**' '- Create: `lib/8.sh`'; ct docs/p.md
[ "$ct_rc" -eq 0 ] && case "$ct_err" in 'note: lib/8.sh is not in the tree'*) true ;; *) false ;; esac \
  && ok "cites: a path only a later task creates is noted" \
  || bad "cites: a path only a later task creates is noted" "rc=$ct_rc, stderr: $ct_err"

# A real file whose name the pattern cannot hold is named, since a citation of it may go unseen.
printf 'x\n' > "$r/Makefile"; ctplan '**Files:**' '- Modify: `Makefile`'; ct docs/p.md
[ "$ct_rc" -eq 0 ] && [ "$ct_out" = "cites: none" ] \
  && case "$ct_err" in 'note: Makefile has a name'*) true ;; *) false ;; esac \
  && ok "cites: a file whose name the pattern does not read is noted on stderr" \
  || bad "cites: a file whose name the pattern does not read is noted on stderr" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"
rm -f "$r/Makefile"

# A cited path that also names something from the root is that thing, tested without opening it: a
# link to /dev/zero never ends and a FIFO nothing writes to blocks its open. Each run is under the
# one minute limit rk_timed sets above, so a regression fails here rather than hanging. A directory
# there is no file, so the citation is of the plan's file, printed once however often it is written.
mkfifo "$d/ct-fifo"; ctplan '**Files:**' '- Modify: `docs/x.md`'; ctcite docs/x.md x
ctcite docs/notes.md 'x.md:3 docs/x.md:4'
for t in /dev/zero "$d/ct-fifo" directory; do
    if [ "$t" = directory ]; then
        mkdir "$r/x.md"; ctcite docs/notes.md 'x.md:4 docs/x.md:4'
    else ln -s "$t" "$r/x.md"; git -C "$r" add x.md; fi
    ct_out="$(cd "$r" && "${rk_lim[@]}" "$KEEL" plan cites docs/p.md 2>"$d/ct.err")"; ct_rc=$?; ct_err="$(cat "$d/ct.err")"
    ctis "a cited path that is ${t##*/} from the root is not opened" "docs/notes.md:1 -> docs/x.md:4"
    git -C "$r" rm -qf --ignore-unmatch x.md; rm -rf "$r/x.md"
done
git -C "$r" rm -qf docs/x.md

# awk takes an operand of the form name=value as an assignment and then reads its stdin.
ctcite docs/notes.md lib/1.sh:1; ctplan '**Files:** none'; cp "$r/docs/p.md" "$d/ct-other.md"
ctplan '**Files:**' '- Modify: `lib/1.sh`'; mv "$r/docs/p.md" "$r/docs/a=1.md"
ct_out="$(cd "$r/docs" && "$KEEL" plan cites a=1.md 2>"$d/ct.err" <"$d/ct-other.md")"; ct_rc=$?; ct_err="$(cat "$d/ct.err")"
ctis "a plan whose name has the form of an awk assignment is read, not stdin" "docs/notes.md:1 -> lib/1.sh:1"
rm -f "$r/docs/a=1.md"

# Bad use, and a plan or a tree that cannot be read.
u='usage: keel plan cites <plan>'
for args in "" "--json" "docs/p.md docs/p.md"; do
    # shellcheck disable=SC2086  # the words of args are the arguments
    ct $args
    [ "$ct_rc" -eq 1 ] && [ -z "$ct_out" ] && case "$ct_err" in *"$u"*) true ;; *) false ;; esac \
      && ok "cites: arguments '$args' exit 1 with the usage line on stderr" \
      || bad "cites usage '$args'" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"
done
ct docs/none.md; ctbad "a missing plan exits 1 naming it" 'no such plan: docs/none.md'
noread cites "$d/noread.md"; noread_is cites
printf '# A plan\n\n**Files:**\n- Modify: `lib/1.sh`\n' > "$r/docs/p.md"; ct docs/p.md
[ "$ct_rc" -eq 3 ] && [ -z "$ct_out" ] && case "$ct_err" in *'no ### Task heading'*) true ;; *) false ;; esac \
  && ok "cites: a plan with no ### Task heading exits 3 saying so" \
  || bad "cites no tasks" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"
ctplan '**Files:**' '- Modify: `lib/1.sh`'; cp "$r/docs/p.md" "$d/ct-outside.md"; ct "$d/ct-outside.md"
[ "$ct_rc" -eq 6 ] && [ -z "$ct_out" ] && case "$ct_err" in *'not in a git work tree'*) true ;; *) false ;; esac \
  && ok "cites: a plan outside a git work tree exits 6" \
  || bad "cites no git" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"
# git that cannot open one file says so and may still exit 0; a failed search exits over 1.
mkdir -p "$d/ctbin"; real_git="$(command -v git)"
for how in 'echo "error: '"'docs/x.md'"': Permission denied" >&2; exit 1' 'exit 128'; do
    { printf '#!/bin/sh\nfor a in "$@"; do [ "$a" != grep ] || { %s; }; done\n' "$how"
      printf 'exec "%s" "$@"\n' "$real_git"; } > "$d/ctbin/git"
    chmod +x "$d/ctbin/git"
    ct_out="$(cd "$r" && PATH="$d/ctbin:$PATH" "$KEEL" plan cites docs/p.md 2>"$d/ct.err")"; ct_rc=$?
    [ "$ct_rc" -eq 6 ] && [ -z "$ct_out" ] && grep -q 'could not search every tracked file' "$d/ct.err" \
      && ok "cites: a git grep that ends in '${how##*; }' without reading every file exits 6" \
      || bad "cites git grep '${how##*; }'" "rc=$ct_rc, got: $ct_out, stderr: $(cat "$d/ct.err")"
done

# A citation inside a submodule is not read, whatever submodule.recurse says.
rrepo "$d/ct-sub"; printf 'see lib/1.sh:9\n' > "$d/ct-sub/n.md"; rcommit "$d/ct-sub" 2026-11-01T00:00:00+0000 sub
ctcite docs/notes.md lib/1.sh:1
git -C "$r" -c protocol.file.allow=always submodule --quiet add "$d/ct-sub" sub || bad "fixture cites" "no submodule"
git -C "$r" config submodule.recurse true; ct docs/p.md
ctis "a submodule is not read, with submodule.recurse set" "docs/notes.md:1 -> lib/1.sh:1"
git -C "$r" config --unset submodule.recurse; git -C "$r" rm -qf sub .gitmodules

{ printf '#!/bin/sh\ncase " $* " in *" grep --no-recurse-submodules "*) ;; *" grep "*) exit 128 ;; esac\n'
  printf 'exec "%s" "$@"\n' "$real_git"; } > "$d/ctbin/git"
ct_out="$(cd "$r" && PATH="$d/ctbin:$PATH" "$KEEL" plan cites docs/p.md 2>"$d/ct.err")"; ct_rc=$?; ct_err="$(cat "$d/ct.err")"
ctis "the search is told not to enter submodules" "docs/notes.md:1 -> lib/1.sh:1"

nl="docs/a"$'\n'"b.md"; ctcite "$nl" lib/1.sh:1; ct docs/p.md
[ "$ct_rc" -eq 6 ] && case "$ct_err" in *'line break in its name'*) true ;; *) false ;; esac \
  && ok "cites: a citing file with a line break in its name exits 6" \
  || bad "cites line break in a name" "rc=$ct_rc, got: $ct_out, stderr: $ct_err"

# One pattern, in two files: the validator's, and the command's copy of it.
vre="$(sed -n "s/^CITATION_RE='\(.*\)'\$/\1/p" "$ROOT/tests/validate-citations.sh")"
cre="$(awk '/^plan_cites\(\)/ { on = 1 } /^}/ { on = 0 } on' "$KEEL" | sed -n "s/^ *local re='\(.*\)'\$/\1/p")"
[ -n "$vre" ] && [ "$vre" = "$cre" ] \
  && ok "cites: the pattern is the one tests/validate-citations.sh uses" \
  || bad "cites pattern" "validator: $vre, keel: $cre"
awk '/^plan_cites\(\)/ { print c } /^#/ { c = c $0; next } { c = "" }' "$KEEL" \
  | grep -qF 'The pattern is CITATION_RE from tests/validate-citations.sh' \
  && ok "cites: the comment above the function names the pattern's source" \
  || bad "cites comment" "no comment above plan_cites names tests/validate-citations.sh"

# Documented, and used.
[ "$(printf '%s\n' "$help" | grep -n '^  plan cites <plan> ' | cut -d: -f1)" \
  = "$(( $(printf '%s\n' "$help" | grep -n '^  plan batches ' | cut -d: -f1) + 1 ))" ] \
  && ok "cites: keel --help lists plan cites right after plan batches" \
  || bad "cites help" "$help"
# flat_of <file> <first line> <last line>: the lines between two whole lines, on one line.
flat_of() { awk -v a="$2" -v b="$3" '$0 == a { on = 1; next } $0 == b { on = 0 } on' "$1" | tr '\n' ' ' | tr -s ' '; }
sp="$ROOT/skills/execute-plan/references/subagent-prompts.md"; pr_f="$ROOT/skills/write-plan/references/plan-review.md"
c_doc="$(flat_of "$ROOT/docs/03-install-and-distribution.md" 'keel plan cites <plan>' '```bash')"
c_before="$(flat_of "$pr_f" '## Before the dispatch' '## The prompt')"
c_prompt="$(flat_of "$pr_f" '## The prompt' '## Reading the result')"
c_impl="$(flat_of "$sp" '=== RULES ===' '```')"
c_spec="$(flat_of "$sp" '## 2. Spec compliance review' '## 3. Full-loop review')"
c_full="$(flat_of "$sp" '=== HOW TO REVIEW ===' '```')"
while IFS='|' read -r where what want; do
    case "$where" in
        doc) text="$c_doc" ;; before) text="$c_before" ;; prompt) text="$c_prompt" ;;
        impl) text="$c_impl" ;; spec) text="$c_spec" ;; full) text="$c_full" ;; *) text="" ;;
    esac
    case "$text" in *"$want"*) true ;; *) false ;; esac \
      && ok "cites, $where: $what" || bad "cites, $where: $what" "the text does not say: $want"
done <<'PINS'
doc|the line form is given|docs/notes.md:7 -> lib/a.sh:12
doc|the empty form is given|prints `cites: none`
doc|exit 0 is given|Exit 0 is every list and every tracked file read
doc|exit 1 is given|Exit 1 is a missing or extra argument, an unknown option, a plan that does not exist or cannot be read, or a line it cannot read
doc|a task heading it cannot read is a problem|a heading that opens like a task's and is not `### Task <id>:`, by the test `keel plan batches` uses
doc|a second change is a path after other text|in an item that is not `Modify:`, a path after the first, in backticks or bare, that names a file and has any text before it but `,`, `;`, `and`, `to`, `its` or a `which` clause
doc|a submodule is not read|A submodule's files are not read
doc|a problem line never comes with cites: none|and `cites: none` is not printed
doc|a list under another label is a problem|a list under any other label or heading for files
doc|a task with no list is a problem|a task with no `**Files:**` list
doc|a path outside the repository is a problem|a path that is absolute or leaves the repository
doc|a path that names no file is noted|`note: <path> is not in the tree, so nothing can cite it yet`
doc|exit 3 is given|Exit 3 is a plan with no `### Task` heading
doc|exit 6 is given|Exit 6 is git that cannot search the tree
before|the planner runs the command before the review|Run `keel plan cites <plan>` before dispatching the review
before|the task names the citing file and the repair|the task that modifies the cited file names the citing file in its `**Files:**`, with the repair: a phrase in place of the number
before|or says why the line cannot move|or says why it cannot move the cited line
before|a record is not edited in advance|A citing file the project treats as a record (an earlier plan, a decision, an audit) is not named or edited in advance: it is repaired only when the project's own citation check turns red
before|a list it could not read is fixed first|Rewrite each line a `problem:` names and run it again
before|a line that must stay is searched by hand|search by hand for citations of the files it means
before|a planner without keel searches by hand|Where `keel` cannot run, search by hand for every modified file
prompt|the reviewer runs the command and asks|Run `keel plan cites <plan>`: for each line it prints, does the task that modifies the cited file name the citing file in its `Files` with the repair, or say why it cannot move the cited line?
prompt|the reviewer names each citation left out|Name each citation with neither
prompt|a record is not asked for|except in a citing file the project treats as a record (an earlier plan, a decision, an audit), which is repaired only when the project's own citation check turns red
impl|the implementer repairs a pin its task turned red|When a check that pins a count or a line citation goes red because of this task, repair it
impl|the implementer's repair is a count or a phrase|correct the count, or put a phrase from the text in place of the line number
impl|the implementer stages the file and names it|stage that file too, and name it in your report
impl|the closing status rule excepts it|If it lists a path this task does not name, a repaired pin apart
spec|a repaired pin is in scope|A file changed only to repair a count or a line citation this task turned red, and named in the report, is in scope and not a deviation
full|a repaired pin is in scope|A file changed only to repair a count or a line citation this task turned red, and named in the report, is in scope and not a deviation
PINS

rm -rf "$d"
printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
