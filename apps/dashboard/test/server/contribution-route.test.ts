// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicReadError } from '../../src/github/contribution-issues.js';
import { PrivateWordsError, readPrivateWords } from '../../src/github/private-words.js';
import {
  createPrepareContributionApi,
  handleContributionChoices,
  handlePrepareContribution,
  handleTargetRead,
  type PrepareContributionApi,
} from '../../src/server/contribution-route.js';
import { createServer } from '../../src/server/server.js';

const ASK = {
  project: 'p1',
  branch: 'fix/a',
  remote: 'upstream',
  base: 'main',
  title: 'fix: a',
  body: '',
};
const CHOICES = {
  branches: ['fix/a'],
  targets: [{ remote: 'upstream', repo: 'someone/thing', base: 'main' }],
};
const REFUSED = { ok: false, details: 'fix/a has no commit' } as const;

async function call(
  api: PrepareContributionApi | undefined,
  { method = 'POST', body = JSON.stringify(ASK), type = 'application/json', isAllowed = true } = {},
) {
  const res = { writeHead: vi.fn(), end: vi.fn() };
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method,
    url: '/api/contribution/prepare',
    headers: { 'content-type': type },
    socket: { remoteAddress: '127.0.0.1' },
  });
  const limiter = { allow: () => isAllowed } as never;
  await handlePrepareContribution(req as never, res as never, api, {}, limiter);
  return {
    status: res.writeHead.mock.calls[0]?.[0] as number,
    body: JSON.parse(String(res.end.mock.calls[0]?.[0])) as unknown,
  };
}

const apiWith = (words: () => readonly string[] | null) => {
  const prepare = vi.fn(async () => REFUSED);
  const choices = vi.fn(async () => CHOICES);
  const rootOf = (id: string) => (id === 'p1' ? '/work/thing' : null);
  const target = {
    rules: vi.fn(async () => REFUSED),
    repo: vi.fn(async ({ remote }: { remote: string }) =>
      remote === 'upstream' ? 'someone/thing' : null,
    ),
    issues: vi.fn(async (repo: string) => ({ repo, issues: [], total: 0, allRequestsRead: true })),
    claims: vi.fn(async () => ({ signs: [], allRead: true })),
  };
  const api = createPrepareContributionApi({ rootOf, words, prepare, choices, ...target });
  return { prepare, api, target };
};

describe('the reads about a target', () => {
  const read = async (
    path: string,
    api: PrepareContributionApi | undefined,
    { method = 'GET', isAllowed = true } = {},
  ) => {
    const res = { writeHead: vi.fn(), end: vi.fn() };
    const req = { method, url: path, headers: {}, socket: { remoteAddress: '127.0.0.1' } };
    const limiter = { allow: () => isAllowed } as never;
    await handleTargetRead(req as never, res as never, api, {}, limiter);
    return [
      res.writeHead.mock.calls[0]?.[0] as number,
      JSON.parse(String(res.end.mock.calls[0]?.[0])) as unknown,
    ];
  };
  const HERE = 'project=p1&remote=upstream';

  it('reads the rules in the folder of the project', async () => {
    const { api, target } = apiWith(() => null);
    expect(await read(`/api/contribution/rules?${HERE}&base=main`, api)).toEqual([200, REFUSED]);
    const asked = { root: '/work/thing', remote: 'upstream', base: 'main' };
    expect(target.rules).toHaveBeenCalledWith(asked);
  });

  it('asks GitHub only about a repository that this checkout names', async () => {
    const { api, target } = apiWith(() => null);
    const [status] = await read(`/api/contribution/issues?${HERE}&repo=evil/other`, api);
    expect(status).toBe(200);
    expect(target.issues).toHaveBeenCalledWith('someone/thing');
    await read(`/api/contribution/claims?${HERE}&number=12`, api);
    expect(target.claims).toHaveBeenCalledWith('someone/thing', 12);
    for (const bad of [
      'issues?project=p2&remote=upstream',
      'issues?project=p1&remote=other',
      `claims?${HERE}&number=1/../2`,
      'other?project=p1',
    ])
      expect((await read(`/api/contribution/${bad}`, api))[0]).toBe(404);
    expect(target.issues).toHaveBeenCalledTimes(1);
    expect(target.claims).toHaveBeenCalledTimes(1);
  });

  it('refuses a write, a flood, and a server without it', async () => {
    const { api } = apiWith(() => null);
    const path = `/api/contribution/issues?${HERE}`;
    expect((await read(path, api, { method: 'POST' }))[0]).toBe(405);
    expect((await read(path, api, { isAllowed: false }))[0]).toBe(429);
    expect((await read(path, undefined))[0]).toBe(404);
  });

  it('passes on only the words that are meant for a person', async () => {
    const { api, target } = apiWith(() => null);
    const path = `/api/contribution/issues?${HERE}`;
    target.issues.mockRejectedValueOnce(new PublicReadError('GitHub answered 500'));
    expect(await read(path, api)).toEqual([502, { error: 'GitHub answered 500' }]);
    target.issues.mockRejectedValueOnce(new Error('/work/secret'));
    expect(await read(path, api)).toEqual([502, { error: 'it could not be read' }]);
  });
});

