// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Runs the recommendations (plan 0037, slices 1, 4 and 5, to recommend only).
 * It reads the board and writes two small files beside the store: the choice
 * (`autonomy.json`) and the ledger of questions and recommendations
 * (`recommendations.json`). It never writes to the store, so no
 * recommendation can approve, reject, start or label anything.
 *
 * Nothing runs by itself: a question is asked only inside a press. The choice
 * is read again before every question and before every answer is kept, so
 * turning it off wins at once. A question is booked at its full price before
 * it is asked, so what is spent is never less than what the ledger says.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  awaitingApprovalTasks,
  listProjects,
  PROPOSAL_ANSWER_EVENT,
  type Store,
  type TaskSummaryRow,
} from '@autopilot/store';
import { DEFAULT_LOCALE, type LocaleName } from '@autopilot/tokens';
import {
  adviseByRule,
  buildAdvicePrompt,
  NO_ANSWER,
  parseAdvice,
  RULE_VERSION,
} from './autonomy-advice.js';
import {
  AUTONOMY_OFF,
  CALL_CAP_USD,
  CALLS_PER_PRESS,
  EMPTY_LEDGER,
  isRecord,
  mayAsk,
  parseAutonomyRequest,
  parseAutonomySettings,
  parseLedger,
  scoreOf,
  spentLastDay,
  withRecords,
  withReservedCall,
  withSettledCall,
  type AutonomyLedger,
  type AutonomyRequest,
  type AutonomyScore,
  type AutonomySettings,
  type PersonAnswer,
  type Recommendation,
  type Spent,
} from './autonomy.js';
import { withStore } from './give-back-work.js';

export const AUTONOMY_FILE = 'autonomy.json';
export const RECOMMENDATIONS_FILE = 'recommendations.json';

/** What one model call gave back. A null text is a call that failed. */
export interface AdviceReply {
  readonly text: string | null;
  readonly model: string | null;
  readonly costUsd: number | null;
}

export interface AutonomyDeps {
  readonly dbPath: string;
  readonly settingsPath: string;
  readonly ledgerPath: string;
  /** One tool-less model call that may spend at most `maxUsd`. */
  readonly ask: (prompt: string, maxUsd: number) => Promise<AdviceReply>;
  readonly log: (line: string) => void;
  readonly now?: () => number;
}

export interface WaitingProposal {
  readonly taskId: string;
  readonly projectId: string;
  readonly project: string;
  readonly title: string;
  readonly advice: Recommendation | null;
}

export interface AutonomyState {
  readonly settings: AutonomySettings;
  /** The last 24 hours, or null when the ledger cannot be read. */
  readonly used: Spent | null;
  /** Empty while it is off. */
  readonly waiting: readonly WaitingProposal[];
  readonly score: AutonomyScore;
}

/** Why a press ended before every waiting proposal had its recommendation. */
export type EarlyStop = 'cap' | 'off' | 'no-answer';

export type RecommendResult =
  | { readonly ok: true; readonly asked: number; readonly stopped: EarlyStop | null }
  | { readonly ok: false; readonly reason: 'off' | 'busy' | 'ledger' };

export interface AutonomyApi {
  readonly state: () => AutonomyState;
  readonly configure: (request: unknown) => AutonomyRequest;
  readonly recommend: (request: unknown) => Promise<RecommendResult>;
}

/** The language a sentence is written in, by the page's own locale. */
const LANGUAGES: Readonly<Record<LocaleName, string>> = { en: 'English', he: 'Hebrew' };

function languageOf(request: unknown): string {
  const lang = isRecord(request) ? request['lang'] : undefined;
  return typeof lang === 'string' && Object.hasOwn(LANGUAGES, lang)
    ? LANGUAGES[lang as LocaleName]
    : LANGUAGES[DEFAULT_LOCALE];
}

/** The file's JSON, or undefined when there is no file. Throws when there is
 *  one that cannot be read. */
function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const partial = `${path}.${process.pid}.tmp`;
  writeFileSync(partial, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  renameSync(partial, path);
}

function readSettings(path: string): AutonomySettings {
  try {
    return parseAutonomySettings(readJson(path));
  } catch {
    return AUTONOMY_OFF; // unreadable is never permission
  }
}

function readLedger(path: string): AutonomyLedger | null {
  try {
    const raw = readJson(path);
    return raw === undefined ? EMPTY_LEDGER : parseLedger(raw);
  } catch {
    return null;
  }
}

/** One change to the ledger as it is on disk at this moment, so that a booking
 *  another server made on the same files since the last look is not lost. */
function changeLedger(
  path: string,
  change: (ledger: AutonomyLedger) => AutonomyLedger,
): AutonomyLedger {
  const stored = readLedger(path);
  if (stored === null) throw new Error('the record of past questions cannot be read');
  const next = change(stored);
  if (next !== stored) writeJson(path, next);
  return next;
}

