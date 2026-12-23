// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { FOUNDER_GLASS, MARK_PALETTE, type MarkPalette, type MarkTheme } from './brand-colors.js';
import { CORNER_RATIO, PAD, VIEWBOX, glassPaths, type MarkDetail } from './goggles-geometry.js';

/**
 * The AUTOPILOT mark as SVG text: split-lens flying goggles, drawn from
 * `goggles-geometry.ts`. Nobody is ever drawn behind them. See docs/BRAND.md.
 */

export type GogglesEdition = 'universal' | 'founder';

export interface GogglesMarkOptions {
  readonly theme?: MarkTheme;
  /** `small` for icons up to 48 pixels, where the seam in the glass would blur. */
  readonly detail?: MarkDetail;
  /** A rounded tile behind the mark; false when it stands on a page. */
  readonly background?: boolean;
  /**
   * `universal` is the face of the project. `founder` is the founder's own
   * signature: the same shape with blue-white mirrored glass and a glint.
   */
  readonly edition?: GogglesEdition;
}

const LABEL = 'AUTOPILOT — aviator goggles mark';

function goggles(frame: string, glass: string, detail: MarkDetail): string {
  const half = [
    `<path d="${PAD}" fill="${frame}" />`,
    ...glassPaths(detail).map((d) => `<path d="${d}" fill="${glass}" />`),
  ].join('');
  return `<g>${half}</g>\n  <g transform="matrix(-1 0 0 1 ${VIEWBOX} 0)">${half}</g>`;
}

function tile(fill: string): string {
  const radius = (VIEWBOX * CORNER_RATIO).toFixed(2);
  return `<rect width="${VIEWBOX}" height="${VIEWBOX}" rx="${radius}" fill="${fill}" />`;
}

function wrap(layers: readonly string[], label: string, attributes = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEWBOX} ${VIEWBOX}" role="img" aria-label="${label}"${attributes}>
  ${layers.join('\n  ')}
</svg>
`;
}

/** One light per lens, shared by its two panes, so the seam does not repeat it. */
function founderGradient(id: string, colour: string): string {
  return `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="40" cy="22" r="21">
    <stop offset="0%" stop-color="#ffffff" />
    <stop offset="100%" stop-color="${colour}" />
  </radialGradient></defs>`;
}

/** Half the length of a glint's strokes, and where its middle sits in each lens. */
const GLINT_RAY = 2.8;
const GLINT_CENTRES = [
  { x: 43.2, y: 31 },
  { x: 20.8, y: 31 },
] as const;

/** A six-point glint: three strokes through one point. */
function glint(x: number, y: number): string {
  return [0, 60, 120]
    .map((degrees) => {
      const angle = (degrees * Math.PI) / 180;
      const dx = Math.cos(angle) * GLINT_RAY;
      const dy = Math.sin(angle) * GLINT_RAY;
      const [x1, y1, x2, y2] = [x - dx, y - dy, x + dx, y + dy].map((n) => n.toFixed(2));
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffffff" stroke-width="1" stroke-linecap="round" />`;
    })
    .join('');
}

function founderLayers(theme: MarkTheme, palette: MarkPalette, detail: MarkDetail): string[] {
  const id = `founder-lens-gradient-${theme}`;
  return [
    goggles(palette.frame, `url(#${id})`, detail),
    ...GLINT_CENTRES.map(({ x, y }) => glint(x, y)),
  ];
}

/** The mark as a complete SVG file with fixed colours. */
export function gogglesMarkSvg(options: GogglesMarkOptions = {}): string {
  const { theme = 'dark', detail = 'full', background = true, edition = 'universal' } = options;
  const palette = MARK_PALETTE[theme];
  const backdrop = background ? [tile(palette.tile)] : [];
  if (edition === 'universal')
    return wrap([...backdrop, goggles(palette.frame, palette.glass, detail)], LABEL);
  return wrap(
    [
      founderGradient(`founder-lens-gradient-${theme}`, FOUNDER_GLASS[theme]),
      ...backdrop,
      ...founderLayers(theme, palette, detail),
    ],
    `${LABEL}, founder signature edition`,
  );
}

/**
 * The mark for the dashboard's masthead. Its colours are the page's own custom
 * properties, so it changes together with the theme.
 */
export function gogglesMarkInlineSvg(): string {
  return wrap(
    [goggles('var(--color-text)', 'var(--brand-glass)', 'small')],
    LABEL,
    ' focusable="false"',
  );
}
