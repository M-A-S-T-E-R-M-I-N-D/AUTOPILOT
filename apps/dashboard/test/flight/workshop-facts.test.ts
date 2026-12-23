// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Workshop } from '@autopilot/onboarding';
import { gatherWorkshopFact, isOnPath, workshopFactOf } from '../../src/flight/workshop-facts.js';

const workshop = (needs: string | null): Workshop => ({
  kind: 'card',
  card: {
    name: 'tiny-beat',
    tool: 'Tiny',
    needs,
    makes: '',
    source: null,
    show: null,
    check: 'x.mjs',
  },
});

describe('isOnPath', () => {
  const folders = [join('tools', 'a'), join('tools', 'b')];
  const env = { Path: ['', ...folders].join(delimiter), PATHEXT: '.EXE;.CMD' };
  const has = (file: string) => (path: string) => path === join(folders[1] ?? '', file);

  it('finds a program in any folder, with the endings Windows adds', () => {
    expect(isOnPath('tiny', env, 'win32', has('tiny.exe'))).toBe(true);
    expect(isOnPath('tiny', env, 'linux', has('tiny'))).toBe(true);
    expect(isOnPath('tiny', env, 'linux', has('tiny.exe'))).toBe(false);
  });

  it('does not count what a check cannot start: a script on Windows, a folder', () => {
    expect(isOnPath('tiny', env, 'win32', has('tiny.cmd'))).toBe(false);
    expect(isOnPath('src', { PATH: fileURLToPath(new URL('../..', import.meta.url)) })).toBe(false);
  });

  it('reads a folder in quotes, as Windows allows', () => {
    const quoted = { Path: `"${folders[1]}"` };
    expect(isOnPath('tiny', quoted, 'win32', has('tiny.exe'))).toBe(true);
  });

  it('finds nothing on an empty PATH', () => {
    expect(isOnPath('tiny', {}, 'linux', () => true)).toBe(false);
  });
});

describe('workshopFactOf', () => {
  it('looks for a program, and never claims to have looked for anything else', () => {
    expect(workshopFactOf(workshop('tiny-cli'), () => true)).toMatchObject({ found: true });
    expect(workshopFactOf(workshop('tiny-cli'), () => false)).toMatchObject({ found: false });
    for (const needs of ['http://127.0.0.1:8188', '../tiny', null])
      expect(workshopFactOf(workshop(needs), () => true)).toMatchObject({ found: null });
  });

  it('passes a broken card on, and says nothing about another folder', () => {
    const broken = { kind: 'broken', problem: 'why' } as const;
    expect(workshopFactOf(broken, () => true)).toEqual(broken);
    expect(workshopFactOf({ kind: 'none' }, () => true)).toBeUndefined();
  });
});

describe('gatherWorkshopFact', () => {
  const at = (path: string) => fileURLToPath(new URL(`../../../../${path}`, import.meta.url));

  it('reads the workshops, and no other sample', () => {
    expect(gatherWorkshopFact(at('samples/suhina-beats'), {})).toEqual({
      kind: 'card',
      tool: 'Suhina',
      needs: 'suhina-cli',
      found: false,
    });
    // An address is no program, so the takeoff check cannot tell.
    expect(gatherWorkshopFact(at('samples/comfyui-pictures'), {})).toMatchObject({ found: null });
    expect(gatherWorkshopFact(at('samples/calculator'), {})).toBeUndefined();
  });
});
