// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  allPaths,
  settingsPathspec,
  pathsFromStatus,
  hiddenPathsFromLsFiles,
  unaccountedLaneSettings,
  laneTakeoffRefusals,
  committedSettingsChanges,
  laneCommitsSettingsChanges,
  describeUnaccountedSettings,
  describeLaneSettingsCommits,
  type GitRunner,
} from '../../src/flight/lane-settings.js';

/** A git that answers each subcommand from a table and records every call. */
function fakeGit(answers: Readonly<Record<string, string>>): {
  run: GitRunner;
  calls: (readonly string[])[];
} {
  const calls: (readonly string[])[] = [];
  const run: GitRunner = (args) => {
    calls.push(args);
    const answer = answers[args[0] ?? ''];
    if (answer === undefined) throw new Error(`unexpected git ${args.join(' ')}`);
    return answer;
  };
  return { run, calls };
}

/** Fails as execFileSync does: the command on the first line, git's stderr after it. */
const failingGit: GitRunner = () => {
  throw new Error('Command failed: git status\n\n  fatal: not a git repository  \n');
};

describe('settingsPathspec — the watched paths, as git reads them', () => {
  it('every watched path in any letter case, the unwatched one excluded as spelled, after a -- so no path reads as an option', () => {
    // A commit can spell a path .Claude where core.ignorecase is false, and a
    // case-insensitive file system then checks it out into .claude.
    expect(settingsPathspec()).toEqual([
      '--',
      ':(icase).claude',
      ':(icase).mcp.json',
      ':(icase).husky',
      ':(icase).githooks',
      ':(exclude).claude/worktrees',
      ':(exclude).husky/_',
    ]);
  });
});

describe('allPaths — every path any list names, once, sorted', () => {
  it('merges, drops repeats and sorts', () => {
    expect(allPaths(['.mcp.json', '.claude/b'], [], ['.claude/a', '.mcp.json'])).toEqual([
      '.claude/a',
      '.claude/b',
      '.mcp.json',
    ]);
  });

  it('sorts by code unit, the same on every machine', () => {
    expect(allPaths(['.claude/b', '.claude/B', '.claude/a'])).toEqual([
      '.claude/B',
      '.claude/a',
      '.claude/b',
    ]);
  });

  it('returns no path for no list', () => {
    expect(allPaths()).toEqual([]);
  });
});

describe('pathsFromStatus — git status --porcelain=v1 -z', () => {
  it('reads the path of every entry, whatever its two status letters', () => {
    expect(
      pathsFromStatus('?? .claude/settings.local.json\0!! .claude/hooks/run.sh\0 M .mcp.json\0'),
    ).toEqual(['.claude/settings.local.json', '.claude/hooks/run.sh', '.mcp.json']);
  });

  it('reads both paths of a rename or copy, staged or not, and goes on after them', () => {
    expect(
      pathsFromStatus(
        'R  .claude/new.md\0.claude/old.md\0C  .claude/copy.md\0.claude/orig.md\0 R .claude/x\0.claude/y\0?? .mcp.json\0',
      ),
    ).toEqual([
      '.claude/new.md',
      '.claude/old.md',
      '.claude/copy.md',
      '.claude/orig.md',
      '.claude/x',
      '.claude/y',
      '.mcp.json',
    ]);
  });

  it('reads a path with spaces whole, as -z leaves it unquoted, and an R or C in a path as part of it', () => {
    expect(pathsFromStatus('?? .claude/my skill/README.md\0?? .claude/CHANGES.md\0')).toEqual([
      '.claude/my skill/README.md',
      '.claude/CHANGES.md',
    ]);
  });

  it('reads nothing from an empty answer', () => {
    expect(pathsFromStatus('')).toEqual([]);
  });
});

describe('hiddenPathsFromLsFiles — git ls-files -v -z', () => {
  it('keeps a skip-worktree file (S) and an assume-unchanged one (lower case), and no other', () => {
    expect(
      hiddenPathsFromLsFiles(
        'H .claude/settings.json\0S .claude/hooks/run.sh\0h .mcp.json\0s .claude/agents/a.md\0M .claude/x\0',
      ),
    ).toEqual(['.claude/hooks/run.sh', '.mcp.json', '.claude/agents/a.md']);
  });

  it('reads nothing from an empty answer', () => {
    expect(hiddenPathsFromLsFiles('')).toEqual([]);
  });
});

describe('unaccountedLaneSettings — a reused lane holds nothing under the watched paths that git cannot account for', () => {
  it('asks git status for untracked and ignored files one by one, and ls-files for hidden ones, both limited to the watched paths', () => {
    const { run, calls } = fakeGit({ status: '', 'ls-files': '' });
    expect(unaccountedLaneSettings(run)).toEqual([]);
    expect(calls).toEqual([
      [
        'status',
        '--porcelain=v1',
        '-z',
        '--untracked-files=all',
        '--ignored',
        ...settingsPathspec(),
      ],
      ['ls-files', '-v', '-z', ...settingsPathspec()],
    ]);
  });

  it('names every path either answer found, once each, sorted', () => {
    const { run } = fakeGit({
      status: '?? .mcp.json\0!! .claude/settings.local.json\0',
      'ls-files': 'S .claude/settings.json\0h .mcp.json\0H .claude/agents/a.md\0',
    });
    expect(unaccountedLaneSettings(run)).toEqual([
      '.claude/settings.json',
      '.claude/settings.local.json',
      '.mcp.json',
    ]);
  });

  it('fails closed: a git that cannot answer is reported, every line of its error on one line', () => {
    expect(unaccountedLaneSettings(failingGit)).toEqual([
      '(git could not list them: Command failed: git status / fatal: not a git repository)',
    ]);
  });

  it('reports a thrown value that is no Error as text', () => {
    const throwsText: GitRunner = () => {
      throw 'spawn git ENOENT' as unknown as Error;
    };
    expect(unaccountedLaneSettings(throwsText)).toEqual([
      '(git could not list them: spawn git ENOENT)',
    ]);
  });
});

