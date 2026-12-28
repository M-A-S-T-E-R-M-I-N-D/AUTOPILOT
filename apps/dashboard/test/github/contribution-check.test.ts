// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  addedLines,
  checkContribution,
  type ContributionCommit,
  type ContributionDraft,
} from '../../src/github/contribution-check.js';

const OWN = '12345+octocat@users.noreply.github.com';
const SHA = 'a'.repeat(40);
// Put together here, so that the scans of this repository find no key in the test.
const KEY = `ghp_${'x'.repeat(36)}`;
const HOME = ['', 'home', 'somebody'].join('/');
const MAIL = ['somebody', 'gmail.com'].join('@');

const commit = (change: Partial<ContributionCommit> = {}): ContributionCommit => ({
  sha: SHA,
  parents: 1,
  authorName: 'Octo',
  authorEmail: OWN,
  committerName: 'Octo',
  committerEmail: OWN,
  zones: ['+0000', '+0000'],
  message: `fix: a thing\n\nSigned-off-by: Octo <${OWN}>`,
  ...change,
});

const patchOf = (lines: readonly string[], path = 'src/a.rs'): string =>
  [
    `\0${SHA}`,
    '',
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -3,1 +3,${lines.length + 1} @@ fn main() {`,
    ' context',
    ...lines.map((line) => `+${line}`),
    '',
  ].join('\n');

const draft = (change: Partial<ContributionDraft> = {}): ContributionDraft => ({
  login: 'octocat',
  branch: 'fix/a-thing',
  title: 'fix: a thing',
  body: 'It broke, now it works.',
  commits: [commit()],
  files: [{ path: 'src/a.rs', binary: false }],
  patch: patchOf(['let a = 1;']),
  ...change,
});

const check = (change: Partial<ContributionDraft>, words: readonly string[] = []) =>
  checkContribution(draft(change), words);

describe('addedLines', () => {
  it('gives each added line its commit, file and number, and leaves out the rest', () => {
    const patch = [
      `\0${SHA}`,
      'diff --git a/x.txt b/x.txt',
      '--- a/x.txt',
      '+++ b/x.txt',
      '@@ -1,3 +1,3 @@',
      ' one',
      '-two',
      '+TWO',
      ' three',
      '\\ No newline at end of file',
      '@@ -9 +9,2 @@ later',
      ' nine',
      '+ten',
    ].join('\n');
    expect(addedLines(patch)).toEqual([
      { sha: SHA, path: 'x.txt', line: 2, text: 'TWO' },
      { sha: SHA, path: 'x.txt', line: 10, text: 'ten' },
    ]);
  });

  it('reads an added line that looks like a header as text', () => {
    const lines = addedLines(patchOf(['++ b/other.txt', 'after']));
    expect(lines.map(({ path, text }) => [path, text])).toEqual([
      ['src/a.rs', '++ b/other.txt'],
      ['src/a.rs', 'after'],
    ]);
  });
});

describe('checkContribution', () => {
  it('finds nothing in a clean repair', () => {
    expect(check({})).toEqual([]);
  });

  it('blocks a key and covers its middle', () => {
    expect(check({ patch: patchOf(['ok', `let t = "${KEY}";`]) })).toEqual([
      {
        kind: 'secret',
        weight: 'blocks',
        where: 'src/a.rs:5 in commit aaaaaaaaa',
        found: 'ghp_…xxxx',
      },
    ]);
  });

  it.each([
    ['home-folder', HOME],
    ['private-mail', MAIL],
    ['private-word', 'my-secret-host'],
  ])(
    'blocks a %s in the lines, the message, the branch, the texts and a file name',
    (kind, text) => {
      const at = (change: Partial<ContributionDraft>) =>
        check(change, ['', ' My-Secret-Host ']).map((f) => [f.kind, f.weight, f.where]);
      expect(at({ patch: patchOf([`x ${text} y`]) })).toEqual([
        [kind, 'blocks', 'src/a.rs:4 in commit aaaaaaaaa'],
      ]);
      expect(at({ commits: [commit({ message: `see ${text}` })] })).toEqual([
        [kind, 'blocks', 'commit aaaaaaaaa, message'],
      ]);
      expect(at({ branch: `x ${text}` })).toEqual([[kind, 'blocks', 'the name of the branch']]);
      expect(at({ title: `x ${text}` })).toEqual([[kind, 'blocks', 'the title']]);
      expect(at({ body: `x ${text}` })).toEqual([[kind, 'blocks', 'the text']]);
      expect(at({ files: [{ path: `x ${text}`, binary: false }] })).toEqual([
        [kind, 'blocks', `the name of x ${text}`],
      ]);
    },
  );

  it.each([
    ['author', { authorEmail: 'me@example.org' }],
    ['author', { authorEmail: '99+someone-else@users.noreply.github.com' }],
    ['author', { authorEmail: 'octocat@example.org' }],
    ['committer', { committerEmail: 'me@example.org' }],
    ['signed-off-by', { message: 'fix\n\nSigned-off-by: Me <me@example.org>' }],
  ])('blocks a wrong %s', (role, change) => {
    const [finding, ...more] = check({ commits: [commit(change)] });
    expect(more).toEqual([]);
    expect(finding).toMatchObject({ kind: 'author', weight: 'blocks' });
    expect(finding!.found.startsWith(`${role} `)).toBe(true);
  });

  it('accepts the older noreply form, any letter case, and a commit made on GitHub', () => {
    const authorEmail = 'OctoCat@users.noreply.github.com';
    expect(
      check({ commits: [commit({ authorEmail, committerEmail: 'noreply@github.com' })] }),
    ).toEqual([]);
  });

  it('asks a person to look at a second author, and never blocks for it', () => {
    const message = 'fix\n\nCo-Authored-By: Helper <helper@example.org>';
    expect(check({ commits: [commit({ message })] })).toEqual([
      {
        kind: 'author',
        weight: 'look',
        where: 'commit aaaaaaaaa',
        found: 'co-authored-by helper@example.org',
      },
    ]);
  });

  it('blocks a merge commit, because its content is not shown', () => {
    expect(check({ commits: [commit({ parents: 2 })] })).toMatchObject([
      { kind: 'merge', weight: 'blocks' },
    ]);
  });

  it('finds a home folder and a private word however their slashes are written', () => {
    const slashes = ['\\', '\\\\', '/', '//'];
    for (const slash of slashes) {
      const home = ['C:', 'Users', 'somebody'].join(slash);
      expect(check({ patch: patchOf([`x "${home}"`]) }), home).toMatchObject([
        { kind: 'home-folder', weight: 'blocks' },
      ]);
      const own = ['D:', 'people', 'somebody'].join(slash);
      const word = ['D:', 'people', 'somebody'].join('\\');
      expect(check({ patch: patchOf([`x "${own}"`]) }, [word]), own).toMatchObject([
        { kind: 'private-word', found: word.toLowerCase() },
      ]);
    }
  });

  it('reads a very long line in a moment', () => {
    const startedAt = performance.now();
    expect(check({ patch: patchOf(['a'.repeat(1_000_000)]) })).toEqual([]);
    expect(performance.now() - startedAt).toBeLessThan(5000);
  });

  it('asks to look at files it could not read and at names of key files', () => {
    const files = [
      { path: 'img/a.png', binary: true },
      { path: 'conf/.env.example', binary: false },
    ];
    expect(check({ files }).map((f) => [f.kind, f.weight, f.where])).toEqual([
      ['binary', 'look', 'img/a.png'],
      ['secret', 'look', 'conf/.env.example'],
    ]);
  });

  it('puts what blocks first', () => {
    const files = [{ path: 'img/a.png', binary: true }];
    expect(check({ files, patch: patchOf([HOME]) }).map((f) => f.weight)).toEqual([
      'blocks',
      'look',
    ]);
  });
});
