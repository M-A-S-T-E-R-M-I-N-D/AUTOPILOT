// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** The person's own Claude rule files, under the Fly bar. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { translate, type StringKey } from '@autopilot/tokens';
import { renderShell, clientJs } from '../../src/web/shell.js';

let state: unknown;
let isKept: boolean;
let posted: { include?: boolean }[];
let asked: (string | null)[];
/** Answers to a save that wait until the test lets them go. */
let held: (() => void)[] | null;
const host = (): HTMLElement => document.getElementById('own-rules') as HTMLElement;
const box = (): HTMLInputElement | null => host().querySelector('input');
const note = (): string => document.getElementById('own-rules-note')?.textContent ?? '';
const words = (key: StringKey): string => translate('en', key);

beforeEach(() => {
  vi.useFakeTimers();
  state = { kind: 'none' };
  isKept = true;
  posted = [];
  asked = [];
  held = null;
  document.open();
  document.write(renderShell());
  document.close();
  globalThis.fetch = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const fleet = { generatedAt: 1, totals: {}, projects: [], empty: true };
    if (url.pathname !== '/api/own-rules') return { ok: true, json: async () => fleet } as Response;
    if (init?.method === 'POST') {
      posted = [...posted, JSON.parse(String(init.body)) as { include?: boolean }];
      const waiting = held;
      if (waiting) await new Promise<void>((go) => waiting.push(go));
      if (isKept) state = { ...(state as object), include: posted.at(-1)?.include };
      return { ok: isKept, json: async () => ({}) } as Response;
    }
    asked = [...asked, url.searchParams.get('folder')];
    const answer = state;
    return { ok: true, json: async () => answer } as Response;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function lockOn(folder: string, answer: unknown): Promise<void> {
  state = answer;
  const field = document.getElementById('fly-folder') as HTMLInputElement;
  field.value = folder;
  // No event: "Use this folder" and "Resume" fill the bar in the same way.
  await vi.advanceTimersByTimeAsync(501);
}
async function open(): Promise<void> {
  new Function(clientJs())();
  await vi.advanceTimersByTimeAsync(1);
}

describe("the line about the person's own Claude rules", () => {
  it('stays away from somebody who has none', async () => {
    await open();
    expect(host().hidden).toBe(true);
    await lockOn('/homes/shop', { kind: 'none' });
    expect(host().hidden).toBe(true);
    expect(host().textContent).toBe('');
    expect(asked.at(-1)).toBe('/homes/shop');
  });

  // As in pr-review.ts: a run in which every test passed went red over this.
  it('looks no more once the page is gone, also when an answer comes late', async () => {
    const late: (() => void)[] = [];
    const answers = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: string, init?: RequestInit) => {
      if (input.startsWith('/api/own-rules')) await new Promise<void>((go) => late.push(go));
      return answers(input, init);
    }) as typeof fetch;
    await open();
    expect(late).toHaveLength(1);
    const lost = vi.fn();
    process.on('unhandledRejection', lost);
    vi.stubGlobal('document', undefined);
    try {
      late[0]!();
      await vi.advanceTimersByTimeAsync(501);
      vi.useRealTimers();
      await new Promise((go) => setTimeout(go, 0));
    } finally {
      vi.unstubAllGlobals();
      process.off('unhandledRejection', lost);
    }
    expect(lost).not.toHaveBeenCalled();
  });

  it('is a switch that is on, with its words tied to it', async () => {
    await open();
    await lockOn('/homes/shop', { kind: 'switch', include: true });
    expect(host().hidden).toBe(false);
    expect(box()?.checked).toBe(true);
    expect(box()?.closest('label')?.textContent?.trim()).toBe(words('ownRulesFollow'));
    expect(box()?.getAttribute('aria-describedby')).toBe('own-rules-note');
    expect(note()).toBe(words('ownRulesOn'));
  });

  it('keeps a no, and says what is lost', async () => {
    await open();
    await lockOn('/homes/shop', { kind: 'switch', include: true });
    const before = box();
    before?.click();
    await vi.advanceTimersByTimeAsync(1);
    expect(posted).toEqual([{ include: false }]);
    expect(box()).toBe(before); // the same control: the keyboard keeps its place
    expect(box()?.disabled).toBe(false); // disabling it would drop the focus
    expect(note()).toBe(words('ownRulesOff'));
  });

  it('goes back when the choice was not kept', async () => {
    await open();
    await lockOn('/homes/shop', { kind: 'switch', include: true });
    isKept = false;
    box()?.click();
    await vi.advanceTimersByTimeAsync(1);
    expect(box()?.checked).toBe(true);
    expect(note()).toBe(words('ownRulesOn'));
  });

  it('has no switch where those files do not reach, and says so', async () => {
    await open();
    await lockOn('/homes/shop', { kind: 'switch', include: true });
    await lockOn('/work/shop', { kind: 'out-of-reach' });
    expect(box()).toBeNull();
    expect(note()).toBe(words('ownRulesOutOfReach'));
    await lockOn('/homes/shop', { kind: 'switch', include: false });
    expect(box()?.checked).toBe(false);
  });

  it('adds what the project or another engine takes away', async () => {
    await open();
    const all = { kind: 'switch', include: true, projectLeavesOut: true, otherEngine: true };
    await lockOn('/homes/shop', all);
    expect(note()).toBe(
      ['ownRulesOn', 'ownRulesProjectLeavesOut', 'ownRulesOtherEngine']
        .map((key) => words(key as StringKey))
        .join(' '),
    );
    await lockOn('/homes/two', { kind: 'none', include: true, otherEngine: true });
    expect(box()).toBeNull();
    expect(note()).toBe(words('ownRulesOtherEngine'));
  });

  it('asks again when the engine changes, and only then', async () => {
    await open();
    await lockOn('/homes/shop', { kind: 'switch', include: true });
    const before = asked.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(before);
    (document.getElementById('fly-engine') as HTMLSelectElement).value = 'codex';
    await vi.advanceTimersByTimeAsync(501);
    expect(asked).toHaveLength(before + 1);
  });

  it('shows no switch for a folder chosen while a save was on its way', async () => {
    await open();
    await lockOn('/homes/shop', { kind: 'switch', include: true });
    held = [];
    box()?.click();
    await lockOn('/work/shop', { kind: 'out-of-reach', include: true });
    held.forEach((go) => go());
    await vi.advanceTimersByTimeAsync(1);
    expect(box()).toBeNull();
    expect(note()).toBe(words('ownRulesOutOfReach'));
  });
});
