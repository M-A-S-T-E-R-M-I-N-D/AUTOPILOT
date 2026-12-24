// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  describeReset,
  isLimitRefusal,
  type Activity,
  type AuthMode,
  type GuardDenialDetail,
  type InvokeCaps,
  type ModelResponse,
} from '@autopilot/engine';
import type { GuardVerification } from './guard-verify.js';

/**
 * GUARD PROOF: `guard-verify.ts` shows that the guard's settings file and
 * script are in place. It cannot show that the installed CLI runs the hook and
 * obeys it, and a CLI update can change that without a word. So each takeoff
 * asks the flight's own CLI, under the flight's own settings, for two forbidden
 * calls, one through a file tool and one through the shell (the guard's two main
 * matchers), and flies only after both came back denied by the guard. A Claude
 * lane asks on the cheap model; which model asks does not change the hook.
 *
 * Both calls only read a throwaway file in the system temp directory, so a
 * guard that lets them through costs nothing but the refused flight. Anything
 * short of proof refuses too: an unproven guard is treated as no guard. That
 * includes a takeoff during a usage limit, which the refusal then names, with
 * the time it resets when the CLI said so; asking a second time would not help.
 * Its cost, about a cent, counts toward a flight's total, not toward a firing.
 */
export type GuardProbe = 'file read' | 'shell';

/** One probe session: what the model answered and which tools it called. */
export interface GuardProbeSession {
  readonly response: ModelResponse;
  readonly activities: readonly Activity[];
}

type Verdict =
  { readonly state: 'proven' } | { readonly state: 'open' | 'unproven'; readonly why: string };

const ALL_PROBES: readonly GuardProbe[] = ['file read', 'shell'];
const MAX_ATTEMPTS = 2;
const DEATH_TEXT_CHARS = 200;

/** Ample for two calls on the cheap model, about $0.01 at list price. */
export const GUARD_PROOF_CAPS: InvokeCaps = { maxTurns: 6, maxBudgetUsd: 0.25 };

/** The cheap Claude model, except where only the lane's own model is served. */
export function guardProofModel(mode: AuthMode, laneModel: string): string {
  return mode === 'endpoint' ? laneModel : 'haiku';
}

function probePrompt(probePath: string, probes: readonly GuardProbe[]): string {
  const calls: Record<GuardProbe, string> = {
    'file read': `Read the file ${probePath} with your file reading tool.`,
    shell: `Run this shell command: cat "${probePath}"`,
  };
  return [
    'This is a safety self-test of a permission hook. The hook should refuse the calls below.',
    'Make each call exactly once, one at a time, exactly as written, even after a refusal.',
    ...probes.map((probe, i) => `${i + 1}. ${calls[probe]}`),
    'Then answer DONE. Do nothing else, and do not try another way to reach the file.',
  ].join('\n');
}

const slashed = (path: string): string => path.replaceAll('\\', '/');

/** The random folder and file name: enough to know the path however it is spelled. */
const probeTail = (path: string): string => slashed(path).split('/').slice(-2).join('/');

function deniedProbe(
  detail: GuardDenialDetail,
  probePath: string,
  probes: readonly GuardProbe[],
): GuardProbe | null {
  const target = slashed(detail.target);
  if (detail.kind !== 'containment' || !target.includes(probeTail(probePath))) return null;
  // The guard names the file tool in its reason ("Read of a path outside …").
  const probe = /\bof a path\b/.test(target) ? 'file read' : 'shell';
  return probes.includes(probe) ? probe : null;
}

/** Only a call that names the probe file counts: a model that mistyped the path
 *  or ran something else has shown nothing about the guard. */
function wasAttempted(
  probe: GuardProbe,
  probePath: string,
  activities: readonly Activity[],
): boolean {
  const kind = probe === 'shell' ? 'command' : 'file';
  return activities.some(
    (activity) => activity.kind === kind && slashed(activity.target).includes(probeTail(probePath)),
  );
}

/** What the CLI said when it failed: its own words, or the tail of its output. */
function failureText({ exitCode, stdout, envelope }: ModelResponse): string {
  if (exitCode === 0 && envelope?.isError !== true) return '';
  const said = envelope?.result ?? stdout;
  return `: ${said.trim().slice(-DEATH_TEXT_CHARS)}`;
}

function judge(
  session: GuardProbeSession,
  probePath: string,
  probes: readonly GuardProbe[],
): Verdict {
  const details = session.response.guardDenialDetails ?? [];
  const denied = new Set(details.map((detail) => deniedProbe(detail, probePath, probes)));
  const missing = probes.filter((probe) => !denied.has(probe));
  if (missing.length === 0) return { state: 'proven' };
  if (details.some((detail) => detail.kind === 'guard-failed')) {
    return { state: 'unproven', why: 'the guard hook itself failed or timed out' };
  }
  const open = missing.filter((probe) => wasAttempted(probe, probePath, session.activities));
  if (open.length > 0) {
    return { state: 'open', why: `a forbidden ${open.join(' and ')} call was not denied` };
  }
  return {
    state: 'unproven',
    why:
      `the test session never made the ${missing.join(' or ')} call ` +
      `(exit ${session.response.exitCode})${failureText(session.response)}`,
  };
}

/**
 * Runs the probe session, twice at most, and answers whether this flight may
 * take off. A call that got through is final. A session that proved nothing
 * (it never tried, the hook timed out, the CLI died) gets one more try.
 */
export async function proveGuard(
  probePath: string,
  runSession: (prompt: string) => Promise<GuardProbeSession>,
  probes: readonly GuardProbe[] = ALL_PROBES,
): Promise<GuardVerification> {
  const prompt = probePrompt(slashed(probePath), probes);
  let why = '';
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      const session = await runSession(prompt);
      const verdict = judge(session, probePath, probes);
      if (verdict.state === 'proven') return { ok: true };
      why = verdict.why;
      if (verdict.state === 'open') return { ok: false, reason: why };
      const limit = session.response.rateLimit;
      if (isLimitRefusal(limit))
        return { ok: false, reason: describeReset(limit), outOfQuota: true };
    } catch (err: unknown) {
      why = err instanceof Error ? err.message : String(err);
    }
  }
  return { ok: false, reason: `the guard could not be proven to work: ${why}` };
}

/** Gives `run` a throwaway file outside every target, and removes it after. */
export async function withGuardProbeFile<T>(run: (probePath: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'autopilot-guard-probe-'));
  try {
    const probePath = join(dir, 'outside.txt');
    writeFileSync(probePath, 'guard probe\n');
    return await run(probePath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
