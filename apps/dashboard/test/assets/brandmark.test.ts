// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  AVATAR_SIZE,
  SOCIAL_PREVIEW_HEIGHT,
  SOCIAL_PREVIEW_MARK_SIZE,
  SOCIAL_PREVIEW_WIDTH,
  faviconSvg,
  renderAvatarPng,
  renderFaviconIco,
  renderIconPixels,
  renderIconPng,
  renderSocialPreviewPixels,
  renderSocialPreviewPng,
  webManifest,
} from '../../src/assets/brandmark.js';
import { VIEWBOX } from '../../src/assets/goggles-geometry.js';

const FRAME = { r: 0xf0, g: 0xf1, b: 0xe6, a: 255 };
const GLASS = { r: 0xc9, g: 0xd6, b: 0x5b, a: 255 };
const TILE = { r: 0x1c, g: 0x2a, b: 0x23, a: 255 };

/** Reads the pixel that covers a point of the 64-unit drawing. */
function sampler(pixels: Uint8Array, width: number, size: number, left = 0, top = 0) {
  return (x: number, y: number) => {
    const px = left + Math.floor((x / VIEWBOX) * size);
    const py = top + Math.floor((y / VIEWBOX) * size);
    const i = (py * width + px) * 4;
    return { r: pixels[i]!, g: pixels[i + 1]!, b: pixels[i + 2]!, a: pixels[i + 3]! };
  };
}

describe('renderIconPixels', () => {
  it('produces one RGBA pixel per grid cell', () => {
    expect(renderIconPixels(16).length).toBe(16 * 16 * 4);
  });

  it('paints glass, frame and tile where the drawing has them, and leaves the corners clear', () => {
    const at = sampler(renderIconPixels(256), 256, 256);
    expect(at(43, 32)).toEqual(GLASS);
    expect(at(21, 32)).toEqual(GLASS);
    expect(at(32, 30)).toEqual(FRAME); // over the nose
    expect(at(62, 30)).toEqual(FRAME); // strap
    expect(at(32, 56)).toEqual(TILE);
    expect(at(0, 0).a).toBe(0);
  });

  it('splits the glass when there is room, and not at icon size', () => {
    const split = [49.6, 30] as const;
    expect(sampler(renderIconPixels(256), 256, 256)(...split)).toEqual(FRAME);
    expect(sampler(renderIconPixels(48), 48, 48)(...split)).toEqual(GLASS);
  });

  it('is the same on both sides', () => {
    const size = 32;
    const px = renderIconPixels(size);
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size / 2; x += 1) {
        const left = (y * size + x) * 4;
        const right = (y * size + size - 1 - x) * 4;
        expect([...px.subarray(left, left + 4)]).toEqual([...px.subarray(right, right + 4)]);
      }
  });

  it.each([
    ['the glass', 46, 30, GLASS],
    ['the strap', 62, 29, FRAME],
    ['the nose bridge', 33, 29, FRAME],
    ['the pad above the glass', 46, 19, FRAME],
  ])('keeps %s solid at a true 16px', (_part, x, y, colour) => {
    expect(sampler(renderIconPixels(16), 16, 16)(x, y)).toEqual(colour);
  });
});

describe('renderIconPng / renderFaviconIco', () => {
  it('renders a real PNG (magic bytes) at the requested size, memoized across calls', () => {
    const a = renderIconPng(48);
    const b = renderIconPng(48);
    expect(a.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(a).toBe(b); // memoized, not just equal
  });

  it('builds a favicon.ico with the classic 16/32/48 sizes', () => {
    const ico = renderFaviconIco();
    expect(ico.readUInt16LE(2)).toBe(1); // ICO type
    expect(ico.readUInt16LE(4)).toBe(3); // three sizes
  });
});

describe('faviconSvg', () => {
  it('is the goggles mark — the ONE source SVG (epic 0008 slice 2)', () => {
    const svg = faviconSvg();
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('#c9d65b'); // glass
    expect(svg).toContain('aria-label="AUTOPILOT — aviator goggles mark"');
  });
});

describe('renderAvatarPng', () => {
  it('renders a square PNG at AVATAR_SIZE', () => {
    const png = renderAvatarPng();
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(png.readUInt32BE(16)).toBe(AVATAR_SIZE);
    expect(png.readUInt32BE(20)).toBe(AVATAR_SIZE);
  });
});

describe('renderSocialPreviewPixels / renderSocialPreviewPng', () => {
  it('produces one RGBA pixel per grid cell at the 1280x640 card size', () => {
    expect(renderSocialPreviewPixels().length).toBe(
      SOCIAL_PREVIEW_WIDTH * SOCIAL_PREVIEW_HEIGHT * 4,
    );
  });

  it('centers the goggles and runs their strap to both edges of the card', () => {
    const left = (SOCIAL_PREVIEW_WIDTH - SOCIAL_PREVIEW_MARK_SIZE) / 2;
    const top = (SOCIAL_PREVIEW_HEIGHT - SOCIAL_PREVIEW_MARK_SIZE) / 2;
    const at = sampler(
      renderSocialPreviewPixels(),
      SOCIAL_PREVIEW_WIDTH,
      SOCIAL_PREVIEW_MARK_SIZE,
      left,
      top,
    );
    const edge = (left / SOCIAL_PREVIEW_MARK_SIZE) * VIEWBOX;
    expect(at(43, 32)).toEqual(GLASS);
    expect(at(21, 32)).toEqual(GLASS);
    expect(at(-edge, 30)).toEqual(FRAME);
    expect(at(-0.5, 30)).toEqual(FRAME); // no gap where the strap leaves the mark
    expect(at(64.5, 30)).toEqual(FRAME);
    expect(at(64 + edge - 0.5, 30)).toEqual(FRAME);
    expect(at(-edge, 2)).toEqual(TILE); // opaque, no rounded corners
  });

  it('renders a real PNG at the exact 1280x640 dimensions, memoized across calls', () => {
    const a = renderSocialPreviewPng();
    const b = renderSocialPreviewPng();
    expect(a.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(a.readUInt32BE(16)).toBe(SOCIAL_PREVIEW_WIDTH);
    expect(a.readUInt32BE(20)).toBe(SOCIAL_PREVIEW_HEIGHT);
    expect(a).toBe(b); // memoized, not just equal
  });
});

describe('webManifest', () => {
  it('declares the app identity and every icon route this router serves', () => {
    const manifest = JSON.parse(webManifest());
    expect(manifest.name).toBe('AUTOPILOT');
    expect(manifest.short_name).toBe('AUTOPILOT');
    const srcs = manifest.icons.map((i: { src: string }) => i.src);
    expect(srcs).toEqual(['/favicon.svg', '/icon-192.png', '/icon-512.png']);
  });
});
