// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import type * as NodeFs from 'node:fs';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import {
  addDetachedWorktree,
  canonicalWorktreePath,
  claimPrimaryFlight,
  ensureWorktree,
  fastForwardWorktree,
  parkAsideWorktreeHead,
  parseWorktreeList,
  primaryFlightHolder,
  primaryFlightLockPath,
  removeWorktree,
  repoPrefixOf,
  syncWorktreeBranch,
  withSyncBackMutex,
  syncBackLockPath,
  SYNC_BACK_BRIEF_WAIT_MS,
  SYNC_BACK_FLIGHT_END_WAIT_MS,
  SYNC_BACK_POLL_MS,
  worktreeIsRegistered,
} from '../../src/adapters/worktree.js';
import { realpathSync } from 'node:fs';

// Pass-through spies: every test still touches the real filesystem, but the
// primary-flight marker's tests can pin WHICH calls it makes — a Buffer
// JSON.parses the same as text, and a null path only throws inside a catch,
// so the outcome alone cannot tell those mutants apart.
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFs>();
  return {
    ...actual,
    readFileSync: vi.fn(actual.readFileSync),
    openSync: vi.fn(actual.openSync),
  };
});

/**
 * `join(dir, '..', name)`-style worktree paths must live under a scratch
 * root unique to THIS test invocation — never the shared OS tmpdir itself
 * (`dir`'s literal parent) — or a run that crashes before its `removeWorktree`
 * cleanup leaves a stale git-worktree registration at a fixed, shared path
 * that every future run's `ensureWorktree`/`syncWorktreeBranch` calls collide
 * with (observed: a Stryker dry-run abort left `%TEMP%/wt-reuse` registered
 * against a since-deleted repo, breaking every subsequent run with "fatal:
 * not a git repository" until the leftover was manually purged).
 */
function scratchRepoDir(prefix: string): string {
  const scratch = mkdtempSync(join(tmpdir(), prefix));
  const repoDir = join(scratch, 'source');
  mkdirSync(repoDir);
  return repoDir;
}

function gitSync(repo: string, args: string[]): string {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
}

function initRepo(dir: string): void {
  gitSync(dir, ['init', '-q']);
  gitSync(dir, ['config', 'user.email', 'test@autopilot.dev']);
  gitSync(dir, ['config', 'user.name', 'Test']);
  gitSync(dir, ['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(dir, 'a.txt'), 'one');
  gitSync(dir, ['add', '-A']);
  gitSync(dir, ['commit', '-q', '-m', 'feat: AP-1 first']);
}

describe('worktreeIsRegistered', () => {
  it('matches a real "worktree <path>" line', () => {
    const porcelain = 'worktree /repo/wt-a\nHEAD abc123\nbranch refs/heads/flight-work\n\n';
    expect(worktreeIsRegistered(porcelain, '/repo/wt-a')).toBe(true);
  });

  it('ignores non-"worktree "-prefixed lines even when a naive slice would coincidentally match', () => {
    // Slicing the first 9 characters off "HEAD /repo/wt-a" happens to equal
    // 'o/wt-a' — this line must never be treated as a registration despite
    // that coincidence; only a real "worktree "-prefixed line counts.
    const porcelain = 'HEAD /repo/wt-a\n';
    expect(worktreeIsRegistered(porcelain, 'o/wt-a')).toBe(false);
  });

  it('trims a trailing carriage return from a worktree line before comparing (Windows git porcelain)', () => {
    const porcelain = 'worktree /repo/wt-a\r\n';
    expect(worktreeIsRegistered(porcelain, '/repo/wt-a')).toBe(true);
  });

  it('returns false for empty porcelain output', () => {
    expect(worktreeIsRegistered('', '/repo/wt-a')).toBe(false);
  });

  it('matches a backslash (Windows-native) target against the forward slashes git always echoes', () => {
    // Pure string input on purpose: on a Linux runner no real path ever
    // carries a backslash, so the separator normalisation was unprovable
    // there and its replacement string could be emptied unseen (CI sweep
    // 2026-09-17, shard 2).
    // The drive letter is joined at runtime: the repo's no-personal-paths
    // scanner flags a literal `<letter>:<slash>` in source (see guard.test.ts).
    const drive = 'Z';
    const porcelain = `worktree ${drive}:/work/lanes/wt-a\nHEAD abc123\n\n`;
    expect(worktreeIsRegistered(porcelain, `${drive}:\\work\\lanes\\wt-a`)).toBe(true);
    expect(worktreeIsRegistered(porcelain, `${drive}:\\work\\lanes\\wt-b`)).toBe(false);
  });
});

describe('parseWorktreeList', () => {
  it('parses multiple entries into path/branch records', () => {
    const porcelain = [
      'worktree /repo/main',
      'HEAD abc123',
      'branch refs/heads/main',
      '',
      'worktree /repo/wt-a',
      'HEAD def456',
      'branch refs/heads/autopilot/flight-worktree-p--fleet-2',
      '',
    ].join('\n');
    expect(parseWorktreeList(porcelain)).toEqual([
      { path: '/repo/main', branch: 'refs/heads/main' },
      { path: '/repo/wt-a', branch: 'refs/heads/autopilot/flight-worktree-p--fleet-2' },
    ]);
  });

  it('leaves branch undefined for a detached-HEAD worktree', () => {
    const porcelain = 'worktree /repo/wt-a\nHEAD abc123\ndetached\n\n';
    expect(parseWorktreeList(porcelain)).toEqual([{ path: '/repo/wt-a', branch: undefined }]);
  });

  it('trims a trailing carriage return from both path and branch lines (Windows git porcelain)', () => {
    const porcelain = 'worktree /repo/wt-a\r\nbranch refs/heads/main\r\n';
    expect(parseWorktreeList(porcelain)).toEqual([
      { path: '/repo/wt-a', branch: 'refs/heads/main' },
    ]);
  });

  it('returns an empty array for empty porcelain output', () => {
    expect(parseWorktreeList('')).toEqual([]);
  });

  it('reads back real output from a live worktree list', () => {
    const repo = scratchRepoDir('autopilot-parse-list-');
    initRepo(repo);
    const out = execFileSync('git', ['-C', repo, 'worktree', 'list', '--porcelain'], {
      encoding: 'utf8',
    });
    const entries = parseWorktreeList(out);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.branch).toMatch(/refs\/heads\//);
  });
});

describe('repoPrefixOf', () => {
  it("resolves to '' when path IS the repo root", async () => {
    const repo = scratchRepoDir('autopilot-prefix-root-');
    initRepo(repo);
    await expect(repoPrefixOf(repo)).resolves.toBe('');
  });

  it("resolves to the repo-relative subpath for a nested project folder (HARNESS GAP, board web-mtm0shsf-hmv8ud: flying a subfolder of a larger repo used the worktree root as flightRoot instead of the nested folder actually registered, so the gate ran the parent repo's suite instead of the flown project's own)", async () => {
    const repo = scratchRepoDir('autopilot-prefix-nested-');
    initRepo(repo);
    const nested = join(repo, 'samples', 'calculator');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'calc.js'), '// stub');
    gitSync(repo, ['add', '-A']);
    gitSync(repo, ['commit', '-q', '-m', 'feat: add nested sample']);
    await expect(repoPrefixOf(nested)).resolves.toBe('samples/calculator/');
  });

  it("resolves to '' (never throws) for a path with no enclosing git repo", async () => {
    const scratch = mkdtempSync(join(tmpdir(), 'autopilot-prefix-none-'));
    await expect(repoPrefixOf(scratch)).resolves.toBe('');
  });
});

