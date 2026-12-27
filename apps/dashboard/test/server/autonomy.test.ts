// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AutonomyApi } from '../../src/flight/autonomy-execute.js';
import { AUTONOMY_OFF } from '../../src/flight/autonomy.js';
import { handleAutonomy, handleRecommend } from '../../src/server/autonomy.js';

const STATE = {
  settings: AUTONOMY_OFF,
  used: { calls: 0, usd: 0 },
  waiting: [],
  score: { answered: 0, agreed: 0, wrongApprovals: 0, left: 0 },
};
let server: Server | undefined;

function apiWith(over: Partial<AutonomyApi> = {}): AutonomyApi {
  return {
    state: vi.fn(() => STATE),
    configure: vi.fn(() => ({ ok: true as const, settings: AUTONOMY_OFF })),
    recommend: vi.fn(async () => ({ ok: true as const, asked: 1, stopped: null })),
    ...over,
  };
}

/** Serves both handlers over a real socket and returns a caller for them. */
async function serve(api: AutonomyApi | undefined, isAllowed = true) {
  const limiter = { allow: () => isAllowed };
  const up = createServer((req, res) => {
    const handle = req.url === '/recommend' ? handleRecommend : handleAutonomy;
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

describe('/api/autonomy', () => {
  it('reads the state, and hands over a posted choice', async () => {
    const api = apiWith();
    const call = await serve(api);
    expect(await call('/')).toEqual({ status: 200, body: STATE });
    expect((await call('/', '{"mode":"off"}')).status).toBe(200);
    expect(api.configure).toHaveBeenCalledWith({ mode: 'off' });
  });

  it('answers 400 with the reason when the choice is refused', async () => {
    const refused = { ok: false as const, error: 'consent is required' };
    const call = await serve(apiWith({ configure: () => refused }));
    expect(await call('/', '{"mode":"recommend"}')).toEqual({ status: 400, body: refused });
  });
});

describe('/api/autonomy/recommend', () => {
  it('asks on a post only', async () => {
    const api = apiWith();
    const call = await serve(api);
    expect((await call('/recommend')).status).toBe(405);
    expect(api.recommend).not.toHaveBeenCalled();
    expect(await call('/recommend', '{"lang":"he"}')).toEqual({
      status: 200,
      body: { ok: true, asked: 1, stopped: null },
    });
    expect(api.recommend).toHaveBeenCalledWith({ lang: 'he' });
  });

  it('answers 409 with the reason when nothing may be asked', async () => {
    const refused = { ok: false as const, reason: 'off' as const };
    const call = await serve(apiWith({ recommend: async () => refused }));
    expect(await call('/recommend', '{}')).toEqual({ status: 409, body: refused });
  });
});

describe('both routes', () => {
  it.each(['/', '/recommend'])(
    'guard %s: content type, rate, JSON, wiring, errors',
    async (path) => {
      const fail = (): never => {
        throw new Error('disk full');
      };
      const post = async (api: AutonomyApi | undefined, body: string, type?: string, ok = true) => {
        const call = await serve(api, ok);
        const { status } = await call(path, body, type);
        await new Promise((resolve) => server?.close(resolve));
        server = undefined;
        return status;
      };
      expect(await post(apiWith(), '{}', 'text/plain')).toBe(415);
      expect(await post(apiWith(), '{}', undefined, false)).toBe(429);
      expect(await post(apiWith(), '{')).toBe(400);
      expect(await post(undefined, '{}')).toBe(404);
      expect(await post(apiWith({ configure: fail, recommend: fail }), '{}')).toBe(500);
    },
  );
});
