// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import type { GateSpec } from '@autopilot/onboarding';
import {
  gateCommands,
  perFiringGateCommands,
  PARALLEL_GATE_KINDS,
  SLOW_CI_EXTRAS,
} from '../src/gate-commands.js';

function spec(overrides: Partial<GateSpec>): GateSpec {
  return { ecosystem: 'js', ...overrides };
}

describe('gateCommands', () => {
  it('returns an empty list for a spec with no commands', () => {
    expect(gateCommands(spec({}))).toEqual([]);
  });

  it('keeps the exit code with which a workshop check says it could not judge', () => {
    const test = { bin: 'node', args: ['check.mjs'], label: 'check', cannotJudgeExit: 75 };
    expect(gateCommands(spec({ test }))[0]?.cannotJudgeExit).toBe(75);
    const { cannotJudgeExit: _none, ...plain } = test;
    expect(gateCommands(spec({ test: plain }))[0]).not.toHaveProperty('cannotJudgeExit');
  });

  it('runs the install leg FIRST and sequentially, before any leg that reads node_modules', () => {
    const spec: GateSpec = {
      ecosystem: 'js',
      install: { bin: 'pnpm', args: ['install', '--frozen-lockfile'], label: 'pnpm install' },
      typecheck: { bin: 'pnpm', args: ['run', 'typecheck'], label: 'typecheck' },
      test: { bin: 'pnpm', args: ['run', 'test'], label: 'test' },
    };
    const commands = gateCommands(spec, { includeCiExtras: true });
    expect(commands.map((c) => c.label)).toEqual(['pnpm install', 'typecheck', 'test']);
    expect(commands[0]?.parallel).toBeUndefined();
    expect(PARALLEL_GATE_KINDS.has('install')).toBe(false);
    // It prepares the tree and judges nothing (NO GATE IS NOT GREEN).
    expect(commands.map((c) => c.setup === true)).toEqual([true, false, false]);
  });

  it('maps configured kinds in gate order: typecheck, lint, format, test, build', () => {
    const result = gateCommands(
      spec({
        build: { bin: 'node', args: ['build.js'], label: 'build' },
        typecheck: { bin: 'tsc', args: ['--noEmit'], label: 'typecheck' },
        test: { bin: 'vitest', args: ['run'], label: 'test' },
      }),
    );
    expect(result.map((c) => c.label)).toEqual(['typecheck', 'test', 'build']);
  });

  it('marks typecheck/lint/format as parallel and leaves test/build sequential', () => {
    const result = gateCommands(
      spec({
        typecheck: { bin: 'tsc', args: [], label: 'typecheck' },
        lint: { bin: 'eslint', args: [], label: 'lint' },
        format: { bin: 'prettier', args: [], label: 'format' },
        test: { bin: 'vitest', args: [], label: 'test' },
        build: { bin: 'node', args: [], label: 'build' },
      }),
    );
    const parallelLabels = result.filter((c) => c.parallel).map((c) => c.label);
    const sequentialLabels = result.filter((c) => !c.parallel).map((c) => c.label);
    expect(parallelLabels).toEqual(['typecheck', 'lint', 'format']);
    expect(sequentialLabels).toEqual(['test', 'build']);
  });

  it('skips a configured kind whose command has no bin', () => {
    const result = gateCommands(
      spec({
        lint: { bin: '', args: [], label: 'lint' },
        test: { bin: 'vitest', args: ['run'], label: 'test' },
      }),
    );
    expect(result.map((c) => c.label)).toEqual(['test']);
  });

  it('copies args into a new array rather than aliasing the spec', () => {
    const args = ['run'];
    const result = gateCommands(spec({ test: { bin: 'vitest', args, label: 'test' } }));
    args.push('mutated');
    expect(result[0]?.args).toEqual(['run']);
  });

  it('exposes exactly typecheck/lint/format as the parallel-safe kinds', () => {
    expect([...PARALLEL_GATE_KINDS].sort()).toEqual(['format', 'lint', 'typecheck']);
  });

  it('omits ciExtras by default even when the spec has them', () => {
    const result = gateCommands(
      spec({
        test: { bin: 'vitest', args: ['run'], label: 'test' },
        ciExtras: [
          { bin: 'npm', args: ['run', 'ci:bundle-size'], label: 'npm run ci:bundle-size' },
        ],
      }),
    );
    expect(result.map((c) => c.label)).toEqual(['test']);
  });

  it('appends ciExtras, in order, after the core kinds, when includeCiExtras is true', () => {
    const result = gateCommands(
      spec({
        typecheck: { bin: 'tsc', args: [], label: 'typecheck' },
        test: { bin: 'vitest', args: ['run'], label: 'test' },
        ciExtras: [
          { bin: 'npm', args: ['run', 'ci:bundle-size'], label: 'npm run ci:bundle-size' },
          { bin: 'npm', args: ['run', 'ci:secret-scan'], label: 'npm run ci:secret-scan' },
        ],
      }),
      { includeCiExtras: true },
    );
    expect(result.map((c) => c.label)).toEqual([
      'typecheck',
      'test',
      'npm run ci:bundle-size',
      'npm run ci:secret-scan',
    ]);
    expect(result.slice(-2).every((c) => !c.parallel)).toBe(true);
  });

  it('includeCiExtras is a no-op when the spec has no ciExtras', () => {
    const result = gateCommands(spec({ test: { bin: 'vitest', args: ['run'], label: 'test' } }), {
      includeCiExtras: true,
    });
    expect(result.map((c) => c.label)).toEqual(['test']);
  });

  it('skips a ciExtras entry with no bin, same as the core kinds', () => {
    const result = gateCommands(spec({ ciExtras: [{ bin: '', args: [], label: 'broken' }] }), {
      includeCiExtras: true,
    });
    expect(result).toEqual([]);
  });
});

