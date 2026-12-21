// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * `apps/dashboard/src/flight/preflight.ts`-only Vitest config, used
 * exclusively by Stryker (stryker.dashboard-preflight.config.mjs) — NOT wired
 * into `pnpm run test`, which keeps using the root config's full-workspace
 * run. One pure module, one test file, fast mutant reruns.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  resolve: {
    alias: {
      // preflight.ts reaches one workspace package: `compareSemver`
      // (packages/engine/src/lts-check.ts) directly, and through
      // ./firing-engine.ts `isLocallyServed` and `resolveModelVendor`
      // (packages/engine/src/model-vendor.ts) — two leaf modules with no
      // imports of their own. Inside the Stryker sandbox
      // (symlinkNodeModules: false) the package name cannot resolve —
      // "Cannot find package '@autopilot/engine'" — so `vitest related` found
      // no tests and the 2026-10-03 nightly went red with zero mutants run.
      // A single-file alias can't satisfy symbols split across two modules,
      // so this aliases to shim.dashboard-preflight-engine.ts, which
      // re-exports each from its real source (the ritual-lock config's move).
      '@autopilot/engine': fileURLToPath(
        new URL('./shim.dashboard-preflight-engine.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['apps/dashboard/test/flight/preflight.test.ts'],
  },
});
