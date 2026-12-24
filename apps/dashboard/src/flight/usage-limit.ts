// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isLimitRefusal, type RateLimitReading } from '@autopilot/engine';

/**
 * What the account has left, as Claude Code last said it (the engine's
 * `rate-limit.ts`). The limit belongs to the account, not to one project, so it
 * is one small file beside the database: a flight writes it, the page reads it,
 * and a restart keeps it. It holds no name and no identifier of the account.
 *
 * Best-effort both ways: a flight never fails because this could not be saved,
 * and a file that cannot be read means nothing is known.
 */

export const USAGE_LIMIT_FILE = 'usage-limit.json';

export interface UsageWindow {
  /** The CLI's own name, such as `five_hour` or `seven_day`. */
  readonly window: string;
  /** Used share, 0 to 1. */
  readonly utilization: number | null;
  /** Milliseconds since the epoch. */
  readonly resetsAt: number | null;
  /** This window is used up: nothing runs until it resets. */
  readonly refused: boolean;
  readonly readAt: number;
}

/** How long a reading without a reset time is believed. */
const UNDATED_MS = 60 * 60_000;

const isNumberOrNull = (value: unknown): boolean => value === null || Number.isFinite(value);

function isUsageWindow(value: unknown): value is UsageWindow {
  if (value === null || typeof value !== 'object') return false;
  const w = value as Record<string, unknown>;
  return (
    typeof w['window'] === 'string' &&
    typeof w['refused'] === 'boolean' &&
    Number.isFinite(w['readAt']) &&
    isNumberOrNull(w['utilization']) &&
    isNumberOrNull(w['resetsAt'])
  );
}

function load(path: string): readonly UsageWindow[] {
  try {
    const stored = JSON.parse(readFileSync(path, 'utf8')) as { windows?: unknown };
    return Array.isArray(stored.windows) ? stored.windows.filter(isUsageWindow) : [];
  } catch {
    return [];
  }
}

function windowsOf(reading: RateLimitReading, readAt: number): UsageWindow[] {
  const refusedWindow = isLimitRefusal(reading) ? (reading.window ?? 'usage') : null;
  const toMs = (epoch: number | null): number | null => (epoch === null ? null : epoch * 1000);
  const listed = reading.windows.map((w) => ({
    window: w.window,
    utilization: w.utilization,
    resetsAt: toMs(w.resetsAtEpoch),
    refused: w.status === 'rejected' || w.window === refusedWindow,
    readAt,
  }));
  if (refusedWindow === null || listed.some((w) => w.window === refusedWindow)) return listed;
  const resetsAt = toMs(reading.resetsAtEpoch);
  return [...listed, { window: refusedWindow, utilization: null, resetsAt, refused: true, readAt }];
}

const isStillTrue = (w: UsageWindow, now: number): boolean =>
  now < (w.resetsAt ?? w.readAt + UNDATED_MS);

/** Every window whose last reading still holds, a refusing one first. */
export function readUsageLimit(path: string, now: number): readonly UsageWindow[] {
  return load(path)
    .filter((w) => isStillTrue(w, now))
    .sort((a, b) => Number(b.refused) - Number(a.refused) || a.window.localeCompare(b.window));
}

export function recordUsageLimit(path: string, reading: RateLimitReading, now: number): void {
  const fresh = windowsOf(reading, now);
  const kept = readUsageLimit(path, now).filter((w) => !fresh.some((f) => f.window === w.window));
  try {
    mkdirSync(dirname(path), { recursive: true });
    // Lanes write at the same time: each its own partial file, the last one wins.
    const partial = `${path}.${process.pid}.tmp`;
    writeFileSync(partial, `${JSON.stringify({ windows: [...kept, ...fresh] }, null, 2)}\n`);
    renameSync(partial, path);
  } catch {
    // What is left of the limit is a help, never a reason to stop a flight.
  }
}
