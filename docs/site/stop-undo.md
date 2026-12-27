<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Stop a flight and undo its work

Every piece of work is an ordinary git commit, on a branch of its own. So you can stop at any moment, and nothing needs a special tool to undo.

## Stop or pause

While a flight runs, it has a row of its own under the Fly bar.

1. Press **Pause** to let the present firing finish and start no new one. **Resume** goes on.
2. Press **Stop** to end it now.

Finished work stays. The step that was running was not checked. It can leave changes that are not committed, or a commit that nobody tested. The next flight puts such a commit aside, under `refs/autopilot/parked/`, and starts that step again.

## Undo one change

In the folder of the project:

```bash
git log --oneline --no-merges
git revert --no-edit <the number at the start of the line>
```

If the text stops at a `:`, press the space bar for more, or `q` to leave. The second command makes a new commit that takes the change back. Nothing is lost, so you can also undo the undo. If Git reports a conflict, `git revert --abort` puts everything back as it was.

**You merged it already?** Do the same, then [land again](landing.md): the second landing takes the undo to your main branch.

To take back everything that one landing brought, go to your main branch and find its line. A landing with the button starts with `chore: land autopilot/flight`. If you merged by hand, look for the line of your own merge; with no such line, take the commits back one by one as above. If your main branch is called `master`, write `master` wherever these commands say `main`:

```bash
git switch main
git log --oneline --merges
git revert -m 1 --no-edit <the number at the start of the line>
```

Then bring the undo to the flights, before you press **Fire** or land again:

```bash
git switch autopilot/flight
git merge --no-edit main
```

Without this, the next flight goes on building on the code you took back, and what it adds can fail to merge or break your main branch. If Git reports a conflict, `git merge --abort` puts everything back as it was.

## Go back to an older state

1. Click the name of the project on its card.
2. Open the tab **Data** and find **Versions**.
3. Beside the state you want, press **Restore** and confirm.

**MYTH · original** is the project as it was before its first flight. Restoring only makes a new branch at that state, and changes none of your files. The page tells you its name. To look at it, use `git switch` with that name.

## Throw away everything it did

Your own branch was never touched. If you have merged nothing, this is all it takes:

```bash
git switch main
```

If Git says `invalid reference: main`, your main branch is called `master`: type `git switch master`.

The work stays on `autopilot/flight` and on a second branch, `autopilot/flight-worktree-…`. To delete it for good, follow step 2 of [Remove AUTOPILOT](remove.md): if only the first branch is deleted, the next flight brings the work back.
