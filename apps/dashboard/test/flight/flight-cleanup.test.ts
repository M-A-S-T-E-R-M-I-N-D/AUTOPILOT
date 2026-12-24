// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate, openStore, type ProjectRow } from '@autopilot/store';
import { createFlightCleanup } from '../../src/flight/flight-cleanup.js';
import { deriveFlyProjectId, engineLockFileName } from '../../src/flight/lock.js';

const FLIGHT_PID = 999_999_001;

describe('createFlightCleanup', () => {
  let dir: string;
  let dbPath: string;
  let target: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ap-dash-cleanup-'));
    dbPath = join(dir, 'a.db');
    target = join(dir, 'my-project');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));

  function projectWith(status: ProjectRow['status']): void {
    const store = openStore(dbPath);
    migrate(store);
    store.db
      .prepare(
        `INSERT INTO projects (id, slug, name, root_path, status, created_at, updated_at)
         VALUES ('p1', 'p1', 'p1', ?, ?, 100, 100)`,
      )
      .run(target, status);
    store.close();
  }

  function statusNow(): unknown {
    const store = openStore(dbPath, { readonly: true });
    const row = store.db.prepare(`SELECT status FROM projects WHERE id = 'p1'`).get();
    store.close();
    return (row as { status: string }).status;
  }

  it('ends the Claude child of this flight only', () => {
    const registry = join(dir, 'cli-pid-registry');
    mkdirSync(registry);
    writeFileSync(join(registry, '71.json'), `{"ownerPid":${FLIGHT_PID},"startedAt":1}`);
    writeFileSync(join(registry, '72.json'), '{"ownerPid":72000001,"startedAt":1}');
    const reap = vi.fn();

    createFlightCleanup(() => dbPath, reap).endClaude(FLIGHT_PID);

    expect(reap).toHaveBeenCalledExactlyOnceWith(71);
    expect(existsSync(join(registry, '71.json'))).toBe(false);
    expect(existsSync(join(registry, '72.json'))).toBe(true);
  });

  it('takes a project that a dead flight left on "flying" off it', () => {
    projectWith('flying');
    createFlightCleanup(() => dbPath, vi.fn()).settleProject(target, FLIGHT_PID);
    expect(statusNow()).toBe('registered');
  });

  it('keeps the status that a flight wrote when it ended by itself', () => {
    projectWith('paused');
    createFlightCleanup(() => dbPath, vi.fn()).settleProject(target, FLIGHT_PID);
    expect(statusNow()).toBe('paused');
  });

  it('leaves the project flying while a sibling lane is in the air', () => {
    projectWith('flying');
    const lock = engineLockFileName(deriveFlyProjectId(target), 'fleet-2');
    writeFileSync(join(dir, lock), JSON.stringify({ pid: process.pid, startedAt: Date.now() }));
    createFlightCleanup(() => dbPath, vi.fn()).settleProject(target, FLIGHT_PID);
    expect(statusNow()).toBe('flying');
  });

  it('does not create a store that is not there, and survives one it cannot open', () => {
    const cleanup = createFlightCleanup(() => dbPath, vi.fn());
    cleanup.settleProject(target, FLIGHT_PID);
    expect(existsSync(dbPath)).toBe(false);

    writeFileSync(dbPath, 'this is not a database'.repeat(100));
    expect(() => cleanup.settleProject(target, FLIGHT_PID)).not.toThrow();
  });
});
