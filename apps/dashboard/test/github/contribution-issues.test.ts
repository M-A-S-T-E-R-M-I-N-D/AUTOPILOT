// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import {
  publicReader,
  readClaims,
  readOpenIssues,
  type ReadPublic,
} from '../../src/github/contribution-issues.js';

const issue = (number: number, more: object = {}) => ({
  number,
  title: `issue ${number}`,
  body: null,
  labels: [{ name: 'bug' }],
  assignees: [],
  comments: 0,
  ...more,
});
const found = (items: object[], total = items.length) => ({
  total_count: total,
  incomplete_results: false,
  items,
});
const github =
  (issues: unknown, requests: unknown): ReadPublic =>
  async (path) =>
    decodeURIComponent(path).includes('is:issue') ? issues : requests;

describe('readOpenIssues', () => {
  it('names who is on an issue, and what only mentions it', async () => {
    const list = await readOpenIssues(
      'someone/thing',
      github(
        found([issue(1, { assignees: [{ login: 'ann' }] }), issue(2), issue(3), issue(12)], 384),
        found([
          issue(90, { body: 'Closes #2, and see #3.' }),
          issue(91, { body: 'fixes https://github.com/someone/thing/issues/3' }),
          issue(92, { title: 'About other/repo#12 and #120' }),
        ]),
      ),
    );
    expect(list).toMatchObject({ repo: 'someone/thing', total: 384, allRequestsRead: true });
    expect(list.issues.map(({ number, signs }) => [number, signs])).toEqual([
      [1, [{ kind: 'assigned', who: 'ann' }]],
      [2, [{ kind: 'request', who: '#90' }]],
      [
        3,
        [
          { kind: 'mentioned', who: '#90' },
          { kind: 'request', who: '#91' },
        ],
      ],
      [12, []],
    ]);
  });

  it('says when not every open request was compared', async () => {
    const list = await readOpenIssues('a/b', github(found([issue(1)]), found([issue(9)], 250)));
    expect(list.allRequestsRead).toBe(false);
  });

  it.each([null, { message: 'x' }, { ...found([]), incomplete_results: true }])(
    'takes no half answer for an empty list: %j',
    async (half) => {
      await expect(readOpenIssues('a/b', github(found([]), half))).rejects.toThrow('no complete');
    },
  );
});

describe('readClaims', () => {
  const said =
    (...texts: [string, string][]): ReadPublic =>
    async () =>
      texts.map(([login, body]) => ({ user: { login }, body }));

  it.each([
    '/claim Plan: a',
    "I'd like to take this one",
    'Can I work on it?',
    "I'm working on this",
    'I am working on this',
  ])('hears a claim: %s', async (words) => {
    const claims = await readClaims('a/b', 1, said(['ann', `Hello\n${words}`]));
    expect(claims).toEqual({ signs: [{ kind: 'claim', who: 'ann', quote: words }], allRead: true });
  });

  it('hears none in a quote, in other talk, or after its own release', async () => {
    const claims = await readClaims(
      'a/b',
      1,
      said(
        ['bob', '> I want to take it\nSame here on Linux.'],
        ['ann', '/claim'],
        ['ann', '/unclaim'],
      ),
    );
    expect(claims.signs).toEqual([]);
  });

  it('says when there are more comments than one page', async () => {
    const page = Array.from({ length: 100 }, (): [string, string] => ['ann', 'hm']);
    expect((await readClaims('a/b', 1, said(...page))).allRead).toBe(false);
  });
});

describe('publicReader', () => {
  it('asks the one public host, with GET and without a sign-in', async () => {
    const ask = vi.fn(async (_url: string, _how: RequestInit) => Response.json([1]));
    expect(await publicReader(ask as never)('/repos/a/b/issues')).toEqual([1]);
    const [url, how] = ask.mock.calls[0]!;
    expect(url).toBe('https://api.github.com/repos/a/b/issues');
    expect(how.method ?? 'GET').toBe('GET');
    expect(Object.keys(how.headers as object)).toEqual(['accept']);
    expect(how.redirect).toBe('error');
  });

  it.each([
    [403, 'only a few public reads an hour'],
    [404, 'GitHub answered 404'],
  ])('says what a %i means', async (status, words) => {
    const ask = async () => new Response('', { status });
    await expect(publicReader(ask as never)('/x')).rejects.toThrow(words);
  });

  it('says that GitHub could not be reached', async () => {
    const ask = async () => Promise.reject(new TypeError('socket at 10.0.0.1'));
    await expect(publicReader(ask as never)('/x')).rejects.toThrow('GitHub could not be reached');
  });
});
