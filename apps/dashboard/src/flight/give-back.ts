// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * GIVE-BACK (epic 0007 slice 9): a co-pilot gives some of their flights to
 * AUTOPILOT itself. Three modes, chosen by the operator and stored on their
 * machine only:
 *
 * - `off`, the default: nothing is read from GitHub and nothing is offered.
 * - `suggest`: one free pool issue is offered next to the fly bar, and the
 *   operator presses the button. Every contribution is their own act.
 * - `auto`: after every N landed flights one contribution flight starts on
 *   its own. It needs consent given in advance, which names what happens in
 *   the operator's name (a public claim) and what it may spend.
 *
 * This module holds the pure decisions; `give-back-execute.ts` runs them. An
 * unreadable setting is always read as `off`: a corrupt file must never be
 * taken for permission to spend someone's quota.
 */

import { isClaimableTitle } from '@autopilot/store';
import { AGENT_OK_LABEL } from './issue-triage.js';
import {
  isMaintainerMarked,
  isPoolIssue,
  issueClaims,
  normalizeLabel,
  planClaimPoolIssue,
  type PoolIssue,
} from './pool-client.js';
import { claimStanding } from './claim-ledger.js';
import type { UpdateCheckResult } from './update-check.js';

const MODES = ['off', 'suggest', 'auto'] as const;
export type GiveBackMode = (typeof MODES)[number];

/** One contribution flight for every this many of the operator's own. */
export const GIVE_BACK_EVERY = { min: 1, max: 100 } as const;
/** What one contribution flight may spend, in USD. */
/** At least $2, so a firing and its finish-line extension both fit inside. */
export const GIVE_BACK_CAP_USD = { min: 2, max: 25 } as const;

/** The last thing give-back did or could not do, so a mode that runs on its
 *  own always says what happened. */
export interface GiveBackNote {
  readonly at: number;
  readonly ok: boolean;
  /** The refusal's code, for the panel's own words; null when it flew. */
  readonly reason: string | null;
  readonly text: string;
}

export interface GiveBackSettings {
  readonly mode: GiveBackMode;
  readonly every: number;
  readonly capUsd: number;
  /** When the operator agreed to `auto`; null means they have not. */
  readonly consentedAt: number | null;
  /** Landed flights since the last contribution, never above `every`. */
  readonly flightsSince: number;
  /** The issues flown so far, newest last. A claimed task never closes by
   *  itself (the claim contract), so this is what tells an automatic turn that
   *  its work on one is done and waits for the operator. */
  readonly flownIssues: readonly number[];
  readonly last: GiveBackNote | null;
}

export const DEFAULT_GIVE_BACK: GiveBackSettings = {
  mode: 'off',
  every: 10,
  capUsd: 3,
  consentedAt: null,
  flightsSince: 0,
  flownIssues: [],
  last: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMode(value: unknown): value is GiveBackMode {
  return (MODES as readonly unknown[]).includes(value);
}

function isEvery(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= GIVE_BACK_EVERY.min &&
    (value as number) <= GIVE_BACK_EVERY.max
  );
}

function isCap(value: unknown): value is number {
  return (
    typeof value === 'number' && value >= GIVE_BACK_CAP_USD.min && value <= GIVE_BACK_CAP_USD.max
  );
}

function readNote(value: unknown): GiveBackNote | null {
  if (!isRecord(value)) return null;
  const { at, ok, reason, text } = value;
  if (typeof at !== 'number' || typeof ok !== 'boolean' || typeof text !== 'string') return null;
  return { at, ok, reason: typeof reason === 'string' ? reason : null, text };
}

/** The stored file, read defensively: anything out of range falls back to
 *  the default, and `auto` without a recorded consent reads as `off`. */
export function parseGiveBackSettings(raw: unknown): GiveBackSettings {
  if (!isRecord(raw)) return DEFAULT_GIVE_BACK;
  const consentedAt = typeof raw['consentedAt'] === 'number' ? raw['consentedAt'] : null;
  const asked = isMode(raw['mode']) ? raw['mode'] : 'off';
  const mode = asked === 'auto' && consentedAt === null ? 'off' : asked;
  const every = isEvery(raw['every']) ? raw['every'] : DEFAULT_GIVE_BACK.every;
  const since = raw['flightsSince'];
  return {
    mode,
    every,
    capUsd: isCap(raw['capUsd']) ? raw['capUsd'] : DEFAULT_GIVE_BACK.capUsd,
    consentedAt,
    flightsSince: Number.isInteger(since) ? Math.min(every, Math.max(0, since as number)) : 0,
    flownIssues: Array.isArray(raw['flownIssues'])
      ? raw['flownIssues'].filter((n): n is number => Number.isInteger(n))
      : [],
    last: readNote(raw['last']),
  };
}

