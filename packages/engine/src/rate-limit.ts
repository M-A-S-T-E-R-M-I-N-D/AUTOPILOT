// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The account's real usage limit, as Claude Code itself reports it. A
 * `stream-json` session carries a `rate_limit_event` that names the status, the
 * window and the moment it resets (measured on Claude Code 2.1.355, 2026-12-22,
 * signed in with a subscription). Until now it was skipped, and a dry quota was
 * waited out by a guess of 60, 120 and 240 minutes.
 *
 * Pure and defensive: the shape is the CLI's, so whatever cannot be read is
 * `null`, and a caller without a reading does what it did before. The SDK
 * reference documents `status`, `resetsAt` and `utilization`; `unifiedWindows`
 * was only seen on the wire, so nothing depends on it being there.
 */

/** One usage window: how full it is and when it empties. */
export interface RateLimitWindow {
  /** The CLI's own name for it, such as `five_hour` or `seven_day`. */
  readonly window: string;
  /** Used share, 0 to 1. */
  readonly utilization: number | null;
  /** Unix seconds. */
  readonly resetsAtEpoch: number | null;
  readonly status: string | null;
}

/** One `rate_limit_event`. */
export interface RateLimitReading {
  /** `rejected` is the one that stops work; every other status lets it go on. */
  readonly status: string;
  /** The window {@link status} and {@link resetsAtEpoch} speak of. */
  readonly window: string | null;
  /** Unix seconds. */
  readonly resetsAtEpoch: number | null;
  readonly windows: readonly RateLimitWindow[];
}

/** Waited past the reset, so the retry does not race the server's clock. */
export const RESET_MARGIN_MIN = 1;

const REJECTED = 'rejected';
/** A reset this long ago is still the one that ended the refusal. */
const JUST_PASSED_SEC = 10 * 60;
/** No window is longer than a month; further off is a misread number. */
const FURTHEST_RESET_SEC = 32 * 24 * 60 * 60;

type Fields = Record<string, unknown>;

const fieldsOf = (value: unknown): Fields | null =>
  value !== null && typeof value === 'object' ? (value as Fields) : null;
const textOf = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const numberOf = (value: unknown): number | null =>
  Number.isFinite(value) ? (value as number) : null;

function windowOf(name: string, fields: Fields): RateLimitWindow {
  return {
    window: name,
    utilization: numberOf(fields['utilization']),
    resetsAtEpoch: numberOf(fields['resetsAt']),
    status: textOf(fields['status']),
  };
}

function windowsOf(info: Fields, named: string | null): RateLimitWindow[] {
  const listed = fieldsOf(info['unifiedWindows']);
  if (listed === null) return named === null ? [] : [windowOf(named, info)];
  return Object.entries(listed).flatMap(([name, value]) => {
    const fields = fieldsOf(value);
    return fields === null ? [] : [windowOf(name, fields)];
  });
}

/** The reading one stream event carries, or null when it is not one. */
export function rateLimitFromEvent(event: Record<string, unknown>): RateLimitReading | null {
  if (event['type'] !== 'rate_limit_event') return null;
  const info = fieldsOf(event['rate_limit_info']);
  const status = textOf(info?.['status']);
  if (info === null || status === null) return null;
  const window = textOf(info['rateLimitType']);
  return {
    status,
    window,
    resetsAtEpoch: numberOf(info['resetsAt']),
    windows: windowsOf(info, window),
  };
}

/**
 * The reading that explains how a session ended: the newest one, except that a
 * refusal is not forgotten when another window is reported as fine after it.
 */
export function latestRateLimit(
  previous: RateLimitReading | null,
  next: RateLimitReading,
): RateLimitReading {
  return previous?.status === REJECTED && next.status !== REJECTED ? previous : next;
}

/**
 * Whole minutes until work may start again, or null when the reading does not
 * say so reliably and the caller has to guess.
 */
export function minutesUntilReset(
  reading: RateLimitReading | null,
  nowEpoch: number,
): number | null {
  if (reading === null || reading.status !== REJECTED || reading.resetsAtEpoch === null) {
    return null;
  }
  const left = reading.resetsAtEpoch - nowEpoch;
  if (left < -JUST_PASSED_SEC || left > FURTHEST_RESET_SEC) return null;
  return Math.max(0, Math.ceil(left / 60)) + RESET_MARGIN_MIN;
}

/** True when the account limit is what stopped the session. */
export function isLimitRefusal(reading: RateLimitReading | undefined): reading is RateLimitReading {
  return reading?.status === REJECTED;
}

/** "the five_hour limit resets at 2026-12-23T07:26:40Z", or without the time
 *  when the reading has none that a clock can show. */
export function describeReset(reading: RateLimitReading): string {
  const name = `the ${reading.window ?? 'usage'} limit`;
  const at = new Date((reading.resetsAtEpoch ?? Number.NaN) * 1000);
  return Number.isNaN(at.getTime())
    ? `${name} is used up`
    : `${name} resets at ${at.toISOString().replace(/\.\d{3}Z$/, 'Z')}`;
}
