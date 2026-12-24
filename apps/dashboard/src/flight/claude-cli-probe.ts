// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Which `claude` a flight would start, asked the way the flight starts it.
 *
 * The flight spawns `claude` with no shell (`packages/engine/src/adapters/
 * claude-cli.ts`). On Windows that finds a `claude.exe` only: npm installs a
 * `claude.cmd`, which a terminal runs and a bare spawn does not (ENOENT). The
 * old probe asked through a shell, so an npm copy passed the preflight and
 * then no flight could start.
 */

import { execFileSync } from 'node:child_process';
import { isClaudeCodeCurrent } from './preflight.js';

/** A `claude` that only a shell can start: npm's copy, on Windows. */
export const SHELL_ONLY_CLAUDE = { shellOnly: true } as const;

/** The `claude --version` line, null when the binary is not there, or
 *  {@link SHELL_ONLY_CLAUDE} when it is there but no flight can start it. */
export type CliVersionProbe = () => string | null | typeof SHELL_ONLY_CLAUDE;

/** Runs `claude --version`, in a shell or without one; throws on any failure. */
export type RunClaudeVersion = (inShell: boolean) => string;

const runClaudeVersion: RunClaudeVersion = (inShell) =>
  execFileSync('claude', ['--version'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15_000,
    shell: inShell,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

function answersInShell(run: RunClaudeVersion): boolean {
  try {
    run(true);
    return true;
  } catch {
    return false;
  }
}

/**
 * A probe that keeps only an answer that may fly: the first refusal used to
 * stay for the life of the dashboard, so a person who installed or updated
 * Claude Code as told read the same refusal again.
 */
export function createCliVersionProbe(
  run: RunClaudeVersion,
  platform: NodeJS.Platform = process.platform,
): CliVersionProbe {
  let current: string | null = null;
  return () => {
    if (current !== null) return current;
    try {
      const version = run(false);
      if (isClaudeCodeCurrent(version)) current = version;
      return version;
    } catch (err) {
      // Only "no such program" can mean an npm copy; a timeout is not one.
      const isAbsent = (err as { code?: unknown }).code === 'ENOENT';
      return isAbsent && platform === 'win32' && answersInShell(run) ? SHELL_ONLY_CLAUDE : null;
    }
  };
}

export const defaultCliVersionProbe: CliVersionProbe = createCliVersionProbe(runClaudeVersion);
