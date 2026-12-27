// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import {
  AUTONOMY_CAPS,
  AUTONOMY_OFF,
  CALL_CAP_USD,
  EMPTY_LEDGER,
  MAX_RECORDS,
  mayAsk,
  parseAutonomyRequest,
  parseAutonomySettings,
  parseLedger,
  scoreOf,
  spentLastDay,
  withRecords,
  withReservedCall,
  withSettledCall,
  type AutonomyLedger,
  type PersonAnswer,
  type Recommendation,
} from '../../src/flight/autonomy.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 10 * DAY;
const ON = { mode: 'recommend', consentedAt: 5, caps: AUTONOMY_CAPS } as const;

const record = (over: Partial<Recommendation> = {}): Recommendation => ({
  taskId: 't',
  projectId: 'p',
  verdict: 'approve',
  basis: 'model',
  why: 'Small and clear.',
  model: 'm',
  ruleVersion: 'recommend-1',
  textHash: 'h',
  at: 1,
  ...over,
});
const asked = (count: number, usd: number, at = NOW): AutonomyLedger => ({
  calls: Array.from({ length: count }, () => ({ at, usd })),
  records: [],
});

describe('parseAutonomySettings', () => {
  it('reads back a whole, consented choice', () => {
    expect(parseAutonomySettings(JSON.parse(JSON.stringify(ON)))).toEqual(ON);
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['a list', [ON]],
    ['a word', 'recommend'],
    ['no consent', { ...ON, consentedAt: null }],
    ['a consent that is not a time', { ...ON, consentedAt: 'yes' }],
    ['no caps', { mode: 'recommend', consentedAt: 5 }],
    ['a cap that is not a number', { ...ON, caps: { callsPerDay: '20', usdPerDay: 1 } }],
    ['a cap below zero', { ...ON, caps: { callsPerDay: 20, usdPerDay: -1 } }],
    ['a mode that decides by itself', { ...ON, mode: 'decide' }],
    ['a mode named auto', { ...ON, mode: 'auto' }],
  ])('is off for %s', (_name, raw) => {
    expect(parseAutonomySettings(raw)).toEqual(AUTONOMY_OFF);
  });

  it('never allows more than the release does, and keeps a smaller agreed cap', () => {
    const caps = { callsPerDay: 9999, usdPerDay: 0.5 };
    expect(parseAutonomySettings({ ...ON, caps }).caps).toEqual({
      callsPerDay: AUTONOMY_CAPS.callsPerDay,
      usdPerDay: 0.5,
    });
  });
});

describe('parseAutonomyRequest', () => {
  it('turns on only with an explicit consent, stamped with its time and caps', () => {
    for (const consent of [undefined, false, 'true', 1]) {
      expect(parseAutonomyRequest({ mode: 'recommend', consent }, AUTONOMY_OFF, NOW).ok).toBe(
        false,
      );
    }
    expect(parseAutonomyRequest({ mode: 'recommend', consent: true }, AUTONOMY_OFF, NOW)).toEqual({
      ok: true,
      settings: { ...ON, consentedAt: NOW },
    });
  });

  it('forgets the consent when it is turned off', () => {
    expect(parseAutonomyRequest({ mode: 'off' }, ON, NOW)).toEqual({
      ok: true,
      settings: AUTONOMY_OFF,
    });
  });

  it.each([undefined, null, [], 'off', {}, { mode: 'auto', consent: true }, { mode: 'decide' }])(
    'refuses %j',
    (raw) => {
      expect(parseAutonomyRequest(raw, ON, NOW).ok).toBe(false);
    },
  );
});

