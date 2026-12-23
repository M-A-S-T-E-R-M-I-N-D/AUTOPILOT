// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTask, migrate, openStore } from '@autopilot/store';
import { createGiveBackApi, type GiveBackDeps } from '../../src/flight/give-back-execute.js';
import { IDLE_STATUS, type StartFlightInput } from '../../src/flight/runner.js';
import type { CliExec } from '../../src/connection/cli-probe.js';

const UPSTREAM = 'example/autopilot';

let dir: string;
let checkout: string;
let calls: string[][];
let starts: StartFlightInput[];
let isFlying: boolean;

interface RawIssue {
  readonly number: number;
  readonly labels?: readonly string[];
  readonly claimedBy?: string;
}

function ghWith(
  issues: readonly RawIssue[],
  opts: { login?: string | null; claimFails?: boolean; author?: string } = {},
): CliExec {
  const { login = 'me', claimFails = false, author = 'OWNER' } = opts;
  return async (_bin, args) => {
    calls.push([...args]);
    if (args[0] === 'issue' && args[1] === 'list') {
      const rows = issues.map((i) => ({
        number: i.number,
        title: `Issue ${i.number}`,
        url: `https://github.com/${UPSTREAM}/issues/${i.number}`,
        labels: ['pool: ux', ...(i.labels ?? [])].map((name) => ({ name })),
        assignees: i.claimedBy ? [{ login: i.claimedBy }] : [],
        comments: [],
      }));
      return { code: 0, stdout: JSON.stringify(rows) };
    }
    if (args[0] === 'api' && args[1] === 'user') {
      return login === null
        ? { code: 1, stdout: '' }
        : { code: 0, stdout: JSON.stringify({ login }) };
    }
    if (args[0] === 'api' && args[1]?.startsWith('repos/')) {
      return { code: 0, stdout: JSON.stringify({ author_association: author }) };
    }
    return { code: claimFails ? 1 : 0, stdout: '' };
  };
}

function apiWith(exec: CliExec, over: { [K in keyof GiveBackDeps]?: GiveBackDeps[K] } = {}) {
  return createGiveBackApi(
    {
      dbPath: join(dir, 'autopilot.db'),
      settingsPath: join(dir, 'contribute.json'),
      upstreamRepo: UPSTREAM,
      updateCheck: async () => ({
        current: '1.0.0',
        latest: '1.0.0',
        updateAvailable: false,
        checkedAt: 0,
      }),
      startFlight: (input) => {
        starts.push(input);
        return { started: true, message: 'flying', status: IDLE_STATUS };
      },
      preflightRefusal: () => null,
      isPaused: () => false,
      isAnythingFlying: () => isFlying,
      isCheckoutBusy: () => false,
      holdRestart: (launch) => launch(),
      log: () => undefined,
      ...over,
    },
    exec,
  );
}

const writes = (): string[][] => calls.filter((c) => c[1] === 'comment' || c[1] === 'edit');
const stored = (): Record<string, unknown> =>
  JSON.parse(readFileSync(join(dir, 'contribute.json'), 'utf8')) as Record<string, unknown>;

