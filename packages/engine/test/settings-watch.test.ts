// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import {
  CLAUDE_SETTINGS_PATHS,
  CLAUDE_SETTINGS_UNWATCHED,
  GIT_HOOK_PATHS,
  GIT_HOOK_UNWATCHED,
  UNWATCHED_PATHS,
  WATCHED_PATHS,
  SETTINGS_CHANGE_REFUSAL,
  snapshotSettings,
  changedPaths,
  unvouchedPaths,
  describeSettingsChange,
  describeUnvouchedSettings,
  withSettingsWatch,
  type FileFingerprint,
  type SettingsReader,
} from '../src/settings-watch.js';
import { detectQuotaFail } from '../src/resilience.js';
import type { InvokeCaps, ModelPort, ModelResponse } from '../src/ports.js';

/** A model port that records every call and answers `ok`. */
function recorder(): { port: ModelPort; calls: unknown[][] } {
  const calls: unknown[][] = [];
  const port: ModelPort = {
    invoke: (...args) => {
      calls.push(args);
      return Promise.resolve(ok);
    },
  };
  return { port, calls };
}

const ok: ModelResponse = { stdout: 'ran', exitCode: 0, envelope: null };

const file = (path: string, fingerprint: string): FileFingerprint => ({ path, fingerprint });

describe('what a flight watches', () => {
  it('the whole .claude folder and .mcp.json, relative to the flight root', () => {
    expect(CLAUDE_SETTINGS_PATHS).toEqual(['.claude', '.mcp.json']);
  });

  it("except Claude Code's own worktree checkouts, which no session in the root loads", () => {
    expect(CLAUDE_SETTINGS_UNWATCHED).toEqual(['.claude/worktrees']);
  });

  it('the tracked git hook folders a core.hooksPath names (THREAT-MODEL T17)', () => {
    expect(GIT_HOOK_PATHS).toEqual(['.husky', '.githooks']);
  });

  it("except husky's generated shims, which a gate's install rewrites in a fresh lane", () => {
    expect(GIT_HOOK_UNWATCHED).toEqual(['.husky/_']);
  });

  it('all of them, settings first, as one list to read and one to leave out', () => {
    expect(WATCHED_PATHS).toEqual(['.claude', '.mcp.json', '.husky', '.githooks']);
    expect(UNWATCHED_PATHS).toEqual(['.claude/worktrees', '.husky/_']);
  });
});

describe('snapshotSettings — one look at every watched file', () => {
  it('asks the reader for the watched paths, without the unwatched ones, and returns its answer', () => {
    const asked: (readonly string[])[] = [];
    const answer = [file('.claude/settings.json', 'sha256:aa')];
    const reader: SettingsReader = {
      snapshot: (paths, skip) => {
        asked.push(paths, skip);
        return answer;
      },
    };
    expect(snapshotSettings(reader)).toBe(answer);
    expect(asked).toEqual([WATCHED_PATHS, UNWATCHED_PATHS]);
  });
});

describe('changedPaths — what moved between the takeoff baseline and now', () => {
  it('reports nothing while every file is as it was', () => {
    const baseline = [file('.claude/settings.json', 'sha256:aa'), file('.mcp.json', 'sha256:mm')];
    expect(changedPaths(baseline, [...baseline].reverse())).toEqual([]);
  });

  it('reports a file changed, created or deleted, sorted', () => {
    const before = [
      file('.claude/skills/x/SKILL.md', 'sha256:x1'),
      file('.claude/settings.json', 'sha256:aa'),
      file('.claude/agents/a.md', 'sha256:a1'),
    ];
    const after = [
      file('.claude/settings.json', 'sha256:aa'),
      file('.claude/skills/x/SKILL.md', 'sha256:x2'), // changed
      file('.claude/hooks/h.sh', 'sha256:h1'), // created
      // .claude/agents/a.md deleted
    ];
    expect(changedPaths(before, after)).toEqual([
      '.claude/agents/a.md',
      '.claude/hooks/h.sh',
      '.claude/skills/x/SKILL.md',
    ]);
  });

  it('reports a whole watched folder created where there was none', () => {
    expect(changedPaths([], [file('.claude/settings.local.json', 'sha256:ll')])).toEqual([
      '.claude/settings.local.json',
    ]);
  });
});

