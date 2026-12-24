// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import { createCliVersionProbe, SHELL_ONLY_CLAUDE } from '../../src/flight/claude-cli-probe.js';
import { MIN_CLAUDE_CODE_VERSION } from '../../src/flight/preflight.js';

const GOOD = `${MIN_CLAUDE_CODE_VERSION} (Claude Code)`;
const absent = (): never => {
  throw Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' });
};

describe('createCliVersionProbe', () => {
  it('asks again after a missing, an old or an unreadable answer, and keeps one that may fly', () => {
    const run = vi
      .fn<(inShell: boolean) => string>()
      .mockImplementationOnce(absent)
      .mockReturnValueOnce('2.0.1 (Claude Code)')
      .mockReturnValueOnce('Claude Code')
      .mockReturnValue(GOOD);
    const probe = createCliVersionProbe(run, 'linux');
    expect(probe()).toBeNull();
    expect(probe()).toBe('2.0.1 (Claude Code)');
    expect(probe()).toBe('Claude Code');
    expect(probe()).toBe(GOOD);
    expect(probe()).toBe(GOOD);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it('starts it as a flight does, and on Windows says when only a shell can', () => {
    const npmCopy = vi.fn((inShell: boolean) => (inShell ? GOOD : absent()));
    expect(createCliVersionProbe(npmCopy, 'win32')()).toBe(SHELL_ONLY_CLAUDE);
    expect(npmCopy.mock.calls).toEqual([[false], [true]]);
    expect(createCliVersionProbe(npmCopy, 'linux')()).toBeNull();
    expect(createCliVersionProbe(absent, 'win32')()).toBeNull();
  });

  it('a claude that is there but did not answer is not called an npm copy', () => {
    const run = vi.fn((inShell: boolean) => {
      if (inShell) return GOOD;
      throw Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' });
    });
    expect(createCliVersionProbe(run, 'win32')()).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
