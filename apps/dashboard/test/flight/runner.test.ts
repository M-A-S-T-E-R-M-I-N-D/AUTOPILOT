// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  FlightRunner,
  IDLE_STATUS,
  MAX_DASHBOARD_FIRINGS,
  type FlightRunnerDeps,
  type SpawnedFlight,
} from '../../src/flight/runner.js';

/** A controllable fake child: capture exit handlers + record kill() calls. */
function fakeChild(
  pid: number | null = 4242,
): SpawnedFlight & { fireExit: (code: number | null) => void; killed: () => number } {
  const handlers: ((code: number | null) => void)[] = [];
  let kills = 0;
  return {
    pid,
    onExit(cb) {
      handlers.push(cb);
    },
    kill() {
      kills += 1;
    },
    fireExit(code) {
      for (const h of handlers) h(code);
    },
    killed: () => kills,
  };
}

function makeDeps(overrides: Partial<FlightRunnerDeps> = {}): {
  deps: FlightRunnerDeps;
  spawns: {
    folder: string;
    firings: number;
    budgetUsd: number;
    totalBudgetUsd: number | undefined;
  }[];
  child: ReturnType<typeof fakeChild>;
} {
  const spawns: {
    folder: string;
    firings: number;
    budgetUsd: number;
    totalBudgetUsd: number | undefined;
  }[] = [];
  const child = fakeChild();
  const deps: FlightRunnerDeps = {
    spawnFlight: (folder, firings, budgetUsd, totalBudgetUsd) => {
      spawns.push({ folder, firings, budgetUsd, totalBudgetUsd });
      return child;
    },
    folderExists: () => true,
    now: () => 1000,
    requestPause: () => true,
    isPaused: () => false,
    ...overrides,
  };
  return { deps, spawns, child };
}

