// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The checkout that owns the installed node_modules: this repository when
 *  vitest runs in place, its ancestor when Stryker runs a sandbox copy. */
function installedRoot(from: string): string {
  for (let dir = from; ; dir = dirname(dir)) {
    const isInstalled =
      existsSync(join(dir, 'pnpm-workspace.yaml')) &&
      existsSync(join(dir, 'packages', 'store', 'node_modules', 'better-sqlite3'));
    if (isInstalled) return dir;
    if (dirname(dir) === dir) return from;
  }
}

/**
 * Aliases that let a sandbox load `@autopilot/store`: its source from the
 * sandbox copy, its two native modules from the real checkout, because the
 * sandbox holds neither. No symlink is involved. The reasons are told in full
 * in vitest.dashboard-ask.config.ts, which made this move first.
 */
export function storeAlias(): Record<string, string> {
  const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
  const storeRequire = createRequire(
    join(installedRoot(repoRoot), 'packages', 'store', 'package.json'),
  );
  return {
    '@autopilot/store': join(repoRoot, 'packages', 'store', 'src', 'index.ts'),
    'better-sqlite3': storeRequire.resolve('better-sqlite3'),
    'sqlite-vec': storeRequire.resolve('sqlite-vec'),
  };
}
