// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lastUsefulLine, watchLog } from '../../src/control/start-log.js';

const NODE_CRASH = `boot: migrating
node:events:497
      throw er; // Unhandled 'error' event
      ^

SqliteError: file is not a database
    at Database.prepare (wrappers.js:5:21)
    at openStore (file:///repo/index.js:12:3) {
  code: 'SQLITE_NOTADB'
}

Node.js v22.23.2
`;

describe('lastUsefulLine', () => {
  it('finds the error in a Node crash, not the stack or the version under it', () => {
    expect(lastUsefulLine(NODE_CRASH)).toBe('SqliteError: file is not a database');
  });

  it('takes the last thing said when there was no error', () => {
    expect(lastUsefulLine('one\ntwo\n\n')).toBe('two');
  });

  it('says nothing for an empty log, and shortens a very long line', () => {
    expect(lastUsefulLine('\n \n')).toBeNull();
    expect(lastUsefulLine('x'.repeat(5000))?.length).toBeLessThanOrEqual(300);
  });
});

describe('watchLog', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'autopilot-log-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads only what this start wrote, never the error of an older run', () => {
    const path = join(dir, 'dashboard.log');
    writeFileSync(path, 'Error: an old one Δ\n');
    const last = watchLog(path);
    expect(last()).toBeNull();
    appendFileSync(path, 'Error: the new one\n');
    expect(last()).toBe('Error: the new one');
  });

  it('is quiet when there is no log yet', () => {
    expect(watchLog(join(dir, 'none.log'))()).toBeNull();
  });
});
