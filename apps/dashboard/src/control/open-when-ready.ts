// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { WaitForHealthOptions } from '../ready.js';
import { portTakenLines, type InspectPort } from './port-check.js';
import type { StatusResult } from './types.js';

export interface OpenWhenReadyDeps {
  readonly waitForHealth: (url: string, options?: WaitForHealthOptions) => Promise<boolean>;
  readonly openBrowser: (url: string) => void;
  readonly out: (line: string) => void;
  /** AUTOPILOT_NO_OPEN=1: the operator opens the page. */
  readonly noOpen: boolean;
  readonly isAlive: (pid: number) => boolean;
  /** The last thing this server wrote to its log that helps a person. */
  readonly lastLogLine: () => string | null;
  readonly inspectPort: InspectPort;
  readonly platform: NodeJS.Platform;
}

/** After this the operator is told that the wait goes on. */
const QUIET_WAIT_MS = 5_000;
/** A slow or busy PC may need this long; a server that is up answers at once. */
const LONG_WAIT_MS = 90_000;
const LOG_FILE = '.autopilot-run/dashboard.log';

/** Thrown out of the health wait: a dead server will never answer. */
class ServerGone extends Error {}

type Outcome = 'ready' | 'silent' | 'gone';

/** Waits for the answer of THIS server: one that dies ends the wait at once,
 *  and an answer that comes after its death came from somebody else. */
async function waitForServer(
  url: string,
  isServerAlive: () => boolean,
  deps: OpenWhenReadyDeps,
): Promise<Outcome> {
  const sleep = async (ms: number): Promise<void> => {
    if (!isServerAlive()) throw new ServerGone();
    await new Promise((resolve) => setTimeout(resolve, ms));
  };
  try {
    let isReady = await deps.waitForHealth(url, { timeoutMs: QUIET_WAIT_MS, sleep });
    if (!isReady) {
      deps.out('dashboard still starting; the page opens when it answers …');
      isReady = await deps.waitForHealth(url, { timeoutMs: LONG_WAIT_MS, sleep });
    }
    if (!isServerAlive()) return 'gone';
    return isReady ? 'ready' : 'silent';
  } catch (error) {
    if (error instanceof ServerGone) return 'gone';
    throw error;
  }
}

function sayLastLogLine(deps: OpenWhenReadyDeps): void {
  const line = deps.lastLogLine();
  if (line !== null) deps.out(`  the last thing it said: ${line}`);
}

async function sayWhyItStopped(port: number | null, deps: OpenWhenReadyDeps): Promise<void> {
  const holder = port === null ? null : await deps.inspectPort(port);
  if (port !== null && holder !== null && holder.kind !== 'free') {
    for (const line of portTakenLines(port, holder)) deps.out(line);
    return;
  }
  deps.out('the dashboard stopped while it was starting.');
  sayLastLogLine(deps);
  deps.out(`  the whole log is in ${LOG_FILE}`);
}

/**
 * After a detached start, wait until the server actually answers, then open the
 * browser at its URL. A page that does not answer is never opened: the first
 * thing a new operator saw was the browser's "connection refused". Returns
 * whether the dashboard is up.
 */
export async function openWhenReady(r: StatusResult, deps: OpenWhenReadyDeps): Promise<boolean> {
  const { url, pid } = r;
  if (!url) return false;
  const isServerAlive = (): boolean => pid === null || deps.isAlive(pid);
  const outcome = await waitForServer(`${url}/api/health`, isServerAlive, deps);
  if (outcome === 'gone') {
    await sayWhyItStopped(r.port, deps);
    return false;
  }
  if (outcome === 'silent') {
    deps.out(`dashboard does not answer yet at ${url}`);
    sayLastLogLine(deps);
    deps.out(`  the whole log is in ${LOG_FILE}; to try again: "pnpm dashboard:restart".`);
    return false;
  }
  if (!deps.noOpen) deps.openBrowser(url);
  const stopFile = deps.platform === 'win32' ? 'STOP-DASHBOARD.cmd' : './STOP-DASHBOARD.sh';
  deps.out(`dashboard ${r.state} → ${url}`);
  deps.out(
    `  window can be closed; it keeps running. Stop it with ${stopFile} or "pnpm dashboard:stop".`,
  );
  return true;
}
