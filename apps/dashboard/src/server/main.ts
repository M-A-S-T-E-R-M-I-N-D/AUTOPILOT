// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { cpus, freemem, homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, DEFAULT_PORT, LOOPBACK_HOST } from './server.js';
import { openBrowser } from '../browser.js';
import { resolveDbPath } from '../read/config.js';
import { readFleetFromStore } from '../read/source.js';
import { withLaneEngines } from '../read/lane-engines.js';
import { readPipelineSpans } from '../read/pipeline-spans.js';
import { gitLastTouchedAt } from '../flight/doc-freshness.js';
import { spansToGraph } from '../read/pipeline-graph.js';
import { renderPipelinePanel } from '../web/pipeline-panel.js';
import {
  readSearchFromStore,
  gatherAskSources,
  gatherProjectMap,
  gatherProjectRoot,
  gatherLiveState,
  listProjectDocs,
  projectQueuedTaskCount,
  readProjectDoc,
  brokenDocLinks,
  docLinksHere,
  readLandingInfo,
  readSocialFlightDebrief,
  readRoundInfo,
  readBacklogCandidates,
  readReleaseInfo,
  readCoordinationState,
  readFiringsPage,
  readFiringActivity,
  readFiringDiff,
  readFlightLogForProject,
} from '../read/project-detail.js';
import {
  deleteProjectFromStore,
  resetProjectTelemetryInStore,
  markSoulReviewedInStore,
  proposeSoulAmendmentInStore,
  ratifySoulAmendmentInStore,
  dismissSoulProposalInStore,
  unratifySoulAmendmentInStore,
  ratifyFleetWisdomAmendmentInStore,
  dismissFleetWisdomProposalInStore,
  createTaskInStore,
  setTaskStatusInStore,
  deleteTaskInStore,
  setTaskFocusInStore,
  reorderTasksInStore,
  unpinTasksInStore,
  readProjectGateConfigInStore,
  readLastGateRunInStore,
  setProjectGateConfigInStore,
  ensureStoreMigrated,
  requestFlightPauseInStore,
  isProjectPausedInStore,
} from '../read/mutate.js';
import {
  createLandingExecuteApi,
  createOutOfBandLandGateCheck,
  createRealE2eLandGuard,
  type SelfRestart,
} from '../landing/execute.js';
import { createLandingJobRegistry } from '../landing/job.js';
import { createPostPushWatchTrigger, resumeUnfinishedWatches } from '../control/post-push-watch.js';
import { readRecentLandingOutcome } from '../landing/history.js';
import { createBuildRunner, createSelfRestartTrigger } from '../landing/self-restart.js';
import { createRestartGuard, guardFleetLaunch, waitForLaunches } from '../landing/restart-guard.js';
import { waitForHealth } from '../ready.js';
import { createReleaseExecuteApi } from '../release/execute.js';
import { createGithubSyncExecuteApi } from '../github/execute.js';
import { createGithubIssueExecuteApi } from '../github/issue-execute.js';
import { createGithubPrExecuteApi } from '../github/pr-execute.js';
import { createInboxAddApi } from '../inbox/add.js';
import { createDocsWriteApi } from '../docs/write.js';
import {
  fetchOpenPrCandidateReport,
  annotateAlreadyApplied,
  annotateReviewThreads,
  annotateAwaitingApproval,
  planPrReviewBatch,
} from '../flight/pr-review.js';
import { createPrReviewExecuteApi } from '../flight/pr-review-execute.js';
import {
  createHumanMergeApi,
  createUpdateBranchApi,
  createRerunChecksApi,
} from '../flight/human-merge.js';
import { createCheckDiagnosisApi } from '../flight/check-diagnosis.js';
import {
  createIssueTriagePreviewApi,
  createIssueTriageExecuteApi,
  refuseUnboundIssueTriage,
} from '../flight/issue-triage-execute.js';
import {
  createDiscussionsTriagePreviewApi,
  createDiscussionsTriageExecuteApi,
} from '../flight/discussions-triage-execute.js';
import {
  createMirrorPassPreviewApi,
  createMirrorPassExecuteApi,
  createMirrorPassLandingNotePreviewApi,
  createMirrorPassLandingNoteExecuteApi,
  createMirrorPassDriftPreviewApi,
  createMirrorPassDriftExecuteApi,
  createMirrorPassStaleClaimPreviewApi,
  createMirrorPassStaleClaimExecuteApi,
  createMirrorPassPriorityFollowPreviewApi,
  createMirrorPassPriorityFollowExecuteApi,
  refuseRepoMismatchedPreview,
} from '../flight/mirror-pass-execute.js';
import {
  createPoolClientPreviewApi,
  createPoolClientExecuteApi,
} from '../flight/pool-client-execute.js';
import {
  createReportFromHerePreviewApi,
  createReportFromHereExecuteApi,
} from '../flight/report-from-here-execute.js';
import { createPublicityPreviewApi } from '../flight/publicity.js';
import { evaluatePreflight, preflightRefusal, type PreflightReport } from '../flight/preflight.js';
import { gatherPreflightFacts } from '../flight/preflight-facts.js';
import { storedGateOf } from '../flight/flight-gate.js';
import {
  firingEngineEnv,
  firingEngineRequestFromEnv,
  type FiringEngineRoute,
} from '../flight/firing-engine.js';
import { createContributorIssueListPreviewApi } from '../flight/contributor-issue-list.js';
import { createSocialIdentityApi } from '../flight/social-pass.js';
import { createCollaborationApi } from '../flight/collaboration.js';
import { readProjectRoutingConsole } from '../flight/routing-console.js';
import { createRoutingConsoleRouteApi } from '../flight/routing-console-execute.js';
import { createCiStatusApi, createGhRun } from '../control/ci-status.js';
import {
  operatorLayer,
  OWN_RULES_FILE,
  ownRulesState,
  saveOwnRulesChoice,
} from '../flight/own-rules.js';
import { readUsageLimit, USAGE_LIMIT_FILE } from '../flight/usage-limit.js';
import { createWhatsNewApi, githubPulse } from '../read/whats-new.js';
import { readBenchmarkAt } from '../read/benchmark.js';
import { gitReaderFor, readVersionDiff, readVersions } from '../read/versions.js';
import { gitRunnerFor, restoreVersion } from '../flight/version-restore.js';
import { projectRepoOf } from '../flight/project-repo.js';
import { createDonationsPreviewApi } from '../flight/donations.js';
import {
  createUpdateCheckApi,
  createUpdateExecuteApi,
  releaseRemoteFor,
} from '../flight/update-check.js';
import { createGiveBackApi } from '../flight/give-back-execute.js';
import {
  AUTONOMY_FILE,
  createAutonomyApi,
  RECOMMENDATIONS_FILE,
} from '../flight/autonomy-execute.js';
import { isAnyFlightLockLive } from '../flight/lock.js';
import { spawn, execFile } from 'node:child_process';
import { createControlExecuteApi } from '../flight/control-execute.js';
import { ensureSelfOnboarded } from './self-onboard.js';
import { listBrowsableFolder } from './browse-folder.js';
import { DashboardControl } from '../control/control.js';
import { listenErrorText } from '../control/port-check.js';
import { shutDown } from '../control/shut-down.js';
import { reconcileOrphanedFlights, createBootReconcileControl } from '../control/boot-reconcile.js';
import { FlightRunnerRegistry } from '../flight/registry.js';
import { createFlightApi } from '../flight/flight-api.js';
import { createFleetLaunchApi } from '../flight/fleet-launch-api.js';
import { createSpawnFlight } from '../flight/spawn-flight.js';
import {
  deriveFlyProjectId,
  flightLogFileName,
  askEscalationGuardSettingsFileName,
  readFlightOwnerPid,
} from '../flight/lock.js';
import { luckyPlan, type LuckyProbe } from '../flight/lucky-plan.js';
import { tierOverride } from '../flight/model-scoreboard.js';
import { flownEngines } from './own-rules-route.js';
import { createPrepareContributionApi } from './contribution-route.js';
import { contributionChoices } from '../github/contribution-choices.js';
import { publicReader, readClaims, readOpenIssues } from '../github/contribution-issues.js';
import {
  prepareContribution,
  readTargetRules,
  targetRepo,
} from '../github/contribution-prepare.js';
import { PRIVATE_WORDS_FILE, readPrivateWords } from '../github/private-words.js';
import type { PaceFacts } from './usage-limit-route.js';
import { samePath } from '../paths.js';
import { detectDiskClass, DISK_PROBE_TIMEOUT_MS, type DiskClass } from '../flight/disk-class.js';
import {
  luckyFit,
  mergeFitCandidates,
  poolFitCandidate,
  type FitCandidate,
  type LuckyFit,
} from '../flight/lucky-fit.js';
import { readTaskEconomicsFromStore } from '../read/task-economics.js';
import type { LuckyAsk } from './server.js';
import { adoptFlight, realAdoptFlightDeps } from '../flight/adopt.js';
import { otlpConfigFromEnv } from '../flight/otlp.js';
import {
  askProject,
  askProjectStream,
  type AskEscalationDeps,
  type AskMeta,
} from '../ask/service.js';
import { composeReport } from '../flight/report-compose.js';
import { composeReportTasks } from '../flight/report-compose-tasks.js';
import { claudeBackendOf, readConnectionConfig } from '../connection/config.js';
import {
  resolveClaudeEnv,
  ClaudeCliModel,
  StreamingClaudeCliModel,
  DEFAULT_ENGINE_CONFIG,
  TOOL_LESS_ALLOWED_TOOLS,
  TOOL_LESS_DISALLOWED_TOOLS,
  modelForTier,
  tierForSubstepKind,
  buildAskEscalationConfig,
  buildFlightSettings,
  guardHookScriptPath,
  soulModelPin,
} from '@autopilot/engine';
import { realCliExec, makeCliExec } from '../connection/cli-probe.js';
import { launchClaudeLogin } from '../connection/login.js';
import { launchGhAuth } from '../connection/gh-login.js';
import { planSampleProject } from '../flight/sample-project.js';
import { installSample, realSampleInstallDeps } from '../flight/sample-install.js';
import { bundledWorkshops } from '../flight/sample-workshops.js';
import { readShelf, shelfFile } from '../flight/shelf.js';
import { answerPiece } from '../flight/shelf-firing.js';
import { isOnPath } from '../flight/workshop-facts.js';
import {
  readContributions,
  ISSUE_SEARCH_ARGS,
  PR_SEARCH_ARGS,
  NO_CONTRIBUTIONS,
} from '../flight/contributions.js';
import { claudeAuthProbe } from '../connection/verify.js';
import { getGhStatus, isGhConnected } from '../connection/gh-probe.js';
import { createLtsStatusApi } from '../connection/gh-lts.js';
import { PRODUCT_VERSION, UPSTREAM_REPO } from '../info.js';
import {
  getConnectionStatus,
  applyConnection,
  testConnection,
  type ConnectionDeps,
} from '../connection/service.js';

