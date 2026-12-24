// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * `@autopilot/engine` alias target for the two configs whose source graph
 * passes through apps/dashboard/src/flight/spawn-flight.ts:
 * stryker.dashboard-spawn-flight and stryker.dashboard-watchdog.
 * spawn-flight.ts reaches the engine through ./firing-engine.ts
 * (model-vendor.ts), ./flight-cleanup.ts (the child registry and the reaper)
 * and ./lock.ts (instance-lock.ts), and a single-file alias cannot satisfy
 * symbols split across modules. This re-exports each from its real source. A
 * symbol one of those files starts importing from the engine must be added
 * here too; mutation-sandbox-imports.test.ts fails until it is.
 */
export { isLocallyServed, resolveModelVendor } from '../../packages/engine/src/model-vendor.ts';
export { CliDescendantRegistry } from '../../packages/engine/src/adapters/cli-pid-registry.ts';
export { reapCliDescendants } from '../../packages/engine/src/adapters/claude-cli.ts';
export { isProcessAlive, parseLockInfo } from '../../packages/engine/src/adapters/instance-lock.ts';
