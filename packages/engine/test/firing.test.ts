// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import {
  runFiring,
  wipCheckpointMessage,
  finishLineCaps,
  sessionBudgetWithin,
  finishLinePrompt,
  type FiringDeps,
  type FiringInput,
} from '../src/firing.js';
import { DEFAULT_ENGINE_CONFIG } from '../src/config.js';
import { INITIAL_RESILIENCE_STATE } from '../src/resilience.js';
import type {
  ModelPort,
  ModelResponse,
  ModelEnvelope,
  InvokeCaps,
  VcsPort,
  CommitRef,
  DiffFileStat,
  GatePort,
  GateResult,
  StorePort,
  ClockPort,
} from '../src/ports.js';
import type { FiringRecord } from '../src/telemetry.js';
import type { CommitReviewPort, CommitReviewRequest } from '../src/ports.js';

function envelope(over: Partial<ModelEnvelope> = {}): ModelEnvelope {
  return {
    result: null,
    isError: false,
    apiErrorStatus: null,
    costUsd: 6,
    numTurns: 10,
    durationMs: 1000,
    stopReason: 'end_turn',
    modelUsed: null,
    tokensIn: 100,
    tokensOut: 50,
    cacheRead: 1000,
    cacheCreate: 10,
    ...over,
  };
}

function response(over: Partial<ModelResponse> = {}): ModelResponse {
  return { stdout: '', exitCode: 0, envelope: envelope(), ...over };
}

/** A successful envelope whose result carries a shipped METRICS self-report. */
function shippedResponse(item = 'AP-1', sha = 'abc'): ModelResponse {
  return response({
    envelope: envelope({
      result: `work done\nMETRICS:{"item":"${item}","outcome":"shipped","sha":"${sha}"}`,
    }),
  });
}

/** A quota-blocked attempt (the CLI billing/limit signal). */
function quotaResponse(): ModelResponse {
  return response({
    exitCode: 1,
    envelope: envelope({ isError: true, apiErrorStatus: 'usage limit reached' }),
  });
}

class FakeModel implements ModelPort {
  readonly calls: string[] = [];
  readonly resumeIds: (string | undefined)[] = [];
  readonly prompts: string[] = [];
  readonly caps: (InvokeCaps | undefined)[] = [];
  constructor(private readonly queue: ModelResponse[]) {}
  invoke(
    model: string,
    prompt: string,
    resumeSessionId?: string,
    caps?: InvokeCaps,
  ): Promise<ModelResponse> {
    this.calls.push(model);
    this.resumeIds.push(resumeSessionId);
    this.prompts.push(prompt);
    this.caps.push(caps);
    const next = this.queue.shift();
    if (!next) throw new Error('FakeModel: no queued response');
    return Promise.resolve(next);
  }
}

class FakeVcs implements VcsPort {
  revertCalls = 0;
  revertSinceRefs: (string | undefined)[] = [];
  commitInFiringRangeCalls = 0;
  private headIdx = 0;
  constructor(
    private readonly opts: {
      readonly heads: readonly string[];
      readonly last?: CommitRef | null;
      readonly existing?: ReadonlySet<string>;
      /** What `changedFiles` reports for any range — the shipped net diff. */
      readonly changed?: readonly string[];
      /** What `diffNumstat` reports for any range — the diff-size gate's
       *  input. Defaults to `[]`; to model a VcsPort that has no such
       *  capability at all, use `omitDiffNumstat` below. */
      readonly diffStats?: readonly DiffFileStat[];
      /** Drops `diffNumstat` from the port entirely — a VcsPort predating
       *  the diff-size gate. The engine must SKIP the check, not fail it. */
      readonly omitDiffNumstat?: boolean;
      /** Makes `diffNumstat` reject with this message — a third-party port
       *  whose implementation can fail (the shipped GitVcs never does). */
      readonly diffNumstatError?: string;
      /** What `diffText` gives for any range; an Error makes it reject. */
      readonly diff?: string | Error;
      /** Makes `revertLast` reject with this message — a merge commit in the
       *  range (git wants -m), or a tree the gate's own build re-dirtied. */
      readonly revertError?: string;
    },
  ) {
    // A real own property, so delete genuinely removes the capability.
    if (opts.omitDiffNumstat === true) delete this.diffNumstat;
  }
  head(): Promise<string> {
    const idx = Math.min(this.headIdx, this.opts.heads.length - 1);
    this.headIdx++;
    return Promise.resolve(this.opts.heads[idx] ?? '');
  }
  lastCommit(): Promise<CommitRef | null> {
    return Promise.resolve(this.opts.last ?? null);
  }
  commitInFiringRange(sha: string, _headBefore: string, _headAfter: string): Promise<boolean> {
    this.commitInFiringRangeCalls++;
    return Promise.resolve(this.opts.existing?.has(sha) ?? false);
  }
  changedFilesCalls: [string, string][] = [];
  changedFiles(fromRef: string, toRef: string): Promise<readonly string[]> {
    this.changedFilesCalls.push([fromRef, toRef]);
    return Promise.resolve(this.opts.changed ?? []);
  }
  diffNumstatCalls: [string, string][] = [];
  /** An own field, not a prototype method, so `omitDiffNumstat` can really
   *  remove it: the engine skips on `deps.vcs.diffNumstat` being undefined,
   *  which a prototype method can never be. */
  diffNumstat?: (fromRef: string, toRef: string) => Promise<readonly DiffFileStat[]> = (
    fromRef,
    toRef,
  ) => {
    this.diffNumstatCalls.push([fromRef, toRef]);
    if (this.opts.diffNumstatError !== undefined) {
      return Promise.reject(new Error(this.opts.diffNumstatError));
    }
    return Promise.resolve(this.opts.diffStats ?? []);
  };
  diffText(): Promise<string> {
    const { diff = '' } = this.opts;
    return diff instanceof Error ? Promise.reject(diff) : Promise.resolve(diff);
  }
  revertReasons: (string | undefined)[] = [];
  revertLast(sinceRef?: string, reason?: string): Promise<void> {
    this.revertCalls++;
    this.revertSinceRefs.push(sinceRef);
    this.revertReasons.push(reason);
    if (this.opts.revertError !== undefined) {
      return Promise.reject(new Error(this.opts.revertError));
    }
    return Promise.resolve();
  }

  dirty = false;
  /** When set, overrides `dirty` per call (like `heads`) — for scenarios where
   *  isDirty() is checked more than once and the answer legitimately changes
   *  (e.g. a finish-line extension's own commit cleans a tree that was dirty
   *  before it ran). */
  dirtySequence: readonly boolean[] | null = null;
  private dirtyIdx = 0;
  checkpointMessages: string[] = [];
  commitAllError: Error | null = null;
  isDirty(): Promise<boolean> {
    if (this.dirtySequence) {
      const idx = Math.min(this.dirtyIdx, this.dirtySequence.length - 1);
      this.dirtyIdx++;
      return Promise.resolve(this.dirtySequence[idx] ?? false);
    }
    return Promise.resolve(this.dirty);
  }
  commitAll(message: string): Promise<void> {
    if (this.commitAllError) return Promise.reject(this.commitAllError);
    this.checkpointMessages.push(message);
    this.dirty = false;
    return Promise.resolve();
  }
  dirtyPaths(): Promise<readonly string[]> {
    return Promise.resolve([]);
  }
  stashMessages: string[] = [];
  /** Own field so a test can remove it (a VcsPort without the capability). */
  stashLeftovers?: (message: string) => Promise<boolean> = (message) => {
    this.stashMessages.push(message);
    this.dirty = false;
    this.dirtySequence = null;
    return Promise.resolve(true);
  };
  commitPaths(): Promise<boolean> {
    return Promise.reject(new Error('FakeVcs.commitPaths is not exercised by firing.test.ts'));
  }
}

class FakeGate implements GatePort {
  runs = 0;
  constructor(
    private readonly ok: boolean,
    private readonly crashed = false,
    private readonly details?: string,
  ) {}
  run(): Promise<GateResult> {
    this.runs++;
    return Promise.resolve({
      ok: this.ok,
      ...(this.crashed ? { crashed: true } : {}),
      ...(this.details !== undefined ? { details: this.details } : {}),
    });
  }
}

/** A gate port that REJECTS instead of resolving — e.g. RemediatingGate's
 * internal commitAll/revertLast git call throwing. */
class ThrowingGate implements GatePort {
  runs = 0;
  constructor(private readonly message: string) {}
  run(): Promise<GateResult> {
    this.runs++;
    return Promise.reject(new Error(this.message));
  }
}

class FakeStore implements StorePort {
  readonly records: FiringRecord[] = [];
  recordFiring(record: FiringRecord): void {
    this.records.push(record);
  }
}

const CLOCK: ClockPort = { nowEpochSec: () => 1000, nowIso: () => '2026-07-07T00:00:00Z' };

function deps(model: FakeModel, vcs: FakeVcs, gate: GatePort, store: FakeStore): FiringDeps {
  return { model, vcs, gate, store, clock: CLOCK };
}

const baseInput: Omit<FiringInput, 'state'> = {
  firing: 1,
  promptText: 'do the highest-value verifiable work',
  promptVersion: 'abcd1234',
  retro: false,
  machineWide30dListPriceUsd: null,
};

