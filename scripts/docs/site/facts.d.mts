// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Hand-maintained declarations for `facts.mjs`, so its test typechecks. */
export interface FactSources {
  readonly pkg: {
    readonly version: string;
    readonly engines: { readonly node: string };
    readonly scripts: Readonly<Record<string, string>>;
  };
  readonly engine: {
    readonly GUARD_TIMEOUT_S: number;
    readonly DEFAULT_CLI_TIMEOUT_MS: number;
    readonly DEFAULT_CLI_IDLE_TIMEOUT_MS: number;
    readonly GUARD_DENIAL_KINDS: readonly string[];
    readonly MODEL_FAMILIES: readonly string[];
    finishLineCaps(caps: { readonly maxTurns: number; readonly maxBudgetUsd: number }): {
      readonly maxBudgetUsd: number;
    };
    readonly MODEL_CATALOGUE: readonly { readonly id: string; readonly label: string }[];
  };
  readonly routing: {
    firingBudgetForModel(baseUsd: number, model: string, isFixed: boolean): number;
  };
  readonly scoreboard: {
    readonly TIER_CANDIDATES: Readonly<
      Record<'mechanical' | 'default' | 'escalated', readonly string[]>
    >;
    readonly MIN_ARM_FIRINGS: number;
    readonly WATCH_ONE_IN: number;
  };
  readonly proof: {
    readonly GUARD_PROOF_CAPS: { readonly maxTurns?: number | undefined; readonly maxBudgetUsd?: number | undefined };
  };
  readonly preflight: { readonly MIN_CLAUDE_CODE_VERSION: string };
  readonly runner: { readonly MAX_DASHBOARD_FIRINGS: number };
  readonly shellSource: string;
  /** The control program, `apps/dashboard/src/control/cli.ts`. */
  readonly cliSource: string;
  /** Every source file as one text, from `readCode`. */
  readonly code: string;
}
export function makeFacts(sources: FactSources): Record<string, string>;
export function fillFacts(source: string, facts: Record<string, string>): string;
