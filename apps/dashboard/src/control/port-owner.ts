// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Finds whichever pid is LISTENING on `port` right now, independent of any
 * state file `DashboardControl` tracks — the RUNBOOK "stale server" gap
 * (docs/RUNBOOK.md #2, BUG web-mto5bxd1-x00maq): a process that took the
 * port some other way (a plain `pnpm dashboard`, a crashed IDE task, a
 * killed terminal whose SIGTERM never reached its child) is otherwise
 * invisible to `status`/`restart`. `restart()`'s port-squatter fallback uses
 * this to find it (and ends it only when it is an AUTOPILOT dashboard) instead
 * of blindly binding a second listener next to it — the exact "two main.js
 * processes, stale one holding the port" field failure this recurred as.
 */

import { execFileSync } from 'node:child_process';

/** Injectable probe runner — mirrors gh-doctor.ts's `GhRun` seam. A thrown
 *  error (missing OS tool, no listener found) fails open to "no owner
 *  found" below, never to "found a pid to kill". */
export type PortProbeRun = (bin: string, args: readonly string[]) => string;

function defaultRun(bin: string, args: readonly string[]): string {
  return execFileSync(bin, args as string[], { encoding: 'utf8', windowsHide: true });
}

/** The addresses that can take 127.0.0.1's port, the exact one first: two
 *  programs may share a port number on different addresses, and the pid of the
 *  wrong one must never come out of here. */
const LOCAL_ADDRESSES = ['127.0.0.1', '0.0.0.0', '[::]'];

/** Parses a Windows `netstat -ano` listing for the LISTENING pid bound to `port`. */
function parseNetstatListener(out: string, port: number): number | null {
  const listeners = out
    .split(/\r?\n/)
    .filter((line) => line.includes('LISTENING'))
    .map((line) => line.trim().split(/\s+/));
  for (const address of LOCAL_ADDRESSES) {
    const row = listeners.find((cols) => cols[1] === `${address}:${port}`);
    const pid = Number(row?.at(-1));
    if (Number.isInteger(pid) && pid > 0) return pid;
  }
  return null;
}

export function findPortOwnerPid(
  port: number,
  platform: NodeJS.Platform = process.platform,
  run: PortProbeRun = defaultRun,
): number | null {
  try {
    if (platform === 'win32') {
      return parseNetstatListener(run('netstat', ['-ano']), port);
    }
    // -sTCP:LISTEN is load-bearing: without it lsof also lists every
    // connected peer on the port (e.g. a browser tab on the SSE stream), and a
    // client whose pid sorts first would be the one restart() kills.
    const out = run('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN']).trim();
    // Several listeners (other addresses, a forked server): lsof does not say
    // which one is meant, so none is named.
    const pid = Number(out);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}
