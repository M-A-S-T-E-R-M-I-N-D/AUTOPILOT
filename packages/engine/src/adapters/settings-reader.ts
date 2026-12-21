// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { FileFingerprint, SettingsReader } from '../settings-watch.js';

/** The file-system calls the reader makes, so a test can fail any of them. */
export interface SettingsReaderFs {
  stat(path: string): { isFile(): boolean; isDirectory(): boolean };
  readdir(path: string): readonly string[];
  readFile(path: string): Uint8Array;
}

const NODE_FS: SettingsReaderFs = {
  stat: (path) => statSync(path),
  readdir: (path) => readdirSync(path),
  readFile: (path) => readFileSync(path),
};

/**
 * Folders below a watched path that the reader lists. A folder this deep is
 * named `too-deep` and not opened: a link back to a folder above it would
 * otherwise be followed for ever.
 */
export const SETTINGS_MAX_DEPTH = 12;

/**
 * Paths one snapshot looks at, across every watched path. Each one past it is
 * named `too-many` and not opened, so a planted tree of any size costs a
 * check at most this much.
 */
export const SETTINGS_MAX_ENTRIES = 10_000;

/**
 * Reads the watched settings under one root for the planted-settings watch
 * (`settings-watch.ts`, THREAT-MODEL T16), by their bytes: `sha256:<hex>` for
 * a file it read, `unreadable:<code>` for a path it could not stat, list or
 * read, `special` for anything neither file nor folder (never opened: a FIFO
 * would block), and `too-deep` or `too-many` past its limits. A path that
 * does not exist is not listed. Links are followed, as Claude Code follows
 * them when it loads the files.
 */
export class FsSettingsReader implements SettingsReader {
  private readonly fs: SettingsReaderFs;
  private readonly maxEntries: number;

  constructor(
    private readonly root: string,
    options: { readonly fs?: SettingsReaderFs; readonly maxEntries?: number } = {},
  ) {
    this.fs = options.fs ?? NODE_FS;
    this.maxEntries = options.maxEntries ?? SETTINGS_MAX_ENTRIES;
  }

  snapshot(paths: readonly string[], skip: readonly string[]): readonly FileFingerprint[] {
    const budget = { left: this.maxEntries };
    return paths.flatMap((path) => this.list(path, skip, 0, budget));
  }

  private list(
    path: string,
    skip: readonly string[],
    depth: number,
    budget: { left: number },
  ): FileFingerprint[] {
    if (skip.includes(path)) return [];
    if (budget.left <= 0) return [{ path, fingerprint: 'too-many' }];
    budget.left -= 1;
    const full = join(this.root, path);
    let entry: { isFile(): boolean; isDirectory(): boolean };
    try {
      entry = this.fs.stat(full);
    } catch (error) {
      const code = codeOf(error);
      return code === 'ENOENT' ? [] : [{ path, fingerprint: `unreadable:${code}` }];
    }
    if (entry.isFile()) return [{ path, fingerprint: this.hash(full) }];
    if (!entry.isDirectory()) return [{ path, fingerprint: 'special' }];
    if (depth >= SETTINGS_MAX_DEPTH) return [{ path, fingerprint: 'too-deep' }];
    let names: readonly string[];
    try {
      names = this.fs.readdir(full);
    } catch (error) {
      return [{ path, fingerprint: `unreadable:${codeOf(error)}` }];
    }
    return names.flatMap((name) => this.list(`${path}/${name}`, skip, depth + 1, budget));
  }

  private hash(full: string): string {
    try {
      return `sha256:${createHash('sha256').update(this.fs.readFile(full)).digest('hex')}`;
    } catch (error) {
      return `unreadable:${codeOf(error)}`;
    }
  }
}

function codeOf(error: unknown): string {
  return String((error as { code?: unknown }).code);
}
