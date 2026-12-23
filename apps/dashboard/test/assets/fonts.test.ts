// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { FONT_ROUTES, PRELOAD_FONT_PATHS, fontFaceCss } from '../../src/assets/fonts.js';

describe('FONT_ROUTES', () => {
  it('serves five different woff2 files, each decoded once', () => {
    const files = Object.values(FONT_ROUTES).map((render) => render());
    expect(new Set(files.map((file) => file.toString('base64'))).size).toBe(5);
    for (const file of files) expect(file.subarray(0, 4).toString('ascii')).toBe('wOF2');
    const render = FONT_ROUTES['/fonts/barlow-400.woff2']!;
    expect(render()).toBe(render());
  });

  it('serves every preloaded path, and does not preload Hebrew for everybody', () => {
    for (const path of PRELOAD_FONT_PATHS) expect(FONT_ROUTES[path]).toBeDefined();
    expect(PRELOAD_FONT_PATHS.join()).not.toContain('assistant');
  });
});

describe('fontFaceCss', () => {
  const css = fontFaceCss();

  it('names a rule for every served file and no other', () => {
    const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]);
    expect(urls).toEqual(Object.keys(FONT_ROUTES));
  });

  it('answers for weight 700 with the 600 file, so no browser fakes a bold', () => {
    expect(css).toMatch(
      /font-family: 'Barlow';\n {2}font-style: normal;\n {2}font-weight: 600 700;/,
    );
  });

  it('gives Hebrew to Assistant alone', () => {
    const hebrew = css.split('@font-face').filter((rule) => rule.includes('U+0590-05FF'));
    expect(hebrew).toHaveLength(1);
    expect(hebrew[0]).toContain("font-family: 'Assistant'");
  });

  it('can point at another folder, for pages the dashboard does not serve', () => {
    expect(fontFaceCss('')).toContain('src: url(barlow-400.woff2)');
  });

  it('never references a font service (same-origin only)', () => {
    expect(css).not.toMatch(/https?:/);
  });
});
