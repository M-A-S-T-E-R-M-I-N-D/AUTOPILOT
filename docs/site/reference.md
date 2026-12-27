<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Reference

Every command and every setting. This page is made from the code, so it matches the version it came with.

You need very little of it. The dashboard can do almost everything, and every setting has a working default.

## Commands for every day

Run them in the AUTOPILOT folder. A part in square brackets can be left out.

| Command | What it does |
| --- | --- |
{{commands_everyday}}

## Commands that fly

| Command | What it does |
| --- | --- |
{{commands_flying}}

## Upkeep

| Command | What it does |
| --- | --- |
{{commands_upkeep}}

## Lines for one project

Write a line in the project's SOUL, its page of standing instructions. It must stand on a line of its own.

| Line | What it does |
| --- | --- |
{{soulLines}}

`Internet: off` removes the web tools. It does not cut the connection: a command such as `curl`, or a script, can still reach the internet.

## Settings

Settings are environment variables. Set them in the terminal before you start the dashboard, because a flight takes them from the dashboard that started it. In PowerShell:

```powershell
$env:AUTOPILOT_MAX_CONCURRENT_FLIGHTS = '1'
pnpm.cmd dashboard:restart
```

In bash or zsh:

```bash
AUTOPILOT_MAX_CONCURRENT_FLIGHTS=1 pnpm dashboard:restart
```

A name that ends in `_MS` takes milliseconds: `60000` is one minute.

### Models

| Setting | What it does |
| --- | --- |
{{settings_models}}

### Limits

| Setting | What it does |
| --- | --- |
{{settings_limits}}

### The dashboard

| Setting | What it does |
| --- | --- |
{{settings_dashboard}}

### GitHub and credit

| Setting | What it does |
| --- | --- |
{{settings_github}}

## What the guard refuses

The list is on its own page: [How the guard works](guard.md#what-it-refuses).
