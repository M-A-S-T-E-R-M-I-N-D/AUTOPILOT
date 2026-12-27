// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import {
  autopilotOnly,
  inspectPort,
  listenErrorText,
  portTakenLines,
  type PortProbes,
} from '../../src/control/port-check.js';

function probes(overrides: Partial<PortProbes> = {}): PortProbes {
  return {
    tryListen: () => Promise.resolve('in-use'),
    findPortOwner: () => 4242,
    isAutopilot: () => Promise.resolve(false),
    ...overrides,
  };
}

describe('inspectPort', () => {
  it('asks nobody else when the port can be opened', async () => {
    const isAutopilot = vi.fn();
    const free = probes({ tryListen: () => Promise.resolve('free'), isAutopilot });
    expect(await inspectPort(4317, free)).toEqual({ kind: 'free' });
    expect(isAutopilot).not.toHaveBeenCalled();
  });

  it('knows an AUTOPILOT dashboard by its health answer, and any other program by its lack', async () => {
    const ours = probes({ isAutopilot: () => Promise.resolve(true) });
    expect(await inspectPort(4317, ours)).toEqual({ kind: 'autopilot', pid: 4242 });
    expect(await inspectPort(4317, probes())).toEqual({ kind: 'other', pid: 4242 });
  });

  it('tells a port the system keeps from a port a program holds', async () => {
    const reserved = probes({
      tryListen: () => Promise.resolve('reserved'),
      findPortOwner: () => null,
    });
    expect(await inspectPort(4317, reserved)).toEqual({ kind: 'reserved' });
  });
});

describe('autopilotOnly', () => {
  const answer = (body: string) =>
    autopilotOnly(() => Promise.resolve(new Response(body)))('http://x/api/health');

  it('accepts the health answer of every AUTOPILOT version', async () => {
    expect((await answer('{"ok":true,"name":"autopilot-dashboard"}')).ok).toBe(true);
  });

  it('refuses a 200 from another program, JSON or not', async () => {
    expect((await answer('{"ok":true}')).ok).toBe(false);
    expect((await answer('<html>hello</html>')).ok).toBe(false);
    expect((await answer('null')).ok).toBe(false);
  });
});

describe('portTakenLines', () => {
  it('names the program and shows how to choose another port in each shell', () => {
    const text = portTakenLines(4317, { kind: 'other', pid: 4242 }).join('\n');
    expect(text).toContain('Port 4317 is already used by another program (process 4242)');
    expect(text).toContain("$env:AUTOPILOT_DASHBOARD_PORT='4318'; pnpm.cmd dashboard:start");
    expect(text).toContain('set AUTOPILOT_DASHBOARD_PORT=4318&& pnpm dashboard:start');
    expect(text).toContain('  AUTOPILOT_DASHBOARD_PORT=4318 pnpm dashboard:start');
  });

  it('leaves the process out when it is not known, and never suggests a port past the last one', () => {
    const text = portTakenLines(65_535, { kind: 'other', pid: null }).join('\n');
    expect(text).not.toContain('process');
    expect(text).toContain('=65534 ');
  });

  it('offers restart only for an AUTOPILOT dashboard whose process is known', () => {
    const known = portTakenLines(4317, { kind: 'autopilot', pid: 7 }).join('\n');
    expect(known).toContain('pnpm dashboard:restart');
    const unknown = portTakenLines(4317, { kind: 'autopilot', pid: null }).join('\n');
    expect(unknown).not.toContain('dashboard:restart');
    expect(unknown).toContain('Ctrl+C');
  });
});

describe('listenErrorText', () => {
  const failure = (code: string) => Object.assign(new Error(`listen ${code}`), { code });

  it('explains a port that is in use', async () => {
    const inspect = () => Promise.resolve({ kind: 'other', pid: 9 } as const);
    expect(await listenErrorText(failure('EADDRINUSE'), 4317, inspect)).toContain('(process 9)');
  });

  it('keeps the whole error when the port is not the reason', async () => {
    const inspect = vi.fn();
    expect(await listenErrorText(failure('EMFILE'), 4317, inspect)).toContain(
      'Error: listen EMFILE',
    );
    expect(inspect).not.toHaveBeenCalled();
  });
});
