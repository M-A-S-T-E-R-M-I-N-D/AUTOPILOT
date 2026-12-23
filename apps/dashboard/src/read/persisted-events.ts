// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The persisted-event parsers: each takes a project's raw `events` rows for
 * one `type` (family-runaway, intent-collision, ...) and turns them into a
 * typed, validated array for the Fleet view — split out of ./source.ts (SHELL
 * DECOMP 5/5, board web-msr0ufzj-kkjac1's per-domain read-model follow-on)
 * since this cluster shares no state with the DB-gather seam beyond the
 * `Store` handle itself. Defensive by convention: a malformed payload is
 * always skipped, never thrown — the read-only dashboard must never crash the
 * way in.
 */

import { GUARD_DENIAL_KINDS, type GuardDenialKind } from '@autopilot/engine';
import {
  familyRunawayEvents,
  intentCollisionEvents,
  nearMissRecurringEvents,
  guardDenialEvents,
  syncBackRefusalEvents,
  landGateAlarmEvents,
  convergenceRedEvents,
  convergenceUnverifiableEvents,
  e2eLandBlockEvents,
  guardVerificationFailedEvents,
  landedEvents,
  type Store,
} from '@autopilot/store';
import type { NearMissClass } from '../flight/near-miss.js';

interface RawFamilyRunaway {
  readonly family?: unknown;
  readonly spendUsd?: unknown;
  readonly firings?: unknown;
  readonly unpriced?: unknown;
}

/**
 * The flagged runaway commit-subject families (TASK ECONOMICS v2, board
 * web-mstxk2vm-g446is) from the store's `family-runaway` events. A
 * still-active pattern gets re-flagged every flight, so the same family
 * repeats across many rows — rows arrive newest first, so keeping the FIRST
 * occurrence per family keeps its newest spend/firings verdict. `unpriced`
 * counts the firings the spend left out for naming no price (epic 0036); a
 * payload written before it was recorded reads as none. Defensive
 * like the other parsers here: a malformed payload is skipped, never thrown.
 */
export function parseFamilyRunaways(
  store: Store,
  projectId: string,
): { family: string; spendUsd: number; firings: number; unpriced: number }[] {
  const seen = new Set<string>();
  const entries: { family: string; spendUsd: number; firings: number; unpriced: number }[] = [];
  for (const row of familyRunawayEvents(store.db, projectId)) {
    if (row.payload === null) continue;
    try {
      const f = JSON.parse(row.payload) as RawFamilyRunaway;
      if (
        typeof f.family === 'string' &&
        typeof f.spendUsd === 'number' &&
        typeof f.firings === 'number' &&
        !seen.has(f.family)
      ) {
        seen.add(f.family);
        entries.push({
          family: f.family,
          spendUsd: f.spendUsd,
          firings: f.firings,
          unpriced: typeof f.unpriced === 'number' ? f.unpriced : 0,
        });
      }
    } catch {
      /* skip a malformed family-runaway payload */
    }
  }
  return entries;
}

interface RawIntentCollision {
  readonly file?: unknown;
  readonly sibling?: unknown;
  readonly intent?: unknown;
}

/**
 * The persisted FLEET INTENT CLAIMS breaches (board web-mswo4x1u-kl2qsw) from
 * the store's `intent-collision` events, deduped by file+sibling keeping the
 * newest (rows arrive newest first, so first occurrence wins). Defensive like
 * the other parsers here: a malformed payload is skipped, never thrown.
 */
/** How long a persisted intent-collision keeps nagging the card. Collisions
 *  are resolved at merge time (the twin gets dropped or unioned) — a breach
 *  from a past era carries no action for the operator TODAY, and the
 *  accumulated history once wore a card with twelve identical chips
 *  (operator report, 2026-08-21). Two days covers "since roughly the last
 *  couple of working sessions" without a schema change. */
const INTENT_COLLISION_WINDOW_MS = 48 * 60 * 60 * 1000;

export function parseIntentCollisions(
  store: Store,
  projectId: string,
  since: number = Date.now() - INTENT_COLLISION_WINDOW_MS,
): { file: string; sibling: string; intent: string }[] {
  const seen = new Set<string>();
  const entries: { file: string; sibling: string; intent: string }[] = [];
  for (const row of intentCollisionEvents(store.db, projectId)) {
    if (row.payload === null) continue;
    if (row.created_at < since) continue; // stale era — resolved at merge long ago
    try {
      const c = JSON.parse(row.payload) as RawIntentCollision;
      if (
        typeof c.file === 'string' &&
        typeof c.sibling === 'string' &&
        typeof c.intent === 'string'
      ) {
        const key = c.file + String.fromCharCode(1) + c.sibling;
        if (!seen.has(key)) {
          seen.add(key);
          entries.push({ file: c.file, sibling: c.sibling, intent: c.intent });
        }
      }
    } catch {
      /* skip a malformed intent-collision payload */
    }
  }
  return entries;
}

const NEAR_MISS_CLASS_VALUES = new Set<NearMissClass>([
  'guardDenials',
  'intentCollisions',
  'rescues',
  'syncBackRefusals',
  'checkpointErrors',
]);

interface RawNearMissRecurring {
  readonly nearMissClass?: unknown;
  readonly streak?: unknown;
}

/**
 * The persisted SAFETY-II near-miss-recurring verdicts (board
 * web-mt1qat5h-nxzgjs) from the store's `near-miss-recurring` events, deduped
 * by class keeping the newest (rows arrive newest first, so first occurrence
 * wins) — same convention as {@link parseFamilyRunaways}. Defensive like the
 * other parsers here: a malformed payload is skipped, never thrown.
 */
export function parseNearMissRecurring(
  store: Store,
  projectId: string,
  since = 0,
): { nearMissClass: NearMissClass; streak: number }[] {
  const seen = new Set<NearMissClass>();
  const entries: { nearMissClass: NearMissClass; streak: number }[] = [];
  for (const row of nearMissRecurringEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const r = JSON.parse(row.payload) as RawNearMissRecurring;
      if (
        typeof r.nearMissClass === 'string' &&
        NEAR_MISS_CLASS_VALUES.has(r.nearMissClass as NearMissClass) &&
        typeof r.streak === 'number' &&
        !seen.has(r.nearMissClass as NearMissClass)
      ) {
        const nearMissClass = r.nearMissClass as NearMissClass;
        seen.add(nearMissClass);
        entries.push({ nearMissClass, streak: r.streak });
      }
    } catch {
      /* skip a malformed near-miss-recurring payload */
    }
  }
  return entries;
}

