// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ContributionChoices } from '../github/contribution-choices.js';
import { PublicReadError, type IssueList, type IssueSign } from '../github/contribution-issues.js';
import type {
  PrepareRequest,
  PrepareResult,
  TargetRequest,
  TargetRulesResult,
} from '../github/contribution-prepare.js';
import { PrivateWordsError } from '../github/private-words.js';
import { clientKey, readJsonPost, sendJson } from './http-util.js';
import type { RateLimiter } from './rate-limit.js';

/** Each one runs about ten git commands and asks `gh` who is signed in. */
export const CONTRIBUTION_RATE_LIMIT = 20;
export const CONTRIBUTION_RATE_WINDOW_MS = 60_000;

const FIELDS = ['project', 'branch', 'remote', 'base', 'title', 'body'] as const;

/** What the page asks for: a project by its id, never a folder by its path. */
export type ContributionAsk = Readonly<Record<(typeof FIELDS)[number], string>>;

export interface ContributionAnswer {
  readonly prepared: PrepareResult;
  /** How many words the private list holds; null while there is no list. */
  readonly privateWords: number | null;
}

/** Each gives null for a project that is not known here. */
export interface PrepareContributionApi {
  readonly choices: (project: string) => Promise<ContributionChoices | null>;
  readonly prepare: (ask: ContributionAsk) => Promise<ContributionAnswer | null>;
  readonly rules: (project: string, target: TargetAsk) => Promise<TargetRulesResult | null>;
  /** Null as well for a remote that is not on GitHub. */
  readonly issues: (project: string, remote: string) => Promise<IssueList | null>;
  readonly claims: (project: string, remote: string, number: number) => Promise<Claims | null>;
}

export type TargetAsk = Pick<TargetRequest, 'remote' | 'base'>;
export interface Claims {
  readonly signs: readonly IssueSign[];
  readonly allRead: boolean;
}

/** The parts of the real thing, so that a test needs no database. */
export interface PrepareContributionDeps {
  readonly rootOf: (project: string) => string | null;
  readonly words: () => readonly string[] | null;
  readonly choices: (root: string) => Promise<ContributionChoices>;
  readonly prepare: (request: PrepareRequest) => Promise<PrepareResult>;
  readonly rules: (request: TargetRequest) => Promise<TargetRulesResult>;
  readonly repo: (request: Pick<TargetRequest, 'root' | 'remote'>) => Promise<string | null>;
  readonly issues: (repo: string) => Promise<IssueList>;
  readonly claims: (repo: string, number: number) => Promise<Claims>;
}

export function createPrepareContributionApi(
  deps: PrepareContributionDeps,
): PrepareContributionApi {
  // The page names a remote and never a repository: only what this checkout knows is read.
  const repoOf = async (project: string, remote: string): Promise<string | null> => {
    const root = deps.rootOf(project);
    return root === null ? null : deps.repo({ root, remote });
  };
  return {
    rules: async (project, target) => {
      const root = deps.rootOf(project);
      return root === null ? null : deps.rules({ root, ...target });
    },
    issues: async (project, remote) => {
      const repo = await repoOf(project, remote);
      return repo === null ? null : deps.issues(repo);
    },
    claims: async (project, remote, number) => {
      const repo = await repoOf(project, remote);
      return repo === null ? null : deps.claims(repo, number);
    },
    choices: async (project) => {
      const root = deps.rootOf(project);
      return root === null ? null : deps.choices(root);
    },
    prepare: async ({ project, ...request }) => {
      const root = deps.rootOf(project);
      if (root === null) return null;
      let words: readonly string[] | null;
      try {
        words = deps.words();
      } catch (error) {
        if (!(error instanceof PrivateWordsError)) throw error;
        return { prepared: { ok: false, details: error.message }, privateWords: null };
      }
      const prepared = await deps.prepare({ ...request, root, privateWords: words ?? [] });
      return { prepared, privateWords: words?.length ?? null };
    },
  };
}

