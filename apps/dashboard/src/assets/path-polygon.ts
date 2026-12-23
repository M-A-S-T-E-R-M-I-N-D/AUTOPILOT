// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Just enough geometry to paint the mark's paths into pixels without a drawing
 * library: a path becomes a list of points, and a row of pixels asks where it
 * crosses that outline.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Points per curve. An even number, and fine enough for a 1280-pixel card. */
const CURVE_STEPS = 24;
const ARGUMENTS: Readonly<Record<string, number>> = { M: 2, L: 2, Q: 4, Z: 0 };

function curve(from: Point, control: Point, to: Point): readonly Point[] {
  return Array.from({ length: CURVE_STEPS }, (_, i) => {
    const t = (i + 1) / CURVE_STEPS;
    const u = 1 - t;
    return {
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    };
  });
}

/** One closed outline with absolute M, L, Q and Z commands, as points. */
export function flattenPath(path: string): readonly Point[] {
  const commands = path.match(/[A-Za-z][^A-Za-z]*/g) ?? [];
  return commands.reduce<readonly Point[]>((points, command) => {
    const name = command.charAt(0);
    const numbers = (command.slice(1).match(/-?[\d.]+/g) ?? []).map(Number);
    if (numbers.length !== ARGUMENTS[name]) throw new Error(`cannot draw path part: ${command}`);
    if (name === 'Z') return points;
    const end = { x: numbers.at(-2)!, y: numbers.at(-1)! };
    const last = points.at(-1);
    if (name !== 'Q' || !last) return [...points, end];
    return [...points, ...curve(last, { x: numbers[0]!, y: numbers[1]! }, end)];
  }, []);
}

/** The x positions where the row at `y` crosses the outline, left to right. */
export function rowCrossings(outline: readonly Point[], y: number): readonly number[] {
  return outline
    .flatMap((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      // Half-open, so a corner that two edges share is counted once.
      if (a.y <= y === b.y <= y) return [];
      return [a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)];
    })
    .sort((p, q) => p - q);
}

/** Whether `x` lies inside the outline on a row with these crossings. */
export function isInside(crossings: readonly number[], x: number): boolean {
  return crossings.filter((at) => at <= x).length % 2 === 1;
}
