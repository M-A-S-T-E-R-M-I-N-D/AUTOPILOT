// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_CONFIG, type EngineConfig } from '../src/config.js';
import { INITIAL_RESILIENCE_STATE } from '../src/resilience.js';
import { runFiring, type FiringDeps } from '../src/firing.js';
import { runLoop, type LoopDeps } from '../src/loop.js';
import type { InvokeCaps, ModelEnvelope, ModelResponse } from '../src/ports.js';
import { capsWithinCeiling, chargedUsd } from '../src/spend-ceiling.js';

const config: EngineConfig = { ...DEFAULT_ENGINE_CONFIG, maxBudgetUsd: 35 };
const held: EngineConfig = { ...config, firingCeilingUsd: 10 };

const envelope = (over: Partial<ModelEnvelope> = {}): ModelEnvelope => ({
  isError: false,
  result: 'stopped at the budget',
  stopReason: 'max_budget',
  apiErrorStatus: null,
  numTurns: 12,
  durationMs: 1000,
  costUsd: 4,
  tokensIn: 1,
  tokensOut: 1,
  cacheRead: null,
  cacheCreate: null,
  modelUsed: 'fable',
  sessionId: 'sess-own',
  ...over,
});
const answered = (over: Partial<ModelEnvelope> = {}): ModelResponse => ({
  stdout: '',
  exitCode: 0,
  envelope: envelope(over),
});

/** One firing that never commits and leaves changes in the tree. */
async function fly(responses: ModelResponse[], cfg: EngineConfig) {
  const caps: (InvokeCaps | undefined)[] = [];
  const queue = [...responses];
  const deps: FiringDeps = {
    model: {
      invoke: (_model, _prompt, _resume, given) => {
        caps.push(given);
        return Promise.resolve(queue.shift() as ModelResponse);
      },
    },
    vcs: {
      head: () => Promise.resolve('h0'),
      isDirty: () => Promise.resolve(true),
      lastCommit: () => Promise.resolve(null),
      commitInFiringRange: () => Promise.resolve(false),
      changedFiles: () => Promise.resolve([]),
      checkpoint: () => Promise.resolve(null),
      revertLast: () => Promise.resolve(null),
    } as unknown as FiringDeps['vcs'],
    gate: { run: () => Promise.resolve({ ok: true }) },
    store: { recordFiring: () => Promise.resolve() } as unknown as FiringDeps['store'],
    clock: { nowEpochSec: () => 0, nowIso: () => '2026-12-23T00:00:00Z' } as FiringDeps['clock'],
  };
  const outcome = await runFiring(deps, cfg, {
    firing: 1,
    promptText: 'work',
    promptVersion: 'v',
    retro: false,
    machineWide30dListPriceUsd: null,
    state: INITIAL_RESILIENCE_STATE,
  });
  return { caps, outcome };
}

describe('capsWithinCeiling', () => {
  it('leaves the caps alone when no ceiling is set', () => {
    expect(capsWithinCeiling(config, 0)).toBeUndefined();
    expect(capsWithinCeiling(config, 9, { maxTurns: 3, maxBudgetUsd: 14 })).toEqual({
      maxTurns: 3,
      maxBudgetUsd: 14,
    });
  });

  it('never allows more than what is left under the ceiling, rounded down', () => {
    expect(capsWithinCeiling(held, 0)).toEqual({ maxBudgetUsd: 10 });
    expect(capsWithinCeiling(held, 4.001, { maxTurns: 3, maxBudgetUsd: 14 })).toEqual({
      maxTurns: 3,
      maxBudgetUsd: 5.99,
    });
  });

  it('keeps a cap that is already lower', () => {
    expect(capsWithinCeiling({ ...held, maxBudgetUsd: 5 }, 0)).toEqual({ maxBudgetUsd: 5 });
    expect(capsWithinCeiling({ ...held, sessionBudgetUsd: 5 }, 0)).toEqual({ maxBudgetUsd: 5 });
  });
});

describe('chargedUsd', () => {
  it('is the price the CLI reported', () => {
    expect(chargedUsd(answered({ costUsd: 4 }), 10)).toBe(4);
  });

  it('is the whole cap for a session that worked and died without a price', () => {
    const killed: ModelResponse = {
      stdout: '',
      exitCode: 1,
      envelope: null,
      observed: { turns: 7, elapsedMs: 1 },
    };
    expect(chargedUsd(killed, 10)).toBe(10);
  });

  it('is nothing for a session that never started', () => {
    expect(chargedUsd({ stdout: 'spawn failed', exitCode: 1, envelope: null }, 10)).toBe(0);
  });
});

