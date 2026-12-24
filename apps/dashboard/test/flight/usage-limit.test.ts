// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RateLimitReading } from '@autopilot/engine';
import { readUsageLimit, recordUsageLimit } from '../../src/flight/usage-limit.js';

const NOW = 1_798_000_000_000;
const HOUR = 3_600_000;
const epoch = (ms: number): number => ms / 1000;

const week = (utilization: number): RateLimitReading => ({
  status: 'allowed',
  window: 'seven_day',
  resetsAtEpoch: epoch(NOW + 50 * HOUR),
  windows: [
    {
      window: 'seven_day',
      utilization,
      resetsAtEpoch: epoch(NOW + 50 * HOUR),
      status: 'allowed',
    },
  ],
});
const dry: RateLimitReading = {
  status: 'rejected',
  window: 'five_hour',
  resetsAtEpoch: epoch(NOW + 3 * HOUR),
  windows: [],
};

let dir = '';
let path = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'autopilot-usage-limit-'));
  path = join(dir, 'state', 'usage-limit.json');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the stored usage limit', () => {
  it('is empty before anything was read', () => {
    expect(readUsageLimit(path, NOW)).toEqual([]);
  });

  it('keeps the newest reading of each window', () => {
    recordUsageLimit(path, week(0.06), NOW);
    recordUsageLimit(path, week(0.07), NOW + HOUR);
    expect(readUsageLimit(path, NOW + HOUR)).toEqual([
      {
        window: 'seven_day',
        utilization: 0.07,
        resetsAt: NOW + 50 * HOUR,
        refused: false,
        readAt: NOW + HOUR,
      },
    ]);
    expect(readdirSync(join(dir, 'state'))).toEqual(['usage-limit.json']);
  });

  it('keeps a refusal next to a window that still has room, the refusal first', () => {
    recordUsageLimit(path, dry, NOW);
    recordUsageLimit(path, week(0.4), NOW + 1);
    expect(readUsageLimit(path, NOW + 1).map((w) => [w.window, w.refused])).toEqual([
      ['five_hour', true],
      ['seven_day', false],
    ]);
  });

  it('marks a listed window as refused when the event says it refused', () => {
    const full = { ...week(1), status: 'rejected' };
    recordUsageLimit(path, full, NOW);
    expect(readUsageLimit(path, NOW)).toMatchObject([{ window: 'seven_day', refused: true }]);
  });

  it('forgets a window once it has reset: what it said is no longer true', () => {
    recordUsageLimit(path, dry, NOW);
    expect(readUsageLimit(path, NOW + 3 * HOUR - 1)).toHaveLength(1);
    expect(readUsageLimit(path, NOW + 3 * HOUR)).toEqual([]);
  });

  it('believes a window without a reset time for an hour only', () => {
    recordUsageLimit(path, { ...dry, resetsAtEpoch: null }, NOW);
    expect(readUsageLimit(path, NOW + HOUR - 1)).toHaveLength(1);
    expect(readUsageLimit(path, NOW + HOUR)).toEqual([]);
  });

  it.each(['not json', '{"windows":7}', '[]', '{"windows":[null,{"window":3}]}'])(
    'reads a damaged file as nothing known: %s',
    (text) => {
      const file = join(dir, 'damaged.json');
      writeFileSync(file, text);
      expect(readUsageLimit(file, NOW)).toEqual([]);
    },
  );

  it('never stops a flight because the file cannot be written', () => {
    writeFileSync(join(dir, 'blocked'), '');
    expect(() => recordUsageLimit(join(dir, 'blocked', 'x.json'), dry, NOW)).not.toThrow();
  });
});
