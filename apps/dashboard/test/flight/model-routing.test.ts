// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  isModelSubstitution,
  modelFamily,
  budgetMultiplierForModel,
  firingBudgetForModel,
  classifyTaskModelTier,
  resolvePrimaryModelForTier,
  escalationBucket,
  isDefaultOpusArm,
  isDefaultOpusEffortArm,
  effortForRoute,
  DEFAULT_OPUS_ARM_EFFORT,
  ESCALATION_SPLIT,
  DEFAULT_OPUS_ONE_IN,
  SLICE_STREAK_ESCALATION_THRESHOLD,
} from '../../src/flight/model-routing.js';

describe('classifyTaskModelTier', () => {
  it('escalates an EPIC-SPEC task only once it is ALSO grinding (streak >= 3) — the 93%-fable lesson', () => {
    const title = 'COCKPIT 3/6 - restyle. EPIC-SPEC: docs/epics/0005-cockpit-redesign.md';
    expect(classifyTaskModelTier({ title, sliceStreak: 0 })).toBe('default');
    expect(classifyTaskModelTier({ title, sliceStreak: 2 })).toBe('default');
    expect(classifyTaskModelTier({ title, sliceStreak: 3 })).toBe('escalated');
  });

  it('escalates a task at or above the slice-streak escalation threshold', () => {
    const tier = classifyTaskModelTier({
      title: 'Keeps advancing without finishing',
      sliceStreak: SLICE_STREAK_ESCALATION_THRESHOLD,
    });
    expect(tier).toBe('escalated');
  });

  it('does not escalate a task just below the slice-streak threshold', () => {
    const tier = classifyTaskModelTier({
      title: 'Advancing but not stuck yet',
      sliceStreak: SLICE_STREAK_ESCALATION_THRESHOLD - 1,
    });
    expect(tier).toBe('default');
  });

  it('escalates a task whose title calls for an architecture decision', () => {
    const tier = classifyTaskModelTier({
      title: 'Needs an architecture call on the extraction shape',
      sliceStreak: 0,
    });
    expect(tier).toBe('escalated');
  });

  it('escalates a task whose title calls for security review', () => {
    const tier = classifyTaskModelTier({
      title: 'Auth changes need a security review before merge',
      sliceStreak: 0,
    });
    expect(tier).toBe('escalated');
  });

  it('routes a self-mined DOC-FRESHNESS finding to the mechanical tier', () => {
    const tier = classifyTaskModelTier({
      title: 'DOC-FRESHNESS: README.md may be stale — src/foo.ts changed more recently',
      sliceStreak: 0,
    });
    expect(tier).toBe('mechanical');
  });

  it('routes a self-mined CLOSED-TASK AUDIT finding to the mechanical tier', () => {
    const tier = classifyTaskModelTier({
      title: 'CLOSED-TASK AUDIT: "AP-1" DELIVERABLE no longer checks out: "adds a tooltip"',
      sliceStreak: 0,
    });
    expect(tier).toBe('mechanical');
  });

  it('defaults an ordinary build/test task to the default tier', () => {
    const tier = classifyTaskModelTier({
      title: 'Add pagination to the flight log',
      sliceStreak: 0,
    });
    expect(tier).toBe('default');
  });

  it('escalates a stuck task even when its title also carries a mechanical prefix', () => {
    const tier = classifyTaskModelTier({
      title: 'DOC-FRESHNESS: README.md may be stale — src/foo.ts changed more recently',
      sliceStreak: SLICE_STREAK_ESCALATION_THRESHOLD,
    });
    expect(tier).toBe('escalated');
  });
});

