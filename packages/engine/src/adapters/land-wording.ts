// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What a refused landing tells the person who asked for it: that the work is
 * safe, and what to do next. "fatal" and "dirty" read like lost work to someone
 * who sees them for the first time.
 */

export const DIRTY_TREE_REFUSAL =
  'Not landed yet: this folder has changes that are not committed. ' +
  "Commit them (or run git stash -u), then land again. The flight's work is safe.";

export interface FailedMerge {
  readonly branch: string;
  readonly base: string;
  /** `git merge --abort` worked, so there was a half-done merge and it is gone. */
  readonly isUndone: boolean;
  /** The flight's branch is checked out again. */
  readonly isBack: boolean;
}

/** The sentence after git's own reason. It promises only what git confirmed. */
export function afterFailedMerge({ branch, base, isUndone, isBack }: FailedMerge): string {
  if (!isBack) {
    return (
      `Your commits are still on '${branch}', but this folder was left on '${base}'. ` +
      `Run: git status, then git merge --abort if a merge is open, then git checkout ${branch}.`
    );
  }
  // Nothing to abort: git refused before it merged, so there are no marked files.
  if (!isUndone) return `Nothing was lost: your work is still on '${branch}'.`;
  return (
    `Nothing was lost: the merge was undone and your work is still on '${branch}'. ` +
    `To finish by hand: git checkout ${base}, git merge ${branch}, fix the marked files, commit.`
  );
}
