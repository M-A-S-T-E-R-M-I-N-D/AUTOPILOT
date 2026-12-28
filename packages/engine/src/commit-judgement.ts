// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What the engine finds out about a firing's fresh commit: the project's gate,
 * then the size of the diff, then whether it made the tests weaker, and, where a
 * flight asks for it, whether its tests fail without it. It only judges. What a
 * verdict leads to (land, repair, revert) is `firing.ts`'s part.
 */

import type { GatePort, GateResult, VcsPort } from './ports.js';
import type { GateCheckResult } from './telemetry.js';
import { evaluateDiffSize } from './diff-size-gate.js';
import { testChanges, weakerTestsLabel } from './test-changes.js';
import { missingProof, redProofLabel, type RedProof, type RedProofPort } from './red-proof.js';

export interface CommitJudgement {
  /**
   * - `passed`: green.
   * - `unchecked`: NO GATE IS NOT GREEN (2026-12-23). Nothing says the commit is
   *   bad, but nothing was checked either.
   * - `unverifiable`: no verdict. The gate crashed, or could not judge the commit alone.
   * - `red`: a check failed.
   * - `too-big`: green, but far beyond the size of an honest unit.
   */
  readonly verdict: 'passed' | 'unchecked' | 'unverifiable' | 'red' | 'too-big';
  readonly checks: readonly GateCheckResult[];
  /** Why the verdict is not a plain pass, when there is something to say. */
  readonly error: string | null;
  /** The folder is not the commit any more: nothing may run there, not even a revert. */
  readonly holdsOldCode?: true;
}

type JudgePorts = {
  readonly gate: GatePort;
  readonly vcs: VcsPort;
  /** Only in a flight that asks for a test that fails first. */
  readonly redProof?: RedProofPort;
};

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * LEFTOVERS ARE SET ASIDE, NOT A REASON TO SKIP THE GATE (2026-09-25). A firing
 * that committed and left other changes beside the commit used to stay
 * unverified — and an unverified head is never published, so the commit sat
 * parked on its lane (two doc-freshness firings in two rounds). The leftovers go
 * into a named stash, kept and recoverable, and the gate judges the commit on
 * its own. A commit that needed them goes red, which is the honest verdict on a
 * commit that cannot stand alone. Resolves true when the tree is clean.
 */
export async function setLeftoversAside(vcs: VcsPort, firing: number): Promise<boolean> {
  if (!(await vcs.isDirty())) return true;
  if (!vcs.stashLeftovers) return false;
  try {
    await vcs.stashLeftovers(`autopilot firing ${firing}: changes left beside its commit`);
  } catch {
    /* a failed stash leaves the tree dirty, which is read from the tree below */
  }
  return !(await vcs.isDirty());
}

/** A warning beside the gate's own checks when a green commit made the tests
 *  weaker. The commit stays: an honest change of a test can look the same. */
async function weakerTests(
  vcs: VcsPort,
  headBefore: string,
  headAfter: string,
): Promise<GateCheckResult[]> {
  if (!vcs.diffText) return [];
  const startedAt = Date.now();
  try {
    const label = weakerTestsLabel(testChanges(await vcs.diffText(headBefore, headAfter)));
    return label === null ? [] : [{ label, pass: true, durationMs: Date.now() - startedAt }];
  } catch (error) {
    return [{ label: `tests (not compared: ${messageOf(error)})`, pass: true, durationMs: 0 }];
  }
}

/**
 * Deterministic diff-size gate (docs/BACKLOG-999.md C4): a green
 * typecheck/test/build gate proves the CODE works, not that the diff is a
 * reviewable SIZE — "ONE small unit" is instruction-tier (SOUL), and an
 * instruction the agent can silently drift from is not a gate. `diffNumstat` is
 * an optional VcsPort capability (diff-size-gate.ts) — absent means "skip", not
 * "fail": an unsupported capability is not evidence the diff is too big. One
 * that rejects gets the same skip, with its reason kept: loop.ts has no
 * try/catch around runFiring, so it would otherwise end the whole flight, and on
 * a GREEN firing. The shipped GitVcs never rejects; a third-party port may.
 *
 * Two-tier: a warn LANDS — the label carries the loud note so gate-step surfaces
 * and telemetry see it — and only the runaway tier takes the revert path.
 * Destroying green, tested work is reserved for correctness failures
 * (docs/FAILURE-DOCTRINE.md row 2).
 */
