// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  MIN_VERSION_SOURCE,
  claudeCheck,
  parseMinClaudeVersion,
  probeClaude,
} from '../../../../scripts/setup-claude.mjs';
import { MIN_CLAUDE_CODE_VERSION } from '../../src/flight/preflight.js';

const absent = (): never => {
  throw Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' });
};
const checkOf = (version: string) => claudeCheck({ kind: 'found', version }, '2.1.345');

describe('setup and takeoff judge Claude Code alike', () => {
  it('reads the minimum version that takeoff uses, from the same line', () => {
    const source = readFileSync(
      new URL(`../../../../${MIN_VERSION_SOURCE}`, import.meta.url),
      'utf8',
    );
    expect(parseMinClaudeVersion(source)).toBe(MIN_CLAUDE_CODE_VERSION);
    expect(parseMinClaudeVersion('nothing here')).toBeNull();
  });

  it('is the version the README asks for, before anybody clones', () => {
    const readme = readFileSync(new URL('../../../../README.md', import.meta.url), 'utf8');
    const start = readme.slice(0, readme.indexOf('## Who this is for'));
    expect(start).toContain(`claude-code) ${MIN_CLAUDE_CODE_VERSION} or newer`);
    expect(start).toContain('`START-DASHBOARD.cmd`');
  });

  it('starts it without a shell first, and tells an npm copy on Windows from none', () => {
    const npmCopy = (inShell: boolean) => (inShell ? '2.1.400' : absent());
    expect(probeClaude(npmCopy, true)).toEqual({ kind: 'shell-only' });
    expect(probeClaude(npmCopy, false)).toEqual({ kind: 'missing' });
    expect(probeClaude(absent, true)).toEqual({ kind: 'missing' });
    expect(probeClaude(() => '2.1.400 (Claude Code)\n', true)).toEqual({
      kind: 'found',
      version: '2.1.400 (Claude Code)',
    });
  });

  it('accepts the minimum and newer, and says what to run for the rest', () => {
    expect(checkOf('2.1.345 (Claude Code)').ok).toBe(true);
    expect(checkOf('2.10.0').ok).toBe(true);
    expect(checkOf('2.1.300 (Claude Code)')).toEqual({
      name: 'claude-cli',
      ok: false,
      detail: '2.1.300 is too old, AUTOPILOT needs 2.1.345 or newer. Run: claude update',
    });
    expect(claudeCheck({ kind: 'shell-only' }, '2.1.345').detail).toContain('claude install');
    expect(claudeCheck({ kind: 'missing' }, '2.1.345').ok).toBe(false);
    // Nothing to compare with is not a reason to refuse: takeoff checks again.
    expect(claudeCheck({ kind: 'found', version: 'Claude Code' }, '2.1.345').ok).toBe(true);
    expect(claudeCheck({ kind: 'found', version: '1.0.0' }, null).ok).toBe(true);
  });
});
