// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Recipe in, sound out: `node make.mjs recipes/first-beat.json [folder]`. */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { KIT, BEATS_PER_BAR, filesUsed, recipeProblems } from './lib/recipe.mjs';
import { kitBytes } from './lib/kit.mjs';
import { runCalls, startSuhina } from './lib/suhina.mjs';

/** Suhina has no "new project" without its window, so an empty one is written.
 *  Suhina reads older versions and refuses newer ones, so this stays low: 27 is
 *  the newest that nightly-20261221 reads. */
const BLANK_VERSION = 27;

function blankProject(bpm) {
  return JSON.stringify({
    format: 'suhina',
    version: BLANK_VERSION,
    project: {
      transport: { tempo_bpm: bpm, time_signature: [BEATS_PER_BAR, 4] },
      tracks: [],
      channels: [{ id: 1, name: 'Main', role: 'master' }],
      contents: [],
      arrangement: { lanes: [] },
      launcher: { scenes: [], columns: [] },
    },
  });
}

/** The recipe's own commands between opening an empty project and exporting it. */
export function callsFor(recipe, name) {
  const command = (id, params) => ['command_run', { id, params }];
  const range = { start: 0, end: recipe.bars * BEATS_PER_BAR };
  return [
    ['project_open', { path: 'blank.suhina' }],
    ...recipe.calls.map(([id, params]) => command(id, params)),
    command('project.save', { path: `${name}.suhina` }),
    // Without a range Suhina adds two seconds of tail.
    command('project.export', { path: `${name}.wav`, bitDepth: '24', sampleRate: 48_000, range }),
  ];
}

function layOut(recipe, soundsDir, readRoot) {
  mkdirSync(readRoot, { recursive: true });
  writeFileSync(join(readRoot, 'blank.suhina'), blankProject(recipe.bpm));
  for (const name of filesUsed(recipe)) {
    const own = join(soundsDir, name);
    if (!KIT.includes(name) && !existsSync(own)) throw new Error(`sounds/${name} is not there`);
    writeFileSync(join(readRoot, name), KIT.includes(name) ? kitBytes(name) : readFileSync(own));
  }
}

export function readRecipe(path) {
  let recipe;
  try {
    recipe = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`this recipe cannot be read: ${error.message}`);
  }
  const problems = recipeProblems(recipe);
  if (problems.length > 0) throw new Error(problems.join('; '));
  return recipe;
}

/** Makes the recipe at `path` in `outDir` and returns the recipe and the files. */
export async function makeBeat(path, outDir, { start = startSuhina, soundsDir = 'sounds' } = {}) {
  const recipe = readRecipe(path);
  const name = basename(path, '.json');
  const work = mkdtempSync(join(tmpdir(), 'suhina-beat-'));
  try {
    const roots = {
      readRoot: join(work, 'read'),
      writeRoot: resolve(outDir),
      home: join(work, 'home'),
    };
    layOut(recipe, soundsDir, roots.readRoot);
    mkdirSync(roots.writeRoot, { recursive: true });
    mkdirSync(roots.home, { recursive: true });
    await runCalls(start(roots), callsFor(recipe, name));
    return { recipe, wav: join(outDir, `${name}.wav`), project: join(outDir, `${name}.suhina`) };
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

/** Whether node was started with this file. Through a linked folder too: a check
 *  that then ran nothing would end green. */
export function isStarted(url) {
  return process.argv[1] !== undefined && url === pathToFileURL(realpathSync(process.argv[1])).href;
}

if (isStarted(import.meta.url)) {
  const [path, outDir = 'out'] = process.argv.slice(2);
  try {
    if (path === undefined) throw new Error('say which recipe: node make.mjs recipes/name.json');
    console.log(`made ${(await makeBeat(path, outDir)).wav}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
