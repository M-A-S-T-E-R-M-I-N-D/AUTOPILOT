// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { storeAlias } from './store-alias.ts';

/**
 * `apps/dashboard/src/flight/spawn-flight.ts`-only Vitest config, used
 * exclusively by Stryker (stryker.dashboard-spawn-flight.config.mjs) — NOT
 * wired into `pnpm run test`, which keeps using the root config's
 * full-workspace run.
 *
 * Mirrors vitest.dashboard-worktree.config.ts's reasoning: scoped to just
 * spawn-flight.test.ts, which mocks `node:child_process` entirely — no
 * native binding, nothing else to drag into the sandbox.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  resolve: {
    alias: {
      // Inside the Stryker sandbox (symlinkNodeModules: false) no workspace
      // package name can resolve: "Cannot find package '@autopilot/engine'",
      // so `vitest related` found no tests and the 2026-10-03 nightly went red
      // with zero mutants run. The engine's symbols sit in four modules, which
      // the shim re-exports from their real sources.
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
    include: ['apps/dashboard/test/flight/spawn-flight.test.ts'],
  },
});
