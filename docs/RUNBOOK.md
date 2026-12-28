<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# AUTOPILOT — operations runbook

Every failure mode below has actually happened during development and, until now, the recovery
path lived only in operator memory. This is the write-down: what broke, how to tell, how to fix
it without losing data. Cross-referenced from [README.md](README.md).

**Ground truth paths** (all git-ignored, all under the flown workspace):

| Path | What it is |
|---|---|
| `.autopilot/autopilot.db` (+ `-wal` / `-shm`) | The SQLite telemetry store (WAL mode). `AUTOPILOT_DB` overrides. |
| `.autopilot/backups/` | Rotated snapshots (`autopilot-<ISO-stamp>.db`), newest kept, oldest pruned. |
| `.autopilot/engine-<projectId>.lock` | Per-project single-flight instance lock (one flight/loop at a time per project). |
| `.autopilot/flight.log` | A flight's captured stdout+stderr. |
| `.autopilot-run/dashboard.json` | Dashboard control state: `{pid, port, startedAt}`. |
| `.autopilot-run/dashboard.log` | Detached dashboard server's stdout+stderr. |

## 1. Dashboard lifecycle (happy path)

Use the CLI, not raw `node`/`kill` — it owns the state file and does the stale-pid check for you:

| Command | Does |
|---|---|
| `pnpm dashboard:start` / `START-DASHBOARD.cmd` / `./START-DASHBOARD.sh` | Build, then spawn the server detached, wait for `/api/health`, open the browser. |
| `pnpm dashboard:status` / `STATUS-DASHBOARD.cmd` / `./STATUS-DASHBOARD.sh` | Report `running (pid …) → url` / `stopped` / `stale`, then run `doctor`. |
| `pnpm dashboard:stop` / `STOP-DASHBOARD.cmd` / `./STOP-DASHBOARD.sh` | `SIGTERM` the recorded server, wait until it is gone, clear the state file. |
| `pnpm dashboard:restart` / `RESTART-DASHBOARD.cmd` / `./RESTART-DASHBOARD.sh` | Rebuild, then stop + start. |
| `pnpm dashboard:watch` / `WATCH-DASHBOARD.cmd` / `./WATCH-DASHBOARD.sh` | Build, then run the RING-0 supervisor in the foreground: it restarts the dashboard, keeps flying, and lands finished work without asking (a merge, pushed if there is an `origin`). Without a folder it does so for every project you added; optional project, firing, and budget arguments pass through. |
| `pnpm dashboard:keepalive` / `KEEPALIVE-DASHBOARD.cmd` / `./KEEPALIVE-DASHBOARD.sh` | The server-lifecycle watchdog and nothing else: every 15s, start the dashboard if it is not running. No build, no flights, no landings. Logs to `.autopilot/keepalive.log`. |
| `pnpm dashboard:autostart` / `:off` / `:status` | Register, remove or show the Startup-folder entry that runs the keepalive hidden at your logon (Windows, no admin). Other platforms get the login-item recipe printed. |
| `pnpm dashboard:doctor` | Node version, server-built, state-dir-writable checks. |
| `pnpm dashboard:demo` / `DEMO-DASHBOARD.cmd` | Build, then put three sample repos (TypeScript, Python, Go, under `.autopilot/demo/`) through the real onboarding pipeline into the store, so the Fleet view has projects to show. Their firings stay empty until one flies. Idempotent: a re-run resumes each project. |
| `pnpm dashboard:flight` / `FLY-DASHBOARD.cmd` | Build, then fly the `flight-demo` sample repo for 5 firings through the real engine loop: real commits, a real gate (`node --check`), real telemetry. A scripted agent stands in for `claude`, so no model runs and the cost is $0. |
| `pnpm dashboard:fleet <folder> <lanes> [firings] [budgetUsd]` | Launch an N-lane fleet on a folder, the open board partitioned across the lanes first — see §12. |
| `pnpm dashboard:ci-status` | Latest `gh run list` result per `.github/workflows/*.yml` file — read-only CI-run babysitting, never retries/cancels. |
| `pnpm dashboard:maintenance-sweep` | One read of the founder's routine sweep: dependabot's open PR backlog, doc-freshness drift, the next release's plan verdict, and the CI-run report together — read-only throughout. |
| `pnpm dashboard:taxonomy-seed [--labels-only] [--dry-run]` | **Writes to GitHub.** Stamp the house labels and starter milestones ([GOVERNANCE.md](GOVERNANCE.md)) onto this checkout's GitHub repo. Labels are upserted (`gh label create --force`), so a re-run is harmless, but an existing house label's color and description are overwritten with the seed's. A starter milestone (`Foundations`, `V1`, `Hardening`) is created whenever the repo has none by that title, even when it already has milestones of its own; `--labels-only` skips them. `--dry-run` reads the repo and lists every label and milestone a real run would create or update, writing nothing. An unknown option is refused with exit 1, never ignored. Writes nothing unless the `gh` login is the repo's owner — on an organization-owned repo a personal login reads as a guest. Exits 1 when it declines or any write fails. |
| `pnpm dashboard:owned-work-reconcile [folder]` | Ask GitHub "what is assigned to me?" (`gh issue list --assignee @me`) and reconcile the answer onto the folder's board: every assigned issue becomes a focused, claim-contract-marked `github-<n>` task (one pickup comment on the issue, the first time only); an issue no longer assigned un-focuses its task, never deletes it. An assigned issue the maintainer marked `declined`, `status: awaiting-human` or `status: blocked` is left alone (no task, comment, refocus or release) until the mark is lifted. Idempotent — a second run changes nothing. Every flight runs the same pass at takeoff; this is the on-demand entry ([epic 0033 §3](epics/0033-owned-work.md)). Requires an authenticated `gh`; the current folder when none is given. |
| `pnpm dashboard:fleet-report [folder] [days]` | One repeatable evaluation of the folder's firings over the last `days` (default 7), across every lane: what they worked on (product work, tests, docs, verdict re-checks, convergence-red repairs), how each ended, cost per shipped commit, per lane, per engine and per model. Every summary line gives its group's ship, revert and death rates (`shipped  50%  reverted  25%  died   0%`), a revert being a commit the gate took back. `by engine` names the CLI each firing flew on (`claude`, `codex`, `gemini`), as its firing record says, so a fleet whose lanes fly different CLIs is judged engine by engine; a firing recorded before the record named its engine reads `unrecorded`. When any lane flew off Claude, `demoted lanes` follows it: each lane the gate stopped after two reverted firings in a row, with its engine, model and firings flown (`fleet-2 codex (gpt-5-codex)  demoted after 3 firings, 2 reverted in a row`), or `none`. A firing the account quota killed before it could work reads `died (quota)`: it counts in the totals, the outcomes and its lane, but the engine and model sections (`by engine`, `by model`, `by model and work`) leave it out and say how many firings they left out. A firing whose cost is unknown (a Codex or Gemini lane, whose CLI reports no price, or a run killed before its envelope) is never priced at $0: the cost and the cost per ship count priced firings alone, a group with none prints `-` there, and its line says how many it left out (`unpriced 2`). Then what the convergence gate said after each sync-back — a red on a lane's own commit, a red on a merge, or no verdict; and rung 4's record — how many conflicting sync-backs the merge-escalation agent attempted and resolved, its failures by kind (`agent-failed`, `left-unresolved`, `gate-red`, `commit-failed`) and the latest failure's first line. Last, every lane branch still holding commits the flight branch does not have, with how many (`commits parked on a lane, not on the flight branch`, or `none`) — shipped work that no landing carries while it stays there. Read-only. |
| `pnpm dashboard:vacuum` | Reclaim the FTS5 `project_search` index's freelist (`VACUUM` + `optimize`) on the SQLite store. Rewrites the whole store file, so run it only when no flight/dashboard is mid-transaction on the same store — never wired into `watch` or any automatic ritual. |

`DashboardControl` (`apps/dashboard/src/control/control.ts`) already self-heals the ordinary case:
`status()` probes the recorded pid with signal `0` (existence check, kills nothing); if the state
file exists but the pid is dead, it classifies as `stale` and deletes the state file on the spot.
**If the dashboard was always started/stopped through this CLI, you never need the manual ritual
below** — `stop` then `start` is enough.

### Surviving a reboot

The dashboard is a process you started; nothing brings it back after the machine
restarts unless something is told to. On 2026-09-18, after a reboot, the dashboard
stayed down until a hand start — every flight, landing and watch in between was
simply not there.

```
pnpm dashboard:autostart          # once, on the machine that runs the dashboard
pnpm dashboard:autostart:status   # is the logon task registered?
pnpm dashboard:autostart:off      # take it back
```

`autostart` drops a two-line VBScript into your **Startup** folder (`%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup`, no admin rights; Task Scheduler's
logon trigger is denied without elevation) that runs `KEEPALIVE-DASHBOARD.cmd` in a hidden
window, and starts it immediately. That launcher
runs `dashboard keepalive`: the server-lifecycle watchdog only — it starts the server
when it is not running and never spawns a flight. It is deliberately NOT
`dashboard watch`, the RING-0 supervisor above, which would fly every idle project
the moment you log in. `node scripts/dashboard/autostart.mjs --print-plan` shows every
path and argument before anything is written.

### Reading the live worker card (the narrator line)

The sentence on a flying project's worker card ("Editing a.ts.", "Running the gate:
pnpm test (3 in a row).") is the **narrator**: a deterministic, model-free summary
composed from the firing's most recent activity — no LLM call, so it can never
hallucinate what the agent is doing. What keeps it readable (`shared/narrator.ts`,
board `web-msqgnkdw-s7zlmm`):

- Consecutive same-kind actions collapse into one sentence with a streak count.
- Quoted targets are trimmed to 60 chars, and the finished sentence is hard-capped
  at 90 — a long tool name cannot compose past the card.
- The known noisy shape is summarized: a command looping over several board-task
  ids reads as "Updating N tasks" instead of raw command soup.
- The card clamps the line to two lines with an ellipsis (`.live-worker-narrator`),
  so the narrator never exits its card even for unbroken strings.
- Server and client mirror by construction: both compose through the one shared
  function (embedded into the served bundle via `.toString()`), and
  `narrator-parity.test.ts` pins the two outputs together.

