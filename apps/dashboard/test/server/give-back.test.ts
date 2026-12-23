// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleGiveBack, handleGiveBackFly } from '../../src/server/give-back.js';
import type { GiveBackApi } from '../../src/flight/give-back-execute.js';
import { DEFAULT_GIVE_BACK } from '../../src/flight/give-back.js';

const STATE = { settings: DEFAULT_GIVE_BACK, offer: null, refusal: null };
let server: Server | undefined;

function apiWith(over: Partial<GiveBackApi> = {}): GiveBackApi {
  return {
    state: vi.fn(async () => STATE),
    configure: vi.fn(() => ({ ok: true as const, settings: DEFAULT_GIVE_BACK })),
    fly: vi.fn(async () => ({
      ok: true as const,
      folder: '/x',
      issueNumber: 3,
      detail: 'flying #3',
    })),
    onFlightEnd: vi.fn(async () => undefined),
    ...over,
  };
}

/** Serves both handlers over a real socket and returns a caller for them. */
async function serve(api: GiveBackApi | undefined, isAllowed = true) {
  const limiter = { allow: () => isAllowed };
  const up = createServer((req, res) => {
    const handle = req.url === '/fly' ? handleGiveBackFly : handleGiveBack;
    void handle(req, res, api, {}, limiter);
  });
  server = up;
  await new Promise<void>((resolve) => up.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(up.address() as AddressInfo).port}`;
  return async (path: string, body?: string, type = 'application/json') => {
    const init =
      body === undefined ? {} : { method: 'POST', body, headers: { 'content-type': type } };
    const res = await fetch(base + path, init);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
}

afterEach(async () => {
  const up = server;
  server = undefined;
  if (up) await new Promise((resolve) => up.close(resolve));
});

describe('/api/give-back', () => {
  it('reads the state, and stores a posted choice', async () => {
    const api = apiWith();
    const call = await serve(api);
    expect(await call('/')).toEqual({ status: 200, body: STATE });
    expect((await call('/', '{"mode":"suggest"}')).status).toBe(200);
    expect(api.configure).toHaveBeenCalledWith({ mode: 'suggest' });
  });

  it('answers 400 with the reason when the choice is refused', async () => {
    const call = await serve(
      apiWith({ configure: () => ({ ok: false, error: 'consent is required' }) }),
    );
    expect(await call('/', '{"mode":"auto"}')).toEqual({
      status: 400,
      body: { ok: false, error: 'consent is required' },
    });
  });

  it('answers 500 instead of hanging when the read throws', async () => {
    const call = await serve(apiWith({ state: () => Promise.reject(new Error('disk')) }));
    expect(await call('/')).toEqual({ status: 500, body: { error: 'disk' } });
  });
});

describe('/api/give-back/fly', () => {
  it('flies the issue the operator saw, and says why when it cannot', async () => {
    const api = apiWith();
    const call = await serve(api);
    expect((await call('/fly', '{"number":3}')).status).toBe(200);
    expect(api.fly).toHaveBeenCalledWith(3);
    vi.mocked(api.fly).mockResolvedValueOnce({ ok: false, reason: 'preflight', detail: 'dirty' });
    expect(await call('/fly', '{"number":3}')).toMatchObject({
      status: 409,
      body: { reason: 'preflight' },
    });
  });

  it.each(['{}', '{"number":0}', '{"number":1.5}', '{"number":"3"}', 'null', '{'])(
    'answers 400 to %s and flies nothing',
    async (body) => {
      const api = apiWith();
      const call = await serve(api);
      expect((await call('/fly', body)).status).toBe(400);
      expect(api.fly).not.toHaveBeenCalled();
    },
  );

  it('answers 500 when the launch throws', async () => {
    const call = await serve(apiWith({ fly: () => Promise.reject(new Error('gh gone')) }));
    expect((await call('/fly', '{"number":3}')).status).toBe(500);
  });
});

describe('both endpoints', () => {
  it.each(['/', '/fly'])(
    '%s refuses forms, floods, oversized bodies and no wiring',
    async (path) => {
      const api = apiWith();
      const open = await serve(api);
      expect((await open(path, '{"number":3}', 'text/plain')).status).toBe(415);
      const disguised = 'text/plain;application/json'; // a browser sends it with no preflight
      expect((await open(path, '{"number":3}', disguised)).status).toBe(415);
      expect((await open(path, '{}', 'Application/JSON; charset=utf-8')).status).not.toBe(415);
      expect((await open(path, JSON.stringify({ pad: 'x'.repeat(2_000_000) }))).status).toBe(413);
      await new Promise((resolve) => server?.close(resolve));
      const limited = await serve(api, false);
      expect((await limited(path, '{"number":3}')).status).toBe(429);
      await new Promise((resolve) => server?.close(resolve));
      const unwired = await serve(undefined);
      expect((await unwired(path)).status).toBe(404);
      expect(api.fly).not.toHaveBeenCalled();
    },
  );

  it('refuses other methods', async () => {
    const call = await serve(apiWith());
    expect((await call('/fly')).status).toBe(405);
  });
});
