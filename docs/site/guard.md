<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# How the guard works

A small program looks at the model's tool calls before they run. If a call breaks a rule, it is refused and written to the flight log.

The model cannot argue with the guard. The guard is ordinary code, not another prompt, and it runs outside the conversation.

## The check before every takeoff

A guard is only useful if it is really switched on. So before each flight, AUTOPILOT asks your own copy of Claude Code to do two forbidden but harmless things: read a file outside the project, and open that same file from the command line.

- Both refused: the flight starts.
- Either one allowed: the flight does not start.
- No clear answer: it asks once more, then does not start.

When we measured it, this took about ten seconds and cost about a cent at list price. It can never use more than {{proofTurns}} turns or {{proofBudget}} per try. That cost is not counted in the flight's budget.

If you have reached your plan's usage limit, the check cannot run, so the flight does not start. Try again after the limit resets.

## What it refuses

| In the log | What was refused |
| --- | --- |
{{refusals}}

A refusal is not a failure. The model sees the reason and usually finds another way. Many refusals in one flight are worth a look, because the task may need something outside the folder.

## If the guard itself breaks

The answer is no. If the guard crashes, is missing, or takes longer than {{guardTimeout}} seconds, the call is blocked. A project cannot switch the guard off through its own Claude Code settings.

## What the guard is not

It is a seat belt, not a locked room.

- It reads the text of a command. Code that the flight runs, a script it wrote or a line for `node -e`, can do things the guard never sees, and so can a path that is hidden in a variable or behind a link.
- The takeoff check does not test web fetches or PowerShell.
- It has been measured on Claude Code only, not in a real flight on Codex or Gemini.
- A rule set by your organisation in Claude Code can still switch it off.

So keep a backup, and do not fly on a computer that holds secrets you could not afford to lose. The full list of risks, with what we measured, is in the [threat model](../THREAT-MODEL.md).
