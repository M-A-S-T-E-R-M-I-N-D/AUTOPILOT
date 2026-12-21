// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Mutation testing for apps/dashboard/src/flight/lane-settings.ts — what git
 * knows about the watched Claude Code files (THREAT-MODEL T16): the takeoff
 * refusal of a reused lane that holds untracked, ignored, changed or hidden
 * files under .claude/ or .mcp.json, and the read of the commits since
 * takeoff that a skip-worktree bit could hide from the on-disk watch. A
 * surviving mutant here is a check that lies: a planted file a lane carries
 * over read as accounted for, a hidden commit read as clean, or a git
 * failure read as nothing found.
 *
 * The module is pure (git runs through the runner its caller hands in), so
 * lane-settings.test.ts drives it with a fake git. lane-settings-git.test.ts,
 * which checks the same arguments against a real git, is left out: every
 * mutant would pay for its subprocesses.
 *
 * Runs Vitest through a scoped config (vitest.dashboard-lane-settings
 * .config.ts) rather than the root vitest.config.ts — one test file, fast
 * mutant reruns, same reasoning as the other dashboard configs here.
 */
export default {
  packageManager: 'pnpm',
  plugins: ['@stryker-mutator/vitest-runner'],
  testRunner: 'vitest',
  vitest: {
    // NOT the root vitest.config.ts — see this file's header for why.
    configFile: 'config/mutation/vitest.dashboard-lane-settings.config.ts',
  },
  mutate: ['apps/dashboard/src/flight/lane-settings.ts'],
  // The sandbox is a COPY of the repo; the runtime state under .autopilot
  // (the live SQLite db and every backup) is never read by a test — see
  // stryker.dashboard-anomalies.config.mjs for the measured effect.
  ignorePatterns: ['.autopilot', '.stryker-tmp*', 'reports', 'test-results', 'dist'],
  cleanTempDir: 'always',
  concurrency: 1,
  symlinkNodeModules: false,
  coverageAnalysis: 'perTest',
  // Static mutants are out of scope — see stryker.dashboard-anomalies
  // .config.mjs and the store config for the full reasoning.
  ignoreStatic: true,
  thresholds: { high: 100, low: 100, break: 100 },
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/dashboard-lane-settings/index.html' },
  jsonReporter: { fileName: 'reports/mutation/dashboard-lane-settings/mutation.json' },
  tempDirName: '.stryker-tmp-dashboard-lane-settings',
};
