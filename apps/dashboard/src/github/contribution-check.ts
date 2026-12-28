// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What must not leave this computer in a pull request to somebody else's
 * repository. Pure: it reads what `contribution-prepare.ts` collected.
 *
 * It looks at every commit and not only at the difference between the two ends:
 * a key that one commit adds and the next one deletes is still published with
 * the first. What a commit removes was public before, so that is not read.
 */

import { looksLikeSecretFilename } from '@autopilot/onboarding';
import { HOME_FOLDER_RULES, PRIVATE_MAIL_RULES, SECRET_RULES } from '../flight/report-compose.js';
import { checkFinished } from './contribution-text.js';

export interface ContributionCommit {
  readonly sha: string;
  readonly parents: number;
  readonly authorName: string;
  readonly authorEmail: string;
  readonly committerName: string;
  readonly committerEmail: string;
  /** The offset from UTC of the two dates, author and committer: `+0200`. */
  readonly zones: readonly string[];
  readonly message: string;
}

export interface ContributionFile {
  readonly path: string;
  /** Git shows no lines of it. */
  readonly binary: boolean;
  /** Its bytes were searched all the same, as far as they are plain letters. */
  readonly searched?: boolean;
}

/** Everything a pull request would make public. */
export interface ContributionDraft {
  /** The signed-in GitHub account. */
  readonly login: string;
  readonly branch: string;
  readonly title: string;
  readonly body: string;
  readonly commits: readonly ContributionCommit[];
  /** Every file that any of the commits touches. */
  readonly files: readonly ContributionFile[];
  /** `git log -p` of the commits, each opened by a NUL and its sha. */
  readonly patch: string;
}

/** One of the target's own files about contributions. */
export interface TargetRule {
  readonly path: string;
  readonly text: string;
}

export type FindingKind =
  | 'secret'
  | 'home-folder'
  | 'private-mail'
  | 'private-word'
  | 'session-link'
  | 'author'
  | 'merge'
  | 'binary'
  | 'open-place'
  | 'checklist'
  | 'section'
  | 'sign-off'
  | 'time-zone';

export interface ContributionFinding {
  readonly kind: FindingKind;
  /** `blocks`: never sent like this. `look`: a person has to look at it. */
  readonly weight: 'blocks' | 'look';
  /** Where it stands, for a person: a commit, a file with its line, the title. */
  readonly where: string;
  /** What was found. A secret is shown with its middle covered. */
  readonly found: string;
}

export interface AddedLine {
  readonly sha: string;
  readonly path: string;
  readonly line: number;
  readonly text: string;
}

const SHORT_SHA = 9;
const COMMIT_MARK = '\0';
const HUNK = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const NEW_FILE = '+++ ';
/** GitHub's own address, on a commit made on its pages. */
const GITHUB_COMMITTER = 'noreply@github.com';
const TRAILER = /^(signed-off-by|co-authored-by):.*<([^<>\s]+)>\s*$/gim;
const VISIBLE_ENDS = 4;
/** An agent's own session: only its owner can open it, and it names the work. */
const SESSION_LINK = /https?:\/\/claude\.ai\/code\/[^\s)>\]]+/i;

