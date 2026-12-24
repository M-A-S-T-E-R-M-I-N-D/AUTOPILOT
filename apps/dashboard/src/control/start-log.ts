// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What the server said last, for the person who waits for it to start.
 * Reads only what THIS start wrote: the log file grows over many runs, and an
 * old error would send the person after the wrong problem.
 */

import { readFileSync, statSync } from 'node:fs';

const LONGEST_LINE = 300;
/** Lines Node prints around an error that say nothing to a person. */
const NOISE = [
  /^at /, // the stack
  /^Node\.js v/,
  /^node:/,
  /^throw /,
  /^[\s^{}[\]()]*$/,
  /^[\w$]+: .*,$/, // the fields of the error object
  /^[\w$]+: ('[^']*'|\d+)$/, // its last field
];
const ERROR_LINE = /^[\w$.]*Error( \[\w+\])?: /;

export function lastUsefulLine(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => !NOISE.some((noise) => noise.test(line)));
  const line = lines.filter((candidate) => ERROR_LINE.test(candidate)).at(-1) ?? lines.at(-1);
  return line === undefined ? null : line.slice(0, LONGEST_LINE);
}

/** Call before the start; the function it returns gives the last useful line since. */
export function watchLog(path: string): () => string | null {
  const before = statSync(path, { throwIfNoEntry: false })?.size ?? 0;
  return () => {
    try {
      return lastUsefulLine(readFileSync(path).subarray(before).toString('utf8'));
    } catch {
      return null; // no log: the caller still names where it would be
    }
  };
}
