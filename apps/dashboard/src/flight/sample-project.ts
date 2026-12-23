// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE ONBOARDING'S FIRST MICRO-TASK (epic 0032): one click that gives a new
 * operator a real project to fly, instead of asking them to find a folder
 * before they know what a flight is.
 *
 * It copies a bundled sample OUT of this repository into the operator's own
 * space and makes it a repository of its own. Copying is not a detail: the
 * samples live inside AUTOPILOT's git tree, and locking onto a path inside
 * another repository would back up and fly the wrong thing — the calculator
 * story had to copy by hand for exactly this reason
 * (`docs/CASE-STUDIES/calculator-five-firings.md`).
 *
 * Pure planning here (what to copy, where to, what to refuse); the caller
 * performs the copy, the `git init` and the store registration, so this stays
 * testable without a filesystem or a git binary.
 */

import { join } from 'node:path';

/** The code samples a new operator may add in one click, in offer order. The
 *  workshops beside them are read from their cards (sample-workshops.ts). */
export const ONBOARDING_SAMPLES = ['calculator', 'calculator-materials'] as const;

/** Where copies land: one folder per sample under the operator's home. */
export const SAMPLE_PARENT_DIR = 'AUTOPILOT-samples';

export function isOnboardingSample(
  value: unknown,
  workshops: readonly string[] = [],
): value is string {
  return typeof value === 'string' && [...ONBOARDING_SAMPLES, ...workshops].includes(value);
}

/** A refusal carries the reason the operator will read, never a stack. */
export interface SamplePlanRefused {
  readonly ok: false;
  readonly reason: 'unknown-sample' | 'source-missing' | 'already-there';
  readonly details: string;
  /** Set for `already-there`: the copy that already exists, ready to fly. */
  readonly target?: string;
}

export interface SamplePlanReady {
  readonly ok: true;
  readonly sample: string;
  /** Absolute path of the bundled sample inside this repository. */
  readonly source: string;
  /** Absolute path the copy will live at, outside this repository. */
  readonly target: string;
  /** The first commit's subject — the operator sees it in their own log. */
  readonly commitSubject: string;
}

export type SamplePlan = SamplePlanReady | SamplePlanRefused;

/**
 * Plans the copy. `exists` answers for any absolute path, so a caller can
 * pass the real filesystem and a test can pass a set. `workshops` are the
 * folder names `bundledWorkshops` found.
 */
export function planSampleProject(
  sample: string,
  engineRepo: string,
  home: string,
  exists: (path: string) => boolean,
  workshops: readonly string[] = [],
): SamplePlan {
  if (!isOnboardingSample(sample, workshops)) {
    return {
      ok: false,
      reason: 'unknown-sample',
      details: `"${sample}" is not one of the bundled samples (${[...ONBOARDING_SAMPLES, ...workshops].join(', ')})`,
    };
  }
  const source = join(engineRepo, 'samples', sample);
  if (!exists(source)) {
    return {
      ok: false,
      reason: 'source-missing',
      details: `the bundled sample is not in this checkout (${source})`,
    };
  }
  const target = join(home, SAMPLE_PARENT_DIR, sample);
  if (exists(target)) {
    return {
      ok: false,
      reason: 'already-there',
      details: `a copy is already at ${target} — it is ready to fly`,
      target,
    };
  }
  return {
    ok: true,
    sample,
    source,
    target,
    commitSubject: `chore: the ${sample} sample, copied from AUTOPILOT to fly`,
  };
}

/** Signs the onboarding's own commit, and a sample's commits when Git has no name yet. */
export const SAMPLE_IDENTITY = {
  name: 'AUTOPILOT onboarding',
  email: 'onboarding@localhost',
} as const;

/**
 * The Git settings that let a new operator fly the sample at once. A fresh Git
 * has no name and no address, and takeoff refuses a repository without them, so
 * the first Fire of a newcomer stopped there. Only what is missing is set, and
 * only inside the copy: their own identity and their other repositories stay
 * as they are.
 */
export function sampleIdentityCommands(current: {
  readonly name: string | null;
  readonly email: string | null;
}): readonly (readonly string[])[] {
  const isMissing = (value: string | null): boolean => value === null || value.trim() === '';
  return [
    ...(isMissing(current.name) ? [['config', '--local', 'user.name', SAMPLE_IDENTITY.name]] : []),
    ...(isMissing(current.email)
      ? [['config', '--local', 'user.email', SAMPLE_IDENTITY.email]]
      : []),
  ];
}
