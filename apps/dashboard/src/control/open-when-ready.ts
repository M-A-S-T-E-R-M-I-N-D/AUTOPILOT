// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { WaitForHealthOptions } from '../ready.js';
import type { StatusResult } from './types.js';

export interface OpenWhenReadyDeps {
  readonly waitForHealth: (url: string, options?: WaitForHealthOptions) => Promise<boolean>;
  readonly openBrowser: (url: string) => void;
  readonly out: (line: string) => void;
  /** AUTOPILOT_NO_OPEN=1: the operator opens the page. */
  readonly noOpen: boolean;
}

/** After this the operator is told that the wait goes on. */
const QUIET_WAIT_MS = 5_000;
/** A slow or busy PC may need this long; a server that is up answers at once. */
const LONG_WAIT_MS = 90_000;

/**
 * After a detached start, wait until the server actually answers, then open the
 * browser at its URL. A page that does not answer is never opened: the first
 * thing a new operator saw was the browser's "connection refused".
 */
export async function openWhenReady(r: StatusResult, deps: OpenWhenReadyDeps): Promise<void> {
  if (!r.url) return;
  const health = `${r.url}/api/health`;
  let ready = await deps.waitForHealth(health, { timeoutMs: QUIET_WAIT_MS });
  if (!ready) {
    deps.out('dashboard still starting; the page opens when it answers …');
    ready = await deps.waitForHealth(health, { timeoutMs: LONG_WAIT_MS });
  }
  if (!ready) {
    deps.out(`dashboard does not answer yet at ${r.url}`);
    deps.out(
      '  the reason is in .autopilot-run/dashboard.log; start again with "pnpm dashboard:start".',
    );
    return;
  }
  if (!deps.noOpen) deps.openBrowser(r.url);
  deps.out(`dashboard ${r.state} → ${r.url}`);
  deps.out(
    '  window can be closed; it keeps running. Stop it with STOP-DASHBOARD.cmd or "pnpm dashboard:stop".',
  );
}
