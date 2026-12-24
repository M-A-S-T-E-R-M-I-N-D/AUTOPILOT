// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Is this process our server, and how is it ended for certain.
 *
 * A process number alone proves nothing: after the server ended, the system
 * may give the same number to any other program of the same person.
 */

import { execFileSync } from 'node:child_process';
import { forceKillProcess } from '../flight/spawn-flight.js';

/** PowerShell needs a moment to start on a busy PC. */
const PROBE_TIMEOUT_MS = 15_000;

export type ProcessProbeRun = (bin: string, args: readonly string[]) => string;
export type KillFn = (pid: number, signal: 'SIGKILL') => void;

function defaultRun(bin: string, args: readonly string[]): string {
  return execFileSync(bin, [...args], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: PROBE_TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function probeCommand(pid: number, platform: NodeJS.Platform): readonly [string, string[]] {
  if (platform === 'win32') {
    const query = `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`;
    return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', query]];
  }
  // Not `ps` on Linux: the small one in Alpine cannot ask about one process.
  if (platform === 'linux') return ['cat', [`/proc/${pid}/cmdline`]];
  return ['ps', ['-ww', '-o', 'args=', '-p', String(pid)]];
}

/** The command line of a process, or null when the system does not tell. */
export function commandLineOf(
  pid: number,
  platform: NodeJS.Platform = process.platform,
  run: ProcessProbeRun = defaultRun,
): string | null {
  try {
    const [bin, args] = probeCommand(pid, platform);
    const line = run(bin, args).trim();
    return line === '' ? null : line;
  } catch {
    return null;
  }
}

/** True when the command line runs exactly this server file. */
export function runsServerEntry(
  commandLine: string,
  serverEntry: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  if (platform !== 'win32') return commandLine.includes(serverEntry);
  const plain = (text: string): string => text.replaceAll('\\', '/').toLowerCase();
  return plain(commandLine).includes(plain(serverEntry));
}

/** The server file of any AUTOPILOT folder: by its path, or bare when it was
 *  started from inside apps/dashboard (its own `start` script). Another folder
 *  before `dist` is another program, however alike its server is named. */
const ANY_SERVER_ENTRY =
  /apps\/dashboard\/dist\/server\/main\.js|(?:^|[\s"'])dist\/server\/main\.js(?=$|[\s"'])/;

/**
 * Is this process an AUTOPILOT server, of this folder or another? The answer on
 * the port does not prove it: an SSH tunnel, WSL or an editor can pass the port
 * on to a dashboard elsewhere, and then the process here is theirs.
 */
export function isAnyServer(commandLine: string | null): boolean {
  return commandLine !== null && ANY_SERVER_ENTRY.test(commandLine.replaceAll('\\', '/'));
}

/**
 * Ends a server that ignored SIGTERM. A server that `start` made leads its own
 * process group; one that a person started in a terminal does not, so the
 * group signal reaches nobody and the process itself must get it.
 */
export function killServer(
  pid: number,
  platform: NodeJS.Platform = process.platform,
  kill: KillFn = (target, signal) => void process.kill(target, signal),
  killTree: (pid: number) => void = forceKillProcess,
): void {
  if (platform === 'win32') {
    killTree(pid);
    return;
  }
  for (const target of [-pid, pid]) {
    try {
      kill(target, 'SIGKILL');
      return;
    } catch {
      // No such group, or already gone. The caller checks that it really died.
    }
  }
}
