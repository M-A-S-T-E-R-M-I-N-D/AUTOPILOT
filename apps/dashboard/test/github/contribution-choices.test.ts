// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import type { CliExec } from '../../src/connection/cli-probe.js';
import { contributionChoices } from '../../src/github/contribution-choices.js';

/** Answers of git by its own words, after `-C <root>`; anything else fails. */
const gitThatSays =
  (answers: Readonly<Record<string, string>>): CliExec =>
  async (_bin, [, , ...words]) => {
    const known = Object.entries(answers).find(([start]) => words.join(' ').startsWith(start));
    return known ? { code: 0, stdout: `${known[1]}\n` } : { code: 1, stdout: '' };
  };

describe('contributionChoices', () => {
  it('gives the branches in the order of git, and each remote on GitHub with its branch', async () => {
    const git = gitThatSays({
      'for-each-ref': 'refs/heads/fix/a\r\nrefs/heads/main',
      'remote get-url origin': 'git@github.com:octocat/thing.git',
      'remote get-url upstream': 'https://github.com/someone/thing.git',
      'remote get-url backup': '../backup/thing.git',
      remote: 'origin\nupstream\nbackup',
      'symbolic-ref -q refs/remotes/upstream/HEAD': 'refs/remotes/upstream/release/next',
    });
    expect(await contributionChoices('/work', git)).toEqual({
      branches: ['fix/a', 'main'],
      targets: [
        { remote: 'origin', repo: 'octocat/thing', base: null },
        { remote: 'upstream', repo: 'someone/thing', base: 'release/next' },
      ],
    });
  });

  it('offers nothing from a folder that is no repository', async () => {
    expect(await contributionChoices('/work', gitThatSays({}))).toEqual({
      branches: [],
      targets: [],
    });
  });
});