/** As many as the store gives at once: the page's own default shows fewer. */
const MAX_WAITING = 500;

type BoardProposal = TaskSummaryRow & { readonly projectId: string; readonly project: string };

function readWaiting(store: Store): readonly BoardProposal[] {
  return listProjects(store.db).flatMap(({ id, name }) =>
    awaitingApprovalTasks(store.db, id, MAX_WAITING).map((task) => ({
      ...task,
      projectId: id,
      project: name,
    })),
  );
}

interface AnswerLabel {
  readonly taskId: string;
  readonly verdict: string;
  readonly at: number;
}

function readLabels(store: Store, since: number): readonly AnswerLabel[] {
  return store.db
    .prepare(
      `SELECT json_extract(payload, '$.taskId') AS taskId,
              json_extract(payload, '$.verdict') AS verdict, created_at AS at
         FROM events
        WHERE type IN ('evaluation-label', ?) AND created_at >= ? AND json_valid(payload)
        ORDER BY id`,
    )
    .all(PROPOSAL_ANSWER_EVENT, since) as AnswerLabel[];
}

type AnswerReader = (record: Recommendation) => PersonAnswer | null;

/**
 * The person's answer to a proposal: the first one the store recorded after the
 * recommendation. A task deleted later is a second thought, not the answer.
 * Where a task stands on the board proves nothing, because a sweep and a flight
 * move tasks too, so it is never read as an answer.
 */
function answerReader(store: Store, records: readonly Recommendation[]): AnswerReader {
  if (records.length === 0) return () => null;
  const labels = readLabels(store, Math.min(...records.map((record) => record.at)));
  return ({ taskId, at }) => {
    const label = labels.find((entry) => entry.taskId === taskId && entry.at >= at);
    return label?.verdict === 'approved' || label?.verdict === 'rejected' ? label.verdict : null;
  };
}

function textHashOf({ title, body }: BoardProposal): string {
  return createHash('sha256')
    .update(JSON.stringify([title, body]))
    .digest('hex')
    .slice(0, 16);
}

/** The recommendation that still holds for a waiting proposal: made on this
 *  text, by these rules. A proposal that came back under an old id, or whose
 *  text changed, has none. */
function adviceFor(
  records: readonly Recommendation[],
  proposal: BoardProposal,
): Recommendation | null {
  const textHash = textHashOf(proposal);
  const holds = (record: Recommendation): boolean =>
    record.taskId === proposal.id &&
    record.textHash === textHash &&
    record.ruleVersion === RULE_VERSION;
  return records.filter(holds).at(-1) ?? null;
}

function readState(deps: AutonomyDeps, settings: AutonomySettings, now: number): AutonomyState {
  const ledger = readLedger(deps.ledgerPath);
  const records = ledger?.records ?? [];
  const used = ledger === null ? null : spentLastDay(ledger, now);
  if (!existsSync(deps.dbPath)) {
    return { settings, used, waiting: [], score: scoreOf([], () => null) };
  }
  return withStore(deps.dbPath, (store) => ({
    settings,
    used,
    waiting:
      settings.mode === 'off'
        ? []
        : readWaiting(store).map((proposal) => ({
            taskId: proposal.id,
            projectId: proposal.projectId,
            project: proposal.project,
            title: proposal.title,
            advice: adviceFor(records, proposal),
          })),
    score: scoreOf(records, answerReader(store, records)),
  }));
}

/** One press, while it runs. */
interface Press {
  readonly deps: AutonomyDeps;
  readonly language: string;
  readonly now: () => number;
  readonly settings: () => AutonomySettings;
  /** The consent it runs under. Turned off and on again is another one. */
  readonly consentedAt: number | null;
  /** Proposals whose last question failed, asked after all the others. */
  readonly failed: Set<string>;
}

const isOn = (press: Press): boolean => {
  const { mode, consentedAt } = press.settings();
  return mode === 'recommend' && consentedAt === press.consentedAt;
};

function recordOf(
  proposal: BoardProposal,
  advice: Pick<Recommendation, 'verdict' | 'basis' | 'why'>,
  model: string | null,
  at: number,
): Recommendation {
  const { id: taskId, projectId } = proposal;
  const { verdict, basis, why } = advice;
  const textHash = textHashOf(proposal);
  return { taskId, projectId, verdict, basis, why, model, ruleVersion: RULE_VERSION, textHash, at };
}

/** Still waiting: a person who answered meanwhile needs no advice, and must
 *  not be counted as having followed it. */
function isWaiting(dbPath: string, taskId: string): boolean {
  return withStore(dbPath, (store) => readWaiting(store).some((task) => task.id === taskId));
}

function keepRecords(deps: AutonomyDeps, added: readonly Recommendation[]): void {
  withStore(deps.dbPath, (store) =>
    changeLedger(deps.ledgerPath, (ledger) => {
      const answerOf = answerReader(store, ledger.records);
      return withRecords(ledger, added, (record) => answerOf(record) !== null);
    }),
  );
}

