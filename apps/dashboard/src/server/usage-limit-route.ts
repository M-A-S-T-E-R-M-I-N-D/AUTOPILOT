// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { IncomingMessage, ServerResponse } from 'node:http';
import { LUCKY_MAX_LANES } from '../flight/lucky-plan.js';
import { modelsLeft, suggestForPace, type PaceSuggestion } from '../flight/pace-suggestion.js';
import type { UsageWindow } from '../flight/usage-limit.js';
import { weekPace, type WeekPace } from '../flight/usage-pace.js';
import { sendJson } from './http-util.js';

/** What this computer and a folder add to the pace of the week. `folder` is
 *  the Fly bar's own, null for the default one. */
export interface PaceFacts {
  /** The engine of a launch that names none. */
  readonly engine: () => string;
  /** The model that folder is pinned to, or null when each task gets its own. */
  readonly model: (folder: string | null) => string | null;
  /** The lanes the Lucky button would allow now, 0 when it refuses. */
  readonly lanesThatFit: (folder: string | null) => Promise<number>;
}

/** Only Claude lanes use the week: `engines` is the bar's Engine, then each
 *  lane's own, '' for "default" and for "same as Engine". */
function isAllClaude(engines: string, inherited: string): boolean {
  const [base, ...lanes] = engines.split(',');
  return (base || inherited) === 'claude' && lanes.every((e) => e === '' || e === 'claude');
}

async function suggestionFor(
  query: URLSearchParams,
  windows: readonly UsageWindow[],
  pace: WeekPace | null,
  facts: PaceFacts | undefined,
): Promise<PaceSuggestion | null> {
  const lanes = Number(query.get('lanes'));
  if (!pace || !facts || !Number.isInteger(lanes) || lanes < 1 || lanes > LUCKY_MAX_LANES) {
    return null;
  }
  if (pace.advice === 'even') return null; // nothing to look up
  // A launch held to a total flies one lane, and refuses more.
  if (pace.advice === 'room' && query.get('mode') === 'total') return null;
  if (!isAllClaude(query.get('engines') ?? '', facts.engine())) return null;
  const folder = query.get('folder')?.trim() || null;
  // The machine check samples the CPU, so it is asked only when it can matter.
  const lanesThatFit = pace.advice === 'room' ? await facts.lanesThatFit(folder) : 0;
  const choice = { lanes, model: facts.model(folder) };
  return suggestForPace(pace, choice, { lanesThatFit, models: modelsLeft(windows) });
}

/** `GET /api/usage-limit`: what the account has left, as the last flight heard
 *  it from Claude Code, what the week's pace advises, and what that means for
 *  the `lanes`, `engines`, `folder` and `mode` now in the Fly bar. Reads local state,
 *  asks nobody and changes nothing. */
export async function handleUsageLimit(
  req: IncomingMessage,
  res: ServerResponse,
  read: (() => readonly UsageWindow[]) | undefined,
  headers: Record<string, string>,
  facts?: PaceFacts,
): Promise<void> {
  if ((req.method ?? 'GET') !== 'GET') {
    sendJson(res, headers, 405, { error: 'method not allowed' });
    return;
  }
  const windows = read?.() ?? [];
  const pace = weekPace(windows, Date.now());
  const query = new URL(req.url ?? '/', 'http://localhost').searchParams;
  // A probe that failed means no suggestion; the reading itself still stands.
  const suggestion = await suggestionFor(query, windows, pace, facts).catch(() => null);
  sendJson(res, headers, 200, { windows, pace, suggestion });
}
