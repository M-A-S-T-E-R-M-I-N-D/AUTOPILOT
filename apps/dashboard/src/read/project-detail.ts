// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * On-demand, single-project reads: firing drill-downs (activity trace, diff,
 * flight log tail, "load more" firings page), the LANDING/ROUND/RELEASE/BACKLOG
 * previews, and the ask-your-project retrieval context (search, docs, project
 * map, live state). None of this feeds the polled `/api/state` gather in
 * ./source.ts — each function here opens its own store handle on demand and
 * degrades to an honest empty/null result on any failure, the same read-only
 * contract as the rest of read/.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  openStore,
  listProjects,
  getIndexMeta,
  firingStats,
  activityEventsForFiring,
  firingCommitRef,
  recentTasks,
  queuedTaskCount,
  latestSocialDebriefEvent,
  SqliteSearchStore,
  type Store,
  type SearchHit,
} from '@autopilot/store';
import { localLinkPaths } from '@autopilot/docs-links';
import { FLIGHT_BRANCH } from '@autopilot/onboarding';
import {
  GitVcs,
  planRelease,
  fenceTitle,
  type DiffStat,
  type CommitWithFiles,
  type ReleasePlan,
  type LandingOverlapWarning,
} from '@autopilot/engine';
import { gatherLandingOverlaps } from '../landing/overlap.js';
import { gatherLaneHalfSteps, type LaneHalfStepWarning } from '../landing/lane-half-step.js';
import { liveFiring, type ActivityEntry, type FlightEntry } from './fleet.js';
import { tailFlightLog } from './flightlog.js';
import { deriveFlyProjectId, flightLogFileName } from '../flight/lock.js';
import { deriveWorktreePlan } from '../flight/worktree.js';
import { findReconciliationCandidates, type ReconciliationCandidate } from './reconcile.js';
import { buildFleetDigest } from '../flight/fleet-digest.js';
import {
  parseSocialFlightDebrief,
  type SocialFlightDebrief,
} from '../flight/social-flight-debrief.js';
import {
  FLIGHT_LOG_PAGE_SIZE,
  mapFlightEntries,
  mapTaskEntries,
  parseActivities,
  parseActivityRows,
  parseLanguages,
  parseTopDirs,
  parseHotFiles,
  unpricedFiringCount,
} from './source.js';

export interface FiringsPage {
  readonly entries: readonly FlightEntry[];
  readonly hasMore: boolean;
}

/**
 * One older page of a project's flight log (web-msnf2heh-2znbbu): `/api/firings`
 * "Load more" past the `FLIGHT_LOG_PAGE_SIZE` window baked into `/api/state`.
 * Returns null for an unknown project or a missing/unreadable store — same
 * honest-degrade contract as {@link readFleetFromStore}.
 */
