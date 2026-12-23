// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The GIVE-BACK panel (epic 0007 slice 9), driven through the REAL client
 * bundle: what is offered, when the consent box is asked for, and what is
 * posted when the operator presses.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientJs, renderShell } from '../../src/web/shell.js';

const FLEET = {
  generatedAt: 1,
  totals: { projects: 0, flying: 0, needsYou: 0, firings: 0, shipped: 0, openFindings: 0, cost: 0 },
  projects: [],
  empty: true,
};
const OFF = { mode: 'off', every: 10, capUsd: 3, consentedAt: null, flightsSince: 0, last: null };
const OFFER = {
  number: 3,
  title: '<img src=x onerror=alert(1)>',
  url: 'https://github.com/example/autopilot/issues/3',
  isResume: false,
};

let posts: { url: string; body: Record<string, unknown> }[];

function boot(state: unknown, reply: unknown = { ok: true }): void {
  document.open();
  document.write(renderShell());
  document.close();
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/give-back')) {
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
const shown = (): Promise<void> =>
  vi.waitFor(() => expect(one('#give-back-panel').hidden).toBe(false));
function choose(mode: string): void {
  const radio = one<HTMLInputElement>(`input[name="give-back-mode"][value="${mode}"]`);
  radio.checked = true;
  radio.dispatchEvent(new Event('input', { bubbles: true }));
}
const said = (): string => one('#give-back-result').textContent ?? '';

beforeEach(() => {
  posts = [];
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('the give-back panel', () => {
  it('is closed and off until the operator chooses', async () => {
    boot({ settings: OFF, offer: null, refusal: null });
    await shown();
    expect(one<HTMLDetailsElement>('#give-back-panel details').open).toBe(false);
    expect(one<HTMLInputElement>('input[value="off"]').checked).toBe(true);
    expect(document.querySelector('.give-back-fly')).toBeNull();
    expect(one('.give-back-consent').hidden).toBe(true);
  });

  it('cannot save the automatic mode before the consent box is ticked', async () => {
    boot({ settings: OFF, offer: null, refusal: null });
    await shown();
    choose('auto');
    const save = one<HTMLButtonElement>('.give-back-save');
    expect(one('.give-back-consent').hidden).toBe(false);
    expect(save.disabled).toBe(true);
    const agree = one<HTMLInputElement>('#give-back-agree');
    agree.checked = true;
    agree.dispatchEvent(new Event('input', { bubbles: true }));
    expect(save.disabled).toBe(false);
    one('#give-back-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body).toEqual({ mode: 'auto', every: 10, capUsd: 3, consent: true });
  });

  it('asks for consent again only when the automatic mode may spend more', async () => {
    const settings = { ...OFF, mode: 'auto', consentedAt: 1 };
    boot({ settings, offer: null, refusal: { reason: 'nothing-open', detail: '' } });
    await shown();
    const consent = one('.give-back-consent');
    expect(consent.hidden).toBe(true);
    const cap = one<HTMLInputElement>('#give-back-cap');
    cap.value = '5';
    cap.dispatchEvent(new Event('input', { bubbles: true }));
    expect(consent.hidden).toBe(false);
    cap.value = '2';
    cap.dispatchEvent(new Event('input', { bubbles: true }));
    expect(consent.hidden).toBe(true);
    expect(one('#give-back-panel').textContent).toContain('No free issue fits right now.');
  });

  it('shows the offer as text and flies it only after a confirmation', async () => {
    boot({ settings: { ...OFF, mode: 'suggest' }, offer: OFFER, refusal: null });
    await shown();
    expect(document.querySelector('#give-back-panel img')).toBeNull();
    expect(one('.give-back-offer a').textContent).toBe(`#3 ${OFFER.title}`);
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    one('.give-back-fly').click();
    expect(posts).toEqual([]);
    one('.give-back-fly').click();
    await vi.waitFor(() => expect(said()).toContain('Flying #3'));
    expect(vi.mocked(window.confirm).mock.calls[1]?.[0]).toContain('up to $3');
    expect(posts).toEqual([{ url: '/api/give-back/fly', body: { number: 3 } }]);
  });

  it('says a refusal in its own words', async () => {
    boot(
      { settings: { ...OFF, mode: 'suggest' }, offer: OFFER, refusal: null },
      { ok: false, reason: 'preflight', detail: 'raw' },
    );
    await shown();
    one('.give-back-fly').click();
    await vi.waitFor(() => expect(said()).toContain('is not ready to fly'));
    expect(said()).not.toContain('raw');
  });

  it('is not mounted on a project page', () => {
    expect(renderShell('p1')).not.toContain('id="give-back-panel"');
  });
});
