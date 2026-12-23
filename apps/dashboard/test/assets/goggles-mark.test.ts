// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { gogglesMarkInlineSvg, gogglesMarkSvg } from '../../src/assets/goggles-mark.js';
import { PAD, PANE, SIDE, WHOLE } from '../../src/assets/goggles-geometry.js';

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('gogglesMarkSvg', () => {
  it('is a self-contained, accessible SVG', () => {
    const svg = gogglesMarkSvg();
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="AUTOPILOT — aviator goggles mark"');
    expect(svg).not.toMatch(/href|<script|<style/);
  });

  it('draws split glass, and mirrors one half so both sides stay the same', () => {
    const svg = gogglesMarkSvg();
    for (const shape of [PAD, PANE, SIDE]) expect(count(svg, shape)).toBe(2);
    expect(svg).not.toContain(WHOLE);
    expect(count(svg, 'matrix(-1 0 0 1 64 0)')).toBe(1);
  });

  it('draws one undivided glass a side at icon size, where the split would blur', () => {
    const svg = gogglesMarkSvg({ detail: 'small' });
    expect(count(svg, WHOLE)).toBe(2);
    expect(svg).not.toContain(PANE);
    expect(svg).not.toContain(SIDE);
  });

  it('paints cockpit green, bone and uranium glass on dark', () => {
    const svg = gogglesMarkSvg({ theme: 'dark' });
    for (const hex of ['#1c2a23', '#f0f1e6', '#c9d65b']) expect(svg).toContain(`fill="${hex}"`);
  });

  it('has its own light palette', () => {
    const svg = gogglesMarkSvg({ theme: 'light' });
    for (const hex of ['#dce4d8', '#17211b', '#a9b62e']) expect(svg).toContain(`fill="${hex}"`);
  });

  it('leaves the backdrop out for use on a page', () => {
    expect(gogglesMarkSvg()).toContain('<rect');
    expect(gogglesMarkSvg({ background: false })).not.toContain('<rect');
  });
});

describe('gogglesMarkSvg founder edition', () => {
  it('leaves the universal edition without gradient or glint', () => {
    expect(gogglesMarkSvg()).not.toMatch(/radialGradient|<line/);
  });

  it('keeps the shape and changes only the glass', () => {
    const svg = gogglesMarkSvg({ edition: 'founder' });
    expect(count(svg, PAD)).toBe(2);
    expect(count(svg, 'fill="url(#founder-lens-gradient-dark)"')).toBe(4);
    expect(svg).toContain('stop-color="#ffffff"');
    expect(svg).toContain('stop-color="#25baf2"');
  });

  it('adds one six-point glint (three strokes) to each side', () => {
    expect(count(gogglesMarkSvg({ edition: 'founder' }), '<line')).toBe(6);
  });

  it('says that it is the founder edition', () => {
    expect(gogglesMarkSvg({ edition: 'founder' })).toContain(
      'aria-label="AUTOPILOT — aviator goggles mark, founder signature edition"',
    );
  });

  it('names the gradient after the theme, so two exports on one page never collide', () => {
    const light = gogglesMarkSvg({ edition: 'founder', theme: 'light' });
    expect(light).toContain('founder-lens-gradient-light');
    expect(light).toContain('stop-color="#0063d7"');
  });
});

describe('gogglesMarkInlineSvg', () => {
  it('takes its colours from the page, so it follows the theme switcher', () => {
    const svg = gogglesMarkInlineSvg();
    expect(svg).not.toContain('<rect');
    expect(svg).toContain('var(--brand-glass)');
    expect(svg).toContain('var(--color-text)');
    expect(svg).not.toMatch(/#[0-9a-f]{6}/);
  });

  it('uses the small drawing, because the masthead shows it at 32 pixels', () => {
    expect(gogglesMarkInlineSvg()).toContain(WHOLE);
  });
});
