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

Work that was already committed stays. A change that was only half done is not committed.

## Undo one change

In the folder of the project:

```bash
git log --oneline
git revert <the number at the start of the line>
```

This makes a new commit that takes the change back. Nothing is lost, so you can also undo the undo.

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

The work stays on `autopilot/flight` until you delete that branch.
