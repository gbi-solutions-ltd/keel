# How `ship`'s steps are done

The detail of `ship`'s steps, one heading per step; the steps themselves are in `SKILL.md`.

## Check 7

Check 7 is the gate's check on the follow-up list as well as on the checkboxes. With `keel`,
`keel plan status <plan>` exits 1 while a follow-up is open in a plan whose every step is done, so
an open item fails check 7 as an unticked step does. `ship`'s report quotes the `follow-ups:` line
that command prints, for example `follow-ups: 0 open, 3 fixed, 1 declined, 1 deferred`.

The by-hand reading counts an item as open only in a plan whose header has
`**Follow-ups:** settle`, as `keel` does. The list of a plan without that line keeps no states, so
its items fail nothing.

## Committing and the PR

When the change is behind a flag, the PR body names the flag, its default in each environment, and
who turns it on.

When the branch changed a plan, put the output of `keel plan report <plan>` in the PR body after how
it was tested, and report a non-zero exit as such rather than hiding it.

In a delivery run (`execute-plan`'s delivery reference), the PR body also carries the follow-up
list: every should fix and consider finding from the per-task reviews, the checkpoint reviews and
`review-code`, and `execute-plan`'s step 6 report's remaining items. For a plan whose header has
`**Follow-ups:** settle`, the output of `keel plan report <plan>` ends with the `follow-ups:` block,
which gives each item with its state:
that block is the follow-up list and is not written a second time.
A `declined` or `deferred` item keeps its reason there.
