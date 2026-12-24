// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { spawn } from 'node:child_process';
import {
  loginTerminalCommand,
  launchClaudeLogin,
  realLoginSpawn,
} from '../../src/connection/login.js';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));

// spawn's return type/overloads aren't worth fighting from a test double —
// same untyped-mock approach as apps/dashboard/test/connection/cli-probe.test.ts.
const spawnMock = vi.mocked(spawn) as unknown as {
  mockReset(): void;
  mockImplementation(impl: (...args: unknown[]) => unknown): void;
  mockImplementationOnce(impl: (...args: unknown[]) => unknown): void;
  mock: { calls: unknown[][] };
};

describe('loginTerminalCommand', () => {
  it('opens a cmd terminal running claude on Windows', () => {
    const cmd = loginTerminalCommand('win32', 'login');
    expect(cmd).toEqual({
      bin: 'cmd',
      args: ['/c', 'start', 'AUTOPILOT Claude login', 'cmd', '/k', 'claude'],
    });
  });

  it('uses setup-token when asked', () => {
    const cmd = loginTerminalCommand('win32', 'setup-token');
    expect(cmd).toEqual({
      bin: 'cmd',
      args: ['/c', 'start', 'AUTOPILOT Claude login', 'cmd', '/k', 'claude setup-token'],
    });
  });

  it('uses Terminal via osascript on macOS', () => {
    const cmd = loginTerminalCommand('darwin', 'login');
    expect(cmd).toEqual({
      bin: 'osascript',
      args: ['-e', 'tell application "Terminal" to do script "claude"'],
    });
  });

  it('uses x-terminal-emulator on Linux', () => {
    expect(loginTerminalCommand('linux', 'login')).toEqual({
      bin: 'x-terminal-emulator',
      args: ['-e', 'claude'],
    });
  });
});

describe('launchClaudeLogin', () => {
  it('spawns the platform command and says what to do when no window appears', async () => {
    const calls: { bin: string; args: readonly string[] }[] = [];
    const result = await launchClaudeLogin('setup-token', 'linux', (bin, args) => {
      calls.push({ bin, args });
      return Promise.resolve(true);
    });
    expect(calls).toEqual([{ bin: 'x-terminal-emulator', args: ['-e', 'claude setup-token'] }]);
    expect(result.launched).toBe(true);
    expect(result.message).toContain('"claude setup-token". If none appears, run that command');
  });

  it('does not claim a terminal when none could be opened: it gives the command', async () => {
    const result = await launchClaudeLogin('setup-token', 'linux', () => Promise.resolve(false));
    expect(result.launched).toBe(false);
    expect(result.message).toContain('No terminal could be opened');
    expect(result.message).toContain('run: claude setup-token.');
  });
});

describe('realLoginSpawn', () => {
  beforeEach(() => {
    spawnMock.mockReset();
  });

  /** A child that reports one event as soon as somebody listens for it. */
  function childThat(event: 'spawn' | 'error') {
    const listen = vi.fn((name: string, listener: () => void) => {
      if (name === event) listener();
    });
    return { on: listen, once: listen, unref: vi.fn() };
  }

  it('spawns detached + ignored stdio and unrefs the child', async () => {
    const child = childThat('spawn');
    spawnMock.mockImplementation(() => child);

    expect(await realLoginSpawn('x-terminal-emulator', ['-e', 'claude'])).toBe(true);

    expect(spawnMock.mock.calls).toHaveLength(1);
    const [bin, args, options] = spawnMock.mock.calls[0] as [string, string[], object];
    expect(bin).toBe('x-terminal-emulator');
    expect(args).toEqual(['-e', 'claude']);
    expect(options).toMatchObject({ detached: true, stdio: 'ignore', windowsHide: false });
    expect(child.unref).toHaveBeenCalledOnce();
  });

  it('reports a missing terminal instead of crashing or staying silent', async () => {
    spawnMock.mockImplementation(() => childThat('error'));
    expect(await realLoginSpawn('missing-terminal', [])).toBe(false);
  });

  it('reports false when spawn throws synchronously', async () => {
    spawnMock.mockImplementationOnce(() => {
      throw new Error('EACCES');
    });
    expect(await realLoginSpawn('claude', [])).toBe(false);
  });
});
