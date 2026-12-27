// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { budgetMultiplierForModel, modelFamily } from './model-routing.js';
import { TIER_CANDIDATES } from './model-scoreboard.js';
import type { UsageWindow } from './usage-limit.js';
import { weekPace, type PaceAdvice, type WeekPace } from './usage-pace.js';

/**
 * What the pace of the week means for the next flight: one step in the number
 * of lanes or in the model, or nothing. Words only. It sets no field, starts,
 * slows and stops no flight, and raises no cap: a person reads it and decides.
 *
 * Steps are one at a time because the reading covers the whole account, so
 * nobody knows how much of it one lane used.
 */

export interface FlightChoice {
  readonly lanes: number;
  /** The one model everything flies on, or null when each task gets its own. */
  readonly model: string | null;
}

export interface PaceLimits {
  /** Lanes the machine check allows now; 0 when it refused or was not asked. */
  readonly lanesThatFit: number;
  /** What {@link modelsLeft} answers. */
  readonly models: readonly string[];
}

export type PaceSuggestion =
  | { readonly kind: 'lanes'; readonly lanes: number }
  | { readonly kind: 'model'; readonly model: string }
  /** Better to wait; this is for something small that cannot. */
  | { readonly kind: 'small'; readonly lanes: 1; readonly model: string };

const byPrice = (a: string, b: string): number =>
  budgetMultiplierForModel(a) - budgetMultiplierForModel(b);
const MODELS_BY_PRICE: readonly string[] = [...new Set(Object.values(TIER_CANDIDATES).flat())].sort(
  byPrice,
);
/** The cheapest model an ordinary task can get when the flight picks. */
const CHEAPEST_EVERYDAY = [...TIER_CANDIDATES.default].sort(byPrice)[0];

/** The models a flight can use, the cheapest first, without those whose own
 *  limit (`seven_day_opus`) is used up. */
export function modelsLeft(windows: readonly UsageWindow[]): readonly string[] {
  return MODELS_BY_PRICE.filter((m) => !windows.some((w) => w.refused && w.window.includes(m)));
}

function cheaperModel(model: string | null, models: readonly string[]): string | null {
  if (model === null) return models.find((m) => m === CHEAPEST_EVERYDAY) ?? null;
  // Nobody can say what is cheaper than a model with an unknown price.
  if (!MODELS_BY_PRICE.includes(modelFamily(model))) return null;
  return models.filter((m) => byPrice(m, model) < 0).at(-1) ?? null;
}

/** One step for the next flight, or null when what is chosen now is right. */
export function suggestForPace(
  pace: WeekPace,
  choice: FlightChoice,
  limits: PaceLimits,
): PaceSuggestion | null {
  if (pace.advice === 'room') {
    return limits.lanesThatFit > choice.lanes ? { kind: 'lanes', lanes: choice.lanes + 1 } : null;
  }
  if (pace.advice === 'ahead') {
    // Fewer lanes first: the same work, later. A cheaper model is other work.
    if (choice.lanes > 1) return { kind: 'lanes', lanes: choice.lanes - 1 };
    const model = cheaperModel(choice.model, limits.models);
    return model === null ? null : { kind: 'model', model };
  }
  const cheapest = limits.models[0];
  if (pace.advice === 'even' || cheapest === undefined) return null;
  const isChosen =
    choice.lanes === 1 && choice.model !== null && modelFamily(choice.model) === cheapest;
  return isChosen ? null : { kind: 'small', lanes: 1, model: cheapest };
}

const STATE: Readonly<Record<PaceAdvice, string>> = {
  room: 'and at this pace there is room to fly more',
  even: 'and at this pace it lasts until the reset',
  ahead: 'and at this pace it runs out before the reset',
  'nearly-out': 'less than a tenth is left',
};

function suggestionWords(suggestion: PaceSuggestion): string {
  if (suggestion.kind === 'model') return `a cheaper model, ${suggestion.model}`;
  // A lane does not know how many fly beside it, and asks no machine check: the
  // only step it can name is one fewer.
  if (suggestion.kind === 'lanes') return 'one lane fewer';
  return `wait for the reset, or fly one lane on ${suggestion.model} for something small`;
}

/** The line a flight writes at launch, or null without a fresh reading. */
export function paceLogLine(
  windows: readonly UsageWindow[],
  now: number,
  choice: FlightChoice,
): string | null {
  const pace = weekPace(windows, now);
  const used = windows.find((w) => w.window === 'seven_day')?.utilization;
  if (pace === null || used === null || used === undefined) return null;
  const state = `Claude week: ${Math.round(used * 100)}% used, ${STATE[pace.advice]}.`;
  const suggestion = suggestForPace(pace, choice, { lanesThatFit: 0, models: modelsLeft(windows) });
  if (suggestion === null) return state;
  return `${state} Suggestion: ${suggestionWords(suggestion)}. This flight goes on as it was launched.`;
}
