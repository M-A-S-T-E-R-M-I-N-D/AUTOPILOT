// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Hand-maintained declarations for `autostart.mjs`, so
 * `apps/dashboard/test/tooling/autostart.test.ts` typechecks. Declares only
 * what that test imports; keep in step with the exports of the `.mjs`.
 */

export interface AutostartPlan {
  readonly platform: string;
  readonly repoRoot: string;
  readonly supported: boolean;
  readonly taskName: string;
  readonly launcherPath: string;
  readonly startupDir: string | null;
  readonly startupPath: string | null;
  readonly vbs: string;
  readonly logPath: string;
}

export function plan(
  repoRoot: string,
  options?: { platform?: string; appData?: string | undefined },
): AutostartPlan;

export function unsupportedNote(
  p: AutostartPlan,
  op: string,
  here: { readonly nodeDir: string; readonly path: string },
): string;
