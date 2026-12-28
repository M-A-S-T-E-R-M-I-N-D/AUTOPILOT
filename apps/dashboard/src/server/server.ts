// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { resolve } from 'node:path';
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type ServerResponse,
  type Server,
} from 'node:http';
import { handleRoute, type RouteDeps } from './routes.js';
import { securityHeaders, isAllowedHost, isCrossSiteWrite } from './security.js';
import { createRateLimiter, type RateLimiter } from './rate-limit.js';
import {
  handleOnboardingSample,
  handleOnboardingWorkshops,
  handleOnboardingContributions,
  SAMPLE_RATE_LIMIT,
  SAMPLE_RATE_WINDOW_MS,
  type OnboardingApi,
} from './onboarding-route.js';
import type { ConnectInput, ConnectionStatus } from '../connection/service.js';
import type { AuthProbe } from '../connection/verify.js';
import {
  MIN_BUDGET_USD,
  DEFAULT_BUDGET_USD,
  type FlightStatus,
  type StartFlightInput,
  type StartFlightResult,
  type StopFlightResult,
  type PauseFlightResult,
} from '../flight/runner.js';
import { fleetLaneEnginesFromRequest, parseFleetCliArgs } from '../flight/fleet-launch.js';
import type { FleetLaunchApi } from '../flight/fleet-launch-api.js';
import { firingEngineFromRequest, firingEngineRequestFields } from '../flight/firing-engine.js';
import type { LuckyPlan, LuckyProbe } from '../flight/lucky-plan.js';
import {
  parseLuckyAttention,
  parseLuckyLocale,
  type LuckyAttention,
  type LuckyFit,
} from '../flight/lucky-fit.js';
import { FLY_MAX_TURNS } from '../flight/budget.js';
import { SEVERITIES, type SearchHit, type Severity } from '@autopilot/store';
import { MILESTONE_TAG_PATTERN } from '@autopilot/engine';
import type { SpanGraphLens, SpanGraphMode } from '../read/pipeline-graph.js';
import type { GraphLayoutMode } from '../read/pipeline-layout.js';
import { clientKey, sendJson, readBody, MAX_BODY_BYTES } from './http-util.js';
import {
  GIVE_BACK_RATE_LIMIT,
  GIVE_BACK_RATE_WINDOW_MS,
  handleGiveBack,
  handleGiveBackFly,
} from './give-back.js';
import type { GiveBackApi } from '../flight/give-back-execute.js';
import {
  AUTONOMY_RATE_LIMIT,
  AUTONOMY_RATE_WINDOW_MS,
  handleAutonomy,
  handleRecommend,
} from './autonomy.js';
import type { AutonomyApi } from '../flight/autonomy-execute.js';
import {
  handleShelf,
  handleShelfFile,
  handleShelfVerdict,
  SHELF_RATE_LIMIT,
  SHELF_RATE_WINDOW_MS,
  type ShelfApi,
} from './shelf-route.js';
import {
  handleAsk,
  handleAskStream,
  ASK_RATE_LIMIT,
  ASK_RATE_WINDOW_MS,
  type AskApi,
  type AskStreamApi,
} from './ask.js';

// Moved to `./ask.js` (epic 0002 shell decomposition) — re-exported so existing
// importers of the ask contract keep working unchanged.
export type { AskApiResult, AskApi, AskStreamApi, AskPersona } from './ask.js';
import {
  handleReportCompose,
  REPORT_COMPOSE_RATE_LIMIT,
  REPORT_COMPOSE_RATE_WINDOW_MS,
  type ReportComposeApi,
} from './report-compose.js';
export type { ReportComposeApi } from './report-compose.js';
import {
  handleReportComposeTasks,
  REPORT_COMPOSE_TASKS_RATE_LIMIT,
  REPORT_COMPOSE_TASKS_RATE_WINDOW_MS,
  type ReportComposeTasksApi,
} from './report-compose-tasks.js';
export type { ReportComposeTasksApi } from './report-compose-tasks.js';
import {
  handleGithubSyncExecute,
  handleGithubIssueExecute,
  handleGithubPrExecute,
  GITHUB_SYNC_RATE_LIMIT,
  GITHUB_SYNC_RATE_WINDOW_MS,
  GITHUB_ISSUE_RATE_LIMIT,
  GITHUB_ISSUE_RATE_WINDOW_MS,
  GITHUB_PR_RATE_LIMIT,
  GITHUB_PR_RATE_WINDOW_MS,
  type GithubSyncExecuteApi,
  type GithubIssueExecuteApi,
  type GithubPrExecuteApi,
} from './github-execute.js';

// Moved to `./github-execute.js` (epic 0002 shell decomposition) — re-exported
// so existing importers of the github execute contracts keep working unchanged.
export type { GithubSyncExecuteApi, GithubIssueExecuteApi, GithubPrExecuteApi };
import {
  handleGhStatus,
  handleGhLts,
  handleGhAuth,
  GH_LTS_RATE_LIMIT,
  GH_LTS_RATE_WINDOW_MS,
  type GhApi,
  type GhLtsApi,
} from './gh-connection.js';

// Moved to `./gh-connection.js` (epic 0002 shell decomposition) — re-exported
// so existing importers of the gh connection contracts keep working unchanged.
export type { GhApi, GhLtsApi, OnboardingApi };
import { isGhAuthKind } from '../connection/gh-login.js';
import {
  handlePoolClient,
  handlePublicity,
  handlePoolClientExecute,
  POOL_CLIENT_RATE_LIMIT,
  POOL_CLIENT_RATE_WINDOW_MS,
  type PoolClientApi,
  type PublicityApi,
  type PoolClientExecuteApi,
} from './pool-client.js';

// Moved to `./pool-client.js` (epic 0002 shell decomposition) — re-exported
// so existing importers of the pool client/publicity contracts keep working
// unchanged.
export type { PoolClientApi, PublicityApi, PoolClientExecuteApi };
import {
  handleContributorIssueList,
  type ContributorIssueListPreviewApi,
} from './contributor-issue-list.js';

export type { ContributorIssueListPreviewApi };
import { handleSocialIdentity, type SocialIdentityApi } from './social-identity.js';
export type { SocialIdentityApi };
import { handleCollaboration, type CollaborationApi } from './collaboration.js';
export type { CollaborationApi };
import {
  handleRoutingConsole,
  handleRoutingConsoleRoute,
  ROUTING_CONSOLE_ROUTE_RATE_LIMIT,
  ROUTING_CONSOLE_ROUTE_RATE_WINDOW_MS,
  type RoutingConsoleApi,
  type RoutingConsoleRouteApi,
} from './routing-console.js';
export type { RoutingConsoleApi, RoutingConsoleRouteApi };
import { handleCiStatus } from './ci-status-route.js';
import {
  handleOwnRules,
  OWN_RULES_RATE_LIMIT,
  OWN_RULES_RATE_WINDOW_MS,
  type OwnRulesApi,
} from './own-rules-route.js';
import {
  CONTRIBUTION_RATE_LIMIT,
  CONTRIBUTION_RATE_WINDOW_MS,
  handleContributionChoices,
  handlePrepareContribution,
  handleTargetRead,
  TARGET_READS,
  type PrepareContributionApi,
} from './contribution-route.js';
import { handleUsageLimit, type PaceFacts } from './usage-limit-route.js';
import type { UsageWindow } from '../flight/usage-limit.js';
import { handleWhatsNew } from './whats-new-route.js';
import { handleBenchmark, type BenchmarkApi } from './benchmark-route.js';
import {
  handleVersionDiff,
  handleVersionRestore,
  handleVersions,
  type VersionDiffApi,
  type VersionRestoreApi,
  type VersionsApi,
} from './versions-route.js';
import type { WhatsNewApi } from '../read/whats-new.js';
import type { GateRun } from '../read/mutate.js';
import type { CiStatusApi } from '../control/ci-status.js';
import { handleDonations } from './donations.js';
import type { DonationsPreviewApi } from '../flight/donations.js';
import type {
  LandingInfo,
  FiringsPage,
  FiringActivityPage,
  FiringDiffInfo,
  RoundInfo,
  ReleaseInfo,
} from '../read/project-detail.js';
import type { ReconciliationCandidate } from '../read/reconcile.js';
import type { LandingExecuteApiResult } from '../landing/execute.js';
import type { LandingJobState } from '../landing/job.js';
import type { ReleaseExecuteResult } from '../release/execute.js';
import type { GateSpec } from '@autopilot/onboarding';
import { validateGateSpec } from '../plan-guard.js';
import { asPublished } from '../flight/flight-gate.js';
import { isMaturityChoice, type MaturityChoice } from '../release/maturity.js';
import {
  isUpdateStrategy,
  type UpdateCheckApi,
  type UpdateExecuteApi,
  type UpdateStrategy,
} from '../flight/update-check.js';
import type { InboxAddResult } from '../inbox/add.js';
import type { DocsWriteApiResult, DocsWriteApiRejection } from '../docs/write.js';
import type { PrReviewPlan } from '../flight/pr-review.js';
import type { SocialFlightDebrief } from '../flight/social-flight-debrief.js';
import {
  isPrReviewDecisionKind,
  type PrReviewDecisionKind,
  type PrReviewExecuteResult,
} from '../flight/pr-review-execute.js';
import type { IssueTriagePlan, IssueTriageRitualResult } from '../flight/issue-triage.js';
import { IssueTriageRepoUnboundError } from '../flight/issue-triage-execute.js';
import type {
  DiscussionsTriagePreviewReport,
  DiscussionsTriageExecuteReport,
} from '../flight/discussions-triage-execute.js';
import type {
  MirrorPassPlan,
  MirrorPassLandingNotePlan,
  MirrorPassStaleClaimPlan,
} from '../flight/mirror-pass.js';
import {
  MirrorPassRepoMismatchError,
  type MirrorPassDriftPlan,
  type MirrorPassDriftExecuteReport,
  type MirrorPassExecuteReport,
  type MirrorPassLandingNoteExecuteReport,
  type MirrorPassStaleClaimExecuteReport,
  type MirrorPassPriorityFollowExecuteReport,
} from '../flight/mirror-pass-execute.js';
import type { MirrorPassPriorityFollowPlan } from '../flight/mirror-pass-priority.js';
import type {
  HumanMergeResult,
  UpdateBranchResult,
  RerunChecksResult,
} from '../flight/human-merge.js';
import type { CheckDiagnosisApiOutcome } from '../flight/check-diagnosis.js';
import {
  isControlTool,
  type ControlExecuteApi,
  type ControlExecuteOutcome,
} from '../flight/control-execute.js';
import {
  isReportAction,
  type ReportAction,
  type ReportFromHereResult,
  type ReportPlan,
  type ReportRegionCapture,
} from '../flight/report-from-here.js';
import type { BrowseFolderResult } from './browse-folder.js';

export const DEFAULT_PORT = 4317;
export const LOOPBACK_HOST = '127.0.0.1';
const STREAM_INTERVAL_MS = 1500;
// Input caps for endpoints whose body is otherwise only bounded by MAX_BODY_BYTES
// (64KB) — that ceiling is generous enough to let an oversized single field (an
// unbounded reorder array driving one DB write per id) through as a
// work-amplification vector.
const MAX_TASK_TITLE_CHARS = 300;
const MAX_REORDER_IDS = 500;
// An INBOX drop is a free-form note, not a title — generous, but still bounded
// (it lands in a real firing prompt, same amplification concern as MAX_TASK_TITLE_CHARS).
const MAX_INBOX_MESSAGE_CHARS = 4000;
// A SOUL prompt is a whole document (rules, gate commands, operating notes),
// not a short message — generous, but still bounded against the same
// unbounded-prompt-amplification concern as MAX_INBOX_MESSAGE_CHARS.
const MAX_SOUL_TEXT_CHARS = 20000;
// A saved doc page is a whole document (this repo's own docs/ run well past
// MAX_BODY_BYTES' 64KB default — several already exceed 200KB), so the write
// endpoint reads its body against a dedicated, larger ceiling; the content
// itself is still capped against the same amplification concern every other
// free-form field above guards against.
const MAX_DOCS_WRITE_BODY_BYTES = 512 * 1024;
const MAX_DOCS_WRITE_CONTENT_CHARS = 500_000;
// Guards POST /api/fly, /api/fly/stop, and /api/fly/pause (ap-msjbcx9w-3
// sibling — the runner already refuses a second concurrent flight, but a
// start/stop/pause hammer loop still burns CPU on every rejected attempt).
// GET status polls (every 3s from the fly bar) are excluded — they cost
// nothing and aren't a spend vector.
const FLY_RATE_LIMIT = 10;
const FLY_RATE_WINDOW_MS = 60_000;
// Guards POST /api/landing/execute — a real gate run (typecheck/test/build)
// plus a real git merge, not just a quota spend. A hammer loop here would
// burn CPU on gate re-runs and spam the repo's git history with abandoned
// merge attempts, so this is capped tighter than the ask/fly limiters.
const LANDING_RATE_LIMIT = 5;
const LANDING_RATE_WINDOW_MS = 60_000;
// Guards POST /api/release/execute — same heavier-than-a-quota-spend
// reasoning as LANDING's limiter: a real file write + git commit + tag per
// request, not just a read.
const RELEASE_RATE_LIMIT = 5;
const RELEASE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/versions/restore — a real `git branch` write per request
// against the project's own repository, not just a read; same
// heavier-than-a-quota-spend reasoning as LANDING/RELEASE's limiters.
const VERSION_RESTORE_RATE_LIMIT = 5;
const VERSION_RESTORE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/docs/write (epic 0023 slice 3) — same heavier-than-a-
// quota-spend reasoning as RELEASE's limiter: a real file write to disk per
// request, not just a read.
const DOCS_WRITE_RATE_LIMIT = 10;
const DOCS_WRITE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/pr-review/execute — same heavier-than-a-quota-spend
// reasoning as RELEASE's limiter: a real `gh` review/merge call per request,
// not just a read.
const PR_REVIEW_RATE_LIMIT = 5;
const PR_REVIEW_RATE_WINDOW_MS = 60_000;
// Guards POST /api/issue-triage/execute — same heavier-than-a-quota-spend
// reasoning as PR_REVIEW's limiter: real `gh` label/comment calls plus board
// task creation per request, not just a read.
const ISSUE_TRIAGE_RATE_LIMIT = 5;
const ISSUE_TRIAGE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/discussions-triage/execute — same heavier-than-a-quota-
// spend reasoning as ISSUE_TRIAGE's limiter: a real `gh api graphql` reply
// post + label mutation per accepted discussion, not just a read.
const DISCUSSIONS_TRIAGE_RATE_LIMIT = 5;
const DISCUSSIONS_TRIAGE_RATE_WINDOW_MS = 60_000;
const MIRROR_PASS_EXECUTE_RATE_LIMIT = 5;
const MIRROR_PASS_EXECUTE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/mirror-pass/landing-note/execute — same reasoning as
// MIRROR_PASS_EXECUTE's own limiter, one derivation over: a real `gh issue
// comment` call per finding, not just a read.
const MIRROR_PASS_LANDING_NOTE_EXECUTE_RATE_LIMIT = 5;
const MIRROR_PASS_LANDING_NOTE_EXECUTE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/mirror-pass/stale-claims/execute — same reasoning as
// MIRROR_PASS_EXECUTE's own limiter, derivation 4/4: real `gh issue comment`
// + `gh issue edit --remove-assignee` calls per finding, not just a read.
const MIRROR_PASS_STALE_CLAIM_EXECUTE_RATE_LIMIT = 5;
const MIRROR_PASS_STALE_CLAIM_EXECUTE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/mirror-pass/drift/execute — same reasoning as
// MIRROR_PASS_EXECUTE's own limiter, derivation 3/4: a real `gh issue create`
// call per drift finding, not just a read.
const MIRROR_PASS_DRIFT_EXECUTE_RATE_LIMIT = 5;
const MIRROR_PASS_DRIFT_EXECUTE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/mirror-pass/priority-follow/execute — same budgeted
// stance as every other mirror-pass execute limiter above, even though this
// derivation's own mutation never calls `gh`: a real store write per
// finding, not just a read.
const MIRROR_PASS_PRIORITY_FOLLOW_EXECUTE_RATE_LIMIT = 5;
const MIRROR_PASS_PRIORITY_FOLLOW_EXECUTE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/report-from-here/execute — same heavier-than-a-quota-spend
// reasoning as ISSUE_TRIAGE's limiter: a real `gh issue create` call or board
// task creation per request, not just a read. The preview endpoint stays
// unlimited, same as ISSUE_TRIAGE's own preview: it is a pure function over
// caller-supplied data, no shell-out and no store write.
const REPORT_FROM_HERE_RATE_LIMIT = 5;
const REPORT_FROM_HERE_RATE_WINDOW_MS = 60_000;
// Guards POST /api/control/execute (ARCHITECT chat v2 slice 1, docs/epics/
// 0011-architect-chat-v2.md) — same heavier-than-a-quota-spend reasoning as
// RELEASE/PR_REVIEW's limiters: a real store write per request for the
// write/destructive tools, not just a read.
const CONTROL_RATE_LIMIT = 20;
const CONTROL_RATE_WINDOW_MS = 60_000;

/**
 * Server-Sent Events live stream (`/api/stream`): pushes the fleet view on a fast
 * cadence so a flight in progress updates the dashboard — phase rail, activity,
 * flight log — in near-real-time. Same-origin (CSP `connect-src 'self'`), loopback
 * only. The client keeps its slow poll as a fallback when SSE is unavailable.
 */
function handleStream(
  req: IncomingMessage,
  res: ServerResponse,
  readState: () => unknown,
  headers: Record<string, string>,
): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    ...headers,
  });
  // Dedupe at the source: only push when the fleet actually changed. Excluding
  // the ever-changing timestamp from the comparison means an idle dashboard gets
  // ONE payload then silence — so nothing repaints (and no "flash"), even for a
  // client running older code without its own skip guard.
  let lastSig: string | null = null;
  const send = (): void => {
    if (res.writableEnded) return;
    const state = readState();
    const sig = JSON.stringify(state, (k, v) => (k === 'generatedAt' ? undefined : v));
    if (sig === lastSig) return; // unchanged — send nothing
    lastSig = sig;
    try {
      res.write(`data: ${JSON.stringify(state)}\n\n`);
    } catch {
      /* client went away between the check and the write */
    }
  };
  send();
  const timer = setInterval(send, STREAM_INTERVAL_MS);
  timer.unref?.();
  const stop = (): void => {
    clearInterval(timer);
    if (!res.writableEnded) res.end();
  };
  req.on('close', stop);
  req.on('error', stop);
}

export interface LoginResult {
  readonly launched: boolean;
  readonly message: string;
}

/** The connect screen's backing API (injected; keeps the server testable). */
export interface ConnectionApi {
  getStatus(): Promise<ConnectionStatus>;
  connect(input: ConnectInput): Promise<ConnectionStatus>;
  /** Launch the official Claude login (opens a terminal + browser). */
  login(): Promise<LoginResult>;
  /** Definitively verify auth via a real minimal `claude -p`. */
  test(): Promise<AuthProbe>;
}

