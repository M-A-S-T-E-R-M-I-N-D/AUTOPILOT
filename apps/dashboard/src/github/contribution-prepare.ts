// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * PREPARE A REPAIR FOR SOMEBODY ELSE'S REPOSITORY. It shows a person exactly
 * what a pull request from a local branch would make public, and what speaks
 * against it (`contribution-check.ts`). It sends nothing and has no way to: it
 * reads this checkout, and asks `gh` only which account is signed in.
 *
 * What cannot be read is never taken as clean. A git command that fails, or
 * prints more than fits, ends the whole preparation with its reason.
 */

import { homedir, hostname } from 'node:os';
import { getGhStatus } from '../connection/gh-probe.js';
import type { CliExec } from '../connection/cli-probe.js';
import { repoFromRemoteUrl } from '../flight/project-repo.js';
import {
  checkContribution,
  type ContributionCommit,
  type ContributionDraft,
  type ContributionFile,
  type ContributionFinding,
  type TargetRule,
} from './contribution-check.js';
import { linkedRuleFiles, summariseRules, type RuleSummary } from './contribution-rules.js';

export interface PrepareRequest {
  readonly root: string;
  readonly branch: string;
  /** The remote of this checkout that names the target, such as `upstream`. */
  readonly remote: string;
  /** The target's branch, such as `main`. */
  readonly base: string;
  readonly title: string;
  readonly body: string;
  /** Names and hosts that must never go out. The list stays on this computer. */
  readonly privateWords: readonly string[];
}

export interface PreparedContribution {
  readonly ok: true;
  /** `owner/name` of the target. */
  readonly repo: string;
  readonly base: string;
  readonly draft: ContributionDraft;
  /** What the pull request page will show: the two ends compared. */
  readonly diff: string;
  readonly rules: readonly TargetRule[];
  readonly findings: readonly ContributionFinding[];
  /** False while any finding blocks. */
  readonly canSend: boolean;
}

export type PrepareResult = PreparedContribution | { readonly ok: false; readonly details: string };

/** Where a contribution goes, as this checkout knows it. */
export type TargetRequest = Pick<PrepareRequest, 'root' | 'remote' | 'base'>;

export interface TargetRules {
  readonly ok: true;
  readonly repo: string;
  readonly summary: RuleSummary;
  /** Every file that was read for it. */
  readonly paths: readonly string[];
}

export type TargetRulesResult = TargetRules | { readonly ok: false; readonly details: string };

/** More than this is not one repair, and nobody would read it. */
export const MAX_COMMITS = 30;

/** Documents that the rules themselves point to. A handbook is not read whole. */
const MAX_LINKED_FILES = 4;
/** More files without lines than this are named and not searched: their names go on one command line. */
const MAX_SEARCHED_FILES = 100;
const MIN_HOST_CHARS = 6;
const NOREPLY_HOST = '@users.noreply.github.com';

const RULE_FILES: readonly string[] = [
  'CONTRIBUTING.md',
  '.github/CONTRIBUTING.md',
  'docs/CONTRIBUTING.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  '.github/pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
  'AGENTS.md',
  'AI_POLICY.md',
];

/** One name of a remote or a branch. Never an option, and never a range. */
const REF_NAME = /^[A-Za-z0-9_][\w./+-]*$/;
/** Every file of the repository, whatever the settings of git on this computer leave out. */
const WHOLE = ['--no-renames', '--no-relative', '--ignore-submodules=none'];
/** As git shows it: no colours, no program of the repository, the usual two prefixes. */
const PLAIN_PATCH = [
  ...['-p', '--no-color', '--no-ext-diff', '--no-textconv', ...WHOLE],
  ...['--src-prefix=a/', '--dst-prefix=b/'],
];
const LOG = ['log', '--no-show-signature'];
const EACH_COMMIT = '--format=%x00%H';
const COMMIT_FIELDS = '%H%n%P%n%an%n%ae%n%cn%n%ce%n%ai%n%ci%n%B';

class PrepareError extends Error {}

type Git = (...args: readonly string[]) => Promise<string>;

