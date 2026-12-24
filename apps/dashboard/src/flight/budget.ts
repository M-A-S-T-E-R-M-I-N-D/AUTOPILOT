// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Per-firing TURN ceiling for dashboard-launched flights — the cap that killed
 * firing 47 mid-tool-use at 60 with only $3.84 of its $35 budget spent, nothing
 * committed. The operator's BUDGET is the spend guard; turns exist only to stop
 * a runaway loop, so they must not strangle honest work (successful firings run
 * 26–68 turns, p90 63t at the 80-turn cap). Raised 60 → 80 → 120: telemetry showed
 * every cap-death at 80 was an epic task mid-work, not a runaway loop, and turns
 * now clear the ~$7 a firing naturally costs by 120 turns — the $10/firing
 * default (flight/runner.ts) sits above that ceiling with headroom so budget
 * stays a net, not the everyday killer. A firing
 * that still dies here left work the RESUME CHECK + checkpoint mechanics pick up
 * next firing. Lives here (not in fly.ts) so the server can SHOW the cap in the
 * fly bar instead of hiding it.
 */
export const FLY_MAX_TURNS = 120;

/** What the launch arguments ask for: the most one firing may use and, when the
 *  person set one, the most the whole flight may. */
export interface LaunchBudgets {
  readonly perFiringUsd: number;
  readonly totalUsd?: number;
}

/** Reads the two budget arguments. The total is the person's own limit, so a
 *  firing that asks for more is lowered to it; the total is never raised. */
export function launchBudgets(
  perFiringArg: string | undefined,
  totalArg: string | undefined,
  limits: { readonly defaultUsd: number; readonly floorUsd: number },
): LaunchBudgets {
  const asked = Number(perFiringArg ?? limits.defaultUsd) || limits.defaultUsd;
  if (totalArg === undefined) return { perFiringUsd: Math.max(limits.floorUsd, asked) };
  const totalUsd = Math.max(limits.floorUsd, Number(totalArg) || asked);
  return { perFiringUsd: Math.max(limits.floorUsd, Math.min(asked, totalUsd)), totalUsd };
}

/** Added before cents are cut off, so that a sum such as 1 - 0.3, which a
 *  computer keeps as 0.69999…, still counts as 70 cents. */
const ROUNDING_SLACK_CENTS = 1e-6;

/** What a flight held to a total may still spend, in whole cents and never
 *  below nothing. */
export function leftOfTotal(spentSoFar: number, totalBudgetUsd: number): number {
  const cents = (totalBudgetUsd - spentSoFar) * 100 + ROUNDING_SLACK_CENTS;
  return Math.max(0, Math.floor(cents) / 100);
}

/**
 * The most the sessions of the next firing may spend together. The review of its
 * commit comes after them and is paid from the same total, so its cap is set
 * aside first. With less than twice that left there is no room for both, so the
 * sessions get as much as a review may use, and the two together may pass the
 * total by what is missing. With no review, a cap of 0, that is all that is left.
 */
export function firingCeiling(
  spentSoFar: number,
  totalBudgetUsd: number,
  reviewCapUsd: number,
): number {
  const left = leftOfTotal(spentSoFar, totalBudgetUsd);
  const besideReview = leftOfTotal(spentSoFar + reviewCapUsd, totalBudgetUsd);
  return Math.max(Math.min(left, reviewCapUsd), besideReview);
}

/**
 * TOTAL-SPEND mode's stop decision (the fly-bar budget toggle,
 * apps/dashboard/src/flight/runner.ts): once what's left of the operator's
 * target can no longer fund another per-firing budget, the flight is done.
 * A dearer model may ask for more than that budget, so the firing that does
 * fly is also held to {@link leftOfTotal} (`EngineConfig.firingCeilingUsd`).
 * Fixed-firings mode (no target set) never stops on this check — `loop.ts`'s
 * `maxIterations` owns that instead.
 */
export function totalBudgetExhausted(
  spentSoFar: number,
  totalBudgetUsd: number | undefined,
  perFiringBudgetUsd: number,
): boolean {
  // Stryker disable next-line ConditionalExpression: replacing the `!==
  // undefined` guard with `true` is unobservable — when totalBudgetUsd is
  // undefined, `undefined - spentSoFar` is NaN and every `NaN < x`
  // comparison is false, so the right side alone already yields `false`,
  // matching this guard's intent (fixed-firings mode never stops here).
  return totalBudgetUsd !== undefined && totalBudgetUsd - spentSoFar < perFiringBudgetUsd;
}

/**
 * THIRD CAP, made explicit (RESEARCH-LIBRARY "7→10 ramp" + the failed round
 * of 2026-08-21): `DEFAULT_CLI_TIMEOUT_MS` (30 min) silently became the
 * binding cap under 10-way contention — firings died envelope-less (cost
 * unknown, no METRICS) before turns or budget ever stopped them. The
 * consensus pattern is layered budgets with EXPLICIT, tunable gates; this
 * lets the launcher widen the per-invocation wall clock for a heavy round
 * via `AUTOPILOT_CLI_TIMEOUT_MS` (milliseconds). Anything but a positive
 * integer returns undefined — the driver's own default stays in charge, so
 * a typo can never accidentally disable the wall clock entirely.
 */
export function cliTimeoutMsFromEnv(env: Record<string, string | undefined>): number | undefined {
  const raw = Number(env['AUTOPILOT_CLI_TIMEOUT_MS']);
  return Number.isInteger(raw) && raw > 0 ? raw : undefined;
}

/** The idle cap's launcher override (`AUTOPILOT_CLI_IDLE_TIMEOUT_MS`): how
 *  long a firing's CLI may emit nothing before it is judged hung. Same
 *  contract as {@link cliTimeoutMsFromEnv}: unset or invalid keeps the
 *  driver's own default. */
export function cliIdleTimeoutMsFromEnv(
  env: Record<string, string | undefined>,
): number | undefined {
  const raw = Number(env['AUTOPILOT_CLI_IDLE_TIMEOUT_MS']);
  return Number.isInteger(raw) && raw > 0 ? raw : undefined;
}

/** Default cross-lane gate slot count — see `gate-semaphore.ts`'s doc comment
 *  for why 2 (not, say, 1): mirrors mercy 1's own `FLEET_GATE_WORKERS_DEFAULT`
 *  (spawn-flight.ts), the value calibrated against the incident that starved
 *  the dashboard. */
const FLEET_GATE_SLOTS_DEFAULT = 2;

/**
 * OPERATOR-MACHINE MERCY 2 (board web-mtsvchak-kecyjk): how many FLEET lanes
 * may run a heavy gate step (typecheck/vitest/build) at once, operator-tunable
 * via `AUTOPILOT_FLEET_GATE_SLOTS`. Same fail-closed parsing as
 * `cliTimeoutMsFromEnv`/mercy 1's `fleetGateWorkers` — anything but a positive
 * integer falls back to the calibrated default rather than uncapping, so a
 * typo can't silently resurrect the starvation class this exists to prevent.
 */
export function fleetGateSlotsFromEnv(env: Record<string, string | undefined>): number {
  const raw = Number(env['AUTOPILOT_FLEET_GATE_SLOTS']);
  return Number.isInteger(raw) && raw > 0 ? raw : FLEET_GATE_SLOTS_DEFAULT;
}