const PROBE_TIMEOUT_MS = 120_000;

/** Entry point: bind the read-only dashboard to loopback and print its URL. */
const port = Number(process.env['AUTOPILOT_DASHBOARD_PORT'] ?? DEFAULT_PORT);
// Operator-set concurrency cap (PARALLEL FLIGHTS 5/6, "shared-quota
// fairness" — docs/epics/0001-parallel-flights.md): the shared subscription
// quota is a real, finite budget, so an unbounded fleet of simultaneous
// flights would silently multiply spend pressure. Unset (or not a positive
// integer) keeps today's unbounded behavior — the operator opts IN to a cap.
const maxConcurrentFlightsEnv = Number(process.env['AUTOPILOT_MAX_CONCURRENT_FLIGHTS']);
const maxConcurrentFlights =
  Number.isInteger(maxConcurrentFlightsEnv) && maxConcurrentFlightsEnv > 0
    ? maxConcurrentFlightsEnv
    : Infinity;
const dbPath = resolveDbPath();
ensureStoreMigrated(dbPath); // older DBs gain this build's columns before any read
// Self-host: the folder the dashboard is running in becomes a project the
// first time it boots there, so a fresh clone always has itself available to
// continue development on — no manual `dashboard:fly` first. `readState`
// below reads the store fresh per request, so this can safely finish in the
// background instead of delaying the first paint.
void ensureSelfOnboarded(dbPath, process.cwd()).catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`[self-onboard] skipped: ${message}\n`);
});
const connectionDeps: ConnectionDeps = {
  configPath: join(dirname(dbPath), 'connection.json'),
  exec: realCliExec,
  // The definitive probe runs `claude -p` under the chosen auth (env resolved so
  // a stray API key can't hijack a subscription test).
  probe: (config) =>
    claudeAuthProbe(makeCliExec(resolveClaudeEnv(config, process.env), PROBE_TIMEOUT_MS)),
};
// The "fly this folder" registry — one FlightRunner PER folder (PARALLEL
// FLIGHTS 3/6, docs/epics/0001-parallel-flights.md): two DIFFERENT folders
// each spawn and fly concurrently; a second flight against the SAME folder is
// still refused, delegated to that folder's own runner. Each spawns the
// compiled `fly` entry (one dir up from server/) as an isolated child sharing
// this process's cwd — so every flight writes to the SAME store the dashboard
// reads, and the SSE stream surfaces it live.
const flyEntry = fileURLToPath(new URL('../fly.js', import.meta.url));
// One log file PER folder (PARALLEL FLIGHTS 4/6) — keyed the same
// deterministic way as the per-project engine lock (flight/lock.ts) so two
// concurrent flights against different folders never interleave their
// output into a shared file with no way to attribute a line to either one.
// PARALLEL UNLOCK C: an `instanceId` folds into the SAME key `fly.ts` itself
// derives for its lock/worktree, so two instances of the SAME folder each
// get their own log file too.
const flightLogPathFor = (folder: string, instanceId?: string): string =>
  join(dirname(dbPath), flightLogFileName(deriveFlyProjectId(folder), instanceId));
// Shared with the POST-PUSH VERDICT RITUAL's 'fly' escalation mode below
// (board web-mtpbmazh-3en467) — the same real spawn the fly bar itself uses,
// so an auto-remediation firing is indistinguishable from an operator-
// launched one once it's running.
const spawnFlightReal = createSpawnFlight(flyEntry, flightLogPathFor);
const preflightOf = (folder: string, engine?: FiringEngineRoute): PreflightReport =>
  evaluatePreflight(
    gatherPreflightFacts(folder, dirname(dbPath), {
      savedGate: storedGateOf(dbPath, folder),
      repoRoot: resolve(dirname(flyEntry), '..', '..', '..'),
      ...(engine !== undefined ? { env: { ...process.env, ...firingEngineEnv(engine) } } : {}),
    }),
  );
const flightRegistry = new FlightRunnerRegistry(
  {
    // Detached + unref'd (flight/spawn-flight.ts, FLIGHT PROCESS DECOUPLING,
    // web-msp5g6lw-cvmr8n): a flight is a long-lived, quota-spending child that
    // must outlive this server — a crash, an operator stop, or
    // landing/self-restart.ts's own process.exit() after a self-landed rebuild
    // must never take it down too.
    // GIVE-BACK (epic 0007 slice 9) hears every flight land, after the runner
    // has gone idle and the queue has had its turn.
    spawnFlight: (folder, ...rest) => {
      const child = spawnFlightReal(folder, ...rest);
      return {
        ...child,
        onExit: (cb) =>
          child.onExit((code) => {
            cb(code);
            void giveBack.onFlightEnd(folder, code);
          }),
      };
    },
    folderExists: existsSync,
    // A relative name (e.g. "AUTOPILOT") resolves against the dashboard's folder,
    // and an absolute path passes through — so the "folder not found" message is
    // honest and points at a real path.
    resolveFolder: (folder) => resolve(process.cwd(), folder),
    // PREFLIGHT: the go/no-go every launch path shares (flight/preflight.ts).
    // The build-freshness fact compares the built flight this server ships
    // against the engine sources beside it; a packaged install without
    // sources simply reports nothing there. A launch that chose its own
    // engine (epic 0036) is judged on that engine, the env its child gets.
    preflight: (folder, _instanceId, engine) => preflightOf(folder, engine),
    // A launch that chose no engine flies on this process's AUTOPILOT_ENGINE,
    // so its fly-bar row names that one. A setting the flight would refuse
    // names none: the preflight has already refused that launch.
    inheritedEngine: () => {
      const inherited = firingEngineRequestFromEnv(process.env);
      return inherited.ok ? inherited.route : undefined;
    },
    // A Claude flight's child reads the same connection.json at its start,
    // so the row names the endpoint, Bedrock or Vertex it is routed to.
    claudeBackend: () => claudeBackendOf(readConnectionConfig(connectionDeps.configPath)),
    now: Date.now,
    // Graceful PAUSE: the running flight is a separate process, so the request
    // (and its eventual honoring) round-trips through the shared store rather
    // than any in-memory channel — same store the flight itself already writes
    // its own status transitions to (apps/dashboard/src/fly.ts).
    requestPause: (folder) => requestFlightPauseInStore(dbPath, folder),
    isPaused: (folder) => isProjectPausedInStore(dbPath, folder),
  },
  maxConcurrentFlights,
);

