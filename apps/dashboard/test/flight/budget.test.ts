// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  totalBudgetExhausted,
  firingCeiling,
  leftOfTotal,
  launchBudgets,
  cliTimeoutMsFromEnv,
  cliIdleTimeoutMsFromEnv,
  fleetGateSlotsFromEnv,
} from '../../src/flight/budget.js';

describe('totalBudgetExhausted', () => {
  it('never stops fixed-firings mode (no total target set)', () => {
    expect(totalBudgetExhausted(0, undefined, 2)).toBe(false);
    expect(totalBudgetExhausted(9999, undefined, 2)).toBe(false);
  });

  it('keeps firing while the remainder can still fund one more firing', () => {
    // $10 total, $2/firing spent so far → $8 left, plenty for a $2 firing.
    expect(totalBudgetExhausted(2, 10, 2)).toBe(false);
  });

  it('stops the instant the remainder can no longer fund another firing', () => {
    // $10 total, $8.50 spent → $1.50 left, short of the $2 floor.
    expect(totalBudgetExhausted(8.5, 10, 2)).toBe(true);
  });

  it('stops exactly at the boundary (remainder equal to the per-firing budget still funds one)', () => {
    expect(totalBudgetExhausted(8, 10, 2)).toBe(false); // exactly $2 left → funds one more
    expect(totalBudgetExhausted(8.01, 10, 2)).toBe(true); // a cent short → stop
  });
});

describe('leftOfTotal', () => {
  it('is what a flight held to a total may still spend, in whole cents', () => {
    expect(leftOfTotal(22, 30)).toBe(8);
    expect(leftOfTotal(0.3, 1)).toBe(0.7);
    expect(leftOfTotal(29.995, 30)).toBe(0);
  });

  it('is never below nothing', () => {
    expect(leftOfTotal(31, 30)).toBe(0);
  });
});

describe('firingCeiling', () => {
  it('sets the review of the commit aside, so that the total holds with it', () => {
    expect(firingCeiling(0, 10, 0.5)).toBe(9.5);
    expect(firingCeiling(9, 10, 0.5)).toBe(0.5);
    expect(firingCeiling(0, 10, 0)).toBe(10);
  });

  it('gives the firing as much as a review when there is no room for both', () => {
    expect(firingCeiling(9.1, 10, 0.5)).toBe(0.5);
    expect(firingCeiling(9.7, 10, 0.5)).toBe(0.3);
  });

  it('never gives less for a larger total', () => {
    const ceilings = [0.5, 0.9, 0.99, 1, 1.05, 2].map((total) => firingCeiling(0, total, 0.5));
    expect(ceilings).toEqual([0.5, 0.5, 0.5, 0.5, 0.55, 1.5]);
  });
});

describe('launchBudgets', () => {
  const limits = { defaultUsd: 2, floorUsd: 0.5 };

  it('reads the per-firing amount as before when there is no total', () => {
    expect(launchBudgets(undefined, undefined, limits)).toEqual({ perFiringUsd: 2 });
    expect(launchBudgets('10', undefined, limits)).toEqual({ perFiringUsd: 10 });
    expect(launchBudgets('0.1', undefined, limits)).toEqual({ perFiringUsd: 0.5 });
  });

  it('lowers a firing to the total, and never raises the total to a firing', () => {
    expect(launchBudgets('10', '5', limits)).toEqual({ perFiringUsd: 5, totalUsd: 5 });
    expect(launchBudgets('10', '30', limits)).toEqual({ perFiringUsd: 10, totalUsd: 30 });
  });

  it('reads an unusable total as one firing', () => {
    expect(launchBudgets('10', 'lots', limits)).toEqual({ perFiringUsd: 10, totalUsd: 10 });
  });
});

describe('cliTimeoutMsFromEnv (THIRD CAP, wall-clock — operator/launcher tunable)', () => {
  // Research basis (RESEARCH-LIBRARY): layered budgets with EXPLICIT gates are
  // the consensus; a fixed 30-min CLI wall clock silently became the binding
  // cap under 10-way contention (envelope-less deaths, cost unknown). The
  // launcher can now widen it per round via AUTOPILOT_CLI_TIMEOUT_MS.
  it('parses a positive integer of milliseconds', () => {
    expect(cliTimeoutMsFromEnv({ AUTOPILOT_CLI_TIMEOUT_MS: '2700000' })).toBe(2_700_000);
  });

  it('returns undefined (driver default) when unset, blank, non-numeric, or non-positive', () => {
    expect(cliTimeoutMsFromEnv({})).toBeUndefined();
    expect(cliTimeoutMsFromEnv({ AUTOPILOT_CLI_TIMEOUT_MS: '' })).toBeUndefined();
    expect(cliTimeoutMsFromEnv({ AUTOPILOT_CLI_TIMEOUT_MS: 'forever' })).toBeUndefined();
    expect(cliTimeoutMsFromEnv({ AUTOPILOT_CLI_TIMEOUT_MS: '0' })).toBeUndefined();
    expect(cliTimeoutMsFromEnv({ AUTOPILOT_CLI_TIMEOUT_MS: '-5' })).toBeUndefined();
  });
});

describe('fleetGateSlotsFromEnv (OPERATOR-MACHINE MERCY 2 — cross-lane gate semaphore)', () => {
  it('parses a positive integer slot count', () => {
    expect(fleetGateSlotsFromEnv({ AUTOPILOT_FLEET_GATE_SLOTS: '4' })).toBe(4);
  });

  it('falls back to the calibrated default (2) when unset, blank, non-numeric, or non-positive', () => {
    expect(fleetGateSlotsFromEnv({})).toBe(2);
    expect(fleetGateSlotsFromEnv({ AUTOPILOT_FLEET_GATE_SLOTS: '' })).toBe(2);
    expect(fleetGateSlotsFromEnv({ AUTOPILOT_FLEET_GATE_SLOTS: 'many' })).toBe(2);
    expect(fleetGateSlotsFromEnv({ AUTOPILOT_FLEET_GATE_SLOTS: '0' })).toBe(2);
    expect(fleetGateSlotsFromEnv({ AUTOPILOT_FLEET_GATE_SLOTS: '-3' })).toBe(2);
  });
});

describe('cliIdleTimeoutMsFromEnv (the idle cap — operator/launcher tunable)', () => {
  it('reads a positive integer number of milliseconds', () => {
    expect(cliIdleTimeoutMsFromEnv({ AUTOPILOT_CLI_IDLE_TIMEOUT_MS: '600000' })).toBe(600_000);
  });

  it('keeps the driver default (undefined) when unset, empty, non-numeric, zero, negative or fractional', () => {
    for (const value of [undefined, '', 'soon', '0', '-5', '1.5']) {
      expect(cliIdleTimeoutMsFromEnv({ AUTOPILOT_CLI_IDLE_TIMEOUT_MS: value })).toBeUndefined();
    }
    expect(cliIdleTimeoutMsFromEnv({})).toBeUndefined();
  });
});
