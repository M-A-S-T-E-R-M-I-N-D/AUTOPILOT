// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The shelf's endpoints (`flight/shelf.ts`): `GET /api/shelf` lists what
 * workshops made, `GET /api/shelf/file` plays or shows one file, and
 * `POST /api/shelf/verdict` saves "keep" or "try again". A file is found only
 * through its own record, never by a path from the address.
 */

import { createReadStream, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream';
import { mediaTypeOf, type ShelfPiece, type ShelfVerdict } from '../flight/shelf.js';
import { readJsonPost, sendJson } from './http-util.js';
import type { RateLimiter } from './rate-limit.js';

export const SHELF_RATE_LIMIT = 30;
export const SHELF_RATE_WINDOW_MS = 60_000;

export interface ShelfAnswer {
  readonly projectId: string;
  /** The piece's own id. */
  readonly id: string;
  readonly verdict: ShelfVerdict;
}

export interface ShelfApi {
  list(projectId: string | undefined): readonly ShelfPiece[];
  file(projectId: string, id: string, name: string): string | null;
  answer(asked: ShelfAnswer): ShelfPiece | null;
}

const queryOf = (req: IncomingMessage): URLSearchParams =>
  new URL(req.url ?? '/', 'http://localhost').searchParams;

export function handleShelf(
  req: IncomingMessage,
  res: ServerResponse,
  api: ShelfApi | undefined,
  headers: Record<string, string>,
): void {
  if (!api) return sendJson(res, headers, 404, { error: 'shelf unavailable' });
  if ((req.method ?? 'GET') !== 'GET')
    return sendJson(res, headers, 405, { error: 'method not allowed' });
  sendJson(res, headers, 200, { pieces: api.list(queryOf(req).get('project') ?? undefined) });
}

/** The asked part of a file: a player seeks, and Safari plays nothing without
 *  it. Null when the range lies outside the file. */
export function rangeOf(
  header: string | undefined,
  size: number,
): { readonly start: number; readonly end: number; readonly partial: boolean } | null {
  const asked = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!asked || (asked[1] === '' && asked[2] === ''))
    return { start: 0, end: size - 1, partial: false };
  const fromEnd = asked[1] === '';
  const start = fromEnd ? Math.max(0, size - Number(asked[2])) : Number(asked[1]);
  const end = fromEnd || asked[2] === '' ? size - 1 : Math.min(Number(asked[2]), size - 1);
  return start <= end ? { start, end, partial: true } : null;
}

export function handleShelfFile(
  req: IncomingMessage,
  res: ServerResponse,
  api: ShelfApi | undefined,
  headers: Record<string, string>,
): void {
  const refuse = (status: number, error: string): void => sendJson(res, headers, status, { error });
  if (!api) return refuse(404, 'shelf unavailable');
  if ((req.method ?? 'GET') !== 'GET') return refuse(405, 'method not allowed');
  const query = queryOf(req);
  const name = query.get('name') ?? '';
  const type = mediaTypeOf(name);
  const path = api.file(query.get('project') ?? '', query.get('piece') ?? '', name);
  if (path === null || type === null) return refuse(404, 'no such file on the shelf');
  let size: number;
  try {
    size = statSync(path).size;
  } catch {
    return refuse(404, 'the file is gone');
  }
  const range = rangeOf(req.headers.range, size);
  if (range === null) {
    res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` });
    res.end();
    return;
  }
  res.writeHead(range.partial ? 206 : 200, {
    ...headers,
    'Content-Type': type,
    // Another site's page may not play or show it either.
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Accept-Ranges': 'bytes',
    'Content-Length': range.end - range.start + 1,
    ...(range.partial ? { 'Content-Range': `bytes ${range.start}-${range.end}/${size}` } : {}),
  });
  if (size === 0) {
    res.end();
    return;
  }
  // `pipeline` also closes the file when the player leaves in the middle, as it
  // does at every jump; `pipe` would leave it open.
  pipeline(createReadStream(path, { start: range.start, end: range.end }), res, () => {});
}

function answerIn(body: unknown): ShelfAnswer | null {
  const { projectId, id, verdict } = (body ?? {}) as Record<string, unknown>;
  if (typeof projectId !== 'string' || typeof id !== 'string') return null;
  return verdict === 'kept' || verdict === 'again' ? { projectId, id, verdict } : null;
}

export async function handleShelfVerdict(
  req: IncomingMessage,
  res: ServerResponse,
  api: ShelfApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'shelf unavailable' });
  if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
  const posted = await readJsonPost(req, send, limiter, 'shelf');
  if (posted === undefined) return;
  const asked = answerIn(posted.body);
  if (asked === null)
    return send(400, { error: 'projectId, id and verdict ("kept" or "again") are needed' });
  try {
    const piece = api.answer(asked);
    if (piece === null) return send(404, { error: 'no such piece on the shelf' });
    send(200, { piece });
  } catch (error) {
    send(500, { error: error instanceof Error ? error.message : 'the answer was not saved' });
  }
}