type ConnectionAction = 'status' | 'login' | 'test';

/** The "fly this folder" backing API (injected; a FlightRunnerRegistry in
 *  production — PARALLEL FLIGHTS 3/6, docs/epics/0001-parallel-flights.md). */
export interface FlightApi {
  status(): FlightStatus;
  start(input: StartFlightInput): StartFlightResult;
  /** Request a flight to stop (SIGTERM). `folder` targets one folder in a
   *  multi-flight registry; omitted, the implementation picks a sensible
   *  default (single-flight callers never need to pass it). */
  stop(folder?: string, instanceId?: string): StopFlightResult;
  /** Request a flight to hold after its current firing (graceful). `folder`
   *  targets one folder in a multi-flight registry; same default-picking as
   *  `stop` when omitted. */
  pause(folder?: string, instanceId?: string): PauseFlightResult;
  /** The folder to prefill the flight bar with (the dashboard's own cwd). */
  defaultFolder?(): string;
  /** True when it is AUTOPILOT's own checkout: a new operator did not choose it. */
  defaultFolderIsTool?(): boolean;
  /** Every folder with something live to report right now (running, or idle
   *  but paused) — optional so a single-flight implementation keeps working
   *  unchanged; a multi-flight registry wires it for the GET response. */
  statusAll?(): readonly FlightStatus[];
}

type FlightAction = 'root' | 'stop' | 'pause';

/** Full-text retrieval over one project's index (injected; reads only). */
export type SearchApi = (projectId: string, query: string, limit: number) => readonly SearchHit[];

/** What `GET /api/lucky` returns: the probe as measured plus the plan rolled
 *  from it (`flight/lucky-plan.ts`). `folder` is the Fly bar's typed target,
 *  or null for the dashboard's default project. */
export interface LuckyResponse {
  readonly probe: LuckyProbe;
  readonly plan: LuckyPlan;
  /** The project whose board this roll read — what a shortlist row writes to
   *  when the operator hands an issue to their pilot (epic 0031). */
  readonly projectId?: string;
  /** WHAT to fly (issue #44): claimable work ranked against the operator —
   *  absent when the assembly could not read the pool (gh down), never an error. */
  readonly fit?: LuckyFit;
}
/** What the Fly bar tells the roll about the operator: the page's locale and
 *  the attention they said they have (`?locale=he&attention=week`). */
export interface LuckyAsk {
  readonly locale: string;
  readonly attention: LuckyAttention;
}
export type LuckyApi = (folder: string | null, ask: LuckyAsk) => Promise<LuckyResponse>;

/** Remove a project from the store (injected; reads/mutates the store). */
export type DeleteProjectApi = (projectId: string) => boolean;

/** Record a hand-written SOUL proposal from the dashboard's SOUL editor
 *  entry (injected; mutates the store) — board web-mswqemor-ab3jsu. False
 *  for an unknown project id or blank text. */
export type SoulProposeApi = (projectId: string, text: string) => boolean;

/** Resolve the fleet-wide pending wisdom proposal (injected; mutates the
 *  store) — the fleet-scoped counterpart to `DeleteProjectApi`'s SOUL
 *  ratify/dismiss actions, minus the project id: there is exactly one
 *  pending slot for the whole fleet (schema v20, board web-msnt26xe-pc4pzp).
 *  False when there is no pending proposal to resolve. */
export type FleetWisdomActionApi = () => boolean;

/** The tail of ONE project's captured flight stdout+stderr log, keyed by
 *  project id (injected; reads only). */
export type FlightLogApi = (projectId: string) => readonly string[];

/** Doc-ish indexed paths for one project (the Docs reader panel; reads only). */
export type DocsListApi = (projectId: string) => readonly string[];
/** One indexed document's content, or null when it is not in the index. */
export type DocReadApi = (projectId: string, path: string) => string | null;
/** Epoch-ms of a doc's most recent commit, or null when unknown (untracked,
 *  no git history, or the project's root can't be resolved) — the Docs
 *  reader freshness badge (epic 0023 "the docs reader", slice 1). */
export type DocTouchedAtApi = (projectId: string, path: string) => number | null;
/** Resolved local-link targets inside a doc's content that are NOT in the
 *  project's indexed doc list — the "dead link" census `computeDocDrift`'s
 *  freshness sibling still owed (epic 0023 "the docs reader", slice 1: "a
 *  dead link is painted as one"). `content`/`path` are the same pair `read`
 *  just served, so a caller never re-fetches the document to check it. */
export type DocBrokenLinksApi = (
  projectId: string,
  path: string,
  content: string,
) => readonly string[];
/** Every OTHER indexed doc-ish path that links to this one — the "what links
 *  here" backlinks list (epic 0023 "the docs reader", slice 2). */
export type DocLinksHereApi = (projectId: string, path: string) => readonly string[];
/** The docs editor's save (epic 0023 "the docs reader", slice 3): validates +
 *  writes a real file through `docs/write.ts`'s `createDocsWriteApi`. `null`
 *  for an unknown project id (→ 404); `ok:false` for an allow-list/binary
 *  refusal `planDocsWrite` decided (→ 400). */
export type DocsWriteApi = (
  projectId: string,
  path: string,
  content: string,
  author: string,
  page: string,
) => Promise<DocsWriteApiResult | DocsWriteApiRejection | null>;

/** Lists a filesystem path's subdirectories for the FLY-BAR "browse a
 *  brand-new folder" modal (board web-msrhr2d9-xxwa3a; injected, reads
 *  only — see `browse-folder.ts`'s `listBrowsableFolder`). */
export type BrowseFolderApi = (path: string | null) => BrowseFolderResult | null;

/** One project's LANDING preview (injected; reads only, shells to git on demand). */
export type LandingApi = (projectId: string) => Promise<LandingInfo | null>;

/** One project's latest flight SOCIAL debrief (injected; a store read only —
 *  epic 0016 slice 5/6). Served beside `landing` on the LANDING preview's
 *  own response, since the FLIGHT DEBRIEF section it renders in lives on
 *  that card — and independently of it: a branch with nothing to land still
 *  had a flight worth debriefing. */
export type SocialDebriefApi = (projectId: string) => SocialFlightDebrief | null;

/** One project's CURRENT ROUND totals (injected; reads only, shells to git on demand). */
export type RoundApi = (projectId: string) => Promise<RoundInfo | null>;

/** One project's DETECTED BACKLOG candidates — open board tasks a recent commit
 *  may have already shipped (injected; reads only, shells to git on demand). */
export type BacklogApi = (projectId: string) => Promise<readonly ReconciliationCandidate[]>;

/** One project's FLEET COORDINATION state — every held task claim (lease)
 *  and sibling worktree's declared `.autopilot-intent`/uncommitted/unlanded
 *  files, the same lines a sibling's own firing prompt renders (injected;
 *  reads only, shells to git on demand — see `read/project-detail.ts`'s
 *  `readCoordinationState`). Each entry is one pre-formatted digest line. */
export type CoordinationApi = (projectId: string) => Promise<readonly string[]>;

/** One project's RELEASE preview (injected; reads only, shells to git and
 *  reads package.json/CHANGELOG.md on demand). */
export type ReleaseApi = (projectId: string) => Promise<ReleaseInfo | null>;

/** The RELEASE card's EXECUTE action (injected; writes package.json +
 *  CHANGELOG.md and creates a real git commit + tag on a release-worthy
 *  commit set — see `release/execute.ts`). `null` means an unknown project
 *  id. `milestoneTag` is optional (`docs/RELEASING.md`'s `m<N>`) — this
 *  handler validates its shape before it ever reaches the injected API.
 *  `ghRelease: true` opts into the push-tag + `gh release create`
 *  publish-upstream leg (epic 0006 slice 3, board web-mss4lpwl-z0w495).
 *  `maturity` is the operator's phase choice (`'auto'` default) — the
 *  publish leg turns it into GitHub's `--prerelease` flag via
 *  `release/maturity.ts`'s SemVer-grounded detection. */
export type ReleaseExecuteApi = (
  projectId: string,
  milestoneTag?: string,
  ghRelease?: boolean,
  maturity?: MaturityChoice,
) => Promise<ReleaseExecuteResult | null>;

/** The LANDING card's EXECUTE action (injected; runs a real gate, then a real
 *  git merge on green — see `landing/execute.ts`). `null` means an unknown
 *  project id. */
export type LandingExecuteApi = (projectId: string) => Promise<LandingExecuteApiResult | null>;

/** Live LANDING job state (injected; in-memory read, no git/store). `null`
 *  when no landing is running or recently finished for this project. */
export type LandingJobApi = (projectId: string) => LandingJobState | null;

/** One older page of a project's flight log (injected; reads only) — the
 *  flight log's "Load more" (web-msnf2heh-2znbbu). */
export type FiringsPageApi = (projectId: string, offset: number) => FiringsPage | null;

/** The validated query of `GET /api/pipeline` — every field pre-narrowed to the
 *  pure pipeline chain's own unions, so the injected API never sees a raw
 *  querystring value. */
export interface PipelinePanelQuery {
  readonly lens: SpanGraphLens;
  readonly mode: SpanGraphMode;
  readonly layout: GraphLayoutMode;
  readonly selected: string | null;
}

/** The D4 pipeline panel, server-rendered (injected; reads only) — the root
 *  composes `readPipelineSpans` → `spansToGraph` → `renderPipelinePanel` (see
 *  `main.ts`), the wiring path `web/pipeline-panel.ts`'s header sanctions.
 *  `null` means an unknown project (epic 0015 D4, web-mtdc6wq3-5wuc6i). */
export type PipelinePanelApi = (projectId: string, query: PipelinePanelQuery) => string | null;

/** One firing's complete activity trace (injected; reads only) — the Firing
 *  Replay viewer's on-demand fetch, called when the per-firing drill-down
 *  opens a row whose trace may extend past `/api/state`'s recency cap. */
export type FiringActivityApi = (projectId: string, firingId: string) => FiringActivityPage | null;

/** One firing's commit diff (injected; reads only, shells to git on demand) —
 *  the Firing Replay viewer's diff-capture slice, fetched when the drill-down's
 *  "View diff" toggle opens. `null` means an unknown project or firing id. */
export type FiringDiffApi = (projectId: string, firingId: string) => Promise<FiringDiffInfo | null>;

/** The KEEPER REVIEW preview's outcome: every open PR's planned decision,
 *  plus `fetchFailed` (always `true`) when the `gh pr list` read itself
 *  failed — without it, an outage collapsed to the same empty `plans` a
 *  CONFIRMED empty queue returns and the panel hid as if nothing were open
 *  to review (see `flight/pr-review.ts`'s `PrReviewCandidateReport`, the
 *  same failure-honest shape one layer down). Reporting-only: no decision
 *  consults it. */
export interface PrReviewPreviewReport {
  readonly plans: readonly PrReviewPlan[];
  readonly fetchFailed?: true;
}

/** The KEEPER REVIEW preview (injected; reads only, shells to `gh pr list`
 *  on demand) — every open PR's planned decision, judged fresh each call
 *  against gate status/mergeability/touched paths, never the PR's own
 *  description (see `flight/pr-review.ts`). */
export type PrReviewApi = () => Promise<PrReviewPreviewReport>;

/** The KEEPER REVIEW card's EXECUTE action for one PR (injected; posts a
 *  review/comment via `gh` and, for a policy-green PR, merges it — see
 *  `flight/pr-review-execute.ts`). `null` means the PR is no longer open.
 *  `expectedDecision` is the decision kind the operator confirmed — the
 *  stale-decision guard refuses to run anything when the fresh re-derive
 *  disagrees with it (narrowing-only; absent executes the fresh decision).
 *  `expectedHeadRefOid` is the previewed PR's head SHA — the
 *  re-triage-before-Apply guard refuses to run anything when the fresh head
 *  has moved (narrowing-only; absent skips the check). */
export type PrReviewExecuteApi = (
  number: number,
  expectedDecision?: PrReviewDecisionKind,
  expectedHeadRefOid?: string,
) => Promise<PrReviewExecuteResult | null>;

/** The maintainer's own merge (injected; see `flight/human-merge.ts`) —
 *  never planned by any ritual, run only from an operator's click on a PR
 *  the ritual queued for a human, and only after re-verifying open + head
 *  + all-green + mergeable fresh from `gh`. A refusal is a normal result,
 *  not an error: `merged: false` with the reason. */
export type HumanMergeApi = (
  number: number,
  expectedHeadRefOid?: string,
) => Promise<HumanMergeResult>;

/** Brings a PR branch up to date with base (injected; see
 *  flight/human-merge.ts) — the one blocked state with a one-click way
 *  out. A refusal is a normal result, not an error. */
export type UpdateBranchApi = (number: number) => Promise<UpdateBranchResult>;

/** Restarts the failed jobs of a PR's red runs (injected; see
 *  flight/human-merge.ts) — the way out of a red check, the last dead end
 *  the panel had. */
export type RerunChecksApi = (number: number) => Promise<RerunChecksResult>;

/** Reads a failing check's own job log and classifies it flake/defect/unknown
 *  (injected; see flight/check-diagnosis.ts) — epic 0020 slice 8's diagnose
 *  verb, board web-mtvpuoj4-tv1z09. A refusal (nothing failing, no log to
 *  read) comes back as a normal result carrying `reason`, not an error,
 *  same convention as {@link RerunChecksApi}. */
export type CheckDiagnosisApi = (number: number) => Promise<CheckDiagnosisApiOutcome>;

/** The KEEPER TRIAGE preview (injected; reads only, shells to `gh issue
 *  list` on demand) — every open issue's planned decision against the
 *  project's open board tasks + backlog file, judged fresh each call (see
 *  `flight/issue-triage-execute.ts`). `null` means an unknown project id. */
export type IssueTriagePreviewApi = (
  projectId: string,
) => Promise<readonly IssueTriagePlan[] | null>;

/** The KEEPER TRIAGE card's EXECUTE action (injected; labels/comments via
 *  `gh` and creates board tasks for accepted issues — see
 *  `flight/issue-triage-execute.ts`). `null` means an unknown project id. */
export type IssueTriageExecuteApi = (projectId: string) => Promise<IssueTriageRitualResult | null>;

/** The KEEPER DISCUSSIONS preview (injected; reads only, shells to `gh api
 *  user` + `gh repo view` + one `gh api graphql` read on demand) — every
 *  open discussion's planned decision plus its signed reply draft, judged
 *  fresh each call (see `flight/discussions-triage-execute.ts`). Repo-scoped
 *  like {@link PrReviewApi}: no project id, so no "unknown project" `null`. */
export type DiscussionsTriagePreviewApi = () => Promise<DiscussionsTriagePreviewReport>;

/** The KEEPER DISCUSSIONS card's EXECUTE action (injected; posts a signed
 *  reply then applies the pool label to each accepted discussion via `gh api
 *  graphql` — see `flight/discussions-triage-execute.ts`). Role-gated inside
 *  the API itself: a non-maintainer gets a report with `skippedReason` set. */
export type DiscussionsTriageExecuteApi = () => Promise<DiscussionsTriageExecuteReport>;

/** MIRROR PASS reconcile preview (injected; reads only, shells to `gh issue
 *  view` on demand) — derivation 1/4 of EPIC 0019 S3 (board
 *  `web-mtrh1hlh-62l41b`), "board task done ⇒ close linked issue with the
 *  landing SHA" — see `flight/mirror-pass-execute.ts`'s
 *  `createMirrorPassPreviewApi`. `null` means an unknown project id. */
export type MirrorPassPreviewApi = (projectId: string) => Promise<readonly MirrorPassPlan[] | null>;

/** MIRROR PASS reconcile EXECUTE (injected; the mutating counterpart to
 *  {@link MirrorPassPreviewApi} — role-gated, resolves the acting identity
 *  first and sends zero `gh` mutations unless it is this repo's own
 *  maintainer) — derivation 1/4's execute path, VERDICT `ap-mtsg3nc0-3`
 *  slice (b) — see `flight/mirror-pass-execute.ts`'s
 *  `createMirrorPassExecuteApi`. `null` means an unknown project id. */
export type MirrorPassExecuteApi = (projectId: string) => Promise<MirrorPassExecuteReport | null>;

/** MIRROR PASS landing-note preview (injected; reads only, shells to `gh
 *  issue view` on demand) — derivation 2/4 of EPIC 0019 S3 (board
 *  `web-mtrh1hlh-62l41b`), "landed commits get landed-in comments" — see
 *  `flight/mirror-pass-execute.ts`'s `createMirrorPassLandingNotePreviewApi`.
 *  `null` means an unknown project id. */
export type MirrorPassLandingNotePreviewApi = (
  projectId: string,
) => Promise<readonly MirrorPassLandingNotePlan[] | null>;

/** MIRROR PASS landing-note EXECUTE (injected; the mutating counterpart to
 *  {@link MirrorPassLandingNotePreviewApi} — same role gate as
 *  {@link MirrorPassExecuteApi}) — derivation 2/4's execute path, VERDICT
 *  `ap-mtsg3nc0-3` slice (b), second installment — see
 *  `flight/mirror-pass-execute.ts`'s `createMirrorPassLandingNoteExecuteApi`.
 *  `null` means an unknown project id. */
export type MirrorPassLandingNoteExecuteApi = (
  projectId: string,
) => Promise<MirrorPassLandingNoteExecuteReport | null>;

/** MIRROR PASS drift preview (injected; reads only, checks the project's own
 *  tree — no `gh` call) — derivation 3/4 of EPIC 0019 S3 (board
 *  `web-mtrh1hlh-62l41b`), "README/docs public claims ↔ tree reality" — see
 *  `flight/mirror-pass-execute.ts`'s `createMirrorPassDriftPreviewApi`.
 *  `null` means an unknown project id. */
export type MirrorPassDriftPreviewApi = (projectId: string) => Promise<MirrorPassDriftPlan | null>;

/** The mutating counterpart to {@link MirrorPassDriftPreviewApi} — same role
 *  gate as {@link MirrorPassExecuteApi} — derivation 3/4's own execute path,
 *  VERDICT `ap-mtsg3nc0-3` slice (b), fourth and final installment: unlike
 *  the other three derivations this one FILES A NEW issue rather than
 *  mutating an existing one, so a finding can also come back a `duplicate`
 *  rather than an applied outcome. See `flight/mirror-pass-execute.ts`'s
 *  `createMirrorPassDriftExecuteApi`. `null` means an unknown project id. */
export type MirrorPassDriftExecuteApi = (
  projectId: string,
) => Promise<MirrorPassDriftExecuteReport | null>;

/** `null` means the project id is unknown — same convention as
 *  {@link MirrorPassPreviewApi}. See
 *  `flight/mirror-pass-execute.ts`'s `createMirrorPassStaleClaimPreviewApi`. */
export type MirrorPassStaleClaimPreviewApi = (
  projectId: string,
) => Promise<readonly MirrorPassStaleClaimPlan[] | null>;