describe('the ledger', () => {
  it('refuses a file from which the spending cannot be told', () => {
    for (const raw of [null, [], {}, { calls: [] }, { calls: [{ at: 1 }], records: [] }]) {
      expect(parseLedger(raw)).toBeNull();
    }
  });

  it('drops a record it cannot read and keeps the rest', () => {
    const good = record();
    const bad = { ...good, verdict: 'merge' };
    expect(parseLedger({ calls: [], records: [bad, good, 7] })?.records).toEqual([good]);
  });

  it('counts the last 24 hours, and a call from the future too', () => {
    const ledger = {
      ...EMPTY_LEDGER,
      calls: [
        { at: NOW - DAY, usd: 1 },
        { at: NOW - DAY + 1, usd: 0.25 },
        { at: NOW + DAY, usd: 0.5 },
      ],
    };
    expect(spentLastDay(ledger, NOW)).toEqual({ calls: 2, usd: 0.75 });
  });

  it('stops at the number of questions, however cheap they were', () => {
    expect(mayAsk(asked(AUTONOMY_CAPS.callsPerDay - 1, 0), AUTONOMY_CAPS, NOW)).toBe(true);
    expect(mayAsk(asked(AUTONOMY_CAPS.callsPerDay, 0), AUTONOMY_CAPS, NOW)).toBe(false);
  });

  it('stops when one more question at full price would pass the dollar cap', () => {
    expect(mayAsk(asked(1, AUTONOMY_CAPS.usdPerDay - CALL_CAP_USD), AUTONOMY_CAPS, NOW)).toBe(true);
    expect(mayAsk(asked(1, AUTONOMY_CAPS.usdPerDay - 0.04), AUTONOMY_CAPS, NOW)).toBe(false);
  });

  it('counts a question at its full price until the dollars of the day are gone', () => {
    let ledger = EMPTY_LEDGER;
    while (mayAsk(ledger, AUTONOMY_CAPS, NOW)) ledger = withReservedCall(ledger, NOW);
    expect(ledger.calls).toHaveLength(Math.round(AUTONOMY_CAPS.usdPerDay / CALL_CAP_USD));
  });

  it('books a question at full price until it reports its own', () => {
    const reserved = withReservedCall(asked(1, 0.01), NOW);
    expect(reserved.calls.at(-1)).toEqual({ at: NOW, usd: CALL_CAP_USD });
    expect(withSettledCall(reserved, NOW, 0.002).calls.at(-1)?.usd).toBe(0.002);
    for (const unknown of [null, Number.NaN, -1]) {
      expect(withSettledCall(reserved, NOW, unknown)).toEqual(reserved);
    }
  });

  it('settles its own question when another was booked after it', () => {
    const both = withReservedCall(withReservedCall(EMPTY_LEDGER, NOW), NOW + 5);
    expect(withSettledCall(both, NOW, 0.01).calls).toEqual([
      { at: NOW, usd: 0.01 },
      { at: NOW + 5, usd: CALL_CAP_USD },
    ]);
  });

  it('replaces a recommendation on the same proposal, unless the person answered it', () => {
    const old = record({ taskId: 'a', at: 1 });
    const fresh = record({ taskId: 'a', at: 2 });
    const ledger = { ...EMPTY_LEDGER, records: [old, record({ taskId: 'b' })] };
    expect(withRecords(ledger, [fresh]).records.map((r) => [r.taskId, r.at])).toEqual([
      ['b', 1],
      ['a', 2],
    ]);
    expect(withRecords(ledger, [fresh], (r) => r.taskId === 'a').records).toHaveLength(3);
  });

  it('keeps a bounded number of records, the newest ones', () => {
    const many = Array.from({ length: MAX_RECORDS + 3 }, (_, i) => record({ taskId: `t${i}` }));
    const { records } = withRecords(EMPTY_LEDGER, many);
    expect(records).toHaveLength(MAX_RECORDS);
    expect(records.at(-1)?.taskId).toBe(`t${MAX_RECORDS + 2}`);
  });
});

describe('scoreOf', () => {
  it('counts answered opinions only, and an opinion agrees when the answer was the same', () => {
    const answers: Record<string, PersonAnswer | null> = {
      a: 'approved',
      b: 'rejected',
      c: 'rejected',
      d: null,
      e: 'approved',
    };
    const records = [
      record({ taskId: 'a' }),
      record({ taskId: 'b' }),
      record({ taskId: 'c', verdict: 'defer' }),
      record({ taskId: 'd' }),
      record({ taskId: 'e', verdict: 'leave' }),
    ];
    expect(scoreOf(records, ({ taskId }) => answers[taskId] ?? null)).toEqual({
      answered: 3,
      agreed: 2,
      wrongApprovals: 1,
      left: 1,
    });
  });
});
