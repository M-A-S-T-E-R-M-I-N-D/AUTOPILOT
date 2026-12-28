// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  OldCodeProof,
  parseRawDiff,
  restoreAfterProof,
} from '../../src/adapters/old-code-proof.js';
import type { GateResult } from '../../src/ports.js';

const check = (label: string, pass: boolean) => ({ label, pass, durationMs: 1 });
const RED: GateResult = { ok: false, checks: [check('test', false)] };
const GREEN: GateResult = { ok: true, checks: [check('test', true)] };
let repo: string;
let before: string;

const git = (...args: string[]): string =>
  execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
const write = (path: string, text: string): void => {
  mkdirSync(join(repo, path, '..'), { recursive: true });
  writeFileSync(join(repo, path), text);
};
const read = (path: string): string | null =>
  existsSync(join(repo, path)) ? readFileSync(join(repo, path), 'utf8') : null;
const commit = (): string => {
  git('add', '-A');
  git('commit', '-q', '-m', 'x');
  return git('rev-parse', 'HEAD');
};
const never = (): GateResult => {
  throw new Error('the gate ran');
};
const proofWith = (
  tests: () => GateResult,
  gate = tests,
  folder = repo,
  hasTestCommand = (): boolean => true,
) =>
  new OldCodeProof({
    repo: folder,
    hasTestCommand,
    tests: { run: async () => tests() },
    gate: { run: async () => gate() },
  });
const prove = (tests: () => GateResult, gate = tests) => proofWith(tests, gate).prove(before);