/** MIRROR PASS priority-follow preview (injected; reads only, shells to `gh
 *  issue view` on demand) — the GitHub-to-board half of EPIC 0019 S3 law 2
 *  (board `web-mtrh1hlh-62l41b`), "issue labeled by the maintainer ⇒ board
 *  priority follows" — see `flight/mirror-pass-execute.ts`'s
 *  `createMirrorPassPriorityFollowPreviewApi`. `null` means an unknown
 *  project id. */
export type MirrorPassPriorityFollowPreviewApi = (
  projectId: string,
) => Promise<readonly MirrorPassPriorityFollowPlan[] | null>;

/** MIRROR PASS priority-follow EXECUTE (injected; the mutating counterpart
 *  to {@link MirrorPassPriorityFollowPreviewApi} — same role gate as
 *  {@link MirrorPassExecuteApi}, but never calls `gh`: the only mutation is
 *  a store write through `@autopilot/store`'s pin-aware `setTaskPriority`) —
 *  the fifth derivation's own execute path. See
 *  `flight/mirror-pass-execute.ts`'s
 *  `createMirrorPassPriorityFollowExecuteApi`. `null` means an unknown
 *  project id. */
export type MirrorPassPriorityFollowExecuteApi = (
  projectId: string,
) => Promise<MirrorPassPriorityFollowExecuteReport | null>;

/** The mutating counterpart to {@link MirrorPassStaleClaimPreviewApi} —
 *  same role gate as {@link MirrorPassExecuteApi}) — derivation 4/4's
 *  execute path, VERDICT `ap-mtsg3nc0-3` slice (b), third installment. See
 *  `flight/mirror-pass-execute.ts`'s `createMirrorPassStaleClaimExecuteApi`.
 *  `null` means an unknown project id. */
export type MirrorPassStaleClaimExecuteApi = (
  projectId: string,
) => Promise<MirrorPassStaleClaimExecuteReport | null>;

/** The report-from-here preview (injected; pure — a region capture arrives
 *  fully formed from the request body, so this never reads the store or
 *  shells out — see `flight/report-from-here-execute.ts`). Turns a capture +
 *  chosen action into the exact plan it would apply. */
export type ReportFromHerePreviewApi = (
  capture: ReportRegionCapture,
  action: ReportAction,
  projectId: string,
) => ReportPlan;

/** The report-from-here EXECUTE action (injected; runs a plan's `gh` argv or
 *  creates the board task it carries — see
 *  `flight/report-from-here-execute.ts`). */
export type ReportFromHereExecuteApi = (
  capture: ReportRegionCapture,
  action: ReportAction,
  projectId: string,
) => Promise<ReportFromHereResult>;

/** Drop the operator's own note into a project's INBOX/ (injected; writes a
 *  file, no store mutation — see `inbox/add.ts`). `null` means an unknown
 *  project id. */
export type InboxAddApi = (projectId: string, message: string) => Promise<InboxAddResult | null>;

/** Task-board management from the project page (injected; store mutations). */
export interface TasksApi {
  create(input: {
    project: string;
    title: string;
    severity?: string | null;
    dimension?: string | null;
  }): boolean;
  setStatus(id: string, status: string): boolean;
  /** Delete a task outright (reject a proposal / remove an obsolete task). */
  remove(id: string): boolean;
  /** Lock/release the operator's FOCUS on a task (WIP-limit-1). */
  setFocus(id: string, focus: boolean): boolean;
  /** Apply the operator's explicit ordering (priority = position). */
  reorder(project: string, ids: readonly string[]): boolean;
  /** Release operator pins on the given tasks (reorder's inverse — pins were
   *  one-way since v16; priority itself stays until the next triage). */
  unpin(project: string, ids: readonly string[]): boolean;
}

/** THE FLIGHT PLAN (epic 0021 slice 3, second cut): read a project's stored
 *  gate spec and publish an edited one. `read` returns `undefined` for an
 *  unknown project and `null` when none is stored. */
export interface PlanApi {
  read(project: string): string | null | undefined;
  publish(project: string, spec: GateSpec): boolean;
  /** The project's last recorded gate run — the plan's outcomes (epic 0024);
   *  null when none is recorded. Optional: without it the plan reads bare. */
  lastGate?(project: string): GateRun | null;
}

export interface ServerDeps extends RouteDeps {
  readonly connection?: ConnectionApi;
  /** The connect screen's GitHub detection half (read-only, no credential). */
  readonly gh?: GhApi;
  /** The onboarding's "add a sample" micro-task (epic 0032). */
  readonly onboarding?: OnboardingApi;
  readonly ghLts?: GhLtsApi;
  readonly flight?: FlightApi;
  /** The Fly bar's Lanes field (board web-mtdcfel4-0bxf4h) behind `POST
   *  /api/fleet` — the hub-aware partitioner `dashboard fleet` already gives
   *  the CLI, reachable from the dashboard itself. */
  readonly fleetLaunch?: FleetLaunchApi;
  /** The Fly bar's 🍀 "I'm feeling lucky" button behind `GET /api/lucky`:
   *  probes the machine (CPU/RAM/cores), the flight registry, and the
   *  target folder's board, and rolls `flight/lucky-plan.ts`'s calibrated
   *  launch plan. Read-only — the plan only ever FILLS the Fly bar; the
   *  launch click (and its quota spend) stays the operator's. */
  readonly lucky?: LuckyApi;
  readonly search?: SearchApi;
  readonly deleteProject?: DeleteProjectApi;
  /** "Start over": clear a project's telemetry, keep everything else. */
  readonly resetProject?: DeleteProjectApi;
  /** Ratify a project's current SOUL text (SOUL evolution loop, B5 closure). */
  readonly markSoulReviewed?: DeleteProjectApi;
  /** Record a hand-written SOUL proposal from the dashboard's SOUL editor
   *  entry (board web-mswqemor-ab3jsu) — the operator's way to view the
   *  live text and propose an edit directly instead of waiting for an
   *  automated post-flight proposal. Goes through the same ratify/dismiss
   *  flow as any other pending proposal. */
  readonly proposeSoulAmendment?: SoulProposeApi;
  /** Apply a project's pending SOUL proposal as its live SOUL text (SOUL evolution loop, B5 closure). */
  readonly ratifySoulAmendment?: DeleteProjectApi;
  /** Dismiss a project's pending SOUL proposal without applying it (SOUL evolution loop, B5 closure). */
  readonly dismissSoulProposal?: DeleteProjectApi;
  /** Undo a project's last SOUL ratification (SOUL evolution loop, un-ratify affordance, board web-mswqemor-ab3jsu). */
  readonly unratifySoulAmendment?: DeleteProjectApi;
  /** Apply the fleet-wide pending wisdom proposal as the live `wisdom` text (board web-msnt26xe-pc4pzp). */
  readonly ratifyFleetWisdom?: FleetWisdomActionApi;
  /** Dismiss the fleet-wide pending wisdom proposal without applying it (board web-msnt26xe-pc4pzp). */
  readonly dismissFleetWisdom?: FleetWisdomActionApi;
  readonly ask?: AskApi;
  readonly askStream?: AskStreamApi;
  readonly tasks?: TasksApi;
  readonly flightLog?: FlightLogApi;
  readonly docsList?: DocsListApi;
  readonly docRead?: DocReadApi;
  readonly docTouchedAt?: DocTouchedAtApi;
  readonly docBrokenLinks?: DocBrokenLinksApi;
  readonly docLinksHere?: DocLinksHereApi;
  readonly docsWrite?: DocsWriteApi;
  readonly browseFolder?: BrowseFolderApi;
  readonly landing?: LandingApi;
  readonly socialDebrief?: SocialDebriefApi;
  readonly landingExecute?: LandingExecuteApi;
  /** Live state of this project's landing job — what the LAND button is
   *  actually doing right now, readable by any renderer at any time (see
   *  {@link handleLandingJob}). */
  readonly landingJob?: LandingJobApi;
  readonly round?: RoundApi;
  readonly backlog?: BacklogApi;
  /** Fleet coordination visibility (BOARD web-mtbp0t8z-aftrnm, "NO VISIBLE
   *  INTER-LANE COORDINATION"): held task claims + sibling intent/touching/
   *  unlanded lines for one project's fleet, surfaced for an operator. */
  readonly coordination?: CoordinationApi;
  readonly release?: ReleaseApi;
  readonly releaseExecute?: ReleaseExecuteApi;
  readonly githubSyncExecute?: GithubSyncExecuteApi;
  readonly githubIssueExecute?: GithubIssueExecuteApi;
  readonly githubPrExecute?: GithubPrExecuteApi;
  /** ARCHITECT chat v2 slice 1 (`docs/epics/0011-architect-chat-v2.md`) —
   *  the in-process control-tool dispatcher (`flight/control-execute.ts`)
   *  behind `POST /api/control/execute`. Its UI consumer (slices 2-3, both
   *  shipped) is the Ask panel's ARCHITECT persona action cards. */
  readonly controlExecute?: ControlExecuteApi;
  readonly firingsPage?: FiringsPageApi;
  /** D4 pipeline view (epic 0015, web-mtdc6wq3-5wuc6i) — the server-rendered
   *  panel behind `GET /api/pipeline`. */
  readonly pipelinePanel?: PipelinePanelApi;
  /** `GET /api/plan?project=` + `POST /api/plan/publish` — the flight plan editor. */
  readonly plan?: PlanApi;
  readonly firingActivity?: FiringActivityApi;
  readonly firingDiff?: FiringDiffApi;
  readonly inboxAdd?: InboxAddApi;
  readonly prReview?: PrReviewApi;
  readonly prReviewExecute?: PrReviewExecuteApi;
  /** The maintainer's own merge button — see flight/human-merge.ts. */
  readonly humanMerge?: HumanMergeApi;
  /** The update-branch companion to {@link humanMerge}. */
  readonly updateBranch?: UpdateBranchApi;
  /** The re-run companion to {@link humanMerge}. */
  readonly rerunChecks?: RerunChecksApi;
  /** The diagnose companion to {@link humanMerge} — epic 0020 slice 8,
   *  board web-mtvpuoj4-tv1z09. */
  readonly checkDiagnosis?: CheckDiagnosisApi;
  readonly issueTriage?: IssueTriagePreviewApi;
  readonly issueTriageExecute?: IssueTriageExecuteApi;
  /** KEEPER DISCUSSIONS preview (epic 0007 S8, board `web-mtlsiac0-v8rksh`)
   *  — read-only, behind `GET /api/discussions-triage`. */
  readonly discussionsTriage?: DiscussionsTriagePreviewApi;
  /** KEEPER DISCUSSIONS EXECUTE — the mutating counterpart to
   *  `discussionsTriage` above, behind `POST /api/discussions-triage/execute`. */
  readonly discussionsTriageExecute?: DiscussionsTriageExecuteApi;
  /** MIRROR PASS reconcile preview (EPIC 0019 S3, board `web-mtrh1hlh-62l41b`,
   *  VERDICT `ap-mtsg3nc0-3` slice (a)) — read-only, behind `GET
   *  /api/mirror-pass`. */
  readonly mirrorPass?: MirrorPassPreviewApi;
  /** MIRROR PASS reconcile EXECUTE (VERDICT `ap-mtsg3nc0-3` slice (b),
   *  derivation 1/4 only) — the mutating counterpart to `mirrorPass` above,
   *  behind `POST /api/mirror-pass/execute`. */
  readonly mirrorPassExecute?: MirrorPassExecuteApi;
  /** MIRROR PASS landing-note preview (EPIC 0019 S3, board `web-mtrh1hlh-62l41b`,
   *  derivation 2/4) — read-only, behind `GET /api/mirror-pass/landing-note`.
   *  Same "mutating execute is a separate slice" stance as `mirrorPass` above. */
  readonly mirrorPassLandingNote?: MirrorPassLandingNotePreviewApi;
  /** MIRROR PASS landing-note EXECUTE (VERDICT `ap-mtsg3nc0-3` slice (b),
   *  derivation 2/4 only) — the mutating counterpart to `mirrorPassLandingNote`
   *  above, behind `POST /api/mirror-pass/landing-note/execute`. */
  readonly mirrorPassLandingNoteExecute?: MirrorPassLandingNoteExecuteApi;
  /** MIRROR PASS drift preview (EPIC 0019 S3, board `web-mtrh1hlh-62l41b`,
   *  derivation 3/4) — read-only, behind `GET /api/mirror-pass/drift`. */
  readonly mirrorPassDrift?: MirrorPassDriftPreviewApi;
  /** MIRROR PASS drift EXECUTE (VERDICT `ap-mtsg3nc0-3` slice (b), derivation
   *  3/4 only) — the mutating counterpart to `mirrorPassDrift` above, behind
   *  `POST /api/mirror-pass/drift/execute`. Unlike the other three
   *  derivations this one files a NEW issue rather than mutating an existing
   *  one — de-duplication runs through `social-pass.ts`'s shared protocol
   *  engine, same as every other new-issue candidate this repo files. */
  readonly mirrorPassDriftExecute?: MirrorPassDriftExecuteApi;
  /** MIRROR PASS stale-claim preview (EPIC 0019 S3, board `web-mtrh1hlh-62l41b`,
   *  derivation 4/4) — read-only, behind `GET /api/mirror-pass/stale-claims`.
   *  Same "mutating execute is a separate slice" stance as `mirrorPass`
   *  above. */
  readonly mirrorPassStaleClaim?: MirrorPassStaleClaimPreviewApi;
  /** MIRROR PASS stale-claim EXECUTE (VERDICT `ap-mtsg3nc0-3` slice (b),
   *  derivation 4/4 only) — the mutating counterpart to `mirrorPassStaleClaim`
   *  above, behind `POST /api/mirror-pass/stale-claims/execute`. All four
   *  derivations' execute paths are now wired. */
  readonly mirrorPassStaleClaimExecute?: MirrorPassStaleClaimExecuteApi;
  /** MIRROR PASS priority-follow preview (EPIC 0019 S3, board
   *  `web-mtrh1hlh-62l41b`, law 2's GitHub-to-board direction) — read-only,
   *  behind `GET /api/mirror-pass/priority-follow`. Same "mutating execute is
   *  a separate slice" stance as `mirrorPass` above. */
  readonly mirrorPassPriorityFollow?: MirrorPassPriorityFollowPreviewApi;
  /** MIRROR PASS priority-follow EXECUTE — the mutating counterpart to
   *  `mirrorPassPriorityFollow` above, behind `POST
   *  /api/mirror-pass/priority-follow/execute`. Unlike the other four
   *  derivations, never calls `gh` — the only mutation is a local store
   *  write through `@autopilot/store`'s pin-aware `setTaskPriority`. */
  readonly mirrorPassPriorityFollowExecute?: MirrorPassPriorityFollowExecuteApi;
  /** Pool client (epic 0007, "PLATFORM 6/7"): browse the canonical pool's
   *  open issues and claim one for the caller's own gh identity. */
  readonly poolClient?: PoolClientApi;
  readonly poolClientExecute?: PoolClientExecuteApi;
  /** GIVE-BACK (epic 0007 slice 9): the operator's choice to fly for
   *  AUTOPILOT itself, and the flights it starts — `flight/give-back-execute.ts`. */
  readonly giveBack?: GiveBackApi;
  /** What AUTOPILOT would answer to the proposals that wait (plan 0037). It
   *  only recommends — `flight/autonomy-execute.ts`. */
  readonly autonomy?: AutonomyApi;
  /** Whether flights follow the person's own Claude rule files — `flight/own-rules.ts`. */
  readonly ownRules?: OwnRulesApi;
  /** What a pull request to somebody else's repository would make public. It
   *  sends nothing — `github/contribution-prepare.ts`. */
  readonly prepareContribution?: PrepareContributionApi;
  /** What workshops made, and the person's answer to it — `flight/shelf.ts`. */
  readonly shelf?: ShelfApi;
  /** CONTRIBUTOR JOURNEY (board web-mtt3hery-l8v0lf) slice 1 of 4: a
   *  visitor's live good-first-issue/help-wanted pick list. */
  readonly contributorIssueList?: ContributorIssueListPreviewApi;
  readonly reportFromHere?: ReportFromHerePreviewApi;
  readonly reportFromHereExecute?: ReportFromHereExecuteApi;
  /** LLM ISSUE COMPOSER 1/3 (board web-mtpzdrt1-lirsgh): the LLM-backed
   *  counterpart to `reportFromHere`'s deterministic headline extraction —
   *  behind `POST /api/report/compose`. Two UI consumers: the CONNECT
   *  popover's Compose button (COMPOSER 2/3, bare note) and the right-click
   *  report dialog's AI compose (context-aware — sends the captured element
   *  bundle + module sources). */
  readonly reportCompose?: ReportComposeApi;
  /** COMPOSER TARGET=TASKS (board web-mtq2m6la-ckpxm7): the `tasks[]`-shaped
   *  sibling of `reportCompose` above — splits a bundled note into one or
   *  more right-sized board tasks instead of a single upstream report.
   *  Preview only (never touches the store); behind `POST
   *  /api/report/compose-tasks`. */
  readonly reportComposeTasks?: ReportComposeTasksApi;
  /** Publicity affordances (epic 0007, "PLATFORM 7/7"): repo/watch/star/
   *  discussions links, dormant while the repo stays private. */
  readonly publicity?: PublicityApi;
  /** Role-gated dashboard identity (epic 0019 law 1 extended to the UI,
   *  board web-mtt3f7j6-3bj899): the viewer's resolved GitHub login + role
   *  on this repo, so a panel can hide a maintainer verb from a non-owner —
   *  see `flight/social-pass.ts`'s `resolveSocialIdentity`. */
  readonly socialIdentity?: SocialIdentityApi;
  /** The COLLABORATION panel's combined read (board web-mtpzqrxl-z7jgbu):
   *  every open `roadmap` and `help wanted` issue, each carrying its
   *  assignees — see `flight/collaboration.ts`'s
   *  `fetchCollaborationSnapshot`. A building block ahead of its UI panel,
   *  the same stance `reportFromHere` shipped with. */
  readonly collaboration?: CollaborationApi;
  /** The operator routing console's read (epic 0019 S4, board
   *  web-mtrh1hn3-8x9f0z): open-milestone progress, the priority and status
   *  label queues, and who claims what — see `flight/routing-console.ts`'s
   *  `fetchRoutingConsole`. A building block ahead of its panel beside the
   *  board, the same stance `collaboration` above shipped with. */
  readonly routingConsole?: RoutingConsoleApi;
  /** The routing console's one write (epic 0019 S4, steering from the
   *  dashboard's side): adds one house priority label to an open issue no
   *  priority label routes yet — see `flight/routing-console-execute.ts`'s
   *  `createRoutingConsoleRouteApi`. */
  readonly routingConsoleRoute?: RoutingConsoleRouteApi;
  /** CI-health surface (board web-mtq70abw-opouz8): the cached per-workflow
   *  `gh run list` report `control/ci-status.ts`'s `ci-status` CLI command
   *  already prints, surfaced for the browser — see `createCiStatusApi`. */
  readonly ciStatus?: CiStatusApi;
  /** What the Claude account has left — see `flight/usage-limit.ts`. */
  readonly usageLimit?: () => readonly UsageWindow[];
  /** What turns the pace of the week into a suggestion for the Fly bar. */
  readonly paceFacts?: PaceFacts;
  /** WHAT'S NEW (operator, 2026-09-24): the facts behind the once-per-
   *  version message — see `read/whats-new.ts`. */
  readonly whatsNew?: WhatsNewApi;
  /** THE BENCHMARK (operator, 2026-09-26): every model the fleet has flown,
   *  measured on its own firings — see `read/benchmark.ts`. */
  readonly benchmark?: BenchmarkApi;
  /** THE VERSIONS SCREEN (board ap-mui2h3s1-1): one project's MYTH, LEGACY
   *  and flight log — see `read/versions.ts`. */
  readonly versions?: VersionsApi;
  /** The Versions screen's diff (ap-mui2h3s1-1, slice 3): the files changed
   *  between two of a project's versions — see `readVersionDiff`. */
  readonly versionDiff?: VersionDiffApi;
  /** The Versions screen's one-click additive restore (ap-mui2h3s1-1, slice
   *  5): creates a new branch at a chosen version, never touching an
   *  existing ref — see `flight/version-restore.ts`'s `restoreVersion`. */
  readonly versionRestore?: VersionRestoreApi;
  /** Foundation donation addresses (FOUNDATION 1/3, board
   *  web-mtq0rsit-ywz1m7): chain-tagged BTC/EVM/SOL addresses, hidden until
   *  `docs/donations.json` carries a verified entry — see
   *  `flight/donations.ts`. */
  readonly donations?: DonationsPreviewApi;
  /** Over-the-air update (operator ask 2026-09-05): version check against
   *  origin's tags + the progress-preserving one-click update — see
   *  `flight/update-check.ts` for the never-clobber guarantees. */
  readonly updateCheck?: UpdateCheckApi;
  readonly updateExecute?: UpdateExecuteApi;
}

