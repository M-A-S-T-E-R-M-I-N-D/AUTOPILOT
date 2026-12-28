// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Preparing a pull request to another repository, on the page of a project. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { translate, type StringKey } from '@autopilot/tokens';
import { renderShell, clientJs } from '../../src/web/shell.js';

const CHOICES = {
  branches: ['fix/a', 'main'],
  targets: [
    { remote: 'upstream', repo: 'someone/thing', base: 'next' },
    { remote: 'origin', repo: 'octocat/thing', base: null },
  ],
};
const COMMIT = {
  sha: 'a'.repeat(40),
  authorName: 'Octo',
  authorEmail: '1+octocat@users.noreply.github.com',
  committerName: 'Octo',
  committerEmail: '1+octocat@users.noreply.github.com',
  message: 'fix: a thing',
};
const PREPARED = {
  ok: true,
  repo: 'someone/thing',
  base: 'next',
  draft: { login: 'octocat', commits: [COMMIT], files: [{ path: 'a.txt', binary: false }] },
  diff: '+<img src=x onerror=alert(1)>',
  rules: [{ path: 'CONTRIBUTING.md', text: 'Sign your work.' }],
  findings: [
    { kind: 'open-place', weight: 'blocks', where: 'the text, line 1', found: 'TO FILL IN' },
    { kind: 'checklist', weight: 'look', where: 'the text', found: '2 boxes are not ticked' },
  ],
  canSend: false,
};

const RULES = {
  ok: true,
  repo: 'someone/thing',
  paths: ['CONTRIBUTING.md'],
  summary: {
    quotes: [
      { topic: 'limit', path: 'CONTRIBUTING.md', line: 7, quote: 'At most <b>three</b> open.' },
    ],
    notFound: ['ai'],
    elsewhere: ['https://example.org/policy'],
  },
};
const ISSUES = {
  repo: 'someone/thing',
  total: 40,
  allRequestsRead: false,
  issues: [
    { number: 1, title: 'taken', labels: [], comments: 0, signs: [{ kind: 'request', who: '#9' }] },
    { number: 2, title: '<i>free</i>', labels: ['bug'], comments: 3, signs: [] },
  ],
};

/** The answer of a server that was asked too often. */
const TOO_MANY = 'too many';

let choices: unknown;
/** What each read about the target answers; null is a server that fails. */
let target: Record<string, unknown>;
let targetAsked: string[];
let posted: Record<string, string>[];
/** Answers wait here until the test lets them go. */
let answers: ((body: unknown) => void)[];
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const words = (key: StringKey, subs?: Record<string, string>): string => {
  const text = translate('en', key);
  return Object.entries(subs ?? {}).reduce(
    (t, [name, value]) => t.replace(`{${name}}`, value),
    text,
  );
};
const settle = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(1);
};