describe('resolvePrimaryModelForTier', () => {
  it('honors AUTOPILOT_MODEL as an outright override regardless of tier', () => {
    const env = { AUTOPILOT_MODEL: 'opus' } as NodeJS.ProcessEnv;
    expect(resolvePrimaryModelForTier('mechanical', env)).toBe('opus');
    expect(resolvePrimaryModelForTier('default', env)).toBe('opus');
    expect(resolvePrimaryModelForTier('escalated', env)).toBe('opus');
  });

  it('resolves the mechanical tier to haiku by default', () => {
    expect(resolvePrimaryModelForTier('mechanical', {} as NodeJS.ProcessEnv)).toBe('haiku');
  });

  it('resolves the mechanical tier via AUTOPILOT_MECHANICAL_MODEL, matching triage.ts', () => {
    const env = { AUTOPILOT_MECHANICAL_MODEL: 'local-llama' } as NodeJS.ProcessEnv;
    expect(resolvePrimaryModelForTier('mechanical', env)).toBe('local-llama');
  });

  it('resolves the default tier to sonnet', () => {
    expect(resolvePrimaryModelForTier('default', {} as NodeJS.ProcessEnv)).toBe('sonnet');
  });

  it('resolves the escalated tier to fable by default', () => {
    expect(resolvePrimaryModelForTier('escalated', {} as NodeJS.ProcessEnv)).toBe('fable');
  });

  it('resolves the escalated tier via AUTOPILOT_ESCALATED_MODEL', () => {
    const env = { AUTOPILOT_ESCALATED_MODEL: 'opus' } as NodeJS.ProcessEnv;
    expect(resolvePrimaryModelForTier('escalated', env)).toBe('opus');
  });
});

describe('budgetMultiplierForModel', () => {
  it('scales fable ~3.5x, opus ~1.7x, haiku 0.5x, unknown 1x', () => {
    expect(budgetMultiplierForModel('fable')).toBe(3.5);
    expect(budgetMultiplierForModel('claude-fable-5')).toBe(3.5);
    expect(budgetMultiplierForModel('opus')).toBe(1.7);
    expect(budgetMultiplierForModel('haiku')).toBe(0.5);
    expect(budgetMultiplierForModel('sonnet')).toBe(1);
    expect(budgetMultiplierForModel('anything-else')).toBe(1);
  });
});

describe('modelFamily / isModelSubstitution (silent-downgrade detection)', () => {
  it('maps concrete ids onto families', () => {
    expect(modelFamily('claude-fable-5')).toBe('fable');
    expect(modelFamily('claude-opus-4-8')).toBe('opus');
    expect(modelFamily('claude-sonnet-5')).toBe('sonnet');
    expect(modelFamily('haiku')).toBe('haiku');
  });

  it('flags a fable request served by opus (the drained-window downgrade)', () => {
    expect(isModelSubstitution('fable', 'claude-opus-4-8')).toBe(true);
  });

  it('does NOT flag the same family across id spellings', () => {
    expect(isModelSubstitution('fable', 'claude-fable-5')).toBe(false);
    expect(isModelSubstitution('claude-sonnet-5', 'sonnet')).toBe(false);
  });

  it('treats a missing served id as no evidence (a death before the envelope)', () => {
    expect(isModelSubstitution('fable', '')).toBe(false);
  });
});

