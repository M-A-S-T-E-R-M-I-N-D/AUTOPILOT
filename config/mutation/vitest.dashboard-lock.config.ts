// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { storeAlias } from './store-alias.ts';

/**
 * `apps/dashboard/src/flight/lock.ts`-only Vitest config, used exclusively
 * by Stryker (stryker.dashboard-lock.config.mjs) — NOT wired into
 * `pnpm run test`, which keeps using the root config's full-workspace run.
 *
 * Mirrors vitest.dashboard-worktree.config.ts's reasoning: scoped to just
 * lock.test.ts, the only test file exercising engineLockFileName /
 * flightLogFileName / deriveFlyProjectId.
 *
 * The alias below mirrors vitest.engine-loop.config.ts's: lock.ts's static
 * import of `@autopilot/onboarding` (for `slugify`) is a bare workspace
 * specifier that `symlinkNodeModules: false` (required elsewhere for the
 * better-sqlite3 native-binding issue, see stryker.store.config.mjs) never
 * recreates inside Stryker's sandboxed copy, so `vitest --related` silently
 * finds no related tests. lock.ts also takes `SqliteProjectStore` from there,
 * so the alias is a shim that re-exports both from their real sources, and it
 * opens the store itself, whose aliases come from store-alias.ts.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  resolve: {
    alias: {
      '@autopilot/onboarding': fileURLToPath(
        new URL('./shim.dashboard-lock-onboarding.ts', import.meta.url),
      ),
      ...storeAlias(),
      // lock.ts imports from more than one, and at first only onboarding was
      // aliased — so inside the sandbox (symlinkNodeModules: false) the second
      // could not resolve, the test file failed to import, and Stryker reported
      // "No tests were found" and exited before testing a single mutant. The
      // config crashed that way on every nightly: it produced no report at all,
      // so this module looked accounted-for while being mutation-tested not at
      // all. Same leaf-module aliasing as above — instance-lock.ts defines
      // parseLockInfo/isProcessAlive and imports only node:fs.
      '@autopilot/engine': fileURLToPath(
        new URL('../../packages/engine/src/adapters/instance-lock.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['apps/dashboard/test/flight/lock.test.ts'],
  },
});
