<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Models and cost

AUTOPILOT flies on your own Claude subscription. You set a limit for each firing, and it picks a model that suits the task.

## Which model flies

| Kind of task | Model |
| --- | --- |
{{routes}}

A task keeps its model from one firing to the next. The split between two models is deliberate: it lets us compare them on real work.

If the model you asked for is not available, Claude Code may answer with another one. The flight log shows the model that really answered.

## What one firing may spend

The Fly bar starts at {{budget}} per firing. That is the limit for Sonnet, and it is adjusted for the price of each model:

| Model | Limit when the Fly bar says {{budget}} |
| --- | --- |
{{caps}}

So a firing on a more expensive model can cost more than the number you typed. To hold a whole flight to one sum, use **Stop at total $**.

These are list prices. On a subscription they are not a bill: they measure how much of your plan a firing used. With an API key they are close to what you pay.

> **Use a Max plan for long flights.** A Pro plan refills more slowly than a long flight uses it, by our own measurements. Pro is fine for a few firings at a time.

## Set limits for one project

Each project has a page of standing instructions, called its SOUL. Three lines in it change how that project flies:

| Line | What it does |
| --- | --- |
| `Model: sonnet` | Always use this model here |
| `Budget: $5` | Lower the limit for each firing |
| `Turns: 60` | Lower the number of steps a firing may take |

The budget and turn lines can only lower a limit, never raise it. The other lines are in the [Reference](reference.md#lines-for-one-project).

## Models you can name

A short name always means the newest model of its family. A full name never changes.

| Model | Name to use |
| --- | --- |
{{models}}

A model that is missing here still works: any other name is passed to Claude Code as you wrote it.

## Other ways to connect

- **API key.** Set `ANTHROPIC_API_KEY` and choose the API key in the dashboard's Connect panel. You then pay per use.
- **Amazon Bedrock, Google Vertex AI, or a compatible server.** Choose it in the same panel.
- **Codex and Gemini.** Built, but tested only on recorded or hand-written output. Neither has flown with a real sign-in yet.

In subscription mode AUTOPILOT ignores an API key left in your environment, so it cannot bill you by accident.
