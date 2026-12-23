// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { bundledWorkshops } from '../../src/flight/sample-workshops.js';

const SAMPLES = fileURLToPath(new URL('../../../../samples', import.meta.url));

describe('bundledWorkshops', () => {
  it('finds a workshop by its card, with no list to join', () => {
    const offers = bundledWorkshops(SAMPLES, (name) => name === 'suhina-cli');
    expect(offers).toContainEqual({
      sample: 'suhina-beats',
      tool: 'Suhina',
      makes: 'Make a short beat with Suhina from a recipe.',
      needs: 'suhina-cli',
      found: true,
      page: 'https://github.com/suhina-daw/suhina-daw',
    });
    expect(offers.map((offer) => offer.sample)).not.toContain('calculator');
  });

  it('offers nothing when the samples are not there', () => {
    expect(bundledWorkshops(`${SAMPLES}/none`, () => true)).toEqual([]);
  });
});
