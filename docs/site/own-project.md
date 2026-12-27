<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Fly your own project

You need a folder. A plain one works too: the first flight makes it a git repository, unless it finds files that look like secrets or are over 100 MB. This page gets it ready, checks it, and flies it once.

## 1. Get the folder ready

- **Commit or stash your changes.** A flight does not start on a folder with changed or untracked files, so its work never mixes with yours. `git status` should say that there is nothing to commit. In a plain folder it says that this is not a git repository, and that is fine too.
- **Git must know your name and email.** If it does not: `git config --global user.name "Your Name"` and `git config --global user.email "you@example.com"`.
- **Name the main branch `main` or `master`.** The dashboard can merge finished work only into one of these two. `git branch -m main` renames the branch you are on.
- **Have tests, if you can.** A project without tests, a build or a linter can still fly, but its commits are marked `unchecked`: nothing tested them.

## 2. Ask the doctor

In the AUTOPILOT folder:

```bash
pnpm dashboard:doctor "/path/to/your/project"
```

On Windows, type it in Command Prompt, with the path of the project as File Explorer shows it, between quotation marks. It says whether a flight there could take off, and which checks will judge the work. A line that starts with `[!!]` is something to fix first.

## 3. Lock on and fire

1. Open the dashboard and find **Fly a folder** at the top.
2. Type the path of the project. To pick it from a list, open the gear beside **Fire** and press **Browse…**, then **Use this folder**.
3. Say what it may use. Press the gear beside **Fire**, choose **by total $** in the list, and set **Stop at total $**, for example 5. Without this, one firing may use $10 at list price, and somewhat more to save its work ([limits](limits.md)).
4. Press **Fire**.

With $5, one press runs one firing: one attempt at one task. If the project has no tasks yet, the firing looks for something useful to do.

## What changes in your folder

- Before the first flight, the present state is saved under the tag `autopilot/myth`.
- The folder is now on the branch `autopilot/flight`, and it stays there. You see the new work at once, and your own branch is untouched. To go back to it: `git switch main`. If Git says `invalid reference: main`, your main branch is called `master`: type `git switch master`.

## Give it a task of your own

1. Click the name of the project on its card.
2. Open the tab **Board**.
3. Type the task into **New task** and press **Add**.

Write what should be true when it is done. "The export button also saves as CSV, with a test" works better than "improve the export".

## Next

[See what it did and merge it](landing.md), or [stop it and undo its work](stop-undo.md).
