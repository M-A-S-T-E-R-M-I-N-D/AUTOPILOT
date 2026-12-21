// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  FsSettingsReader,
  SETTINGS_MAX_DEPTH,
  SETTINGS_MAX_ENTRIES,
  type SettingsReaderFs,
} from '../../src/adapters/settings-reader.js';
import type { FileFingerprint } from '../../src/settings-watch.js';

/** SHA-256 of the three bytes "abc" (FIPS 180-2, appendix B.1). */
const SHA256_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

const byPath = (files: readonly FileFingerprint[]): FileFingerprint[] =>
  [...files].sort((a, b) => (a.path < b.path ? -1 : 1));

describe('FsSettingsReader — every watched file under the flight root, by its bytes', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ap-settings-reader-'));
    mkdirSync(join(root, '.claude'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('fingerprints a file by the SHA-256 of its bytes, under its root-relative path', () => {
    writeFileSync(join(root, '.claude', 'settings.json'), 'abc');
    expect(new FsSettingsReader(root).snapshot(['.claude'], [])).toEqual([
      { path: '.claude/settings.json', fingerprint: `sha256:${SHA256_ABC}` },
    ]);
  });

  it('lists every file in every folder below, joined with /, and a watched path that is a file', () => {
    mkdirSync(join(root, '.claude', 'skills', 'deploy'), { recursive: true });
    writeFileSync(join(root, '.claude', 'skills', 'deploy', 'SKILL.md'), 'abc');
    writeFileSync(join(root, '.claude', 'settings.json'), 'abc');
    writeFileSync(join(root, '.mcp.json'), 'abc');
    expect(byPath(new FsSettingsReader(root).snapshot(['.claude', '.mcp.json'], []))).toEqual([
      { path: '.claude/settings.json', fingerprint: `sha256:${SHA256_ABC}` },
      { path: '.claude/skills/deploy/SKILL.md', fingerprint: `sha256:${SHA256_ABC}` },
      { path: '.mcp.json', fingerprint: `sha256:${SHA256_ABC}` },
    ]);
  });

  it('reads the same bytes the same way, and one changed byte differently', () => {
    const settings = join(root, '.claude', 'settings.json');
    const reader = new FsSettingsReader(root);
    writeFileSync(settings, '{"env":{}}');
    const before = reader.snapshot(['.claude'], []);
    expect(reader.snapshot(['.claude'], [])).toEqual(before);
    writeFileSync(settings, '{"env":{"A":"1"}}');
    expect(reader.snapshot(['.claude'], [])).not.toEqual(before);
  });

  it('lists nothing for a watched path that does not exist', () => {
    expect(new FsSettingsReader(root).snapshot(['.mcp.json', '.claude'], [])).toEqual([]);
  });

  it('lists nothing at or under a skipped path, and everything beside it', () => {
    mkdirSync(join(root, '.claude', 'worktrees', 'feature'), { recursive: true });
    writeFileSync(join(root, '.claude', 'worktrees', 'feature', 'big.ts'), 'abc');
    writeFileSync(join(root, '.claude', 'settings.json'), 'abc');
    expect(new FsSettingsReader(root).snapshot(['.claude'], ['.claude/worktrees'])).toEqual([
      { path: '.claude/settings.json', fingerprint: `sha256:${SHA256_ABC}` },
    ]);
  });

  it('follows a link as Claude Code does, and a link back to itself ends at the depth cap', () => {
    writeFileSync(join(root, '.claude', 'settings.json'), 'abc');
    // A junction needs no privilege on Windows; elsewhere the type is ignored.
    symlinkSync(join(root, '.claude'), join(root, '.claude', 'loop'), 'junction');
    const listed = new FsSettingsReader(root).snapshot(['.claude'], []);
    const deepest = `.claude${'/loop'.repeat(SETTINGS_MAX_DEPTH)}`;
    expect(listed).toContainEqual({ path: deepest, fingerprint: 'too-deep' });
    expect(listed).toContainEqual({
      path: '.claude/loop/settings.json',
      fingerprint: `sha256:${SHA256_ABC}`,
    });
  });
});

/** A file system in memory: folders map names to children, files hold bytes. */
type FakeNode =
  | { readonly kind: 'dir'; readonly children: Record<string, FakeNode> }
  | {
      readonly kind: 'file' | 'special';
    };

function fakeFs(
  tree: Record<string, FakeNode>,
  failures: { stat?: string; readdir?: string; readFile?: string } = {},
): SettingsReaderFs & { readonly reads: string[] } {
  const reads: string[] = [];
  const nodeAt = (path: string): FakeNode | undefined => {
    const [first, ...rest] = path.replaceAll('\\', '/').split('/').slice(1); // drop the root
    let node: FakeNode | undefined = first === undefined ? undefined : tree[first];
    for (const name of rest) node = node?.kind === 'dir' ? node.children[name] : undefined;
    return node;
  };
  const fail = (code: string): never => {
    throw Object.assign(new Error(code), { code });
  };
  return {
    reads,
    stat: (path) => {
      if (failures.stat !== undefined) fail(failures.stat);
      const node = nodeAt(path) ?? fail('ENOENT');
      return { isFile: () => node.kind === 'file', isDirectory: () => node.kind === 'dir' };
    },
    readdir: (path) => {
      if (failures.readdir !== undefined) fail(failures.readdir);
      const node = nodeAt(path);
      return node?.kind === 'dir' ? Object.keys(node.children) : fail('ENOTDIR');
    },
    readFile: (path) => {
      reads.push(path);
      if (failures.readFile !== undefined) fail(failures.readFile);
      return new TextEncoder().encode('abc');
    },
  };
}

const dir = (children: Record<string, FakeNode>): FakeNode => ({ kind: 'dir', children });
const FILE: FakeNode = { kind: 'file' };

describe('FsSettingsReader — what it cannot read, it names, and it never blocks or runs away', () => {
  it('calls anything neither file nor folder special and never opens it (a FIFO would block)', () => {
    const fs = fakeFs({ '.claude': dir({ 'settings.json': { kind: 'special' } }) });
    expect(new FsSettingsReader('R', { fs }).snapshot(['.claude'], [])).toEqual([
      { path: '.claude/settings.json', fingerprint: 'special' },
    ]);
    expect(fs.reads).toEqual([]);
  });

  it('names a path it cannot stat with the reason, never as absent', () => {
    const fs = fakeFs({ '.claude': dir({}) }, { stat: 'EACCES' });
    expect(new FsSettingsReader('R', { fs }).snapshot(['.claude'], [])).toEqual([
      { path: '.claude', fingerprint: 'unreadable:EACCES' },
    ]);
  });

  it('names a folder it cannot list with the reason', () => {
    const fs = fakeFs({ '.claude': dir({ 'settings.json': FILE }) }, { readdir: 'EPERM' });
    expect(new FsSettingsReader('R', { fs }).snapshot(['.claude'], [])).toEqual([
      { path: '.claude', fingerprint: 'unreadable:EPERM' },
    ]);
  });

  it('names a file it cannot read with the reason, never as a hash', () => {
    const fs = fakeFs({ '.claude': dir({ 'settings.json': FILE }) }, { readFile: 'EBUSY' });
    expect(new FsSettingsReader('R', { fs }).snapshot(['.claude'], [])).toEqual([
      { path: '.claude/settings.json', fingerprint: 'unreadable:EBUSY' },
    ]);
  });

  /** `.claude/d/…/d` with `levels` folders named d, settings.json in the innermost. */
  const nested = (levels: number): SettingsReaderFs & { readonly reads: string[] } => {
    let node: FakeNode = dir({ 'settings.json': FILE });
    for (let level = 0; level < levels; level += 1) node = dir({ d: node });
    return fakeFs({ '.claude': node });
  };
  const at = (levels: number): string => `.claude${'/d'.repeat(levels)}`;

  it(`lists folders ${SETTINGS_MAX_DEPTH - 1} below a watched path, files in them included`, () => {
    expect(
      new FsSettingsReader('R', { fs: nested(SETTINGS_MAX_DEPTH - 1) }).snapshot(['.claude'], []),
    ).toEqual([
      {
        path: `${at(SETTINGS_MAX_DEPTH - 1)}/settings.json`,
        fingerprint: `sha256:${SHA256_ABC}`,
      },
    ]);
  });

  it(`names a folder ${SETTINGS_MAX_DEPTH} below a watched path too-deep and lists it no further`, () => {
    const fs = nested(SETTINGS_MAX_DEPTH);
    expect(new FsSettingsReader('R', { fs }).snapshot(['.claude'], [])).toEqual([
      { path: at(SETTINGS_MAX_DEPTH), fingerprint: 'too-deep' },
    ]);
    expect(fs.reads).toEqual([]);
  });

  it('stops after its entry budget and names every path past it too-many, unread', () => {
    const fs = fakeFs({ '.claude': dir({ a: FILE, b: FILE, c: FILE, d: FILE }) });
    const listed = new FsSettingsReader('R', { fs, maxEntries: 3 }).snapshot(['.claude'], []);
    // The budget counts every path looked at: .claude itself, then a and b.
    expect(listed).toEqual([
      { path: '.claude/a', fingerprint: `sha256:${SHA256_ABC}` },
      { path: '.claude/b', fingerprint: `sha256:${SHA256_ABC}` },
      { path: '.claude/c', fingerprint: 'too-many' },
      { path: '.claude/d', fingerprint: 'too-many' },
    ]);
    expect(fs.reads).toHaveLength(2);
  });

  it('shares one budget across every watched path in a snapshot', () => {
    const fs = fakeFs({ '.claude': dir({ a: FILE }), '.mcp.json': FILE });
    expect(
      new FsSettingsReader('R', { fs, maxEntries: 2 }).snapshot(['.claude', '.mcp.json'], []),
    ).toEqual([
      { path: '.claude/a', fingerprint: `sha256:${SHA256_ABC}` },
      { path: '.mcp.json', fingerprint: 'too-many' },
    ]);
  });

  it(`budgets ${SETTINGS_MAX_ENTRIES} paths by default`, () => {
    const many: Record<string, FakeNode> = {};
    for (let i = 0; i < SETTINGS_MAX_ENTRIES; i += 1) many[`f${i}`] = FILE;
    const listed = new FsSettingsReader('R', { fs: fakeFs({ '.claude': dir(many) }) }).snapshot(
      ['.claude'],
      [],
    );
    // .claude takes one entry, so the last of its files is the first past the budget.
    expect(listed.filter((entry) => entry.fingerprint === 'too-many')).toEqual([
      { path: `.claude/f${SETTINGS_MAX_ENTRIES - 1}`, fingerprint: 'too-many' },
    ]);
  });
});
