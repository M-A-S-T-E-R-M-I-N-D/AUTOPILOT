// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Root Vitest configuration for the AUTOPILOT monorepo.
 *
 * Coverage gate is ≥80% across lines/functions/branches/statements
 * (PATTERNS-AND-STANDARDS §4). Native modules (better-sqlite3) load as
 * externalized CJS from node_modules, which Vitest handles by default.
 * Cross-package specifiers resolve to source so tests need no prior build.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@autopilot/store': fileURLToPath(new URL('./packages/store/src/index.ts', import.meta.url)),
      '@autopilot/tokens': fileURLToPath(
        new URL('./packages/tokens/src/index.ts', import.meta.url),
      ),
      '@autopilot/engine': fileURLToPath(
        new URL('./packages/engine/src/index.ts', import.meta.url),
      ),
      '@autopilot/docs-links': fileURLToPath(
        new URL('./packages/docs-links/src/index.ts', import.meta.url),
      ),
      '@autopilot/onboarding': fileURLToPath(
        new URL('./packages/onboarding/src/index.ts', import.meta.url),
      ),
      '@autopilot/mcp': fileURLToPath(new URL('./packages/mcp/src/index.ts', import.meta.url)),
    },
  },
  test: {
    globals: false,
    reporters: ['default'],
    // Real-git suites (engine adapters, onboarding backups) spawn actual git
    // subprocesses that take ~2s solo and flake under Vitest's 5s default on
    // a loaded machine or Windows CI — field-verified on a fresh Windows box
    // (4 different 5s timeouts across two runs, all green in isolation).
    // Inherited by every project below via `extends: true`.
    //
    // 120s since the six-lane rung (2026-09-19): with six lanes' gates and
    // firings running the suite at once on the same disk, the real-git and
    // real-store tests (land-watchdog, post-flight-sweeps doc-freshness)
    // took longer than 30s and a lane's flight-end gate went red on three
    // timeouts — the same tests are seconds on an idle machine. A loaded run
    // is not a hung test; a genuinely hung one now costs two minutes to
    // fail instead of half a minute, which hides nothing.
    testTimeout: 120_000,
    // The same budget for HOOKS, which the line above does not cover — the
    // half-applied fix that bit on 2026-09-09: a Windows CI run reported
    // 9896/9898 passing and still failed, both losses being `beforeEach`
    // hooks timing out at Vitest's 10s default while doing exactly the work
    // the comment above describes (mkdtempSync + git init + sqlite open,
    // ten minutes into a run with the runner's filesystem contended). The
    // setup cost of a real-git suite lives in its hooks, so raising only
    // the test budget left the flakier half at the default. A generous
    // budget hides nothing: a hook that genuinely hangs still fails, later.
    hookTimeout: 120_000,
    // And the same budget for tearing a worker DOWN. The gate's test:impacted
    // crashed twice in one firing on 2026-10-01 with "[vitest-pool]: Timeout
    // terminating forks worker" while five lanes' gates and a 29-check
    // convergence run shared the one disk: the tests had passed, the worker
    // just could not exit inside Vitest's 10s default, and the crash cost a
    // $6 firing its verdict ("unverifiable", commit withheld). A worker that
    // genuinely hangs on exit still fails — two minutes later.
    teardownTimeout: 120_000,
    // Scrubs flight-runtime env vars so the gate behaves identically inside
    // and outside a fleet flight — see vitest.setup.ts for the field report.
    setupFiles: ['./vitest.setup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
          exclude: ['apps/dashboard/test/web/**'],
        },
      },
      {
        extends: true,
        test: {
          // The dashboard's web/ tests drive the real client bundle
          // (apps/dashboard/src/web/shell.ts) against a live DOM — jsdom here,
          // once, instead of a `// @vitest-environment jsdom` pragma repeated
          // at the top of every file in that directory.
          name: 'jsdom',
          environment: 'jsdom',
          include: ['apps/dashboard/test/web/**/*.test.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'lcov', 'html'],
      reportsDirectory: './coverage',
      include: ['packages/*/src/**/*.ts', 'apps/*/src/**/*.ts'],
      // Barrels and type-only modules transpile to zero executable statements;
      // excluding them keeps the report honest and safe under per-file thresholds.
      exclude: [
        '**/dist/**',
        '**/*.d.ts',
        '**/index.ts',
        '**/ports.ts',
        '**/main.ts',
        '**/cli.ts',
        '**/guard-hook.ts',
        '**/demo.ts',
        '**/flight.ts',
        '**/fly.ts',
        '**/reset.ts',
        '**/restore-cli.ts',
        '**/e2e-server.ts',
        '**/*.config.ts',
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
