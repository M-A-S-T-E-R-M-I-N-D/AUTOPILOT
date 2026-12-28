// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** What can be prepared from a checkout: its branches, and the repositories on
 *  GitHub that its remotes name. It reads this checkout only. */

import type { CliExec } from '../connection/cli-probe.js';
import { repoFromRemoteUrl } from '../flight/project-repo.js';

export interface ContributionTarget {
  readonly remote: string;
  /** `owner/name` on GitHub. */
  readonly repo: string;
  /** The branch that repository works on, or null when this checkout does not say. */
  readonly base: string | null;
}

export interface ContributionChoices {
  /** The one with the newest commit first. */
  readonly branches: readonly string[];
  readonly targets: readonly ContributionTarget[];
}

const MAX_BRANCHES = 100;
const HEADS = 'refs/heads/';

export async function contributionChoices(
  root: string,
  exec: CliExec,
): Promise<ContributionChoices> {
  const read = async (...args: readonly string[]): Promise<string> => {
    const run = await exec('git', ['-C', root, ...args]);
    return run.code === 0 ? run.stdout.trim() : '';
  };
  const lines = (text: string): readonly string[] => text.split(/\r?\n/).filter(Boolean);
  const heads = await read(
    'for-each-ref',
    '--sort=-committerdate',
    `--count=${MAX_BRANCHES}`,
    '--format=%(refname)',
    HEADS,
  );
  const targetOf = async (remote: string): Promise<readonly ContributionTarget[]> => {
    const repo = repoFromRemoteUrl(await read('remote', 'get-url', remote));
    if (repo === null) return [];
    const folder = `refs/remotes/${remote}/`;
    const head = await read('symbolic-ref', '-q', `${folder}HEAD`);
    return [{ remote, repo, base: head.startsWith(folder) ? head.slice(folder.length) : null }];
  };
  const targets = await Promise.all(lines(await read('remote')).map(targetOf));
  return {
    branches: lines(heads).map((ref) => ref.slice(HEADS.length)),
    targets: targets.flat(),
  };
}
