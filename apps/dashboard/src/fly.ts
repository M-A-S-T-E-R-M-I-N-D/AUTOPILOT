// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * `pnpm dashboard:fly <folder> [firings]` — the REAL live flight. Onboards the
 * target folder (backup MYTH/LEGACY/flight → detect gate → index → SOUL) and then
 * flies it with the **real Claude** (`StreamingClaudeCliModel` on your subscription
 * auth, streaming the agent's tool uses live into the activity log), the detected
 * gate via `GateRunner`, and the firing prompt. Every change is gated and additively
 * reverted on red; the backup happens BEFORE any work. This SPENDS subscription quota
 * and does real autonomous work — budget-capped and, by default, a single cautious firing.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join, basename } from 'node:path';
import {
  fileConvergenceRedTask,
  closeResolvedConvergenceRedTasks,
} from './flight/convergence-red-task.js';
import {
  QUOTA_REST_MS,
  recordModelDrained,
  routeTaskModel,
  tierOverride,
} from './flight/model-scoreboard.js';
import { ROUND_START_SLACK_MS, endRound, gitIn } from './flight/round-evaluation.js';
import { shelfSourceOf, shelveFiring } from './flight/shelf-firing.js';
import { workshopCheck } from './flight/preflight.js';
import { gatherWorkshopFact } from './flight/workshop-facts.js';
import { closeLandedStrandTasks, strandTaskBody, strandTaskTitle } from './flight/strand-tasks.js';
import {
  openStore,
  migrate,
  SqliteSearchStore,
  recentTasks,
  createTask,
  shippedSlicesByTask,
  setTaskStatus,
  reconcileShippedTasks,
  claimTask,
  isBlockedVerdictTitle,
  releaseTaskClaim,
  releaseInstanceClaims,
  releaseStaleClaims,
  DEFAULT_STALE_CLAIM_MS,
  firingStats,
  nearMissDebriefEvents,
  getFleetWisdom,
} from '@autopilot/store';
import {
  ENGINE_GIT_PINS,
  runLoop,
  sleepUnlessStopped,
  DEFAULT_ENGINE_CONFIG,
  INITIAL_RESILIENCE_STATE,
  GitVcs,
  SqliteFiringStore,
  SystemClock,
  type ModelPort,
  StreamingClaudeCliModel,
  DEFAULT_CLI_TIMEOUT_MS,
  DEFAULT_CLI_IDLE_TIMEOUT_MS,
  GateRunner,
  DynamicGate,
  RemediatingGate,
  deriveFormatFixCommand,
  buildFiringPrompt,
  buildRepoMapDigest,
  buildInboxDigest,
  tallyRecentFocusDirs,
  FIRING_PROMPT_VERSION,
  GitHeadReader,
  guardedPathsFor,
  snapshotGuardedHeads,
  detectContainmentBreaches,
  classifyBreaches,
  describeBreach,
  FsSettingsReader,
  snapshotSettings,
  changedPaths,
  unvouchedPaths,
  describeSettingsChange,
  describeUnvouchedSettings,
  withSettingsWatch,
  snapshotGitConfig,
  hookFolders,
  describeGitStateChange,
  describeUnreadableGitState,
  type FileFingerprint,
  type OperatorLayer,
  buildFlightSettings,
  buildGeminiFlightSettings,
  guardHookScriptPath,
  guardHookCommand,
  CodexCliModel,
  GeminiCliModel,
  FileInstanceLock,
  FileGateSemaphore,
  OldCodeProof,
  restoreAfterProof,
  RetryLoadedGate,
  nestedSemaphore,
  CliDescendantRegistry,
  reapCliDescendants,
  SqlitePacer,
  toOtlpResourceSpans,
  exportOtlpResourceSpans,
  classifyNoop,
  claimPrimaryFlight,
  ensureWorktree,
  fastForwardWorktree,
  parkAsideWorktreeHead,
  repoPrefixOf,
  syncWorktreeBranch,
  SYNC_BACK_FLIGHT_END_WAIT_MS,
  formatMergeEscalationContext,
  buildMergeEscalationConfig,
  createGitMergeEscalationDeps,
  runMergeEscalationAgent,
  summarizeMergeEscalationOutcome,
  ClaudeCliModel,
  ModelCommitReviewer,
  resolveCommitReviewEffort,
  resolveCommitReviewModel,
  TOOL_LESS_ALLOWED_TOOLS,
  TOOL_LESS_DISALLOWED_TOOLS,
  firingToolGrant,
  soulOptsOutOfSubagents,
  soulOptsOutOfInternet,
  firingMaxTurns,
  firingMaxBudgetUsd,
  soulModelPin,
  firingIdOf,
  scanUsagePoolListPriceUsd,
  skillRecord,
  type LoopDeps,
  type GatePort,
  type EngineConfig,
  type Activity,
  type WebSearchAudit,
  type ContainmentBreach,
  type SyncWorktreeEscalationHook,
  type SyncWorktreeBranchResult,
} from '@autopilot/engine';
import {
  onboard,
  GitBackup,
  FsFileSource,
  SqliteIndexStore,
  SqliteProjectStore,
  readFsSnapshot,
  summarize,
  rankHotFiles,
  taskIdSource,
  type OnboardDeps,
  type GateSpec,
} from '@autopilot/onboarding';
import { gateCommands, perFiringGateCommands } from './gate-commands.js';
import { flightGateSpec, storedGateOf } from './flight/flight-gate.js';
import { gateConvergedBranch } from './flight/convergence-gate.js';
import {
  FRESH_LANE,
  laneHeadAfterFiring,
  laneHeadAfterSettingsCheck,
  type LaneHeadVerification,
} from './flight/lane-head.js';
import {
  readLaneHeadAtLaunch,
  writeFiringStart,
  writeLaneHead,
  type LaneAt,
} from './flight/lane-head-store.js';
import {
  allPaths,
  committedSettingsChanges,
  describeLaneSettingsCommits,
  describeUnaccountedSettings,
  laneCommitsSettingsChanges,
  laneTakeoffRefusals,
  type GitRunner,
} from './flight/lane-settings.js';

/**
 * One gate STEP's ceiling inside a flight (the firing gate and both
 * convergence gates). The engine's ten-minute default is a hung-command
 * guard sized for one checkout; under five lanes the full suite alone
 * takes fifteen to twenty-five minutes and was being killed at the mark —
 * a timeout the convergence gate then read as a red merge interaction. A
 * timeout is still a crash (UNJUDGED, never a verdict), it just has to be
 * rarer than the load it is meant to survive; thirty minutes still ends a
 * command that truly hangs.
 */
const FLIGHT_GATE_STEP_TIMEOUT_MS = 30 * 60_000;

/** How long a gate that crashed from load waits before its one retry — long
 *  enough for the sibling gates that crashed it to finish their test step
 *  (2026-10-02: a retry that started at once crashed the same way). */
const LOADED_GATE_RETRY_PAUSE_MS = 90_000;

/** How long a flight-end full gate waits for the fleet's one full-gate slot
 *  before running anyway. Five lanes' full gates at ~8 minutes each queue
 *  for up to ~32 minutes behind one another; this leaves room over that. */
const FULL_GATE_MAX_WAIT_MS = 45 * 60_000;
import { resolveDbPath } from './read/config.js';
import { flightEndStatus } from './flight/flight-end.js';
import { readConnectionConfig } from './connection/config.js';
import { taskEconomicsFromRows } from './flight/triage-factors.js';
import { runBoardTriage } from './flight/board-triage.js';
import { isHumanClosedTask, CLAIMED_TASK_PROMPT_NOTE } from './flight/claim-contract.js';
import { planLaunchSync } from './flight/lane-freshness.js';
import { inboxTaskNote, triageInboxEntries } from './flight/inbox-triage.js';
import {
  launchBudgets,
  firingCeiling,
  leftOfTotal,
  totalBudgetExhausted,
  FLY_MAX_TURNS,
  cliTimeoutMsFromEnv,
  cliIdleTimeoutMsFromEnv,
  fleetGateSlotsFromEnv,
} from './flight/budget.js';
import { subscriptionPriceUsdFromEnv, usagePoolDirsFromEnv } from './flight/usage-pool-config.js';
import { verdictDeferTargetsForFiring } from './flight/completion.js';
import {
  out,
  markTaskDoneIfShipped,
  reconcileMidFlightStragglers,
  runMutationScopeAdvisory,
  harvestProposals,
  readBacklogTitles,
  readInboxEntries,
  activityTrail,
} from './flight/firing-hooks.js';
import {
  isModelSubstitution,
  classifyTaskModelTier,
  resolvePrimaryModelForTier,
  budgetMultiplierForModel,
  firingBudgetForModel,
  effortForRoute,
} from './flight/model-routing.js';
import { otlpConfigFromEnv } from './flight/otlp.js';
import { selfStudyInvocation, commitSelfStudyIfDirty } from './flight/self-study.js';
import { PRODUCT_VERSION } from './info.js';
import { commitAttributionEnabled } from './flight/attribution.js';
import { formatFlightDoneLine } from './flight/flight-summary.js';
import {
  LANE_DEMOTED_EVENT,
  NON_CLAUDE_DEMOTE_AFTER_GATE_FAILURES,
  firingConfigForEngine,
  firingEngineBudgetLine,
  firingEngineFromEnv,
  firingEngineLine,
  firingEngineTurnCap,
  laneDemotionOf,
} from './flight/firing-engine.js';
import {
  deriveFlyProjectId,
  engineLockFileName,
  geminiGuardSettingsFileName,
  guardSettingsFileName,
  isAnyFlightLockLive,
  isFlightOwnerAlive,
  liveFlightLockPids,
} from './flight/lock.js';
import { verifyGuardSettings } from './flight/guard-verify.js';
import {
  GUARD_PROOF_CAPS,
  guardProofModel,
  proveGuard,
  withGuardProbeFile,
} from './flight/guard-proof.js';
import { paceLogLine } from './flight/pace-suggestion.js';
import {
  operatorLayer,
  OWN_RULES_FILE,
  ownRulesLog,
  projectLeavesRulesOut,
} from './flight/own-rules.js';
import { testsOnly, wantsRedProof } from './flight/red-proof-choice.js';
import { readUsageLimit, recordUsageLimit, USAGE_LIMIT_FILE } from './flight/usage-limit.js';
import { deriveWorktreePlan } from './flight/worktree.js';
import {
  claimableCandidates,
  isStrictScope,
  isStrictScopeSpent,
  parseTaskScope,
  scopeFilterCandidates,
} from './flight/scope-partition.js';
import {
  withCheckoutRitualLock,
  withRitualLock,
  resolveLockPath,
  RITUAL_LOCK_FILE_NAME,
  AUTOFORMAT_LOCK_FILE_NAME,
} from './flight/ritual-lock.js';
import {
  buildFleetDigest,
  claimSurvivesFiring,
  clearDeclaredIntent,
  detectIntentCollisions,
  flightBranchLane,
  likelyPrimaryPathFromTitle,
  readSiblingIntentClaims,
  siblingIntentNaming,
  withoutSiblingHeldTasks,
  writeDeclaredIntent,
} from './flight/fleet-digest.js';
import { isFocusBoundHere, orderClaimCandidatesFocusFirst } from './flight/focus.js';
import { fullGateSpec, perFiringGateSpec } from './flight/gate-schedule.js';
import { gateFailureFeedback } from './flight/gate-feedback.js';
import { wasAutoformatRescued } from './read/fleet.js';
import {
  nearMissDebriefLine,
  detectRecurringNearMissClass,
  nearMissClassLabel,
  parseNearMissCounts,
  type NearMissCounts,
} from './flight/near-miss.js';
import {
  runReconciliationProposalSweep,
  runVerifyBySweep,
  runFamilyRunawaySweep,
  runDocFreshnessSweep,
  runClosedTaskAuditSweep,
  runSoulMiningSweep,
  runFleetWisdomSweep,
  runStoreBackupSweep,
  runStaleClaimSweep,
  recordSocialFlightDebrief,
  recordGithubOnlyFlightDebrief,
} from './flight/post-flight-sweeps.js';
import { runOwnedWorkSweep } from './flight/owned-work-reconcile.js';
import {
  runGithubOnlyFlight,
  runSocialFlightPass,
  type SocialFlightPassOutcome,
} from './flight/social-flight-pass.js';
import {
  isBetweenFirings,
  parseFlyTarget,
  type SocialFlightPhase,
} from './flight/social-flight-trigger.js';
import { socialFlightDebriefLine, socialFlightDebriefOf } from './flight/social-flight-debrief.js';
import { composeSoulWithFleetWisdom } from './flight/fleet-wisdom-mining.js';

const DEFAULT_FIRINGS = 1;
const FLY_BUDGET_USD = 2;
/** The per-firing floor: under it a firing cannot reach a commit, so neither
 *  the fly bar's figure nor a project's own `Budget:` SOUL line goes below. */
const FLY_BUDGET_FLOOR_USD = 0.5;
/** The most one commit review may use, and one merge-escalation agent. */
const COMMIT_REVIEW_CAP_USD = 0.5;
const MERGE_AGENT_CAP_USD = 3;
/** How many recent commits the REPO-MAP digest's "recent focus" tally scans. */
const REPO_MAP_COMMIT_WINDOW = 30;
/** How many hot files the REPO-MAP digest surfaces (largest first). */
const REPO_MAP_HOT_FILES_LIMIT = 8;

