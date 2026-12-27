<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# See what it did and merge it

A flight never touches your main branch. Its commits wait on `autopilot/flight` until you merge them. AUTOPILOT calls that landing.

One command does it without asking: `pnpm dashboard:watch` keeps flying a project, or every project you added, and lands what is finished. It runs only if you start it, and stops with Ctrl+C.

## 1. Look

1. Click the name of the project on its card.
2. On the tab **Overview**, find **Landing**. It lists the commits and the files they change.

To read the change itself, use what you always use. In the folder of the project (if your main branch is called `master`, write `master` wherever these commands say `main`):

```bash
git diff main...autopilot/flight
```

If the text stops at a `:`, press the space bar for more, or `q` to leave.

Then try it: the folder already holds the new work.

## 2. Merge

The flight must have ended, and the folder must have no uncommitted changes. You can still [take it back](stop-undo.md#undo-one-change) afterwards.

1. Press **Execute landing → main**.
2. Confirm.

AUTOPILOT runs the checks of the project once more, and merges only if they pass. Then it puts the folder back on `autopilot/flight`.

> **If the project has an `origin`, landing also pushes the merged branch there.** If that push fails, the merge on your computer stays, and the page says why the push failed.

## Rather do it yourself?

It is an ordinary branch. Merge it by hand, or push it and open a pull request:

```bash
git switch main
git merge autopilot/flight
```

## When it will not merge

- **A merge conflict.** The merge is undone and nothing is lost. Merge by hand as above, fix the marked files, and commit. If Git says that one side deleted a file, `git add` keeps it and `git rm` lets it go.
- **Uncommitted changes.** Commit them or run `git stash -u`, then land again. The `-u` takes new files too.
- **You are on `main`.** Then there is no button. Run `git switch autopilot/flight` and look again.
- **No `main` or `master`.** The dashboard has no branch to merge into. Merge by hand.