describe('unvouchedPaths — what a snapshot could not read the bytes of', () => {
  it('names every entry without a content hash, in snapshot order', () => {
    expect(
      unvouchedPaths([
        file('.claude/a', 'sha256:aa'),
        file('.claude/b', 'unreadable:EACCES'),
        file('.claude/c', 'special'),
        file('.claude/d', 'too-deep'),
        file('.claude/e', 'too-many'),
        file('.mcp.json', 'sha256:mm'),
      ]),
    ).toEqual(['.claude/b', '.claude/c', '.claude/d', '.claude/e']);
  });

  it('names nothing in a snapshot it read in full', () => {
    expect(unvouchedPaths([file('.claude/a', 'sha256:aa')])).toEqual([]);
  });
});

describe('describeUnvouchedSettings', () => {
  it('names the root, every path, why it matters and what the operator can do', () => {
    expect(describeUnvouchedSettings(['.claude/b', '.claude/e'], '/w/lane-1')).toBe(
      "CLAUDE CODE SETTINGS OR GIT HOOKS NOT READABLE IN FULL — under /w/lane-1 the flight could not read .claude/b, .claude/e (unreadable, neither file nor folder, or past the watch's depth or size limit), so a later change there could go unseen; this flight does not start (THREAT-MODEL T16, T17). Make them readable files or remove them, and fly again.",
    );
  });
});

describe('describeSettingsChange', () => {
  it('names every changed file in one line, for the flight log', () => {
    expect(describeSettingsChange(['.claude/settings.json', '.mcp.json'])).toBe(
      'CLAUDE CODE SETTINGS OR GIT HOOKS CHANGED — .claude/settings.json, .mcp.json changed since takeoff; no further Claude Code session starts in this flight (THREAT-MODEL T16, T17)',
    );
  });
});

describe('withSettingsWatch — no session starts once a watched file changed', () => {
  it('passes every argument through, and the answer back, while nothing changed', async () => {
    const { port, calls } = recorder();
    const caps: InvokeCaps = { maxTurns: 3 };
    const watched = withSettingsWatch(port, () => []);
    await expect(watched.invoke('opus', 'p', 'session-1', caps)).resolves.toBe(ok);
    expect(calls).toEqual([['opus', 'p', 'session-1', caps]]);
  });

  it('starts nothing once a file changed, and answers like a CLI that never started', async () => {
    const { port, calls } = recorder();
    const watched = withSettingsWatch(port, () => ['.claude/settings.json']);
    await expect(watched.invoke('opus', 'p')).resolves.toEqual({
      stdout: SETTINGS_CHANGE_REFUSAL,
      exitCode: 1,
      envelope: null,
    });
    expect(calls).toEqual([]);
  });

  it('asks before every call, so a later call in the same firing is refused too', async () => {
    let changed: readonly string[] = [];
    const { port, calls } = recorder();
    const watched = withSettingsWatch(port, () => changed);
    await watched.invoke('opus', 'first');
    changed = ['.claude/settings.local.json'];
    const second = await watched.invoke('opus', 'second');
    expect(calls.map((call) => call[1])).toEqual(['first']);
    expect(second.exitCode).toBe(1);
  });

  it('the refusal names no file, so no file name can make it read as a quota message', async () => {
    // A skill folder may be called anything, rate-limit included; the firing
    // reads a dead session's output for quota words (resilience.ts).
    const refused = await withSettingsWatch(recorder().port, () => [
      '.claude/skills/rate-limit-quota/SKILL.md',
    ]).invoke('opus', 'p');
    expect(refused.stdout).toBe(SETTINGS_CHANGE_REFUSAL);
    expect(SETTINGS_CHANGE_REFUSAL).not.toContain('.claude');
    expect(
      detectQuotaFail({
        parsed: false,
        isError: false,
        exitCode: refused.exitCode,
        probeText: refused.stdout,
      }),
    ).toBe(false);
  });
});
