// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FiringRecord } from '@autopilot/engine';
import { recentTasks, migrate, openStore, createTask, type Store } from '@autopilot/store';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answerPiece, shelfSourceOf, shelveFiring } from '../../src/flight/shelf-firing.js';
import { readShelf } from '../../src/flight/shelf.js';

const SOURCE = { tool: 'Suhina', show: 'out/*.wav' };
let box = '';
let dbPath = '';
let store: Store;

const shelve = (over: Partial<FiringRecord>, root = box) => {
  const record = {
    firing: 3,
    item: 't1',
    outcome: 'made it',
    costUsd: 0.4,
    shipped: true,
    gateResult: 'passed',
    ...over,
  } as FiringRecord;
  const since = Date.now() - 1000;
  return shelveFiring({
    store,
    stateDir: box,
    projectId: 'fly-beats',
    root,
    source: SOURCE,
    record,
    since,
  });
};

beforeEach(() => {
  box = mkdtempSync(join(tmpdir(), 'shelf-firing-'));
  dbPath = join(box, 'store.db');
  store = openStore(dbPath);
  migrate(store);
  store.db
    .prepare(
      'INSERT INTO projects (id, slug, name, root_path, created_at, updated_at) VALUES (?,?,?,?,1,1)',
    )
    .run('fly-beats', 'beats', 'beats', box);
  createTask(store, { id: 't1', projectId: 'fly-beats', title: 'A calm beat', createdAt: 1 });
  mkdirSync(join(box, 'out'));
  writeFileSync(join(box, 'out', 'calm.wav'), 'sound');
});
afterEach(() => {
  store.close();
  rmSync(box, { recursive: true, force: true, maxRetries: 5 });
});

describe('a green firing of a workshop', () => {
  it('puts what it made on the shelf, under what was asked for', () => {
    expect(shelve({})).toBe('on the shelf: calm.wav');
    expect(readShelf(box)[0]).toMatchObject({ title: 'A calm beat', firing: 3, costUsd: 0.4 });
  });

  it('shelves nothing that was not green, and says when there is nothing to show', () => {
    for (const over of [{ gateResult: 'unverifiable' }, { shipped: false }] as const)
      expect(shelve(over as Partial<FiringRecord>)).toBeUndefined();
    expect(readShelf(box)).toEqual([]);
    expect(shelve({}, join(box, 'none'))).toContain('nothing to show');
  });
});

describe('the answer', () => {
  const answer = (verdict: 'kept' | 'again', id = readShelf(box)[0]?.id ?? '') =>
    answerPiece(dbPath, { projectId: 'fly-beats', id, verdict }, 5);
  const titles = () => recentTasks(store.db, 'fly-beats').map((task) => task.title);

  it('"again" asks for another one on the board, once', () => {
    shelve({});
    answer('again');
    answer('again');
    expect(titles().filter((title) => title === 'Another version: A calm beat')).toHaveLength(1);
  });

  it('"keep" asks for nothing, and a piece that is not there is no answer', () => {
    shelve({});
    expect(answer('kept')?.verdict).toBe('kept');
    expect(answer('again', '9-9')).toBeNull();
    expect(titles()).toEqual(['A calm beat']);
  });
});

it('reads what the Suhina card shows, and nothing for a code project', () => {
  const at = (path: string) =>
    fileURLToPath(new URL(`../../../../samples/${path}`, import.meta.url));
  expect(shelfSourceOf(at('suhina-beats'))).toEqual(SOURCE);
  expect(shelfSourceOf(at('calculator'))).toBeUndefined();
});
