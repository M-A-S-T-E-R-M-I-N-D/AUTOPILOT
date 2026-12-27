// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What a recipe may say. A recipe is data, never code: only ComfyUI's own nodes
 * below, with only the fields below, and every model it loads is named with a
 * licence. An add-on node is somebody's Python and runs with your rights, so it
 * is refused here, before ComfyUI hears of it. One add-on can be let through, and
 * only by the person who starts the check (`ADD_ON`), never by a recipe.
 */

/** Fields a node takes: from another node, a number, or one plain word. */
const LINK = 'link';
const NUMBER = 'number';
const WHOLE = 'whole';
const WORD = 'word';
const MODEL = 'model';
const TEXT = 'text';
const FLAG = 'flag';
const LETTERS = 'letters';
const COLOUR = 'colour';
const COLOURS = 'colours';
const TARGET = 'target';
/** A value, or the same from another node. */
const WHOLE_OR_LINK = 'whole or link';
const COLOUR_OR_LINK = 'colour or link';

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
  // Letters on a picture.
  EmptyImage: {
    width: WHOLE_OR_LINK,
    height: WHOLE_OR_LINK,
    batch_size: WHOLE,
    color: WHOLE_OR_LINK,
  },
  TextOverlay: {
    images: LINK,
    text: LETTERS,
    font_size: NUMBER,
    color: COLOUR,
    position: WORD,
    align: WORD,
    outline: FLAG,
  },
  ImageToMask: { image: LINK, channel: WORD },
  ImageCompositeMasked: {
    destination: LINK,
    source: LINK,
    x: WHOLE_OR_LINK,
    y: WHOLE_OR_LINK,
    resize_source: FLAG,
    mask: LINK,
  },
  // The file name is ours, so a recipe does not carry one.
  SaveImage: { images: LINK },
};

/** The one add-on this card knows, by the value that lets it through. The value
 *  comes from COMFYUI_NODES, which the check reads where it is started. A recipe
 *  or a file in the project cannot give it. */
export const ADD_ON = 'quiet-corner';
/** For the note beside the picture. */
export const ADD_ON_LICENCE = 'Apache-2.0';
const ADD_ON_NODES = {
  QuietCornerFindArea: { image: LINK, box_width: NUMBER, box_height: NUMBER, margin: NUMBER },
  QuietCornerTextColour: { image: LINK, mask: LINK, target: TARGET, brand_colours: COLOURS },
  QuietCornerAddScrim: {
    image: LINK,
    mask: LINK,
    text_colour: COLOUR_OR_LINK,
    target: TARGET,
    soft_edge: NUMBER,
  },
};
const KNOWN = { ...NODES, ...ADD_ON_NODES };

const LATENTS = ['EmptyLatentImage', 'EmptyFlux2LatentImage'];
/** Enough for one picture at a time on a home computer. */
const LIMITS = { width: [256, 2048], height: [256, 2048], batch_size: [1, 4], steps: [1, 60] };
const MOST_NODES = 40;
const MOST_LETTERS = 4000;

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isLink = (value) =>
  Array.isArray(value) && value.length === 2 && isText(value[0]) && Number.isInteger(value[1]);
/** A model by its name in ComfyUI's own list. Older kinds of model file can carry
 *  a program inside; `.safetensors` cannot. */
const isModel = (value) =>
  isText(value) && /^[\w-][\w .-]*(?:[\\/][\w-][\w .-]*)*\.safetensors$/.test(value);

const isWhole = (value) => Number.isSafeInteger(value) && value >= 0;
const isColour = (value) => isText(value) && /^#[0-9a-f]{6}$/i.test(value);
const isColourList = (value) =>
  typeof value === 'string' && value.split(',').every((part) => isColour(part.trim()));

