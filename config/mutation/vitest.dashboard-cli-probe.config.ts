// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * `apps/dashboard/src/connection/cli-probe.ts`-only Vitest config, used
 * exclusively by Stryker (stryker.dashboard-cli-probe.config.mjs) — NOT
 * wired into `pnpm run test`, which keeps using the root config's
 * full-workspace run.
 *
 * cli-probe.ts's one workspace import is `ENGINE_GIT_PINS` (THREAT-MODEL
 * T17), which `symlinkNodeModules: false` never lets resolve inside Stryker's
 * sandbox (see vitest.dashboard-doc-freshness.config.ts for what that costs):
 * it is aliased to the leaf module git-pins.ts, whose only import is
 * `node:path`.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  resolve: {
    alias: {
      '@autopilot/engine': fileURLToPath(
        new URL('../../packages/engine/src/git-pins.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['apps/dashboard/test/connection/cli-probe.test.ts'],
  },
});
