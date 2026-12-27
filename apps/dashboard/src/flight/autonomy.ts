// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The switch behind AUTOPILOT's recommendations (plan 0037, slice 1), and the
 * account of what they cost. Two modes, kept in one file on this machine:
 *
 * - `off`, the default: nothing is asked and no recommendation is shown.
 * - `recommend`: on a press, AUTOPILOT says what it would answer to each
 *   proposal that waits, and why. The person decides, always. No mode applies
 *   an answer.
 *
 * This module holds the pure decisions; `autonomy-advice.ts` judges one
 * proposal and `autonomy-execute.ts` runs both. A setting that cannot be read
 * is `off`, and a ledger that cannot be read allows no question: neither may
 * be taken for permission to spend.
 */

const MODES = ['off', 'recommend'] as const;
export type AutonomyMode = (typeof MODES)[number];

/** What may be spent in any 24 hours. */
export interface AutonomyCaps {
  readonly callsPerDay: number;
  readonly usdPerDay: number;
}

/** One question is one short, tool-less session. It usually costs a few cents;
 *  the cap leaves room for a first call that has to fill the prompt cache. */
export const CALL_CAP_USD = 0.2;
/** A press waits for its answers, so it asks a handful and says what is left. */
export const CALLS_PER_PRESS = 5;
/** The most any consent can allow, whichever of the two is reached first. */
export const AUTONOMY_CAPS: AutonomyCaps = { callsPerDay: 20, usdPerDay: 1 };

const DAY_MS = 24 * 60 * 60 * 1000;
/** Sums of cents are not exact in binary; far below the price of a question. */
const USD_EPSILON = 1e-9;

export interface AutonomySettings {
  readonly mode: AutonomyMode;
  /** When the person agreed; null means they have not. */
  readonly consentedAt: number | null;
  /** The caps they agreed to. A later release that raises
   *  {@link AUTONOMY_CAPS} spends no more until they agree again. */
  readonly caps: AutonomyCaps;
}