describe('gateCommands — ciExtras carry their args, and an absent list adds nothing', () => {
  it('adds no command at all when includeCiExtras is set but the spec has no ciExtras', () => {
    // The `?? []` default is the whole difference between "no extras" and a
    // manufactured one nobody declared.
    const result = gateCommands(spec({ test: { bin: 'vitest', args: ['run'], label: 'test' } }), {
      includeCiExtras: true,
    });
    expect(result.map((c) => c.label)).toEqual(['test']);
  });

  it("carries each extra's args through — a bin with its args dropped runs the wrong thing", () => {
    const result = gateCommands(
      spec({
        test: { bin: 'vitest', args: ['run'], label: 'test' },
        ciExtras: [
          { bin: 'npm', args: ['run', 'ci:secret-scan'], label: 'npm run ci:secret-scan' },
        ],
      }),
      { includeCiExtras: true },
    );
    expect(result.find((c) => c.label === 'npm run ci:secret-scan')?.args).toEqual([
      'run',
      'ci:secret-scan',
    ]);
  });
});

describe('perFiringGateCommands (2026-09-25)', () => {
  const extras = [
    { bin: 'pnpm', args: ['run', 'ci:doc-commit-refs'], label: 'pnpm run ci:doc-commit-refs' },
    { bin: 'pnpm', args: ['run', 'ci:npx-smoke-test'], label: 'pnpm run ci:npx-smoke-test' },
    { bin: 'pnpm', args: ['run', 'ci:no-personal-paths'], label: 'pnpm run ci:no-personal-paths' },
  ];

  it('runs every fast ci check at the firing, in order, and leaves the slow ones to the full gates', () => {
    const result = perFiringGateCommands(
      spec({ test: { bin: 'vitest', args: ['run'], label: 'test' }, ciExtras: extras }),
    );
    expect(result.map((c) => c.label)).toEqual([
      'test',
      'pnpm run ci:doc-commit-refs',
      'pnpm run ci:no-personal-paths',
    ]);
    expect(SLOW_CI_EXTRAS).toEqual(['ci:npx-smoke-test']);
  });

  it('leaves the full gates untouched: they still run every ci check', () => {
    const result = gateCommands(spec({ ciExtras: extras }), { includeCiExtras: true });
    expect(result.map((c) => c.label)).toContain('pnpm run ci:npx-smoke-test');
  });

  it('holds back a check that matches ANY one slow script, not only one matching them all', () => {
    // With the one-entry default list, "matches any" and "matches all" agree,
    // so only a list of two tells them apart — the day a second slow check is
    // added, an all-match test would hold back nothing.
    const result = perFiringGateCommands(spec({ ciExtras: extras }), [
      'ci:npx-smoke-test',
      'ci:no-personal-paths',
    ]);
    expect(result.map((c) => c.label)).toEqual(['pnpm run ci:doc-commit-refs']);
  });
});
