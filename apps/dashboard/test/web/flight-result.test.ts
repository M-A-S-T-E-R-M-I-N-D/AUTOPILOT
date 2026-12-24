// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { STRINGS } from '@autopilot/tokens';
import {
  flightNowKey,
  hasStoppedBeforeWork,
  lastFlightResult,
} from '../../src/web/flight-result.js';
import { renderShell, clientJs } from '../../src/web/shell.js';

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;
const base = { name: 'calculator', rootPath: '/srv/AUTOPILOT-samples/calculator' };
const shipped = { at: NOW - 1000, shipped: true, commitSubject: 'feat: build the calculator' };

describe('flightNowKey', () => {
  const at = (phase?: string) =>
    flightNowKey(
      [{ ...base, status: 'flying', activity: phase === undefined ? [] : [{ phase, at: NOW }] }],
      NOW - HOUR,
    );

  it('names each stage of the work', () => {
    expect(at()).toBe('flyNowPreparing');
    expect(at('orient')).toBe('flyNowReading');
    expect(at('do')).toBe('flyNowWorking');
    expect(at('other')).toBe('flyNowWorking');
    expect(at('gate')).toBe('flyNowChecking');
    expect(at('commit')).toBe('flyNowSaving');
  });

  it('ignores what an earlier flight did, and follows the newest step in any order', () => {
    const activity = [
      { phase: 'gate', at: NOW - 10 },
      { phase: 'commit', at: NOW - 2 * HOUR },
      { phase: 'orient', at: NOW - 20 },
    ];
    expect(flightNowKey([{ ...base, status: 'flying', activity }], NOW - HOUR)).toBe(
      'flyNowChecking',
    );
    expect(flightNowKey([], NOW)).toBe('flyNowPreparing');
  });
});

describe('lastFlightResult', () => {
  it('is the newest firing of all projects, with what was made and where', () => {
    const older = {
      name: 'shop',
      rootPath: '/srv/shop',
      flightLog: [{ at: NOW - 9000, shipped: true }],
    };
    expect(lastFlightResult([older, { ...base, flightLog: [shipped] }], NOW, HOUR)).toEqual({
      at: shipped.at,
      name: 'calculator',
      folder: base.rootPath,
      made: 'build the calculator',
      key: 'flyResultMade',
    });
  });

  it('says so when nothing was kept, and forgets old flights', () => {
    const failed = { at: NOW - 500, shipped: false, commitSubject: null };
    const project = { ...base, flightLog: [failed, shipped] };
    expect(lastFlightResult([project], NOW, HOUR)?.key).toBe('flyResultNothing');
    expect(lastFlightResult([project], NOW + 2 * HOUR, HOUR)).toBeNull();
    expect(lastFlightResult([base], NOW, HOUR)).toBeNull();
  });

  it('is never older than the flight that just ended', () => {
    const project = { ...base, flightLog: [shipped] };
    expect(lastFlightResult([project], NOW, HOUR, shipped.at)?.at).toBe(shipped.at);
    expect(lastFlightResult([project], NOW, HOUR, shipped.at + 1)).toBeNull();
  });
});

