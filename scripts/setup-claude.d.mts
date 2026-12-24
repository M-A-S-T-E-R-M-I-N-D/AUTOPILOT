// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

export type ClaudeAnswer =
  | { readonly kind: 'found'; readonly version: string }
  | { readonly kind: 'missing' }
  | { readonly kind: 'shell-only' };

export const MIN_VERSION_SOURCE: string;
export function parseMinClaudeVersion(source: string): string | null;
export function probeClaude(run: (inShell: boolean) => string, isWindows: boolean): ClaudeAnswer;
export function claudeCheck(
  answer: ClaudeAnswer,
  min: string | null,
): { readonly name: string; readonly ok: boolean; readonly detail: string };
