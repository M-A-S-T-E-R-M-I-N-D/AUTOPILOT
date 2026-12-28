// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { judgeCommit } from '../src/commit-judgement.js';
import type { GateResult, VcsPort } from '../src/ports.js';
import { planProof, type RedProof } from '../src/red-proof.js';
import { isTestFile } from '../src/test-changes.js';

const GREEN: GateResult = { ok: true, checks: [{ label: 'test', pass: true, durationMs: 1 }] };
const vcs = { isDirty: async () => false } as unknown as VcsPort;
const judge = (prove: () => Promise<RedProof>, result = GREEN) =>
  judgeCommit({ vcs, gate: { run: async () => result }, redProof: { prove } }, 1, 'a', 'b');

describe('a commit in a flight that asks for a test that fails first', () => {
  it('passes with the proof, which stands beside the other checks', async () => {
    const judged = await judge(async () => ({ verdict: 'proven', detail: 'cargo test' }));
    expect(judged).toMatchObject({ verdict: 'passed', error: null });
    expect(judged.checks.map(({ label, pass }) => [label, pass])).toEqual([
      ['test', true],
      ['new tests fail on the old code (cargo test)', true],
    ]);
  });

  it.each([
    ['no-test', 'brings no test'],
    ['not-proven', 'passed there too'],
  ] as const)('is red without it: %s', async (verdict, words) => {
    const judged = await judge(async () => ({ verdict }));
    expect(judged.verdict).toBe('red');
    expect(judged.error).toContain(words);
    expect(judged.checks.at(-1)).toMatchObject({ pass: false });
  });

  it('is not held back by a proof that could not run', async () => {
    const judged = await judge(async () => Promise.reject(new Error('disk full')));
    expect(judged.verdict).toBe('passed');
    expect(judged.checks.at(-1)).toMatchObject({
      label: 'new tests fail on the old code (not known: disk full)',
      pass: true,
    });
  });

  it('is not certified when the folder could not be put back', async () => {
    const judged = await judge(async () => ({ verdict: 'not-restored', detail: 'locked' }));
    expect(judged.verdict).toBe('unverifiable');
    expect(judged.error).toContain('locked');
    expect(judged.checks.at(-1)).toMatchObject({ pass: false });
  });

  it('says nothing when no code changed', async () => {
    const judged = await judge(async () => ({ verdict: 'not-needed' }));
    expect(judged).toMatchObject({ verdict: 'passed', checks: GREEN.checks });
  });

  it.each<[string, GateResult]>([
    ['red', { ok: false }],
    ['unchecked', { ok: true, nothingChecked: true }],
  ])('is not asked for it when the gate says %s', async (verdict, result) => {
    const prove = vi.fn();
    expect((await judge(prove, result)).verdict).toBe(verdict);
    expect(prove).not.toHaveBeenCalled();
  });
});

describe('planProof', () => {
  it('takes back the code, and neither tests, words nor what a test needs to run', () => {
    const at = (path: string, change: 'added' | 'changed' | 'deleted' = 'changed') => ({
      path,
      change,
    });
    const plan = planProof(
      ['src/a.ts', 'src/a.test.ts', 'docs/a.md', 'package.json', 'pnpm-lock.yaml', 'LICENSE'].map(
        (path) => at(path),
      ),
    );
    expect(plan).toEqual({ hasTest: true, isForBrowser: false, code: [at('src/a.ts')] });
    expect(planProof([at('src/a.ts'), at('a.test.ts', 'deleted')]).hasTest).toBe(false);
  });

  it.each([
    ...['yarn.lock', 'Cargo.lock', 'bun.lock', 'bun.lockb', 'app/gradle.lockfile'],
    ...['package-lock.json', 'packages.lock.json', '.terraform.lock.hcl', 'npm-shrinkwrap.json'],
  ])('leaves a lock file in place: %s', (path) => {
    expect(planProof([{ path, change: 'changed' }]).code).toEqual([]);
  });

  it.each(['src/clock.ts', 'src/blocks.ts', 'src/lock.ts', 'src/BlockList.tsx', 'a/file-lock.go'])(
    'takes back code that only has the word in its name: %s',
    (path) => {
      expect(planProof([{ path, change: 'changed' }]).code).toEqual([{ path, change: 'changed' }]);
    },
  );

  it('knows when every test of a commit is for a browser', () => {
    const isForBrowser = (...paths: string[]) =>
      planProof(paths.map((path) => ({ path, change: 'added' as const }))).isForBrowser;
    expect(isForBrowser('e2e/a.spec.ts', 'cypress/b.cy.ts', 'web/a.e2e.ts', 'src/a.ts')).toBe(true);
    expect(isForBrowser('e2e/a.spec.ts', 'src/a.test.ts')).toBe(false);
    expect(isForBrowser('src/a.ts')).toBe(false);
  });

  it.each(['src/__snapshots__/a.snap', 'pkg/testdata/in.json', 'conftest.py', 'src/tests.rs'])(
    'leaves in place what belongs to a test: %s',
    (path) => {
      const plan = planProof([{ path, change: 'changed' }]);
      expect(plan).toEqual({ hasTest: true, isForBrowser: false, code: [] });
    },
  );

  it.each(['crates/a/src/clip_tests.rs', 'pkg/a_test.go', 'tests/b.rs', 'src/a.spec.ts'])(
    'knows a test by its name: %s',
    (path) => expect(isTestFile(path)).toBe(true),
  );
});
