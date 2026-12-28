// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Hexagonal ports for the engine core (PATTERNS-AND-STANDARDS §1). The firing/
 * loop orchestrator depends only on these interfaces; concrete drivers (a
 * `claude -p` ModelPort, a git VcsPort, the SQLite StorePort, an fs ClockPort)
 * live in `./adapters` and are injected. This keeps the trust-critical
 * orchestration fully testable with fakes.
 */

import type { Severity } from '@autopilot/store';
import type { FiringRecord, GateCheckResult } from './telemetry.js';
import type { GuardDenialDetail } from './stream.js';
import type { RateLimitReading } from './rate-limit.js';

export type { GateCheckResult } from './telemetry.js';

export type EnginePhase = 'ORIENT' | 'PICK' | 'DO' | 'GATE' | 'COMMIT';

/** The parsed CLI JSON envelope (facts the agent cannot fake). */
export interface ModelEnvelope {
  readonly result: string | null;
  readonly isError: boolean;
  readonly apiErrorStatus: string | null;
  readonly costUsd: number | null;
  readonly numTurns: number | null;
  readonly durationMs: number | null;
  readonly stopReason: string | null;
  readonly modelUsed: string | null;
  readonly tokensIn: number | null;
  readonly tokensOut: number | null;
  readonly cacheRead: number | null;
  readonly cacheCreate: number | null;
  /**
   * The CLI's own conversation id for this invocation (`--resume <session_id>`
   * resumes it — docs/epics/0009-warm-sessions.md). Optional: existing
   * `ModelEnvelope` literals across the codebase predate this field and stay
   * valid without it; only `parseModelEnvelope` populates it today.
   */
  readonly sessionId?: string | null;
}

/**
 * The last-known usage snapshot observed on the wire before an abnormal exit
 * (the terminal `result` event never arrived) — DEATH-COST capture
 * (docs/EVALUATION-2026-08.md §3.6). A checkpoint-death firing that lost its
 * envelope still gets its real observed turns/tokens persisted instead of a
 * fabricated $0/0 row. Cost is never estimated from tokens (no pricing table
 * to trust), only what the CLI itself already reported.
 */
export interface PartialUsage {
  readonly modelUsed: string | null;
  readonly tokensIn: number | null;
  readonly tokensOut: number | null;
  readonly turnsObserved: number | null;
}