describe('POST /api/contribution/prepare', () => {
  it('reads the folder of the project, with the private words of this computer', async () => {
    const { api, prepare } = apiWith(() => ['my-host']);
    expect(await call(api)).toEqual({
      status: 200,
      body: { prepared: REFUSED, privateWords: 1 },
    });
    const { project: _project, ...request } = ASK;
    expect(prepare).toHaveBeenCalledWith({
      ...request,
      root: '/work/thing',
      privateWords: ['my-host'],
    });
  });

  it('takes no folder from the page', async () => {
    const { api, prepare } = apiWith(() => []);
    await call(api, { body: JSON.stringify({ ...ASK, root: '/etc', privateWords: ['x'] }) });
    expect(prepare).toHaveBeenCalledWith(
      expect.objectContaining({ root: '/work/thing', privateWords: [] }),
    );
  });

  it('says when there is no list, which is not the same as an empty one', async () => {
    expect((await call(apiWith(() => null).api)).body).toMatchObject({ privateWords: null });
    expect((await call(apiWith(() => []).api)).body).toMatchObject({ privateWords: 0 });
  });

  it('calls nothing clean when the list cannot be read, and shows no path', async () => {
    const { api, prepare } = apiWith(() => {
      throw new Error('EACCES: /somewhere/private-words.txt');
    });
    const answer = await call(api);
    expect(answer.status).toBe(500);
    expect(JSON.stringify(answer.body)).not.toContain('somewhere');
    expect(prepare).not.toHaveBeenCalled();
  });

  it('says what to do with a list that is saved in another form', async () => {
    const { api, prepare } = apiWith(() => {
      throw new PrivateWordsError('private-words.txt is not saved as UTF-8: save it so again');
    });
    expect(await call(api)).toEqual({
      status: 200,
      body: {
        prepared: {
          ok: false,
          details: 'private-words.txt is not saved as UTF-8: save it so again',
        },
        privateWords: null,
      },
    });
    expect(prepare).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown project', { body: JSON.stringify({ ...ASK, project: 'p2' }) }, 404],
    ['a missing field', { body: JSON.stringify({ ...ASK, base: undefined }) }, 400],
    ['an empty title', { body: JSON.stringify({ ...ASK, title: ' ' }) }, 400],
    ['a number for a text', { body: JSON.stringify({ ...ASK, body: 1 }) }, 400],
    ['nothing', { body: 'null' }, 400],
    ['a form from another site', { type: 'text/plain' }, 415],
    ['too many', { isAllowed: false }, 429],
    ['a GET', { method: 'GET' }, 405],
  ])('refuses %s', async (_what, request, status) => {
    const { api, prepare } = apiWith(() => []);
    expect((await call(api, request)).status).toBe(status);
    expect(prepare).not.toHaveBeenCalled();
  });

  it('is not there without its API', async () => {
    expect((await call(undefined)).status).toBe(404);
  });
});

