// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What a recipe may say. A recipe is data, never code: only the commands below,
 * with only the fields below, and every sound it uses is named with a licence.
 * Everything a person would have to trust is refused here, before Suhina starts.
 */

/** Beats in a bar. The first version of this workshop makes 4/4 only. */
export const BEATS_PER_BAR = 4;
/** The drum sounds this card makes itself (lib/kit.mjs), and their licence. */
export const KIT = ['kick.wav', 'snare.wav', 'hat.wav'];

const MAX_CALLS = 200;
const MAX_BARS = 64;

/** Every allowed Suhina command and the fields it may carry. No field here
 *  takes a path except `pad.loadSample`, which takes a bare file name. */
const COMMANDS = {
  'track.add': ['kind', 'name', 'stock'],
  'track.setVolume': ['tracks', 'db'],
  'device.addDrumKit': ['track'],
  'device.add': ['track', 'id'],
  'device.setParam': ['track', 'device', 'param', 'value'],
  'pad.loadSample': ['track', 'device', 'pad', 'path'],
  'clip.create': ['track', 'start', 'length'],
  'note.add': ['track', 'index', 'notes'],
};
/** Suhina's own effects a recipe may add. A plug-in from elsewhere is a program. */
const BUILT_IN_DEVICES = ['limiter'];

const isText = (value) => typeof value === 'string' && value.trim() !== '';
/** A preset is a name in Suhina's library, `family/sound`, never a path or a file. */
const isPreset = (value) => isText(value) && /^[a-z0-9-]+\/[a-z0-9-]+$/.test(value);
const isFileName = (value) => isText(value) && /^[A-Za-z0-9][A-Za-z0-9._-]*\.wav$/.test(value);

function headProblems(recipe) {
  const problems = [];
  if (!isText(recipe.title)) problems.push('"title" is missing');
  if (!(typeof recipe.bpm === 'number' && recipe.bpm >= 40 && recipe.bpm <= 240)) {
    problems.push('"bpm" must be a number from 40 to 240');
  }
  if (!(Number.isInteger(recipe.bars) && recipe.bars >= 1 && recipe.bars <= MAX_BARS)) {
    problems.push(`"bars" must be a whole number from 1 to ${MAX_BARS}`);
  }
  if (!Array.isArray(recipe.calls) || recipe.calls.length === 0) {
    problems.push('"calls" must be a list with at least one command');
  } else if (recipe.calls.length > MAX_CALLS) {
    problems.push(`"calls" has more than ${MAX_CALLS} commands`);
  }
  if (!Array.isArray(recipe.ingredients)) problems.push('"ingredients" must be a list');
  return problems;
}

function callProblems(call, where) {
  const [id, params] = Array.isArray(call) ? call : [];
  const isObject = typeof params === 'object' && params !== null && !Array.isArray(params);
  if (!isText(id) || !isObject) return [`${where}: write it as ["command", { fields }]`];
  if (!Object.hasOwn(COMMANDS, id)) return [`${where}: the command "${id}" is not allowed here`];
  const problems = Object.keys(params)
    .filter((key) => !COMMANDS[id].includes(key))
    .map((key) => `${where}: "${id}" may not carry "${key}"`);
  if (id === 'pad.loadSample' && !isFileName(params.path)) {
    problems.push(`${where}: "path" must be a plain .wav file name, without a folder`);
  }
  if (id === 'track.add' && params.stock !== undefined && !isPreset(params.stock)) {
    problems.push(`${where}: "stock" must be a preset such as "subtractive/round-bass"`);
  }
  if (id === 'device.add' && !BUILT_IN_DEVICES.includes(params.id)) {
    problems.push(
      `${where}: the device "${params.id}" is not one of Suhina's own that this card allows`,
    );
  }
  return problems;
}

/** The sound files a recipe loads, as plain file names. */
export function filesUsed(recipe) {
  return [
    ...new Set(
      recipe.calls.flatMap(([id, params]) => (id === 'pad.loadSample' ? [params.path] : [])),
    ),
  ];
}

/** The names of the sounds a recipe uses: samples by file, presets by name. */
export function soundsUsed(recipe) {
  const used = recipe.calls.flatMap(([id, params]) => {
    if (id === 'track.add' && params.stock !== undefined) return [params.stock];
    return [];
  });
  return [...filesUsed(recipe), ...new Set(used)];
}

function ingredientProblems(recipe) {
  const listed = new Map(recipe.ingredients.map((item) => [item?.name, item]));
  return soundsUsed(recipe).flatMap((name) => {
    const item = listed.get(name);
    if (item === undefined) return [`the sound "${name}" is not in "ingredients"`];
    return isText(item.licence) && isText(item.from)
      ? []
      : [`the ingredient "${name}" needs both "licence" and "from"`];
  });
}

/**
 * Notes on a track with no instrument still make a sound in Suhina: a plain
 * sine tone. The file is then not silent and not what anybody wrote, so no
 * measurement of the result can find it. It is found here.
 */
function instrumentProblems(recipe) {
  const presets = new Set();
  const pads = new Map();
  for (const [id, params] of recipe.calls) {
    if (id === 'track.add' && params.stock !== undefined) presets.add(params.name);
    if (id === 'device.addDrumKit') pads.set(params.track, new Set());
    if (id === 'pad.loadSample') pads.get(params.track)?.add(params.pad);
  }
  return recipe.calls
    .filter(([id, params]) => id === 'note.add' && !presets.has(params.track))
    .flatMap(([, params]) => {
      const loaded = pads.get(params.track);
      if (loaded === undefined) return [`the track "${params.track}" has notes but no instrument`];
      const keys = Array.isArray(params.notes) ? params.notes.map((note) => note?.key) : [];
      const empty = [...new Set(keys)].filter((key) => !loaded.has(key));
      return empty.map((key) => `the track "${params.track}" plays pad ${key}, which has no sound`);
    });
}

/** Every reason this recipe is not allowed, in plain words; empty when it is. */
export function recipeProblems(recipe) {
  if (typeof recipe !== 'object' || recipe === null || Array.isArray(recipe)) {
    return ['the recipe must be one JSON object'];
  }
  const head = headProblems(recipe);
  if (head.length > 0) return head;
  const calls = recipe.calls.flatMap((call, i) => callProblems(call, `call ${i + 1}`));
  if (calls.length > 0) return calls;
  return [...ingredientProblems(recipe), ...instrumentProblems(recipe)];
}

/** How long the finished file must be. */
export function expectedSeconds(recipe) {
  return (recipe.bars * BEATS_PER_BAR * 60) / recipe.bpm;
}
