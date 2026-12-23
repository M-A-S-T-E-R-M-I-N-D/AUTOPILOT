// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What a recipe may say. A recipe is data, never code: only ComfyUI's own nodes
 * below, with only the fields below, and every model it loads is named with a
 * licence. An add-on node is somebody's Python and runs with your rights, so it
 * is refused here, before ComfyUI hears of it.
 */

/** Fields a node takes: from another node, a number, or one plain word. */
const LINK = 'link';
const NUMBER = 'number';
const WHOLE = 'whole';
const WORD = 'word';
const MODEL = 'model';
const TEXT = 'text';

const SIZE = { width: WHOLE, height: WHOLE };

const NODES = {
  // Any model that comes as one file.
  CheckpointLoaderSimple: { ckpt_name: MODEL },
  EmptyLatentImage: { ...SIZE, batch_size: WHOLE },
  KSampler: {
    model: LINK,
    positive: LINK,
    negative: LINK,
    latent_image: LINK,
    seed: WHOLE,
    steps: WHOLE,
    cfg: NUMBER,
    sampler_name: WORD,
    scheduler: WORD,
    denoise: NUMBER,
  },
  // Models in parts, such as FLUX.2 Klein.
  UNETLoader: { unet_name: MODEL, weight_dtype: WORD },
  CLIPLoader: { clip_name: MODEL, type: WORD, device: WORD },
  VAELoader: { vae_name: MODEL },
  EmptyFlux2LatentImage: { ...SIZE, batch_size: WHOLE },
  Flux2Scheduler: { ...SIZE, steps: WHOLE },
  KSamplerSelect: { sampler_name: WORD },
  RandomNoise: { noise_seed: WHOLE },
  CFGGuider: { model: LINK, positive: LINK, negative: LINK, cfg: NUMBER },
  SamplerCustomAdvanced: {
    noise: LINK,
    guider: LINK,
    sampler: LINK,
    sigmas: LINK,
    latent_image: LINK,
  },
  ConditioningZeroOut: { conditioning: LINK },
  // Both.
  LoraLoader: {
    model: LINK,
    clip: LINK,
    lora_name: MODEL,
    strength_model: NUMBER,
    strength_clip: NUMBER,
  },
  CLIPTextEncode: { text: TEXT, clip: LINK },
  VAEDecode: { samples: LINK, vae: LINK },
  // The file name is ours, so a recipe does not carry one.
  SaveImage: { images: LINK },
};

const LATENTS = ['EmptyLatentImage', 'EmptyFlux2LatentImage'];
/** Enough for one picture at a time on a home computer. */
const LIMITS = { width: [256, 2048], height: [256, 2048], batch_size: [1, 4], steps: [1, 60] };

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isLink = (value) =>
  Array.isArray(value) && value.length === 2 && isText(value[0]) && Number.isInteger(value[1]);
/** A model by its name in ComfyUI's own list. Older kinds of model file can carry
 *  a program inside; `.safetensors` cannot. */
const isModel = (value) =>
  isText(value) && /^[\w-][\w .-]*(?:[\\/][\w-][\w .-]*)*\.safetensors$/.test(value);

const FITS = {
  [LINK]: [isLink, 'must come from another node, such as ["65", 0]'],
  [NUMBER]: [(value) => Number.isFinite(value), 'must be a number'],
  [WHOLE]: [(value) => Number.isSafeInteger(value) && value >= 0, 'must be a whole number'],
  [WORD]: [(value) => isText(value) && /^[\w.-]+$/.test(value), 'must be one plain word'],
  [TEXT]: [isText, 'must be a text'],
  [MODEL]: [isModel, 'must be the name of a .safetensors file'],
};

const nodesOf = (recipe) => Object.entries(recipe.flow);
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function fieldProblem(flow, name, kind, value) {
  if (kind === undefined) return 'is not allowed here';
  const [fits, need] = FITS[kind];
  if (!fits(value)) return need;
  if (kind === LINK && !Object.hasOwn(flow, value[0]))
    return `points to node ${value[0]}, which is not there`;
  const [low, high] = LIMITS[name] ?? [-Infinity, Infinity];
  return value < low || value > high ? `must be from ${low} to ${high}` : null;
}

