// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { handleUsageLimit, type PaceFacts } from '../../src/server/usage-limit-route.js';

const HALF_WEEK = 3.5 * 24 * 3_600_000;

async function call(
  method: string | undefined,
  read?: Parameters<typeof handleUsageLimit>[2],
  query = '',
  facts?: PaceFacts,
) {
  const res = { writeHead: vi.fn(), end: vi.fn() };
  const req = { method, url: `/api/usage-limit${query}` };
  await handleUsageLimit(req as never, res as never, read, {}, facts);
  return {
    status: res.writeHead.mock.calls[0]?.[0] as number,
    body: JSON.parse(String(res.end.mock.calls[0]?.[0])) as unknown,
  };
}

/** The week half gone, with `used` of it used. */
const weekAt = (used: number) => () => [
  {
    window: 'seven_day',
    utilization: used,
    resetsAt: Date.now() + HALF_WEEK,
    refused: false,
    readAt: Date.now(),
  },
];
const factsOf = (over: Partial<PaceFacts> = {}): PaceFacts => ({
  engine: () => 'claude',
  model: () => null,
  lanesThatFit: async () => 4,
  ...over,
});

describe('GET /api/usage-limit', () => {
  it('answers the windows that were read', async () => {
    const window = {
      window: 'seven_day',
      utilization: 0.06,
      resetsAt: 2,
      refused: false,
      readAt: 1,
    };
    expect(await call('GET', () => [window])).toEqual({
      status: 200,
      body: { windows: [window], pace: null, suggestion: null },
    });
    expect(await call(undefined, () => [])).toEqual({
      status: 200,
      body: { windows: [], pace: null, suggestion: null },
    });
  });

  it('adds what the pace of the week advises', async () => {
    expect((await call('GET', weekAt(0.2))).body).toMatchObject({ pace: { advice: 'room' } });
  });

  it('answers nothing known when no reader is wired, and refuses a write', async () => {
    expect(await call('GET')).toEqual({
      status: 200,
      body: { windows: [], pace: null, suggestion: null },
    });
    const read = vi.fn(() => []);
    expect((await call('POST', read)).status).toBe(405);
    expect(read).not.toHaveBeenCalled();
  });
});

describe('the suggestion of GET /api/usage-limit', () => {
  const suggested = async (used: number, query: string, facts?: PaceFacts): Promise<unknown> =>
    ((await call('GET', weekAt(used), query, facts)).body as { suggestion: unknown }).suggestion;

  it('is one step from the lanes and the model of that folder', async () => {
    const model = vi.fn(() => 'opus');
    const lanesThatFit = vi.fn(async () => 4);
    const facts = factsOf({ model, lanesThatFit });
    expect(await suggested(0.75, '?lanes=3&engines=,,,', facts)).toEqual({
      kind: 'lanes',
      lanes: 2,
    });
    expect(await suggested(0.75, '?lanes=1&engines=&folder=%2Frepo', facts)).toEqual({
      kind: 'model',
      model: 'sonnet',
    });
    expect(model).toHaveBeenLastCalledWith('/repo');
    // The machine is measured only when a lane more is in question.
    expect(lanesThatFit).not.toHaveBeenCalled();
    expect(await suggested(0.2, '?lanes=1&engines=&folder=', facts)).toEqual({
      kind: 'lanes',
      lanes: 2,
    });
    expect(lanesThatFit).toHaveBeenLastCalledWith(null);
  });

  it('adds no lane where the machine check refuses or fails', async () => {
    const query = '?lanes=1&engines=';
    expect(await suggested(0.2, query, factsOf({ lanesThatFit: async () => 0 }))).toBeNull();
    const lanesThatFit = (): Promise<number> => Promise.reject(new Error('no probe'));
    expect(await suggested(0.2, query, factsOf({ lanesThatFit }))).toBeNull();
  });

  it('adds no lane to a flight that is held to a total, which flies one', async () => {
    expect(await suggested(0.2, '?lanes=1&engines=&mode=total', factsOf())).toBeNull();
    expect(await suggested(0.75, '?lanes=1&engines=&mode=total', factsOf())).not.toBeNull();
  });

  it('is silent for lanes that do not use the Claude week', async () => {
    expect(await suggested(0.75, '?lanes=2&engines=codex,,', factsOf())).toBeNull();
    expect(await suggested(0.75, '?lanes=2&engines=,,gemini', factsOf())).toBeNull();
    const onCodex = factsOf({ engine: () => 'codex' });
    expect(await suggested(0.75, '?lanes=2&engines=,,', onCodex)).toBeNull();
    expect(await suggested(0.75, '?lanes=2&engines=claude,,claude', onCodex)).toEqual({
      kind: 'lanes',
      lanes: 1,
    });
  });

  it('is silent without a usable number of lanes, and without the facts', async () => {
    for (const query of ['', '?lanes=', '?lanes=0', '?lanes=2.5', '?lanes=9', '?lanes=x']) {
      expect(await suggested(0.75, query, factsOf()), query).toBeNull();
    }
    expect(await suggested(0.75, '?lanes=2&engines=')).toBeNull();
  });
});
