// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * `apps/dashboard/src/flight/lane-settings.ts`-only Vitest config, used
 * exclusively by Stryker (stryker.dashboard-lane-settings.config.mjs) — NOT
 * wired into `pnpm run test`, which keeps using the root config's
 * full-workspace run. One pure module, one test file, fast mutant reruns.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  resolve: {
    alias: {
      // lane-settings.ts reads the watched paths from @autopilot/engine, which
      // `symlinkNodeModules: false` never recreates inside Stryker's sandbox
      // (see vitest.dashboard-doc-freshness.config.ts for what that costs).
      // Both constants live in the leaf module settings-watch.ts, whose only
      // other import is types.
      '@autopilot/engine': fileURLToPath(
        new URL('../../packages/engine/src/settings-watch.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['apps/dashboard/test/flight/lane-settings.test.ts'],
  },
});