### Preflight — why the Fly button (or a lane) refused

Every launch — the Fly button, `dashboard fleet`, the fleet watchdog — first
runs the flight PREFLIGHT (`apps/dashboard/src/flight/preflight.ts`). A
refusal reads `preflight refused: <check>: <what to do>` and names one of:

| check          | why it blocks                                                      | fix                                                        |
| -------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `target-clean` | changed or untracked paths in the live checkout — every sync-back into it would refuse | commit them, or `git stash -u`                             |
| `first-copy`   | the folder has no commit yet, and holds files that look like secrets or are over 100 MB: the first copy would put them in git | move them out, or list them in `.gitignore` and make the first commit yourself |
| `git-identity` | `user.name` / `user.email` unset — every commit the flight makes fails | `git config user.name …` / `git config user.email …`       |
| `claude-cli`   | `claude` is not on the PATH, is too old, says it is not signed in, or is the npm copy on Windows, which a flight cannot start | do what the line says; then `claude` once to sign in       |
| `engine`       | `AUTOPILOT_ENGINE` names a setting the flight would refuse, or a `codex`/`gemini` that is not on the PATH | fix the setting the line names, or install that CLI and sign in once |
| `disk-space`   | under 1 GiB free                                                   | free space; the gate, the snapshot and a lane need it      |

Warnings let the flight go and say what to expect: a build older than
its sources (`pnpm run build`), a lane worktree with leftovers
(`git -C <lane> stash`), stale engine locks (reclaimed at launch), under
5 GiB free, a fleet wider than four lanes, a Codex CLI that says it is not
signed in (`codex login`), a Gemini CLI with no auth method set (run
`gemini` once and sign in). The Fly button names them in the message it
shows once the flight starts, after `preflight warns:`; a fleet launch's
summary names them the same way on each started lane's line. `pnpm dashboard:doctor <folder>`
prints the whole report from the terminal, `[!!]` for blocking lines.

## 2. The stale-4317-server ritual (when the CLI can't see it)

The gap: `DashboardControl` only tracks processes it started itself (in
`.autopilot-run/dashboard.json`). A process that holds port `4317` some other way — a terminal
killed without letting `SIGTERM` reach the child, a second `pnpm dashboard` run in a plain shell, a
crashed IDE task, or a program that has nothing to do with AUTOPILOT — is not in that record.

What the commands do about it:

| Command | The port is held by another AUTOPILOT dashboard | The port is held by any other program |
|---|---|---|
| `start` | Starts nothing. Names the process and offers `restart` or another port. | Starts nothing. Names the process and shows how to choose another port. |
| `restart` | Ends it and prints `Stopped an older AUTOPILOT server (process …).` | Ends nothing and refuses. |
| `stop` | Says that nothing was stopped, and names the process. | Says that nothing was stopped, and names the process. |

"Another AUTOPILOT dashboard" means that `/api/health` on the port answers with the name
`autopilot-dashboard`, as every version does. That includes a dashboard of another checkout, so do
not `restart` here to free a port that another checkout uses. A server that is stuck and does not
answer counts as any other program: end it by hand, below.

The recorded process is checked too. After a reboot its number may belong to another program, so
`stop` and `restart` signal it only when it holds the recorded port or its command line runs this
checkout's server. When the system does not say what the process is, they refuse and name the file
to delete.

To use another port, set `AUTOPILOT_DASHBOARD_PORT` for `start`, and also for a later `restart`:

```
$env:AUTOPILOT_DASHBOARD_PORT='4318'; pnpm.cmd dashboard:start  # PowerShell
set AUTOPILOT_DASHBOARD_PORT=4318&& pnpm dashboard:start        # Windows Command Prompt
AUTOPILOT_DASHBOARD_PORT=4318 pnpm dashboard:start              # macOS, Linux, Git Bash
```

A server that dies while it starts, for this or any other reason, ends the wait at once: `start`
prints the last useful line of `.autopilot-run/dashboard.log` and exits 1.

**When to do it by hand:** `start` or `restart` names a process that you know is a stuck dashboard,
or the page does not match the code you just built although `dashboard:status` says `stopped`.

**Recovery (Windows):**

```bat
netstat -ano | findstr :4317
REM last column is the PID holding the port
taskkill /PID <pid> /F
```

**Recovery (macOS/Linux):**

```bash
lsof -ti tcp:4317 -sTCP:LISTEN   # the listener only, never a connected browser tab
kill <pid>          # SIGTERM first
kill -9 <pid>        # only if it ignores SIGTERM
```

Then `pnpm dashboard:start` again. If the port was reassigned on purpose
(`AUTOPILOT_DASHBOARD_PORT`), `findstr`/`lsof` on that port number instead of `4317`.

**Prevention:** always stop through the CLI (`dashboard:stop` / `STOP-DASHBOARD.cmd`), not by
closing the terminal window that launched a foreground `pnpm dashboard` run.

## 3. SQLite store / WAL recovery

The store (`packages/store/src/db.ts`) runs in `journal_mode = WAL` for the writer connection (the
engine) so the dashboard can read concurrently without blocking. That means the live store is
**three files**, not one: `autopilot.db`, `autopilot.db-wal`, `autopilot.db-shm`. Never copy just
the `.db` file by hand — you'll miss uncheckpointed writes sitting in `-wal`.

- **Snapshotting** (`packages/store/src/snapshot.ts`, runs automatically every flight): uses
  SQLite's online backup API (safe against a concurrent writer, unlike a raw file copy), then
  forces `journal_mode = DELETE` on the copy so the snapshot is a genuine single self-contained
  file with no stray `-wal`/`-shm` siblings. Every snapshot is `PRAGMA integrity_check`'d before
  being trusted; a corrupt result is deleted immediately, never left on disk as a silent bad
  backup. Retention: newest `DEFAULT_SNAPSHOT_RETENTION` (10) kept, oldest pruned.
- **Listing/restoring**: `pnpm dashboard:restore` with no args lists what's in `.autopilot/backups`
  (oldest first, with sizes). `pnpm dashboard:restore <name|latest>` integrity-checks the target
  first (refuses a corrupt snapshot outright) and moves the current `autopilot.db` (+ `-wal`/
  `-shm`, best-effort) aside as `*.pre-restore-<stamp>` rather than deleting it — a bad restore is
  itself recoverable.
- **Suspected corruption** (dashboard errors reading telemetry, `doctor` unhappy, a crash mid-write
  that wasn't a clean `SIGTERM`): stop the dashboard and any running flight first (§1/§4), then
  `pnpm dashboard:restore latest`. If you need to inspect rather than restore, open the `.db` file
  read-only (`sqlite3 .autopilot/autopilot.db "PRAGMA integrity_check;"` or the same pragma via
  `better-sqlite3`) — never write to a store you suspect is corrupt.
- **Full reset** (throwing away telemetry on purpose, not recovering from a failure):
  `pnpm dashboard:reset` deletes `autopilot.db`/`-wal`/`-shm` and the demo/sample repos under
  `.autopilot/`, but keeps your saved login. Re-onboard with `pnpm dashboard:fly <folder>`.

## 4. Flight instance lock (stuck "a flight is already running")

`packages/engine/src/adapters/instance-lock.ts` backs a single-flight guard at
`.autopilot/engine-<projectId>.lock` — one lockfile PER PROJECT, independent of the dashboard's
in-memory per-process guard. It's what stops two `pnpm dashboard:fly` invocations against the SAME
project (or a stray terminal run alongside the dashboard) from racing that project's rows and
target repo; flights against two DIFFERENT projects each take their own lock and run concurrently.

- **Self-healing case:** the lock is JSON `{pid, startedAt}`. `acquire()` probes the recorded pid
  with signal `0`; if that process is dead the lock is stale and gets reclaimed automatically on
  the next attempt. You should never need to touch the file by hand.
- **If it's still stuck** (the reported holder pid is alive but you know the flight is dead — e.g.
  the process survived a partial crash): confirm with `tasklist /FI "PID eq <pid>"` (Windows) or
  `ps -p <pid>` (POSIX) that it's truly not a live flight, stop it if it is, then delete the
  matching `.autopilot/engine-<projectId>.lock` by hand. Deleting a lock out from under a genuinely
  running flight will let a second flight start against the same project — only do this once
  you've confirmed the pid is gone or hung.

### Recovery: a flight died without releasing 'flying'

Audit of the full orphan path (what happens when a flight-child or the dashboard server itself
dies mid-flight):

- **Flight-child crashes, dashboard survives (handled):** `fly.ts`'s `finally` block flips the
  project's status off `'flying'` (to `registered` or `paused`) even on a caught crash/SIGTERM, and
  releases the lock above. Nothing gets stuck.
- **Flight-child dies WITHOUT running that `finally`** — SIGKILL, OOM kill, or the host
  itself rebooting — **is the gap this section closes.** The project's status stays `'flying'`
  forever with no check for whether a flight is actually still alive. Two independent mechanisms
  now share the SAME liveness check (`isFlightOwnerAlive()`, `apps/dashboard/src/flight/lock.ts` —
  file exists, pid parses, `isProcessAlive` is true — so "owner alive" can never drift between
  them):
  - `flightWatchdogTick` (`control/flight-watchdog.ts`), wired into the single-target
    `dashboard:watch <folder>` loop: when its one watched folder is `'flying'` with a dead owner, it
    treats the row as abandoned and re-spawns immediately.
  - `reconcileOrphanedFlights` (`control/boot-reconcile.ts`), run once at EVERY dashboard server
    boot (`server/main.ts`) across every project in the store — not just one watched folder. A
    `'flying'` project with a dead owner is flipped back to `'registered'` (the same write `fly.ts`'s
    own `finally` block makes on a clean exit) and logged (`[boot-reconcile] ... reset to
    'registered'`); it does NOT auto-respawn — that's left to the operator or the fleet watchdog's
    own next tick, since a bare server boot isn't the moment to unilaterally decide to spend budget.
  A genuinely alive owner is left completely untouched by both paths. The fleet-wide watchdog tick
  (`fleetFlightWatchdogTick` in `fleet-watchdog.ts`) still doesn't share this reconciliation itself —
  it doesn't need to, since `reconcileOrphanedFlights` already closes the dead-owner gap fleet-wide
  at every boot, upstream of any watchdog tick.
