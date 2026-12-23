// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** A stand-in for `suhina-cli mcp`: answers every call, and on export writes the
 *  sound named by FAKE_SOUND. No part of Suhina is used. */

import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { wavBytes } from '../scripts/lib/wav.mjs';

const [writeRoot, mode, logFile] = process.argv.slice(2);
const RATE = 48_000;
const LEVEL = { good: 0.5, silent: 0, clipped: 1.2, short: 0.5, halfempty: 0.5 };

function sound(range, bpm) {
  const seconds = (((range.end - range.start) * 60) / bpm) * (mode === 'short' ? 0.5 : 1);
  const frames = Math.round(seconds * RATE);
  const audible = mode === 'halfempty' ? frames * 0.25 : frames;
  return Array.from({ length: frames }, (_, i) =>
    i < audible ? LEVEL[mode] * Math.sin((2 * Math.PI * 220 * i) / RATE) : 0,
  );
}

createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, params } = JSON.parse(line);
  if (id === undefined) return;
  const call = params.arguments;
  if (call !== undefined) appendFileSync(logFile, `${JSON.stringify([params.name, call])}\n`);
  if (mode === 'dies' && call !== undefined) {
    process.stderr.write('out of memory');
    process.exit(3);
  }
  if (mode === 'hangs' && call !== undefined) return;
  if (call?.id === 'project.export' && mode !== 'nofile') {
    writeFileSync(join(writeRoot, call.params.path), wavBytes(sound(call.params.range, 120), RATE));
  }
  const isError = mode === 'refuses' && call?.id === 'note.add';
  const content = [{ type: 'text', text: isError ? 'no such track' : 'done' }];
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: { content, isError } })}\n`);
});
