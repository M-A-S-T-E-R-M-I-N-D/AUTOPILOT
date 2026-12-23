// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { MARK_PALETTE } from './brand-colors.js';
import {
  CORNER_RATIO,
  PAD,
  SMALL_MAX_PX,
  STRAP_BOTTOM,
  STRAP_TOP,
  VIEWBOX,
  glassPaths,
} from './goggles-geometry.js';
import { gogglesMarkSvg } from './goggles-mark.js';
import { flattenPath, isInside, rowCrossings, type Point } from './path-polygon.js';
import { encodeIco, encodePng, encodePngRect } from './png.js';

/**
 * The mark as PNG and ICO files: favicon, app icons, avatar and social card.
 * The shape comes from `goggles-geometry.ts` and the colours from
 * `brand-colors.ts`, the same two sources as the SVG.
 */

type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const TILE = rgb(MARK_PALETTE.dark.tile);
const FRAME = rgb(MARK_PALETTE.dark.frame);
const GLASS = rgb(MARK_PALETTE.dark.glass);

/** Samples per pixel along each axis; their average gives smooth edges. */
const SUPERSAMPLE = 4;

/** Signed distance to a centered rounded square (Inigo Quilez's formula); <= 0 is inside. */
function roundedSquareSdf(x: number, y: number, size: number, radius: number): number {
  const half = size / 2;
  const qx = Math.abs(x - half) - (half - radius);
  const qy = Math.abs(y - half) - (half - radius);
  const outsideX = Math.max(qx, 0);
  const outsideY = Math.max(qy, 0);
  return (
    Math.sqrt(outsideX * outsideX + outsideY * outsideY) + Math.min(Math.max(qx, qy), 0) - radius
  );
}

/** For one row of samples: gives the mark's colour at `x`, in canvas units. */
function rowPainter(pad: readonly Point[], glass: readonly (readonly Point[])[], y: number) {
  const padRow = rowCrossings(pad, y);
  const glassRows = glass.map((outline) => rowCrossings(outline, y));
  return (x: number): Rgb => {
    // Only the right half is drawn; the left half reads its mirror image.
    const right = Math.max(x, VIEWBOX - x);
    if (glassRows.some((row) => isInside(row, right))) return GLASS;
    return isInside(padRow, right) ? FRAME : TILE;
  };
}

/** The mark on its tile, `size` x `size`, as straight RGBA with clear corners. */
export function renderIconPixels(size: number): Uint8Array {
  const pad = flattenPath(PAD);
  const glass = glassPaths(size <= SMALL_MAX_PX ? 'small' : 'full').map(flattenPath);
  const samples = size * SUPERSAMPLE;
  const toCanvas = VIEWBOX / samples;
  // Running totals per pixel: red, green, blue, and how many samples hit the tile.
  const totals = new Float64Array(size * size * 4);
  for (let row = 0; row < samples; row += 1) {
    const y = (row + 0.5) * toCanvas;
    const paint = rowPainter(pad, glass, y);
    for (let column = 0; column < samples; column += 1) {
      const x = (column + 0.5) * toCanvas;
      if (roundedSquareSdf(x, y, VIEWBOX, VIEWBOX * CORNER_RATIO) > 0) continue;
      const i = (Math.floor(row / SUPERSAMPLE) * size + Math.floor(column / SUPERSAMPLE)) * 4;
      const colour = paint(x);
      for (let channel = 0; channel < 3; channel += 1) totals[i + channel]! += colour[channel]!;
      totals[i + 3]! += 1;
    }
  }
  return averaged(totals);
}

function averaged(totals: Float64Array): Uint8Array {
  return Uint8Array.from(totals, (total, i) => {
    const hits = totals[i - (i % 4) + 3]!;
    if (i % 4 === 3) return Math.round((total / SUPERSAMPLE ** 2) * 255);
    return hits === 0 ? 0 : Math.round(total / hits);
  });
}

const pngCache = new Map<number, Buffer>();

/** Memoized PNG render — the mark never changes, so repeat favicon fetches don't re-rasterize. */
export function renderIconPng(size: number): Buffer {
  const cached = pngCache.get(size);
  if (cached) return cached;
  const png = encodePng(size, renderIconPixels(size));
  pngCache.set(size, png);
  return png;
}

let icoCache: Buffer | undefined;

/** The classic favicon.ico, multi-resolution (16/32/48) for legacy chrome that ignores SVG icons. */
export function renderFaviconIco(): Buffer {
  if (!icoCache) {
    icoCache = encodeIco([16, 32, 48].map((size) => ({ size, png: renderIconPng(size) })));
  }
  return icoCache;
}

/** The favicon as SVG. Browsers show it at 16 to 32 pixels, so it is the small drawing. */
export function faviconSvg(): string {
  return gogglesMarkSvg({ detail: 'small' });
}