/** A repair with every kind of change, and its test. */
const repair = (): string => {
  write('src/a.js', 'new');
  write('src/[b].js', 'added');
  rmSync(join(repo, 'src/gone.js'));
  write('package.json', '{"new":1}');
  write('test/a.test.js', 'the test');
  return commit();
};
const expectCommitBack = (head: string): void => {
  expect(git('rev-parse', 'HEAD')).toBe(head);
  expect(git('status', '--porcelain')).toBe('');
  expect(['src/a.js', 'src/[b].js', 'src/gone.js'].map(read)).toEqual(['new', 'added', null]);
};

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'ap-proof-'));
  git('init', '-q');
  for (const [key, value] of [
    ['user.name', 'Test'],
    ['user.email', 'test@autopilot.dev'],
    ['commit.gpgsign', 'false'],
    ['core.autocrlf', 'false'],
  ])
    git('config', key!, value!);
  write('src/a.js', 'old');
  write('src/gone.js', 'was here');
  write('package.json', '{}');
  before = commit();
});
afterEach(() => {
  rmSync(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

describe('OldCodeProof', () => {
  it('runs the new tests on the old code, and puts the commit back', async () => {
    const head = repair();
    let seen: (string | null)[] = [];
    const proof = await prove(() => {
      seen = ['src/a.js', 'src/[b].js', 'src/gone.js', 'package.json', 'test/a.test.js'].map(read);
      return RED;
    });
    expect(seen).toEqual(['old', null, 'was here', '{"new":1}', 'the test']);
    // A test that asks for the new file fails for want of it, and the line says so.
    expect(proof).toEqual({
      verdict: 'proven',
      detail: 'test, where the files that the commit adds are missing',
    });
    expectCommitBack(head);
    expect(git('stash', 'list')).toBe('');
    expect(await restoreAfterProof(repo)).toBeNull();
  });

  it.each<[string, GateResult, object]>([
    ['green too', GREEN, { verdict: 'not-proven' }],
    [
      'red at the tests',
      RED,
      { verdict: 'proven', detail: 'test, where the files that the commit adds are missing' },
    ],
    [
      'red before the tests',
      { ok: false, checks: [check('typecheck', false)] },
      { verdict: 'unknown', detail: 'on the old code typecheck failed before the tests' },
    ],
  ])('asks the whole gate before it says no: %s', async (_name, whole, expected) => {
    repair();
    expect(
      await prove(
        () => GREEN,
        () => whole,
      ),
    ).toEqual(expected);
  });

  it.each<[string, GateResult]>([
    ['out of memory', { ok: false, crashed: true, details: 'out of memory' }],
    ['the tests gave no verdict', { ok: true, nothingChecked: true }],
  ])('takes no crash and no empty gate for a proof: %s', async (detail, result) => {
    repair();
    expect(await prove(() => result, never)).toEqual({ verdict: 'unknown', detail });
  });

  it('puts the commit back when the tests throw', async () => {
    const head = repair();
    expect(await prove(never)).toEqual({ verdict: 'unknown', detail: 'the gate ran' });
    expectCommitBack(head);
  });

  it('keeps what somebody wrote during the run, also in a file of the commit', async () => {
    const head = repair();
    await prove(() => {
      write('src/a.js', 'typed by a person');
      return RED;
    });
    expectCommitBack(head);
    expect(git('show', 'stash@{0}:src/a.js')).toBe('typed by a person');
  });

  it('sets aside what the gate left, and still runs', async () => {
    const head = repair();
    write('report.xml', 'left by the gate');
    expect((await prove(() => RED)).verdict).toBe('proven');
    expectCommitBack(head);
    expect(git('stash', 'list')).toContain('left by the gate');
  });

  it('touches nothing when a deleted file is still on the disk', async () => {
    write('src/a.js', 'new');
    write('test/a.test.js', 'the test');
    write('.gitignore', 'gone.js\n');
    git('rm', '-q', '--cached', 'src/gone.js');
    commit();
    write('src/gone.js', 'local and precious');
    expect((await prove(never)).detail).toContain('src/gone.js is deleted');
    expect(read('src/gone.js')).toBe('local and precious');
    expect(read('src/a.js')).toBe('new');
  });

  it('works for a project in a folder of the repository', async () => {
    const head = repair();
    let seen: string | null = null;
    const proof = await proofWith(
      () => {
        seen = read('src/a.js');
        return RED;
      },
      never,
      join(repo, 'src'),
    ).prove(before);
    expect([proof.verdict, seen]).toEqual(['proven', 'old']);
    expectCommitBack(head);
  });

  it('says when the folder could not be put back, and the next launch repairs it', async () => {
    const head = repair();
    const lock = join(repo, '.git/index.lock');
    const proof = proofWith(() => {
      writeFileSync(lock, '');
      return RED;
    });
    expect((await proof.prove(before)).verdict).toBe('not-restored');
    expect(proof.holdsOldCode).toBe(true);
    await expect(restoreAfterProof(repo)).rejects.toThrow();
    rmSync(lock);
    expect(await restoreAfterProof(repo)).toContain('it is the commit again');
    expectCommitBack(head);
    expect(await restoreAfterProof(repo)).toBeNull();
  });

  it('does not guess when the branch moved after a killed run', async () => {
    repair();
    writeFileSync(join(repo, '.git/autopilot-old-code'), `${before}\n`);
    write('src/a.js', 'somebody works here');
    await expect(restoreAfterProof(repo)).rejects.toThrow('the branch has moved');
    expect(read('src/a.js')).toBe('somebody works here');
  });

  it('is not stopped by a repository that a test made inside this one', async () => {
    const head = repair();
    const nested = join(repo, 'made by a test');
    expect(
      await prove(() => {
        mkdirSync(nested);
        execFileSync('git', ['-C', nested, 'init', '-q']);
        writeFileSync(join(nested, 'a.txt'), 'kept');
        return RED;
      }),
    ).toMatchObject({ verdict: 'proven' });
    expect(git('rev-parse', 'HEAD')).toBe(head);
    expect(['src/a.js', 'src/[b].js', 'src/gone.js'].map(read)).toEqual(['new', 'added', null]);
    expect(readFileSync(join(nested, 'a.txt'), 'utf8')).toBe('kept');
    expect(await restoreAfterProof(repo)).toBeNull();
  });

  it('has nothing to repair in a folder without git', async () => {
    const bare = mkdtempSync(join(tmpdir(), 'ap-no-git-'));
    expect(await restoreAfterProof(bare)).toBeNull();
    rmSync(bare, { recursive: true, force: true });
  });
});

describe('OldCodeProof without a run', () => {
  it('holds nothing against a commit in a project that has no command for tests', async () => {
    write('src/a.js', 'new');
    commit();
    expect(await proofWith(never, never, repo, () => false).prove(before)).toEqual({
      verdict: 'unknown',
      detail: 'the project has no command for tests',
    });
  });

  it('holds nothing against tests that the command may not run', async () => {
    write('src/a.js', 'new');
    write('e2e/a.spec.js', 'the test');
    commit();
    expect(await prove(() => GREEN)).toEqual({
      verdict: 'unknown',
      detail: 'its tests are for a browser, and the test command may leave them out',
    });
  });

  it.each<[string, Record<string, string>, string]>([
    ['words', { 'README.md': 'words' }, 'not-needed'],
    ['a workflow', { '.github/workflows/a.yml': 'on: push' }, 'not-needed'],
    ['a remark in the code', { 'src/a.js': '// a remark\nold' }, 'not-needed'],
    ['code without a test', { 'src/a.js': 'new' }, 'no-test'],
    ['a test inside the code', { 'src/a.rs': 'fn a() {}\n#[test]\nfn b() {}' }, 'unknown'],
  ])('%s', async (_name, files, verdict) => {
    // The old line keeps its end, so that only the new line counts as added.
    for (const [path, text] of Object.entries(files)) write(path, text);
    commit();
    expect((await prove(never)).verdict).toBe(verdict);
  });

  it('holds nothing against a commit that only takes code away', async () => {
    rmSync(join(repo, 'src/gone.js'));
    write('test/a.test.js', 'the test');
    commit();
    expect(await prove(() => GREEN)).toEqual({
      verdict: 'unknown',
      detail: 'the commit adds no line of code',
    });
  });

  it('does not judge a commit that moves a submodule', async () => {
    write('src/a.js', 'new');
    write('test/a.test.js', 'the test');
    git('add', '-A');
    git('update-index', '--add', '--cacheinfo', `160000,${before},vendor/lib`);
    git('commit', '-q', '-m', 'x');
    expect(await prove(never)).toEqual({
      verdict: 'unknown',
      detail: 'the commit moves a submodule',
    });
  });
});

describe('parseRawDiff', () => {
  it('reads each path with what became of it', () => {
    const raw = (modes: string, letter: string, path: string) =>
      `:${modes} aaaa bbbb ${letter}\0${path}\0`;
    expect(
      parseRawDiff(
        raw('100644 100644', 'M', 'a b.js') +
          raw('000000 100644', 'A', 'c.js') +
          raw('100644 000000', 'D', 'd.js') +
          raw('160000 160000', 'M', 'lib'),
      ),
    ).toEqual([
      { path: 'a b.js', change: 'changed', isSubmodule: false },
      { path: 'c.js', change: 'added', isSubmodule: false },
      { path: 'd.js', change: 'deleted', isSubmodule: false },
      { path: 'lib', change: 'changed', isSubmodule: true },
    ]);
    expect(parseRawDiff('')).toEqual([]);
  });
});
