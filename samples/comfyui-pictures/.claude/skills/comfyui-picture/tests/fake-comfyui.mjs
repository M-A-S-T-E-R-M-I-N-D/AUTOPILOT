// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** A stand-in for ComfyUI: the four addresses the card uses, and a picture that
 *  depends on `mode`. It checks a flow against the real nodes' own words
 *  (`comfyui-nodes.mjs`), and has the quiet-corner nodes unless the mode is
 *  `noaddon`. No part of ComfyUI is used. */

import { createServer } from 'node:http';
import { pngBytes } from '../scripts/lib/png.mjs';
import { refusalOf } from './comfyui-nodes.mjs';

const COLOURS = {
  good: (x, y) => [(x * 3) % 256, (y * 5) % 256, (x + y) % 256],
  black: () => [0, 0, 0],
};

const statusOf = (event, details) => ({
  status: { status_str: 'error', completed: false, messages: [[event, details]] },
  outputs: {},
});
const FAILURES = {
  fails: statusOf('execution_error', { node_type: 'KSampler', exception_message: 'bad shape' }),
  memory: statusOf('execution_error', {
    node_type: 'KSampler',
    exception_type: 'torch.OutOfMemoryError',
    exception_message: 'Allocation failed',
  }),
  stopped: statusOf('execution_interrupted', {}),
};
const REFUSALS = {
  nomodel: {
    type: 'value_not_in_list',
    message: 'Value not in list',
    details: "unet_name: 'a.safetensors' not in []",
  },
  refuses: { type: 'return_type_mismatch', message: 'Return type mismatch', details: 'vae' },
};

/** Starts it and returns its address, what it was sent, and how to stop it. */
export async function startFake(mode) {
  const sent = [];
  let asks = 0;
  const latent = () =>
    Object.values(sent.at(-1).prompt).find(({ class_type: type }) => /Latent/.test(type)).inputs;
  const history = (id) => {
    if (mode === 'hangs' || asks++ === 0) return {};
    if (FAILURES[mode]) return { [id]: FAILURES[mode] };
    const count = mode === 'nofile' ? 0 : latent().batch_size;
    const images = Array.from({ length: count }, (_, i) => ({
      filename: `${i}.png`,
      subfolder: 'autopilot',
      type: 'output',
    }));
    return { [id]: { status: { status_str: 'success' }, outputs: { 9: { images } } } };
  };
  const picture = () => {
    const { width, height } = latent();
    const texts = { prompt: 'the words of the person' };
    return pngBytes(
      mode === 'small' ? width / 2 : width,
      height,
      COLOURS[mode] ?? COLOURS.good,
      texts,
    );
  };
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://x');
    const json = (status, body) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    if (pathname === '/system_stats')
      return json(200, { system: mode === 'other' ? {} : { comfyui_version: '0.0-fake' } });
    if (pathname === '/view') return response.end(picture());
    if (pathname.startsWith('/history/')) return json(200, history(pathname.slice(9)));
    let text = '';
    for await (const part of request) text += part;
    sent.push(JSON.parse(text));
    if (mode === 'dies') return request.socket.destroy();
    if (REFUSALS[mode]) return json(400, { node_errors: { 70: { errors: [REFUSALS[mode]] } } });
    const refused = refusalOf(sent.at(-1).prompt, mode !== 'noaddon');
    if (refused) return json(400, refused);
    asks = 0;
    return json(200, { prompt_id: sent.at(-1).prompt_id });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    address: `http://127.0.0.1:${server.address().port}`,
    sent,
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
