// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  describeReset,
  isLimitRefusal,
  latestRateLimit,
  minutesUntilReset,
  rateLimitFromEvent,
  RESET_MARGIN_MIN,
  type RateLimitReading,
} from '../src/rate-limit.js';

const NOW = 1_798_000_000;
const MIN = 60;
const DAY = 24 * 60 * MIN;

/** The event a one-word headless call printed on Claude Code 2.1.355
 *  (2026-12-22), with only the account's own identifiers left out. */
const RECORDED = {
  type: 'rate_limit_event',
  rate_limit_info: {
    status: 'allowed',
    resetsAt: 1798077600,
    rateLimitType: 'seven_day',
    overageStatus: 'rejected',
    isUsingOverage: false,
    unifiedWindows: {
      seven_day: { utilization: 0.06, resetsAt: 1798077600, status: 'allowed' },
    },
  },
};

const rejected = (resetsAtEpoch: number | null): RateLimitReading => ({
  status: 'rejected',
  window: 'five_hour',
  resetsAtEpoch,
  windows: [],
});

describe('rateLimitFromEvent', () => {
  it('reads the recorded event: the status, the window it speaks of, and every window', () => {
    expect(rateLimitFromEvent(RECORDED)).toEqual({
      status: 'allowed',
      window: 'seven_day',
      resetsAtEpoch: 1798077600,
      windows: [
        { window: 'seven_day', utilization: 0.06, resetsAtEpoch: 1798077600, status: 'allowed' },
      ],
    });
  });

  it('takes the window from the event itself when no list of windows comes with it', () => {
    const event = {
      type: 'rate_limit_event',
      rate_limit_info: {
        status: 'rejected',
        resetsAt: NOW,
        rateLimitType: 'five_hour',
        utilization: 1,
      },
    };
    expect(rateLimitFromEvent(event)?.windows).toEqual([
      { window: 'five_hour', utilization: 1, resetsAtEpoch: NOW, status: 'rejected' },
    ]);
  });

  it('keeps what it can read and says null for what it cannot', () => {
    const event = {
      type: 'rate_limit_event',
      rate_limit_info: {
        status: 'rejected',
        resetsAt: 'soon',
        unifiedWindows: { five_hour: { utilization: 'full' }, seven_day: null },
      },
    };
    expect(rateLimitFromEvent(event)).toEqual({
      status: 'rejected',
      window: null,
      resetsAtEpoch: null,
      windows: [{ window: 'five_hour', utilization: null, resetsAtEpoch: null, status: null }],
    });
  });

  it.each([
    ['another event', { type: 'assistant', rate_limit_info: { status: 'allowed' } }],
    ['no info', { type: 'rate_limit_event' }],
    ['info that is null', { type: 'rate_limit_event', rate_limit_info: null }],
    ['no status', { type: 'rate_limit_event', rate_limit_info: { resetsAt: NOW } }],
  ])('is null for %s', (_name, event) => {
    expect(rateLimitFromEvent(event)).toBeNull();
  });
});

describe('latestRateLimit', () => {
  const allowed: RateLimitReading = { ...rejected(NOW), status: 'allowed', window: 'seven_day' };

  it('takes the newer reading', () => {
    expect(latestRateLimit(null, allowed)).toBe(allowed);
    expect(latestRateLimit(allowed, rejected(NOW))).toEqual(rejected(NOW));
  });

  it('keeps a refusal when another window is reported as fine after it', () => {
    const refusal = rejected(NOW);
    expect(latestRateLimit(refusal, allowed)).toBe(refusal);
  });

  it('takes the later of two refusals', () => {
    const later = rejected(NOW + DAY);
    expect(latestRateLimit(rejected(NOW), later)).toBe(later);
  });
});

describe('describeReset and isLimitRefusal', () => {
  it('names the window and the time', () => {
    expect(describeReset(rejected(NOW))).toBe('the five_hour limit resets at 2026-12-23T04:26:40Z');
    expect(describeReset({ ...rejected(NOW), window: null })).toMatch(/^the usage limit resets at/);
  });

  it('never invents a time', () => {
    expect(describeReset(rejected(null))).toBe('the five_hour limit is used up');
    expect(describeReset(rejected(9e15))).toBe('the five_hour limit is used up');
  });

  it('calls only a rejected reading a refusal', () => {
    expect(isLimitRefusal(rejected(null))).toBe(true);
    expect(isLimitRefusal({ ...rejected(NOW), status: 'allowed_warning' })).toBe(false);
    expect(isLimitRefusal(undefined)).toBe(false);
  });
});

describe('minutesUntilReset', () => {
  it('is the time left plus a margin, in whole minutes, rounded up', () => {
    expect(minutesUntilReset(rejected(NOW + 180 * MIN), NOW)).toBe(180 + RESET_MARGIN_MIN);
    expect(minutesUntilReset(rejected(NOW + 180 * MIN + 1), NOW)).toBe(181 + RESET_MARGIN_MIN);
  });

  it('is only the margin when the reset has just passed', () => {
    expect(minutesUntilReset(rejected(NOW), NOW)).toBe(RESET_MARGIN_MIN);
    expect(minutesUntilReset(rejected(NOW - 10 * MIN), NOW)).toBe(RESET_MARGIN_MIN);
  });

  it('is null when nothing trustworthy says when: no reading, no reset, or one that cannot be', () => {
    expect(minutesUntilReset(null, NOW)).toBeNull();
    expect(minutesUntilReset(rejected(null), NOW)).toBeNull();
    expect(minutesUntilReset(rejected(NOW - 10 * MIN - 1), NOW)).toBeNull();
    expect(minutesUntilReset(rejected(NOW + 32 * DAY + 1), NOW)).toBeNull();
    // Milliseconds where seconds belong.
    expect(minutesUntilReset(rejected((NOW + 60) * 1000), NOW)).toBeNull();
  });

  it('is null when the limit was not the thing that refused', () => {
    expect(minutesUntilReset({ ...rejected(NOW + 60), status: 'allowed_warning' }, NOW)).toBeNull();
  });
});
