// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  DEFAULT_GIVE_BACK,
  planGiveBackEnd,
  pickGiveBackWork,
  parseGiveBackSettings,
  parseGiveBackRequest,
  versionGate,
  type FlightEndFacts,
  type GiveBackSettings,
} from '../../src/flight/give-back.js';
import type { PoolIssue } from '../../src/flight/pool-client.js';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

const auto: GiveBackSettings = {
  ...DEFAULT_GIVE_BACK,
  mode: 'auto',
  every: 3,
  consentedAt: NOW - DAY,
};

const landed: FlightEndFacts = {
  exitCode: 0,
  paused: false,
  othersFlying: false,
  quotaDry: false,
  wasGiveBack: false,
};

function issue(number: number, labels: readonly string[], claims: PoolIssue['claims'] = []) {
  return {
    number,
    title: `Issue ${number}`,
    url: `https://github.com/example/repo/issues/${number}`,
    labels: ['pool: ux', ...labels],
    assignees: [],
    claims,
  } satisfies PoolIssue;
}

const claimBy = (login: string, at: number = NOW - DAY) => [
  { login, claimedAt: at, lastActivityAt: at, assigned: true, contested: false },
];

describe('parseGiveBackSettings', () => {
  it('is off until the operator says otherwise', () => {
    expect(DEFAULT_GIVE_BACK.mode).toBe('off');
    expect(DEFAULT_GIVE_BACK.consentedAt).toBeNull();
    expect(parseGiveBackSettings(undefined)).toEqual(DEFAULT_GIVE_BACK);
  });

  it.each([null, 7, 'auto', [], { mode: 'AUTO' }, { mode: 'on' }])(
    'reads %j as off, never as permission',
    (raw) => {
      expect(parseGiveBackSettings(raw).mode).toBe('off');
    },
  );

  it('reads an auto file with no recorded consent as off', () => {
    expect(parseGiveBackSettings({ mode: 'auto', every: 4, capUsd: 2 }).mode).toBe('off');
    expect(parseGiveBackSettings({ mode: 'auto', consentedAt: 'yes' }).mode).toBe('off');
  });

  it('keeps a valid file as written', () => {
    const file = { ...auto, capUsd: 2.5, flightsSince: 2 };
    expect(parseGiveBackSettings(JSON.parse(JSON.stringify(file)))).toEqual(file);
  });

  it('replaces out-of-range numbers with the defaults', () => {
    const read = parseGiveBackSettings({ ...auto, every: 0, capUsd: -1, flightsSince: -4 });
    expect(read.every).toBe(DEFAULT_GIVE_BACK.every);
    expect(read.capUsd).toBe(DEFAULT_GIVE_BACK.capUsd);
    expect(read.flightsSince).toBe(0);
  });
});

