// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** The shelf over a real socket: what a player asks for, and what is refused. */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildFleetView } from '../../src/read/fleet.js';
import { createServer } from '../../src/server/server.js';
import { rangeOf, type ShelfApi } from '../../src/server/shelf-route.js';

const PIECE = {
  id: '3-1',
  projectId: 'fly-beats',
  firing: 3,
  madeAt: 1,
  tool: 'Suhina',
  title: 'Calm',
  costUsd: null,
  files: [{ name: 'calm.wav', note: null, sha256: 'x' }],
  verdict: null,
} as const;
const answer = vi.fn<ShelfApi['answer']>((asked) => (asked.id === '3-1' ? PIECE : null));
let folder = '';
let server: Server;
let base = '';

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'shelf-route-'));
  writeFileSync(join(folder, 'calm.wav'), '0123456789');
  const shelf: ShelfApi = {
    list: (project) => (project === undefined || project === 'fly-beats' ? [PIECE] : []),
    file: (project, id, name) =>
      project === 'fly-beats' && id === '3-1' ? join(folder, name) : null,
    answer,
  };
  server = createServer({ readState: () => buildFleetView(0, []), shelf });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/shelf`;
});
afterAll(() => {
  server.close();
  rmSync(folder, { recursive: true, force: true });
});

const post = (body: unknown, type = 'application/json') =>
  fetch(`${base}/verdict`, {
    method: 'POST',
    headers: { 'content-type': type },
    body: JSON.stringify(body),
  });
const FILE = '/file?project=fly-beats&piece=3-1&name=calm.wav';

describe('reading the shelf', () => {
  it('lists the pieces of all projects, or of one', async () => {
    expect(await (await fetch(base)).json()).toEqual({ pieces: [PIECE] });
    expect(await (await fetch(`${base}?project=other`)).json()).toEqual({ pieces: [] });
  });

  it('plays a file, whole or in part', async () => {
    const whole = await fetch(base + FILE);
    expect(whole.headers.get('content-type')).toBe('audio/wav');
    expect(whole.headers.get('x-content-type-options')).toBe('nosniff');
    expect(whole.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(await whole.text()).toBe('0123456789');
    const part = await fetch(base + FILE, { headers: { range: 'bytes=2-4' } });
    expect([part.status, part.headers.get('content-range')]).toEqual([206, 'bytes 2-4/10']);
    expect(await part.text()).toBe('234');
    expect((await fetch(base + FILE, { headers: { range: 'bytes=99-' } })).status).toBe(416);
  });

  it('refuses another type, another firing and a file that is gone', async () => {
    for (const query of [
      FILE.replace('calm.wav', 'calm.html'),
      FILE.replace('3-1', '4-1'),
      FILE.replace('calm.wav', 'gone.wav'),
      '/file',
    ])
      expect((await fetch(base + query)).status).toBe(404);
  });
});

it('rangeOf reads the three forms a browser sends', () => {
  expect(rangeOf(undefined, 10)).toEqual({ start: 0, end: 9, partial: false });
  expect(rangeOf('bytes=0-', 10)).toEqual({ start: 0, end: 9, partial: true });
  expect(rangeOf('bytes=-3', 10)).toEqual({ start: 7, end: 9, partial: true });
  expect(rangeOf('bytes=5-50', 10)).toEqual({ start: 5, end: 9, partial: true });
  expect(rangeOf('bytes=5-2', 10)).toBeNull();
});

describe('the answer', () => {
  it('saves "kept" and "again", and nothing else', async () => {
    const asked = { projectId: 'fly-beats', id: '3-1', verdict: 'kept' };
    expect((await post(asked)).status).toBe(200);
    expect(answer).toHaveBeenCalledWith(asked);
    for (const bad of [{ ...asked, verdict: 'deleted' }, { ...asked, id: 3 }, null])
      expect((await post(bad)).status).toBe(400);
    expect((await post({ ...asked, id: '9-9' })).status).toBe(404);
    expect((await post(asked, 'text/plain')).status).toBe(415);
    expect((await fetch(`${base}/verdict`)).status).toBe(405);
  });
});
