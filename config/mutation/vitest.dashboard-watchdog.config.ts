// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { storeAlias } from './store-alias.ts';

/**
 * `apps/dashboard/src/control/watchdog.ts`-only Vitest config, used
 * exclusively by Stryker (stryker.dashboard-watchdog.config.mjs) — NOT
 * wired into `pnpm run test`, which keeps using the root config's
 * full-workspace run.
 *
 * Mirrors vitest.dashboard-state.config.ts's reasoning: scoped to just
 * watchdog.test.ts, whose only non-node imports are control.ts/state.ts/
 * types.ts (no `@autopilot/store`, no native binding) — its one reach into
 * a workspace package, through control.ts, is aliased below.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  resolve: {
    alias: {
      // watchdog.test.ts drives the real DashboardControl, and control.ts
      // imports ../flight/spawn-flight.ts. Inside the Stryker sandbox
      // (symlinkNodeModules: false) no workspace package name can resolve:
      // "Cannot find package '@autopilot/engine'", so `vitest related` found
      // no tests and the 2026-10-03 nightly went red with zero mutants run.
      // Same shims as vitest.dashboard-spawn-flight.config.ts.
      '@autopilot/engine': fileURLToPath(
        new URL('./shim.dashboard-flight-engine.ts', import.meta.url),
      ),
      // ./flight-cleanup.ts and ./lock.ts also reach the store and onboarding.
      '@autopilot/onboarding': fileURLToPath(
        new URL('./shim.dashboard-lock-onboarding.ts', import.meta.url),
      ),
      ...storeAlias(),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['apps/dashboard/test/control/watchdog.test.ts'],
  },
});
