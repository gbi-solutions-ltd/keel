# A change asked for directly

Read before the first test when the person asked for the change themselves, with no plan. A task a
plan dispatches skips this file: its plan has done these checks.

1. **Read first.** The code the request touches, `.keel/profile.json`, `<docs_root>/standards.md`,
   and the accepted decisions that govern it (`artifacts.decisions`, else `<docs_root>/decisions/`).
2. **Check it is small and not sensitive, before you write anything.** The session start names the
   sensitive paths, where the project has any. Confirm with
   `keel plan risk <the files you expect to change>`, root-relative paths, as a command of its own:
   joined to the command that writes the code, its answer comes too late to stop it. Where `keel` is absent or fails, make the match by hand, as
   [sensitive-match.md](../../security-audit/references/sensitive-match.md) says. Stop, say which
   limit was hit, and name `keel:write-plan`, when:
   - it prints `loop: full`, because a sensitive change is planned, approved and reviewed;
   - the request needs more than 5 behaviours, because nobody would see the list before it is built.

   Told that nobody can answer and to finish anyway? That is the person's decision to skip the
   approval. Build it, open the report with the skipped approval, and do not commit it.
3. **Write the list of behaviours to the person, each with an example**, as text in the same turn as
   your first edit and ahead of it. The test file is an edit, so the list comes before the test:

   > I'll build:
   > - `slug "Two Words"` gives `two-words`
   > - `slug ""` gives an empty string, as today

   Then start, without waiting for an answer. Each line becomes a case in the test. Write it for a
   two-line change too, and when the person asked for no process: it is neither a plan nor a
   question, and it is the only chance they have to stop a misreading before it is built. A list in
   your reasoning or in the final report does not do that. Ask only where two readings of the request
   would build different things.
4. **Build it under the cycle**, in this session, with no plan file and no separate agent. Update
   the documents the change makes wrong.
5. **Check again what actually changed.** Run `keel plan risk` over the changed and untracked files.
   `loop: full` now means a sensitive file was touched that nobody named: say so, and name
   `keel:security-audit` and `keel:review-code` as needed before it is committed.
6. **Report** the behaviours, the last test run and the files changed. Leave the change uncommitted
   unless the person asked for a commit or a pull request. Name `keel:ship` for the pull request.

**Why no plan:** on clear, small requests, runs with no plan left no defect, so a plan and a
question had nothing to prevent. Sensitive changes keep both, because a mistake there costs most.