describe('parseGiveBackRequest', () => {
  it('refuses auto without explicit consent', () => {
    const r = parseGiveBackRequest({ mode: 'auto' }, DEFAULT_GIVE_BACK, NOW);
    expect(r.ok).toBe(false);
    expect(parseGiveBackRequest({ mode: 'auto', consent: 'true' }, DEFAULT_GIVE_BACK, NOW).ok).toBe(
      false,
    );
  });

  it('records when auto was consented to', () => {
    const r = parseGiveBackRequest(
      { mode: 'auto', consent: true, every: 5, capUsd: 2 },
      DEFAULT_GIVE_BACK,
      NOW,
    );
    expect(r).toMatchObject({
      ok: true,
      settings: { mode: 'auto', every: 5, capUsd: 2, consentedAt: NOW, flightsSince: 0 },
    });
  });

  it('asks for consent again when auto would spend more than was agreed', () => {
    const raised = parseGiveBackRequest({ mode: 'auto', capUsd: 99 }, auto, NOW);
    const oftener = parseGiveBackRequest({ mode: 'auto', every: 1 }, auto, NOW);
    expect([raised.ok, oftener.ok]).toEqual([false, false]);
    expect(parseGiveBackRequest({ mode: 'auto', every: 50, capUsd: 2 }, auto, NOW).ok).toBe(true);
  });

  it('drops the consent when auto is turned off, so turning it on asks again', () => {
    const off = parseGiveBackRequest({ mode: 'off' }, auto, NOW);
    expect(off).toMatchObject({ ok: true, settings: { mode: 'off', consentedAt: null } });
    const suggest = parseGiveBackRequest({ mode: 'suggest' }, auto, NOW);
    expect(suggest).toMatchObject({ ok: true, settings: { mode: 'suggest', consentedAt: null } });
  });

  it.each([
    {},
    { mode: 'always' },
    { mode: 'suggest', every: 0 },
    { mode: 'suggest', every: 2.5 },
    { mode: 'suggest', every: 101 },
    { mode: 'suggest', capUsd: 0.1 },
    { mode: 'suggest', capUsd: 26 },
    { mode: 'suggest', capUsd: '3' },
    null,
  ])('refuses %j and says why', (raw) => {
    const r = parseGiveBackRequest(raw, DEFAULT_GIVE_BACK, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
  });
});

describe('versionGate', () => {
  it('passes only a checkout known to be on the newest release', () => {
    const base = { current: '0.59.0', checkedAt: NOW };
    expect(versionGate({ ...base, latest: '0.59.0', updateAvailable: false })).toBe('current');
    expect(versionGate({ ...base, latest: '0.60.0', updateAvailable: true })).toBe('outdated');
    expect(versionGate({ ...base, updateAvailable: false })).toBe('unknown');
  });
});

describe('planGiveBackEnd', () => {
  it('counts landed flights and flies on the Nth', () => {
    expect(planGiveBackEnd({ ...auto, flightsSince: 0 }, landed)).toEqual({
      action: 'count',
      flightsSince: 1,
    });
    expect(planGiveBackEnd({ ...auto, flightsSince: 2 }, landed)).toEqual({
      action: 'fly',
      flightsSince: 3,
    });
  });

  it('stays due after an attempt that could not fly, without counting past the turn', () => {
    expect(planGiveBackEnd({ ...auto, flightsSince: 3 }, landed)).toEqual({
      action: 'fly',
      flightsSince: 3,
    });
  });

  it.each([
    ['off', { ...auto, mode: 'off' as const }, landed],
    ['suggest only', { ...auto, mode: 'suggest' as const }, landed],
    ['no consent', { ...auto, consentedAt: null }, landed],
    ['stopped or crashed', auto, { ...landed, exitCode: null }],
    ['failed', auto, { ...landed, exitCode: 1 }],
    ['paused', auto, { ...landed, paused: true }],
    ['a sibling still flying', auto, { ...landed, othersFlying: true }],
    ['its own flight', auto, { ...landed, wasGiveBack: true }],
  ])('does nothing: %s', (_why, settings, end) => {
    expect(planGiveBackEnd({ ...settings, flightsSince: 2 }, end)).toEqual({ action: 'ignore' });
  });

  it('counts but never flies on a quota that just ran dry', () => {
    expect(planGiveBackEnd({ ...auto, flightsSince: 2 }, { ...landed, quotaDry: true })).toEqual({
      action: 'count',
      flightsSince: 3,
    });
  });
});

describe('pickGiveBackWork', () => {
  const pick = (
    issues: readonly PoolIssue[],
    by: 'operator' | 'auto' = 'operator',
    board: Record<string, string> = {},
    flownIssues: readonly number[] = [],
  ) =>
    pickGiveBackWork({
      issues,
      viewer: 'me',
      by,
      flownIssues,
      boardSlot: (n) => board[n] ?? 'absent',
      now: NOW,
    });

  it('offers the longest-waiting free issue', () => {
    expect(pick([issue(9, []), issue(4, []), issue(7, [])])).toMatchObject({
      kind: 'claim',
      issue: { number: 4 },
    });
  });

  it('on its own takes only what the maintainer opened to fleets', () => {
    expect(pick([issue(4, []), issue(9, ['Agent-OK'])], 'auto')).toMatchObject({
      kind: 'claim',
      issue: { number: 9 },
    });
    expect(pick([issue(4, [])], 'auto')).toEqual({ kind: 'none', reason: 'nothing-open' });
  });

  it('never offers work reserved for people', () => {
    expect(pick([issue(4, ['good first issue'])])).toEqual({
      kind: 'none',
      reason: 'nothing-open',
    });
    expect(pick([issue(4, ['good first issue', 'agent-ok'])])).toMatchObject({ kind: 'claim' });
  });

  it('never contests a live claim, nor takes a declined or held issue', () => {
    expect(
      pick([issue(1, [], claimBy('other')), issue(2, ['declined']), issue(3, ['status: blocked'])]),
    ).toEqual({ kind: 'none', reason: 'nothing-open' });
  });

  it.each(['queued', 'in_progress'])('goes on with its own %s claim before a new one', (status) => {
    for (const by of ['operator', 'auto'] as const) {
      expect(
        pick([issue(2, ['agent-ok']), issue(8, ['agent-ok'], claimBy('me'))], by, { 8: status }),
      ).toMatchObject({ kind: 'resume', issue: { number: 8 } });
    }
  });

  it('takes nothing new while finished work waits to be delivered', () => {
    expect(pick([issue(2, []), issue(8, [], claimBy('me'))], 'operator', { 8: 'done' })).toEqual({
      kind: 'none',
      reason: 'awaiting-delivery',
      number: 8,
    });
  });

  it('is not held up by a claim that has no task on this board', () => {
    expect(pick([issue(2, []), issue(8, [], claimBy('me'))])).toMatchObject({
      kind: 'claim',
      issue: { number: 2 },
    });
  });

  describe('on its own, one contribution at a time', () => {
    const waits = { kind: 'none', reason: 'awaiting-delivery', number: 8 };
    const free = issue(2, ['agent-ok']);

    it('waits for the operator after flying an issue, though its task stays open', () => {
      const flown = issue(8, ['agent-ok'], claimBy('me'));
      expect(pick([free, flown], 'auto', { 8: 'queued' }, [8])).toEqual(waits);
      expect(pick([free, flown], 'operator', { 8: 'queued' }, [8])).toMatchObject({
        kind: 'resume',
      });
      expect(pick([free], 'auto', {}, [8])).toMatchObject({ kind: 'claim', issue: { number: 2 } });
    });

    it('remembers every issue it flew, also after a claim went quiet', () => {
      const first = issue(8, ['agent-ok'], claimBy('me'));
      expect(pick([free, first], 'auto', { 8: 'queued' }, [8, 9])).toEqual(waits);
      expect(pick([issue(8, ['agent-ok'])], 'auto', { 8: 'queued' }, [8, 9])).toEqual({
        kind: 'none',
        reason: 'nothing-open',
      });
    });

    it('leaves a quiet claim of somebody else for a person to release', () => {
      const quiet = issue(
        2,
        ['agent-ok'],
        [
          {
            login: 'other',
            claimedAt: NOW - 60 * 86_400_000,
            assigned: false,
            lastActivityAt: NOW - 60 * 86_400_000,
            contested: false,
          },
        ],
      );
      expect(pick([quiet], 'operator')).toMatchObject({ kind: 'claim' });
      expect(pick([quiet], 'auto')).toEqual({ kind: 'none', reason: 'nothing-open' });
    });

    it.each([
      ['a claim made by hand without agent-ok', [], 'queued'],
      ['a claim the board could not take', ['agent-ok'], 'elsewhere'],
      ['a claim with no task here', ['agent-ok'], 'absent'],
      ['a claim put aside', ['agent-ok'], 'deferred'],
    ] as const)('neither flies nor claims past %s', (_why, labels, slot) => {
      expect(pick([free, issue(8, labels, claimBy('me'))], 'auto', { 8: slot })).toEqual(waits);
    });
  });

  it.each(['elsewhere', 'done', 'deferred', 'needs_approval', 'in_progress'])(
    'never claims an issue whose task is %s: no flight could follow',
    (slot) => {
      expect(pick([issue(2, [])], 'operator', { 2: slot })).toEqual({
        kind: 'none',
        reason: 'nothing-open',
      });
    },
  );

  it('never claims an issue whose title no flight may take', () => {
    expect(pick([{ ...issue(2, []), title: 'Operator console crashes' }])).toEqual({
      kind: 'none',
      reason: 'nothing-open',
    });
  });
});
