// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The recommendation endpoints (plan 0037): `GET /api/autonomy` reads the
 * choice, what waits and how often the person agreed, `POST /api/autonomy`
 * changes the choice, and `POST /api/autonomy/recommend` asks for
 * recommendations on what waits. Both writes are CSRF-guarded, rate-limited
 * JSON posts. No endpoint here applies a recommendation: a person answers a
 * proposal on the board, as before.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AutonomyApi } from '../flight/autonomy-execute.js';
import { readJsonPost, sendJson } from './http-util.js';
import type { RateLimiter } from './rate-limit.js';

export const AUTONOMY_RATE_LIMIT = 10;
export const AUTONOMY_RATE_WINDOW_MS = 60_000;

type Send = (status: number, body: unknown) => void;

function failure(error: unknown): { error: string } {
  return { error: error instanceof Error ? error.message : 'recommendations failed' };
}

/** `GET /api/autonomy` and `POST /api/autonomy`. */
export async function handleAutonomy(
  req: IncomingMessage,
  res: ServerResponse,
  api: AutonomyApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send: Send = (status, body) => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'recommendations unavailable' });
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'POST') return send(405, { error: 'method not allowed' });
  try {
    if (method === 'GET') return send(200, api.state());
    const posted = await readJsonPost(req, send, limiter, 'recommendation');
    if (!posted) return;
    const result = api.configure(posted.body);
    send(result.ok ? 200 : 400, result);
  } catch (error) {
    send(500, failure(error));
  }
}

/** `POST /api/autonomy/recommend`, body `{lang?}`. Answers when the questions
 *  of this press are done; a refusal is a 409 carrying its reason. */
export async function handleRecommend(
  req: IncomingMessage,
  res: ServerResponse,
  api: AutonomyApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send: Send = (status, body) => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'recommendations unavailable' });
  if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
  const posted = await readJsonPost(req, send, limiter, 'recommendation');
  if (!posted) return;
  try {
    const result = await api.recommend(posted.body);
    send(result.ok ? 200 : 409, result);
  } catch (error) {
    send(500, failure(error));
  }
}
