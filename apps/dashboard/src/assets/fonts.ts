// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import {
  ASSISTANT_VARIABLE_WOFF2_BASE64,
  BARLOW_400_WOFF2_BASE64,
  BARLOW_500_WOFF2_BASE64,
  BARLOW_600_WOFF2_BASE64,
  BARLOW_CONDENSED_600_WOFF2_BASE64,
} from './font-data.js';

/**
 * The cockpit's typefaces, served by the dashboard itself as `/fonts/*.woff2`:
 * same-origin, so CSP stays `default-src 'self'` and no font service ever
 * learns that somebody opened a page. Barlow is the text face, Barlow
 * Condensed the face of headings and large figures, and Assistant fills in
 * Hebrew, which Barlow does not have. The browser fetches Assistant only when
 * a page really shows Hebrew, because its `unicode-range` says so.
 */

interface Face {
  readonly family: string;
  readonly path: string;
  /** A weight or a range. The 600 files also answer for 700, so that a browser
   *  never thickens the letters by itself. */
  readonly weight: string;
  readonly range: string;
  readonly base64: string;
}

const LATIN_RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const HEBREW_RANGE = 'U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F';

const FACES: readonly Face[] = [
  {
    family: 'Barlow',
    path: '/fonts/barlow-400.woff2',
    weight: '400',
    range: LATIN_RANGE,
    base64: BARLOW_400_WOFF2_BASE64,
  },
  {
    family: 'Barlow',
    path: '/fonts/barlow-500.woff2',
    weight: '500',
    range: LATIN_RANGE,
    base64: BARLOW_500_WOFF2_BASE64,
  },
  {
    family: 'Barlow',
    path: '/fonts/barlow-600.woff2',
    weight: '600 700',
    range: LATIN_RANGE,
    base64: BARLOW_600_WOFF2_BASE64,
  },
  {
    family: 'Barlow Condensed',
    path: '/fonts/barlow-condensed-600.woff2',
    weight: '600 700',
    range: LATIN_RANGE,
    base64: BARLOW_CONDENSED_600_WOFF2_BASE64,
  },
  {
    family: 'Assistant',
    path: '/fonts/assistant-hebrew.woff2',
    weight: '200 800',
    range: HEBREW_RANGE,
    base64: ASSISTANT_VARIABLE_WOFF2_BASE64,
  },
];

/** Decodes once, on the first request. */
function decoded(base64: string): () => Buffer {
  let bytes: Buffer | undefined;
  return () => (bytes ??= Buffer.from(base64, 'base64'));
}

/** `path -> renderer`, so routes.ts can wire the font routes with one loop. */
export const FONT_ROUTES: Readonly<Record<string, () => Buffer>> = Object.fromEntries(
  FACES.map((face) => [face.path, decoded(face.base64)]),
);

/** The @font-face rules. `folder` is where the files are served from; the
 *  documentation site keeps them beside its pages. */
export function fontFaceCss(folder = '/fonts/'): string {
  const rules = FACES.map(
    (face) => `@font-face {
  font-family: '${face.family}';
  font-style: normal;
  font-weight: ${face.weight};
  font-display: swap;
  src: url(${face.path.replace('/fonts/', folder)}) format('woff2');
  unicode-range: ${face.range};
}`,
  );
  return `${rules.join('\n\n')}\n`;
}

/** What every page shows at once: body text and headings. The other weights
 *  and Hebrew load when the page first needs them. */
export const PRELOAD_FONT_PATHS: readonly string[] = [
  '/fonts/barlow-400.woff2',
  '/fonts/barlow-condensed-600.woff2',
];
