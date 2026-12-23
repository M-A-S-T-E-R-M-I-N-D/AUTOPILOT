// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { makeFsSnapshot, type FsSnapshot } from '../gate/snapshot.js';
import { CARD_PATH } from '../gate/workshop-card.js';
import { IGNORE_DIRS } from './ignore.js';

/** Root-level manifests whose CONTENT the detectors read. Skill cards are read
 *  too (workshop-card.ts); everything else is listed by path only, so a snapshot
 *  stays cheap. */
const READ_ROOT_FILES = new Set([
  'package.json',
  'pyproject.toml',
  'Cargo.toml',
  'go.mod',
  'setup.cfg',
  'tox.ini',
]);

const DEFAULT_MAX_DEPTH = 6;

export interface ReadFsSnapshotOptions {
  readonly maxDepth?: number;
}

const SKILLS = '.claude/skills';

/** Text as an editor saved it: Windows PowerShell writes UTF-16. */
function readText(path: string): string {
  const bytes = readFileSync(path);
  return bytes.toString(bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf16le' : 'utf8');
}

/**
 * Walk a real directory into a pure {@link FsSnapshot} (the impure edge of gate
 * detection). Read-only against the tree — it only ever reads, upholding the
 * "no repo touched before MYTH/LEGACY" DoD invariant.
 */
export function readFsSnapshot(root: string, options: ReadFsSnapshotOptions = {}): FsSnapshot {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const files: string[] = [];
  const contents: Record<string, string> = {};
  const skills = join(root, SKILLS);

  const walk = (dir: string, depth: number): void => {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        // A card counts whatever its folder is called, `build` and `reports` too.
        // Missed, a workshop would be judged as an ordinary folder.
        if (dir === skills || !IGNORE_DIRS.has(entry.name)) walk(join(dir, entry.name), depth + 1);
      } else if (entry.isFile()) {
        const rel = relative(root, join(dir, entry.name)).split(sep).join('/');
        files.push(rel);
        if (READ_ROOT_FILES.has(rel) || CARD_PATH.test(rel)) {
          try {
            contents[rel] = readText(join(dir, entry.name));
          } catch {
            /* unreadable manifest — leave absent */
          }
        }
      }
    }
  };

  walk(root, 0);
  files.sort();
  return makeFsSnapshot({ files, contents });
}