// BOOT-TIME ORPHAN RECONCILIATION (docs/RUNBOOK.md §4, "Recovery: a flight
// died without releasing 'flying'"): every dashboard boot gets a brand-new,
// empty `flightRegistry` above, so a project left 'flying' by a flight that
// died before this restart — or by the dashboard's OWN previous process
// dying/restarting mid-flight — has no in-memory record backing it. A dead
// lock owner is reconciled back to 'registered' immediately. A still-alive
// one is genuinely running (`flight/spawn-flight.ts` spawns `detached: true`
// for exactly this reason) and must never be disturbed — but it's now
// ADOPTED into `flightRegistry` (`flight/adopt.ts`) so Stop/Pause against it
// actually work instead of reporting "no flight is running" for a project
// the store still (correctly) shows 'flying'.
{
  const { reconciled, stillAlive } = reconcileOrphanedFlights(createBootReconcileControl(dbPath));
  for (const project of reconciled) {
    process.stdout.write(
      `[boot-reconcile] ${project.name} (${project.id}) was stuck 'flying' with no live owner — reset to 'registered'.\n`,
    );
  }
  for (const project of stillAlive) {
    const pid = readFlightOwnerPid(dirname(dbPath), project.root_path);
    if (pid !== null) {
      flightRegistry.adopt(project.root_path, adoptFlight(pid, realAdoptFlightDeps));
      process.stdout.write(
        `[boot-reconcile] ${project.name} (${project.id}) is 'flying' with a live owner pid ${pid} — adopted so Stop/Pause work against it. See docs/RUNBOOK.md §4.\n`,
      );
    } else {
      process.stdout.write(
        `[boot-reconcile] ${project.name} (${project.id}) is 'flying' with a live owner pid — left untouched. See docs/RUNBOOK.md §4 to confirm/kill it by hand if this is unexpected.\n`,
      );
    }
  }
}

// Ask-your-project's model config: ONE tool-less call on the user's own auth,
// small turn/budget caps. Shared by the buffered (`ask`) and streaming
// (`askStream`) endpoints — same grounding, only the transport differs.
// Routed through the cost-aware tier table (M6, ENGINE-RESEARCH I2) like the
// board-TRIAGE substep, not a raw hardcoded string — 'ask' is a 'cheap'-tier
// SubstepKind, so this resolves to the same haiku as before by default while
// letting the routing config stay the one tuning point.
const askModel = modelForTier(tierForSubstepKind('ask'), DEFAULT_ENGINE_CONFIG.routing);

/** The answer text plus who/how long/how much, off the CLI envelope — what
 *  every Ask invoke resolves so the answer can say it (AskMeta). */
function askOutcome(res: {
  readonly envelope: {
    readonly isError: boolean;
    readonly result: string | null;
    readonly costUsd: number | null;
    readonly durationMs: number | null;
    readonly modelUsed: string | null;
  } | null;
}): { text: string | null; meta: AskMeta } {
  const env = res.envelope;
  return {
    text: env?.isError === false ? env.result : null,
    meta: {
      model: env?.modelUsed ?? askModel,
      durationMs: env?.durationMs ?? null,
      costUsd: env?.costUsd ?? null,
    },
  };
}
const askEngineConfig = {
  ...DEFAULT_ENGINE_CONFIG,
  primaryModel: askModel,
  fallbackModel: 'sonnet',
  maxTurns: 2,
  maxBudgetUsd: 0.5,
  allowedTools: TOOL_LESS_ALLOWED_TOOLS,
  disallowedTools: TOOL_LESS_DISALLOWED_TOOLS,
};
const askAuth = () => readConnectionConfig(join(dirname(dbPath), 'connection.json'));

// RECOMMENDATIONS (plan 0037): off until the operator turns them on. The same
// tool-less call as Ask, one short sentence at low effort. It needs no code,
// so it starts in the state folder, and it loads no rule file: those would cost
// more than the question.
const ADVICE_TIMEOUT_MS = 60_000;
const ownRulesPath = join(dirname(dbPath), OWN_RULES_FILE);

const autonomy = createAutonomyApi({
  dbPath,
  settingsPath: join(dirname(dbPath), AUTONOMY_FILE),
  ledgerPath: join(dirname(dbPath), RECOMMENDATIONS_FILE),
  ask: async (prompt, maxUsd) => {
    const model = new ClaudeCliModel({
      repo: dirname(dbPath),
      config: {
        ...askEngineConfig,
        effort: 'low',
        maxBudgetUsd: maxUsd,
        loadsProjectSource: false,
      },
      auth: askAuth(),
      timeoutMs: ADVICE_TIMEOUT_MS,
    });
    const { text, meta } = askOutcome(await model.invoke(askModel, prompt));
    return { text, model: meta.model, costUsd: meta.costUsd };
  },
  log: (line) => process.stdout.write(`${line}\n`),
});

// Ask escalation tier (epic 0012 slice 2, `docs/epics/0012-agentic-ask-
// escalation.md`): overlays the read-only Read/Grep/Glob posture
// (`packages/engine/src/ask-escalation.ts`) onto tier 1's own model/auth
// choice — everything but tool grant/turns/budget passes through unchanged.
const askEscalationEngineConfig = buildAskEscalationConfig(askEngineConfig);

/**
 * Builds the escalation dep for one question's project, deferring ALL real
 * work (root lookup, guard-settings write, CLI spawn) into `invoke` itself —
 * this is constructed on EVERY `ask`/`askStream` call, but `invoke` only
 * actually runs when `askProject`/`askProjectStream` hit the empty-sources
 * automatic trigger or the manual Deep-toggle trigger (epic 0012 slice 3), so
 * a sourced non-Deep question (the common case) never pays for an unused
 * write. Resolves the project's `root_path` fresh per call so the escalation
 * session's CLI `cwd` and containment `targetRoot` (belt-and-suspenders
 * alongside the Read/Grep/Glob-only tool grant, same guard mechanism a
 * flight's own containment uses) both target the actual project being asked
 * about — never the dashboard's own folder. Degrades to `null` (matching
 * `invoke`'s existing quota/error contract) when the project's root can't be
 * resolved, rather than escalating blind. Always spawns via
 * `StreamingClaudeCliModel` (not the plain `ClaudeCliModel` tier 1 uses) so
 * an `onActivity` callback CAN relay the session's live Read/Grep/Glob tool
 * use — `askProject`'s non-streaming call site simply omits it, so the
 * spawn behaves identically to before (no `--include-partial-messages`,
 * one resolved envelope) whenever nothing is listening.
 */
function askEscalationDepsFor(projectId: string): AskEscalationDeps {
  return {
    invoke: async (prompt, onActivity) => {
      const root = gatherProjectRoot(dbPath, projectId);
      if (!root) return null;
      const guardSettingsPath = join(
        dirname(dbPath),
        askEscalationGuardSettingsFileName(projectId),
      );
      writeFileSync(
        guardSettingsPath,
        `${JSON.stringify(buildFlightSettings(root, guardHookScriptPath(), operatorLayer(ownRulesPath)), null, 2)}\n`,
      );
      const model = new StreamingClaudeCliModel({
        repo: root,
        config: askEscalationEngineConfig,
        auth: askAuth(),
        settingsPath: guardSettingsPath,
        // exactOptionalPropertyTypes: onActivity may be omitted, but the key
        // itself must never be present holding `undefined` — the non-Deep,
        // non-streaming `ask` call site passes no onActivity at all.
        ...(onActivity ? { onActivity } : {}),
      });
      const res = await model.invoke(askModel, prompt);
      return askOutcome(res);
    },
  };
}

