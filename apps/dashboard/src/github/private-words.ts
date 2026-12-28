// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The person's own list of names and hosts that must never go out in a pull
 * request: one a line. `#` opens a remark at the start of a line or after a
 * space. It lies beside the database and stays on this computer. A finding
 * shows the word to its owner only.
 */

import { readFileSync } from 'node:fs';

/** Beside the database. */
export const PRIVATE_WORDS_FILE = 'private-words.txt';

/** The list is there and its letters cannot be told, so no word of it can be compared.
 *  The message is for a person and names no folder. */
export class PrivateWordsError extends Error {}

/** As Windows writes text: UTF-8, or UTF-16 with its mark in front. */
function decoded(bytes: Buffer): string {
  const mark = bytes.subarray(0, 2).toString('hex');
  const encoding = mark === 'fffe' ? 'utf-16le' : mark === 'feff' ? 'utf-16be' : 'utf-8';
  let text: string | null = null;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    // Said below, in words for a person.
  }
  if (text === null || text.includes('\0'))
    throw new PrivateWordsError(`${PRIVATE_WORDS_FILE} is not saved as UTF-8: save it so again`);
  return text;
}

/** The words, or null while there is no list. Any other failure is thrown: a
 *  list that exists and cannot be read must not pass for an empty one. */
export function readPrivateWords(path: string): readonly string[] | null {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  return decoded(bytes)
    .split(/\r?\n/)
    .map((line) => line.replace(/(?:^|\s)#.*$/, '').trim())
    .filter((line) => line !== '');
}
