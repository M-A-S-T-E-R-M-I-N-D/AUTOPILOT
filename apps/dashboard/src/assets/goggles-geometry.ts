// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The shape of the AUTOPILOT mark: split-lens flying goggles, a padded leather
 * mask with two angled panes a side and a wide strap. This is the one place it
 * is drawn. The SVG (`goggles-mark.ts`) and the PNG and ICO files
 * (`brandmark.ts`) both read these paths.
 *
 * Only the right half is written down, on a 64-unit canvas; the left half is
 * its mirror image about x = 32. The paths use M, L, Q and Z only, which is
 * what `path-polygon.ts` can turn into points.
 */

export const VIEWBOX = 64;
/** Corner radius of the icon tile, as a share of its width. */
export const CORNER_RATIO = 0.22;

/** The leather pad, half of the nose bridge, and the strap out to the edge. */
export const PAD =
  'M32 22.5 Q35.5 17 43 16.4 L50 16.4 Q57.6 16.8 59.6 23 L64 23 L64 36 L59.8 36 Q57 49.6 45.5 49.6 Q36.6 49.6 33.8 38.4 Q33 36 32 36 Z';
/** The front pane. */
export const PANE = 'M37.6 27.4 Q38.2 21.8 44 21.6 L48.6 21.6 L46.4 44.3 Q38.4 44.6 37.6 31.6 Z';
/** The side pane, past the seam. */
export const SIDE = 'M51 21.8 Q55.6 22.6 55.4 29.4 Q55 41.4 48.8 43.8 Z';
/** Both panes as one, for small sizes where the seam would only blur. */
export const WHOLE =
  'M38 27 Q38.6 21.8 44 21.6 L49.4 21.6 Q55.6 22 55.4 29.4 Q54.8 44.4 46 44.4 Q38.4 44.4 38 31.6 Z';

/** Where the strap meets the edge of the canvas; a wide card continues it from here. */
export const STRAP_TOP = 23;
export const STRAP_BOTTOM = 36;

/** The largest size, in pixels, that still gets the undivided glass. */
export const SMALL_MAX_PX = 48;

export type MarkDetail = 'full' | 'small';

/** The glass shapes of the right half at one level of detail. */
export function glassPaths(detail: MarkDetail): readonly string[] {
  return detail === 'small' ? [WHOLE] : [PANE, SIDE];
}
