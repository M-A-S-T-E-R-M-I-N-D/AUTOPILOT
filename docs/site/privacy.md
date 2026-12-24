<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# What leaves your computer

There is no AUTOPILOT server, no account and no analytics. The dashboard answers only to your own computer, and its data is one file on your disk.

## What goes out

| To | What | When |
| --- | --- | --- |
| Your model provider | The prompts, and whatever the model reads of your code | In every flight |
| GitHub | A question for the newest version of AUTOPILOT | While the dashboard runs, for the update notice |
| GitHub | What you ask for: landing pushes the merged branch if the project has an `origin`, and the GitHub panels read issues and pull requests | When you use them, or while `pnpm dashboard:watch` runs, which lands by itself |
| GitHub | A public claim, in your name, on a task of AUTOPILOT itself | Only if you agreed to automatic contributions |
| Web pages | The address of a page that a flight looks up | When a task needs it |
| npm, and the links on your pages | For a plain HTML project, AUTOPILOT picks two checks that npm downloads. One of them opens every link on your pages | At each check of such a project |
| Your own server for traces | The timing of the firings | Only if you set `OTEL_EXPORTER_OTLP_ENDPOINT` |

The checks of your own project run as they are. If they use the network, so does a flight.

## What stays

- Your code, the tasks, the flight log and the costs.
- The key or token you enter under **Connect**. It is kept in a file in the AUTOPILOT folder, and only the calls to your provider use it.

What the provider may do with prompts depends on your plan with it, not on AUTOPILOT.

## What a flight may not send

A flight cannot run `git push` or a GitHub command that writes: [the guard](guard.md) refuses them. The guard reads commands, and it is not a locked room, so do not fly on a computer with secrets you could not afford to lose.
