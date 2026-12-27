// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { UsageWindow } from './usage-limit.js';

/**
 * Pace by the real reset: is the week's allowance going to last, or to expire
 * unused? It compares the share used with the share of the week that has
 * passed, both at the moment of the reading. Advice only: it starts no flight,
 * slows none down and raises no cap. The operator reads it and decides.
 */

export type PaceAdvice = 'room' | 'even' | 'ahead' | 'nearly-out';

export interface WeekPace {
  readonly advice: PaceAdvice;
  /** The share that will be used at the reset if the week goes on like this;
   *  over 1 when it runs out before. */
  readonly usedAtReset: number;
  /** Milliseconds since the epoch, when it runs out before the reset. */
  readonly runsOutAt: number | null;
}

const WEEK_MS = 7 * 24 * 60 * 60_000;
/** Everything on the account uses the week, so an hour-old reading is history. */
const FRESH_MS = 60 * 60_000;
/** Before this share of the week has passed, a rate says little. */
const TOO_EARLY = 0.1;
const NEARLY_OUT = 0.9;
/** Under this at the reset, a real part of the week would expire. */
const ROOM_BELOW = 0.8;

/** These windows stop every session; one model's own limit leaves the others. */
const STOPS_ALL = new Set(['five_hour', 'seven_day', 'usage']);

/** What the weekly reading advises, or null when it cannot say. Nothing flies
 *  while a window is used up, so there is no "room" to point at then. */
export function weekPace(windows: readonly UsageWindow[], now: number): WeekPace | null {
  if (windows.some((w) => w.refused && STOPS_ALL.has(w.window))) return null;
  const week = windows.find((w) => w.window === 'seven_day');
  if (!week || week.utilization === null || week.resetsAt === null) return null;
  if (now - week.readAt > FRESH_MS) return null;
  const start = week.resetsAt - WEEK_MS;
  const passed = (week.readAt - start) / WEEK_MS;
  if (passed <= 0 || passed > 1) return null;

  const used = week.utilization;
  const usedAtReset = used / passed;
  const runsOutAt = usedAtReset > 1 ? start + (passed / used) * WEEK_MS : null;
  if (used >= NEARLY_OUT) return { advice: 'nearly-out', usedAtReset, runsOutAt };
  if (passed < TOO_EARLY) return null;
  if (runsOutAt !== null) return { advice: 'ahead', usedAtReset, runsOutAt };
  return { advice: usedAtReset < ROOM_BELOW ? 'room' : 'even', usedAtReset, runsOutAt };
}
