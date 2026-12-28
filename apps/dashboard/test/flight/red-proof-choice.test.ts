// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { testsOnly, wantsRedProof } from '../../src/flight/red-proof-choice.js';

const wants = (env: Record<string, string>, isContribution: boolean, remotes: string[]) =>
  wantsRedProof(env, isContribution, '/work', () => remotes);

describe('wantsRedProof', () => {
  it('asks for it in work for somebody else', () => {
    expect(wants({}, true, ['origin'])).toBe(true);
    expect(wants({}, false, ['origin', 'upstream'])).toBe(true);
    expect(wants({}, false, ['origin'])).toBe(false);
  });

  it('does what the person says first', () => {
    expect(wants({ AUTOPILOT_TEST_FIRST: ' ON ' }, false, [])).toBe(true);
    expect(wants({ AUTOPILOT_TEST_FIRST: 'off' }, true, ['upstream'])).toBe(false);
    expect(wants({ AUTOPILOT_TEST_FIRST: 'maybe' }, false, [])).toBe(false);
  });
});

describe('testsOnly', () => {
  it('keeps the tests and drops the other checks', () => {
    const command = (bin: string) => ({ bin, args: [], label: bin });
    const spec = { ecosystem: 'rust', test: command('test'), lint: command('lint') } as const;
    expect(testsOnly(spec)).toEqual({ ecosystem: 'rust', test: command('test') });
    expect(testsOnly({ ecosystem: 'rust', lint: command('lint') })).toEqual({ ecosystem: 'rust' });
  });
});
