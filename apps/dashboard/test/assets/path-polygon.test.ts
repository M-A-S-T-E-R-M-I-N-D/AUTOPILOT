// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { flattenPath, isInside, rowCrossings } from '../../src/assets/path-polygon.js';

const SQUARE = 'M2 2 L10 2 L10 10 L2 10 Z';

describe('flattenPath', () => {
  it('keeps straight corners exactly as written', () => {
    expect(flattenPath(SQUARE)).toEqual([
      { x: 2, y: 2 },
      { x: 10, y: 2 },
      { x: 10, y: 10 },
      { x: 2, y: 10 },
    ]);
  });

  it('turns a curve into points that lie on it and end where it ends', () => {
    const points = flattenPath('M0 0 Q10 0 10 10 Z');
    expect(points.length).toBeGreaterThan(8);
    expect(points.at(-1)).toEqual({ x: 10, y: 10 });
    // The middle of this quadratic curve is (7.5, 2.5).
    expect(points.some((p) => Math.hypot(p.x - 7.5, p.y - 2.5) < 1e-9)).toBe(true);
  });

  it('refuses a command it cannot draw instead of dropping it', () => {
    expect(() => flattenPath('M0 0 C1 1 2 2 3 3 Z')).toThrow(/path/);
    expect(() => flattenPath('M0 0 L5 Z')).toThrow(/path/);
  });
});

describe('rowCrossings / isInside', () => {
  it('finds where a row enters and leaves the shape', () => {
    const row = rowCrossings(flattenPath(SQUARE), 5);
    expect(row).toEqual([2, 10]);
    expect(isInside(row, 1)).toBe(false);
    expect(isInside(row, 5)).toBe(true);
    expect(isInside(row, 11)).toBe(false);
  });

  it('is empty for a row that misses the shape', () => {
    expect(rowCrossings(flattenPath(SQUARE), 20)).toEqual([]);
  });

  it('counts a corner once, so a row through it does not leak', () => {
    const diamond = flattenPath('M5 0 L10 5 L5 10 L0 5 Z');
    expect(rowCrossings(diamond, 5)).toEqual([0, 10]);
  });
});
