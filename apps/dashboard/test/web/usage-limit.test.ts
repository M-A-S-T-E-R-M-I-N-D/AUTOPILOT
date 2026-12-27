// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** What is left of the Claude account, under the Fly bar. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { translate } from '@autopilot/tokens';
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
let suggestion: unknown = null;
/** The queries the page asked with, in order. */
let asked: URLSearchParams[] = [];
/** Answers that wait until the test lets them go. */
let held: (() => void)[] | null = null;
let isUp = true;
const line = (): HTMLElement => document.getElementById('usage-limit') as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  isUp = true;
  pace = null;
  suggestion = null;
  asked = [];
  held = null;
  document.open();
  document.write(renderShell());
  document.close();
  globalThis.fetch = vi.fn(async (input: unknown) => {
    const url = new URL(String(input), 'http://localhost');
    const isLimit = url.pathname === '/api/usage-limit';
    const fleet = { generatedAt: 1, totals: {}, projects: [], empty: true };
    const body = isLimit ? { windows, pace, suggestion } : fleet;
    if (isLimit) asked = [...asked, url.searchParams];
    const waiting = held;
    if (isLimit && waiting) await new Promise<void>((go) => waiting.push(go));
    return {
      ok: isUp || !isLimit,
      json: async () => body,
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

  it('says the one step that fits what is chosen, in English and in Hebrew', async () => {
    pace = { advice: 'even', usedAtReset: 0.9, runsOutAt: null };
    const used = `Claude usage: 6% of the weekly limit, which resets ${at(RESET)}`;
    const withStep = async (step: unknown): Promise<string> => {
      suggestion = step;
      return shown([limit('seven_day')]);
    };
    const steps = [
      { kind: 'lanes', lanes: 2 },
      { kind: 'model', model: 'sonnet' },
      { kind: 'small', lanes: 1, model: 'haiku' },
    ];
    expect(await withStep(steps[0])).toBe(`${used} Suggestion: set Lanes to 2.`);
    expect(await withStep(steps[1])).toBe(`${used} Suggestion: a cheaper model, sonnet.`);
    expect(await withStep(steps[2])).toBe(
      `${used} If something small cannot wait: one lane, on haiku.`,
    );
    expect(translate('he', 'usagePaceLanes')).toBe('הצעה: לשנות את "נתיבים" ל-{lanes}.');
    expect(translate('he', 'usagePaceModel')).toBe('הצעה: מודל זול יותר, {model}.');
    expect(translate('he', 'usagePaceSmall')).toBe(
      'אם משהו קטן לא יכול לחכות: נתיב אחד, על {model}.',
    );
  });

  it('asks again when the lanes or an engine change, and fills in no field', async () => {
    await shown([limit('seven_day')]);
    const lanes = document.getElementById('fly-lanes') as HTMLInputElement;
    const engine = document.getElementById('fly-engine') as HTMLSelectElement;
    expect(asked.at(-1)?.get('lanes')).toBe('1');
    expect(asked.at(-1)?.get('engines')).toBe('');

    suggestion = { kind: 'lanes', lanes: 2 };
    lanes.value = '3';
    lanes.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(1);
    expect(asked.at(-1)?.get('lanes')).toBe('3');
    expect(asked.at(-1)?.get('engines')).toBe(',,,');
    expect(line().textContent).toContain('Suggestion: set Lanes to 2.');
    expect(lanes.value).toBe('3');

    engine.value = 'codex';
    engine.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(1);
    expect(asked.at(-1)?.get('engines')).toBe('codex,,,');
  });

  it('asks nothing more when a change leaves the choice as it was', async () => {
    await shown([limit('seven_day')]);
    const before = asked.length;
    const budget = document.getElementById('fly-budget') as HTMLInputElement;
    budget.value = '5';
    budget.dispatchEvent(new Event('input', { bubbles: true }));
    budget.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(1);
    expect(asked).toHaveLength(before);
  });

  it('drops an answer about lanes that are no longer chosen', async () => {
    await shown([limit('seven_day')]);
    const lanes = document.getElementById('fly-lanes') as HTMLInputElement;
    const choose = async (count: string, step: unknown): Promise<void> => {
      suggestion = step;
      lanes.value = count;
      lanes.dispatchEvent(new Event('input', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(1);
    };
    const waiting: (() => void)[] = [];
    held = waiting;
    await choose('5', { kind: 'lanes', lanes: 4 });
    held = null;
    await choose('3', { kind: 'lanes', lanes: 2 });
    waiting.forEach((go) => go());
    await vi.advanceTimersByTimeAsync(1);
    expect(line().textContent).toContain('set Lanes to 2.');
  });

  it('takes back a suggestion for an earlier choice when nobody answers for the new one', async () => {
    suggestion = { kind: 'lanes', lanes: 2 };
    expect(await shown([limit('seven_day')])).toContain('set Lanes to 2.');
    isUp = false;
    const lanes = document.getElementById('fly-lanes') as HTMLInputElement;
    lanes.value = '2';
    lanes.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(1);
    expect(line().textContent).toBe(
      `Claude usage: 6% of the weekly limit, which resets ${at(RESET)}`,
    );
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