describe('a git binary that cannot be resolved', () => {
  it('reads as a failed command (exit 1), never as a clean exit 0', async () => {
    // A spawn failure carries an errno STRING ('ENOENT'), not an exit status:
    // git() must still answer non-zero, or a removal git never ran would
    // come back `ok: true` (same PATH idiom as git.test.ts).
    const nowhere = join(tmpdir(), 'autopilot-no-git-worktree');
    const originalPath = process.env['PATH'];
    process.env['PATH'] = '';
    try {
      expect(await removeWorktree(tmpdir(), nowhere)).toEqual({
        ok: false,
        details: 'git worktree remove failed (exit 1): ',
      });
    } finally {
      process.env['PATH'] = originalPath;
    }
  });
});

describe('worktree lifecycle', () => {
  let dir: string;

  beforeEach(() => {
    dir = scratchRepoDir('autopilot-worktree-');
    initRepo(dir);
  });

  // maxRetries/retryDelay: same Windows EBUSY teardown race
  // worktree-containment-escape.test.ts hardened (a945492b) — every test in
  // this suite runs real `git worktree add`/`remove` cycles, so a
  // just-exited git process can still hold a handle a few ms past exit.
  afterEach(() =>
    rmSync(join(dir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
  );

  it('creates a linked worktree on a fresh branch', async () => {
    const wtPath = join(dir, '..', 'wt-fresh');
    const result = await ensureWorktree(dir, wtPath, 'flight-work');

    expect(result.ok).toBe(true);
    expect(result.created).toBe(true);
    expect(result.details).toContain('created worktree');
    expect(existsSync(join(wtPath, 'a.txt'))).toBe(true);
    expect(gitSync(wtPath, ['rev-parse', '--abbrev-ref', 'HEAD'])).toBe('flight-work');

    await removeWorktree(dir, wtPath);
  });

  it('reuses an already-registered worktree instead of erroring', async () => {
    const wtPath = join(dir, '..', 'wt-reuse');
    const first = await ensureWorktree(dir, wtPath, 'flight-work');
    expect(first.created).toBe(true);

    const second = await ensureWorktree(dir, wtPath, 'flight-work');
    expect(second.ok).toBe(true);
    expect(second.created).toBe(false);
    expect(second.details).toContain('reusing existing worktree');

    await removeWorktree(dir, wtPath);
  });

  // Windows-only: git normalizes a worktree path to its canonical drive-letter
  // case in `worktree list --porcelain` (verified against real git — a path
  // registered via a lowercase drive letter is always echoed back uppercase),
  // regardless of the case the caller originally passed in. GitHub Actions'
  // windows-latest runners set TEMP in a form whose casing doesn't always
  // match what git reports back, so `worktreeIsRegistered`'s raw string
  // compare missed an already-registered worktree in CI — the "reuse" test
  // above never caught it because a single machine's tmpdir is consistently
  // cased with itself. This reproduces the mismatch directly instead of
  // depending on a specific runner's environment.
  it.runIf(process.platform === 'win32')(
    'reuses a worktree even when the caller-supplied path differs only in drive-letter case',
    async () => {
      const wtPath = join(dir, '..', 'wt-reuse-case');
      const first = await ensureWorktree(dir, wtPath, 'flight-work');
      expect(first.created).toBe(true);

      const driveLetter = wtPath.charAt(0);
      const flippedDrive =
        (driveLetter === driveLetter.toUpperCase()
          ? driveLetter.toLowerCase()
          : driveLetter.toUpperCase()) + wtPath.slice(1);

      const second = await ensureWorktree(dir, flippedDrive, 'flight-work');
      expect(second.ok).toBe(true);
      expect(second.created).toBe(false);
      expect(second.details).toContain('reusing existing worktree');

      await removeWorktree(dir, wtPath);
    },
  );

  it('a write inside the worktree never appears in the source checkout (the isolation property)', async () => {
    const wtPath = join(dir, '..', 'wt-isolated');
    await ensureWorktree(dir, wtPath, 'flight-work');

    writeFileSync(join(wtPath, 'escaped.txt'), 'written from the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: commit made inside the worktree only']);

    expect(existsSync(join(dir, 'escaped.txt'))).toBe(false);
    expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe('feat: AP-1 first');
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('one');

    await removeWorktree(dir, wtPath);
  });

  it('fails cleanly (no throw) when the branch is already checked out in another worktree', async () => {
    const wtPathA = join(dir, '..', 'wt-branch-a');
    const wtPathB = join(dir, '..', 'wt-branch-b');
    await ensureWorktree(dir, wtPathA, 'shared-branch');

    const second = await ensureWorktree(dir, wtPathB, 'shared-branch');
    expect(second.ok).toBe(false);
    expect(second.created).toBe(false);
    expect(second.details).toContain('git worktree add failed');

    await removeWorktree(dir, wtPathA);
  });

  it('removes a worktree, including one with uncommitted changes (force)', async () => {
    const wtPath = join(dir, '..', 'wt-remove');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'dirty.txt'), 'uncommitted');

    const removed = await removeWorktree(dir, wtPath);

    expect(removed.ok).toBe(true);
    expect(removed.details).toContain('removed worktree');
    expect(existsSync(wtPath)).toBe(false);
    expect(gitSync(dir, ['worktree', 'list', '--porcelain'])).not.toContain('wt-remove');
  });

  it('prunes stale worktree registrations left behind by an out-of-band directory deletion', async () => {
    const staleWtPath = join(dir, '..', 'wt-stale');
    const otherWtPath = join(dir, '..', 'wt-other');
    await ensureWorktree(dir, staleWtPath, 'stale-branch');
    await ensureWorktree(dir, otherWtPath, 'other-branch');

    rmSync(staleWtPath, { recursive: true, force: true });
    expect(gitSync(dir, ['worktree', 'list', '--porcelain'])).toContain('wt-stale');

    await removeWorktree(dir, otherWtPath);

    expect(gitSync(dir, ['worktree', 'list', '--porcelain'])).not.toContain('wt-stale');
  });

  it('self-heals an orphaned on-disk directory at worktreePath that was never registered (crash/prune leftover, board web-mtrfudsv-djicva)', async () => {
    // Simulates a crashed flight (or an out-of-band `rm` that missed a
    // `git worktree prune`) leaving real files on disk at the lane path with
    // no matching git registration: `worktreeIsRegistered` correctly reports
    // false, but `git worktree add` still refuses outright into a non-empty
    // existing directory ("fatal: already exists") — silently blocking the
    // lane forever, with no path back to a live worktree short of a human
    // clearing the directory by hand.
    const wtPath = join(dir, '..', 'wt-orphan');
    mkdirSync(wtPath, { recursive: true });
    writeFileSync(join(wtPath, 'leftover.txt'), 'crash leftover, never a real worktree');

    const result = await ensureWorktree(dir, wtPath, 'flight-work');

    expect(result.ok).toBe(true);
    expect(result.created).toBe(true);
    expect(existsSync(join(wtPath, 'a.txt'))).toBe(true);
    expect(existsSync(join(wtPath, 'leftover.txt'))).toBe(false);

    await removeWorktree(dir, wtPath);
  });

  it('checks out an existing branch (no -b) when ensureWorktree is called again after a remove', async () => {
    const wtPath = join(dir, '..', 'wt-recreate');
    await ensureWorktree(dir, wtPath, 'flight-work');
    await removeWorktree(dir, wtPath);

    const recreated = await ensureWorktree(dir, wtPath, 'flight-work');

    expect(recreated.ok).toBe(true);
    expect(recreated.created).toBe(true);
    await removeWorktree(dir, wtPath);
  });

  it('degrades to ok:false on a non-repo path instead of throwing', async () => {
    const missing = join(dir, 'does-not-exist');
    const result = await ensureWorktree(missing, join(dir, '..', 'wt-missing'), 'flight-work');
    expect(result.ok).toBe(false);
  });

  it('reports ok:false when removing a path that was never a registered worktree', async () => {
    const neverExisted = join(dir, '..', 'wt-never-existed');
    const result = await removeWorktree(dir, neverExisted);
    expect(result.ok).toBe(false);
    expect(result.details).toContain('git worktree remove failed');
  });
});

