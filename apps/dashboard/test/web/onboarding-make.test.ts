// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** MAKE SOMETHING: the workshops under the first-run ladder. */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderShell, clientJs } from '../../src/web/shell.js';

const SUHINA = {
  sample: 'suhina-beats',
  tool: 'Suhina',
  makes: 'Make a <b>beat</b>.',
  needs: 'suhina-cli',
  found: false,
  page: 'https://suhina.example/',
};
const EMPTY = { generatedAt: 1, totals: {}, projects: [], empty: true };

let asked: { url: string; body: unknown }[] = [];

async function boot(workshops: unknown[]): Promise<void> {
  document.open();
  document.write(renderShell());
  document.close();
  asked = [];
  globalThis.fetch = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    asked.push({ url, body: init?.body === undefined ? null : JSON.parse(String(init.body)) });
    const answer = url.includes('/onboarding/workshops')
      ? { workshops }
      : url.includes('/onboarding/sample')
        ? { ok: true, folder: '/copies/suhina-beats', message: 'copied' }
        : EMPTY;
    return { ok: true, json: async () => answer } as Response;
  });
  new Function(clientJs())();
  await vi.advanceTimersByTimeAsync(1);
}

async function open(): Promise<HTMLElement> {
  const make = document.getElementById('ob-make') as HTMLDetailsElement;
  make.open = true;
  await vi.advanceTimersByTimeAsync(1);
  return document.getElementById('ob-make-list') as HTMLElement;
}

describe('the workshops in the first-run ladder', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks only when the list is opened', async () => {
    await boot([SUHINA]);
    expect(asked.some(({ url }) => url.includes('workshops'))).toBe(false);
    await open();
    expect(asked.filter(({ url }) => url.includes('workshops'))).toHaveLength(1);
  });

  it('says what is missing and where to get it, as text and never as markup', async () => {
    await boot([SUHINA]);
    const list = await open();
    expect(list.textContent).toContain('Make a <b>beat</b>.');
    expect(list.querySelector('b')).toBeNull();
    expect(list.textContent).toContain('suhina-cli not found');
    const link = list.querySelector('a');
    expect(link?.href).toBe(SUHINA.page);
    expect(link?.rel).toContain('noopener');
  });

  it('has no link when the tool is there', async () => {
    await boot([{ ...SUHINA, found: true }]);
    const list = await open();
    expect(list.textContent).toContain('suhina-cli found');
    expect(list.querySelector('a')).toBeNull();
  });

  it('copies the chosen workshop and fills the Fly bar', async () => {
    await boot([SUHINA]);
    const button = (await open()).querySelector('button');
    expect(button?.textContent).toBe('Add the Suhina workshop');
    button?.click();
    await vi.advanceTimersByTimeAsync(1);
    expect(asked.find(({ url }) => url.includes('/onboarding/sample'))?.body).toEqual({
      sample: 'suhina-beats',
    });
    expect((document.getElementById('fly-folder') as HTMLInputElement).value).toBe(
      '/copies/suhina-beats',
    );
  });

  it('says so when there is none', async () => {
    await boot([]);
    expect((await open()).textContent).toContain('no workshops');
  });
});