const GUARD_DENIAL_KIND_VALUES: ReadonlySet<string> = new Set(GUARD_DENIAL_KINDS);

interface RawGuardDenial {
  readonly kind?: unknown;
  readonly target?: unknown;
}

/**
 * The persisted PreToolUse guard denials (board web-msr0ug27-hj1w27) from the
 * store's `guard-denial` events, newest first (no dedup — unlike
 * {@link parseIntentCollisions}, a repeated `{kind, target}` across separate
 * firings is a separate real denial, not a duplicate of the same breach).
 * Defensive like the other parsers here: a malformed payload is skipped,
 * never thrown.
 */
export function parseGuardDenialEvents(
  store: Store,
  projectId: string,
  since = 0,
): { kind: GuardDenialKind; target: string }[] {
  const entries: { kind: GuardDenialKind; target: string }[] = [];
  for (const row of guardDenialEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const d = JSON.parse(row.payload) as RawGuardDenial;
      if (
        typeof d.kind === 'string' &&
        GUARD_DENIAL_KIND_VALUES.has(d.kind) &&
        typeof d.target === 'string'
      ) {
        entries.push({ kind: d.kind as GuardDenialKind, target: d.target });
      }
    } catch {
      /* skip a malformed guard-denial payload */
    }
  }
  return entries;
}

interface RawSyncBackRefusal {
  readonly details?: unknown;
}

/**
 * The persisted worktree-branch sync-back refusals (board web-mtb8i2mj-i0n1c7)
 * from the store's `sync-back-refusal` events, newest first (no dedup —
 * same convention as {@link parseGuardDenialEvents}: a repeated refusal
 * across separate firings is a separate real refusal, not a duplicate of the
 * same breach). Defensive like the other parsers here: a malformed payload is
 * skipped, never thrown.
 */
export function parseSyncBackRefusalEvents(
  store: Store,
  projectId: string,
  since = 0,
): { details: string }[] {
  const entries: { details: string }[] = [];
  for (const row of syncBackRefusalEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const d = JSON.parse(row.payload) as RawSyncBackRefusal;
      if (typeof d.details === 'string') {
        entries.push({ details: d.details });
      }
    } catch {
      /* skip a malformed sync-back-refusal payload */
    }
  }
  return entries;
}

interface RawLandGateAlarm {
  readonly details?: unknown;
}

