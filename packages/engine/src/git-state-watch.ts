// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Planted git state (THREAT-MODEL T17). git runs programs a repository's own
 * state names: a script in its hooks folder, and config such as
 * core.hooksPath, core.fsmonitor, an alias, a pager or an editor, a filter, a
 * diff or merge driver, a credential helper. A lane shares its .git folder
 * (config and hooks) with the operator's checkout, and git also reads the
 * user's global config, so what a firing writes there runs again in git
 * commands started after its session, the operator's own among them, where
 * no guard looks.
 *
 * Three layers stand in the way. The guard refuses the plain ways to write
 * them (guard.ts, SHARED GIT STATE); the engine's own git runs with hooks and
 * fsmonitor off (git-pins.ts); and this watch sees a write that got past
 * both. At takeoff a flight fingerprints every config entry git reads in its
 * root and every file in the hooks folders git runs from; once any differs,
 * the flight's settings latch closes on it (fly.ts): no further session, no
 * published head, and a stop. That is detection after the fact, like T16's:
 * the write has happened, and the operator is told before their own next
 * git command.
 */

import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { FileFingerprint } from './settings-watch.js';

/** Entries `-c` and GIT_CONFIG_COUNT set for one command: the engine's own pins among them. */
const COMMAND_SCOPE = 'command';

/**
 * What an ordinary flight writes to the shared config: rerere at each sync
 * (adapters/worktree.ts) and git-lfs's own bookkeeping. Keys as `git config
 * --list` prints them.
 */
const ORDINARY_CONFIG_WRITES: readonly RegExp[] = [
  /^rerere\.(?:enabled|autoupdate)$/,
  /^lfs\.repositoryformatversion$/,
  /^lfs\..+\.access$/,
];

interface ConfigEntry {
  readonly scope: string;
  readonly key: string;
  /** Null for a key written with no value, which git reads as true. */
  readonly value: string | null;
}

/** `git config --list --show-scope -z`: scope NUL key [LF value] NUL, entry after entry. */
function configEntries(listing: string): readonly ConfigEntry[] {
  const fields = listing.split('\0');
  const entries: ConfigEntry[] = [];
  for (let at = 0; at + 1 < fields.length; at += 2) {
    const scope = fields[at] as string;
    const item = fields[at + 1] as string;
    const newline = item.indexOf('\n');
    entries.push(
      newline < 0
        ? { scope, key: item, value: null }
        : { scope, key: item.slice(0, newline), value: item.slice(newline + 1) },
    );
  }
  return entries;
}

/**
 * One look at the config git reads in a root, from `git config --list
 * --show-scope -z`: one fingerprint per key and scope, over its values in
 * order. A value is hashed, never shown: it can carry a token.
 */
export function snapshotGitConfig(listing: string): readonly FileFingerprint[] {
  const values = new Map<string, (string | null)[]>();
  for (const { scope, key, value } of configEntries(listing)) {
    if (scope === COMMAND_SCOPE) continue;
    if (ORDINARY_CONFIG_WRITES.some((write) => write.test(key))) continue;
    const path = `git config ${key} (${scope})`;
    values.set(path, [...(values.get(path) ?? []), value]);
  }
  return [...values]
    .map(([path, list]) => ({
      path,
      fingerprint: `sha256:${createHash('sha256').update(JSON.stringify(list)).digest('hex')}`,
    }))
    .sort(
      // Stryker disable next-line EqualityOperator: the paths are Map keys, so
      // no two are equal, and `<` and `<=` put them in the same order.
      (a, b) => (a.path < b.path ? -1 : 1),
    );
}

function isInside(path: string, root: string): boolean {
  const rel = relative(root, path);
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/**
 * The hooks folders git runs from in `root` that the settings watch does not
 * read: the repository's own (`<common dir>/hooks`), and the one
 * core.hooksPath names when it lies outside the root, as git reads it (the
 * last entry outside the command scope; `~/` is the home folder, and a
 * relative path starts from the root, where git runs hooks). One inside
 * the root is either tracked (.husky, .githooks: settings-watch.ts) or made
 * there by an install, as husky makes .husky/_, which a gate's install does
 * in a fresh lane mid-flight (the guard refuses a firing's writes there).
 * Forward slashes.
 */
export function hookFolders(listing: string, root: string, commonDir: string): readonly string[] {
  let named: string | null = null;
  for (const { scope, key, value } of configEntries(listing)) {
    if (scope !== COMMAND_SCOPE && key === 'core.hookspath') named = value;
  }
  const folders = [join(commonDir, 'hooks')];
  // An empty value, or a key with none, names no folder: git reads it as unset.
  if (named) {
    const expanded = named.startsWith('~/')
      ? join(homedir(), named.slice(2))
      : resolve(root, named);
    if (!isInside(expanded, root)) folders.push(expanded);
  }
  return folders.map((folder) => folder.split('\\').join('/'));
}

/** One line naming what changed, for the flight log. */
export function describeGitStateChange(paths: readonly string[]): string {
  return `GIT STATE CHANGED — ${paths.join(', ')} changed since takeoff. git runs what they name outside the guard, in the operator's own git commands too; no further Claude Code session starts in this flight (THREAT-MODEL T17)`;
}

/** Why a flight whose git-state baseline has blind spots does not start. */
export function describeUnreadableGitState(paths: readonly string[], root: string): string {
  return `GIT STATE NOT READABLE IN FULL — for ${root} the flight could not read ${paths.join(', ')}, so a later change there could go unseen; this flight does not start (THREAT-MODEL T17). Make them readable or remove them, and fly again.`;
}
