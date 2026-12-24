// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Launch the official Claude Code login for the user. The OAuth flow itself is
 * owned by the `claude` CLI (it opens the browser and, on success, stores the
 * subscription credentials the harness then uses). A web button can't perform
 * OAuth, but it can open a terminal running the CLI so the whole thing happens
 * from one click. The command is a pure, per-platform value so it's testable
 * without spawning anything.
 */

import { spawn } from 'node:child_process';

export type LoginKind = 'login' | 'setup-token';

export interface LaunchCommand {
  readonly bin: string;
  readonly args: readonly string[];
}

/** `claude` starts the browser login (stores creds); `setup-token` mints a token. */
function claudeInvocation(kind: LoginKind): string {
  return kind === 'setup-token' ? 'claude setup-token' : 'claude';
}

/**
 * The command that opens a terminal running the chosen Claude login, per platform.
 * argv-structured; the inner `claude …` is a fixed literal (never user input).
 */
export function loginTerminalCommand(platform: NodeJS.Platform, kind: LoginKind): LaunchCommand {
  const claude = claudeInvocation(kind);
  if (platform === 'win32') {
    // ASCII-only window title (some code pages mangle non-ASCII in `start`).
    return { bin: 'cmd', args: ['/c', 'start', 'AUTOPILOT Claude login', 'cmd', '/k', claude] };
  }
  if (platform === 'darwin') {
    return {
      bin: 'osascript',
      args: ['-e', `tell application "Terminal" to do script "${claude}"`],
    };
  }
  return { bin: 'x-terminal-emulator', args: ['-e', claude] };
}

/** Starts a program; resolves to whether it started at all. */
export type LoginSpawn = (bin: string, args: readonly string[]) => Promise<boolean>;

/** What the page tells the person after the click. */
export interface TerminalLaunch {
  readonly launched: boolean;
  readonly message: string;
}

/** Real spawn: detached + unref. A missing terminal must not crash us, but it
 *  must be known: many Linux systems have no `x-terminal-emulator`. */
export const realLoginSpawn: LoginSpawn = (bin, args) =>
  new Promise((resolve) => {
    try {
      const child = spawn(bin, [...args], { detached: true, stdio: 'ignore', windowsHide: false });
      child.once('spawn', () => resolve(true));
      // `on`, not `once`: a later error without a listener would end the server.
      child.on('error', () => resolve(false));
      child.unref();
    } catch {
      resolve(false);
    }
  });

/** The terminal program can start and still show no window, so even the good
 *  answer names the command to run by hand. */
export function terminalMessage(launched: boolean, command: string, next: string): string {
  return launched
    ? `Opening a terminal that runs "${command}". If none appears, run that command yourself. ${next}`
    : `No terminal could be opened from here. Open one yourself and run: ${command}. ${next}`;
}

const NEXT_STEP: Readonly<Record<LoginKind, string>> = {
  'setup-token': 'Authorize in the browser, then copy the token it prints and paste it below.',
  login: 'Finish the login there.',
};

/** Launch the login in a terminal, and say truly whether one could be opened. */
export async function launchClaudeLogin(
  kind: LoginKind,
  platform: NodeJS.Platform = process.platform,
  spawnImpl: LoginSpawn = realLoginSpawn,
): Promise<TerminalLaunch> {
  const { bin, args } = loginTerminalCommand(platform, kind);
  const launched = await spawnImpl(bin, args);
  return { launched, message: terminalMessage(launched, claudeInvocation(kind), NEXT_STEP[kind]) };
}
