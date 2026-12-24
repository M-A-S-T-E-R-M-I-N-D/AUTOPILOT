// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** What is left of the Claude account, under the Fly bar. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderShell, clientJs } from '../../src/web/shell.js';

const RESET = Date.UTC(2026, 11, 25, 9, 0);
const LATER = RESET + 86_400_000;
const at = (ms: number): string =>
  new Date(ms).toLocaleString('en', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const limit = (window: string, over: object = {}) => ({
  window,
  utilization: 0.064,
  resetsAt: RESET,
  refused: false,
  readAt: 1,
  ...over,
});

let windows: unknown[] = [];
let pace: unknown = null;
let isUp = true;
const line = (): HTMLElement => document.getElementById('usage-limit') as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  isUp = true;
  pace = null;
  document.open();
  document.write(renderShell());
  document.close();
  globalThis.fetch = vi.fn(async (input: unknown) => {
    const isLimit = String(input) === '/api/usage-limit';
    const fleet = { generatedAt: 1, totals: {}, projects: [], empty: true };
    return {
      ok: isUp || !isLimit,
      json: async () => (isLimit ? { windows, pace } : fleet),
    } as Response;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function shown(given: unknown[]): Promise<string> {
  windows = given;
  new Function(clientJs())();
  await vi.advanceTimersByTimeAsync(1);
  return line().hidden ? '(hidden)' : (line().textContent ?? '');
}

describe('the usage line', () => {
  it('stays away while nothing is known', async () => {
    expect(await shown([])).toBe('(hidden)');
    expect(await shown([limit('five_hour', { utilization: null })])).toBe('(hidden)');
  });

  it('says how full each window is and when it resets', async () => {
    expect(
      await shown([
        limit('five_hour', { utilization: 0.5 }),
        limit('seven_day', { resetsAt: LATER }),
      ]),
    ).toBe(
      `Claude usage: 50% of the 5-hour limit, which resets ${at(RESET)} · ` +
        `6% of the weekly limit, which resets ${at(LATER)}`,
    );
  });

  it('says that nothing is left, and names the reset that comes last', async () => {
    const both = [
      limit('five_hour', { refused: true }),
      limit('seven_day', { refused: true, resetsAt: LATER }),
    ];
    expect(await shown(both)).toBe(
      `No Claude usage left. The weekly limit resets ${at(LATER)}; flights can go on then.`,
    );
  });

  it('gives no time when it was told none', async () => {
    expect(await shown([limit('five_hour', { refused: true, resetsAt: null })])).toBe(
      'No Claude usage left in the 5-hour limit. Try again later.',
    );
  });

  it('does not say that nothing is left when only one model is used up', async () => {
    expect(await shown([limit('seven_day_opus', { refused: true, utilization: null })])).toBe(
      `Claude usage: 100% of the limit “seven day opus”, which resets ${at(RESET)}`,
    );
  });

  it('adds what the pace of the week advises, and nothing when it is even', async () => {
    const used = `Claude usage: 6% of the weekly limit, which resets ${at(RESET)}`;
    const withPace = (advice: string): Promise<string> => {
      pace = { advice, usedAtReset: 0.41, runsOutAt: LATER };
      return shown([limit('seven_day')]);
    };
    expect(await withPace('room')).toBe(
      `${used} At this pace about 41% of the week is used when it resets: there is room to fly more.`,
    );
    expect(await withPace('ahead')).toBe(
      `${used} At this pace the week runs out ${at(LATER)}, before it resets.`,
    );
    expect(await withPace('nearly-out')).toBe(
      `${used} Less than a tenth of the week is left: better to start no new flight before it resets.`,
    );
    expect(await withPace('even')).toBe(used);
  });

  it('keeps the last line when a poll fails, and follows the next good one', async () => {
    const first = await shown([limit('seven_day')]);
    isUp = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(line().textContent).toBe(first);
    isUp = true;
    windows = [];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(line().hidden).toBe(true);
  });
});
