// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Talks to a ComfyUI that is already running on this computer. It starts none,
 * installs nothing and speaks to no other computer.
 */

import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

/** ComfyUI is the reason, not the recipe: missing, stopped, or without a model or node. */
export class ToolProblem extends Error {}

/** ComfyUI's own port, then the one its desktop app takes. */
const USUAL = ['http://127.0.0.1:8188', 'http://127.0.0.1:8000'];
const ON_THIS_COMPUTER = new Set(['127.0.0.1', 'localhost', '[::1]']);
const ANSWER_MS = 30_000;
/** One picture. The first one also loads the model from the disk. */
const PICTURE_MS = 10 * 60_000;
const MAX_PICTURE_BYTES = 40 * 1024 * 1024;

function addresses(asked) {
  if (!asked) return USUAL;
  const url = URL.canParse(asked) ? new URL(asked) : null;
  if (url?.protocol !== 'http:' || !ON_THIS_COMPUTER.has(url.hostname))
    throw new ToolProblem('COMFYUI_URL must be an http address on this computer');
  return [url.origin];
}

async function call(address, path, body) {
  try {
    return await fetch(address + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(ANSWER_MS),
      ...(body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          }),
    });
  } catch (error) {
    throw new ToolProblem(`ComfyUI stopped answering (${error.cause?.code ?? error.message})`);
  }
}

/** The address of the ComfyUI that runs here. */
export async function findComfyUi(asked = process.env.COMFYUI_URL) {
  const tried = addresses(asked);
  for (const address of tried) {
    try {
      const stats = await (await call(address, '/system_stats')).json();
      if (typeof stats?.system?.comfyui_version === 'string') return address;
    } catch {
      // Nothing there, or some other program: try the next one.
    }
  }
  throw new ToolProblem(
    `ComfyUI does not answer at ${tried.join(' or ')}. Start it, or set COMFYUI_URL to its address`,
  );
}

/** Why ComfyUI refused a flow. A model or a node it does not have is not the
 *  recipe's fault: only nodes that this card knows are ever sent. */
async function refusal(response) {
  const said = await response.json().catch(() => null);
  if (said?.error?.type === 'missing_node_type')
    return new ToolProblem(
      `ComfyUI does not have a node of this recipe: ${brief(said.error.message)} An add-on ` +
        'must be loaded when ComfyUI starts, and an old ComfyUI lacks newer nodes',
    );
  const errors = Object.values(said?.node_errors ?? {}).flatMap((node) => node.errors ?? []);
  const absent = errors.find(
    ({ type, details }) => type === 'value_not_in_list' && /\.safetensors/.test(details ?? ''),
  );
  if (absent) return new ToolProblem(`ComfyUI does not have this model: ${brief(absent.details)}`);
  const why = errors.map(({ message, details }) => `${message}: ${details}`).join('; ');
  return new Error(
    `ComfyUI refused the flow: ${brief(why || said?.error?.message || response.status)}`,
  );
}

const brief = (text) => String(text).replace(/\s+/g, ' ').slice(0, 300);

function runProblem(status) {
  const messages = new Map(status.messages ?? []);
  if (messages.has('execution_interrupted')) return new ToolProblem('somebody stopped ComfyUI');
  const error = messages.get('execution_error') ?? {};
  const why = brief(
    `${error.node_type ?? 'a node'}: ${error.exception_message ?? 'no reason given'}`,
  );
  return /out ?of ?memory/i.test(`${error.exception_type} ${why}`)
    ? new ToolProblem(`the graphics card ran out of memory (${why})`)
    : new Error(`ComfyUI could not make it. ${why}`);
}

async function finished(address, id, waitMs) {
  for (const end = Date.now() + waitMs; Date.now() < end; await sleep(Math.min(500, waitMs))) {
    const response = await call(address, `/history/${id}`);
    const entry = (await response.json().catch(() => null))?.[id];
    if (entry?.status?.status_str === 'error') throw runProblem(entry.status);
    if (entry !== undefined) return entry;
  }
  throw new ToolProblem('ComfyUI was not done in time');
}

async function fetchPicture(address, { filename, subfolder, type }) {
  const query = new URLSearchParams({ filename, subfolder: subfolder ?? '', type });
  const response = await call(address, `/view?${query}`);
  if (!response.ok) throw new ToolProblem(`ComfyUI did not hand out ${filename}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_PICTURE_BYTES) throw new Error('the picture is too large');
  return bytes;
}

/** Sends one flow, waits for it, and returns its pictures. */
export async function runFlow(address, flow, waitMs = PICTURE_MS) {
  const id = randomUUID();
  const response = await call(address, '/prompt', { prompt: flow, prompt_id: id });
  if (!response.ok) throw await refusal(response);
  // An older ComfyUI chooses its own number for the job.
  const job = (await response.json().catch(() => null))?.prompt_id ?? id;
  const { outputs } = await finished(address, job, waitMs);
  const images = Object.values(outputs ?? {}).flatMap((node) => node.images ?? []);
  return Promise.all(images.map((image) => fetchPicture(address, image)));
}