export type GiveBackRequest =
  | { readonly ok: true; readonly settings: GiveBackSettings }
  | { readonly ok: false; readonly error: string };

/**
 * A settings change asked for over HTTP. `auto` needs `consent: true`, and
 * needs it again whenever the change would spend more than was agreed (a
 * higher cap, or fewer flights between contributions). Leaving `auto` drops
 * the consent, so turning it back on asks afresh.
 */
export function parseGiveBackRequest(
  raw: unknown,
  current: GiveBackSettings,
  now: number,
): GiveBackRequest {
  if (!isRecord(raw) || !isMode(raw['mode'])) {
    return { ok: false, error: `mode must be one of ${MODES.join(', ')}` };
  }
  const mode = raw['mode'];
  const every = raw['every'] ?? current.every;
  if (!isEvery(every)) {
    return {
      ok: false,
      error: `every must be a whole number from ${GIVE_BACK_EVERY.min} to ${GIVE_BACK_EVERY.max}`,
    };
  }
  const capUsd = raw['capUsd'] ?? current.capUsd;
  if (!isCap(capUsd)) {
    return {
      ok: false,
      error: `capUsd must be a number from ${GIVE_BACK_CAP_USD.min} to ${GIVE_BACK_CAP_USD.max}`,
    };
  }
  const changed = { ...current, mode, every, capUsd };
  if (mode !== 'auto') {
    return { ok: true, settings: { ...changed, consentedAt: null, flightsSince: 0 } };
  }
  if (raw['consent'] === true) {
    return { ok: true, settings: { ...changed, consentedAt: now, flightsSince: 0 } };
  }
  const isWithinConsent =
    current.mode === 'auto' &&
    current.consentedAt !== null &&
    every >= current.every &&
    capUsd <= current.capUsd;
  return isWithinConsent
    ? { ok: true, settings: changed }
    : { ok: false, error: 'automatic contributions need your explicit consent' };
}

/** Only a checkout on the newest release contributes: work on an old one is
 *  often already done. `unknown` (offline, no tags read) is not a pass. */
export type VersionGate = 'current' | 'outdated' | 'unknown';

export function versionGate(check: UpdateCheckResult): VersionGate {
  if (check.updateAvailable) return 'outdated';
  return check.latest === undefined ? 'unknown' : 'current';
}

/** What is known when one of the operator's flights ends. */
export interface FlightEndFacts {
  /** Null when the flight was stopped or killed. */
  readonly exitCode: number | null;
  readonly paused: boolean;
  /** Another flight is up, or a launch or restart is under way. */
  readonly othersFlying: boolean;
  /** Its last firing died on the account's usage limit. */
  readonly quotaDry: boolean;
  readonly wasGiveBack: boolean;
}

export type GiveBackEndPlan =
  | { readonly action: 'ignore' }
  | { readonly action: 'count' | 'fly'; readonly flightsSince: number };

/**
 * Whether a flight's end counts towards the next contribution, or starts it.
 * Only a flight that landed by itself counts: after a Stop, a Pause or a
 * crash the operator does not expect another flight. A fleet counts once,
 * when its last lane lands. The count stops at `every`, so a turn that could
 * not fly (offline, nothing free) is tried again at the next landing.
 */
export function planGiveBackEnd(settings: GiveBackSettings, end: FlightEndFacts): GiveBackEndPlan {
  if (settings.mode !== 'auto' || settings.consentedAt === null) return { action: 'ignore' };
  if (end.exitCode !== 0 || end.paused || end.othersFlying || end.wasGiveBack) {
    return { action: 'ignore' };
  }
  const flightsSince = Math.min(settings.every, settings.flightsSince + 1);
  const isDue = flightsSince >= settings.every && !end.quotaDry;
  return { action: isDue ? 'fly' : 'count', flightsSince };
}

/** Who starts the contribution: the operator's click, or the automatic turn. */
export type GiveBackActor = 'operator' | 'auto';