// Landing EXECUTE's rebuild+restart half (web-msnqeegt-ki7dm0): only fires
// when the LANDED project is this very folder (self-hosting/dogfooding — see
// landing/self-restart.ts). `.autopilot-run` + this file's own path mirror
// exactly what `dashboard:restart`'s CLI (control/cli.ts) uses, so the
// respawned process finds/writes the same run record the CLI would.
const dashboardControl = new DashboardControl({
  stateDir: join(process.cwd(), '.autopilot-run'),
  serverEntry: fileURLToPath(import.meta.url),
  port,
  nodeBin: process.execPath,
});
// `.current` is populated once `server` binds below — `stopSelf` is only
// ever invoked well after boot (fire-and-forget, post-build), so the forward
// reference is always populated by the time it runs. A holder object (not a
// reassigned `let`) so the binding itself stays a `const`.
const liveServer: { current: Server | undefined } = { current: undefined };
// A fleet launch and a self-restart never overlap (landing/restart-guard.ts).
const restartGuard = createRestartGuard();
const selfRestart: SelfRestart = {
  root: process.cwd(),
  trigger: createSelfRestartTrigger(
    createBuildRunner(
      process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
      ['run', 'build'],
      process.cwd(),
    ),
    {
      // In-process socket close — NOT a signal. Self-signalling here would
      // race: `start()` would spawn the replacement before our own SIGTERM
      // handler ever got a chance to run, so it would always hit
      // EADDRINUSE on the still-bound port (web-msorbwfl-zzcw87).
      stopSelf: () =>
        new Promise<void>((resolve) => {
          const srv = liveServer.current;
          if (!srv) {
            resolve();
            return;
          }
          srv.close(() => resolve());
          // `close()` alone waits for every ACTIVE connection to end — and the
          // dashboard's SSE streams are immortal while an operator tab is
          // open, so the swap would hang on the very person watching it.
          // Destroy them: the client's EventSource reconnects to the
          // replacement on its own.
          srv.closeAllConnections();
        }),
      // replace: the caller IS the recorded live server — the plain start()
      // would see its own pid alive, reuse, and spawn nothing (the
      // thrice-observed "respawned server never answered" field failure).
      start: () => dashboardControl.start({ replace: true }),
    },
    {
      // A fresh boot runs migrations + self-onboard before it can answer —
      // the 5s default window was the last remaining way this swap could
      // report failure on a healthy replacement. Then 30s was: the round-71
      // landing's replacement answered (the fleet launched against it) after
      // the old process had already given up and told the operator to start
      // one by hand. A cold boot off the repo's disk is a long, honest wait;
      // the listen line below prints how long it actually took.
      verifyHealth: (url) => waitForHealth(`${url}/api/health`, { timeoutMs: 120_000 }),
      onPending: (pending) => {
        restartGuard.pending = pending;
      },
      beforeStop: () => waitForLaunches(restartGuard),
    },
  ),
};

// Env-driven OTLP export status (see flight/otlp.ts, used per-flight by fly.ts)
// surfaced fleet-wide so the operator can see it's on without digging through
// firing logs. Computed once — env vars don't change over the process's life.
const otlpConfigured = otlpConfigFromEnv(process.env) !== null;

// Read the store fresh per request so a project onboarded AFTER the dashboard
// started shows up live (the file may not even exist yet at boot).
const flightApi = createFlightApi(flightRegistry, resolve(dirname(flyEntry), '..', '..', '..'));

// A fork's own origin carries no new releases, so both the check and the
// update ask the repository the releases come from.
const releaseRemote = releaseRemoteFor(projectRepoOf(process.cwd()), UPSTREAM_REPO);
const updateCheck = createUpdateCheckApi(
  process.cwd(),
  PRODUCT_VERSION,
  undefined,
  undefined,
  undefined,
  releaseRemote,
);

// GIVE-BACK (epic 0007 slice 9): off until the operator turns it on. The
// choice lives beside the store, in the git-ignored workspace folder.
let giveBackLaunches = 0; // its own share of restartGuard.launches
const giveBack = createGiveBackApi({
  dbPath,
  settingsPath: join(dirname(dbPath), 'contribute.json'),
  upstreamRepo: UPSTREAM_REPO,
  updateCheck,
  startFlight: (input) => flightApi.start(input),
  preflightRefusal: (folder) => {
    const report = preflightOf(folder);
    return report.go ? null : preflightRefusal(report);
  },
  isPaused: (folder) => isProjectPausedInStore(dbPath, folder),
  isAnythingFlying: () =>
    restartGuard.pending ||
    restartGuard.launches > giveBackLaunches ||
    flightRegistry.statusAll().some((s) => s.running || s.queued),
  isCheckoutBusy: (project) => {
    const landing = landingJobs.stateOf(project.id);
    return (
      isAnyFlightLockLive(dirname(dbPath), project.root_path) ||
      (landing !== null && landing.phase !== 'finished')
    );
  },
  holdRestart: async (launch) => {
    restartGuard.launches += 1;
    giveBackLaunches += 1;
    try {
      return await launch();
    } finally {
      restartGuard.launches -= 1;
      giveBackLaunches -= 1;
    }
  },
  log: (line) => process.stdout.write(`${line}\n`),
});

// DURABLE LANDING JOBS (operator directive 2026-08-30, see landing/job.ts):
// the LAND button's whole story — live gate step, the self-healing wait for a
// running flight, and the final verdict — lives in this registry rather than
// in one browser's pending fetch, which a panel re-render routinely outlived.
//
// `landingJobs` and the execute API each need the other (execute reports gate
// progress INTO the registry; the registry calls execute to do the work), so
// the progress hook closes over the binding and reads it at call time — by
// then both are constructed, and a stray early call would simply find
// `undefined` and report nothing rather than throw.
const postPushWatch = createPostPushWatchTrigger(dbPath, undefined, spawnFlightReal);
const landingExecuteApi = createLandingExecuteApi(
  dbPath,
  selfRestart,
  (folder) => flightRegistry.status(folder).running,
  createOutOfBandLandGateCheck(dbPath),
  // Pre-land e2e guard (operator decision 09-02, option A of ADR-0008,
  // fleet-7's slice): a red converged-branch e2e verdict refuses the land
  // before the gate even runs — wired here so every path through the job
  // registry gets it, manual press and watchdog alike.
  createRealE2eLandGuard(),
  (projectId, event) => landingJobs.onGateProgress(projectId, event),
  // POST-PUSH VERDICT RITUAL slice 3 (board web-mtpbmay4-94ii65): watches
  // ci.yml on the branch just landed and files a CI-red evidence task on a
  // red conclusion — wired here so every land path (manual EXECUTE and the
  // watchdog alike) gets it, same as every other hook above. `spawnFlightReal`
  // enables the 'fly' escalation mode (board web-mtpbmazh-3en467) — a no-op
  // unless the operator sets AUTOPILOT_CI_REMEDIATION=fly.
  postPushWatch,
);
// A WATCH SURVIVES THE RESTART IT CAUSES (2026-09-27): a landing that
// changes the dashboard restarts it seconds after the push, so this process
// resumes every post-push watch the previous one died holding.
resumeUnfinishedWatches(dbPath, postPushWatch);
const landingJobs = createLandingJobRegistry({
  execute: landingExecuteApi,
  // The registry speaks project ids; the flight registry and the pause
  // channel both speak folders — resolve fresh per call, same
  // read-the-store-per-request stance as every other project-scoped dep here.
  isFlightRunning: (projectId) => {
    const root = gatherProjectRoot(dbPath, projectId);
    return root === null ? false : flightRegistry.status(root).running;
  },
  requestPause: (projectId) => {
    const root = gatherProjectRoot(dbPath, projectId);
    if (root !== null) requestFlightPauseInStore(dbPath, root);
  },
  // Survives this process: a green self-hosted land restarts the dashboard,
  // so the successor answers from the `landed` events row the land itself
  // wrote rather than from the memory it never inherited.
  recentOutcome: (projectId) => readRecentLandingOutcome(dbPath, projectId, Date.now()),
});
/** One os.cpus() snapshot folded to (busy, total) tick sums across cores. */
function cpuTicks(): { busy: number; total: number } {
  let busy = 0;
  let total = 0;
  for (const cpu of cpus()) {
    const t = cpu.times;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
    busy += t.user + t.nice + t.sys + t.irq;
  }
  return { busy, total };
}

/** What "Make something" can copy, looked up afresh: a tool may just have been
 *  installed. */
const offeredWorkshops = () =>
  bundledWorkshops(join(process.cwd(), 'samples'), (name) => isOnPath(name, process.env));

/** Whole-machine CPU load (0-100) from a two-sample os.cpus() delta —
 *  cross-platform (Windows has no loadavg), no child process to spawn. */
async function measureCpuLoadPct(sampleMs = 150): Promise<number> {
  const before = cpuTicks();
  await new Promise((r) => setTimeout(r, sampleMs));
  const after = cpuTicks();
  const total = after.total - before.total;
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (100 * (after.busy - before.busy)) / total));
}