async function main(): Promise<void> {
  const arg = process.argv[2];
  if (!arg) {
    out('usage: pnpm dashboard:fly <folder> [firings]');
    out('  flies a REAL project with live Claude. Use a throwaway sandbox for the first run.');
    process.exitCode = 1;
    return;
  }
  const target = resolve(arg);
  const firings = Math.max(1, Number(process.argv[3] ?? DEFAULT_FIRINGS) || DEFAULT_FIRINGS);
  // PER-FIRING budget, uncapped above the floor — the founder's explicit call
  // (spend decisions are the operator's): each firing gets the full amount.
  // TOTAL-SPEND mode (dashboard's fly-bar budget toggle): argv[5] present means
  // "keep firing until the remaining budget can't fund another firing" instead
  // of stopping at the fixed `firings` count (see FlightRunner.start()).
  const { perFiringUsd: budgetUsd, totalUsd: totalBudgetUsd } = launchBudgets(
    process.argv[4],
    process.argv[5],
    { defaultUsd: FLY_BUDGET_USD, floorUsd: FLY_BUDGET_FLOOR_USD },
  );
  if (!existsSync(target)) {
    out(`target folder not found: ${target}`);
    process.exitCode = 1;
    return;
  }
  // The takeoff check says the same, but a flight from the command line or from
  // `watch` does not pass through it.
  const workshop = gatherWorkshopFact(target, process.env);
  const workshopReady = workshop === undefined ? undefined : workshopCheck(workshop);
  if (workshopReady?.ok === false) {
    out(`refusing to take off: ${workshopReady.detail}`);
    process.exitCode = 1;
    return;
  }

  // FLY GITHUB (epic 0016 slice 4/6, board web-mtpzzxn4-69csqx): the
  // standalone target is decided before anything below can touch the code
  // tree — no onboarding (its backup writes git refs), no worktree, no
  // firings, no lock (the pass is read-only today). The store is opened only
  // to persist the SOCIAL digest for the FLIGHT DEBRIEF panel, and only when
  // it already exists and knows the target. An unrecognized value refuses to
  // take off rather than guess either way.
  const flyTarget = parseFlyTarget(process.env['AUTOPILOT_FLY_TARGET']);
  if (flyTarget === null) {
    out(
      `⛔ AUTOPILOT_FLY_TARGET=${JSON.stringify(process.env['AUTOPILOT_FLY_TARGET'])} is neither ` +
        `"code" nor "github" — refusing to take off rather than guess whether this flight may ` +
        `edit the code tree.`,
    );
    process.exitCode = 1;
    return;
  }
  if (flyTarget === 'github') {
    out(
      `Fly GitHub: ${target} — the social and mirror passes alone; no firings, no code-tree edits.`,
    );
    const outcome = await runGithubOnlyFlight({ target });
    const debrief = socialFlightDebriefOf([outcome], outcome.mirror);
    if (debrief) {
      out(`  🗣 ${socialFlightDebriefLine(debrief)}`);
      if (!recordGithubOnlyFlightDebrief(resolveDbPath(), target, debrief, Date.now)) {
        out(
          '  (not stored — no store, a folder not registered as a project, or a store error — ' +
            'so the FLIGHT DEBRIEF panel will not show it)',
        );
      }
    }
    // Its one pass refused (foreign target, gh not connected): it flew nothing.
    if (!outcome.ran) process.exitCode = 1;
    return;
  }

  // PARALLEL UNLOCK C (N-way same-folder spawn): set only by
  // `flight/spawn-flight.ts` when the dashboard registry launched this
  // child as one instance of a same-folder fleet — every other caller
  // (a bare `pnpm dashboard:fly`, the fleet watchdog) leaves it unset, so
  // this flight keeps deriving the exact single-instance lock/worktree/log
  // identity it always has.
  const instanceId = process.env['AUTOPILOT_FLIGHT_INSTANCE_ID']?.trim() || undefined;
  // PARALLEL UNLOCK C (board task-CLAIMING): a stable per-instance identity
  // for `claimTask`/`releaseTaskClaim` — the real instanceId for a same-folder
  // N-way fleet member, or 'solo' for every other caller (a bare
  // `pnpm dashboard:fly`, the fleet watchdog). 'solo' is exactly as safe as a
  // real id here: at most one un-instanced flight can ever hold the project's
  // bare engine lock at a time, so it never collides with itself — it only
  // starts mattering once a NAMED sibling instance is flying the same
  // project concurrently, which is the whole scenario this exists to guard.
  const instanceKey = instanceId ?? 'solo';
  // FLEET SCOPE PARTITIONER: the launcher-computed disjoint board scope for
  // this instance (comma-joined task ids), or null for every solo/
  // unpartitioned flight — see flight/scope-partition.ts.
  const fleetTaskScope = parseTaskScope(process.env['AUTOPILOT_FLEET_TASK_SCOPE']);

  const dbPath = resolveDbPath();
  mkdirSync(dirname(dbPath), { recursive: true });

  // OPERATOR-MACHINE MERCY 2 (board web-mtsvchak-kecyjk, `docs/FAILURE-
  // DOCTRINE.md` row 16): mercy 1 caps how many vitest workers EACH lane
  // uses, but N lanes each capped can still all start their heavy gate step
  // (typecheck/vitest/build) in the same instant — the actual multi-lane CPU
  // spike (88-100%) that starved the operator's dashboard. A shared-slot
  // semaphore across the store's directory (every FLEET lane targeting the
  // same project family writes its lock files there — see `engineLockFileName`
  // above) caps how many lanes may run one AT ONCE, queueing the rest. Solo
  // flights (no instanceId) skip it entirely — same "never capped, they have
  // the machine to themselves" carve-out mercy 1 already makes.
  // A FLEET'S BASE LANE IS A FLEET MEMBER TOO (2026-09-25). It flies with no
  // instanceId, so it skipped the cross-lane gate slots entirely and gated
  // unqueued beside four slotted lanes — the heaviest lane, in the round whose
  // first-wave typecheck/format took four to nine minutes. It does carry the
  // launcher's partitioned task scope, like every lane.
  // A strict scope is one contribution flown alone (GIVE-BACK), not a slice.
  const isContribution = isStrictScope(fleetTaskScope);
  const inFleet = instanceId !== undefined || (fleetTaskScope !== null && !isContribution);
  const gateSemaphore = inFleet
    ? new FileGateSemaphore({ dir: dirname(dbPath), slots: fleetGateSlotsFromEnv(process.env) })
    : undefined;
  // ONE FULL SUITE AT A TIME ACROSS THE FLEET (2026-09-25). The flight-end
  // full gates used the same two ordinary slots, and those fail open after
  // eight minutes — shorter than a full gate — so a queued lane gave up and
  // ran beside the one it waited for. Two full vitest runs on one disk
  // starved each other's workers, and both convergence gates went red with
  // no test failing. A full gate now also holds a single full-gate slot,
  // waited on for as long as a queue of full gates can take.
  const fullGateSemaphore = gateSemaphore
    ? nestedSemaphore(
        new FileGateSemaphore({
          dir: dirname(dbPath),
          name: 'full-gate',
          slots: 1,
          maxWaitMs: FULL_GATE_MAX_WAIT_MS,
        }),
        gateSemaphore,
      )
    : undefined;

  // Per-project single-instance guard: FlightRunner already refuses a second
  // flight in-memory (apps/dashboard/src/flight/runner.ts), but that only
  // protects one server process. A stray `pnpm dashboard:fly` run from a
  // terminal, or two dashboard servers on the same store, would otherwise
  // race the same SQLite rows and target repo with zero protection. The
  // lockfile closes that gap across OS processes; a lock left by a dead
  // process (crash/kill) is reclaimed automatically
  // (packages/engine/src/adapters/instance-lock.ts). Keyed per PROJECT (not
  // per store) so two flights against two DIFFERENT projects never contend —
  // only a second flight against the SAME project is refused. The id is
  // derived the same deterministic way `onboard()` mints a first-time
  // project id, so it matches before onboarding ever runs.
  const lockProjectId = deriveFlyProjectId(target);
  const lock = new FileInstanceLock(
    join(dirname(dbPath), engineLockFileName(lockProjectId, instanceId)),
  );
  const lockResult = lock.acquire();
  if (!lockResult.acquired) {
    out(
      `⛔ another AUTOPILOT flight is already running (pid ${lockResult.holderPid ?? 'unknown'}) ` +
        `against this project — refusing to start a second one.`,
    );
    process.exitCode = 1;
    return;
  }

  // ORPHAN SWEEP crash-path follow-up (board ap-mt2ukjg5-2): reaps any CLI
  // descendant a flight process left running because IT died (crash,
  // SIGKILL, host reboot) before its own in-process settle callback
  // (packages/engine/src/adapters/claude-cli.ts) could reap it. Run once
  // here, at process startup, before this flight spawns any CLI child of
  // its own. Store-wide (not per-project, unlike the lock above) — a dead
  // flight's orphans belong to whatever project IT was flying, not
  // necessarily this invocation's target, and `sweepStale` already scopes
  // correctly by ownerPid, leaving a still-alive sibling's entries untouched.
  const pidRegistry = new CliDescendantRegistry(join(dirname(dbPath), 'cli-pid-registry'));
  const reapedOrphanCount = pidRegistry.sweepStale((pid) => reapCliDescendants(pid));
  if (reapedOrphanCount > 0) {
    out(`🧹 reaped ${reapedOrphanCount} orphaned CLI descendant pid(s) left by a crashed flight.`);
  }

  const auth = readConnectionConfig(join(dirname(dbPath), 'connection.json'));

  const store = openStore(dbPath);
  migrate(store);
  const now = (): number => Date.now();
  // Set inside the try block when a Pause request is honored (below) — read by
  // the finally block to land the project on 'paused' instead of 'registered'.
  let paused = false;
  // The onboarded project id, hoisted for the finally block's claim sweep —
  // null until onboarding succeeds (a flight that dies earlier never claimed
  // anything, so the sweep correctly skips).
  let claimSweepProjectId: string | null = null;
  // Held only while this flight flies `target` directly (worktree isolation
  // unavailable, see the PRIMARY FALLBACK GUARD below); released at the end.
  let primaryFlight: { release(): void } | null = null;

  try {
    // Onboard the target (idempotent) — backup BEFORE any work, detect the gate, index, SOUL.
    const onboardDeps: OnboardDeps = {
      vcs: new GitBackup(target),
      readSnapshot: (root) => readFsSnapshot(root),
      fileSource: new FsFileSource(target),
      indexStore: new SqliteIndexStore(store),
      contentIndex: new SqliteSearchStore(store), // make the repo searchable (M4 RAG)
      projects: new SqliteProjectStore(store, taskIdSource('task')),
      newId: () => lockProjectId,
    };
    out(`Onboarding ${target} (backup → detect gate → index)…`);
    const result = await onboard(onboardDeps, { root: target });
    const projectId = result.projectId;
    // The person's own published plan, or what was detected just now. A
    // contribution is judged by AUTOPILOT's whole gate, however this checkout's
    // plan was narrowed: its reviewers count on that.
    const flightGate = isContribution
      ? result.gate.spec
      : flightGateSpec(storedGateOf(dbPath, target), result.gate.spec);
    claimSweepProjectId = projectId;
    // A workshop's made files go to the shelf after each green firing.
    const shelfSource = shelfSourceOf(target);
    let firingBeganAt = Date.now();
    // Starting a flight always clears any stale pause request — a Pause click
    // whose hold already landed (project sitting on 'paused') must not
    // immediately re-pause the very next flight against the same project.
    store.db
      .prepare(
        "UPDATE projects SET status = 'flying', pause_requested = 0, updated_at = ? WHERE id = ?",
      )
      .run(now(), projectId);
    const soulRow = store.db.prepare('SELECT soul FROM projects WHERE id = ?').get(projectId) as
      { soul: string | null } | undefined;
    const soulOwn = soulRow?.soul ?? `# SOUL — ${basename(target)}`;
    // FLEET WISDOM consumption (board web-msnt26xe-pc4pzp): the firing prompt
    // sees the project's SOUL layered on RATIFIED fleet-wide wisdom — pending
    // proposals never reach a prompt. Read once per flight, same lifetime as
    // the SOUL itself; a mid-flight ratification lands on the next flight.
    const soul = composeSoulWithFleetWisdom(soulOwn, getFleetWisdom(store.db)?.wisdom ?? '');
    // A "Subagents: off" line in this project's own SOUL (board ap-muo35gzl-2)
    // narrows the CLI's tool grant and swaps the prompt's PARALLEL section —
    // one verdict for both, so the prompt never offers a tool the grant denies.
    const subagentsEnabled = !soulOptsOutOfSubagents(soulOwn);
    // Likewise an "Internet: off" line moves WebSearch/WebFetch to the deny
    // list and swaps the prompt's Research first section for an on-disk one
    // (THREAT-MODEL T6: a private repo's contents never leave in a query).
    const internetEnabled = !soulOptsOutOfInternet(soulOwn);
    // And a "Turns: N" line caps this project's firings under the fleet-wide
    // FLY_MAX_TURNS ceiling — tighten only, never loosen. One number for the
    // engine's cap, the prompt's TURN BUDGET, and the turn-cap death feedback
    // below, so the agent is told the ceiling it actually dies at.
    const maxTurns = firingMaxTurns(soulOwn, FLY_MAX_TURNS);
    // And a "Budget: $N" line caps this project's firings under the fleet-wide
    // per-firing budget the operator launched with — tighten only, never
    // loosen, never under the floor the fly bar itself keeps. One number for
    // the engine's spend cap, the routed-budget lockstep and TOTAL-SPEND
    // mode's stop decision below.
    const firingBudgetUsd = Math.max(FLY_BUDGET_FLOOR_USD, firingMaxBudgetUsd(soulOwn, budgetUsd));
    // And a "Model: <name>" line pins this project's firings to one model in
    // place of the scoreboard's routing. It sits UNDER the operator's
    // flight-wide env pins (AUTOPILOT_MODEL and the per-tier variables — the
    // launch-time levers always win) and ABOVE routing: one name for the
    // flight default below (free picks, which routing never touches) and
    // for every routed firing, exactly as AUTOPILOT_MODEL behaves, scoped to
    // this project.
    const soulModel = soulModelPin(soulOwn);

    // Bash containment slice 3 (docs/epics/0004-bash-containment-worktree.md):
    // the model, gate, and firing-scoped git operations below run inside a
    // linked worktree — physically separate from `target` — instead of
    // target's own live checkout, so a `cd ..`-class Bash escape lands in
    // disposable scratch space. Falls back to flying `target` directly
    // (today's pre-worktree behavior) if worktree setup fails for any
    // reason — this mechanism must never itself be a single point of flight
    // failure. Onboarding/backup/index above stay pointed at `target`; they
    // run before the worktree exists.
    const worktreePlan = deriveWorktreePlan(target, projectId, instanceId);
    let flightRoot = target;
    // THREAT-MODEL T16's git checks (flight/lane-settings.ts) run in the flight
    // root as it stands at each call: the lane, once the worktree is set up.
    const settingsGit: GitRunner = (args) =>
      execFileSync('git', [...ENGINE_GIT_PINS, ...args], {
        cwd: flightRoot,
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    // ONLY A VERIFIED HEAD IS PUBLISHED (flight/lane-head.ts): the one bit
    // every sync-back below consults — has a gate judged the tree at this
    // lane's HEAD green? Moved by each firing's record, persisted on every
    // real transition (keyed by the head's sha) so the next launch can tell
    // a still-parked head from one the operator has since moved.
    let laneHead: LaneHeadVerification = FRESH_LANE;
    const laneAt = (sha: string): LaneAt => ({ projectId, branch: worktreePlan.branch, sha });
    const recordLaneHead = (head: LaneHeadVerification, sha: string): void => {
      try {
        writeLaneHead(store, laneAt(sha), head, now());
      } catch {
        // Never take the flight down. The row of the firing stays open then,
        // so the next launch sets the head aside instead of trusting it.
      }
    };
    // Before a firing: until the row after it, a head that moved is one nobody
    // judged (a Stop or a crash between the commit and its gate). Without that
    // row a stopped firing could be published, so none starts.
    const recordFiringStart = async (firing: number): Promise<boolean> => {
      if (flightRoot === target) return true;
      try {
        const sha = await new GitVcs(worktreePlan.path).head();
        writeFiringStart(store, laneAt(sha), laneHead, firing, now());
        return true;
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        out(`  ⛔ firing ${firing} does not start: its start could not be recorded (${why})`);
        return false;
      }
    };
    // The linked worktree's OWN root — always what `git worktree list
    // --porcelain` (in target) reports back, regardless of `target` being a
    // repo root or a subfolder within one. Kept distinct from `flightRoot`
    // (below) for the FLEET INTENT CLAIMS calls, which discover a sibling's
    // claim by matching worktree-list entries — those must keep comparing
    // this exact root, never the nested `flightRoot` a subfolder target now
    // resolves to, or a subfolder-flown instance's own claim would fail to
    // match its own worktree entry and misread as a sibling's.
    let worktreeRoot = target;
    let targetBranch = '';
    // Before anything reads or moves a flight folder: a run on the old code that
    // was killed left that code in it, and it must not be taken for work.
    const isProofRestored = async (folder: string): Promise<boolean> => {
      try {
        const done = await restoreAfterProof(folder);
        if (done !== null) out(`  ✓ ${done}`);
        return true;
      } catch (error) {
        out(`⛔ ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
        return false;
      }
    };
    try {
      mkdirSync(dirname(worktreePlan.path), { recursive: true });
      targetBranch = await new GitVcs(target).currentBranch();
      const worktree = await ensureWorktree(target, worktreePlan.path, worktreePlan.branch);
      worktreeRoot = worktree.ok ? worktreePlan.path : target;
      // HARNESS GAP (board web-mtm0shsf-hmv8ud, docs/CASE-STUDIES/calculator.md):
      // when `target` is a SUBFOLDER of a larger repo (no `.git` of its own —
      // e.g. samples/calculator inside this monorepo), `ensureWorktree` above
      // necessarily checks out the WHOLE parent repo (git has no smaller unit
      // to check out), but every downstream consumer of `flightRoot` — the
      // gate's cwd, the CLI's own repo, the containment guard's confined root —
      // used to point at that worktree's own root, not the nested subfolder
      // actually registered. The gate then ran the parent repo's suite instead
      // of the flown project's own `npm test`, reverting a correct
      // implementation twice on launch night. Joining `target`'s repo-relative
      // prefix back on lands `flightRoot` on the identical nested folder inside
      // the worktree that `target` names outside it; a no-op join (prefix '')
      // for the ordinary case where `target` already IS its own repo root.
      const repoPrefix = worktree.ok ? await repoPrefixOf(target) : '';
      flightRoot = worktree.ok ? join(worktreePlan.path, repoPrefix) : target;
      out(
        worktree.ok
          ? `Flight isolation: Bash confined to a linked worktree at ${flightRoot} (${worktree.details}).`
          : `Flight isolation: worktree setup failed (${worktree.details}) — flying ${target} directly.`,
      );
      if (worktree.ok) {
        // FLIGHT-VS-FLIGHT SYNC-BACK GUARD (board `ap-mtq191kz-1` slice (c),
        // docs/epics/0002-shell-decomposition.md: "(c) the same guard around
        // the sync-back calls at fly.ts:351,362"): syncWorktreeBranch/
        // fastForwardWorktree below run `git status`/`git merge` directly
        // against `target`'s own working directory and index — the exact
        // write surface the FLIGHT-VS-FLIGHT PRIMARY FALLBACK GUARD below
        // protects for a DIFFERENT flight's fallback path, but until now
        // nothing protected THIS flight's own sync-back calls from colliding
        // with a sibling that is concurrently running Bash/git directly
        // against `target` (mid-fallback itself, or a legacy flight that flew
        // before that guard existed) — the same shared-primary-checkout
        // hazard that silently discarded another firing's uncommitted edits
        // via a concurrent `git reset --hard`
        // (docs/debriefs/2026-09-07-hard-reset-destroys-uncommitted-work-live.md).
        // Skipped best-effort, same never-a-single-point-of-flight-failure
        // stance as the calls themselves — a skipped sync-back just means the
        // operator sees the lane's commits one flight later, not lost work.
        // Which halves may run is one decision (flight/lane-freshness.ts):
        // the catch-up writes the shared primary checkout and yields to a
        // live sibling; the forward-ff writes only this lane and never does.
        const sync = planLaunchSync(isAnyFlightLockLive(dirname(dbPath), target, process.pid));
        if (sync.skipped) out(`  ⚠ ${sync.skipped}`);
        // What the previous flight left on this lane branch is trusted only
        // if a gate judged it; a parked head stays parked while it is the
        // same commit the marker named (flight/lane-head.ts).
        const laneVcs = new GitVcs(worktreePlan.path);
        if (!(await isProofRestored(worktreePlan.path))) return;
        laneHead = readLaneHeadAtLaunch(store, laneAt(await laneVcs.head()));
        if (!laneHead.verified) {
          // A head parked by a PREVIOUS flight is a dead end for the lane: the
          // seven-lane rung showed the next firing does not finish it (five
          // lanes bailed at a dollar each). Keep it under a rescue ref, fly
          // fresh from the tip; the inbox task filed at that flight's end names
          // the branch and the ref, so the unit is one checkout away.
          const aside = await parkAsideWorktreeHead(
            worktreePlan.path,
            worktreePlan.branch,
            targetBranch,
          );
          if (aside.ok) {
            out(
              `  🪺 parked head moved aside: ${aside.details} — this lane flies fresh; the unfinished unit is kept under ${aside.rescueRef} (${laneHead.reason})`,
            );
            laneHead = FRESH_LANE;
            recordLaneHead(laneHead, await laneVcs.head());
          } else {
            out(`  ⚠ parked head stays parked: ${aside.details}`);
          }
        }
        // THREAT-MODEL T16: the lane's own commits, those the shared branch
        // does not have, must not change watched Claude Code files. A flight
        // stopped between such a commit and its after-firing check left the
        // head unmarked, and the catch-up below would publish it; a head a
        // previous flight parked was moved aside above and is not looked at.
        const laneSettingsCommits = laneCommitsSettingsChanges(settingsGit, targetBranch);
        if (laneSettingsCommits.length > 0) {
          out(
            `⛔ ${describeLaneSettingsCommits(laneSettingsCommits, worktreePlan.branch, targetBranch)}`,
          );
          process.exitCode = 1;
          return;
        }
        if (sync.catchUp) {
          // Catch up target on any work a PRIOR flight left unsynced in this
          // same worktree branch (e.g. a mid-flight crash before its own
          // sync-back ran) before this flight's containment baseline is
          // snapshotted below — best-effort, never fails the flight.
          if (laneHead.verified) {
            const catchUp = await syncWorktreeBranch(target, targetBranch, worktreePlan.branch);
            if (!catchUp.ok) out(`  ⚠ worktree catch-up sync skipped: ${catchUp.details}`);
          } else {
            out(
              `  ⏸ catch-up sync withheld: ${laneHead.reason} — parked on ${worktreePlan.branch} until a green firing verifies the head`,
            );
          }
        }
        if (sync.forward) {
          // FORWARD-FF (the other half of lane freshness, 2026-09-03): the
          // catch-up above drains lane→target, but nothing ever moved a REUSED
          // lane forward — parked on an older base it rebuilds on dead code
          // and manufactures avoidable conflicts at sync-back. With the drain
          // done the lane is ordinarily a plain ancestor of target again, so a
          // clean fast-forward brings it to the tip; dirty or diverged lanes
          // refuse gracefully (fastForwardWorktree never merges or resets) and
          // the flight proceeds from wherever the lane stands — best-effort,
          // same stance as the catch-up. Runs under a live sibling lock too
          // (2026-09-12): in a staggered fleet round every lane after the
          // first launched while the first held the lock, and launched stale.
          const forward = await fastForwardWorktree(worktreePlan.path, targetBranch);
          out(
            forward.ok
              ? `  ⏩ lane worktree brought to '${targetBranch}' tip (${forward.details})`
              : `  ⏩ lane worktree left as-is: ${forward.details}`,
          );
        }
        // The head may have moved to the target's tip. This closes the row of a
        // firing the last flight never ended, or a flight that ends before its
        // first firing would make the next one take that tip for untested work.
        recordLaneHead(laneHead, await laneVcs.head());
      }
    } catch (err) {
      // mkdirSync et al. can throw (permissions, disk full, …) where
      // ensureWorktree/syncWorktreeBranch themselves never do (both resolve
      // ok:false rather than rejecting) — this mechanism must never be a
      // single point of flight failure, so any thrown error here falls all
      // the way back to flying `target` directly, exactly like an ok:false result.
      flightRoot = target;
      worktreeRoot = target;
      out(
        `Flight isolation: worktree setup threw (${err instanceof Error ? err.message : String(err)}) — flying ${target} directly.`,
      );
    }

    // FLIGHT-VS-FLIGHT PRIMARY FALLBACK GUARD (board `ap-mtm4qzty-1` slice
    // (a)+(b), docs/epics/0002-shell-decomposition.md): worktree isolation is
    // NOT active for this flight (setup failed above or threw) — Bash is
    // about to run directly in the shared, non-worktree `target` checkout. If
    // a SIBLING flight (any instanceId) already holds a live engine lock for
    // this same project, flying here too means two processes running
    // git/Bash in the one shared tree with no isolation between them at
    // all — the exact hazard that silently discarded another firing's
    // uncommitted edits via a concurrent `git reset --hard`
    // (docs/debriefs/2026-09-07-hard-reset-destroys-uncommitted-work-live.md).
    // `lock` (this flight's own engine lock, acquired above) already exists
    // on disk under this same `dbDir` by this point, so it must be excluded
    // or this check would always self-match and refuse every flight that
    // ever hits the worktree-fallback path, including a lone one.
    // A sibling that launches AFTER this check never runs it, so the flight
    // first claims the checkout (the engine's primary-flight marker, board
    // ap-mtnceruy-2): every sibling sync-back and self-study ritual then
    // refuses to write into this tree until the flight ends. Claimed BEFORE
    // the sibling check, so no launch can slip between the two.
    if (flightRoot === target) primaryFlight = await claimPrimaryFlight(target);
    if (flightRoot === target && isAnyFlightLockLive(dirname(dbPath), target, process.pid)) {
      out(
        `⛔ another AUTOPILOT flight already holds the lock for this project and worktree ` +
          `isolation is unavailable here — refusing to fly the shared primary checkout ` +
          `directly (would race a live sibling's git operations with no isolation). ` +
          `Retry once the other flight finishes.`,
      );
      process.exitCode = 1;
      return;
    }
    if (flightRoot === target && !(await isProofRestored(target))) return;

    // Self-heal BEFORE this flight's own board read: a prior flight that
    // crashed or exited before reaching its own end-of-flight reconciliation
    // (below) can leave a gate-verified shipped task stuck "queued" — close it
    // now so this flight's firings never waste a pick on already-done work.
    for (const task of reconcileShippedTasks(store, projectId, now())) {
      out(`  ✓ board task done (straggler from a prior flight): ${task.id} — ${task.title}`);
    }
    // Same self-heal for the stranded-work inbox task (flight/strand-tasks.ts):
    // once the head it names is on the flight branch nothing is parked any
    // more, and an open one would outrank every real task on the board.
    if (targetBranch !== '') {
      const landedOnFlightBranch = (head: string): boolean => {
        try {
          execFileSync(
            'git',
            [...ENGINE_GIT_PINS, 'merge-base', '--is-ancestor', head, targetBranch],
            {
              cwd: target,
              stdio: 'ignore',
              windowsHide: true,
            },
          );
          return true;
        } catch {
          return false;
        }
      };
      for (const task of closeLandedStrandTasks(store, projectId, landedOnFlightBranch, now())) {
        out(`  ✓ stranded-work task done (its head has landed): ${task.id} — ${task.title}`);
      }
    }

    // FLEET STALE-CLAIM REAPER: a crashed instance (SIGKILL, power loss) skips
    // the flight-end finally that runs releaseInstanceClaims, stranding its
    // claim with no live instanceKey left to hand it back through. Two BRAND
    // tasks sat in_progress, assigned to long-dead instances, for three days
    // (observed 2026-08-20) before this existed. Runs here (flight start,
    // same self-heal spot as reconcileShippedTasks above) rather than at this
    // flight's own end, since a crash is exactly the ending that never reaches
    // its own finally — the NEXT flight to start is what closes the gap.
    for (const task of releaseStaleClaims(store, projectId, DEFAULT_STALE_CLAIM_MS, now())) {
      out(`  ↩ stale claim released (dead instance): ${task.id} — ${task.title}`);
    }

    // OWNED WORK ingest (EPIC 0033 slice 1, docs/epics/0033-owned-work.md §3):
    // ask GitHub "what is assigned to me?" BEFORE this flight's own board
    // read, so a `/claim` made on GitHub since the last flight is a focused,
    // contract-marked board task by the time the first firing's prompt is
    // built — the measured gap the epic opens with (#6 claimed, board
    // silent). Self-target guarded inside (a flight over another folder never
    // ingests THIS repo's assignments onto that project's board), idempotent,
    // best-effort; only a takeoff that actually changed the board says so.
    const ownedSweep = await runOwnedWorkSweep(store, projectId, now, undefined, target);
    if (ownedSweep && ownedSweep.created + ownedSweep.focused + ownedSweep.released > 0) {
      out(
        `  ✓ owned work reconciled from GitHub: ${ownedSweep.created} picked up, ` +
          `${ownedSweep.focused} refocused, ${ownedSweep.released} released`,
      );
    }

    // Impacted-tests-first scheduling (web-msnt26tn-jvyihy "PARALLEL GATE +
    // test-impact"): most firings run the project's `testImpacted` command
    // (a fast, diff-scoped test run) instead of its full `test` command,
    // with a full run scheduled every FULL_TEST_EVERY_N_FIRINGS firings to
    // catch what the changed-file graph misses. `firingStats` is re-read
    // (not cached) by `buildGateSpec` below — recomputed per FIRING, not
    // once for the whole flight, so a `firings N` multi-firing flight still
    // crosses the every-Nth-firing boundary partway through instead of
    // freezing whichever schedule slot happened to be true when the flight
    // started (web-mtb8i2ol-obncos: the frozen version never re-fires the
    // backstop inside a flight once its first decision picked the fast path).
    // AN UNVERIFIED HEAD IS JUDGED WHOLE (2026-09-26). The per-firing gate
    // tests only what the latest commit touched, so a green firing built on
    // a commit no gate had judged 'verified' the lane head — and sync-back
    // published both. A firing that died at the turn cap left a docs-editor
    // commit its crashed gate never judged; the next firing's green carried
    // it to the flight branch, and the landing's full suite refused it.
    // While the lane head is unverified, the firing's gate runs the full
    // test suite, so its green really covers every commit it would publish.
    const buildGateSpec = (): GateSpec => {
      const scheduled = perFiringGateSpec(
        flightGate,
        firingStats(store.db, projectId).firings,
        inFleet,
      );
      return !laneHead.verified && flightGate.test
        ? { ...scheduled, test: flightGate.test }
        : scheduled;
    };
    const commands = perFiringGateCommands(buildGateSpec());
    out(
      `Gate: ${commands.map((c) => c.label).join(' · ') || '(none: nothing will check the work)'}`,
    );

    // CONVERGENCE GATE telemetry (board web-mtbeu5d3-n09acx "CONVERGENCE FULL
    // GATE") — best-effort, same contract as every other events-table insert
    // in this file: never let a telemetry hiccup take the flight down.
    const recordConvergenceRed = (
      check: string,
      mergeDetails: string,
      ms: number,
      outputTail?: string,
    ): void => {
      try {
        store.db
          .prepare(
            'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(
            projectId,
            null,
            'convergence-red',
            JSON.stringify({
              branch: targetBranch,
              check,
              merge: mergeDetails,
              ms,
              ...(outputTail === undefined ? {} : { outputTail }),
            }),
            now(),
          );
      } catch {
        // Telemetry is best-effort — never let it take the flight down.
      }
      // A real red is the fleet's next task — flight/convergence-red-task.ts.
      try {
        const filed = fileConvergenceRedTask(
          store,
          { projectId, targetBranch, check, mergeDetails, outputTail, now: now() },
          (message) => out(`  ⚠ ${message}`),
        );
        if (filed === 'filed') out(`  📋 filed for the fleet: ${check} must pass before landing`);
      } catch {
        // Filing rides on top of the alarm — never fail the flight over it.
      }
    };
    // GATE HONESTY (board web-mtq6zxl0-178q9e): the rolling-median history a
    // green convergence run is judged against — see convergence-gate.ts's
    // ConvergenceGateDeps doc. Persisted/read as its own event type so the
    // population survives across firings and flights, same durability model
    // as every other events-table row in this file.
    const recordConvergenceGreen = (signature: string, ms: number): void => {
      try {
        store.db
          .prepare(
            'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(
            projectId,
            null,
            'convergence-green',
            JSON.stringify({ branch: targetBranch, signature, ms }),
            now(),
          );
      } catch {
        // Telemetry is best-effort — never let it take the flight down.
      }
      // A check that passes again closes its repair task — see
      // flight/convergence-red-task.ts. The signature is the passed labels.
      try {
        const closed = closeResolvedConvergenceRedTasks(store, {
          projectId,
          targetBranch,
          passedChecks: signature.split('+'),
          now: now(),
        });
        if (closed > 0)
          out(`  ✓ closed ${closed} convergence-red task(s) whose check passes again`);
      } catch {
        // Closing rides on top of the telemetry — never fail the flight over it.
      }
    };
    const pastConvergenceGreenDurationsMs = (signature: string): number[] => {
      try {
        const rows = store.db
          .prepare(
            `SELECT payload FROM events
               WHERE project_id = ? AND type = 'convergence-green'
                 AND json_extract(payload, '$.signature') = ?
               ORDER BY created_at DESC LIMIT 30`,
          )
          .all(projectId, signature) as { payload: string | null }[];
        const durations: number[] = [];
        for (const row of rows) {
          if (!row.payload) continue;
          try {
            const parsed = JSON.parse(row.payload) as { ms?: unknown };
            if (typeof parsed.ms === 'number' && Number.isFinite(parsed.ms)) {
              durations.push(parsed.ms);
            }
          } catch {
            // Skip a malformed row rather than fail the whole read.
          }
        }
        return durations;
      } catch {
        return [];
      }
    };
    const recordConvergenceUnverifiable = (
      signature: string,
      ms: number,
      floorMs: number,
    ): void => {
      try {
        store.db
          .prepare(
            'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(
            projectId,
            null,
            'convergence-unverifiable',
            JSON.stringify({ branch: targetBranch, signature, ms, floorMs }),
            now(),
          );
      } catch {
        // Telemetry is best-effort — never let it take the flight down.
      }
    };
    // Per-firing sync-back: typecheck only — see convergence-gate.ts's doc
    // comment for why this stays lightweight (cadence) while the flight-end
    // sync-back below runs the FULL detected gate.
    const typecheckConvergedGate: GatePort = {
      run: () => {
        const typecheck = flightGate.typecheck;
        if (!typecheck?.bin) return Promise.resolve({ ok: true, checks: [] });
        return new GateRunner({
          // In THIS lane's worktree, never the live checkout — see
          // forwardLaneToMergedHead below.
          cwd: flightRoot,
          commands: [{ bin: typecheck.bin, args: [...typecheck.args], label: typecheck.label }],
          timeoutMs: FLIGHT_GATE_STEP_TIMEOUT_MS,
          ...(gateSemaphore ? { semaphore: gateSemaphore } : {}),
        }).run();
      },
    };
    // Flight-end sync-back: the FULL detected gate (typecheck + lint +
    // format + test + build) — see convergence-gate.ts's doc comment. Uses
    // `fullGateSpec`, NOT `buildGateSpec()`: the latter runs `test` through
    // the per-firing impacted-tests schedule, which would silently regress
    // this "FULL" gate back to a diff-scoped test run most flights.
    const fullConvergedGateAt = (cwd: string): GatePort => ({
      run: () =>
        new GateRunner({
          cwd,
          // PARITY GATE (board web-mtqtec7m-dhxd9h): this is a landing/
          // convergence call site, so it opts into the CI-only extras
          // (`ciExtras`) too — the one point where cadence pressure doesn't
          // apply (see the FULL gate comment above).
          commands: gateCommands(fullGateSpec(flightGate), { includeCiExtras: true }),
          timeoutMs: FLIGHT_GATE_STEP_TIMEOUT_MS,
          ...(fullGateSemaphore ? { semaphore: fullGateSemaphore } : {}),
        }).run(),
    });
    // The merge-escalation agent validates its resolution where the merge is
    // in progress — the live checkout — so that gate stays rooted in `target`.
    const fullConvergedGate = fullConvergedGateAt(target);
    // The verification of a merged head after a sync-back runs in THIS
    // lane's private worktree — see forwardLaneToMergedHead just below.
    const fullConvergedGateInLane = fullConvergedGateAt(flightRoot);
    // THE MERGED HEAD IS GATED IN THIS LANE'S WORKTREE (four-lane rung,
    // 2026-09-19). Both convergence gates used to run in the live checkout —
    // the one tree every lane's sync-back rewrites. Two flight-end gates
    // went red on `pnpm run test` while a sibling lane's merge and full gate
    // rewrote that checkout under them; the same head passed the whole
    // suite alone. So the lane worktree is fast-forwarded to the merged
    // head first (a clean lane right after its own commit or sync-back is
    // always a strict ancestor of it) and the gate runs there, where nothing
    // else writes. A lane that cannot be fast-forwarded says so and persists
    // the gap as a convergence alarm — never gating the wrong tree, never a
    // shared one. The forward is also the lane's freshness for its next
    // firing: it starts from the merged head instead of merging again.
    const forwardLaneToMergedHead = async (mergeDetails: string): Promise<boolean> => {
      const forward = await fastForwardWorktree(worktreePlan.path, targetBranch);
      if (forward.ok) return true;
      out(
        `  ⚠ convergence UNGATED: this lane's worktree could not be fast-forwarded to the merged head (${forward.details}) — '${targetBranch}' was not verified after this sync-back`,
      );
      recordConvergenceRed(
        'lane fast-forward (merged head not gated)',
        mergeDetails,
        0,
        forward.details,
      );
      return false;
    };
    const gateMergedHead = (mergeDetails: string, gate: GatePort): Promise<void> =>
      gateConvergedBranch(targetBranch, mergeDetails, {
        gate,
        out,
        recordRed: recordConvergenceRed,
        pastGreenDurationsMs: pastConvergenceGreenDurationsMs,
        recordGreen: recordConvergenceGreen,
        recordUnverifiable: recordConvergenceUnverifiable,
      });
    if (isContribution) {
      out('Contribution flight: limited to its own issue, and lands once it cannot go on.');
    } else if (fleetTaskScope !== null) {
      out(
        `Fleet scope: ${fleetTaskScope.size} partitioned task(s) assigned to this instance ` +
          `(partition-then-pull — falls back to the open board once exhausted).`,
      );
    }

    // Cautious config: small budget + turn cap. Default to sonnet→opus (fable's
    // free tier is easily exhausted); the resilience chain falls back on quota.
    const config: EngineConfig = {
      ...DEFAULT_ENGINE_CONFIG,
      ...firingToolGrant({ subagentsEnabled, internetEnabled }),
      primaryModel: process.env['AUTOPILOT_MODEL'] ?? soulModel ?? 'sonnet',
      fallbackModel: 'opus',
      resilience: {
        ...DEFAULT_ENGINE_CONFIG.resilience,
        primaryModel: 'sonnet',
        fallbackModel: 'opus',
      },
      maxBudgetUsd: firingBudgetUsd,
      maxTurns,
      subscriptionPriceUsd: subscriptionPriceUsdFromEnv(process.env),
      usagePoolDirs: usagePoolDirsFromEnv(process.env),
      instanceId: instanceId ?? null,
      // A contribution's consented cap covers one session and its extension.
      ...(isContribution ? { noQuotaRefire: true } : {}),
    };

    // Record each tool the agent uses (live activity timeline) into the events log,
    // tagged with the firing currently in flight.
    let currentFiring = 0;
    // PARALLEL UNLOCK C (board task-CLAIMING): the board task this instance
    // claimed for the CURRENT firing (buildPrompt below), or null when the
    // board was empty. Read back in onFiringComplete to release it if the
    // firing shipped something else, or nothing at all.
    let claimedTaskId: string | null = null;
    // Run-3 death-loop guard state: per-task consecutive no-ship count this
    // flight; 2 strikes benches the task for the flight's remainder.
    const noShipStreak = new Map<string, number>();
    const benchedTasks = new Set<string>();
    // FLEET-AWARE FOCUS (sticky lease): when THIS instance claims the
    // FOCUSED task, the claim is held across firings until it ships or is
    // benched — the between-firings unclaimed window otherwise lets every
    // sibling converge onto the focused task in relay while their own
    // boards starve (run-3's amplifier). Siblings keep seeing it claimed
    // and work the normal board.
    let claimedTaskFocus = false;
    // Escalation circuit breaker (the 5-agent run's quota lesson): when the
    // subscription's premium-model window runs dry mid-flight, escalated
    // firings die truncated one after another while sonnet firings keep
    // shipping. Two consecutive escalated-model no-ships trip the breaker —
    // routing stays default for this flight's remainder.
    let escalatedFailStreak = 0;
    let escalationTripped = false;
    let lastFiringEscalated = false;
    let lastRequestedModel = '';
    const recordStreamEvent = (type: string, payload: unknown): void => {
      store.db
        .prepare(
          'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run(
          projectId,
          firingIdOf(projectId, currentFiring, instanceId),
          type,
          JSON.stringify(payload),
          now(),
        );
    };
    const recordActivity = (activity: Activity): void => {
      recordStreamEvent('activity', activity);
      out(`    · ${activity.tool} ${activity.target}`);
    };
    // THREAT-MODEL T6: WebSearch has no URL for the guard to judge, so every
    // query is kept whole in its own row — the activity row above is cut for
    // display and cannot serve as the audit record.
    const recordWebSearch = (search: WebSearchAudit): void => {
      recordStreamEvent('web-search', search);
    };
    // Kept per firing, so that a skill can later be judged by what passed with it.
    const recordSkillsOffered = (names: readonly string[]): void => {
      recordStreamEvent('skills-offered', {
        skills: names.map((name) => skillRecord(flightRoot, name)),
      });
    };
    const recordSkillUsed = (name: string): void => {
      recordStreamEvent('skill-used', skillRecord(flightRoot, name));
    };

    // Containment audit: snapshot every repo that must NOT change (the dashboard's
    // own cwd, and now — bash containment slice 3 — `target` itself, since Bash
    // no longer runs there). If any moves between firings, the flight escaped its
    // target — stop immediately and shout (docs/FLIGHT-CONTAINMENT.md). `target`'s
    // HEAD is expected to move via each firing's own controlled sync-back
    // (onFiringComplete, below) — that path re-snapshots `guarded` right after a
    // successful sync so the NEXT check's baseline is the post-sync HEAD, not a
    // stale one; only a movement the flight's own sync-back didn't produce reads
    // as a breach. `guardCandidates` is deduped: when this repo self-hosts its
    // own flight, `process.cwd()` and `target` are the SAME path.
    const headReader = new GitHeadReader();
    const guardCandidates = [...new Set([process.cwd(), target])];
    let guarded = snapshotGuardedHeads(headReader, guardedPathsFor(flightRoot, guardCandidates));
    let breaches: readonly ContainmentBreach[] = [];
    // CONTAINMENT vs OPERATOR (web-msu3x5ub-vqxjhu): worktree isolation active
    // (flightRoot is a linked worktree, not target itself) means Bash is
    // physically walled off from every guarded path — classifyBreaches downgrades
    // a movement there to operator activity instead of a hard breach. Isolation
    // NOT active (the worktree-setup-failed fallback) keeps the full hard stop.
    const isolationActive = flightRoot !== target;
    const checkContainment = (): boolean => {
      const found = detectContainmentBreaches(headReader, guarded);
      if (found.length === 0) return false;
      const { hard, operator } = classifyBreaches(found, isolationActive);
      if (operator.length > 0) {
        for (const b of operator) {
          out(
            `  ⚠ guarded HEAD moved outside this flight's worktree (operator activity, not a breach): ${describeBreach(b)}`,
          );
        }
        guarded = snapshotGuardedHeads(headReader, guardedPathsFor(flightRoot, guardCandidates));
      }
      if (hard.length > 0) {
        breaches = hard;
        for (const b of hard) out(`  ⛔ ${describeBreach(b)}`);
      }
      return hard.length > 0;
    };

    // PLANTED SETTINGS (THREAT-MODEL T16): a Claude Code session started in
    // flightRoot runs what its .claude/ folder and .mcp.json name (env,
    // apiKeyHelper, hooks, a skill's shell lines, MCP servers) outside the
    // guard, and a firing's own Bash can write there. A reused lane must hold
    // nothing there that git cannot account for (a plant from an earlier
    // flight would become this one's baseline); then every watched file and
    // the head are recorded here, at takeoff. Once a file differs on disk or
    // in a commit, no further session starts in flightRoot (withSettingsWatch
    // on the firing's model, the commit reviewer's and the board triage's),
    // the head is never published (onFiringComplete, and again before the
    // final sync-back) and the flight stops (shouldStop). The verdict is
    // latched: a file put back later cannot undo what a session may already
    // have run.
    const settingsBaseHead = await new GitVcs(flightRoot).head();
    if (flightRoot !== target) {
      const unaccounted = laneTakeoffRefusals(settingsGit, settingsBaseHead);
      if (unaccounted.length > 0) {
        out(`⛔ ${describeUnaccountedSettings(unaccounted, flightRoot)}`);
        process.exitCode = 1;
        return;
      }
    }
    const settingsReader = new FsSettingsReader(flightRoot);
    const settingsBaseline = snapshotSettings(settingsReader);
    const unvouched = unvouchedPaths(settingsBaseline);
    if (unvouched.length > 0) {
      out(`⛔ ${describeUnvouchedSettings(unvouched, flightRoot)}`);
      process.exitCode = 1;
      return;
    }
    // PLANTED GIT STATE (THREAT-MODEL T17): git runs what the config it reads
    // and its hooks folders name (git-state-watch.ts), in the operator's own
    // commands too, and a lane shares both with the operator's checkout.
    // Fingerprinted here with the settings, and read again at every check of
    // the latch below, which closes on either.
    let gitCommonDir = '';
    try {
      gitCommonDir = settingsGit([
        'rev-parse',
        '--path-format=absolute',
        '--git-common-dir',
      ]).trim();
    } catch {
      // Left empty: the flight then refuses to start, below.
    }
    const hookReader = new FsSettingsReader('');
    const snapshotGitState = (): readonly FileFingerprint[] => {
      let listing: string;
      try {
        listing = settingsGit(['config', '--list', '--show-scope', '-z']);
      } catch {
        return [{ path: 'git config', fingerprint: 'unreadable:git-config' }];
      }
      return [
        ...snapshotGitConfig(listing),
        ...hookReader.snapshot(hookFolders(listing, flightRoot, gitCommonDir), []),
      ];
    };
    const gitStateBaseline = snapshotGitState();
    const unreadableGitState =
      gitCommonDir === '' ? ['the git folder'] : unvouchedPaths(gitStateBaseline);
    if (unreadableGitState.length > 0) {
      out(`⛔ ${describeUnreadableGitState(unreadableGitState, flightRoot)}`);
      process.exitCode = 1;
      return;
    }
    let settingsChanged: readonly string[] = [];
    let gitStateChanged: readonly string[] = [];
    const claudeSettingsChanged = (): readonly string[] => {
      if (settingsChanged.length === 0 && gitStateChanged.length === 0) {
        settingsChanged = allPaths(
          changedPaths(settingsBaseline, snapshotSettings(settingsReader)),
          committedSettingsChanges(settingsGit, settingsBaseHead),
        );
        gitStateChanged = changedPaths(gitStateBaseline, snapshotGitState());
        if (settingsChanged.length > 0) out(`  ⛔ ${describeSettingsChange(settingsChanged)}`);
        if (gitStateChanged.length > 0) out(`  ⛔ ${describeGitStateChange(gitStateChanged)}`);
      }
      return allPaths(settingsChanged, gitStateChanged);
    };

    // TOTAL-SPEND mode: tallied from each firing's gate-verified cost as the
    // flight goes (onFiringComplete, below) — the same number the dashboard's
    // firingStats() sums, just scoped to this flight instead of project lifetime.
    let spentSoFar = 0;
    // Kept apart: a total of one firing would otherwise be used up before it.
    let guardProofUsd = 0;
    // A contribution is ONE firing, also when the quota killed it: the loop
    // would wait such a firing out and fly it again on a fresh budget.
    let hasContributionFlown = false;
    // What this lane could claim right now, and what a live sibling's declared
    // intent holds back from it.
    const readTakeable = () => {
      const open = recentTasks(store.db, projectId).filter(
        (t) => t.status === 'queued' || t.status === 'in_progress',
      );
      const siblingIntents = readSiblingIntentClaims(target, worktreeRoot).filter((c) =>
        isFlightOwnerAlive(dirname(dbPath), target, flightBranchLane(c.branch)),
      );
      const claimable = claimableCandidates(open, instanceKey, benchedTasks);
      const unheld = withoutSiblingHeldTasks(claimable, instanceKey, siblingIntents);
      return { claimable, unheld, siblingIntents };
    };
    // Graceful PAUSE (web-msnt50au-vcrgrp): the dashboard's Pause control sets
    // pause_requested on THIS project's row from a separate process (the server),
    // so it's re-read from the store — not cached — at every checkpoint. Checked
    // at the exact same before/after-a-firing points as containment/budget below,
    // so a pause NEVER interrupts a firing in flight, only the gap between them.
    // `paused` (declared above, alongside `store`) records that THIS was the
    // reason the loop stopped, so the finally block can land the project on
    // 'paused' instead of 'registered'.
    const pauseRequested = (): boolean => {
      const row = store.db
        .prepare('SELECT pause_requested FROM projects WHERE id = ?')
        .get(projectId) as { pause_requested: number } | undefined;
      return row?.pause_requested === 1;
    };
    const shouldStop = (): boolean => {
      if (checkContainment()) return true;
      if (claudeSettingsChanged().length > 0) return true;
      if (totalBudgetExhausted(spentSoFar, totalBudgetUsd, firingBudgetUsd)) {
        out(
          `  ⏹ total budget reached: $${spentSoFar.toFixed(2)} spent of $${totalBudgetUsd} — remaining can't fund another $${firingBudgetUsd} firing.`,
        );
        return true;
      }
      if (pauseRequested()) {
        out('  ⏸ pause requested — holding after this firing (Resume to continue).');
        paused = true;
        return true;
      }
      if (hasContributionFlown) {
        out('  ⏹ a contribution is one firing — landing.');
        return true;
      }
      if (isContribution && isStrictScopeSpent(readTakeable().unheld, fleetTaskScope)) {
        out('  ⏹ this contribution’s issue is not free to work on — landing.');
        return true;
      }
      return false;
    };

    // Escape PREVENTION (layer 2, docs/FLIGHT-CONTAINMENT.md): spawn the CLI with
    // a generated --settings whose PreToolUse hook denies any Bash command that
    // references a path outside the target. CLI-arg scoped — the user's own
    // settings files are never touched.
    const guardSettingsPath = join(
      dirname(dbPath),
      guardSettingsFileName(lockProjectId, instanceId),
    );
    const guardScriptPath = guardHookScriptPath();
    // The person's own prohibitions fly along (flight/own-rules.ts). When their
    // settings cannot be read, nobody knows what they forbid: refuse.
    let operator: OperatorLayer;
    try {
      operator = operatorLayer(join(dirname(dbPath), OWN_RULES_FILE));
    } catch (error) {
      out(`⛔ ${error instanceof Error ? error.message : String(error)}`);
      out('   Repair that file, then press Fire again.');
      process.exitCode = 1;
      return;
    }
    const flightSettings = buildFlightSettings(flightRoot, guardScriptPath, operator);
    writeFileSync(guardSettingsPath, `${JSON.stringify(flightSettings, null, 2)}\n`);
    // GUARD SETTINGS VERIFICATION (STPA finding, flight/guard-verify.ts): a
    // silent write/parse failure here — a truncated write, a stale file left
    // by a prior process, an unbuilt guard-hook.js — means the CLI's own
    // PreToolUse plumbing treats the broken hook as "no decision" and the
    // flight flies completely unguarded with zero signal. Read the file back
    // and confirm it, and the script it invokes, are really there before
    // ever spawning the model — fail CLOSED (refuse to fly) rather than
    // silently unguarded.
    const readSettings = (p: string): string => readFileSync(p, 'utf8');
    const refuseUnguarded = (reason: string | undefined): void => {
      out(`⛔ CONTAINMENT GUARD VERIFICATION FAILED — refusing to fly unguarded: ${reason}`);
      out('   See docs/FLIGHT-CONTAINMENT.md.');
      // Gate-decision observability (board web-mtq70agu-pjs8mg): this refusal
      // previously only reached the console — nothing persisted it, so an
      // operator away from the terminal at the moment a flight refused to
      // start had zero dashboard signal. Best-effort like every other
      // alarm-shaped event write here (recordConvergenceUnverifiable above):
      // never let telemetry itself take the refusal path down.
      try {
        store.db
          .prepare(
            'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(
            projectId,
            null,
            'guard-verify-failed',
            JSON.stringify({ reason: reason ?? 'unknown' }),
            now(),
          );
      } catch {
        // Telemetry is best-effort — never let it mask the real refusal.
      }
      process.exitCode = 1;
    };
    const guardVerification = verifyGuardSettings(
      guardSettingsPath,
      flightSettings,
      guardScriptPath,
      readSettings,
      existsSync,
    );
    if (!guardVerification.ok) {
      refuseUnguarded(guardVerification.reason);
      return;
    }
    out(`Containment guard: PreToolUse path guard active (confined to ${flightRoot}).`);
    // PROVIDER PARITY (epic 0036): AUTOPILOT_ENGINE picks the CLI this lane's
    // firings fly on (flight/firing-engine.ts). A setting it cannot honour
    // refuses the flight rather than flying Claude unasked.
    const engineChoice = firingEngineFromEnv(process.env);
    if (!engineChoice.ok) {
      out(`⛔ ${engineChoice.reason}`);
      process.exitCode = 1;
      return;
    }
    const engineRoute = engineChoice.route;
    ownRulesLog(operator, engineRoute.engine, projectLeavesRulesOut(flightRoot)).forEach((line) =>
      out(line),
    );
    // A gemini lane's guard is a BeforeTool hook in a settings file of its own,
    // handed to the child as GEMINI_CLI_SYSTEM_SETTINGS_PATH, so it is written
    // and read back here the way the Claude file above is: fail CLOSED. The
    // same file carries the turn cap `--max-turns` gives a Claude firing, so
    // the TURN BUDGET the prompt states is the one the Gemini CLI stops at.
    const geminiGuardSettingsPath =
      engineRoute.engine === 'gemini'
        ? join(dirname(dbPath), geminiGuardSettingsFileName(lockProjectId, instanceId))
        : null;
    if (geminiGuardSettingsPath !== null) {
      const geminiSettings = buildGeminiFlightSettings(flightRoot, guardScriptPath, maxTurns);
      writeFileSync(geminiGuardSettingsPath, `${JSON.stringify(geminiSettings, null, 2)}\n`);
      const geminiVerification = verifyGuardSettings(
        geminiGuardSettingsPath,
        geminiSettings,
        guardScriptPath,
        readSettings,
        existsSync,
      );
      if (!geminiVerification.ok) {
        refuseUnguarded(geminiVerification.reason);
        return;
      }
    }
    const firingConfig = firingConfigForEngine(config, engineRoute);
    const engineLine = firingEngineLine(engineRoute);
    if (engineLine !== null) out(engineLine);
    const budgetLine = firingEngineBudgetLine(engineRoute, {
      perFiringUsd: firingBudgetUsd,
      totalUsd: totalBudgetUsd,
    });
    if (budgetLine !== null) out(budgetLine);
    const promptTurnCap = firingEngineTurnCap(engineRoute, maxTurns);

    const sink = new SqliteFiringStore(store, projectId, now, instanceId);
    // Adaptive cadence (v2.4 usage_advisor port, docs/BACKLOG-999.md): paces
    // on REAL gate-verified spend from the same `metrics` rows the dashboard
    // graphs read — comfortably under both soft caps keeps the base cadence;
    // spend trending toward either cap slows the loop down before hibernation
    // (a harder, separate signal on true quota exhaustion) would ever trigger.
    const pacer = new SqlitePacer(store, projectId, config);
    // Mechanical gate remediation: every gate-revert observed in real flights was
    // format-only — correct work destroyed by prettier drift. When the gate fails,
    // run the write-mode formatter, commit additively, re-run the gate; roll the
    // autofix commit back if the gate is still red (see engine/remediating-gate).
    // Scoped to `flightRoot` (the worktree, bash containment slice 3) — a
    // firing's commits land there first and reach `target` via sync-back.
    const vcs = new GitVcs(flightRoot);

    // REPO-MAP digest (web-msnt26vh-uk5dap): a tiny orientation summary — top
    // dirs, hot files, the gate, recent focus areas — computed ONCE per flight
    // (not per firing, to avoid repeated git log/tree-walk cost) and spliced
    // into every firing's prompt so ORIENT reads less. Reuses onboarding's
    // already-built index (no second tree walk) plus the gate this flight
    // already detected; degrades to an empty digest (omitted from the prompt)
    // when the index hasn't been built yet rather than failing the flight.
    const storedIndex = onboardDeps.indexStore.load(projectId);
    const recentCommitsForMap = await vcs.recentCommits(REPO_MAP_COMMIT_WINDOW);
    const repoMapDigest = buildRepoMapDigest({
      topDirs: storedIndex ? summarize(storedIndex.entries).topDirs : [],
      hotFiles: storedIndex
        ? rankHotFiles(storedIndex.entries, REPO_MAP_HOT_FILES_LIMIT).map((f) => f.path)
        : [],
      gateLabels: commands.map((c) => c.label),
      recentFocus: tallyRecentFocusDirs(recentCommitsForMap),
    });

    // A gate that crashed from load runs once more before the head is left
    // unverified — see adapters/retry-loaded-gate.ts (2026-09-25).
    const plainGate = (specNow: () => GateSpec): GatePort =>
      new RetryLoadedGate({
        inner: new DynamicGate({
          cwd: flightRoot,
          commands: () => perFiringGateCommands(specNow()),
          timeoutMs: FLIGHT_GATE_STEP_TIMEOUT_MS,
          ...(gateSemaphore ? { semaphore: gateSemaphore } : {}),
        }),
        onRetry: () =>
          out(
            `  ↻ the gate crashed from load, not from the work — running it once more in ${LOADED_GATE_RETRY_PAUSE_MS / 1000}s`,
          ),
        // The retry waits for the burst that killed the first run to pass; a
        // stop request ends the wait, not the verdict (2026-10-02).
        pause: () => sleepUnlessStopped(LOADED_GATE_RETRY_PAUSE_MS, shouldStop),
      });
    const innerGate = plainGate(buildGateSpec);
    const formatFix = deriveFormatFixCommand(flightGate.format);
    const gate = formatFix
      ? new RemediatingGate({
          inner: innerGate,
          vcs,
          runFixer: async () => {
            out(`  gate red → mechanical remediation: ${formatFix.label ?? formatFix.bin}`);
            return (await new GateRunner({ cwd: flightRoot, commands: [formatFix] }).run()).ok;
          },
          // Single-writer law for AUTOFORMAT (DOCTRINE-COORDINATION.md): serializes
          // the fixer→commit→re-verify span across every sibling instance flying
          // this repo, using the same cross-process mutex the self-study ritual
          // uses. A green gate never touches this lock at all.
          withLock: (fn) => withRitualLock(resolveLockPath(dbPath, AUTOFORMAT_LOCK_FILE_NAME), fn),
        })
      : innerGate;
    if (formatFix)
      out(
        `Remediation: ${formatFix.label ?? formatFix.bin} (auto-fix on format-only gate failures)`,
      );
    // Failure-feedback loop (iterative refinement): remember the last failure —
    // a gate revert OR a turn-cap death (below, onFiringComplete) — so the NEXT
    // firing's prompt shows the agent exactly what to not repeat.
    let lastFailureFeedback: string | undefined;
    const feedbackGate: GatePort = {
      run: async () => {
        const r = await gate.run();
        lastFailureFeedback = gateFailureFeedback(r);
        return r;
      },
    };
    // Proposal-harvest state carried across firings (onFiringComplete, below) —
    // seeded once so a title offered twice in one flight is only created once.
    // Also seeded with the target's own detected backlog file's bullet text:
    // the prompt ASKS the model to dedupe every proposal against it too, but
    // that's advisory — this makes a VERBATIM repeat of a backlog line
    // impossible to harvest even when the model doesn't comply (C2).
    const existingTitles = new Set(
      (
        store.db.prepare('SELECT title FROM tasks WHERE project_id = ?').all(projectId) as {
          title: string;
        }[]
      ).map((r) => r.title.trim().toLowerCase()),
    );
    for (const title of readBacklogTitles(target, result.backlogPath)) {
      existingTitles.add(title.toLowerCase());
    }
    let proposedCount = 0;
    // SAFETY-II NEAR-MISS RITUAL (board web-mt1qat5h-nxzgjs): weak-signal
    // counters accumulated across THIS flight's firings, folded into one
    // post-flight debrief after the loop ends — see flight/near-miss.ts.
    let flightGuardDenials = 0;
    let flightCheckpointErrors = 0;
    let flightRescues = 0;
    let flightIntentCollisions = 0;
    let flightSyncBackRefusals = 0;
    // Env-driven OTLP export (BACKLOG-999 ap-msksw1me-0): off unless an
    // OTEL_EXPORTER_OTLP_* endpoint is set (see apps/dashboard/src/flight/otlp.ts).
    // Best-effort — a collector outage must never take down the flight itself.
    const otlpConfig = otlpConfigFromEnv(process.env);
    if (otlpConfig) out(`OTLP export: ${otlpConfig.endpoint}`);
    const cliTimeoutMs = cliTimeoutMsFromEnv(process.env);
    const cliIdleTimeoutMs = cliIdleTimeoutMsFromEnv(process.env);
    out(
      `Per-firing caps: wall clock ${Math.round((cliTimeoutMs ?? DEFAULT_CLI_TIMEOUT_MS) / 60_000)} min, idle ${Math.round((cliIdleTimeoutMs ?? DEFAULT_CLI_IDLE_TIMEOUT_MS) / 60_000)} min without output (AUTOPILOT_CLI_TIMEOUT_MS / AUTOPILOT_CLI_IDLE_TIMEOUT_MS).`,
    );
    // Firings this flight has completed so far — counted in onFiringComplete
    // (below), where the interval social pass asks whether another firing is
    // still to come (the loop keeps its own iteration count private).
    let firingsCompletedThisFlight = 0;
    // SOCIAL DEBRIEF (epic 0016 slice 5/6, board web-mtpzzxw4-au1b6x): every
    // woven-in social pass — start, each interval, end — runs through this
    // one helper, so its outcome is kept for the flight's end-of-flight
    // SOCIAL line (flight/social-flight-debrief.ts), printed after the end pass.
    const socialPasses: SocialFlightPassOutcome[] = [];
    const flySocialPass = async (phase: SocialFlightPhase): Promise<void> => {
      socialPasses.push(
        await runSocialFlightPass(phase, process.env['AUTOPILOT_SOCIAL_FLIGHT'], { target }),
      );
    };
    // Commit-time independent review (BACKLOG-999 C5): one tool-less call on a
    // cheap model per gate-passed firing, non-blocking — see commit-review.ts.
    // A contribution goes without it: the call is outside the consented cap,
    // and its pull request is reviewed upstream.
    const reviewModel = isContribution ? null : resolveCommitReviewModel(process.env);
    const reviewEffort = resolveCommitReviewEffort(process.env);
    out(
      reviewModel === null
        ? `Commit review: off (${isContribution ? 'a contribution is reviewed upstream' : 'AUTOPILOT_REVIEW_MODEL=off'})`
        : `Commit review: ${reviewModel} at ${reviewEffort} effort, non-blocking (AUTOPILOT_REVIEW_MODEL, AUTOPILOT_REVIEW_EFFORT)`,
    );
    const reviewer =
      reviewModel === null
        ? undefined
        : new ModelCommitReviewer({
            // Tool-less, but a session all the same: it would load a
            // settings file the firing just wrote (THREAT-MODEL T16).
            model: withSettingsWatch(
              new ClaudeCliModel({
                repo: flightRoot,
                config: {
                  ...DEFAULT_ENGINE_CONFIG,
                  primaryModel: reviewModel,
                  effort: reviewEffort,
                  maxTurns: 2,
                  maxBudgetUsd: COMMIT_REVIEW_CAP_USD,
                  allowedTools: TOOL_LESS_ALLOWED_TOOLS,
                  disallowedTools: TOOL_LESS_DISALLOWED_TOOLS,
                },
                settingsPath: guardSettingsPath,
                auth,
                pidRegistry,
              }),
              claudeSettingsChanged,
            ),
            modelName: reviewModel,
            diffText: (from, to) => vcs.diffText(from, to),
          });
    // A codex lane (flight/firing-engine.ts) runs the guard command the Claude
    // settings above run, as Codex's PreToolUse hook on every shell call and
    // patch, with the same activity feed, web-search audit, pid registry and caps.
    // A gemini lane runs it as the BeforeTool hook of the settings file written
    // above. Gemini registers hooks only in a trusted folder and headless mode
    // exits in an untrusted one, so the worktree is trusted for each session,
    // as `claude -p` runs without a trust prompt.
    const cliCaps = {
      ...(cliTimeoutMs !== undefined ? { timeoutMs: cliTimeoutMs } : {}),
      ...(cliIdleTimeoutMs !== undefined ? { idleTimeoutMs: cliIdleTimeoutMs } : {}),
    };
    // Written and read back above, or the flight already refused. A gemini
    // lane without one is a bug that stops the flight, never one that flies
    // Claude in its place or Gemini unguarded.
    const verifiedGeminiGuard = (): string => {
      if (geminiGuardSettingsPath === null) {
        throw new Error('a gemini lane reached its model without a verified guard settings file');
      }
      return geminiGuardSettingsPath;
    };
    const nonClaudeModel = (onActivity: (activity: Activity) => void): ModelPort | null =>
      engineRoute.engine === 'codex'
        ? new CodexCliModel({
            repo: flightRoot,
            guardHookCommand: guardHookCommand(flightRoot, guardScriptPath),
            onActivity,
            onWebSearch: recordWebSearch,
            pidRegistry,
            ...cliCaps,
          })
        : engineRoute.engine === 'gemini'
          ? new GeminiCliModel({
              repo: flightRoot,
              guardSettingsPath: verifiedGeminiGuard(),
              trustWorkspace: true,
              onActivity,
              onWebSearch: recordWebSearch,
              pidRegistry,
              ...cliCaps,
            })
          : null;
    const usageLimitPath = join(dirname(dbPath), USAGE_LIMIT_FILE);
    // One model for the proof and for the firings, so what is proven is what flies.
    const flightModel = (onActivity: (activity: Activity) => void): ModelPort =>
      nonClaudeModel(onActivity) ??
      new StreamingClaudeCliModel({
        repo: flightRoot,
        config,
        auth,
        onActivity,
        onWebSearch: recordWebSearch,
        onSkillsOffered: recordSkillsOffered,
        onSkillUsed: recordSkillUsed,
        onRateLimit: (reading) => recordUsageLimit(usageLimitPath, reading, Date.now()),
        settingsPath: guardSettingsPath,
        // ORPHAN SWEEP crash-path follow-up (ap-mt2ukjg5-2): persists this
        // invocation's child pid so a future startup's sweepStale can
        // still reap it if THIS flight process dies first.
        pidRegistry,
        // THIRD CAP (wall clock), launcher-tunable — see budget.ts's
        // cliTimeoutMsFromEnv; omitted key keeps the driver's own default.
        ...(cliTimeoutMs !== undefined ? { timeoutMs: cliTimeoutMs } : {}),
        ...(cliIdleTimeoutMs !== undefined ? { idleTimeoutMs: cliIdleTimeoutMs } : {}),
      });

    // GUARD PROOF (flight/guard-proof.ts): the file checks above show the
    // guard is written and present, never that this CLI obeys it. Two harmless
    // forbidden calls through the flight's own model settle that before any
    // firing: not denied, or not provable, means no flight.
    const guardProofModelName =
      engineRoute.engine === 'claude'
        ? guardProofModel(auth.mode, config.primaryModel)
        : firingConfig.primaryModel;
    const guardProof = await withGuardProbeFile((probePath) =>
      proveGuard(
        probePath,
        async (prompt) => {
          const activities: Activity[] = [];
          const model = withSettingsWatch(
            flightModel((activity) => activities.push(activity)),
            claudeSettingsChanged,
          );
          const response = await model.invoke(
            guardProofModelName,
            prompt,
            undefined,
            GUARD_PROOF_CAPS,
          );
          guardProofUsd += response.envelope?.costUsd ?? 0;
          return { response, activities };
        },
        // Codex has no file-reading tool: its shell is the only way out.
        engineRoute.engine === 'codex' ? ['shell'] : undefined,
      ),
    );
    if (guardProof.outOfQuota === true) {
      out(`⛔ No usage left for a flight: ${guardProof.reason}. Fire again after that.`);
      process.exitCode = 1;
      return;
    }
    if (!guardProof.ok) {
      refuseUnguarded(guardProof.reason);
      return;
    }
    out('Containment guard: proven, this CLI denied the forbidden test calls.');
    // The proof was a call, so the reading is fresh now. One line for the
    // operator; nothing below reads it. A lane knows only that it has siblings.
    const paceLine =
      engineRoute.engine === 'claude'
        ? paceLogLine(readUsageLimit(usageLimitPath, Date.now()), Date.now(), {
            lanes: inFleet ? 2 : 1,
            model: tierOverride('default', process.env) ?? soulModel,
          })
        : null;
    if (paceLine !== null) out(paceLine);
    // A repair for somebody else's repository has to show a test that fails
    // without it. The plain gate: one that repairs would commit the old code.
    const asksForRedTest = wantsRedProof(process.env, isContribution, flightRoot);
    if (asksForRedTest)
      out(
        'Test first: the new tests of each commit also run on the old code, and must fail there (AUTOPILOT_TEST_FIRST=off).',
      );
    const redProof = asksForRedTest
      ? new OldCodeProof({
          repo: flightRoot,
          tests: plainGate(() => testsOnly(buildGateSpec())),
          hasTestCommand: () => testsOnly(buildGateSpec()).test !== undefined,
          gate: innerGate,
        })
      : undefined;
    const loop: LoopDeps = {
      firing: {
        // Every attempt of a firing (the quota fallback and the finish-line
        // extension too) starts a new session, so each one asks first
        // (THREAT-MODEL T16).
        model: withSettingsWatch(flightModel(recordActivity), claudeSettingsChanged),
        vcs,
        gate: feedbackGate,
        store: sink,
        clock: new SystemClock(),
        ...(reviewer ? { reviewer } : {}),
        ...(redProof ? { redProof } : {}),
      },
      // A folder that still holds old code is no place for another firing.
      stopRequested: () => Promise.resolve(shouldStop() || redProof?.holdsOldCode === true),
      loadState: () => Promise.resolve(INITIAL_RESILIENCE_STATE),
      saveState: () => Promise.resolve(),
      nextFiring: () => Promise.resolve(sink.reserveNextFiring()),
      // Cost semantics v3: real fs scan, once for the whole flight (loop.ts
      // calls this exactly once before its firing loop starts). Directories
      // are entirely operator-supplied (AUTOPILOT_USAGE_POOL_DIRS) — an
      // empty/unset list makes this a no-op returning null, never a guess.
      scanUsagePool: () =>
        Promise.resolve(scanUsagePoolListPriceUsd(config.usagePoolDirs, Date.now()).totalUsd),
      buildPrompt: async (firing, retro) => {
        firingBeganAt = Date.now();
        currentFiring = firing;
        if (!(await recordFiringStart(firing))) return null;
        // The assign→fly loop: hand the OPEN board to every firing, re-read fresh
        // so a task added from the dashboard mid-flight is seen by the next firing.
        //
        // PARALLEL UNLOCK C (board task-CLAIMING): with N-way same-folder spawn
        // now live (flight/registry.ts), more than one flight INSTANCE can hit
        // this SAME line concurrently against the SAME project. Without a
        // claim, both would read the same topmost 'queued' task and both
        // firings would work it — wasted spend, duplicate/conflicting commits.
        // Claim the topmost task still available to THIS instance before
        // rendering the board, so a sibling instance's very next read excludes
        // it; released in onFiringComplete if this firing didn't actually ship
        // it (freeing it back to the fleet instead of stranding it).
        // FLEET SCOPE PARTITIONER (spec-scoped decomposition, EVALUATION-
        // 2026-08-20-sota lever 5): when the launcher partitioned the board,
        // this instance picks ONLY from its disjoint scope while any scope
        // task is still open — the cohesion grouping that stops two siblings
        // converging on the same area. Scope exhausted → ordinary pull
        // (partition-then-pull; a fast instance never idles). No scope env →
        // scopedCandidates IS every takeable task, the old behavior.
        // Run-3 death-loop guard: a task that burned 2 consecutive no-ship
        // firings THIS flight goes to the bench — stop re-claiming and
        // re-dying on it; the next flight (or a sibling) can try fresh.
        // Only a task claimTask would accept: an OPERATOR or blocked-verdict
        // row at the top used to be tried, refused, and leave the firing with
        // no claim at all (2026-09-24). Narrowed BEFORE the scope decision
        // (2026-10-01): a slice whose last row was a sibling's claim, a bench
        // or a blocked verdict read as "still open" and idled its lane.
        // A row a LIVE sibling's declared intent names is held too (board
        // web-muv09dbr-nb42u7): a lease guards only a claimed row, and a
        // sibling that deviated to an unclaimed one left it free to claim —
        // epic 0019 S4 was built twice that way. A parked lane's checkpoint
        // intent claims nothing, as its digest line already says.
        const { claimable, unheld, siblingIntents } = readTakeable();
        for (const t of claimable.filter((c) => !unheld.includes(c))) {
          const holder = siblingIntentNaming(t, siblingIntents);
          out(`  ⚑ left ${t.id}: sibling ${holder?.branch ?? '?'}'s intent names it`);
        }
        const scopedCandidates = scopeFilterCandidates(unheld, fleetTaskScope);
        // FLEET-AWARE FOCUS (web-mswpsozf-oxf17b): focused-first ordering so
        // the first free instance CLAIMS the operator's focus target instead
        // of claiming the topmost task while locked onto another.
        const topAvailable = orderClaimCandidatesFocusFirst(scopedCandidates)[0];
        claimedTaskId =
          topAvailable && claimTask(store, topAvailable.id, instanceKey, now())
            ? topAvailable.id
            : null;
        claimedTaskFocus = claimedTaskId !== null && topAvailable?.focus === 1;
        // Which task this firing holds, in the lane's own log (2026-09-25: two
        // lanes built one task at once and the logs could not say who claimed it).
        out(
          claimedTaskId !== null && topAvailable
            ? `  ⚑ claimed ${claimedTaskId}: ${topAvailable.title.slice(0, 120)}`
            : '  ⚑ claimed nothing: no open task this lane may take',
        );
        // With no claim the prompt would send the agent to the repo's own
        // backlog, on the contribution's budget.
        if (isContribution && claimedTaskId === null) {
          recordLaneHead(laneHead, await vcs.head()); // no firing after all
          return null;
        }
        // SLICE-RELAY DUP fix 1 (RESEARCH-LIBRARY): a board claim is a CODE
        // event, not an agent-initiated one, so the prompt's "declare before
        // starting" doctrine never actually fires for it — the incident that
        // named this fix had three siblings relay-race the SAME open task
        // across separate firings with zero intent signal the whole time.
        // Auto-declare here, right at claim time, whenever the claimed
        // task's own title already names its target file.
        if (claimedTaskId !== null && topAvailable) {
          const primaryPath = likelyPrimaryPathFromTitle(topAvailable.title);
          if (primaryPath !== null)
            writeDeclaredIntent(worktreeRoot, primaryPath, topAvailable.title);
        }
        // Re-read (rather than reuse the snapshot above) so a task a SIBLING instance
        // just claimed out from under this snapshot — or the one THIS instance
        // just claimed above — is reflected accurately, not the pre-claim state.
        // The same scope filter applies to the RENDERED board: while this
        // instance's partition is alive, its prompt shows in-scope work only,
        // so a mid-firing deviation can't wander into a sibling's area either.
        // SLICE-RELAY (board web-mt14o4nh-bfpr9c): the prior-shipped-commit
        // ledger for every multi-slice task, read once per firing rather than
        // per board row — one query, grouped by item, same shape prompt.ts's
        // taskLine expects.
        const shippedSlices = shippedSlicesByTask(store.db, projectId);
        // A row a live sibling's intent holds stays off the board as well, so
        // this firing cannot deviate into it either.
        const board = withoutSiblingHeldTasks(
          scopeFilterCandidates(
            recentTasks(store.db, projectId).filter(
              (t) => t.status === 'queued' || t.status === 'in_progress',
            ),
            fleetTaskScope,
          ).filter((t) => t.assignee === null || t.assignee === instanceKey),
          instanceKey,
          siblingIntents,
        )
          // A blocked verdict waits on a person; on the board a firing would
          // only re-confirm it (seven of ten firings did, 2026-09-24).
          .filter((t) => !isBlockedVerdictTitle(t.title))
          .map((t) => ({
            id: t.id,
            // THE CLAIM CONTRACT (claim-contract.ts): a claimed issue's row
            // says so, so the agent ships a slice instead of declaring it done.
            title: isHumanClosedTask(t) ? `${t.title} ${CLAIMED_TASK_PROMPT_NOTE}` : t.title,
            severity: t.severity,
            dimension: t.dimension,
            // FLEET-AWARE FOCUS: the WIP-1 lock binds to the claimer — a
            // sibling of the claiming instance sees an ordinary board row,
            // not FOCUS MODE for work it doesn't own (the run-3 starvation).
            focus: isFocusBoundHere(t, claimedTaskId),
            shippedSlices: shippedSlices.get(t.id) ?? [],
            // An inbox directive's text lives only in its body once triaged.
            note: inboxTaskNote(t),
          }));
        // Fresh read feeds BOTH this firing's digest and auto-triage (backlog
        // I) — a dropped note is shown once here, turned into a queued task
        // the NEXT firing's board read will see, and archived so it is never
        // triaged twice.
        // The operator's own notes stay out of a prompt working a public issue.
        const inboxEntries = isContribution ? [] : readInboxEntries(target);
        triageInboxEntries(store, projectId, target, inboxEntries);
        // MODEL ROUTING v1 (web-msvz7n8o-nynbbs): classify the task THIS
        // firing actually claimed (not just any board task) into a tier —
        // mechanical/default/architecture-escalated — and resolve it to a
        // model, applied by the loop (packages/engine/src/loop.ts) for just
        // this firing instead of the flight-wide sonnet default. A single-
        // task-scoped metrics query, cheap against the local sqlite store.
        // Off on a non-Claude lane: every tier resolves to a Claude model.
        let routedModel: string | undefined;
        let routedEffort: string | undefined;
        if (topAvailable && engineRoute.engine === 'claude') {
          const taskMetricsRows = store.db
            .prepare(
              'SELECT item, cost_usd AS costUsd, completion FROM metrics WHERE project_id = ? AND item = ? ORDER BY created_at',
            )
            .all(projectId, topAvailable.id) as {
            item: string | null;
            costUsd: number;
            completion: string | null;
          }[];
          const sliceStreak =
            taskEconomicsFromRows(taskMetricsRows).get(topAvailable.id)?.sliceStreak ?? 0;
          const tier = classifyTaskModelTier({ title: topAvailable.title, sliceStreak });
          // THE MODEL SCOREBOARD (2026-09-25): the tier's model comes from the
          // fleet's own benchmark — flight/model-scoreboard.ts. The fixed
          // split stays as the fallback if the scoreboard cannot be read.
          let routingReason = '';
          if (escalationTripped) {
            routedModel = undefined;
          } else {
            try {
              const choice = routeTaskModel(
                store,
                projectId,
                tier,
                topAvailable.id,
                process.env,
                now(),
                instanceId ?? 'base',
                soulModel,
              );
              routedModel = choice.model;
              routingReason = ` (${choice.phase}: ${choice.reason})`;
            } catch {
              // The scoreboard could not be read: the same precedence by hand
              // — the operator's env pins, the project's SOUL pin, the fixed
              // split.
              routedModel =
                tierOverride(tier, process.env) ??
                soulModel ??
                resolvePrimaryModelForTier(tier, process.env, topAvailable.id);
            }
          }
          if (routedModel !== undefined) {
            // EFFORT PER TIER: half the default tier's Opus tasks fly at medium.
            routedEffort = effortForRoute(tier, routedModel, topAvailable.id);
            const effortNote = routedEffort !== undefined ? ` at ${routedEffort} effort` : '';
            out(
              `  🧭 model routing: ${tier} → ${routedModel}${effortNote}${routingReason} — ${topAvailable.title.slice(0, 100)}`,
            );
          }
        }
        lastFiringEscalated =
          routedModel !== undefined && budgetMultiplierForModel(routedModel) > 1;
        // The lane's own model: a codex lane requesting `sonnet` here would
        // read its own Codex model as a substitution and rest sonnet fleet-wide.
        lastRequestedModel = routedModel ?? firingConfig.primaryModel;
        const fleet = await buildFleetDigest(
          store,
          projectId,
          instanceKey,
          target,
          dirname(dbPath),
        );
        return {
          text: buildFiringPrompt({
            soul,
            firing,
            retro,
            repoPath: flightRoot,
            board,
            backlogPath: result.backlogPath,
            repoMap: repoMapDigest,
            inbox: buildInboxDigest(inboxEntries),
            fleet,
            // deliver-or-pack: the agent must SEE its ceiling — the one its CLI
            // enforces, so a codex lane is never promised a turn cap.
            maxTurns: promptTurnCap,
            // …and the OTHER ceiling it actually dies on under a fleet.
            wallClockMin: Math.round((cliTimeoutMs ?? DEFAULT_CLI_TIMEOUT_MS) / 60_000),
            // ATTRIBUTION channel 1 (docs/ATTRIBUTION.md): every commit trailer
            // names the actually-running product version, gated by the same
            // AUTOPILOT_ATTRIBUTION=off lever every other channel already checks,
            // plus this project's own "Attribution: off" SOUL line.
            productVersion: PRODUCT_VERSION,
            attributionEnabled: commitAttributionEnabled(soulOwn),
            subagentsEnabled,
            internetEnabled,
            // The Harness trailer names the CLI that actually runs the firing,
            // so a codex or gemini lane's commits never claim claude-cli.
            ...(engineRoute.engine !== 'claude' ? { harness: `${engineRoute.engine}-cli` } : {}),
            ...(lastFailureFeedback !== undefined ? { lastFailure: lastFailureFeedback } : {}),
          }),
          version: FIRING_PROMPT_VERSION,
          ...(routedModel !== undefined ? { primaryModel: routedModel } : {}),
          ...(routedEffort !== undefined ? { effort: routedEffort } : {}),
          // Routed-budget lockstep (run-3): an escalated model on a
          // sonnet-sized budget dies mid-firing — scale this firing's cap
          // with the routed model's price.
          ...(routedModel !== undefined
            ? { maxBudgetUsd: firingBudgetForModel(firingBudgetUsd, routedModel, isContribution) }
            : {}),
          // And never above what is left of a total. Codex and Gemini report no
          // price, so there is nothing to hold them to (see budgetLine).
          ...(totalBudgetUsd !== undefined && engineRoute.engine === 'claude'
            ? {
                firingCeilingUsd: firingCeiling(
                  spentSoFar + guardProofUsd,
                  totalBudgetUsd,
                  reviewer === undefined ? 0 : COMMIT_REVIEW_CAP_USD,
                ),
              }
            : {}),
        };
      },
      sleep: () => Promise.resolve(),
      // A dry account quota is really waited out (2026-09-30): with only the
      // no-op sleep above, every "hibernating N min" line since genesis was a
      // retry at once, and a quota-dry lane spent its firings in minutes.
      // Pacing between firings stays off.
      hibernate: (minutes) => sleepUnlessStopped(minutes * 60_000, shouldStop),
      nextPaceMin: () => pacer.nextPaceMin(),
      log: (message) => out(`  ${message}`),
      onFiringComplete: async (outcome) => {
        hasContributionFlown = isContribution;
        if (shelfSource !== undefined) {
          const said = shelveFiring({
            store,
            stateDir: dirname(dbPath),
            projectId,
            root: flightRoot,
            source: shelfSource,
            record: outcome.record,
            since: firingBeganAt,
          });
          if (said !== undefined) out(`  ♪ ${said}`);
        }
        spentSoFar += outcome.chargedUsd ?? outcome.record.costUsd ?? 0;
        spentSoFar += outcome.record.review?.costUsd ?? 0;
        // SAFETY-II NEAR-MISS RITUAL: this firing's own weak signals, folded
        // into the flight-level accumulators declared above.
        flightGuardDenials += outcome.record.guardDenials ?? 0;
        // GUARD-DENIAL telemetry (board web-msr0ug27-hj1w27): persist each
        // structured denial as its own events row (same events-are-the-
        // audit-trail contract as 'intent-collision' below) so the anomalies
        // panel and the activity log have real rows to read instead of the
        // count vanishing with the flight console.
        for (const detail of outcome.record.guardDenialDetails ?? []) {
          try {
            store.db
              .prepare(
                'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
              )
              .run(
                projectId,
                outcome.record.firing,
                'guard-denial',
                JSON.stringify({ kind: detail.kind, target: detail.target }),
                now(),
              );
          } catch {
            /* guard-denial telemetry is best-effort — never fail the flight over it */
          }
        }
        if (outcome.record.checkpointError) flightCheckpointErrors++;
        if (
          outcome.record.gateResult === 'passed' &&
          wasAutoformatRescued(outcome.record.gateChecks)
        ) {
          flightRescues++;
        }
        // Bash containment slice 3: fast-forward (or additively merge) this
        // firing's worktree-branch commits onto target's own live checkout —
        // the operator's checkout sees the shipped work without ever being
        // the directory Bash actually executed in. Re-snapshot the
        // containment guard's baseline right after so the NEXT check treats
        // this SANCTIONED head movement as the new normal, not a breach.
        // Best-effort: a sync hiccup leaves the work safely parked on the
        // worktree branch for the next attempt, never lost, never fatal.
        if (flightRoot !== target) {
          const next = laneHeadAfterSettingsCheck(
            laneHeadAfterFiring(laneHead, outcome.record),
            claudeSettingsChanged(),
            `after firing ${outcome.record.firing}`,
          );
          laneHead = next;
          // Always, not only on a change: it closes the row the firing opened.
          recordLaneHead(laneHead, await vcs.head());
          if (!laneHead.verified) {
            out(
              `  ⏸ sync-back withheld: ${laneHead.reason} — parked on ${worktreePlan.branch} until a green firing verifies the head`,
            );
          }
        }
        if (flightRoot !== target && laneHead.verified) {
          const sync = await syncWorktreeBranch(target, targetBranch, worktreePlan.branch);
          if (sync.ok) {
            // Forward the lane first (a sanctioned head move the guard baseline
            // below must absorb), then gate the merged head there.
            const gated = await forwardLaneToMergedHead(sync.details);
            guarded = snapshotGuardedHeads(
              headReader,
              guardedPathsFor(flightRoot, guardCandidates),
            );
            if (gated) await gateMergedHead(sync.details, typecheckConvergedGate);
          } else {
            out(`  ⚠ worktree sync-back skipped: ${sync.details}`);
            flightSyncBackRefusals++;
            // CONVERGENCE MADE LOUD (board web-mtb8i2mj-i0n1c7): a refused
            // sync-back used to be nothing but the `⚠` line above — it could
            // recur 10+ firings in a row with nothing durable to show for it
            // (docs/EVALUATION-2026-08-27-silent-gate.md §3.3). Persist it as
            // its own events row, same GUARD-DENIAL-telemetry contract as
            // above, so the anomalies panel surfaces it on the FIRST
            // occurrence instead of waiting on the near-miss ritual's
            // 3-flight recurring streak.
            try {
              store.db
                .prepare(
                  'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
                )
                .run(
                  projectId,
                  outcome.record.firing,
                  'sync-back-refusal',
                  JSON.stringify({ details: sync.details }),
                  now(),
                );
            } catch {
              /* sync-back-refusal telemetry is best-effort — never fail the flight over it */
            }
          }
        }
        const demotion = await markTaskDoneIfShipped(store, projectId, outcome, vcs, claimedTaskId);
        if (demotion !== undefined) lastFailureFeedback = demotion;
        // MID-FLIGHT STRAGGLER RECONCILE (board ap-mt3d6qvs-2): markTaskDoneIfShipped
        // above only closes THIS firing's own claimed task — a task a SIBLING flight
        // shipped and merged partway through this flight would otherwise sit "queued"
        // until this flight's own end-of-flight reconcileShippedTasks sweep. Catch it
        // the very next firing instead.
        reconcileMidFlightStragglers(store, projectId, now());
        // MUTATION-SCOPE ADVISORY (board web-mtq70a97-45uxf0): a resolver with
        // zero importers gets its first real caller — see firing-hooks.ts's
        // own docstring for the full contract (advisory only, never runs
        // Stryker itself).
        await runMutationScopeAdvisory(outcome, vcs);
        // PARALLEL UNLOCK C (board task-CLAIMING): this firing's pre-work claim
        // (buildPrompt above) was a PREDICTION, not a guarantee — the agent may
        // have deviated (PICK DISCIPLINE allows it, with a reason) or shipped
        // nothing at all. Either way, whatever it claimed but did NOT actually
        // ship goes back to the fleet now instead of sitting invisible to a
        // sibling instance until this instance's own next firing.
        if (
          claimedTaskId &&
          outcome.record.item !== claimedTaskId &&
          // sticky FOCUS lease: hold the focused task across firings (until
          // shipped or benched) instead of releasing it into the sibling pool
          !(claimedTaskFocus && !benchedTasks.has(claimedTaskId))
        ) {
          releaseTaskClaim(store, claimedTaskId, instanceKey, now());
        }
        // Run-3 death-loop guard: 2 consecutive no-ship firings on the SAME
        // claimed task bench it for this flight's remainder — stop paying to
        // re-claim and re-die on it (an escalated-model budget death, a
        // recurring gate revert, whatever the cause).
        // SILENT DOWNGRADE detection (RESEARCH-LIBRARY "silent model
        // downgrade"): the CLI serves a different family than routing asked
        // for once the premium window is drained — escalation then costs the
        // escalated budget for a model we did NOT choose. Trip the breaker on
        // the FIRST substitution; waiting for two no-ships misses it entirely
        // because a substituted firing often still ships.
        //
        // QUOTA REST (2026-09-26): the substitution no longer turns routing
        // off for the rest of the flight — that sent this lane's remaining
        // firings to the flight default even where the scoreboard's leader
        // was still served. It rests the drained model instead, for every
        // lane (flight/model-scoreboard.ts's QUOTA_REST_MS), and routing
        // keeps choosing among the models that can still be served.
        if (
          lastRequestedModel !== '' &&
          isModelSubstitution(lastRequestedModel, outcome.record.model ?? '')
        ) {
          recordModelDrained(store, projectId, lastRequestedModel, now());
          out(
            `  ⚡ ${lastRequestedModel} drained — requested it, served ${outcome.record.model}: resting it for every lane for ${QUOTA_REST_MS / 60_000} min, routing among the rest`,
          );
        }
        if (lastFiringEscalated) {
          if (outcome.record.shipped) {
            escalatedFailStreak = 0;
          } else if (outcome.record.gateResult !== 'unchecked') {
            escalatedFailStreak += 1;
            if (escalatedFailStreak >= 2 && !escalationTripped) {
              escalationTripped = true;
              out(
                '  ⚡ escalation breaker TRIPPED (2 consecutive escalated no-ships) — default model for the rest of this flight',
              );
            }
          }
        }
        if (claimedTaskId) {
          if (outcome.record.shipped) {
            noShipStreak.delete(claimedTaskId);
          } else if (outcome.record.gateResult !== 'unchecked') {
            const strikes = (noShipStreak.get(claimedTaskId) ?? 0) + 1;
            noShipStreak.set(claimedTaskId, strikes);
            if (strikes >= 2) {
              benchedTasks.add(claimedTaskId);
              // a benched sticky-focus lease is surrendered — the fleet moves on
              releaseTaskClaim(store, claimedTaskId, instanceKey, now());
              out(`  ⛔ benched for this flight (2 no-ship firings): ${claimedTaskId}`);
            }
          }
        }
        claimedTaskId = null;
        // FLEET INTENT CLAIMS lifecycle: a shipped unit fulfills its declared
        // .autopilot-intent claim — retire it so siblings may enter the area.
        // A checkpoint/turn-cap death keeps the claim standing on purpose:
        // the packed-up unit is still owned by the firing that resumes it.
        if (outcome.record.shipped) {
          // FLEET INTENT CLAIMS enforcement (web-mswo4x1u-kl2qsw): the hard
          // rule forbidding a sibling's claimed primary file was prompt-only
          // and got evaded — verify the SHIPPED commit against siblings'
          // standing claims. Additive-git doctrine keeps the green commit;
          // the violation is surfaced loudly and injected as the NEXT
          // firing's failure feedback so the loop corrects instead of
          // compounding into another overnight duplicate-module pile-up.
          const recent = await vcs.recentCommits(2);
          const shippedCommit = recent.find((c) => c.shortSha === outcome.record.sha) ?? recent[0];
          const collisions = detectIntentCollisions(
            shippedCommit?.files ?? [],
            readSiblingIntentClaims(target, worktreeRoot),
          );
          flightIntentCollisions += collisions.length;
          for (const { file, claim } of collisions) {
            out(
              `  🚨 intent collision: ${file} is claimed by sibling ${claim.branch} ("${claim.intent}")`,
            );
            // Persist the breach so it outlives the flight console — the
            // dashboard's intent-collision chip reads these events, same
            // events-are-the-audit-trail contract as 'family-runaway'.
            try {
              store.db
                .prepare(
                  'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
                )
                .run(
                  projectId,
                  outcome.record.firing,
                  'intent-collision',
                  JSON.stringify({ file, sibling: claim.branch, intent: claim.intent }),
                  now(),
                );
            } catch {
              /* collision telemetry is best-effort — never fail the flight over it */
            }
          }
          if (collisions.length > 0) {
            lastFailureFeedback =
              'INTENT-CLAIM VIOLATION — your last shipped commit touched a file a sibling\n' +
              'had declared as its intent (a hard-rule breach; the fleet digest showed the\n' +
              'claim). Do NOT continue in that area this firing — pick different work:\n' +
              collisions
                .map((c) => `- ${c.file} is claimed by ${c.claim.branch}: "${c.claim.intent}"`)
                .join('\n');
          }
          clearDeclaredIntent(worktreeRoot);
        } else if (!claimSurvivesFiring(outcome.record.gateResult)) {
          // A no-ship ending that is NOT a checkpointed death (noop, reverted
          // unit, gate crash, died on a clean tree) ABANDONED its declared
          // unit — retire the claim so it can't shadow ghost work.
          clearDeclaredIntent(worktreeRoot);
        }
        proposedCount = harvestProposals(store, projectId, outcome, existingTitles, proposedCount);
        // NOOP→VERDICT (EVALUATION-2026-08-20-sota.md §3.2/§4 lever 6): make a
        // no-commit firing's contribution visible instead of letting it die in
        // a log line — a silent noop (no PROPOSALS verdict) is waste, one that
        // named split/close/deprioritize/blocked is a real, countable "no".
        const noopClass = classifyNoop(outcome.record.gateResult, outcome.record.proposals);
        if (noopClass === 'silent') {
          out(
            '  ⚠ silent noop — no verdict on the work considered; telemetry counts this as waste (NOOP→VERDICT)',
          );
        } else if (noopClass === 'verdict-carrying') {
          out(
            '  ✓ verdict-carrying noop — the agent named why nothing shipped; counted as contributed (NOOP→VERDICT)',
          );
        }
        // Follow-through (flight/completion.ts verdictDeferTargetsForFiring):
        // a close/blocked verdict proposal hands its named task(s) to the
        // OPERATOR — defer them so no firing (this flight or a sibling's)
        // pays to re-reach the same verdict while the proposal sits in the
        // approval queue. Runs on EVERY firing's proposals, not gated behind
        // noopClass: a firing that ships unrelated work can still file a
        // verdict about a DIFFERENT task, and that verdict must defer its
        // target the same as a pure noop's would — the previous noop-only
        // gate left exactly those verdicts permanently unenforced, the live
        // starvation this fix closes. Rejecting the proposal and re-queueing
        // the task is the operator's one-click undo.
        for (const deferId of verdictDeferTargetsForFiring(
          claimedTaskId,
          outcome.record.proposals,
        )) {
          const row = store.db.prepare('SELECT status FROM tasks WHERE id = ?').get(deferId) as
            { status: string } | undefined;
          if (!row) continue;
          // The CLAIMED task is `in_progress` at this point by definition —
          // the queued-only guard below silently neutered claimDefer's whole
          // purpose (live 2026-08-23: fleet-3's D-1 verdict deferred the two
          // unclaimed BRAND siblings but left its OWN claimed task queued
          // once the finally-sweep released it, and the next round re-paid
          // for the same verdict). Release our own claim first —
          // releaseTaskClaim's `assignee = instanceKey` guard means a
          // sibling's active claim stays untouchable — then defer as usual.
          if (row.status === 'in_progress') {
            if (!releaseTaskClaim(store, deferId, instanceKey, now())) continue;
          } else if (row.status !== 'queued') {
            continue;
          }
          if (setTaskStatus(store, deferId, 'deferred', Date.now())) {
            benchedTasks.add(deferId);
            out(
              `  ⏸ ${deferId} deferred pending your decision on its verdict proposal (no more re-picks).`,
            );
          }
        }
        if (otlpConfig) {
          const result = await exportOtlpResourceSpans(
            toOtlpResourceSpans(outcome.record),
            otlpConfig,
          );
          if (!result.ok) {
            out(`  ⚠ OTLP export failed: ${result.error ?? `HTTP ${result.status}`}`);
          }
        }
        // A turn-cap death never reaches the gate, so the gate wrapper above
        // can't explain it — inject the death AND the dead firing's recorded
        // exploration trail as the next firing's feedback (nothing is lost:
        // file changes were checkpointed by the engine; the trail below
        // recovers the knowledge; firing 48 flew blind after 47 died at 47's cap).
        if (outcome.record.maxTurnsHit && !outcome.record.shipped) {
          const trail = activityTrail(store, projectId, outcome.record.firing, instanceId);
          lastFailureFeedback =
            `THE PREVIOUS FIRING DIED AT THE TURN CAP (${maxTurns} turns) before committing. ` +
            'Pick a SMALLER unit this firing: commit a verifiable slice EARLY; if it grows, ' +
            'pack a checkpoint commit instead of pushing on.' +
            (trail.length > 0
              ? `\nIts recorded exploration trail (RESUME from here — do not re-read it all):\n${trail}`
              : '');
        }
        // SOCIAL FLIGHT weave-in, interval phase (epic 0016 slice 3/6): the
        // between-firings twin of the start/end passes below — only under
        // AUTOPILOT_SOCIAL_FLIGHT=full (decided in flight/social-flight-
        // trigger.ts), and only while another planned firing is still to
        // fly: after the last one the end pass speaks with the end-of-flight
        // sweeps, so `full` never says the same thing twice back to back at
        // the tail. Read-only, self-target guarded, best-effort — never
        // fatal to the flight, like its twins. A flight stopped early (pause,
        // budget, STOP) may still run one interval pass right before its end
        // pass; both are reads, so the cost is one extra flight-log line.
        firingsCompletedThisFlight += 1;
        if (isBetweenFirings(firingsCompletedThisFlight, firings)) {
          await flySocialPass('interval');
        }
      },
    };

    out('');
    const perFiring =
      firingBudgetUsd === budgetUsd
        ? `$${budgetUsd} PER firing`
        : `$${firingBudgetUsd} PER firing (this project's SOUL caps the fleet's $${budgetUsd})`;
    out(
      totalBudgetUsd !== undefined
        ? `Flying with REAL Claude — auth: ${auth.mode}, ${perFiring}, up to $${totalBudgetUsd} TOTAL.`
        : `Flying with REAL Claude — auth: ${auth.mode}, ${perFiring}, up to ${firings} firing(s).`,
    );
    out('This spends subscription quota and does real autonomous work (gated + revertible).');
    if (soulModel !== null) {
      // A free pick never prints a 🧭 routing line, so the pin is announced
      // once here — and so is the env lever that beats it, when one is set.
      const flightPin = process.env['AUTOPILOT_MODEL'];
      out(
        flightPin
          ? `Model: this project's SOUL pins ${soulModel}, but the flight-wide AUTOPILOT_MODEL=${flightPin} wins.`
          : `Model: this project's SOUL pins its firings to ${soulModel} in place of routing (a per-tier AUTOPILOT_*_MODEL still wins for routed tasks).`,
      );
    }
    const flightStartTs = now(); // scopes this flight's telemetry (post-flight triage stats)

    // The self-sorting brain (founder directive: "the pilot knows what to
    // focus on at every moment, on every run"): factor-fed board triage runs
    // at TAKEOFF — so this very flight starts on the right work — and again
    // post-flight, so the next run inherits a fresh sort. Judgment (leverage,
    // unblocking, diminishing returns) comes from the cheap model over
    // measured per-task evidence; the runaway guard stays in CODE
    // (flight/triage-factors.ts) and demotes regardless of model opinion.
    // Extracted to flight/board-triage.ts (SHELL DECOMP: pure move, no
    // behavior change) — deps captured once, reused at both call sites below.
    const boardTriageDeps = {
      store,
      projectId,
      target,
      config,
      auth,
      settingsPath: guardSettingsPath,
      pidRegistry,
      now,
      settingsChanged: claudeSettingsChanged,
    };

    // Takeoff sort — the flight's FIRST act, never fatal to it. A contribution
    // skips it here and after landing: it has one task, and a consented cap.
    try {
      if (!isContribution) {
        await runBoardTriage(boardTriageDeps, 'takeoff — fresh sort before the first firing');
      }
    } catch {
      out('  ⇅ takeoff triage skipped (model call failed)');
    }

    // SOCIAL FLIGHT weave-in, start phase (epic 0016 slice 3/6, board
    // web-mtpzzx7v-72q2dv): behind AUTOPILOT_SOCIAL_FLIGHT=start|full, self-
    // target guarded, refusing cleanly when gh is not connected — all decided
    // inside flight/social-flight-pass.ts; unset, it never reaches GitHub.
    // Read-only in this slice (no candidate source is wired yet) and
    // best-effort: never fatal to the flight. The interval phase runs from
    // onFiringComplete (above, between firings); the end phase runs with the
    // other end-of-flight sweeps below.
    await flySocialPass('start');

    // LANE DEMOTION (epic 0036): a non-Claude lane whose work the gate keeps
    // reverting stops taking new work instead of spending every firing.
    const summary = await runLoop(loop, firingConfig, {
      maxIterations: firings,
      ...(engineRoute.engine === 'claude'
        ? {}
        : { demoteAfterGateFailures: NON_CLAUDE_DEMOTE_AFTER_GATE_FAILURES }),
    });
    // Recorded for the fleet report, which names the lane, engine and model.
    const demotion = laneDemotionOf(engineRoute, summary, instanceId);
    if (demotion !== null) {
      try {
        store.db
          .prepare(
            'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(projectId, null, LANE_DEMOTED_EVENT, JSON.stringify(demotion), now());
      } catch {
        /* demotion telemetry is best-effort — the DEMOTED log line stands */
      }
    }

    // Reconciliation safety net: `onFiringComplete` (markTaskDoneIfShipped) already
    // closes the loop between firings, but this catches anything it couldn't —
    // e.g. a task shipped in an EARLIER flight (before this project ever had the
    // per-firing hook) that's still stranded "queued" on the board.
    for (const task of reconcileShippedTasks(store, projectId, now())) {
      out(`  ✓ board task done (gate-verified ship): ${task.id} — ${task.title}`);
    }

    // End-of-flight ritual sweeps — each one’s full contract is documented in
    // flight/post-flight-sweeps.ts (SHELL DECOMP: pure move, no behavior change).
    await runReconciliationProposalSweep(store, projectId, vcs);

    runVerifyBySweep(store, projectId, now, target);

    runFamilyRunawaySweep(store, projectId, now);

    // THIS flight's own firing/shipped counts (scoped by flightStartTs, not
    // lifetime) — shared by post-flight TRIAGE below and the SELF-STUDY
    // updater after it, so both agree on what "this flight" shipped.
    const flightFiringStats = store.db
      .prepare(
        'SELECT COUNT(*) AS c, COALESCE(SUM(shipped),0) AS s FROM metrics WHERE project_id = ? AND created_at >= ?',
      )
      .get(projectId, flightStartTs) as { c: number; s: number };

    // Post-flight TRIAGE (the founder's ask): the autopilot reviews its open
    // queue and sorts it best-first for the next run. One cheap tool-less model
    // call; applied via the SAME reorderTasks the operator's ↑/↓ use, so the
    // operator can always override. Proposals awaiting approval are untouched.
    try {
      if (!isContribution) {
        await runBoardTriage(
          boardTriageDeps,
          `this flight ran ${flightFiringStats.c} firing(s), ${flightFiringStats.s} shipped`,
        );
      }
    } catch {
      out('  ⇅ board triage skipped (model call failed)');
    }

    // SELF-STUDY updater (web-msniol02-ho2w5x): regenerate
    // docs/SELF-STUDY/PAPER.md's DATA:SUMMARY block and append one dated §8
    // Evidence Log entry, but only when this flight actually shipped
    // evidence (selfStudyInvocation's trigger, docs/SELF-STUDY/PAPER.md §8).
    // The paper is THIS engine repo's own living document, not necessarily
    // the flown target's — skip cleanly (no spawn at all) when it or the
    // generator script isn't present in this process's cwd. Best-effort: a
    // spawn failure must never fail the flight.
    //
    // PARALLEL FLIGHTS 6/6: this ritual writes into THIS checkout's working
    // tree no matter which project `target` is, so a sibling flight against
    // a DIFFERENT project ending at the same moment would race the regen +
    // commit below. withRitualLock serializes it across processes (waits for
    // the sibling rather than racing it) using the same lockfile directory
    // as the per-project engine lock. withCheckoutRitualLock also holds
    // this checkout's sync-back lock (board ap-mtnceruy-2): a sibling lane
    // merging into it must never find the regen half-written, nor sweep it
    // into its own merge commit.
    try {
      const paperPath = join(process.cwd(), 'docs', 'SELF-STUDY', 'PAPER.md');
      const scriptPath = join(process.cwd(), 'scripts', 'self-study', 'generate-data.mjs');
      const invocation = selfStudyInvocation(
        process.execPath,
        scriptPath,
        process.env,
        flightFiringStats.c,
        flightFiringStats.s,
      );
      if (invocation && existsSync(paperPath) && existsSync(scriptPath)) {
        const ritualLockPath = resolveLockPath(dbPath, RITUAL_LOCK_FILE_NAME);
        const committed = await withCheckoutRitualLock(ritualLockPath, process.cwd(), async () => {
          execFileSync(invocation.command, invocation.args, {
            cwd: process.cwd(),
            env: invocation.env,
            stdio: 'ignore',
            windowsHide: true,
          });
          // PAPER commit ritual (RING-0 SUPERVISOR, web-msq9hfhd-ebmy8k): the doc
          // lives in THIS engine repo's cwd, not necessarily `target` (a flown
          // external project), so it's committed against its own repo — an
          // uncommitted regen used to leave a dirty tree that silently blocked
          // self-landing (GitVcs.land refuses on a dirty tree; see commit 6e33f20).
          return commitSelfStudyIfDirty(new GitVcs(process.cwd()));
        });
        out(
          committed === true
            ? '  📄 self-study data + evidence log refreshed and committed (docs/SELF-STUDY/PAPER.md).'
            : committed === false
              ? '  📄 self-study data + evidence log refreshed (docs/SELF-STUDY/PAPER.md).'
              : '  📄 self-study update skipped (a sibling flight held the ritual or sync-back lock too long, or is flying this checkout directly).',
        );
        // CONTAINMENT vs OPERATOR (web-msu3x5ub-vqxjhu): the ritual above just
        // committed into process.cwd() — a guarded path whenever it isn't
        // flightRoot, which is virtually always. Left unaccounted for, the
        // FINAL containment check below reads this SANCTIONED, first-party
        // commit as an escape and aborts an otherwise-healthy flight. Re-
        // baseline it here, the same way onFiringComplete re-baselines
        // target right after a sync-back — only a movement THIS re-snapshot
        // doesn't capture still reads as a breach.
        if (committed === true) {
          guarded = snapshotGuardedHeads(headReader, guardedPathsFor(flightRoot, guardCandidates));
        }
      }
    } catch {
      out('  📄 self-study update skipped (best-effort, non-fatal).');
    }

    // FLIGHT-END SYNC-BACK RETRY (web-msupuosk-gjll3p): onFiringComplete's
    // sync-back refuses (ok:false, logs a warning, moves on) whenever
    // target's checkout is dirty at that exact instant — e.g. the operator
    // mid-edit in their own live checkout. That refusal used to be final:
    // if target stayed dirty for the rest of the flight, every firing's
    // commits sat stranded on the worktree branch, invisible to the
    // dashboard's LANDING card (it only ever reads target's own checked-out
    // branch) — 144 commits over 2 days before this was caught. One more
    // attempt here, placed AFTER the self-study ritual above (the only other
    // write this flight makes into `target`, when self-hosting), gives a
    // flight that was dirty-at-firing-time one last chance to land before it
    // ends, instead of waiting on the next flight's own catch-up sync to
    // happen to catch it. Best-effort, same as every sync-back call site:
    // still-dirty target just leaves the work parked for next time.
    if (flightRoot !== target) {
      // MERGE-ESCALATION rung 4 (docs/EVALUATION-2026-09-03-sync-conflict-
      // taxonomy.md): only wired at THIS call site, never the per-firing
      // catch-up sync above — flight-end is the one sync-back with no
      // cadence pressure, already paying for the FULL gate below on success.
      // A conflict rungs 1-3 can't settle gets one agent-resolved,
      // gate-validated attempt before it strands as an inbox task.
      const escalate: SyncWorktreeEscalationHook = async (conflicts) => {
        // A contribution's cap has no room for the resolution agent: a conflict
        // parks its work on the lane's branch instead.
        if (isContribution) {
          return { ok: false, details: 'a contribution pays for no merge-escalation agent' };
        }
        const agentCapUsd =
          totalBudgetUsd === undefined
            ? MERGE_AGENT_CAP_USD
            : Math.min(
                MERGE_AGENT_CAP_USD,
                leftOfTotal(spentSoFar + guardProofUsd, totalBudgetUsd),
              );
        if (agentCapUsd < FLY_BUDGET_FLOOR_USD) {
          return { ok: false, details: 'the total is used up, so no merge-escalation agent ran' };
        }
        out(
          '  🤖 sync-back conflict survived union/rerere/fast-forward — trying the merge-escalation agent (rung 4)…',
        );
        const invokeAgent = async (prompt: string) => {
          const model = new ClaudeCliModel({
            repo: target,
            // No WebSearch/WebFetch (THREAT-MODEL T6): this non-streaming
            // spawn could not audit a search the way a firing's stream does.
            config: buildMergeEscalationConfig(config),
            auth,
            settingsPath: guardSettingsPath,
            pidRegistry,
            ...(cliTimeoutMs !== undefined ? { timeoutMs: cliTimeoutMs } : {}),
          });
          // A resolution agent only ever needs to read a handful of files,
          // edit them, and `git add` — a much narrower job than an ordinary
          // firing's, so it gets a correspondingly narrower cap instead of
          // the flight's full maxTurns/maxBudgetUsd ceiling.
          const resp = await model.invoke(config.primaryModel, prompt, undefined, {
            maxTurns: 15,
            maxBudgetUsd: agentCapUsd,
          });
          spentSoFar += resp.envelope?.costUsd ?? 0;
          if (resp.exitCode !== 0 || resp.envelope === null || resp.envelope.isError) {
            return {
              ok: false,
              details:
                resp.envelope?.result ??
                `merge-escalation agent invocation failed (exit ${resp.exitCode})`,
            };
          }
          return { ok: true, details: resp.envelope.result ?? 'merge-escalation agent completed' };
        };
        const deps = createGitMergeEscalationDeps(target, fullConvergedGate, invokeAgent);
        const outcome = await runMergeEscalationAgent(
          conflicts,
          worktreePlan.branch,
          targetBranch,
          deps,
        );
        // RUNG 4 MADE MEASURABLE (board ap-muken380-0): every attempt, resolved
        // or not, leaves a `merge-escalation` event with its kind and details,
        // so the rung's success rate and what stops it (the prompt, the turn
        // cap, the gate) can be read from the store, not only this log.
        const summary = summarizeMergeEscalationOutcome(outcome);
        try {
          store.db
            .prepare(
              'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
            )
            .run(projectId, null, 'merge-escalation', JSON.stringify(summary), now());
        } catch {
          /* merge-escalation telemetry is best-effort — never fail the flight over it */
        }
        if (outcome.kind === 'resolved') {
          out(`  🤖 merge-escalation agent resolved and committed: ${outcome.details}`);
          return { ok: true, details: outcome.details };
        }
        out(
          `  ⚠ merge-escalation agent did not resolve the conflict (${summary.kind}): ${summary.details}`,
        );
        return { ok: false, details: `${summary.kind}: ${summary.details}` };
      };
      // THREAT-MODEL T16: the last look at the watched files before the head
      // can be published. A change the last session made after the last
      // check (shouldStop only runs between firings) parks the head here.
      const finalHead = laneHeadAfterSettingsCheck(
        laneHead,
        claudeSettingsChanged(),
        'at flight end',
      );
      if (finalHead !== laneHead) {
        laneHead = finalHead;
        recordLaneHead(laneHead, await vcs.head());
      }
      // The last sync-back before this lane's commits could strand: it alone
      // waits the long budget for a sibling lane's merge or escalation
      // (the per-firing and launch-time sync-backs above keep the brief
      // default — they are retried, this one is not).
      // ONLY A VERIFIED HEAD IS PUBLISHED (flight/lane-head.ts): a head no
      // gate judged takes the stranded-work path below instead — logged,
      // persisted, an inbox task naming the branch — never the shared one.
      const finalSync: SyncWorktreeBranchResult = laneHead.verified
        ? await syncWorktreeBranch(target, targetBranch, worktreePlan.branch, escalate, {
            waitMs: SYNC_BACK_FLIGHT_END_WAIT_MS,
          })
        : {
            ok: false,
            details: `withheld: ${laneHead.reason} — an unverified head is never published; at its next launch this lane keeps it under refs/autopilot/parked/${worktreePlan.branch}/${(await vcs.head()).slice(0, 8)} and flies fresh`,
          };
      if (finalSync.ok) {
        const gated = await forwardLaneToMergedHead(finalSync.details);
        guarded = snapshotGuardedHeads(headReader, guardedPathsFor(flightRoot, guardCandidates));
        out(`  🔁 flight-end sync-back: ${finalSync.details}`);
        // Last lane of the flight just landed on `targetBranch` — no more
        // per-firing cadence pressure, so this is the one sync-back that can
        // afford the FULL gate (board web-mtbeu5d3-n09acx). Same alarm-only
        // contract as the per-firing typecheck above — run in this lane's
        // worktree at the merged head, never in the live checkout.
        // ONE FULL GATE PER FLEET, BY THE LAST LANE (2026-09-25). Every lane
        // used to run the full suite here, five per round at 7 to 20 minutes
        // each, on the disk its siblings were still firing on — two of five
        // crashed from load in one round, and the landing runs that gate
        // again anyway. A lane that finishes while a sibling still flies
        // checks the merged head the light way and leaves the full gate to
        // the last lane, which judges the final head. Two lanes ending at
        // once may both skip it; the landing's full gate still stands.
        const siblingsStillFlying =
          inFleet && isAnyFlightLockLive(dirname(dbPath), target, process.pid);
        if (gated && siblingsStillFlying) {
          out('  ↪ full gate left to the last lane still flying — this head gets the light check');
          await gateMergedHead(finalSync.details, typecheckConvergedGate);
        } else if (gated) {
          await gateMergedHead(finalSync.details, fullConvergedGateInLane);
        }
      } else {
        out(`  ⚠ flight-end sync-back still refused: ${finalSync.details}`);
        flightSyncBackRefusals++;
        // CONVERGENCE MADE LOUD (board web-mtb8i2mj-i0n1c7) — see the
        // matching per-firing insert above. `firing_id` is null here, same
        // as the near-miss-debrief event just below: this retry runs once,
        // after the firing loop, not attributable to any single firing.
        try {
          store.db
            .prepare(
              'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
            )
            .run(
              projectId,
              null,
              'sync-back-refusal',
              JSON.stringify({ details: finalSync.details }),
              now(),
            );
        } catch {
          /* sync-back-refusal telemetry is best-effort — never fail the flight over it */
        }
        // STRANDED-WORK ESCALATION (EVALUATION 2026-08-30): a flight whose
        // FINAL sync-back still refuses ends with its whole round parked on
        // the worktree branch, and until now said so only in this log — the
        // 38-commit strand sat behind 21 identical warnings nobody reads
        // mid-flight. A MERGE CONFLICT refusal can never resolve itself (the
        // retry loop above only helps the dirty-checkout case), so it now
        // lands in the operator's approval inbox as a task naming the branch
        // and the refusal. Deduped on the branch name: a second flight over
        // the same stranded branch must not stack a second identical task.
        try {
          // Named by the head it strands, so the next flight's self-heal
          // can close it once that head lands (flight/strand-tasks.ts).
          const strandTitle = strandTaskTitle(
            worktreePlan.branch,
            await vcs.head(),
            finalSync.details,
          );
          const open = store.db
            .prepare(
              "SELECT COUNT(*) c FROM tasks WHERE project_id = ? AND status IN ('queued','in_progress','needs_approval') AND title LIKE ?",
            )
            .get(
              projectId,
              `STRANDED SYNC-BACK: flight ended with its commits parked on ${worktreePlan.branch}%`,
            ) as {
            c: number;
          };
          if (open.c === 0) {
            // MERGE-ESCALATION rung 4 (docs/EVALUATION-2026-09-03-sync-
            // conflict-taxonomy.md): a genuine merge conflict carries the
            // base/ours/theirs content syncWorktreeBranch gathered right
            // before it aborted — attach it as the task body so whoever (or
            // whatever firing) resolves this has full-file context on each
            // side instead of having to reproduce the conflict from scratch.
            // When the agent itself tried and gave up, why it did heads the
            // body — the title only carries the original merge failure.
            const body = strandTaskBody(
              finalSync.conflicts?.length
                ? formatMergeEscalationContext(finalSync.conflicts)
                : null,
              finalSync.escalation,
            );
            // No `dimension`: the schema's allow-list has no bucket for a
            // process finding, and its CHECK constraint silently rejected the
            // 'process' this call passed for three weeks — the log said "filed"
            // every time and no task ever existed (post-push-verdict.ts had
            // already noted the trap). The store's answer is the only proof.
            const filed = createTask(
              store,
              {
                id: `ap-${now().toString(36)}-strand`,
                projectId,
                title: strandTitle.slice(0, 300),
                body,
                // The operator's inbox, not the fleet's board: a queued strand
                // task was claimed by the next rung's firings as work (eight
                // lanes "shipping" verdicts on it), and no firing can resolve a
                // parked head — only the operator can, from the rescue ref.
                status: 'needs_approval',
                severity: 'high',
                source: 'self',
                createdAt: now(),
              },
              (message) => out(`  ⚠ ${message}`),
            );
            out(
              filed
                ? '  📮 stranded-work task filed to the operator inbox.'
                : '  ⚠ stranded-work task could NOT be filed — the store refused the row; the refusal lives on in this log and the sync-back-refusal event.',
            );
          }
        } catch {
          /* escalation is best-effort — never fail the flight over it */
        }
      }
    }

    // THE ROUND EVALUATES ITSELF (2026-09-27): whichever lane ends the round
    // — elected, since a lock cannot tell a sibling still firing from one
    // finishing up (flight/round-evaluation.ts's endRound) — writes its
    // evaluation: an event always, a docs section committed with the round
    // when the project wants it. Every lane takes part, whatever its final
    // sync-back came to, so the round always has someone to end it.
    try {
      // Settle the guard first: any movement before the round ends is judged
      // (and a hard one kept in `breaches`) here, so the re-baseline below
      // absorbs nothing but what ending the round itself did.
      checkContainment();
      const roundEnd = await endRound({
        store,
        projectId,
        target,
        pid: process.pid,
        startedAt: flightStartTs - ROUND_START_SLACK_MS,
        now,
        siblingPids: () => liveFlightLockPids(dirname(dbPath), target, process.pid),
        git: gitIn(target),
        out,
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      });
      if (roundEnd === 'evaluated') {
        // CONTAINMENT vs ROUND EVALUATION (board ap-mujbi75g-0): the lane that
        // ends the round may just have committed its evaluation into target —
        // a guarded path under worktree isolation. Left unaccounted for, the
        // FINAL containment check below reads that sanctioned, first-party
        // commit as a guarded HEAD moving outside this flight's worktree.
        // Re-baseline, the same way the self-study ritual does above.
        guarded = snapshotGuardedHeads(headReader, guardedPathsFor(flightRoot, guardCandidates));
      } else {
        out(`  ↪ round evaluation left to another lane (${roundEnd})`);
      }
    } catch (err) {
      out(`  ⚠ round evaluation failed: ${String(err).split('\n')[0]}`);
    }

    // SAFETY-II NEAR-MISS RITUAL (board web-mt1qat5h-nxzgjs;
    // docs/DOCTRINE-WEAKPOINT-RESEARCH.md "Lens 4"): fold this flight's
    // weak-signal accumulators (declared before the loop) into one
    // NearMissCounts row, persist it so a class that keeps recurring across
    // FLIGHTS — not just firings — can be caught before it becomes an
    // incident (the sync-back refusal above was a logged near-miss for two
    // days before it stranded 144 commits). Best-effort: a query/insert
    // hiccup must never fail the flight itself.
    try {
      const thisFlightNearMiss: NearMissCounts = {
        guardDenials: flightGuardDenials,
        intentCollisions: flightIntentCollisions,
        rescues: flightRescues,
        syncBackRefusals: flightSyncBackRefusals,
        checkpointErrors: flightCheckpointErrors,
      };
      const debrief = nearMissDebriefLine(thisFlightNearMiss);
      if (debrief) out(`  🩹 ${debrief}`);
      store.db
        .prepare(
          'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run(projectId, null, 'near-miss-debrief', JSON.stringify(thisFlightNearMiss), now());
      // Newest-first history, THIS flight's just-persisted row included
      // (INSERT above landed before this SELECT) — exactly the order
      // detectRecurringNearMissClass expects.
      const history = nearMissDebriefEvents(store.db, projectId)
        .map((row) => parseNearMissCounts(row.payload))
        .filter((c): c is NearMissCounts => c !== null);
      const recurring = detectRecurringNearMissClass(history);
      if (recurring) {
        store.db
          .prepare(
            'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(projectId, null, 'near-miss-recurring', JSON.stringify(recurring), now());
        out(
          `  ⚠ recurring near-miss: ${nearMissClassLabel(recurring.nearMissClass)} stayed nonzero ` +
            `across the last ${recurring.streak} flights — SAFETY-II near-miss ritual (web-mt1qat5h-nxzgjs).`,
        );
      }
    } catch {
      /* near-miss ritual sweep is best-effort — never fail the flight over it */
    }

    runDocFreshnessSweep(store, projectId, now, target);

    await runClosedTaskAuditSweep(store, projectId, vcs, now);

    // It can post on GitHub in the operator's name, which a contribution's
    // consent does not cover.
    if (!isContribution) await runStaleClaimSweep(now, undefined, target);

    // SOCIAL FLIGHT weave-in, end phase — the start phase's twin (see above).
    await flySocialPass('end');
    // SOCIAL DEBRIEF (epic 0016 slice 5/6): the whole flight's passes in one
    // line, after the end pass so it counts too. Silent when the toggle was
    // off all flight — the same expected case the pass itself keeps quiet.
    const socialDebrief = socialFlightDebriefOf(socialPasses);
    if (socialDebrief) {
      out(`  🗣 ${socialFlightDebriefLine(socialDebrief)}`);
      // Persisted too, the near-miss-debrief row's twin, so the dashboard's
      // FLIGHT DEBRIEF panel can serve the digest. Best-effort: a store
      // hiccup must never fail the flight over a summary.
      try {
        recordSocialFlightDebrief(store, projectId, socialDebrief, now);
      } catch {
        /* the flight log already carries the line */
      }
    }

    runSoulMiningSweep(store, projectId, now);

    runFleetWisdomSweep(store, now);

    await runStoreBackupSweep(store, dbPath, now);

    const stats = store.db
      .prepare(
        'SELECT COUNT(*) AS c, COALESCE(SUM(shipped), 0) AS s FROM metrics WHERE project_id = ?',
      )
      .get(projectId) as { c: number; s: number };
    out('');
    out(formatFlightDoneLine(summary, firings, stats.s, stats.c));
    // Final containment verdict — a breach here means the flight touched a repo
    // outside its target; surface it loudly and exit non-zero so it can't pass silently.
    if (checkContainment() || breaches.length > 0) {
      out('');
      out('⛔ CONTAINMENT BREACH DETECTED — the flight modified a repository outside its target.');
      for (const b of breaches) out(`   ${describeBreach(b)}`);
      out('   Review + revert the out-of-bounds commit(s). See docs/FLIGHT-CONTAINMENT.md.');
      process.exitCode = 1;
    }
    // THREAT-MODEL T16 and T17: the same for a watched file or git state the
    // flight changed.
    if (claudeSettingsChanged().length > 0) {
      out('');
      if (settingsChanged.length > 0) {
        out(
          '⛔ CLAUDE CODE SETTINGS OR GIT HOOKS CHANGED — a watched file (under .claude/, .mcp.json, .husky/ or .githooks/) in the flight root differs from takeoff, on disk or in a commit.',
        );
        out(`   ${describeSettingsChange(settingsChanged)}`);
        out(
          '   Review the change before any Claude Code session or git command runs there: each runs what these files name outside the guard. See docs/THREAT-MODEL.md T16 and T17.',
        );
      }
      if (gitStateChanged.length > 0) {
        out(
          '⛔ GIT STATE CHANGED — the git config or a hooks folder this flight reads differs from takeoff.',
        );
        out(`   ${describeGitStateChange(gitStateChanged)}`);
        out(
          '   Review it before your next git command in this repository: git runs what it names, as you. See docs/THREAT-MODEL.md T17.',
        );
      }
      process.exitCode = 1;
    }
    out('Open the dashboard to see the flight log + telemetry:  pnpm dashboard:start');
  } finally {
    // The flight is over — never leave the project stuck on 'flying' (the status
    // is a live fact, not a history). Runs even on crash/SIGTERM via finally.
    // A pause honored above lands on 'paused' instead of 'registered' — that's
    // the whole point of Pause (hold until Resume), not just "stopped".
    // N-WAY ROUNDS (2026-09-18): this flight may be ONE lane of a round. Its
    // own lock is still on disk here (released below), so excluding its pid
    // asks exactly "is a sibling still flying?" — if so the project stays
    // 'flying' and the last lane out turns the light off (flight-end.ts).
    try {
      const siblingLive = isAnyFlightLockLive(dirname(dbPath), target, process.pid);
      store.db
        .prepare(
          `UPDATE projects SET status = ?, pause_requested = 0, updated_at = ? WHERE root_path = ?`,
        )
        .run(flightEndStatus({ paused, siblingLive }), now(), target);
    } catch {
      /* closing anyway */
    }
    // Flight-end claim sweep: hand back every board task this instance still
    // holds (slice-lease claims survive per-firing release on purpose — see
    // releaseInstanceClaims). A PAUSED flight keeps its claims: Resume is the
    // same instance continuing the same unit, and releasing here would let a
    // sibling steal the half-done work out from under it.
    try {
      if (!paused && claimSweepProjectId !== null) {
        const released = releaseInstanceClaims(store, claimSweepProjectId, instanceKey, now());
        if (released > 0) {
          out(`  ↩ handed ${released} claimed task(s) back to the fleet (flight-end sweep).`);
        }
      }
    } catch {
      /* closing anyway */
    }
    store.close();
    primaryFlight?.release();
    lock.release();
  }
}

void main();