- **Dashboard server itself dies while a detached flight-child keeps running (handled):**
  `flight/spawn-flight.ts` spawns each flight `detached: true` specifically so the flight survives a
  dashboard crash — but `FlightRunnerRegistry` tracks running flights purely in-memory, and every
  dashboard boot wires up a brand-new, empty registry (`flight-api.ts`, `server/main.ts`). Boot now
  closes both halves of this gap: `reconcileOrphanedFlights` finds the still-alive owner, reads its
  pid (`readFlightOwnerPid`, `flight/lock.ts`), and **adopts** it into `flightRegistry`
  (`FlightRunnerRegistry.adopt()`, `flight/registry.ts`, `server/main.ts`) — wrapping the bare pid as
  a `SpawnedFlight` via `flight/adopt.ts`'s `adoptFlight()`. Stop now sends the adopted pid a real
  `SIGTERM` (there's no `ChildProcess` handle for a pid this process didn't spawn, so `kill()` signals
  it directly); status polls `isProcessAlive` on an interval to notice the pid's eventual exit (no
  Node `'exit'` event fires for a pid we didn't spawn). The boot log line changes accordingly:
  `[boot-reconcile] ... is 'flying' with a live owner pid <pid> — adopted so Stop/Pause work against
  it.` A pid that dies in the gap between the reconciliation check and the adopt read is left
  untouched instead (same "left untouched" log line as before) — reconciliation naturally catches it
  as abandoned on the NEXT boot.

## 5. Containment breach (a flight touched something outside its target)

Full writeup: [FLIGHT-CONTAINMENT.md](FLIGHT-CONTAINMENT.md). Short version for the moment it
happens:

1. The post-firing containment audit (`containment.ts`) snapshots every guarded repo's HEAD and
   compares it between firings — a moved HEAD it didn't expect means an escape, and it **stops the
   flight and exits non-zero** rather than continuing. If you see that exit, the flight is already
   halted; you don't need to intervene to stop it further.
2. Diff the guarded repo(s) against their last-known-good SHA (the audit's own failure message
   names it) to see exactly what landed where it shouldn't have.
3. Because containment is additive-only by convention, the unwanted commit(s) are almost always
   still just commits — `git revert` (not `reset --hard`) them in the affected repo, or hand-review
   and keep them if (as in the founding incident) they turn out to be legitimate in-progress work
   that only landed in the wrong place.
4. Confirm the two defense-in-depth layers are actually active before flying again: the CLI
   permission guard (`guard.ts` + `guard-hook.ts`, generated `--settings` passed to every flight)
   and, on macOS/Linux/WSL2, Claude Code's native Bash sandbox — native Windows has no OS-level
   sandbox, so layers (1)+(2) are the only controls there.
5. Never place a sandboxed test target **under** this repo (see FLIGHT-CONTAINMENT.md's
   test-methodology note) — that's how the founding incident happened.

## 6. Model routing (why a firing ran on the model it did)

Not a failure mode — the intended behavior, written down so an unexpected model in the flight log
reads as a decision, not a bug. Since MODEL ROUTING v1 (`apps/dashboard/src/flight/model-routing.ts`),
a firing's PRIMARY model is routed per-task, not pinned flight-wide: before each firing's prompt is
built, the board task that firing is about to claim is classified into a tier, and the loop
(`packages/engine/src/loop.ts`) swaps the resolved model into that one firing's config.

| Tier | Model (default) | A task lands here when… |
|---|---|---|
| escalated | `fable` | its title carries an `EPIC-SPEC:` marker, **or** its trailing slice-streak is ≥ 3 (advancing firing after firing without ever completing — the stuck pattern), **or** its title names `architecture` / `security review` |
| mechanical | `haiku` | its title starts with a self-mined ritual prefix (`DOC-FRESHNESS:` / `CLOSED-TASK AUDIT:`) — cheap re-verification, not net-new reasoning |
| default | `sonnet` | everything else — including firings with no claimed board task (free picks are never routed) |

Escalation wins over mechanical: an EPIC-SPEC'd or stuck task escalates even if its title also
carries a ritual prefix.

**Operator levers** (env, no source edit):

- `AUTOPILOT_MODEL` — flight-wide pin. Always wins outright; routing is a default, not a lock-out.
- `AUTOPILOT_MECHANICAL_MODEL` — the cheap tier's model (default `haiku`; the same variable board
  TRIAGE uses, so the cheap tier is tuned in exactly one place).
- `AUTOPILOT_ESCALATED_MODEL` — the escalated tier's model (default `fable`).

**How to tell it fired:** whenever routing changes a firing's model away from the flight default,
the flight log prints `🧭 model routing: <tier> → <model> — <task title>` right before the firing's
prompt is built. No 🧭 line means the firing ran on the flight-wide default. Model-resilience
fallback (quota exhaustion → fallback model) keys off the per-firing primary, so routed firings
degrade exactly like default ones.

### Flying a lane on the Codex or Gemini CLI (epic 0036)

Every lane flies the Claude Code CLI unless its flight is launched with two more env levers:

- `AUTOPILOT_ENGINE=codex` or `gemini` — fly this flight's firings on the OpenAI Codex CLI (`codex`
  on PATH) or the Google Gemini CLI (`gemini` on PATH), already logged in. Unset or `claude`
  changes nothing.
- `AUTOPILOT_ENGINE_MODEL` — the model that CLI runs, for example `gpt-5-codex` or
  `gemini-2.5-pro`. Required: the other model levers above name Claude models, which neither CLI
  can run, and they keep driving the flight's Claude calls (commit review, the merge-escalation
  agent).

The flight log then prints `Engine: Codex CLI on <model> (AUTOPILOT_ENGINE)` (or `Gemini CLI`)
right after the containment-guard line. On such a lane, model routing is off (no 🧭 lines), and no
cost is recorded, since neither CLI reports a price, so a total-budget cap never trips on it. The
containment guard runs as Codex's PreToolUse hook on every shell call and file patch, or as
Gemini's BeforeTool hook from a `flight-guard-*.gemini-settings.json` file written and read back
next to the Claude one (a mismatch refuses the flight with `⛔ CONTAINMENT GUARD VERIFICATION
FAILED`). Gemini loads hooks only in a trusted folder, so a Gemini lane trusts its worktree for each
session (`--skip-trust`), which also loads the target's own `.gemini/settings.json` and MCP servers;
`GEMINI_RESTRICTED_MODE=true` or `GEMINI_CLI_TRUST_WORKSPACE=false` in the flight's env overrides
that, and every firing then exits untrusted. Two gate-reverted firings in a row end the flight with
`Stopped by: demoted`. An unknown engine, a missing model or a Claude model refuses the flight with
a `⛔` line naming the fix, and so does a Gemini lane given a model the vendor table places with
another publisher (`gpt-5-codex`, `llama-4-maverick`) or a locally served one (`ollama/…`), since
the Gemini CLI reaches only Google's models. A name the table cannot place still flies. A launch
from the dashboard (the Fly button, `dashboard fleet`, the watchdog) meets each of those refusals
in its preflight first, as `preflight refused: engine: …`, and so does a lane whose `codex` or
`gemini` does not answer `--version` on the PATH; `claude-cli` stays required, since the commit
reviewer runs on it. `pnpm dashboard:doctor <folder>` shows the CLI's version and model on its
`engine` line. For a Codex lane the preflight also asks `codex login status`, unless
`CODEX_API_KEY` is set (`codex exec` signs in with it, and the status verb never reads it). A
`Not logged in` answer turns the `engine` line into a `[--]` warning: run `codex login`, or set
the key. That answer only warns, so the launch still flies, since Codex's own config can route the
model to a provider that needs no sign-in; the Fly button's message names the warning. Gemini has
no such verb, so a Gemini lane's preflight looks where a headless `gemini` run looks for an auth
method (its settings, the env, a `.env` file), and finding none gives the same `[--]` warning: run
`gemini` once and sign in, or set `GEMINI_API_KEY`.

A single dashboard launch can choose its own engine instead: a `POST /api/fly` body may carry
`engine` (`claude`, `codex` or `gemini`) and `engineModel`. They reach that flight's child as
`AUTOPILOT_ENGINE` and `AUTOPILOT_ENGINE_MODEL`, over the dashboard's own, so `engine: "claude"`
flies Claude even when the dashboard runs with `AUTOPILOT_ENGINE` set. The launch meets the same
refusals before its preflight, which then judges that engine's CLI. A model with no engine is
refused too, as is a model name over 128 characters or holding anything but letters, digits and
`. _ : / @ -`. The fly bar offers the choice behind its gear: **Engine** (default, Claude Code,
Codex, Gemini), and for Codex or Gemini an **Engine model** field, which the bar requires before it
sends anything. Default sends no engine, so the lane inherits the dashboard's env. A running
flight's row names its engine (`· Codex (gpt-5-codex)`): the launch's own choice, or else the one
the dashboard's own `AUTOPILOT_ENGINE` names, and none while neither names one. A Claude flight's
row also names the backend the connect panel routes it to, an endpoint by its host
(`· Claude Code (Amazon Bedrock)`, `· Claude Code (localhost:11434)`). The bar remembers
the choice per folder, so a paused flight's Resume flies the engine it last flew. With Lanes above 1
the bar sends the choice on `POST /api/fleet`, which judges it once and puts it on every lane's body.
The bar also shows **Engine per lane** then: one select per lane in roster order (base, fleet-2, …),
each on "same as Engine" until changed, and a model field beside a Codex or Gemini lane, which the
bar requires before it sends anything. A lane given its own engine rides the body's `laneEngines`; a
launch that gives none sends no `laneEngines`, and every lane flies the Engine above.

