# ADR-0029: sensitive-guard only asks, and no shipped code names another harness

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-31 |
| Deciders | Bernard Tebandeke, decision of 2026-12-31 |
| Requirements | None written. Driver is Bernard's request of 2026-12-31 that keel, being for Claude, stops mentioning other harnesses, in its code as well as its documents |
| Supersedes | [ADR-0015](ADR-0015-sensitive-guard-keeps-a-codex-refusal.md) |

## Context

ADR-0013 made Claude Code the only harness keel serves. ADR-0015 then kept one Codex refusal in
`sensitive-guard`, because Codex loads keel's hooks and discards the `ask` this gate depends on, and
kept notices naming v0.26.0 for Codex users. That is code and text for a harness
keel does not serve.

**The dominant force is that keel serves Claude Code only, and carries nothing for anyone else.**

## Decision

We remove the refusal and the notices. `sensitive-guard` only asks. `keel doctor` no longer
looks for files an earlier keel wrote under `.codex/`. `keel init --harness` is still refused,
and a profile's `harnesses` key is still reported as retired, both naming Claude Code only.

## Alternatives considered

### A: Keep the refusal, as ADR-0015 says

A declared gate on Codex never passes in silence. It costs a detection that must never misread a
Claude Code session, and its tests, for a harness keel does not serve.

### B: Drop `--harness` and the retired key as well

`init` ignores a flag it does not know, so a person passing `--harness` would believe it took effect,
and an old profile would carry a key nothing explains.

**Why the chosen option won.** It removes everything that exists for another harness and keeps what
tells a Claude Code user that a flag or key does nothing.

## Consequences

**What becomes easier.** The hook has one outcome to reason about, and no Claude Code session can be
read as another harness and blocked.

**What becomes harder.** Someone who runs keel on Codex anyway gets no enforcement of
`hard_block_paths` and no word that it is missing. Files an earlier keel wrote under `.codex/` are
left without a notice.

**What must be true for this to keep working.** That keel is installed on Claude Code only.

## Verification

Holding if `tests/test-keel-4.sh` finds no Codex in `cli/keel`, `lib/retired-keys.sh` and
`hooks/sensitive-guard`, and `tests/test-sensitive-guard.sh` shows an event with a `turn_id` and no
`CLAUDE_PROJECT_DIR` getting the ask and exit 0.