describe('laneTakeoffRefusals — a reused lane takes off only with a head and nothing unaccounted', () => {
  it('a lane with a head and nothing unaccounted may take off', () => {
    const { run } = fakeGit({ status: '', 'ls-files': '' });
    expect(laneTakeoffRefusals(run, 'abc123')).toEqual([]);
  });

  it('a lane whose head git could not read may not: its later commits could not be compared', () => {
    const { run } = fakeGit({ status: '?? .mcp.json\0', 'ls-files': '' });
    expect(laneTakeoffRefusals(run, '')).toEqual([
      '(the lane head, which git could not read)',
      '.mcp.json',
    ]);
  });
});

describe("laneCommitsSettingsChanges — what the lane's own commits do to the watched paths", () => {
  it('asks git for the names the lane changed since it left the shared branch, renames as delete and add', () => {
    const { run, calls } = fakeGit({ diff: '' });
    expect(laneCommitsSettingsChanges(run, 'autopilot/flight')).toEqual([]);
    expect(calls).toEqual([
      [
        'diff',
        '--name-only',
        '--no-renames',
        '-z',
        'autopilot/flight...HEAD',
        ...settingsPathspec(),
      ],
    ]);
  });

  it('names every changed path once, sorted', () => {
    const { run } = fakeGit({ diff: '.mcp.json\0.claude/hooks/h.sh\0.mcp.json\0' });
    expect(laneCommitsSettingsChanges(run, 'main')).toEqual(['.claude/hooks/h.sh', '.mcp.json']);
  });

  it('fails closed with no shared branch to compare with: none, or a detached HEAD, asking git nothing', () => {
    const { run, calls } = fakeGit({});
    expect(laneCommitsSettingsChanges(run, '')).toEqual([
      '(no shared branch to compare the lane with)',
    ]);
    expect(laneCommitsSettingsChanges(run, 'HEAD')).toEqual([
      '(no shared branch to compare the lane with)',
    ]);
    expect(calls).toEqual([]);
  });

  it('fails closed: a git that cannot compare is reported, every line of its error on one line', () => {
    expect(laneCommitsSettingsChanges(failingGit, 'main')).toEqual([
      '(git could not compare the lane with main: Command failed: git status / fatal: not a git repository)',
    ]);
  });
});

describe('committedSettingsChanges — what the commits since takeoff did to the watched paths', () => {
  it('asks git for the names changed between the takeoff head and HEAD, renames as delete and add', () => {
    const { run, calls } = fakeGit({ diff: '' });
    expect(committedSettingsChanges(run, 'abc123')).toEqual([]);
    expect(calls).toEqual([
      ['diff', '--name-only', '--no-renames', '-z', 'abc123', 'HEAD', ...settingsPathspec()],
    ]);
  });

  it('names every changed path once, sorted', () => {
    const { run } = fakeGit({ diff: '.mcp.json\0.claude/settings.json\0.mcp.json\0' });
    expect(committedSettingsChanges(run, 'abc123')).toEqual(['.claude/settings.json', '.mcp.json']);
  });

  it('asks git nothing when takeoff had no commit to compare with (an unborn branch)', () => {
    const { run, calls } = fakeGit({});
    expect(committedSettingsChanges(run, '')).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('fails closed: a git that cannot compare is reported, every line of its error on one line', () => {
    expect(committedSettingsChanges(failingGit, 'abc123')).toEqual([
      '(git could not compare them with takeoff: Command failed: git status / fatal: not a git repository)',
    ]);
  });
});

describe('describeUnaccountedSettings', () => {
  it("names the lane's checkout, every path, the threat and what the operator can do", () => {
    expect(
      describeUnaccountedSettings(['.claude/settings.local.json', '.mcp.json'], '/w/lane-1'),
    ).toBe(
      'CLAUDE CODE SETTINGS OR GIT HOOKS NOT ACCOUNTED FOR — in the lane checkout /w/lane-1, git does not show these as committed and unchanged: .claude/settings.local.json, .mcp.json. A reused lane can carry them over from an earlier flight, so this flight does not start (THREAT-MODEL T16, T17). Look at each one, then delete it, restore it or commit it on purpose, and fly again.',
    );
  });
});

describe('describeLaneSettingsCommits', () => {
  it('names the lane, the shared branch, every path, the threat and what the operator can do', () => {
    expect(
      describeLaneSettingsCommits(
        ['.claude/settings.json', '.mcp.json'],
        'autopilot/lane-1',
        'autopilot/flight',
      ),
    ).toBe(
      "CLAUDE CODE SETTINGS OR GIT HOOKS IN THE LANE'S OWN COMMITS — autopilot/lane-1 changes .claude/settings.json, .mcp.json in commits autopilot/flight does not have. A flight stopped before it could park its head may have left them, and the catch-up would carry them into the operator's checkout, so this flight does not start (THREAT-MODEL T16, T17). Look at them (git log autopilot/flight..autopilot/lane-1 -- .claude .mcp.json .husky .githooks), then reset the lane onto autopilot/flight, keeping a ref to its head, or merge the change on purpose, and fly again.",
    );
  });
});