describe('addDetachedWorktree', () => {
  let dir: string;

  beforeEach(() => {
    dir = scratchRepoDir('autopilot-worktree-detached-');
    initRepo(dir);
  });

  // maxRetries/retryDelay: same Windows EBUSY teardown race as the
  // 'worktree lifecycle' suite above (a945492b) — this suite also runs real
  // `git worktree add --detach`/`remove` cycles.
  afterEach(() =>
    rmSync(join(dir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
  );

  it('checks out HEAD detached — no branch is created or moved', async () => {
    const wtPath = join(dir, '..', 'wt-detached');
    const result = await addDetachedWorktree(dir, wtPath, 'HEAD');

    expect(result.ok).toBe(true);
    expect(result.details).toContain('detached worktree');
    expect(existsSync(join(wtPath, 'a.txt'))).toBe(true);
    // `--abbrev-ref HEAD` resolves to the literal string 'HEAD' only for a
    // detached checkout — any real branch name would resolve to itself.
    expect(gitSync(wtPath, ['rev-parse', '--abbrev-ref', 'HEAD'])).toBe('HEAD');

    await removeWorktree(dir, wtPath);
  });

  it('never contends with a branch already checked out live in the source repo', async () => {
    // `dir` itself has its default branch checked out live — a detached
    // checkout of the SAME commit in a second worktree must not hit git's
    // one-checkout-per-branch refusal the way a second `ensureWorktree` call
    // for that same branch name would (see the "already checked out in
    // another worktree" case above).
    const wtPath = join(dir, '..', 'wt-detached-live');
    const result = await addDetachedWorktree(dir, wtPath, 'HEAD');

    expect(result.ok).toBe(true);
    await removeWorktree(dir, wtPath);
  });

  it('fails cleanly (no throw) on an unresolvable ref', async () => {
    const wtPath = join(dir, '..', 'wt-detached-bad-ref');
    const result = await addDetachedWorktree(dir, wtPath, 'refs/heads/does-not-exist');

    expect(result.ok).toBe(false);
    expect(result.details).toContain('git worktree add --detach failed');
  });
});

describe('syncWorktreeBranch', () => {
  let dir: string;
  let base: string;

  beforeEach(() => {
    dir = scratchRepoDir('autopilot-worktree-sync-');
    initRepo(dir);
    base = gitSync(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  });

  // maxRetries/retryDelay: same Windows EBUSY teardown race as the
  // 'worktree lifecycle' suite above (a945492b) — this suite also runs real
  // `git worktree add`/`remove` cycles via ensureWorktree/removeWorktree.
  afterEach(() =>
    rmSync(join(dir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
  );

  it('fast-forwards the target checkout onto the worktree branch', async () => {
    const wtPath = join(dir, '..', 'wt-sync-ff');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'flown.txt'), 'shipped from the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 flown from worktree']);

    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(true);
    expect(result.details).toContain('fast-forwarded');
    expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe('feat: AP-2 flown from worktree');
    expect(existsSync(join(dir, 'flown.txt'))).toBe(true);

    await removeWorktree(dir, wtPath);
  });

  it('falls back to a --no-ff merge when the target branch has diverged', async () => {
    const wtPath = join(dir, '..', 'wt-sync-merge');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'flown.txt'), 'shipped from the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 flown from worktree']);

    writeFileSync(join(dir, 'operator.txt'), 'operator committed on the live checkout meanwhile');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 operator work on the live checkout']);

    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(true);
    expect(result.details).toContain('merged');
    expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe(`chore: sync flight-work into ${base}`);
    expect(existsSync(join(dir, 'flown.txt'))).toBe(true);
    expect(existsSync(join(dir, 'operator.txt'))).toBe(true);
    // A clean non-ff merge never touches the MERGE-ESCALATION context path.
    expect(result.conflicts).toBeUndefined();

    await removeWorktree(dir, wtPath);
  });

  it('refuses when the target checkout has uncommitted changes, touching nothing', async () => {
    const wtPath = join(dir, '..', 'wt-sync-dirty');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'flown.txt'), 'shipped from the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 flown from worktree']);

    writeFileSync(join(dir, 'a.txt'), 'operator edit, never staged');

    const before = gitSync(dir, ['rev-parse', 'HEAD']);
    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(false);
    expect(result.details).toContain('uncommitted changes');
    expect(gitSync(dir, ['rev-parse', 'HEAD'])).toBe(before);
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('operator edit, never staged');

    await removeWorktree(dir, wtPath);
  });

  it('refuses when the target checkout has a different branch checked out', async () => {
    const wtPath = join(dir, '..', 'wt-sync-wrong-branch');
    await ensureWorktree(dir, wtPath, 'flight-work');
    gitSync(dir, ['checkout', '-q', '-b', 'operator-branch']);

    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(false);
    expect(result.details).toContain('operator-branch');
    expect(result.details).not.toContain('(detached)');
    expect(gitSync(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])).toBe('operator-branch');

    await removeWorktree(dir, wtPath);
  });

  it("reports '(detached)' rather than an empty branch name when the target path can't be read at all", async () => {
    const missing = join(dir, 'does-not-exist');
    const result = await syncWorktreeBranch(missing, base, 'flight-work');

    expect(result.ok).toBe(false);
    expect(result.details).toContain('(detached)');
  });

  it('completes a merge where a merge=union attribute absorbs divergent appends to the same file', async () => {
    // The recurring fleet collision: every lane's flight-end appends to the
    // same log-shaped doc (docs/SELF-STUDY/PAPER.md's §8 evidence log). A
    // committed `merge=union` attribute lets git keep BOTH sides' lines
    // instead of conflicting — 100% of each lane's appends survive with no
    // operator involvement.
    writeFileSync(join(dir, '.gitattributes'), 'log.md merge=union\n');
    writeFileSync(join(dir, 'log.md'), 'seed entry\n');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-2 union-merged log seed']);

    const wtPath = join(dir, '..', 'wt-sync-union');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'log.md'), 'seed entry\nlane appended this\n');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-3 lane append']);

    writeFileSync(join(dir, 'log.md'), 'seed entry\noperator appended this\n');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-4 operator append']);

    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(true);
    expect(result.details).toContain('merged');
    const merged = readFileSync(join(dir, 'log.md'), 'utf8');
    expect(merged).toContain('lane appended this');
    expect(merged).toContain('operator appended this');

    await removeWorktree(dir, wtPath);
  });

  it('replays a previously recorded conflict resolution via rerere and completes the merge', async () => {
    // Fleet flights hit the SAME conflict shape flight after flight (the
    // same generated block rewritten on both sides). Once an operator has
    // resolved it once — with rerere recording enabled, which
    // syncWorktreeBranch itself turns on — every later occurrence replays
    // that resolution and the sync completes instead of refusing.
    const wtPath = join(dir, '..', 'wt-sync-rerere');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'a.txt'), 'worktree version');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 worktree edit']);

    writeFileSync(join(dir, 'a.txt'), 'operator version');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 operator edit']);

    // First sync refuses (no recorded resolution yet) but leaves rerere
    // enabled with the conflict's preimage recorded.
    const first = await syncWorktreeBranch(dir, base, 'flight-work');
    expect(first.ok).toBe(false);

    // Operator resolves the conflict once, by hand: merge, fix, commit.
    // rerere records the resolution against the conflict's preimage.
    try {
      gitSync(dir, ['merge', 'flight-work']);
    } catch {
      /* expected: the merge stops on the conflict */
    }
    writeFileSync(join(dir, 'a.txt'), 'reconciled by operator');
    gitSync(dir, ['add', 'a.txt']);
    gitSync(dir, ['commit', '-q', '--no-edit']);

    // Rewind the target to before that manual merge — the same conflict now
    // stands again, but this time a recorded resolution exists.
    gitSync(dir, ['reset', '--hard', '-q', 'ORIG_HEAD']);

    const second = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(second.ok).toBe(true);
    expect(second.details).toContain('rerere');
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('reconciled by operator');
    expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe(`chore: sync flight-work into ${base}`);
    // The completed merge must leave a clean tree — nothing half-staged.
    expect(gitSync(dir, ['status', '--porcelain'])).toBe('');

    await removeWorktree(dir, wtPath);
  });

  it('aborts and refuses when the fallback merge conflicts, leaving the target checkout untouched', async () => {
    const wtPath = join(dir, '..', 'wt-sync-conflict');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'a.txt'), 'changed in the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 conflicting worktree edit']);

    writeFileSync(join(dir, 'a.txt'), 'changed on the live checkout, conflicting');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 conflicting operator edit']);

    const before = gitSync(dir, ['rev-parse', 'HEAD']);
    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(false);
    expect(result.details).toContain('flight-work');
    // The conflict text git writes to stdout ends with a newline; the
    // trimmed detail message must not carry it through verbatim.
    expect(result.details.endsWith('\n')).toBe(false);
    expect(gitSync(dir, ['rev-parse', 'HEAD'])).toBe(before);
    expect(gitSync(dir, ['status', '--porcelain'])).toBe('');
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe(
      'changed on the live checkout, conflicting',
    );

    await removeWorktree(dir, wtPath);
  });

  it('surfaces base/ours/theirs context for every unresolved path before aborting (MERGE-ESCALATION rung 4, docs/EVALUATION-2026-09-03-sync-conflict-taxonomy.md)', async () => {
    const wtPath = join(dir, '..', 'wt-sync-conflict-context');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'a.txt'), 'changed in the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 conflicting worktree edit']);

    writeFileSync(join(dir, 'a.txt'), 'changed on the live checkout, conflicting');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 conflicting operator edit']);

    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(false);
    // No hook was supplied, so no escalation ran and none is reported.
    expect(result).not.toHaveProperty('escalation');
    expect(result.conflicts).toEqual([
      {
        path: 'a.txt',
        base: 'one',
        ours: 'changed on the live checkout, conflicting',
        theirs: 'changed in the worktree',
      },
    ]);
    // The abort below the context-gathering step must still leave the
    // checkout clean — gathering context must never leak into the index.
    expect(gitSync(dir, ['status', '--porcelain'])).toBe('');

    await removeWorktree(dir, wtPath);
  });

  it('skips the abort and reports success when the escalate hook resolves the conflict (MERGE-ESCALATION rung 4)', async () => {
    const wtPath = join(dir, '..', 'wt-sync-escalate-resolved');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'a.txt'), 'changed in the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 conflicting worktree edit']);

    writeFileSync(join(dir, 'a.txt'), 'changed on the live checkout, conflicting');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 conflicting operator edit']);

    let receivedConflicts: unknown;
    const result = await syncWorktreeBranch(dir, base, 'flight-work', async (conflicts) => {
      receivedConflicts = conflicts;
      // Stand in for what a real escalation does before reporting `ok: true`:
      // resolve every listed path in the still-in-progress merge and commit it.
      writeFileSync(join(dir, 'a.txt'), 'combined by the escalation agent');
      gitSync(dir, ['add', 'a.txt']);
      gitSync(dir, ['commit', '-q', '--no-edit']);
      return { ok: true, details: 'resolved by the escalation agent' };
    });

    expect(receivedConflicts).toEqual([
      {
        path: 'a.txt',
        base: 'one',
        ours: 'changed on the live checkout, conflicting',
        theirs: 'changed in the worktree',
      },
    ]);
    expect(result).toEqual({ ok: true, details: 'resolved by the escalation agent' });
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('combined by the escalation agent');
    expect(gitSync(dir, ['status', '--porcelain'])).toBe('');

    await removeWorktree(dir, wtPath);
  });

  it('still aborts and refuses, with conflicts attached, when the escalate hook fails to resolve (MERGE-ESCALATION rung 4)', async () => {
    const wtPath = join(dir, '..', 'wt-sync-escalate-failed');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'a.txt'), 'changed in the worktree');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 conflicting worktree edit']);

    writeFileSync(join(dir, 'a.txt'), 'changed on the live checkout, conflicting');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 conflicting operator edit']);

    const before = gitSync(dir, ['rev-parse', 'HEAD']);
    let escalateCalled = false;
    const result = await syncWorktreeBranch(dir, base, 'flight-work', async () => {
      escalateCalled = true;
      return { ok: false, details: 'gate went red on the agent-proposed resolution' };
    });

    expect(escalateCalled).toBe(true);
    expect(result.ok).toBe(false);
    // Why rung 4 gave up reaches the caller, so the STRANDED SYNC-BACK task
    // can say it ran — not only the original `git merge` failure text.
    expect(result.escalation).toBe('gate went red on the agent-proposed resolution');
    expect(result.details).toContain("merge of 'flight-work'");
    expect(result.conflicts).toEqual([
      {
        path: 'a.txt',
        base: 'one',
        ours: 'changed on the live checkout, conflicting',
        theirs: 'changed in the worktree',
      },
    ]);
    // A failed escalation must leave `repo` exactly as untouched as no
    // escalation at all — same fail-loud floor, the ladder only ADDS a rung.
    expect(gitSync(dir, ['rev-parse', 'HEAD'])).toBe(before);
    expect(gitSync(dir, ['status', '--porcelain'])).toBe('');
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe(
      'changed on the live checkout, conflicting',
    );

    await removeWorktree(dir, wtPath);
  });
});

