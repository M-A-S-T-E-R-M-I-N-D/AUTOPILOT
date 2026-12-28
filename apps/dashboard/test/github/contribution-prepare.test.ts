// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeCliExec, type CliExec } from '../../src/connection/cli-probe.js';
import {
  MAX_COMMITS,
  prepareContribution,
  readTargetRules,
  targetRepo,
  type PrepareRequest,
} from '../../src/github/contribution-prepare.js';

const OWN = '12345+octocat@users.noreply.github.com';
const KEY = `ghp_${'x'.repeat(36)}`;
const realGit = makeCliExec();

let root: string;
let asked: string[][];
let zone: string;

const git = (...args: string[]): string =>
  execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    env: { ...process.env, TZ: zone },
  }).trim();

/** Real git, and a GitHub CLI that only knows who is signed in. */
const exec: CliExec = async (bin, args) => {
  asked.push([bin, ...args]);
  if (bin === 'git') return realGit(bin, args);
  if (args[0] === '--version') return { code: 0, stdout: 'gh version 2.60.0' };
  return { code: 0, stdout: 'Logged in to github.com account octocat' };
};

function commit(path: string, text: string | Buffer, message = `add ${path}`): void {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), text);
  git('add', '-A');
  git('commit', '-q', '-m', message);
}

const prepare = (change: Partial<PrepareRequest> = {}, run: CliExec = exec) =>
  prepareContribution(
    {
      root,
      branch: 'fix/a',
      remote: 'upstream',
      base: 'main',
      title: 'fix: a',
      body: 'text',
      privateWords: [],
      ...change,
    },
    run,
  );