describe('GET /api/contribution/choices', () => {
  const choose = async (api: PrepareContributionApi | undefined, query: string, method = 'GET') => {
    const res = { writeHead: vi.fn(), end: vi.fn() };
    const req = { method, url: `/api/contribution/choices${query}`, headers: {} };
    await handleContributionChoices(req as never, res as never, api, {});
    return [res.writeHead.mock.calls[0]?.[0], JSON.parse(String(res.end.mock.calls[0]?.[0]))];
  };

  it('gives the branches and targets of a known project only', async () => {
    const { api } = apiWith(() => []);
    expect(await choose(api, '?project=p1')).toEqual([200, CHOICES]);
    expect((await choose(api, '?project=p2'))[0]).toBe(404);
    expect((await choose(api, ''))[0]).toBe(404);
    expect((await choose(api, '?project=p1', 'POST'))[0]).toBe(405);
    expect((await choose(undefined, '?project=p1'))[0]).toBe(404);
  });
});

describe('the dashboard server', () => {
  it('answers there, and to no other site', async () => {
    const { api, prepare } = apiWith(() => []);
    const source = { read: () => ({ generatedAt: 1, totals: {}, projects: [], empty: true }) };
    const server = createServer({ source, prepareContribution: api } as never);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const own = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const post = (origin: string) =>
        fetch(`${own}/api/contribution/prepare`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin },
          body: JSON.stringify(ASK),
        });
      const offered = await fetch(`${own}/api/contribution/choices?project=p1`);
      expect(await offered.json()).toEqual(CHOICES);
      expect((await post('https://elsewhere.example')).status).toBe(403);
      // A read spends the limit and asks GitHub, so no other site's page may start one.
      for (const read of ['choices', 'rules', 'issues', 'claims']) {
        const url = `${own}/api/contribution/${read}?project=p1&remote=upstream&base=main&number=1`;
        const foreign = await fetch(url, { headers: { 'sec-fetch-site': 'cross-site' } });
        expect(foreign.status, read).toBe(403);
      }
      expect(prepare).not.toHaveBeenCalled();
      expect(await (await post(own)).json()).toEqual({ prepared: REFUSED, privateWords: 0 });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('readPrivateWords', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ap-words-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('reads one word a line, without remarks and empty lines', () => {
    const path = join(dir, 'words.txt');
    writeFileSync(path, '\uFEFF# hosts\r\nmy-host\r\n\r\n  Some Name  \n');
    expect(readPrivateWords(path)).toEqual(['my-host', 'Some Name']);
  });

  it('leaves out a remark at the end of a line, and keeps a # inside a word', () => {
    const path = join(dir, 'words.txt');
    writeFileSync(path, 'acme  # the client\nC#-team\n');
    expect(readPrivateWords(path)).toEqual(['acme', 'C#-team']);
  });

  it('reads the list that PowerShell writes, and throws for one that is no text', () => {
    const path = join(dir, 'words.txt');
    writeFileSync(path, Buffer.from('\uFEFFmy-host\r\nשם\r\n', 'utf16le'));
    expect(readPrivateWords(path)).toEqual(['my-host', 'שם']);
    writeFileSync(path, Buffer.from('\uFEFFmy-host\r\n', 'utf16le').swap16());
    expect(readPrivateWords(path)).toEqual(['my-host']);
    writeFileSync(path, Buffer.from('my-host', 'utf16le'));
    expect(() => readPrivateWords(path)).toThrow(/UTF-8/);
    writeFileSync(path, Buffer.from([0x61, 0xe9, 0x62]));
    expect(() => readPrivateWords(path)).toThrow(/UTF-8/);
  });

  it('gives null without a file, and throws for one that cannot be read', () => {
    expect(readPrivateWords(join(dir, 'none.txt'))).toBeNull();
    expect(() => readPrivateWords(dir)).toThrow();
  });
});