describe('FlightRunner', () => {
  it('starts a flight when the folder exists and none is running', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    const result = runner.start({ folder: '/work/sandbox', firings: 3 });

    expect(result.started).toBe(true);
    // Fixed-firings mode: the exact message, not the total-spend phrasing.
    expect(result.message).toBe('flying /work/sandbox — 3 firing(s)');
    expect(spawns).toEqual([
      { folder: '/work/sandbox', firings: 3, budgetUsd: 10, totalBudgetUsd: undefined },
    ]);
    expect(runner.status()).toMatchObject({
      running: true,
      folder: '/work/sandbox',
      firings: 3,
      startedAt: 1000,
      pid: 4242,
      queued: false,
    });
  });

  it('a fresh runner starts fully idle (paused/queued both false, nothing attributed)', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    // Comparing against the IDLE_STATUS constant itself would trivially pass
    // even if a mutant flipped one of its literals (both sides would read the
    // same mutated singleton) — assert the literal booleans directly instead.
    expect(runner.status()).toEqual(IDLE_STATUS);
    expect(runner.status().paused).toBe(false);
    expect(runner.status().queued).toBe(false);
  });

  it('defaults firings to 1 when omitted', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/sandbox' });

    expect(spawns[0]?.firings).toBe(1);
  });

  it('refuses when the folder does not exist and never spawns', () => {
    const { deps, spawns } = makeDeps({ folderExists: () => false });
    const runner = new FlightRunner(deps);

    const result = runner.start({ folder: '/nope' });

    expect(result.started).toBe(false);
    expect(result.message.toLowerCase()).toContain('not');
    expect(spawns).toEqual([]);
    expect(runner.status().running).toBe(false);
  });

  it('PREFLIGHT: a report that is not GO refuses the flight with the blocking advice and never spawns', () => {
    const seen: { folder: string; instanceId: string | undefined }[] = [];
    const { deps, spawns } = makeDeps({
      preflight: (folder, instanceId) => {
        seen.push({ folder, instanceId });
        return {
          go: false,
          checks: [
            { level: 'info', name: 'claude-cli', ok: true, detail: 'claude 2.1' },
            { level: 'block', name: 'target-clean', ok: false, detail: '2 changed path(s)' },
          ],
        };
      },
    });
    const runner = new FlightRunner(deps);

    const result = runner.start({ folder: '/work/sandbox', firings: 1, instanceId: ' fleet-2 ' });

    expect(result.started).toBe(false);
    expect(result.message).toBe('preflight refused: target-clean: 2 changed path(s)');
    expect(seen).toEqual([{ folder: '/work/sandbox', instanceId: 'fleet-2' }]);
    expect(spawns).toEqual([]);
    expect(runner.status().running).toBe(false);
  });

  it('PREFLIGHT: a GO report lets the flight start; a plain flight passes no instance id', () => {
    const seen: (string | undefined)[] = [];
    const { deps, spawns } = makeDeps({
      preflight: (_folder, instanceId) => {
        seen.push(instanceId);
        return { go: true, checks: [] };
      },
    });
    const result = new FlightRunner(deps).start({ folder: '/work/sandbox', firings: 1 });
    expect(result.started).toBe(true);
    expect(result.message).toBe('flying /work/sandbox — 1 firing(s)');
    expect(seen).toEqual([undefined]);
    expect(spawns).toHaveLength(1);
  });

  it('PREFLIGHT: a GO report with warnings flies, and its start message names every warning', () => {
    const { deps, spawns } = makeDeps({
      preflight: () => ({
        go: true,
        checks: [
          { level: 'info', name: 'claude-cli', ok: true, detail: 'claude 2.1' },
          { level: 'warn', name: 'engine', ok: true, detail: 'Codex CLI is not signed in' },
          { level: 'warn', name: 'disk-space', ok: true, detail: '3.0 GiB free' },
        ],
      }),
    });
    const runner = new FlightRunner(deps);

    const fixed = runner.start({ folder: '/work/sandbox', firings: 2 });

    expect(fixed.started).toBe(true);
    expect(fixed.message).toBe(
      'flying /work/sandbox — 2 firing(s) — preflight warns: engine: Codex CLI is not signed in | disk-space: 3.0 GiB free',
    );
    expect(spawns).toHaveLength(1);
    // The warnings ride on their own too, so a fleet launch can name them on
    // its lane's line without reading them back out of the message.
    expect(fixed.warnings).toBe(
      'preflight warns: engine: Codex CLI is not signed in | disk-space: 3.0 GiB free',
    );
    const total = new FlightRunner(deps).start({ folder: '/work/sandbox', totalBudgetUsd: 30 });
    expect(total.message).toBe(
      'flying /work/sandbox — up to $30 total — preflight warns: engine: Codex CLI is not signed in | disk-space: 3.0 GiB free',
    );
  });

  it('PREFLIGHT: a start with no warnings carries no warnings key', () => {
    const { deps } = makeDeps({ preflight: () => ({ go: true, checks: [] }) });
    const result = new FlightRunner(deps).start({ folder: '/work/sandbox', firings: 1 });
    expect(result.started).toBe(true);
    expect(result).not.toHaveProperty('warnings');
  });

  it('resolves a relative folder to an absolute path (spawn, status, and message)', () => {
    const seen: string[] = [];
    const { deps, spawns } = makeDeps({
      resolveFolder: (f) => '/work/' + f,
      folderExists: (f) => {
        seen.push(f);
        return false; // force the not-found path to inspect the message
      },
    });
    const runner = new FlightRunner(deps);

    const refused = runner.start({ folder: 'AUTOPILOT' });
    expect(seen).toEqual(['/work/AUTOPILOT']); // existence checked the RESOLVED path
    expect(refused.message).toContain('/work/AUTOPILOT');
    expect(spawns).toEqual([]);

    // And when it exists, the resolved path is what gets flown + reported.
    const ok = new FlightRunner({ ...deps, folderExists: () => true });
    const started = ok.start({ folder: 'AUTOPILOT' });
    expect(started.started).toBe(true);
    expect(started.status.folder).toBe('/work/AUTOPILOT');
  });

  it('rejects a blank folder', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    const result = runner.start({ folder: '   ' });

    expect(result.started).toBe(false);
    expect(result.message).toBe('a folder path is required');
    expect(spawns).toEqual([]);
  });

  it('rejects a missing folder the same way as a blank one (an untyped caller omitting it)', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    // @ts-expect-error — exercising a value outside StartFlightInput's required `folder: string`
    const result = runner.start({});

    expect(result.started).toBe(false);
    expect(result.message).toBe('a folder path is required');
    expect(spawns).toEqual([]);
  });

  it('refuses a second flight while one is already running (one at a time)', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    const second = runner.start({ folder: '/work/b' });

    expect(second.started).toBe(false);
    expect(second.message).toBe('already flying /work/a — one flight at a time');
    expect(spawns).toHaveLength(1);
  });

  it('passes the operator budget through — floored but NOT capped (operator decides spend)', () => {
    const budgets: number[] = [];
    const { deps } = makeDeps();
    const spy: FlightRunnerDeps = {
      ...deps,
      spawnFlight: (_f, _n, budgetUsd) => {
        budgets.push(budgetUsd);
        return fakeChild();
      },
    };
    let r = new FlightRunner(spy);
    r.start({ folder: '/work/a', budgetUsd: 5 });
    r = new FlightRunner(spy);
    r.start({ folder: '/work/a' }); // default
    r = new FlightRunner(spy);
    r.start({ folder: '/work/a', budgetUsd: 999 }); // NOT clamped — founder's call
    r = new FlightRunner(spy);
    r.start({ folder: '/work/a', budgetUsd: 0.1 }); // floored
    r = new FlightRunner(spy);
    r.start({ folder: '/work/a', budgetUsd: -3 }); // nonsense → default
    r = new FlightRunner(spy);
    r.start({ folder: '/work/a', budgetUsd: 0 }); // zero is <= 0 too → default, not floored to MIN
    // Default follows DEFAULT_BUDGET_USD ($10 — clears the ~$7 natural
    // turn-cap ceiling with headroom; see flight/runner.ts).
    expect(budgets).toEqual([5, 10, 999, 0.5, 10, 10]);
  });

  it('TOTAL-SPEND mode: firings become the safety ceiling and the target is floored at one firing', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    const res = runner.start({ folder: '/work/a', budgetUsd: 10, totalBudgetUsd: 50 });
    expect(res.started).toBe(true);
    expect(res.message).toContain('$50 total');
    expect(spawns[0]).toEqual({
      folder: '/work/a',
      firings: MAX_DASHBOARD_FIRINGS,
      budgetUsd: 10,
      totalBudgetUsd: 50,
    });
    expect(runner.status().totalBudgetUsd).toBe(50);

    // A total below one firing's budget stays what was asked: it is never raised.
    const fresh = makeDeps();
    const r2 = new FlightRunner(fresh.deps);
    r2.start({ folder: '/work/b', budgetUsd: 10, totalBudgetUsd: 3 });
    expect(fresh.spawns[0]?.totalBudgetUsd).toBe(3);
  });

  it('TOTAL-SPEND mode: a non-finite target (NaN) falls back to the per-firing budget', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', budgetUsd: 5, totalBudgetUsd: NaN });

    expect(spawns[0]?.totalBudgetUsd).toBe(5);
  });

  it('clamps firings into [1, MAX_DASHBOARD_FIRINGS]', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', firings: 9999 });
    expect(spawns[0]?.firings).toBe(MAX_DASHBOARD_FIRINGS);

    // once that flight exits, a zero/negative request clamps up to 1
    // (fire exit via a fresh runner to keep the assertion isolated)
    const fresh = makeDeps();
    const r2 = new FlightRunner(fresh.deps);
    r2.start({ folder: '/work/b', firings: -5 });
    expect(fresh.spawns[0]?.firings).toBe(1);
  });

  it('TOTAL-SPEND mode: passes totalBudgetUsd through and ignores firings', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    const result = runner.start({
      folder: '/work/a',
      firings: 3,
      budgetUsd: 2,
      totalBudgetUsd: 10,
    });

    expect(spawns).toEqual([
      { folder: '/work/a', firings: MAX_DASHBOARD_FIRINGS, budgetUsd: 2, totalBudgetUsd: 10 },
    ]);
    expect(result.message).toBe('flying /work/a — up to $10 total');
    expect(runner.status()).toMatchObject({ firings: MAX_DASHBOARD_FIRINGS, totalBudgetUsd: 10 });
  });

  it('TOTAL-SPEND mode: never raises the total to the budget of one firing', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', budgetUsd: 5, totalBudgetUsd: 1 }); // the firing is lowered to it

    expect(spawns[0]?.totalBudgetUsd).toBe(1);
  });

  it('fixed-firings mode leaves totalBudgetUsd unset (undefined, not null) on spawnFlight', () => {
    const { deps, spawns } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', firings: 4 });

    expect(spawns[0]?.totalBudgetUsd).toBeUndefined();
    expect(runner.status().totalBudgetUsd).toBeNull();
  });

  it('clears the running state when the child exits', () => {
    const { deps, child } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    expect(runner.status().running).toBe(true);

    child.fireExit(0);

    expect(runner.status().running).toBe(false);
    expect(runner.status().folder).toBeNull();
  });

  it('allows a new flight after the previous one exits', () => {
    const { deps, spawns, child } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    child.fireExit(0);
    const again = runner.start({ folder: '/work/b' });

    expect(again.started).toBe(true);
    expect(spawns).toHaveLength(2);
  });

  it('stop() kills the running child and goes idle once it exits', () => {
    const { deps, child } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    const res = runner.stop();

    expect(res.stopping).toBe(true);
    expect(res.message).toBe('stopping /work/a…');
    expect(child.killed()).toBe(1);
    // Still running until the process actually dies…
    expect(runner.status().running).toBe(true);
    child.fireExit(null);
    expect(runner.status().running).toBe(false);
  });

  it('stop() is a no-op when nothing is flying', () => {
    const { deps, child } = makeDeps();
    const runner = new FlightRunner(deps);

    const res = runner.stop();

    expect(res.stopping).toBe(false);
    expect(res.message).toBe('no flight is running');
    expect(child.killed()).toBe(0);
  });

  it('after a stopped flight exits, a new flight can start', () => {
    const { deps, spawns, child } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    runner.stop();
    child.fireExit(null);
    const again = runner.start({ folder: '/work/b' });

    expect(again.started).toBe(true);
    expect(spawns).toHaveLength(2);
  });

  it('pause() records the request but — unlike stop() — never kills the child', () => {
    const requested: string[] = [];
    const { deps, child } = makeDeps({
      requestPause: (folder) => {
        requested.push(folder);
        return true;
      },
    });
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    const res = runner.pause();

    expect(res.pausing).toBe(true);
    expect(res.message).toBe('pausing /work/a — holding after the firing in progress…');
    expect(requested).toEqual(['/work/a']);
    expect(child.killed()).toBe(0);
    expect(runner.status().running).toBe(true); // still flying — holds after THIS firing
  });

  it('pause() is a no-op when nothing is flying', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    const res = runner.pause();

    expect(res.pausing).toBe(false);
    expect(res.message).toBe('no flight is running');
  });

  it('pause() fails cleanly when the store has no matching project row', () => {
    const { deps } = makeDeps({ requestPause: () => false });
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    const res = runner.pause();

    expect(res.pausing).toBe(false);
    expect(res.message.toLowerCase()).toContain('pause');
  });

  it('a flight that exits having honored a pause lands on paused: true, folder retained', () => {
    const { deps, child } = makeDeps({ isPaused: (folder) => folder === '/work/a' });
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    child.fireExit(0);

    expect(runner.status()).toMatchObject({ running: false, folder: '/work/a', paused: true });
  });

  it('defaults initiatedBy to "operator" when the caller omits it', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });

    expect(runner.status().initiatedBy).toBe('operator');
  });

  it('records initiatedBy: "fleet-watchdog" when the caller sets it', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', initiatedBy: 'fleet-watchdog' });

    expect(runner.status().initiatedBy).toBe('fleet-watchdog');
  });

  it('normalizes an unrecognized initiatedBy to "operator" (a display label, not a permission)', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    // @ts-expect-error — exercising a value outside the FlightInitiator union
    runner.start({ folder: '/work/a', initiatedBy: 'someone-else' });

    expect(runner.status().initiatedBy).toBe('operator');
  });

  it('initiatedBy is null while idle', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    expect(runner.status().initiatedBy).toBeNull();
  });

  it('instanceId is null while idle, and null on a start that omits it (PARALLEL UNLOCK C)', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    expect(runner.status().instanceId).toBeNull();

    runner.start({ folder: '/work/a' });

    expect(runner.status().instanceId).toBeNull();
  });

  it('records instanceId when the caller sets it, trimmed', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', instanceId: '  2  ' });

    expect(runner.status().instanceId).toBe('2');
  });

  it('treats a blank/whitespace-only instanceId the same as omitted', () => {
    const { deps } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', instanceId: '   ' });

    expect(runner.status().instanceId).toBeNull();
  });

  it('a paused flight retains its instanceId through the running→paused transition', () => {
    const { deps, child } = makeDeps({ isPaused: () => true });
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a', instanceId: '1' });
    child.fireExit(0);

    expect(runner.status()).toMatchObject({ paused: true, instanceId: '1' });
  });

  it('forwards instanceId to spawnFlight as its 5th arg (PARALLEL UNLOCK C wiring)', () => {
    const seen: (string | undefined)[] = [];
    const { deps } = makeDeps();
    const spy: FlightRunnerDeps = {
      ...deps,
      spawnFlight: (_f, _n, _b, _t, instanceId) => {
        seen.push(instanceId);
        return fakeChild();
      },
    };
    let r = new FlightRunner(spy);
    r.start({ folder: '/work/a', instanceId: '2' });
    r = new FlightRunner(spy);
    r.start({ folder: '/work/b' }); // omitted → undefined, not null

    expect(seen).toEqual(['2', undefined]);
  });

  // taskScope is sanitized on the way in because it rides an env var into the
  // spawned child ("a wild API caller must not be able to ride an unbounded env
  // var into the child", runner.ts). Every clause of that sanitizer was
  // unexercised — no test ever passed a taskScope at all — so the whole chain
  // could have been deleted and this suite stayed green.
  it('sanitizes taskScope before it reaches the child: non-strings out, trimmed, blanks dropped', () => {
    const seen: (readonly string[] | undefined)[] = [];
    const { deps } = makeDeps();
    const spy: FlightRunnerDeps = {
      ...deps,
      spawnFlight: (_f, _n, _b, _t, _i, taskScope) => {
        seen.push(taskScope);
        return fakeChild();
      },
    };
    const runner = new FlightRunner(spy);
    runner.start({
      folder: '/work/a',
      taskScope: ['  t-1  ', 42 as unknown as string, '', '   ', 't-2', null as unknown as string],
    });

    expect(seen[0]).toEqual(['t-1', 't-2']);
  });

  it('caps taskScope at 200 ids so an unbounded caller cannot grow the env var', () => {
    const seen: (readonly string[] | undefined)[] = [];
    const { deps } = makeDeps();
    const spy: FlightRunnerDeps = {
      ...deps,
      spawnFlight: (_f, _n, _b, _t, _i, taskScope) => {
        seen.push(taskScope);
        return fakeChild();
      },
    };
    const runner = new FlightRunner(spy);
    runner.start({
      folder: '/work/a',
      taskScope: Array.from({ length: 250 }, (_, i) => `t-${i}`),
    });

    expect(seen[0]).toHaveLength(200);
    expect(seen[0]?.[0]).toBe('t-0');
    expect(seen[0]?.[199]).toBe('t-199');
  });

  it('passes undefined rather than an empty array when nothing survives the sanitizer', () => {
    const seen: (readonly string[] | undefined)[] = [];
    const { deps } = makeDeps();
    const spy: FlightRunnerDeps = {
      ...deps,
      spawnFlight: (_f, _n, _b, _t, _i, taskScope) => {
        seen.push(taskScope);
        return fakeChild();
      },
    };
    let r = new FlightRunner(spy);
    r.start({ folder: '/work/a' }); // omitted entirely
    r = new FlightRunner(spy);
    r.start({ folder: '/work/b', taskScope: [] }); // empty to begin with
    r = new FlightRunner(spy);
    r.start({ folder: '/work/c', taskScope: ['   ', ''] }); // empty AFTER sanitizing

    expect(seen).toEqual([undefined, undefined, undefined]);
  });

  // The fly-bar toggle's server-side half (epic 0016 "The GitHub Social
  // Flight", slice 3/6, board web-mtpzzx7v-72q2dv): a per-flight
  // AUTOPILOT_SOCIAL_FLIGHT override runs through the same fail-closed parse
  // (parseSocialFlightToggle) the raw env var itself gets in
  // flight/social-flight-pass.ts, so a malformed/unrecognized value can never
  // reach the child as anything but 'off'.
  describe('socialFlight override (epic 0016 slice 3/6 fly-bar toggle)', () => {
    it('parses a given override and forwards it as the 8th spawnFlight arg', () => {
      const seen: unknown[] = [];
      const { deps } = makeDeps();
      const spy: FlightRunnerDeps = {
        ...deps,
        spawnFlight: (...args) => {
          seen.push(args[7]);
          return fakeChild();
        },
      };
      const runner = new FlightRunner(spy);
      runner.start({ folder: '/work/a', socialFlight: 'full' });

      expect(seen).toEqual(['full']);
    });

    it('fails closed to "off" on an unrecognized override, never a confident guess', () => {
      const seen: unknown[] = [];
      const { deps } = makeDeps();
      const spy: FlightRunnerDeps = {
        ...deps,
        spawnFlight: (...args) => {
          seen.push(args[7]);
          return fakeChild();
        },
      };
      const runner = new FlightRunner(spy);
      runner.start({ folder: '/work/a', socialFlight: 'not-a-real-value' });

      expect(seen).toEqual(['off']);
    });

    it('forwards undefined (never a default value) when the operator never touched the toggle', () => {
      const seen: unknown[] = [];
      const { deps } = makeDeps();
      const spy: FlightRunnerDeps = {
        ...deps,
        spawnFlight: (...args) => {
          seen.push(args[7]);
          return fakeChild();
        },
      };
      const runner = new FlightRunner(spy);
      runner.start({ folder: '/work/a' });

      expect(seen).toEqual([undefined]);
    });
  });

  // The "Fly GitHub" choice's server half (epic 0016 slice 4/6, board
  // web-mtpzzxn4-69csqx): a launch request may name the flight's target. It
  // comes straight off an HTTP body, so `start()` reads it through the same
  // parseFlyTarget fly.ts gives the raw env var — and, like fly.ts, refuses
  // what it cannot read rather than guess which way the flight may go.
  describe('flyTarget choice (epic 0016 slice 4/6, standalone Fly GitHub)', () => {
    function spyDeps(): { deps: FlightRunnerDeps; seen: unknown[] } {
      const seen: unknown[] = [];
      const { deps } = makeDeps({
        spawnFlight: (...args) => {
          seen.push(args[9]);
          return fakeChild();
        },
      });
      return { deps, seen };
    }

    it('hands a chosen target to the spawn as its 10th arg', () => {
      const { deps, seen } = spyDeps();
      const result = new FlightRunner(deps).start({ folder: '/work/a', flyTarget: 'github' });

      expect(result.started).toBe(true);
      expect(seen).toEqual(['github']);
    });

    it('passes no target when the request names none, so the child inherits the env', () => {
      const { deps, seen } = spyDeps();
      new FlightRunner(deps).start({ folder: '/work/a' });

      expect(seen).toEqual([undefined]);
    });

    it('refuses an unrecognized target without spawning, naming the value it could not read', () => {
      const { deps, seen } = spyDeps();
      const runner = new FlightRunner(deps);
      const result = runner.start({ folder: '/work/a', flyTarget: 'gihtub' });

      expect(result.started).toBe(false);
      expect(result.message).toBe(
        'fly target "gihtub" is neither "code" nor "github" — refusing to take off rather than ' +
          'guess whether this flight may edit the code tree',
      );
      expect(seen).toEqual([]);
      expect(runner.status().running).toBe(false);
    });

    it('refuses a target that is not a string at all, rather than reading it as code', () => {
      const { deps, seen } = spyDeps();
      const result = new FlightRunner(deps).start({
        folder: '/work/a',
        flyTarget: 42 as unknown as string,
      });

      expect(result.started).toBe(false);
      expect(result.message).toContain('fly target 42 is neither');
      expect(seen).toEqual([]);
    });

    it('refuses before the preflight is asked to judge the flight', () => {
      let judged = 0;
      const { deps } = makeDeps({
        preflight: () => {
          judged += 1;
          return { go: true, checks: [] };
        },
      });
      new FlightRunner(deps).start({ folder: '/work/a', flyTarget: 'both' });

      expect(judged).toBe(0);
    });
  });

  // Epic 0036's per-lane pilot choice, server half: a launch request may name
  // the engine its firings fly on. Both fields come straight off an HTTP body,
  // so `start()` reads them through firingEngineFromRequest before the
  // preflight judges that engine or a child is spawned on it.
  describe('engine choice (epic 0036, per-lane pilot)', () => {
    function spyDeps(): {
      deps: FlightRunnerDeps;
      spawned: unknown[];
      judged: unknown[];
    } {
      const spawned: unknown[] = [];
      const judged: unknown[] = [];
      const { deps } = makeDeps({
        spawnFlight: (...args) => {
          spawned.push(args[8]);
          return fakeChild();
        },
        preflight: (_folder, _instanceId, engine) => {
          judged.push(engine);
          return { go: true, checks: [] };
        },
      });
      return { deps, spawned, judged };
    }

    it('hands the chosen engine to the preflight and to the spawn as its 9th arg', () => {
      const { deps, spawned, judged } = spyDeps();
      const result = new FlightRunner(deps).start({
        folder: '/work/a',
        engine: 'codex',
        engineModel: 'gpt-5-codex',
      });

      expect(result.started).toBe(true);
      expect(judged).toEqual([{ engine: 'codex', model: 'gpt-5-codex' }]);
      expect(spawned).toEqual([{ engine: 'codex', model: 'gpt-5-codex' }]);
    });

    it('passes no engine when the request names none, so the child inherits the env', () => {
      const { deps, spawned, judged } = spyDeps();
      new FlightRunner(deps).start({ folder: '/work/a' });

      expect(judged).toEqual([undefined]);
      expect(spawned).toEqual([undefined]);
    });

    // The fly bar's row names the engine a lane flies on, so the status a
    // running flight serves carries the launch's own choice.
    it('reports the chosen engine and its model in the running status', () => {
      const { deps } = spyDeps();
      const runner = new FlightRunner(deps);
      const result = runner.start({
        folder: '/work/a',
        engine: 'gemini',
        engineModel: 'gemini-2.5-pro',
      });

      expect(result.status).toMatchObject({ engine: 'gemini', engineModel: 'gemini-2.5-pro' });
      expect(runner.status()).toMatchObject({ engine: 'gemini', engineModel: 'gemini-2.5-pro' });
    });

    it('reports a Claude choice with no model, since Claude reads none', () => {
      const { deps } = spyDeps();
      const runner = new FlightRunner(deps);
      runner.start({ folder: '/work/a', engine: 'claude' });

      expect(runner.status().engine).toBe('claude');
      expect(runner.status()).not.toHaveProperty('engineModel');
    });

    it('reports no engine for a launch that chose none, whose child inherits the env', () => {
      const { deps } = makeDeps();
      const runner = new FlightRunner(deps);
      runner.start({ folder: '/work/a' });

      expect(runner.status().running).toBe(true);
      expect(runner.status()).not.toHaveProperty('engine');
      expect(runner.status()).not.toHaveProperty('engineModel');
    });

    // A launch that chose none flies on the dashboard's own AUTOPILOT_ENGINE,
    // so the row names that one, while the child still only inherits it.
    it('reports the engine the dashboard env names for a launch that chose none', () => {
      const { deps, spawned, judged } = spyDeps();
      const runner = new FlightRunner({
        ...deps,
        inheritedEngine: () => ({ engine: 'codex', model: 'gpt-5-codex' }),
      });
      runner.start({ folder: '/work/a' });

      expect(runner.status()).toMatchObject({ engine: 'codex', engineModel: 'gpt-5-codex' });
      expect(judged).toEqual([undefined]);
      expect(spawned).toEqual([undefined]);
    });

    it("reports a launch's own choice over the engine the dashboard env names", () => {
      const { deps } = spyDeps();
      const runner = new FlightRunner({
        ...deps,
        inheritedEngine: () => ({ engine: 'codex', model: 'gpt-5-codex' }),
      });
      runner.start({ folder: '/work/a', engine: 'claude' });

      expect(runner.status().engine).toBe('claude');
      expect(runner.status()).not.toHaveProperty('engineModel');
    });

    it('reports no engine when the dashboard env names none either', () => {
      const { deps } = spyDeps();
      const runner = new FlightRunner({ ...deps, inheritedEngine: () => undefined });
      runner.start({ folder: '/work/a' });

      expect(runner.status().running).toBe(true);
      expect(runner.status()).not.toHaveProperty('engine');
    });

    // GitHub #21 slice S1's provider chip: a Claude lane routed off Anthropic's
    // own API (connection.json's endpoint, Bedrock or Vertex) says where.
    it('reports the backend a Claude flight is routed to, for a launch that chose none', () => {
      const { deps, spawned } = spyDeps();
      const runner = new FlightRunner({
        ...deps,
        claudeBackend: () => ({ kind: 'endpoint', host: 'localhost:11434' }),
      });
      runner.start({ folder: '/work/a' });

      expect(runner.status()).toMatchObject({
        backend: 'endpoint',
        backendHost: 'localhost:11434',
      });
      expect(runner.status()).not.toHaveProperty('engine');
      expect(spawned).toEqual([undefined]);
    });

    it('reports the backend beside a Claude choice, with no host for Bedrock', () => {
      const { deps } = spyDeps();
      const runner = new FlightRunner({ ...deps, claudeBackend: () => ({ kind: 'bedrock' }) });
      runner.start({ folder: '/work/a', engine: 'claude' });

      expect(runner.status()).toMatchObject({ engine: 'claude', backend: 'bedrock' });
      expect(runner.status()).not.toHaveProperty('backendHost');
    });

    it('reports no backend for a Codex or Gemini lane, which never reads connection.json', () => {
      const { deps } = spyDeps();
      const runner = new FlightRunner({ ...deps, claudeBackend: () => ({ kind: 'vertex' }) });
      runner.start({ folder: '/work/a', engine: 'gemini', engineModel: 'gemini-2.5-pro' });
      expect(runner.status()).not.toHaveProperty('backend');

      const inherited = new FlightRunner({
        ...deps,
        claudeBackend: () => ({ kind: 'vertex' }),
        inheritedEngine: () => ({ engine: 'codex', model: 'gpt-5-codex' }),
      });
      inherited.start({ folder: '/work/b' });
      expect(inherited.status()).toMatchObject({ engine: 'codex' });
      expect(inherited.status()).not.toHaveProperty('backend');
    });

    it("reports no backend while the connection flies Anthropic's own API", () => {
      const { deps } = spyDeps();
      const runner = new FlightRunner({ ...deps, claudeBackend: () => undefined });
      runner.start({ folder: '/work/a' });

      expect(runner.status()).not.toHaveProperty('backend');
      expect(runner.status()).not.toHaveProperty('backendHost');
    });

    it('drops the backend once the flight exits', () => {
      const { deps, child } = makeDeps({ claudeBackend: () => ({ kind: 'bedrock' }) });
      const runner = new FlightRunner(deps);
      runner.start({ folder: '/work/a' });

      child.fireExit(0);

      expect(runner.status()).toEqual({ ...IDLE_STATUS, lastExit: expect.anything() });
    });

    it('drops the engine once the chosen flight exits', () => {
      const { deps, child } = makeDeps();
      const runner = new FlightRunner(deps);
      runner.start({ folder: '/work/a', engine: 'codex', engineModel: 'gpt-5-codex' });

      child.fireExit(0);

      expect(runner.status()).toEqual({ ...IDLE_STATUS, lastExit: expect.anything() });
    });

    it('refuses an engine choice it cannot honour, before the preflight runs or a child spawns', () => {
      const { deps, spawned, judged } = spyDeps();
      const runner = new FlightRunner(deps);
      const result = runner.start({ folder: '/work/a', engine: 'codex', engineModel: 'sonnet' });

      expect(result).toEqual({
        started: false,
        message:
          'AUTOPILOT_ENGINE_MODEL=sonnet names a Claude model, which the Codex CLI cannot run.',
        status: IDLE_STATUS,
      });
      expect(judged).toEqual([]);
      expect(spawned).toEqual([]);
      expect(runner.status().running).toBe(false);
    });
  });

  it('keeps how the last flight ended, and whether the operator asked for it', () => {
    let clock = 1000;
    const { deps, child } = makeDeps({ now: () => clock });
    const runner = new FlightRunner(deps);
    expect(runner.status()).not.toHaveProperty('lastExit');

    runner.start({ folder: '/work/a' });
    expect(runner.status()).not.toHaveProperty('lastExit');
    clock = 1200;
    child.fireExit(1);
    const exit = { folder: '/work/a', instanceId: null, code: 1, startedAt: 1000, at: 1200 };
    expect(runner.status().lastExit).toEqual({ ...exit, stopped: false });
  });

  it('marks an end that the operator asked for, and only that one', () => {
    const children = [fakeChild(), fakeChild()];
    let next = 0;
    const { deps } = makeDeps({ spawnFlight: () => children[next++] as SpawnedFlight });
    const runner = new FlightRunner(deps);
    runner.start({ folder: '/work/a' });
    runner.stop();
    children[0]?.fireExit(null);
    expect(runner.status().lastExit).toMatchObject({ code: null, stopped: true });

    runner.start({ folder: '/work/a' });
    children[1]?.fireExit(1);
    expect(runner.status().lastExit).toMatchObject({ code: 1, stopped: false });
  });

  it('resuming a paused flight is just start() again — no separate resume() exists', () => {
    const { deps, spawns, child } = makeDeps({ isPaused: () => true });
    const runner = new FlightRunner(deps);

    runner.start({ folder: '/work/a' });
    child.fireExit(0);
    expect(runner.status().paused).toBe(true);

    const resumed = runner.start({ folder: '/work/a' });

    expect(resumed.started).toBe(true);
    expect(spawns).toHaveLength(2);
    expect(runner.status().paused).toBe(false); // flying again — no longer "paused"
  });
});

