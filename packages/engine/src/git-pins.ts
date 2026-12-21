// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The engine's own git runs with hooks and fsmonitor off (THREAT-MODEL T17).
 *
 * A lane shares its repository's .git folder with the operator's checkout. A
 * hook dropped in its hooks folder, a `core.hooksPath` or `core.fsmonitor`
 * written to .git/config, or a tracked hook a lane commits under `.husky/`,
 * runs in whatever git command touches the repository next. When that
 * command is the engine's (the status after a session, a checkpoint commit,
 * the merge that lands a lane), it runs as the operator, outside the guard,
 * before any watch has looked. A `-c` on the command line outranks every
 * config file, so these two pins hold whatever the repository says.
 *
 * Only these two: they are the ones the engine's everyday commands (status,
 * add, commit, merge, checkout, worktree add) set off on their own. A filter,
 * a diff or merge driver needs a config value AND a .gitattributes line; the
 * guard refuses the config write and the flight's watch sees it
 * (git-state-watch.ts).
 *
 * Every git the engine, the pre-flight backup and the flight runner start on
 * their own carries them; apps/dashboard/test/flight/git-exec-census.test.ts
 * fails on a spawn of a literal 'git' that does not (a binary named through a
 * variable is not seen). Two consequences:
 * - Git LFS uploads a branch's files from its pre-push hook, so the landing
 *   push uploads them itself (GitVcs.pushBranch).
 * - A git command an operator starts from a dashboard button (update, GitHub
 *   sync, release, contribute) is not pinned: it runs as the same command
 *   typed in a terminal would, the repository's own hooks included.
 */

import { join } from 'node:path';

/**
 * A hooks folder that cannot exist: a path below a regular file (the Node
 * binary running this process), so no folder, hence no hook, is ever there.
 * Not `/dev/null`: on Windows git reads that as `\dev\null` on the current
 * drive, a folder anyone can create.
 */
export const NO_HOOKS_PATH: string = join(process.execPath, 'autopilot-git-hooks-off');

/** The `-c` pairs that go in front of every git argv the engine runs. */
export const ENGINE_GIT_PINS: readonly string[] = [
  '-c',
  `core.hooksPath=${NO_HOOKS_PATH}`,
  '-c',
  'core.fsmonitor=false',
];