function readAsk(body: unknown): ContributionAsk | null {
  if (typeof body !== 'object' || body === null) return null;
  const given = body as Record<string, unknown>;
  if (!FIELDS.every((name) => typeof given[name] === 'string')) return null;
  const text = given as Record<(typeof FIELDS)[number], string>;
  // The text of a pull request may be empty; what names something may not.
  if (FIELDS.some((name) => name !== 'body' && text[name].trim() === '')) return null;
  const { project, branch, remote, base, title, body: description } = text;
  return { project, branch, remote, base, title, body: description };
}

/** A page of another site cannot see the answer, but its reads would run git, ask GitHub
 *  and use up the limit of this page. A browser names such a page itself. */
const isOtherSite = (req: IncomingMessage): boolean =>
  ['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site']));

/** `GET /api/contribution/choices?project=`: what the form can offer. */
export async function handleContributionChoices(
  req: IncomingMessage,
  res: ServerResponse,
  api: PrepareContributionApi | undefined,
  headers: Record<string, string>,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'preparing a contribution is unavailable' });
  if ((req.method ?? 'GET') !== 'GET') return send(405, { error: 'method not allowed' });
  if (isOtherSite(req)) return send(403, { error: 'forbidden origin' });
  try {
    const project = new URL(req.url ?? '/', 'http://localhost').searchParams.get('project') ?? '';
    const choices = await api.choices(project);
    return choices ? send(200, choices) : send(404, { error: 'unknown project' });
  } catch {
    send(500, { error: 'the branches could not be read' });
  }
}

type Read = (
  api: PrepareContributionApi,
  given: (name: string) => string,
) => Promise<object | null>;

/** The three reads about a target: its rules here, its issues and claims on GitHub. */
export const TARGET_READS: Readonly<Record<string, Read>> = {
  '/api/contribution/rules': (api, given) =>
    api.rules(given('project'), { remote: given('remote'), base: given('base') }),
  '/api/contribution/issues': (api, given) => api.issues(given('project'), given('remote')),
  '/api/contribution/claims': async (api, given) => {
    const number = /^\d{1,9}$/.test(given('number')) ? Number(given('number')) : null;
    return number === null ? null : api.claims(given('project'), given('remote'), number);
  },
};

export async function handleTargetRead(
  req: IncomingMessage,
  res: ServerResponse,
  api: PrepareContributionApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost');
  const read = TARGET_READS[pathname];
  if (!api || !read) return send(404, { error: 'preparing a contribution is unavailable' });
  if ((req.method ?? 'GET') !== 'GET') return send(405, { error: 'method not allowed' });
  if (isOtherSite(req)) return send(403, { error: 'forbidden origin' });
  if (!limiter.allow(clientKey(req), Date.now()))
    return send(429, { error: 'too many reads in a minute, please wait' });
  try {
    const answer = await read(api, (name) => searchParams.get(name) ?? '');
    return answer ? send(200, answer) : send(404, { error: 'unknown project or repository' });
  } catch (error) {
    // Only the words written for a person go out; anything else can hold a path.
    const words = error instanceof PublicReadError ? error.message : 'it could not be read';
    send(502, { error: words });
  }
}

/** `POST /api/contribution/prepare`: what a pull request from a local branch
 *  would make public, and what speaks against it. It sends nothing; it is a
 *  POST because a description is too long for an address. */
export async function handlePrepareContribution(
  req: IncomingMessage,
  res: ServerResponse,
  api: PrepareContributionApi | undefined,
  headers: Record<string, string>,
  limiter: RateLimiter,
): Promise<void> {
  const send = (status: number, body: unknown): void => sendJson(res, headers, status, body);
  if (!api) return send(404, { error: 'preparing a contribution is unavailable' });
  if ((req.method ?? 'GET') !== 'POST') return send(405, { error: 'method not allowed' });
  const posted = await readJsonPost(req, send, limiter, 'contribution');
  if (!posted) return;
  const ask = readAsk(posted.body);
  if (!ask) return send(400, { error: `${FIELDS.join(', ')} are needed, each a text` });
  try {
    const answer = await api.prepare(ask);
    if (!answer) return send(404, { error: 'unknown project' });
    send(200, answer);
  } catch {
    // The reason can hold a path of this computer, and it is in no page's interest.
    send(500, { error: 'the contribution could not be read, so nothing in it is called clean' });
  }
}
