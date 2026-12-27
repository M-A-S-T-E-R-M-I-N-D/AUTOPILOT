// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { doctorFolder } from '../../src/control/doctor-folder.js';

const only = (real: string) => (path: string) => path === real;

describe('doctorFolder', () => {
  it('asks for nothing when no folder was named', () => {
    expect(doctorFolder([], () => true)).toBeNull();
  });

  it('puts a path with a space together again', () => {
    const shop = '/work/Paper Shop/site';
    expect(doctorFolder(shop.split(' '), only(shop))).toEqual({ folder: shop });
    expect(doctorFolder([shop], only(shop))).toEqual({ folder: shop });
  });

  it('says that a folder is missing, instead of judging one that is not there', () => {
    const answer = doctorFolder(['/work/Paper', 'Shop'], () => false);
    expect(answer).toEqual({
      problem: 'no folder at /work/Paper Shop. Put a path with a space between quotation marks.',
    });
  });
});
