// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * WHAT A WORKSHOP NEEDS BEFORE TAKEOFF. A workshop makes things with an outside
 * tool (`packages/onboarding/src/gate/workshop-card.ts`). Without the tool no
 * firing's work can be judged, and with a broken card nothing would judge it at
 * all. Both are known before a dollar is spent, so both stop the takeoff.
 */

import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { readFsSnapshot, readWorkshop, type Workshop } from '@autopilot/onboarding';

export type WorkshopFact =
  | { readonly kind: 'broken'; readonly problem: string }
  | {
      readonly kind: 'card';
      readonly tool: string;
      readonly needs: string | null;
      /** Whether `needs` is on the PATH; null when it names no program, so the
       *  preflight cannot tell (an address, or nothing at all). */
      readonly found: boolean | null;
    };

/** A program's bare name: a path or an address is something else. */
const PROGRAM = /^[\w-][\w.-]*$/;

/** A file this computer may start. */
function canStart(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** Whether a check can start `program` by name, read from the PATH alone: the
 *  program is somebody else's, and a check before takeoff does not start it. On
 *  Windows only a real program counts: Node starts no .cmd without a shell. */
export function isOnPath(
  program: string,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform,
  exists: (path: string) => boolean = canStart,
): boolean {
  const path = Object.entries(env).find(([name]) => name.toUpperCase() === 'PATH')?.[1] ?? '';
  const endings = platform === 'win32' ? ['.exe', '.com'] : [''];
  return path
    .split(delimiter)
    .map((folder) => folder.replace(/^"(.*)"$/, '$1'))
    .filter((folder) => folder !== '')
    .some((folder) => endings.some((ending) => exists(join(folder, program + ending))));
}

/** The fact for one folder's card; undefined when it is no workshop. */
export function workshopFactOf(
  workshop: Workshop,
  onPath: (program: string) => boolean,
): WorkshopFact | undefined {
  if (workshop.kind === 'none') return undefined;
  if (workshop.kind === 'broken') return workshop;
  const { tool, needs } = workshop.card;
  const isProgram = needs !== null && PROGRAM.test(needs);
  return { kind: 'card', tool, needs, found: isProgram ? onPath(needs) : null };
}

/** The same, read from disk. A folder that cannot be read is no workshop here:
 *  the other takeoff checks say what is wrong with it. */
export function gatherWorkshopFact(
  target: string,
  env: NodeJS.ProcessEnv,
): WorkshopFact | undefined {
  try {
    return workshopFactOf(readWorkshop(readFsSnapshot(target)), (name) => isOnPath(name, env));
  } catch {
    return undefined;
  }
}
