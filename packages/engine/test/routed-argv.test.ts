// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What one firing is routed to, read off the real command line. The loop, the
 * firing and the driver are the real ones; only the program is not started. Up to
 * 0.61.0 each part had its own test, and the effort was still lost between them.
 */

import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StreamingClaudeCliModel } from '../src/adapters/claude-cli.js';
import { DEFAULT_ENGINE_CONFIG, type EngineConfig } from '../src/config.js';
import type { FiringDeps } from '../src/firing.js';
import { runLoop, type LoopDeps } from '../src/loop.js';
import { INITIAL_RESILIENCE_STATE } from '../src/resilience.js';
import type { FiringRecord } from '../src/telemetry.js';

vi.mock('node:child_process', () => ({ execFile: vi.fn(), spawn: vi.fn() }));
const spawnMock = vi.mocked(spawn);

type Prompt = NonNullable<Awaited<ReturnType<LoopDeps['buildPrompt']>>>;

/** What a person sets in the Fly bar, and the flight's own effort. */
const FLIGHT: EngineConfig = { ...DEFAULT_ENGINE_CONFIG, maxBudgetUsd: 10, effort: 'xhigh' };

/** A program that answers with one result line and ends. */
function answering(costUsd: number) {
  const stream = () => Object.assign(new EventEmitter(), { setEncoding: () => undefined });
  const child = Object.assign(new EventEmitter(), { stdout: stream(), stderr: stream() });
  const result = {
    type: 'result',
    result: 'x',
    is_error: false,
    total_cost_usd: costUsd,
    num_turns: 3,
    session_id: 'sess-own',
  };
  setImmediate(() => {
    child.stdout.emit('data', `${JSON.stringify(result)}\n`);
    child.emit('close', 0);
  });
  return child as unknown as ReturnType<typeof spawn>;
}

const valueOf = (argv: readonly string[], flag: string) => argv[argv.indexOf(flag) + 1];

/** Flies one firing that leaves unsaved work, so its extension runs as well. */
async function fly(prompt: Partial<Prompt>, costUsd = 1) {
  spawnMock.mockImplementation(() => answering(costUsd));
  const records: FiringRecord[] = [];
  const firing = {
    model: new StreamingClaudeCliModel({ repo: '/work/sbx', config: FLIGHT }),
    vcs: {
      head: () => Promise.resolve('h0'),
      isDirty: () => Promise.resolve(true),
      lastCommit: () => Promise.resolve(null),
      commitInFiringRange: () => Promise.resolve(false),
      changedFiles: () => Promise.resolve([]),
      checkpoint: () => Promise.resolve(null),
      revertLast: () => Promise.resolve(null),
    },
    gate: { run: () => Promise.resolve({ ok: true }) },
    store: {
      recordFiring: (record: FiringRecord) => {
        records.push(record);
        return Promise.resolve();
      },
    },
    clock: { nowEpochSec: () => 0, nowIso: () => '2026-12-26T00:00:00Z' },
  } as unknown as FiringDeps;
  const deps: LoopDeps = {
    firing,
    stopRequested: () => Promise.resolve(false),
    loadState: () => Promise.resolve(INITIAL_RESILIENCE_STATE),
    saveState: () => Promise.resolve(),
    nextFiring: () => Promise.resolve(1),
    buildPrompt: () => Promise.resolve({ text: 'work', version: 'v', ...prompt }),
    sleep: () => Promise.resolve(),
    nextPaceMin: () => Promise.resolve(0),
    log: () => undefined,
  };
  await runLoop(deps, FLIGHT, { maxIterations: 1 });
  const sessions = spawnMock.mock.calls.map(([, argv]) => ({
    model: valueOf(argv as string[], '--model'),
    effort: valueOf(argv as string[], '--effort'),
    usd: valueOf(argv as string[], '--max-budget-usd'),
  }));
  return { sessions, record: records[0] };
}

describe('the command line of a routed firing', () => {
  beforeEach(() => {
    spawnMock.mockReset();
  });

  it('carries the effort that the record names, in both sessions', async () => {
    const { sessions, record } = await fly({ primaryModel: 'opus', effort: 'medium' });
    expect(sessions.map(({ effort }) => effort)).toEqual(['medium', 'medium']);
    expect(record).toMatchObject({ effort: 'medium', effortSent: true });
  });

  it('keeps the flight’s effort when none is routed', async () => {
    const { sessions, record } = await fly({ primaryModel: 'opus' });
    expect(sessions.map(({ effort }) => effort)).toEqual(['xhigh', 'xhigh']);
    expect(record).toMatchObject({ effort: 'xhigh', effortSent: true });
  });

  // docs/site/models.md: "Every model stops there", and only the extension grows.
  it('stops a dearer model at the amount for one firing, and lets its extension grow', async () => {
    const { sessions } = await fly({ primaryModel: 'opus', maxBudgetUsd: 17 });
    expect(sessions).toMatchObject([
      { model: 'opus', usd: '10' },
      { model: 'opus', usd: '6.8' },
    ]);
  });

  it('does the same when the flight is held to a total', async () => {
    const routed = { primaryModel: 'opus', maxBudgetUsd: 17 };
    const roomy = await fly({ ...routed, firingCeilingUsd: 40 });
    expect(roomy.sessions.map(({ usd }) => usd)).toEqual(['10', '6.8']);
    spawnMock.mockReset();
    const tight = await fly({ ...routed, firingCeilingUsd: 4 });
    expect(tight.sessions.map(({ usd }) => usd)).toEqual(['4', '3']);
  });
});
