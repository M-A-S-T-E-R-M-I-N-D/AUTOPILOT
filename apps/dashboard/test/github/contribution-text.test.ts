// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  checkContribution,
  type ContributionCommit,
  type ContributionDraft,
  type TargetRule,
} from '../../src/github/contribution-check.js';

const OWN = '12345+octocat@users.noreply.github.com';
const SHA = 'a'.repeat(40);
const SIGNED = `fix: a thing\n\nSigned-off-by: Octo <${OWN}>`;
const DCO: TargetRule = { path: 'CONTRIBUTING.md', text: 'End with a `Signed-off-by:` line.' };
const TEMPLATE: TargetRule = {
  path: '.github/pull_request_template.md',
  text: '## What and why\n<!--\n## Not a section\n-->\n## How I tested it\n',
};

const commit = (change: Partial<ContributionCommit> = {}): ContributionCommit => ({
  sha: SHA,
  parents: 1,
  authorName: 'Octo',
  authorEmail: OWN,
  committerName: 'Octo',
  committerEmail: OWN,
  zones: ['+0000', '+0000'],
  message: SIGNED,
  ...change,
});

const check = (change: Partial<ContributionDraft>, rules: readonly TargetRule[] = []) =>
  checkContribution(
    {
      login: 'octocat',
      branch: 'fix/a-thing',
      title: 'fix: a thing',
      body: 'It broke, now it works.',
      commits: [commit()],
      files: [],
      patch: '',
      ...change,
    },
    [],
    rules,
  );

describe('a template written to keep the reader busy', () => {
  it('is read in a moment', () => {
    const startedAt = performance.now();
    const text = `# a${' '.repeat(50_000)}b\n# c ${'#'.repeat(50_000)}d\n${'<!--'.repeat(50_000)}\n# Real one ##\n`;
    const found = check({}, [{ ...TEMPLATE, text }]).map((finding) => finding.found);
    expect(found.at(-1)).toBe(`"Real one" of ${TEMPLATE.path} is missing`);
    expect(performance.now() - startedAt).toBeLessThan(5000);
  });
});

describe('an unfinished text', () => {
  it.each(['- By hand: TO FILL IN (system).', 'Not tried. TO CHANGE if so.', 'Result: TBD'])(
    'blocks the open place in "%s" and names its line',
    (line) => {
      expect(check({ body: `First.\n${line}` })).toEqual([
        { kind: 'open-place', weight: 'blocks', where: 'the text, line 2', found: line },
      ]);
    },
  );

  it('blocks an open place in the title and in a message', () => {
    const found = check({ title: 'fix: TODO', commits: [commit({ message: `${SIGNED}\nFIXME` })] });
    expect(found.map(({ where }) => where)).toEqual([
      'the title, line 1',
      'commit aaaaaaaaa, message, line 4',
    ]);
  });

  it('leaves the same words in ordinary writing alone', () => {
    expect(check({ body: 'There is a lot to change, and a todo list to fill in.' })).toEqual([]);
  });

  it('counts the boxes that are not ticked, for the person to look at', () => {
    expect(check({ body: '- [ ] tried\n- [x] read\n  * [ ] tests' })).toEqual([
      {
        kind: 'checklist',
        weight: 'look',
        where: 'the text',
        found: '2 boxes are not ticked: each one is your own word',
      },
    ]);
    expect(check({ body: '- [ ] tried' })[0]?.found).toMatch(/^1 box is not ticked/);
  });

  it('blocks a link to a private agent session', () => {
    const link = ['https://claude.ai', 'code', 'session_abc'].join('/');
    expect(check({ body: `See ${link}.` })).toMatchObject([
      { kind: 'session-link', weight: 'blocks', where: 'the text' },
    ]);
  });
});

describe('the rules of the target', () => {
  it('blocks a commit without the sign-off that the target asks for', () => {
    expect(check({ commits: [commit({ message: 'fix: a thing' })] }, [DCO])).toEqual([
      {
        kind: 'sign-off',
        weight: 'blocks',
        where: 'commit aaaaaaaaa',
        found: 'no sign-off by its author, which CONTRIBUTING.md asks for',
      },
    ]);
  });

  it('does not take the sign-off of another name for the one of the author', () => {
    const message = `fix: a thing\n\nSigned-off-by: Someone <${OWN}>`;
    expect(check({ commits: [commit({ message })] }, [DCO])).toMatchObject([{ kind: 'sign-off' }]);
  });

  it('is content with a sign-off, and asks for none where the target does not', () => {
    expect(check({}, [DCO])).toEqual([]);
    expect(check({ commits: [commit({ message: 'fix: a thing' })] })).toEqual([]);
  });

  it('names the sections of the template that the text leaves out', () => {
    expect(check({ body: '## what and why\nIt broke.' }, [TEMPLATE])).toEqual([
      {
        kind: 'section',
        weight: 'look',
        where: 'the text',
        found: '"How I tested it" of .github/pull_request_template.md is missing',
      },
    ]);
  });

  it('reads sections from the template only', () => {
    expect(check({}, [{ path: 'CONTRIBUTING.md', text: '## Style' }])).toEqual([]);
  });
});

describe('the time zone of a commit', () => {
  it('shows a local one once, and says nothing about UTC', () => {
    expect(check({ commits: [commit({ zones: ['+0200', '+0200'] })] })).toEqual([
      {
        kind: 'time-zone',
        weight: 'look',
        where: 'commit aaaaaaaaa',
        found: 'shows your time zone, +0200',
      },
    ]);
  });
});