describe('hasStoppedBeforeWork', () => {
  const exit = { folder: base.rootPath, code: 1, startedAt: NOW - 5000, stopped: false };
  const flown = (at: number) => [{ ...base, flightLog: [{ ...shipped, at }] }];

  it('is so when the flight failed and no firing of its own landed there', () => {
    expect(hasStoppedBeforeWork([], exit)).toBe(true);
    expect(hasStoppedBeforeWork(flown(NOW - 9000), exit)).toBe(true);
    expect(hasStoppedBeforeWork([], { ...exit, code: null })).toBe(true);
    const elsewhere = [{ name: 'shop', rootPath: '/srv/shop', flightLog: [shipped] }];
    expect(hasStoppedBeforeWork(elsewhere, exit)).toBe(true);
  });

  it('is not so after a firing, a clean end, a stop, or a flight nobody saw start', () => {
    expect(hasStoppedBeforeWork(flown(NOW - 1000), exit)).toBe(false);
    const windows = [{ ...base, rootPath: 'C:\\Users\\Operator\\App', flightLog: [shipped] }];
    expect(hasStoppedBeforeWork(windows, { ...exit, folder: 'c:/users/operator/app' })).toBe(false);
    expect(hasStoppedBeforeWork([], { ...exit, code: 0 })).toBe(false);
    expect(hasStoppedBeforeWork([], { ...exit, stopped: true })).toBe(false);
    expect(hasStoppedBeforeWork([], { ...exit, startedAt: null })).toBe(false);
    expect(hasStoppedBeforeWork([], undefined)).toBe(false);
  });
});

describe('lastFlightResult never calls a kept change lost', () => {
  const keyFor = (firing: object, project: object = {}) =>
    lastFlightResult(
      [
        {
          ...base,
          ...project,
          flightLog: [{ at: NOW, shipped: false, sha: 'abc1234', ...firing }],
        },
      ],
      NOW,
      HOUR,
    )?.key;

  it('says that nothing tested it when the project has no checks', () => {
    expect(keyFor({ gateResult: 'unchecked' })).toBe('flyResultUnchecked');
  });

  it('says that it waits when it could not be judged, or was not taken into the folder', () => {
    const refused = { anomalies: [{ kind: 'sync-back-refusal' }] };
    expect(keyFor({ gateResult: 'unverifiable' })).toBe('flyResultWaiting');
    expect(keyFor({ gateResult: 'checkpointed' })).toBe('flyResultWaiting');
    expect(keyFor({ gateResult: 'passed', shipped: true }, refused)).toBe('flyResultWaiting');
    expect(keyFor({ gateResult: 'unchecked' }, refused)).toBe('flyResultWaiting');
  });

  it('says nothing was kept only when that is so', () => {
    expect(keyFor({ gateResult: 'reverted' })).toBe('flyResultNothing');
    expect(keyFor({ gateResult: 'no-commit', sha: null })).toBe('flyResultNothing');
    expect(keyFor({ gateResult: 'unverifiable', sha: null })).toBe('flyResultNothing');
  });
});

