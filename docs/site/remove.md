<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Remove AUTOPILOT

There is no uninstaller. Everything AUTOPILOT keeps is in folders you can see, plus a few branches and tags in the projects you flew.

## 1. Stop it

If there is work you want to keep, [merge it](landing.md) first, while the dashboard still runs. Then, in the AUTOPILOT folder:

```bash
pnpm dashboard:autostart:off
pnpm dashboard:stop
```

If the first command says that a keepalive still runs, sign out of Windows once.

## 2. Tidy each project you flew

The practice folder needs none of this: step 3 deletes it. For a project of your own, in its folder:

```bash
git switch main
git worktree list
git branch --list "autopilot/*"
git tag --list "autopilot/*"
```

- If `git worktree list` shows a folder inside `.autopilot-worktrees`, remove it with `git worktree remove "<its path>"`, with the quotation marks. If Git says that it contains modified or untracked files, a flight was stopped there. Then `git worktree remove --force "<its path>"` removes it, and throws those files away.
- If Git says `invalid reference: main`, your main branch is called `master`: type `git switch master`.
- Delete the branches with `git branch -D` and their names. **This throws away work you have not merged.**
- Delete the tags with `git tag -d` and their names. `autopilot/myth` is the state before the first flight, so keep it if you are not sure.

## 3. Delete the folders

- `AUTOPILOT-samples` in your home folder, if you added a sample.
- `.autopilot-worktrees`, beside each project you flew, once it is empty. On macOS, press Cmd+Shift+. in Finder to see folders whose names start with a dot.
- The AUTOPILOT folder itself. Its `.autopilot` folder holds the data, the backups and the key or token you entered.

Claude Code normally keeps its own records of the sessions it ran, the flights among them, in its own folder. AUTOPILOT does not touch those.

## What the setup may have added

If they were missing, the setup script installed `pnpm` for your whole computer, and on macOS and Linux also Claude Code. Keep them if you use them. Otherwise: `npm uninstall -g pnpm @anthropic-ai/claude-code`.
