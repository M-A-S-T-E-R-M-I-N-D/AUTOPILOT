// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE OPEN ISSUES OF SOMEBODY ELSE'S REPOSITORY, and whether somebody is on one
 * already. It reads GitHub's public address without the person's sign-in, and
 * can only read: every request is a GET to one fixed host. It runs when the
 * person asks, never by itself.
 *
 * It never says that an issue is free. It says which signs it found, or that it
 * found none in what it read; what it did not read, it names.
 */

export type ReadPublic = (path: string) => Promise<unknown>;

/** What speaks for somebody being on it. */
export interface IssueSign {
  readonly kind: 'assigned' | 'request' | 'mentioned' | 'claim';
  /** A login, or the number of a pull request. */
  readonly who: string;
  /** The words of a claim. */
  readonly quote?: string;
}

export interface PublicIssue {
  readonly number: number;
  readonly title: string;
  readonly labels: readonly string[];
  readonly comments: number;
  readonly signs: readonly IssueSign[];
}

export interface IssueList {
  readonly repo: string;
  readonly issues: readonly PublicIssue[];
  /** All open ones there; more than `issues` when not every one was read. */
  readonly total: number;
  /** False when there are more open pull requests than were compared. */
  readonly allRequestsRead: boolean;
}

export class PublicReadError extends Error {}

const HOST = 'https://api.github.com';
const PAGE = 100;
const TIMEOUT_MS = 15_000;
const MAX_QUOTE = 200;
const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\b:?\s+/i;
/** How people say it in a comment. A question counts: it was asked first. */
const CLAIM =
  /(?:^|\s)\/(?:claim|take|assign)\b|@rustbot claim\b|\bassign(?: this| it)?(?: to)? me\b|\b(?:i['’]?d like to|i would like to|i want to|can i|could i|may i|let me|i['’]ll|i will|i can)\s+(?:take|work|pick|try|tackle|fix|do|implement|give)\b|\bi(?:['’]?m| am) (?:already |currently |now )?(?:working|looking into|on it)\b/i;
const RELEASE = /(?:^|\s)\/(?:unclaim|release|unassign)\b|@rustbot release-assignment\b/i;

const sentence = (status: number): string =>
  status === 403 || status === 429
    ? 'GitHub allows only a few public reads an hour without a sign-in, and they are used up. Try again in an hour.'
    : `GitHub answered ${status}`;

/** The one way out of here: a GET to GitHub's public address, without a sign-in. */
export function publicReader(ask: typeof fetch = fetch): ReadPublic {
  return async (path) => {
    const answer = await ask(`${HOST}${path}`, {
      headers: { accept: 'application/vnd.github+json' },
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => {
      throw new PublicReadError('GitHub could not be reached');
    });
    if (!answer.ok) throw new PublicReadError(sentence(answer.status));
    return answer.json();
  };
}

interface Found {
  readonly number: number;
  readonly title: string;
  readonly text: string;
  readonly labels: readonly string[];
  readonly assignees: readonly string[];
  readonly comments: number;
}

type Json = Readonly<Record<string, unknown>>;
const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const listOf = (value: unknown): readonly Json[] =>
  Array.isArray(value) ? value.filter(isJson) : [];
const namesOf = (value: unknown, key: string): readonly string[] =>
  listOf(value)
    .map((entry) => textOf(entry[key]))
    .filter((name) => name !== '');

function foundOf(value: Json): readonly Found[] {
  const { number, comments } = value;
  if (!Number.isSafeInteger(number)) return [];
  return [
    {
      number: number as number,
      title: textOf(value['title']),
      text: `${textOf(value['title'])}\n${textOf(value['body'])}`,
      labels: namesOf(value['labels'], 'name'),
      assignees: namesOf(value['assignees'], 'login'),
      comments: Number.isSafeInteger(comments) ? (comments as number) : 0,
    },
  ];
}

async function search(
  read: ReadPublic,
  repo: string,
  kind: 'issue' | 'pr',
): Promise<{ readonly total: number; readonly items: readonly Found[] }> {
  const query = encodeURIComponent(`repo:${repo} is:${kind} is:open`);
  const answer = await read(`/search/issues?q=${query}&sort=updated&per_page=${PAGE}`);
  if (!isJson(answer) || !Array.isArray(answer['items']) || answer['incomplete_results'] === true)
    throw new PublicReadError('GitHub gave no complete answer. Try again.');
  const items = listOf(answer['items']).flatMap(foundOf);
  const total = answer['total_count'];
  return { items, total: Number.isSafeInteger(total) ? (total as number) : items.length };
}

/** The pull requests that name `number`, and whether they say that they close it. */
function requestSigns(number: number, requests: readonly Found[]): readonly IssueSign[] {
  const name = `(?:#|/issues/)${number}(?!\\d)`;
  const names = new RegExp(`(?:^|[^\\w/#])#${number}(?!\\d)|/issues/${number}(?!\\d)`);
  const closes = new RegExp(`${CLOSES.source}(?:[\\w./:-]*)${name}`, 'i');
  return requests.flatMap((request): readonly IssueSign[] => {
    if (closes.test(request.text)) return [{ kind: 'request', who: `#${request.number}` }];
    return names.test(request.text) ? [{ kind: 'mentioned', who: `#${request.number}` }] : [];
  });
}

/** Two public reads: the open issues, and the open pull requests to compare with. */
export async function readOpenIssues(repo: string, read: ReadPublic): Promise<IssueList> {
  const [issues, requests] = await Promise.all([
    search(read, repo, 'issue'),
    search(read, repo, 'pr'),
  ]);
  return {
    repo,
    total: issues.total,
    allRequestsRead: requests.items.length >= requests.total,
    issues: issues.items.map(({ number, title, labels, comments, assignees }) => ({
      number,
      title,
      labels,
      comments,
      signs: [
        ...assignees.map((who) => ({ kind: 'assigned' as const, who })),
        ...requestSigns(number, requests.items),
      ],
    })),
  };
}

/** One public read more: the comments of one issue, for words that claim it. */
export async function readClaims(
  repo: string,
  number: number,
  read: ReadPublic,
): Promise<{ readonly signs: readonly IssueSign[]; readonly allRead: boolean }> {
  const answer = await read(`/repos/${repo}/issues/${number}/comments?per_page=${PAGE}`);
  if (!Array.isArray(answer))
    throw new PublicReadError('GitHub gave no complete answer. Try again.');
  const comments = listOf(answer).map((comment) => ({
    who: isJson(comment['user']) ? textOf(comment['user']['login']) : '',
    // A quoted line is somebody else's word.
    text: textOf(comment['body']).replace(/^[ \t]*>.*$/gm, ''),
  }));
  const signs = comments.flatMap(({ who, text }, i): readonly IssueSign[] => {
    const line = text.split('\n').find((part) => CLAIM.test(part));
    const isReleased = comments
      .slice(i + 1)
      .some((next) => next.who === who && RELEASE.test(next.text));
    if (line === undefined || isReleased) return [];
    return [{ kind: 'claim', who, quote: line.trim().slice(0, MAX_QUOTE) }];
  });
  return { signs, allRead: answer.length < PAGE };
}
