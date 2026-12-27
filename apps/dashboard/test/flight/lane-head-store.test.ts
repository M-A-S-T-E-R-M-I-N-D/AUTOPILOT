// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** The lane head's rows over a real store: what one flight writes, the next one reads. */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate, openStore, type Store } from '@autopilot/store';
import { FRESH_LANE } from '../../src/flight/lane-head.js';
import {
  readLaneHeadAtLaunch,
  writeFiringStart,
  writeLaneHead,
} from '../../src/flight/lane-head-store.js';

const PARKED = { verified: false, reason: 'firing 9 unverifiable' };
const lane = (sha: string, branch = 'lane-7', projectId = 'p') => ({ projectId, branch, sha });

let dir: string;
let store: Store;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lane-head-'));
  store = openStore(join(dir, 'autopilot.db'));
  migrate(store);
  const project = store.db.prepare(
    'INSERT INTO projects (id, slug, name, root_path, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 1)',
  );
  for (const id of ['p', 'other']) project.run(id, id, id, join(dir, id));
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('readLaneHeadAtLaunch', () => {
  it('sets aside the commit of a flight that was stopped before its checks', () => {
    writeFiringStart(store, lane('aaaa'), FRESH_LANE, 1, 1);
    expect(readLaneHeadAtLaunch(store, lane('bbbb')).verified).toBe(false);
    expect(readLaneHeadAtLaunch(store, lane('aaaa'))).toBe(FRESH_LANE); // it committed nothing
  });

  it('still knows it after the other lanes flew many firings', () => {
    writeFiringStart(store, lane('aaaa'), FRESH_LANE, 1, 1);
    for (let i = 0; i < 150; i++) writeLaneHead(store, lane('cccc', 'lane-1'), FRESH_LANE, 2);
    expect(readLaneHeadAtLaunch(store, lane('bbbb')).verified).toBe(false);
  });

  it('is content once the firing was answered for, wherever the head moved since', () => {
    writeFiringStart(store, lane('aaaa'), FRESH_LANE, 1, 1);
    writeLaneHead(store, lane('bbbb'), FRESH_LANE, 2);
    expect(readLaneHeadAtLaunch(store, lane('cccc'))).toBe(FRESH_LANE);
  });

  it('keeps a parked head parked, also when a firing began on it and left it there', () => {
    writeLaneHead(store, lane('aaaa'), PARKED, 1);
    writeFiringStart(store, lane('aaaa'), PARKED, 10, 2);
    expect(readLaneHeadAtLaunch(store, lane('aaaa'))).toEqual({
      verified: false,
      reason: 'parked since a previous flight: firing 9 unverifiable',
    });
  });

  it('passes over broken rows and the rows of another project', () => {
    writeFiringStart(store, lane('aaaa'), FRESH_LANE, 1, 1);
    const row = store.db.prepare(
      "INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES ('p', NULL, 'lane-head-verified', ?, 2)",
    );
    for (const payload of [null, 'not json', '{"branch":"lane-7","sha":7}']) row.run(payload);
    writeLaneHead(store, lane('bbbb', 'lane-7', 'other'), FRESH_LANE, 3);
    expect(readLaneHeadAtLaunch(store, lane('bbbb')).verified).toBe(false);
  });

  it('does not vouch for a head when the store cannot be asked', () => {
    const closed = openStore(join(dir, 'autopilot.db'));
    closed.close();
    const head = readLaneHeadAtLaunch(closed, lane('aaaa'));
    expect(head.verified).toBe(false);
    expect(head.reason).toContain('could not be read');
  });
});
