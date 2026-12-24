// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { handleUsageLimit } from '../../src/server/usage-limit-route.js';

function call(method: string | undefined, read?: Parameters<typeof handleUsageLimit>[2]) {
  const res = { writeHead: vi.fn(), end: vi.fn() };
  handleUsageLimit({ method } as never, res as never, read, {});
  return {
    status: res.writeHead.mock.calls[0]?.[0] as number,
    body: JSON.parse(String(res.end.mock.calls[0]?.[0])) as unknown,
  };
}

describe('GET /api/usage-limit', () => {
  it('answers the windows that were read', () => {
    const window = {
      window: 'seven_day',
      utilization: 0.06,
      resetsAt: 2,
      refused: false,
      readAt: 1,
    };
    expect(call('GET', () => [window])).toEqual({
      status: 200,
      body: { windows: [window], pace: null },
    });
    expect(call(undefined, () => [])).toEqual({ status: 200, body: { windows: [], pace: null } });
  });

  it('adds what the pace of the week advises', () => {
    const halfWeek = 3.5 * 24 * 3_600_000;
    const now = Date.now();
    const week = {
      window: 'seven_day',
      utilization: 0.2,
      resetsAt: now + halfWeek,
      refused: false,
      readAt: now,
    };
    expect(call('GET', () => [week]).body).toMatchObject({ pace: { advice: 'room' } });
  });

  it('answers nothing known when no reader is wired, and refuses a write', () => {
    expect(call('GET')).toEqual({ status: 200, body: { windows: [], pace: null } });
    const read = vi.fn(() => []);
    expect(call('POST', read).status).toBe(405);
    expect(read).not.toHaveBeenCalled();
  });
});
