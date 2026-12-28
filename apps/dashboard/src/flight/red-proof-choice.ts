// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Whether a flight must show a test that fails without its repair. */

import type { GateSpec } from '@autopilot/onboarding';
import { readProjectRemoteNames } from './project-repo.js';

/** The name that git's own guides give to the repository a fork came from. */
const TARGET_REMOTE = 'upstream';

/**
 * `AUTOPILOT_TEST_FIRST=on` or `off` decides. Without it, a contribution asks
 * for it, and so does a checkout with a remote `upstream`: its work goes to
 * people who do not know the person, so a test has to speak for it.
 */
export function wantsRedProof(
  env: Readonly<Record<string, string | undefined>>,
  isContribution: boolean,
  root: string,
  remotesOf: (root: string) => readonly string[] = readProjectRemoteNames,
): boolean {
  const asked = env['AUTOPILOT_TEST_FIRST']?.trim().toLowerCase();
  if (asked === 'on' || asked === 'off') return asked === 'on';
  return isContribution || remotesOf(root).includes(TARGET_REMOTE);
}

/** The project's tests without its other checks: a type error on the old code
 *  would say nothing about them. */
export const testsOnly = ({ ecosystem, test }: GateSpec): GateSpec => ({
  ecosystem,
  ...(test ? { test } : {}),
});