async function sizeCheck(
  vcs: VcsPort,
  headBefore: string,
  headAfter: string,
): Promise<{ checks: GateCheckResult[]; ok: boolean; error: string | null }> {
  if (!vcs.diffNumstat) return { checks: [], ok: true, error: null };
  const startedAt = Date.now();
  try {
    const size = evaluateDiffSize(await vcs.diffNumstat(headBefore, headAfter));
    const label =
      size.tier === 'warn'
        ? `diff-size (WARN ${size.reviewLines} review lines — split advised)`
        : 'diff-size';
    return {
      checks: [{ label, pass: size.ok, durationMs: Date.now() - startedAt }],
      ok: size.ok,
      error: size.ok ? null : size.details,
    };
  } catch (error) {
    return {
      checks: [],
      ok: true,
      error: `diff-size check skipped — the VCS port's diffNumstat failed: ${messageOf(error)}`,
    };
  }
}

/** The gate PORT can throw (e.g. RemediatingGate's autoformat commit or its
 *  revert hit a git failure). loop.ts has no try/catch around runFiring, so one
 *  flaky remediation step would end the whole flight: it is a crash instead. */
async function runGate(gate: GatePort): Promise<{ result: GateResult; thrown: string | null }> {
  try {
    return { result: await gate.run(), thrown: null };
  } catch (error) {
    return { result: { ok: false, crashed: true }, thrown: messageOf(error) };
  }
}

/** A proof that breaks is no proof against the commit. */
async function proofOf(redProof: RedProofPort, headBefore: string): Promise<RedProof> {
  try {
    return await redProof.prove(headBefore);
  } catch (error) {
    return { verdict: 'unknown', detail: messageOf(error) };
  }
}

/** A green commit, judged once more by whether its tests can fail. */
async function withProof(
  green: CommitJudgement,
  redProof: RedProofPort,
  headBefore: string,
): Promise<CommitJudgement> {
  const startedAt = Date.now();
  const proof = await proofOf(redProof, headBefore);
  const missing = missingProof(proof);
  const label = redProofLabel(proof);
  if (label === null) return green;
  const check = { label, pass: missing === null, durationMs: Date.now() - startedAt };
  const checks = [...green.checks, check];
  if (proof.verdict === 'not-restored')
    return {
      verdict: 'unverifiable',
      holdsOldCode: true,
      checks: [...green.checks, { ...check, pass: false }],
      error: `the folder could not be put back after the run on the old code: ${proof.detail ?? ''}`,
    };
  return missing === null ? { ...green, checks } : { verdict: 'red', checks, error: missing };
}

/** Judge the commit(s) in `headBefore..headAfter` on their own. */
export async function judgeCommit(
  { gate, vcs, redProof }: JudgePorts,
  firing: number,
  headBefore: string,
  headAfter: string,
): Promise<CommitJudgement> {
  // GATE HOLE (board web-mtb8i2i8-8l9zut): the gate runs the project's commands
  // against the WORKING TREE, not the commit. With changes still on top of it a
  // green gate would certify a tree nobody committed.
  if (!(await setLeftoversAside(vcs, firing))) {
    return {
      verdict: 'unverifiable',
      checks: [],
      error:
        'refused: uncommitted changes remain after the commit — the gate cannot verify the commit in isolation',
    };
  }
  const { result, thrown } = await runGate(gate);
  const checks = result.checks ?? [];
  if (!result.ok) {
    // A CRASH (missing dep/OOM/tool error) never judged the work, so it is not
    // a failure of the work: the commit stays and the reason rides along
    // (verdict-quality, board web-mtq6zn6x-3khfkb).
    return result.crashed
      ? {
          verdict: 'unverifiable',
          checks,
          error: thrown ?? result.details ?? 'gate crashed before it could judge the work',
        }
      : { verdict: 'red', checks, error: result.details ?? null };
  }
  const size = await sizeCheck(vcs, headBefore, headAfter);
  const sized = [...checks, ...size.checks];
  if (!size.ok) return { verdict: 'too-big', checks: sized, error: size.error };
  const all = [...sized, ...(await weakerTests(vcs, headBefore, headAfter))];
  if (result.nothingChecked === true) {
    return {
      verdict: 'unchecked',
      checks: all,
      error: size.error ?? result.details ?? 'nothing checked',
    };
  }
  const green: CommitJudgement = { verdict: 'passed', checks: all, error: size.error };
  return redProof ? withProof(green, redProof, headBefore) : green;
}
