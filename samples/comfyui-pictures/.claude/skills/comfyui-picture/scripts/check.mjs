// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The proof of a picture: `node check.mjs` makes every recipe again and measures
 * the result. It never looks at a picture that is already there. Green means
 * "made and in order", not "good" and not "as asked": only a person sees that.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ToolProblem } from './lib/comfyui.mjs';
import { measurePng, pictureProblems } from './lib/png.mjs';
import { ADD_ON, ADD_ON_LICENCE, sizeOf, usesAddOn } from './lib/recipe.mjs';
import { isStarted, makePictures } from './make.mjs';

const RECIPES = 'recipes';
const OUT = 'out';

/** Tells AUTOPILOT that ComfyUI is the problem, not the recipe. */
const CANNOT_JUDGE = 75;

function changedInLastCommit(root) {
  try {
    const args = ['diff-tree', '--root', '--no-commit-id', '--name-only', '-z', '--diff-filter=d'];
    return execFileSync('git', [...args, '-r', '--relative', 'HEAD', '--', RECIPES], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).split('\0');
  } catch {
    return [];
  }
}

/** Every recipe is proved, every time. A check of the last commit alone would
 *  pass a bad recipe as soon as a good one is committed after it. */
export function recipesToCheck(root) {
  const folder = join(root, RECIPES);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => `${RECIPES}/${name}`);
}

/** The recipes whose picture goes to out/: the new ones, or all when none is new. */
export function recipesToShow(root) {
  const all = recipesToCheck(root);
  const changed = changedInLastCommit(root).filter((path) => all.includes(path));
  return changed.length > 0 ? changed : all;
}

function licenceLine(recipe) {
  const models = recipe.ingredients.map((i) => `${i.name} (${i.licence})`).join(', ');
  const addOn = usesAddOn(recipe) ? ` Add-on nodes: ${ADD_ON} (${ADD_ON_LICENCE}).` : '';
  return `Made with ComfyUI (GPL-3.0). Models: ${models}.${addOn}`;
}

function putInOut(root, pictures, lines) {
  const out = join(root, OUT);
  mkdirSync(out, { recursive: true });
  for (const { file, bytes } of pictures) {
    writeFileSync(join(out, file), bytes);
    // AUTOPILOT shows this note beside the picture.
    writeFileSync(join(out, file.replace(/png$/, 'txt')), lines.join('\n'));
  }
}

async function checkOne(root, path, isShown, options) {
  const { recipe, pictures } = await makePictures(join(root, path), options);
  const size = sizeOf(recipe);
  if (pictures.length !== size.count)
    throw new Error(`the recipe asked for ${size.count}, and ${pictures.length} came back`);
  const problems = pictures.flatMap(({ file, bytes }) =>
    pictureProblems(measurePng(bytes), size).map((problem) => `${file}: ${problem}`),
  );
  if (problems.length > 0) throw new Error(problems.join('; '));
  const count = size.count === 1 ? '1 picture' : `${size.count} pictures`;
  const lines = [
    `${path}: ${count}, ${size.width} x ${size.height}, not empty, no hidden text`,
    licenceLine(recipe),
  ];
  if (isShown) putInOut(root, pictures, lines);
  return [`✓ ${lines[0]}`, `  ${lines[1]}`];
}

/** Checks the workshop at `root`. Tests give the address of a stand-in, and `addOn`. */
export async function checkWorkshop(root, options = {}) {
  const paths = recipesToCheck(root);
  if (paths.length === 0)
    return {
      ok: false,
      couldJudge: true,
      lines: ['✗ there is no recipe in recipes/, so nothing was checked'],
    };
  const shown = recipesToShow(root);
  const lines = [];
  let ok = true;
  for (const path of paths) {
    try {
      lines.push(...(await checkOne(root, path, shown.includes(path), options)));
    } catch (error) {
      if (error instanceof ToolProblem)
        return { ok: false, couldJudge: !ok, lines: [...lines, `✗ not checked: ${error.message}`] };
      ok = false;
      lines.push(`✗ ${path}: ${error.message}`);
    }
  }
  return { ok, couldJudge: true, lines };
}

if (isStarted(import.meta.url)) {
  const { ok, lines, couldJudge } = await checkWorkshop(process.cwd());
  for (const line of lines) (ok ? console.log : console.error)(line);
  process.exitCode = ok ? 0 : couldJudge ? 1 : CANNOT_JUDGE;
}