describe('FlightRunner.adopt (RUNBOOK §4 — reattaching a flight this runner never spawned)', () => {
  it('reports running with the adopted pid/folder/instanceId, and null for everything it cannot know', () => {
    const { deps, spawns, child } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.adopt(child, '/work/orphan', '3');

    expect(spawns).toHaveLength(0); // adopt() never calls deps.spawnFlight
    expect(runner.status()).toEqual({
      running: true,
      folder: '/work/orphan',
      firings: null,
      totalBudgetUsd: null,
      startedAt: null,
      pid: child.pid,
      paused: false,
      queued: false,
      initiatedBy: null,
      instanceId: '3',
    });
  });

  it('goes idle when the adopted child exits and was not paused', () => {
    const { deps, child } = makeDeps({ isPaused: () => false });
    const runner = new FlightRunner(deps);

    runner.adopt(child, '/work/orphan', null);
    child.fireExit(null);

    // It never saw this flight start, so it cannot tell how much it did.
    const lastExit = { folder: '/work/orphan', instanceId: null, code: null, startedAt: null };
    expect(runner.status()).toMatchObject({ ...IDLE_STATUS, lastExit });
  });

  it('goes paused (not idle) when the adopted child exits after honoring a pause request', () => {
    const { deps, child } = makeDeps({ isPaused: () => true });
    const runner = new FlightRunner(deps);

    runner.adopt(child, '/work/orphan', '7');
    child.fireExit(null);

    expect(runner.status()).toMatchObject({
      running: false,
      folder: '/work/orphan',
      paused: true,
      instanceId: '7',
    });
  });

  it('stop() kills the adopted child exactly like a spawned one', () => {
    const { deps, child } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.adopt(child, '/work/orphan', null);
    const result = runner.stop();

    expect(result.stopping).toBe(true);
    expect(child.killed()).toBe(1);
  });

  it('an adopted runner rejects start() as "already flying", same as a spawned one', () => {
    const { deps, child } = makeDeps();
    const runner = new FlightRunner(deps);

    runner.adopt(child, '/work/orphan', null);
    const result = runner.start({ folder: '/work/orphan' });

    expect(result.started).toBe(false);
    expect(result.message).toContain('already flying');
  });
});
