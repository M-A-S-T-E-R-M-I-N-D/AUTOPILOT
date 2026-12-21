// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Vitest config for the planted-settings watch (settings-watch.ts and
 * adapters/settings-reader.ts), used only by Stryker
 * (stryker.engine-settings-watch.config.mjs). `pnpm run test` keeps the
 * root config's full-workspace run.
 *
 * Scoped to the two modules' own tests, like vitest.engine-containment
 * .config.ts: the root config would pull adapters/git.test.ts's real `git`
 * subprocess tests into Stryker's sandboxed copy of the tree. These tests
 * use in-memory fakes and a temp directory, so every mutant reruns fast.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  test: {
    globals: false,
    environment: 'node',
    include: [
      'packages/engine/test/settings-watch.test.ts',
      'packages/engine/test/adapters/settings-reader.test.ts',
    ],
  },
});