beforeEach(() => {
  asked = [];
  zone = 'UTC';
  root = mkdtempSync(join(tmpdir(), 'ap-prepare-'));
  git('init', '-q', '-b', 'main');
  for (const [key, value] of [
    ['user.name', 'Octo'],
    ['user.email', OWN],
    ['commit.gpgsign', 'false'],
    ['core.autocrlf', 'false'],
  ])
    git('config', key!, value!);
  commit('.github/CONTRIBUTING.md', 'Sign your work.\n');
  git('remote', 'add', 'upstream', 'https://github.com/someone/thing.git');
  git('update-ref', 'refs/remotes/upstream/main', 'HEAD');
  git('checkout', '-q', '-b', 'fix/a');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

describe('prepareContribution', () => {
  it('shows the target, its rules, each commit and the exact lines, and finds nothing', async () => {
    commit('src/é b.txt', 'one\n', 'fix: one\n\nBecause.');
    const result = await prepare();
    expect(result).toMatchObject({
      ok: true,
      repo: 'someone/thing',
      base: 'main',
      rules: [{ path: '.github/CONTRIBUTING.md', text: 'Sign your work.\n' }],
      findings: [],
      canSend: true,
      draft: {
        login: 'octocat',
        commits: [
          {
            sha: git('rev-parse', 'HEAD'),
            parents: 1,
            authorEmail: OWN,
            message: 'fix: one\n\nBecause.',
          },
        ],
        files: [{ path: 'src/é b.txt', binary: false }],
      },
    });
    expect(result.ok && result.diff).toContain('\n+one\n');
  });

  it('finds a key that one commit adds and the next one deletes', async () => {
    commit('a.txt', `${KEY}\n`);
    commit('a.txt', 'clean\n');
    const result = await prepare();
    expect(result.ok && result.diff).not.toContain(KEY);
    expect(result).toMatchObject({
      canSend: false,
      findings: [{ kind: 'secret', weight: 'blocks', found: 'ghp_…xxxx' }],
    });
  });

  it('can still be sent with a file that only asks for a look', async () => {
    commit('a.bin', Buffer.from([0, 1, 2, 0]));
    expect(await prepare()).toMatchObject({
      canSend: true,
      findings: [{ kind: 'binary', weight: 'look', where: 'a.bin' }],
    });
  });

  it('finds a key in a file that git shows no lines of', async () => {
    commit('.gitattributes', 'hidden.txt -diff\n');
    commit('hidden.txt', `${KEY}\n`);
    for (const [name, text] of [
      ['le.txt', Buffer.from(`\uFEFFone\r\n${KEY}\r\n`, 'utf16le')],
      ['be.txt', Buffer.from(`\uFEFFone\r\n${KEY}\r\n`, 'utf16le').swap16()],
    ] as const)
      commit(name, text);
    const result = await prepare();
    expect(result).toMatchObject({ canSend: false });
    const secrets = result.ok ? result.findings.filter(({ kind }) => kind === 'secret') : [];
    expect(secrets.map(({ where }) => where.split(' ')[0]).sort()).toEqual([
      'be.txt:2',
      'hidden.txt:1',
      'le.txt:2',
    ]);
  });

  it('says so when such a file is too large to search', async () => {
    commit('a.bin', Buffer.from([0, 1, 2, 0]));
    const tooMuch: CliExec = async (bin, args) =>
      args.includes('--text') ? { code: 1, stdout: '', stderr: '' } : exec(bin, args);
    expect(await prepare({}, tooMuch)).toMatchObject({
      findings: [{ kind: 'binary', found: 'not text, so nothing in it was read' }],
    });
  });

  it('reads what a push would send, not what stands in for it on this computer', async () => {
    commit('a.txt', `${KEY}\n`);
    const real = git('rev-parse', 'HEAD');
    git('checkout', '-q', '-b', 'other', 'main');
    commit('a.txt', 'clean\n', 'add a.txt');
    git('replace', real, 'HEAD');
    git('checkout', '-q', 'fix/a');
    expect(await prepare()).toMatchObject({ canSend: false, findings: [{ kind: 'secret' }] });
  });

  it('is not misled by the settings of git on this computer', async () => {
    commit('sub/a.txt', `${KEY}\n`);
    for (const [key, value] of [
      ['diff.relative', 'true'],
      ['log.showSignature', 'true'],
      ['diff.noprefix', 'true'],
      ['diff.ignoreSubmodules', 'all'],
    ])
      git('config', key!, value!);
    root = join(root, 'sub');
    const result = await prepare();
    root = join(root, '..');
    expect(result).toMatchObject({
      canSend: false,
      findings: [{ kind: 'secret', where: expect.stringMatching(/^sub\/a\.txt:1 /) as string }],
    });
  });

  it('judges the commits by the rules that the target itself has', async () => {
    commit('AGENTS.md', 'Every commit ends with a Signed-off-by: line.\n');
    git('update-ref', 'refs/remotes/upstream/main', 'HEAD');
    zone = 'UTC-2';
    commit('a.txt', 'one\n', 'fix: one');
    expect(await prepare({ body: 'By hand: TO FILL IN' })).toMatchObject({
      canSend: false,
      findings: [
        { kind: 'open-place', where: 'the text, line 1' },
        { kind: 'sign-off', found: 'no sign-off by its author, which AGENTS.md asks for' },
        { kind: 'time-zone', weight: 'look', found: 'shows your time zone, +0200' },
      ],
    });
  });

  it('blocks the own address of this checkout without a list', async () => {
    commit('a.txt', 'write to me@example.org\n');
    git('config', 'user.email', 'me@example.org');
    expect(await prepare()).toMatchObject({
      canSend: false,
      findings: [{ kind: 'private-word', found: 'me@example.org' }],
    });
  });

  it('only reads: no push, no fetch, and gh is asked nothing but who is signed in', async () => {
    commit('a.txt', 'one\n');
    await prepare();
    const gitWords = asked.filter(([bin]) => bin === 'git').map((call) => call.slice(3));
    const settings = ['--no-replace-objects', '-c', 'core.quotePath=false'];
    const commands = gitWords.map((words) => words.find((word) => !settings.includes(word)));
    expect([...new Set(commands)].sort()).toEqual([
      'config',
      'diff',
      'log',
      'ls-tree',
      'remote',
      'show',
    ]);
    expect(asked.filter(([bin]) => bin === 'gh')).toEqual([
      ['gh', '--version'],
      ['gh', 'auth', 'status'],
    ]);
  });

  it.each([
    [{ branch: '--output=x' }, 'is not a name'],
    [{ base: 'main..other' }, 'is not a name'],
    [{ remote: 'nobody' }, 'git remote could not be read'],
    [{ base: 'gone' }, 'git log could not be read'],
    [{}, 'has no commit that'],
  ])('says why it cannot prepare %j', async (change, reason) => {
    const result = await prepare(change);
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.details).toContain(reason);
  });

  it('refuses a target that is not on GitHub', async () => {
    git('remote', 'set-url', 'upstream', 'https://example.org/a/b.git');
    expect(await prepare()).toMatchObject({
      ok: false,
      details: expect.stringContaining('GitHub'),
    });
  });

  it('refuses while gh is signed out', async () => {
    commit('a.txt', 'one\n');
    const signedOut: CliExec = async (bin, args) =>
      bin === 'gh' ? { code: 1, stdout: '' } : realGit(bin, args);
    expect(await prepare({}, signedOut)).toMatchObject({
      ok: false,
      details: expect.stringContaining('not signed in'),
    });
  });

  it('refuses when git prints more than fits, instead of calling it clean', async () => {
    commit('a.txt', 'one\n');
    const cut: CliExec = async (bin, args) =>
      args.includes('--format=%x00%H') ? { code: 1, stdout: 'half' } : exec(bin, args);
    expect(await prepare({}, cut)).toMatchObject({
      ok: false,
      details: expect.stringContaining('more than can be shown'),
    });
  });

  it('refuses a branch with more commits than one repair has', async () => {
    for (let i = 0; i <= MAX_COMMITS; i += 1) git('commit', '-q', '--allow-empty', '-m', `c${i}`);
    expect(await prepare()).toMatchObject({
      ok: false,
      details: expect.stringContaining(`more than ${MAX_COMMITS} commits`),
    });
  }, 60_000);
});

describe('readTargetRules', () => {
  const target = (change = {}) => ({ root, remote: 'upstream', base: 'main', ...change });

  it('reads the rules of the target, and the documents that they point to', async () => {
    commit('docs/workflow.md', 'Keep at most three pull requests open.\n');
    commit(
      '.github/CONTRIBUTING.md',
      'See [the workflow](../docs/workflow.md), [policy](gone.md).\n',
    );
    git('update-ref', 'refs/remotes/upstream/main', 'HEAD');
    const read = await readTargetRules(target(), exec);
    expect(read).toMatchObject({
      ok: true,
      repo: 'someone/thing',
      paths: ['.github/CONTRIBUTING.md', 'docs/workflow.md'],
      summary: { quotes: [{ topic: 'limit', path: 'docs/workflow.md', line: 1 }] },
    });
    expect(asked.every(([bin]) => bin === 'git')).toBe(true);
  });

  it('reads a folder with the name of a document as no document', async () => {
    for (const name of ['a.txt', 'b.txt']) commit(`policy.md/${name}`, 'Tests are required.\n');
    commit('.github/CONTRIBUTING.md', 'See [policy](../policy.md).\n');
    git('update-ref', 'refs/remotes/upstream/main', 'HEAD');
    expect(await readTargetRules(target(), exec)).toMatchObject({
      paths: ['.github/CONTRIBUTING.md'],
    });
  });

  it('says why it could not', async () => {
    expect(await readTargetRules(target({ base: 'gone' }), exec)).toMatchObject({ ok: false });
    expect(await readTargetRules(target({ base: '--output=x' }), exec)).toMatchObject({
      ok: false,
    });
  });

  it('gives the repository of a remote, or null', async () => {
    expect(await targetRepo(target(), exec)).toBe('someone/thing');
    expect(await targetRepo(target({ remote: 'gone' }), exec)).toBeNull();
  });
});
