# ADR-0034: A command that writes and commits is sent back

| | |
|---|---|
| Status | proposed |
| Date | 2027-01-02 |
| Deciders | Bernard Tebandeke |
| Requirements | none: the check of 2027-01-02 that keel's controls hold in real sessions |
| Supersedes | none |
| Amended by | none |

## Context

`hooks/sensitive-guard` asks a person before a commit that touches a path in `hard_block_paths`. It
runs before the command does. So a command that changes a file and commits it in one go showed it a
clean tree: in a real Claude Code session, `sed -i ... src/auth/login.js && git commit -am x`
committed and nobody was asked. So did a here-document, a `python3 -c`, `git stash pop`, `git merge
--squash`, `git reset --soft` and `git checkout <branch> -- <path>` before the commit. Claude writes
commands in that shape often.

## Decision

**In a repository that declares `hard_block_paths`, such a command is refused, and the reason tells
Claude to run the change first and the commit as a command of its own.** No person is asked. The
commit that follows is judged on what is really there.

- A command that already shows a declared path still asks, as before.
- A write to a path that is plainly not declared, and a message file outside the repository, pass.
- It applies only where the list is not empty.

## Alternatives considered

### A: Ask a person

Lost: most such commands touch nothing sensitive, and a prompt on each is how a gate gets deleted.

### B: Check after the command, and report what was committed

It would also see a script, an alias and a merge. Lost as the first step: the commit has happened by
then, and a hook would run after every Bash command. It remains open.

### C: A git hook

It sees the staged set itself. Lost: a git hook cannot ask, and `--no-verify` skips it.

## Consequences

- Claude spends one more turn when it chains a write and a commit.
- A file written by a script, a build or a formatter in the commit's own command is still not seen.
