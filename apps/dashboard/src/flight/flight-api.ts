// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Wires a `FlightRunnerRegistry` up to the shape `server.ts`'s `FlightApi`
 * expects. Pulled out of `server/main.ts` (OPS BUG web-mt1w1ik9-zfgaeb: a
 * per-instance `stop`/`pause` on a same-folder fleet member was reporting
 * "no flight is running" because the glue there accepted only `folder` and
 * silently dropped `instanceId` before it ever reached the registry) so this
 * thin routing layer is unit-testable against a fake registry instead of
 * only reachable through a live HTTP server.
 */

import { dirname, join, relative } from 'node:path';
import { resolveDbPath } from '../read/config.js';
import { deriveFlyProjectId, flightLogFileName } from './lock.js';
import type { FlightRunnerRegistry } from './registry.js';
import {
  IDLE_STATUS,
  type FlightExit,
  type FlightStatus,
  type PauseFlightResult,
  type StartFlightInput,
  type StartFlightResult,
  type StopFlightResult,
} from './runner.js';

export interface FlightApi {
  status(): FlightStatus;
  start(input: StartFlightInput): StartFlightResult;
  stop(folder?: string, instanceId?: string): StopFlightResult;
  pause(folder?: string, instanceId?: string): PauseFlightResult;
  defaultFolder(): string;
  /** True when that folder is AUTOPILOT's own checkout, not a project of the operator's. */
  defaultFolderIsTool(): boolean;
  statusAll(): readonly FlightStatus[];
}

/** Where a flight's output is: the file `server/main.ts` gives its spawn. */
function flightLogOf(exit: FlightExit): string {
  const file = flightLogFileName(deriveFlyProjectId(exit.folder), exit.instanceId ?? undefined);
  return join(dirname(resolveDbPath()), file);
}

/** Wraps `registry` for `server.ts`. `folder ?? runningFolder()` preserves
 *  the legacy single-flight fly bar's behavior (it sends no folder at all):
 *  fall back to whichever folder is actually running. `instanceId` now rides
 *  along unconditionally instead of being dropped on the floor. `toolRoot` is
 *  the checkout this dashboard was built in. */
export function createFlightApi(registry: FlightRunnerRegistry, toolRoot?: string): FlightApi {
  const runningFolder = (): string => registry.statusAll().find((s) => s.running)?.folder ?? '';

  return {
    // The last exit rides here, not on a row: an ended flight has no row.
    status: () => {
      const lastExit = registry.lastExit();
      return {
        ...(registry.statusAll()[0] ?? IDLE_STATUS),
        ...(lastExit === undefined
          ? {}
          : { lastExit: { ...lastExit, log: flightLogOf(lastExit) } }),
      };
    },
    start: (input) => registry.start(input),
    stop: (folder, instanceId) => registry.stop(folder ?? runningFolder(), instanceId),
    pause: (folder, instanceId) => registry.pause(folder ?? runningFolder(), instanceId),
    defaultFolder: () => process.cwd(),
    defaultFolderIsTool: () => toolRoot !== undefined && relative(toolRoot, process.cwd()) === '',
    statusAll: () => registry.statusAll(),
  };
}
