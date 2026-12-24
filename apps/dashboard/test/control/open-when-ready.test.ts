// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import { openWhenReady, type OpenWhenReadyDeps } from '../../src/control/open-when-ready.js';

const running = { state: 'running', url: 'http://127.0.0.1:4317', port: 4317, pid: 1 } as const;

/** `answers` are the results of the short wait and then of the long one. */
function run(answers: readonly boolean[], options: Partial<OpenWhenReadyDeps> = {}) {
  const lines: string[] = [];
  const open = vi.fn();
  const left = [...answers];
  const waits: number[] = [];
  const done = openWhenReady(running, {
    waitForHealth: (_url, wait) => {
      waits.push(wait?.timeoutMs ?? 0);
      return Promise.resolve(left.shift() ?? false);
    },
    openBrowser: open,
    out: (line) => lines.push(line),
    noOpen: false,
    isAlive: () => true,
    lastLogLine: () => null,
    inspectPort: () => Promise.resolve({ kind: 'free' }),
    platform: 'win32',
    ...options,
  });
  return { done, lines, open, waits };
}

describe('openWhenReady', () => {
  it('opens the page as soon as the server answers', async () => {
    const r = run([true]);
    await r.done;
    expect(r.open).toHaveBeenCalledWith('http://127.0.0.1:4317');
    expect(r.lines[0]).toBe('dashboard running → http://127.0.0.1:4317');
    expect(r.waits).toHaveLength(1);
  });

  it('says that it still waits, and opens the page only when it answers', async () => {
    const r = run([false, true]);
    await r.done;
    expect(r.lines[0]).toContain('still starting');
    expect(r.open).toHaveBeenCalledTimes(1);
    expect(r.waits[1]).toBeGreaterThanOrEqual(60_000);
  });

  it('never opens a page that does not answer: it names the log', async () => {
    const r = run([false, false]);
    await r.done;
    expect(r.open).not.toHaveBeenCalled();
    expect(r.lines.join('\n')).toContain('.autopilot-run/dashboard.log');
    expect(r.lines.join('\n')).not.toContain('dashboard running');
  });

  it('opens nothing when the operator asked for no browser', async () => {
    const r = run([true], { noOpen: true });
    await r.done;
    expect(r.open).not.toHaveBeenCalled();
  });

  it('names the stop file of this system', async () => {
    const windows = run([true]);
    const linux = run([true], { platform: 'linux' });
    expect(await windows.done).toBe(true);
    await linux.done;
    expect(windows.lines.join('\n')).toContain('STOP-DASHBOARD.cmd');
    expect(linux.lines.join('\n')).toContain('./STOP-DASHBOARD.sh');
  });

  it('reports a server that never answers as a failure, with a way on that can help', async () => {
    const r = run([false, false], { lastLogLine: () => 'migrating the store' });
    expect(await r.done).toBe(false);
    expect(r.lines.join('\n')).toContain('migrating the store');
    expect(r.lines.join('\n')).toContain('pnpm dashboard:restart');
  });
});

describe('openWhenReady — the server dies while it starts', () => {
  /** The wait as ready.ts runs it: no answer, then a pause, until it gives up. */
  const noAnswer: OpenWhenReadyDeps['waitForHealth'] = async (_url, wait) => {
    for (let tries = 0; tries < 1000; tries += 1) await wait?.sleep?.(0);
    return false;
  };

  it('stops waiting at once and quotes the log', async () => {
    let checks = 0;
    const r = run([], {
      waitForHealth: noAnswer,
      isAlive: () => (checks += 1) < 3,
      lastLogLine: () => 'SqliteError: file is not a database',
    });
    expect(await r.done).toBe(false);
    expect(checks).toBe(3);
    expect(r.open).not.toHaveBeenCalled();
    expect(r.lines.join('\n')).toContain('stopped while it was starting');
    expect(r.lines.join('\n')).toContain('SqliteError: file is not a database');
    expect(r.lines.join('\n')).toContain('.autopilot-run/dashboard.log');
  });

  it('claims no success when another server is the one that answers', async () => {
    const r = run([true], {
      isAlive: () => false,
      inspectPort: () => Promise.resolve({ kind: 'autopilot', pid: 77 }),
    });
    expect(await r.done).toBe(false);
    expect(r.open).not.toHaveBeenCalled();
    expect(r.lines.join('\n')).toContain('already answers on port 4317 (process 77)');
    expect(r.lines.join('\n')).not.toContain('dashboard running');
  });
});