/** The lines that each commit adds, with their place in the new file. */
export function addedLines(patch: string): readonly AddedLine[] {
  const found: AddedLine[] = [];
  let sha = '';
  let path = '';
  let line = 0;
  // Counted down from the hunk's own numbers: an added line can look like a header.
  let removedLeft = 0;
  let addedLeft = 0;
  for (const text of patch.split('\n')) {
    if (removedLeft > 0 || addedLeft > 0) {
      if (text.startsWith('+')) {
        found.push({ sha, path, line, text: text.slice(1) });
        line += 1;
        addedLeft -= 1;
      } else if (text.startsWith('-')) removedLeft -= 1;
      else if (!text.startsWith('\\')) {
        line += 1;
        addedLeft -= 1;
        removedLeft -= 1;
      }
      continue;
    }
    const hunk = HUNK.exec(text);
    if (hunk !== null) {
      removedLeft = Number(hunk[1] ?? 1);
      line = Number(hunk[2]);
      addedLeft = Number(hunk[3] ?? 1);
    } else if (text.startsWith(COMMIT_MARK)) sha = text.slice(COMMIT_MARK.length);
    else if (text.startsWith(NEW_FILE)) path = text.slice(NEW_FILE.length).replace(/^"?b\//, '');
  }
  return found;
}

function covered(secret: string): string {
  if (secret.length <= 2 * VISIBLE_ENDS) return '*'.repeat(secret.length);
  return `${secret.slice(0, VISIBLE_ENDS)}…${secret.slice(-VISIBLE_ENDS)}`;
}

const LEAKS: readonly (readonly [FindingKind, readonly RegExp[]])[] = [
  ['secret', SECRET_RULES],
  ['home-folder', HOME_FOLDER_RULES],
  ['private-mail', PRIVATE_MAIL_RULES],
  ['session-link', [SESSION_LINK]],
];

/** The same place has one form here: `C:\\Users`, as code writes it, and `C:/Users`. */
const oneSlash = (text: string): string => text.replace(/[\\/]+/g, '/');

type Scan = (text: string, where: string) => readonly ContributionFinding[];

/** A scan for the leaks above and for the person's own list of words. */
function scanFor(privateWords: readonly string[]): Scan {
  const words = privateWords.map((word) => word.trim().toLowerCase()).filter((word) => word !== '');
  return (raw, where) => {
    // UTF-16 read as bytes is its plain letters with a NUL beside each.
    const text = raw.replaceAll('\0', '');
    const hits = LEAKS.flatMap(([kind, rules]) =>
      rules.flatMap((rule) => {
        const match = rule.exec(kind === 'home-folder' ? oneSlash(text) : text)?.[0];
        if (match === undefined) return [];
        const found = kind === 'secret' ? covered(match) : match;
        return [{ kind, weight: 'blocks' as const, where, found }];
      }),
    );
    // Two rules can find the same folder, one with its drive and one without: one finding.
    const leaks = hits.filter(
      ({ kind, found }, i) =>
        !hits.slice(0, i).some((other) => other.kind === kind && other.found.includes(found)),
    );
    const lower = oneSlash(text.toLowerCase());
    const named = words
      .filter((word) => lower.includes(oneSlash(word)))
      .map((found) => ({ kind: 'private-word' as const, weight: 'blocks' as const, where, found }));
    return [...leaks, ...named];
  };
}

/** `12345+name@users.noreply.github.com`, or the older form without a number. */
function isNoreplyOf(login: string, email: string): boolean {
  const [name, host] = email.toLowerCase().split('@');
  return host === 'users.noreply.github.com' && name?.replace(/^\d+\+/, '') === login.toLowerCase();
}

function checkPeople(commit: ContributionCommit, login: string): readonly ContributionFinding[] {
  const where = `commit ${commit.sha.slice(0, SHORT_SHA)}`;
  const finding = (
    role: string,
    email: string,
    weight: ContributionFinding['weight'],
  ): ContributionFinding => ({ kind: 'author', weight, where, found: `${role} ${email}` });
  const isOwn = (email: string): boolean => isNoreplyOf(login, email);
  const trailers = [...commit.message.matchAll(TRAILER)]
    .map(([, role, email]) => ({ role: role!.toLowerCase(), email: email! }))
    .filter(({ email }) => !isOwn(email))
    // A second author can be right; a sign-off is the sender's own word.
    .map(({ role, email }) => finding(role, email, role === 'co-authored-by' ? 'look' : 'blocks'));
  return [
    ...(isOwn(commit.authorEmail) ? [] : [finding('author', commit.authorEmail, 'blocks')]),
    ...(isOwn(commit.committerEmail) || commit.committerEmail === GITHUB_COMMITTER
      ? []
      : [finding('committer', commit.committerEmail, 'blocks')]),
    ...trailers,
  ];
}

function checkCommit(
  commit: ContributionCommit,
  login: string,
  scan: Scan,
): readonly ContributionFinding[] {
  const where = `commit ${commit.sha.slice(0, SHORT_SHA)}`;
  const names = `${commit.authorName}\n${commit.committerName}`;
  // Git does not print what a merge brings in, so it cannot be read here.
  const merge: readonly ContributionFinding[] =
    commit.parents > 1
      ? [{ kind: 'merge', weight: 'blocks', where, found: 'a merge commit: rebase the branch' }]
      : [];
  return [
    ...checkPeople(commit, login),
    ...merge,
    ...scan(`${names}\n${commit.message}`, `${where}, message`),
  ];
}

/** What only the kind of a file says. */
function checkFile({ path, binary, searched }: ContributionFile): readonly ContributionFinding[] {
  const look = (kind: FindingKind, found: string): ContributionFinding => ({
    kind,
    weight: 'look',
    where: path,
    found,
  });
  return [
    // `.env.example` is honest, so a name alone does not block.
    ...(looksLikeSecretFilename(path.slice(path.lastIndexOf('/') + 1))
      ? [look('secret', 'a file with this name usually holds keys')]
      : []),
    ...(binary
      ? [
          look(
            'binary',
            searched
              ? 'not shown as text: only the plain letters in it were searched'
              : 'not text, so nothing in it was read',
          ),
        ]
      : []),
  ];
}

/** Every reason not to send `draft` as it is, the ones that block first. */
export function checkContribution(
  draft: ContributionDraft,
  privateWords: readonly string[],
  rules: readonly TargetRule[] = [],
): readonly ContributionFinding[] {
  const scan = scanFor(privateWords);
  const findings = [
    ...draft.commits.flatMap((commit) => checkCommit(commit, draft.login, scan)),
    ...scan(draft.branch, 'the name of the branch'),
    ...scan(draft.title, 'the title'),
    ...scan(draft.body, 'the text'),
    ...draft.files.flatMap(({ path }) => scan(path, `the name of ${path}`)),
    ...addedLines(draft.patch).flatMap(({ sha, path, line, text }) =>
      scan(text, `${path}:${line} in commit ${sha.slice(0, SHORT_SHA)}`),
    ),
    ...draft.files.flatMap(checkFile),
    ...checkFinished(draft, rules),
  ];
  const of = (weight: ContributionFinding['weight']): readonly ContributionFinding[] =>
    findings.filter((finding) => finding.weight === weight);
  return [...of('blocks'), ...of('look')];
}
