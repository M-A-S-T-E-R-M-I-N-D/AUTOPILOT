// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What the Fly bar says while a flight works and after it ended. A newcomer's
 * first flight showed a clock and `$0.00` for six minutes and then nothing: no
 * word that it was over, what it made, or where the files are.
 *
 * These functions travel to the browser by their own source (`features/fly.ts`,
 * `features/fly-notes.ts`), so they close over nothing.
 */

import type { StringKey } from '@autopilot/tokens';

interface ResultFiring {
  readonly at: number;
  readonly shipped: boolean;
  readonly gateResult?: string | null;
  readonly sha?: string | null;
  readonly commitSubject?: string | null;
}

export interface ResultProject {
  readonly name: string;
  readonly rootPath?: string | null;
  readonly status?: string;
  readonly flightLog?: readonly ResultFiring[];
  /** Holds 'sync-back-refusal' while a change waits outside the person's folder. */
  readonly anomalies?: readonly { readonly kind: string }[];
  readonly activity?: readonly { readonly phase?: string; readonly at: number }[];
}

/** What the running flight does now, in words for someone who never saw one. */
export function flightNowKey(projects: readonly ResultProject[], startedAt: number): StringKey {
  const flying = projects.find((p) => p.status === 'flying');
  const steps = ((flying && flying.activity) || []).filter((a) => a.at >= startedAt);
  if (steps.length === 0) return 'flyNowPreparing';
  const latest = steps.reduce((a, b) => (b.at > a.at ? b : a));
  if (latest.phase === 'orient') return 'flyNowReading';
  if (latest.phase === 'gate') return 'flyNowChecking';
  // The agent's own commit: the project's checks still come after it.
  if (latest.phase === 'commit') return 'flyNowSaving';
  return 'flyNowWorking';
}

export interface FlightResult {
  readonly at: number;
  readonly name: string;
  readonly folder: string;
  /** The commit's subject without its type prefix; the project's name when it has none. */
  readonly made: string;
  readonly key: StringKey;
}

/** The newest firing of the fleet, when it ended no longer than `maxAgeMs` ago
 *  and not before `since`: the start of the flight that ended last, whose own
 *  silence an older success must not fill. */
export function lastFlightResult(
  projects: readonly ResultProject[],
  now: number,
  maxAgeMs: number,
  since = 0,
): FlightResult | null {
  // What became of the change: a commit nothing tested is still in the folder, and
  // one that could not be judged is kept outside it. Neither is "nothing".
  const keyOf = (project: ResultProject, firing: ResultFiring): StringKey => {
    const gate = firing.gateResult;
    const isUnchecked = gate === 'unchecked';
    if (!firing.shipped && !isUnchecked) {
      const isWaiting = gate === 'checkpointed' || gate === 'unverifiable';
      return isWaiting && firing.sha ? 'flyResultWaiting' : 'flyResultNothing';
    }
    if ((project.anomalies || []).some((a) => a.kind === 'sync-back-refusal')) {
      return 'flyResultWaiting';
    }
    return isUnchecked ? 'flyResultUnchecked' : 'flyResultMade';
  };
  let newest: FlightResult | null = null;
  for (const project of projects) {
    for (const firing of project.flightLog || []) {
      if (firing.at < since || now - firing.at > maxAgeMs || (newest && newest.at >= firing.at))
        continue;
      newest = {
        at: firing.at,
        name: project.name,
        folder: project.rootPath || project.name,
        // "feat(ui): build it" reads as "build it" to someone who is not a developer.
        made: (firing.commitSubject || project.name).replace(/^[a-z]+(\([^)]*\))?!?: /, ''),
        key: keyOf(project, firing),
      };
    }
  }
  return newest;
}

/** The part of a flight's exit (`flight/runner.ts`) that tells how it went. */
interface ResultExit {
  readonly folder: string;
  readonly code: number | null;
  readonly startedAt: number | null;
  readonly stopped: boolean;
}

/** Whether the last flight ended on an error, unasked, with no firing of its own. */
export function hasStoppedBeforeWork(
  projects: readonly ResultProject[],
  exit: ResultExit | undefined,
): boolean {
  if (!exit || exit.stopped || exit.code === 0 || exit.startedAt === null) return false;
  const startedAt = exit.startedAt;
  // Windows spells one folder in several ways.
  const spelled = (path: string): string => path.replace(/[\\/]+/g, '/').toLowerCase();
  return !projects.some(
    (project) =>
      spelled(project.rootPath || '') === spelled(exit.folder) &&
      (project.flightLog || []).some((firing) => firing.at >= startedAt),
  );
}
