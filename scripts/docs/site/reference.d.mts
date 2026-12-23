// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Hand-maintained declarations for `reference.mjs`, so its test typechecks. */
export function readCode(root: URL): string;
export function referenceFacts(from: {
  readonly scripts: Readonly<Record<string, string>>;
  readonly code: string;
  readonly cliSource: string;
  readonly timeouts: { readonly total: number; readonly idle: number };
}): Record<string, string>;
