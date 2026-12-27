// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What the real nodes say about themselves, for the stand-in: the type of every
 * input and output, written down from the source of ComfyUI 0.50.0 and of the
 * quiet-corner nodes 0.1.0. A list is a choice; `[type, least, most]` is a number
 * with limits. No part of either program is used.
 */

const SIDE = ['INT', 1, 16384];
const LATENT_SIDE = ['INT', 16, 16384];
const COUNT = ['INT', 1, 4096];
const SEED = ['INT', 0, Infinity];
/** A name from a list that is different on every computer, or very long. */
const NAME = 'NAME';
const TARGET = { choice: ['4.5 (normal text)', '3.0 (large text)'] };

const OWN = {
  CheckpointLoaderSimple: { in: { ckpt_name: NAME }, out: ['MODEL', 'CLIP', 'VAE'] },
  EmptyLatentImage: {
    in: { width: LATENT_SIDE, height: LATENT_SIDE, batch_size: COUNT },
    out: ['LATENT'],
  },
  KSampler: {
    in: {
      model: 'MODEL',
      positive: 'CONDITIONING',
      negative: 'CONDITIONING',
      latent_image: 'LATENT',
      seed: SEED,
      steps: ['INT', 1, 10000],
      cfg: ['FLOAT', 0, 100],
      sampler_name: NAME,
      scheduler: NAME,
      denoise: ['FLOAT', 0, 1],
    },
    out: ['LATENT'],
  },
  UNETLoader: {
    in: {
      unet_name: NAME,
      weight_dtype: { choice: ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'] },
    },
    out: ['MODEL'],
  },
  CLIPLoader: {
    in: { clip_name: NAME, type: NAME, device: { choice: ['default', 'cpu'] } },
    out: ['CLIP'],
  },
  VAELoader: { in: { vae_name: NAME }, out: ['VAE'] },
  EmptyFlux2LatentImage: {
    in: { width: LATENT_SIDE, height: LATENT_SIDE, batch_size: COUNT },
    out: ['LATENT'],
  },
  Flux2Scheduler: {
    in: { steps: ['INT', 1, 4096], width: LATENT_SIDE, height: LATENT_SIDE },
    out: ['SIGMAS'],
  },
  KSamplerSelect: { in: { sampler_name: NAME }, out: ['SAMPLER'] },
  RandomNoise: { in: { noise_seed: SEED }, out: ['NOISE'] },
  CFGGuider: {
    in: {
      model: 'MODEL',
      positive: 'CONDITIONING',
      negative: 'CONDITIONING',
      cfg: ['FLOAT', 0, 100],
    },
    out: ['GUIDER'],
  },
  SamplerCustomAdvanced: {
    in: {
      noise: 'NOISE',
      guider: 'GUIDER',
      sampler: 'SAMPLER',
      sigmas: 'SIGMAS',
      latent_image: 'LATENT',
    },
    out: ['LATENT', 'LATENT'],
  },
  ConditioningZeroOut: { in: { conditioning: 'CONDITIONING' }, out: ['CONDITIONING'] },
  LoraLoader: {
    in: {
      model: 'MODEL',
      clip: 'CLIP',
      lora_name: NAME,
      strength_model: ['FLOAT', -100, 100],
      strength_clip: ['FLOAT', -100, 100],
    },
    out: ['MODEL', 'CLIP'],
  },
  CLIPTextEncode: { in: { text: 'STRING', clip: 'CLIP' }, out: ['CONDITIONING'] },
  VAEDecode: { in: { samples: 'LATENT', vae: 'VAE' }, out: ['IMAGE'] },
  EmptyImage: {
    in: { width: SIDE, height: SIDE, batch_size: COUNT, color: ['INT', 0, 0xffffff] },
    out: ['IMAGE'],
  },
  TextOverlay: {
    in: {
      images: 'IMAGE',
      text: 'STRING',
      font_size: ['FLOAT', 0.5, 50],
      color: 'COLOR',
      position: { choice: ['top', 'bottom'] },
      align: { choice: ['left', 'center', 'right'] },
      outline: 'BOOLEAN',
    },
    out: ['IMAGE'],
  },
  ImageToMask: {
    in: { image: 'IMAGE', channel: { choice: ['red', 'green', 'blue', 'alpha'] } },
    out: ['MASK'],
  },
  ImageCompositeMasked: {
    in: {
      destination: 'IMAGE',
      source: 'IMAGE',
      x: ['INT', 0, 16384],
      y: ['INT', 0, 16384],
      resize_source: 'BOOLEAN',
      mask: 'MASK',
    },
    out: ['IMAGE'],
  },
  SaveImage: { in: { images: 'IMAGE', filename_prefix: 'STRING' }, out: ['IMAGE'] },
};

const QUIET_CORNER = {
  QuietCornerFindArea: {
    in: {
      image: 'IMAGE',
      box_width: ['FLOAT', 1, 100],
      box_height: ['FLOAT', 1, 100],
      margin: ['FLOAT', 0, 45],
    },
    out: ['BOUNDING_BOX', 'MASK', 'FLOAT', 'INT', 'INT', 'INT', 'INT'],
  },
  QuietCornerTextColour: {
    in: { image: 'IMAGE', mask: 'MASK', target: TARGET, brand_colours: 'STRING' },
    out: ['COLOR', 'INT', 'FLOAT', 'BOOLEAN'],
  },
  QuietCornerAddScrim: {
    in: {
      image: 'IMAGE',
      mask: 'MASK',
      text_colour: 'COLOR',
      target: TARGET,
      soft_edge: ['FLOAT', 0, 50],
    },
    out: ['IMAGE', 'FLOAT'],
  },
};

const typeOf = (kind) => (Array.isArray(kind) ? kind[0] : typeof kind === 'string' ? kind : NAME);

function inputError(nodes, prompt, name, kind, value) {
  const fault = (type, message, details) => [{ type, message, details }];
  if (value === undefined)
    return fault('required_input_missing', 'Required input is missing', name);
  if (Array.isArray(value)) {
    const got = nodes[prompt[value[0]].class_type].out[value[1]];
    const details = `${name}, received_type(${got}) mismatch input_type(${typeOf(kind)})`;
    return got === typeOf(kind)
      ? []
      : fault('return_type_mismatch', 'Return type mismatch between linked nodes', details);
  }
  if (Array.isArray(kind)) {
    if (value < kind[1]) return fault('value_smaller_than_min', 'Value smaller than min', name);
    if (value > kind[2]) return fault('value_bigger_than_max', 'Value bigger than max', name);
  }
  return kind.choice && !kind.choice.includes(value)
    ? fault('value_not_in_list', 'Value not in list', `${name}: '${value}' not in a list`)
    : [];
}

/** The body ComfyUI refuses a flow with, or null when it takes it. */
export function refusalOf(prompt, hasQuietCorner) {
  const nodes = hasQuietCorner ? { ...OWN, ...QUIET_CORNER } : OWN;
  const unknown = Object.entries(prompt).find(([, node]) => !nodes[node.class_type]);
  if (unknown) {
    const message = `Node '${unknown[1].class_type}' not found. The custom node may not be installed.`;
    const error = { type: 'missing_node_type', message, details: `Node ID '#${unknown[0]}'` };
    return { error, node_errors: {} };
  }
  const found = Object.entries(prompt).flatMap(([id, node]) => {
    const errors = Object.entries(nodes[node.class_type].in).flatMap(([name, kind]) =>
      inputError(nodes, prompt, name, kind, node.inputs[name]),
    );
    return errors.length > 0 ? [[id, { errors, class_type: node.class_type }]] : [];
  });
  if (found.length === 0) return null;
  const error = { type: 'prompt_outputs_failed_validation', message: 'Prompt outputs failed' };
  return { error, node_errors: Object.fromEntries(found) };
}
