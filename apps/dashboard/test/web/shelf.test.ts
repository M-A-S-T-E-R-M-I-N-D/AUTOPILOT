// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** THE SHELF on the page: hear or see what was made, and answer. */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { STRINGS } from '@autopilot/tokens';
import { renderShell, clientJs } from '../../src/web/shell.js';

const piece = (firing: number, over: object = {}) => ({
  id: `${firing}-1`,
  projectId: 'fly-beats',
  firing,
  madeAt: firing,
  tool: 'Suhina',
  title: 'A <b>calm</b> beat',
  costUsd: 0.4,
  files: [{ name: 'calm.wav', note: '8 bars, 90 bpm' }],
  verdict: null,
  ...over,
});
const fleet = (firings: number) => ({
  generatedAt: 1,
  totals: {},
  projects: firings === 0 ? [] : [{ id: 'fly-beats', name: 'beats', firings }],
  empty: firings === 0,
});

type Page = typeof globalThis & { syncShelf: (state: unknown) => void };
let pieces: unknown[] = [];
let posted: unknown[] = [];
let isSaved = true;
const asks = () =>
  vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith('/api/shelf')).length;
const settle = () => vi.advanceTimersByTimeAsync(1);

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  posted = [];
  isSaved = true;
  document.open();
  document.write(renderShell());
  document.close();
  globalThis.fetch = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/shelf/verdict') {
      const body = JSON.parse(String(init?.body)) as { verdict: string };
      posted.push(body);
      return { ok: isSaved, json: async () => ({ piece: piece(1, body) }) } as Response;
    }
    const answer = url.startsWith('/api/shelf') ? { pieces } : fleet(0);
    return { ok: true, json: async () => answer } as Response;
  });
  new Function(`${clientJs()}\n;globalThis.syncShelf = syncShelf;`)();
  await settle();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const show = async (made: unknown[], firings = 1): Promise<HTMLElement> => {
  pieces = made;
  (globalThis as Page).syncShelf(fleet(firings));
  await settle();
  return document.getElementById('shelf') as HTMLElement;
};

describe('the shelf', () => {
  it('stays away, and asks nothing, until something was flown', async () => {
    const shelf = await show([], 0);
    expect(shelf.hidden).toBe(true);
    expect(asks()).toBe(0);
  });

  it('plays a sound with its note, and shows words from the folder as text', async () => {
    const shelf = await show([piece(1)]);
    expect(shelf.hidden).toBe(false);
    expect(shelf.querySelector('h3')?.textContent).toBe('A <b>calm</b> beat');
    expect(shelf.querySelector('b')).toBeNull();
    const player = shelf.querySelector('audio');
    expect(player?.getAttribute('src')).toBe(
      '/api/shelf/file?project=fly-beats&piece=1-1&name=calm.wav',
    );
    expect(player?.preload).toBe('none');
    expect(shelf.querySelector('figcaption')?.textContent).toBe('8 bars, 90 bpm');
    expect(shelf.textContent).toContain('Made with Suhina · $0.40');
  });

  it('shows a picture with what was asked for as its description', async () => {
    const files = [{ name: 'fox.png', note: null }];
    const shelf = await show([piece(1, { title: 'A fox', files })]);
    expect(shelf.querySelector('img')?.alt).toBe('A fox');
    expect(shelf.querySelector('audio')).toBeNull();
  });

  it('reads again only after another firing, and never while something plays', async () => {
    const shelf = await show([piece(1)]);
    await show([piece(1)]);
    expect(asks()).toBe(1);
    const player = shelf.querySelector('audio') as HTMLAudioElement;
    const paused = vi.spyOn(player, 'paused', 'get').mockReturnValue(false);
    await show([piece(2), piece(1)], 2);
    expect(asks()).toBe(1);
    paused.mockReturnValue(true);
    await show([piece(2), piece(1)], 2);
    expect(shelf.querySelectorAll('audio')).toHaveLength(2);
  });

  it('looks once more, for a piece that was still being copied', async () => {
    const shelf = await show([]);
    pieces = [piece(1)];
    await vi.advanceTimersByTimeAsync(5000);
    expect(shelf.querySelectorAll('li')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asks()).toBe(2);
  });

  it('shows six pieces, then all', async () => {
    const shelf = await show(Array.from({ length: 8 }, (_, i) => piece(i)));
    expect(shelf.querySelectorAll('li')).toHaveLength(6);
    document.getElementById('shelf-more')?.click();
    expect(shelf.querySelectorAll('li')).toHaveLength(8);
    expect(document.getElementById('shelf-more')?.hidden).toBe(true);
  });

  it('saves the answer, and leaves the player as it is', async () => {
    const shelf = await show([piece(1)]);
    const player = shelf.querySelector('audio');
    (shelf.querySelectorAll('.shelf-answer')[1] as HTMLButtonElement).click();
    await settle();
    expect(posted).toEqual([{ projectId: 'fly-beats', id: '1-1', verdict: 'again' }]);
    const again = shelf.querySelectorAll('.shelf-answer')[1];
    expect(again?.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(again);
    expect(shelf.querySelector('audio')).toBe(player);
  });

  it('does not look answered when the answer was not saved', async () => {
    isSaved = false;
    const shelf = await show([piece(1)]);
    (shelf.querySelector('.shelf-answer') as HTMLButtonElement).click();
    await settle();
    const keep = shelf.querySelector('.shelf-answer') as HTMLButtonElement;
    expect([keep.getAttribute('aria-pressed'), keep.disabled]).toEqual(['false', false]);
  });

  it('has its words in both languages', () => {
    for (const key of Object.keys(STRINGS.en).filter((k) => k.startsWith('shelf')))
      expect(STRINGS.he[key as keyof typeof STRINGS.he], key).toBeTruthy();
  });
});