describe('fastForwardWorktree', () => {
  let dir: string;
  let base: string;

  beforeEach(() => {
    dir = scratchRepoDir('autopilot-worktree-ff-');
    initRepo(dir);
    base = gitSync(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  });

  afterEach(() =>
    rmSync(join(dir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
  );

  it('fast-forwards a clean, behind lane worktree onto the target branch tip', async () => {
    // The 2026-09-03 gap made real: a REUSED lane worktree parked on an
    // older base while the target branch advanced — the lane would rebuild
    // on dead code and manufacture conflicts at sync-back.
    const wtPath = join(dir, '..', 'wt-ff-behind');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(dir, 'landed.txt'), 'work another lane already landed');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-2 target advanced']);

    const result = await fastForwardWorktree(wtPath, base);

    expect(result.ok).toBe(true);
    expect(result.details).toContain('fast-forwarded');
    expect(gitSync(wtPath, ['rev-parse', 'HEAD'])).toBe(gitSync(dir, ['rev-parse', 'HEAD']));
    expect(existsSync(join(wtPath, 'landed.txt'))).toBe(true);

    await removeWorktree(dir, wtPath);
  });

  it('refuses a dirty worktree, touching nothing — crashed-flight leftovers are the checkpoint ritual’s job', async () => {
    const wtPath = join(dir, '..', 'wt-ff-dirty');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(dir, 'landed.txt'), 'target advanced');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-2 target advanced']);
    writeFileSync(join(wtPath, 'a.txt'), 'uncommitted mid-unit work');

    const before = gitSync(wtPath, ['rev-parse', 'HEAD']);
    const result = await fastForwardWorktree(wtPath, base);

    expect(result.ok).toBe(false);
    expect(result.details).toContain('uncommitted');
    expect(gitSync(wtPath, ['rev-parse', 'HEAD'])).toBe(before);
    expect(readFileSync(join(wtPath, 'a.txt'), 'utf8')).toBe('uncommitted mid-unit work');

    await removeWorktree(dir, wtPath);
  });

  it('reports ok:false gracefully when the lane has diverged — never merges, never resets', async () => {
    const wtPath = join(dir, '..', 'wt-ff-diverged');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'lane.txt'), 'unlanded lane work');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 lane work']);
    writeFileSync(join(dir, 'landed.txt'), 'target advanced');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 target advanced']);

    const before = gitSync(wtPath, ['rev-parse', 'HEAD']);
    const result = await fastForwardWorktree(wtPath, base);

    expect(result.ok).toBe(false);
    // The refusal names the lane and the ref it could not reach. An empty
    // details string here is a lane silently launching stale with no clue why.
    expect(result.details).toContain('cannot fast-forward');
    // The leaf name, not the full path: the adapter reports the lane's
    // CANONICAL path, and on a GitHub Windows runner tmpdir() hands out the
    // 8.3 short form (RUNNER~1) that git then spells out long (runneradmin).
    expect(result.details).toContain(basename(wtPath));
    expect(result.details).toContain(base);
    expect(gitSync(wtPath, ['rev-parse', 'HEAD'])).toBe(before);
    expect(gitSync(wtPath, ['status', '--porcelain'])).toBe('');

    await removeWorktree(dir, wtPath);
  });
});

