// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { UsageWindow } from '../flight/usage-limit.js';
import { weekPace } from '../flight/usage-pace.js';
import { sendJson } from './http-util.js';

/** `GET /api/usage-limit`: what the account has left, as the last flight heard
 *  it from Claude Code, and what the week's pace advises. Reads one local file and asks nobody. */
export function handleUsageLimit(
  req: IncomingMessage,
  res: ServerResponse,
  read: (() => readonly UsageWindow[]) | undefined,
  headers: Record<string, string>,
): void {
  if ((req.method ?? 'GET') !== 'GET') {
    sendJson(res, headers, 405, { error: 'method not allowed' });
    return;
  }
  const windows = read?.() ?? [];
  sendJson(res, headers, 200, { windows, pace: weekPace(windows, Date.now()) });
}