const FITS = {
  [LINK]: [isLink, 'must come from another node, such as ["65", 0]'],
  [NUMBER]: [(value) => Number.isFinite(value), 'must be a number'],
  [WHOLE]: [isWhole, 'must be a whole number'],
  [WHOLE_OR_LINK]: [
    (value) => isWhole(value) || isLink(value),
    'must be a whole number, or come from another node',
  ],
  [WORD]: [(value) => isText(value) && /^[\w.-]+$/.test(value), 'must be one plain word'],
  [TEXT]: [
    (value) => isText(value) && value.length <= MOST_LETTERS,
    `must be a text of at most ${MOST_LETTERS} letters`,
  ],
  [MODEL]: [isModel, 'must be the name of a .safetensors file'],
  [FLAG]: [(value) => typeof value === 'boolean', 'must be true or false'],
  // ComfyUI draws an empty box for every other letter, and the check cannot see it.
  [LETTERS]: [
    (value) => isText(value) && /^[\x20-\x7e\n]{1,200}$/.test(value),
    'may have only the letters A to Z, digits and plain signs, at most 200, because ComfyUI draws no others',
  ],
  [COLOUR]: [isColour, 'must be a colour such as "#ffcc00"'],
  [COLOUR_OR_LINK]: [
    (value) => isColour(value) || isLink(value),
    'must be a colour such as "#ffcc00", or come from another node',
  ],
  [COLOURS]: [
    (value) => value === '' || isColourList(value),
    'must be empty, or colours such as "#ffcc00, #003366"',
  ],
  [TARGET]: [
    (value) => value === '4.5 (normal text)' || value === '3.0 (large text)',
    'must be "4.5 (normal text)" or "3.0 (large text)"',
  ],
};

const nodesOf = (recipe) => Object.entries(recipe.flow);
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function fieldProblem(flow, name, kind, value) {
  if (kind === undefined) return 'is not allowed here';
  const [fits, need] = FITS[kind];
  if (!fits(value)) return need;
  if (isLink(value))
    return Object.hasOwn(flow, value[0]) ? null : `points to node ${value[0]}, which is not there`;
  const [low, high] = LIMITS[name] ?? [-Infinity, Infinity];
  return value < low || value > high ? `must be from ${low} to ${high}` : null;
}

function nodeProblems(flow, id, node) {
  const type = node?.class_type;
  if (!isObject(node?.inputs) || !isText(type))
    return [`node ${id}: it needs "class_type" and "inputs"`];
  if (!Object.hasOwn(KNOWN, type)) return [`node ${id}: "${type}" is not allowed here`];
  const fields = KNOWN[type];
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

/** The nodes that the saved picture is made from. */
function behindTheSavedOne(recipe) {
  const [saved] = nodesOf(recipe).find(([, node]) => node.class_type === 'SaveImage');
  const seen = new Set([saved]);
  // A set also visits what is added to it on the way.
  for (const id of seen) {
    const { class_type: type, inputs } = recipe.flow[id];
    // A linked number or colour comes from a picture, but carries none.
    for (const [name, value] of Object.entries(inputs))
      if (KNOWN[type][name] === LINK) seen.add(value[0]);
  }
  return [...seen].map((id) => recipe.flow[id].class_type);
}

function shapeProblems(recipe) {
  const problems = [];
  if (typeCount(recipe, ['SaveImage']) !== 1) problems.push('the flow needs exactly one SaveImage');
  if (typeCount(recipe, LATENTS) !== 1)
    problems.push('the flow needs exactly one node that sets the size of the picture');
  if (problems.length === 0 && !behindTheSavedOne(recipe).some((type) => LATENTS.includes(type)))
    problems.push('the saved picture must come from a model, not only from plain nodes');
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
        Object.entries(KNOWN[type]).flatMap(([name, kind]) =>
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

/** Whether a recipe needs the add-on. */
export const usesAddOn = (recipe) => typeCount(recipe, Object.keys(ADD_ON_NODES)) > 0;

/** One sentence for all of them, since one answer from the person settles it. */
const addOnProblems = (recipe, allowed) =>
  usesAddOn(recipe) && allowed !== ADD_ON
    ? [
        `it uses the add-on nodes of ${ADD_ON}. An add-on runs with the person's rights, so ` +
          `only the person can allow it: set COMFYUI_NODES=${ADD_ON} before starting AUTOPILOT, ` +
          'or this check',
      ]
    : [];

/** Every reason this recipe is not allowed, in plain words; empty when it is.
 *  `allowed` is the person's own word, and anything but `ADD_ON` allows nothing. */
export function recipeProblems(recipe, allowed) {
  if (!isObject(recipe)) return ['the recipe must be one JSON object'];
  const head = [];
  if (!isText(recipe.title)) head.push('"title" is missing');
  if (!Array.isArray(recipe.ingredients)) head.push('"ingredients" must be a list');
  if (!isObject(recipe.flow)) head.push('"flow" must be a flow in ComfyUI\'s API format');
  if (head.length > 0) return head;
  if (nodesOf(recipe).length > MOST_NODES) return [`the flow has more than ${MOST_NODES} nodes`];
  const nodes = nodesOf(recipe).flatMap(([id, node]) => nodeProblems(recipe.flow, id, node));
  if (nodes.length > 0) return nodes;
  return [
    ...addOnProblems(recipe, allowed),
    ...shapeProblems(recipe),
    ...ingredientProblems(recipe),
  ];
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
