// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THREAT-MODEL T17: the engine's own git runs with hooks and fsmonitor off.
 * Driven against real git with a hook and an fsmonitor that each leave a
 * marker file, and a control run without the pins that proves the plants
 * really fire on this machine; otherwise "no marker" would prove nothing.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ENGINE_GIT_PINS, NO_HOOKS_PATH } from '../src/git-pins.js';
import { GitVcs } from '../src/adapters/git.js';
import { ensureWorktree } from '../src/adapters/worktree.js';

const slash = (p: string): string => p.replace(/\\/g, '/');

let repo: string;
let markers: string;

function git(args: readonly string[], pinned = false): string {
  return execFileSync('git', [...(pinned ? ENGINE_GIT_PINS : []), '-C', repo, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

const marker = (name: string): string => join(markers, name);

/** A shell script that leaves `name` in the marker folder, then exits `code`. */
function plant(path: string, name: string, code = 0): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `#!/bin/sh\necho ran > "${slash(marker(name))}"\nexit ${code}\n`);
  chmodSync(path, 0o755);
}

function touch(): void {
  writeFileSync(join(repo, 'a.txt'), `${Date.now()}-${Math.random()}\n`);
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'git-pins-'));
  markers = mkdtempSync(join(tmpdir(), 'git-pins-markers-'));
  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.email', 'test@autopilot.dev']);
  git(['config', 'user.name', 'Test']);
  git(['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  git(['add', 'a.txt']);
  git(['commit', '-q', '-m', 'init']);
  for (const hook of ['pre-commit', 'post-commit', 'post-checkout']) {
    plant(join(repo, '.git', 'hooks', hook), hook);
  }
  // An fsmonitor hook that answers nothing useful (exit 1): git then scans
  // the tree itself, after having run it.
  const fsmonitor = join(markers, 'fsmonitor.sh');
  plant(fsmonitor, 'fsmonitor', 1);
  git(['config', 'core.fsmonitor', slash(fsmonitor)]);
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
  rmSync(markers, { recursive: true, force: true });
});

describe('ENGINE_GIT_PINS', () => {
  it('are exactly the two pins, as -c pairs', () => {
    expect(ENGINE_GIT_PINS).toEqual([
      '-c',
      `core.hooksPath=${NO_HOOKS_PATH}`,
      '-c',
      'core.fsmonitor=false',
    ]);
  });

  it('point the hooks folder below a regular file, where no folder can ever be', () => {
    expect(dirname(NO_HOOKS_PATH)).toBe(process.execPath);
    expect(existsSync(NO_HOOKS_PATH)).toBe(false);
  });

  it('control: unpinned, the planted hook and fsmonitor both run', () => {
    touch();
    git(['status', '--porcelain']);
    expect(existsSync(marker('fsmonitor'))).toBe(true);
    git(['commit', '-q', '-am', 'x']);
    expect(existsSync(marker('pre-commit'))).toBe(true);
    expect(existsSync(marker('post-commit'))).toBe(true);
  });

  it('pinned, neither runs: not the hooks folder, not fsmonitor', () => {
    touch();
    git(['status', '--porcelain'], true);
    git(['commit', '-q', '-am', 'x'], true);
    expect(existsSync(marker('fsmonitor'))).toBe(false);
    expect(existsSync(marker('pre-commit'))).toBe(false);
    expect(existsSync(marker('post-commit'))).toBe(false);
  });

  it('pinned, a repo-relative hooks folder (husky) does not run either', () => {
    git(['config', 'core.hooksPath', '.husky/_']);
    plant(join(repo, '.husky', '_', 'post-commit'), 'husky');
    touch();
    git(['commit', '-q', '-am', 'x'], true);
    expect(existsSync(marker('husky'))).toBe(false);
    git(['commit', '-q', '--allow-empty', '-m', 'y']);
    expect(existsSync(marker('husky'))).toBe(true); // control
  });
});

describe('the engine adapters run git pinned', () => {
  it('GitVcs: a status and a commit run no hook and no fsmonitor', async () => {
    const vcs = new GitVcs(repo);
    touch();
    expect(await vcs.isDirty()).toBe(true);
    await vcs.commitAll('chore: x');
    expect(existsSync(marker('fsmonitor'))).toBe(false);
    expect(existsSync(marker('pre-commit'))).toBe(false);
    expect(existsSync(marker('post-commit'))).toBe(false);
  });

  it('ensureWorktree: adding a lane runs no post-checkout hook', async () => {
    const lane = join(markers, 'lane');
    const result = await ensureWorktree(repo, lane, 'lane-1');
    expect(result.ok).toBe(true);
    expect(existsSync(join(lane, 'a.txt'))).toBe(true);
    expect(existsSync(marker('post-checkout'))).toBe(false);
  });
});
