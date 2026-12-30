# ADR-0024: A project's toolchain is known by its contents, recorded on this machine

| | |
|---|---|
| Status | accepted |
| Date | 2026-12-28 |
| Deciders | Bernard Tebandeke, who asked for the fix before shipping, on a summary of this approach |
| Requirements | none: the security audit of 2026-12-28 |
| Supersedes | none |
| Amended by | none |

## Context

The mockup engine's scripts run from a copy in the project, `<project>/.mockup-engine/toolchain/`,
which the skills check once with `toolchain.mjs --project` before they run any of them. What it
checked against, `install.json`, sat in that same folder. A project is often someone else's
repository, and a repository can hold any file, so the record proved nothing about the scripts
beside it. Nor did it notice a change made after an honest install.

The folder is also inside the project for npm, which installs at the root of a workspace that names
the folder, and for node, which looks for a package in every folder above. The lockfile does not
hold every optional package its own packages ask for, so one of those could come from the project's
`node_modules/`.

## Decision

**The record is kept on the machine and names contents.** `--install` hashes every file and symbolic
link in the toolchain, and writes
`${XDG_STATE_HOME:-$HOME/.local/state}/keel/mockup-toolchains/<sha256>.json`, where a relative
`XDG_STATE_HOME` counts as unset. `--project` hashes the folder again and refuses it without that
record. Neither goes through a link at `.mockup-engine/` or `toolchain/`.

**The toolchain's packages resolve among themselves.** `scripts/lib/browsers-env.mjs`, already the
first import of every script that uses Playwright, registers a resolve hook: a package in the
toolchain that asks for one outside it is told there is none. The browser download in `--install`
runs under the same hook. `npm ci` runs with `--no-workspaces`, and what it installed is checked
against the lockfile before any of it runs.

## Alternatives considered

### A: The toolchain itself outside the project, one per engine version

It would remove both problems at the root. Lost for now: the engine's promise is that everything it
downloads sits in the project's git-ignored folder and goes when that folder is deleted, and moving
230 MB into the home folder changes that for every user.

### B: A record per project, by the hash of the project's path

Lost: a moved or renamed project would need a new install, and two clones of one project would each
need a record. By contents, neither matters, and no path is involved.

### C: A signature or key in the project's record

Lost: the key would have to be kept on the machine anyway, so it adds a step and proves the same.

### D: Turning off each optional package by name

`WS_NO_BUFFER_UTIL` does it for the one found. Lost: the next Playwright may ask for another.

**Why the chosen option won:** the machine is the only place a repository cannot write, a hash
covers a change after the install as well as a forged one, and the toolchain stays where users
expect it.

## Consequences

**Easier:** a toolchain that changed for any reason is caught at the next check, in about 0.4
seconds. **Harder:** a toolchain installed before this decision, or on another machine, has no
record and is installed once more, about 230 MB. A deleted toolchain leaves a small record behind,
and an install needs to write to the state folder, which a sandbox may not allow: it says so before
it downloads anything. **Must stay true:** nothing writes into the toolchain after its install,
except the empty marker Playwright leaves beside the browser, and `browsers-env.mjs` stays the first
import wherever Playwright is used.

**Not covered:** a program already running on the machine as the user, which can write the record
too. The hook uses `module.registerHooks`, a release candidate in Node 24.

## Verification

`scripts/test/toolchain.test.mjs` installs into a scratch project and shows each kind of change
refused, a brought toolchain refused whatever it carries, links refused with nothing behind them
touched, and a package planted in the project not run by the install or by any script that loads
Playwright.
