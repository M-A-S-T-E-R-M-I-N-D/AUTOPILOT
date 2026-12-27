// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Hand-maintained declarations for `pages.mjs`, so its test typechecks. */
export const REPOSITORY: string;
export const PAGES: readonly { readonly file: string; readonly title: string }[];
export const ELSEWHERE: readonly { readonly to: string; readonly title: string }[];
export function siteHref(target: string): string;
export function pageHtml(current: number, source: string, version: string): string;
export function pageMarkdown(current: number, source: string): string;
