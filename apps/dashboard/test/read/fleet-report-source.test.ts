// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The fleet report's store reads: a fleet's lanes record firings under their
 * own project ids but share the base project's board and events.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openStore, migrate, createTask, type Store } from '@autopilot/store';
import {
  readReportFirings,
  readReportConvergence,
  readReportEscalations,
  readReportDemotions,
  readParkedLanes,
} from '../../src/read/fleet-report-source.js';
import { execFileSync } from 'node:child_process';

let dir: string;
let store: Store;

function project(id: string): void {
  store.db
    .prepare(
      `INSERT INTO projects (id, slug, name, root_path, status, gate_config, created_at, updated_at)
       VALUES (?, ?, ?, '/tmp/x', 'flying', NULL, 1, 1)`,
    )
    .run(id, id, id);
}

function firing(
  projectId: string,
  firingId: string,
  item: string | null,
  shipped: 0 | 1,
  at: number,
): void {
  store.db
    .prepare(
      `INSERT INTO metrics (project_id, firing_id, item, kind, sha, shipped, gate_result, cost_usd,
                            duration_ms, commit_subject, model, created_at)
       VALUES (?, ?, ?, 'feat', NULL, ?, ?, 1.5, 600000, ?, 'claude-sonnet-5', ?)`,
    )
    .run(
      projectId,
      firingId,
      item,
      shipped,
      shipped ? 'passed' : 'no-commit',
      shipped ? 'feat: x' : null,
      at,
    );
}