/** One CLI attempt's raw result: stdout, exit code, and the parsed envelope (or null). */
export interface ModelResponse {
  readonly stdout: string;
  readonly exitCode: number;
  readonly envelope: ModelEnvelope | null;
  /**
   * The CLI session id seen ON THE WIRE, independent of the envelope —
   * what makes a KILLED attempt (cap death, crash: no envelope at all)
   * resumable, so `firing.ts`'s FINISH-LINE extension can still give it a
   * bounded chance to commit or check point its work. Absent for a driver
   * with no notion of sessions.
   */
  readonly sessionId?: string | null;
  /** Set only when {@link envelope} is null and at least one assistant event
   *  streamed before the abnormal exit — see {@link PartialUsage}. */
  readonly partialUsage?: PartialUsage | null;
  /**
   * Whether THIS response actually came from a resumed CLI session
   * (docs/epics/0009-warm-sessions.md's "measurable win" telemetry signal):
   * `true` when a resume was requested and the CLI accepted it, `false` when
   * a resume was requested but failed at the CLI level and the driver fell
   * back to a cold retry ({@link isResumeFailure} in `adapters/claude-cli.ts`).
   * Absent when no resume was requested at all (an ordinary cold spawn) or
   * the driver has no notion of sessions (e.g. Ollama) — distinct from
   * `false` so telemetry never counts an untried cold spawn as a failed
   * resume attempt.
   */
  readonly resumed?: boolean;
  /**
   * Count of PreToolUse guard denials observed on the stream during this
   * attempt (Headless surfacing sweep, board web-msnqqjmd-9bx0wd) — see
   * `stream.ts`'s `guardDenialsFromEvent`. Only a streaming driver can see
   * this (it reads the per-event `tool_result` blocks the plain `-p
   * --output-format json` envelope never carries): absent for
   * {@link ClaudeCliModel} and any non-streaming driver, or one the guard
   * does not hook (Codex), `0` for a streaming attempt that saw none.
   * `GeminiCliModel` reads it off its own errored `tool_result` events.
   */
  readonly guardDenials?: number;
  /**
   * Structured guard-denial rows observed on the stream during this attempt
   * (GUARD-DENIAL telemetry, board web-msr0ug27-hj1w27) — same wire data as
   * {@link guardDenials}, just kept as the individual `{kind, target}` shape
   * instead of collapsed to a count, so a caller can persist each denial as
   * its own events row. Same absent-for-non-streaming-drivers contract as
   * {@link guardDenials}; always in wire order.
   */
  readonly guardDenialDetails?: readonly GuardDenialDetail[];
  /**
   * True when THIS attempt was killed by the driver's own wall-clock cap
   * (THIRD CAP — `adapters/claude-cli.ts`'s `DEFAULT_CLI_TIMEOUT_MS` /
   * `timeoutMs`) rather than an ordinary crash or quota exhaustion: the
   * child was signal-killed after running at least as long as the
   * configured timeout. This is the failure mode that killed firings
   * envelope-less (cost 0, no METRICS) under contention before it was
   * distinguishable from a generic error. Absent/false for every ordinary exit.
   */
  readonly timedOut?: boolean;
  /**
   * What the driver itself saw, envelope or no envelope: the assistant
   * turns on the wire and its own wall clock for the attempt. The envelope's
   * `num_turns` and `duration_ms` are taken as a floor, never as the whole
   * truth: on 2026-09-30 a firing that ran fourteen minutes and 117 tool
   * calls, shipped, and cost $5.94 arrived with `num_turns: 1` and
   * `duration_ms: 2952` (the shape context compaction leaves near the end
   * of a long session); five earlier records had the same shape. Absent for
   * a driver that cannot observe the wire. `turns` is absent for a driver
   * whose wire marks no model turn (`codex-cli.ts`, `gemini-cli.ts`): it
   * reports its clock alone, and a turn count it never saw stays unknown
   * rather than becoming `0`.
   */
  readonly observed?: { readonly turns?: number; readonly elapsedMs: number };
  /**
   * The account limit this attempt ran under, in the CLI's own words
   * (`rate-limit.ts`): when a dry quota killed the attempt, this says when it
   * resets. Absent for a driver or a sign-in that is not told.
   */
  readonly rateLimit?: RateLimitReading;
}

/**
 * Per-invocation cap overrides (FINISH-LINE EXTENSION, founder policy
 * 2026-08-20): a bounded "more open tap" for one extra invocation — NOT a
 * fresh full budget. A driver whose config carries `maxTurns`/`maxBudgetUsd`
 * applies these over it for this one call; a driver with no notion of caps
 * (e.g. Ollama) ignores them.
 *
 * `effort` is this firing's own: a driver is built once for the whole flight,
 * so what one firing is routed to has to travel with its call.
 */
export interface InvokeCaps {
  readonly maxTurns?: number;
  readonly maxBudgetUsd?: number;
  readonly effort?: string;
}

/** Drives a model (cloud `claude -p` or local Ollama) for one firing. */
export interface ModelPort {
  /**
   * `resumeSessionId`, when given, asks the driver to resume that prior
   * conversation instead of cold-spawning a new one (docs/epics/0009-warm-
   * sessions.md) — optional so every existing caller/fake stays valid
   * unchanged; a driver that has no notion of sessions (e.g. Ollama) simply
   * ignores it. `caps`, when given, bounds THIS invocation tighter than the
   * driver's own config (the finish-line extension's smaller tap).
   */
  invoke(
    model: string,
    prompt: string,
    resumeSessionId?: string,
    caps?: InvokeCaps,
  ): Promise<ModelResponse>;
}

/** The result of running the per-project verification gate. */
export interface GateResult {
  readonly ok: boolean;
  readonly details?: string;
  /** Per-command results (label + pass/fail + duration) — which checks ran. */
  readonly checks?: readonly GateCheckResult[];
  /**
   * True when the failure was a CRASH (missing dependency, OOM, spawn/tool
   * error) rather than the gate command itself running and reporting a real
   * failure. A crashed gate never verified the work either way — it is not
   * evidence the commit is bad, and must not be treated like a real failure.
   */
  readonly crashed?: boolean;
  /** Milliseconds this gate waited for a cross-lane slot before running —
   *  absent when it ran unslotted (a solo flight, a landing). */
  readonly queuedMs?: number;
  /**
   * NO GATE IS NOT GREEN (2026-12-23). True when nothing went wrong only
   * because nothing was checked: the project has no gate command, or only a
   * setup step such as an install. `ok` stays true, since there is no failure
   * to revert for, but nobody may call the work verified.
   */
  readonly nothingChecked?: true;
}

