// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * `@autopilot/onboarding` alias target for the configs whose source graph
 * passes through apps/dashboard/src/flight/lock.ts: stryker.dashboard-lock,
 * stryker.dashboard-spawn-flight and stryker.dashboard-watchdog. lock.ts takes
 * `slugify` (soul.ts) and, since two folders with one name each get their own
 * project, `SqliteProjectStore`. This re-exports both from their real sources;
 * mutation-sandbox-imports.test.ts fails when lock.ts needs a third.
 */
export { slugify } from '../../packages/onboarding/src/onboard/soul.ts';
export { SqliteProjectStore } from '../../packages/onboarding/src/adapters/sqlite-project-store.ts';
