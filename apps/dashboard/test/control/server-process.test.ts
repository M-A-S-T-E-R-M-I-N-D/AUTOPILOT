// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import {
  commandLineOf,
  isAnyServer,
  killServer,
  runsServerEntry,
  type KillFn,
} from '../../src/control/server-process.js';

describe('isAnyServer', () => {
  it('knows the server of any AUTOPILOT folder, and nothing else', () => {
    expect(isAnyServer('node apps/dashboard/dist/server/main.js')).toBe(true);
    expect(
      isAnyServer('"node.exe" C:\\Users\\operator\\apps\\dashboard\\dist\\server\\main.js'),
    ).toBe(true);
    expect(isAnyServer('node dist/server/main.js')).toBe(true);
    expect(isAnyServer('node other-dist/server/main.js')).toBe(false);
    expect(isAnyServer('node /srv/shop/dist/server/main.js')).toBe(false);
    expect(isAnyServer('ssh -L 4317:localhost:4317 devbox')).toBe(false);
    expect(isAnyServer(null)).toBe(false);
  });
});

describe('commandLineOf', () => {
  it('asks the system of each platform about exactly one process', () => {
    const run = vi.fn((_bin: string, _args: readonly string[]) => ' node main.js \n');
    expect(commandLineOf(42, 'win32', run)).toBe('node main.js');
    expect(run.mock.calls[0]?.[0]).toBe('powershell.exe');
    expect(run.mock.calls[0]?.[1].at(-1)).toContain('ProcessId=42');
    commandLineOf(42, 'linux', run);
    expect(run).toHaveBeenLastCalledWith('cat', ['/proc/42/cmdline']);
    commandLineOf(42, 'darwin', run);
    expect(run).toHaveBeenLastCalledWith('ps', ['-ww', '-o', 'args=', '-p', '42']);
  });

  it('says "not known" when the system does not answer', () => {
    const fails = () => {
      throw new Error('ENOENT');
    };
    expect(commandLineOf(42, 'linux', fails)).toBeNull();
    expect(commandLineOf(42, 'win32', () => '\r\n')).toBeNull();
  });
});

describe('runsServerEntry', () => {
  const entry = 'C:\\Users\\Operator\\Repo\\dist\\server\\main.js';

  it('knows the server by its own file, whatever the slashes and the case on Windows', () => {
    expect(
      runsServerEntry('node.exe "c:/users/operator/repo/dist/server/main.js"', entry, 'win32'),
    ).toBe(true);
    expect(runsServerEntry('node\0/repo/main.js\0', '/repo/main.js', 'linux')).toBe(true);
  });

  it('refuses another program, and another checkout', () => {
    expect(runsServerEntry('chrome.exe', entry, 'win32')).toBe(false);
    expect(runsServerEntry('node /Repo/main.js', '/repo/main.js', 'linux')).toBe(false);
  });
});

describe('killServer', () => {
  it('ends the process itself when it leads no group (started in a terminal)', () => {
    const kill = vi.fn<KillFn>((pid) => {
      if (pid < 0) throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
    });
    killServer(42, 'linux', kill);
    expect(kill.mock.calls).toEqual([
      [-42, 'SIGKILL'],
      [42, 'SIGKILL'],
    ]);
  });

  it('is done after the group when there is one, and never throws for a process that is gone', () => {
    const kill = vi.fn<KillFn>();
    killServer(42, 'darwin', kill);
    expect(kill.mock.calls).toEqual([[-42, 'SIGKILL']]);
    const gone = () => {
      throw new Error('ESRCH');
    };
    expect(() => killServer(42, 'linux', gone)).not.toThrow();
  });

  it('leaves Windows to its own tree kill', () => {
    const kill = vi.fn<KillFn>();
    const killTree = vi.fn();
    killServer(42, 'win32', kill, killTree);
    expect(killTree).toHaveBeenCalledWith(42);
    expect(kill).not.toHaveBeenCalled();
  });
});