export type GiveBackWork =
  | { readonly kind: 'claim' | 'resume'; readonly issue: PoolIssue }
  | { readonly kind: 'none'; readonly reason: 'nothing-open' }
  | { readonly kind: 'none'; readonly reason: 'awaiting-delivery'; readonly number: number };

const OPEN_TASK_STATUSES: readonly string[] = ['queued', 'in_progress'];
const GOOD_FIRST_ISSUE = 'good first issue';

function hasLabel(issue: PoolIssue, label: string): boolean {
  return issue.labels.some((l) => normalizeLabel(l) === normalizeLabel(label));
}

/** May `by` take this issue? A "good first issue" is kept for people until
 *  `agent-ok` opens it, and an automatic turn takes `agent-ok` work only:
 *  that label is the maintainer's yes to agents nobody is steering. */
function isOpenTo(by: GiveBackActor, issue: PoolIssue): boolean {
  if (!isPoolIssue(issue.labels) || isMaintainerMarked(issue.labels)) return false;
  if (hasLabel(issue, AGENT_OK_LABEL)) return true;
  return by === 'operator' && !hasLabel(issue, GOOD_FIRST_ISSUE);
}

/** What the contribution checkout's board holds for an issue: no task, a task
 *  that belongs to another project, or this project's task by its status. */
export type BoardSlot = 'absent' | 'elsewhere' | (string & {});

export interface GiveBackPick {
  readonly issues: readonly PoolIssue[];
  readonly viewer: string;
  readonly by: GiveBackActor;
  readonly flownIssues: readonly number[];
  readonly boardSlot: (issueNumber: number) => BoardSlot;
  readonly now: number;
}

const waitingFor = (issue: PoolIssue): GiveBackWork => ({
  kind: 'none',
  reason: 'awaiting-delivery',
  number: issue.number,
});

/** What the operator already holds, if that settles the turn. An automatic
 *  turn does one contribution at a time: it goes on only with an `agent-ok`
 *  claim it has not flown yet, and any other live claim makes it wait. */
function pickHeldWork(mine: readonly PoolIssue[], pick: GiveBackPick): GiveBackWork | null {
  const isOpenTask = (i: PoolIssue): boolean =>
    OPEN_TASK_STATUSES.includes(pick.boardSlot(i.number));
  if (pick.by === 'auto') {
    const waiting = mine.find(
      (i) => pick.flownIssues.includes(i.number) || !isOpenTask(i) || !isOpenTo('auto', i),
    );
    if (waiting) return waitingFor(waiting);
    return mine[0] ? { kind: 'resume', issue: mine[0] } : null;
  }
  const unfinished = mine.find(isOpenTask);
  if (unfinished) return { kind: 'resume', issue: unfinished };
  // Claimed on GitHub by hand and never queued here: not this panel's work.
  const finished = mine.find((i) => !['absent', 'elsewhere'].includes(pick.boardSlot(i.number)));
  return finished ? waitingFor(finished) : null;
}

function isFreeFor(issue: PoolIssue, { viewer, by, now, flownIssues }: GiveBackPick): boolean {
  const plan = planClaimPoolIssue(issue, viewer, now);
  if (plan.decision !== 'claim') return false;
  return by === 'operator' || (plan.releases.length === 0 && !flownIssues.includes(issue.number));
}

/**
 * The one issue a contribution works on: what the operator already holds
 * ({@link pickHeldWork}), else the longest-waiting free one. A free issue is
 * offered only if this board can take it and a flight may claim its title,
 * because the claim is public and has to be followed by a flight. On its own
 * it never flies an issue twice, nor releases somebody's quiet claim: that
 * would be a second public act the operator's consent does not mention.
 */
export function pickGiveBackWork(pick: GiveBackPick): GiveBackWork {
  const { viewer, by, now } = pick;
  const oldestFirst = [...pick.issues].sort((a, b) => a.number - b.number);
  const mine = oldestFirst.filter(
    (issue) =>
      !isMaintainerMarked(issue.labels) &&
      issueClaims(issue).some((c) => c.login === viewer && !claimStanding(c, now).stale),
  );
  const held = pickHeldWork(mine, pick);
  if (held) return held;
  const free = oldestFirst.find(
    (i) =>
      isOpenTo(by, i) &&
      isClaimableTitle(i.title) &&
      ['absent', 'queued'].includes(pick.boardSlot(i.number)) &&
      isFreeFor(i, pick),
  );
  return free ? { kind: 'claim', issue: free } : { kind: 'none', reason: 'nothing-open' };
}
