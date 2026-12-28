// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The outer autopilot loop (ENGINE-RESEARCH G1/G7/G8; `docs/M1-ENGINE-PLAN.md`).
 * Faithful to the proven v2.4 loop: compute the firing number, mark every
 * `retroEvery`th firing a RETRO, run one atomic firing, persist the resilience
 * state (survives restarts), track a cost/churn streak, and pace — hibernating on
 * global exhaustion, else pacing on the adaptive cadence. Every wait is
 * STOP-aware (the sleeper honors the STOP sentinel), so the loop exits within ~1
 * minute of a stop request even mid-hibernate.
 *
 * The firing runner is injectable so the loop's control flow (cadence, stop,
 * churn, hibernate) is testable without exercising the full firing.
 */

import { hibernateMinutes, type ResilienceState } from './resilience.js';
import { runFiring, type FiringDeps, type FiringInput, type FiringOutcome } from './firing.js';
import { describeCommitReview } from './commit-review.js';
import type { EngineConfig } from './config.js';
import { describeReset, minutesUntilReset } from './rate-limit.js';

export interface LoopDeps {
  /** Ports passed through to each firing. */
  readonly firing: FiringDeps;
  /** True when a graceful stop has been requested (STOP sentinel present). */
  readonly stopRequested: () => Promise<boolean>;
  /** Restore the persisted resilience state (streaks + cooldown) across restarts. */
  readonly loadState: () => Promise<ResilienceState>;
  /** Persist the resilience state after each firing. */
  readonly saveState: (state: ResilienceState) => Promise<void>;
  /**
   * Atomically reserve and return the next firing number (board
   * web-mtbay6wd-hz0p0m — the real adapter's `reserveNextFiring` uses a
   * single INSERT..ON CONFLICT..RETURNING statement so two fleet lanes
   * calling this back-to-back, with no firing recorded in between, still get
   * distinct sequential numbers instead of both reading the same
   * `COUNT(*)`).
   */
  readonly nextFiring: () => Promise<number>;
  /**
   * Build the prompt for a firing (RETRO firings get the retro appendix).
   * MODEL ROUTING v1 (web-msvz7n8o-nynbbs): may also resolve a per-firing
   * `primaryModel` — the caller classifies the task THIS firing is about to
   * work (mechanical/default/architecture-escalated) from signals only it
   * has (the board, task economics), and the loop applies it below instead
   * of the flight-wide `config.primaryModel` for just this one firing.
   * Omitted (or equal to `config.primaryModel`) is a no-op — every existing
   * caller is unaffected. `effort` works the same way for the CLI's
   * `--effort`, so one routing arm can fly a model below the flight's level.
   *
   * `null` means there is nothing this flight may work on: the loop ends as on
   * STOP, before any model is called.
   */
  readonly buildPrompt: (
    firing: number,
    retro: boolean,
  ) => Promise<{
    text: string;
    version: string;
    primaryModel?: string;
    maxBudgetUsd?: number;
    effort?: string;
    /** What the person has left for this firing (`EngineConfig.firingCeilingUsd`). */
    firingCeilingUsd?: number;
  } | null>;
  /** STOP-aware sleep (chunked so a long hibernate still honors STOP quickly). */
  readonly sleep: (minutes: number) => Promise<void>;
  /**
   * The wait after a firing the account quota killed; `sleep` when omitted.
   * Separate because a caller may skip the pacing sleeps between firings yet
   * must really wait out a dry quota (see {@link MAX_QUOTA_WAITS}).
   */
  readonly hibernate?: (minutes: number) => Promise<void>;
  /** The next adaptive-cadence sleep in minutes (observed spend vs soft caps). */
  readonly nextPaceMin: () => Promise<number>;
  /** Structured log sink. */
  readonly log: (message: string) => void;
  /**
   * Optional hook fired with each firing's outcome right after its state is
   * persisted — BETWEEN firings, not just at the end of the flight. Lets the
   * caller react in real time (e.g. mark a gate-verified shipped board task
   * done) instead of a shipped task sitting stuck on the board until every
   * remaining firing in a long flight finishes.
   */
  readonly onFiringComplete?: (outcome: FiringOutcome) => Promise<void> | void;
  /** Test seam: override the firing runner (defaults to the real one). */
  readonly runFiring?: (
    deps: FiringDeps,
    config: EngineConfig,
    input: FiringInput,
  ) => Promise<FiringOutcome>;
  /**
   * Cost semantics v3 (docs/epics/0013-cost-semantics-v3.md) — scans
   * `config.usagePoolDirs` for this machine's trailing-30-day list-price
   * usage total. Called ONCE per flight (below), not per firing — a
   * filesystem scan is comparatively expensive and the pool total barely
   * moves within one flight — then threaded to every firing's
   * `FiringInput.machineWide30dListPriceUsd`. Omitted (the default) is a
   * no-op: every firing gets `null`, same as before this field existed.
   */
  readonly scanUsagePool?: () => Promise<number | null>;
}