describe('a firing under a ceiling', () => {
  it('starts within it, and its extension gets only what the session left', async () => {
    const { caps, outcome } = await fly([answered({ costUsd: 6 }), answered({ costUsd: 3 })], held);
    expect(caps[0]).toEqual({ maxBudgetUsd: 10, effort: config.effort });
    expect(caps[1]?.maxBudgetUsd).toBe(4);
    expect(outcome.chargedUsd).toBe(9);
  });

  it('gets no extension when too little is left for one', async () => {
    const { caps, outcome } = await fly([answered({ costUsd: 9.5 })], held);
    expect(caps).toHaveLength(1);
    expect(outcome.chargedUsd).toBe(9.5);
  });

  it('does not fly again on the fallback model once a quota death has cost money', async () => {
    const dry = { isError: true, apiErrorStatus: 'usage limit reached' };
    const paid = await fly([answered({ ...dry, costUsd: 9.5 })], held);
    expect(paid.caps).toHaveLength(1);
    const free = await fly([answered({ ...dry, costUsd: 0 }), answered({ costUsd: 9.5 })], held);
    expect(free.caps.map((given) => given?.maxBudgetUsd)).toEqual([10, 10]);
    // The second session is the fallback, not an extension of the first.
    expect(free.outcome.record.quotaFallback).toBe(true);
  });

  it('still gets an extension when exactly the smallest useful amount is left', async () => {
    const { caps } = await fly([answered({ costUsd: 9 }), answered({ costUsd: 1 })], held);
    expect(caps[1]?.maxBudgetUsd).toBe(1);
  });

  it('counts a session that died without a price as all it was allowed, whichever it was', async () => {
    const dead: ModelResponse = {
      stdout: '',
      exitCode: 1,
      envelope: null,
      sessionId: 'sess-own',
      observed: { turns: 7, elapsedMs: 1 },
    };
    const dry = answered({ isError: true, apiErrorStatus: 'usage limit reached', costUsd: 0 });
    expect((await fly([dead], held)).outcome.chargedUsd).toBe(10);
    expect((await fly([dry, dead], held)).outcome.chargedUsd).toBe(10);
    // The extension was allowed the 4 that the first session left.
    expect((await fly([answered({ costUsd: 6 }), dead], held)).outcome.chargedUsd).toBe(10);
  });

  it('flies again after a paid quota death when there is no ceiling', async () => {
    const dry = answered({ isError: true, apiErrorStatus: 'usage limit reached', costUsd: 9.5 });
    const { outcome } = await fly([dry, answered(), answered()], config);
    expect(outcome.record.quotaFallback).toBe(true);
  });

  it('changes nothing for a flight without a ceiling', async () => {
    const { caps, outcome } = await fly([answered({ costUsd: 9.5 }), answered()], config);
    expect(caps[0]).toEqual({ effort: config.effort });
    expect(caps[1]?.maxBudgetUsd).toBe(14);
    expect(outcome).not.toHaveProperty('chargedUsd');
  });
});

describe('runLoop', () => {
  it('hands the ceiling a prompt names to that one firing', async () => {
    const seen: unknown[] = [];
    const prompts = [{ firingCeilingUsd: 10 }, {}, { primaryModel: 'haiku' }];
    const deps = {
      firing: {},
      stopRequested: () => Promise.resolve(false),
      loadState: () => Promise.resolve(INITIAL_RESILIENCE_STATE),
      saveState: () => Promise.resolve(),
      nextFiring: () => Promise.resolve(1),
      buildPrompt: () => Promise.resolve({ text: 't', version: 'v', ...prompts.shift() }),
      sleep: () => Promise.resolve(),
      nextPaceMin: () => Promise.resolve(0),
      log: () => undefined,
      runFiring: (_deps: unknown, cfg: EngineConfig) => {
        seen.push('firingCeilingUsd' in cfg ? cfg.firingCeilingUsd : 'none');
        return Promise.resolve({
          record: {},
          state: INITIAL_RESILIENCE_STATE,
          globalExhaust: false,
          bad: false,
          gateResult: 'passed',
          sessionId: null,
          guardDenials: 0,
        });
      },
    } as unknown as LoopDeps;
    await runLoop(deps, config, { maxIterations: 3 });
    expect(seen).toEqual([10, 'none', 'none']);
  });
});
