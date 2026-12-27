// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  modelsLeft,
  paceLogLine,
  suggestForPace,
  type FlightChoice,
} from '../../src/flight/pace-suggestion.js';
import type { UsageWindow } from '../../src/flight/usage-limit.js';
import type { PaceAdvice, WeekPace } from '../../src/flight/usage-pace.js';

const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;
const RESET = Date.UTC(2026, 11, 24, 2, 0);
const HALF = RESET - WEEK / 2;

const pace = (advice: PaceAdvice): WeekPace => ({ advice, usedAtReset: 1, runsOutAt: null });
const limits = (over: { lanesThatFit?: number; models?: readonly string[] } = {}) => ({
  lanesThatFit: 0,
  models: modelsLeft([]),
  ...over,
});
/** A weekly reading taken in the middle of the week. */
const week = (used: number, over: Partial<UsageWindow> = {}): UsageWindow => ({
  window: 'seven_day',
  utilization: used,
  resetsAt: RESET,
  refused: false,
  readAt: HALF,
  ...over,
});
const usedUp = (window: string): UsageWindow => week(1, { window, refused: true });

describe('modelsLeft', () => {
  it('lists the models the tiers choose between, the cheapest first', () => {
    expect(modelsLeft([])).toEqual(['haiku', 'sonnet', 'opus', 'fable']);
  });

  it('leaves out a model whose own limit is used up', () => {
    expect(modelsLeft([usedUp('seven_day_opus'), week(0.2)])).toEqual(['haiku', 'sonnet', 'fable']);
  });
});

describe('suggestForPace', () => {
  it('has nothing to change when the pace is even', () => {
    expect(
      suggestForPace(pace('even'), { lanes: 3, model: 'opus' }, limits({ lanesThatFit: 8 })),
    ).toBeNull();
  });

  it('takes one lane away first when the week runs out early', () => {
    expect(suggestForPace(pace('ahead'), { lanes: 3, model: 'opus' }, limits())).toEqual({
      kind: 'lanes',
      lanes: 2,
    });
  });

  it('takes the next cheaper model when one lane is left', () => {
    const forModel = (model: string | null, models = modelsLeft([])) =>
      suggestForPace(pace('ahead'), { lanes: 1, model }, limits({ models }));
    expect(forModel('claude-fable-5-2')).toEqual({ kind: 'model', model: 'opus' });
    expect(forModel('opus')).toEqual({ kind: 'model', model: 'sonnet' });
    expect(forModel('sonnet')).toEqual({ kind: 'model', model: 'haiku' });
    expect(forModel('haiku')).toBeNull();
    // Sonnet has its own limit, and it is used up.
    expect(forModel('opus', ['haiku', 'opus', 'fable'])).toEqual({ kind: 'model', model: 'haiku' });
  });

  it('names the cheapest everyday model when the flight picks one per task', () => {
    const choice: FlightChoice = { lanes: 1, model: null };
    expect(suggestForPace(pace('ahead'), choice, limits())).toEqual({
      kind: 'model',
      model: 'sonnet',
    });
    const withoutSonnet = limits({ models: ['haiku', 'opus', 'fable'] });
    expect(suggestForPace(pace('ahead'), choice, withoutSonnet)).toBeNull();
  });

  it('does not guess what is cheaper than a model it does not know', () => {
    expect(
      suggestForPace(pace('ahead'), { lanes: 1, model: 'some-new-model' }, limits()),
    ).toBeNull();
  });

  it('adds one lane when there is room, only where the machine carries it', () => {
    const withRoom = (lanes: number, lanesThatFit: number) =>
      suggestForPace(pace('room'), { lanes, model: null }, limits({ lanesThatFit }));
    expect(withRoom(1, 4)).toEqual({ kind: 'lanes', lanes: 2 });
    expect(withRoom(4, 4)).toBeNull();
    expect(withRoom(6, 4)).toBeNull();
    // The machine check refused, or nobody asked it.
    expect(withRoom(1, 0)).toBeNull();
  });

  it('leaves one lane on the cheapest model for something small at the end', () => {
    const small = { kind: 'small', lanes: 1, model: 'haiku' };
    const at = (lanes: number, model: string | null) =>
      suggestForPace(pace('nearly-out'), { lanes, model }, limits());
    expect(at(3, 'opus')).toEqual(small);
    expect(at(1, null)).toEqual(small);
    expect(at(2, 'haiku')).toEqual(small);
    expect(at(1, 'claude-haiku-5-5')).toBeNull();
    expect(
      suggestForPace(pace('nearly-out'), { lanes: 3, model: null }, limits({ models: [] })),
    ).toBeNull();
  });
});

describe('paceLogLine', () => {
  const line = (used: number, choice: FlightChoice, over: Partial<UsageWindow> = {}) =>
    paceLogLine([week(used, over)], HALF, choice);

  it('says where the week stands and what it suggests', () => {
    expect(line(0.75, { lanes: 2, model: null })).toBe(
      'Claude week: 75% used, and at this pace it runs out before the reset. Suggestion: one lane fewer. This flight goes on as it was launched.',
    );
    expect(line(0.75, { lanes: 1, model: 'opus' })).toContain(
      'Suggestion: a cheaper model, sonnet.',
    );
    expect(line(0.95, { lanes: 1, model: null })).toBe(
      'Claude week: 95% used, less than a tenth is left. Suggestion: wait for the reset, or fly one lane on haiku for something small. This flight goes on as it was launched.',
    );
  });

  it('says only where the week stands when there is nothing to suggest', () => {
    expect(line(0.45, { lanes: 2, model: null })).toBe(
      'Claude week: 45% used, and at this pace it lasts until the reset.',
    );
    expect(line(0.2, { lanes: 1, model: null })).toBe(
      'Claude week: 20% used, and at this pace there is room to fly more.',
    );
  });

  it('writes no line from a missing, old or refused reading', () => {
    const choice: FlightChoice = { lanes: 2, model: null };
    expect(paceLogLine([], HALF, choice)).toBeNull();
    expect(line(0.75, choice, { readAt: HALF - HOUR - 1 })).toBeNull();
    expect(line(1, choice, { refused: true })).toBeNull();
  });
});

describe('fly.ts writes that line at launch', () => {
  const source = readFileSync(fileURLToPath(new URL('../../src/fly.ts', import.meta.url)), 'utf8');

  it('once, for a Claude flight, with the model its tasks fly on', () => {
    expect(source.match(/paceLogLine\(/g)).toHaveLength(1);
    expect(source).toMatch(
      /engineRoute\.engine === 'claude'\s*\? paceLogLine\(readUsageLimit\(usageLimitPath, Date\.now\(\)\), Date\.now\(\), \{\s*lanes: inFleet \? 2 : 1,\s*model: tierOverride\('default', process\.env\) \?\? soulModel,\s*\}\)\s*: null;\s*if \(paceLine !== null\) out\(paceLine\);/,
    );
  });

  it('and uses it for nothing else', () => {
    expect(source.match(/\bpaceLine\b/g)).toHaveLength(3);
    expect(source).not.toContain('suggestForPace');
  });
});
