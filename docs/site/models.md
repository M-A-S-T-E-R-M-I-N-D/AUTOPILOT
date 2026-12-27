<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Models and cost

AUTOPILOT flies on your own Claude subscription. You set a limit for each firing, and it picks the model for each task.

## Which model flies

| Kind of task | It chooses between |
| --- | --- |
{{routes}}

In a new project, AUTOPILOT first compares them on your own work: it flies each model in turn until each has {{tryFirings}} firings on that kind of task. **So one of your first firings may fly on fable, the most expensive one.** After that, most tasks go to the model that costs least for each finished commit, among those that finish about as often as the best. One task in {{watchOneIn}} still goes to another model, to keep comparing.

To choose the model yourself from the first firing, [add the line `Model: sonnet`](#set-limits-for-one-project) to the project.

If the model you asked for is not available, Claude Code may answer with another one. The flight log shows the model that really answered.

## What one firing may spend

The Fly bar starts at {{budget}} per firing. Every model stops there. If it stops with work that is not saved yet, it gets one short extension to finish and save it, and a more expensive model gets more for that:

| Model | The most one firing may use when the Fly bar says {{budget}} |
| --- | --- |
{{caps}}

To hold a whole flight to one sum, extensions and reviews included, [set its total](limits.md#limit-one-flight-by-its-total).

Not counted: short checks around a flight, such as sorting the task list. The limit for one firing also leaves out the review of its commit, which may use up to $0.50; a total counts it. Codex and Gemini do not report a price, so neither limit can stop them.

These are list prices. On a subscription they are not a bill: they measure how much of your plan a firing used. With an API key they are close to what you pay.

> **Use a Max plan for long flights.** A Pro plan refills more slowly than a long flight uses it, by our own measurements. Pro is fine for a few firings at a time.

## Set limits for one project

Each project has a page of standing instructions, called its SOUL. Three lines in it change how that project flies ([how to add one](limits.md#limit-one-project-for-good)):

| Line | What it does |
| --- | --- |
| `Model: sonnet` | Always use this model here |
| `Budget: $5` | Lower the limit for each firing. The extension above comes on top |
| `Turns: 60` | Lower the number of steps a firing may take |

The budget and turn lines can only lower a limit, never raise it. The other lines are in the [Reference](reference.md#lines-for-one-project).

## Models you can name

A short name always means the newest model of its family. A full name never changes.

| Model | Name to use |
| --- | --- |
{{models}}

A model that is missing here still works: any other name is passed to Claude Code as you wrote it.

## Other ways to connect

- **API key.** Open **Connect**, choose **API key**, paste the key and press **Save & verify**. It is stored on this computer only, and you then pay per use. A key in your environment is ignored.
- **Amazon Bedrock, Google Vertex AI, or a compatible server.** Choose it in the same panel.
- **Codex and Gemini.** Choose one under **Engine**, behind the gear in the Fly bar, and name its model. Built, but tested only on recorded or hand-written output. Neither has flown with a real sign-in yet.

In subscription mode AUTOPILOT ignores an API key left in your environment, so it cannot bill you by accident.
