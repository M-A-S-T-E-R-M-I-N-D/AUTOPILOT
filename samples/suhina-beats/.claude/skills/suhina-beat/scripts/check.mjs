// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The proof of a beat: `node check.mjs` makes every recipe again in an empty
 * folder and measures the result. It never looks at a sound that is already
 * there. Green means "made and in order", not "good": only a
 * person can hear that.
 */

import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { BEATS_PER_BAR, expectedSeconds } from './lib/recipe.mjs';
import { ToolProblem } from './lib/suhina.mjs';
import { measureWav, soundProblems } from './lib/wav.mjs';
import { isStarted, makeBeat } from './make.mjs';

const RECIPES = 'recipes';
const OUT = 'out';

/** Tells AUTOPILOT that Suhina is the problem, not the recipe. */
const CANNOT_JUDGE = 75;

function changedInLastCommit(root) {
  try {
    const args = [
      'diff-tree',
      '--root',
      '--no-commit-id',
      '--name-only',
      '-z',
      '--diff-filter=d',
      '-r',
      '--relative',
      'HEAD',
      '--',
      RECIPES,
    ];
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\0')
      .filter((path) => path.endsWith('.json'));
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

/** The recipes whose sound goes to out/: the new ones, or all when none is new. */
export function recipesToShow(root) {
  const all = recipesToCheck(root);
  const changed = changedInLastCommit(root).filter((path) => all.includes(path));
  return changed.length > 0 ? changed : all;
}

function reportLine(path, recipe, sound) {
  return (
    `✓ ${path}: ${recipe.bars} bars, ${recipe.bpm} bpm, ${sound.seconds.toFixed(1)} seconds, ` +
    `loudest point ${(20 * Math.log10(sound.peak)).toFixed(1)} dB, not clipped`
  );
}

const licenceLine = (recipe) =>
  `  Made with Suhina (GPL-3.0). Ingredients: ${recipe.ingredients.map((i) => `${i.name} (${i.licence})`).join(', ') || 'none'}.`;

/** The sound, Suhina's project, and a note that AUTOPILOT shows beside the player. */
function putInOut(root, made, lines) {
  const out = join(root, OUT);
  mkdirSync(out, { recursive: true });
  for (const file of [made.wav, made.project].filter((f) => existsSync(f))) {
    copyFileSync(file, join(out, basename(file)));
  }
  const note = lines.map((line) => line.replace(/^[✓ ]+/, '')).join('\n');
  writeFileSync(join(out, `${basename(made.wav, '.wav')}.txt`), note);
}

async function checkOne(root, path, isShown, start) {
  const fresh = mkdtempSync(join(tmpdir(), 'suhina-check-'));
  try {
    const options = { soundsDir: join(root, 'sounds'), ...(start ? { start } : {}) };
    const made = await makeBeat(join(root, path), fresh, options);
    if (!existsSync(made.wav)) throw new Error('Suhina made no file');
    const barSeconds = (BEATS_PER_BAR * 60) / made.recipe.bpm;
    const sound = measureWav(readFileSync(made.wav), barSeconds);
    const problems = soundProblems(sound, expectedSeconds(made.recipe));
    if (problems.length > 0) throw new Error(problems.join('; '));
    const lines = [reportLine(path, made.recipe, sound), licenceLine(made.recipe)];
    if (isShown) putInOut(root, made, lines);
    return lines;
  } finally {
    rmSync(fresh, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

/** Checks the workshop at `root`. `start` stands in for Suhina in tests. */
export async function checkWorkshop(root, start) {
  const paths = recipesToCheck(root);
  if (paths.length === 0)
    return { ok: false, lines: ['✗ there is no recipe in recipes/, so nothing was checked'] };
  const shown = recipesToShow(root);
  const lines = [];
  let ok = true;
  for (const path of paths) {
    try {
      lines.push(...(await checkOne(root, path, shown.includes(path), start)));
    } catch (error) {
      ok = false;
      if (error instanceof ToolProblem)
        return {
          ok,
          couldJudge: lines.some((line) => line.startsWith('✗')),
          lines: [...lines, `✗ not checked: ${error.message}`],
        };
      lines.push(`✗ ${path}: ${error.message}`);
    }
  }
  return { ok, lines };
}

if (isStarted(import.meta.url)) {
  const { ok, lines, couldJudge = true } = await checkWorkshop(process.cwd());
  for (const line of lines) (ok ? console.log : console.error)(line);
  process.exitCode = ok ? 0 : couldJudge ? 1 : CANNOT_JUDGE;
}
