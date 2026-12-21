// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * `@autopilot/engine` alias target for the three configs whose source graph
 * passes through apps/dashboard/src/flight/preflight.ts:
 * stryker.dashboard-preflight, stryker.dashboard-registry and
 * stryker.dashboard-runner (their vitest.*.config.ts). preflight.ts once reached
 * the engine only through ./firing-engine.ts — `isLocallyServed` and
 * `resolveModelVendor`, both in model-vendor.ts — so the alias pointed
 * straight at that file. The Claude Code version floor then brought in
 * `compareSemver` (lts-check.ts), and the single-file alias left it
 * undefined: the scoped run found no related tests and ran zero mutants.
 * This re-exports every runtime symbol the source graph takes from
 * `@autopilot/engine`, from their real sources, instead of duplicating
 * logic. A symbol preflight.ts, firing-engine.ts, runner.ts or registry.ts
 * starts importing from the engine must be added here too;
 * mutation-sandbox-imports.test.ts fails until it is.
 */
export { isLocallyServed, resolveModelVendor } from '../../packages/engine/src/model-vendor.ts';
export { compareSemver } from '../../packages/engine/src/lts-check.ts';