describe('runFiring', () => {
  it('ships a gated commit: gate passes, sha verified, telemetry persisted', async () => {
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-1', shortSha: 'abc' },
      existing: new Set(['abc']),
      changed: ['src/a.ts', 'docs/b.md'],
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(model.calls).toEqual(['fable']);
    expect(gate.runs).toBe(1);
    expect(vcs.revertCalls).toBe(0);
    expect(out.gateResult).toBe('passed');
    expect(out.bad).toBe(false);
    expect(out.record).toMatchObject({
      item: 'AP-1',
      outcome: 'shipped',
      shipped: true,
      shaVerified: true,
      headAdvanced: true,
      quotaFallback: false,
    });
    // The deterministic diff-size gate (docs/BACKLOG-999.md C4) rides along
    // as its own check once the real gate is green — an empty diff (the
    // FakeVcs default) is trivially within threshold.
    expect(out.record.gateChecks).toHaveLength(1);
    expect(out.record.gateChecks[0]).toMatchObject({ label: 'diff-size', pass: true });
    expect(out.record.proposals).toBeUndefined();
    expect(out.record.checkpointError).toBeUndefined();
    expect(out.record.gateError).toBeUndefined();
    // D4 file lens (epic 0015): a gate-passed firing carries the net
    // headBefore→headAfter diff as filesTouched → autopilot.files.
    expect(vcs.changedFilesCalls).toEqual([['h0', 'h1']]);
    expect(out.record.filesTouched).toEqual(['src/a.ts', 'docs/b.md']);
    expect(store.records).toHaveLength(1);
    // A config that names no engine records none, never a guessed one.
    expect(out.record).not.toHaveProperty('engine');
  });

  // Epic 0036: the fleet report compares engines on the record each firing
  // leaves, so a lane flown on Codex says so there, not only in its flight log.
  it('records the engine its config names', async () => {
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-1', shortSha: 'abc' },
      existing: new Set(['abc']),
    });
    const store = new FakeStore();

    const out = await runFiring(
      deps(model, vcs, new FakeGate(true), store),
      { ...DEFAULT_ENGINE_CONFIG, engine: 'codex' },
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );

    expect(out.record.engine).toBe('codex');
    expect(store.records[0]).toMatchObject({ engine: 'codex' });
    // Codex's CLI takes no `--effort`, so its record claims none.
    expect(out.record).not.toHaveProperty('effort');
    expect(out.record).not.toHaveProperty('effortSent');
  });

  // EFFORT PER TIER (web-muutby8r-h4p0dw): a routing arm may fly one firing
  // below the flight's effort, and the record is where the report reads it.
  it.each([
    ['names no engine', {}],
    ['names claude', { engine: 'claude' }],
  ])('records the effort its Claude CLI ran at when the config %s', async (_, extra) => {
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-1', shortSha: 'abc' },
      existing: new Set(['abc']),
    });
    const store = new FakeStore();

    const out = await runFiring(
      deps(model, vcs, new FakeGate(true), store),
      { ...DEFAULT_ENGINE_CONFIG, ...extra, effort: 'medium' },
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );

    expect(out.record.effort).toBe('medium');
    expect(store.records[0]).toMatchObject({ effort: 'medium', effortSent: true });
  });

  describe('a commit that makes the tests weaker', () => {
    const skipped = [
      '--- a/login.test.ts',
      '+++ b/login.test.ts',
      '@@ -1 +1 @@',
      "-it('works', () => {",
      "+it.skip('works', () => {",
    ].join('\n');

    async function gateChecksFor(diff: string | Error, green = true) {
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-1', shortSha: 'abc' },
        existing: new Set(['abc']),
        diff,
      });
      const out = await runFiring(
        deps(
          new FakeModel([shippedResponse('AP-1', 'abc')]),
          vcs,
          new FakeGate(green),
          new FakeStore(),
        ),
        DEFAULT_ENGINE_CONFIG,
        { ...baseInput, state: INITIAL_RESILIENCE_STATE },
      );
      return { result: out.gateResult, labels: out.record.gateChecks.map(({ label }) => label) };
    }

    it('lands, and the firing says so beside its checks', async () => {
      const { result, labels } = await gateChecksFor(skipped);
      expect(result).toBe('passed');
      expect(labels).toContain('tests (WARN 1 switched off: login.test.ts)');
    });

    it('is not mentioned when nothing was lost, or when the gate was red anyway', async () => {
      const said = [await gateChecksFor(''), await gateChecksFor(skipped, false)];
      expect(said.flatMap(({ labels }) => labels).filter((l) => l.startsWith('tests ('))).toEqual(
        [],
      );
    });

    it('does not stop the flight when the diff cannot be read', async () => {
      const { result, labels } = await gateChecksFor(new Error('git is gone'));
      expect(result).toBe('passed');
      expect(labels).toContain('tests (not compared: git is gone)');
    });
  });

  it('DIFF-SIZE GATE (BACKLOG-999 C4): a warn-tier oversize LANDS with a loud check label', async () => {
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-1', shortSha: 'abc' },
      existing: new Set(['abc']),
      diffStats: [{ path: 'src/huge.ts', insertions: 300, deletions: 200 }], // 500: warn tier
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(vcs.revertCalls).toBe(0);
    expect(out.record.shipped).toBe(true);
    expect(out.record.gateChecks[0]).toMatchObject({ pass: true });
    expect(String(out.record.gateChecks[0]!.label)).toContain('WARN 500 review lines');
  });

  it('DIFF-SIZE GATE: a runaway diff past the block ceiling reverts even though the real gate passed', async () => {
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-1', shortSha: 'abc' },
      existing: new Set(['abc']),
      diffStats: [{ path: 'src/huge.ts', insertions: 900, deletions: 400 }], // 1300 > 1200
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(vcs.diffNumstatCalls).toEqual([['h0', 'h1']]);
    expect(vcs.revertCalls).toBe(1);
    expect(vcs.revertSinceRefs).toEqual(['h0']);
    expect(out.gateResult).toBe('reverted');
    expect(out.record.shipped).toBe(false);
    expect(out.record.gateError).toContain('runaway ceiling');
    expect(out.record.gateChecks).toHaveLength(1);
    expect(out.record.gateChecks[0]).toMatchObject({ label: 'diff-size', pass: false });
    // Reverted work is undone — never a fabricated filesTouched list.
    expect(out.record.filesTouched).toBeUndefined();
  });

  it('DIFF-SIZE GATE: a VcsPort without diffNumstat skips the check instead of failing it', async () => {
    // diffNumstat is an OPTIONAL VcsPort capability. A port that predates the
    // diff-size gate must not have its firings judged on evidence it cannot
    // produce — absent means skip, never fail.
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-1', shortSha: 'abc' },
      existing: new Set(['abc']),
      omitDiffNumstat: true,
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(vcs.diffNumstat).toBeUndefined();
    expect(vcs.diffNumstatCalls).toEqual([]);
    expect(out.gateResult).toBe('passed');
    expect(vcs.revertCalls).toBe(0);
    expect(out.record.gateChecks.map((c) => c.label)).not.toContain('diff-size');
  });

  it('DIFF-SIZE GATE: a diffNumstat that rejects skips the check instead of killing the flight', async () => {
    // loop.ts has no try/catch around runFiring. An adapter whose diffNumstat
    // rejects would otherwise take the whole flight down on a GREEN firing —
    // the case that should be safest of all. The reason still rides along in
    // the record rather than vanishing.
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-1', shortSha: 'abc' },
      existing: new Set(['abc']),
      diffNumstatError: 'numstat exploded',
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.gateResult).toBe('passed');
    expect(vcs.revertCalls).toBe(0);
    expect(out.record.gateChecks.map((c) => c.label)).not.toContain('diff-size');
    expect(out.record.gateError).toContain('numstat exploded');
  });

  it('DIFF-SIZE GATE: a mechanical-only diff (e.g. a lockfile regen) stays under threshold regardless of raw line count', async () => {
    const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'chore: AP-1 bump deps', shortSha: 'abc' },
      existing: new Set(['abc']),
      diffStats: [
        { path: 'pnpm-lock.yaml', insertions: 900, deletions: 800 }, // mechanical, exempt
        { path: 'package.json', insertions: 2, deletions: 1 }, // real review burden, tiny
      ],
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(vcs.revertCalls).toBe(0);
    expect(out.gateResult).toBe('passed');
    expect(out.record.gateChecks[0]).toMatchObject({ label: 'diff-size', pass: true });
  });

  describe('COMMIT-TIME REVIEW (BACKLOG-999 C5)', () => {
    const FINDINGS = [{ severity: 'high' as const, file: 'src/a.ts', problem: 'inverted guard' }];
    const INPUT: FiringInput = { ...baseInput, state: INITIAL_RESILIENCE_STATE };
    function recordingReviewer(): CommitReviewPort & { requests: CommitReviewRequest[] } {
      const requests: CommitReviewRequest[] = [];
      return {
        requests,
        review: (request) => {
          requests.push(request);
          return Promise.resolve({
            status: 'reviewed',
            model: 'haiku',
            costUsd: 0,
            findings: FINDINGS,
          });
        },
      };
    }
    function shippedVcs(): FakeVcs {
      return new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-1', shortSha: 'abc' },
        existing: new Set(['abc']),
      });
    }
    /** A shipping firing's ports; `reviewer` omitted means none is wired. */
    function shippingDeps(vcs: FakeVcs, gateOk: boolean, reviewer?: CommitReviewPort): FiringDeps {
      const model = new FakeModel([shippedResponse()]);
      const base = deps(model, vcs, new FakeGate(gateOk), new FakeStore());
      return reviewer ? { ...base, reviewer } : base;
    }

    it('reviews a gate-passed commit and records the findings without touching the verdict', async () => {
      const reviewer = recordingReviewer();
      const vcs = shippedVcs();
      const out = await runFiring(shippingDeps(vcs, true, reviewer), DEFAULT_ENGINE_CONFIG, INPUT);

      expect(reviewer.requests).toEqual([
        { headBefore: 'h0', headAfter: 'h1', subject: 'feat: AP-1' },
      ]);
      // Non-blocking: a high-severity finding still lands the commit.
      expect(out.gateResult).toBe('passed');
      expect(vcs.revertCalls).toBe(0);
      expect(out.record.shipped).toBe(true);
      expect(out.record.review).toEqual({
        status: 'reviewed',
        model: 'haiku',
        costUsd: 0,
        findings: FINDINGS,
      });
    });

    it('never reviews reverted work, and a firing with no reviewer carries no review field', async () => {
      const reviewer = recordingReviewer();
      const reverted = await runFiring(
        shippingDeps(shippedVcs(), false, reviewer),
        DEFAULT_ENGINE_CONFIG,
        INPUT,
      );
      expect(reverted.gateResult).toBe('reverted');
      expect(reviewer.requests).toEqual([]);
      expect(reverted.record.review).toBeUndefined();

      const unreviewed = await runFiring(
        shippingDeps(shippedVcs(), true),
        DEFAULT_ENGINE_CONFIG,
        INPUT,
      );
      expect(unreviewed.gateResult).toBe('passed');
      expect(unreviewed.record.review).toBeUndefined();
    });

    it('a reviewer that throws is recorded as a skip — the firing still passes', async () => {
      const reviewer: CommitReviewPort = { review: () => Promise.reject(new Error('cli gone')) };
      const out = await runFiring(
        shippingDeps(shippedVcs(), true, reviewer),
        DEFAULT_ENGINE_CONFIG,
        INPUT,
      );
      expect(out.gateResult).toBe('passed');
      expect(out.record.review).toEqual({
        status: 'skipped',
        reason: 'the reviewer failed: cli gone',
      });
    });

    it('a commit the VCS port cannot read is reviewed with no subject, not a crash', async () => {
      // HEAD advanced, but `git log -1` failed (GitVcs.lastCommit returns
      // null on any non-zero exit), so the firing holds no commit to name.
      const reviewer = recordingReviewer();
      const vcs = new FakeVcs({ heads: ['h0', 'h1'], last: null, existing: new Set(['abc']) });
      const out = await runFiring(shippingDeps(vcs, true, reviewer), DEFAULT_ENGINE_CONFIG, INPUT);

      expect(out.gateResult).toBe('passed');
      expect(reviewer.requests).toEqual([{ headBefore: 'h0', headAfter: 'h1', subject: null }]);
    });
  });

  it('additively reverts a commit that fails the gate', async () => {
    const model = new FakeModel([shippedResponse('AP-2', 'def')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-2', shortSha: 'def' },
      existing: new Set(['def']),
    });
    const gate = new FakeGate(false, false, 'pnpm run test failed (exit 1)\nFAIL src/a.test.ts');
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(vcs.revertCalls).toBe(1);
    // GATE HOLE 3 (board web-mtb8hghd-72z52z): the revert must target the
    // FULL range back to headBefore, not just the tip, in case the firing
    // made more than one commit.
    expect(vcs.revertSinceRefs).toEqual(['h0']);
    expect(out.gateResult).toBe('reverted');
    expect(out.record.outcome).toBe('reverted');
    expect(out.record.shipped).toBe(false);
    expect(out.record.headBefore).toBe('h0');
    expect(out.record.headAfter).toBe('h1');
    // Reverted work is undone — no filesTouched, never a fabricated list
    // (and the diff is never even computed for a non-passed gate).
    expect(vcs.changedFilesCalls).toEqual([]);
    expect(out.record.filesTouched).toBeUndefined();
    // verdict-quality, round 2 (this was the one 'reverted' path that recorded
    // no reason at all — epic-0036's two relandings were reverted nine minutes
    // after landing with the firing record saying only "reverted"): a plain
    // gate failure's own details now ride into BOTH the telemetry record...
    expect(out.record.gateError).toBe('pnpm run test failed (exit 1)\nFAIL src/a.test.ts');
    // ...and the revert commit itself, so a reader never has to rediscover why.
    expect(vcs.revertReasons).toEqual(['pnpm run test failed (exit 1)\nFAIL src/a.test.ts']);
  });

  it('does NOT revert a crashed gate (missing dep/OOM/tool error is not a real failure)', async () => {
    const model = new FakeModel([shippedResponse('AP-3', 'ghi')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-3', shortSha: 'ghi' },
      existing: new Set(['ghi']),
    });
    const gate = new FakeGate(false, true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(vcs.revertCalls).toBe(0);
    expect(out.gateResult).toBe('unverifiable');
    expect(out.record.shipped).toBe(false);
    // verdict-quality (board web-mtq6zn6x-3khfkb): a crashed gate used to leave
    // gateError unset — the ONLY one of the three 'unverifiable' code paths that
    // recorded no reason at all, making this cause unclassifiable in telemetry.
    expect(out.record.gateError).toBeDefined();
  });

  it("survives a gate PORT that throws instead of resolving (e.g. RemediatingGate's git commit/revert failing) — never propagates the rejection", async () => {
    const model = new FakeModel([shippedResponse('AP-4', 'jkl')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-4', shortSha: 'jkl' },
      existing: new Set(['jkl']),
    });
    const gate = new ThrowingGate('git commit (checkpoint) failed (exit 1): hook rejected');
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(gate.runs).toBe(1);
    expect(vcs.revertCalls).toBe(0); // a thrown gate is not proof the work is bad — never reverted
    expect(out.gateResult).toBe('unverifiable');
    expect(out.record.shipped).toBe(false);
    expect(out.record.gateError).toContain('hook rejected');
    expect(store.records).toHaveLength(1); // the loop's outer while(...) never sees a rejection
  });

  // Doctrine row 87 generalized: the picked_rank fix closed one value, but any
  // throw from the store (a datatype the STRICT table refuses, a constraint)
  // still unwound the lane after the model had been paid for.
  it('a store that throws while saving the record never kills the firing — the reason rides out on the outcome', async () => {
    const model = new FakeModel([shippedResponse('AP-4', 'jkl')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-4', shortSha: 'jkl' },
      existing: new Set(['jkl']),
    });
    const store: StorePort = {
      recordFiring: () => {
        throw new Error('cannot store REAL value in INTEGER column metrics.duration_ms');
      },
    };

    const out = await runFiring(
      { model, vcs, gate: new FakeGate(true), store, clock: CLOCK },
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );

    expect(out.gateResult).toBe('passed');
    expect(out.record.shipped).toBe(true);
    expect(vcs.revertCalls).toBe(0); // a lost record is not proof the work is bad
    expect(out.recordError).toBe('cannot store REAL value in INTEGER column metrics.duration_ms');
  });

  it('an async store that rejects is caught the same way; a saved record carries no recordError', async () => {
    const rejecting: StorePort = {
      recordFiring: () => Promise.reject(new Error('SQLITE_FULL: database or disk is full')),
    };
    const failed = await runFiring(
      {
        model: new FakeModel([response()]),
        vcs: new FakeVcs({ heads: ['h0'] }),
        gate: new FakeGate(true),
        store: rejecting,
        clock: CLOCK,
      },
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );
    expect(failed.recordError).toBe('SQLITE_FULL: database or disk is full');

    const saved = await runFiring(
      deps(
        new FakeModel([response()]),
        new FakeVcs({ heads: ['h0'] }),
        new FakeGate(true),
        new FakeStore(),
      ),
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );
    expect(saved).not.toHaveProperty('recordError');
  });

  it('sets leftovers aside in a named stash and gates the commit on its own (2026-09-25)', async () => {
    const model = new FakeModel([shippedResponse('AP-5', 'mno')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-5', shortSha: 'mno' },
      existing: new Set(['mno']),
    });
    vcs.dirty = true;
    const gate = new FakeGate(true);
    const out = await runFiring(deps(model, vcs, gate, new FakeStore()), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });
    expect(vcs.stashMessages).toHaveLength(1);
    expect(vcs.stashMessages[0]).toContain('changes left beside its commit');
    expect(gate.runs).toBe(1);
    expect(out.gateResult).toBe('passed');
  });

  it('still refuses when the leftovers cannot be set aside', async () => {
    const model = new FakeModel([shippedResponse('AP-5', 'mno')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-5', shortSha: 'mno' },
      existing: new Set(['mno']),
    });
    vcs.dirty = true;
    vcs.stashLeftovers = () => Promise.reject(new Error('stash failed'));
    const gate = new FakeGate(true);
    const out = await runFiring(deps(model, vcs, gate, new FakeStore()), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });
    expect(gate.runs).toBe(0);
    expect(out.gateResult).toBe('unverifiable');
  });

  it('refuses to certify a commit when uncommitted changes remain after it (GATE HOLE 2: the gate would judge the working tree, not the commit)', async () => {
    const model = new FakeModel([shippedResponse('AP-5', 'mno')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-5', shortSha: 'mno' },
      existing: new Set(['mno']),
    });
    delete vcs.stashLeftovers; // a VcsPort without the capability
    vcs.dirty = true; // a stray uncommitted fix riding along with the commit
    const gate = new FakeGate(true); // would pass — but on the CONTAMINATED tree
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(gate.runs).toBe(0); // never let a dirty tree stand in for the commit
    expect(vcs.revertCalls).toBe(0); // dirty is not proof the commit itself is bad
    expect(out.gateResult).toBe('unverifiable');
    expect(out.record.shipped).toBe(false);
    expect(out.record.gateError).toContain('uncommitted');
  });

  it('does not run the gate when HEAD did not advance (no commit)', async () => {
    const model = new FakeModel([
      response({ envelope: envelope({ result: 'thought about it, nothing to do' }) }),
    ]);
    const vcs = new FakeVcs({ heads: ['h0', 'h0'] });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(gate.runs).toBe(0);
    expect(out.gateResult).toBe('no-commit');
    expect(out.record.iterMetrics).toBe('missing');
    expect(out.record.shipped).toBe(false);
    // No sha to verify (nothing shipped) — the commit-range check is never
    // reached at all, not merely assumed false.
    expect(out.record.shaVerified).toBe(false);
    expect(vcs.commitInFiringRangeCalls).toBe(0);
    expect(out.record.gateChecks).toEqual([]);
  });

  it('ZERO WORK LOSS: packs uncommitted WIP into a checkpoint commit when a firing dies mid-unit', async () => {
    const model = new FakeModel([
      response({ envelope: envelope({ result: 'ran out of turns mid-refactor' }) }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h0'], // no commit made by the agent…
      last: {
        subject: 'wip(autopilot): checkpoint — firing 7 died mid-unit; next firing resumes it',
        shortSha: 'ckpt7',
      },
    });
    vcs.dirty = true; // …but the tree has WIP
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      firing: 7,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.gateResult).toBe('checkpointed');
    expect(vcs.checkpointMessages).toHaveLength(1);
    expect(vcs.checkpointMessages[0]).toContain('wip(autopilot): checkpoint');
    expect(vcs.checkpointMessages[0]).toContain('firing 7');
    // GATE HOLE 4 (board web-mtb8i2jo-5g4fo5): a checkpoint IS gate-run now —
    // for honest telemetry only, never to gate whether it lands.
    expect(gate.runs).toBe(1);
    expect(vcs.revertCalls).toBe(0); // a checkpoint is never reverted, gate result notwithstanding
    expect(out.record.shipped).toBe(false); // honest: preserved, not shipped
    // HONEST HEADLINES: the checkpoint commit that WAS made must ride along in
    // telemetry — otherwise the dashboard has nothing to show but a false
    // "nothing committed" fallback (observed live, firing 163).
    expect(out.record.commitSubject).toBe(
      'wip(autopilot): checkpoint — firing 7 died mid-unit; next firing resumes it',
    );
  });

  it('GATE HOLE 4: a red gate on a checkpoint is recorded honestly but never reverted (ZERO-WORK-LOSS holds)', async () => {
    const model = new FakeModel([
      response({ envelope: envelope({ result: 'ran out of turns mid-refactor' }) }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h0'],
      last: {
        subject: 'wip(autopilot): checkpoint — firing 7 died mid-unit; next firing resumes it',
        shortSha: 'ckpt7',
      },
    });
    vcs.dirty = true;
    const checks = [{ label: 'typecheck', pass: false, durationMs: 12 }];
    const gate = { run: () => Promise.resolve({ ok: false, checks }) };
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      firing: 7,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.gateResult).toBe('checkpointed'); // red gate does NOT flip this to 'reverted'
    expect(vcs.revertCalls).toBe(0); // the WIP survives regardless of the gate verdict
    expect(vcs.checkpointMessages).toHaveLength(1);
    expect(out.record.gateChecks).toEqual(checks); // but the real verdict rides along, not an empty []
  });

  it("GATE HOLE 4: a checkpoint's gate port crashing is swallowed into gateError, never thrown or reverted", async () => {
    const model = new FakeModel([
      response({ envelope: envelope({ result: 'ran out of turns mid-refactor' }) }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h0'],
      last: {
        subject: 'wip(autopilot): checkpoint — firing 7 died mid-unit; next firing resumes it',
        shortSha: 'ckpt7',
      },
    });
    vcs.dirty = true;
    const gate = new ThrowingGate('gate crashed: missing dependency');
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      firing: 7,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.gateResult).toBe('checkpointed');
    expect(vcs.revertCalls).toBe(0);
    expect(vcs.checkpointMessages).toHaveLength(1);
    expect(out.record.gateError).toContain('gate crashed: missing dependency');
  });

  it('regression: the checkpoint header stays within commitlint header-max-length (100)', () => {
    // The real checkpoint message once ran to 107 chars and got rejected by
    // the commit-msg hook (commitlint's header-max-length, extended from
    // @commitlint/config-conventional) — silently stranding the WIP because
    // the caller's try/catch swallows commitAll failures. firing 12345 is a
    // generous upper bound on realistic firing numbers.
    expect(wipCheckpointMessage(12345).length).toBeLessThanOrEqual(100);
  });

  it('surfaces a swallowed checkpoint-commit failure in telemetry instead of vanishing it', async () => {
    const model = new FakeModel([
      response({ envelope: envelope({ result: 'ran out of turns mid-refactor' }) }),
    ]);
    const vcs = new FakeVcs({ heads: ['h0', 'h0'] });
    vcs.dirty = true; // WIP present…
    vcs.commitAllError = new Error('nothing stageable'); // …but the checkpoint itself fails
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.gateResult).toBe('no-commit'); // honest: the checkpoint did not land
    expect(vcs.checkpointMessages).toHaveLength(0);
    expect(out.record.checkpointError).toBe('nothing stageable');
  });

  it('a clean tree with no commit stays plain no-commit (nothing to checkpoint)', async () => {
    const model = new FakeModel([response({ envelope: envelope({ result: 'noop' }) })]);
    const vcs = new FakeVcs({ heads: ['h0', 'h0'] });
    const gate = new FakeGate(true);
    const store = new FakeStore();
    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });
    expect(out.gateResult).toBe('no-commit');
    expect(vcs.checkpointMessages).toHaveLength(0);
  });

  it('does not trust a "shipped" self-report without a real commit (G2)', async () => {
    const model = new FakeModel([
      response({
        envelope: envelope({ result: 'METRICS:{"item":"AP-9","outcome":"shipped","sha":"lies"}' }),
      }),
    ]);
    const vcs = new FakeVcs({ heads: ['h0', 'h0'] }); // HEAD never advances → no real commit
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(gate.runs).toBe(0);
    expect(out.gateResult).toBe('no-commit');
    expect(out.record.shipped).toBe(false); // git is ground truth, not the self-report
  });

  it('refires on the fallback after a primary quota failure', async () => {
    const model = new FakeModel([quotaResponse(), shippedResponse('AP-3', 'aaa')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'fix: AP-3', shortSha: 'aaa' },
      existing: new Set(['aaa']),
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(model.calls).toEqual(['fable', 'opus']);
    expect(out.record.attempts).toBe(2);
    expect(out.record.quotaFallback).toBe(true);
    expect(out.state.consecQuota).toBe(1);
    expect(out.globalExhaust).toBe(false);
    expect(out.gateResult).toBe('passed');
  });

  it('noQuotaRefire: a quota death ends the firing instead of paying for a second session', async () => {
    const model = new FakeModel([quotaResponse(), shippedResponse('AP-3', 'aaa')]);
    const vcs = new FakeVcs({ heads: ['h0', 'h0'] });

    const out = await runFiring(
      deps(model, vcs, new FakeGate(true), new FakeStore()),
      { ...DEFAULT_ENGINE_CONFIG, noQuotaRefire: true },
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );

    expect(model.calls).toEqual(['fable']);
    expect(out.record.attempts).toBe(1);
    expect(out.record.quotaFallback).toBe(false);
    expect(out.globalExhaust).toBe(true);
  });

  it('hands on the limit the FINAL attempt ran under, and none when it was told of none', async () => {
    const limit = (window: string) => ({
      status: 'rejected',
      window,
      resetsAtEpoch: 1798077600,
      windows: [],
    });
    const fly = (second: ModelResponse) =>
      runFiring(
        deps(
          new FakeModel([{ ...quotaResponse(), rateLimit: limit('seven_day_sonnet') }, second]),
          new FakeVcs({ heads: ['h0', 'h0'] }),
          new FakeGate(true),
          new FakeStore(),
        ),
        DEFAULT_ENGINE_CONFIG,
        { ...baseInput, state: INITIAL_RESILIENCE_STATE },
      );

    const told = await fly({ ...quotaResponse(), rateLimit: limit('five_hour') });
    expect(told.rateLimit).toEqual(limit('five_hour'));
    expect(await fly(quotaResponse())).not.toHaveProperty('rateLimit');
  });

  it('detects global exhaustion when both models are quota-blocked', async () => {
    const model = new FakeModel([quotaResponse(), quotaResponse()]);
    const vcs = new FakeVcs({ heads: ['h0', 'h0'] });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.globalExhaust).toBe(true);
    expect(out.state.consecGlobalExhaust).toBe(1);
    expect(out.record.attempts).toBe(2);
  });

  it('starts on the fallback directly when the primary is exhausted (promoted)', async () => {
    const model = new FakeModel([shippedResponse('AP-4', 'bbb')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-4', shortSha: 'bbb' },
      existing: new Set(['bbb']),
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: { consecQuota: 3, reprobeAfterEpoch: 9_999_999, consecGlobalExhaust: 0 },
    });

    expect(model.calls).toEqual(['opus']);
    expect(out.record.startedOn).toBe('fallback');
    expect(out.record.attempts).toBe(1);
    expect(out.state.consecQuota).toBe(3); // untouched — the primary was never attempted
  });

  it('degrades gracefully: derives from the commit when the envelope is missing', async () => {
    const model = new FakeModel([
      response({ envelope: null, stdout: 'raw output, no json envelope' }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'fix: AP-7 the bug', shortSha: 'sha7' },
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.record.iterMetrics).toBe('envelope-error');
    expect(out.record.item).toBe('AP-7');
    expect(out.record.kind).toBe('fix');
    expect(out.record.sha).toBe('sha7');
    expect(out.record.shaVerified).toBe(false); // sha not in the existing set
    expect(out.gateResult).toBe('passed');
    expect(out.bad).toBe(true); // envelope-error trips the churn guard
  });

  it("takes the driver's own turn count and clock over an envelope that understates them (2026-09-30)", async () => {
    // A shipped fourteen-minute firing of 117 tool calls arrived with
    // num_turns 1 and duration_ms 2952; the envelope is a floor, not the truth.
    const understated = new FakeModel([
      response({
        envelope: envelope({ numTurns: 1, durationMs: 2952 }),
        observed: { turns: 117, elapsedMs: 841_000 },
      }),
    ]);
    const out = await runFiring(
      deps(understated, new FakeVcs({ heads: ['h0'] }), new FakeGate(true), new FakeStore()),
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );
    expect(out.record.numTurns).toBe(117);
    expect(out.record.durationMs).toBe(841_000);
    // An envelope that says more than the driver saw keeps its own figures.
    const overstated = new FakeModel([
      response({
        envelope: envelope({ numTurns: 10, durationMs: 1000 }),
        observed: { turns: 3, elapsedMs: 500 },
      }),
    ]);
    const kept = await runFiring(
      deps(overstated, new FakeVcs({ heads: ['h0'] }), new FakeGate(true), new FakeStore()),
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );
    expect(kept.record.numTurns).toBe(10);
    expect(kept.record.durationMs).toBe(1000);
  });

  it('records zero observed turns and the real elapsed time for a firing that died before its first turn', async () => {
    const model = new FakeModel([
      response({
        envelope: null,
        exitCode: 1,
        stdout: 'boom',
        observed: { turns: 0, elapsedMs: 4200 },
      }),
    ]);
    const out = await runFiring(
      deps(model, new FakeVcs({ heads: ['h0'] }), new FakeGate(true), new FakeStore()),
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );
    expect(out.record.numTurns).toBe(0);
    expect(out.record.durationMs).toBe(4200);
  });

  it('takes the clock of a driver that cannot count turns (Codex, Gemini) and leaves its turns null, never 0', async () => {
    const model = new FakeModel([
      response({
        envelope: envelope({ numTurns: null, durationMs: null }),
        observed: { elapsedMs: 7000 },
      }),
    ]);
    const out = await runFiring(
      deps(model, new FakeVcs({ heads: ['h0'] }), new FakeGate(true), new FakeStore()),
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );
    expect(out.record.numTurns).toBeNull();
    expect(out.record.durationMs).toBe(7000);
  });

  it('keeps turns and duration null, never undefined, when neither envelope nor driver reported them', async () => {
    const model = new FakeModel([response({ envelope: null, exitCode: 1, stdout: 'boom' })]);
    const out = await runFiring(
      deps(model, new FakeVcs({ heads: ['h0'] }), new FakeGate(true), new FakeStore()),
      DEFAULT_ENGINE_CONFIG,
      { ...baseInput, state: INITIAL_RESILIENCE_STATE },
    );
    expect(out.record.numTurns).toBeNull();
    expect(out.record.durationMs).toBeNull();
  });

  it('DEATH-COST: a checkpoint death still records the real observed turns/tokens, not $0/0 (docs/EVALUATION-2026-08.md §3.6)', async () => {
    const model = new FakeModel([
      response({
        envelope: null,
        exitCode: 1,
        stdout: '',
        partialUsage: {
          modelUsed: 'claude-sonnet-5',
          tokensIn: 400,
          tokensOut: 80,
          turnsObserved: 2,
        },
      }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0'], // no advance — the dying firing never committed itself
      last: {
        subject: 'wip(autopilot): checkpoint — firing 1 died mid-unit; next firing resumes it',
        shortSha: 'ck1',
      },
    });
    vcs.dirty = true; // uncommitted WIP left behind by the killed child
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.gateResult).toBe('checkpointed');
    // The real spend must not vanish into a fabricated $0/0 row just because
    // the envelope died mid-stream — the last streamed usage snapshot rides along.
    expect(out.record.model).toBe('claude-sonnet-5');
    expect(out.record.numTurns).toBe(2);
    expect(out.record.tokensIn).toBe(400);
    expect(out.record.tokensOut).toBe(80);
    // Cost is never invented from tokens — no pricing table to trust, stays unknown.
    expect(out.record.costUsd).toBeNull();
  });

  it('treats an empty HEAD read as no advance, never a fresh commit (a failed git command is not proof of work)', async () => {
    const model = new FakeModel([response({ envelope: envelope({ result: 'noop' }) })]);
    const vcs = new FakeVcs({ heads: ['h0', ''] }); // headAfter came back empty — vcs.head() failed
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(gate.runs).toBe(0);
    expect(out.gateResult).toBe('no-commit');
    expect(out.record.headAdvanced).toBe(false);
  });

  it('resets a nonzero quota streak after a clean primary success', async () => {
    const model = new FakeModel([shippedResponse('AP-10', 'ccc')]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-10', shortSha: 'ccc' },
      existing: new Set(['ccc']),
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: { consecQuota: 2, reprobeAfterEpoch: 12345, consecGlobalExhaust: 0 },
    });

    expect(out.state.consecQuota).toBe(0);
    expect(out.state.reprobeAfterEpoch).toBe(0);
  });

  it('does NOT reset the quota streak on an unparseable envelope (not proof of a clean run)', async () => {
    const model = new FakeModel([
      response({ envelope: null, stdout: 'raw output, no json envelope' }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'fix: AP-11 the bug', shortSha: 'sha11' },
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: { consecQuota: 2, reprobeAfterEpoch: 12345, consecGlobalExhaust: 0 },
    });

    expect(out.state.consecQuota).toBe(2); // unchanged — a missing envelope proves nothing
    expect(out.state.reprobeAfterEpoch).toBe(12345);
  });

  it('refires on the fallback when isError alone signals quota (exit code 0)', async () => {
    const model = new FakeModel([
      response({
        exitCode: 0,
        envelope: envelope({ isError: true, apiErrorStatus: 'usage limit reached' }),
      }),
      shippedResponse('AP-12', 'ddd'),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-12', shortSha: 'ddd' },
      existing: new Set(['ddd']),
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(model.calls).toEqual(['fable', 'opus']);
    expect(out.record.quotaFallback).toBe(true);
    expect(out.record.attempts).toBe(2);
  });

  it('records WHY an envelope-less firing died: the stderr tail the adapter kept as stdout', async () => {
    const vcs = new FakeVcs({ heads: ['h0', 'h0'], last: null, existing: new Set() });
    const run = async (resp: ModelResponse) => {
      const model = new FakeModel([resp]);
      return runFiring(
        deps(model, vcs, new FakeGate(true), new FakeStore()),
        DEFAULT_ENGINE_CONFIG,
        {
          ...baseInput,
          state: INITIAL_RESILIENCE_STATE,
        },
      );
    };
    const died = await run({ stdout: 'Error: overloaded', exitCode: 1, envelope: null });
    expect(died.record.isError).toBeNull();
    expect(died.record.deathTail).toBe('Error: overloaded');
    const silent = await run({ stdout: '', exitCode: 1, envelope: null });
    expect(silent.record.deathTail).toBeNull();
    const alive = await run(response({ stdout: 'noise on stdout' }));
    expect(alive.record.isError).toBe(false);
    expect(alive.record.deathTail).toBeNull();
  });

  it('carries the full envelope facts into the record', async () => {
    const model = new FakeModel([
      response({
        envelope: envelope({
          result: 'work done\nMETRICS:{"item":"AP-13","outcome":"shipped","sha":"eee"}',
          modelUsed: 'the-real-model-id',
          stopReason: 'end_turn',
          numTurns: 7,
          durationMs: 4321,
          costUsd: 1.23,
          tokensIn: 555,
          tokensOut: 222,
          cacheRead: 111,
          cacheCreate: 33,
        }),
      }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: 'feat: AP-13', shortSha: 'eee' },
      existing: new Set(['eee']),
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.record).toMatchObject({
      model: 'the-real-model-id',
      stopReason: 'end_turn',
      numTurns: 7,
      durationMs: 4321,
      costUsd: 1.23,
      tokensIn: 555,
      tokensOut: 222,
      cacheRead: 111,
      cacheCreate: 33,
    });
  });

  it('reads the METRICS/PROPOSALS self-report text — never just re-derives from the commit', async () => {
    const model = new FakeModel([
      response({
        envelope: envelope({
          result:
            'work done\n' +
            'METRICS:{"item":"AP-99","outcome":"shipped","sha":"zzz"}\n' +
            'PROPOSALS:[{"title":"Add a retry budget","dimension":"data","severity":"medium"}]',
        }),
      }),
    ]);
    const vcs = new FakeVcs({
      heads: ['h0', 'h1'],
      // Deliberately unrelated to the self-report, so a fallback that
      // re-derives item/outcome from the commit subject instead of reading
      // the self-report text would disagree with these assertions.
      last: { subject: 'chore: unrelated commit subject', shortSha: 'zzz' },
      existing: new Set(['zzz']),
    });
    const gate = new FakeGate(true);
    const store = new FakeStore();

    const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });

    expect(out.record.item).toBe('AP-99');
    expect(out.record.proposals).toEqual([
      {
        title: 'Add a retry budget',
        dimension: 'data',
        severity: 'medium',
        invalidTags: false,
        fromBacklog: false,
      },
    ]);
  });

  describe('WARM SESSIONS (docs/epics/0009-warm-sessions.md)', () => {
    it('passes input.resumeSessionId through to the model port on the primary attempt', async () => {
      const model = new FakeModel([shippedResponse('AP-5', 'mno')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-5', shortSha: 'mno' },
        existing: new Set(['mno']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
        resumeSessionId: 'prior-firing-session',
      });

      expect(model.resumeIds).toEqual(['prior-firing-session']);
    });

    it('omits resumeSessionId when the input has none (the default cold-spawn path)', async () => {
      const model = new FakeModel([shippedResponse('AP-6', 'pqr')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-6', shortSha: 'pqr' },
        existing: new Set(['pqr']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(model.resumeIds).toEqual([undefined]);
    });

    it('treats a null resumeSessionId the same as absent (no session on hand → cold spawn)', async () => {
      const model = new FakeModel([shippedResponse('AP-7', 'stu')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-7', shortSha: 'stu' },
        existing: new Set(['stu']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
        resumeSessionId: null,
      });

      expect(model.resumeIds).toEqual([undefined]);
    });

    it('starts the fallback model clean: a session is never resumed by another model', async () => {
      const model = new FakeModel([quotaResponse(), shippedResponse('AP-8', 'vwx')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-8', shortSha: 'vwx' },
        existing: new Set(['vwx']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
        resumeSessionId: 'prior-firing-session',
      });

      expect(model.calls).toEqual(['fable', 'opus']);
      expect(model.resumeIds).toEqual(['prior-firing-session', undefined]);
    });

    it('resumes only with the model the session ran on', async () => {
      const resumedBy = async (resumeModel: string) => {
        const model = new FakeModel([shippedResponse('AP-9', 'yza')]);
        const vcs = new FakeVcs({
          heads: ['h0', 'h1'],
          last: { subject: 'feat: AP-9', shortSha: 'yza' },
          existing: new Set(['yza']),
        });
        const out = await runFiring(
          deps(model, vcs, new FakeGate(true), new FakeStore()),
          DEFAULT_ENGINE_CONFIG,
          {
            ...baseInput,
            state: INITIAL_RESILIENCE_STATE,
            resumeSessionId: 'prior-firing-session',
            resumeModel,
          },
        );
        expect(out.sessionModel).toBe('fable');
        return model.resumeIds;
      };
      expect(await resumedBy('fable')).toEqual(['prior-firing-session']);
      expect(await resumedBy('sonnet')).toEqual([undefined]);
    });

    it("records the model port's resumed flag on the FiringRecord (the measurable-win telemetry signal)", async () => {
      const model = new FakeModel([shippedResponse('AP-11', 'res1')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-11', shortSha: 'res1' },
        existing: new Set(['res1']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
        resumeSessionId: 'prior-firing-session',
      });

      // FakeModel's queued response carries no `resumed` field (ModelPort
      // fakes needn't set it) — the firing must fall back to `null`, never
      // fabricate `false`, when the driver didn't report it either way.
      expect(out.record.resumed).toBeNull();
    });

    it('records resumed:true when the model port reports a successful resume', async () => {
      const model = new FakeModel([{ ...shippedResponse('AP-12', 'res2'), resumed: true }]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-12', shortSha: 'res2' },
        existing: new Set(['res2']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
        resumeSessionId: 'prior-firing-session',
      });

      expect(out.record.resumed).toBe(true);
    });

    it('records resumed:false when the model port fell back to a cold retry', async () => {
      const model = new FakeModel([{ ...shippedResponse('AP-13', 'res3'), resumed: false }]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-13', shortSha: 'res3' },
        existing: new Set(['res3']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
        resumeSessionId: 'prior-firing-session',
      });

      expect(out.record.resumed).toBe(false);
    });

    it('defaults guardDenials to 0 on the FiringRecord when the driver reports none', async () => {
      const model = new FakeModel([shippedResponse('AP-14', 'res4')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-14', shortSha: 'res4' },
        existing: new Set(['res4']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(out.guardDenials).toBe(0);
      expect(out.record.guardDenials).toBe(0);
    });

    it('records the guardDenials count from the model port on both the outcome and the FiringRecord', async () => {
      const model = new FakeModel([{ ...shippedResponse('AP-15', 'res5'), guardDenials: 3 }]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-15', shortSha: 'res5' },
        existing: new Set(['res5']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(out.guardDenials).toBe(3);
      expect(out.record.guardDenials).toBe(3);
    });

    it('defaults guardDenialDetails to [] on the FiringRecord when the driver reports none', async () => {
      const model = new FakeModel([shippedResponse('AP-14b', 'res4b')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-14b', shortSha: 'res4b' },
        existing: new Set(['res4b']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(out.record.guardDenialDetails).toEqual([]);
    });

    it('threads structured guardDenialDetails (kind + target) from the model port onto the FiringRecord', async () => {
      const detail = { kind: 'containment' as const, target: 'outside the target repo.' };
      const model = new FakeModel([
        { ...shippedResponse('AP-15b', 'res5b'), guardDenials: 1, guardDenialDetails: [detail] },
      ]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-15b', shortSha: 'res5b' },
        existing: new Set(['res5b']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(out.record.guardDenialDetails).toEqual([detail]);
    });

    it("surfaces this firing's own session id from the final attempt's envelope, for the NEXT firing to resume", async () => {
      const model = new FakeModel([
        response({
          envelope: envelope({
            result: 'work done\nMETRICS:{"item":"AP-10","outcome":"shipped","sha":"yz1"}',
            sessionId: 'this-firings-session',
          }),
        }),
      ]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-10', shortSha: 'yz1' },
        existing: new Set(['yz1']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(out.sessionId).toBe('this-firings-session');
    });

    it('reports a null sessionId when the envelope carries none (next firing falls back to cold spawn)', async () => {
      const model = new FakeModel([shippedResponse('AP-11', 'yz2')]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h1'],
        last: { subject: 'feat: AP-11', shortSha: 'yz2' },
        existing: new Set(['yz2']),
      });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(out.sessionId).toBeNull();
    });

    it('reports a null sessionId when the envelope never arrived at all (killed mid-firing)', async () => {
      const model = new FakeModel([{ stdout: '', exitCode: 1, envelope: null }]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0'] });
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(out.sessionId).toBeNull();
    });
  });

  describe('FINISH-LINE EXTENSION (founder policy 2026-08-20: whoever started, finishes)', () => {
    // Measured: a checkpoint hand-off makes a FRESH firing re-pay orientation,
    // and blanket session-resume costs MORE than it saves (-$1.28/firing over
    // 197 resumed firings). The cheapest closer of a mid-unit death is the
    // SAME worker with a slightly more open tap: one bounded resume of this
    // firing's own session, told explicitly to close the unit or cut a slice.
    /** A firing that died at its cap MID-UNIT, with a session to resume. */
    function capDeathResponse(over: Partial<ModelEnvelope> = {}): ModelResponse {
      return response({
        envelope: envelope({
          result: 'ran out mid-unit',
          stopReason: 'max_turns',
          sessionId: 'sess-own',
          costUsd: 5,
          numTurns: 120,
          ...over,
        }),
      });
    }

    it('grants ONE bounded extension on the SAME session, and a closing commit ships through the gate', async () => {
      const model = new FakeModel([
        capDeathResponse(),
        response({
          envelope: envelope({
            result: 'closed it\nMETRICS:{"item":"AP-9","outcome":"shipped","sha":"abc"}',
            sessionId: 'sess-own',
            costUsd: 1.5,
            numTurns: 20,
            stopReason: 'end_turn',
          }),
        }),
      ]);
      // head(): before, after-attempt (unchanged), after-extension (advanced)
      const vcs = new FakeVcs({
        heads: ['h0', 'h0', 'h1'],
        last: { subject: 'feat: closed the unit', shortSha: 'abc' },
        existing: new Set(['abc']),
      });
      // isDirty(): dirty pre-extension (triggers it), clean after the
      // extension's own closing commit (GATE HOLE 2 — a dirty post-commit
      // tree would otherwise block the gate from ever running here).
      vcs.dirtySequence = [true, false];
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(model.calls).toHaveLength(2);
      expect(model.resumeIds[1]).toBe('sess-own'); // the SAME worker continues
      expect(model.caps[1]).toMatchObject(finishLineCaps(DEFAULT_ENGINE_CONFIG)); // a bounded tap, not a fresh full one
      expect(model.prompts[1]).toContain('FINISH-LINE EXTENSION'); // the worker is TOLD it is happening
      expect(model.prompts[1]).toContain('slice'); // …and told to cut if the unit is too big
      expect(out.gateResult).toBe('passed');
      expect(gate.runs).toBe(1);
      expect(vcs.checkpointMessages).toHaveLength(0); // no checkpoint — the unit CLOSED
      expect(out.record.extended).toBe(true);
      expect(out.record.costUsd).toBe(6.5); // honest accounting: both invocations
      expect(out.record.numTurns).toBe(140);
      expect(out.record.maxTurnsHit).toBe(false); // the extension ENDED cleanly — not a cap death
      expect(out.record.shipped).toBe(true);
    });

    it('a KILLED attempt (no envelope at all) is extended on the session id the WIRE carried', async () => {
      const model = new FakeModel([
        // Killed by a cap: no envelope, but the stream had already named the session.
        {
          stdout: "killed by the flight's wall-clock cap after 90 min (cap 90 min)",
          exitCode: 1,
          envelope: null,
          sessionId: 'sess-wire',
          timedOut: true,
        },
        response({
          envelope: envelope({
            result: 'packed up\nMETRICS:{"item":"AP-9","outcome":"shipped","sha":"abc"}',
            sessionId: 'sess-wire',
          }),
        }),
      ]);
      const vcs = new FakeVcs({
        heads: ['h0', 'h0', 'h1'],
        last: { subject: 'feat: closed the unit', shortSha: 'abc' },
        existing: new Set(['abc']),
      });
      vcs.dirtySequence = [true, false];

      const out = await runFiring(
        deps(model, vcs, new FakeGate(true), new FakeStore()),
        DEFAULT_ENGINE_CONFIG,
        { ...baseInput, state: INITIAL_RESILIENCE_STATE },
      );

      expect(model.calls).toHaveLength(2); // the rescue ran — it used to be skipped entirely
      expect(model.resumeIds[1]).toBe('sess-wire');
      expect(model.prompts[1]).toContain('FINISH-LINE EXTENSION');
      expect(out.record.extended).toBe(true);
      expect(out.record.shipped).toBe(true);
      expect(out.sessionId).toBe('sess-wire');
      expect(vcs.checkpointMessages).toHaveLength(0);
    });

    it('an attempt that streamed no session id at all is NOT extended — nothing to resume', async () => {
      const model = new FakeModel([
        { stdout: 'died before it spoke', exitCode: 1, envelope: null, sessionId: null },
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0'], last: null, existing: new Set() });
      vcs.dirtySequence = [true, true];

      const out = await runFiring(
        deps(model, vcs, new FakeGate(true), new FakeStore()),
        DEFAULT_ENGINE_CONFIG,
        { ...baseInput, state: INITIAL_RESILIENCE_STATE },
      );

      expect(model.calls).toHaveLength(1);
      expect(out.record.extended).toBeUndefined();
      expect(out.sessionId).toBeNull();
      expect(vcs.checkpointMessages).toHaveLength(1); // the checkpoint net still catches it
    });

    it('a still-unclosed extension falls back to the checkpoint exactly as before', async () => {
      const model = new FakeModel([
        capDeathResponse(),
        response({
          envelope: envelope({
            result: 'still too big',
            sessionId: 'sess-own',
            costUsd: 1,
            numTurns: 10,
          }),
        }),
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        firing: 9,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(model.calls).toHaveLength(2);
      expect(out.gateResult).toBe('checkpointed');
      expect(vcs.checkpointMessages).toHaveLength(1);
      expect(out.record.extended).toBe(true);
      expect(out.record.costUsd).toBe(6); // 5 + 1 — the extension attempt is still paid for honestly
    });

    it('no session id on the dying attempt → no extension, straight to checkpoint (single invoke)', async () => {
      const model = new FakeModel([
        response({ envelope: envelope({ result: 'died mid-unit', stopReason: 'max_turns' }) }),
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0'] });
      vcs.dirty = true;
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(model.calls).toHaveLength(1);
      expect(out.gateResult).toBe('checkpointed');
      expect(out.record.extended).toBeUndefined();
    });

    it('a CLEAN tree never gets an extension — there is no unit to finish', async () => {
      const model = new FakeModel([capDeathResponse()]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0'] }); // dirty stays false
      const gate = new FakeGate(true);
      const store = new FakeStore();

      const out = await runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });

      expect(model.calls).toHaveLength(1);
      expect(out.gateResult).toBe('no-commit');
    });

    it("record.resumed reflects the ORIGINAL invocation, never the extension's own resume", async () => {
      const model = new FakeModel([
        capDeathResponse(), // original cold spawn: no `resumed` key at all
        {
          ...response({
            envelope: envelope({ result: 'still open', sessionId: 'sess-own', numTurns: 5 }),
          }),
          resumed: true, // the extension is by definition a resumed invocation
        },
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;
      const store = new FakeStore();

      const out = await runFiring(
        deps(model, vcs, new FakeGate(true), store),
        DEFAULT_ENGINE_CONFIG,
        {
          ...baseInput,
          state: INITIAL_RESILIENCE_STATE,
        },
      );

      // the warm-sessions measurement must not count extension resumes as
      // ordinary resumed firings — that would poison the very economics the
      // extension exists to beat.
      expect(out.record.resumed).toBeNull();
    });

    it('guard denials from both invocations are summed', async () => {
      const model = new FakeModel([
        { ...capDeathResponse(), guardDenials: 2 },
        {
          ...response({ envelope: envelope({ result: 'x', sessionId: 'sess-own' }) }),
          guardDenials: 1,
        },
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;
      const store = new FakeStore();

      const out = await runFiring(
        deps(model, vcs, new FakeGate(true), store),
        DEFAULT_ENGINE_CONFIG,
        {
          ...baseInput,
          state: INITIAL_RESILIENCE_STATE,
        },
      );

      expect(out.guardDenials).toBe(3);
    });

    it('guard denial details from both invocations are concatenated in wire order', async () => {
      const first = { kind: 'containment' as const, target: 'first denial.' };
      const second = { kind: 'read-hygiene' as const, target: 'second denial.' };
      const model = new FakeModel([
        { ...capDeathResponse(), guardDenials: 1, guardDenialDetails: [first] },
        {
          ...response({ envelope: envelope({ result: 'x', sessionId: 'sess-own' }) }),
          guardDenials: 1,
          guardDenialDetails: [second],
        },
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;
      const store = new FakeStore();

      const out = await runFiring(
        deps(model, vcs, new FakeGate(true), store),
        DEFAULT_ENGINE_CONFIG,
        {
          ...baseInput,
          state: INITIAL_RESILIENCE_STATE,
        },
      );

      expect(out.record.guardDenialDetails).toEqual([first, second]);
    });
  });

  describe('sessionBudgetWithin', () => {
    it.each([2, 3, 3.5, 7, 25])('keeps the session and its extension within $%d', (total) => {
      const maxBudgetUsd = sessionBudgetWithin(total);
      const extension = finishLineCaps({ ...DEFAULT_ENGINE_CONFIG, maxBudgetUsd }).maxBudgetUsd;
      expect(maxBudgetUsd).toBeGreaterThanOrEqual(1);
      expect(maxBudgetUsd + extension).toBeLessThanOrEqual(total + 1e-9);
      expect(maxBudgetUsd + extension).toBeGreaterThan(total - 0.05);
    });

    it('never goes below zero', () => {
      expect(sessionBudgetWithin(0.5)).toBe(0);
    });
  });

  describe('finishLineCaps', () => {
    it('grants ~40% of the firing caps', () => {
      expect(finishLineCaps(DEFAULT_ENGINE_CONFIG)).toEqual({ maxTurns: 48, maxBudgetUsd: 12 });
    });

    it('never grants less than a usable floor (10 turns, $1)', () => {
      expect(finishLineCaps({ ...DEFAULT_ENGINE_CONFIG, maxTurns: 12, maxBudgetUsd: 1.5 })).toEqual(
        { maxTurns: 10, maxBudgetUsd: 1 },
      );
    });
  });

  describe('finishLinePrompt', () => {
    it('notifies, bounds, and teaches the cut-a-slice rule', () => {
      const p = finishLinePrompt(42);
      expect(p).toContain('FINISH-LINE EXTENSION');
      expect(p).toContain('firing 42');
      expect(p).toContain('ONE');
      expect(p).toContain('slice');
      expect(p).toContain('METRICS');
    });
  });
});

describe('runFiring — mutation debt cleared 2026-09-17', () => {
  /** A cap death that left a session to extend (see the FINISH-LINE suite). */
  function dyingResponse(over: Partial<ModelResponse> = {}): ModelResponse {
    return response({
      envelope: envelope({
        result: 'ran out mid-unit',
        stopReason: 'max_turns',
        sessionId: 'sess-own',
      }),
      ...over,
    });
  }
  /** An extension attempt that stayed on its session and changed nothing. */
  function extensionResponse(over: Partial<ModelResponse> = {}): ModelResponse {
    return response({ envelope: envelope({ result: 'x', sessionId: 'sess-own' }), ...over });
  }
  /** A child the driver's wall clock killed: no envelope, only the flag. */
  const wallClockDeath: ModelResponse = { stdout: '', exitCode: 1, envelope: null, timedOut: true };

  function run(model: FakeModel, vcs: FakeVcs, gate: GatePort = new FakeGate(true)) {
    const store = new FakeStore();
    return runFiring(deps(model, vcs, gate, store), DEFAULT_ENGINE_CONFIG, {
      ...baseInput,
      state: INITIAL_RESILIENCE_STATE,
    });
  }

  function shippedVcs(sha: string, extra: { revertError?: string } = {}): FakeVcs {
    return new FakeVcs({
      heads: ['h0', 'h1'],
      last: { subject: `feat: ${sha}`, shortSha: sha },
      existing: new Set([sha]),
      ...extra,
    });
  }

  describe('NO GATE IS NOT GREEN (2026-12-23)', () => {
    const noGate: GatePort = {
      run: () =>
        Promise.resolve({ ok: true, nothingChecked: true, details: 'nothing checked', checks: [] }),
    };

    it('keeps the commit, records it as unchecked, and never as shipped, whatever the agent says', async () => {
      const vcs = shippedVcs('abc');
      const out = await run(new FakeModel([shippedResponse()]), vcs, noGate);

      expect(out.gateResult).toBe('unchecked');
      expect(out.record.gateResult).toBe('unchecked');
      expect(out.record.shipped).toBe(false);
      expect(out.record.gateError).toBe('nothing checked');
      expect(vcs.revertCalls).toBe(0);
    });

    it('records why nothing was checked, in the words of the gate when it has some', async () => {
      const reasonOf = async (details?: string) => {
        const gate: GatePort = {
          run: () =>
            Promise.resolve({
              ok: true,
              nothingChecked: true,
              checks: [],
              ...(details === undefined ? {} : { details }),
            }),
        };
        return (await run(new FakeModel([shippedResponse()]), shippedVcs('abc'), gate)).record
          .gateError;
      };
      expect(await reasonOf('the card is broken')).toBe('the card is broken');
      expect(await reasonOf()).toBe('nothing checked');
    });

    it('still has the commit reviewed: no other look at it follows', async () => {
      const review = vi.fn(() =>
        Promise.resolve({ status: 'reviewed' as const, model: 'haiku', costUsd: 0, findings: [] }),
      );
      const model = new FakeModel([shippedResponse()]);
      const ports = { ...deps(model, shippedVcs('abc'), noGate, new FakeStore()) };
      const out = await runFiring({ ...ports, reviewer: { review } }, DEFAULT_ENGINE_CONFIG, {
        ...baseInput,
        state: INITIAL_RESILIENCE_STATE,
      });
      expect(review).toHaveBeenCalledOnce();
      expect(out.record.review?.status).toBe('reviewed');
    });
  });

  describe('HEAD after a finish-line extension is judged by the same two-part test as the first attempt', () => {
    it('an unreadable (empty) HEAD after the extension is NOT an advance — the tree is checkpointed, never gated as a commit', async () => {
      const model = new FakeModel([dyingResponse(), extensionResponse()]);
      // head(): before, after the attempt (unchanged), after the extension (unreadable)
      const vcs = new FakeVcs({ heads: ['h0', 'h0', ''] });
      vcs.dirty = true;
      const gate = new FakeGate(true);

      const out = await run(model, vcs, gate);

      expect(out.record.extended).toBe(true);
      expect(out.gateResult).toBe('checkpointed');
      expect(vcs.checkpointMessages).toHaveLength(1);
      expect(gate.runs).toBe(1); // the checkpoint's evidence-only gate run, not a commit verdict
    });
  });

  describe('DIFF-SIZE GATE ordering', () => {
    it('never consults diffNumstat behind a RED gate — size is not judged on work about to be reverted', async () => {
      const model = new FakeModel([shippedResponse('AP-1', 'abc')]);
      const vcs = shippedVcs('abc');

      const out = await run(model, vcs, new FakeGate(false));

      expect(out.gateResult).toBe('reverted');
      expect(vcs.diffNumstatCalls).toEqual([]);
      expect(out.record.gateChecks.map((c) => c.label)).not.toContain('diff-size');
    });

    it('records the diff-size check with a real elapsed duration, never a clock sum', async () => {
      const model = new FakeModel([shippedResponse('AP-1', 'abc')]);

      const out = await run(model, shippedVcs('abc'));

      const check = out.record.gateChecks.find((c) => c.label === 'diff-size');
      expect(check).toBeDefined();
      expect(check?.durationMs).toBeGreaterThanOrEqual(0);
      expect(check?.durationMs).toBeLessThan(60_000);
    });
  });

  describe('gate verdict wording', () => {
    it('a crashed gate that offers no details gets the generic reason verbatim — never an empty string', async () => {
      const model = new FakeModel([shippedResponse('AP-3', 'ghi')]);

      const out = await run(model, shippedVcs('ghi'), new FakeGate(false, true));

      expect(out.gateResult).toBe('unverifiable');
      expect(out.record.gateError).toBe('gate crashed before it could judge the work');
    });

    it('a red gate whose REVERT throws is unverifiable, and the reason names the failed revert', async () => {
      const model = new FakeModel([shippedResponse('AP-2', 'def')]);
      const vcs = shippedVcs('def', {
        revertError: 'error: commit def is a merge but no -m option was given',
      });
      const store = new FakeStore();

      const out = await runFiring(
        deps(model, vcs, new FakeGate(false), store),
        DEFAULT_ENGINE_CONFIG,
        {
          ...baseInput,
          state: INITIAL_RESILIENCE_STATE,
        },
      );

      expect(vcs.revertCalls).toBe(1);
      expect(out.gateResult).toBe('unverifiable');
      expect(out.record.shipped).toBe(false);
      expect(out.record.gateError).toContain('the revert failed');
      expect(out.record.gateError).toContain('no -m option was given');
      expect(store.records).toHaveLength(1); // the loop never sees a rejection
    });
  });

  describe('checkpoint gate evidence', () => {
    it('a checkpoint gate that reports no per-check rows records an EMPTY gateChecks, never a fabricated one', async () => {
      const model = new FakeModel([
        response({ envelope: envelope({ result: 'died mid-unit', stopReason: 'max_turns' }) }),
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0'] });
      vcs.dirty = true;
      const gate = new FakeGate(true);

      const out = await run(model, vcs, gate);

      expect(out.gateResult).toBe('checkpointed');
      expect(gate.runs).toBe(1);
      expect(out.record.gateChecks).toEqual([]);
    });
  });

  describe('extension accounting — guard denial details when only ONE attempt reported any', () => {
    const detail = { kind: 'containment' as const, target: 'only one.' };

    it('first attempt only', async () => {
      const model = new FakeModel([
        dyingResponse({ guardDenials: 1, guardDenialDetails: [detail] }),
        extensionResponse(),
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;

      const out = await run(model, vcs);

      expect(out.record.extended).toBe(true);
      expect(out.record.guardDenialDetails).toEqual([detail]);
    });

    it('extension only', async () => {
      const model = new FakeModel([
        dyingResponse(),
        extensionResponse({ guardDenials: 1, guardDenialDetails: [detail] }),
      ]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;

      const out = await run(model, vcs);

      expect(out.record.extended).toBe(true);
      expect(out.record.guardDenialDetails).toEqual([detail]);
    });
  });

  describe('THIRD CAP surfacing — record.timedOut', () => {
    it('a plain attempt the wall clock killed is recorded timedOut', async () => {
      const model = new FakeModel([wallClockDeath]);

      const out = await run(model, new FakeVcs({ heads: ['h0', 'h0'] }));

      expect(out.record.timedOut).toBe(true);
    });

    it('an ordinary exit leaves the key OFF the record entirely', async () => {
      const model = new FakeModel([shippedResponse('AP-1', 'abc')]);

      const out = await run(model, shippedVcs('abc'));

      expect('timedOut' in out.record).toBe(false);
    });

    it('an extended firing is timedOut when the FIRST attempt was — its result event landed before the cap killed a child that would not exit', async () => {
      const model = new FakeModel([dyingResponse({ timedOut: true }), extensionResponse()]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;

      const out = await run(model, vcs);

      expect(out.record.extended).toBe(true);
      expect(out.record.timedOut).toBe(true);
    });

    it('an extended firing is timedOut when the EXTENSION attempt was', async () => {
      const model = new FakeModel([dyingResponse(), wallClockDeath]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;

      const out = await run(model, vcs);

      expect(out.record.extended).toBe(true);
      expect(out.record.timedOut).toBe(true);
    });

    it('an extended firing where neither attempt hit the cap keeps the key off', async () => {
      const model = new FakeModel([dyingResponse(), extensionResponse()]);
      const vcs = new FakeVcs({ heads: ['h0', 'h0', 'h0'] });
      vcs.dirty = true;

      const out = await run(model, vcs);

      expect(out.record.extended).toBe(true);
      expect('timedOut' in out.record).toBe(false);
    });
  });

  describe('finishLinePrompt — pinned verbatim', () => {
    it('reads exactly as the worker will see it', () => {
      expect(finishLinePrompt(42).split('\n')).toEqual([
        'FINISH-LINE EXTENSION — firing 42 ended MID-UNIT with uncommitted work in the tree.',
        'You have been granted ONE bounded extension (a fraction of your original caps) because the',
        'economics favor the worker who STARTED a unit FINISHING it — a checkpoint hand-off makes a',
        'fresh firing re-pay orientation.',
        'Rules:',
        '1. Do NOT start anything new. Close the CURRENT unit only.',
        '2. If the unit fits in this extension: finish it, run the gate commands, and commit.',
        '3. If it is TOO BIG to close here: cut at the nearest coherent boundary — commit a',
        '   gate-green SLICE of it NOW (completion: slice) and leave the rest on the board.',
        '4. End with the standard METRICS line describing what you actually did.',
        'This is the only extension — an uncommitted tree after it becomes a checkpoint.',
      ]);
    });
  });
});