function nodeProblems(flow, id, node) {
  const type = node?.class_type;
  if (!isObject(node?.inputs) || !isText(type))
    return [`node ${id}: it needs "class_type" and "inputs"`];
  if (!Object.hasOwn(NODES, type)) return [`node ${id}: "${type}" is not allowed here`];
  const fields = NODES[type];
  const missing = Object.keys(fields).filter((name) => !Object.hasOwn(node.inputs, name));
  return [
    ...missing.map((name) => `node ${id} (${type}): "${name}" is missing`),
    ...Object.entries(node.inputs).flatMap(([name, value]) => {
      const kind = Object.hasOwn(fields, name) ? fields[name] : undefined;
      const problem = fieldProblem(flow, name, kind, value);
      return problem === null ? [] : [`node ${id} (${type}): "${name}" ${problem}`];
    }),
  ];
}

const typeCount = (recipe, types) =>
  nodesOf(recipe).filter(([, node]) => types.includes(node.class_type)).length;

function shapeProblems(recipe) {
  const problems = [];
  if (typeCount(recipe, ['SaveImage']) !== 1) problems.push('the flow needs exactly one SaveImage');
  if (typeCount(recipe, LATENTS) !== 1)
    problems.push('the flow needs exactly one node that sets the size of the picture');
  const size = problems.length === 0 ? sizeOf(recipe) : null;
  if (size && (size.width % 16 !== 0 || size.height % 16 !== 0))
    problems.push('width and height must be whole steps of 16');
  return problems;
}

/** The model files a recipe loads. */
export function modelsUsed(recipe) {
  return [
    ...new Set(
      nodesOf(recipe).flatMap(([, { class_type: type, inputs }]) =>
        Object.entries(NODES[type]).flatMap(([name, kind]) =>
          kind === MODEL ? [inputs[name]] : [],
        ),
      ),
    ),
  ];
}

function ingredientProblems(recipe) {
  const listed = new Map(recipe.ingredients.map((item) => [item?.name, item]));
  return modelsUsed(recipe).flatMap((name) => {
    const item = listed.get(name);
    if (item === undefined) return [`the model "${name}" is not in "ingredients"`];
    return isText(item.licence) && isText(item.from)
      ? []
      : [`the ingredient "${name}" needs both "licence" and "from"`];
  });
}

/** Every reason this recipe is not allowed, in plain words; empty when it is. */
export function recipeProblems(recipe) {
  if (!isObject(recipe)) return ['the recipe must be one JSON object'];
  const head = [];
  if (!isText(recipe.title)) head.push('"title" is missing');
  if (!Array.isArray(recipe.ingredients)) head.push('"ingredients" must be a list');
  if (!isObject(recipe.flow)) head.push('"flow" must be a flow in ComfyUI\'s API format');
  if (head.length > 0) return head;
  const nodes = nodesOf(recipe).flatMap(([id, node]) => nodeProblems(recipe.flow, id, node));
  return nodes.length > 0 ? nodes : [...shapeProblems(recipe), ...ingredientProblems(recipe)];
}

/** How large the picture must be, and how many come back. */
export function sizeOf(recipe) {
  const [, latent] = nodesOf(recipe).find(([, node]) => LATENTS.includes(node.class_type));
  const { width, height, batch_size: count } = latent.inputs;
  return { width, height, count };
}

/** The flow as it is sent. A file name of its own makes ComfyUI save the picture
 *  again, also when it still remembers the rest of the flow. */
export function flowFor(recipe, prefix) {
  return Object.fromEntries(
    nodesOf(recipe).map(([id, { class_type, inputs }]) => [
      id,
      {
        class_type,
        inputs: class_type === 'SaveImage' ? { ...inputs, filename_prefix: prefix } : inputs,
      },
    ]),
  );
}
