// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * A TEST THAT FAILS WITHOUT THE REPAIR. The prompt asks for it, and a green gate
 * cannot tell: a test that passes on the old code too says nothing about the
 * repair. So the new tests run once more on the old code, and there they have
 * to be red (`adapters/old-code-proof.ts` does the running).
 *
 * It costs a second run of the gate, so it is for a flight that asks for it,
 * such as a repair for somebody else's repository.
 */

import { addedLines, isTestFile } from './test-changes.js';

export interface RedProof {
  /**
   * - `proven`: the tests were red on the old code.
   * - `not-proven`: they were green there, so they do not show the repair.
   * - `no-test`: code was added, and no test with it.
   * - `not-needed`: no code was added.
   * - `unknown`: it could not be told. Nothing is held against the commit.
   * - `not-restored`: the folder still holds old code. Nothing may run there.
   */
  readonly verdict: 'proven' | 'not-proven' | 'no-test' | 'not-needed' | 'unknown' | 'not-restored';
  /** The check that was red, or why nothing is known. */
  readonly detail?: string;
}

export interface RedProofPort {
  /** For what stands between `headBefore` and HEAD. HEAD is read when it runs: a
   *  gate that repairs the format commits after the session did. */
  prove(headBefore: string): Promise<RedProof>;
}

export interface ChangedPath {
  readonly path: string;
  readonly change: 'added' | 'changed' | 'deleted';
}

/** Words and pictures: no test can fail for want of them. */
const PROSE =
  /\.(?:md|markdown|rst|txt|adoc|png|jpe?g|gif|webp|svg|ico)$|(?:^|\/)LICEN[CS]E[^/]*$/i;
/** What a test needs in order to run at all. Taking it back would make any test
 *  red, for the wrong reason, so it stays as the commit left it. */
const SETUP =
  /(?:^|\/)(?:package\.json|npm-shrinkwrap\.json|[^/]*[.-]lock(?:b|file|\.(?:json|ya?ml|hcl))?|[^/]*\.lockfile|Cargo\.toml|go\.(?:mod|sum)|pyproject\.toml|requirements[^/]*\.txt|setup\.(?:py|cfg)|tsconfig[^/]*\.json|[^/]*\.config\.[a-z]+|\.git(?:ignore|attributes|modules))$/i;
/** Tests with a runner of their own. A project's test command often leaves them out,
 *  and then it is green on the old code for a reason that says nothing. */
const BROWSER_TEST = /(?:^|\/)(?:e2e|cypress|playwright)\/|\.(?:e2e|cy)\.[a-z]+$/i;
/** What a test compares with or starts from belongs to the test. */
const TEST_DATA =
  /(?:^|\/)(?:__snapshots__|__fixtures__|__mocks__|fixtures?|testdata|test[-_]data|goldens?)\/|\.snap$|(?:^|\/)conftest\.py$/i;
/** Files a test can speak for. A workflow or a container file has none. */
const SOURCE =
  /\.(?:[cm]?[jt]sx?|rs|go|py|rb|java|kts?|swift|c|cc|cpp|cxx|h|hpp|cs|php|scala|exs?|erl|hs|ml|zig|lua|dart|vue|svelte)$/i;
/** Tests that stand inside the code: Rust, Zig, and Vitest's own way. */
const INLINE_TEST = /#\[(?:\w+::)*test\b|#\[cfg\(test\)\]|^\s*test\s+"|\bimport\.meta\.vitest\b/;

const belongsToTest = (path: string): boolean =>
  isTestFile(path) || BROWSER_TEST.test(path) || TEST_DATA.test(path);
export const isSource = (path: string): boolean => SOURCE.test(path);

/**
 * What a diff of code adds: nothing but blank lines and remarks, tests inside the
 * code, or plain code. Only for plain code can a missing proof be held against it.
 */
export type CodeAdded = 'none' | 'with-tests' | 'plain';

export function codeAdded(diff: string): CodeAdded {
  const lines = addedLines(diff);
  if (lines.length === 0) return 'none';
  return lines.some((line) => INLINE_TEST.test(line)) ? 'with-tests' : 'plain';
}

export interface ProofPlan {
  readonly hasTest: boolean;
  /** Every test of the commit is one for a browser. */
  readonly isForBrowser: boolean;
  /** What goes back to the old state for the run. */
  readonly code: readonly ChangedPath[];
}

export function planProof(changed: readonly ChangedPath[]): ProofPlan {
  const stays = (path: string): boolean =>
    belongsToTest(path) || PROSE.test(path) || SETUP.test(path);
  const tests = changed.filter(({ path, change }) => belongsToTest(path) && change !== 'deleted');
  return {
    hasTest: tests.length > 0,
    isForBrowser: tests.length > 0 && tests.every(({ path }) => BROWSER_TEST.test(path)),
    code: changed.filter(({ path }) => !stays(path)).map(({ path, change }) => ({ path, change })),
  };
}

/** The line in the list of checks, or null when there is nothing to say. */
export function redProofLabel({ verdict, detail }: RedProof): string | null {
  switch (verdict) {
    case 'proven':
      return `new tests fail on the old code (${detail ?? 'the gate'})`;
    case 'not-proven':
      return 'new tests fail on the old code (NO: they pass there too)';
    case 'no-test':
      return 'new tests fail on the old code (NO: the commit has no test)';
    case 'unknown':
      return `new tests fail on the old code (not known: ${detail ?? 'it could not run'})`;
    case 'not-restored':
      return 'new tests fail on the old code (STOPPED: the old code is still in the folder)';
    case 'not-needed':
      return null;
  }
}

/** What the session is told when the proof is missing, or null when it is not. */
export function missingProof({ verdict }: RedProof): string | null {
  if (verdict === 'no-test')
    return 'The commit changes code and brings no test. Add a test that fails without the change and passes with it.';
  if (verdict === 'not-proven')
    return 'The tests of the commit were run on the old code and passed there too, so they do not show the repair. Change them so that they fail without it. If no test can show it, commit nothing and say why.';
  return null;
}
