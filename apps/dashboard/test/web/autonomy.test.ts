// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The recommendations panel (plan 0037), driven through the REAL client
 * bundle: the consent before the switch, what a press posts, and that a
 * recommendation is shown as text with nothing to apply it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientJs, renderShell } from '../../src/web/shell.js';

const FLEET = {
  generatedAt: 1,
  totals: { projects: 0, flying: 0, needsYou: 0, firings: 0, shipped: 0, openFindings: 0, cost: 0 },
  projects: [],
  empty: true,
};
const CAPS = { callsPerDay: 20, usdPerDay: 1 };
const OFF = {
  settings: { mode: 'off', consentedAt: null, caps: CAPS },
  used: { calls: 0, usd: 0 },
  waiting: [],
  score: { answered: 0, agreed: 0, wrongApprovals: 0, left: 0 },
};
const item = (title: string, advice: unknown) => ({
  taskId: title,
  projectId: 'p/1',
  project: 'Shop',
  title,
  advice,
});
const ON = {
  settings: { mode: 'recommend', consentedAt: 1, caps: CAPS },
  used: { calls: 3, usd: 0.0312 },
  waiting: [
    item('<img src=x onerror=alert(1)>', {
      verdict: 'approve',
      basis: 'model',
      why: '<b>Small</b> and clear.',
    }),
    item('Delete it', { verdict: 'leave', basis: 'guarded', why: 'raw words' }),
    item('Not asked yet', null),
  ],
  score: { answered: 9, agreed: 7, wrongApprovals: 1, left: 4 },
};

let posts: { url: string; body: Record<string, unknown> }[];

function boot(state: unknown, reply: unknown = { ok: true }, projectId?: string): void {
  document.open();
  document.write(renderShell(projectId));
  document.close();
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/autonomy')) {
      if (init?.method !== 'POST') return { ok: true, json: async () => state };
      posts.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
      return { ok: true, json: async () => reply };
    }
    return { ok: true, json: async () => FLEET };
  }) as unknown as typeof fetch;
  new Function(clientJs())();
}

const one = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
};
const shown = (): Promise<HTMLElement> => vi.waitFor(() => one('#autonomy-panel details'));
const button = (label: string): HTMLButtonElement => {
  const all = [...document.querySelectorAll<HTMLButtonElement>('#autonomy-panel button')];
  const found = all.find((b) => b.textContent === label);
  if (!found) throw new Error(`missing button ${label}`);
  return found;
};
const text = (): string => one('#autonomy-panel').textContent ?? '';

beforeEach(() => {
  posts = [];
});
afterEach(() => vi.restoreAllMocks());

describe('the recommendations panel', () => {
  it('is closed and off, says what it costs, and turns on only after the box is ticked', async () => {
    boot(OFF);
    await shown();
    expect(one<HTMLDetailsElement>('#autonomy-panel details').open).toBe(false);
    expect(text()).toContain('up to 20 questions and about $1 in 24 hours');
    expect(text()).toContain('it never approves, rejects, changes or starts anything');
    expect(text()).toContain('Nothing to compare with your answers yet.');
    const on = button('Turn on');
    expect(on.disabled).toBe(true);
    const agree = one<HTMLInputElement>('#autonomy-agree');
    agree.checked = true;
    agree.dispatchEvent(new Event('change', { bubbles: true }));
    expect(on.disabled).toBe(false);
    on.click();
    await vi.waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: '/api/autonomy',
      body: { mode: 'recommend', consent: true },
    });
  });

  it('shows each recommendation as text, with no button that applies it', async () => {
    boot(ON);
    await shown();
    expect(document.querySelector('#autonomy-panel img, #autonomy-panel b')).toBeNull();
    expect(text()).toContain('<b>Small</b> and clear.');
    expect(text()).toContain('It mentions deleting');
    expect(text()).not.toContain('raw words');
    expect(text()).not.toContain('Not asked yet');
    expect(text()).toContain('Waiting without a recommendation: 1.');
    expect(text()).toContain('3 of 20 questions, $0.03 of $1.');
    expect(text()).toContain(
      '7 of 9 matched your answer. Said approve, and you rejected: 1. Left to you, not counted: 4.',
    );
    expect(one('#autonomy-panel a').getAttribute('href')).toBe('/p/p%2F1');
    const labels = [...document.querySelectorAll('#autonomy-panel button')].map(
      (b) => b.textContent,
    );
    expect(labels).toEqual(['Recommend on what waits', 'Turn off']);
  });

  it('asks on the press only, and says why it stopped', async () => {
    boot(ON, { ok: true, asked: 0, stopped: 'cap' });
    await shown();
    expect(posts).toEqual([]);
    button('Recommend on what waits').click();
    await vi.waitFor(() => expect(text()).toContain('The limit for 24 hours is reached.'));
    expect(posts).toEqual([
      { url: '/api/autonomy/recommend', body: { lang: document.documentElement.lang } },
    ]);
  });

  it('turns off with one press', async () => {
    boot(ON);
    await shown();
    button('Turn off').click();
    await vi.waitFor(() =>
      expect(posts).toEqual([{ url: '/api/autonomy', body: { mode: 'off' } }]),
    );
  });

  it('offers no question when the record cannot be read', async () => {
    boot({ ...ON, used: null, waiting: [] });
    await shown();
    expect(text()).toContain('cannot be read, so nothing is asked');
    expect(() => button('Recommend on what waits')).toThrow();
    expect(button('Turn off').disabled).toBe(false);
  });

  it('says so when another window is already asking', async () => {
    boot(ON, { ok: false, reason: 'busy' });
    await shown();
    button('Recommend on what waits').click();
    await vi.waitFor(() => expect(text()).toContain('Another window is asking right now.'));
    expect(button('Recommend on what waits').disabled).toBe(false);
  });

  it('gives the button back when a press fails', async () => {
    boot(ON, { ok: false });
    await shown();
    const press = button('Recommend on what waits');
    press.click();
    expect(press.disabled).toBe(true);
    await vi.waitFor(() => expect(press.disabled).toBe(false));
    expect(one('#autonomy-result').textContent).not.toBe('');
  });

  it('is not on a project page, and reads nothing there', async () => {
    boot(ON, { ok: true }, 'p1');
    await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    const urls = vi.mocked(globalThis.fetch).mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.includes('/api/autonomy'))).toBe(false);
    expect(document.getElementById('autonomy-panel')).toBeNull();
  });
});