/**
 * The avatar and the social card for the GitHub repository. `pnpm brand:export`
 * writes them into docs/brand/, and a test compares those files with this code.
 * Uploading them is the owner's own step.
 */
export const AVATAR_SIZE = 512;
export const SOCIAL_PREVIEW_WIDTH = 1280;
export const SOCIAL_PREVIEW_HEIGHT = 640;
/** Eight pixels per drawing unit, so the strap meets the card on whole pixels. */
export const SOCIAL_PREVIEW_MARK_SIZE = 512;

/** Avatar-sized favicon render — GitHub crops profile/org pictures to a circle, and the strap still reaches the circle's edge. */
export function renderAvatarPng(): Buffer {
  return renderIconPng(AVATAR_SIZE);
}

/**
 * Paints an opaque `sprite` (its own alpha-blended edges) onto `canvas` at
 * `(offsetX, offsetY)` — used to center the square goggles-mark tile inside
 * the wider 2:1 social-preview canvas without re-deriving the mark's SDF
 * geometry for a second, rectangular composition.
 */
function compositeOnto(
  canvas: Uint8Array,
  canvasWidth: number,
  sprite: Uint8Array,
  spriteSize: number,
  offsetX: number,
  offsetY: number,
): void {
  for (let sy = 0; sy < spriteSize; sy += 1) {
    for (let sx = 0; sx < spriteSize; sx += 1) {
      const si = (sy * spriteSize + sx) * 4;
      const alpha = sprite[si + 3]! / 255;
      if (alpha === 0) continue;
      const ci = ((offsetY + sy) * canvasWidth + (offsetX + sx)) * 4;
      canvas[ci] = Math.round(sprite[si]! * alpha + canvas[ci]! * (1 - alpha));
      canvas[ci + 1] = Math.round(sprite[si + 1]! * alpha + canvas[ci + 1]! * (1 - alpha));
      canvas[ci + 2] = Math.round(sprite[si + 2]! * alpha + canvas[ci + 2]! * (1 - alpha));
      canvas[ci + 3] = 255;
    }
  }
}

/** Whether a card row lies on the strap, which runs on past the mark to both edges. */
function isStrapRow(row: number, markTop: number): boolean {
  const y = ((row + 0.5 - markTop) / SOCIAL_PREVIEW_MARK_SIZE) * VIEWBOX;
  return y >= STRAP_TOP && y <= STRAP_BOTTOM;
}

/**
 * The 1280x640 card (the 2:1 shape GitHub recommends): the goggles in the
 * middle, their strap running to both edges. No text, because the link preview
 * shows the project's name next to it.
 */
export function renderSocialPreviewPixels(): Uint8Array {
  const markLeft = Math.round((SOCIAL_PREVIEW_WIDTH - SOCIAL_PREVIEW_MARK_SIZE) / 2);
  const markTop = Math.round((SOCIAL_PREVIEW_HEIGHT - SOCIAL_PREVIEW_MARK_SIZE) / 2);
  const canvas = new Uint8Array(SOCIAL_PREVIEW_WIDTH * SOCIAL_PREVIEW_HEIGHT * 4);
  for (let row = 0; row < SOCIAL_PREVIEW_HEIGHT; row += 1) {
    const colour = [...(isStrapRow(row, markTop) ? FRAME : TILE), 255];
    for (let column = 0; column < SOCIAL_PREVIEW_WIDTH; column += 1)
      canvas.set(colour, (row * SOCIAL_PREVIEW_WIDTH + column) * 4);
  }
  const mark = renderIconPixels(SOCIAL_PREVIEW_MARK_SIZE);
  compositeOnto(canvas, SOCIAL_PREVIEW_WIDTH, mark, SOCIAL_PREVIEW_MARK_SIZE, markLeft, markTop);
  return canvas;
}

let socialPreviewCache: Buffer | undefined;

/** Memoized PNG render — the card never changes, so repeat generations don't re-rasterize. */
export function renderSocialPreviewPng(): Buffer {
  if (!socialPreviewCache) {
    socialPreviewCache = encodePngRect(
      SOCIAL_PREVIEW_WIDTH,
      SOCIAL_PREVIEW_HEIGHT,
      renderSocialPreviewPixels(),
    );
  }
  return socialPreviewCache;
}

/** Web app manifest (PWA install metadata) — served at /manifest.webmanifest. */
export function webManifest(): string {
  return JSON.stringify(
    {
      name: 'AUTOPILOT',
      short_name: 'AUTOPILOT',
      description: 'AUTOPILOT dashboard — fleet control for autonomous engineering flights.',
      start_url: '/',
      display: 'standalone',
      background_color: MARK_PALETTE.dark.tile,
      theme_color: MARK_PALETTE.dark.tile,
      icons: [
        { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    },
    null,
    2,
  );
}
