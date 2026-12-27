// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
  flownEngines,
  handleOwnRules,
  type OwnRulesApi,
} from '../../src/server/own-rules-route.js';
import { createServer } from '../../src/server/server.js';

const STATE = {
  kind: 'switch',
  include: true,
  projectLeavesOut: false,
  otherEngine: false,
} as const;
const JSON_TYPE = 'application/json';

async function call(
  api: OwnRulesApi | undefined,
  { method = 'GET', url = '/api/own-rules', body = '', type = JSON_TYPE, isAllowed = true } = {},
) {
  const res = { writeHead: vi.fn(), end: vi.fn() };
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), {
    method,
    url,
    headers: { 'content-type': type },
    socket: { remoteAddress: '127.0.0.1' },
  });
  await handleOwnRules(req as never, res as never, api, {}, { allow: () => isAllowed } as never);
  return {
    status: res.writeHead.mock.calls[0]?.[0] as number,
    body: JSON.parse(String(res.end.mock.calls[0]?.[0])) as unknown,
  };
}
const apiOf = () => ({
  state: vi.fn(() => STATE),
  save: vi.fn(),
});

describe('/api/own-rules', () => {
  it('says what holds for the folder that was asked about', async () => {
    const api = apiOf();
    expect(
      await call(api, { url: '/api/own-rules?folder=%20%2Fwork%2Fshop%20&engines=codex,' }),
    ).toEqual({
      status: 200,
      body: STATE,
    });
    expect(api.state).toHaveBeenCalledWith('/work/shop', 'codex,');
    await call(api);
    expect(api.state).toHaveBeenLastCalledWith('', '');
  });

  it('keeps a yes and a no', async () => {
    const api = apiOf();
    for (const include of [false, true]) {
      const answer = await call(api, { method: 'POST', body: JSON.stringify({ include }) });
      expect(answer).toEqual({ status: 200, body: { ok: true } });
      expect(api.save).toHaveBeenLastCalledWith(include);
    }
  });

  it.each([
    ['another word', { body: '{"include":"false"}' }, 400],
    ['nothing', { body: 'null' }, 400],
    ['a form from another site', { body: '{"include":false}', type: 'text/plain' }, 415],
    ['too many', { body: '{"include":false}', isAllowed: false }, 429],
    ['another method', { method: 'DELETE' }, 405],
  ])('refuses %s and keeps nothing', async (_name, over, status) => {
    const api = apiOf();
    expect((await call(api, { method: 'POST', ...over })).status).toBe(status);
    expect(api.save).not.toHaveBeenCalled();
  });

  it('answers when it is not there, and when the file cannot be written', async () => {
    expect((await call(undefined)).status).toBe(404);
    const save = vi.fn(() => {
      throw new Error('EACCES: /private/path');
    });
    const answer = await call({ ...apiOf(), save }, { method: 'POST', body: '{"include":false}' });
    expect(answer).toEqual({ status: 500, body: { error: 'the choice could not be kept' } });
  });
});

describe('the engine of every lane', () => {
  it.each([
    ['', 'claude', ['claude']],
    ['codex', 'claude', ['codex']],
    ['', 'gemini', ['gemini']],
    ['codex,,claude', 'claude', ['codex', 'claude']],
    [',,', 'codex', ['codex', 'codex']],
  ])('reads %j on a computer set to %s', (engines, inherited, flown) => {
    expect(flownEngines(engines, inherited)).toEqual(flown);
  });
});

describe('the dashboard server', () => {
  it('answers there, and lets no other site change the choice', async () => {
    const api = apiOf();
    const source = { read: () => ({ generatedAt: 1, totals: {}, projects: [], empty: true }) };
    const server = createServer({ source, ownRules: api } as never);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/own-rules`;
      expect(await (await fetch(url)).json()).toEqual(STATE);
      const post = (origin: string) =>
        fetch(url, {
          method: 'POST',
          headers: { 'content-type': JSON_TYPE, origin },
          body: '{"include":false}',
        });
      expect((await post('https://elsewhere.example')).status).toBe(403);
      expect(api.save).not.toHaveBeenCalled();
      expect((await post(new URL(url).origin)).status).toBe(200);
      expect(api.save).toHaveBeenCalledWith(false);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
