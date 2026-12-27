<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# When something is wrong

Start with the doctor. It changes nothing, and every line that starts with `[!!]` says what to do:

```bash
pnpm dashboard:doctor
pnpm dashboard:doctor "/path/to/your/project"
```

## The dashboard does not open

**"Port 4317 is already used by another program."** Close that program, or start on another port. The message prints the exact line for your terminal.

**"Another AUTOPILOT dashboard already answers on port 4317."** One is already running: open `http://127.0.0.1:4317`. To replace it, for example after an update, run `pnpm dashboard:restart`.

**"The dashboard stopped while it was starting."** The line under it is the reason. The whole log is in `.autopilot-run/dashboard.log`, in the AUTOPILOT folder.

**The page was open and stopped answering.** Run `pnpm dashboard:start`. A flight that was in the air is a program of its own, and may still be running.

## Fire refuses

A refusal costs nothing. It names one check and what to do.

| It says | Do this |
| --- | --- |
| Claude Code is not on the PATH | Install [Claude Code](https://docs.anthropic.com/en/docs/claude-code), run `claude` once and sign in. If the message stays, run `pnpm dashboard:restart` in a new terminal |
| Claude Code was installed through npm (Windows) | Run `claude install`, then `pnpm dashboard:restart` in a new terminal |
| Claude Code is too old | Run `claude update` |
| Files have changes you have not committed | Commit them, or put them aside with `git stash -u`. `git stash pop` brings them back |
| The folder has files that look like secrets | Move them out of the folder, or list them in `.gitignore` and make the first commit yourself |

## A flight ended with nothing to land

**It stopped before it finished any work.** The message names a log file. The reason is at its end.

**The work was put back.** The checks of your project failed, so the commit did not stay. The flight log shows which check. Run the same command yourself: if it fails without AUTOPILOT too, repair that first.

**Your Claude account ran dry.** The flight waits for the reset, or ends and says when to come back. Finished work is kept.

## Landing says no

**"This folder has changes that are not committed."** Commit them, or put them aside with `git stash -u`, then land again.

**There was a conflict.** You and the flight changed the same lines. The merge was undone, and the work is still on its own branch. The message lists the commands to finish by hand.

**"AUTOPILOT can only land into a branch named main or master."** The work is safe on its branch. Merge it yourself, or create `main`.

## "AUTOPILOT cannot read its database"

Your projects and their git history are not affected. If the message stays, bring back the newest saved copy:

```bash
pnpm dashboard:stop
pnpm dashboard:restore latest
pnpm dashboard:start
```

## The numbers look wrong

The dollars are list prices, for comparing one flight with another. On a subscription they are not a bill. [More about cost](models.md#what-one-firing-may-spend).

## It is still wrong

Open an issue at [github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/issues) with the line that starts with `[!!]` or the message you saw. Read a log before you paste it: it can hold the names of your files and folders. For a security problem, follow [the security policy](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/blob/main/.github/SECURITY.md) instead of an issue.