const SEARCH_LIMIT = 12;

/** Read an optional `{ folder?, instanceId? }` body (POST /api/fly/stop|pause).
 *  An absent or empty body — the fly bar's own Stop/Pause sends none — and a
 *  blank or null field read as "not named", so the API falls back to its default
 *  target exactly as before. A body that is present but unreadable (not
 *  JSON, not an object, a field that is not a string) is REFUSED, never read
 *  as "not named": with a fleet flying, the default is the first running
 *  folder's base lane, so a garbled stop meant for fleet-2 used to stop base
 *  instead (2026-10-10). */
async function readOptionalStopTarget(
  req: IncomingMessage,
): Promise<{ folder?: string; instanceId?: string } | { error: string; status: number }> {
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    return { error: 'request body too large', status: 413 };
  }
  if (raw.trim().length === 0) return {};
  const refuse = (why: string) => ({
    error: `refused: ${why} — send {"folder"?: string, "instanceId"?: string} to name the flight to stop or pause, or no body for the default`,
    status: 400,
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return refuse('the body is not valid JSON (a Windows path needs its backslashes escaped)');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    return refuse('the body is not a JSON object');
  const body = parsed as { folder?: unknown; instanceId?: unknown };
  // null names nothing, like an absent field; any other non-string is refused.
  const named = (v: unknown): string | undefined | false =>
    v === undefined || v === null ? undefined : typeof v === 'string' ? v : false;
  const folderRaw = named(body.folder);
  if (folderRaw === false) return refuse('folder is not a string');
  const instanceIdRaw = named(body.instanceId);
  if (instanceIdRaw === false) return refuse('instanceId is not a string');
  const folder = folderRaw?.trim() ? folderRaw : undefined;
  const instanceId = instanceIdRaw?.trim() || undefined;
  return {
    ...(folder !== undefined ? { folder } : {}),
    ...(instanceId !== undefined ? { instanceId } : {}),
  };
}

/**
 * The connection endpoint (`/api/connection`). GET reports status (no secret);
 * POST applies a choice. POST requires `application/json` — a cross-site form
 * cannot send that Content-Type without a CORS preflight this server never
 * approves, which blocks CSRF writes to the loopback port.
 */
async function handleConnection(
  req: IncomingMessage,
  res: ServerResponse,
  api: ConnectionApi | undefined,
  headers: Record<string, string>,
  action: ConnectionAction,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);

  if (!api) {
    send(404, { error: 'connection API unavailable' });
    return;
  }

  const method = req.method ?? 'GET';
  if (method === 'GET') {
    send(200, await api.getStatus());
    return;
  }
  if (method !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }

  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }

  // POST /api/connection/login and /test — no body; run the action.
  if (action === 'login') {
    send(200, await api.login());
    return;
  }
  if (action === 'test') {
    send(200, await api.test());
    return;
  }

  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }

  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }

  try {
    send(200, await api.connect(input as ConnectInput));
  } catch (error) {
    send(400, { error: error instanceof Error ? error.message : 'bad request' });
  }
}

/**
 * The connect screen's GitHub status endpoint (`/api/connection/gh`, GET-only,
 * read-only — no credential ever crosses this route). Mirrors `handleConnection`'s
 * GET path.
 */
/**
 * The flight endpoint (`/api/fly`). GET reports the current flight status; POST
 * launches a real flight against a folder. Like `/api/connection`, POST requires
 * `application/json` so a cross-site form cannot trigger a quota-spending run
 * (CSRF guard), and is rate-limited (both start and stop) against a runaway
 * client loop. The runner refuses a second concurrent flight (→ 409). The flight
 * itself is safe-by-construction: it backs up before any work, gates every change,
 * additively reverts on red, and is budget-capped (MASTER-PLAN §17).
 */
async function handleFly(
  req: IncomingMessage,
  res: ServerResponse,
  api: FlightApi | undefined,
  headers: Record<string, string>,
  action: FlightAction,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);

  if (!api) {
    send(404, { error: 'flight API unavailable' });
    return;
  }

  const method = req.method ?? 'GET';
  if (method === 'GET' && action === 'root') {
    // Enrich status with the default (current) folder so the UI can prefill it,
    // and with the per-firing caps so the fly bar can SHOW them — an invisible
    // turn cap reads as a mystery death (firing 47) instead of a knob. `flights`
    // lists every folder with something live to report (multi-flight registry);
    // a single-flight FlightApi that doesn't implement statusAll() omits it
    // rather than fake an array, so an older FlightApi shape stays honest.
    const extra = {
      ...(api.defaultFolder ? { defaultFolder: api.defaultFolder() } : {}),
      ...(api.defaultFolderIsTool?.() ? { defaultFolderIsTool: true } : {}),
      ...(api.statusAll ? { flights: api.statusAll() } : {}),
      maxTurnsPerFiring: FLY_MAX_TURNS,
      minBudgetUsd: MIN_BUDGET_USD,
    };
    send(200, { ...api.status(), ...extra });
    return;
  }
  if (method !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many flight requests — slow down and try again shortly.' });
    return;
  }

  // POST /api/fly/stop and /api/fly/pause — an optional `{ folder, instanceId }`
  // body picks which flight in a multi-flight registry to target; the fly bar
  // sends no body at all, so a missing/empty body is read as "no target" and
  // the implementation falls back to its own default. An unreadable body is
  // refused instead — see readOptionalStopTarget.
  if (action === 'stop' || action === 'pause') {
    // PARALLEL UNLOCK C follow-up: a same-folder fleet member is addressable
    // only by its instanceId — without it, stopping one instance was
    // impossible through the API (2026-08-17: a runaway instance had to be
    // killed with taskkill).
    const target = await readOptionalStopTarget(req);
    if ('error' in target) {
      send(target.status, { error: target.error });
      return;
    }
    const { folder, instanceId } = target;
    send(200, action === 'stop' ? api.stop(folder, instanceId) : api.pause(folder, instanceId));
    return;
  }

  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }

  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }

  const result = api.start(input as StartFlightInput);
  // A queued start (the operator's concurrency cap is full — PARALLEL
  // FLIGHTS 5/6) is accepted, not refused: 202 says "not started yet, but
  // will be" rather than 409's "won't happen".
  send(result.started ? 200 : result.queued ? 202 : 409, result);
}

/**
 * The Fly bar's Lanes field (`POST /api/fleet`, board web-mtdcfel4-0bxf4h):
 * launches the SAME hub-aware partitioned multi-lane plan `dashboard fleet`
 * already gives the CLI (`flight/fleet-launch.ts`'s `runFleetLaunch`),
 * reachable from the dashboard itself instead of a terminal. Same CSRF/
 * rate-limit posture as `/api/fly` — POST-only, `application/json` required,
 * and shares its limiter so a lane multiplier can't dodge the single-flight
 * spend cap by hitting a different route. Body validation reuses
 * `parseFleetCliArgs` (the exact same checks `dashboard fleet`'s argv
 * parsing already has), fed with each field's string form. An `engine` and
 * `engineModel` (epic 0036) fly every lane on that CLI, as they fly one
 * `POST /api/fly` flight, and `laneEngines` flies a lane on one of its own.
 */
async function handleFleetLaunch(
  req: IncomingMessage,
  res: ServerResponse,
  api: FleetLaunchApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);

  if (!api) {
    send(404, { error: 'fleet launch unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many flight requests — slow down and try again shortly.' });
    return;
  }

  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }

  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  const body = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const asArg = (v: unknown): string | undefined =>
    v === undefined || v === null ? undefined : String(v);
  const parsed = parseFleetCliArgs(
    [
      asArg(body['folder']),
      asArg(body['laneCount']),
      asArg(body['firings']),
      asArg(body['budgetUsd']),
    ],
    DEFAULT_BUDGET_USD,
  );
  if (!parsed.ok) {
    send(400, { error: parsed.usage });
    return;
  }
  // Epic 0036: the engine every lane flies on, judged once here, so a choice
  // no lane could fly refuses the launch before its first lane starts. What
  // rides on is the parse's own reading (trimmed, lower-cased), which each
  // lane's `FlightRunner.start()` reads again.
  const engineRequest = firingEngineFromRequest(body['engine'], body['engineModel']);
  if (!engineRequest.ok) {
    send(400, { error: engineRequest.reason });
    return;
  }
  const engine = firingEngineRequestFields(engineRequest.route);
  // GitHub #21 slice S-last: a lane may name an engine of its own, judged
  // the same way, so a heterogeneous fleet refuses as a whole or not at all.
  const lanes = fleetLaneEnginesFromRequest(body['laneEngines'], parsed.args.laneCount, engine);
  if (!lanes.ok) {
    send(400, { error: lanes.reason });
    return;
  }

  const result = await api({
    ...parsed.args,
    folder: resolve(parsed.args.folder),
    ...engine,
    ...(lanes.laneEngines !== undefined ? { laneEngines: lanes.laneEngines } : {}),
  });
  send(result.ok ? 200 : 502, result);
}

/**
 * The Docs reader endpoints (`GET /api/docs?project=` list; `GET /api/file?
 * project=&path=` content). Reads only — no CSRF concern. Content is served
 * from the SEARCH INDEX, never the filesystem, so the reader is root-jailed by
 * construction: a path that was never indexed simply does not exist here.
 */
function handleDocs(
  req: IncomingMessage,
  res: ServerResponse,
  api: {
    list?: DocsListApi | undefined;
    read?: DocReadApi | undefined;
    touchedAt?: DocTouchedAtApi | undefined;
    brokenLinks?: DocBrokenLinksApi | undefined;
    linksHere?: DocLinksHereApi | undefined;
  },
  headers: Record<string, string>,
  mode: 'list' | 'read',
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    if (mode === 'list') {
      if (!api.list) {
        send(404, { error: 'docs unavailable' });
        return;
      }
      send(200, { files: api.list(project) });
      return;
    }
    if (!api.read) {
      send(404, { error: 'docs unavailable' });
      return;
    }
    const path = url.searchParams.get('path') ?? '';
    if (path.length === 0) {
      send(400, { error: 'a file path is required' });
      return;
    }
    const content = api.read(project, path);
    if (content === null) {
      send(404, { error: 'not an indexed file' });
      return;
    }
    // A touchedAt failure (e.g. a transient git error) must never mask an
    // otherwise-successful doc read — degrade to null, same as a missing dep.
    let touchedAt: number | null = null;
    try {
      touchedAt = api.touchedAt ? api.touchedAt(project, path) : null;
    } catch {
      /* leave touchedAt null */
    }
    // Same degrade-on-failure contract as touchedAt above: a link-check
    // failure must never mask an otherwise-successful doc read.
    let brokenLinks: readonly string[] | null = null;
    try {
      brokenLinks = api.brokenLinks ? api.brokenLinks(project, path, content) : null;
    } catch {
      /* leave brokenLinks null */
    }
    // Same degrade-on-failure contract as touchedAt/brokenLinks above.
    let linksHere: readonly string[] | null = null;
    try {
      linksHere = api.linksHere ? api.linksHere(project, path) : null;
    } catch {
      /* leave linksHere null */
    }
    send(200, { path, content, touchedAt, brokenLinks, linksHere });
  } catch {
    send(mode === 'list' ? 200 : 404, mode === 'list' ? { files: [] } : { error: 'read failed' });
  }
}

/**
 * The FLY-BAR "browse a brand-new folder" modal's data source
 * (`GET /api/browse-folder?path=<absolute path>`, `path` optional — defaults
 * to the operator's home directory). A read — no CSRF concern, no rate limit
 * (loopback-only, same trust boundary as `/api/docs`/`/api/file`).
 */