async function askSafely(deps: AutonomyDeps, prompt: string): Promise<AdviceReply> {
  try {
    return await deps.ask(prompt, CALL_CAP_USD);
  } catch (error) {
    deps.log(`recommendations: ${error instanceof Error ? error.message : String(error)}`);
    return { text: null, model: null, costUsd: null };
  }
}

/** Asks about one proposal and keeps the answer, unless it was turned off. A
 *  call that failed keeps only its cost, so a later press asks again. */
async function askOne(press: Press, proposal: BoardProposal): Promise<EarlyStop | null> {
  const { deps, now, language, failed } = press;
  const askedAt = now();
  changeLedger(deps.ledgerPath, (ledger) => withReservedCall(ledger, askedAt));
  const reply = await askSafely(deps, buildAdvicePrompt(proposal, language));
  changeLedger(deps.ledgerPath, (ledger) => withSettledCall(ledger, askedAt, reply.costUsd));
  if (!isOn(press)) return 'off';
  if (reply.text === null) {
    // The next one would fail the same way: signed out, offline or out of quota.
    failed.add(proposal.id);
    return 'no-answer';
  }
  failed.delete(proposal.id);
  if (isWaiting(deps.dbPath, proposal.id)) {
    const advice = parseAdvice(reply.text) ?? NO_ANSWER;
    keepRecords(deps, [recordOf(proposal, advice, reply.model, now())]);
  }
  return null;
}

/** The recommendations code gives by itself, for every proposal it covers. */
function recordRules({ deps, now }: Press, open: readonly BoardProposal[]): void {
  const ruled = open.flatMap((proposal) => {
    const advice = adviseByRule(proposal);
    return advice === null ? [] : [recordOf(proposal, advice, null, now())];
  });
  if (ruled.length > 0) keepRecords(deps, ruled);
}

/** What a press asks about, the oldest first: proposals without an answer that
 *  holds, then the ones whose last question failed or gave no usable answer. */
function toAsk(
  waiting: readonly BoardProposal[],
  records: readonly Recommendation[],
  failed: ReadonlySet<string>,
): readonly BoardProposal[] {
  const lacksAnswer = (proposal: BoardProposal): boolean => {
    const advice = adviceFor(records, proposal);
    return advice === null || advice.basis === 'no-answer';
  };
  const wasTried = (proposal: BoardProposal): boolean =>
    failed.has(proposal.id) || adviceFor(records, proposal) !== null;
  const open = waiting.filter(lacksAnswer);
  return [...open.filter((p) => !wasTried(p)), ...open.filter(wasTried)];
}

async function runPress(press: Press): Promise<RecommendResult> {
  const { deps } = press;
  const stored = readLedger(deps.ledgerPath);
  if (stored === null) return { ok: false, reason: 'ledger' };
  const waiting = existsSync(deps.dbPath) ? withStore(deps.dbPath, readWaiting) : [];
  recordRules(
    press,
    waiting.filter((proposal) => adviceFor(stored.records, proposal) === null),
  );
  const { records } = readLedger(deps.ledgerPath) ?? stored;
  let asked = 0;
  for (const proposal of toAsk(waiting, records, press.failed).slice(0, CALLS_PER_PRESS)) {
    if (!isOn(press)) return { ok: true, asked, stopped: 'off' };
    const ledger = readLedger(deps.ledgerPath);
    if (ledger === null) return { ok: false, reason: 'ledger' };
    if (!mayAsk(ledger, press.settings().caps, press.now())) {
      return { ok: true, asked, stopped: 'cap' };
    }
    const stopped = await askOne(press, proposal);
    asked += 1;
    if (stopped !== null) return { ok: true, asked, stopped };
  }
  return { ok: true, asked, stopped: null };
}

export function createAutonomyApi(deps: AutonomyDeps): AutonomyApi {
  const now = deps.now ?? Date.now;
  let isRunning = false;
  // Held in memory too: "off" counts even when the file cannot be written.
  let isTurnedOff = false;
  const failed = new Set<string>();
  const settings = (): AutonomySettings =>
    isTurnedOff ? AUTONOMY_OFF : readSettings(deps.settingsPath);

  return {
    state: () => readState(deps, settings(), now()),
    configure(request) {
      const asked = parseAutonomyRequest(request, settings(), now());
      if (!asked.ok) return asked;
      if (asked.settings.mode === 'off') isTurnedOff = true;
      writeJson(deps.settingsPath, asked.settings);
      isTurnedOff = asked.settings.mode === 'off';
      return asked;
    },
    async recommend(request) {
      if (settings().mode === 'off') return { ok: false, reason: 'off' };
      if (isRunning) return { ok: false, reason: 'busy' };
      isRunning = true;
      try {
        const { consentedAt } = settings();
        const language = languageOf(request);
        return await runPress({ deps, now, settings, language, consentedAt, failed });
      } finally {
        isRunning = false;
      }
    },
  };
}