export const AUTONOMY_OFF: AutonomySettings = {
  mode: 'off',
  consentedAt: null,
  caps: AUTONOMY_CAPS,
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function readCaps(value: unknown): AutonomyCaps | null {
  if (!isRecord(value)) return null;
  const { callsPerDay, usdPerDay } = value;
  if (!isAmount(callsPerDay) || !isAmount(usdPerDay)) return null;
  return {
    callsPerDay: Math.min(callsPerDay, AUTONOMY_CAPS.callsPerDay),
    usdPerDay: Math.min(usdPerDay, AUTONOMY_CAPS.usdPerDay),
  };
}

/** The stored file, read defensively: only a whole, consented `recommend`
 *  with readable caps is on. Anything else is off. */
export function parseAutonomySettings(raw: unknown): AutonomySettings {
  if (!isRecord(raw) || raw['mode'] !== 'recommend') return AUTONOMY_OFF;
  const caps = readCaps(raw['caps']);
  const consentedAt = raw['consentedAt'];
  if (caps === null || !isAmount(consentedAt)) return AUTONOMY_OFF;
  return { mode: 'recommend', consentedAt, caps };
}

export type AutonomyRequest =
  | { readonly ok: true; readonly settings: AutonomySettings }
  | { readonly ok: false; readonly error: string };

/** A change asked for over HTTP. Turning it on needs `consent: true`; turning
 *  it off drops the consent, so turning it back on asks afresh. */
export function parseAutonomyRequest(
  raw: unknown,
  current: AutonomySettings,
  now: number,
): AutonomyRequest {
  const mode = isRecord(raw) ? raw['mode'] : undefined;
  if (mode === 'off') return { ok: true, settings: AUTONOMY_OFF };
  if (mode !== 'recommend') return { ok: false, error: `mode must be one of ${MODES.join(', ')}` };
  if ((raw as Record<string, unknown>)['consent'] === true) {
    return { ok: true, settings: { mode, consentedAt: now, caps: AUTONOMY_CAPS } };
  }
  return current.mode === 'recommend'
    ? { ok: true, settings: current }
    : { ok: false, error: 'recommendations need your explicit consent' };
}

const VERDICTS = ['approve', 'defer', 'leave'] as const;
/** `leave` is "leave to you": no opinion, so it is never right or wrong. */
export type Verdict = (typeof VERDICTS)[number];

export function isVerdict(value: unknown): value is Verdict {
  return (VERDICTS as readonly unknown[]).includes(value);
}

const BASES = ['person', 'guarded', 'no-answer', 'model'] as const;
/** What the recommendation rests on: a rule in code (only a person can settle
 *  it, or it names something guarded), no usable answer, or the model. */
export type Basis = (typeof BASES)[number];

export interface Recommendation {
  readonly taskId: string;
  readonly projectId: string;
  readonly verdict: Verdict;
  readonly basis: Basis;
  /** One sentence. The panel has its own words for every basis but `model`. */
  readonly why: string;
  readonly model: string | null;
  readonly ruleVersion: string;
  /** A fingerprint of the text that was judged. */
  readonly textHash: string;
  readonly at: number;
}

/** One question asked, at the price it reported or, until it does, at its cap. */
export interface AskedCall {
  readonly at: number;
  readonly usd: number;
}

export interface AutonomyLedger {
  /** The questions of the last 24 hours. */
  readonly calls: readonly AskedCall[];
  /** One per proposal, oldest first, never more than {@link MAX_RECORDS}. */
  readonly records: readonly Recommendation[];
}

export const EMPTY_LEDGER: AutonomyLedger = { calls: [], records: [] };
export const MAX_RECORDS = 500;

function isCall(value: unknown): value is AskedCall {
  return isRecord(value) && isAmount(value['at']) && isAmount(value['usd']);
}

function isRecommendation(value: unknown): value is Recommendation {
  if (!isRecord(value)) return false;
  return (
    ['taskId', 'projectId', 'why', 'ruleVersion', 'textHash'].every(
      (k) => typeof value[k] === 'string',
    ) &&
    (value['model'] === null || typeof value['model'] === 'string') &&
    isVerdict(value['verdict']) &&
    (BASES as readonly unknown[]).includes(value['basis']) &&
    isAmount(value['at'])
  );
}

/** The stored ledger, or null when what was spent cannot be told from it. */
export function parseLedger(raw: unknown): AutonomyLedger | null {
  if (!isRecord(raw)) return null;
  const { calls, records } = raw;
  if (!Array.isArray(calls) || !Array.isArray(records) || !calls.every(isCall)) return null;
  return { calls, records: records.filter(isRecommendation) };
}

/** A call from the future (the clock went back) still counts. */
function lastDay(calls: readonly AskedCall[], now: number): readonly AskedCall[] {
  return calls.filter((call) => call.at > now - DAY_MS);
}

export interface Spent {
  readonly calls: number;
  readonly usd: number;
}

export function spentLastDay(ledger: AutonomyLedger, now: number): Spent {
  const recent = lastDay(ledger.calls, now);
  return { calls: recent.length, usd: recent.reduce((sum, call) => sum + call.usd, 0) };
}

/** Whether one more question fits, at its full price. */
export function mayAsk(ledger: AutonomyLedger, caps: AutonomyCaps, now: number): boolean {
  const spent = spentLastDay(ledger, now);
  return (
    spent.calls + 1 <= caps.callsPerDay && spent.usd + CALL_CAP_USD <= caps.usdPerDay + USD_EPSILON
  );
}

/** The ledger with a question about to be asked, booked at its full price: a
 *  crash in the middle of one never leaves it unpaid. */
export function withReservedCall(ledger: AutonomyLedger, now: number): AutonomyLedger {
  return { ...ledger, calls: [...lastDay(ledger.calls, now), { at: now, usd: CALL_CAP_USD }] };
}

/** The question booked at `at` at the price it reported; one that reported none
 *  keeps its full price. Found by its time, not its place: another server on
 *  the same files may have booked one since. */
export function withSettledCall(
  ledger: AutonomyLedger,
  at: number,
  costUsd: number | null,
): AutonomyLedger {
  const index = ledger.calls.findIndex((call) => call.at === at && call.usd === CALL_CAP_USD);
  if (index === -1 || !isAmount(costUsd)) return ledger;
  const calls = ledger.calls.map((call, i) => (i === index ? { at, usd: costUsd } : call));
  return { ...ledger, calls };
}

/** The ledger with new recommendations. One on the same proposal that the
 *  person has not answered is replaced; `isAnswered` keeps the others. */
export function withRecords(
  ledger: AutonomyLedger,
  added: readonly Recommendation[],
  isAnswered: (record: Recommendation) => boolean = () => false,
): AutonomyLedger {
  const again = new Set(added.map((record) => record.taskId));
  const kept = ledger.records.filter((record) => !again.has(record.taskId) || isAnswered(record));
  return { ...ledger, records: [...kept, ...added].slice(-MAX_RECORDS) };
}

/** What the person did with a proposal after its recommendation. */
export type PersonAnswer = 'approved' | 'rejected';

export interface AutonomyScore {
  /** Recommendations to approve or to wait that the person has since answered. */
  readonly answered: number;
  readonly agreed: number;
  /** Said "approve", and the person rejected it: the costly kind of wrong. */
  readonly wrongApprovals: number;
  /** Left to the person, so not counted above. */
  readonly left: number;
}

/** How often the person answered as recommended: `approve` agrees with an
 *  approval, `defer` with a rejection. `leave` is no opinion, so it counts
 *  neither way. */
export function scoreOf(
  records: readonly Recommendation[],
  answerOf: (record: Recommendation) => PersonAnswer | null,
): AutonomyScore {
  const answers = records
    .filter((record) => record.verdict !== 'leave')
    .map((record) => ({ verdict: record.verdict, answer: answerOf(record) }))
    .filter(({ answer }) => answer !== null);
  const agreed = answers.filter(
    ({ verdict, answer }) => (verdict === 'approve') === (answer === 'approved'),
  );
  return {
    answered: answers.length,
    agreed: agreed.length,
    wrongApprovals: answers.filter((a) => a.verdict === 'approve' && a.answer === 'rejected')
      .length,
    left: records.filter((record) => record.verdict === 'leave').length,
  };
}
