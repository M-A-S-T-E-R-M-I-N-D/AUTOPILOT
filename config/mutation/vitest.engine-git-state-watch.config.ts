// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Vitest config for the git-state watch (git-state-watch.ts), used only by
 * Stryker (stryker.engine-git-state-watch.config.mjs). `pnpm run test` keeps
 * the root config's full-workspace run.
 *
 * Scoped to the module's own tests, like vitest.engine-settings-watch
 * .config.ts: the root config would pull adapters/git.test.ts's many real
 * `git` subprocess tests into Stryker's sandboxed copy of the tree. These
 * tests run git only in their own temp repository.
 */
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: repoRoot,
  test: {
    globals: false,
    environment: 'node',
    include: ['packages/engine/test/git-state-watch.test.ts'],
  },
});
