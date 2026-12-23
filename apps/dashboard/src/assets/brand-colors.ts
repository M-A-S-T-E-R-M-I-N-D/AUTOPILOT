// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The mark's fixed colours. A file on GitHub or a browser tab cannot follow the
 * dashboard's theme, so these are plain hex values. This module imports
 * nothing, because both the SVG and the PNG side of the mark depend on it.
 */

export interface MarkPalette {
  /** The tile behind the mark. */
  readonly tile: string;
  readonly frame: string;
  readonly glass: string;
}

export type MarkTheme = 'dark' | 'light';

/** Painted cockpit metal, bone, and glass with a yellow-green tint. */
export const MARK_PALETTE: Readonly<Record<MarkTheme, MarkPalette>> = {
  dark: { tile: '#1c2a23', frame: '#f0f1e6', glass: '#c9d65b' },
  light: { tile: '#dce4d8', frame: '#17211b', glass: '#a9b62e' },
};

/** The founder edition keeps its own blue-white mirrored glass. */
export const FOUNDER_GLASS: Readonly<Record<MarkTheme, string>> = {
  dark: '#25baf2',
  light: '#0063d7',
};
