// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const HASH_LENGTH = 8;

/**
 * The slug of a folder whose plain slug belongs to another one: `work/api`
 * beside `old/api`, or any second name with no Latin letter, since `slugify`
 * turns each of those into `project`. Made from the full path, so the same
 * folder always gets the same one. NTFS ignores case, and so does this there.
 */
export function pathSlug(slug: string, rootPath: string): string {
  const path = resolve(rootPath);
  const spelled = process.platform === 'win32' ? path.toLowerCase() : path;
  return `${slug}-${createHash('sha256').update(spelled).digest('hex').slice(0, HASH_LENGTH)}`;
}