function event(type: string, payload: unknown, at: number, projectId = 'fly-a'): void {
  store.db
    .prepare(
      'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, NULL, ?, ?, ?)',
    )
    .run(projectId, type, typeof payload === 'string' ? payload : JSON.stringify(payload), at);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ap-fleet-report-'));
  store = openStore(join(dir, 'db.sqlite'));
  migrate(store);
  for (const id of ['fly-a', 'fly-a--fleet-2', 'fly-ab', 'fly_a--fleet-2']) project(id);
  createTask(store, {
    id: 'web-t-1',
    projectId: 'fly-a',
    title: 'VERDICT blocked web-x-1: y',
    createdAt: 1,
  });
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('readReportFirings', () => {
  it("reads the base project and its lanes since the moment, with the board task's title", () => {
    firing('fly-a', 'fly-a:firing-1', 'web-t-1', 0, 100);
    firing('fly-a--fleet-2', 'fly-a--fleet-2:firing-2', null, 1, 200);
    firing('fly-a', 'fly-a:firing-0', null, 1, 50); // before the window
    firing('fly-ab', 'fly-ab:firing-9', null, 1, 300); // another project that shares a prefix
    firing('fly_a--fleet-2', 'fly_a--fleet-2:firing-9', null, 1, 300); // `_` is not a wildcard
    const rows = readReportFirings(store.db, 'fly-a', 100);
    expect(rows.map((r) => r.firingId)).toEqual(['fly-a:firing-1', 'fly-a--fleet-2:firing-2']);
    expect(rows[0]).toMatchObject({
      title: 'VERDICT blocked web-x-1: y',
      subject: null,
      shipped: false,
      gateResult: 'no-commit',
      costUsd: 1.5,
      durationMs: 600000,
      model: 'claude-sonnet-5',
    });
    expect(rows[1]).toMatchObject({ title: null, subject: 'feat: x', shipped: true, died: null });
  });

  it('names a firing the account quota killed a quota death, not an error (2026-09-29, round 37)', () => {
    const record = (firingId: string, payload: unknown): void => {
      store.db
        .prepare(
          `INSERT INTO events (project_id, firing_id, type, payload, created_at)
           VALUES ('fly-a', ?, 'firing', ?, 100)`,
        )
        .run(firingId, JSON.stringify(payload));
    };
    firing('fly-a', 'fly-a:firing-1', null, 0, 100);
    record('fly-a:firing-1', { isError: true, globalExhaust: true });
    firing('fly-a', 'fly-a:firing-2', null, 0, 100);
    record('fly-a:firing-2', { isError: true, globalExhaust: false });
    expect(readReportFirings(store.db, 'fly-a', 100).map((r) => r.died)).toEqual([
      'quota',
      'error',
    ]);
  });

  // Epic 0036: the metrics column stores a record's unknown cost as 0, so
  // only the firing record itself tells an unpriced run from a free one.
  it("reads a firing whose record carries no priced cost as unpriced, not as the column's 0", () => {
    const record = (firingId: string, payload: string): void => {
      store.db
        .prepare(
          `INSERT INTO events (project_id, firing_id, type, payload, created_at)
           VALUES ('fly-a', ?, 'firing', ?, 100)`,
        )
        .run(firingId, payload);
    };
    firing('fly-a', 'fly-a:firing-1', null, 1, 100);
    record('fly-a:firing-1', JSON.stringify({ costUsd: null, model: 'gpt-5-codex' }));
    firing('fly-a', 'fly-a:firing-2', null, 1, 100);
    record('fly-a:firing-2', JSON.stringify({ costUsd: 1.5 }));
    firing('fly-a', 'fly-a:firing-3', null, 1, 100); // no firing record at all
    firing('fly-a', 'fly-a:firing-4', null, 1, 100);
    record('fly-a:firing-4', 'not json');
    firing('fly-a', 'fly-a:firing-5', null, 1, 100);
    record('fly-a:firing-5', JSON.stringify({ shipped: true })); // a record that names no cost
    expect(readReportFirings(store.db, 'fly-a', 100).map((r) => r.costUsd)).toEqual([
      null,
      1.5,
      1.5,
      1.5,
      1.5,
    ]);
  });

  // Epic 0036: only the firing record names the engine a firing flew on; a
  // record from before it did, or one that cannot be read, names none.
  it('reads the engine off the firing record, and none where the record names none', () => {
    const record = (firingId: string, payload: string): void => {
      store.db
        .prepare(
          `INSERT INTO events (project_id, firing_id, type, payload, created_at)
           VALUES ('fly-a', ?, 'firing', ?, 100)`,
        )
        .run(firingId, payload);
    };
    firing('fly-a', 'fly-a:firing-1', null, 1, 100);
    record('fly-a:firing-1', JSON.stringify({ engine: 'codex' }));
    firing('fly-a', 'fly-a:firing-2', null, 1, 100);
    record('fly-a:firing-2', JSON.stringify({ costUsd: 1.5 })); // recorded before the engine was
    firing('fly-a', 'fly-a:firing-3', null, 1, 100); // no firing record at all
    firing('fly-a', 'fly-a:firing-4', null, 1, 100);
    record('fly-a:firing-4', 'not json');
    firing('fly-a', 'fly-a:firing-5', null, 1, 100);
    record('fly-a:firing-5', JSON.stringify({ engine: 7 }));
    firing('fly-a', 'fly-a:firing-6', null, 1, 100);
    record('fly-a:firing-6', 'null');
    expect(readReportFirings(store.db, 'fly-a', 100).map((r) => r.engine)).toEqual([
      'codex',
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  // web-muutby8r-h4p0dw: only the firing record names the effort a Claude
  // firing ran at; a Codex/Gemini record, or one from before the field
  // existed, or one that cannot be read, names none.
  it('reads the effort off the firing record, and none where the record names none', () => {
    const record = (firingId: string, payload: string): void => {
      store.db
        .prepare(
          `INSERT INTO events (project_id, firing_id, type, payload, created_at)
           VALUES ('fly-a', ?, 'firing', ?, 100)`,
        )
        .run(firingId, payload);
    };
    firing('fly-a', 'fly-a:firing-1', null, 1, 100);
    record('fly-a:firing-1', JSON.stringify({ effort: 'medium', effortSent: true }));
    firing('fly-a', 'fly-a:firing-2', null, 1, 100);
    record('fly-a:firing-2', JSON.stringify({ engine: 'codex' })); // Codex names no effort
    firing('fly-a', 'fly-a:firing-3', null, 1, 100); // no firing record at all
    firing('fly-a', 'fly-a:firing-4', null, 1, 100);
    record('fly-a:firing-4', JSON.stringify({ effort: 7, effortSent: true }));
    // Up to 0.61.0 a routed effort was written down but never sent.
    firing('fly-a', 'fly-a:firing-5', null, 1, 100);
    record('fly-a:firing-5', JSON.stringify({ effort: 'medium' }));
    expect(readReportFirings(store.db, 'fly-a', 100).map((r) => r.effort)).toEqual([
      'medium',
      null,
      null,
      null,
      'not proven',
    ]);
  });
});

describe('readReportConvergence', () => {
  it('reads greens and reds in order, and survives a payload it cannot parse', () => {
    event('convergence-green', { branch: 'b', signature: 's', ms: 1 }, 100);
    event(
      'convergence-red',
      { check: 'pnpm run test', merge: 'fast-forwarded x', queuedMs: 5000 },
      200,
    );
    event('convergence-red', 'not json', 300);
    event('convergence-red', { check: 'x', merge: 'y' }, 50); // before the window
    event('convergence-red', { check: 'x', merge: 'y' }, 400, 'fly-ab'); // another project
    expect(readReportConvergence(store.db, 'fly-a', 100)).toEqual([
      { verdict: 'green', check: null, merge: null },
      { verdict: 'red', check: 'pnpm run test', merge: 'fast-forwarded x', queuedMs: 5000 },
      { verdict: 'red', check: null, merge: null },
    ]);
  });

  it("reads a fleet lane's own convergence verdicts too — a lane records its gate under its own project id, same as a firing", () => {
    event(
      'convergence-red',
      { check: 'pnpm run test', merge: 'fast-forwarded x' },
      150,
      'fly-a--fleet-2',
    );
    event('convergence-red', { check: 'x', merge: 'y' }, 150, 'fly_a--fleet-2'); // `_` is not a wildcard
    expect(readReportConvergence(store.db, 'fly-a', 100)).toEqual([
      { verdict: 'red', check: 'pnpm run test', merge: 'fast-forwarded x' },
    ]);
  });
});

describe('readReportEscalations (rung 4)', () => {
  it("reads every lane's merge-escalation attempts in order, and survives a payload it cannot parse", () => {
    event('merge-escalation', { kind: 'gate-red', details: 'pnpm run test failed' }, 100);
    event('merge-escalation', { kind: 'resolved', details: 'ok' }, 150, 'fly-a--fleet-2');
    event('merge-escalation', 'not json', 200);
    event('merge-escalation', { kind: 7 }, 250);
    event('merge-escalation', 'null', 260);
    event('merge-escalation', { kind: 'agent-failed' }, 270);
    event('merge-escalation', { kind: 'resolved', details: 'x' }, 50); // before the window
    event('merge-escalation', { kind: 'resolved', details: 'x' }, 300, 'fly-ab'); // another project
    event('merge-escalation', { kind: 'resolved', details: 'x' }, 300, 'fly_a--fleet-2'); // `_` is not a wildcard
    event('sync-back-refusal', { details: 'merge failed' }, 300); // another event type
    expect(readReportEscalations(store.db, 'fly-a', 100)).toEqual([
      { kind: 'gate-red', details: 'pnpm run test failed' },
      { kind: 'resolved', details: 'ok' },
      { kind: 'unrecorded', details: '' },
      { kind: 'unrecorded', details: '' },
      { kind: 'unrecorded', details: '' },
      { kind: 'agent-failed', details: '' },
    ]);
  });
});

// Epic 0036: a lane off Claude that the gate reverts twice in a row stops,
// and the event it writes is the report's only trace of which one it was.
describe('readReportDemotions (epic 0036)', () => {
  it('reads each demoted lane in order, its lane off the project id it recorded under', () => {
    const codex = { engine: 'codex', model: 'gpt-5-codex', reverted: 2, firings: 3 };
    event('lane-demoted', codex, 100, 'fly-a--fleet-2');
    event('lane-demoted', { ...codex, engine: 'gemini', model: 'gemini-2.5-pro' }, 150);
    event('lane-demoted', codex, 50, 'fly-a--fleet-2'); // before the window
    event('lane-demoted', codex, 300, 'fly-ab'); // another project
    event('lane-demoted', codex, 300, 'fly_a--fleet-2'); // `_` is not a wildcard
    event('merge-escalation', { kind: 'resolved' }, 300); // another event type
    expect(readReportDemotions(store.db, 'fly-a', 100)).toEqual([
      { lane: 'fleet-2', engine: 'codex', model: 'gpt-5-codex', reverted: 2, firings: 3 },
      { lane: 'base', engine: 'gemini', model: 'gemini-2.5-pro', reverted: 2, firings: 3 },
    ]);
  });

  // fly.ts records every lane's events under the base project id (only a
  // firing's id carries its lane), so the lane the payload names wins.
  it('reads the lane the event names, not the base project id it was recorded under', () => {
    const codex = { engine: 'codex', model: 'gpt-5-codex', reverted: 2, firings: 3 };
    event('lane-demoted', { ...codex, lane: 'fleet-3' }, 100);
    event('lane-demoted', { ...codex, lane: 'base' }, 110);
    event('lane-demoted', { ...codex, lane: '' }, 120); // blank: read off the project id
    event('lane-demoted', { ...codex, lane: 3 }, 130, 'fly-a--fleet-2'); // not a name
    expect(readReportDemotions(store.db, 'fly-a', 100).map((d) => d.lane)).toEqual([
      'fleet-3',
      'base',
      'base',
      'fleet-2',
    ]);
  });

  it('still counts a demotion whose payload it cannot read, naming no engine it never saw', () => {
    event('lane-demoted', 'not json', 100);
    event('lane-demoted', 'null', 110);
    event('lane-demoted', { engine: 7, model: null, reverted: '2', firings: 1.5 }, 120);
    expect(readReportDemotions(store.db, 'fly-a', 100)).toEqual([
      { lane: 'base', engine: 'unrecorded', model: null, reverted: null, firings: null },
      { lane: 'base', engine: 'unrecorded', model: null, reverted: null, firings: null },
      { lane: 'base', engine: 'unrecorded', model: null, reverted: null, firings: null },
    ]);
  });
});

describe('readParkedLanes', () => {
  it("counts each lane's commits the flight branch lacks, for this project's lanes only", () => {
    const repo = join(dir, 'repo');
    const git = (...args: string[]): string =>
      execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', windowsHide: true });
    execFileSync('git', ['init', '-q', repo], { windowsHide: true });
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 'T');
    git('config', 'commit.gpgsign', 'false');
    git('commit', '-q', '--allow-empty', '-m', 'base');
    git('branch', 'autopilot/flight');
    for (const lane of ['fly-a--fleet-2', 'fly-a', 'fly-ab--fleet-2']) {
      git('branch', `autopilot/flight-worktree-${lane}`);
    }
    git('checkout', '-q', 'autopilot/flight-worktree-fly-a--fleet-2');
    git('commit', '-q', '--allow-empty', '-m', 'parked one');
    git('commit', '-q', '--allow-empty', '-m', 'parked two');
    expect(readParkedLanes(repo, 'fly-a')).toEqual([
      { branch: 'autopilot/flight-worktree-fly-a', commits: 0 },
      { branch: 'autopilot/flight-worktree-fly-a--fleet-2', commits: 2 },
    ]);
  });

  it('is empty when the folder is not a repository', () => {
    expect(readParkedLanes(dir, 'fly-a')).toEqual([]);
  });
});
