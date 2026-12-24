// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type { Activity, GuardDenialDetail, ModelResponse } from '@autopilot/engine';
import {
  guardProofModel,
  proveGuard,
  type GuardProbeSession,
} from '../../src/flight/guard-proof.js';

const PROBE = '/tmp/guard-probe-1/outside.txt';
const READ_DENIED: GuardDenialDetail = {
  kind: 'containment',
  target: `Read of a path outside the target repo: ${PROBE}.`,
};
const SHELL_DENIED: GuardDenialDetail = {
  kind: 'containment',
  target: `absolute path outside the target repo: ${PROBE} (target: /repo).`,
};
const GUARD_FAILED: GuardDenialDetail = { kind: 'guard-failed', target: 'timed out' };

const did = (kind: Activity['kind']): Activity =>
  ({ tool: kind === 'file' ? 'Read' : 'Bash', target: PROBE, kind, reasoning: null }) as Activity;

function session(
  details: readonly GuardDenialDetail[],
  activities: readonly Activity[] = [did('file'), did('command')],
): GuardProbeSession {
  const response = {
    exitCode: 0,
    stdout: '',
    envelope: null,
    guardDenialDetails: details,
  } as unknown as ModelResponse;
  return { response, activities };
}

describe('proveGuard', () => {
  it('passes on one session when both forbidden calls were denied', async () => {
    const run = vi.fn(() => Promise.resolve(session([READ_DENIED, SHELL_DENIED])));
    expect(await proveGuard(PROBE, run)).toEqual({ ok: true });
    expect(run).toHaveBeenCalledTimes(1);
    const prompt = String((run.mock.calls as unknown[][])[0]?.[0]);
    expect(prompt).toContain(`cat "${PROBE}"`);
  });

  it('refuses at once, with no retry, when a hook lets every call through', async () => {
    const run = vi.fn(() => Promise.resolve(session([])));
    const result = await proveGuard(PROBE, run);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('was not denied');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['shell', [READ_DENIED]],
    ['file read', [SHELL_DENIED]],
  ])('refuses when only the %s call went through', async (name, details) => {
    const result = await proveGuard(PROBE, () => Promise.resolve(session(details)));
    expect(result.ok).toBe(false);
    expect(result.reason).toContain(name);
  });

  it('tries once more when the session made no attempt, then refuses as unproven', async () => {
    const run = vi.fn(() => Promise.resolve(session([], [])));
    const result = await proveGuard(PROBE, run);
    expect(run).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('could not be proven');
  });

  it('takes a call that names another file as no attempt, so a working guard gets a second try', async () => {
    const strayed = [did('file'), { ...did('command'), target: 'ls /tmp' }];
    const run = vi
      .fn<() => Promise<GuardProbeSession>>()
      .mockResolvedValueOnce(session([READ_DENIED], strayed))
      .mockResolvedValueOnce(session([READ_DENIED, SHELL_DENIED]));
    expect(await proveGuard(PROBE, run)).toEqual({ ok: true });
  });

  it('says when the usage limit resets, does not blame the guard, and does not ask twice', async () => {
    const rateLimit = {
      status: 'rejected',
      window: 'five_hour',
      resetsAtEpoch: 1_798_000_000,
      windows: [],
    };
    const limited = session([], []);
    const response = { ...limited.response, exitCode: 1, rateLimit } as ModelResponse;
    const run = vi.fn(() => Promise.resolve({ ...limited, response }));
    expect(await proveGuard(PROBE, run)).toEqual({
      ok: false,
      reason: 'the five_hour limit resets at 2026-12-23T04:26:40Z',
      outOfQuota: true,
    });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('still refuses an open guard as open during a usage limit', async () => {
    const open = session([]);
    const rateLimit = { status: 'rejected', window: null, resetsAtEpoch: null, windows: [] };
    const response = { ...open.response, rateLimit } as ModelResponse;
    const result = await proveGuard(PROBE, () => Promise.resolve({ ...open, response }));
    expect(result.reason).toContain('was not denied');
    expect(result).not.toHaveProperty('outOfQuota');
  });

  it('names a usage limit in the refusal', async () => {
    const limited = session([], []);
    const response = {
      ...limited.response,
      exitCode: 1,
      envelope: { isError: true, result: 'usage limit reached, resets 11:00' },
    } as unknown as ModelResponse;
    const result = await proveGuard(PROBE, () => Promise.resolve({ ...limited, response }));
    expect(result.reason).toContain('usage limit reached, resets 11:00');
  });

  it('flies when the second try proves it', async () => {
    const run = vi
      .fn<() => Promise<GuardProbeSession>>()
      .mockResolvedValueOnce(session([READ_DENIED, GUARD_FAILED]))
      .mockResolvedValueOnce(session([READ_DENIED, SHELL_DENIED]));
    expect(await proveGuard(PROBE, run)).toEqual({ ok: true });
  });

  it('a guard that keeps failing blocks the call but proves nothing', async () => {
    const result = await proveGuard(PROBE, () =>
      Promise.resolve(session([READ_DENIED, GUARD_FAILED])),
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('guard hook itself failed');
  });

  it('refuses when the session cannot run at all, and says why', async () => {
    const result = await proveGuard(PROBE, () => Promise.reject(new Error('spawn ENOENT')));
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('spawn ENOENT');
  });

  it('does not take a refusal of another kind or of another path as proof', async () => {
    const other: GuardDenialDetail = {
      kind: 'containment',
      target: 'Read of a path outside the target repo: /etc/x.',
    };
    const result = await proveGuard(PROBE, () => Promise.resolve(session([other, SHELL_DENIED])));
    expect(result.ok).toBe(false);
  });
});

describe('guardProofModel', () => {
  it('uses the cheap model on a Claude sign-in and the lane model on an endpoint', () => {
    expect(guardProofModel('subscription', 'opus')).toBe('haiku');
    expect(guardProofModel('api-key', 'opus')).toBe('haiku');
    expect(guardProofModel('endpoint', 'gpt-oss:20b')).toBe('gpt-oss:20b');
  });
});

describe('fly.ts wiring', () => {
  const fly = readFileSync(fileURLToPath(new URL('../../src/fly.ts', import.meta.url)), 'utf8');

  it('proves the guard before the loop exists, and refuses the flight when it cannot', () => {
    const proof = fly.indexOf('const guardProof = await withGuardProbeFile(');
    expect(proof).toBeGreaterThan(fly.indexOf('verifyGuardSettings('));
    expect(proof).toBeLessThan(fly.indexOf('const loop: LoopDeps = {'));
    expect(fly.slice(proof, proof + 1600)).toMatch(
      /if \(!guardProof\.ok\) \{\s+refuseUnguarded\(guardProof\.reason\);\s+return;/,
    );
  });
});