/** The per-project verifier of record — typecheck + test + build (detected at M2). */
export interface GatePort {
  run(): Promise<GateResult>;
}

/** A commit's identifying info (for un-fakeable telemetry cross-checks). */
export interface CommitRef {
  readonly subject: string;
  readonly shortSha: string;
}

/**
 * One file's line-level diff footprint between two refs (`git diff
 * --numstat`) — the deterministic diff-size gate's input (docs/BACKLOG-999.md
 * C4, `diff-size-gate.ts`): a changed-lines threshold needs PER-FILE counts
 * to exempt mechanical paths (lockfiles, generated snapshots) from the
 * review-burden total, which {@link VcsPort.changedFiles} (path-only) can't
 * supply. A binary file's insertions/deletions are 0 (git never reports a
 * line count for binary content) — its path still rides through for
 * mechanical classification.
 */
export interface DiffFileStat {
  readonly path: string;
  readonly insertions: number;
  readonly deletions: number;
}

/**
 * Version control — always additive and safety-branch aware. `revertLast` adds a
 * revert commit (never `reset --hard`); it undoes a firing whose commit failed
 * the gate while keeping history intact (MASTER-PLAN §7).
 */
export interface VcsPort {
  head(): Promise<string>;
  lastCommit(): Promise<CommitRef | null>;
  /**
   * True when `sha` names a commit that is reachable from `headAfter` but
   * NOT reachable from `headBefore` — one of the NEW commits THIS firing
   * itself produced, not merely any commit ever committed to the repo (GATE
   * HOLE 5, board web-mtb8hgj2-xhang0). A plain existence check is true for
   * any commit in the repo's entire history, which lets a hallucinated or
   * stale self-reported sha pass as "verified".
   */
  commitInFiringRange(sha: string, headBefore: string, headAfter: string): Promise<boolean>;
  /**
   * Repo-relative paths whose content differs between `fromRef` and `toRef`
   * (`git diff --name-only`) — the NET change a firing left in history, which
   * becomes `FiringRecord.filesTouched` → the exporter's `autopilot.files`
   * span attribute (epic 0015's D4 file lens). `[]` when either ref is the
   * unborn-HEAD sentinel `''` or the diff fails — the record honestly omits
   * the field rather than fabricating paths.
   */
  changedFiles(fromRef: string, toRef: string): Promise<readonly string[]>;
  /**
   * Per-file insertions/deletions between two refs — the deterministic
   * diff-size gate's input (docs/BACKLOG-999.md C4, `diff-size-gate.ts`).
   * Optional: a VcsPort that doesn't implement it simply skips the diff-size
   * check (`firing.ts`) rather than failing closed — an unsupported
   * capability is not evidence the diff is too big, the same non-punishing
   * stance {@link GateResult.crashed} already takes for a gate that couldn't
   * judge the work. `[]` on an invalid ref/non-repo path or an unborn-HEAD
   * `''` ref, same degrade-empty contract as {@link changedFiles}.
   */
  diffNumstat?(fromRef: string, toRef: string): Promise<readonly DiffFileStat[]>;
  /**
   * The unified diff between two refs, for the look at what a commit did to the
   * tests (`test-changes.ts`). Optional like {@link diffNumstat}; `''` when there
   * is none.
   */
  diffText?(fromRef: string, toRef: string): Promise<string>;
  /**
   * Set aside every uncommitted change — tracked edits and untracked files —
   * in a named stash (`git stash push --include-untracked -m <message>`),
   * leaving the tree at the last commit. Resolves true when the tree is
   * clean afterwards. Optional: without it, a firing that leaves changes
   * beside its commit stays unverified, as it always did.
   */
  stashLeftovers?(message: string): Promise<boolean>;
  /**
   * Additively revert commit(s) via `git revert` (never `reset --hard`). With
   * no `sinceRef`, reverts only HEAD (RemediatingGate's own autoformat
   * commit). With `sinceRef`, reverts the FULL range `sinceRef..HEAD` — a
   * firing's own model attempt can make more than one commit before the gate
   * judges it, and reverting only the tip would leave the earlier commit(s)
   * from that same firing un-reverted (GATE HOLE 3, board
   * web-mtb8hghd-72z52z).
   *
   * `reason`, when given, is appended to the revert commit's message in place
   * of `git revert --no-edit`'s bare default ("This reverts commit <sha>.") —
   * firing.ts passes the gate's own failure detail, so a reverted commit's
   * history actually says why instead of leaving the next reader (or the next
   * reland attempt) to rediscover it from scratch.
   */
  revertLast(sinceRef?: string, reason?: string): Promise<void>;
  /** Any uncommitted changes in the working tree (staged or not)? */
  isDirty(): Promise<boolean>;
  /**
   * Repo-relative paths with uncommitted changes (staged or not) right now
   * (`git status --porcelain`, parsed). Lets a caller diff "before" against
   * "after" a specific operation to isolate exactly what THAT operation
   * touched — RemediatingGate uses this to tell the fixer's own edits apart
   * from any unrelated WIP already sitting in the same working tree (RITUAL
   * SWEEP fix, board ap-mtm4qzty-1: a whole-tree `commitAll` swept up a
   * concurrent process's in-flight edit and mislabeled it under the
   * autoformat commit).
   */
  dirtyPaths(): Promise<readonly string[]>;
  /** Stage everything and commit — the WIP-checkpoint "pack up" move. */
  commitAll(message: string): Promise<void>;
  /**
   * Stage and commit ONLY the given paths — the scoped-ritual primitive
   * (RITUAL SWEEP fix): commits scoped to a known set of paths never touch
   * unrelated working-tree state. Returns false (no commit) when the paths
   * hold no changes.
   */
  commitPaths(paths: readonly string[], message: string): Promise<boolean>;
}

