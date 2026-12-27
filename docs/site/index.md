<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Your first flight

Point AUTOPILOT at a folder and press Fire. It picks one useful task, does it, runs your own tests, and commits only if they pass.

This page takes you from nothing to a first commit, in a practice folder and not in your own code.

## What you need

- [Git](https://git-scm.com/downloads).
- [Node](https://nodejs.org/) {{node}} or newer. On macOS, install it with a version manager such as [fnm](https://github.com/Schniz/fnm) or [nvm](https://github.com/nvm-sh/nvm): with the installer from nodejs.org, the setup script may not be allowed to add `pnpm`, a tool it needs.
- Claude Code {{claudeCode}} or newer, signed in. A Claude subscription is enough; you do not need an API key.
- 5 GB of free disk space.

The setup script checks the first three. On macOS and Linux it installs Claude Code if it is missing; on Windows it tells you how, and there the copy from npm cannot fly: `claude install` changes it. Whether you are signed in is checked when you press Fire.

## 1. Set up

On macOS or Linux:

```bash
git clone https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT.git
cd AUTOPILOT
./SETUP.sh
```

On Windows, press Start, type `cmd` and press Enter. The window that opens is **Command Prompt**. Paste this line there:

```bat
git clone https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT.git && cd AUTOPILOT && call SETUP.cmd && START-DASHBOARD.cmd
```

It makes the folder `AUTOPILOT` in your user folder, sets it up and shows a report. Read it, then press a key: the dashboard starts. If the report says `[MISSING]`, do what that line says, then double-click `SETUP.cmd` in the folder, and `START-DASHBOARD.cmd` after it.

> **To type a command in another folder on Windows**, open that folder in File Explorer, click the address bar, type `cmd` and press Enter. The guide says each time which folder a command belongs in.

If you have never used Claude Code on this computer, run `claude` once and sign in.

## 2. Open the dashboard

On Windows, the line above has done this. The next time, double-click `START-DASHBOARD.cmd` in the folder `AUTOPILOT`. On macOS or Linux:

```bash
./START-DASHBOARD.sh
```

Your browser opens [http://127.0.0.1:4317](http://127.0.0.1:4317) by itself. The dashboard runs on your computer and answers only to it. It goes on when you close its windows. To stop it, double-click `STOP-DASHBOARD.cmd`, or run `./STOP-DASHBOARD.sh`.

> **On Windows, type `pnpm` commands in Command Prompt.** PowerShell may refuse them with "running scripts is disabled on this system". If you want to stay in PowerShell, write `pnpm.cmd` in place of `pnpm`.
>
> **On macOS or Linux, if the terminal says `command not found: pnpm`**, write `corepack pnpm` in place of `pnpm`.

## 3. Add the practice folder

1. Find **Getting started** at the top of the page. If you do not see it, press **Fly** in the menu at the side or at the bottom.
2. Under **Add the calculator sample**, press **Add it**.

This makes a folder named `AUTOPILOT-samples` in your home folder. Inside it is a small project of its own: notes about a calculator, and no code yet. The Fly bar at the top is now filled in for you. You may also see a card for AUTOPILOT itself. Leave it alone for now.

## 4. Press Fire

One press runs {{firings}} firing. A firing is one attempt at one task, from reading the folder to a commit. The line under the Fly bar names each step, and at the end it says what was made and in which folder.

Press **Fire** again for the next task. When there is a page, open `index.html` in that folder. If there is none yet, press Fire once more. When the calculator works, you are done.

When we recorded this, the first firing wrote the tests and the logic, and the second built the page with the keys. All five firings together cost $3.60 at list price. [Read what happened in each one](../CASE-STUDIES/calculator-five-firings.md), including what went wrong. Your run will differ.

On a subscription you do not pay that amount. It shows how much of your plan's usage the flight took.

> **Want to look around without using any of your plan?** Run `pnpm dashboard:flight`. It plays a scripted flight and needs no Claude account.

## What you get

- **A commit, or nothing.** If the tests fail, the change is undone. A project without any checks still gets commits, but they are marked `unchecked`: nothing tested them.
- **A separate branch.** Flights commit to `autopilot/flight` and never touch your main branch. You decide when to [merge](landing.md).
- **A record.** Click the name of the project and find **Flight log**: it shows the cost, the model and the test result of every firing.

Do not like it? [Stop and undo](stop-undo.md) takes a minute.

## Fly your own project

[This page](own-project.md) gets a folder of yours ready and flies it once.

Start with a project that has tests. They are how AUTOPILOT knows whether its work is good, so weak tests mean weak checks. And start with code you have a backup of: read [what the guard does not cover](guard.md#what-the-guard-is-not) first.