`dashboard watch` flies on its own `AUTOPILOT_ENGINE` and `AUTOPILOT_ENGINE_MODEL`: a watched
folder's flight inherits them as its env, and a fleet-mode watch (no folder) sends them with every
flight it starts, so those lanes fly them rather than the dashboard's env. Unset, a fleet spawn names
no engine and flies the dashboard's env, as before. The start line names the engine (`; flights fly
on the Codex CLI on gpt-5-codex (AUTOPILOT_ENGINE)`), and a setting a flight would refuse stops the
watch at once with `watch refused: …` rather than failing every spawn. Spec and status:
[`docs/epics/0036-provider-parity.md`](epics/0036-provider-parity.md).

### Substep routing & local offload (the M6 cost lever)

Separate from the per-firing PRIMARY model above, individual tool-less SUBSTEPS route through
their own tier table (`packages/engine/src/routing.ts` — `local` / `cheap` / `top`, defaults
`ollama-local` / `haiku` / `opus`, tunable via `EngineConfig.routing`). Routed call sites today:

| Substep | Tier | What it is |
|---|---|---|
| board TRIAGE | local | post-flight open-task reordering — one cheap, tool-less call (`fly.ts`) |
| ask-your-project | cheap | the dashboard's Q&A endpoints, buffered + streaming (`server/main.ts`) |

Two things deliberately do NOT route: the primary work-unit call (needs full agentic tool use no
single-turn local completion provides — it stays on the per-firing model above), and gate
remediation formatting (model-free by design — `RemediatingGate` runs the deterministic formatter,
cheaper than any tier). An unrecognized substep label always fails SAFE to the top tier, never to
local/cheap.

**Free local offload** (runs TRIAGE on your own GPU instead of cloud quota — nothing leaves the
machine):

1. Run an [Ollama](https://ollama.com) server and pull a small model (e.g. `ollama pull llama3.2`).
2. Set `AUTOPILOT_MECHANICAL_MODEL=ollama-local` — matching `routing.localModel`'s sentinel is the
   opt-in; local-tier substeps now use the local adapter instead of the cloud CLI.
3. Optionally set `AUTOPILOT_OLLAMA_MODEL=<real tag>` (default `llama3.2`) — the sentinel itself is
   never sent to the server — and `AUTOPILOT_OLLAMA_BASE_URL` if Ollama isn't at the default
   `http://127.0.0.1:11434` (e.g. a GPU box on the LAN).

Point `AUTOPILOT_MECHANICAL_MODEL` at any cloud model instead (or leave it unset for `haiku`) and
mechanical substeps stay on the cloud CLI at that model — local offload is opt-in, never a default.

