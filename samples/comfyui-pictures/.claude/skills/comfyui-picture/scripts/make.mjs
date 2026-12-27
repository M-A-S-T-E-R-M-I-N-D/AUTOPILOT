// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Recipe in, picture out: `node make.mjs recipes/paper-boat.json [folder]`. */

import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findComfyUi, runFlow } from './lib/comfyui.mjs';
import { withoutTexts } from './lib/png.mjs';
import { flowFor, recipeProblems } from './lib/recipe.mjs';

/** `addOn` is the person's word for the one add-on (`ADD_ON` in lib/recipe.mjs). It
 *  is read where the check is started, never from the recipe or the project. */
export function readRecipe(path, addOn = process.env.COMFYUI_NODES) {
  let recipe;
  try {
    recipe = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`this recipe cannot be read: ${error.message}`);
  }
  const problems = recipeProblems(recipe, addOn);
  if (problems.length > 0) throw new Error(problems.join('; '));
  return recipe;
}

/** Makes the recipe at `path` and returns it with its pictures, texts removed. */
export async function makePictures(path, options = {}) {
  const recipe = readRecipe(path, options.addOn);
  const address = await findComfyUi(options.address);
  const name = basename(path, '.json');
  const prefix = `autopilot/${randomUUID().slice(0, 8)}`;
  const pictures = await runFlow(address, flowFor(recipe, prefix), options.waitMs);
  return {
    recipe,
    pictures: pictures.map((bytes, i) => ({
      file: i === 0 ? `${name}.png` : `${name}-${i + 1}.png`,
      bytes: withoutTexts(bytes),
    })),
  };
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
    const { pictures } = await makePictures(path);
    mkdirSync(outDir, { recursive: true });
    for (const { file, bytes } of pictures) writeFileSync(join(outDir, file), bytes);
    console.log(`made ${pictures.map(({ file }) => join(outDir, file)).join(', ')}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