/** The diff a firing left, identified by the refs `firing.ts` already holds. */
export interface CommitReviewRequest {
  readonly headBefore: string;
  readonly headAfter: string;
  readonly subject: string | null;
}

export interface CommitReviewFinding {
  readonly severity: Severity;
  readonly file: string | null;
  readonly problem: string;
}

/**
 * What the commit-time review (docs/BACKLOG-999.md C5) left on the firing
 * record. `skipped` always says why, so an absent verdict is never mistaken
 * for a clean one.
 */
export type CommitReview =
  | {
      readonly status: 'reviewed';
      readonly model: string;
      /** The review call's own spend — kept apart from the firing's cost. */
      readonly costUsd: number | null;
      readonly findings: readonly CommitReviewFinding[];
    }
  | {
      readonly status: 'skipped';
      readonly reason: string;
      /** What a call that gave no usable review still cost. Absent when no call
       *  was made, or when it named no price. */
      readonly costUsd?: number;
    };

/**
 * Commit-time independent review — an optional firing capability: without
 * one, the firing simply isn't reviewed. The shipped implementation is
 * `commit-review.ts`'s `ModelCommitReviewer`.
 */
export interface CommitReviewPort {
  review(request: CommitReviewRequest): Promise<CommitReview>;
}

/** Persistence boundary — the SQLite adapter implements this. */
export interface StorePort {
  recordFiring(record: FiringRecord): void | Promise<void>;
}

/** Injectable clock so time-dependent behavior is deterministic in tests. */
export interface ClockPort {
  nowEpochSec(): number;
  nowIso(): string;
}

/**
 * Cost semantics v3 (docs/epics/0013-cost-semantics-v3.md) — the impure half
 * of the "MACHINE-WIDE 30d equiv" denominator: scans `dirs` (recursively, for
 * `*.jsonl` transcripts) and sums their trailing-window list-price cost,
 * deduplicated by message id (`usage-pool.ts`). `null` when NOT ONE of
 * `dirs` was readable at all — distinct from a readable-but-zero-usage pool,
 * which resolves to a real `0` (see `usage-pool-scan.ts`'s
 * `UsagePoolScanResult.totalUsd` contract, which this wraps).
 */
export interface UsagePoolPort {
  scanListPriceUsd(dirs: readonly string[], nowMs: number): Promise<number | null>;
}