function handleBrowseFolder(
  req: IncomingMessage,
  res: ServerResponse,
  browseFolder: BrowseFolderApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!browseFolder) {
    send(404, { error: 'browse unavailable' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const result = browseFolder(url.searchParams.get('path'));
  if (result === null) {
    send(400, { error: 'not a readable directory' });
    return;
  }
  send(200, result);
}

/**
 * The retrieval endpoint (`GET /api/search?project=<id>&q=<text>`). A read — no
 * CSRF concern — returning bm25-ranked hits for the project's indexed content.
 * A blank project/query yields an empty result, not an error; the search itself
 * degrades to no hits on any store failure (never crashes the dashboard).
 */
/** GET /api/lucky — the Fly bar's 🍀 button. Read-only: probes and plans,
 *  never launches. A probe failure still answers 200 with a refusal-shaped
 *  plan rather than a 5xx — the button paints "not now, because X" either
 *  way, and a broken `wmic`/registry read is an X, not an outage. */
async function handleLucky(
  req: IncomingMessage,
  res: ServerResponse,
  lucky: LuckyApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!lucky) {
    send(404, { error: 'lucky unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const folder = url.searchParams.get('folder');
  const ask: LuckyAsk = {
    locale: parseLuckyLocale(url.searchParams.get('locale')),
    attention: parseLuckyAttention(url.searchParams.get('attention')),
  };
  try {
    send(200, await lucky(folder && folder.trim().length > 0 ? folder : null, ask));
  } catch (err) {
    send(200, {
      probe: null,
      plan: {
        ok: false,
        lanes: 0,
        firings: 0,
        budgetUsd: 0,
        reasoning: [],
        refusal: `probe failed: ${err instanceof Error ? err.message : String(err)}`,
      },
    });
  }
}

function handleSearch(
  req: IncomingMessage,
  res: ServerResponse,
  search: SearchApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!search) {
    send(404, { error: 'search unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  const query = url.searchParams.get('q') ?? '';
  if (project.length === 0 || query.trim().length === 0) {
    send(200, { hits: [] });
    return;
  }
  try {
    send(200, { hits: search(project, query, SEARCH_LIMIT) });
  } catch {
    send(200, { hits: [] });
  }
}

/**
 * The flight log's "Load more" page (`GET /api/firings?project=&offset=`). A
 * read — no CSRF concern — returning the next older window of one project's
 * firing history (web-msnf2heh-2znbbu: the `/api/state` snapshot only ever
 * carries the newest window, so a slice-heavy day pushed older firings out of
 * reach entirely; this is the round-trip that gets them back).
 */
function handleFiringsPage(
  req: IncomingMessage,
  res: ServerResponse,
  api: FiringsPageApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'flight log unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  const offsetParam = Number(url.searchParams.get('offset') ?? '0');
  const offset = Number.isInteger(offsetParam) && offsetParam >= 0 ? offsetParam : 0;
  try {
    const page = api(project, offset);
    if (!page) {
      send(404, { error: 'not found' });
      return;
    }
    send(200, page);
  } catch {
    send(500, { error: 'read failed' });
  }
}

const PIPELINE_LENSES: readonly SpanGraphLens[] = ['fleet', 'file'];
const PIPELINE_MODES: readonly SpanGraphMode[] = ['flat', 'grouped'];
const PIPELINE_LAYOUTS: readonly GraphLayoutMode[] = ['layered', 'compact'];

/** One query param narrowed to its union: absent → `fallback`, unknown → `null` (a 400). */
function pipelineChoice<T extends string>(
  raw: string | null,
  allowed: readonly T[],
  fallback: T,
): T | null {
  if (raw === null) return fallback;
  return (allowed as readonly string[]).includes(raw) ? (raw as T) : null;
}

/**
 * The D4 pipeline panel, on demand (`GET /api/pipeline?project=&lens=&mode=
 * &layout=&selected=`). A read — no CSRF concern — returning the panel's
 * server-rendered markup (see {@link PipelinePanelApi}); the same lazy-load
 * shape as {@link handleFiringsPage}, with every enum param validated HERE so
 * the injected API only ever sees the pure chain's own union values. Defaults
 * (`fleet`/`grouped`/`layered`) are the richest honest view of today's
 * one-span-per-firing traces: grouped mode is where the exporter's
 * `autopilot.item` continuation edges appear (epic 0015 D4, web-mtdc6wq3-5wuc6i).
 */
/** `GET /api/plan?project=<id>` — the stored flight plan as JSON (`spec`
 *  null when the project has none), with `gate`: the last recorded gate
 *  run's per-command outcomes, or null. */
function handlePlanRead(
  req: IncomingMessage,
  res: ServerResponse,
  api: PlanApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'flight plan unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  const stored = api.read(project);
  if (stored === undefined) {
    send(404, { error: 'unknown project' });
    return;
  }
  const gate = api.lastGate?.(project) ?? null;
  let spec: unknown;
  try {
    spec = stored === null ? null : (JSON.parse(stored) as unknown);
  } catch {
    spec = null;
  }
  send(200, { ok: true, spec, gate });
}

/** `POST /api/plan/publish` `{project, spec}` — validate the edited plan
 *  (`plan-spec.ts`) and store it; the next landing and firing run it.
 *  CSRF-guarded like every other JSON write. */
async function handlePlanPublish(
  req: IncomingMessage,
  res: ServerResponse,
  api: PlanApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'flight plan unavailable' });
    return;
  }
  if (req.method !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  const project = String(body['project'] ?? '');
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  const validated = validateGateSpec(body['spec']);
  if (!validated.ok) {
    send(400, { ok: false, error: validated.error });
    return;
  }
  const ok = api.publish(project, asPublished(validated.spec));
  send(ok ? 200 : 404, ok ? { ok: true } : { ok: false, error: 'unknown project' });
}

function handlePipelinePanel(
  req: IncomingMessage,
  res: ServerResponse,
  api: PipelinePanelApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'pipeline view unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  const lens = pipelineChoice(url.searchParams.get('lens'), PIPELINE_LENSES, 'fleet');
  const mode = pipelineChoice(url.searchParams.get('mode'), PIPELINE_MODES, 'grouped');
  const layout = pipelineChoice(url.searchParams.get('layout'), PIPELINE_LAYOUTS, 'layered');
  if (lens === null || mode === null || layout === null) {
    send(400, { error: 'unknown lens, mode, or layout' });
    return;
  }
  try {
    const html = api(project, { lens, mode, layout, selected: url.searchParams.get('selected') });
    if (html === null) {
      send(404, { error: 'not found' });
      return;
    }
    send(200, { html });
  } catch {
    send(500, { error: 'read failed' });
  }
}

/**
 * One firing's complete activity trace, on demand (`GET /api/firing-activity
 * ?project=&firing=`). A read — no CSRF concern — returning every recorded
 * step for that firing, not just whatever fits in `/api/state`'s recency cap
 * (see {@link FiringActivityApi}). Fetched by the per-firing drill-down when
 * a row opens, the same lazy-load shape as {@link handleFiringsPage}.
 */
function handleFiringActivity(
  req: IncomingMessage,
  res: ServerResponse,
  api: FiringActivityApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'firing activity unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  const firing = url.searchParams.get('firing') ?? '';
  if (project.length === 0 || firing.length === 0) {
    send(400, { error: 'a project id and firing id are required' });
    return;
  }
  try {
    const page = api(project, firing);
    if (!page) {
      send(404, { error: 'not found' });
      return;
    }
    send(200, page);
  } catch {
    send(500, { error: 'read failed' });
  }
}

/**
 * One firing's commit diff, on demand (`GET /api/firing-diff?project=&firing=`).
 * A read — no CSRF concern — but shells out to git (via `GitVcs.showPatch`),
 * so like {@link handleLanding} it stays on-demand rather than folded into
 * the polled `/api/state`. Fetched by the per-firing drill-down's "View diff"
 * toggle, the same lazy-load shape as {@link handleFiringActivity}.
 */
async function handleFiringDiff(
  req: IncomingMessage,
  res: ServerResponse,
  api: FiringDiffApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'firing diff unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  const firing = url.searchParams.get('firing') ?? '';
  if (project.length === 0 || firing.length === 0) {
    send(400, { error: 'a project id and firing id are required' });
    return;
  }
  try {
    const page = await api(project, firing);
    if (!page) {
      send(404, { error: 'not found' });
      return;
    }
    send(200, page);
  } catch {
    send(500, { error: 'read failed' });
  }
}

/**
 * The flight console feed (`GET /api/flightlog?project=<id>`). Read-only tail
 * of that project's captured flight stdout+stderr — no CSRF concern. Returns
 * an empty list when no flight has ever run for it (the file may not exist
 * yet) or the read itself fails; never crashes the dashboard.
 */
function handleFlightLog(
  req: IncomingMessage,
  res: ServerResponse,
  api: FlightLogApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'flight log unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { lines: api(project) });
  } catch {
    send(200, { lines: [] });
  }
}

/**
 * The LANDING preview endpoint (`GET /api/landing?project=<id>`). Read-only —
 * no CSRF concern — but unlike the polled fleet state, this shells out to git
 * on demand (see `readLandingInfo`), so it is deliberately NOT folded into
 * `/api/state`/`/api/stream`. Responds `{ landing: null }` when there is
 * nothing to preview (unknown project, no repo, no discoverable base branch)
 * or the read itself fails; never crashes the dashboard. Adds `socialDebrief`
 * beside it only when the injected {@link SocialDebriefApi} has a digest —
 * read on its own, so a failed git read never drops it and a failed store
 * read never drops `landing`.
 */
async function handleLanding(
  req: IncomingMessage,
  res: ServerResponse,
  api: LandingApi | undefined,
  headers: Record<string, string>,
  socialApi?: SocialDebriefApi,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'landing unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  let landing: LandingInfo | null;
  try {
    landing = await api(project);
  } catch {
    landing = null;
  }
  let socialDebrief: SocialFlightDebrief | null;
  try {
    socialDebrief = socialApi ? socialApi(project) : null;
  } catch {
    socialDebrief = null;
  }
  send(200, socialDebrief ? { landing, socialDebrief } : { landing });
}

/**
 * The LANDING JOB status endpoint (`GET /api/landing/job?project=<id>`).
 * Read-only and deliberately cheap — it reads in-memory job state only (no
 * git, no store), because the LANDING panel polls it every couple of seconds
 * while a gate runs.
 *
 * This is what makes the LAND button honest: the execute POST it accompanies
 * takes minutes, and the panel re-renders many times meanwhile, so the click's
 * own promise can never be the source of truth for what happened (it used to
 * be, and a re-render silently detached the node its verdict was written into
 * — a land could succeed with the operator seeing nothing). Any renderer, at
 * any time, including a fresh page after a reload or a self-restart, can ask
 * here instead. `{ job: null }` means "nothing in flight, nothing recent".
 */
function handleLandingJob(
  req: IncomingMessage,
  res: ServerResponse,
  api: LandingJobApi | undefined,
  headers: Record<string, string>,
): void {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'landing job unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { job: api(project) });
  } catch {
    send(200, { job: null });
  }
}

/**
 * The CURRENT ROUND endpoint (`GET /api/round?project=<id>`). Read-only, same
 * on-demand-not-polled rationale as {@link handleLanding} — a project's round
 * totals shell out to git for its last tag. Responds `{ round: null }` when
 * there is nothing to show (unknown project) or the read itself fails; never
 * crashes the dashboard.
 */
async function handleRound(
  req: IncomingMessage,
  res: ServerResponse,
  api: RoundApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'round unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { round: await api(project) });
  } catch {
    send(200, { round: null });
  }
}

/**
 * The DETECTED BACKLOG endpoint (`GET /api/backlog?project=<id>`). Read-only,
 * same on-demand-not-polled rationale as {@link handleLanding}/{@link handleRound}
 * — scoring open tasks against recent commits shells out to git. Responds
 * `{ candidates: [] }` when there is nothing detected (unknown project, no open
 * tasks, no match) or the read itself fails; never crashes the dashboard.
 */
async function handleBacklog(
  req: IncomingMessage,
  res: ServerResponse,
  api: BacklogApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'backlog unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { candidates: await api(project) });
  } catch {
    send(200, { candidates: [] });
  }
}

/**
 * The FLEET COORDINATION endpoint (`GET /api/coordination?project=<id>`).
 * Read-only, same on-demand-not-polled rationale as {@link handleBacklog} —
 * shells to git on demand rather than riding the polled `/api/state` gather.
 * Surfaces the same held-claim/sibling-intent lines a firing's own prompt
 * already carries, for an operator instead of an agent.
 */
async function handleCoordination(
  req: IncomingMessage,
  res: ServerResponse,
  api: CoordinationApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'coordination unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { lines: await api(project) });
  } catch {
    send(200, { lines: [] });
  }
}

/**
 * The RELEASE preview endpoint (`GET /api/release?project=<id>`). Read-only,
 * same on-demand-not-polled rationale as {@link handleLanding}/
 * {@link handleRound} — a project's release preview shells out to git for
 * its last tag and re-reads package.json/CHANGELOG.md. Responds
 * `{ release: null }` when there is nothing to preview (unknown project, no
 * version, unreadable changelog) or the read itself fails; never crashes
 * the dashboard.
 */
async function handleRelease(
  req: IncomingMessage,
  res: ServerResponse,
  api: ReleaseApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'release unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { release: await api(project) });
  } catch {
    send(200, { release: null });
  }
}

/**
 * The LANDING EXECUTE endpoint (`POST /api/landing/execute`, body
 * `{project}`). State-changing — runs the project's real verification gate
 * and, only on green, a real `git merge --no-ff --signoff` into its base
 * branch — so it is a CSRF-guarded JSON POST like every other write, and
 * separately rate-limited (a real gate run + a real merge is heavier than a
 * quota spend). A red gate or a failed merge is not a server error: it is a
 * refusal the response body reports via `ok`/`reason`/`details` (409, so the
 * client can tell "refused" apart from "landed" without parsing the body).
 * 404 only for an unknown project or an unwired API.
 */
async function handleLandingExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: LandingExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'landing execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many landing requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  try {
    project = String((JSON.parse(raw) as { project?: unknown }).project ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    const result = await api(project);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(result.ok ? 200 : 409, result);
  } catch (error) {
    send(500, {
      ok: false,
      error: error instanceof Error ? error.message : 'landing execute failed',
    });
  }
}

/**
 * The RELEASE EXECUTE endpoint (`POST /api/release/execute`, body
 * `{project}`). State-changing — writes `package.json` + `CHANGELOG.md` and
 * creates a real `git commit --signoff` + annotated tag, only on a
 * release-worthy commit set — so it is a CSRF-guarded JSON POST like every
 * other write, and separately rate-limited (same heavier-than-a-quota-spend
 * reasoning as `handleLandingExecute`). A `'no-op'`/`'tag-failed'` refusal is
 * not a server error: it is reported via `ok`/`reason`/`details` (409, same
 * "refused vs succeeded" convention as landing execute). 404 only for an
 * unknown project or an unwired API.
 *
 * An optional body `milestoneTag` (`docs/RELEASING.md`'s `m<N>`) is validated
 * against `MILESTONE_TAG_PATTERN` here — a 400 on a malformed shape — before
 * ever reaching `executeRelease`, which trusts its shape and would otherwise
 * throw. *Whether* to name one is a human call (only a human knows if this
 * release actually completes a milestone's DoD); this endpoint only enforces
 * that whatever is named looks like a real milestone tag.
 *
 * An optional body `ghRelease: true` opts into the push-tag + `gh release
 * create` publish-upstream leg (epic 0006 slice 3) — passed straight through
 * since it is a plain boolean, nothing to validate.
 */
/** GET /api/update-check — cached origin-tags version probe; `?force=1`
 *  bypasses the cache (the banner's manual re-check affordance). */
async function handleUpdateCheck(
  req: IncomingMessage,
  res: ServerResponse,
  api: UpdateCheckApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  if (!api) {
    sendJson(res, headers, 404, { error: 'update check unavailable' });
    return;
  }
  const force = new URL(req.url ?? '/', 'http://localhost').searchParams.get('force') === '1';
  try {
    sendJson(res, headers, 200, await api(force));
  } catch (error) {
    sendJson(res, headers, 500, {
      error: error instanceof Error ? error.message : 'update check failed',
    });
  }
}

/** POST /api/update/execute — the progress-preserving OTA update. Body:
 *  `{ strategy?: 'stash' }`. Refusals come back 409 with the reason the
 *  client renders (dirty / diverged / flight-live), success 200 with
 *  `restarting: true` when the server is about to bounce onto the new
 *  build. CSRF-guarded (415 unless `application/json`). Shares the release
 *  limiter — both are heavyweight, operator-rate actions. */
async function handleUpdateExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: UpdateExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'update execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  // The CSRF guard every other write endpoint has: a cross-site text/plain
  // form post needs no preflight, and its body can still parse as JSON.
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many update requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let strategy: UpdateStrategy | undefined;
  try {
    if (raw.trim() !== '') {
      const parsed = JSON.parse(raw) as { strategy?: unknown };
      if (parsed.strategy !== undefined) {
        if (!isUpdateStrategy(parsed.strategy)) {
          send(400, {
            error: 'strategy must be "stash", "rebuild" or "stash+rebuild" when present',
          });
          return;
        }
        strategy = parsed.strategy;
      }
    }
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  try {
    const result = await api(strategy);
    send(result.ok ? 200 : 409, result);
  } catch (error) {
    send(500, {
      ok: false,
      error: error instanceof Error ? error.message : 'update execute failed',
    });
  }
}

async function handleReleaseExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: ReleaseExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'release execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many release requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  let milestoneTag: string | undefined;
  let ghRelease: boolean | undefined;
  let maturity: MaturityChoice | undefined;
  try {
    const parsed = JSON.parse(raw) as {
      project?: unknown;
      milestoneTag?: unknown;
      ghRelease?: unknown;
      maturity?: unknown;
    };
    project = String(parsed.project ?? '');
    if (typeof parsed.milestoneTag === 'string' && parsed.milestoneTag.length > 0) {
      milestoneTag = parsed.milestoneTag;
    }
    if (typeof parsed.ghRelease === 'boolean') {
      ghRelease = parsed.ghRelease;
    }
    if (parsed.maturity !== undefined) {
      if (!isMaturityChoice(parsed.maturity)) {
        send(400, { error: 'maturity must be one of "auto", "alpha", "beta", "rc", "stable"' });
        return;
      }
      maturity = parsed.maturity;
    }
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  if (milestoneTag !== undefined && !MILESTONE_TAG_PATTERN.test(milestoneTag)) {
    send(400, { error: 'milestoneTag must match "m<N>" (e.g. "m4")' });
    return;
  }
  try {
    const result = await api(project, milestoneTag, ghRelease, maturity);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(result.ok ? 200 : 409, result);
  } catch (error) {
    send(500, {
      ok: false,
      error: error instanceof Error ? error.message : 'release execute failed',
    });
  }
}

/**
 * The KEEPER REVIEW preview endpoint (`GET /api/pr-review`). Read-only, same
 * on-demand-not-polled rationale as {@link handleRelease} — shells to
 * `gh pr list` fresh on every call, judging every open PR against the gate
 * and its touched paths. Responds `{ plans: [] }` when there is nothing to
 * preview; a failed read additionally carries `fetchFailed: true` (both the
 * injected report's own flag and this handler's catch — a thrown read is a
 * failed read, not a confirmed-empty queue) so the panel can say "the list
 * could not be read" instead of hiding. Never crashes the dashboard.
 */
async function handlePrReview(
  req: IncomingMessage,
  res: ServerResponse,
  api: PrReviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'pr review unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  try {
    const report = await api();
    send(200, { plans: report.plans, ...(report.fetchFailed ? { fetchFailed: true } : {}) });
  } catch {
    send(200, { plans: [], fetchFailed: true });
  }
}

/**
 * The KEEPER REVIEW EXECUTE endpoint (`POST /api/pr-review/execute`, body
 * `{number, expectedDecision?, expectedHeadRefOid?}`). State-changing — posts
 * a review/comment via `gh` and, for a policy-green PR, merges it — so it is
 * a CSRF-guarded JSON POST like every other write, and separately
 * rate-limited (same heavier-than-a-quota-spend reasoning as
 * `handleReleaseExecute`). The decision is re-derived fresh from `gh` at
 * execute time rather than trusting anything the client sent — see
 * `flight/pr-review-execute.ts`; `expectedDecision` (the kind the operator's
 * confirm dialog showed) and `expectedHeadRefOid` (the previewed PR's head
 * SHA) are the two client values honored, and only to NARROW: a fresh derive
 * reaching a different kind, or finding the head has moved, executes nothing
 * and returns `staleDecision: true` for a re-preview. 404 only for a PR no
 * longer open or an unwired API; every other completed run (merge,
 * request-changes, or queue-for-human) is a 200 — the caller inspects
 * `results[].code` for whether the underlying `gh` calls actually succeeded.
 */
async function handlePrReviewExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: PrReviewExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'pr review execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many PR review requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let number: number;
  let expectedDecision: PrReviewDecisionKind | undefined;
  let expectedHeadRefOid: string | undefined;
  try {
    const parsed = JSON.parse(raw) as {
      number?: unknown;
      expectedDecision?: unknown;
      expectedHeadRefOid?: unknown;
    };
    number = typeof parsed.number === 'number' ? parsed.number : NaN;
    // Optional: the decision kind the operator's confirm dialog showed — the
    // stale-decision guard input. Absent means not-asserted (executes the
    // fresh decision); a present-but-garbage value 400s rather than being
    // silently dropped, so a caller that MEANT to pin its confirm never
    // executes unpinned by typo.
    if (parsed.expectedDecision !== undefined) {
      if (!isPrReviewDecisionKind(parsed.expectedDecision)) {
        send(400, {
          error: 'expectedDecision must be merge, request-changes, or queue-for-human',
        });
        return;
      }
      expectedDecision = parsed.expectedDecision;
    }
    // Optional: the previewed PR's head SHA — the re-triage-before-Apply
    // guard input (a moved head means the previewed facts no longer describe
    // the PR). Same not-asserted-when-absent, 400-on-garbage convention as
    // expectedDecision above.
    if (parsed.expectedHeadRefOid !== undefined) {
      if (typeof parsed.expectedHeadRefOid !== 'string' || parsed.expectedHeadRefOid === '') {
        send(400, { error: 'expectedHeadRefOid must be a non-empty string' });
        return;
      }
      expectedHeadRefOid = parsed.expectedHeadRefOid;
    }
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (!Number.isInteger(number) || number <= 0) {
    send(400, { error: 'a positive integer PR number is required' });
    return;
  }
  try {
    const result = await api(number, expectedDecision, expectedHeadRefOid);
    if (!result) {
      send(404, { error: 'PR is no longer open' });
      return;
    }
    send(200, result);
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'pr review execute failed',
    });
  }
}

/**
 * THE HUMAN MERGE endpoint (`POST /api/pr-review/human-merge`, body
 * `{number, expectedHeadRefOid?}`). The maintainer's own act, not an
 * automation: the KEEPER ritual queues gate-path PRs for a human and then
 * refuses to merge them, and until now the human's answer had no home in
 * the app at all (operator, 2026-09-09: "איך אני עושה את זה דרך הדשבורד
 * עצמו?").
 *
 * Same guard shape as `/api/pr-review/execute` — CSRF-guarded JSON POST,
 * separately rate-limited, every fact re-read fresh from `gh` rather than
 * trusted from the card. `expectedHeadRefOid` is the one client value
 * honored and only to NARROW: a moved head refuses the merge. A refusal
 * is a 200 carrying `merged: false` and its reason, because "checks are
 * still red" is a valid answer, not a transport failure.
 */
