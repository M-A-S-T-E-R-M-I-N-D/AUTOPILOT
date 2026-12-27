// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { OwnRulesState } from '../flight/own-rules.js';
import { readJsonPost, sendJson } from './http-util.js';
import type { RateLimiter } from './rate-limit.js';

export const OWN_RULES_RATE_LIMIT = 20;
export const OWN_RULES_RATE_WINDOW_MS = 60_000;

export interface OwnRulesApi {
  /** `engines` as the Fly bar sends them, see `flownEngines`. */
  readonly state: (folder: string, engines: string) => OwnRulesState;
  readonly save: (include: boolean) => void;
}

/** The engine of every lane: `engines` is the bar's Engine, then each lane's
 *  own, '' for "default" and for "same as Engine". */
export function flownEngines(engines: string, inherited: string): readonly string[] {
  const [chosen, ...lanes] = engines.split(',');
  const base = chosen || inherited;
  return lanes.length === 0 ? [base] : lanes.map((lane) => lane || base);
}

/** `GET /api/own-rules?folder=&engines=`: whether a flight there follows the person's
 *  own Claude rule files. `POST`, body `{include}`, keeps the choice on this
 *  computer for every flight that starts later. */
export async function handleOwnRules(
  req: IncomingMessage,
  res: ServerResponse,
  api: OwnRulesApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'own rules unavailable' });
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'POST') return send(405, { error: 'method not allowed' });
  try {
    if (method === 'GET') {
      const query = new URL(req.url ?? '/', 'http://localhost').searchParams;
      return send(200, api.state(query.get('folder')?.trim() ?? '', query.get('engines') ?? ''));
    }
    const posted = await readJsonPost(req, send, limiter, 'own rules');
    if (!posted) return;
    const include = (posted.body as { include?: unknown } | null)?.include;
    if (typeof include !== 'boolean') return send(400, { error: 'include must be true or false' });
    api.save(include);
    send(200, { ok: true });
  } catch {
    send(500, { error: 'the choice could not be kept' });
  }
}
