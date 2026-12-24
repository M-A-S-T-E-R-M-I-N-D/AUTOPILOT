// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import {
  runRestart,
  runStart,
  runStop,
  type LifecycleControl,
  type LifecycleDeps,
} from '../../src/control/lifecycle-commands.js';
import type { PortHolder } from '../../src/control/port-check.js';
import type { StatusResult, StopResult } from '../../src/control/types.js';

const RUNNING: StatusResult = {
  state: 'running',
  pid: 5,
  port: 4317,
  url: 'http://127.0.0.1:4317',
};
const STOPPED: StatusResult = { state: 'stopped', pid: null, port: null, url: null };
const stopped = (stoppedPid: number | null): StopResult => ({ ...STOPPED, stoppedPid });

function setup(options: { control?: Partial<LifecycleControl>; holder?: PortHolder } = {}) {
  const lines: string[] = [];
  const control: LifecycleControl = {
    status: () => STOPPED,
    start: vi.fn(() => RUNNING),
    stop: () => stopped(null),
    restart: () => Promise.resolve(RUNNING),
    confirmStopped: () => Promise.resolve(true),
    ...options.control,
  };
  const open = vi.fn(() => Promise.resolve(true));
  const deps: LifecycleDeps = {
    control,
    port: 4317,
    inspectPort: () => Promise.resolve(options.holder ?? { kind: 'free' }),
    openWhenReady: open,
    out: (line) => lines.push(line),
  };
  return { deps, control, open, text: () => lines.join('\n') };
}

describe('runStart', () => {
  it('starts and opens when the port is free', async () => {
    const s = setup();
    expect(await runStart(s.deps)).toBe(true);
    expect(s.open).toHaveBeenCalledWith(RUNNING);
  });

  it('says at once that the port is taken, and starts nothing', async () => {
    const s = setup({ holder: { kind: 'other', pid: 99 } });
    expect(await runStart(s.deps)).toBe(false);
    expect(s.control.start).not.toHaveBeenCalled();
    expect(s.open).not.toHaveBeenCalled();
    expect(s.text()).toContain('Port 4317 is already used by another program (process 99)');
  });

  it('does not take the port of its own running dashboard for a conflict', async () => {
    const s = setup({ control: { status: () => RUNNING }, holder: { kind: 'autopilot', pid: 5 } });
    expect(await runStart(s.deps)).toBe(true);
    expect(s.open).toHaveBeenCalledWith(RUNNING);
  });
});

describe('runStop', () => {
  it('says "stopped" only after the process is gone', async () => {
    const confirmStopped = vi.fn(() => Promise.resolve(true));
    const s = setup({ control: { stop: () => stopped(5), confirmStopped } });
    expect(await runStop(s.deps)).toBe(true);
    expect(confirmStopped).toHaveBeenCalledWith(5);
    expect(s.text()).toBe('dashboard stopped');
  });

  it('admits that the process did not stop', async () => {
    const s = setup({
      control: { stop: () => stopped(5), confirmStopped: () => Promise.resolve(false) },
    });
    expect(await runStop(s.deps)).toBe(false);
    expect(s.text()).toContain('(process 5) did not stop');
    expect(s.text()).not.toContain('dashboard stopped');
  });

  it('says that nothing was stopped when nothing ran', async () => {
    const s = setup();
    expect(await runStop(s.deps)).toBe(true);
    expect(s.text()).toBe(
      'No dashboard started from this folder is running, so nothing was stopped.',
    );
  });

  it('names what still uses the port, and leaves it alone', async () => {
    const other = setup({ holder: { kind: 'other', pid: 99 } });
    await runStop(other.deps);
    expect(other.text()).toContain('Port 4317 is used by another program (process 99)');
    const ours = setup({ holder: { kind: 'autopilot', pid: 98 } });
    await runStop(ours.deps);
    expect(ours.text()).toContain('still answers on port 4317 (process 98)');
  });

  it('prints a refusal instead of a stack trace', async () => {
    const stop = () => {
      throw new Error('refusing: in a flight');
    };
    const s = setup({ control: { stop } });
    expect(await runStop(s.deps)).toBe(false);
    expect(s.text()).toBe('refusing: in a flight');
  });
});

describe('runRestart', () => {
  it('passes on what restart did, then opens the page', async () => {
    const restart = (say: (line: string) => void) => {
      say('Stopped an older AUTOPILOT server (process 7).');
      return Promise.resolve(RUNNING);
    };
    const s = setup({ control: { restart } });
    expect(await runRestart(s.deps)).toBe(true);
    expect(s.text()).toContain('(process 7)');
    expect(s.open).toHaveBeenCalledWith(RUNNING);
  });

  it('prints why it refused and opens nothing', async () => {
    const s = setup({ control: { restart: () => Promise.reject(new Error('port taken')) } });
    expect(await runRestart(s.deps)).toBe(false);
    expect(s.text()).toBe('port taken');
    expect(s.open).not.toHaveBeenCalled();
  });
});
