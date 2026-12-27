// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import type { UsageWindow } from '../../src/flight/usage-limit.js';
import { weekPace } from '../../src/flight/usage-pace.js';

const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;
const RESET = Date.UTC(2026, 11, 24, 2, 0);
const START = RESET - WEEK;

/** A weekly reading taken when `gone` (0 to 1) of the week had passed. */
const week = (gone: number, used: number | null, over: Partial<UsageWindow> = {}): UsageWindow => ({
  window: 'seven_day',
  utilization: used,
  resetsAt: RESET,
  refused: false,
  readAt: START + gone * WEEK,
  ...over,
});
const paceOf = (reading: UsageWindow, laterMs = 0) => weekPace([reading], reading.readAt + laterMs);

describe('weekPace', () => {
  it('sees room when much of the week would expire unused', () => {
    const pace = paceOf(week(0.5, 0.2));
    expect(pace?.advice).toBe('room');
    expect(pace?.usedAtReset).toBeCloseTo(0.4);
    expect(pace?.runsOutAt).toBeNull();
  });

  it('is even when the use lands near the end of the week', () => {
    expect(paceOf(week(0.5, 0.45))?.advice).toBe('even');
    expect(paceOf(week(0.5, 0.5))?.advice).toBe('even');
  });

  it('warns, with the hour, when the week runs out before its reset', () => {
    const pace = paceOf(week(0.5, 0.75));
    expect(pace?.advice).toBe('ahead');
    expect(pace?.runsOutAt).toBeCloseTo(START + (0.5 / 0.75) * WEEK, -3);
  });

  it('asks for no new flight in the last tenth, even at the end of the week', () => {
    expect(paceOf(week(0.95, 0.9))?.advice).toBe('nearly-out');
    expect(paceOf(week(0.05, 0.95))?.advice).toBe('nearly-out');
  });

  it('says nothing on the first day, when a rate means little', () => {
    expect(paceOf(week(0.05, 0.2))).toBeNull();
    expect(paceOf(week(0.05, 0))).toBeNull();
  });

  it('says nothing from an old, refused, undated, unread or missing reading', () => {
    expect(paceOf(week(0.5, 0.2), HOUR + 1)).toBeNull();
    expect(paceOf(week(0.5, 1, { refused: true }))).toBeNull();
    expect(paceOf(week(0.5, 0.2, { resetsAt: null }))).toBeNull();
    expect(paceOf(week(0.5, null))).toBeNull();
    expect(paceOf(week(0.5, 0.2, { window: 'five_hour' }))).toBeNull();
    expect(weekPace([], RESET)).toBeNull();
  });

  it('sees no room while a window that stops everything is used up', () => {
    const fresh = week(0.5, 0.2);
    const used = { ...fresh, window: 'five_hour', refused: true };
    expect(weekPace([used, fresh], fresh.readAt)).toBeNull();
    const oneModel = { ...used, window: 'seven_day_opus' };
    expect(weekPace([oneModel, fresh], fresh.readAt)?.advice).toBe('room');
  });

  it('says nothing when the reset cannot belong to this week', () => {
    expect(paceOf(week(-0.5, 0.2))).toBeNull();
    expect(paceOf(week(1.1, 0.2))).toBeNull();
  });
});