function boardTask(status: string, number: number, projectId = 'p'): void {
  const store = openStore(join(dir, 'autopilot.db'));
  createTask(store, {
    id: `github-${number}`,
    projectId,
    title: `Issue ${number}`,
    source: 'github',
    createdAt: 1,
  } as Parameters<typeof createTask>[1]);
  store.db.prepare('UPDATE tasks SET status = ? WHERE id = ?').run(status, `github-${number}`);
  store.close();
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ap-give-back-'));
  checkout = join(dir, 'fork');
  calls = [];
  starts = [];
  isFlying = false;
  execFileSync('git', ['init', '-q', checkout], { windowsHide: true });
  // A fork's checkout: origin is the fork, upstream the repository it came from.
  for (const [name, repo] of [
    ['origin', 'me/autopilot'],
    ['upstream', UPSTREAM],
  ] as const) {
    execFileSync('git', ['-C', checkout, 'remote', 'add', name, `https://github.com/${repo}.git`], {
      windowsHide: true,
    });
  }
  const store = openStore(join(dir, 'autopilot.db'));
  migrate(store);
  store.db
    .prepare(
      `INSERT INTO projects (id, slug, name, root_path, status, gate_config, created_at, updated_at)
       VALUES ('p', 'p', 'p', ?, 'registered', NULL, 1, 1)`,
    )
    .run(checkout);
  store.close();
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('give-back state', () => {
  it('asks GitHub nothing while it is off', async () => {
    const state = await apiWith(ghWith([{ number: 1 }])).state();
    expect(state).toMatchObject({ settings: { mode: 'off' }, offer: null, refusal: null });
    expect(calls).toEqual([]);
    expect(existsSync(join(dir, 'contribute.json'))).toBe(false);
  });

  it('offers one upstream issue from a fork checkout, and writes nothing', async () => {
    const api = apiWith(ghWith([{ number: 5 }, { number: 3 }]));
    expect(api.configure({ mode: 'suggest' }).ok).toBe(true);
    expect((await api.state()).offer).toEqual({
      number: 3,
      title: 'Issue 3',
      url: `https://github.com/${UPSTREAM}/issues/3`,
      isResume: false,
    });
    expect(calls.find((c) => c[1] === 'list')).toEqual(
      expect.arrayContaining(['--repo', UPSTREAM]),
    );
    expect(writes()).toEqual([]);
  });

  it.each([
    ['outdated', { latest: '2.0.0', updateAvailable: true }],
    ['version-unknown', { latest: undefined, updateAvailable: false }],
  ])('refuses on %s before reading the pool', async (reason, check) => {
    const api = apiWith(ghWith([{ number: 1 }]), {
      updateCheck: async () => ({ current: '1.0.0', checkedAt: 0, ...check }),
    });
    api.configure({ mode: 'suggest' });
    expect((await api.state()).refusal?.reason).toBe(reason);
    expect(calls).toEqual([]);
  });

  it('says when no registered project is a checkout, or gh has no login', async () => {
    const elsewhere = apiWith(ghWith([{ number: 1 }]), { upstreamRepo: 'someone/else' });
    elsewhere.configure({ mode: 'suggest' });
    expect((await elsewhere.state()).refusal?.reason).toBe('no-checkout');
    const signedOut = apiWith(ghWith([{ number: 1 }], { login: null }));
    expect((await signedOut.state()).refusal?.reason).toBe('no-identity');
  });

  it('reads a corrupt settings file as off', async () => {
    writeFileSync(join(dir, 'contribute.json'), '{"mode":"auto"');
    expect((await apiWith(ghWith([])).state()).settings.mode).toBe('off');
  });
});

describe('give-back fly', () => {
  it('claims on upstream, then flies one capped firing scoped to the issue', async () => {
    const api = apiWith(ghWith([{ number: 3 }]));
    api.configure({ mode: 'suggest', capUsd: 7 });
    expect(await api.fly(3)).toMatchObject({ ok: true });
    expect(writes().map((c) => c[1])).toEqual(['comment', 'edit']);
    expect(writes().every((c) => c.includes('--repo') && c.includes(UPSTREAM))).toBe(true);
    expect(writes()[0]?.join(' ')).not.toContain('automatically');
    expect(starts).toEqual([
      {
        folder: checkout,
        firings: 1,
        budgetUsd: 5, // the finish-line extension may add 40%: 7 in all
        engine: 'claude', // the only driver that holds a session to a dollar cap
        taskScope: ['github-3', '!strict'],
        socialFlight: 'off',
        flyTarget: 'code',
      },
    ]);
    expect(stored()['last']).toMatchObject({ ok: true });
  });

  it('goes on with its own claim without claiming again', async () => {
    boardTask('queued', 3);
    const api = apiWith(ghWith([{ number: 3, claimedBy: 'me' }]));
    api.configure({ mode: 'suggest' });
    expect(await api.fly(3)).toMatchObject({ ok: true });
    expect(writes()).toEqual([]);
    expect(starts).toHaveLength(1);
  });

  it('flies an issue triage had already filed on this board', async () => {
    boardTask('queued', 3);
    const api = apiWith(ghWith([{ number: 3 }]));
    api.configure({ mode: 'suggest' });
    expect(await api.fly(3)).toMatchObject({ ok: true });
  });

  it.each([
    ['off', undefined, {}, 3, 'turned-off'],
    ['a checkout held elsewhere', 'suggest', { isCheckoutBusy: () => true }, 3, 'flight-running'],
    ['another issue', 'suggest', {}, 4, 'offer-changed'],
    ['a preflight block', 'suggest', { preflightRefusal: () => 'dirty' }, 3, 'preflight'],
    ['a flight already up', 'suggest', { isAnythingFlying: () => true }, 3, 'flight-running'],
  ] as const)('claims nothing on %s', async (_why, mode, over, number, reason) => {
    const api = apiWith(ghWith([{ number: 3 }]), over);
    if (mode) api.configure({ mode });
    expect(await api.fly(number)).toMatchObject({ ok: false, reason });
    expect(writes()).toEqual([]);
    expect(starts).toEqual([]);
  });

  it('does not fly when the claim comment did not land', async () => {
    const api = apiWith(ghWith([{ number: 3 }], { claimFails: true }));
    api.configure({ mode: 'suggest' });
    expect(await api.fly(3)).toMatchObject({ ok: false, reason: 'claim-failed' });
    expect(starts).toEqual([]);
  });

  it('starts only once when pressed twice', async () => {
    const api = apiWith(ghWith([{ number: 3 }]));
    api.configure({ mode: 'suggest' });
    const both = await Promise.all([api.fly(3), api.fly(3)]);
    expect(both.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(starts).toHaveLength(1);
  });
});

describe('give-back on its own', () => {
  const agentOk = [{ number: 3, labels: ['agent-ok'] }];

  it('refuses to turn on without consent, and then never flies', async () => {
    const api = apiWith(ghWith(agentOk));
    expect(api.configure({ mode: 'auto', every: 1 }).ok).toBe(false);
    await api.onFlightEnd('/mine', 0);
    expect(starts).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('flies on the Nth landing and starts the count again', async () => {
    const api = apiWith(ghWith(agentOk));
    api.configure({ mode: 'auto', every: 2, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(starts).toEqual([]);
    expect(stored()['flightsSince']).toBe(1);
    await api.onFlightEnd('/mine', 0);
    expect(starts).toHaveLength(1);
    expect(stored()['flightsSince']).toBe(0);
    expect(writes()[0]?.join(' ')).toContain('This claim was made automatically');
  });

  it('never follows its own flight with another', async () => {
    const api = apiWith(ghWith(agentOk));
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    await api.onFlightEnd(checkout, 0);
    expect(starts).toHaveLength(1);
  });

  it.each([
    ['a stop', null, {}],
    ['a failure', 1, {}],
    ['a pause', 0, { isPaused: () => true }],
    ['a sibling still up', 0, { isAnythingFlying: () => true }],
  ] as const)('stays on the ground after %s', async (_why, code, over) => {
    const api = apiWith(ghWith(agentOk), over);
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', code);
    expect(starts).toEqual([]);
    expect(writes()).toEqual([]);
  });

  it('takes only agent-ok work, says so, and stays due', async () => {
    const api = apiWith(ghWith([{ number: 3 }]));
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(writes()).toEqual([]);
    expect(stored()).toMatchObject({ flightsSince: 1, last: { ok: false } });
  });

  it('logs a failure instead of throwing into the flight that ended', async () => {
    const log = vi.fn();
    const api = apiWith(ghWith(agentOk), {
      log,
      updateCheck: async () => {
        throw new Error('boom');
      },
    });
    api.configure({ mode: 'auto', every: 1, consent: true });
    await expect(api.onFlightEnd('/mine', 0)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('boom'));
  });

  it('stops when it is turned off while it starts, before the claim', async () => {
    const gh = ghWith(agentOk);
    const api: ReturnType<typeof apiWith> = apiWith(async (bin, args) => {
      if (args[1] === 'list') api.configure({ mode: 'off' });
      return gh(bin, args);
    });
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(writes()).toEqual([]);
    expect(starts).toEqual([]);
    expect(stored()).toMatchObject({ mode: 'off', last: { reason: 'turned-off' } });
  });

  it('does not take off when it is turned off right after the claim', async () => {
    const gh = ghWith(agentOk);
    const api: ReturnType<typeof apiWith> = apiWith(async (bin, args) => {
      if (args[1] === 'comment') api.configure({ mode: 'off' });
      return gh(bin, args);
    });
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(starts).toEqual([]);
  });

  it('never flies an issue somebody outside the project wrote', async () => {
    const api = apiWith(ghWith(agentOk, { author: 'CONTRIBUTOR' }));
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(writes()).toEqual([]);
    expect(starts).toEqual([]);
    expect((await api.fly(3)).ok).toBe(true); // a person who read it may
  });

  it('flies its issue once, then waits for the operator', async () => {
    const claimed = [{ number: 3, labels: ['agent-ok'], claimedBy: 'me' }];
    const issues: RawIssue[] = [...agentOk];
    const api = apiWith((bin, args) => ghWith(issues)(bin, args));
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    issues.splice(0, issues.length, ...claimed, { number: 4, labels: ['agent-ok'] });
    await api.onFlightEnd(checkout, 0);
    await api.onFlightEnd('/mine', 0);
    expect(starts).toHaveLength(1);
    expect(stored()).toMatchObject({ flownIssues: [3], last: { reason: 'awaiting-delivery' } });
  });

  it('claims nothing when another project already has the issue on its board', async () => {
    const store = openStore(join(dir, 'autopilot.db'));
    store.db
      .prepare(
        `INSERT INTO projects (id, slug, name, root_path, status, gate_config, created_at, updated_at)
         VALUES ('q', 'q', 'q', '/q', 'registered', NULL, 1, 1)`,
      )
      .run();
    store.close();
    boardTask('queued', 3, 'q');
    const api = apiWith(ghWith(agentOk));
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(writes()).toEqual([]);
  });
});

describe('the record of what flew', () => {
  const agentOk = [{ number: 3, labels: ['agent-ok'] }];

  it('is on disk before the flight starts', async () => {
    const atTakeoff: unknown[] = [];
    const api = apiWith(ghWith(agentOk), {
      startFlight: () => {
        atTakeoff.push(stored()['flownIssues']);
        return { started: true, message: 'flying', status: IDLE_STATUS };
      },
    });
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(atTakeoff).toEqual([[3]]);
  });

  it('keeps the flight on the ground when it cannot be written', async () => {
    const gh = ghWith(agentOk);
    const api = apiWith(async (bin, args) => {
      // A folder where the partial file goes makes every later write fail.
      if (args[1] === 'comment') mkdirSync(join(dir, 'contribute.json.tmp'));
      return gh(bin, args);
    });
    api.configure({ mode: 'auto', every: 1, consent: true });
    await api.onFlightEnd('/mine', 0);
    expect(starts).toEqual([]);
  });

  it('forgets an issue whose flight did not start', async () => {
    const api = apiWith(ghWith(agentOk), {
      startFlight: () => ({ started: false, message: 'refused', status: IDLE_STATUS }),
    });
    api.configure({ mode: 'suggest' });
    expect(await api.fly(3)).toMatchObject({ ok: false, reason: 'start-failed' });
    expect(stored()).toMatchObject({ flownIssues: [], last: { reason: 'start-failed' } });
  });

  it('leaves a settings file it cannot read as it is', async () => {
    const path = join(dir, 'contribute.json');
    const api = apiWith(ghWith(agentOk), {
      startFlight: () => {
        writeFileSync(path, '{"mode":"auto"');
        return { started: true, message: 'flying', status: IDLE_STATUS };
      },
    });
    api.configure({ mode: 'suggest' });
    expect((await api.fly(3)).ok).toBe(true);
    expect(readFileSync(path, 'utf8')).toBe('{"mode":"auto"');
  });
});

describe('a give-back that breaks', () => {
  it('notes the failure and still shows the panel, so it can be turned off', async () => {
    const api = apiWith(ghWith([]), {
      updateCheck: async () => {
        throw new Error('boom');
      },
    });
    api.configure({ mode: 'suggest' });
    expect(await api.state()).toMatchObject({
      settings: { mode: 'suggest' },
      refusal: { reason: 'failed', detail: 'boom' },
    });
    expect(await api.fly(3)).toMatchObject({ ok: false, reason: 'failed' });
    expect(stored()['last']).toMatchObject({ ok: false, reason: 'failed' });
  });
});
