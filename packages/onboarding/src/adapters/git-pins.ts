// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The engine's git pins (packages/engine/src/git-pins.ts, THREAT-MODEL T17),
 * repeated here because onboarding does not depend on the engine. The backup
 * runs git in the target before every flight, in the .git folder the last
 * flight's lanes shared: a hook or an fsmonitor one of them planted there
 * must not run as the operator. apps/dashboard/test/flight/git-exec-census.test.ts
 * holds this list equal to the engine's.
 */

import { join } from 'node:path';

export const BACKUP_GIT_PINS: readonly string[] = [
  '-c',
  `core.hooksPath=${join(process.execPath, 'autopilot-git-hooks-off')}`,
  '-c',
  'core.fsmonitor=false',
];
