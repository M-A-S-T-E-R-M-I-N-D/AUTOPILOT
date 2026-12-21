// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * `apps/dashboard/src/flight/doc-freshness.ts`-only Vitest config, used
 * exclusively by Stryker (stryker.dashboard-doc-freshness.config.mjs) — NOT
 * wired into `pnpm run test`, which keeps using the root config's
 * full-workspace run.
 *
 * Mirrors vitest.dashboard-worktree.config.ts's reasoning: scoped to just
 * doc-freshness.test.ts, sidestepping the root config's jsdom env-matching
 * and the rest of the dashboard suite for a fast per-mutant rerun.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  resolve: {
    alias: {
      // @autopilot/onboarding was imported by the mutated module but never aliased, so
      // inside the sandbox (symlinkNodeModules: false) it could not resolve:
      // the test file failed to import, Stryker reported "No tests were found"
      // and exited before testing a single mutant. This config crashed that way
      // on every nightly, producing NO report at all — so the module looked
      // accounted-for while being mutation-tested not at all (2026-09-17).
      // Aliased to the leaf module that actually defines slugify.
      '@autopilot/onboarding': fileURLToPath(
        new URL('../../packages/onboarding/src/onboard/soul.ts', import.meta.url),
      ),
      // ENGINE_GIT_PINS (THREAT-MODEL T17), which the module puts in front
      // of its git log and the spawn test expects there: the same sandbox
      // gap, closed with the leaf module that defines it.
      '@autopilot/engine': fileURLToPath(
        new URL('../../packages/engine/src/git-pins.ts', import.meta.url),
      ),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    // doc-freshness-spawn.test.ts added 2026-09-17: doc-freshness.test.ts
    // drives a REAL git repo, so it cannot observe the spawn OPTIONS, and the
    // `windowsHide: true` on the git log call was unkillable through it. The
    // added file mocks node:child_process to assert the argv and options
    // directly. (The repo-wide spawn-windows-hide census cannot serve here:
    // it walks the source tree from import.meta.url, which inside Stryker's
    // sandbox finds no call sites at all and fails the dry run.)
    include: [
      'apps/dashboard/test/flight/doc-freshness.test.ts',
      'apps/dashboard/test/flight/doc-freshness-spawn.test.ts',
    ],
  },
});