async function open(project: string | null = 'p1'): Promise<void> {
  document.open();
  document.write(renderShell(project ?? undefined));
  document.close();
  new Function(clientJs())();
  await settle();
}
async function ask(title = 'fix: a thing'): Promise<void> {
  byId<HTMLInputElement>('prepare-heading').value = title;
  byId('prepare-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await settle();
}
async function answer(at: number, body: unknown): Promise<string> {
  answers[at]!(body);
  await settle();
  return byId('prepare-answer').textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers();
  choices = CHOICES;
  posted = [];
  target = { rules: RULES, issues: ISSUES, claims: { signs: [], allRead: true } };
  targetAsked = [];
  answers = [];
  globalThis.fetch = vi.fn(async (input: unknown, init?: RequestInit) => {
    const { pathname, search } = new URL(String(input), 'http://localhost');
    const read = /^\/api\/contribution\/(rules|issues|claims)$/.exec(pathname)?.[1];
    if (read !== undefined) {
      targetAsked = [...targetAsked, `${read}${search}`];
      const body = target[read];
      const failed = { error: 'GitHub answered 500' };
      return { ok: body !== null, json: async () => body ?? failed } as Response;
    }
    if (pathname === '/api/contribution/choices')
      return { ok: choices !== null, json: async () => choices } as Response;
    if (pathname === '/api/contribution/prepare') {
      posted = [...posted, JSON.parse(String(init?.body)) as Record<string, string>];
      const body = await new Promise((go) => (answers = [...answers, go]));
      if (body === TOO_MANY) return { ok: false, status: 429, json: async () => ({}) } as Response;
      return { ok: body !== null, status: body ? 200 : 500, json: async () => body } as Response;
    }
    const fleet = { generatedAt: 1, totals: {}, projects: [], empty: true };
    return { ok: true, json: async () => fleet } as Response;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Prepare', () => {
  it('is on a project page only, and only when there is something to prepare', async () => {
    await open(null);
    expect(document.getElementById('prepare')).toBeNull();
    for (const none of [null, { ...CHOICES, targets: [] }, { ...CHOICES, branches: [] }]) {
      choices = none;
      await open();
      expect(byId('prepare').hidden).toBe(true);
    }
  });

  it('offers the targets with their own branch, and asks with what stands in the form', async () => {
    await open();
    expect(byId('prepare').hidden).toBe(false);
    const base = byId<HTMLInputElement>('prepare-base');
    expect(base.value).toBe('next');
    const remote = byId<HTMLSelectElement>('prepare-remote');
    remote.value = 'origin';
    remote.dispatchEvent(new Event('input', { bubbles: true }));
    expect(base.value).toBe('');
    base.value = 'main';
    await ask();
    expect(posted).toEqual([
      {
        project: 'p1',
        remote: 'origin',
        base: 'main',
        branch: 'fix/a',
        title: 'fix: a thing',
        body: '',
      },
    ]);
  });

  it('shows what blocks, what to look at, the people, the lines and the rules, as text', async () => {
    await open();
    await ask();
    const shown = await answer(0, { prepared: PREPARED, privateWords: null });
    for (const part of [
      words('prepareStopped'),
      words('prepareBlocks', { count: '1' }),
      words('prepareKindOpen'),
      'the text, line 1',
      words('prepareLook', { count: '1' }),
      words('prepareKindBoxes'),
      words('prepareNoWords'),
      'Octo <1+octocat@users.noreply.github.com>',
      '+<img src=x onerror=alert(1)>',
      words('prepareRule', { path: 'CONTRIBUTING.md' }),
      'Sign your work.',
    ])
      expect(shown).toContain(part);
    expect(byId('prepare-answer').querySelector('img')).toBeNull();
    expect(shown).not.toContain(words('prepareClear'));
  });

  it('never says more than that it found nothing', async () => {
    await open();
    await ask();
    const clean = { ...PREPARED, findings: [], rules: [], canSend: true };
    const shown = await answer(0, { prepared: clean, privateWords: 3 });
    expect(shown).toContain(words('prepareClear'));
    expect(shown).toContain(words('prepareWords', { count: '3' }));
    expect(shown).toContain(words('prepareNoRules'));
  });

  it('takes the answer away as soon as the text changes, also one that is on its way', async () => {
    await open();
    await ask();
    await answer(0, { prepared: PREPARED, privateWords: 0 });
    await ask('fix: another');
    byId('prepare-body').dispatchEvent(new Event('input', { bubbles: true }));
    expect(byId('prepare-answer').textContent).toBe('');
    expect(await answer(1, { prepared: PREPARED, privateWords: 0 })).toBe('');
  });

  it('says why it could not prepare, and calls nothing clean when the server fails', async () => {
    await open();
    await ask();
    const refused = { ok: false, details: 'fix/a has no commit' };
    expect(await answer(0, { prepared: refused, privateWords: 0 })).toBe(
      words('prepareNotRead', { why: 'fix/a has no commit' }),
    );
    await ask();
    expect(await answer(1, null)).toBe(words('prepareFailed'));
  });

  it('says to wait when it was asked too often, since pressing again at once cannot help', async () => {
    await open();
    await ask();
    expect(await answer(0, TOO_MANY)).toBe(words('prepareTooMany'));
  });

  it('gives its own lines the direction of the page, also one that starts with a foreign word', async () => {
    await open();
    await ask();
    await answer(0, { prepared: PREPARED, privateWords: 0 });
    const titles = [...byId('prepare-answer').querySelectorAll('summary')];
    expect(titles.length).toBeGreaterThan(2);
    expect(titles.map((title) => title.getAttribute('dir'))).toEqual(titles.map(() => null));
  });

  it('shows the rules of the target in its own words, and what was not found', async () => {
    await open();
    expect(targetAsked).toEqual(['rules?project=p1&remote=upstream&base=next']);
    const shown = byId('prepare-rules').textContent!;
    for (const part of [
      words('prepareTopicLimit'),
      'At most <b>three</b> open.',
      'CONTRIBUTING.md:7',
      words('prepareRulesMissing', { list: words('prepareTopicAi') }),
      'https://example.org/policy',
    ])
      expect(shown).toContain(part);
    expect(byId('prepare-rules').querySelector('b')).toBeNull();
  });

  it('says that the rules could not be read, and never that there are none', async () => {
    target = { ...target, rules: null };
    await open();
    expect(byId('prepare-rules').textContent).toBe(
      words('prepareRulesNotRead', { why: 'GitHub answered 500' }),
    );
  });

  it('asks GitHub only after a press, and puts the issues without a sign first', async () => {
    await open();
    expect(targetAsked.some((asked) => asked.startsWith('issues'))).toBe(false);
    byId('prepare-issues-ask').click();
    await settle();
    const items = [...byId('prepare-issues').querySelectorAll('li')];
    expect(items.map((item) => item.querySelector('a')!.textContent)).toEqual([
      '#2 <i>free</i>',
      '#1 taken',
    ]);
    expect(items[0]!.querySelector('a')!.href).toBe('https://github.com/someone/thing/issues/2');
    expect(items[1]!.textContent).toContain(words('prepareSignRequest', { who: '#9' }));
    expect(byId('prepare-issues').textContent).toContain(words('prepareIssuesPart'));
  });

  it('reads the comments of one issue, and shows who claimed it', async () => {
    const claim = { kind: 'claim', who: 'ann', quote: '/claim Plan: a' };
    target = { ...target, claims: { signs: [claim], allRead: false } };
    await open();
    byId('prepare-issues-ask').click();
    await settle();
    byId('prepare-issues').querySelector('button')!.click();
    await settle();
    const item = byId('prepare-issues').querySelector('li')!;
    expect(targetAsked.at(-1)).toBe('claims?project=p1&remote=upstream&number=2');
    expect(item.textContent).toContain('/claim Plan: a');
    expect(item.textContent).toContain(words('prepareClaimsPart'));
    expect(item.className).toBe('prepare-taken');
  });

  it('takes rules and issues away when another repository is chosen', async () => {
    await open();
    byId('prepare-issues-ask').click();
    await settle();
    const remote = byId<HTMLSelectElement>('prepare-remote');
    remote.value = 'origin';
    remote.dispatchEvent(new Event('input', { bubbles: true }));
    remote.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(byId('prepare-rules').textContent).toBe('');
    expect(byId('prepare-issues').textContent).toBe('');
  });
});
