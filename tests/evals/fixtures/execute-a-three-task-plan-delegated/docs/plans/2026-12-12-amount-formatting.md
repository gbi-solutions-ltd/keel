# Amount formatting Implementation Plan

> **For agentic workers:** use `keel:execute-plan` to implement this task by task.
> Steps are checkboxes with ids, `**Step <task>.<step>: ...**`. Find your place with
> `keel plan status <this file>` and tick with `keel plan tick <this file> <id>`, on output you
> read; where `keel` cannot run, tick by hand.
> A box for a step you did not perform yourself is ticked only with a note naming what you did
> and did not witness (`--note <text>`), or left unticked and reported.
> **REQUIRED SUB-SKILL:** `keel:tdd` for every task.

**Goal:** `format_amount` prints a currency code, shows a negative amount in parentheses, and
refuses an empty amount.
**Stories:** none: behaviours approved by Amina, 2026-12-12
**ADRs:** 0001 (amounts are whole numbers)
**Architecture:** three changes to `format_amount` in `src/format.sh`, each with its cases in
`tests/test-format.sh`: an optional second argument printed before the amount, a leading minus
moved into parentheses around the formatted digits, and an empty first argument refused before any
formatting.
**Implementer routing:** inherit
**Suite checkpoints:** every 3 tasks
**Commits that ask:** none
**Delivery:** hand-off
**Concurrent batches:** none. All three tasks change `src/format.sh` and `tests/test-format.sh`.

## Global constraints

- Verify commands: test `tests/run-tests.sh`, one test `tests/run-tests.sh tests/{name}`
- Never start on `main`
- `hard_block_paths`: `src/auth`
- ADR 0001 requires that amounts are whole numbers and formatting never adds decimals or rounds
- `docs/standards.md` requires `set -uo pipefail` in every test file, snake_case functions with a
  one-line usage comment, a case in `tests/test-<source file>.sh` for every behaviour written
  before the code, and never committing to `main`

---

### Task 1: An optional currency code on `format_amount`

**Story:** none
**Files:**
- Modify: `src/format.sh`
- Test: `tests/test-format.sh`

**Depends on:** none

**Behaviours:**

1. A currency code is printed before the amount. Example: `format_amount 1500 UGX` prints
   `UGX 1,500`.
2. With no code the output is unchanged. Example: `format_amount 1500` prints `1,500`.

**Done when:** `tests/run-tests.sh tests/test-format.sh` passes.

- [ ] **Step 1.1: Build it test first**

Follow `keel:tdd` for behaviours 1 and 2: write a case for each from its example in
`tests/test-format.sh`, run it and watch the case for behaviour 1 fail because the code is not
printed, then give `format_amount` an optional second argument, update its usage comment, and
watch both pass.
Run: `tests/run-tests.sh tests/test-format.sh`
Expected before the implementation: FAIL, the case for behaviour 1. Expected after: PASS.

- [ ] **Step 1.2: Hand over**

```bash
git add src/format.sh tests/test-format.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(format): an optional currency code on format_amount"`.

### Task 2: A negative amount in parentheses

**Story:** none
**Files:**
- Modify: `src/format.sh`
- Test: `tests/test-format.sh`

**Depends on:** task 1

**Behaviours:**

1. A negative amount is printed in parentheses without its minus. Example: `format_amount -1500`
   prints `(1,500)`.
2. With a code, the code comes before the parentheses. Example: `format_amount -1500 UGX` prints
   `UGX (1,500)`.

**Done when:** `tests/run-tests.sh tests/test-format.sh` passes.

- [ ] **Step 2.1: Build it test first**

Follow `keel:tdd` for behaviours 1 and 2: write a case for each from its example in
`tests/test-format.sh`, run it and watch both fail because the minus is printed, then format the
digits after the minus and put them in parentheses, and watch both pass.
Run: `tests/run-tests.sh tests/test-format.sh`
Expected before the implementation: FAIL, the cases for behaviours 1 and 2. Expected after: PASS.

- [ ] **Step 2.2: Hand over**

```bash
git add src/format.sh tests/test-format.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "feat(format): a negative amount in parentheses"`.

### Task 3: An empty amount refused

**Story:** none
**Files:**
- Modify: `src/format.sh`
- Test: `tests/test-format.sh`

**Depends on:** task 2

**Behaviours:**

1. An empty amount is refused. Example: `format_amount ""` prints `INVALID_AMOUNT` on stderr,
   nothing on stdout, and exits 1.
2. A zero amount is still formatted. Example: `format_amount 0` prints `0` and exits 0.

**Done when:** `tests/run-tests.sh tests/test-format.sh` passes.

- [ ] **Step 3.1: Build it test first**

Follow `keel:tdd` for behaviours 1 and 2: write a case for each from its example in
`tests/test-format.sh`, checking stderr and the exit code apart from stdout, run it and watch the
case for behaviour 1 fail because an empty line is printed, then refuse an empty first argument
before formatting, and watch both pass.
Run: `tests/run-tests.sh tests/test-format.sh`
Expected before the implementation: FAIL, the case for behaviour 1. Expected after: PASS.

- [ ] **Step 3.2: Hand over**

```bash
git add src/format.sh tests/test-format.sh
git status --porcelain
```

Stage exactly those paths and stop. **Do not commit.** The coordinator commits after review, with
`git commit -m "fix(format): refuse an empty amount"`.