describe('the model benchmark: Opus 5.5 against Fable 5.1 and Sonnet 5 (2026-09-25)', () => {
  const env = {} as NodeJS.ProcessEnv;
  const ids = Array.from({ length: 400 }, (_, i) => `web-task-${i}`);

  it('splits escalated tasks between Fable and Opus, about half each, stably per task', () => {
    const models = ids.map((id) => resolvePrimaryModelForTier('escalated', env, id));
    for (const [i, id] of ids.entries()) {
      expect(resolvePrimaryModelForTier('escalated', env, id)).toBe(models[i]);
      expect(ESCALATION_SPLIT).toContain(models[i]);
    }
    const opus = models.filter((m) => m === 'opus').length;
    expect(opus).toBeGreaterThan(150);
    expect(opus).toBeLessThan(250);
  });

  it('sends about one default-tier task in four to Opus, the rest to Sonnet', () => {
    const models = ids.map((id) => resolvePrimaryModelForTier('default', env, id));
    expect(new Set(models)).toEqual(new Set(['sonnet', 'opus']));
    const opus = models.filter((m) => m === 'opus').length;
    expect(opus).toBeGreaterThan(400 / DEFAULT_OPUS_ONE_IN - 45);
    expect(opus).toBeLessThan(400 / DEFAULT_OPUS_ONE_IN + 45);
    for (const id of ids) {
      expect(resolvePrimaryModelForTier('default', env, id)).toBe(
        isDefaultOpusArm(id) ? 'opus' : 'sonnet',
      );
    }
  });

  it('keeps the old single model for a caller that names no task', () => {
    expect(resolvePrimaryModelForTier('escalated', env)).toBe('fable');
    expect(resolvePrimaryModelForTier('default', env)).toBe('sonnet');
  });

  it('lets an override pin one model for a whole tier', () => {
    const pinned = {
      AUTOPILOT_ESCALATED_MODEL: 'opus',
      AUTOPILOT_DEFAULT_MODEL: 'sonnet',
    } as NodeJS.ProcessEnv;
    for (const id of ids.slice(0, 40)) {
      expect(resolvePrimaryModelForTier('escalated', pinned, id)).toBe('opus');
      expect(resolvePrimaryModelForTier('default', pinned, id)).toBe('sonnet');
    }
  });

  it('leaves the mechanical tier on Haiku', () => {
    expect(resolvePrimaryModelForTier('mechanical', env, 'x')).toBe('haiku');
  });

  it('buckets by FNV-1a: fixed answers for fixed ids', () => {
    expect(escalationBucket('')).toBe(1);
    expect([escalationBucket('a'), escalationBucket('b')]).toEqual([0, 1]);
  });
});

describe('effort per tier: default-tier Opus 5.5 at medium against the flight effort', () => {
  const ids = Array.from({ length: 400 }, (_, i) => `web-task-${i}`);

  it('flies about half the default-tier Opus tasks at medium, stably per task', () => {
    const efforts = ids.map((id) => effortForRoute('default', 'opus', id));
    expect(new Set(efforts)).toEqual(new Set([DEFAULT_OPUS_ARM_EFFORT, undefined]));
    const medium = efforts.filter((e) => e === 'medium').length;
    expect(medium).toBeGreaterThan(150);
    expect(medium).toBeLessThan(250);
    for (const [i, id] of ids.entries()) {
      expect(effortForRoute('default', 'opus', id)).toBe(efforts[i]);
      expect(efforts[i] === 'medium').toBe(isDefaultOpusEffortArm(id));
    }
  });

  it('splits the Opus-arm tasks the fixed model split picks, not only some other subset', () => {
    // The effort bit sits clear of the model split's bits, so the tasks the
    // fallback split sends to Opus still divide between the two efforts.
    const opusTasks = ids.filter((id) => isDefaultOpusArm(id));
    const medium = opusTasks.filter((id) => isDefaultOpusEffortArm(id)).length;
    expect(medium).toBeGreaterThan(opusTasks.length / 4);
    expect(medium).toBeLessThan((opusTasks.length * 3) / 4);
  });

  it('reads the model family, so a full Opus id is in the experiment too', () => {
    const arm = ids.find((id) => isDefaultOpusEffortArm(id))!;
    expect(effortForRoute('default', 'claude-opus-5-5', arm)).toBe('medium');
  });

  it('leaves every other tier and model at the flight effort', () => {
    const arm = ids.find((id) => isDefaultOpusEffortArm(id))!;
    expect(effortForRoute('escalated', 'opus', arm)).toBeUndefined();
    expect(effortForRoute('mechanical', 'opus', arm)).toBeUndefined();
    for (const model of ['sonnet', 'fable', 'haiku', 'claude-sonnet-5']) {
      expect(effortForRoute('default', model, arm)).toBeUndefined();
    }
  });
});

describe('firingBudgetForModel', () => {
  it('scales an ordinary firing with the price of its model', () => {
    expect(firingBudgetForModel(3, 'opus', false)).toBe(5.1);
    expect(firingBudgetForModel(3, 'fable', false)).toBe(10.5);
    expect(firingBudgetForModel(3, 'sonnet', false)).toBe(3);
  });

  it('never raises, or lowers, a cap the operator consented to', () => {
    for (const model of ['opus', 'fable', 'haiku', 'sonnet']) {
      expect(firingBudgetForModel(3, model, true)).toBe(3);
    }
  });
});