function gitIn(root: string, exec: CliExec): Git {
  return async (...args) => {
    // A push sends the objects themselves and never what `git replace` shows for them.
    const settings = ['-C', root, '--no-replace-objects', '-c', 'core.quotePath=false'];
    const run = await exec('git', [...settings, ...args]);
    if (run.code !== 0) {
      const why = run.stderr?.trim() || 'it failed, or printed more than can be shown';
      throw new PrepareError(`git ${args[0]} could not be read: ${why}`);
    }
    return run.stdout;
  };
}

const nulParts = (text: string): readonly string[] =>
  text.split('\0').filter((part) => part !== '');

function parseCommit(text: string): ContributionCommit {
  const [sha, parents, authorName, authorEmail, committerName, committerEmail, ...rest] =
    text.split('\n');
  const [authorDate, committerDate, ...message] = rest;
  return {
    sha: sha!,
    parents: parents!.split(' ').filter((parent) => parent !== '').length,
    authorName: authorName!,
    authorEmail: authorEmail!,
    committerName: committerName!,
    committerEmail: committerEmail!,
    zones: [authorDate!, committerDate!].map((date) => date.slice(date.lastIndexOf(' ') + 1)),
    message: message.join('\n').trim(),
  };
}

/** The files of `git log --numstat -z`; `-` for its counts means no text. */
function parseFiles(numstat: string): readonly ContributionFile[] {
  const byPath = new Map<string, ContributionFile>();
  for (const entry of nulParts(numstat)) {
    const match = /^\n*(-|\d+)\t(?:-|\d+)\t([\s\S]+)$/.exec(entry);
    if (match === null) continue;
    const path = match[2]!;
    byPath.set(path, { path, binary: match[1] === '-' || byPath.get(path)?.binary === true });
  }
  return [...byPath.values()];
}

/** What no pull request of this person should name, also without a list. */
async function ownWords(exec: CliExec, root: string): Promise<readonly string[]> {
  const address = (await exec('git', ['-C', root, 'config', 'user.email'])).stdout.trim();
  return [
    homedir(),
    // A name like `pc` stands in ordinary words.
    ...(hostname().length >= MIN_HOST_CHARS ? [hostname()] : []),
    ...(address.endsWith(NOREPLY_HOST) ? [] : [address]),
  ];
}

async function readRules(git: Git, base: string): Promise<readonly TargetRule[]> {
  const read = async (paths: readonly string[]): Promise<readonly TargetRule[]> => {
    if (paths.length === 0) return [];
    // Only what stands in the tree is asked for, so a link to nothing is no error.
    // A folder can have the name of a document, and then git lists all that is in it.
    const listed = nulParts(
      await git('ls-tree', '-r', '-z', '--full-tree', '--name-only', base, '--', ...paths),
    ).filter((path) => paths.includes(path));
    const texts = await Promise.all(listed.map((path) => git('show', `${base}:${path}`)));
    return listed.map((path, i) => ({ path, text: texts[i]! }));
  };
  const own = await read(RULE_FILES);
  const known = new Set(own.map(({ path }) => path));
  const linked = [...new Set(own.flatMap(linkedRuleFiles))].filter((path) => !known.has(path));
  return [...own, ...(await read(linked.slice(0, MAX_LINKED_FILES)))];
}

function requireNames(...names: readonly string[]): void {
  for (const name of names) {
    if (!REF_NAME.test(name) || name.includes('..')) {
      throw new PrepareError(`"${name}" is not a name of a branch or a remote`);
    }
  }
}

async function repoOf(git: Git, remote: string): Promise<string> {
  const repo = repoFromRemoteUrl(await git('remote', 'get-url', remote));
  if (repo === null) throw new PrepareError(`the remote ${remote} is not a repository on GitHub`);
  return repo;
}

