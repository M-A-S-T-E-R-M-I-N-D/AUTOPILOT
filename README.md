<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/goggles-mark-dark.svg">
    <img src="docs/brand/goggles-mark-light.svg" alt="AUTOPILOT — aviator goggles mark" width="72" height="72">
  </picture>
</p>

# AUTOPILOT

<p align="center">
  <a href="https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/actions/workflows/ci.yml"><img src="https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/actions/workflows/ci.yml/badge.svg" alt="Continuous integration status"></a>
  <a href="https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/releases"><img src="https://img.shields.io/github/v/release/M-A-S-T-E-R-M-I-N-D/AUTOPILOT?include_prereleases&label=release&color=orange" alt="Latest release (public beta)"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="Licence: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A522.23.2-brightgreen" alt="Requires Node 22.23.2 or newer">
  <a href="https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/discussions"><img src="https://img.shields.io/badge/discussions-welcome-blueviolet" alt="Discussions are open"></a>
</p>

**AUTOPILOT works on a project while you do something else: it picks one task, does it, runs your project's own
checks, and keeps the change only if they pass.**

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/screens/first-flight-still.png">
  <img src="docs/screens/first-flight.png" alt="A first flight, sped up: the bar names each stage, from getting ready to running the checks, and at the end says what was made and in which folder">
</picture>

_A real first flight on the calculator sample in this repository, sped up. From Fire to the finished change it took
4 minutes 17 seconds._

