// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * MAKE SOMETHING: the workshops this checkout brings along, read from their
 * cards. A workshop joins by having a card in `samples/`; there is no list to
 * add it to. A sample with a broken card is left out here, and named by the
 * takeoff check of anyone who copied it.
 */

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readFsSnapshot, readWorkshop } from '@autopilot/onboarding';
import { workshopFactOf } from './workshop-facts.js';

export interface WorkshopOffer {
  /** The folder in `samples/`, and the name of the copy. */
  readonly sample: string;
  readonly tool: string;
  /** What it makes, in the card's own words. */
  readonly makes: string;
  readonly needs: string | null;
  /** Whether `needs` is on this computer; null when it cannot be told. */
  readonly found: boolean | null;
  /** The tool's own page, for somebody who does not have it. */
  readonly page: string | null;
}

/** Every workshop in `samples/`, by folder name. */
export function bundledWorkshops(
  samplesDir: string,
  onPath: (program: string) => boolean,
): readonly WorkshopOffer[] {
  let folders: readonly string[];
  try {
    folders = readdirSync(samplesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return []; // a packaged install brings no samples
  }
  return folders.flatMap((sample) => {
    const workshop = readWorkshop(readFsSnapshot(join(samplesDir, sample)));
    const fact = workshopFactOf(workshop, onPath);
    if (workshop.kind !== 'card' || fact?.kind !== 'card') return [];
    const { tool, needs, makes, source } = workshop.card;
    return [{ sample, tool, makes, needs, found: fact.found, page: source }];
  });
}
