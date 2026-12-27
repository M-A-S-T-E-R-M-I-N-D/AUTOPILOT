// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Who has the dashboard's port, and what to tell the person about it.
 *
 * Before this, a taken port was found out late and told wrongly: the new
 * server died, any program that answered 200 on `/api/health` was announced
 * as "dashboard running", and a silent one cost 95 seconds of waiting.
 */

import { createServer } from 'node:net';
import { findPortOwnerPid } from './port-owner.js';

/** The only address the dashboard listens on. */
const LOOPBACK = '127.0.0.1';
/** The name in the health answer of every AUTOPILOT version since the first. */
const HEALTH_NAME = 'autopilot-dashboard';
/** A server that is busy answers slowly; one that never answers is not ours. */
const IDENTITY_TIMEOUT_MS = 3_000;
const LAST_PORT = 65_535;

export type PortHolder =
  | { readonly kind: 'free' }
  /** No program listens, yet the system refuses it (Windows keeps port ranges). */
  | { readonly kind: 'reserved' }
  | { readonly kind: 'autopilot'; readonly pid: number | null }
  | { readonly kind: 'other'; readonly pid: number | null };

export type TakenPort = Exclude<PortHolder, { kind: 'free' }>;
export type InspectPort = (port: number) => Promise<PortHolder>;

export interface PortProbes {
  readonly tryListen: (port: number) => Promise<'free' | 'in-use' | 'reserved'>;
  readonly findPortOwner: (port: number) => number | null;
  readonly isAutopilot: (port: number) => Promise<boolean>;
}

/** Opens the port for a moment, exactly as the server will. A list of open
 *  ports is not enough: a program on another address of this PC can have the
 *  same number without being in the way. */
function tryListen(port: number): Promise<'free' | 'in-use' | 'reserved'> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') resolve('in-use');
      else resolve(error.code === 'EACCES' ? 'reserved' : 'free');
    });
    try {
      probe.listen(port, LOOPBACK, () => probe.close(() => resolve('free')));
    } catch {
      // Not a port number at all: the server says so itself when it starts.
      resolve('free');
    }
  });
}

function isHealthOfAutopilot(body: string): boolean {
  try {
    const answer: unknown = JSON.parse(body);
    return (
      typeof answer === 'object' &&
      answer !== null &&
      (answer as Record<string, unknown>)['name'] === HEALTH_NAME
    );
  } catch {
    return false;
  }
}

/** A fetch for `/api/health` that counts only an AUTOPILOT dashboard as an answer. */
export function autopilotOnly(doFetch: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const response = await doFetch(input, init);
    const isOurs = response.ok && isHealthOfAutopilot(await response.clone().text());
    return isOurs ? response : new Response(null, { status: 502 });
  };
}

async function isAutopilot(port: number): Promise<boolean> {
  try {
    const signal = AbortSignal.timeout(IDENTITY_TIMEOUT_MS);
    return (await autopilotOnly()(`http://${LOOPBACK}:${port}/api/health`, { signal })).ok;
  } catch {
    return false;
  }
}

const REAL_PROBES: PortProbes = { tryListen, findPortOwner: findPortOwnerPid, isAutopilot };

export async function inspectPort(
  port: number,
  probes: PortProbes = REAL_PROBES,
): Promise<PortHolder> {
  const state = await probes.tryListen(port);
  if (state === 'free') return { kind: 'free' };
  const pid = probes.findPortOwner(port);
  if (state === 'reserved' && pid === null) return { kind: 'reserved' };
  return { kind: (await probes.isAutopilot(port)) ? 'autopilot' : 'other', pid };
}

/** " (process 42)", or nothing when the process is not known. */
export function processNote(pid: number | null): string {
  return pid === null ? '' : ` (process ${pid})`;
}

function otherPortLines(port: number): readonly string[] {
  const next = port < LAST_PORT ? port + 1 : port - 1;
  return [
    '  PowerShell:',
    `  $env:AUTOPILOT_DASHBOARD_PORT='${next}'; pnpm.cmd dashboard:start`,
    '  Windows Command Prompt:',
    `  set AUTOPILOT_DASHBOARD_PORT=${next}&& pnpm dashboard:start`,
    '  macOS, Linux, Git Bash:',
    `  AUTOPILOT_DASHBOARD_PORT=${next} pnpm dashboard:start`,
  ];
}

function takenPortReason(port: number, holder: TakenPort): readonly string[] {
  if (holder.kind === 'reserved') {
    return [
      `Port ${port} is kept by the system, so the dashboard was not started.`,
      'Choose another port and start again:',
    ];
  }
  if (holder.kind === 'other') {
    return [
      `Port ${port} is already used by another program${processNote(holder.pid)}, so the dashboard was not started.`,
      'Close that program, or choose another port and start again:',
    ];
  }
  return [
    `Another AUTOPILOT dashboard already answers on port ${port}${processNote(holder.pid)}, so a second one was not started.`,
    holder.pid === null
      ? 'Its process could not be found. Press Ctrl+C in the terminal where it runs, or choose another port:'
      : 'To replace it, run: pnpm dashboard:restart. To run both, choose another port:',
  ];
}

/** Why the dashboard did not start, and every way on. */
export function portTakenLines(port: number, holder: TakenPort): readonly string[] {
  return [...takenPortReason(port, holder), ...otherPortLines(port)];
}

/** What the server says before it ends because it could not open its port. */
export async function listenErrorText(
  error: NodeJS.ErrnoException,
  port: number,
  inspect: InspectPort = inspectPort,
): Promise<string> {
  const details = error.stack ?? String(error);
  if (error.code !== 'EADDRINUSE' && error.code !== 'EACCES') return details;
  const holder = await inspect(port);
  return holder.kind === 'free' ? details : portTakenLines(port, holder).join('\n');
}
