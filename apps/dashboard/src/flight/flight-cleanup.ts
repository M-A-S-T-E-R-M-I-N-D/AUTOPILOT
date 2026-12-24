// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What the dashboard does for a flight that ends without its own finally-block:
 * one stopped from the page (nothing in `fly.ts` handles the signal, and on
 * Windows there is none to handle), or one that crashed. Its `claude` child runs
 * in a group of its own, so it worked on and spent with nobody listening, and
 * the project read "flying" until the next dashboard boot.
 */

import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { CliDescendantRegistry, reapCliDescendants } from '@autopilot/engine';
import { openStore, type Store } from '@autopilot/store';
import { resolveDbPath } from '../read/config.js';
import { isAnyFlightLockLive } from './lock.js';

export interface FlightCleanup {
  /** Ends the Claude session of a flight that is still alive. */
  readonly endClaude: (flightPid: number) => void;
  /** Takes the project of a flight that is over off "flying". */
  readonly settleProject: (folder: string, flightPid: number) => void;
}

/** `dbPath` is asked at each use, as `fly.ts` asks it: same environment, same
 *  working directory, so both name the same store and the same pid registry. */
export function createFlightCleanup(
  dbPath: () => string = () => resolveDbPath(),
  reap: (pid: number) => void = (pid) => reapCliDescendants(pid),
): FlightCleanup {
  return {
    endClaude: (flightPid) => {
      const registry = new CliDescendantRegistry(join(dirname(dbPath()), 'cli-pid-registry'));
      registry.reapOwned(flightPid, reap);
    },
    settleProject: (folder, flightPid) => settleProject(dbPath(), resolve(folder), flightPid),
  };
}

/** Only a row still on "flying" is touched, so a flight that ended by itself keeps
 *  the status it wrote, and so does one with a sibling lane in the air. */
function settleProject(dbPath: string, rootPath: string, flightPid: number): void {
  if (!existsSync(dbPath) || isAnyFlightLockLive(dirname(dbPath), rootPath, flightPid)) return;
  let store: Store | undefined;
  try {
    store = openStore(dbPath);
    store.db
      .prepare(
        `UPDATE projects SET status = 'registered', pause_requested = 0, updated_at = ?
         WHERE root_path = ? AND status = 'flying'`,
      )
      .run(Date.now(), rootPath);
  } catch {
    // The dashboard must outlive a store it cannot write; the next boot
    // reconciles the row (control/boot-reconcile.ts).
  } finally {
    store?.close();
  }
}