export interface LoopOptions {
  /** Bound the loop (tests + safety). Omit to run until STOP. */
  readonly maxIterations?: number;
  /**
   * LANE DEMOTION (epic 0036's "quality gate that demotes a lane that fails
   * twice"): end the flight, `stoppedBy: 'demoted'`, once the gate has
   * reverted this many firings in a row, so a lane flown on an engine that
   * keeps producing broken work stops taking new work instead of spending
   * every firing it was given. Only a `'reverted'` gate counts: a gate crash
   * (`'unverifiable'`) is no proof the work was bad, and a firing with no
   * commit gave the gate nothing to judge, so either starts the count over.
   * A positive integer; omitted, a lane is never demoted.
   */
  readonly demoteAfterGateFailures?: number;
}

export interface LoopSummary {
  readonly firings: number;
  readonly stoppedBy: 'stop' | 'max-iterations' | 'demoted' | 'quota';
}

const CONSEC_BAD_ALERT = 2;

/**
 * A firing the account-wide quota killed does no work, so it does not use up
 * one of the flight's firings: the flight hibernates and tries again (rounds
 * 37 and 43, 2026-09-29/30: every lane's firings died in a second each and
 * two whole rounds ended having done nothing). This many such deaths in a
 * row are waited out. When the CLI said when the limit resets, the wait lasts
 * until then, and a reset further off than `hibernateMaxMin` ends the flight at
 * once. Without that, the hibernations escalate 60, 120, 240 minutes, about
 * seven hours, which covers a five-hour quota window. After that they count
 * again, so a quota that stays dry ends the flight rather than holding the
 * fleet for days.
 */
export const MAX_QUOTA_WAITS = 3;

/** How often a long wait looks up to see whether STOP was asked for. */
export const STOP_CHECK_MS = 30_000;

/**
 * Waits `ms`, in steps of {@link STOP_CHECK_MS}, and returns early once
 * `shouldStop` says so — an hours-long hibernation must not outlive a STOP.
 */
export async function sleepUnlessStopped(
  ms: number,
  shouldStop: () => boolean | Promise<boolean>,
  wait: (ms: number) => Promise<void> = (t) => new Promise((resolve) => setTimeout(resolve, t)),
): Promise<void> {
  let left = ms;
  while (left > 0 && !(await shouldStop())) {
    const step = Math.min(STOP_CHECK_MS, left);
    await wait(step);
    left -= step;
  }
}

/** How long to wait out a dry quota, and why; `null` minutes means the real
 *  reset is known and too far off for a flight to wait for. */
function quotaWait(
  deps: LoopDeps,
  outcome: FiringOutcome,
  config: EngineConfig,
): { readonly minutes: number | null; readonly why: string } {
  const guess = hibernateMinutes(outcome.state, config.resilience);
  const guessed = { minutes: guess, why: `hibernating ${guess} min` };
  const reading = outcome.rateLimit;
  if (reading === undefined) return guessed;
  const known = minutesUntilReset(reading, deps.firing.clock.nowEpochSec());
  if (known === null) return guessed;
  return known > config.resilience.hibernateMaxMin
    ? { minutes: null, why: describeReset(reading) }
    : { minutes: known, why: `${describeReset(reading)}, waiting ${known} min` };
}

