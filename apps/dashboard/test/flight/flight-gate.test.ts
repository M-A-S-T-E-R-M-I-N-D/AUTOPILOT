// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GateSpec } from '@autopilot/onboarding';
import { migrate, openStore } from '@autopilot/store';
import {
  asPublished,
  flightGateSpec,
  publishedPlanOf,
  storedGateOf,
} from '../../src/flight/flight-gate.js';

const cmd = (...args: string[]) => ({ bin: 'cargo', args, label: `cargo ${args.join(' ')}` });

const DETECTED: GateSpec = {
  ecosystem: 'rust',
  typecheck: cmd('check', '--workspace'),
  test: cmd('test', '--workspace'),
  testImpacted: cmd('test', '--impacted'),
};
const NARROW: GateSpec = {
  ecosystem: 'rust',
  test: cmd('test', '-p', 'beats'),
  testImpacted: cmd('test', '--impacted'),
};

describe('flightGateSpec', () => {
  it('a plan a person published is what the firing runs', () => {
    const spec = flightGateSpec(JSON.stringify(asPublished(NARROW)), DETECTED);
    expect(spec.test).toEqual(NARROW.test);
    expect(spec.typecheck).toBeUndefined();
  });

  it('a project nobody edited is detected afresh, as before', () => {
    expect(flightGateSpec(JSON.stringify(NARROW), DETECTED)).toBe(DETECTED);
    expect(flightGateSpec(null, DETECTED)).toBe(DETECTED);
    expect(flightGateSpec('{broken', DETECTED)).toBe(DETECTED);
  });

  it('an impacted-tests command never replaces a test step the person changed or removed', () => {
    expect(
      flightGateSpec(JSON.stringify(asPublished(NARROW)), DETECTED).testImpacted,
    ).toBeUndefined();
    const { test: _removed, ...noTest } = NARROW;
    expect(
      flightGateSpec(JSON.stringify(asPublished(noTest)), DETECTED).testImpacted,
    ).toBeUndefined();
  });

  it('keeps the impacted-tests command when the test step was left alone', () => {
    const plan = asPublished({
      ecosystem: 'rust',
      test: DETECTED.test!,
      testImpacted: DETECTED.testImpacted!,
    });
    expect(flightGateSpec(JSON.stringify(plan), DETECTED)).toEqual(plan);
  });
});

describe('publishedPlanOf', () => {
  it('is null for a plan nobody published and for one with no ecosystem', () => {
    expect(publishedPlanOf(JSON.stringify(NARROW))).toBeNull();
    expect(publishedPlanOf('{"published":true}')).toBeNull();
    expect(publishedPlanOf('null')).toBeNull();
  });
});

describe('storedGateOf', () => {
  it('reads the project at the folder, and answers null for any other or no store', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ap-flight-gate-'));
    try {
      const dbPath = join(dir, 'a.db');
      expect(storedGateOf(dbPath, dir)).toBeNull();
      const store = openStore(dbPath);
      migrate(store);
      store.db
        .prepare(
          `INSERT INTO projects (id, slug, name, root_path, status, gate_config, created_at, updated_at)
           VALUES ('p1', 'p1', 'p1', ?, 'registered', '{"ecosystem":"js"}', 1, 1)`,
        )
        .run(dir);
      store.close();
      expect(storedGateOf(dbPath, dir)).toBe('{"ecosystem":"js"}');
      expect(storedGateOf(dbPath, join(dir, 'other'))).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  });
});

it('a workshop is judged by its card, whatever plan was published', () => {
  const step = (name: string) => ({ bin: 'npm', args: ['run', name], label: name });
  const card = { bin: 'node', args: ['check.mjs'], label: 'check', cannotJudgeExit: 75 };
  const plan = {
    ecosystem: 'js',
    test: step('test'),
    testImpacted: step('some'),
    build: step('b'),
  };
  const saved = JSON.stringify(asPublished(plan));
  const spec = flightGateSpec(saved, { ecosystem: 'workshop', test: card });
  expect(spec).toMatchObject({ ecosystem: 'workshop', test: card, build: step('b') });
  expect(spec.testImpacted).toBeUndefined();
  const broken = { ecosystem: 'workshop', problem: 'no check' };
  expect(flightGateSpec(saved, broken)).toEqual(broken);
});