async function readDraft(
  git: Git,
  request: PrepareRequest,
  target: string,
  login: string,
): Promise<ContributionDraft> {
  const range = `${target}..refs/heads/${request.branch}`;
  const commits = nulParts(
    await git(
      ...LOG,
      '-z',
      '--reverse',
      `--max-count=${MAX_COMMITS + 1}`,
      `--format=${COMMIT_FIELDS}`,
      range,
    ),
  ).map(parseCommit);
  if (commits.length === 0)
    throw new PrepareError(`${request.branch} has no commit that ${target} lacks`);
  if (commits.length > MAX_COMMITS) {
    throw new PrepareError(
      `more than ${MAX_COMMITS} commits: take the newest state of the target first, or send one repair at a time`,
    );
  }
  const files = parseFiles(await git(...LOG, '-z', '--numstat', ...WHOLE, '--format=', range));
  const patch = await git(...LOG, '--reverse', ...PLAIN_PATCH, EACH_COMMIT, range);
  const { branch, title, body } = request;
  return { login, branch, title, body, commits, files, patch };
}

/** `draft` with the bytes of the files that git shows no lines of. For the search only:
 *  they are nothing to look at. What is too large for it stays named as not read. */
async function withHiddenFiles(
  git: Git,
  draft: ContributionDraft,
  range: string,
): Promise<ContributionDraft> {
  const hidden = draft.files.filter(({ binary }) => binary).map(({ path }) => path);
  if (hidden.length === 0 || hidden.length > MAX_SEARCHED_FILES) return draft;
  const only = ['--no-follow', '--text', EACH_COMMIT, range, '--'];
  const names = hidden.map((path) => `:(top,literal)${path}`);
  try {
    const patch = await git(...LOG, '--reverse', ...PLAIN_PATCH, ...only, ...names);
    const files = draft.files.map((file) => (file.binary ? { ...file, searched: true } : file));
    return { ...draft, files, patch: `${draft.patch}\n${patch}` };
  } catch (error) {
    if (error instanceof PrepareError) return draft;
    throw error;
  }
}

async function prepare(request: PrepareRequest, exec: CliExec): Promise<PreparedContribution> {
  const { root, remote, base, branch, privateWords } = request;
  requireNames(branch, remote, base);
  const git = gitIn(root, exec);
  const repo = await repoOf(git, remote);
  const { login } = await getGhStatus(exec);
  if (login === null) {
    throw new PrepareError('gh is not signed in, so the author of the commits cannot be checked');
  }
  const target = `refs/remotes/${remote}/${base}`;
  const draft = await readDraft(git, request, target, login);
  const words = [...privateWords, ...(await ownWords(exec, root))];
  const rules = await readRules(git, target);
  const searched = await withHiddenFiles(git, draft, `${target}..refs/heads/${branch}`);
  const findings = checkContribution(searched, words, rules);
  return {
    ok: true,
    repo,
    base,
    draft,
    diff: await git('diff', ...PLAIN_PATCH, `${target}...refs/heads/${branch}`),
    rules,
    findings,
    canSend: findings.every((finding) => finding.weight !== 'blocks'),
  };
}

type Refused = { readonly ok: false; readonly details: string };

async function orRefused<T>(work: Promise<T>): Promise<T | Refused> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof PrepareError) return { ok: false, details: error.message };
    throw error;
  }
}

/** Collects and checks one contribution. Never rejects for what git says, never sends. */
export const prepareContribution = (
  request: PrepareRequest,
  exec: CliExec,
): Promise<PrepareResult> => orRefused(prepare(request, exec));

/** What the target asks of a contributor, in its own words, before any work. */
export const readTargetRules = (
  { root, remote, base }: TargetRequest,
  exec: CliExec,
): Promise<TargetRulesResult> => {
  const read = async (): Promise<TargetRules> => {
    requireNames(remote, base);
    const git = gitIn(root, exec);
    const repo = await repoOf(git, remote);
    const rules = await readRules(git, `refs/remotes/${remote}/${base}`);
    return { ok: true, repo, summary: summariseRules(rules), paths: rules.map(({ path }) => path) };
  };
  return orRefused(read());
};

/** `owner/name` of a remote on GitHub, or null. */
export const targetRepo = async (
  { root, remote }: Pick<TargetRequest, 'root' | 'remote'>,
  exec: CliExec,
): Promise<string | null> => {
  const found = await orRefused(
    (async () => {
      requireNames(remote);
      return { ok: true as const, repo: await repoOf(gitIn(root, exec), remote) };
    })(),
  );
  return found.ok ? found.repo : null;
};