/**
 * The persisted out-of-band LANDING gate failures (board web-mtbeu5ga-22baso)
 * from the store's `land-gate-alarm` events, newest first (no dedup — same
 * convention as {@link parseSyncBackRefusalEvents}: a repeated red result
 * across separate firings is a separate real alarm, not a duplicate of the
 * same breach). Defensive like the other parsers here: a malformed payload is
 * skipped, never thrown.
 */
export function parseLandGateAlarmEvents(
  store: Store,
  projectId: string,
  since = 0,
): { details: string }[] {
  const entries: { details: string }[] = [];
  for (const row of landGateAlarmEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const d = JSON.parse(row.payload) as RawLandGateAlarm;
      if (typeof d.details === 'string') {
        entries.push({ details: d.details });
      }
    } catch {
      /* skip a malformed land-gate-alarm payload */
    }
  }
  return entries;
}

interface RawConvergenceRed {
  readonly check?: unknown;
  readonly merge?: unknown;
  readonly ms?: unknown;
  readonly outputTail?: unknown;
}

/**
 * The persisted CONVERGENCE GATE alarms (board web-mtbeu5d3-n09acx
 * "CONVERGENCE FULL GATE") from the store's `convergence-red` events, newest
 * first (no dedup — same convention as {@link parseLandGateAlarmEvents}: a
 * repeated red result across separate firings is a separate real alarm, not
 * a duplicate of the same breach). Defensive like the other parsers here: a
 * malformed payload is skipped, never thrown. fly.ts's `recordConvergenceRed`
 * writes the merge details under the `merge` key; this parser surfaces it as
 * `details`, the same field name every other alarm-shaped `*Like` type here
 * uses. `ms` is optional — rows persisted before the duration was threaded
 * through (board web-mtq70agu-pjs8mg) predate the field entirely, and must
 * keep surfacing rather than being dropped for lacking it.
 */
export function parseConvergenceRedEvents(
  store: Store,
  projectId: string,
  since = 0,
): { check: string; details: string; ms?: number; outputTail?: string }[] {
  const entries: { check: string; details: string; ms?: number; outputTail?: string }[] = [];
  for (const row of convergenceRedEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const d = JSON.parse(row.payload) as RawConvergenceRed;
      if (typeof d.check === 'string' && typeof d.merge === 'string') {
        entries.push({
          check: d.check,
          details: d.merge,
          ...(typeof d.ms === 'number' && Number.isFinite(d.ms) ? { ms: d.ms } : {}),
          // The failing command's last lines, when the gate captured them
          // (rows before 2026-09-19 have none).
          ...(typeof d.outputTail === 'string' ? { outputTail: d.outputTail } : {}),
        });
      }
    } catch {
      /* skip a malformed convergence-red payload */
    }
  }
  return entries;
}

interface RawConvergenceUnverifiable {
  readonly signature?: unknown;
  readonly ms?: unknown;
  readonly floorMs?: unknown;
}

/**
 * The persisted CONVERGENCE GATE plausibility-floor demotions (board
 * web-mtq6zxl0-178q9e "GATE HONESTY") from the store's
 * `convergence-unverifiable` events, newest first (no dedup — same
 * convention as {@link parseConvergenceRedEvents}: a repeated demotion
 * across separate sync-backs is a separate real event, not a duplicate of
 * the same run). Defensive like the other parsers here: a malformed payload
 * is skipped, never thrown.
 */
export function parseConvergenceUnverifiableEvents(
  store: Store,
  projectId: string,
  since = 0,
): { signature: string; ms: number; floorMs: number }[] {
  const entries: { signature: string; ms: number; floorMs: number }[] = [];
  for (const row of convergenceUnverifiableEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const d = JSON.parse(row.payload) as RawConvergenceUnverifiable;
      if (
        typeof d.signature === 'string' &&
        typeof d.ms === 'number' &&
        typeof d.floorMs === 'number'
      ) {
        entries.push({ signature: d.signature, ms: d.ms, floorMs: d.floorMs });
      }
    } catch {
      /* skip a malformed convergence-unverifiable payload */
    }
  }
  return entries;
}

interface RawE2eLandBlock {
  readonly detail?: unknown;
}

/**
 * The persisted pre-land e2e guard refusals (epic 0010 slice 4 / ADR 0008
 * "option A") from the store's `e2e-land-block` events, newest first (no
 * dedup — same convention as {@link parseLandGateAlarmEvents}: a repeated
 * refusal across separate landing attempts is a separate real refusal, not a
 * duplicate of the same red run). Defensive like the other parsers here: a
 * malformed payload is skipped, never thrown.
 */