async function handleHumanMerge(
  req: IncomingMessage,
  res: ServerResponse,
  api: HumanMergeApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'human merge unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many PR review requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let number: number;
  let expectedHeadRefOid: string | undefined;
  try {
    const parsed = JSON.parse(raw) as { number?: unknown; expectedHeadRefOid?: unknown };
    number = typeof parsed.number === 'number' ? parsed.number : NaN;
    if (parsed.expectedHeadRefOid !== undefined) {
      if (typeof parsed.expectedHeadRefOid !== 'string' || parsed.expectedHeadRefOid === '') {
        send(400, { error: 'expectedHeadRefOid must be a non-empty string' });
        return;
      }
      expectedHeadRefOid = parsed.expectedHeadRefOid;
    }
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (!Number.isInteger(number) || number <= 0) {
    send(400, { error: 'a positive integer PR number is required' });
    return;
  }
  try {
    send(200, await api(number, expectedHeadRefOid));
  } catch (error) {
    send(500, { error: error instanceof Error ? error.message : 'human merge failed' });
  }
}

/**
 * THE UPDATE-BRANCH endpoint (`POST /api/pr-review/update-branch`, body
 * `{number}`). The companion to `/api/pr-review/human-merge`: when the
 * only thing between a PR and its merge is a stale branch, the panel
 * used to state that as an instruction ("update the branch first") with
 * nothing in the app that could carry it out. Same guard shape as its
 * sibling — CSRF-guarded JSON POST, rate-limited, refusals are 200s
 * carrying `updated: false` and the reason.
 */
async function handleUpdateBranch(
  req: IncomingMessage,
  res: ServerResponse,
  api: UpdateBranchApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'update branch unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many PR review requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let number: number;
  try {
    const parsed = JSON.parse(raw) as { number?: unknown };
    number = typeof parsed.number === 'number' ? parsed.number : NaN;
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (!Number.isInteger(number) || number <= 0) {
    send(400, { error: 'a positive integer PR number is required' });
    return;
  }
  try {
    send(200, await api(number));
  } catch (error) {
    send(500, { error: error instanceof Error ? error.message : 'update branch failed' });
  }
}

/**
 * THE RE-RUN endpoint (`POST /api/pr-review/rerun-checks`, body
 * `{number}`). The third maintainer verb, and the one that closes the last
 * dead end: a red check disabled the merge button with an honest reason
 * and nothing in the app could act on it. Same guard shape as its two
 * siblings; refusals are 200s carrying `rerun: false` and the reason.
 */
async function handleRerunChecks(
  req: IncomingMessage,
  res: ServerResponse,
  api: RerunChecksApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'rerun checks unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many PR review requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let number: number;
  try {
    const parsed = JSON.parse(raw) as { number?: unknown };
    number = typeof parsed.number === 'number' ? parsed.number : NaN;
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (!Number.isInteger(number) || number <= 0) {
    send(400, { error: 'a positive integer PR number is required' });
    return;
  }
  try {
    send(200, await api(number));
  } catch (error) {
    send(500, { error: error instanceof Error ? error.message : 'rerun checks failed' });
  }
}

/**
 * THE DIAGNOSE endpoint (`GET /api/pr-review/diagnose?number=`). Read-only —
 * unlike its three siblings above it plans no `gh` mutation, so it carries
 * no CSRF concern and no rate limiter of its own, the same split
 * {@link handlePrReview} draws against {@link handlePrReviewExecute}. Epic
 * 0020 slice 8 (board web-mtvpuoj4-tv1z09): shells to `gh run view
 * --log-failed` for whichever check is red on the given PR and classifies
 * it flake/defect/unknown. A refusal ("nothing failing", "no log to read")
 * is a 200 carrying `reason` in place of `diagnosis` — the same
 * refusal-is-not-an-error convention {@link handleRerunChecks} follows.
 */
async function handleCheckDiagnosis(
  req: IncomingMessage,
  res: ServerResponse,
  api: CheckDiagnosisApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'check diagnosis unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const number = Number(url.searchParams.get('number'));
  if (!Number.isInteger(number) || number <= 0) {
    send(400, { error: 'a positive integer PR number is required' });
    return;
  }
  try {
    send(200, await api(number));
  } catch (error) {
    send(500, { error: error instanceof Error ? error.message : 'check diagnosis failed' });
  }
}

// handlePoolClient/handlePublicity/handlePoolClientExecute moved to
// `./pool-client.js` (epic 0002 shell decomposition) — imported above.

/**
 * The ARCHITECT chat v2 control-tool execute endpoint (`POST /api/control/
 * execute`, body `{tool, args}`; `docs/epics/0011-architect-chat-v2.md`
 * slice 1, board web-msnqmgge-oijj8x). Wires `flight/control-execute.ts`'s
 * in-process dispatcher — CSRF-guarded JSON POST + rate-limited like every
 * other write endpoint here, the shape `/api/pr-review/execute`'s docstring
 * describes. `tool` membership is checked here (400 for an unknown tool);
 * every other argument is validated inside the injected API, same split as
 * `pr-review-execute.ts` owning its own domain checks. The Ask panel persona
 * toggle and action cards (slices 2-3, both shipped) are this endpoint's UI
 * caller.
 */
async function handleControlExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: ControlExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'control execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many control requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let parsed: { tool?: unknown; args?: unknown };
  try {
    parsed = JSON.parse(raw) as { tool?: unknown; args?: unknown };
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  const tool = typeof parsed.tool === 'string' ? parsed.tool : '';
  if (!isControlTool(tool)) {
    send(400, { error: 'an unknown control tool was requested' });
    return;
  }
  const args =
    typeof parsed.args === 'object' && parsed.args !== null
      ? (parsed.args as Record<string, unknown>)
      : {};
  try {
    const outcome: ControlExecuteOutcome = api(tool, args);
    send(200, { tool, ...outcome });
  } catch (error) {
    send(500, { error: error instanceof Error ? error.message : 'control execute failed' });
  }
}

/**
 * The KEEPER TRIAGE preview endpoint (`GET /api/issue-triage?project=`).
 * Read-only, same on-demand-not-polled rationale as {@link handleRelease} —
 * shells to `gh issue list` fresh on every call, judging every open issue
 * against the project's open board tasks and backlog file. Degrades to
 * `{ triage: null }` instead of crashing when the read throws (a flaky `gh`
 * call shouldn't take the dashboard down) — plus, when `main.ts`'s
 * `refuseUnboundIssueTriage` (board ap-mupqfryv-0, the strict form of EPIC
 * 0019 S3's repo-mismatch guard: debrief 2026-10-01-verdict-ap-munfszto-0)
 * refuses a project whose origin is another GitHub repository, {@link
 * mirrorPassPreviewFailureBody} adds why, and a project with no GitHub
 * origin at all gets `'repo-unbound'` naming only the repository `gh` acts
 * on — every `gh` call triage makes is bound to the ONE repository the
 * dashboard process itself runs in, so no other project may see that
 * repository's issues treated as its own.
 */
async function handleIssueTriage(
  req: IncomingMessage,
  res: ServerResponse,
  api: IssueTriagePreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'issue triage unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { triage: await api(project) });
  } catch (error) {
    if (error instanceof IssueTriageRepoUnboundError) {
      send(200, { triage: null, skippedReason: error.skippedReason, ghRepo: error.ghRepo });
      return;
    }
    send(200, mirrorPassPreviewFailureBody('triage', error));
  }
}

/**
 * The KEEPER TRIAGE EXECUTE endpoint (`POST /api/issue-triage/execute`, body
 * `{project}`). State-changing — labels/comments open issues via `gh` and
 * creates board tasks for accepted ones — so it is a CSRF-guarded JSON POST
 * like every other write, and separately rate-limited (same
 * heavier-than-a-quota-spend reasoning as `handlePrReviewExecute`). 404 only
 * for an unknown project or an unwired API. When `main.ts`'s
 * `refuseUnboundIssueTriage` (board ap-mupqfryv-0, the strict form of EPIC
 * 0019 S3's repo-mismatch guard: debrief 2026-10-01-verdict-ap-munfszto-0)
 * throws for a project whose origin is another GitHub repository or no
 * GitHub repository at all, this reports the refusal as a 200 with a
 * zero-mutation result instead of a 500 — a known refusal to act is not a
 * server error.
 */
async function handleIssueTriageExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: IssueTriageExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'issue triage execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many issue triage requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  try {
    project = String((JSON.parse(raw) as { project?: unknown }).project ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    const result = await api(project);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(200, result);
  } catch (error) {
    if (error instanceof MirrorPassRepoMismatchError) {
      send(200, {
        skippedReason: error.skippedReason,
        projectRepo: error.projectRepo,
        ghRepo: error.ghRepo,
        plans: [],
        commandResults: [],
        tasksCreated: 0,
        error: `issue triage: project origin ${error.projectRepo} is not ${error.ghRepo}, the repository gh acts on`,
      });
      return;
    }
    if (error instanceof IssueTriageRepoUnboundError) {
      send(200, {
        skippedReason: error.skippedReason,
        ghRepo: error.ghRepo,
        plans: [],
        commandResults: [],
        tasksCreated: 0,
        error: error.message,
      });
      return;
    }
    send(500, {
      error: error instanceof Error ? error.message : 'issue triage execute failed',
    });
  }
}

/**
 * The KEEPER DISCUSSIONS preview endpoint (`GET /api/discussions-triage`).
 * Read-only, same on-demand-not-polled rationale as {@link handleIssueTriage}
 * — resolves the acting identity and lists open discussions fresh via `gh` on
 * every call, drafting (never posting) a signed reply for each accepted one.
 * No project id: like {@link handlePrReview}, the ritual acts on the one
 * canonical repo the dashboard process itself runs in. Degrades to
 * `{ triage: null }` instead of crashing when the read throws (a flaky `gh`
 * call shouldn't take the dashboard down).
 */
async function handleDiscussionsTriage(
  req: IncomingMessage,
  res: ServerResponse,
  api: DiscussionsTriagePreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'discussions triage unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  try {
    send(200, { triage: await api() });
  } catch {
    send(200, { triage: null });
  }
}

/**
 * The KEEPER DISCUSSIONS EXECUTE endpoint (`POST
 * /api/discussions-triage/execute`, body `{}`). State-changing — posts a
 * signed reply and applies the pool label to every accepted discussion via
 * `gh api graphql` — so it is a CSRF-guarded JSON POST like every other
 * write, and separately rate-limited (same heavier-than-a-quota-spend
 * reasoning as {@link handleIssueTriageExecute}). Role gating happens inside
 * the injected `api` itself (epic 0019 law 1, role honesty) — a
 * non-maintainer identity still gets a 200 with `skippedReason` set, never a
 * 403, same as {@link handleMirrorPassExecute}. The body carries no
 * parameters (the ritual re-fetches and re-plans everything fresh; a
 * discussion's `pool: *` label is its idempotency marker), but it must still
 * parse as JSON so a bare form post can never slip past the content-type
 * guard on an empty body. 404 only for an unwired API.
 */
async function handleDiscussionsTriageExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: DiscussionsTriageExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'discussions triage execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many discussions triage requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  try {
    JSON.parse(raw);
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  try {
    send(200, await api());
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'discussions triage execute failed',
    });
  }
}

/**
 * The MIRROR PASS reconcile preview endpoint (`GET
 * /api/mirror-pass?project=`). Read-only, same on-demand-not-polled
 * rationale as {@link handleIssueTriage} — shells to `gh` fresh on every
 * call, reconciling every `github-<n>` board task against its real issue
 * state. Degrades to `{ mirrorPass: null }` instead of crashing when the
 * read throws (a flaky `gh` call shouldn't take the dashboard down).
 */
async function handleMirrorPass(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassPreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { mirrorPass: await api(project) });
  } catch (error) {
    send(200, mirrorPassPreviewFailureBody('mirrorPass', error));
  }
}

/** The body every mirror-pass preview route degrades to when its read
 *  throws: `{ [key]: null }`, as it always was — plus, when the preview was
 *  refused for a checkout of another repository (`main.ts` gates each one
 *  with `refuseRepoMismatchedPreview`, board ap-muhqoogl-0), the execute
 *  gate's `skippedReason` and both repository names, so the panel can say so
 *  instead of reading the null as "nothing to reconcile". */
function mirrorPassPreviewFailureBody(key: string, error: unknown): Record<string, unknown> {
  if (!(error instanceof MirrorPassRepoMismatchError)) return { [key]: null };
  return {
    [key]: null,
    skippedReason: error.skippedReason,
    projectRepo: error.projectRepo,
    ghRepo: error.ghRepo,
  };
}

/**
 * The MIRROR PASS reconcile EXECUTE endpoint (`POST /api/mirror-pass/execute`,
 * body `{project}`) — derivation 1/4's mutating counterpart to
 * {@link handleMirrorPass}. State-changing — closes/reopens issues and posts
 * comments via `gh` — so it is a CSRF-guarded JSON POST like every other
 * write, and separately rate-limited (same heavier-than-a-quota-spend
 * reasoning as {@link handleIssueTriageExecute}). Role gating happens inside
 * the injected `api` itself (epic law 1, role honesty) — a non-maintainer
 * identity still gets a 200 with `skippedReason` set, never a 403, since
 * refusing to mutate is itself a valid, reportable outcome. 404 only for an
 * unknown project or an unwired API.
 */
async function handleMirrorPassExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many mirror pass requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  try {
    project = String((JSON.parse(raw) as { project?: unknown }).project ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    const result = await api(project);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(200, result);
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'mirror pass execute failed',
    });
  }
}

/**
 * The MIRROR PASS landing-note EXECUTE endpoint (`POST
 * /api/mirror-pass/landing-note/execute`, body `{project}`) — derivation
 * 2/4's mutating counterpart to {@link handleMirrorPassLandingNote}. Same
 * shape as {@link handleMirrorPassExecute} one derivation over: state-
 * changing (posts a landed-in comment via `gh`), so CSRF-guarded JSON POST,
 * separately rate-limited, role gating happens inside the injected `api`
 * itself (a non-maintainer identity still gets a 200 with `skippedReason`
 * set, never a 403). 404 only for an unknown project or an unwired API.
 */
async function handleMirrorPassLandingNoteExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassLandingNoteExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass landing-note execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many mirror pass requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  try {
    project = String((JSON.parse(raw) as { project?: unknown }).project ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    const result = await api(project);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(200, result);
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'mirror pass landing-note execute failed',
    });
  }
}

/**
 * The MIRROR PASS landing-note preview endpoint (`GET
 * /api/mirror-pass/landing-note?project=`) — derivation 2/4: a task whose
 * issue is already closed in sync with the board, but never got a comment
 * recording the landing SHA. Same on-demand, degrade-to-null shape as
 * {@link handleMirrorPass}.
 */
async function handleMirrorPassLandingNote(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassLandingNotePreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass landing-note preview unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { landingNote: await api(project) });
  } catch (error) {
    send(200, mirrorPassPreviewFailureBody('landingNote', error));
  }
}

/**
 * The MIRROR PASS drift preview endpoint (`GET /api/mirror-pass/drift?
 * project=`) — derivation 3/4: the project's `README.md` claims (version,
 * third-party package count, internal links) checked against its own tree,
 * no `gh` call involved. Same on-demand, degrade-to-null shape as
 * {@link handleMirrorPass}.
 */
async function handleMirrorPassDrift(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassDriftPreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass drift preview unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { drift: await api(project) });
  } catch (error) {
    send(200, mirrorPassPreviewFailureBody('drift', error));
  }
}

/**
 * The MIRROR PASS drift EXECUTE endpoint (`POST /api/mirror-pass/drift/execute`,
 * body `{project}`) — derivation 3/4's mutating counterpart to
 * {@link handleMirrorPassDrift}. Same shape as
 * {@link handleMirrorPassStaleClaimExecute}: state-changing (files a new `gh
 * issue create` per finding), so CSRF-guarded JSON POST, separately
 * rate-limited, role gating happens inside the injected `api` itself (a
 * non-maintainer identity still gets a 200 with `skippedReason` set, never a
 * 403). Unlike the other three derivations, a finding here can also come
 * back a `duplicate` — a near-identical issue already open — never sent to
 * `gh` at all. 404 only for an unknown project or an unwired API.
 */
async function handleMirrorPassDriftExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassDriftExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass drift execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many mirror pass requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  try {
    project = String((JSON.parse(raw) as { project?: unknown }).project ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    const result = await api(project);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(200, result);
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'mirror pass drift execute failed',
    });
  }
}

/**
 * The MIRROR PASS stale-claim preview endpoint (`GET
 * /api/mirror-pass/stale-claims?project=`) — derivation 4/4: a claimed pool
 * issue whose assignee has gone quiet past the shared stale threshold, so
 * its claim can be freed up for someone else. Same on-demand, degrade-to-
 * null shape as {@link handleMirrorPass}.
 */
async function handleMirrorPassStaleClaim(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassStaleClaimPreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass stale-claim preview unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { staleClaims: await api(project) });
  } catch (error) {
    send(200, mirrorPassPreviewFailureBody('staleClaims', error));
  }
}

/**
 * The MIRROR PASS priority-follow preview endpoint (`GET
 * /api/mirror-pass/priority-follow?project=`) — law 2's GitHub-to-board
 * direction: a maintainer's `priority: <level>` label on the issue that the
 * board's own priority hasn't followed yet. Same on-demand, degrade-to-null
 * shape as {@link handleMirrorPass}.
 */
async function handleMirrorPassPriorityFollow(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassPriorityFollowPreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass priority-follow preview unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'GET') {
    send(405, { error: 'method not allowed' });
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const project = url.searchParams.get('project') ?? '';
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    send(200, { priorityFollow: await api(project) });
  } catch (error) {
    send(200, mirrorPassPreviewFailureBody('priorityFollow', error));
  }
}

/**
 * The MIRROR PASS priority-follow EXECUTE endpoint (`POST
 * /api/mirror-pass/priority-follow/execute`, body `{project}`) — the fifth
 * derivation's mutating counterpart to {@link handleMirrorPassPriorityFollow}.
 * Same shape as {@link handleMirrorPassLandingNoteExecute}: state-changing
 * (writes the board's `priority`/`priority_pinned` columns), so CSRF-guarded
 * JSON POST, separately rate-limited, role gating happens inside the
 * injected `api` itself (a non-maintainer identity still gets a 200 with
 * `skippedReason` set, never a 403). 404 only for an unknown project or an
 * unwired API. Unlike every other mirror-pass execute endpoint, the mutation
 * this one applies never touches GitHub — it is a local store write.
 */
async function handleMirrorPassPriorityFollowExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassPriorityFollowExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass priority-follow execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many mirror pass requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  try {
    project = String((JSON.parse(raw) as { project?: unknown }).project ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    const result = await api(project);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(200, result);
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'mirror pass priority-follow execute failed',
    });
  }
}

/**
 * The MIRROR PASS stale-claim EXECUTE endpoint (`POST
 * /api/mirror-pass/stale-claims/execute`, body `{project}`) — derivation
 * 4/4's mutating counterpart to {@link handleMirrorPassStaleClaim}. Same
 * shape as {@link handleMirrorPassLandingNoteExecute} two derivations over:
 * state-changing (unassigns a stale claim and comments via `gh`), so
 * CSRF-guarded JSON POST, separately rate-limited, role gating happens
 * inside the injected `api` itself (a non-maintainer identity still gets a
 * 200 with `skippedReason` set, never a 403). 404 only for an unknown
 * project or an unwired API.
 */
async function handleMirrorPassStaleClaimExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: MirrorPassStaleClaimExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'mirror pass stale-claim execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many mirror pass requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  try {
    project = String((JSON.parse(raw) as { project?: unknown }).project ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  try {
    const result = await api(project);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(200, result);
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'mirror pass stale-claim execute failed',
    });
  }
}

/** Shared body parser for both report-from-here endpoints — `{regionId,
 *  regionLabel, description, moduleSources, hasScreenshot, action,
 *  projectId, severity?}`. `null` (→ 400) means malformed JSON/body or an
 *  unrecognized `action`. A blank `regionId`/`description`/`projectId` is
 *  deliberately NOT rejected here: `planReportFromHere` is total over those
 *  and already turns a blank field into a reasoned `ReportRejected` plan
 *  rather than a bare error — "always previewed" holds even for a bad
 *  report. `severity` (board web-mtsf3buh-wdvfvv slice 2) is optional and,
 *  if present, must be one of the known `SEVERITIES` — an unrecognized value
 *  is dropped rather than rejecting the whole request, the same
 *  best-effort stance `moduleSources` filtering already takes on its own
 *  entries. */
function parseReportFromHereBody(
  raw: string,
): { capture: ReportRegionCapture; action: ReportAction; projectId: string } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const body = parsed as {
    regionId?: unknown;
    regionLabel?: unknown;
    description?: unknown;
    moduleSources?: unknown;
    hasScreenshot?: unknown;
    action?: unknown;
    projectId?: unknown;
    severity?: unknown;
  };
  const action = typeof body.action === 'string' ? body.action : '';
  if (!isReportAction(action)) return null;
  const moduleSources = Array.isArray(body.moduleSources)
    ? body.moduleSources.filter((source): source is string => typeof source === 'string')
    : [];
  const severity =
    typeof body.severity === 'string' && (SEVERITIES as readonly string[]).includes(body.severity)
      ? (body.severity as Severity)
      : null;
  return {
    capture: {
      regionId: typeof body.regionId === 'string' ? body.regionId : '',
      regionLabel: typeof body.regionLabel === 'string' ? body.regionLabel : '',
      description: typeof body.description === 'string' ? body.description : '',
      moduleSources,
      hasScreenshot: body.hasScreenshot === true,
      severity,
    },
    action,
    projectId: typeof body.projectId === 'string' ? body.projectId : '',
  };
}

/**
 * Report-from-here's preview endpoint (`POST /api/report-from-here`, body
 * `{regionId, regionLabel, description, moduleSources, hasScreenshot,
 * action, projectId, severity?}`). Pure — never touches the store or `gh`:
 * `planReportFromHere` is total over its inputs, so a blank/invalid capture
 * still returns 200 with a `ReportRejected` plan and reasoning rather than a
 * bare error. A POST (not GET) because the capture body — free-form
 * description, module source list — does not fit a query string;
 * CSRF-guarded (`application/json` only) for the same reason every other
 * body-bearing endpoint here is, even though this one never mutates.
 */
async function handleReportFromHere(
  req: IncomingMessage,
  res: ServerResponse,
  api: ReportFromHerePreviewApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'report-from-here unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  const parsed = parseReportFromHereBody(raw);
  if (!parsed) {
    send(400, { error: 'invalid report-from-here request' });
    return;
  }
  send(200, { plan: api(parsed.capture, parsed.action, parsed.projectId) });
}

/**
 * Report-from-here's EXECUTE endpoint (`POST /api/report-from-here/execute`,
 * same body as {@link handleReportFromHere}). State-changing when the judged
 * plan resolves — files a `gh issue create` upstream or creates a board
 * task — so it is CSRF-guarded like the preview and separately rate-limited,
 * same heavier-than-a-quota-spend reasoning as `handleIssueTriageExecute`. A
 * rejected plan still returns 200 (nothing applied — `taskCreated: false`,
 * empty `commandResults`); the caller distinguishes "nothing happened
 * because the capture was invalid" from a hard error via the returned plan's
 * `ok` field, not the HTTP status.
 */
async function handleReportFromHereExecute(
  req: IncomingMessage,
  res: ServerResponse,
  api: ReportFromHereExecuteApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'report-from-here execute unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many report-from-here requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  const parsed = parseReportFromHereBody(raw);
  if (!parsed) {
    send(400, { error: 'invalid report-from-here request' });
    return;
  }
  try {
    send(200, await api(parsed.capture, parsed.action, parsed.projectId));
  } catch (error) {
    send(500, {
      error: error instanceof Error ? error.message : 'report-from-here execute failed',
    });
  }
}

/**
 * Shared handler for project-scoped write actions taking `{id}` — remove
 * (`POST /api/project/delete`), start-over telemetry reset
 * (`POST /api/project/reset`), and the SOUL evolution loop's B5-closure
 * actions: ratify the current text (`POST /api/project/soul-reviewed`),
 * apply a pending proposal (`POST /api/project/soul-ratify`), dismiss a
 * pending proposal (`POST /api/project/soul-dismiss`), and undo the last
 * ratification (`POST /api/project/soul-unratify`, the un-ratify affordance,
 * board web-mswqemor-ab3jsu). State-changing writes, so they require
 * `application/json` (CSRF guard). None of these ever touch the project's
 * folder or git backup; reset also keeps the project row, board, and search
 * index.
 */
async function handleProjectAction(
  req: IncomingMessage,
  res: ServerResponse,
  api: DeleteProjectApi | undefined,
  headers: Record<string, string>,
  resultKey: 'removed' | 'reset' | 'reviewed' | 'ratified' | 'dismissed' | 'unratified',
  unavailable: string,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: unavailable });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let id: string;
  try {
    id = String((JSON.parse(raw) as { id?: unknown }).id ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (id.length === 0) {
    send(400, { error: 'a project id is required' });
    return;
  }
  const ok = api(id);
  send(ok ? 200 : 404, { [resultKey]: ok, id });
}

/**
 * The fleet-wide wisdom proposal's ratify/dismiss actions (`POST
 * /api/fleet/wisdom-ratify`, `POST /api/fleet/wisdom-dismiss`, board
 * web-msnt26xe-pc4pzp) — the fleet-scoped counterpart to
 * `handleProjectAction`'s SOUL ratify/dismiss, minus the `{id}` body: there
 * is exactly one pending wisdom proposal for the whole fleet, not one per
 * project, so there is nothing to select. Still a CSRF-guarded JSON POST
 * like every other state-changing write here.
 */
async function handleFleetWisdomAction(
  req: IncomingMessage,
  res: ServerResponse,
  api: FleetWisdomActionApi | undefined,
  headers: Record<string, string>,
  resultKey: 'ratified' | 'dismissed',
  unavailable: string,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: unavailable });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  const ok = api();
  send(ok ? 200 : 404, { [resultKey]: ok });
}

/**
 * The SOUL editor entry's submit action (`POST /api/project/soul-propose`
 * `{id,text}`) — board web-mswqemor-ab3jsu. Records a hand-written SOUL
 * proposal the operator typed directly, landing in the exact same pending
 * slot (and ratify/dismiss flow) an automated post-flight proposal uses.
 * State-changing write, so it is a CSRF-guarded JSON POST like every other
 * write action here.
 */
