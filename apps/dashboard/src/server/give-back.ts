// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The GIVE-BACK endpoints (epic 0007 slice 9): `GET /api/give-back` reads the
 * operator's choice and the one issue on offer, `POST /api/give-back` changes
 * the choice, and `POST /api/give-back/fly` claims the offered issue and
 * starts one contribution flight. Both writes are CSRF-guarded JSON posts and
 * share a limiter, since the second posts to GitHub and spends quota. What may
 * be asked is decided in `flight/give-back.ts`, never here.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { GiveBackApi } from '../flight/give-back-execute.js';
import { readJsonPost, sendJson } from './http-util.js';
import type { RateLimiter } from './rate-limit.js';

export const GIVE_BACK_RATE_LIMIT = 10;
export const GIVE_BACK_RATE_WINDOW_MS = 60_000;

type Send = (status: number, body: unknown) => void;

function failure(error: unknown): { error: string } {
  return { error: error instanceof Error ? error.message : 'give-back failed' };
}

/** `GET /api/give-back` and `POST /api/give-back`. */
export async function handleGiveBack(
  req: IncomingMessage,
  res: ServerResponse,
  api: GiveBackApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send: Send = (status, body) => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'give-back unavailable' });
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'POST') return send(405, { error: 'method not allowed' });
  try {
    if (method === 'GET') return send(200, await api.state());
    const posted = await readJsonPost(req, send, limiter, 'give-back');
    if (!posted) return;
    const result = api.configure(posted.body);
    send(result.ok ? 200 : 400, result);
  } catch (error) {
    send(500, failure(error));
  }
}

/** `POST /api/give-back/fly`, body `{number}`: the issue the operator saw. A
 *  refusal is a 409 carrying its reason, which the panel puts into words. */
export async function handleGiveBackFly(
  req: IncomingMessage,
  res: ServerResponse,
  api: GiveBackApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send: Send = (status, body) => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'give-back unavailable' });
  if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
  const posted = await readJsonPost(req, send, limiter, 'give-back');
  if (!posted) return;
  const number = (posted.body as { number?: unknown } | null)?.number;
  if (typeof number !== 'number' || !Number.isInteger(number) || number <= 0) {
    return send(400, { error: 'a positive integer issue number is required' });
  }
  try {
    const result = await api.fly(number);
    send(result.ok ? 200 : 409, result);
  } catch (error) {
    send(500, failure(error));
  }
}