export function parseE2eLandBlockEvents(
  store: Store,
  projectId: string,
  since = 0,
): { detail: string }[] {
  const entries: { detail: string }[] = [];
  for (const row of e2eLandBlockEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const d = JSON.parse(row.payload) as RawE2eLandBlock;
      if (typeof d.detail === 'string') {
        entries.push({ detail: d.detail });
      }
    } catch {
      /* skip a malformed e2e-land-block payload */
    }
  }
  return entries;
}

interface RawGuardVerificationFailed {
  readonly reason?: unknown;
}

/**
 * The persisted CONTAINMENT GUARD settings-verification failures (board
 * web-mtq70agu-pjs8mg "gate-decision observability") from the store's
 * `guard-verify-failed` events, newest first (no dedup — same convention as
 * {@link parseE2eLandBlockEvents}: a repeated refusal across separate
 * flight attempts is a separate real refusal, not a duplicate of the same
 * failure). Defensive like the other parsers here: a malformed payload is
 * skipped, never thrown.
 */
export function parseGuardVerificationFailedEvents(
  store: Store,
  projectId: string,
  since = 0,
): { reason: string }[] {
  const entries: { reason: string }[] = [];
  for (const row of guardVerificationFailedEvents(store.db, projectId)) {
    if (row.payload === null || row.created_at < since) continue;
    try {
      const d = JSON.parse(row.payload) as RawGuardVerificationFailed;
      if (typeof d.reason === 'string') {
        entries.push({ reason: d.reason });
      }
    } catch {
      /* skip a malformed guard-verify-failed payload */
    }
  }
  return entries;
}

interface RawLandedEvent {
  readonly details?: unknown;
}

/**
 * Persisted flight-landed events (Notifications channel, board
 * web-msnsndlk-exw3t9) from the store's `landed` events —
 * `landing/execute.ts` writes one per green gate-then-merge, both the manual
 * EXECUTE button and the automatic land-watchdog go through it. No dedup —
 * unlike {@link parseIntentCollisions}, each landing is its own real event,
 * not a duplicate of the same breach. Defensive like the other parsers here:
 * a malformed payload is skipped, never thrown.
 */
/**
 * THE HEALTH PANEL FORGOT NOTHING (operator, 2026-09-29): every alarm chip
 * counted every event on record, so a convergence red cured four days
 * earlier, an e2e block from three days back and a guard denial from ten
 * days ago still read as today's incidents. Two cutoffs instead:
 *
 * - `sinceLanding`: a red that a landing cured. A landing runs the full gate
 *   and the e2e guard on the converged branch, so a convergence red, an e2e
 *   land block or a land-gate alarm from before the latest landing is over.
 * - `fresh`: a near-miss with no event that resolves it (guard denials,
 *   recurring near-misses, a guard that failed to verify) nags for the same
 *   48 hours {@link INTENT_COLLISION_WINDOW_MS} gives an intent collision.
 * - `reconciled`: a near-miss the next landing settles. A sync-back refusal
 *   and an intent collision are both about a lane's work meeting the shared
 *   branch; the landing after them converges every lane and strands what
 *   would not merge onto the board as a task, so from then on the chip only
 *   repeats what the board already carries (operator, 2026-10-01: a refusal
 *   from the evening before and a collision from that night still read as
 *   today's). The later of the two cutoffs above, so the 48 hours still bound
 *   a project that has not landed in days.
 */
export function alarmCutoffs(
  store: Store,
  projectId: string,
  now: number,
): { sinceLanding: number; fresh: number; reconciled: number } {
  const latest = landedEvents(store.db, projectId, 1)[0];
  const sinceLanding = latest === undefined ? 0 : latest.created_at + 1;
  const fresh = now - INTENT_COLLISION_WINDOW_MS;
  return { sinceLanding, fresh, reconciled: Math.max(sinceLanding, fresh) };
}

export function parseLandedEvents(
  store: Store,
  projectId: string,
): { details: string; at: number }[] {
  const entries: { details: string; at: number }[] = [];
  for (const row of landedEvents(store.db, projectId)) {
    if (row.payload === null) continue;
    try {
      const d = JSON.parse(row.payload) as RawLandedEvent;
      if (typeof d.details === 'string') {
        entries.push({ details: d.details, at: row.created_at });
      }
    } catch {
      /* skip a malformed landed payload */
    }
  }
  return entries;
}