// The two claimable-work reads the Pool and Good-first panels already make;
// the 🍀 roll reuses the same instances for its fit shortlist (issue #44).
// Both name AUTOPILOT's own repository: from a fork's checkout, `gh` alone
// may answer with the fork's empty issue list.
const poolClientPreview = createPoolClientPreviewApi(undefined, UPSTREAM_REPO);
const contributorIssueListPreview = createContributorIssueListPreviewApi(undefined, UPSTREAM_REPO);

/** WHAT to fly (issue #44): pool + good-first issues, each with its board
 *  task's cost history, scored against the operator's locale, stated
 *  attention, the machine's lanes, and their firings flown. A failed read
 *  (gh down, no network) yields no shortlist — the plan still answers. */
async function rollLuckyFit(
  projectId: string,
  lanes: number,
  firingsFlown: number,
  ask: LuckyAsk,
  isSelfTarget: boolean,
): Promise<LuckyFit | undefined> {
  // CROSS-PROJECT LEAK (operator, 2026-09-14): the pool and good-first lists
  // are THIS repository's own claimable work. Ranked for a foreign target they
  // offered project A's issues to project B's pilot — and with the shortlist's
  // "hand to the pilot" verb they could have been written onto B's board. A
  // roll against anything but the engine's own checkout answers with a plan
  // and no shortlist, until a target's own issues can be read (epic 0006).
  if (!isSelfTarget) return undefined;
  try {
    const [pool, people] = await Promise.all([
      poolClientPreview().catch(() => []),
      contributorIssueListPreview().catch(() => []),
    ]);
    const history = readTaskEconomicsFromStore(dbPath, projectId);
    const withHistory = (c: FitCandidate): FitCandidate => {
      const h = history.get(`github-${c.number}`);
      return h && h.firings > 0 ? { ...c, history: h } : c;
    };
    const candidates = mergeFitCandidates(
      pool.map(poolFitCandidate),
      people.map((e) => ({
        number: e.number,
        title: e.title,
        url: e.url,
        labels: [e.tier],
        assignees: [],
        source: 'people' as const,
      })),
    ).map(withHistory);
    return luckyFit(candidates, {
      locale: ask.locale,
      attention: ask.attention,
      lanes,
      firingsFlown,
    });
  } catch {
    return undefined;
  }
}

/** One answer per folder, for the life of the process. A failed probe is
 *  cached too: retrying a 340 ms child process on every roll to re-learn the
 *  same `unknown` would be the worse trade. */
const diskClassCache = new Map<string, DiskClass>();

async function cachedDiskClass(target: string): Promise<DiskClass> {
  const known = diskClassCache.get(target);
  if (known !== undefined) return known;
  const exec = (command: string, args: readonly string[]): Promise<string | undefined> =>
    new Promise((res) => {
      execFile(
        command,
        [...args],
        { windowsHide: true, timeout: DISK_PROBE_TIMEOUT_MS, encoding: 'utf8' },
        (error, stdout) => res(error ? undefined : stdout),
      );
    });
  let answer: DiskClass = 'unknown';
  try {
    answer = await detectDiskClass(target, process.platform, exec);
  } catch {
    // A probe must never be able to fail a roll. `unknown` means "do not
    // constrain", so this degrades to exactly the old behaviour.
  }
  diskClassCache.set(target, answer);
  return answer;
}

/** The folder the Fly bar names, or the default one. */
const flyTarget = (folder: string | null): string =>
  resolve(folder ?? flightApi.defaultFolder?.() ?? process.cwd());

/** This computer and the board of `target` as they are now. */
async function luckyProbe(target: string, queuedTasks: number): Promise<LuckyProbe> {
  const flights = flightApi.statusAll?.() ?? [];
  return {
    cpuLoadPct: await measureCpuLoadPct(),
    logicalCores: cpus().length,
    freeRamGb: freemem() / 1024 ** 3,
    queuedTasks,
    runningFlights: flights.filter((f) => f.running || f.queued).length,
    diskClass: await cachedDiskClass(target),
  };
}

/** What the Fly bar's suggestion needs beside the pace of the week. */
const paceFacts: PaceFacts = {
  engine: () => {
    const inherited = firingEngineRequestFromEnv(process.env);
    if (!inherited.ok) return 'unknown';
    return inherited.route?.engine ?? 'claude';
  },
  model: (folder) => {
    const pinned = tierOverride('default', process.env);
    if (pinned !== undefined) return pinned;
    const target = flyTarget(folder);
    const { projects } = readFleetFromStore(dbPath, Date.now());
    // By its folder: two projects can have one folder name, and so one id.
    const project = projects.find((p) => p.rootPath && samePath(p.rootPath, target));
    return soulModelPin(project?.soul ?? '');
  },
  lanesThatFit: async (folder) => {
    const target = flyTarget(folder);
    const queuedTasks = projectQueuedTaskCount(dbPath, deriveFlyProjectId(target));
    return luckyPlan(await luckyProbe(target, queuedTasks)).lanes;
  },
};

