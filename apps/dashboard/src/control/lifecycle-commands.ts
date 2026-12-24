// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * `dashboard start | stop | restart` as the person meets them: each one says
 * what really happened. True means success; the CLI exits 1 on false.
 */

import { portTakenLines, processNote, type InspectPort, type PortHolder } from './port-check.js';
import type { StatusResult, StopResult } from './types.js';

/** The slice of DashboardControl these commands need. */
export interface LifecycleControl {
  status(): StatusResult;
  start(): StatusResult;
  stop(): StopResult;
  restart(say: (line: string) => void): Promise<StatusResult>;
  confirmStopped(pid: number): Promise<boolean>;
}

export interface LifecycleDeps {
  readonly control: LifecycleControl;
  readonly port: number;
  readonly inspectPort: InspectPort;
  readonly openWhenReady: (result: StatusResult) => Promise<boolean>;
  readonly out: (line: string) => void;
}

/** Control throws to refuse (a flight may not stop its own dashboard, a port
 *  is taken, a process did not die). The reader needs the reason, not a stack. */
async function orSayWhy(
  out: (line: string) => void,
  command: () => Promise<boolean>,
): Promise<boolean> {
  try {
    return await command();
  } catch (error) {
    out(error instanceof Error ? error.message : String(error));
    return false;
  }
}

export function runStart(deps: LifecycleDeps): Promise<boolean> {
  return orSayWhy(deps.out, async () => {
    if (deps.control.status().state !== 'running') {
      const holder = await deps.inspectPort(deps.port);
      if (holder.kind !== 'free') {
        portTakenLines(deps.port, holder).forEach((line) => deps.out(line));
        return false;
      }
    }
    return deps.openWhenReady(deps.control.start());
  });
}

function stillOnPort(port: number, holder: PortHolder): readonly string[] {
  if (holder.kind === 'autopilot') {
    return [
      `Another AUTOPILOT dashboard still answers on port ${port}${processNote(holder.pid)}.`,
      'To end it, press Ctrl+C in the terminal where it runs.',
    ];
  }
  if (holder.kind === 'other') {
    return [
      `Port ${port} is used by another program${processNote(holder.pid)}. It was left alone.`,
    ];
  }
  return [];
}

export function runStop(deps: LifecycleDeps): Promise<boolean> {
  return orSayWhy(deps.out, async () => {
    const { stoppedPid } = deps.control.stop();
    if (stoppedPid === null) {
      deps.out('No dashboard started from this folder is running, so nothing was stopped.');
      stillOnPort(deps.port, await deps.inspectPort(deps.port)).forEach((line) => deps.out(line));
      return true;
    }
    if (!(await deps.control.confirmStopped(stoppedPid))) {
      deps.out(`The dashboard (process ${stoppedPid}) did not stop. End that process yourself.`);
      return false;
    }
    deps.out('dashboard stopped');
    return true;
  });
}

export function runRestart(deps: LifecycleDeps): Promise<boolean> {
  return orSayWhy(deps.out, async () => deps.openWhenReady(await deps.control.restart(deps.out)));
}
