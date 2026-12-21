// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * WHAT GIT KNOWS ABOUT THE WATCHED SETTINGS (THREAT-MODEL T16).
 *
 * The planted-settings watch (`@autopilot/engine` settings-watch.ts) compares
 * the files under `.claude/` and `.mcp.json` with what they were at takeoff.
 * Two things that comparison cannot see on its own, which git can:
 *
 * A REUSED LANE. A lane's worktree outlives its flight, and git carries only
 * commits from one flight to the next: an untracked or ignored file a firing
 * planted (`.claude/settings.local.json`, a hook script), a tracked one it
 * changed, or one it told git to look away from (skip-worktree,
 * assume-unchanged) is still there at the next launch, and would become that
 * flight's baseline. So before the baseline a lane must hold nothing under
 * the watched paths but committed, unchanged files
 * ({@link unaccountedLaneSettings}).
 *
 * A HIDDEN COMMIT. A firing can commit a change and then put the old bytes
 * back on disk behind a skip-worktree bit: the files match takeoff, the head
 * still carries the change to the shared branch. So the commits since
 * takeoff are read too ({@link committedSettingsChanges}), and at launch the
 * lane's own commits, which a flight stopped before its after-firing check
 * left unmarked ({@link laneCommitsSettingsChanges}).
 *
 * Every watched path is matched in any letter case: where core.ignorecase is
 * false a commit can spell it `.Claude`, and a case-insensitive file system
 * checks that out into `.claude`.
 *
 * Pure: git runs through the {@link GitRunner} the caller hands in. Every git
 * failure is reported as a path, so it stops the flight rather than letting a
 * check pass that never ran.
 */

import { UNWATCHED_PATHS, WATCHED_PATHS } from '@autopilot/engine';

/** Runs git with these arguments in the flight root and returns its stdout; throws if git fails. */
export type GitRunner = (args: readonly string[]) => string;

/**
 * The watched paths as a git pathspec, after a `--`: each in any letter
 * case, and the unwatched ones excluded exactly as spelled (a case variant of
 * an unwatched path stays watched, as it does on disk).
 */
export function settingsPathspec(): readonly string[] {
  return [
    '--',
    ...WATCHED_PATHS.map((path) => `:(icase)${path}`),
    ...UNWATCHED_PATHS.map((path) => `:(exclude)${path}`),
  ];
}

/** Every path any of the lists names, once, sorted by code unit. */
export function allPaths(...lists: readonly (readonly string[])[]): readonly string[] {
  return [...new Set(lists.flat())].sort();
}

/** NUL-separated fields, the empty ones dropped. */
function fields(output: string): readonly string[] {
  return output.split('\0').filter((field) => field !== '');
}

/**
 * The paths of `git status --porcelain=v1 -z`: each entry is two status
 * letters, a space and the path; a rename or copy (R or C in either letter)
 * is followed by its original path as a field of its own.
 */
export function pathsFromStatus(output: string): readonly string[] {
  const paths: string[] = [];
  let origin = false;
  for (const field of fields(output)) {
    if (origin) {
      paths.push(field);
      origin = false;
      continue;
    }
    paths.push(field.slice(3));
    origin = /[RC]/.test(field.slice(0, 2));
  }
  return paths;
}

/**
 * The paths `git ls-files -v -z` marks as hidden from git status: `S` is
 * skip-worktree, a lower-case tag is assume-unchanged.
 */
export function hiddenPathsFromLsFiles(output: string): readonly string[] {
  return fields(output)
    .filter((entry) => {
      const tag = entry.charAt(0);
      return tag === 'S' || tag !== tag.toUpperCase();
    })
    .map((entry) => entry.slice(2));
}

/** A git failure as one line: execFileSync puts the command first and git's stderr after it. */
function messageOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' / ');
}

/**
 * Every path under the watched ones that git cannot vouch for: untracked,
 * ignored, changed against the index or HEAD, or hidden from git status.
 * Empty means every watched file is committed and unchanged.
 */
export function unaccountedLaneSettings(run: GitRunner): readonly string[] {
  try {
    const spec = settingsPathspec();
    return allPaths(
      pathsFromStatus(
        run(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignored', ...spec]),
      ),
      hiddenPathsFromLsFiles(run(['ls-files', '-v', '-z', ...spec])),
    );
  } catch (error) {
    return [`(git could not list them: ${messageOf(error)})`];
  }
}

/**
 * Why a reused lane may not take off: no head to compare its later commits
 * with, or anything under the watched paths git cannot account for.
 */
export function laneTakeoffRefusals(run: GitRunner, head: string): readonly string[] {
  return allPaths(
    head === '' ? ['(the lane head, which git could not read)'] : [],
    unaccountedLaneSettings(run),
  );
}

/**
 * Every watched path the lane's own commits change: those on HEAD that
 * `branch`, the shared flight branch, does not have, which is what a
 * catch-up would carry into the operator's checkout. Without a branch to
 * compare with (none, or a detached HEAD) the answer is a refusal.
 */
export function laneCommitsSettingsChanges(run: GitRunner, branch: string): readonly string[] {
  if (branch === '' || branch === 'HEAD') return ['(no shared branch to compare the lane with)'];
  try {
    return allPaths(
      fields(
        run([
          'diff',
          '--name-only',
          '--no-renames',
          '-z',
          `${branch}...HEAD`,
          ...settingsPathspec(),
        ]),
      ),
    );
  } catch (error) {
    return [`(git could not compare the lane with ${branch}: ${messageOf(error)})`];
  }
}

/**
 * Every watched path whose committed content differs between `since` (the
 * takeoff head) and HEAD, renames read as a deletion and an addition. An
 * empty `since` is a branch with no commit at takeoff: there is nothing to
 * compare with, and nothing a sync-back could publish from it, so nothing
 * is reported. A lane always has a commit.
 */
export function committedSettingsChanges(run: GitRunner, since: string): readonly string[] {
  if (since === '') return [];
  try {
    return allPaths(
      fields(
        run(['diff', '--name-only', '--no-renames', '-z', since, 'HEAD', ...settingsPathspec()]),
      ),
    );
  } catch (error) {
    return [`(git could not compare them with takeoff: ${messageOf(error)})`];
  }
}

/** Why a reused lane is refused at takeoff, and what the operator can do. */
export function describeUnaccountedSettings(paths: readonly string[], root: string): string {
  return `CLAUDE CODE SETTINGS OR GIT HOOKS NOT ACCOUNTED FOR — in the lane checkout ${root}, git does not show these as committed and unchanged: ${paths.join(', ')}. A reused lane can carry them over from an earlier flight, so this flight does not start (THREAT-MODEL T16, T17). Look at each one, then delete it, restore it or commit it on purpose, and fly again.`;
}

/** Why a lane whose own commits change watched files is refused at launch. */
export function describeLaneSettingsCommits(
  paths: readonly string[],
  lane: string,
  branch: string,
): string {
  return `CLAUDE CODE SETTINGS OR GIT HOOKS IN THE LANE'S OWN COMMITS — ${lane} changes ${paths.join(', ')} in commits ${branch} does not have. A flight stopped before it could park its head may have left them, and the catch-up would carry them into the operator's checkout, so this flight does not start (THREAT-MODEL T16, T17). Look at them (git log ${branch}..${lane} -- ${WATCHED_PATHS.join(' ')}), then reset the lane onto ${branch}, keeping a ref to its head, or merge the change on purpose, and fly again.`;
}
