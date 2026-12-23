#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { DashboardControl } from './control.js';
import { ghDoctorCheck } from './gh-doctor.js';
import { ciRunReport } from './ci-status.js';
import { maintenanceSweepReport } from './maintenance-sweep.js';
import { DEFAULT_PORT } from '../server/server.js';
import { waitForHealth } from '../ready.js';
import { openBrowser } from '../browser.js';
import { openWhenReady, type OpenWhenReadyDeps } from './open-when-ready.js';
import { runWatchdog } from './watchdog.js';
import {
  flightWatchdogTick,
  createFlightWatchdogControl,
  canSpawnFlight,
  parseWatchArgs,
  watchEngineClause,
  watchFlyBody,
} from './flight-watchdog.js';
import { firingEngineRequestFromEnv, type FiringEngineRoute } from '../flight/firing-engine.js';
import {
  parseTaxonomySeedArgs,
  runTaxonomySeed,
  summarizeTaxonomySeed,
} from '../flight/taxonomy-seed.js';
import {
  reconcileOwnedWork,
  listOwnedWorkTasks,
  ownedWorkCandidates,
} from '../flight/owned-work-reconcile.js';
import { ghExec } from '../flight/gh-exec.js';
import { fleetFlightWatchdogTick, type FleetFlightWatchdogControl } from './fleet-watchdog.js';
import { landWatchdogTick, createLandWatchdogControl } from './land-watchdog.js';
import { createSpawnFlight } from '../flight/spawn-flight.js';
import { DEFAULT_BUDGET_USD } from '../flight/runner.js';
import { deriveFlyProjectId, flightLogFileName } from '../flight/lock.js';
import { resolveDbPath } from '../read/config.js';
import { renderFleetReport } from '../read/fleet-report.js';
import { isEvaluationDocsOn, setEvaluationDocs } from '../flight/round-evaluation.js';
import { readRoutedFirings, renderScoreboard } from '../flight/model-scoreboard.js';
import {
  readReportFirings,
  readReportConvergence,
  readReportEscalations,
  readReportDemotions,
  readParkedLanes,
} from '../read/fleet-report-source.js';
import { runFleetLaunch, parseFleetCliArgs } from '../flight/fleet-launch.js';
import { evaluatePreflight, formatPreflight } from '../flight/preflight.js';
import { gatherPreflightFacts } from '../flight/preflight-facts.js';
import { storedGateOf } from '../flight/flight-gate.js';
import {
  openStore,
  listProjects,
  recentTasks,
  vacuumStore,
  isAutoApproveOn,
  setAutoApprove,
  type ProjectRow,
} from '@autopilot/store';
import type { ControlConfig } from './types.js';
import type { LandingExecuteApiResult } from '../landing/execute.js';

/** `watch`'s default check cadence — how often the daemon probes the server. */
const DEFAULT_WATCHDOG_INTERVAL_MS = 15_000;

