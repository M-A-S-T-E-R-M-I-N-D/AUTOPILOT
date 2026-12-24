// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Two sentences the core page has no room for (features/usage-limit.ts): that a
 * stopped flight is over, and that the store cannot be read.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderShell, clientJs } from '../../src/web/shell.js';

const POLL_MS = 3000;
const FLEET = { generatedAt: 1, totals: {}, projects: [] as unknown[], empty: true };
const flying = (folder: string) => ({ running: true, folder, firings: 1, paused: false, pid: 1 });

let fleet: Record<string, unknown> = FLEET;
let fly: Record<string, unknown> = {};

beforeEach(() => {
  vi.useFakeTimers();
  fleet = FLEET;
  fly = { flights: [] };
  document.open();
  document.write(renderShell());
  document.close();
  globalThis.fetch = vi.fn(async (input: unknown) => {
    const url = String(input);
    const answer = url.endsWith('/stop')
      ? { stopping: true, message: 'stopping /work/a…' }
      : url.includes('/api/fly')
        ? fly
        : fleet;
    return { ok: true, json: async () => answer } as Response;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function boot(): Promise<void> {
  new Function(clientJs())();
  await vi.advanceTimersByTimeAsync(1);
}
const status = (): string => document.getElementById('fly-status')?.textContent ?? '';

describe('the end of a stopped flight', () => {
  it('takes the place of "stopping", also while another folder still flies', async () => {
    fly = { flights: [flying('/work/a'), flying('/work/b')] };
    await boot();
    (document.querySelector('.fly-flight-stop') as HTMLButtonElement).click();
    await vi.advanceTimersByTimeAsync(1);
    expect(status()).toBe('stopping /work/a…');

    fly = {
      flights: [flying('/work/b')],
      lastExit: { folder: '/work/a', code: null, startedAt: 1, at: 5, stopped: true },
    };
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(status()).toBe(
      'Stopped /work/a. Finished commits are kept. The step that was running was not checked: ' +
        'it may have left changes that are not committed, or a commit that nobody tested.',
    );
  });

  it('says nothing about a flight that ended by itself', async () => {
    fly = {
      flights: [],
      lastExit: { folder: '/work/a', code: 0, startedAt: 1, at: 5, stopped: false },
    };
    await boot();
    expect(status()).not.toContain('Stopped');
  });
});

describe('a store that cannot be read', () => {
  const note = (): HTMLElement | null => document.getElementById('store-unreadable');

  it('is named with the way back, in place of the empty fleet, until it reads again', async () => {
    fleet = { ...FLEET, empty: false, unreadableStore: '/data/autopilot.db' };
    await boot();
    expect(note()?.getAttribute('role')).toBe('alert');
    expect(note()?.textContent).toContain('AUTOPILOT cannot read its database');
    expect(note()?.textContent).toContain('/data/autopilot.db');
    expect(note()?.querySelector('code')?.textContent).toBe('pnpm dashboard:restore latest');
    expect(document.getElementById('fleet')?.style.display).toBe('none');
    expect(document.body.textContent).not.toContain('No projects flying yet');
  });

  it('is not there for a fleet that is only empty', async () => {
    await boot();
    expect(note()).toBeNull();
    expect(document.getElementById('fleet')?.style.display).toBe('');
  });
});