async function handleSoulPropose(
  req: IncomingMessage,
  res: ServerResponse,
  api: SoulProposeApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
    res.end(JSON.stringify(body));
  };
  if (!api) {
    send(404, { error: 'soul-propose unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let id: string;
  let text: string;
  try {
    const body = JSON.parse(raw) as { id?: unknown; text?: unknown };
    id = String(body.id ?? '');
    text = String(body.text ?? '').trim();
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (id.length === 0 || text.length === 0) {
    send(400, { error: 'a project id and SOUL text are required' });
    return;
  }
  if (text.length > MAX_SOUL_TEXT_CHARS) {
    send(400, { error: `SOUL text must be ${MAX_SOUL_TEXT_CHARS} characters or fewer` });
    return;
  }
  const ok = api(id, text);
  send(ok ? 200 : 404, { proposed: ok, id });
}

/**
 * The INBOX message box (`POST /api/inbox/add` `{project,message}`) — drops a
 * timestamped note into the project's `INBOX/` folder, the same folder every
 * firing already reads fresh (packages/engine/src/inbox.ts). State-changing
 * write (a real file on disk), so it is a CSRF-guarded JSON POST like every
 * other write action here.
 */
async function handleInboxAdd(
  req: IncomingMessage,
  res: ServerResponse,
  api: InboxAddApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'inbox unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  let message: string;
  try {
    const body = JSON.parse(raw) as { project?: unknown; message?: unknown };
    project = String(body.project ?? '');
    message = String(body.message ?? '').trim();
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0 || message.length === 0) {
    send(400, { error: 'a project id and a message are required' });
    return;
  }
  if (message.length > MAX_INBOX_MESSAGE_CHARS) {
    send(400, { error: `message must be ${MAX_INBOX_MESSAGE_CHARS} characters or fewer` });
    return;
  }
  try {
    const result = await api(project, message);
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(200, result);
  } catch (error) {
    send(500, { ok: false, error: error instanceof Error ? error.message : 'inbox add failed' });
  }
}

/**
 * The docs editor's save (`POST /api/docs/write` `{project,path,content}`,
 * epic 0023 "the docs reader" slice 3, board web-mtywp7to-rbebh4): the
 * guarded endpoint `flight/docs-write.ts`'s pure `planDocsWrite` and
 * `docs/write.ts`'s `createDocsWriteApi` were built for. State-changing
 * write (a real file on disk), so it is a CSRF-guarded JSON POST like every
 * other write here, separately rate-limited (a real file write is heavier
 * than a quota spend, same reasoning RELEASE's limiter documents). The
 * acting author is resolved server-side via `identity` — never trusted from
 * the request body, per `flight/docs-write.ts`'s own contract — and
 * degrades to a generic label on a fully-local project where no GitHub
 * identity resolves (`social-identity.ts`'s documented common case). The
 * split-preview editor (`web/features/docs-viewer.ts`'s Edit toggle) is the
 * caller this guarded surface was built for.
 */
async function handleDocsWrite(
  req: IncomingMessage,
  res: ServerResponse,
  api: DocsWriteApi | undefined,
  identity: SocialIdentityApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'docs write unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  if (!limiter.allow(clientKey(req), Date.now())) {
    send(429, { error: 'Too many docs-write requests — slow down and try again shortly.' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_DOCS_WRITE_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let project: string;
  let path: string;
  let content: string;
  try {
    const body = JSON.parse(raw) as { project?: unknown; path?: unknown; content?: unknown };
    project = String(body.project ?? '');
    path = String(body.path ?? '');
    content = String(body.content ?? '');
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }
  if (project.length === 0 || path.length === 0) {
    send(400, { error: 'a project id and a file path are required' });
    return;
  }
  if (content.length > MAX_DOCS_WRITE_CONTENT_CHARS) {
    send(400, { error: `content must be ${MAX_DOCS_WRITE_CONTENT_CHARS} characters or fewer` });
    return;
  }
  try {
    const author = (await identity?.())?.login ?? 'the operator';
    const result = await api(project, path, content, author, 'docs-reader');
    if (!result) {
      send(404, { error: 'unknown project' });
      return;
    }
    send(result.ok ? 200 : 400, result);
  } catch (error) {
    send(500, { ok: false, error: error instanceof Error ? error.message : 'docs write failed' });
  }
}

/**
 * Task-board endpoints (`POST /api/task/create` `{project,title,severity?,dimension?}`,
 * `POST /api/task/status` `{id,status}`). State-changing writes → CSRF-guarded
 * JSON POSTs; invalid values are refused by the store's CHECK constraints and
 * surface as `{ok:false}` + 400, never a crash.
 */
async function handleTasks(
  req: IncomingMessage,
  res: ServerResponse,
  api: TasksApi | undefined,
  headers: Record<string, string>,
  action: 'create' | 'status' | 'focus' | 'reorder' | 'unpin' | 'delete',
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) {
    send(404, { error: 'tasks unavailable' });
    return;
  }
  if ((req.method ?? 'GET') !== 'POST') {
    send(405, { error: 'method not allowed' });
    return;
  }
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) {
    send(415, { error: 'Content-Type must be application/json' });
    return;
  }
  let raw: string;
  try {
    raw = await readBody(req, MAX_BODY_BYTES);
  } catch {
    send(413, { error: 'request body too large' });
    return;
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    send(400, { error: 'invalid JSON' });
    return;
  }

  if (action === 'create') {
    const project = String(body['project'] ?? '');
    const title = String(body['title'] ?? '').trim();
    if (project.length === 0 || title.length === 0) {
      send(400, { error: 'a project id and a task title are required' });
      return;
    }
    if (title.length > MAX_TASK_TITLE_CHARS) {
      send(400, { error: `title must be ${MAX_TASK_TITLE_CHARS} characters or fewer` });
      return;
    }
    const ok = api.create({
      project,
      title,
      severity: typeof body['severity'] === 'string' ? body['severity'] : null,
      dimension: typeof body['dimension'] === 'string' ? body['dimension'] : null,
    });
    send(ok ? 200 : 400, { ok });
    return;
  }

  if (action === 'focus') {
    const id = String(body['id'] ?? '');
    if (id.length === 0 || typeof body['focus'] !== 'boolean') {
      send(400, { error: 'a task id and a boolean focus are required' });
      return;
    }
    const ok = api.setFocus(id, body['focus']);
    send(ok ? 200 : 400, { ok });
    return;
  }

  if (action === 'delete') {
    const id = String(body['id'] ?? '');
    if (id.length === 0) {
      send(400, { error: 'a task id is required' });
      return;
    }
    const ok = api.remove(id);
    send(ok ? 200 : 404, { ok });
    return;
  }

  if (action === 'reorder' || action === 'unpin') {
    const project = String(body['project'] ?? '');
    const ids = Array.isArray(body['ids'])
      ? (body['ids'] as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
    if (project.length === 0 || ids.length === 0) {
      send(400, { error: 'a project id and an ordered ids array are required' });
      return;
    }
    if (ids.length > MAX_REORDER_IDS) {
      send(400, { error: `at most ${MAX_REORDER_IDS} ids may be reordered at once` });
      return;
    }
    // `unpin` is reorder's inverse (pins were one-way since v16): same body
    // shape and caps, but it only clears the operator-pin flag — priority
    // itself is untouched, so the next takeoff triage re-ranks naturally.
    const ok = action === 'unpin' ? api.unpin(project, ids) : api.reorder(project, ids);
    send(ok ? 200 : 400, { ok });
    return;
  }

  const id = String(body['id'] ?? '');
  const status = String(body['status'] ?? '');
  if (id.length === 0 || status.length === 0) {
    send(400, { error: 'a task id and a status are required' });
    return;
  }
  const ok = api.setStatus(id, status);
  send(ok ? 200 : 400, { ok });
}

/**
 * The dashboard HTTP server: security headers on every response, a DNS-rebind
 * Host guard, the pure router for reads, and the connection endpoint for the
 * connect screen. Bound to loopback by the entry point — never exposed off-machine
 * (confidentiality; MASTER-PLAN §9). Injected deps keep it trivially testable.
 */
export function createServer(deps: ServerDeps = {}): Server {
  // Shared by both ask endpoints (below) so a client can't dodge the cap by
  // alternating between them — one budget per client, not one per route.
  const askLimiter = createRateLimiter(ASK_RATE_LIMIT, ASK_RATE_WINDOW_MS);
  // Shared by /api/fly, /api/fly/stop, and /api/fly/pause so a client can't
  // dodge the cap by alternating between them.
  const flyLimiter = createRateLimiter(FLY_RATE_LIMIT, FLY_RATE_WINDOW_MS);
  const sampleLimiter = createRateLimiter(SAMPLE_RATE_LIMIT, SAMPLE_RATE_WINDOW_MS);
  const shelfLimiter = createRateLimiter(SHELF_RATE_LIMIT, SHELF_RATE_WINDOW_MS);
  const landingLimiter = createRateLimiter(LANDING_RATE_LIMIT, LANDING_RATE_WINDOW_MS);
  const releaseLimiter = createRateLimiter(RELEASE_RATE_LIMIT, RELEASE_RATE_WINDOW_MS);
  const versionRestoreLimiter = createRateLimiter(
    VERSION_RESTORE_RATE_LIMIT,
    VERSION_RESTORE_RATE_WINDOW_MS,
  );
  const prReviewLimiter = createRateLimiter(PR_REVIEW_RATE_LIMIT, PR_REVIEW_RATE_WINDOW_MS);
  const poolClientLimiter = createRateLimiter(POOL_CLIENT_RATE_LIMIT, POOL_CLIENT_RATE_WINDOW_MS);
  const giveBackLimiter = createRateLimiter(GIVE_BACK_RATE_LIMIT, GIVE_BACK_RATE_WINDOW_MS);
  // Apart, so that pressing for recommendations never holds up turning them off.
  const autonomyLimiter = createRateLimiter(AUTONOMY_RATE_LIMIT, AUTONOMY_RATE_WINDOW_MS);
  const recommendLimiter = createRateLimiter(AUTONOMY_RATE_LIMIT, AUTONOMY_RATE_WINDOW_MS);
  const ownRulesLimiter = createRateLimiter(OWN_RULES_RATE_LIMIT, OWN_RULES_RATE_WINDOW_MS);
  const contributionLimiter = createRateLimiter(
    CONTRIBUTION_RATE_LIMIT,
    CONTRIBUTION_RATE_WINDOW_MS,
  );
  const issueTriageLimiter = createRateLimiter(
    ISSUE_TRIAGE_RATE_LIMIT,
    ISSUE_TRIAGE_RATE_WINDOW_MS,
  );
  const discussionsTriageLimiter = createRateLimiter(
    DISCUSSIONS_TRIAGE_RATE_LIMIT,
    DISCUSSIONS_TRIAGE_RATE_WINDOW_MS,
  );
  const mirrorPassExecuteLimiter = createRateLimiter(
    MIRROR_PASS_EXECUTE_RATE_LIMIT,
    MIRROR_PASS_EXECUTE_RATE_WINDOW_MS,
  );
  const mirrorPassLandingNoteExecuteLimiter = createRateLimiter(
    MIRROR_PASS_LANDING_NOTE_EXECUTE_RATE_LIMIT,
    MIRROR_PASS_LANDING_NOTE_EXECUTE_RATE_WINDOW_MS,
  );
  const mirrorPassStaleClaimExecuteLimiter = createRateLimiter(
    MIRROR_PASS_STALE_CLAIM_EXECUTE_RATE_LIMIT,
    MIRROR_PASS_STALE_CLAIM_EXECUTE_RATE_WINDOW_MS,
  );
  const mirrorPassDriftExecuteLimiter = createRateLimiter(
    MIRROR_PASS_DRIFT_EXECUTE_RATE_LIMIT,
    MIRROR_PASS_DRIFT_EXECUTE_RATE_WINDOW_MS,
  );
  const mirrorPassPriorityFollowExecuteLimiter = createRateLimiter(
    MIRROR_PASS_PRIORITY_FOLLOW_EXECUTE_RATE_LIMIT,
    MIRROR_PASS_PRIORITY_FOLLOW_EXECUTE_RATE_WINDOW_MS,
  );
  const routingConsoleRouteLimiter = createRateLimiter(
    ROUTING_CONSOLE_ROUTE_RATE_LIMIT,
    ROUTING_CONSOLE_ROUTE_RATE_WINDOW_MS,
  );
  const reportFromHereLimiter = createRateLimiter(
    REPORT_FROM_HERE_RATE_LIMIT,
    REPORT_FROM_HERE_RATE_WINDOW_MS,
  );
  const reportComposeLimiter = createRateLimiter(
    REPORT_COMPOSE_RATE_LIMIT,
    REPORT_COMPOSE_RATE_WINDOW_MS,
  );
  const reportComposeTasksLimiter = createRateLimiter(
    REPORT_COMPOSE_TASKS_RATE_LIMIT,
    REPORT_COMPOSE_TASKS_RATE_WINDOW_MS,
  );
  const githubSyncLimiter = createRateLimiter(GITHUB_SYNC_RATE_LIMIT, GITHUB_SYNC_RATE_WINDOW_MS);
  const githubIssueLimiter = createRateLimiter(
    GITHUB_ISSUE_RATE_LIMIT,
    GITHUB_ISSUE_RATE_WINDOW_MS,
  );
  const githubPrLimiter = createRateLimiter(GITHUB_PR_RATE_LIMIT, GITHUB_PR_RATE_WINDOW_MS);
  const ghLtsLimiter = createRateLimiter(GH_LTS_RATE_LIMIT, GH_LTS_RATE_WINDOW_MS);
  const controlLimiter = createRateLimiter(CONTROL_RATE_LIMIT, CONTROL_RATE_WINDOW_MS);
  const docsWriteLimiter = createRateLimiter(DOCS_WRITE_RATE_LIMIT, DOCS_WRITE_RATE_WINDOW_MS);
  return createHttpServer((req, res) => {
    const headers = securityHeaders();

    if (!isAllowedHost(req.headers.host)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
      res.end('forbidden host');
      return;
    }

    if (isCrossSiteWrite(req)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...headers });
      res.end('forbidden origin');
      return;
    }

    const path = (req.url ?? '/').split('?')[0] ?? '/';

    if (path === '/api/stream' && deps.readState) {
      handleStream(req, res, deps.readState, headers);
      return;
    }

    if (path === '/api/fly' || path === '/api/fly/stop' || path === '/api/fly/pause') {
      const action: FlightAction = path.endsWith('/stop')
        ? 'stop'
        : path.endsWith('/pause')
          ? 'pause'
          : 'root';
      void handleFly(req, res, deps.flight, headers, action, flyLimiter);
      return;
    }

    if (path === '/api/fleet') {
      void handleFleetLaunch(req, res, deps.fleetLaunch, headers, flyLimiter);
      return;
    }

    if (path === '/api/lucky') {
      void handleLucky(req, res, deps.lucky, headers);
      return;
    }

    if (path === '/api/search') {
      handleSearch(req, res, deps.search, headers);
      return;
    }

    if (path === '/api/firings') {
      handleFiringsPage(req, res, deps.firingsPage, headers);
      return;
    }

    if (path === '/api/plan') {
      handlePlanRead(req, res, deps.plan, headers);
      return;
    }

    if (path === '/api/plan/publish') {
      void handlePlanPublish(req, res, deps.plan, headers);
      return;
    }

    if (path === '/api/pipeline') {
      handlePipelinePanel(req, res, deps.pipelinePanel, headers);
      return;
    }

    if (path === '/api/firing-activity') {
      handleFiringActivity(req, res, deps.firingActivity, headers);
      return;
    }

    if (path === '/api/firing-diff') {
      void handleFiringDiff(req, res, deps.firingDiff, headers);
      return;
    }

    if (path === '/api/flightlog') {
      handleFlightLog(req, res, deps.flightLog, headers);
      return;
    }

    if (path === '/api/landing') {
      void handleLanding(req, res, deps.landing, headers, deps.socialDebrief);
      return;
    }

    if (path === '/api/landing/execute') {
      void handleLandingExecute(req, res, deps.landingExecute, headers, landingLimiter);
      return;
    }

    if (path === '/api/landing/job') {
      handleLandingJob(req, res, deps.landingJob, headers);
      return;
    }

    if (path === '/api/round') {
      void handleRound(req, res, deps.round, headers);
      return;
    }

    if (path === '/api/backlog') {
      void handleBacklog(req, res, deps.backlog, headers);
      return;
    }

    if (path === '/api/coordination') {
      void handleCoordination(req, res, deps.coordination, headers);
      return;
    }

    if (path === '/api/release') {
      void handleRelease(req, res, deps.release, headers);
      return;
    }

    if (path === '/api/update-check') {
      void handleUpdateCheck(req, res, deps.updateCheck, headers);
      return;
    }
    if (path === '/api/update/execute') {
      void handleUpdateExecute(req, res, deps.updateExecute, headers, releaseLimiter);
      return;
    }
    if (path === '/api/release/execute') {
      void handleReleaseExecute(req, res, deps.releaseExecute, headers, releaseLimiter);
      return;
    }

    if (path === '/api/github-sync/execute') {
      void handleGithubSyncExecute(req, res, deps.githubSyncExecute, headers, githubSyncLimiter);
      return;
    }

    if (path === '/api/github-issue/execute') {
      void handleGithubIssueExecute(req, res, deps.githubIssueExecute, headers, githubIssueLimiter);
      return;
    }

    if (path === '/api/github-pr/execute') {
      void handleGithubPrExecute(req, res, deps.githubPrExecute, headers, githubPrLimiter);
      return;
    }

    if (path === '/api/pr-review') {
      void handlePrReview(req, res, deps.prReview, headers);
      return;
    }

    if (path === '/api/pr-review/execute') {
      void handlePrReviewExecute(req, res, deps.prReviewExecute, headers, prReviewLimiter);
      return;
    }

    if (path === '/api/pr-review/human-merge') {
      void handleHumanMerge(req, res, deps.humanMerge, headers, prReviewLimiter);
      return;
    }

    if (path === '/api/pr-review/update-branch') {
      void handleUpdateBranch(req, res, deps.updateBranch, headers, prReviewLimiter);
      return;
    }

    if (path === '/api/pr-review/rerun-checks') {
      void handleRerunChecks(req, res, deps.rerunChecks, headers, prReviewLimiter);
      return;
    }

    if (path === '/api/pr-review/diagnose') {
      void handleCheckDiagnosis(req, res, deps.checkDiagnosis, headers);
      return;
    }

    if (path === '/api/issue-triage') {
      void handleIssueTriage(req, res, deps.issueTriage, headers);
      return;
    }

    if (path === '/api/issue-triage/execute') {
      void handleIssueTriageExecute(req, res, deps.issueTriageExecute, headers, issueTriageLimiter);
      return;
    }

    if (path === '/api/discussions-triage') {
      void handleDiscussionsTriage(req, res, deps.discussionsTriage, headers);
      return;
    }

    if (path === '/api/discussions-triage/execute') {
      void handleDiscussionsTriageExecute(
        req,
        res,
        deps.discussionsTriageExecute,
        headers,
        discussionsTriageLimiter,
      );
      return;
    }

    if (path === '/api/mirror-pass') {
      void handleMirrorPass(req, res, deps.mirrorPass, headers);
      return;
    }

    if (path === '/api/mirror-pass/execute') {
      void handleMirrorPassExecute(
        req,
        res,
        deps.mirrorPassExecute,
        headers,
        mirrorPassExecuteLimiter,
      );
      return;
    }

    if (path === '/api/mirror-pass/landing-note/execute') {
      void handleMirrorPassLandingNoteExecute(
        req,
        res,
        deps.mirrorPassLandingNoteExecute,
        headers,
        mirrorPassLandingNoteExecuteLimiter,
      );
      return;
    }

    if (path === '/api/mirror-pass/landing-note') {
      void handleMirrorPassLandingNote(req, res, deps.mirrorPassLandingNote, headers);
      return;
    }

    if (path === '/api/mirror-pass/drift/execute') {
      void handleMirrorPassDriftExecute(
        req,
        res,
        deps.mirrorPassDriftExecute,
        headers,
        mirrorPassDriftExecuteLimiter,
      );
      return;
    }

    if (path === '/api/mirror-pass/drift') {
      void handleMirrorPassDrift(req, res, deps.mirrorPassDrift, headers);
      return;
    }

    if (path === '/api/mirror-pass/stale-claims/execute') {
      void handleMirrorPassStaleClaimExecute(
        req,
        res,
        deps.mirrorPassStaleClaimExecute,
        headers,
        mirrorPassStaleClaimExecuteLimiter,
      );
      return;
    }

    if (path === '/api/mirror-pass/stale-claims') {
      void handleMirrorPassStaleClaim(req, res, deps.mirrorPassStaleClaim, headers);
      return;
    }

    if (path === '/api/mirror-pass/priority-follow/execute') {
      void handleMirrorPassPriorityFollowExecute(
        req,
        res,
        deps.mirrorPassPriorityFollowExecute,
        headers,
        mirrorPassPriorityFollowExecuteLimiter,
      );
      return;
    }

    if (path === '/api/mirror-pass/priority-follow') {
      void handleMirrorPassPriorityFollow(req, res, deps.mirrorPassPriorityFollow, headers);
      return;
    }

    if (path === '/api/pool-client') {
      void handlePoolClient(req, res, deps.poolClient, headers);
      return;
    }

    if (path === '/api/pool-client/execute') {
      void handlePoolClientExecute(req, res, deps.poolClientExecute, headers, poolClientLimiter);
      return;
    }

    if (path === '/api/shelf') {
      handleShelf(req, res, deps.shelf, headers);
      return;
    }

    if (path === '/api/shelf/file') {
      handleShelfFile(req, res, deps.shelf, headers);
      return;
    }

    if (path === '/api/shelf/verdict') {
      void handleShelfVerdict(req, res, deps.shelf, headers, shelfLimiter);
      return;
    }

    if (path === '/api/give-back') {
      void handleGiveBack(req, res, deps.giveBack, headers, giveBackLimiter);
      return;
    }

    if (path === '/api/give-back/fly') {
      void handleGiveBackFly(req, res, deps.giveBack, headers, giveBackLimiter);
      return;
    }

    if (path === '/api/autonomy') {
      void handleAutonomy(req, res, deps.autonomy, headers, autonomyLimiter);
      return;
    }

    if (path === '/api/autonomy/recommend') {
      void handleRecommend(req, res, deps.autonomy, headers, recommendLimiter);
      return;
    }

    if (path === '/api/contributor-issues') {
      void handleContributorIssueList(req, res, deps.contributorIssueList, headers);
      return;
    }

    if (path === '/api/publicity') {
      void handlePublicity(req, res, deps.publicity, headers);
      return;
    }

    if (path === '/api/social-identity') {
      void handleSocialIdentity(req, res, deps.socialIdentity, headers);
      return;
    }

    if (path === '/api/collaboration') {
      void handleCollaboration(req, res, deps.collaboration, headers);
      return;
    }

    if (path === '/api/routing-console') {
      void handleRoutingConsole(req, res, deps.routingConsole, headers);
      return;
    }

    if (path === '/api/routing-console/route') {
      void handleRoutingConsoleRoute(
        req,
        res,
        deps.routingConsoleRoute,
        headers,
        routingConsoleRouteLimiter,
      );
      return;
    }

    if (path === '/api/benchmark') {
      void handleBenchmark(req, res, deps.benchmark, headers);
      return;
    }

    if (path === '/api/versions') {
      void handleVersions(req, res, deps.versions, headers);
      return;
    }

    if (path === '/api/versions/diff') {
      void handleVersionDiff(req, res, deps.versionDiff, headers);
      return;
    }

    if (path === '/api/versions/restore') {
      void handleVersionRestore(req, res, deps.versionRestore, headers, versionRestoreLimiter);
      return;
    }

    if (path === '/api/whats-new') {
      void handleWhatsNew(req, res, deps.whatsNew, headers);
      return;
    }

    if (path === '/api/usage-limit') {
      void handleUsageLimit(req, res, deps.usageLimit, headers, deps.paceFacts);
      return;
    }

    if (path === '/api/contribution/choices') {
      void handleContributionChoices(req, res, deps.prepareContribution, headers);
      return;
    }

    if (Object.hasOwn(TARGET_READS, path)) {
      void handleTargetRead(req, res, deps.prepareContribution, headers, contributionLimiter);
      return;
    }

    if (path === '/api/contribution/prepare') {
      void handlePrepareContribution(
        req,
        res,
        deps.prepareContribution,
        headers,
        contributionLimiter,
      );
      return;
    }

    if (path === '/api/own-rules') {
      void handleOwnRules(req, res, deps.ownRules, headers, ownRulesLimiter);
      return;
    }

    if (path === '/api/ci-status') {
      void handleCiStatus(req, res, deps.ciStatus, headers);
      return;
    }

    if (path === '/api/donations') {
      void handleDonations(req, res, deps.donations, headers);
      return;
    }

    if (path === '/api/report-from-here') {
      void handleReportFromHere(req, res, deps.reportFromHere, headers);
      return;
    }

    if (path === '/api/report-from-here/execute') {
      void handleReportFromHereExecute(
        req,
        res,
        deps.reportFromHereExecute,
        headers,
        reportFromHereLimiter,
      );
      return;
    }

    if (path === '/api/report/compose') {
      void handleReportCompose(req, res, deps.reportCompose, headers, reportComposeLimiter);
      return;
    }

    if (path === '/api/report/compose-tasks') {
      void handleReportComposeTasks(
        req,
        res,
        deps.reportComposeTasks,
        headers,
        reportComposeTasksLimiter,
      );
      return;
    }

    if (path === '/api/control/execute') {
      void handleControlExecute(req, res, deps.controlExecute, headers, controlLimiter);
      return;
    }

    if (path === '/api/docs') {
      handleDocs(req, res, { list: deps.docsList, read: deps.docRead }, headers, 'list');
      return;
    }

    if (path === '/api/file') {
      handleDocs(
        req,
        res,
        {
          list: deps.docsList,
          read: deps.docRead,
          touchedAt: deps.docTouchedAt,
          brokenLinks: deps.docBrokenLinks,
          linksHere: deps.docLinksHere,
        },
        headers,
        'read',
      );
      return;
    }

    if (path === '/api/docs/write') {
      void handleDocsWrite(
        req,
        res,
        deps.docsWrite,
        deps.socialIdentity,
        headers,
        docsWriteLimiter,
      );
      return;
    }

    if (path === '/api/browse-folder') {
      handleBrowseFolder(req, res, deps.browseFolder, headers);
      return;
    }

    if (path === '/api/project/delete') {
      void handleProjectAction(
        req,
        res,
        deps.deleteProject,
        headers,
        'removed',
        'delete unavailable',
      );
      return;
    }

    if (path === '/api/project/reset') {
      void handleProjectAction(req, res, deps.resetProject, headers, 'reset', 'reset unavailable');
      return;
    }

    if (path === '/api/project/soul-reviewed') {
      void handleProjectAction(
        req,
        res,
        deps.markSoulReviewed,
        headers,
        'reviewed',
        'soul-reviewed unavailable',
      );
      return;
    }

    if (path === '/api/project/soul-propose') {
      void handleSoulPropose(req, res, deps.proposeSoulAmendment, headers);
      return;
    }

    if (path === '/api/project/soul-ratify') {
      void handleProjectAction(
        req,
        res,
        deps.ratifySoulAmendment,
        headers,
        'ratified',
        'soul-ratify unavailable',
      );
      return;
    }

    if (path === '/api/project/soul-dismiss') {
      void handleProjectAction(
        req,
        res,
        deps.dismissSoulProposal,
        headers,
        'dismissed',
        'soul-dismiss unavailable',
      );
      return;
    }

    if (path === '/api/project/soul-unratify') {
      void handleProjectAction(
        req,
        res,
        deps.unratifySoulAmendment,
        headers,
        'unratified',
        'soul-unratify unavailable',
      );
      return;
    }

    if (path === '/api/fleet/wisdom-ratify') {
      void handleFleetWisdomAction(
        req,
        res,
        deps.ratifyFleetWisdom,
        headers,
        'ratified',
        'fleet wisdom-ratify unavailable',
      );
      return;
    }

    if (path === '/api/fleet/wisdom-dismiss') {
      void handleFleetWisdomAction(
        req,
        res,
        deps.dismissFleetWisdom,
        headers,
        'dismissed',
        'fleet wisdom-dismiss unavailable',
      );
      return;
    }

    if (path === '/api/inbox/add') {
      void handleInboxAdd(req, res, deps.inboxAdd, headers);
      return;
    }

    if (path === '/api/ask/stream') {
      void handleAskStream(req, res, deps.askStream, headers, askLimiter);
      return;
    }

    if (path === '/api/ask') {
      void handleAsk(req, res, deps.ask, headers, askLimiter);
      return;
    }

    if (path.startsWith('/api/task/')) {
      const action = path.slice('/api/task/'.length);
      if (
        action === 'create' ||
        action === 'status' ||
        action === 'focus' ||
        action === 'reorder' ||
        action === 'unpin' ||
        action === 'delete'
      ) {
        void handleTasks(req, res, deps.tasks, headers, action);
        return;
      }
    }

    if (
      path === '/api/connection' ||
      path === '/api/connection/login' ||
      path === '/api/connection/test'
    ) {
      const action: ConnectionAction = path.endsWith('/login')
        ? 'login'
        : path.endsWith('/test')
          ? 'test'
          : 'status';
      void handleConnection(req, res, deps.connection, headers, action);
      return;
    }

    if (path === '/api/onboarding/contributions') {
      void handleOnboardingContributions(req, res, deps.onboarding, headers);
      return;
    }

    if (path === '/api/onboarding/workshops') {
      handleOnboardingWorkshops(req, res, deps.onboarding, headers);
      return;
    }

    if (path === '/api/onboarding/sample') {
      void handleOnboardingSample(req, res, deps.onboarding, headers, sampleLimiter);
      return;
    }

    if (path === '/api/connection/gh') {
      void handleGhStatus(req, res, deps.gh, headers);
      return;
    }

    if (path.startsWith('/api/connection/gh/')) {
      // Epic 0029 slice 2: login / switch / logout, each a terminal launch.
      const kind = path.slice('/api/connection/gh/'.length);
      if (isGhAuthKind(kind)) {
        void handleGhAuth(req, res, deps.gh, headers, kind);
        return;
      }
    }

    if (path === '/api/connection/gh-lts') {
      void handleGhLts(req, res, deps.ghLts, headers, ghLtsLimiter);
      return;
    }

    const response = handleRoute(path, deps);
    res.writeHead(response.status, { 'Content-Type': response.contentType, ...headers });
    res.end(response.body);
  });
}
