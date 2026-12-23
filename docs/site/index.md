<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Your first flight

Point AUTOPILOT at a folder and press Fire. It picks one useful task, does it, runs your own tests, and commits only if they pass.

This page takes you from nothing to a first commit, in a practice folder and not in your own code.

## What you need

- Git.
- Node {{node}} or newer.
- Claude Code {{claudeCode}} or newer, signed in. A Claude subscription is enough; you do not need an API key.

The setup script checks these and tells you how to fix what is missing.

## 1. Set up

On macOS or Linux:

```bash
git clone https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT.git
cd AUTOPILOT
./SETUP.sh
```

On Windows, clone the same way, then double-click `SETUP.cmd` in the folder.

If you have never used Claude Code on this computer, run `claude` once and sign in.

## 2. Open the dashboard

```bash
pnpm dashboard:start
```

Then open [http://127.0.0.1:4317](http://127.0.0.1:4317). The dashboard runs on your computer and answers only to it.

## 3. Add the practice folder

1. Open **Getting started**.
2. Under **Add the calculator sample**, press **Add it**.

This makes a folder named `AUTOPILOT-samples` in your home folder. Inside it is a small project of its own: notes about a calculator, and no code yet. The Fly bar at the top is now filled in for you.

## 4. Press Fire

One press runs {{firings}} firing. A firing is one attempt at one task, from reading the folder to a commit.

When we recorded this, the first firing wrote the tests and the logic, and the second built the page with the keys. All five firings together cost $3.60 at list price. [Read what happened in each one](../CASE-STUDIES/calculator-five-firings.md), including what went wrong. Your run will differ.

On a subscription you do not pay that amount. It shows how much of your plan's usage the flight took.

> **Want to look around without using any of your plan?** Run `pnpm dashboard:flight`. It plays a scripted flight and needs no Claude account.

## What you get

- **A commit, or nothing.** If the tests fail, the change is undone.
- **A separate branch.** Flights never touch your main branch. You decide when to merge, under **Landing**.
- **A record.** The flight log shows the cost, the model and the test result of every firing.

To undo a commit you do not like, run `git revert` with its number, as with any other commit.

## Fly your own project

Type the path of your project into the Fly bar and press Fire. Before the first flight AUTOPILOT saves a backup point in the project's git history.

Start with a project that has tests. They are how AUTOPILOT knows whether its work is good, so weak tests mean weak checks. And start with code you have a backup of: read [what the guard does not cover](guard.md#what-the-guard-is-not) first.