export function readFiringsPage(
  dbPath: string,
  projectId: string,
  offset: number,
): FiringsPage | null {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const p = listProjects(store.db).find((x) => x.id === projectId);
    if (!p) return null;
    // Same "fetch one extra row" hasMore trick as gather() — no COUNT query.
    const page = mapFlightEntries(store.db, p.id, FLIGHT_LOG_PAGE_SIZE + 1, offset);
    return {
      entries: page.slice(0, FLIGHT_LOG_PAGE_SIZE),
      hasMore: page.length > FLIGHT_LOG_PAGE_SIZE,
    };
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

export interface FiringActivityPage {
  readonly entries: readonly ActivityEntry[];
}

/**
 * One firing's COMPLETE activity trace, on demand (`/api/firing-activity`) —
 * the Firing Replay viewer's first slice (viz research, docs/RESEARCH-LIBRARY.md
 * "Agent observability & visualization"). `/api/state`'s own activity feed
 * caps at the newest N events project-wide ({@link recentActivityEvents}'s
 * default `limit`), so the per-firing drill-down for anything but the most
 * recent firing(s) can render truncated or empty even though the full trace
 * is durably stored. This reads it directly by firing id, uncapped. Returns
 * null for an unknown project or a missing/unreadable store — same
 * honest-degrade contract as {@link readFiringsPage}.
 */
export function readFiringActivity(
  dbPath: string,
  projectId: string,
  firingId: string,
): FiringActivityPage | null {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const p = listProjects(store.db).find((x) => x.id === projectId);
    if (!p) return null;
    return { entries: parseActivityRows(activityEventsForFiring(store.db, p.id, firingId)) };
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

export interface FiringDiffInfo {
  /** The firing's full commit patch (message + diff), or `null` when the
   *  firing recorded no commit (never shipped, reverted) or the sha it
   *  recorded no longer resolves (e.g. a squashed/rewritten history). */
  readonly patch: string | null;
}

/**
 * One firing's commit diff, on demand (`/api/firing-diff`) — the Firing
 * Replay viewer's diff-capture slice (BOARD web-msnt26yk-5fzo6j), following
 * slice 1's activity-trace lazy-fetch pattern. No new capture/instrumentation
 * needed: `metrics.sha` already records the commit a shipped firing produced
 * (SOUL's "one firing = one commit" contract), so the diff is read straight
 * from git via `GitVcs.showPatch` rather than stored per-step. Returns null
 * for an unknown project or firing id, or a missing/unreadable store — same
 * honest-degrade contract as {@link readFiringActivity}. A known firing with
 * no recorded sha (or a sha git can no longer resolve) still returns a page,
 * just with `patch: null` — "nothing to show" is not the same as "not found".
 */
export async function readFiringDiff(
  dbPath: string,
  projectId: string,
  firingId: string,
): Promise<FiringDiffInfo | null> {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const p = listProjects(store.db).find((x) => x.id === projectId);
    if (!p) return null;
    const ref = firingCommitRef(store.db, p.id, firingId);
    if (!ref) return null;
    if (!ref.sha) return { patch: null };
    const patch = await new GitVcs(p.root_path).showPatch(ref.sha);
    return { patch: patch || null };
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

/**
 * The tail of ONE project's flight console (PARALLEL FLIGHTS 4/6): a
 * project's flight is spawned against its `root_path` (`spawn-flight.ts`),
 * which is the same input `deriveFlyProjectId`/`flightLogFileName` key off
 * of — NOT the project's own (possibly differently-minted, e.g. a
 * `self-`-prefixed self-onboard id) `id` column — so the log path is
 * re-derived from `root_path` here rather than built from `projectId`
 * directly. Returns an empty tail for an unknown project or a missing/
 * unreadable store — same honest-degrade contract as {@link readFiringsPage}.
 */
export function readFlightLogForProject(dbPath: string, projectId: string): readonly string[] {
  if (!existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const p = listProjects(store.db).find((x) => x.id === projectId);
    if (!p) return [];
    const logPath = join(dirname(dbPath), flightLogFileName(deriveFlyProjectId(p.root_path)));
    return tailFlightLog(logPath);
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/** The post-flight LANDING card's preview (web-msm59yvg-hk7hkw): what a
 *  project's checked-out branch would bring into its base branch. `overlaps`
 *  (RESEARCH-LIBRARY fleet anti-duplication, defense-stack item 3) flags any
 *  sibling flight branch whose own unlanded commits touch the same files —
 *  `[]` when flying solo or nothing overlaps. `worktreeAhead`
 *  (web-msvbzahx-uiemjb, follow-up of `a81221f`) flags commits present on
 *  this project's linked flight worktree branch that a refusing sync-back
 *  never brought into THIS checked-out branch — `[]` when in sync or this
 *  project has never flown with worktree isolation. */
export interface LandingInfo {
  readonly branch: string;
  readonly base: string;
  readonly commits: readonly CommitWithFiles[];
  readonly diffstat: DiffStat;
  readonly overlaps: readonly LandingOverlapWarning[];
  /** LANE HALF-STEP GUARD (board web-mtq2cubl-e5z0ae): open (`in_progress`)
   *  board tasks whose already-shipped slices sit among `commits` — landing
   *  now would carry an unfinished unit to base. Detection-only here (the
   *  manual EXECUTE path warns; `control/land-watchdog.ts`'s automatic
   *  ritual refuses). See `landing/lane-half-step.ts`. */
  readonly halfSteps: readonly LaneHalfStepWarning[];
  readonly worktreeAhead: readonly CommitWithFiles[];
  /** Set when the lists are empty for another reason than "nothing to land". */
  readonly blocked?: LandingBlock;
}

/** Why there is no preview: the project has neither main nor master, its base is
 *  checked out while work waits on the flight branch, or git did not answer. */
export type LandingBlock = 'no-base' | 'on-base' | 'unreadable';

async function landingBlock(
  vcs: GitVcs,
  branch: string,
  base: string,
): Promise<LandingBlock | undefined> {
  if (branch === '') return 'unreadable';
  if (base === '') return 'no-base';
  if (base !== branch) return undefined;
  const waiting = await vcs.commitsAhead(base, FLIGHT_BRANCH);
  return waiting.length > 0 ? 'on-base' : undefined;
}

function landingWithoutPreview(
  branch: string,
  base: string,
  blocked: LandingBlock | undefined,
): LandingInfo {
  return {
    branch,
    base,
    commits: [],
    diffstat: { filesChanged: 0, insertions: 0, deletions: 0 },
    overlaps: [],
    halfSteps: [],
    worktreeAhead: [],
    ...(blocked === undefined ? {} : { blocked }),
  };
}

/**
 * Gather the LANDING preview for one project: its checked-out branch, the base
 * branch it would merge into, the commits ahead of that base, their combined
 * diffstat, and any same-file overlap with a sibling flight branch's own
 * unlanded work. Deliberately NOT part of `readFleet`/`gather` — those feed
 * the polled `/api/state` and SSE stream, and shelling out to git for every
 * project on every poll tick would be wasteful; this runs on demand only,
 * when the LANDING card is actually opened. Returns null for an unknown project
 * or a missing store. Every other reason to show no commits is named in
 * `blocked`: they all read "nothing to land" once, also over waiting work.
 */
export async function readLandingInfo(
  dbPath: string,
  projectId: string,
): Promise<LandingInfo | null> {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const project = listProjects(store.db).find((p) => p.id === projectId);
    if (!project) return null;
    const vcs = new GitVcs(project.root_path);
    const [branch, base] = await Promise.all([vcs.currentBranch(), vcs.defaultBranch()]);
    const blocked = await landingBlock(vcs, branch, base);
    if (blocked !== undefined || base === branch) {
      return landingWithoutPreview(branch, base, blocked);
    }
    const [commits, diffstat] = await Promise.all([
      vcs.commitsAhead(base),
      vcs.diffstat(base, 'HEAD'),
    ]);
    const myFiles = [...new Set(commits.flatMap((c) => c.files))];
    const overlaps = await gatherLandingOverlaps(
      vcs,
      project.root_path,
      projectId,
      branch,
      base,
      myFiles,
    );
    // Keyed the same deterministic way fly.ts derives the worktree it
    // actually flies (root_path, NOT `projectId` — see
    // readFlightLogForProject above for why the two can differ for a
    // self-onboarded project). No new git primitive needed: a linked
    // worktree shares refs with its origin checkout, so the worktree branch
    // is readable straight off `vcs` (rooted at `project.root_path`) without
    // a second GitVcs pointed at the worktree path.
    const worktreePlan = deriveWorktreePlan(
      project.root_path,
      deriveFlyProjectId(project.root_path),
    );
    const worktreeAhead = existsSync(worktreePlan.path)
      ? await vcs.commitsAhead(branch, worktreePlan.branch)
      : [];
    // Store-only join over the commits already listed above — no extra git
    // call, and the read-only handle opened at the top is all it needs.
    const halfSteps = gatherLaneHalfSteps(store, projectId, commits);
    return { branch, base, commits, diffstat, overlaps, halfSteps, worktreeAhead };
  } catch {
    return landingWithoutPreview('', '', 'unreadable');
  } finally {
    store?.close();
  }
}

/**
 * The project's latest flight's SOCIAL debrief (epic 0016 slice 5/6), read
 * back from the `social-debrief` row fly.ts persists at flight end — the
 * FLIGHT DEBRIEF panel's SOCIAL line. Store-only (no git), and bounded by
 * `latestSocialDebriefEvent` to the latest flight, so a silent flight never
 * shows its predecessor's digest. Returns null for an unknown project, no
 * row, a malformed row, or any read failure — never crashes the dashboard.
 */
export function readSocialFlightDebrief(
  dbPath: string,
  projectId: string,
): SocialFlightDebrief | null {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    if (!listProjects(store.db).some((p) => p.id === projectId)) return null;
    const row = latestSocialDebriefEvent(store.db, projectId);
    return row ? parseSocialFlightDebrief(row.payload) : null;
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

/** The CURRENT ROUND view (web-msntc6cx-yios2n): a project's totals since its
 *  most recent git release tag — a non-destructive alternative to "Start over"
 *  (which actually deletes firing history to show a fresh 0/0). `roundStartAt`/
 *  `tagName` are null when the repo has no tags yet — an honest "no round
 *  boundary defined" rather than a fabricated one; `firings`/`shipped`/`cost`
 *  are then simply the all-time totals (the whole history IS the round so far). */
export interface RoundInfo {
  readonly roundStartAt: number | null;
  readonly tagName: string | null;
  readonly firings: number;
  readonly shipped: number;
  readonly cost: number;
  readonly shipRate: number | null;
  readonly costPerShipped: number | null;
  /** The ships {@link costPerShipped} leaves out because their run reported
   *  no price (epic 0036), so the What's new tile can name them. Optional
   *  like `FleetTotals.unpricedShipped`: a hand-built round has none. */
  readonly unpricedShipped?: number;
  /** Every firing this round whose run reported no price (epic 0036), shipped
   *  or not: {@link cost} sums each as the metrics column's 0, so the CURRENT
   *  ROUND panel's spend chip names them beside it. Optional like
   *  {@link unpricedShipped}. */
  readonly unpriced?: number;
}

/**
 * Gather the CURRENT ROUND totals for one project. Deliberately NOT part of
 * `readFleet`/`gather` for the same reason as {@link readLandingInfo}: it
 * shells out to git on demand, and folding a per-project git call into the
 * polled `/api/state` would be wasteful. Returns null when the project is
 * unknown or the read itself fails; never crashes the dashboard.
 */
export async function readRoundInfo(dbPath: string, projectId: string): Promise<RoundInfo | null> {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const project = listProjects(store.db).find((p) => p.id === projectId);
    if (!project) return null;
    const vcs = new GitVcs(project.root_path);
    const tag = await vcs.lastTag();
    const stats = firingStats(store.db, projectId, tag?.at);
    return {
      roundStartAt: tag?.at ?? null,
      tagName: tag?.name ?? null,
      firings: stats.firings,
      shipped: stats.shipped,
      cost: stats.cost,
      shipRate: stats.firings > 0 ? stats.shipped / stats.firings : null,
      // Priced ships alone: an unpriced (Codex, Gemini) ship's 0 is no price (epic 0036).
      costPerShipped: stats.pricedShipped > 0 ? stats.cost / stats.pricedShipped : null,
      unpricedShipped: stats.shipped - stats.pricedShipped,
      unpriced: unpricedFiringCount(store.db, projectId, tag?.at),
    };
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

// Commit window `findReconciliationCandidates` scores open task titles
// against — mirrors fly.ts's end-of-flight RECONCILE_COMMIT_WINDOW (kept as
// a separate constant: that one runs once per flight, this one on demand
// per project-page load, and the two call sites have no shared module to
// own a common export without new coupling for a single integer).
const BACKLOG_COMMIT_WINDOW = 50;

/**
 * The project page's DETECTED BACKLOG panel (headless-surfacing sweep,
 * web-msnqqjmd-9bx0wd): `findReconciliationCandidates` (read/reconcile.ts)
 * already scores every open board task's title against recent commit
 * subjects/changed-file paths — but fly.ts's end-of-flight sweep only ever
 * PRINTS the result to the flight console, telling the operator to "review on
 * the dashboard" even though no dashboard surface ever read it. This recomputes
 * the same match on demand for the project page, the same on-demand-not-polled
 * reasoning as `readLandingInfo`/`readRoundInfo` — shelling out to git on every
 * poll tick would be wasteful. Returns [] when the project is unknown, has no
 * open tasks, has no repo, or the read itself fails — an honest "nothing
 * detected" rather than a crash.
 */
export async function readBacklogCandidates(
  dbPath: string,
  projectId: string,
): Promise<readonly ReconciliationCandidate[]> {
  if (!existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const project = listProjects(store.db).find((p) => p.id === projectId);
    if (!project) return [];
    const openTasks = recentTasks(store.db, projectId).filter(
      (t) => t.status === 'queued' || t.status === 'in_progress',
    );
    if (openTasks.length === 0) return [];
    const vcs = new GitVcs(project.root_path);
    const commits = await vcs.recentCommits(BACKLOG_COMMIT_WINDOW);
    return findReconciliationCandidates(
      openTasks,
      commits.map((c) => ({ sha: c.shortSha, subject: c.subject, files: c.files })),
    );
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/**
 * FLEET COORDINATION VISIBILITY (BOARD web-mtbp0t8z-aftrnm, "NO VISIBLE
 * INTER-LANE COORDINATION" — operator-found): lanes coordinate via task
 * claims (leases: a `tasks` row's `assignee`/`status`, see
 * `@autopilot/store`'s `claimTask`) and declared `.autopilot-intent` files,
 * but neither was ever surfaced anywhere an operator could see it — only
 * into a SIBLING's own firing prompt (`fly.ts`'s `buildFleetDigest`, "who
 * else has claimed what / what is each sibling branch touching"). Reuses
 * that exact digest rather than standing up a second query: an empty
 * `instanceKey` excludes nothing from the CLAIMED-by lines (`assignee` is
 * never the empty string), so every held claim renders here, not just a
 * caller's siblings' as the firing-prompt call site does for itself. Same
 * on-demand-not-polled, project-not-found/no-repo-degrades-to-[] contract as
 * `readBacklogCandidates` above.
 */
export async function readCoordinationState(
  dbPath: string,
  projectId: string,
): Promise<readonly string[]> {
  if (!existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const project = listProjects(store.db).find((p) => p.id === projectId);
    if (!project) return [];
    const digest = await buildFleetDigest(store, projectId, '', project.root_path, dirname(dbPath));
    return digest === '' ? [] : digest.split('\n');
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/** The RELEASE preview (BACKLOG web-msnshavs-z0obmh, "Release automation"):
 *  what the next release would cut, computed against a project's real
 *  `package.json` version, `CHANGELOG.md` text, and the commits since its
 *  last release tag via `planRelease` (packages/engine/src/release.ts, a
 *  pure policy function). Read-only — nothing here writes `package.json`/
 *  `CHANGELOG.md` or creates a tag; that HTTP write+tag wiring is a
 *  follow-up slice under the same backlog id, the same way LANDING shipped
 *  a read-only preview (`readLandingInfo`) well before EXECUTE did the real
 *  merge. `plan` is null only when there is no last tag yet — no boundary to
 *  diff commits against — rather than guessing at one; once a tag exists,
 *  `plan` is `planRelease`'s real verdict, including its `ok: false` "no
 *  release-worthy commits" case. */
export interface ReleaseInfo {
  readonly tagName: string | null;
  readonly currentVersion: string;
  readonly plan: ReleasePlan | null;
}

/**
 * Gather the RELEASE preview for one project. Deliberately NOT part of
 * `readFleet`/`gather` for the same on-demand-only reasoning as
 * `readLandingInfo`/`readRoundInfo` — shelling out to git and re-reading
 * `package.json`/`CHANGELOG.md` on every poll tick would be wasteful.
 * Returns null when the project is unknown, its `package.json` has no
 * string `version`, either file can't be read, or `planRelease` itself
 * throws (a malformed version or a changelog with no `[Unreleased]`
 * heading) — an honest "nothing to preview" rather than a crash.
 */
export async function readReleaseInfo(
  dbPath: string,
  projectId: string,
): Promise<ReleaseInfo | null> {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const project = listProjects(store.db).find((p) => p.id === projectId);
    if (!project) return null;
    const pkg = JSON.parse(readFileSync(join(project.root_path, 'package.json'), 'utf8')) as {
      version?: unknown;
    };
    const currentVersion = typeof pkg.version === 'string' ? pkg.version : '';
    if (!currentVersion) return null;
    const vcs = new GitVcs(project.root_path);
    const tag = await vcs.lastTag();
    if (!tag) return { tagName: null, currentVersion, plan: null };
    const changelog = readFileSync(join(project.root_path, 'CHANGELOG.md'), 'utf8');
    const commits = await vcs.commitsAhead(tag.name);
    const date = new Date().toISOString().slice(0, 10);
    const plan = planRelease(
      currentVersion,
      changelog,
      commits.map((c) => c.subject),
      date,
    );
    return { tagName: tag.name, currentVersion, plan };
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

/**
 * Full-text search over one project's indexed content. Opens the store, queries
 * the FTS5 index, closes. Any failure (no DB yet, unmigrated/no search table,
 * bad query) degrades to no hits — search must never crash the dashboard.
 */
export function readSearchFromStore(
  dbPath: string,
  projectId: string,
  query: string,
  limit: number,
): readonly SearchHit[] {
  if (!existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    return new SqliteSearchStore(store).search(projectId, query, limit);
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/** {@link queuedTaskCount} against the real store — the count the Fly bar's
 *  lucky roll sizes its lanes from. Zero when the db is missing or the read
 *  throws, the same degrade-don't-crash stance {@link listProjectDocs} takes. */
export function projectQueuedTaskCount(dbPath: string, projectId: string): number {
  if (!existsSync(dbPath)) return 0;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    return queuedTaskCount(store.db, projectId);
  } catch {
    return 0;
  } finally {
    store?.close();
  }
}

/** Doc-ish indexed paths for the Docs reader panel (README, licenses, docs/, *.md). */
export function listProjectDocs(dbPath: string, projectId: string): readonly string[] {
  if (!existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const rows = store.db
      .prepare(
        `SELECT path FROM project_search
          WHERE project_id = ?
            AND (path LIKE 'README%' OR path LIKE 'LICENSE%' OR path LIKE 'LICENSES/%'
                 OR path LIKE 'docs/%' OR path LIKE '%.md')
          ORDER BY
            CASE WHEN path LIKE 'README%' THEN 0
                 WHEN path LIKE 'docs/%' THEN 1
                 WHEN path LIKE 'LICENSE%' OR path LIKE 'LICENSES/%' THEN 2
                 ELSE 3 END,
            path`,
      )
      .all(projectId) as { path: string }[];
    return rows.map((r) => r.path);
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/** Serve one indexed document's content (root-jailed BY CONSTRUCTION: only
 *  indexed files exist in the search store — no filesystem path ever touched). */
export function readProjectDoc(dbPath: string, projectId: string, path: string): string | null {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    return new SqliteSearchStore(store).documentContent(projectId, path);
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

/** Resolved local links inside `content` (found at `path`) that are NOT among
 *  the project's indexed files — the "dead link" census the Docs reader
 *  panel paints (epic 0023 "the docs reader", slice 1, completing the
 *  freshness half already landed alongside `docTouchedAt` above). One
 *  batched `IN (...)` query rather than one store-open per link. Degrades to
 *  an empty list (never a thrown read failure) the same way every other read
 *  in this file does — the caller (server.ts's `handleDocs`) treats "checked,
 *  found none" and "couldn't check" as the same harmless outcome, same as
 *  `listProjectDocs`/`readProjectDoc` already do for their own failures.
 *
 *  A target exists when the onboarding walk listed it (`project_index`, every
 *  file) or listed a file under it (a directory link), not only when the
 *  full-text index holds it: `project_search` skips binary and oversized
 *  files, so README's own screenshots were each painted "(broken link)" while
 *  `ci:doc-links` passed them. */
export function brokenDocLinks(
  dbPath: string,
  projectId: string,
  path: string,
  content: string,
): readonly string[] {
  const targets = [...new Set(localLinkPaths(content, path))];
  if (targets.length === 0 || !existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const placeholders = targets.map(() => '?').join(',');
    const rows = store.db
      .prepare(
        `SELECT path FROM project_search WHERE project_id = ? AND path IN (${placeholders})
         UNION
         SELECT path FROM project_index WHERE project_id = ? AND path IN (${placeholders})`,
      )
      .all(projectId, ...targets, projectId, ...targets) as { path: string }[];
    const existing = new Set(rows.map((r) => r.path));
    // Every path under `dir/` sorts in [`dir/`, `dir0`) — '0' is the code
    // point after '/' — so the primary key answers it as one range seek, with
    // no LIKE wildcard for a `_` or `%` in a path name to trip.
    const fileUnder = store.db.prepare(
      'SELECT 1 FROM project_index WHERE project_id = ? AND path > ? AND path < ? LIMIT 1',
    );
    const isDirectory = (target: string): boolean => {
      const dir = target.replace(/\/$/, '');
      return fileUnder.get(projectId, `${dir}/`, `${dir}0`) !== undefined;
    };
    return targets.filter((target) => !existing.has(target) && !isDirectory(target));
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/** Every OTHER indexed doc-ish path that links to `path` — the "what links
 *  here" backlinks list `brokenDocLinks` above computes forward from a doc's
 *  own content, this computes in reverse (epic 0023 "the docs reader",
 *  slice 2: "a 'what links here' list from the link census"). One query
 *  fetches every candidate doc's content, then each is resolved with the
 *  same `localLinkPaths` `brokenDocLinks` already relies on — no second
 *  resolver to drift. Degrades to [] on any failure, the same never-fail-
 *  the-read contract every other function in this file follows. */
export function docLinksHere(dbPath: string, projectId: string, path: string): readonly string[] {
  if (!existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const rows = store.db
      .prepare(
        `SELECT path, content FROM project_search
          WHERE project_id = ? AND path != ?
            AND (path LIKE 'README%' OR path LIKE 'LICENSE%' OR path LIKE 'LICENSES/%'
                 OR path LIKE 'docs/%' OR path LIKE '%.md')`,
      )
      .all(projectId, path) as { path: string; content: string }[];
    const linkedFrom: string[] = [];
    for (const row of rows) {
      if (localLinkPaths(row.content, row.path).includes(path)) linkedFrom.push(row.path);
    }
    return linkedFrom.sort();
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/** Max characters of one file fed to the ask prompt (grounding, cost-capped). */
const ASK_EXCERPT_CHARS = 3000;
const ASK_HIT_LIMIT = 3;

/** Prefix each line with its 1-based line number (`N| `) so the model can cite
 *  `path:line` instead of just the bare file path (`ask.ts`'s "Cite file:line"
 *  rule) — the excerpt always starts at line 1, so the numbering stays correct
 *  even after the char-budget truncation below. */
function numberLines(text: string): string {
  return text
    .split('\n')
    .map((line, i) => `${i + 1}| ${line}`)
    .join('\n');
}

/**
 * Retrieval for ask-your-project: top-ranked files for the question, each with
 * its indexed content truncated to a prompt-sized, line-numbered excerpt.
 * Degrades to [] on any store failure (the ask flow then answers honestly
 * without spending quota).
 */
export function gatherAskSources(
  dbPath: string,
  projectId: string,
  question: string,
): { path: string; excerpt: string }[] {
  if (!existsSync(dbPath)) return [];
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const search = new SqliteSearchStore(store);
    const sources: { path: string; excerpt: string }[] = [];
    for (const hit of search.search(projectId, question, ASK_HIT_LIMIT)) {
      const content = search.documentContent(projectId, hit.path);
      if (content !== null) {
        sources.push({
          path: hit.path,
          excerpt: numberLines(content.slice(0, ASK_EXCERPT_CHARS)),
        });
      }
    }
    return sources;
  } catch {
    return [];
  } finally {
    store?.close();
  }
}

/**
 * A compact, always-available PROJECT MAP for retrieval-augmented ask: name,
 * scale, languages, top directories, hot files, and the open board. This makes
 * the ask 100%-aware of the project's structure even when no indexed CONTENT
 * matches the question — structure questions get real answers, never a shrug.
 */
export function gatherProjectMap(dbPath: string, projectId: string): string | null {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const p = listProjects(store.db).find((x) => x.id === projectId);
    if (!p) return null;
    const meta = getIndexMeta(store.db, p.id);
    const langs = parseLanguages(meta)
      .map((l) => `${l.language} (${l.files} files)`)
      .join(', ');
    const dirs = parseTopDirs(meta)
      .map((d) => `${d.dir}/ (${d.files})`)
      .join(', ');
    const hot = parseHotFiles(meta).join(', ');
    // fenceTitle: same untrusted tasks.title column prompt.ts's board/FOCUS
    // sections fence — this excerpt is always-included ask context, not opt-in.
    const tasks = recentTasks(store.db, p.id)
      .filter((t) => t.status !== 'done')
      .slice(0, 8)
      .map((t) => `[${t.status}] ${fenceTitle(t.title)}`)
      .join('; ');
    return [
      `Project: ${p.name} (status: ${p.status})`,
      meta ? `Scale: ${meta.file_count} files, ${meta.total_bytes} bytes indexed` : null,
      langs ? `Languages: ${langs}` : null,
      dirs ? `Top directories: ${dirs}` : null,
      hot ? `Hot files (most active): ${hot}` : null,
      tasks ? `Open board: ${tasks}` : null,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

/**
 * The project's root folder on disk (epic 0012 slice 2): the ask-escalation
 * composition root needs this to spawn the read-only agentic session's CLI
 * `cwd` and the containment guard's `targetRoot` against the actual project
 * being asked about, not the dashboard's own folder. Same lookup pattern (and
 * same honest-degrade-to-null on any store failure) as {@link gatherProjectMap}.
 */
export function gatherProjectRoot(dbPath: string, projectId: string): string | null {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    return listProjects(store.db).find((x) => x.id === projectId)?.root_path ?? null;
  } catch {
    return null;
  } finally {
    store?.close();
  }
}

/** How many of the most recent firings LIVE STATE reports (freshest telemetry, capped). */
const LIVE_STATE_RECENT_FIRINGS = 3;

/**
 * A live-telemetry snapshot for retrieval-augmented ask: WHERE the project
 * lives on disk (root path, current branch, linked flight worktree — none of
 * this is indexed content, so a question like "what is the path of X"
 * otherwise falls through to NO_SOURCES_ANSWER), whether a flight is running
 * RIGHT NOW (firing, phase, claimed task), the last few firings (shipped +
 * cost), and board counts by status. Indexed content is a snapshot from the
 * last onboard/reindex — this reads the store (and git) fresh every call, so
 * it is never stale the way a document excerpt can be (engine's ask.ts
 * LIVE_STATE_LABEL rule tells the model to prefer this source for
 * what's-happening-now, and now what's-where, questions).
 */
export async function gatherLiveState(dbPath: string, projectId: string): Promise<string | null> {
  if (!existsSync(dbPath)) return null;
  let store: Store | undefined;
  try {
    store = openStore(dbPath, { readonly: true });
    const p = listProjects(store.db).find((x) => x.id === projectId);
    if (!p) return null;

    const branch = await new GitVcs(p.root_path).currentBranch();
    const worktreePlan = deriveWorktreePlan(p.root_path, deriveFlyProjectId(p.root_path));
    const worktreeLine = existsSync(worktreePlan.path)
      ? `, flight worktree: ${worktreePlan.path} (branch: ${worktreePlan.branch})`
      : '';
    const location = `Location: ${p.root_path}${branch ? `, branch: ${branch}` : ''}${worktreeLine}`;

    const tasks = mapTaskEntries(store.db, p.id);
    const flightLog = mapFlightEntries(store.db, p.id);
    const live = liveFiring({
      status: p.status,
      activity: parseActivities(store, p.id),
      flightLog,
      tasks,
    });

    // fenceTitle on focusTask/f.item: same untrusted-text treatment as the
    // board/FOCUS sections — this excerpt is always-included ask context.
    const flightLine = live
      ? `Flight: RUNNING right now — ${live.firingId}, phase: ${live.phase}, claimed task: ` +
        `${live.focusTask ? fenceTitle(live.focusTask) : '(none focused — working the open queue)'}. ${live.narrator}`
      : `Flight: not running right now (project status: ${p.status}).`;

    // A Codex or Gemini run reports no price and its metrics row stores 0, so
    // the record's costUnpriced keeps the model from reading it as free.
    const recent = flightLog
      .slice(0, LIVE_STATE_RECENT_FIRINGS)
      .map(
        (f) =>
          `${f.id} — ${f.shipped ? 'shipped' : 'not shipped'}${f.item ? ` (${fenceTitle(f.item)})` : ''}, ` +
          (f.costUnpriced === true ? 'unpriced (no price reported)' : `$${f.cost.toFixed(2)}`),
      )
      .join('; ');

    const counts = new Map<string, number>();
    for (const t of tasks) counts.set(t.status, (counts.get(t.status) ?? 0) + 1);
    const board =
      counts.size > 0
        ? [...counts.entries()].map(([status, n]) => `${n} ${status}`).join(', ')
        : 'empty';

    return [location, flightLine, recent ? `Last firings: ${recent}` : null, `Board: ${board}`]
      .filter((line): line is string => line !== null)
      .join('\n');
  } catch {
    return null;
  } finally {
    store?.close();
  }
}
