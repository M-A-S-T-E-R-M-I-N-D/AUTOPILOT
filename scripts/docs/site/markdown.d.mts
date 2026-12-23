// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Hand-maintained declarations for `markdown.mjs`, so its test typechecks. */
export function escapeHtml(text: string): string;
export function slug(text: string): string;
export function inline(text: string, href: (target: string) => string): string;
export function markdownToHtml(source: string, href?: (target: string) => string): string;