/** Run the autopilot loop until STOP (or `maxIterations`). */
export async function runLoop(
  deps: LoopDeps,
  config: EngineConfig,
  options: LoopOptions = {},
): Promise<LoopSummary> {
  const fire = deps.runFiring ?? runFiring;
  const max = options.maxIterations ?? Number.POSITIVE_INFINITY;
  const demoteAfter = options.demoteAfterGateFailures;
  if (demoteAfter !== undefined && !(Number.isInteger(demoteAfter) && demoteAfter >= 1)) {
    throw new RangeError(
      `demoteAfterGateFailures must be a positive integer, got ${String(demoteAfter)}`,
    );
  }
  // Omitted, no run of reverts ever reaches it, so the lane is never demoted.
  const demoteAt = demoteAfter ?? Number.POSITIVE_INFINITY;

  let state = await deps.loadState();
  let consecBad = 0;
  let consecReverted = 0;
  let iterations = 0;
  let quotaWaits = 0;
  // Flight-scoped, in-memory only (docs/epics/0009-warm-sessions.md): this
  // loop's own process IS one flight, so the prior firing's session id needs
  // no filesystem persistence to reach the next iteration here — and never
  // leaks to a different flight/worktree, since a new flight is a new process
  // with a fresh `undefined`.
  let resumeSessionId: string | undefined;
  let resumeModel: string | undefined;
  // Cost semantics v3: one scan for the whole flight (see LoopDeps.scanUsagePool).
  const machineWide30dListPriceUsd = deps.scanUsagePool ? await deps.scanUsagePool() : null;

  while (iterations < max) {
    if (await deps.stopRequested()) return { firings: iterations, stoppedBy: 'stop' };

    const firing = await deps.nextFiring();
    const retro = firing % config.retroEvery === 0;
    const prompt = await deps.buildPrompt(firing, retro);
    if (prompt === null) return { firings: iterations, stoppedBy: 'stop' };

    // MODEL ROUTING v1: swap in this firing's routed model, keeping
    // `primaryModel` and `resilience.primaryModel` in lockstep — `firing.ts`
    // compares `modelTry === config.primaryModel` to decide whether the
    // PRIMARY was the one just attempted, so the two fields drifting apart
    // would silently break quota-fallback detection for the whole firing.
    // Routed-budget lockstep (the run-3 death loop): an escalated model with
    // an unscaled budget dies mid-firing — when buildPrompt routes a model it
    // may also scale this one firing's budget; both overrides compose.
    // Both `!== undefined` halves below are provably redundant, measured
    // 2026-09-17 across every combination: they only differ from `true` when
    // the prompt field IS undefined, and in that case the then-branch yields
    // that same undefined, so the result is identical either way. They stay
    // because they say out loud what the guard is FOR — "the prompt named one,
    // and it differs from the flight's" — which the `!==` half alone does not.
    const routedModel =
      // Stryker disable next-line ConditionalExpression
      prompt.primaryModel !== undefined && prompt.primaryModel !== config.primaryModel
        ? prompt.primaryModel
        : undefined;
    const routedBudget =
      // Stryker disable next-line ConditionalExpression
      prompt.maxBudgetUsd !== undefined && prompt.maxBudgetUsd !== config.maxBudgetUsd
        ? prompt.maxBudgetUsd
        : undefined;
    // EFFORT PER TIER (web-muutby8r-h4p0dw): a routing arm may also fly this
    // one firing at another `--effort`; it composes with the other two.
    const routedEffort =
      // Stryker disable next-line ConditionalExpression
      prompt.effort !== undefined && prompt.effort !== config.effort ? prompt.effort : undefined;
    const ceiling = prompt.firingCeilingUsd;
    const firingConfig: EngineConfig =
      routedModel !== undefined ||
      routedBudget !== undefined ||
      routedEffort !== undefined ||
      ceiling !== undefined
        ? {
            ...config,
            ...(routedModel !== undefined
              ? {
                  primaryModel: routedModel,
                  resilience: { ...config.resilience, primaryModel: routedModel },
                }
              : {}),
            ...(routedBudget !== undefined
              ? { maxBudgetUsd: routedBudget, sessionBudgetUsd: config.maxBudgetUsd }
              : {}),
            ...(routedEffort !== undefined ? { effort: routedEffort } : {}),
            ...(ceiling !== undefined ? { firingCeilingUsd: ceiling } : {}),
          }
        : config;

    const outcome = await fire(deps.firing, firingConfig, {
      firing,
      promptText: prompt.text,
      promptVersion: prompt.version,
      retro,
      state,
      machineWide30dListPriceUsd,
      // exactOptionalPropertyTypes: omit the key entirely rather than set it
      // to `undefined` — FiringInput's `resumeSessionId?: string | null`
      // accepts a missing key or an explicit null/string, not `undefined`.
      ...(resumeSessionId !== undefined ? { resumeSessionId } : {}),
      ...(resumeSessionId !== undefined && resumeModel !== undefined ? { resumeModel } : {}),
    });
    state = outcome.state;
    // Resume scope narrowed (founder policy 2026-08-20, docs/epics/
    // 0009-warm-sessions.md verdict): the confound-controlled measurement over
    // 197 resumed firings showed BLANKET resume costs more than it saves
    // (-$1.28/firing, -$0.79/turn, ~312 fresh-input tokens saved) — the giant
    // resumed context makes every turn dearer than the ORIENT it skips. A
    // session is carried forward ONLY out of a CHECKPOINTED firing, where the
    // next firing must continue a half-done unit and that context is the
    // whole point of resuming.
    resumeSessionId =
      outcome.gateResult === 'checkpointed' ? (outcome.sessionId ?? undefined) : undefined;
    resumeModel = outcome.sessionModel;
    await deps.saveState(state);
    if (deps.onFiringComplete) await deps.onFiringComplete(outcome);

    consecBad = outcome.bad ? consecBad + 1 : 0;
    if (consecBad >= CONSEC_BAD_ALERT) {
      deps.log(`ALERT: ${consecBad} consecutive failed/truncated firings`);
    }
    // Surface containment/read-hygiene guard denials so a firing bouncing off
    // the boundary is visible in the flight log, not silent (board
    // web-msnqqjmd-9bx0wd) — only when >0, to keep a clean firing quiet.
    if (outcome.guardDenials > 0) {
      deps.log(`guard denied ${outcome.guardDenials} tool call(s) this firing`);
    }
    // A record the store refused is the one trace of this firing that would
    // otherwise vanish — runFiring reports it rather than throwing.
    const { repair } = outcome.record;
    if (repair !== undefined) {
      deps.log(
        `${repair.failed} failed; the session got one repair turn, ${repair.worked ? 'and the checks passed' : 'and it did not help'}`,
      );
    }
    if (outcome.recordError !== undefined) {
      deps.log(
        `firing ${outcome.record.firing} record NOT saved — the flight goes on without it: ${outcome.recordError}`,
      );
    }
    // Commit-time review (docs/BACKLOG-999.md C5): non-blocking, so the log
    // line is where a finding gets seen at all during the flight.
    if (outcome.record.review) {
      deps.log(`firing ${outcome.record.firing} ${describeCommitReview(outcome.record.review)}`);
    }
    // A firing that ended without a result envelope died before it could
    // say anything — the eight-lane round lost six of eight this way with
    // no line in any log. The reason is whatever the CLI wrote to stderr.
    if (outcome.record.isError === null) {
      deps.log(
        `firing ${outcome.record.firing} ended without a result envelope (exit ${outcome.record.exitCode}) — ${outcome.record.deathTail ?? 'nothing on stderr'}`,
      );
    }
    const waitedOut = outcome.globalExhaust && quotaWaits < MAX_QUOTA_WAITS;
    quotaWaits = outcome.globalExhaust ? quotaWaits + 1 : 0;
    if (!waitedOut) iterations++;

    // After onFiringComplete above, so the demoting firing's claim is
    // released like any other's before the lane stops. A quota-killed firing
    // waited out above still counts here when the gate reverted its commit:
    // it is not one of the flight's firings, but its work was bad all the same.
    consecReverted = outcome.gateResult === 'reverted' ? consecReverted + 1 : 0;
    if (consecReverted >= demoteAt) {
      deps.log(
        `DEMOTED: the gate reverted ${consecReverted} firing${consecReverted === 1 ? '' : 's'} in a row — this lane takes no more work`,
      );
      return { firings: iterations, stoppedBy: 'demoted' };
    }

    if (await deps.stopRequested()) return { firings: iterations, stoppedBy: 'stop' };

    if (outcome.globalExhaust) {
      const wait = quotaWait(deps, outcome, config);
      if (wait.minutes === null) {
        deps.log(
          `GLOBAL quota exhaustion — ${wait.why}, too far off to wait for: the flight ends here. Fire again after that.`,
        );
        return { firings: iterations, stoppedBy: 'quota' };
      }
      deps.log(
        `GLOBAL quota exhaustion — ${wait.why}` +
          (waitedOut
            ? ` (this firing does not count; wait ${quotaWaits} of ${MAX_QUOTA_WAITS})`
            : ''),
      );
      await (deps.hibernate ?? deps.sleep)(wait.minutes);
    } else {
      await deps.sleep(await deps.nextPaceMin());
    }
  }

  return { firings: iterations, stoppedBy: 'max-iterations' };
}