**You need** [Git](https://git-scm.com/downloads), [Node](https://nodejs.org/) 22.23.2 or newer, and
[Claude Code](https://docs.anthropic.com/en/docs/claude-code) 2.1.345 or newer (`claude update`), signed in. On Windows,
Claude Code must not be the npm copy: `claude install` changes it. Keep 5 GB of the disk free.

**On Windows**, press Start, type `cmd`, press Enter, and paste this line:

```bat
git clone https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT.git && cd AUTOPILOT && call SETUP.cmd && START-DASHBOARD.cmd
```

It shows a report and waits for a key before it starts. Next time, open the new folder `AUTOPILOT` in your user folder and
double-click `START-DASHBOARD.cmd`.

**On macOS and Linux:**

```bash
git clone https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT.git && cd AUTOPILOT && ./SETUP.sh && ./START-DASHBOARD.sh
```

The page opens by itself: under **Getting started**, press **Add it** beside _Add the
calculator sample_, then **Fire**.

**How long it takes.** We tried it twice from a fresh clone on one Windows PC that already had Node and a signed-in
Claude Code. From the clone to the finished change: about 7.5 minutes, then about 5.5. The clone came from a copy on
that PC, so your download comes on top.

**What it costs.** AUTOPILOT is free. It works through your own Claude subscription: no API key and no separate bill, but
every flight uses part of your plan's limit. Those two flights used what would be $0.51 and $0.48 at list price. A Pro
plan is fine for a few firings at a time; a firing is one try at one task. The form starts at a ceiling of $10 for each
firing. That is not a price, and a firing can pass it once, by a short extension to save its work. To hold it firmly, set
one total for the whole flight, under the gear beside **Fire** ([how](docs/guide/limits.md)).

**What next.** [Fly your own project](docs/guide/own-project.md) · [see the work and merge it](docs/guide/landing.md) ·
[stop and undo](docs/guide/stop-undo.md) · [when something is wrong](docs/guide/troubleshooting.md) ·
[remove AUTOPILOT](docs/guide/remove.md)

**What a flight never does**

- It never pushes, and never merges into your main branch. Its commits wait on a branch of their own. **Landing** is your
  click, on the page of the project: it merges them, and pushes if the repository has an `origin`. Only `pnpm dashboard:watch`, a separate command
  that you start yourself, lands without asking.
- It never calls failed checks a success: that change is undone. A project without checks gets commits marked
  `unchecked`.
- It never sends your code to us. There is no AUTOPILOT server and no analytics. Your code goes to the model provider
  you choose.

Author / brand: **1337 · REL AZEUS · MΔSTERMIND** · Licence: **Apache-2.0** · No private data,
ever. Built on the shoulders of 495 open-source projects — [`THANKS.md`](THANKS.md) and
[`docs/THIRD-PARTY-LICENSES.md`](docs/THIRD-PARTY-LICENSES.md).

> [!WARNING]
> **Public beta, before 1.0 — on purpose.** Beta since v0.58.0: the fleet has flown itself,
> unattended, through its own release ritual, and the evidence is public
> ([`RELEASING.md`](docs/RELEASING.md) names the bar). APIs, the store schema and the flight rituals may
> change between `0.x` releases without migration paths. An autonomous agent that edits repos is
> powerful: run it against code you have backups of. Every commit needs a DCO sign-off, pull
> requests merge only through the gated review ritual, and dependency- or security-sensitive
> changes always queue for a human — see [`SECURITY.md`](.github/SECURITY.md) and
> [`GOVERNANCE.md`](.github/GOVERNANCE.md). Provided **as is** (Apache-2.0 §7): whoever flies it
> does so at their own risk and judgment. 1.0.0 ships at the public-launch milestone
> ([`RELEASING.md`](docs/RELEASING.md)).

## Who this is for

| You are…                       | What you get                                                                                                    | Start here                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **a developer with a repo**    | an agent that ships small, gated, reversible changes while you do something else                                 | the command above, then        [Lock on · Lucky · Fire](#lock-on--lucky--fire)                               |
| **a contributor**              | a codebase that states its laws, a board of claimable work, and a claim contract that protects your claim        | [`CONTRIBUTING.md`](.github/CONTRIBUTING.md) · [good first issues](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) |
| **a researcher or data person** | per-firing telemetry — gate verdict, durations, tokens, cost, reverts — published as a living paper, failures included | [`docs/SELF-STUDY/PAPER.md`](docs/SELF-STUDY/PAPER.md) · [`docs/SELF-STUDY/DATA-SERIES.md`](docs/SELF-STUDY/DATA-SERIES.md) |
| **a company evaluating it**    | a local-first agent with a written verification contract, Apache-2.0, no AUTOPILOT server and no analytics, no metered agent compute   | [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md)                         |

Anyone with a GitHub account can help: open an issue, file a failure report, or tell the story
of a flight in [Discussions](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/discussions).
Failure reports are first-class here — we publish our own.

## Lock on · Lucky · Fire

**1. Lock on.** Type or browse to a folder: a git repository with
everything committed, or a plain folder, which the first flight makes into one. That is the whole setup: no prompt, no config file, no YAML.

![The Fly bar with a folder locked on, the Lucky button and Fire](docs/screens/lock-on.png)

**2. Lucky (optional).** AUTOPILOT reads *this machine* (CPU, RAM, cores) and *this board*,
sizes a launch the computer can carry, and lists the work that fits the attention you have — an
evening, a day, a week. It only fills the form; the launch stays your click. It needs tasks on the board: on a new
project, just press Fire.

![The Lucky roll: a calibrated plan, and a shortlist of work that fits one evening](docs/screens/lucky.png)

**3. Fire.** One firing is one gated attempt at one task: orient → do → gate → commit, or
revert. Watch the progress, pause or stop at any moment; every dollar and every verdict is
recorded, and the merge to `main` waits for your click.

![A flight underway: one of four firings done, $2.14 used](docs/screens/fire.png)

### What goes in, what comes out

**In:** a folder. A board helps but is optional — on an empty board a
firing picks one useful task itself, and suggests others that wait for your approval.

**Out:** a signed-off commit (DCO) on `autopilot/flight` with its provenance, a METRICS line the engine
cross-checks against git, and a telemetry row. Never a push, never a merge.

```text
feat(checkout): apply stacked discount codes in a deterministic order

Sorts the code list before applying, so two orders of the same codes total
the same; adds the regression test that failed first.

Signed-off-by: Your Name <you@example.com>
Model: claude-sonnet-5
Firing-Prompt-Version: firing-v19
Assisted-by: AUTOPILOT v0.62.0 <https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT>
Harness: claude-cli

METRICS:{"item":"task-1","outcome":"shipped","kind":"feat","sha":"7f3e9c1","completion":"complete","testFirst":true}
```

| firing | item   | gate                                     | cost  | turns | verdict            |
| ------ | ------ | ---------------------------------------- | ----- | ----- | ------------------ |
| 1      | task-1 | typecheck ✓ lint ✓ test ✓ build ✓ (54 s) | $2.14 | 22    | shipped · complete |

### Five firings, from a folder of notes to a calculator

A folder with notes, a key layout and one inbox line — no code — locked on and fired five
times, one firing per press, **$3.60** in all: tests first and the state machine, then the
display and keys, then edge-case tests, its README, and housekeeping. Seventeen acceptance
tests green, 109 lines of logic. The seed is
[`samples/calculator-materials/`](samples/calculator-materials/); the frames, the costs and what
went wrong are in [the case study](docs/CASE-STUDIES/calculator-five-firings.md).

![Five frames of the calculator, one after each firing: no page yet, then 9, then 20, then Error, then 25](docs/screens/calculator-five-firings.png)

## How it works, in 60 seconds

AUTOPILOT's unit of work is a **firing** — one gated attempt at one task:

```mermaid
flowchart LR
  accTitle: How one AUTOPILOT firing works
  accDescr {
    A firing runs in four stages. Work arrives on a board, either added by a
    human or mined by AUTOPILOT itself. The firing orients, picks exactly one
    task, and implements it. The project's own gate then runs typecheck, lint,
    test and build. A green gate commits the work; a red gate reverts it.
    Either outcome is written to a local record holding the cost, the tokens,
    the gate verdict and the commit on HEAD.
  }

  Board["Board<br/>human-added · self-mined"] --> Firing["Firing<br/>orient · pick ONE task · implement"]
  Firing --> Gate{"Gate<br/>typecheck · lint · test · build"}
  Gate -->|"all green"| Commit["Commit"]
  Gate -->|"any red"| Revert["Revert"]
  Commit --> Record[("Record<br/>cost · tokens · verdict · SHA on HEAD")]
  Revert --> Record
```

**How to read this:** a task reaches the **board** either because you added it
or because AUTOPILOT mined it from the repository. One **firing** picks a
single task and implements it. Your project's own **gate** — typecheck, lint,
test, build — then decides: all green and the work is **committed**, anything
red and it is **reverted**. Both endings are written to the same local
**record**, with what the firing cost, how many tokens it spent, how the gate
ruled, and which commit is on HEAD.

- **Failed checks never land.** A firing that fails the gate gets one short turn to repair its commit; still red, it
  is reverted. A project without checks gets commits marked `unchecked`.
- **Fleets parallelise it.** N lanes fly in isolated git worktrees; a self-healing merge ladder
  collects them with zero overwrites.
- **The telemetry cannot flatter itself.** Gate result and commit-on-HEAD are mechanically
  verified, not self-reported — and published in [the living self-study](docs/SELF-STUDY/PAPER.md).
- **Humans keep the human calls.** Dependencies, publicity, spending — anything out of scope
  waits for your approval in the **Keeper**, the dashboard's list of decisions for you.

Every law a firing flies by is written down in [`docs/MASTER-PROMPT.md`](docs/MASTER-PROMPT.md).

## How it differs

|                 | AUTOPILOT                                                                          | Cloud coding agents                | Claude Code alone    |
| --------------- | ---------------------------------------------------------------------------------- | ---------------------------------- | -------------------- |
| First launch    | no prompt — the repo is the mission                                                | a task prompt per run              | a prompt, typed or saved for a schedule |
| Where it runs   | your machine, your subscription, no API key                                        | their cloud, their meter           | your machine, or its cloud |
| Before a commit | your project's checks run; red reverts; none = `unchecked` | tests when asked; a PR to review   | your checks when you ask or set up a hook; you review |
| Git             | additive only — no force-push, no rewrite, never touches `main`; landing is a click | a PR against your branch           | whatever you run     |
| Parallel work   | fleets of worktree lanes with a self-healing merge ladder                          | one task per run                   | subagents and worktrees, you coordinate |
| Telemetry       | every firing, cross-checked against git, published                                 | run logs                           | optional OpenTelemetry of usage and cost; no verdict per task |

The Claude Code column follows [its documentation](https://code.claude.com/docs/en/overview), read on 24 December 2026. AUTOPILOT
runs on Claude Code and adds what happens around a task: which one to take, your checks, and then a commit or an undo.

## Can it hurt my repo?

The first question anyone should ask an agent that edits code.

1. **Backup before first touch** — locking on marks the state of your repository with two git tags before any
   flight: MYTH, the untouched original, and LEGACY, the point to return to
   ([ADR-0003](docs/adr/0003-myth-legacy-flight-branch-backup-ritual.md)).
2. **Everything is a git commit** — no force-pushes, no history rewrites. A firing cannot send:
   the guard refuses `git push` and every GitHub CLI command that writes. Undo is always
   `git revert --no-edit <sha>`.
3. **No gate is not green** — the project's own checks judge every commit, and a red one is
   reverted. A project with no checks can fly, but its commits are marked `unchecked` and never
   count as shipped; `pnpm dashboard:doctor <folder>` tells you beforehand. Gate *durations* are
   recorded too, because we learned the hard way that "green" alone can lie
   ([the silent-gate evaluation](docs/EVALUATION-2026-08-27-silent-gate.md)).
4. **Landing is your click** — flights work on a flight branch; merging to `main` is explicit.
   If the repository has an `origin`, landing also pushes the merged branch there.
   Your folder is switched to the branch `autopilot/flight` and stays there; `git switch main`
   goes back. The one exception is `pnpm dashboard:watch`, which lands finished work by itself.
5. **Containment is seatbelts, not a cage — we say so plainly.** Flights run in isolated
   worktrees behind a guard that blocks and logs escape attempts, but a shell step is not a
   kernel sandbox. Full analysis: [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md) ·
   [`docs/FLIGHT-CONTAINMENT.md`](docs/FLIGHT-CONTAINMENT.md).
6. **Nothing phones home** — there is no AUTOPILOT server, and telemetry is a local SQLite file.
   What does go out: prompts and code, to the model provider you choose; a check of this
   repository's tags on GitHub, for the update banner; the GitHub features you use; whatever
   pages a flight looks up; your project's own checks, if they use the network (for a plain HTML
   site AUTOPILOT downloads two npm tools, and one of them opens the links on your pages); and the OpenTelemetry exporter, dormant unless *you* set
   `OTEL_EXPORTER_OTLP_ENDPOINT`.

## It builds itself — and you can audit the claim

Most of this repository's commits were shipped by AUTOPILOT's own fleets. The same screen, at
five points in its own history, each earlier frame taken from the README that shipped at that
version, and v0.56.0 in the terminal theme with every effect on:

![The fleet home at v0.10.0, v0.21.0, v0.42.0, v0.49.0 and v0.56.0 in the terminal theme, side by side](docs/screens/evolution.png)

```bash
git log --format=%B | grep -c "Firing-Prompt-Version"   # commits carrying the fleet's trailer
pnpm self-study:update                                   # regenerate the paper from local telemetry
```

Every firing, gate verdict, ship, revert and dollar is recorded and published in
[the living self-study paper](docs/SELF-STUDY/PAPER.md) — including the failures
([case studies](docs/CASE-STUDIES/) · [dated evaluations](docs/)). Every number there carries the
software version, the model id and the date it was measured. No claims without a paper trail.

## Status

Current version **0.62.0** — see [`CHANGELOG.md`](CHANGELOG.md). Built milestone by milestone;
the honest, checked-against-the-code state of every milestone, the quarterly plan, the risks and
what is deliberately not started yet all live in **[`docs/ROADMAP.md`](docs/ROADMAP.md)**.

<!-- STATUS:FACTS:START -->
_Living status, as of v0.62.0 (released 2026-12-28): about 1020 test files · 137 mutation configs at a 100% break threshold · 15 anomaly kinds on the Health panel · 91 rows in the failure doctrine · firing prompt `firing-v19` · Node ≥ 22.23.2 · epics: 8 shipped, 20 active, 2 draft. Regenerated by `pnpm docs:status`; `docs:status-check` fails CI when it drifts. Recorded firings live in the self-study paper, which the fleet regenerates at every flight end._
<!-- STATUS:FACTS:END -->

| Milestone                                               | State                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| M0–M4 foundations · engine · onboarding · dashboard · reactivity | shipped (`v0.6.0` → `v0.33.0`)                            |
| M5 control & approvals                                   | mostly shipped — open: task edit, impact preview (the versions screen shipped) |
| M6–M9 efficiency · fleets & multi-project · harness & security · packaging | in progress, each with named gaps                |
| M10–M13 the pool · GitHub mode · the cockpit · published evidence | in progress; evidence largely shipped                     |
| M14 providers & models                                   | in progress — Codex CLI, Gemini CLI and Ollama adapters, endpoint/Bedrock/Vertex auth, an engine picker per launch (epic 0036), tested on recorded or hand-written output and not yet flown with a real login; Copilot CLI unstarted |
| M15–M16 benchmarks & standing · adjacent modes          | not started — the next frontier                                 |

## What it is bad at today

- **It is a 0.x beta**: APIs, schema and rituals still change between releases — beta names the
  evidence behind the product, not a stability promise; that promise is 1.0's.
- **Quota-bound, and Pro stalls fast**: a 96-attempt, 3-day sample burned ~524M cache-read
  tokens — ~5.5M/firing, in line with the per-firing average [RESEARCH-LIBRARY's cost
  anatomy](docs/RESEARCH-LIBRARY.md) already measured. A Pro seat's quota refills slower than
  that rate drains it; **Max is the realistic tier for a flight left running unattended**
  overnight or over a weekend.
- **Single-subject evidence**: the self-study measures AUTOPILOT flying *its own* repo; nothing
  here proves it performs the same on yours
  ([threats to validity](docs/SELF-STUDY/PAPER.md#6-threats-to-validity)).
- **No external benchmark score yet** — and we will not quote one we have not run. The plan for
  earning one is in [the roadmap](docs/ROADMAP.md).
- **Not a kernel sandbox** (see above) — run it on code you have backups of.

## Start here, step by step

The same start as above.

1. **Set up** — Windows: double-click `SETUP.cmd` · macOS/Linux: `./SETUP.sh` · already have
   Node ≥ 22.23.2: `npm install -g pnpm`, then `pnpm run setup`. It prints a doctor report; anything
   not `[OK]` prints its own fix.
2. **Log in once** with `claude` (your Claude subscription — no API key; see
   [Connecting your Claude account](#connecting-your-claude-account)).
3. **Open the control panel** — Windows: double-click `START-DASHBOARD.cmd` · macOS/Linux: `./START-DASHBOARD.sh` · in
   a terminal: `pnpm dashboard:start`. The page opens at <http://127.0.0.1:4317> (localhost only).
4. **Fly your first mission** — in the dashboard, open **Getting started** and press **Add it**
   under *Add the calculator sample*. It copies a folder of notes, with no code in it, to
   `AUTOPILOT-samples/` in your home folder, as a git repository of its own, and fills the Fly
   bar. Press **Fire**. One press is one firing, and one firing does one task. Our two latest took
   about $0.50 each at list price. Press Fire again for the next task, then open `index.html` in
   the folder that the page names. An earlier run of five firings, to a finished calculator, took
   $3.60 ([case study](docs/CASE-STUDIES/calculator-five-firings.md)). Prefer to spend nothing yet?
   `pnpm dashboard:flight` flies a scripted **$0 demo** and needs no Claude account.
5. **Stop it** — the dashboard keeps running when you close its windows. Windows: double-click `STOP-DASHBOARD.cmd` ·
   macOS/Linux: `./STOP-DASHBOARD.sh`.

On Windows, type the `pnpm` and `npm` commands in **Command Prompt**. PowerShell may refuse to run them; there, write `pnpm.cmd` and `npm.cmd`.

[The user guide](docs/guide/index.md) has a short page for each step. [`docs/README.md`](docs/README.md) is the full
documentation index.

## The dashboard

![The fleet home: the Fly bar, the totals, live work, and every project as a card](docs/screens/fleet-dark.png)

Three themes (dark · light · terminal) with a whole-design hue control, full English/עברית
localisation with a real RTL layout, and one settings gear for text size, font, spacing and
motion. One project's cockpit — the live firing beside landing, console, this round and the next
release, then the board as columns, the Keeper, the plan editor, the docs reader and the data:

![A project page: the live firing, its operational stack, and the board](docs/screens/project-dark.png)

<details>
<summary>For developers — the toolbox</summary>

```bash
pnpm run verify         # the full gate: typecheck · lint · format · test (≥80% cov) · build · secret/PII/SPDX scans
pnpm run mutation       # optional, slow: 137 Stryker mutation-testing runs (nightly in CI as six shards)
pnpm dashboard:status   # running | stopped | stale   · dashboard:doctor for the checks · dashboard:stop to stop
pnpm dashboard:watch <folder>   # keeps flying this project and MERGES its finished work, until Ctrl+C
                                # without a folder: EVERY project you added. A merge is pushed if there is an origin
```

Start, stop, restart, status, watch and keepalive have a double-click twin for Windows
(`START-DASHBOARD.cmd`, …) and a `./*.sh` twin for macOS/Linux. Demo seeds live in `scripts/launchers/`.

```text
packages/
  engine/        the gated autonomous loop (resilience · telemetry · firing · loop + adapters)
  onboarding/    folder-lock backup ritual · gate auto-detection · content-hash project index
  store/         SQLite schema + migrations (projects · events · metrics · tasks · versions · index)
  tokens/        design tokens + dark/light/terminal themes (OKLCH, WCAG-verified)
  mcp/           control-as-MCP (the dashboard's own verbs) + a retrieval descriptor
apps/
  dashboard/     the localhost control panel (server + shell + lifecycle control)
docs/            vision · plan · research · evidence   ->  see docs/README.md
INBOX/           drop a note here for the next firing to read   ->  see INBOX/README.md
scripts/ci/      the CI validators (secret-scan · SPDX · bundle-size · npx-smoke · doc links · …)
```

</details>

<a id="connecting-your-claude-account"></a>

<details>
<summary>Connecting your Claude account</summary>

AUTOPILOT flies through your **local Claude Code CLI**, so it uses whatever that CLI is
authenticated with — your Claude subscription by default, no API key, no per-token bill.

- **Subscription (default)** — Pro / Max / Team / Enterprise. Run `claude` and complete `/login`.
- **Subscription, headless** — run `claude setup-token`, then in **Connect** choose
  **Subscription token (headless)** and paste it.
- **API key** (pay-per-token) — in **Connect** choose **API key** and paste it. A key in your
  environment is ignored.
- **Compatible endpoint, Amazon Bedrock or Google Vertex AI** — the same CLI, sent to another
  backend: an Anthropic-compatible gateway or local server (its base URL, and a token if it needs
  one), your AWS account (your AWS credentials; the region is optional) or your Google Cloud
  project (`gcloud auth application-default login`). Choose one in the Connect popover.

AUTOPILOT strips a stray `ANTHROPIC_API_KEY` from the spawned environment in subscription mode,
so a key left in your shell cannot silently bill your account. The dashboard's Connect popover
manages both the Claude and the GitHub connection.

</details>

<details>
<summary>Talking to a live flight, and telemetry</summary>

Drop a file into [`INBOX/`](INBOX/README.md) and the next firing reads it, fresh, as optional
context; it is triaged into a queued board task and archived.

Every firing is captured as an un-fakeable `FiringRecord` (git-cross-checked self-report — model,
tokens, cost, gate result, tests delta) in SQLite.
[`packages/engine/src/otlp.ts`](packages/engine/src/otlp.ts) reshapes that record into an
[OTLP/HTTP JSON](https://opentelemetry.io/docs/specs/otlp/) trace — `gen_ai.*` and `autopilot.*`
attributes — exported only once you set an endpoint:

```bash
export OTEL_EXPORTER_OTLP_ENDPOINT="http://localhost:4318"
export OTEL_EXPORTER_OTLP_HEADERS="api-key=..."               # optional
```

Export is best-effort: a collector outage logs a warning and never fails a flight.

</details>

## Contributing & standards

Every change is gated (typecheck · lint · test ≥80% · build) and follows
[Conventional Commits](https://www.conventionalcommits.org) with DCO sign-off; Apache-2.0 with
per-file SPDX. Start with [`CONTRIBUTING.md`](.github/CONTRIBUTING.md), then
[`CODE_OF_CONDUCT.md`](.github/CODE_OF_CONDUCT.md), [`SECURITY.md`](.github/SECURITY.md),
[`GOVERNANCE.md`](.github/GOVERNANCE.md) and [`RELEASING.md`](docs/RELEASING.md). The engineering
laws live in [`docs/PATTERNS-AND-STANDARDS.md`](docs/PATTERNS-AND-STANDARDS.md) and
[`docs/ENGINEERING-DOCTRINE.md`](docs/ENGINEERING-DOCTRINE.md).

## How to cite

Using AUTOPILOT in research or a derivative project? [`CITATION.cff`](CITATION.cff) powers
GitHub's "Cite this repository" button; the same metadata as plain text:

<!-- HOW-TO-CITE:START -->
_Generated by `pnpm citation:update` from `package.json` + `CHANGELOG.md` — the same values [`CITATION.cff`](CITATION.cff) uses for GitHub's native "Cite this repository" button, so neither drifts from the other._

**BibTeX**

```bibtex
@software{autopilot_2026,
  author  = {1337 · REL AZEUS · MΔSTERMIND},
  title   = {{AUTOPILOT}},
  url     = {https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT},
  version = {0.62.0},
  year    = {2026}
}
```

**APA**

1337 · REL AZEUS · MΔSTERMIND. (2026). *AUTOPILOT* (Version 0.62.0) [Computer software]. https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT

**IEEE**

1337 · REL AZEUS · MΔSTERMIND, "AUTOPILOT," Version 0.62.0, 2026. [Online]. Available: https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT
<!-- HOW-TO-CITE:END -->

## If it flew for you

Star the repository — at zero marketing, stars are how GitHub decides who else discovers this.
Found a bug, or watched a flight do something interesting?
[Open an issue](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/issues) or
[tell the story in Discussions](https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/discussions).

Want to credit it in your own project? [`docs/BADGE.md`](docs/BADGE.md) has a snippet to paste —
offered, never forced; nothing here ever edits a README on your behalf.