describe('the Fly bar after and during a flight', () => {
  const fields = {
    id: 'c',
    slug: 'c',
    createdAt: 1,
    primaryLanguage: 'json',
    fileCount: 1,
    totalBytes: 1,
    languages: [],
    topDirs: [],
    hotFiles: [],
    gate: null,
    backedUp: false,
    firings: 1,
    shipped: 1,
    cost: 0,
    tokensIn: 0,
    tokensOut: 0,
    shipRate: 1,
    openFindings: 0,
    gauge: { critical: 0, high: 0, medium: 0, low: 0 },
    lastActivityAt: 1,
    tasks: [],
    anomalies: [],
  };
  const entry = {
    ...shipped,
    id: 'c:firing-1',
    item: null,
    kind: 'feat',
    sha: 'abc1234',
    gateResult: 'passed',
    cost: 0.5,
    tokensIn: 0,
    tokensOut: 0,
    turns: 1,
    completion: null,
    failedCheck: null,
    died: null,
  };

  async function boot(fly: object, project: object, connection: object = {}): Promise<void> {
    document.open();
    document.write(renderShell());
    document.close();
    const projects = [{ ...fields, ...base, activity: [], flightLog: [], ...project }];
    const state = { generatedAt: 1, totals: {}, projects, empty: false };
    globalThis.fetch = vi.fn(async (input: unknown) => {
      const url = String(input);
      const answer = url.endsWith('/api/fly')
        ? { paused: false, ...fly }
        : url.endsWith('/api/connection')
          ? connection
          : state;
      return { ok: true, json: async () => answer } as Response;
    });
    new Function(clientJs())();
    await vi.advanceTimersByTimeAsync(3500); // the bar polls every three seconds
  }
  const result = (): HTMLElement => document.getElementById('fly-result') as HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('says that it is finished, what was made and in which folder', async () => {
    await boot({ running: false, flights: [] }, { flightLog: [entry] });
    expect(result().hidden).toBe(false);
    expect(result().textContent).toContain('“build the calculator”');
    expect(result().textContent).toContain(base.rootPath);
    expect(result().getAttribute('role')).toBe('status');
  });

  it('says in red that a flight died before any work, never an older success', async () => {
    const lastExit = {
      folder: base.rootPath,
      code: 1,
      startedAt: NOW - 500,
      stopped: false,
      log: '/srv/autopilot/.autopilot/flight-fly-calculator.log',
    };
    await boot({ running: false, flights: [], lastExit }, { flightLog: [entry] });
    expect(result().hidden).toBe(false);
    expect(result().textContent).toContain(lastExit.log);
    expect(result().textContent).not.toContain('build the calculator');
    expect(result().classList.contains('fly-err')).toBe(true);
  });

  it('says beside Fire that a subscription is not charged, and nothing with an API key', async () => {
    const answer = { ready: true, description: 'x', cliPresent: true, cliVersion: '2.1.400' };
    const note = () => document.getElementById('fly-list-price');
    await boot({ running: false, flights: [] }, {}, { ...answer, mode: 'api-key' });
    expect(note()).toBeNull();
    await boot({ running: false, flights: [] }, {}, { ...answer, mode: 'subscription' });
    expect(note()?.hidden).toBe(false);
    expect(note()?.textContent).toBe(STRINGS.en.flyListPrice);
    expect(note()?.previousElementSibling?.id).toBe('fly-hint');
  });

  it('says what happens now while it flies, and no result yet', async () => {
    const flight = { running: true, folder: base.rootPath, firings: 1, startedAt: NOW - 60_000 };
    await boot(
      { ...flight, flights: [flight] },
      {
        status: 'flying',
        flightLog: [],
        activity: [{ tool: 'Bash', target: 'npm test', kind: 'command', phase: 'gate', at: NOW }],
      },
    );
    expect(result().hidden).toBe(true);
    expect(document.getElementById('fly-progress-label')?.textContent).toContain(
      STRINGS.en.flyNowChecking,
    );
  });

  // Seen on the second real flight: "Finished at 18:14" above a bold "flying …".
  it.each([
    ['with rows', (flights: object[]) => ({ flights })],
    ['of an older server', () => ({})],
  ])('drops the launch message when the flight it started has ended, %s', async (_, rows) => {
    const flight = { running: true, folder: base.rootPath, firings: 1, startedAt: NOW };
    const idle = { running: false, ...rows([]) };
    await boot(idle, { flightLog: [entry] });
    const fleet = globalThis.fetch;
    let now: object = idle;
    globalThis.fetch = vi.fn(async (input: unknown, init?: RequestInit) => {
      if (!String(input).endsWith('/api/fly')) return fleet(input as string, init);
      const answer =
        init?.method === 'POST' ? { started: true, message: 'flying calculator' } : now;
      return { ok: true, json: async () => answer } as Response;
    });
    const status = document.getElementById('fly-status') as HTMLElement;
    (document.getElementById('fly-folder') as HTMLInputElement).value = base.rootPath;
    document.getElementById('fly-go')?.click();
    await vi.advanceTimersByTimeAsync(100);
    expect(status.textContent).toBe('flying calculator'); // launched, not seen running yet

    now = { ...flight, ...rows([flight]) };
    await vi.advanceTimersByTimeAsync(3500);
    expect(status.textContent).not.toBe('');

    now = idle;
    await vi.advanceTimersByTimeAsync(3500);
    expect(status.textContent).toBe('');
    expect(result().hidden).toBe(false);
  });
});
