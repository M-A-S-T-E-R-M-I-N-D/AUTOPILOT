// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Runs the new tests on the old code (`red-proof.ts`). It works in the flight's
 * own folder, since that is where the project's dependencies are: the code goes
 * back, the tests run, and the folder becomes the commit again. HEAD never moves.
 *
 * NOTHING IS LOST ON THE WAY. A file git does not know is never written over, and
 * whatever changed during the run goes into a named stash. A marker in the git
 * folder says that old code is in place, so a run that was killed is put right at
 * the next launch (`restoreAfterProof`). Without it the old code would look like
 * somebody's unfinished work, and the next checkpoint would commit it.
 */

import { existsSync } from 'node:fs';
import { lstat, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { GatePort, GateResult } from '../ports.js';
import {
  codeAdded,
  isSource,
  planProof,
  type ChangedPath,
  type CodeAdded,
  type RedProof,
  type RedProofPort,
} from '../red-proof.js';
import { failedCheck } from '../repair-turn.js';
import { git } from './git.js';

const LEFT_BY_GATE = 'autopilot: left by the gate, before the run on the old code';
const LEFT_BY_PROOF = 'autopilot: left by the run on the old code';
const MARKER = 'autopilot-old-code';
/** Arguments of one git call; Windows takes about 32,000 characters. */
const PATHS_PER_CALL = 50;
const SUBMODULE = '160000';

const CHANGES: Readonly<Record<string, ChangedPath['change']>> = { A: 'added', D: 'deleted' };
const EXCUSE: Readonly<Record<Exclude<CodeAdded, 'plain'>, string>> = {
  none: 'the commit adds no line of code',
  'with-tests': 'its tests stand inside the code itself',
};

/** Such a run is red for any test that asks for one of them, so the line says it. */
const NEW_FILES_MISSING = 'where the files that the commit adds are missing';
const FOR_BROWSER = 'its tests are for a browser, and the test command may leave them out';

export interface RawChange extends ChangedPath {
  readonly isSubmodule: boolean;
}

/** `git diff --raw -z --no-renames`: modes, names and a letter, a NUL, a path, a NUL. */
export function parseRawDiff(stdout: string): readonly RawChange[] {
  const parts = stdout.split('\0');
  return parts.flatMap((about, i) => {
    const path = parts[i + 1];
    if (i % 2 === 1 || !path) return [];
    const change = CHANGES[about.slice(about.lastIndexOf(' ') + 1)] ?? 'changed';
    return [{ path, change, isSubmodule: about.includes(SUBMODULE) }];
  });
}

function inParts(paths: readonly string[]): readonly (readonly string[])[] {
  const count = Math.ceil(paths.length / PATHS_PER_CALL);
  return Array.from({ length: count }, (_, i) =>
    paths.slice(i * PATHS_PER_CALL, (i + 1) * PATHS_PER_CALL),
  );
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
const unknown = (detail: string): RedProof => ({ verdict: 'unknown', detail });

/** The whole checkout, also when the project is a folder inside it: git names
 *  changed files from the top. */
class Checkout {
  private constructor(
    private readonly top: string,
    private readonly marker: string,
  ) {}

  static async at(folder: string): Promise<Checkout> {
    const ask = async (what: string): Promise<string> => {
      const { stdout, stderr, exitCode } = await git(folder, ['rev-parse', what]);
      if (exitCode !== 0) throw new Error(`git rev-parse: ${stderr.trim() || 'failed'}`);
      return stdout.trim();
    };
    return new Checkout(
      await ask('--show-toplevel'),
      join(await ask('--absolute-git-dir'), MARKER),
    );
  }

  async git(...args: readonly string[]): Promise<string> {
    const { stdout, stderr, exitCode } = await git(this.top, args);
    if (exitCode !== 0) throw new Error(`git ${args.join(' ').slice(0, 80)}: ${stderr.trim()}`);
    return stdout;
  }

  async forEach(paths: readonly string[], args: readonly string[]): Promise<string> {
    let printed = '';
    // A path of the project is a path here, also when it looks like a pattern. Only
    // here: with this option `git stash` leaves new files where they are.
    for (const part of inParts(paths))
      printed += await this.git('--literal-pathspecs', ...args, ...part);
    return printed;
  }

  /** Git's two letters for each file that is not as in the commit. A repository that a
   *  test made inside this one is none of them: a stash leaves it, and it holds no old code. */
  async changes(): Promise<readonly string[]> {
    const entries = (await this.git('status', '--porcelain', '-z', '--no-renames')).split('\0');
    return entries
      .filter((entry) => entry !== '' && !this.isOtherRepository(entry))
      .map((entry) => entry.slice(0, 2));
  }

  private isOtherRepository(entry: string): boolean {
    const path = entry.slice(3);
    return entry.startsWith('??') && path.endsWith('/') && existsSync(join(this.top, path, '.git'));
  }

  async setAside(message: string): Promise<void> {
    if ((await this.changes()).length === 0) return;
    await this.git('stash', 'push', '--include-untracked', '-m', message);
    if ((await this.changes()).length > 0) throw new Error('changes remain after git stash');
  }

  /** Something on the disk stands where this deleted file would come back. */
  async isInTheWay(path: string): Promise<boolean> {
    if (await this.statOf(path)) return true;
    for (let up = dirname(path); up !== '.'; up = dirname(up)) {
      const stat = await this.statOf(up);
      if (stat) return !stat.isDirectory();
    }
    return false;
  }

  private statOf(path: string) {
    return lstat(join(this.top, path)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
      throw error;
    });
  }

  head = async (): Promise<string> => (await this.git('rev-parse', 'HEAD')).trim();
  mark = (head: string): Promise<void> => writeFile(this.marker, `${head}\n`);
  unmark = (): Promise<void> => rm(this.marker, { force: true });
  markedHead = async (): Promise<string | null> =>
    existsSync(this.marker) ? (await readFile(this.marker, 'utf8')).trim() : null;
  get markerPath(): string {
    return this.marker;
  }
}

export interface OldCodeProofDeps {
  readonly repo: string;
  /** The project's tests and nothing else. */
  readonly tests: GatePort;
  /** Without a command for tests no test can be asked for: none would ever run. */
  readonly hasTestCommand: () => boolean;
  /** The whole gate, asked before a commit is refused: tests that read a build
   *  need the steps before them. Never one that repairs: it would commit the old code. */
  readonly gate: GatePort;
}

export class OldCodeProof implements RedProofPort {
  private isStuck = false;

  constructor(private readonly deps: OldCodeProofDeps) {}

  /** The folder could not be put back. The flight ends here: a next firing would
   *  take the old code for unfinished work and commit it. */
  get holdsOldCode(): boolean {
    return this.isStuck;
  }

  async prove(headBefore: string): Promise<RedProof> {
    const checkout = await Checkout.at(this.deps.repo);
    const headAfter = await checkout.head();
    const range = [headBefore, headAfter];
    const changed = parseRawDiff(
      await checkout.git('diff', '--raw', '-z', '--no-renames', '--no-abbrev', ...range),
    );
    const { hasTest, isForBrowser, code } = planProof(changed);
    if (code.length === 0) return { verdict: 'not-needed' };
    if (!this.deps.hasTestCommand()) return unknown('the project has no command for tests');
    const source = code.map(({ path }) => path).filter(isSource);
    const show = ['diff', '--unified=0', '--no-renames', '--no-ext-diff', '--no-color'];
    const added = codeAdded(await checkout.forEach(source, [...show, ...range, '--']));
    if (!hasTest) {
      if (added === 'none') return { verdict: 'not-needed' };
      return added === 'plain' ? { verdict: 'no-test' } : unknown(EXCUSE[added]);
    }
    if (changed.some(({ isSubmodule }) => isSubmodule))
      return unknown('the commit moves a submodule');
    for (const { path, change } of code)
      if (change === 'deleted' && (await checkout.isInTheWay(path)))
        return unknown(`${path} is deleted in the commit and still on the disk`);
    await checkout.setAside(LEFT_BY_GATE);
    const proof = await this.onOldCode(checkout, code, headBefore, headAfter);
    if (proof.verdict === 'proven' && code.some(({ change }) => change === 'added'))
      return { ...proof, detail: `${proof.detail ?? 'the gate'}, ${NEW_FILES_MISSING}` };
    if (proof.verdict !== 'not-proven') return proof;
    if (added !== 'plain') return unknown(EXCUSE[added]);
    return isForBrowser ? unknown(FOR_BROWSER) : proof;
  }

  private async onOldCode(
    checkout: Checkout,
    code: readonly ChangedPath[],
    headBefore: string,
    headAfter: string,
  ): Promise<RedProof> {
    const pathsOf = (...kinds: readonly ChangedPath['change'][]): readonly string[] =>
      code.filter(({ change }) => kinds.includes(change)).map(({ path }) => path);
    let proof: RedProof;
    await checkout.mark(headAfter);
    try {
      await checkout.forEach(pathsOf('changed', 'deleted'), ['checkout', headBefore, '--']);
      await checkout.forEach(pathsOf('added'), ['rm', '-q', '--']);
      proof = await this.verdictHere();
    } catch (error) {
      proof = unknown(messageOf(error));
    }
    try {
      await this.putBack(checkout, pathsOf('changed', 'added'), pathsOf('deleted'), headAfter);
      return proof;
    } catch (error) {
      this.isStuck = true;
      return { verdict: 'not-restored', detail: messageOf(error) };
    }
  }

  private async verdictHere(): Promise<RedProof> {
    const noVerdict = ({ crashed, nothingChecked, details }: GateResult): RedProof | null =>
      crashed || nothingChecked ? unknown(details ?? 'the tests gave no verdict') : null;
    const tests = await this.deps.tests.run();
    const testsAlone = noVerdict(tests);
    if (testsAlone) return testsAlone;
    if (!tests.ok) return { verdict: 'proven', detail: failedCheck(tests.checks ?? []) };
    const whole = await this.deps.gate.run();
    const wholeGate = noVerdict(whole);
    if (wholeGate) return wholeGate;
    if (whole.ok) return { verdict: 'not-proven' };
    const failed = failedCheck(whole.checks ?? []);
    const isTest = (tests.checks ?? []).some(({ label }) => label === failed);
    return isTest
      ? { verdict: 'proven', detail: failed }
      : unknown(`on the old code ${failed} failed before the tests`);
  }

  private async putBack(
    checkout: Checkout,
    present: readonly string[],
    deleted: readonly string[],
    headAfter: string,
  ): Promise<void> {
    // The second letter is the folder against the index: something was written
    // during the run, perhaps by a person, and `checkout` would write over it.
    const isTouched = (await checkout.changes()).some((letters) => letters[1] !== ' ');
    if (!isTouched) {
      await checkout.forEach(present, ['checkout', headAfter, '--']);
      await checkout.forEach(deleted, ['rm', '-q', '-f', '--ignore-unmatch', '--']);
    }
    await checkout.setAside(LEFT_BY_PROOF);
    await checkout.unmark();
  }
}

/**
 * For a launch: puts right what a killed run on the old code left. Resolves to
 * what was done, or null when there was nothing. Rejects when the folder still
 * holds old code: a flight must not start there.
 */
export async function restoreAfterProof(folder: string): Promise<string | null> {
  // A folder without git never had such a run.
  const checkout = await Checkout.at(folder).catch(() => null);
  const marked = await checkout?.markedHead();
  if (!checkout || !marked) return null;
  const isClean = (await checkout.changes()).length === 0;
  if (!isClean && (await checkout.head()) !== marked)
    throw new Error(
      `a check that was cut short left old code in ${folder}, and the branch has moved since. Look at git status there, then delete ${checkout.markerPath}`,
    );
  await checkout.setAside(LEFT_BY_PROOF);
  await checkout.unmark();
  return isClean
    ? 'a check that was cut short had left nothing behind'
    : `a check that was cut short had left old code in the folder: it is the commit again, and what was there is in git stash ("${LEFT_BY_PROOF}")`;
}
