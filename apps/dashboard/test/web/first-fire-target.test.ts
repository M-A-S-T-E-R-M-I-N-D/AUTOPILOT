// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** What a newcomer's first Fire points at: never AUTOPILOT itself unasked. */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderShell, clientJs } from '../../src/web/shell.js';

const TOOL = '/srv/AUTOPILOT';
const project = (id: string, firings = 0) => ({
  id,
  slug: id,
  name: id,
  rootPath: `/srv/${id}`,
  status: 'registered',
  createdAt: 1,
  primaryLanguage: 'typescript',
  fileCount: 1,
  totalBytes: 1,
  languages: [],
  topDirs: [],
  hotFiles: [],
  gate: null,
  backedUp: false,
  firings,
  shipped: 0,
  cost: 0,
  tokensIn: 0,
  tokensOut: 0,
  shipRate: 0,
  openFindings: 0,
  gauge: { critical: 0, high: 0, medium: 0, low: 0 },
  lastActivityAt: null,
  flightLog: [],
  activity: [],
  tasks: [],
  anomalies: [],
});

async function boot(fly: object, projects: unknown[] = []): Promise<void> {
  document.open();
  document.write(renderShell());
  document.close();
  const state = { generatedAt: 1, totals: {}, projects, empty: projects.length === 0 };
  globalThis.fetch = vi.fn(async (input: unknown) => {
    const answer = String(input).endsWith('/api/fly') ? { running: false, ...fly } : state;
    return { ok: true, json: async () => answer } as Response;
  });
  new Function(clientJs())();
  await vi.advanceTimersByTimeAsync(1);
}

const folder = (): string => (document.getElementById('fly-folder') as HTMLInputElement).value;

describe('the folder that the first Fire goes to', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stays empty when the only candidate is AUTOPILOT itself', async () => {
    await boot({ defaultFolder: TOOL, defaultFolderIsTool: true });
    expect(folder()).toBe('');
  });

  it('is AUTOPILOT again for an operator who flew it from this browser', async () => {
    localStorage.setItem('ap-fly-folder-history', JSON.stringify([TOOL]));
    await boot({ defaultFolder: TOOL, defaultFolderIsTool: true });
    expect(folder()).toBe(TOOL);
  });

  it('is the folder the dashboard was started in when that is a project of theirs', async () => {
    await boot({ defaultFolder: '/srv/shop' });
    expect(folder()).toBe('/srv/shop');
  });

  it('does not tick "Lock on the folder" for the project that registered itself', async () => {
    const isLocked = (): boolean => {
      const steps = Array.from(document.querySelectorAll('.ob-step'));
      const step = steps.find((li) => li.textContent?.includes('Lock on the folder'));
      expect(step).toBeDefined();
      return step?.classList.contains('is-done') === true;
    };
    await boot({}, [project('AUTOPILOT')]);
    expect(isLocked()).toBe(false);
    await boot({}, [project('AUTOPILOT'), project('calculator')]);
    expect(isLocked()).toBe(true);
    await boot({}, [project('AUTOPILOT', 1)]);
    expect(isLocked()).toBe(true);
  });
});
