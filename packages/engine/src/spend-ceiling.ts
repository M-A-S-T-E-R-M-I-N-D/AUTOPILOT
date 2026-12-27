// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * One firing can start up to three sessions: its own, a retry on the fallback
 * model, and the finish-line extension. Each has its own cap, so together they
 * can spend more than any one of them allows. `EngineConfig.firingCeilingUsd`
 * is what the person has left, and it holds all of them together.
 */

import type { EngineConfig } from './config.js';
import type { InvokeCaps, ModelResponse } from './ports.js';

/** What the first session of a firing may spend: what the person chose for one
 *  firing, on every model. */
export const sessionBudget = (
  config: Pick<EngineConfig, 'maxBudgetUsd' | 'sessionBudgetUsd'>,
): number => config.sessionBudgetUsd ?? config.maxBudgetUsd;

/** `caps` for the next session, never above what is left under the ceiling.
 *  With no ceiling they are returned as they came. */
export function capsWithinCeiling(
  config: Pick<EngineConfig, 'maxBudgetUsd' | 'sessionBudgetUsd' | 'firingCeilingUsd'>,
  spentUsd: number,
  caps?: InvokeCaps,
): InvokeCaps | undefined {
  if (config.firingCeilingUsd === undefined) return caps;
  const wanted = caps?.maxBudgetUsd ?? sessionBudget(config);
  const left = Math.floor((config.firingCeilingUsd - spentUsd) * 100) / 100;
  return { ...caps, maxBudgetUsd: Math.min(wanted, left) };
}

/** What one session counts for against a total. A session that worked and then
 *  died without a price may have spent its whole cap, so it counts for all of
 *  it: a guess that is too low would let the flight pass the total. */
export function chargedUsd(resp: ModelResponse, capUsd: number): number {
  const price = resp.envelope?.costUsd;
  if (typeof price === 'number') return price;
  const turns =
    resp.envelope?.numTurns ?? resp.observed?.turns ?? resp.partialUsage?.turnsObserved ?? 0;
  return turns > 0 ? capUsd : 0;
}