describe('canonicalWorktreePath', () => {
  // The CI-only reuse failure: macOS tempdirs sit behind the /var →
  // /private/var symlink and Windows runners hand out 8.3 short-name
  // tempdirs — git records canonical forms, the raw input never matched
  // again. These pin the resolution ladder on every OS.
  it('resolves an EXISTING path to the OS-canonical form (what git records)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ap-canon-'));
    try {
      expect(canonicalWorktreePath(dir)).toBe(realpathSync.native(dir));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('canonicalizes the PARENT for a not-yet-created target and rejoins the leaf', () => {
    const parent = mkdtempSync(join(tmpdir(), 'ap-canon-'));
    try {
      const child = join(parent, 'not-created-yet');
      expect(canonicalWorktreePath(child)).toBe(
        join(realpathSync.native(parent), 'not-created-yet'),
      );
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('falls back to the input unchanged when nothing on the path resolves', () => {
    const ghost = join(tmpdir(), 'ap-canon-ghost-never-here', 'child', 'leaf');
    expect(canonicalWorktreePath(ghost)).toBe(ghost);
  });
});

describe('parseWorktreeList — the porcelain is trimmed at every seam', () => {
  // `git worktree list --porcelain` is line-oriented and the parser trims at
  // three places: the raw line, the path after "worktree ", the ref after
  // "branch ". Every fixture so far was git's own tidy output, where all three
  // trims remove nothing — so all three could be deleted unseen.
  it('accepts CRLF output without leaving a CR on the path or the branch', () => {
    const out = 'worktree /w/a\r\nHEAD abc\r\nbranch refs/heads/x\r\n\r\n';
    expect(parseWorktreeList(out)).toEqual([{ path: '/w/a', branch: 'refs/heads/x' }]);
  });

  it('accepts an indented line, which an untrimmed parser would not even recognise', () => {
    const out = '  worktree /w/b\n  branch refs/heads/y\n';
    expect(parseWorktreeList(out)).toEqual([{ path: '/w/b', branch: 'refs/heads/y' }]);
  });

  it('collapses extra spaces after the keyword instead of keeping them on the value', () => {
    const out = 'worktree   /w/c\nbranch   refs/heads/z\n';
    expect(parseWorktreeList(out)).toEqual([{ path: '/w/c', branch: 'refs/heads/z' }]);
  });
});

describe('canonicalWorktreePath — an existing LINK resolves through, not around', () => {
  it('follows a directory link to its target rather than rejoining the leaf onto the parent', () => {
    // The first rung realpaths the whole path; the fallback realpaths the
    // PARENT and rejoins the raw leaf. For a plain directory both agree, so
    // the existing tests could not tell whether the first rung ran at all.
    // A directory junction/symlink is where they part: the leaf itself is
    // what needs resolving, and the fallback keeps it verbatim.
    const scratch = mkdtempSync(join(tmpdir(), 'ap-canon-link-'));
    try {
      const real = join(scratch, 'real');
      mkdirSync(real);
      const link = join(scratch, 'link');
      symlinkSync(real, link, 'junction');
      expect(canonicalWorktreePath(link)).toBe(realpathSync.native(real));
      expect(canonicalWorktreePath(link)).not.toBe(join(realpathSync.native(scratch), 'link'));
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});

describe('syncWorktreeBranch — a rerere-resolved merge whose COMMIT is rejected', () => {
  // The rerere rung has two decisions after the merge stops: "are there
  // unresolved paths?" and, once there are none, "did the commit succeed?".
  // Every fixture answered the second with yes, so a sync that reached the
  // commit and had it REFUSED — a signature it could not make, a full disk — was
  // never observed. Under the surviving mutants that sync is reported as a
  // completed merge, with a conflict list invented from nothing and the
  // escalation hook handed an empty one.
  it('reports the failure, invents no conflict list, and never calls escalate', async () => {
    const dir = scratchRepoDir('autopilot-worktree-rerere-refused-');
    initRepo(dir);
    const base = gitSync(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
    const wtPath = join(dir, '..', 'wt-sync-rerere-refused');
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'a.txt'), 'worktree version');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 worktree edit']);

    writeFileSync(join(dir, 'a.txt'), 'operator version');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 operator edit']);

    // Same shape as the rerere replay test: the first sync refuses but records
    // the preimage; the operator resolves once by hand; the target is rewound
    // so the identical conflict stands again with a resolution on file.
    const first = await syncWorktreeBranch(dir, base, 'flight-work');
    expect(first.ok).toBe(false);
    try {
      gitSync(dir, ['merge', 'flight-work']);
    } catch {
      /* expected: the merge stops on the conflict */
    }
    writeFileSync(join(dir, 'a.txt'), 'reconciled by operator');
    gitSync(dir, ['add', 'a.txt']);
    gitSync(dir, ['commit', '-q', '--no-edit']);
    gitSync(dir, ['reset', '--hard', '-q', 'ORIG_HEAD']);

    // Now the part no fixture had: the commit that would complete the replayed
    // merge is refused by the target repo itself. Not by a hook, which the
    // engine's git never runs (git-pins.ts): by a signature git cannot make.
    // The merge stops on the conflict before any commit, so only the commit
    // that completes it asks for one.
    gitSync(dir, ['config', 'commit.gpgsign', 'true']);
    gitSync(dir, ['config', 'gpg.program', 'autopilot-no-such-gpg']);

    const before = gitSync(dir, ['rev-parse', 'HEAD']);
    let escalateCalls = 0;
    const result = await syncWorktreeBranch(dir, base, 'flight-work', async () => {
      escalateCalls += 1;
      return { ok: false, details: 'the test never expects to be asked' };
    });

    expect(result.ok).toBe(false);
    expect(result.details).toContain('failed');
    // Zero unresolved paths means there is NO conflict context to report —
    // not an empty list, which a caller would read as "conflicts: none".
    expect('conflicts' in result).toBe(false);
    // And with nothing unresolved there is nothing to escalate.
    expect(escalateCalls).toBe(0);
    // The refused merge was aborted, not left half-done on the target.
    expect(gitSync(dir, ['rev-parse', 'HEAD'])).toBe(before);
    expect(gitSync(dir, ['status', '--porcelain'])).toBe('');

    await removeWorktree(dir, wtPath);
  });
});

/** The mutex tests only ever ask a real repository, where the path is never null. */
async function lockPathOf(repo: string): Promise<string> {
  const path = await syncBackLockPath(repo);
  if (path === null) throw new Error('not a repository: ' + repo);
  return path;
}

describe('the sync-back mutex — one sync-back at a time per checkout (the three-lane rung, 2026-09-19)', () => {
  function fakeLock(deniedTimes: number, holderPid?: number) {
    let calls = 0;
    let released = 0;
    return {
      lock: {
        acquire: () => {
          calls += 1;
          if (calls <= deniedTimes) {
            return holderPid === undefined ? { acquired: false } : { acquired: false, holderPid };
          }
          return { acquired: true };
        },
        release: () => {
          released += 1;
        },
      },
      calls: () => calls,
      released: () => released,
    };
  }

  it('waits for a held lock and runs once it is free, releasing afterwards', async () => {
    const slept: number[] = [];
    const f = fakeLock(3, 4242);
    const outcome = await withSyncBackMutex(
      f.lock,
      { waitMs: 10_000, pollMs: 1_000, sleep: async (ms) => void slept.push(ms) },
      async () => 'synced',
    );
    expect(outcome).toEqual({ acquired: true, result: 'synced' });
    expect(slept).toEqual([1_000, 1_000, 1_000]);
    expect(f.calls()).toBe(4);
    expect(f.released()).toBe(1);
  });

  it('gives up after the wait, naming the holder, and never runs the body', async () => {
    const f = fakeLock(Number.MAX_SAFE_INTEGER, 777);
    let ran = false;
    const outcome = await withSyncBackMutex(
      f.lock,
      { waitMs: 3_000, pollMs: 1_000, sleep: async () => {} },
      async () => {
        ran = true;
        return 'never';
      },
    );
    expect(outcome).toEqual({ acquired: false, holderPid: 777 });
    expect(ran).toBe(false);
    expect(f.released()).toBe(0);
    // Exactly waitMs / pollMs retries after the first attempt — the boundary.
    expect(f.calls()).toBe(4);
  });

  it('a lock with no readable holder is reported without a pid', async () => {
    const f = fakeLock(Number.MAX_SAFE_INTEGER);
    const outcome = await withSyncBackMutex(
      f.lock,
      { waitMs: 1_000, pollMs: 1_000, sleep: async () => {} },
      async () => 'never',
    );
    expect(outcome).toStrictEqual({ acquired: false });
  });

  it('releases the lock even when the body throws', async () => {
    const f = fakeLock(0);
    await expect(
      withSyncBackMutex(f.lock, { sleep: async () => {} }, async () => {
        throw new Error('merge exploded');
      }),
    ).rejects.toThrow('merge exploded');
    expect(f.released()).toBe(1);
  });

  it('the flight-end wait covers a merge, a rerere replay and an escalation agent; the default is brief', () => {
    expect(SYNC_BACK_FLIGHT_END_WAIT_MS).toBe(15 * 60_000);
    expect(SYNC_BACK_BRIEF_WAIT_MS).toBe(2 * 60_000);
    expect(SYNC_BACK_POLL_MS).toBe(2_000);
  });

  it('a lock that throws on acquire is reported as unavailable — never thrown, never waited for', async () => {
    let released = 0;
    let ran = false;
    const lock = {
      acquire: () => {
        throw new Error('EACCES: permission denied');
      },
      release: () => {
        released += 1;
      },
    };
    const slept: number[] = [];
    const outcome = await withSyncBackMutex(
      lock,
      { waitMs: 10_000, pollMs: 1_000, sleep: async (ms) => void slept.push(ms) },
      async () => {
        ran = true;
        return 'never';
      },
    );
    expect(outcome).toStrictEqual({ acquired: false, unavailable: 'EACCES: permission denied' });
    expect(slept).toEqual([]);
    expect(ran).toBe(false);
    expect(released).toBe(0);
  });

  it('a lock that starts throwing mid-wait stops the wait there, and a non-Error is stringified', async () => {
    let calls = 0;
    const lock = {
      acquire: () => {
        calls += 1;
        if (calls === 1) return { acquired: false, holderPid: 5 };
        throw 'EBUSY';
      },
      release: () => {},
    };
    const slept: number[] = [];
    const outcome = await withSyncBackMutex(
      lock,
      { waitMs: 10_000, pollMs: 1_000, sleep: async (ms) => void slept.push(ms) },
      async () => 'never',
    );
    expect(outcome).toStrictEqual({ acquired: false, unavailable: 'EBUSY' });
    expect(slept).toEqual([1_000]);
    expect(calls).toBe(2);
  });

  it('without options it polls every SYNC_BACK_POLL_MS for SYNC_BACK_WAIT_MS before giving up', async () => {
    const slept: number[] = [];
    const f = fakeLock(Number.MAX_SAFE_INTEGER, 9);
    const outcome = await withSyncBackMutex(
      f.lock,
      { sleep: async (ms) => void slept.push(ms) },
      async () => 'never',
    );
    expect(outcome).toEqual({ acquired: false, holderPid: 9 });
    expect(slept.length).toBe(SYNC_BACK_BRIEF_WAIT_MS / SYNC_BACK_POLL_MS);
    expect(new Set(slept)).toEqual(new Set([SYNC_BACK_POLL_MS]));
    expect(f.calls()).toBe(SYNC_BACK_BRIEF_WAIT_MS / SYNC_BACK_POLL_MS + 1);
  });

  it('a sync-back refused by a lock with no readable holder says so without a pid', async () => {
    const f = fakeLock(Number.MAX_SAFE_INTEGER);
    const result = await syncWorktreeBranch('/no/such/repo', 'main', 'flight-work', undefined, {
      waitMs: 1_000,
      pollMs: 500,
      sleep: async () => {},
      lock: f.lock,
    });
    expect(result).toEqual({
      ok: false,
      details: "refusing to sync: another sync-back into '/no/such/repo' is still running after 1s",
    });
  });

  describe('against a real checkout', () => {
    let dir: string;
    let base: string;

    beforeEach(() => {
      dir = scratchRepoDir('autopilot-worktree-mutex-');
      initRepo(dir);
      base = gitSync(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
    });

    afterEach(() =>
      rmSync(join(dir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
    );

    it('keeps its lockfile inside the git common dir, never in the tree', async () => {
      expect(await lockPathOf(dir)).toBe(resolve(dir, '.git', 'autopilot-sync-back.lock'));
    });

    it("a linked worktree shares the main checkout's lockfile — one mutex per repository", async () => {
      const wtPath = join(dir, '..', 'wt-mutex-shared');
      await ensureWorktree(dir, wtPath, 'flight-work');
      const fromWorktree = await lockPathOf(wtPath);
      expect(canonicalWorktreePath(fromWorktree)).toBe(
        canonicalWorktreePath(await lockPathOf(dir)),
      );
      expect(fromWorktree.startsWith(canonicalWorktreePath(wtPath))).toBe(false);
      await removeWorktree(dir, wtPath);
    });

    it('outside any repository there is no lock to take — the sync-back itself reports why', async () => {
      const nowhere = join(dir, 'nowhere');
      expect(await syncBackLockPath(nowhere)).toBeNull();
      // ...and the sync-back neither invents a lock nor mentions one.
      const result = await syncWorktreeBranch(nowhere, base, 'flight-work');
      expect(result.ok).toBe(false);
      expect(result.details).toContain('(detached)');
      expect(result.details).not.toContain('lock');
    });

    it('a sync-back refuses, naming the live holder, when another sync-back still holds the lock after the wait', async () => {
      const wtPath = join(dir, '..', 'wt-mutex');
      await ensureWorktree(dir, wtPath, 'flight-work');
      writeFileSync(join(wtPath, 'flown.txt'), 'shipped');
      gitSync(wtPath, ['add', '-A']);
      gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 flown']);
      // Another lane's sync-back: a lock held by THIS live process.
      writeFileSync(
        await lockPathOf(dir),
        JSON.stringify({ pid: process.pid, startedAt: Date.now() }),
      );

      const startedAt = Date.now();
      const result = await syncWorktreeBranch(dir, base, 'flight-work', undefined, {
        waitMs: 1_000,
        pollMs: 250,
      });

      // Real timer: four 250 ms polls really wait, they do not spin.
      expect(Date.now() - startedAt).toBeGreaterThanOrEqual(900);
      expect(result).toEqual({
        ok: false,
        details: `refusing to sync: another sync-back into '${dir}' is still running (pid ${process.pid}) after 1s`,
      });
      expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe('feat: AP-1 first');
      rmSync(await lockPathOf(dir), { force: true });
      await removeWorktree(dir, wtPath);
    });

    it('a lock that cannot be taken at all lets the sync-back run unguarded, and says so', async () => {
      const wtPath = join(dir, '..', 'wt-mutex-unavailable');
      await ensureWorktree(dir, wtPath, 'flight-work');
      writeFileSync(join(wtPath, 'flown.txt'), 'shipped');
      gitSync(wtPath, ['add', '-A']);
      gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 flown']);
      const lock = {
        acquire: () => {
          throw new Error('EROFS: read-only file system');
        },
        release: () => {},
      };

      const result = await syncWorktreeBranch(dir, base, 'flight-work', undefined, { lock });

      expect(result.ok).toBe(true);
      expect(result.details).toMatch(
        /^sync-back lock unavailable \(EROFS: read-only file system\), ran unguarded; /,
      );
      expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe('feat: AP-2 flown');
      await removeWorktree(dir, wtPath);
    });

    it('a lock left by a dead process is reclaimed and the sync-back proceeds', async () => {
      const wtPath = join(dir, '..', 'wt-mutex-stale');
      await ensureWorktree(dir, wtPath, 'flight-work');
      writeFileSync(join(wtPath, 'flown.txt'), 'shipped');
      gitSync(wtPath, ['add', '-A']);
      gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 flown']);
      writeFileSync(
        await lockPathOf(dir),
        JSON.stringify({ pid: 2_147_483_646, startedAt: Date.now() - 60_000 }),
      );

      const result = await syncWorktreeBranch(dir, base, 'flight-work', undefined, {
        waitMs: 100,
        pollMs: 50,
      });

      expect(result.ok).toBe(true);
      expect(existsSync(await lockPathOf(dir))).toBe(false);
      await removeWorktree(dir, wtPath);
    });
  });
});

describe('a flight flying the checkout itself — no sibling merges under its live firing (board ap-mtnceruy-2)', () => {
  let dir: string;
  let base: string;

  beforeEach(() => {
    dir = scratchRepoDir('autopilot-worktree-primary-');
    initRepo(dir);
    base = gitSync(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  });

  afterEach(() =>
    rmSync(join(dir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
  );

  async function laneWithCommit(name: string): Promise<string> {
    const wtPath = join(dir, '..', name);
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'flown.txt'), 'shipped');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'feat: AP-2 flown']);
    return wtPath;
  }

  async function markerPath(): Promise<string> {
    const path = await primaryFlightLockPath(dir);
    if (path === null) throw new Error('not a repository: ' + dir);
    return path;
  }

  async function markFlownBy(pid: number): Promise<void> {
    writeFileSync(await markerPath(), JSON.stringify({ pid, startedAt: Date.now() }));
  }

  it('keeps its marker inside the git common dir, beside the sync-back lock', async () => {
    expect(await markerPath()).toBe(resolve(dir, '.git', 'autopilot-primary-flight.lock'));
  });

  it('a sibling sync-back refuses, and merges nothing, while another live flight flies the checkout', async () => {
    const wtPath = await laneWithCommit('wt-primary-live');
    // The parent process: alive, and not this one — the fallback flight.
    await markFlownBy(process.ppid);

    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result).toEqual({
      ok: false,
      details: `refusing to sync: a flight is flying '${dir}' directly (pid ${process.ppid}); a merge now would move HEAD under its live firing`,
    });
    expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe('feat: AP-1 first');
    await removeWorktree(dir, wtPath);
  });

  it('a marker left by a dead flight never blocks a sync-back', async () => {
    const wtPath = await laneWithCommit('wt-primary-dead');
    await markFlownBy(2_147_483_646);

    const result = await syncWorktreeBranch(dir, base, 'flight-work');

    expect(result.ok).toBe(true);
    expect(gitSync(dir, ['log', '-1', '--format=%s'])).toBe('feat: AP-2 flown');
    await removeWorktree(dir, wtPath);
  });

  it("this process's own marker never blocks this process", async () => {
    const wtPath = await laneWithCommit('wt-primary-own');
    await markFlownBy(process.pid);

    expect((await syncWorktreeBranch(dir, base, 'flight-work')).ok).toBe(true);
    await removeWorktree(dir, wtPath);
  });

  it('claimPrimaryFlight names this process to every other one until it is released', async () => {
    const claim = await claimPrimaryFlight(dir);

    expect(claim).not.toBeNull();
    expect(await primaryFlightHolder(dir, process.ppid)).toBe(process.pid);
    expect(await primaryFlightHolder(dir)).toBeNull();
    claim?.release();
    expect(existsSync(await markerPath())).toBe(false);
    expect(await primaryFlightHolder(dir, process.ppid)).toBeNull();
  });

  it('a claim against a checkout another live flight already flies is refused', async () => {
    await markFlownBy(process.ppid);

    expect(await claimPrimaryFlight(dir)).toBeNull();
    expect(await primaryFlightHolder(dir)).toBe(process.ppid);
  });

  it('reads the marker as text, the way FileInstanceLock writes it', async () => {
    await markFlownBy(process.ppid);
    vi.mocked(readFileSync).mockClear();

    expect(await primaryFlightHolder(dir)).toBe(process.ppid);
    expect(readFileSync).toHaveBeenCalledWith(await markerPath(), 'utf8');
  });

  it('outside a repository there is nothing to claim and no one flying', async () => {
    const nowhere = join(dir, 'nowhere');
    vi.mocked(openSync).mockClear();
    vi.mocked(readFileSync).mockClear();

    expect(await primaryFlightLockPath(nowhere)).toBeNull();
    expect(await claimPrimaryFlight(nowhere)).toBeNull();
    expect(await primaryFlightHolder(nowhere)).toBeNull();
    // Without a marker path neither call so much as tries a file: a claim
    // that went on to create a lock at no path, or a read of no path, only
    // fails inside a catch, and the null above would hide it.
    expect(openSync).not.toHaveBeenCalled();
    expect(readFileSync).not.toHaveBeenCalled();
  });
});

describe('parkAsideWorktreeHead — a parked head is kept under a rescue ref and the lane flies fresh', () => {
  let dir: string;
  let base: string;

  beforeEach(() => {
    dir = scratchRepoDir('autopilot-worktree-park-');
    initRepo(dir);
    base = gitSync(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  });

  afterEach(() =>
    rmSync(join(dir, '..'), { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }),
  );

  async function laneWithCheckpoint(name: string): Promise<{ wtPath: string; wip: string }> {
    const wtPath = join(dir, '..', name);
    await ensureWorktree(dir, wtPath, 'flight-work');
    writeFileSync(join(wtPath, 'half.txt'), 'half done');
    gitSync(wtPath, ['add', '-A']);
    gitSync(wtPath, ['commit', '-q', '-m', 'wip(autopilot): checkpoint — firing 7 died mid-unit']);
    const wip = gitSync(wtPath, ['rev-parse', 'HEAD']);
    // The shared tip moved on meanwhile.
    writeFileSync(join(dir, 'b.txt'), 'two');
    gitSync(dir, ['add', '-A']);
    gitSync(dir, ['commit', '-q', '-m', 'feat: AP-3 shipped elsewhere']);
    return { wtPath, wip };
  }

  it('keeps the head under refs/autopilot/parked/<branch>/<sha8>, resets the lane onto the tip, and says so', async () => {
    const { wtPath, wip } = await laneWithCheckpoint('wt-park');
    const result = await parkAsideWorktreeHead(wtPath, 'flight-work', base);

    const ref = `refs/autopilot/parked/flight-work/${wip.slice(0, 8)}`;
    expect(result).toEqual({
      ok: true,
      details: `moved ${wip.slice(0, 8)} aside under ${ref} and reset '${wtPath}' onto '${base}'`,
      rescueRef: ref,
    });
    expect(gitSync(dir, ['rev-parse', ref])).toBe(wip);
    expect(gitSync(wtPath, ['rev-parse', 'HEAD'])).toBe(gitSync(dir, ['rev-parse', base]));
    expect(gitSync(wtPath, ['rev-parse', '--abbrev-ref', 'HEAD'])).toBe('flight-work');
    expect(gitSync(wtPath, ['status', '--porcelain'])).toBe('');
    expect(existsSync(join(wtPath, 'half.txt'))).toBe(false);
    await removeWorktree(dir, wtPath);
  });

  it('refuses a dirty lane — nothing is touched', async () => {
    const { wtPath, wip } = await laneWithCheckpoint('wt-park-dirty');
    writeFileSync(join(wtPath, 'loose.txt'), 'uncommitted');
    const result = await parkAsideWorktreeHead(wtPath, 'flight-work', base);
    expect(result).toEqual({
      ok: false,
      details: `refusing to move aside: '${wtPath}' has uncommitted changes`,
    });
    expect(gitSync(wtPath, ['rev-parse', 'HEAD'])).toBe(wip);
    expect(gitSync(dir, ['for-each-ref', 'refs/autopilot/parked'])).toBe('');
    await removeWorktree(dir, wtPath);
  });

  it('cannot read a path that is not a checkout', async () => {
    const nowhere = join(dir, 'nowhere');
    expect(await parkAsideWorktreeHead(nowhere, 'flight-work', base)).toEqual({
      ok: false,
      details: `cannot read '${nowhere}'`,
    });
  });

  it('cannot read HEAD of an unborn checkout', async () => {
    const empty = join(dir, '..', 'empty');
    mkdirSync(empty);
    gitSync(empty, ['init', '-q']);
    expect(await parkAsideWorktreeHead(empty, 'flight-work', base)).toEqual({
      ok: false,
      details: `cannot read HEAD of '${empty}'`,
    });
  });

  it('reports a rescue ref it could not create (an invalid lane branch name)', async () => {
    const { wtPath, wip } = await laneWithCheckpoint('wt-park-badref');
    const result = await parkAsideWorktreeHead(wtPath, 'bad..name', base);
    expect(result).toEqual({
      ok: false,
      details: `could not keep the parked head under refs/autopilot/parked/bad..name/${wip.slice(0, 8)}`,
    });
    expect(gitSync(wtPath, ['rev-parse', 'HEAD'])).toBe(wip);
    await removeWorktree(dir, wtPath);
  });

  it('keeps the rescue ref even when the reset onto a missing target fails, and says both', async () => {
    const { wtPath, wip } = await laneWithCheckpoint('wt-park-notarget');
    const ref = `refs/autopilot/parked/flight-work/${wip.slice(0, 8)}`;
    const result = await parkAsideWorktreeHead(wtPath, 'flight-work', 'no-such-branch');
    expect(result).toEqual({
      ok: false,
      details: `kept the parked head under ${ref} but could not reset '${wtPath}' onto 'no-such-branch'`,
      rescueRef: ref,
    });
    expect(gitSync(dir, ['rev-parse', ref])).toBe(wip);
    expect(gitSync(wtPath, ['rev-parse', 'HEAD'])).toBe(wip);
    await removeWorktree(dir, wtPath);
  });
});
