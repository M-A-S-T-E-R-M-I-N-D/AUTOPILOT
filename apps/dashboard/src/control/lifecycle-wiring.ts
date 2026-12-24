// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** The real parts behind `dashboard start | stop | restart`, for the CLI. */

import { join } from 'node:path';
import { openBrowser } from '../browser.js';
import { waitForHealth } from '../ready.js';
import type { LifecycleControl, LifecycleDeps } from './lifecycle-commands.js';
import { openWhenReady, type OpenWhenReadyDeps } from './open-when-ready.js';
import { autopilotOnly, inspectPort } from './port-check.js';
import { watchLog } from './start-log.js';
import type { ControlConfig } from './types.js';

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0); // asks only whether it exists
    return true;
  } catch {
    return false;
  }
}

/** Build it right before the command: the log is read from this moment on. */
export function lifecycleDeps(
  control: LifecycleControl,
  config: ControlConfig,
  out: (line: string) => void,
): LifecycleDeps {
  const inspect = (port: number) => inspectPort(port);
  const openDeps: OpenWhenReadyDeps = {
    waitForHealth: (url, options) => waitForHealth(url, { ...options, fetchImpl: autopilotOnly() }),
    openBrowser,
    out,
    noOpen: process.env['AUTOPILOT_NO_OPEN'] === '1',
    isAlive,
    lastLogLine: watchLog(join(config.stateDir, 'dashboard.log')),
    inspectPort: inspect,
    platform: process.platform,
  };
  return {
    control,
    port: config.port,
    inspectPort: inspect,
    openWhenReady: (result) => openWhenReady(result, openDeps),
    out,
  };
}