const server = createServer({
  // Epic 0036 (GitHub #21 slice S1): each project card also carries the
  // engine its running lanes fly, from the registry, so a lane card can name
  // it as the fly bar's row does.
  readState: () =>
    withLaneEngines(
      { ...readFleetFromStore(dbPath, Date.now()), otlpConfigured },
      flightApi.statusAll?.() ?? [],
      deriveFlyProjectId,
    ),
  // The Fly bar's 🍀 "I'm feeling lucky" button (GET /api/lucky): assemble
  // the live probe — CPU/RAM/cores from the OS, running flights from the
  // registry, queued tasks from the target folder's board via the same
  // readFleetFromStore read /api/state serves — and roll
  // flight/lucky-plan.ts's calibrated launch plan from it. Read-only; the
  // plan fills the Fly bar and the launch click stays the operator's.
  // WHAT DISK THE WORKTREES ARE ON (profiling, 2026-09-14). Asked once and
  // remembered: a disk does not change under a running dashboard, and the
  // probe costs ~340 ms on Windows — worth paying once, never per roll.
  // Keyed by folder, because a fleet can fly targets on different volumes.
  lucky: async (folder, ask) => {
    const target = flyTarget(folder);
    const projectId = deriveFlyProjectId(target);
    const fleet = readFleetFromStore(dbPath, Date.now());
    const project = fleet.projects.find((p) => p.id === projectId);
    // Counted in the store, never by filtering the board page: that page
    // stops at thirty rows and the planner would size its lanes from the
    // page depth instead of the board's (2026-09-22).
    const queuedTasks = project ? projectQueuedTaskCount(dbPath, projectId) : 0;
    const probe = await luckyProbe(target, queuedTasks);
    const plan = luckyPlan(probe);
    const fit = await rollLuckyFit(
      projectId,
      plan.lanes,
      fleet.totals.firings,
      ask,
      target === resolve(process.cwd()),
    );
    return fit ? { probe, plan, fit, projectId } : { probe, plan, projectId };
  },
  flight: flightApi,
  // The Fly bar's Lanes field (board web-mtdcfel4-0bxf4h): the same
  // hub-aware partitioned launch `dashboard fleet` gives the CLI
  // (control/cli.ts's `case 'fleet'`), wired for `POST /api/fleet` instead —
  // `postFly` calls `flightApi.start` directly since this IS the live
  // server process, unlike the CLI's loopback HTTP call to a separate one.
  fleetLaunch: guardFleetLaunch(
    createFleetLaunchApi(
      dbPath,
      (body) => flightApi.start(body),
      Number(process.env['AUTOPILOT_FLEET_STAGGER_MS'] ?? 20_000),
    ),
    restartGuard,
  ),
  search: (projectId, query, limit) => readSearchFromStore(dbPath, projectId, query, limit),
  deleteProject: (projectId) => deleteProjectFromStore(dbPath, projectId),
  resetProject: (projectId) => resetProjectTelemetryInStore(dbPath, projectId),
  markSoulReviewed: (projectId) => markSoulReviewedInStore(dbPath, projectId, Date.now()),
  proposeSoulAmendment: (projectId, text) =>
    proposeSoulAmendmentInStore(dbPath, projectId, text, Date.now()),
  ratifySoulAmendment: (projectId) => ratifySoulAmendmentInStore(dbPath, projectId, Date.now()),
  dismissSoulProposal: (projectId) => dismissSoulProposalInStore(dbPath, projectId, Date.now()),
  unratifySoulAmendment: (projectId) => unratifySoulAmendmentInStore(dbPath, projectId, Date.now()),
  ratifyFleetWisdom: () => ratifyFleetWisdomAmendmentInStore(dbPath),
  dismissFleetWisdom: () => dismissFleetWisdomProposalInStore(dbPath),
  flightLog: (projectId) => readFlightLogForProject(dbPath, projectId),
  docsList: (projectId) => listProjectDocs(dbPath, projectId),
  docRead: (projectId, path) => readProjectDoc(dbPath, projectId, path),
  docTouchedAt: (projectId, path) => {
    const root = gatherProjectRoot(dbPath, projectId);
    return root ? gitLastTouchedAt(root, path) : null;
  },
  docBrokenLinks: (projectId, path, content) => brokenDocLinks(dbPath, projectId, path, content),
  docLinksHere: (projectId, path) => docLinksHere(dbPath, projectId, path),
  docsWrite: createDocsWriteApi(dbPath),
  browseFolder: (path) => listBrowsableFolder(path),
  landing: (projectId) => readLandingInfo(dbPath, projectId),
  socialDebrief: (projectId) => readSocialFlightDebrief(dbPath, projectId),
  // Every LAND press goes through the job registry, never straight at the
  // execute API: it dedupes a double-press onto the one running gate (two
  // concurrent merges into the same base is the exact git race the
  // flight-running refusal exists to prevent) and keeps the operator's intent
  // alive across a self-healing wait. The response shape is unchanged.
  landingExecute: (projectId) => landingJobs.start(projectId),
  landingJob: (projectId) => landingJobs.stateOf(projectId),
  round: (projectId) => readRoundInfo(dbPath, projectId),
  backlog: (projectId) => readBacklogCandidates(dbPath, projectId),
  coordination: (projectId) => readCoordinationState(dbPath, projectId),
  release: (projectId) => readReleaseInfo(dbPath, projectId),
  releaseExecute: createReleaseExecuteApi(dbPath),
  githubSyncExecute: createGithubSyncExecuteApi(dbPath),
  githubIssueExecute: createGithubIssueExecuteApi(),
  githubPrExecute: createGithubPrExecuteApi(dbPath),
  firingsPage: (projectId, offset) => readFiringsPage(dbPath, projectId, offset),
  // D4 pipeline view (epic 0015, web-mtdc6wq3-5wuc6i): the pure chain composed
  // at the root — span source → graph model → panel markup. The handler has
  // already narrowed every query field to the chain's own unions.
  // THE FLIGHT PLAN (epic 0021 slice 3, second cut): read the stored gate
  // spec; publish a validated edit. The next landing/firing runs it. Its
  // outcomes (epic 0024): the last recorded gate run, read beside the plan.
  plan: {
    read: (project) => readProjectGateConfigInStore(dbPath, project),
    publish: (project, spec) =>
      setProjectGateConfigInStore(dbPath, project, JSON.stringify(spec), Date.now()),
    lastGate: (project) => readLastGateRunInStore(dbPath, project),
  },
  pipelinePanel: (projectId, query) => {
    const spans = readPipelineSpans(dbPath, projectId);
    if (spans === null) return null;
    return renderPipelinePanel(spansToGraph(spans, { lens: query.lens, mode: query.mode }), {
      layout: query.layout,
      selectedId: query.selected,
      lens: query.lens,
    });
  },
  firingActivity: (projectId, firingId) => readFiringActivity(dbPath, projectId, firingId),
  firingDiff: (projectId, firingId) => readFiringDiff(dbPath, projectId, firingId),
  inboxAdd: createInboxAddApi(dbPath),
  // KEEPER REVIEW ritual (epic 0007, "PLATFORM 4/7"): reads/acts on the ONE
  // canonical repo this dashboard process itself runs in — no project id, gh
  // resolves the repo from the process's own cwd/remote, same as `gh pr list`
  // run by hand here would.
  prReview: async () => {
    // Failure-honest read: a gh outage reports fetchFailed instead of
    // masquerading as a confirmed-empty queue (see PrReviewCandidateReport).
    const report = await fetchOpenPrCandidateReport(realCliExec);
    // Diff verdicts first, then the review-thread sweep (one `gh api graphql`
    // read, spent only when some candidate would otherwise merge), then the
    // Actions run-list sweep (one `gh api` read, spent only when some
    // candidate is unreported) — the same order the execute re-derive runs
    // them in.
    const assessed = await annotateAwaitingApproval(
      await annotateReviewThreads(
        await annotateAlreadyApplied(report.candidates, realCliExec),
        realCliExec,
      ),
      realCliExec,
    );
    return {
      plans: planPrReviewBatch(assessed),
      // Without a GitHub login there is no list to lose: say nothing, not "outage".
      ...(report.fetchFailed && (await isGhConnected(realCliExec))
        ? { fetchFailed: true as const }
        : {}),
    };
  },
  prReviewExecute: createPrReviewExecuteApi(),
  humanMerge: createHumanMergeApi(),
  updateBranch: createUpdateBranchApi(),
  rerunChecks: createRerunChecksApi(),
  checkDiagnosis: createCheckDiagnosisApi(),
  // KEEPER TRIAGE ritual (epic 0007, "PLATFORM 3/7"): project-scoped — dedups
  // an incoming issue against that project's own open board tasks + backlog
  // file, unlike KEEPER REVIEW's single canonical repo above. Every `gh` call
  // triage makes is bound to the ONE repository the dashboard process itself
  // runs in (unlike its board reads/writes, bound to whatever project id the
  // caller names) — both wrapped in refuseUnboundIssueTriage (board
  // ap-mupqfryv-0), the strict form of MIRROR PASS's
  // refuseRepoMismatchedPreview (debrief 2026-10-01-verdict-ap-munfszto-0):
  // a project checked out of another GitHub repository, or with no GitHub
  // origin at all, never has this repository's issues judged against it and
  // filed onto its own board.
  issueTriage: refuseUnboundIssueTriage(dbPath, createIssueTriagePreviewApi(dbPath)),
  issueTriageExecute: refuseUnboundIssueTriage(dbPath, createIssueTriageExecuteApi(dbPath)),
  // KEEPER DISCUSSIONS ritual (epic 0007 S8, board web-mtlsiac0-v8rksh): like
  // KEEPER REVIEW above, acts on the ONE canonical repo this dashboard process
  // runs in — no project id, gh resolves {owner}/{repo} from its own cwd —
  // and refuses to post unless the resolved identity is its maintainer.
  discussionsTriage: createDiscussionsTriagePreviewApi(),
  discussionsTriageExecute: createDiscussionsTriageExecuteApi(),
  // MIRROR PASS reconcile preview (EPIC 0019 S3, VERDICT ap-mtsg3nc0-3 slice
  // (a)): read-only, derivation 1/4. Every preview below runs behind
  // refuseRepoMismatchedPreview (board ap-muhqoogl-0): a project whose origin
  // is another GitHub repo is refused before gh's own repo is read, the same
  // check the execute gate makes.
  mirrorPass: refuseRepoMismatchedPreview(dbPath, createMirrorPassPreviewApi(dbPath)),
  // MIRROR PASS reconcile execute (VERDICT ap-mtsg3nc0-3 slice (b),
  // derivation 1/4 only): the mutating counterpart to the preview above —
  // the other three derivations' execute paths are their own follow-up
  // slices.
  mirrorPassExecute: createMirrorPassExecuteApi(dbPath),
  // MIRROR PASS landing-note preview: read-only, derivation 2/4 — "landed
  // commits get landed-in comments" for a task whose issue closed some
  // other way.
  mirrorPassLandingNote: refuseRepoMismatchedPreview(
    dbPath,
    createMirrorPassLandingNotePreviewApi(dbPath),
  ),
  // MIRROR PASS landing-note execute (VERDICT ap-mtsg3nc0-3 slice (b),
  // derivation 2/4 only): the mutating counterpart to the preview above —
  // the other two derivations' execute paths are their own follow-up
  // slices.
  mirrorPassLandingNoteExecute: createMirrorPassLandingNoteExecuteApi(dbPath),
  // MIRROR PASS drift preview: read-only, derivation 3/4 — the project's own
  // README/docs claims (version, package count, internal links) checked
  // against its tree; the preview itself makes no `gh` call, only the gate.
  mirrorPassDrift: refuseRepoMismatchedPreview(dbPath, createMirrorPassDriftPreviewApi(dbPath)),
  // MIRROR PASS drift execute (VERDICT ap-mtsg3nc0-3 slice (b), derivation
  // 3/4's own execute path): unlike the other three derivations, this one
  // files a NEW issue rather than mutating an existing one — de-duplication
  // runs through social-pass.ts's shared protocol engine.
  mirrorPassDriftExecute: createMirrorPassDriftExecuteApi(dbPath),
  // MIRROR PASS stale-claim preview: read-only, derivation 4/4 — a claimed
  // pool issue whose assignee has gone quiet past the shared stale
  // threshold, so the claim can be freed up for someone else.
  mirrorPassStaleClaim: refuseRepoMismatchedPreview(
    dbPath,
    createMirrorPassStaleClaimPreviewApi(dbPath),
  ),
  // MIRROR PASS stale-claim execute (VERDICT ap-mtsg3nc0-3 slice (b),
  // derivation 4/4 only): the mutating counterpart to the preview above. All
  // four derivations' execute paths are now wired.
  mirrorPassStaleClaimExecute: createMirrorPassStaleClaimExecuteApi(dbPath),
  // MIRROR PASS priority-follow preview: read-only — law 2's GitHub-to-board
  // direction, a maintainer's priority: <level> label the board hasn't
  // followed yet.
  mirrorPassPriorityFollow: refuseRepoMismatchedPreview(
    dbPath,
    createMirrorPassPriorityFollowPreviewApi(dbPath),
  ),
  // MIRROR PASS priority-follow execute: the mutating counterpart to the
  // preview above — unlike every other mirror-pass derivation, this one
  // never calls gh; the write is a local setTaskPriority through the store.
  mirrorPassPriorityFollowExecute: createMirrorPassPriorityFollowExecuteApi(dbPath),
  // Pool client (epic 0007, "PLATFORM 6/7"): browse stays project-agnostic,
  // own-gh-identity shape as KEEPER REVIEW above — a co-pilot browses pool
  // issues for themselves, not on behalf of a stored project. Claiming can
  // now also queue a local board task on an operator-chosen project (the
  // "fly locally" leg's HTTP half), so execute is handed `dbPath`.
  poolClient: poolClientPreview,
  poolClientExecute: createPoolClientExecuteApi(dbPath, undefined, {
    repo: UPSTREAM_REPO,
    // Work claimed on an old release is often already done on the new one.
    refusal: async () => {
      const { updateAvailable, current, latest } = await updateCheck();
      return updateAvailable
        ? `this checkout runs v${current} and v${latest} is out — update first, then claim`
        : null;
    },
  }),
  giveBack,
  autonomy,
  shelf: {
    list: (projectId) => readShelf(dirname(dbPath), projectId),
    file: (projectId, id, name) => shelfFile(dirname(dbPath), projectId, id, name),
    answer: (asked) => answerPiece(dbPath, asked, Date.now()),
  },
  // CONTRIBUTOR JOURNEY (board web-mtt3hery-l8v0lf), slice 1 of 4 — a
  // visitor's live good-first-issue/help-wanted pick list, project-agnostic
  // like the pool browse above.
  contributorIssueList: contributorIssueListPreview,
  // Report-from-here ritual (epic 0007, "PLATFORM 5/7") — the CSRF-guarded
  // HTTP pair behind `flight/report-from-here.ts`'s pure decision core; no
  // shell-side capture wiring or operator panel calls these yet (deferred to
  // a later slice), same "building block ahead of its UI" stance the apply
  // layer shipped with.
  reportFromHere: createReportFromHerePreviewApi(),
  reportFromHereExecute: createReportFromHereExecuteApi(dbPath),
  // Publicity affordances (epic 0007, "PLATFORM 7/7") — repo/watch/star/
  // discussions links, dormant while the repo stays private; read-only, no
  // execute pair (each affordance is an outbound link, never a `gh` write).
  publicity: createPublicityPreviewApi(),
  // Role-gated dashboard identity (epic 0019 law 1 extended to the UI,
  // board web-mtt3f7j6-3bj899) — read-only, shells to `gh` fresh on every
  // call like publicity above; a panel reads `.role` to decide whether the
  // viewer sees a maintainer-only verb.
  socialIdentity: createSocialIdentityApi(),
  // COLLABORATION panel's combined read (board web-mtpzqrxl-z7jgbu) — every
  // open `roadmap` + `help wanted` issue with assignees; a building block
  // ahead of its UI panel, same stance `reportFromHere` above shipped with.
  collaboration: createCollaborationApi(),
  // Operator routing console's read (epic 0019 S4, board web-mtrh1hn3-8x9f0z)
  // — open-milestone progress, the steering label queues and claims, beside
  // the board. A project page reads its own repository's page (its origin),
  // never the page of the repository gh acts on.
  routingConsole: readProjectRoutingConsole(dbPath),
  // ...and its one write: routing an unprioritized issue with a house
  // priority label, maintainer-only, on the repository the console read.
  routingConsoleRoute: createRoutingConsoleRouteApi(dbPath),
  // CI-health surface (board web-mtq70abw-opouz8): the cached per-workflow
  // `gh run list` report `dashboard ci-status` already prints, surfaced for
  // the browser — see `control/ci-status.ts`'s `createCiStatusApi`.
  ciStatus: createCiStatusApi(),
  usageLimit: () => readUsageLimit(join(dirname(dbPath), USAGE_LIMIT_FILE), Date.now()),
  paceFacts,
  ownRules: {
    state: (folder, engines) =>
      ownRulesState(flyTarget(folder || null), flownEngines(engines, paceFacts.engine()), {
        choicePath: ownRulesPath,
        home: homedir(),
        env: process.env,
      }),
    save: (include) => saveOwnRulesChoice(ownRulesPath, include),
  },
  prepareContribution: createPrepareContributionApi({
    rootOf: (project) => gatherProjectRoot(dbPath, project),
    words: () => readPrivateWords(join(dirname(dbPath), PRIVATE_WORDS_FILE)),
    choices: (root) => contributionChoices(root, realCliExec),
    prepare: (request) => prepareContribution(request, realCliExec),
    rules: (request) => readTargetRules(request, realCliExec),
    repo: (request) => targetRepo(request, realCliExec),
    issues: (repo) => readOpenIssues(repo, publicReader()),
    claims: (repo, number) => readClaims(repo, number, publicReader()),
  }),
  // THE BENCHMARK (operator, 2026-09-26): every model the fleet has flown.
  benchmark: (projectId) => readBenchmarkAt(dbPath, Date.now(), projectId),
  // THE VERSIONS SCREEN (board ap-mui2h3s1-1): the project's MYTH, LEGACY and
  // flight log, read from its own repository's refs. An unknown project is null.
  versions: (projectId) => {
    const root = gatherProjectRoot(dbPath, projectId);
    return root === null ? null : readVersions(gitReaderFor(root));
  },
  // ...and what changed between two of those versions, file by file.
  versionDiff: (projectId, from, to) => {
    const root = gatherProjectRoot(dbPath, projectId);
    return root === null ? null : readVersionDiff(gitReaderFor(root), from, to);
  },
  // ...and the one-click additive restore (slice 5): a new branch at the
  // chosen version, never touching an existing ref.
  versionRestore: (projectId, sha) => {
    const root = gatherProjectRoot(dbPath, projectId);
    return root === null ? null : restoreVersion(gitRunnerFor(root), sha);
  },
  // WHAT'S NEW (operator, 2026-09-24): this checkout's CHANGELOG section for
  // the running version, its current round, and its GitHub repository.
  whatsNew: createWhatsNewApi({
    version: PRODUCT_VERSION,
    readChangelog: () => readFileSync(join(process.cwd(), 'CHANGELOG.md'), 'utf8'),
    round: () => readRoundInfo(dbPath, deriveFlyProjectId(process.cwd())),
    github: () => {
      const repo = projectRepoOf(process.cwd(), Date.now());
      return repo === null ? null : githubPulse(repo, createGhRun(process.cwd()));
    },
    ciStatus: createCiStatusApi(),
  }),
  // Foundation donation addresses (FOUNDATION 1/3, board web-mtq0rsit-ywz1m7)
  // — reads docs/donations.json once that file exists; degrades to an empty
  // list (masthead heart + panel stay hidden) until it does.
  donations: createDonationsPreviewApi(),
  updateCheck,
  updateExecute: createUpdateExecuteApi(
    process.cwd(),
    {
      isFlightLive: () => isAnyFlightLockLive(dirname(dbPath), process.cwd()),
      // Detached control-CLI restart: rebuilds, stops this process, starts the
      // new build — fired only after pull+install already succeeded.
      restart: () => {
        spawn(
          process.execPath,
          [join(process.cwd(), 'apps', 'dashboard', 'dist', 'control', 'cli.js'), 'restart'],
          { cwd: process.cwd(), detached: true, stdio: 'ignore', windowsHide: true },
        ).unref();
      },
    },
    undefined,
    releaseRemote,
  ),
  // ARCHITECT chat v2 slice 1 (docs/epics/0011-architect-chat-v2.md) — the
  // in-process control-tool dispatcher; no UI consumer yet (slices 2-3).
  controlExecute: createControlExecuteApi(dbPath),
  tasks: {
    create: (input) =>
      createTaskInStore(dbPath, {
        id: `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        projectId: input.project,
        title: input.title,
        severity: input.severity ?? null,
        dimension: input.dimension ?? null,
        createdAt: Date.now(),
      }),
    setStatus: (id, status) => setTaskStatusInStore(dbPath, id, status, Date.now()),
    remove: (id) => deleteTaskInStore(dbPath, id),
    setFocus: (id, focus) => setTaskFocusInStore(dbPath, id, focus, Date.now()),
    reorder: (project, ids) => reorderTasksInStore(dbPath, project, ids, Date.now()),
    unpin: (project, ids) => unpinTasksInStore(dbPath, project, ids, Date.now()),
  },
  // Ask-your-project: retrieve → injection-defended prompt → ONE tool-less model
  // call on the user's own auth. Small turn/budget caps; no tools at all.
  ask: (projectId, question, history, view, deep, persona) =>
    askProject(
      {
        sources: (pid, q) => gatherAskSources(dbPath, pid, q),
        projectMap: (pid) => gatherProjectMap(dbPath, pid),
        liveState: (pid) => gatherLiveState(dbPath, pid),
        invoke: async (prompt) => {
          const model = new ClaudeCliModel({
            repo: process.cwd(),
            config: askEngineConfig,
            auth: askAuth(),
          });
          const res = await model.invoke(askModel, prompt);
          return askOutcome(res);
        },
        escalation: askEscalationDepsFor(projectId),
      },
      projectId,
      question,
      history,
      view,
      deep,
      persona,
    ),
  // Same grounding as `ask`, but relays the answer live as it streams (feeds
  // the `/api/ask/stream` SSE endpoint) instead of resolving all at once.
  // `onActivity` (epic 0012 slice 3) relays the escalation session's live
  // Read/Grep/Glob tool use — passed straight through to `askEscalationDepsFor`'s
  // `invoke`, which is the only dep that actually reads it. `persona`
  // (ARCHITECT chat v2 slice 3) threads the operator's persona choice into
  // the service layer, which appends the control-proposal addendum and lifts
  // a proposed action out of the answer when it's `'architect'`.
  askStream: (projectId, question, onChunk, history, view, deep, onActivity, persona) =>
    askProjectStream(
      {
        sources: (pid, q) => gatherAskSources(dbPath, pid, q),
        projectMap: (pid) => gatherProjectMap(dbPath, pid),
        liveState: (pid) => gatherLiveState(dbPath, pid),
        invokeStream: async (prompt, onText) => {
          const model = new StreamingClaudeCliModel({
            repo: process.cwd(),
            config: askEngineConfig,
            auth: askAuth(),
            onText,
          });
          const res = await model.invoke(askModel, prompt);
          return askOutcome(res);
        },
        escalation: askEscalationDepsFor(projectId),
      },
      projectId,
      question,
      onChunk,
      history,
      view,
      deep,
      onActivity,
      persona,
    ),
  // LLM ISSUE COMPOSER 1/3 (board web-mtpzdrt1-lirsgh): reuses the exact same
  // ask/service wiring as `ask` above (same `askEngineConfig`/`askModel`/
  // `askAuth`, same tool-less `ClaudeCliModel` call shape) rather than a
  // second model-calling convention — this is project-agnostic (the note plus
  // captured page context is everything it reasons over), so unlike `ask` it
  // takes no projectId.
  reportCompose: (description, contextJson, moduleSources, language) =>
    composeReport(
      {
        invoke: async (prompt) => {
          const model = new ClaudeCliModel({
            repo: process.cwd(),
            config: askEngineConfig,
            auth: askAuth(),
          });
          const res = await model.invoke(askModel, prompt);
          return res.envelope?.isError === false ? res.envelope.result : null;
        },
      },
      description,
      contextJson,
      moduleSources,
      language,
    ),
  // COMPOSER TARGET=TASKS (board web-mtq2m6la-ckpxm7): same tool-less
  // ask/service model-calling convention as `reportCompose` above, project-
  // agnostic for the same reason.
  reportComposeTasks: (description, contextJson, moduleSources) =>
    composeReportTasks(
      {
        invoke: async (prompt) => {
          const model = new ClaudeCliModel({
            repo: process.cwd(),
            config: askEngineConfig,
            auth: askAuth(),
          });
          const res = await model.invoke(askModel, prompt);
          return res.envelope?.isError === false ? res.envelope.result : null;
        },
      },
      description,
      contextJson,
      moduleSources,
    ),
  connection: {
    getStatus: () => getConnectionStatus(connectionDeps),
    connect: (input) => applyConnection(connectionDeps, input),
    // `setup-token` mints a FRESH 1-year token via browser OAuth — reliable even
    // when the stored login has expired. The user pastes it into token mode.
    login: () => launchClaudeLogin('setup-token'),
    test: () => testConnection(connectionDeps),
  },
  // THE ONBOARDING'S FIRST MICRO-TASK (epic 0032): copy a bundled sample out
  // of this checkout, make it a repository of its own, register it. Copying
  // matters — locking onto a path inside AUTOPILOT's own tree would back up
  // and fly AUTOPILOT (docs/CASE-STUDIES/calculator-five-firings.md).
  onboarding: {
    // Ask GitHub what this account has actually contributed, rather than
    // trusting a mark this browser wrote (operator, 2026-09-15: "there are
    // a sea of issues there and fixes I already submitted"). Two read-only
    // searches; anything that fails degrades to "nothing found", because
    // the only consequence is a checklist row staying unticked.
    contributions: async () => {
      try {
        const [issues, prs] = await Promise.all([
          realCliExec('gh', ISSUE_SEARCH_ARGS),
          realCliExec('gh', PR_SEARCH_ARGS),
        ]);
        return readContributions(
          issues.code === 0 ? issues.stdout : undefined,
          prs.code === 0 ? prs.stdout : undefined,
        );
      } catch {
        return NO_CONTRIBUTIONS;
      }
    },
    workshops: offeredWorkshops,
    addSample: async (sample) => {
      const workshops = offeredWorkshops().map((offer) => offer.sample);
      const plan = planSampleProject(sample, process.cwd(), homedir(), existsSync, workshops);
      if (!plan.ok) {
        // A copy that is already there is not a failure — it is the answer:
        // the panel prefills the Fly bar with it.
        return plan.reason === 'already-there' && plan.target !== undefined
          ? { ok: true, folder: plan.target, message: plan.details }
          : { ok: false, message: plan.details };
      }
      return installSample(plan, {
        ...realSampleInstallDeps,
        register: async (target) => (await ensureSelfOnboarded(dbPath, target)).projectId,
      });
    },
  },
  gh: {
    getStatus: () => getGhStatus(realCliExec),
    // Epic 0029 slice 2: a terminal opens running the fixed `gh auth <kind>`;
    // the operator finishes there and the popover re-reads `gh auth status`.
    auth: (kind) => launchGhAuth(kind),
  },
  ghLts: createLtsStatusApi(realCliExec, UPSTREAM_REPO, PRODUCT_VERSION),
});
liveServer.current = server;

// Without this a taken port was an uncaught exception: a stack trace that
// named neither the program in the way nor a way on.
server.on('error', (error: NodeJS.ErrnoException) => {
  void listenErrorText(error, port).then((text) => {
    process.stderr.write(`${text}\n`, () => process.exit(1));
  });
});

server.listen(port, LOOPBACK_HOST, () => {
  const url = `http://${LOOPBACK_HOST}:${port}`;
  // The boot time is the number the self-restart's health wait is sized by;
  // printing it keeps that wait honest instead of guessed.
  const bootSeconds = process.uptime().toFixed(1);
  process.stdout.write(`AUTOPILOT dashboard → ${url}  (Ctrl+C to stop; up in ${bootSeconds}s)\n`);
  // Foreground runs (`pnpm dashboard`) open the page; the detached service run by
  // the control CLI sets AUTOPILOT_NO_OPEN=1 so only the CLI opens it (once, after
  // a readiness check), never twice.
  if (process.env['AUTOPILOT_NO_OPEN'] !== '1') openBrowser(url);
});

const shutdown = (): void => shutDown(server, (code) => process.exit(code));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
