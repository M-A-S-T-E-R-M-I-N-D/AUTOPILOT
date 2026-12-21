// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Planted Claude Code settings (THREAT-MODEL T16). A Claude Code session
 * reads the project's `.claude/` folder and `.mcp.json` when it starts, and
 * runs what they name as plain processes the PreToolUse guard never sees:
 * the `env` block, `apiKeyHelper` and hooks of `settings.json`, the shell
 * lines of a skill, an agent or a command, the hook scripts those name, and
 * the MCP servers of `.mcp.json`. A firing's own Bash can write any of them:
 * Claude Code refuses its Write and Edit tools there, not a shell command.
 * `settings.local.json` no longer loads in a flight (`--setting-sources
 * project`), but a firing that writes it still plants it for the next
 * session anyone starts in that checkout.
 *
 * So a flight takes a snapshot of every file under those paths at takeoff
 * and, once any of them differs, starts no further session in its root
 * ({@link withSettingsWatch}), never publishes the head, and stops. That is
 * detection between sessions, not prevention inside one: the session that
 * wrote the file has already run.
 */

import type { ModelPort, ModelResponse } from './ports.js';

/** What a flight watches, relative to its root: folders are watched whole. */
export const CLAUDE_SETTINGS_PATHS: readonly string[] = ['.claude', '.mcp.json'];

/**
 * Left out of the watch: Claude Code's own worktree checkouts. Each is a whole
 * copy of a repository (big, and changed by any session working in it), and
 * no session started in the flight root loads the settings inside one.
 */
export const CLAUDE_SETTINGS_UNWATCHED: readonly string[] = ['.claude/worktrees'];

/**
 * Tracked git hook folders, watched the same way (THREAT-MODEL T17): a
 * repository whose core.hooksPath names one (husky's `.husky`, a plain
 * `.githooks`) runs its scripts in the operator's next commit or push, as
 * the operator, outside the guard. A firing changes them with an ordinary
 * edit, and a landing merges the change into the operator's checkout. The
 * engine's own git never runs them (git-pins.ts).
 */
export const GIT_HOOK_PATHS: readonly string[] = ['.husky', '.githooks'];

/**
 * Left out: husky's shims, generated and ignored, rewritten by the install a
 * gate runs first in a fresh lane. They only call the tracked hooks.
 */
export const GIT_HOOK_UNWATCHED: readonly string[] = ['.husky/_'];

/** Every path the watch reads, relative to the flight root. */
export const WATCHED_PATHS: readonly string[] = [...CLAUDE_SETTINGS_PATHS, ...GIT_HOOK_PATHS];

/** Every path the watch leaves out. */
export const UNWATCHED_PATHS: readonly string[] = [
  ...CLAUDE_SETTINGS_UNWATCHED,
  ...GIT_HOOK_UNWATCHED,
];

/** One file found under a watched path, and what its bytes were. */
export interface FileFingerprint {
  readonly path: string;
  readonly fingerprint: string;
}

/**
 * Lists every file at or under `paths` (relative to the root it reads), none
 * at or under `skip`, each with a fingerprint: the same string for the same
 * bytes, and a different one for anything it could not read. A path it found
 * but could not look into is listed itself, so it can never read as absent.
 */
export interface SettingsReader {
  snapshot(paths: readonly string[], skip: readonly string[]): readonly FileFingerprint[];
}

/** One look at every watched file: the takeoff baseline, and each check after it. */
export function snapshotSettings(reader: SettingsReader): readonly FileFingerprint[] {
  return reader.snapshot(WATCHED_PATHS, UNWATCHED_PATHS);
}

/** Every path changed, created or deleted between two snapshots, sorted. */
export function changedPaths(
  before: readonly FileFingerprint[],
  after: readonly FileFingerprint[],
): readonly string[] {
  const was = new Map(before.map((file) => [file.path, file.fingerprint] as const));
  const now = new Map(after.map((file) => [file.path, file.fingerprint] as const));
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((path) => was.get(path) !== now.get(path))
    .sort();
}

/**
 * Every path in a snapshot whose bytes were not read (`unreadable:*`,
 * `special`, `too-deep`, `too-many`), in snapshot order. Taken at takeoff,
 * any of them is a blind spot: a later change behind it reads the same.
 */
export function unvouchedPaths(snapshot: readonly FileFingerprint[]): readonly string[] {
  return snapshot
    .filter((file) => !file.fingerprint.startsWith('sha256:'))
    .map((file) => file.path);
}

/** Why a flight whose baseline has blind spots does not start. */
export function describeUnvouchedSettings(paths: readonly string[], root: string): string {
  return `CLAUDE CODE SETTINGS OR GIT HOOKS NOT READABLE IN FULL — under ${root} the flight could not read ${paths.join(', ')} (unreadable, neither file nor folder, or past the watch's depth or size limit), so a later change there could go unseen; this flight does not start (THREAT-MODEL T16, T17). Make them readable files or remove them, and fly again.`;
}

/** One line naming the changed files, for the flight log. */
export function describeSettingsChange(paths: readonly string[]): string {
  return `CLAUDE CODE SETTINGS OR GIT HOOKS CHANGED — ${paths.join(', ')} changed since takeoff; no further Claude Code session starts in this flight (THREAT-MODEL T16, T17)`;
}

/**
 * What a refused call answers. It names no file: the firing reads a dead
 * session's output for quota words (resilience.ts), and a skill folder may be
 * called anything, "rate-limit" included. The flight log names the files.
 */
export const SETTINGS_CHANGE_REFUSAL =
  'CLAUDE CODE SETTINGS, GIT HOOKS OR GIT CONFIG CHANGED since takeoff: this session was not started (THREAT-MODEL T16, T17); the flight log names what changed';

/**
 * Wraps a model port so it starts no session once `changed` names a file.
 * The call then answers what a CLI that never started answers (exit 1, no
 * envelope, the reason as its output), and the firing records it like any
 * other death. `changed` is asked before every call, so a later call in the
 * same firing (a quota fallback, the finish-line extension, the commit
 * review) is refused too.
 */
export function withSettingsWatch(inner: ModelPort, changed: () => readonly string[]): ModelPort {
  return {
    invoke: (model, prompt, resumeSessionId, caps) => {
      if (changed().length > 0) {
        const refused: ModelResponse = {
          stdout: SETTINGS_CHANGE_REFUSAL,
          exitCode: 1,
          envelope: null,
        };
        return Promise.resolve(refused);
      }
      return inner.invoke(model, prompt, resumeSessionId, caps);
    },
  };
}