function out(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** DashboardControl.stop()/restart() throw on refusal — AUTOPILOT_FLIGHT=1
 *  (control.ts's suicide guard), or restart() unable to confirm the old
 *  server actually died (BUG web-mto5bxd1-x00maq) — surfaced here as a
 *  message + non-zero exit instead of a raw stack trace, since a flight or
 *  an operator reading this output is the actual audience. */
function reportRefusal(err: unknown): void {
  out(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}

const openDeps: OpenWhenReadyDeps = {
  waitForHealth,
  openBrowser,
  out,
  noOpen: process.env['AUTOPILOT_NO_OPEN'] === '1',
};

/** The landing-ritual half of RING-0 SUPERVISOR (web-msq9hfhd-ebmy8k): POSTs
 *  to the LIVE dashboard server's own `/api/landing/execute` — the exact
 *  same gate-then-merge policy the dashboard's LANDING card EXECUTE button
 *  drives, including its already-wired rebuild+restart for a self-hosted
 *  target (server/main.ts's `selfRestart`). Reusing that endpoint (instead
 *  of a second in-process implementation here) means the watchdog never
 *  needs its own rebuild/restart logic at all. A network hiccup degrades to
 *  "landed nothing this tick" — the next tick simply retries. */
function createHttpLand(
  port: number,
): (projectId: string) => Promise<LandingExecuteApiResult | null> {
  return async (projectId) => {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/landing/execute`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ project: projectId }),
      });
      return (await res.json()) as LandingExecuteApiResult;
    } catch {
      return null;
    }
  };
}

/** Fleet mode's flight-spawn seam (RING-0 FLEET WATCHDOG,
 *  docs/epics/0003-ring-0-fleet-watchdog.md, web-msqhh7kh-ptjodv): POSTs to
 *  the LIVE dashboard server's own `/api/fly` — the exact same
 *  FlightRunnerRegistry `start()` path the manual multi-fly UI already
 *  drives, including its `already flying — one flight at a time` per-folder
 *  refusal and its `maxConcurrent` FIFO queue. Routing fleet spawns through
 *  this HTTP seam (instead of a raw child spawn, like the single-folder path
 *  below uses) is what makes the operator's concurrency cap hold fleet-wide
 *  with no second cap implemented here. A network hiccup or a same-folder
 *  refusal degrades to "nothing spawned this tick" — harmless, the next tick
 *  simply retries. `initiatedBy: 'fleet-watchdog'` (StartFlightInput,
 *  flight/runner.ts) is the epic's last acceptance criterion: it rides the
 *  request into the registry's FlightStatus so the dashboard's per-project
 *  flight card can tell an operator this project started flying on its own,
 *  not because they clicked Fly. `engine` is the watch's own engine choice
 *  (epic 0036, `watchFlyBody`). */
function createHttpSpawnFlight(
  port: number,
  engine: FiringEngineRoute | undefined,
): (folder: string) => void {
  return (folder) => {
    void fetch(`http://127.0.0.1:${port}/api/fly`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(watchFlyBody(folder, engine)),
    }).catch(() => {});
  };
}

const here = dirname(fileURLToPath(import.meta.url)); // dist/control
const config: ControlConfig = {
  stateDir: join(process.cwd(), '.autopilot-run'),
  serverEntry: join(here, '..', 'server', 'main.js'),
  port: Number(process.env['AUTOPILOT_DASHBOARD_PORT'] ?? DEFAULT_PORT),
  nodeBin: process.execPath,
};

const control = new DashboardControl(config);
const command = process.argv[2] ?? 'status';

async function main(): Promise<void> {
  switch (command) {
    case 'start': {
      await openWhenReady(control.start(), openDeps);
      break;
    }
    case 'stop': {
      try {
        control.stop();
        out('dashboard stopped');
      } catch (err) {
        reportRefusal(err);
      }
      break;
    }
    case 'status': {
      const r = control.status();
      out(r.state === 'running' ? `running (pid ${r.pid}) → ${r.url}` : r.state);
      break;
    }
    case 'restart': {
      try {
        await openWhenReady(await control.restart(), openDeps);
      } catch (err) {
        reportRefusal(err);
      }
      break;
    }
    case 'doctor': {
      // The optional gh probe runs HERE, not in DashboardControl.doctor():
      // `gh auth status` may touch the network, and the in-process doctor
      // callers must not pay that latency (epic 0006 slice 1).
      for (const c of [...control.doctor(), ghDoctorCheck()]) {
        out(`[${c.ok ? 'ok' : '!!'}] ${c.name}: ${c.detail}`);
      }
      // `doctor <folder>` adds the flight PREFLIGHT for that target — the
      // same go/no-go the Fly button and the fleet launcher apply, so a
      // refused launch can be understood and fixed from the terminal.
      const preflightFolder = process.argv[3];
      if (preflightFolder !== undefined) {
        const report = evaluatePreflight(
          gatherPreflightFacts(resolve(preflightFolder), dirname(resolveDbPath()), {
            savedGate: storedGateOf(resolveDbPath(), resolve(preflightFolder)),
            repoRoot: resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'),
          }),
        );
        out(`preflight for ${resolve(preflightFolder)}:`);
        for (const line of formatPreflight(report)) out(line);
        if (!report.go) process.exitCode = 1;
      }
      break;
    }
    case 'ci-status': {
      // gh run babysitting (epic 0010 slice 2, board web-mstdokr6-qgxqz8):
      // read-only, latest run per workflow file — never retries or cancels.
      for (const r of ciRunReport()) {
        out(`[${r.ok ? 'ok' : '!!'}] ${r.workflow}: ${r.detail}`);
      }
      break;
    }
    case 'maintenance-sweep': {
      // Unifying triage surface (epic 0010 slice 3, board web-mstdokr6-qgxqz8):
      // dependabot backlog + doc-freshness drift + release plan + CI runs,
      // one read instead of six. Read-only throughout.
      const r = await maintenanceSweepReport();
      out(`[${r.dependabot.ok ? 'ok' : '!!'}] dependabot: ${r.dependabot.detail}`);
      out(`[${r.docFreshness.ok ? 'ok' : '!!'}] doc-freshness: ${r.docFreshness.detail}`);
      for (const f of r.docFreshness.findings) {
        out(`      - ${f.doc}: ${f.newestStaleSubject} changed more recently`);
      }
      out(`[${r.release.ok ? 'ok' : '!!'}] release: ${r.release.detail}`);
      for (const c of r.ciRuns) {
        out(`[${c.ok ? 'ok' : '!!'}] ci: ${c.workflow}: ${c.detail}`);
      }
      break;
    }
    case 'taxonomy-seed': {
      // Epic 0019 "GitHub Steward" slice 1 (docs/epics/0019-github-steward.md,
      // board web-mtrh1hjq-760dic): stamps the house label scheme + starter
      // milestones (docs/GOVERNANCE.md) onto the current repo. Role-gated —
      // a guest identity (or one that fails to resolve) writes nothing.
      // `--labels-only` skips the starter milestones, `--dry-run` writes
      // nothing and lists the plan (board ap-musvu2h1-2).
      const args = parseTaxonomySeedArgs(process.argv.slice(3));
      if (!args.ok) {
        out(`unknown option: ${args.unknown}`);
        out('usage: dashboard taxonomy-seed [--labels-only] [--dry-run]');
        process.exitCode = 1;
        break;
      }
      const summary = summarizeTaxonomySeed(
        await runTaxonomySeed(ghExec, args.options),
        args.options,
      );
      for (const line of summary.lines) out(line);
      if (!summary.ok) process.exitCode = 1;
      break;
    }
    case 'owned-work-reconcile': {
      // EPIC 0033 slice 1 INGEST's own follow-up (docs/epics/0033-owned-work.md
      // §3, board web-mubk7ox9-z7cdu0): `owned-work-reconcile.ts` shipped as a
      // correct, independently-testable unit with no caller anywhere in the
      // tree — this gives it the same CLI-only entry point `taxonomy-seed` got
      // at epic 0019 slice 1, before either ritual had a dashboard panel. The
      // OWNED WORK board section and masthead count (slice 2's UI) stay a
      // separate, larger follow-up.
      const target = resolve(process.argv[3] ?? process.cwd());
      const projectId = deriveFlyProjectId(target);
      const store = openStore(resolveDbPath());
      try {
        // Unpaged `github-%` rows, not `recentTasks`'s 30-row page — the same
        // candidate pool the takeoff sweep reads, for the same reason (see
        // `ownedWorkCandidates`): a buried owned task must still refocus.
        const existingTasks = ownedWorkCandidates(store, projectId);
        const result = await reconcileOwnedWork(ghExec, store, projectId, existingTasks);
        out(
          `[ok] owned-work-reconcile: ${result.created} created, ${result.focused} focused, ` +
            `${result.released} released, ${result.commented} commented`,
        );
        // slice 2 "SEE IT" (docs/epics/0033-owned-work.md §4)'s CLI-first
        // glimpse — re-read rather than reuse `existingTasks`, which predates
        // the writes above, so a task this same pass just created or
        // released is counted correctly.
        const ownedNow = listOwnedWorkTasks(recentTasks(store.db, projectId));
        out(`[ok] owned-work: ${ownedNow.length} task(s) owned right now`);
      } finally {
        store.close();
      }
      break;
    }
    case 'auto-mode': {
      // AUTO MODE (operator, 2026-09-26): `auto-mode on|off|status [folder]` —
      // whether that folder's agent proposals enter the pool without the ✓.
      const action = process.argv[3] ?? 'status';
      if (action !== 'on' && action !== 'off' && action !== 'status') {
        out('usage: dashboard auto-mode on | off | status [folder]');
        process.exitCode = 1;
        break;
      }
      const target = resolve(process.argv[4] ?? process.cwd());
      const projectId = deriveFlyProjectId(target);
      const store = openStore(resolveDbPath());
      try {
        if (action !== 'status' && !setAutoApprove(store, projectId, action === 'on', Date.now())) {
          out(`auto mode: no project ${projectId} — fly or onboard ${target} first`);
          process.exitCode = 1;
          break;
        }
        out(
          isAutoApproveOn(store, projectId)
            ? `auto mode is ON for ${projectId}: proposals enter the pool on their own (OPERATOR and VERDICT blocked/close still wait for you)`
            : `auto mode is OFF for ${projectId}: every proposal waits for your approval`,
        );
      } finally {
        store.close();
      }
      break;
    }
    case 'evaluation-docs': {
      // THE ROUND EVALUATES ITSELF (2026-09-27): `evaluation-docs on|off|status
      // [folder]` — whether each round's evaluation is also committed to
      // docs/evaluations/ with the round (flight/round-evaluation.ts).
      const action = process.argv[3] ?? 'status';
      if (action !== 'on' && action !== 'off' && action !== 'status') {
        out('usage: dashboard evaluation-docs on | off | status [folder]');
        process.exitCode = 1;
        break;
      }
      const target = resolve(process.argv[4] ?? process.cwd());
      const projectId = deriveFlyProjectId(target);
      const store = openStore(resolveDbPath());
      try {
        if (
          action !== 'status' &&
          !setEvaluationDocs(store, projectId, action === 'on', Date.now())
        ) {
          out(`evaluation docs: no project ${projectId} — fly or onboard ${target} first`);
          process.exitCode = 1;
          break;
        }
        out(
          isEvaluationDocsOn(store, projectId)
            ? `evaluation docs are ON for ${projectId}: each round's evaluation is committed to docs/evaluations/ with the round`
            : `evaluation docs are OFF for ${projectId}: rounds are evaluated into the dashboard only`,
        );
      } finally {
        store.close();
      }
      break;
    }
    case 'fleet-report': {
      // THE FLEET REPORT (2026-09-25): one repeatable evaluation of a
      // folder's recent firings and convergence verdicts — read-only.
      const target = resolve(process.argv[3] ?? process.cwd());
      const asked = Number(process.argv[4]);
      const days = Number.isFinite(asked) && asked > 0 ? asked : 7;
      const projectId = deriveFlyProjectId(target);
      const since = Date.now() - days * 24 * 60 * 60 * 1000;
      const store = openStore(resolveDbPath(), { readonly: true });
      try {
        const lines = renderFleetReport(
          readReportFirings(store.db, projectId, since),
          readReportConvergence(store.db, projectId, since),
          `${projectId}, last ${days} day(s)`,
          readParkedLanes(target, projectId),
          readReportEscalations(store.db, projectId, since),
          readReportDemotions(store.db, projectId, since),
        );
        for (const line of lines) out(line);
        out('');
        for (const line of renderScoreboard(readRoutedFirings(store, projectId, Date.now()))) {
          out(line);
        }
      } finally {
        store.close();
      }
      break;
    }
    case 'vacuum': {
      // Operator-invoked housekeeping (packages/store/src/maintenance.ts):
      // reclaims the FTS5 `project_search` freelist. Deliberately not run by
      // `watch` or any other automatic ritual — VACUUM briefly needs as much
      // free disk as the store file itself, and rewrites the whole file, so
      // it must never fire while a sibling lane could be mid-transaction on
      // the same store.
      const store = openStore(resolveDbPath());
      try {
        const r = vacuumStore(store);
        const beforeMb = (r.sizeBeforeBytes / (1024 * 1024)).toFixed(1);
        const afterMb = (r.sizeAfterBytes / (1024 * 1024)).toFixed(1);
        const reclaimedMb = ((r.sizeBeforeBytes - r.sizeAfterBytes) / (1024 * 1024)).toFixed(1);
        out(`vacuum: ${beforeMb} MB → ${afterMb} MB (reclaimed ${reclaimedMb} MB)`);
      } finally {
        store.close();
      }
      break;
    }
    case 'keepalive': {
      // SURVIVING A REBOOT (2026-09-18: after a restart the dashboard stayed
      // down until someone started it by hand). The
      // server-lifecycle half of the RING-0 supervisor and nothing else: no
      // flight spawning, no landing. `watch` owns those and would fly every
      // idle project — the last thing an unattended logon task should do.
      // `pnpm dashboard:autostart` registers exactly this command (via
      // KEEPALIVE-DASHBOARD.cmd) in the user's Startup folder.
      const keepaliveMs = Number(
        process.env['AUTOPILOT_WATCHDOG_INTERVAL_MS'] ?? DEFAULT_WATCHDOG_INTERVAL_MS,
      );
      out(
        `keepalive: checking every ${keepaliveMs}ms — starts the dashboard when it is not running, ` +
          'nothing else. Ctrl+C to stop.',
      );
      const keepaliveAc = new AbortController();
      const stopKeepalive = (): void => keepaliveAc.abort();
      process.on('SIGINT', stopKeepalive);
      process.on('SIGTERM', stopKeepalive);
      await runWatchdog(
        control,
        {
          intervalMs: keepaliveMs,
          onTick: (r) => {
            if (r.revived) out(`  ↻ started dashboard server → ${r.status.url}`);
          },
        },
        keepaliveAc.signal,
      );
      process.off('SIGINT', stopKeepalive);
      process.off('SIGTERM', stopKeepalive);
      out('keepalive stopped.');
      break;
    }
    case 'watch': {
      const intervalMs = Number(
        process.env['AUTOPILOT_WATCHDOG_INTERVAL_MS'] ?? DEFAULT_WATCHDOG_INTERVAL_MS,
      );
      // Flight spawning (RING-0 SUPERVISOR, web-msq9hfhd-ebmy8k): naming a
      // folder opts THIS watch session into also keeping that one project
      // flying — every tick, spawn a flight whenever it's idle (never
      // onboarded or sitting `registered`). Omitting the folder (or passing
      // a bare `--`, parseWatchArgs's guard against board web-mtqanfe4-pil22i)
      // keeps the exact server-lifecycle-only behavior this command always had.
      const watchArgs = parseWatchArgs(process.argv.slice(3, 7), DEFAULT_BUDGET_USD);
      const flyFolder = watchArgs.flyFolder;
      // Epic 0036: the engine this watch's own env names. A single-folder
      // flight inherits it as its child's env; a fleet spawn carries it in
      // its `/api/fly` body (`watchFlyBody`). A setting no flight could fly
      // stops the watch here, once, instead of refusing every spawn unseen.
      const watchEngine = firingEngineRequestFromEnv(process.env);
      if (!watchEngine.ok) {
        reportRefusal(`watch refused: ${watchEngine.reason}`);
        break;
      }
      // Guards the race between "spawned a flight" and "the flight finished
      // onboarding and wrote status='flying' to the store" (fly.ts) — without
      // it, a tick landing inside that window would see the project still
      // idle and spawn a second child. The second child is harmless either
      // way (fly.ts's own FileInstanceLock refuses a concurrent flight
      // against the same store), but tracking the exact child we launched
      // avoids the wasted spawn entirely instead of relying on that backstop.
      let spawnedFlightRunning = false;
      // Keyed the same per-folder way as the dashboard server (server/main.ts)
      // so a flight this watchdog spawns lands its log where the dashboard's
      // own /api/flightlog?project=<id> would look for it too.
      const rawSpawnFlight = createSpawnFlight(
        fileURLToPath(new URL('../fly.js', import.meta.url)),
        (folder) =>
          join(process.cwd(), '.autopilot', flightLogFileName(deriveFlyProjectId(folder))),
      );
      const watchFirings = watchArgs.firings;
      const watchBudgetUsd = watchArgs.budgetUsd;
      // TOTAL-SPEND mode (mirrors fly.ts's own argv[5]): a fourth arg present
      // means "keep firing until the remaining budget can't fund another
      // firing" instead of stopping at the fixed `firings` count — otherwise
      // the watchdog's flight spawning had no way to reach the mode the
      // dashboard UI and `pnpm dashboard:fly` already expose.
      const watchTotalBudgetUsd = watchArgs.totalBudgetUsd;
      const flightControl = flyFolder
        ? createFlightWatchdogControl({
            dbPath: resolveDbPath(),
            targetFolder: resolve(flyFolder),
            spawnFlight: (...args) => {
              const child = rawSpawnFlight(...args);
              spawnedFlightRunning = true;
              child.onExit(() => {
                spawnedFlightRunning = false;
              });
              return child;
            },
            firings: watchFirings,
            budgetUsd: watchBudgetUsd,
            ...(watchTotalBudgetUsd !== undefined ? { totalBudgetUsd: watchTotalBudgetUsd } : {}),
          })
        : null;
      // Landing (RING-0 SUPERVISOR, web-msq9hfhd-ebmy8k): the same opt-in
      // folder also keeps that project's completed work landed — hands-free,
      // no operator click on the LANDING card required. Re-entrancy guarded
      // the same way as flight spawning (`landInProgress`, below).
      let landInProgress = false;
      const landControl = flyFolder
        ? createLandWatchdogControl({
            dbPath: resolveDbPath(),
            targetFolder: resolve(flyFolder),
            land: createHttpLand(config.port),
          })
        : null;
      // Fleet mode (RING-0 FLEET WATCHDOG, docs/epics/0003-ring-0-fleet-
      // watchdog.md, web-msqhh7kh-ptjodv): omitting the folder ticks EVERY
      // registered project instead of pinning one — opt-in exactly like the
      // single-folder path above (fleet mode never runs unless an operator
      // starts `watch` with no folder). Reuses flightWatchdogTick's
      // FLYABLE_STATUSES boundary (via fleetFlightWatchdogTick) and
      // landWatchdogTick unchanged, looped over listProjects() fresh every
      // tick; no new spawn, idle-boundary, or concurrency logic invented here.
      const httpSpawnFlight = createHttpSpawnFlight(config.port, watchEngine.route);
      // Per-project counterpart to the single-folder path's `landInProgress`
      // boolean — also read by the fleet flight control below so a project
      // whose land is mid checkout/merge is never handed a fresh flight spawn
      // (the same race `canSpawnFlight`'s `landInProgress` guards for one
      // folder, applied per row instead of once).
      const fleetLandInProgress = new Set<string>();
      const fleetFlightControl: FleetFlightWatchdogControl | null = flyFolder
        ? null
        : {
            listProjects: () => {
              const store = openStore(resolveDbPath());
              try {
                return listProjects(store.db).filter((p) => !fleetLandInProgress.has(p.id));
              } finally {
                store.close();
              }
            },
            spawnFlight: (project) => httpSpawnFlight(project.root_path),
          };
      out(
        `watchdog: checking every ${intervalMs}ms — owns start/revive/replace` +
          (flightControl ? ` + flight spawning + landing (${resolve(flyFolder!)})` : '') +
          (fleetFlightControl
            ? ' + fleet flight spawning + landing (all registered projects)'
            : '') +
          watchEngineClause(watchEngine.route) +
          '. Ctrl+C to stop.',
      );
      const ac = new AbortController();
      const stop = (): void => ac.abort();
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
      await runWatchdog(
        control,
        {
          intervalMs,
          onTick: (r) => {
            if (r.revived) out(`  ↻ revived dashboard server → ${r.status.url}`);
            // Only attempt a flight once the server itself is confirmed up —
            // the dashboard is what actually records the flight's progress —
            // never while a flight this daemon already launched is still
            // running, and never while a landing tick has the target repo
            // mid checkout/merge (see canSpawnFlight).
            if (
              flightControl &&
              canSpawnFlight({
                serverRunning: r.status.state === 'running',
                spawnedFlightRunning,
                landInProgress,
              })
            ) {
              const fr = flightWatchdogTick(flightControl);
              if (fr.spawned) {
                out(`  🛫 spawned a flight (was ${fr.status ?? 'never onboarded'}) → ${flyFolder}`);
              }
            }
            // Only ever land a target confirmed idle right now — `land()`
            // checks out the base branch, which would race a live flight's
            // own commits — and never overlap two land attempts
            // (`landInProgress` mirrors `spawnedFlightRunning`'s own
            // re-entrancy guard above). `flightControl.projectStatus()` is a
            // fresh store read, so this catches a flight in progress
            // regardless of who started it, not just ones this daemon spawned.
            if (
              landControl &&
              flightControl &&
              r.status.state === 'running' &&
              !spawnedFlightRunning &&
              !landInProgress &&
              flightControl.projectStatus() !== 'flying'
            ) {
              landInProgress = true;
              void landWatchdogTick(landControl)
                .then((lr) => {
                  if (lr.nothingChecks) {
                    out(
                      '  🛬 landing left to you — this project has no gate, so nothing would check the work',
                    );
                    return;
                  }
                  if (lr.overlaps?.length) {
                    const who = lr.overlaps
                      .map((w) => `${w.branch} (${w.files.join(', ')})`)
                      .join('; ');
                    out(
                      `  🛬 landing deferred — sibling unlanded work overlaps the same lines: ${who} — flagged for lead consolidation`,
                    );
                    return;
                  }
                  if (lr.halfSteps?.length) {
                    const who = lr.halfSteps
                      .map(
                        (h) =>
                          `${h.taskId}${h.assignee ? ` @${h.assignee}` : ''} (${h.files.join(', ')})`,
                      )
                      .join('; ');
                    out(
                      `  🛬 landing deferred — half-step guard: in-progress board task(s) have shipped slices in this diff: ${who} — finish or release the task before landing`,
                    );
                    return;
                  }
                  if (!lr.attempted || !lr.result) return;
                  out(
                    lr.result.ok
                      ? `  🛬 landed ${flyFolder} → main (${lr.result.details})`
                      : `  🛬 landing refused (${lr.result.reason}): ${lr.result.details}`,
                  );
                  if (lr.stragglers?.length) {
                    const who = lr.stragglers
                      .map((s) => `${s.branch} (+${s.commitCount})`)
                      .join('; ');
                    out(
                      `  🚧 straggler warning — sibling branches still unlanded (no overlap): ${who}`,
                    );
                  }
                })
                .finally(() => {
                  landInProgress = false;
                });
            }
            // Fleet flight spawning: fans flightWatchdogTick's exact per-
            // project decision across every registered project (via
            // fleetFlightWatchdogTick) — same server-running gate as the
            // single-folder path, since the dashboard is what actually
            // records each spawned flight's progress.
            if (fleetFlightControl && r.status.state === 'running') {
              const fr = fleetFlightWatchdogTick(fleetFlightControl);
              for (const project of fr.spawned) {
                out(
                  `  🛫 fleet-watchdog spawned a flight (was ${project.status}) → ${project.root_path}`,
                );
              }
            }
            // Fleet landing: the same per-project loop, landing whichever
            // idle projects have commits ahead of base. Skips a project
            // currently `flying` (its branch is live work in progress) and
            // one already mid-land this tick (`fleetLandInProgress` — also
            // consulted by fleetFlightControl.listProjects() above so a
            // flight is never spawned into the same race window).
            if (fleetFlightControl && r.status.state === 'running') {
              const store = openStore(resolveDbPath());
              let projects: readonly ProjectRow[];
              try {
                projects = listProjects(store.db);
              } finally {
                store.close();
              }
              for (const project of projects) {
                if (project.status === 'flying') continue;
                if (fleetLandInProgress.has(project.id)) continue;
                fleetLandInProgress.add(project.id);
                const fleetLandControl = createLandWatchdogControl({
                  dbPath: resolveDbPath(),
                  targetFolder: project.root_path,
                  land: createHttpLand(config.port),
                });
                void landWatchdogTick(fleetLandControl)
                  .then((lr) => {
                    if (lr.nothingChecks) {
                      out(
                        `  🛬 fleet-watchdog landing of ${project.root_path} left to you — it has no gate, so nothing would check the work`,
                      );
                      return;
                    }
                    if (lr.overlaps?.length) {
                      const who = lr.overlaps.map((w) => w.branch).join('; ');
                      out(
                        `  🛬 fleet-watchdog landing deferred for ${project.root_path} — sibling unlanded overlap: ${who} — flagged for lead consolidation`,
                      );
                      return;
                    }
                    if (lr.halfSteps?.length) {
                      const who = lr.halfSteps
                        .map((h) => `${h.taskId}${h.assignee ? ` @${h.assignee}` : ''}`)
                        .join('; ');
                      out(
                        `  🛬 fleet-watchdog landing deferred for ${project.root_path} — half-step guard: in-progress task(s) have shipped slices in this diff: ${who} — finish or release the task before landing`,
                      );
                      return;
                    }
                    if (!lr.attempted || !lr.result) return;
                    out(
                      lr.result.ok
                        ? `  🛬 fleet-watchdog landed ${project.root_path} → main (${lr.result.details})`
                        : `  🛬 fleet-watchdog landing refused (${lr.result.reason}): ${lr.result.details}`,
                    );
                    if (lr.stragglers?.length) {
                      const who = lr.stragglers
                        .map((s) => `${s.branch} (+${s.commitCount})`)
                        .join('; ');
                      out(
                        `  🚧 fleet-watchdog straggler warning for ${project.root_path} — sibling branches still unlanded (no overlap): ${who}`,
                      );
                    }
                  })
                  .finally(() => {
                    fleetLandInProgress.delete(project.id);
                  });
              }
            }
          },
        },
        ac.signal,
      );
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      out('watchdog stopped.');
      break;
    }
    case 'fleet': {
      // SHARDING HAS NO CALLER (EVAL 08-27, board web-mtb8i2lo-j7qcg9): this
      // is the launcher `scope-partition.ts` documents itself as being
      // computed by, and which never existed — lanes were started by hand and
      // every one pulled from the whole board. The 3-lane ramp measured the
      // cost: two lanes claimed different tasks that touched the same file,
      // the sibling scan refused the second commit, and a paid round shipped
      // nothing. Partitioning BEFORE launch makes that case unreachable.
      const parsedArgs = parseFleetCliArgs(process.argv.slice(3, 7), DEFAULT_BUDGET_USD);
      if (!parsedArgs.ok) {
        out(parsedArgs.usage);
        process.exitCode = 1;
        break;
      }
      const { folder, laneCount, firings, budgetUsd } = parsedArgs.args;
      const target = resolve(folder);
      const projectId = deriveFlyProjectId(target);
      const staggerMs = Number(process.env['AUTOPILOT_FLEET_STAGGER_MS'] ?? 20_000);

      const result = await runFleetLaunch(
        { folder: target, laneCount, firings, budgetUsd },
        staggerMs,
        {
          loadOpenTasks: () => {
            const store = openStore(resolveDbPath());
            try {
              // The picker's own order, so the partition sees exactly the
              // board the lanes will pull from. `needs_approval` is excluded
              // here for the same reason fly.ts skips it — it is not
              // workable until ruled on.
              return recentTasks(store.db, projectId, 200)
                .filter((t) => t.status === 'queued')
                .map((t) => ({ id: t.id, title: t.title }));
            } finally {
              store.close();
            }
          },
          postFly: async (body) => {
            const res = await fetch(`http://127.0.0.1:${config.port}/api/fly`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            });
            const json = (await res.json().catch(() => ({}))) as {
              started?: boolean;
              message?: string;
              warnings?: string;
            };
            return {
              status: res.status,
              ...(json.started !== undefined ? { started: json.started } : {}),
              ...(json.message !== undefined ? { message: json.message } : {}),
              ...(json.warnings !== undefined ? { warnings: json.warnings } : {}),
            };
          },
          sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        },
      );
      for (const line of result.lines) out(line);
      if (!result.ok) process.exitCode = 1;
      break;
    }
    default: {
      out(
        'usage: dashboard start | stop | status | restart | doctor | ci-status | maintenance-sweep | taxonomy-seed | owned-work-reconcile | fleet-report | auto-mode | evaluation-docs | vacuum | keepalive | watch | fleet',
      );
      process.exitCode = 1;
    }
  }
}

void main();
