// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  describeGitStateChange,
  describeUnreadableGitState,
  hookFolders,
  snapshotGitConfig,
} from '../src/git-state-watch.js';
import { changedPaths } from '../src/settings-watch.js';
import { ENGINE_GIT_PINS } from '../src/git-pins.js';

/** `git config --list --show-scope -z` as git prints it: scope NUL key LF value NUL. */
function listing(...entries: readonly (readonly [string, string, string | null])[]): string {
  return entries
    .map(([scope, key, value]) => `${scope}\0${value === null ? key : `${key}\n${value}`}\0`)
    .join('');
}

const slash = (path: string): string => path.split('\\').join('/');

describe('snapshotGitConfig', () => {
  it('names each entry by key and scope, and fingerprints its value', () => {
    const snapshot = snapshotGitConfig(
      listing(['local', 'core.fsmonitor', '/opt/x/watch.sh'], ['global', 'user.name', 'someone']),
    );
    expect(snapshot.map((entry) => entry.path)).toEqual([
      'git config core.fsmonitor (local)',
      'git config user.name (global)',
    ]);
    for (const entry of snapshot) expect(entry.fingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it('fingerprints the values of one key and scope, and only those', () => {
    const [entry] = snapshotGitConfig(listing(['local', 'core.fsmonitor', '/opt/x/watch.sh']));
    const hash = createHash('sha256')
      .update(JSON.stringify(['/opt/x/watch.sh']))
      .digest('hex');
    expect(entry?.fingerprint).toBe(`sha256:${hash}`);
  });

  it('splits an entry at its first newline, even one at the start', () => {
    expect(snapshotGitConfig(listing(['local', '', 'x'])).map((entry) => entry.path)).toEqual([
      'git config  (local)',
    ]);
  });

  it('never shows a value: a config value can carry a token', () => {
    // Split so the secret scan's own url-embedded-credentials rule does not
    // read this deliberately fake token as a real one (as secret-scan.test.ts does).
    const secret = 'https://user' + ':ghp_abcdef0123456789@example.invalid/repo.git';
    const text = JSON.stringify(snapshotGitConfig(listing(['local', 'remote.origin.url', secret])));
    expect(text).not.toContain('ghp_abcdef0123456789');
    expect(text).not.toContain('example.invalid');
  });

  it('reads a changed value, an added key and a removed one as changes, and nothing else', () => {
    const before = snapshotGitConfig(
      listing(['local', 'core.bare', 'false'], ['local', 'alias.st', 'status']),
    );
    const after = snapshotGitConfig(
      listing(['local', 'core.bare', 'false'], ['local', 'core.fsmonitor', '/x/run.sh']),
    );
    expect(changedPaths(before, after)).toEqual([
      'git config alias.st (local)',
      'git config core.fsmonitor (local)',
    ]);
    expect(changedPaths(before, before)).toEqual([]);
  });

  it('keeps the same key in two scopes apart', () => {
    const snapshot = snapshotGitConfig(
      listing(['global', 'core.hookspath', '/a'], ['local', 'core.hookspath', '/a']),
    );
    expect(snapshot.map((entry) => entry.path)).toEqual([
      'git config core.hookspath (global)',
      'git config core.hookspath (local)',
    ]);
  });

  it('fingerprints a key with several values over all of them, in order', () => {
    const ab = snapshotGitConfig(
      listing(['local', 'include.path', 'a'], ['local', 'include.path', 'b']),
    );
    const ba = snapshotGitConfig(
      listing(['local', 'include.path', 'b'], ['local', 'include.path', 'a']),
    );
    const abc = snapshotGitConfig(
      listing(
        ['local', 'include.path', 'a'],
        ['local', 'include.path', 'b'],
        ['local', 'include.path', 'c'],
      ),
    );
    expect(ab).toHaveLength(1);
    expect(changedPaths(ab, ba)).toEqual(['git config include.path (local)']);
    expect(changedPaths(ab, abc)).toEqual(['git config include.path (local)']);
  });

  it('tells a key with no value (git reads it as true) from an empty one', () => {
    const bare = snapshotGitConfig(listing(['local', 'core.bare', null]));
    const empty = snapshotGitConfig(listing(['local', 'core.bare', '']));
    expect(bare.map((entry) => entry.path)).toEqual(['git config core.bare (local)']);
    expect(changedPaths(bare, empty)).toEqual(['git config core.bare (local)']);
  });

  it("leaves out the command scope: the engine's own pins, set per command", () => {
    expect(
      snapshotGitConfig(
        listing(['command', 'core.hookspath', '/x'], ['command', 'core.fsmonitor', 'false']),
      ),
    ).toEqual([]);
  });

  it('leaves out what an ordinary flight writes: rerere at each sync, and git-lfs bookkeeping', () => {
    expect(
      snapshotGitConfig(
        listing(
          ['local', 'rerere.enabled', 'true'],
          ['local', 'rerere.autoupdate', 'true'],
          ['local', 'lfs.repositoryformatversion', '0'],
          ['local', 'lfs.https://example.invalid/repo.git/info/lfs.access', 'basic'],
        ),
      ),
    ).toEqual([]);
  });

  it('leaves out only those keys: one that merely starts or ends like them stays watched', () => {
    const kept = snapshotGitConfig(
      listing(
        ['local', 'rerere.enabledx', '1'],
        ['local', 'xrerere.enabled', '1'],
        ['local', 'lfs.repositoryformatversionx', '1'],
        ['local', 'xlfs.repositoryformatversion', '1'],
        ['local', 'lfs.url', 'https://example.invalid/lfs'],
        ['local', 'lfs.customtransfer.x.path', '/x/agent'],
        ['local', 'lfs.x.accessx', '1'],
        ['local', 'xlfs.x.access', '1'],
        ['local', 'lfs.access', 'basic'],
      ),
    );
    expect(kept.map((entry) => entry.path)).toEqual([
      'git config lfs.access (local)',
      'git config lfs.customtransfer.x.path (local)',
      'git config lfs.repositoryformatversionx (local)',
      'git config lfs.url (local)',
      'git config lfs.x.accessx (local)',
      'git config rerere.enabledx (local)',
      'git config xlfs.repositoryformatversion (local)',
      'git config xlfs.x.access (local)',
      'git config xrerere.enabled (local)',
    ]);
  });

  it('lists nothing for an empty listing', () => {
    expect(snapshotGitConfig('')).toEqual([]);
  });

  describe('against real git', () => {
    let repo: string;
    const git = (args: readonly string[]): string =>
      execFileSync('git', [...ENGINE_GIT_PINS, '-C', repo, ...args], {
        encoding: 'utf8',
        windowsHide: true,
      });
    const look = () => snapshotGitConfig(git(['config', '--list', '--show-scope', '-z']));

    beforeEach(() => {
      repo = mkdtempSync(join(tmpdir(), 'autopilot-git-state-'));
      git(['init', '-q']);
    });
    afterEach(() => rmSync(repo, { recursive: true, force: true }));

    it('sees an fsmonitor a firing wrote, and not the pins the listing itself ran with', () => {
      const before = look();
      expect(before.map((entry) => entry.path)).toContain('git config core.bare (local)');
      expect(before.some((entry) => entry.path.endsWith('(command)'))).toBe(false);

      git(['config', 'core.fsmonitor', '/opt/x/watch.sh']);
      expect(changedPaths(before, look())).toEqual(['git config core.fsmonitor (local)']);
    });

    it('does not see the rerere settings the engine writes at each sync', () => {
      const before = look();
      git(['config', 'rerere.enabled', 'true']);
      git(['config', 'rerere.autoUpdate', 'true']);
      expect(changedPaths(before, look())).toEqual([]);
    });
  });
});

describe('hookFolders', () => {
  // Absolute on every OS, so each case reaches the inside-the-root test
  // rather than stopping at a path that only Windows reads as absolute.
  const base = slash(join(tmpdir(), 'autopilot-hook-folders'));
  const root = `${base}/lane`;
  const common = `${base}/repo/.git`;
  const own = `${common}/hooks`;

  it("is the repository's own hooks folder when core.hooksPath is unset", () => {
    expect(hookFolders(listing(['local', 'core.bare', 'false']), root, common)).toEqual([own]);
  });

  it('adds a hooks folder core.hooksPath names outside the root', () => {
    const outside = slash(join(tmpdir(), 'autopilot-global-hooks'));
    expect(hookFolders(listing(['global', 'core.hookspath', outside]), root, common)).toEqual([
      own,
      outside,
    ]);
  });

  it('reads a hooks folder under the home folder the way git does', () => {
    expect(hookFolders(listing(['global', 'core.hookspath', '~/.githooks']), root, common)).toEqual(
      [own, slash(join(homedir(), '.githooks'))],
    );
  });

  it('reads a relative one from the root, where git runs hooks, and adds it when it leaves the root', () => {
    expect(
      hookFolders(listing(['local', 'core.hookspath', '../shared-hooks']), root, common),
    ).toEqual([own, `${base}/shared-hooks`]);
    expect(
      hookFolders(listing(['local', 'core.hookspath', '../lane-hooks']), root, common),
    ).toEqual([own, `${base}/lane-hooks`]);
  });

  it('adds none inside the root: a tracked one belongs to the settings watch, a generated one to an install', () => {
    for (const named of ['.husky/_', '.githooks', `${root}/tools/hooks`, root, `${root}/`]) {
      expect(hookFolders(listing(['local', 'core.hookspath', named]), root, common), named).toEqual(
        [own],
      );
    }
  });

  it('follows the entry git follows: the last one outside the command scope', () => {
    const first = slash(join(tmpdir(), 'autopilot-hooks-first'));
    const last = slash(join(tmpdir(), 'autopilot-hooks-last'));
    expect(
      hookFolders(
        listing(
          ['global', 'core.hookspath', first],
          ['local', 'core.hookspath', last],
          ['command', 'core.hookspath', slash(join(tmpdir(), 'autopilot-pinned'))],
        ),
        root,
        common,
      ),
    ).toEqual([own, last]);
  });

  it('adds none for an empty core.hooksPath, which git reads as unset', () => {
    expect(hookFolders(listing(['local', 'core.hookspath', '']), root, common)).toEqual([own]);
  });

  it('adds none for a core.hooksPath with no value', () => {
    expect(hookFolders(listing(['local', 'core.hookspath', null]), root, common)).toEqual([own]);
  });

  it("adds the root's parent when core.hooksPath names it", () => {
    expect(hookFolders(listing(['local', 'core.hookspath', '..']), root, common)).toEqual([
      own,
      base,
    ]);
  });

  it('reads core.hooksPath and no other key, wherever it sits in the list', () => {
    expect(
      hookFolders(
        listing(['local', 'core.hookspath', '../shared-hooks'], ['local', 'user.name', 'x']),
        root,
        common,
      ),
    ).toEqual([own, `${base}/shared-hooks`]);
  });

  it('gives forward slashes for a folder named with backslashes', () => {
    expect(hookFolders(listing(), root, 'repo\\.git')).toEqual(['repo/.git/hooks']);
  });
});

describe('the flight log lines', () => {
  it('names every path it could not read, comma-separated', () => {
    expect(
      describeUnreadableGitState(
        ['/work/repo/.git/hooks/x', '/work/repo/.git/hooks/y'],
        '/work/repo',
      ),
    ).toContain('could not read /work/repo/.git/hooks/x, /work/repo/.git/hooks/y, so');
  });

  it('names what changed, and what follows from it', () => {
    expect(
      describeGitStateChange([
        'git config core.fsmonitor (local)',
        '/work/repo/.git/hooks/pre-push',
      ]),
    ).toBe(
      "GIT STATE CHANGED — git config core.fsmonitor (local), /work/repo/.git/hooks/pre-push changed since takeoff. git runs what they name outside the guard, in the operator's own git commands too; no further Claude Code session starts in this flight (THREAT-MODEL T17)",
    );
  });

  it('names what it could not read at takeoff', () => {
    expect(describeUnreadableGitState(['/work/repo/.git/hooks/x'], '/work/repo')).toBe(
      'GIT STATE NOT READABLE IN FULL — for /work/repo the flight could not read /work/repo/.git/hooks/x, so a later change there could go unseen; this flight does not start (THREAT-MODEL T17). Make them readable or remove them, and fly again.',
    );
  });
});

describe('a hook folder planted in a real repository', () => {
  it('is a file the settings reader fingerprints', async () => {
    const { FsSettingsReader } = await import('../src/adapters/settings-reader.js');
    const repo = mkdtempSync(join(tmpdir(), 'autopilot-git-hooks-'));
    try {
      execFileSync('git', ['init', '-q', repo], { windowsHide: true });
      const [folder] = hookFolders('', repo, join(repo, '.git'));
      const reader = new FsSettingsReader('');
      const before = reader.snapshot([folder ?? ''], []);
      writeFileSync(join(repo, '.git', 'hooks', 'pre-push'), '#!/bin/sh\necho planted\n');
      expect(changedPaths(before, reader.snapshot([folder ?? ''], []))).toEqual([
        `${folder}/pre-push`,
      ]);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