**Commit-time review** (BACKLOG-999 C5): once a firing's commit passes the gate, one tool-less
call on a cheap model reads that firing's diff with a single instruction: find problems. It does
not block anything. A finding never reverts or holds the commit. It is recorded on the firing
(`review` in the firing's event payload) and printed as one flight-log line, e.g.
`firing 140 commit review (haiku): 1 finding — top: [high] src/a.ts: inverted guard`.
`AUTOPILOT_REVIEW_MODEL` picks the model (default `haiku`), and `AUTOPILOT_REVIEW_MODEL=off` turns
the pass off. `AUTOPILOT_REVIEW_EFFORT` sets how hard it thinks: `medium` by default. `xhigh` finds more
and takes about three times as long (187 s against 65 s on one 13 KB diff), and the flight waits for it.
The flight prints which one it is running when it starts.

**A test that fails first** (`AUTOPILOT_TEST_FIRST`): after a commit passes the gate, its new tests
run once more on the old code, and must fail there. If they pass there too, or if code was added
without a test, the session gets its one repair turn, and then the commit is reverted. It is on for a
contribution and in a checkout with a remote called `upstream`; `on` and `off` decide it for any
other project. A commit is not held back when nobody can tell: a check that crashed, tests that stand
inside the code itself (Rust), a commit that only takes code away, or one that moves a submodule.

During that run the flight's folder holds the old code. If the flight is killed there, the next
launch puts the commit back and says so; what was in the folder is kept in `git stash`. If it cannot,
it does not start, and names the folder and the marker file.

**Subagent delegation, per project** (board ap-muo35gzl-2): a firing may hand file-disjoint
subtasks to subagents through the Agent, Task and Workflow tools (the prompt's PARALLEL section).
To keep ONE project's firings from delegating, add the line `Subagents: off` to that project's
SOUL. Its flights then move those three tools from the CLI's `--allowedTools` to its
`--disallowedTools`, and the PARALLEL section gives way to a line telling the firing to do every
step itself (`firingToolGrant()` in `packages/engine/src/config.ts`). The SOUL is read when a
flight starts, so a ratified edit takes effect on the next flight.

**Internet access, per project** (board ap-muo35gzl-2): a firing may reach the open internet
through the WebSearch and WebFetch tools (the prompt's "Research first" section; THREAT-MODEL T6).
To keep ONE project's firings offline — a private repo whose contents must not leave the machine
in a search query or a fetched URL — add the line `Internet: off` to that project's SOUL. Its
flights then move both tools from the CLI's `--allowedTools` to its `--disallowedTools`, and
"Research first" gives way to a line telling the firing to research from what is on disk (the same
`firingToolGrant()`). Like every SOUL override it is read when a flight starts, so a ratified edit
takes effect on the next flight.

**Turn cap, per project** (board ap-muo35gzl-2): every firing runs under the fleet-wide turn
ceiling (`FLY_MAX_TURNS` in `apps/dashboard/src/flight/budget.ts`, shown in the fly bar). To cap
ONE project's firings lower — a small or docs-only repo whose units never need the full budget —
add a line `Turns: 60` (any positive whole number) to that project's SOUL. Its flights then run
the engine, the prompt's TURN BUDGET section and the turn-cap death feedback at that number
(`firingMaxTurns()` in `packages/engine/src/config.ts`). A SOUL can only tighten the ceiling: a
number at or above it leaves the fleet-wide ceiling in force, so no project spends past what you
set for the fleet. Like every SOUL override it is read when a flight starts.

**Per-firing budget, per project** (board ap-muo35gzl-2): every firing runs under the fleet-wide
per-firing budget (the fly bar's "$ per firing"). To cap ONE project's firings lower — a repo whose
units are cheap, or one you want flown on a short leash — add a line `Budget: $5` (the `$` is
optional, cents allowed) to that project's SOUL. Its flights then run the engine's spend cap, the
routed-budget lockstep and TOTAL-SPEND mode's stop decision at that amount (`firingMaxBudgetUsd()`
in `packages/engine/src/config.ts`), and the flight log's opening line names both figures. A SOUL
can only tighten the budget: an amount at or above the fleet-wide one leaves it in force, and
nothing goes under the $0.50 floor the fly bar itself keeps. Like every SOUL override it is read
when a flight starts.

**Model, per project** (board ap-muo35gzl-2): every routed firing flies the model the scoreboard
picks for its tier (above), and a free pick flies the flight-wide default. To pin ONE project's
firings to a model — a repo whose units are all mechanical and fly fine on the cheap tier, or one
whose every unit wants the big model — add a line `Model: sonnet` to that project's SOUL: a family
alias (`fable`, `opus`, `sonnet`, `haiku`) the CLI resolves to its newest member, or a full model
id, as the CLI spells it. Its flights then fly every firing, routed or free, on that model
(`soulModelPin()` in `packages/engine/src/config.ts`; the 🧭 line reads `pinned by the project's
SOUL`, and the flight's opening lines announce the pin, since a free pick prints no 🧭 line). The
pin describes, never restricts: a name this build has never heard of is passed to the CLI
unchanged, like the catalogue. The operator's env levers above still win — `AUTOPILOT_MODEL`
flight-wide, a per-tier variable for that tier's routed tasks — so the SOUL replaces routing, not
your launch-time pin; `Model: off` means no pin. Like every SOUL override it is read when a flight
starts. The SOUL editor names it under its text, the seventh of its override hints.

## 7. Self-mined ritual proposals (CLOSED-TASK AUDIT / DOC-FRESHNESS)

Not a failure mode — the intended behavior, written down so a `CLOSED-TASK AUDIT:` or
`DOC-FRESHNESS:` task appearing in your approval queue reads as a decision waiting for you, not as
the autopilot inventing work. Once per flight, after the firings finish, two drift sweeps run.
Neither ever changes your work on its own: each finding becomes a NEW proposal task
(`source: 'self'`, `status: 'needs_approval'`) that sits in the dashboard's approval queue until
you approve or discard it.

**CLOSED-TASK AUDIT** (`apps/dashboard/src/flight/closed-task-audit.ts`) — the VERIFY DIET
false-close class. The ship-time DELIVERABLE verifier only proves a "complete" claim true against
that one commit's patch; code drifts after a task closes, and a later refactor can delete the very
thing the claim pointed at. This sweep re-checks the project's 50 most-recently-closed done tasks
that carry a `DELIVERABLE:` clause against the CURRENT committed tree, plus any older done task that
an audit proposal it may still defer names (see below), and flags two drift classes:

| Finding | What it means |
|---|---|
| deliverable-drift | the clause's keywords vanished from the tree entirely — the shipped thing appears to be gone |
| ux-expression-drift | the keywords survive, but no longer in any `/web/` or `docs/*.md` file — the promised UI/Docs surface was ripped out, leaving only stray backend mentions |

The proposal's title quotes the drifted clause up front
(`CLOSED-TASK AUDIT: "<taskId>" DELIVERABLE no longer checks out: "<clause>" — re-verify: <original title>`,
or `lost its UI/Docs expression` for the second class): a firing sees board titles cut at 200
characters, and the original title's `DELIVERABLE:` clause usually sits past that cut.

**DOC-FRESHNESS** — a governed epic doc whose subject paths were touched more recently than the
doc itself; the doc may describe code that has since moved on.

**How findings surface:** the flight log prints a `🔍 closed-task drift proposed` /
`📑 doc-freshness drift proposed` line, and the proposal task (`closedaudit-<taskId>` /
`docfresh-<doc>-<timestamp>`) appears in the approval queue. The original done task is NEVER
flipped back to open — reopen = a fresh-id task, and only through your explicit approval
(RESEARCH-LIBRARY doctrine: "reopen = NEW fresh-id task, never a status flip").

**What to do with one:**

- **Approve** it if the drift looks real — it becomes ordinary board work, and a future firing
  re-verifies/repairs the deliverable. Ritual-prefixed tasks route to the cheap mechanical model
  tier automatically (§6).
- **Discard** it if the drift is intentional (e.g. the deliverable was deliberately removed or
  renamed in a later design). The proposal id is keyed on the audited task alone, so a discarded
  or still-pending finding is NOT re-proposed every flight; if the drift is later fixed, the audit
  stops finding it and moves its own proposal to `deferred` (only one nobody has acted on: still
  awaiting approval, or queued by auto mode, and not claimed by a lane). It does this once per
  proposal; if you re-queue one, it stays queued.

Both sweeps are best-effort: a crash prints `sweep skipped (best-effort, non-fatal)` in the
flight log and never fails the flight. A `git grep` that git could not run at all (a non-repo
path, an unreadable object) is such a crash, never a "keyword absent": the CLOSED-TASK AUDIT
proposes nothing that flight rather than calling every closed clause drifted. A
deliverable-drift finding whose clause words `git grep -i` still finds at HEAD is stale (today's
tree would not produce it). The next flight defers it on its own unless you approved it; discard
an approved one yourself.

**MIRROR PASS previews (epic 0019 S3, on demand — not a per-flight sweep):** five read-only
endpoints let you ask what the issues⇄board mirror WOULD do for one project. Each takes
`?project=<id>`, answers `null` for an unknown project id, 400 without one, and 404 when the
dashboard was started without the preview wired in; the preview itself never writes to GitHub
or the store. Each has a shipped mutating `POST .../execute` counterpart
(`flight/mirror-pass-execute.ts`) that applies the change — CSRF-guarded JSON POST, separately
rate-limited, with role gating handled inside the injected API (a non-maintainer identity gets
a 200 with `skippedReason` set, never a 403).

| Endpoint | Derivation | What it reports |
|---|---|---|
| `GET /api/mirror-pass` | reconcile | per `github-<n>` task: a done board task whose linked issue is still open ⇒ "close it with the landing SHA" |
| `GET /api/mirror-pass/landing-note` | landing-note dedup | a task whose issue already closed some other way but whose landed commits have no landed-in comment yet — a landing commit the checkout no longer has (rebased or squashed away) is never cited |
| `GET /api/mirror-pass/drift` | README/docs claims ↔ tree | the project's own `README.md` checked against `package.json` (version), `docs/THIRD-PARTY-LICENSES.md` (package count) and its internal links — no `gh` call at all |
| `GET /api/mirror-pass/stale-claims` | stale-claim reaper | a claimed pool issue whose assignee has gone quiet past the shared stale threshold ⇒ free the claim for someone else |
| `GET /api/mirror-pass/priority-follow` | priority follow (law 2) | a maintainer's `priority: <level>` label on the issue that the board's own priority hasn't followed yet |

The drift preview is the on-demand cousin of DOC-FRESHNESS above: it answers "what does the
README claim that the tree no longer backs?" for a single project right now, instead of
proposing a task once per flight. The stale-claim reaper's execute
(`POST /api/mirror-pass/stale-claims/execute`) unassigns the stale claim and comments via `gh`;
the priority-follow execute is the one mutation here that never touches GitHub — it writes the
board's own `priority`/`priority_pinned` columns.

## 8. KEEPER review ritual (why a PR was merged, bounced, or held for you)

Not a failure mode — the maintainer-autopilot behavior (epic 0007, PLATFORM 4/7), written down
so a merge or request-changes appearing under your gh identity reads as policy, not surprise.
The project page's KEEPER review panel previews a decision for every open PR on the canonical
repo; nothing executes until you confirm from the panel. Draft PRs never enter the sweep at
all: a draft is its author's explicit not-ready signal, so the ritual posts no verdict on it —
not even a comment — and it simply doesn't appear in the panel until marked ready for review.

**The decision policy** (`apps/dashboard/src/flight/pr-review.ts`) judges only gh-reported
facts — gate status, conflict state, touched paths. The PR's title and description are never
inputs: a misleading description cannot talk its way past the ritual. Checks run in this order:

| Check (in order) | Decision |
|---|---|
| Touches a security-sensitive path (guard/containment/auth/CSP surfaces, CI workflow config, `CODEOWNERS`/branch-protection, the `TRUSTED-CONTRIBUTORS.md` standing registry, the license grant (`LICENSE`, `NOTICE`, `LICENSES/`, `REUSE.toml`), the credential-persisting `connection/` module, the CSRF/rate-limit `server/` module, the `landing/`, `release/`, and `control/` execute surfaces, or this ritual's own decision/execute files) | queue-for-human — NEVER auto-merged, no matter how green the gate; always waits for MASTERMIND's eyes |
| Renames a file OUT of a security-sensitive path (the fetched diff's `rename from` headers — gh's files list reports only a rename's NEW name) | queue-for-human — the path sweep completed; a guarded file's relocation gets no automated verdict any more than an in-place edit would |
| gh's files report was unreadable (not a list of named paths) | queue-for-human — the path sweep judged only what it could read and cannot claim to have checked every touched path; an unreadably-swept PR might be security-touching |
| gh's changed-files total exceeds the paths it enumerated (`gh pr list` caps the files list at 100 entries) | queue-for-human — an incomplete security sweep fails closed; a wide PR could hide a sensitive file past position 100 |
| Authored by the same GitHub identity this ritual reviews under | queue-for-human — GitHub refuses self-approval and self-request-changes (HTTP 422), so no other verdict could even be posted |
| Touches zero files | request-changes — an empty diff merges nothing, so no gate result can carry it |
| Diff carries binary content (when assessed) | queue-for-human — byte-review cannot read a binary payload, so no automated verdict is honest on it |
| Diff already present in the current tree (reverse-applies cleanly, when assessed — and only on a tree confirmed to stand in for the base: clean on tracked paths, and its history not already containing the PR's own head, so a PR you `gh pr checkout`ed locally never reads as "already fixed") | request-changes — merging adds nothing; likely already fixed elsewhere, rebase or close |
| No gating check reported on the head at all (an empty rollup, or only "(optional)" checks) | queue-for-human — no gate verdict exists to judge, and nothing may be running: CI triggers only for PRs into `main`, a fork's first workflow run waits on your approval, and optional checks never gate; none of that is the author's to fix, so the reasoning names those possibilities instead of claiming "still running", and the next pass re-judges once a gating check reports. When the Actions run list CONFIRMS a run stuck in `action_required` (a fork's first run awaiting your approval), the card says so instead of shrugging: its badge reads "awaiting approval to run CI" behind a lock icon rather than the generic held-for-you badge, the reasoning names the blocked run id(s) and the `gh api .../approve` command, and the card carries a "Review & approve on GitHub" link behind an open-lock icon straight to the PR's Checks tab, where GitHub's own "Approve and run" button lives — a link, never an auto-approve button: gating an untrusted fork's CI run behind your own click is the point |
| Gate failed or still running (a gating check exists but has not concluded green) | request-changes — an agent's judgment never substitutes for the gate |
| Merge conflicts against the base branch | request-changes — nothing in this ritual resolves conflicts; when a local `git apply --check` can name the conflicting file(s), the posted reasoning names them (an uncomputed merge state says "not computed yet" instead of claiming conflicts nobody verified) |
| Branch is behind the base (`mergeStateStatus: BEHIND`) | request-changes — its green gate was computed against a base that has since moved, and strict branch protection would refuse the merge after the approve posted; update the branch so CI re-runs |
| Carries a human-applied hold label (`do-not-merge`, `hold`, `blocked`, `wip`, `work-in-progress`, `awaiting-human`, `declined` — so the house taxonomy's `status: blocked`, `status: awaiting-human` and `declined` hold it too, as they hold issue triage) | queue-for-human — a maintainer's explicit "not ready" signal, the same convention the draft exclusion honors; remove the label to let a later pass reconsider |
| gh's label report was unreadable (not a list of named labels) | queue-for-human — the hold sweep never ran, so a human's standing `do-not-merge` could be invisible; an unassessed fact fails closed |
| Standing `CHANGES_REQUESTED` review from a reviewer other than this ritual | queue-for-human — a human's explicit "not yet" outranks a green gate; the ritual's own stale reviews are excluded so it never stalls on itself. A comment-only follow-up from that reviewer does not clear it (GitHub keeps the request standing until they approve or it is dismissed), so the ritual reads the full review history by `submittedAt`, not just each reviewer's latest review, to see through that mask |
| Standing `CHANGES_REQUESTED` review whose reviewer could not be checked (the `gh api user` viewer lookup failed) | queue-for-human — nobody can say whether that review is a human's "not yet" or this ritual's own stale one; the next pass re-checks with a fresh lookup |
| gh's latest-reviews report was unreadable (not a list of reviews with readable states) | queue-for-human — the changes-requested sweep never ran, so a human's standing "not yet" could be invisible; fails closed like the label report |
| Targets a branch other than the canonical `main` | queue-for-human — epic 0007's "one canonical main" invariant; a squash-merge into any other branch is never automated |
| Diff never fetched, so the rename sweep above never ran | queue-for-human — a merge asserts a COMPLETE security sweep, and the diff's `rename from` headers are the only place a move out of a guarded path shows; the next pass re-fetches |
| Deletes a test file outright (the fetched diff's `deleted file mode` headers, kept where the path is a test artifact: a `test/`, `tests/`, `__tests__/`, `__snapshots__/`, or `e2e/` directory, a `*.test.*`/`*.spec.*` module, or a Playwright `*-snapshots/` baseline) | queue-for-human — the first deterministic "does it genuinely improve" verdict: removing a test makes the gate EASIER (CI runs only the tests the PR's checkout still contains, and the coverage floor catches only a large removal), so its green result cannot vouch for the change; deleting an obsolete test is legitimate, which is why this is your call rather than a request-changes; the reasoning names every deleted test path |
| gh reported no usable changed-line size (additions/deletions absent, negative, or fractional) | queue-for-human — a merge claims the diff was byte-reviewed within the size cap, so the size must be confirmed, never assumed to be 0 |
| Changed lines (additions + deletions) exceed 1000 | queue-for-human — an auto-merge implicitly claims byte-review, which is not honest at that scale; objective checks all passed, a human makes the call |
| GitHub's own auto-merge is armed on the PR | queue-for-human — this ritual's approve would itself trigger GitHub's merge with whatever method and head the arming chose, bypassing the pinned squash below; disarm it (or merge by hand) to settle it |
| No reviewed head SHA captured to pin the merge to | queue-for-human — an unpinned merge could let a commit pushed after review slip into the squash unreviewed |
| Carries a reviewer's unresolved review thread (a line-level comment nobody has resolved — read via one `gh api graphql` spend per pass, only when some PR would otherwise merge, since `gh pr list` exposes no thread state) | queue-for-human — a human's explicit "look at this" the ritual never squash-merges over; branch protection requires conversation resolution, so the merge would be refused AFTER the approve posted anyway (the approve → refused merge → dismissed approval churn this row ends); resolve the thread(s) to let a later pass reconsider |
| Review threads could not be read (the graphql read failed, or the PR was missing from it) | queue-for-human — a merge asserts every conversation is resolved; an unassessed fact fails closed, and the next pass re-reads |
| Everything above clear | merge — an approval carrying the policy-green reasoning, then a squash-merge pinned to the exact reviewed head (`gh pr merge --squash --match-head-commit`); the remote branch is deliberately left standing — `gh pr merge --delete-branch` also mutates the LOCAL checkout `gh` runs from (checks out the base branch and force-deletes a same-named local branch), and the canonical checkout this ritual runs from sits on a flight branch, so that flag is never passed; a human (or a future remote-only cleanup step) removes the branch by hand. A commit pushed after the re-derive makes GitHub refuse the merge instead of squashing unreviewed code |

**Preview vs execute:** `GET /api/pr-review` previews decisions with no `gh` mutation. The
preview is failure-honest: when the `gh pr list` read itself fails (a nonzero exit,
unparseable output, or a thrown read), the panel does not hide as if nothing were open to
review — it stays visible with an outage notice saying the open-PR list could not be read,
and renders zero Apply buttons until a later poll succeeds; only a read that SUCCEEDED with
an empty list counts as a confirmed empty queue. The
panel's confirm calls `POST /api/pr-review/execute` (CSRF-guarded, rate-limited), which
re-fetches the PR fresh and RE-DERIVES the decision at execute time — a client-supplied verdict
is never trusted. The panel also pins the execute to the decision KIND you actually confirmed:
if the fresh re-derive reaches a different verdict (the PR changed since the preview), nothing
runs — the panel shows the fresh verdict and asks you to review and apply again, so a confirm
that promised a review, or nothing at all, can never turn into a merge. Re-runs are idempotent:
a PR bounced again for the same reason never collects a duplicate copy of the identical review —
the execute probes for a standing one first and reports an honest no-op. A merge or
request-changes carries its `reasoning` string into the PR review, so that audit trail lives on
GitHub itself. A queue-for-human posts nothing on the PR (`planPrReviewCommands` plans no `gh`
call for it): queueing is routing to you, its reasoning lives in the panel, and if the
contributor needs telling, you tell them in your own words. When the PR you confirmed is missing from that fresh execute-time fetch, the ritual
does not guess why: a list miss is not proof the PR is gone (the fetch returns empty on a gh
outage too, drafts are deliberately excluded, and a PR past the 100-newest fetch window is open
but unlisted), so it probes `gh pr view --json state,isDraft` and only a CONFIRMED
`MERGED`/`CLOSED` earns the "PR is no longer open" answer. Every other miss shape surfaces an
honest error naming exactly what is known — still open but unlisted (transient gh failure or
past the fetch window: retry), an open draft (no verdict may be posted on it), or unverifiable
(gh unavailable, or the PR never existed) — and nothing executes on any miss path.

**Approval hygiene** (automatic): a merge whose approve landed but whose pinned merge was then
refused would leave a "policy-green" approval standing over bytes nobody re-reviewed, so the
execute path cleans up after itself — it first probes `gh pr view --json state` (a nonzero
merge exit does not prove the merge was refused; a CONFIRMED `MERGED` keeps the accurate
approval), then dismisses ONLY the ritual's own dangling approval with a message naming the
possible causes. Every NON-merge execute also sweeps the PR's reviews first and dismisses any
stale policy-green approval of the ritual's own that a crashed earlier run left standing —
otherwise it would keep satisfying branch protection while the fresh pass posts only a review,
or nothing at all.
Both remediations touch nothing but the ritual's own reviews and fail soft.

**Operator lever** (env, no source edit): `AUTOPILOT_PR_AUTOMERGE=off` disables merge planning
entirely — a policy-green PR queues for your eyes (nothing is posted on it; the reasoning shows
in the panel) instead of merging; unset or any other value keeps the default. The lever only narrows: no
value widens what may auto-merge past policy-green, and the security-hard rule applies
identically in every mode.

**Operator lever** (env, fleet-wide, not KEEPER-specific): `AUTOPILOT_ATTRIBUTION=off` strips
the `— ✈️` credit signature this ritual's comments/reviews (and every other outbound `gh`
conversational post — issue comments, PR reviews, mirror-pass notes) otherwise carry; unset or
any other value keeps signing (see `docs/ATTRIBUTION.md` §"one opt-out lever covers all four
channels"). `ghExec` (`apps/dashboard/src/flight/gh-exec.ts`) wires every ritual's `gh` calls
through `withAttribution()`, so the lever is checked once, centrally, not per-ritual. The SAME
lever also gates the `Assisted-by:` commit trailer (ATTRIBUTION channel 1): `fly.ts` resolves
`attributionEnabled()` once per firing and passes the result into `buildFiringPrompt`, which
drops the trailer instruction from the firing prompt's COMMIT step when it is `off` — one
env var, checked once, covering both the commits AUTOPILOT authors and the messages it posts.
To drop the trailer for ONE project only, add the line `Attribution: off` to that project's
SOUL instead (`commitAttributionEnabled()` in `flight/attribution.ts`); the `— ✈️` post
signature is unaffected.

**Verify necessity** (live): before judging gate/conflict state, each non-security PR's
diff is fetched (`gh pr diff`) and reverse-apply-checked against the current tree
(`git apply --reverse --check`, via a temp patch file); a clean reverse-apply means the
change is already present, and the decision policy above requests changes. A failed or
empty diff fetch leaves the check unassessed — it can only narrow toward request-changes,
never force a merge. Security-touching PRs skip the check entirely: the security-hard
rule outranks it, so no verdict could change their decision. The tree it judges is the
dashboard's own checkout, so before a clean reverse-apply becomes a verdict (or a forward
check names conflicting paths), the ritual confirms that tree can stand in for the base:
`git status --porcelain --untracked-files=no` must report nothing, and `git merge-base
--is-ancestor <head> HEAD` must say the PR's head is NOT in local history. A dirty tree,
or one that IS the PR (you ran `gh pr checkout`), leaves necessity unassessed instead of
telling the contributor their PR was "already fixed elsewhere" on the strength of your
own checkout.

**Partially landed (2026-09-04):** the first "does it genuinely improve" verdict shipped —
a PR that only DELETES tests now draws a reasoned request-changes instead of a shrug
(the test-deletion verdict; see `pr-review.ts`). The broader genuinely-improves judgment
and conflict resolution still fall through to request-changes/queue-for-human,
conservatively.

## 9. gh run babysitting (maintenance ritual slice 2)

Epic 0010 (`docs/epics/0010-maintenance-ritual.md`) inventoried the founder's manual
sweep and found five of its six named concerns already covered by existing machinery
(dependabot, `doc-freshness.ts`, `planRelease`) — but nothing watched CI runs on GitHub's
own infrastructure for a red run, a stuck run, or a workflow that never ran at all.
`pnpm dashboard:ci-status` (`control/ci-status.ts` — `ciRunReport`/`ciWorkflowStatus`,
injectable `gh` runner, never throws) closes that gap: for every workflow under
`.github/workflows/`, it fetches the single most recent run (`gh run list --workflow
<file> --limit 1`, GET only) and prints one line per workflow with its state and age.
Only a genuinely failing conclusion (`failure`/`cancelled`/`timed_out`/`action_required`/
`startup_failure`) is flagged as needing a look; an in-progress run is never flagged.
A "go look" signal for you or a KEEPER-style firing, never an auto-retry (this ritual
reports; it does not act). Requires the operator's own authenticated `gh` against the
live repo, so it is deliberately not wired into the CI gate.

The same report is also a cached `GET /api/ci-status` (board web-mtq70abw-opouz8,
`server/ci-status-route.ts` + `control/ci-status.ts`'s `createCiStatusApi`) — the
browser-reachable half of the CLI command above, since `ciWorkflowStatus` blocks the
request thread with one `execFileSync` per workflow file and a live dashboard poll
would otherwise pay that cost every tick. Cached for 60s, read-only, degrades to
`{ workflows: [] }` rather than a 500. The read and its consumer both landed: a
Keeper-tab-adjacent stat tile (`web/features/ci-status.ts`) polls the endpoint on its
own timer and renders one chip per workflow, staying hidden entirely when the report
is empty.

### When the Claude account runs dry

Claude Code tells every session how full the account's windows are and when they reset. A
flight keeps the last answer in `usage-limit.json` beside the database, and the Fly bar shows
it. When a window is used up, the flight waits until that reset plus a minute; a reset more
than six hours away ends the flight at once, and a takeoff in that time is refused with the
hour to come back. An API key gets no such answer: then the wait is a guess of 60, 120 and
240 minutes, as before.

Once a tenth of the week has passed, the same line also says where the week is going: room for
more flights, running out before the reset, or nearly used up. It is advice from a reading less
than an hour old. It starts no flight and slows none down.

When one step would help, a last sentence names it for the lanes and engine now in the Fly bar.
Running out early: one lane fewer, or, at one lane, a cheaper model. Room left: one lane more, only
if the check behind the Lucky button allows it now. Nearly used up: one lane on the cheapest model,
for something small that cannot wait. The Fly bar has no field for a Claude model: write a line
`Model: sonnet` in the project's SOUL, or set `AUTOPILOT_MODEL`, which wins over it. Codex and
Gemini lanes do not use the Claude week, so with one of them there is no such sentence. A Claude
flight writes the same advice once in its log, right after the containment check, without the
extra lane: it does not ask that check. Nobody acts on it but you.

### Asking what AUTOPILOT would answer

"What AUTOPILOT would answer" is a panel under "Fly for AUTOPILOT" on the main page. It is off
until you tick its consent and turn it on; after turning it off, it asks for the consent again. "Recommend on what waits" then gives
each proposal that waits for you one of three answers, with one sentence why: approve, not now,
or leave to you. **It only advises.** You still approve or reject on the project's board, and
nothing is approved, rejected, started or changed by a recommendation. It never asks by itself.

- **Kept from Claude:** `OPERATOR` and `VERDICT blocked` or `close` titles, and a proposal with a
  word about deleting, publishing, merging, installing, sending, secrets, permissions, safety
  rules or money. Code answers "leave to you" for those. It is a list of English and Hebrew
  words: broad, so it leaves many with you, but a proposal that says it in other words passes.
- **The cost:** one short question per proposal, on the model Ask uses, with no tools. At most 5
  per press, 20 in 24 hours and $1 in 24 hours. Each question may spend $0.20, and one that
  reports no price is counted at that. The check comes before a question, so the last one can go
  a little over.
- **The count:** "7 of 9 matched your answer" compares recommendations with what you did on the
  board. Approving matches "approve"; deleting the proposal matches "not now". Your first answer
  counts, whatever happens to the task later. Beside it stand how often it said "approve" and you
  rejected, and how many it left to you, which are not counted. A proposal that still waits or
  that was set aside is not in the numbers. You see the advice before you answer, so a high count
  also holds the times you followed it.
- **The files:** `autonomy.json` (your choice) and `recommendations.json` (the last 24 hours of
  questions and the last 500 recommendations), beside the database. A recommendation is made again
  when the proposal's text or AUTOPILOT's rules change. A choice that cannot be read
  is off. If the panel says the record cannot be read, nothing is asked: delete
  `recommendations.json` to start a new one, which also starts the count and the 24 hours again.

A project's own automatic mode is a separate switch, and this one does not change it.

## 10. OTLP span export (wiring an OTel collector)

Every firing already emits spans internally; setting one environment variable before
`dashboard:start` (or a CLI flight) exports them to any OpenTelemetry collector —
a local `otel-collector`, Honeycomb, Grafana Cloud, … Off by default: no endpoint
variable set means no export is attempted and nothing changes. The config is read once
per flight (`apps/dashboard/src/flight/otlp.ts`, the adoption of the engine's
`packages/engine/src/otlp.ts` mapping + transport), and the masthead's **OTLP** chip
shows whenever an endpoint is configured — chip visible means every flight is exporting.

The variables follow the [OpenTelemetry env var spec](https://opentelemetry.io/docs/specs/otel/protocol/exporter/)
(names and precedence), so a collector setup you already have works unchanged:

| Variable | Behavior |
|---|---|
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | Wins outright; used AS-IS (no path appended). |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Base URL fallback; `/v1/traces` is appended unless already present. |
| `OTEL_EXPORTER_OTLP_HEADERS` | `key1=value1,key2=value2` list, values URL-decoded per spec. |
| `OTEL_EXPORTER_OTLP_TRACES_HEADERS` | Same format, layered OVER the generic headers (matching endpoint precedence). |

**Only HTTP/JSON is supported** — the engine's transport posts a JSON body, not
protobuf, so `OTEL_EXPORTER_OTLP_PROTOCOL` is intentionally not read. Point it at a
collector's HTTP receiver (conventionally `:4318`), not the gRPC one (`:4317` — which
on this project is also the dashboard's own default port; an endpoint mistakenly aimed
there hits the dashboard, not a collector).

## 11. Project-page surfaces for captured-but-quiet telemetry

The headless-surfacing sweep (board `web-msnqqjmd-9bx0wd`) closed a recurring gap:
signals the engine already captured but no dashboard surface ever showed. Each got a
small, on-demand expression on the project page — none of them polls, none of them acts
on its own. Where they live and what a signal means (each label leads with a
stroke icon from the vendored Lucide set — epic 0025 — named in brackets below;
the words, not the icon, are what the doc and the screen reader go by):

**Flight console** [monitor] — a collapsed panel; expanding it fetches
`GET /api/flightlog?project=<id>`, a read-only tail of this project's flight process
stdout+stderr. The endpoint existed with zero UI consumers before the sweep; it is
scoped per project, so two concurrently flying folders never share one interleaved,
unattributable log. Nothing is fetched until the first expand, and a failed fetch
allows a retry on the next one.

**Detected backlog** [search] — the end-of-flight reconciliation sweep scores every open
board task's title against recent commit subjects and changed-file paths, catching work
shipped in an interactive session that never emitted a METRICS line (so its task never
flipped to done). This panel (`GET /api/backlog?project=<id>`) is where those candidates
land. Proposal-only: confirming one reuses the board's own "✓ done" action — nothing is
marked done without an explicit click — and a candidate matched only by shared file
paths gets no confirm button at all (that signal once produced 27 false confirm-done
proposals in a single screen), so it renders as an annotation.

**N blocked** [shield] — on a flight-log row and its per-firing trace: the
containment/read-hygiene guard denied N tool calls during that firing — it tried to
step outside its boundary and was stopped. The firing still ran to completion; a
non-zero chip on a shipped firing is a near-miss worth a look. (§5 covers the worse
case where something actually landed outside the target.)

**auto-fixed** [wrench] — same two surfaces: the gate failed a formatting check, mechanical
remediation fixed it automatically, and the firing shipped clean instead of reverting.

Every chip is keyboard-focusable and carries its full explanation as both tooltip and
`aria-label` — hover or focus for the sentence, no source-diving needed. The masthead's
**OTLP** chip (§10) shipped in the same sweep.

## 12. Fleet lane launcher (`dashboard fleet`)

Starting an N-way same-folder fleet used to mean POSTing `/api/fly` by hand once per
lane, remembering to stagger them, and hoping two lanes didn't both pull the same
board task and collide on the same files at commit time (the 3-lane ramp on
2026-08-27 paid for exactly that: two lanes claimed different tasks that both
touched `packages/engine/src/firing.ts`, and the sibling scan refused the second
commit — a paid round that shipped nothing). `dashboard fleet` is the in-repo
launcher that closes both gaps:

```
pnpm dashboard:fleet <folder> <lanes> [firings] [budgetUsd]
```

- `folder` — the target repo to fly (same argument `dashboard start` takes).
- `lanes` — how many lanes to launch, default 3. Lane 1 is the base lane (no
  `instanceId`, exactly like a solo flight); lanes 2..N are named `fleet-2`,
  `fleet-3`, … to match the worktrees already on disk
  (`fly-autopilot`, `fly-autopilot--fleet-2`, …) — deliberately no `fleet-1`.
- `firings` / `budgetUsd` — per-lane, same meaning as `dashboard start`'s
  equivalents; default to 1 firing at the configured default budget.

Before launching, it partitions the open board across the lane count with
`buildFleetLaunchPlan` (`flight/fleet-launch.ts`) — the same cohesion-aware,
hub-rule partitioner `scope-partition.ts` was written for (§ Fleet scope
partitioner in `docs/DOCTRINE-COORDINATION.md`): same-area tasks stay on one lane,
so two lanes are never mid-flight on files the partition can see are related.
Each lane's slice rides as `taskScope` on its own `POST /api/fly`.

Lanes are **not** POSTed back-to-back. Every lane onboards against the same
target repo, and the git-lock-taking opening phase (`lockRepo` →
`ensureOnFlight` → `checkoutBranch`) is per-repo, not per-worktree — three
simultaneous POSTs raced `.git/index.lock` live on 2026-08-27 and the third
lane died before it ever reached its worktree. `AUTOPILOT_FLEET_STAGGER_MS`
(default `20000`) sets the delay between each lane's POST; the flights
themselves then run concurrently in their own worktrees as intended.

Requires a dashboard server already running against the target project
(`dashboard start` first) — the launcher POSTs to that server's own
`/api/fly`, it does not spawn one. Output is one line per lane
(`<lane>: <status> started|not started — N task(s) reserved`), ending
`— <reason>` for a lane the dashboard refused and `— preflight warns: …`
for a started lane that flies past a warning (see §1); a lane whose
POST couldn't even reach the dashboard is reported without aborting the rest,
and the command exits non-zero if any lane failed to reach the server (a
non-2xx the dashboard itself answered is still an exit-0 run — that's an
honest per-lane refusal, not a launcher failure).

The Fly bar has an in-app counterpart for the sizing decision the CLI leaves to
you: the icon-only clover button beside **Fire**, named "I'm feeling lucky"
for screen readers (`GET /api/lucky`, rolled by
`flight/lucky-plan.ts`). It probes this machine — CPU load from a two-sample
`os.cpus()` delta (Windows has no loadavg), free RAM, logical cores — plus the
flight registry and the target folder's board, then fills Lanes/Firings/$ with
a launch sized to what the box can carry right now. Lanes are the minimum of
three bounds (about three idle cores per lane, about 1.5 GB free RAM per lane
above a 4 GB reserve, at least two queued tasks per lane), capped at 8; firings
are sized to drain each lane's shard, clamped to 2–4. It refuses outright, with
the reason painted in the bar, when a flight is already running, the board has
no queued tasks, free RAM is under the 4 GB floor, or CPU is above 85% — and a
broken probe answers that same refusal shape rather than a 5xx. Every bound is
printed as one reasoning line so the dice can be audited, and the CPU line
rides along with the rolled plan as the bar's machine-load hint, not just the
final lane count. Filling only: **Fire** stays your click and your quota
spend, the same never-auto-launch stance the bar has always had. Born of the
2026-09-03 incident where a blind 8-lane launch pegged a 12-core box at 99%
CPU, froze the operator's foreground work, and starved the dashboard into its
own BE-RIGHT-BACK overlay — the three-idle-cores-per-lane ratio was tightened
further (from two) after a near-idle probe still let a 4-lane round climb to
~100% CPU once its gates actually ran (board web-mtsvcibf-bh6asp).

### A lane parked with an unverified head

Only a gate-judged lane head is ever published into the flight branch
(`apps/dashboard/src/flight/lane-head.ts`). When a firing's gate could not
judge its commit — most often a second file left uncommitted beside it —
or the firing died mid-unit and left a `wip(autopilot): checkpoint`
commit (an unfinished unit, never published), the lane log says so and
every sync-back after it is withheld:

```
  ⏸ sync-back withheld: firing 109 unverifiable: refused: uncommitted changes remain after the commit — … — parked on autopilot/flight-worktree-fly-autopilot--fleet-4 until a green firing verifies the head
  ⚠ flight-end sync-back still refused: withheld: … — an unverified head is never published
```

The flight end files a `STRANDED SYNC-BACK` task in the inbox naming the
lane branch and the rescue ref. At the lane's next launch the parked head
is moved aside — kept under `refs/autopilot/parked/<lane branch>/<sha8>`,
the lane branch reset onto the shared tip — and the lane flies fresh:

```
  🪺 parked head moved aside: moved 42f40654 aside under refs/autopilot/parked/autopilot/flight-worktree-fly-autopilot--fleet-2/42f40654 and reset '…' onto 'autopilot/flight' — this lane flies fresh; …
```

The same happens to a commit whose flight ended before its checks did, by
Stop, a crash or a power cut. The launch line above then ends with `the last
flight ended before its checks did: nobody tested this head`. No inbox task
names the ref, because that flight could not write one. Each firing
is recorded before it starts; if that record cannot be written, the firing
does not start (`flight/lane-head-store.ts`).

To pick the unit back up: `git for-each-ref refs/autopilot/parked` lists
every kept head; `git checkout -b <name> <ref>` gives you the branch to
finish and gate by hand, or to merge into the flight branch yourself. A
lane that could not be moved aside (a dirty worktree) prints `⚠ parked
head stays parked` and waits for you to commit or stash the leftovers.

The task names the head it stranded (`… parked on <lane branch> at
<sha12> — …`), and you do not close it yourself. Once that head is on the
flight branch, whether a later sync-back or your own merge put it there,
the next flight's start closes the task (`flight/strand-tasks.ts`):

```
  ✓ stranded-work task done (its head has landed): ap-…-strand — STRANDED SYNC-BACK: …
```

A task filed before heads were recorded names none and stays open until
you close it.

### A lane that will not sync back while another flight flies the checkout

A flight that cannot set up its worktree flies the folder's own checkout
instead (`Flight isolation: worktree setup failed … — flying <folder>
directly.`). It refuses to start that way while another flight is live, and
once it is flying it holds `autopilot-primary-flight.lock` in the repository's
git dir until it ends. Any lane launched after it then leaves that checkout
alone, because a merge would move HEAD under the firing working there:

```
  ⚠ worktree sync-back skipped: refusing to sync: a flight is flying '<folder>' directly (pid 12345); a merge now would move HEAD under its live firing
  📄 self-study update skipped (a sibling flight held the ritual or sync-back lock too long, or is flying this checkout directly).
```

Nothing is lost. The lane's commits stay on its own branch, and the first
sync-back after that flight ends takes them. A lane whose flight-end sync-back
was refused this way files the `STRANDED SYNC-BACK` task described above. A
lock left by a flight that died names no live process, and every lane
ignores it.

## 13. Social flight weave-in (`AUTOPILOT_SOCIAL_FLIGHT`)

Off by default. Epic 0016 (`docs/epics/0016-github-social-flight.md`) weaves a GitHub social
pass into an ordinary flight; the toggle is the environment variable read by `fly.ts` at three
points and decided inside `apps/dashboard/src/flight/social-flight-pass.ts`:

- `AUTOPILOT_SOCIAL_FLIGHT=start` — one pass at takeoff, right before the first firing.
- `AUTOPILOT_SOCIAL_FLIGHT=end` — one pass with the other end-of-flight sweeps.
- `AUTOPILOT_SOCIAL_FLIGHT=full` — all three: takeoff, one `interval` pass between every two
  firings (after each firing that still has another planned one after it — never after the
  last, where the end pass speaks instead), and the end-of-flight pass. There is no toggle
  value for "only between firings"; `interval` runs under `full` alone.
- Unset, empty, or any other value — `off`. The parser fails closed: a misspelling never turns
  a pass ON, because an unrecognized value must never be read as permission to speak on GitHub.

**Per flight, from the fly bar:** the gear's launch settings carry a **Social pass** select —
`default`, `off`, `at takeoff` (`start`), `at landing` (`end`), `takeoff, between firings,
landing` (`full`). Anything but `default` overrides `AUTOPILOT_SOCIAL_FLIGHT` for that one
flight only (sent as `socialFlight` on `POST /api/fly`, fail-closed-parsed the same way);
`default` sends nothing, so the flight inherits the dashboard's own env. A multi-lane launch
(Lanes above 1) refuses a non-default choice instead of dropping it — `/api/fleet` carries no
per-lane override.

**What a pass does today (read-only):** resolves the acting identity (`gh api user` + `gh repo
view` — the repo owner flies as `maintainer`, anyone else as `user`), inventories its own
submissions and every open thread, and runs the protocol engine's budget/dedup/role gate over
the pass's candidate actions — a comment that would answer a question asked of some other
human is refused outright, never posted in their place. No candidate source is wired yet
(deriving candidates from
mirror-pass findings is its own slice), so the verdict is empty and **nothing is posted** — the
execute half is deliberately unwired until there is something real to say. Every run prints one
flight-log line, with the caps visible per epic law 4:

```
  🗣 social pass (start) as @you [maintainer] on you/repo — 12 own submission(s), 7 open thread(s); caps ≤1 new issue(s), ≤3 comment(s); 0 candidate(s): 0 allowed, 0 queued, 0 duplicate, 0 refused (read-only pass — nothing posted).
```

**Why it did not run** (the toggle was on, but the log shows a skip instead):

- `skipped: the flown folder is not this engine checkout` — `gh` runs in the engine's own
  checkout, so a flight over some other folder would speak for THIS repository; the same
  self-target guard the stale-claim and doc-freshness sweeps carry (§7). Expected, not a fault.
- `skipped: gh is not connected or not authenticated for this repo` — the identity read came
  back empty (no `gh`, not logged in, or not a GitHub repo). Connect `gh` (`gh auth login`, or
  the dashboard's connect screen) and fly again; the pass never guesses at its own identity.
- No line at all — the toggle is `off` for that phase (e.g. `start` prints nothing at the end,
  and only `full` ever prints an `interval` line).

The pass is best-effort: a `gh` hiccup is logged as a skip and never fails the flight. A flight
that stops early (pause, budget, STOP) may print one `interval` line right before its `end`
line — both are reads, so nothing is said twice on GitHub.

**Fly GitHub alone (`AUTOPILOT_FLY_TARGET=github`):** a flight that flies the GitHub surface
and never the code tree — `AUTOPILOT_FLY_TARGET=github pnpm dashboard:fly <folder>` runs ONE
social pass, then a read-only mirror-pass preview, and stops. No onboarding (its backup writes
git refs), no worktree, no firings, no lock. Choosing this target is the opt-in, so
`AUTOPILOT_SOCIAL_FLIGHT` is not consulted. The self-target guard and the gh check still apply.
The log prints the pass line, then the mirror preview line, then the `🗣 SOCIAL debrief:` line.
That digest is also stored, so the project's FLIGHT DEBRIEF
panel shows its **Social:** line like a code flight's — but only into a store that already
exists, under a folder it already knows as a project. This mode never creates a store or
registers a project; when it cannot store the digest, the log says so on the next line. The
process exits 1 when the pass was refused, since the flight did nothing. Unset or empty means `code`, which is every ordinary flight. Any other value,
including a wrong case, refuses to take off: a misspelt `github` must not turn into a flight that
edits the tree.

The mirror preview is the reconcile plan `GET /api/mirror-pass` shows (§7), counted over the
project's `github-<n>` board tasks:

```
  🪞 mirror pass: 9 github-linked board task(s) checked — 2 to close, 0 to reopen, 1 unverified note(s), 0 to settle, 6 already in sync (read-only — apply from the dashboard's mirror-pass button).
```

Nothing is closed, reopened or commented on. Applying a finding still takes the project page's
**Mirror pass** panel and its confirm-guarded **Run mirror pass** button. The preview runs only
after the social pass itself ran, so a refused pass prints no mirror line. A missing store, a
folder never onboarded as a project, or a failed store or `gh` read also prints none. These are
quiet skips and never fail the flight. When the preview ran, its counts join the debrief line as
`mirror pass previewed …` and the FLIGHT DEBRIEF panel's **Social:** line as a
`mirror previewed …` chip, worded as a preview, never as applied.

**Per flight, from the fly bar:** the gear's launch settings carry a **Fly target** select —
`default`, `the code tree` (`code`), `GitHub only` (`github`). Anything but `default` sets
`AUTOPILOT_FLY_TARGET` for that one flight only (sent as `flyTarget` on `POST /api/fly`, which
refuses a value it cannot read before any spawn); `default` sends nothing, so the flight inherits
the dashboard's own env. A multi-lane launch (Lanes above 1) refuses a non-default choice instead
of dropping it, since `/api/fleet` carries no fly target. The select locks while a flight runs.

## 14. Quick reference

| Symptom | Section |
|---|---|
| `dashboard:start` fails, or an old server answers on 4317 | §2 |
| Dashboard/flight telemetry looks wrong or a write crashed mid-flight | §3 |
| "a flight is already running" but nothing is actually running | §4 |
| A flight committed somewhere it shouldn't have | §5 |
| A firing ran on an unexpected model, or you want to pin/tune the model | §6 |
| A `CLOSED-TASK AUDIT:` / `DOC-FRESHNESS:` task showed up asking for approval | §7 |
| A PR on the canonical repo got merged / bounced / held automatically | §8 |
| You want to check whether a GitHub Actions workflow is red or stuck | §9 |
| You want flight spans in your OTel collector, or wonder why the OTLP chip is showing | §10 |
| You want a flight's raw stdout/stderr, or an "N blocked" / "auto-fixed" chip appeared on a firing | §11 |
| The Detected-backlog panel proposes a task is already done | §11 |
| You want to launch an N-way same-folder fleet without lanes colliding on files | §12 |
| You turned on the GitHub social pass and want to know what it did, or why it skipped | §13 |
| Anything else | `pnpm dashboard:doctor`, then check `.autopilot-run/dashboard.log` / `.autopilot/flight.log` |
