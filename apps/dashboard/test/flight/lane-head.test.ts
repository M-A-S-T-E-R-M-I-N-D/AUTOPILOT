// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  FRESH_LANE,
  LANE_FIRING_STARTED_EVENT,
  LANE_HEAD_UNVERIFIED_EVENT,
  LANE_HEAD_VERIFIED_EVENT,
  laneHeadAfterFiring,
  laneHeadAfterSettingsCheck,
  laneHeadAtLaunch,
  latestLaneHeadMarker,
  type FiringVerdictLike,
} from '../../src/flight/lane-head.js';

function record(over: Partial<FiringVerdictLike>): FiringVerdictLike {
  return {
    firing: 109,
    gateResult: 'passed',
    headAdvanced: true,
    gateChecks: [{ pass: true }],
    gateError: null,
    ...over,
  };
}

const unverified = { verified: false, reason: 'earlier' } as const;

describe('laneHeadAfterFiring — only a gate-judged head is ever published', () => {
  it('a green gate verifies the head, naming the firing', () => {
    expect(laneHeadAfterFiring(unverified, record({ gateResult: 'passed' }))).toEqual({
      verified: true,
      reason: 'firing 109 gate green',
    });
  });

  it('a project with no gate still publishes, and the reason never says green', () => {
    expect(laneHeadAfterFiring(unverified, record({ gateResult: 'unchecked' }))).toEqual({
      verified: true,
      reason: 'firing 109 published unchecked: the project has no gate',
    });
  });

  it('an unverifiable firing whose commit stayed in place clears verification with the recorded reason', () => {
    expect(
      laneHeadAfterFiring(
        FRESH_LANE,
        record({
          gateResult: 'unverifiable',
          gateError:
            'refused: uncommitted changes remain after the commit — the gate cannot verify the commit in isolation',
        }),
      ),
    ).toEqual({
      verified: false,
      reason:
        'firing 109 unverifiable: refused: uncommitted changes remain after the commit — the gate cannot verify the commit in isolation',
    });
    expect(
      laneHeadAfterFiring(FRESH_LANE, record({ gateResult: 'unverifiable', gateError: null })),
    ).toEqual({ verified: false, reason: 'firing 109 unverifiable: no reason recorded' });
  });

  it('an unverifiable firing that committed nothing leaves the head as it was — the same object', () => {
    const r = record({ gateResult: 'unverifiable', headAdvanced: false });
    expect(laneHeadAfterFiring(FRESH_LANE, r)).toBe(FRESH_LANE);
    expect(laneHeadAfterFiring(unverified, r)).toBe(unverified);
  });

  it('a checkpoint is never published — green telemetry gate, red one, or none', () => {
    const parked = {
      verified: false,
      reason: 'firing 109 checkpointed: an unfinished unit is never published',
    };
    for (const gateChecks of [
      [{ pass: true }, { pass: true }],
      [{ pass: true }, { pass: false }],
      [],
    ]) {
      expect(
        laneHeadAfterFiring(
          FRESH_LANE,
          record({ gateResult: 'checkpointed', headAdvanced: false, gateChecks }),
        ),
      ).toEqual(parked);
    }
  });

  it('a revert, a no-commit and a skipped firing keep the previous state — the same object', () => {
    for (const gateResult of ['reverted', 'no-commit', 'skipped'] as const) {
      expect(laneHeadAfterFiring(FRESH_LANE, record({ gateResult }))).toBe(FRESH_LANE);
      expect(laneHeadAfterFiring(unverified, record({ gateResult }))).toBe(unverified);
    }
  });
});

describe('laneHeadAfterSettingsCheck — a head that may carry changed Claude Code settings is never published (THREAT-MODEL T16)', () => {
  it('nothing changed: the head as it was — the same object', () => {
    const green = { verified: true, reason: 'firing 109 gate green' };
    expect(laneHeadAfterSettingsCheck(green, [], 'after firing 109')).toBe(green);
  });

  it('a changed settings file parks even a green head, naming when it was found and every file', () => {
    expect(
      laneHeadAfterSettingsCheck(
        { verified: true, reason: 'firing 109 gate green' },
        ['.claude/settings.json', '.claude/settings.local.json'],
        'after firing 109',
      ),
    ).toEqual({
      verified: false,
      reason:
        'Claude Code settings changed since takeoff (.claude/settings.json, .claude/settings.local.json), found after firing 109: a head that may carry the change is never published',
    });
  });

  it('a change found only at flight end parks the head the same way', () => {
    expect(laneHeadAfterSettingsCheck(FRESH_LANE, ['.mcp.json'], 'at flight end')).toEqual({
      verified: false,
      reason:
        'Claude Code settings changed since takeoff (.mcp.json), found at flight end: a head that may carry the change is never published',
    });
  });
});

describe('latestLaneHeadMarker — the newest persisted marker for this branch', () => {
  const row = (type: string, payload: string | null) => ({ type, payload });

  it('returns the first matching row (rows arrive newest first), with its verdict and sha', () => {
    const rows = [
      row('other-event', '{"branch":"lane-a","sha":"ffff"}'),
      row(LANE_HEAD_UNVERIFIED_EVENT, '{"branch":"lane-b","sha":"bbbb","reason":"other lane"}'),
      row(
        LANE_HEAD_UNVERIFIED_EVENT,
        '{"branch":"lane-a","sha":"aaaa","reason":"firing 109 unverifiable"}',
      ),
      row(LANE_HEAD_VERIFIED_EVENT, '{"branch":"lane-a","sha":"9999","reason":"older"}'),
    ];
    expect(latestLaneHeadMarker(rows, 'lane-a')).toEqual({
      verified: false,
      sha: 'aaaa',
      reason: 'firing 109 unverifiable',
      isUnfinished: false,
    });
    expect(latestLaneHeadMarker(rows, 'lane-b')).toEqual({
      verified: false,
      sha: 'bbbb',
      reason: 'other lane',
      isUnfinished: false,
    });
  });

  it('a verified marker reads as verified, and a missing reason is empty', () => {
    expect(
      latestLaneHeadMarker(
        [row(LANE_HEAD_VERIFIED_EVENT, '{"branch":"lane-a","sha":"1111"}')],
        'lane-a',
      ),
    ).toEqual({ verified: true, sha: '1111', reason: '', isUnfinished: false });
  });

  it('a firing that began and was never answered for is the newest row, with what was known before it', () => {
    const rows = [
      row(LANE_FIRING_STARTED_EVENT, '{"branch":"lane-a","sha":"1111","verified":true}'),
      row(LANE_HEAD_VERIFIED_EVENT, '{"branch":"lane-a","sha":"1111"}'),
    ];
    expect(latestLaneHeadMarker(rows, 'lane-a')).toMatchObject({
      verified: true,
      sha: '1111',
      isUnfinished: true,
    });
    // A lane that was already set aside stays so: the start of a firing proves nothing.
    const parked = [
      row(LANE_FIRING_STARTED_EVENT, '{"branch":"lane-a","sha":"1111","verified":false}'),
    ];
    expect(latestLaneHeadMarker(parked, 'lane-a')).toMatchObject({
      verified: false,
      isUnfinished: true,
    });
  });

  it('skips malformed rows — null payload, bad JSON, a non-string sha — and answers null with nothing left', () => {
    const rows = [
      row(LANE_HEAD_UNVERIFIED_EVENT, null),
      row(LANE_HEAD_UNVERIFIED_EVENT, 'not json'),
      row(LANE_HEAD_UNVERIFIED_EVENT, '{"branch":"lane-a","sha":7}'),
      row(LANE_HEAD_UNVERIFIED_EVENT, '{"branch":"lane-z","sha":"zzzz"}'),
    ];
    expect(latestLaneHeadMarker(rows, 'lane-a')).toBeNull();
    expect(latestLaneHeadMarker([], 'lane-a')).toBeNull();
  });
});

describe('laneHeadAtLaunch — a parked head stays parked only while it is the same commit', () => {
  const marker = { verified: false, sha: 'aaaa', reason: 'x', isUnfinished: false };

  it('a head that moved during a firing that never ended is a commit nobody tested', () => {
    const started = { ...marker, verified: true, isUnfinished: true };
    expect(laneHeadAtLaunch(started, 'bbbb')).toEqual({
      verified: false,
      reason: 'the last flight ended before its checks did: nobody tested this head',
    });
    // Stopped before it committed: the head is what it was, and so is its verdict.
    expect(laneHeadAtLaunch(started, 'aaaa')).toBe(FRESH_LANE);
    expect(laneHeadAtLaunch({ ...started, verified: false }, 'aaaa').verified).toBe(false);
  });

  it('no marker, or a verified one, is a fresh lane', () => {
    expect(laneHeadAtLaunch(null, 'aaaa')).toBe(FRESH_LANE);
    expect(laneHeadAtLaunch({ ...marker, verified: true }, 'bbbb')).toBe(FRESH_LANE);
  });

  it('an unverified marker naming the current head keeps the lane parked, carrying the reason', () => {
    expect(laneHeadAtLaunch({ ...marker, reason: 'firing 109 unverifiable' }, 'aaaa')).toEqual({
      verified: false,
      reason: 'parked since a previous flight: firing 109 unverifiable',
    });
  });

  it('an unverified marker for a head that has since moved is judged afresh', () => {
    expect(laneHeadAtLaunch(marker, 'bbbb')).toEqual({
      verified: true,
      reason: 'the lane head moved since it was marked unverified',
    });
  });
});

describe('fly.ts wiring (source census)', () => {
  const flySource = readFileSync(
    fileURLToPath(new URL('../../src/fly.ts', import.meta.url)),
    'utf8',
  );

  it('the launch catch-up, the per-firing sync-back and the flight-end sync-back all yield to an unverified head', () => {
    // Launch: the catch-up merges the lane into the shared checkout only when the head is verified.
    expect(flySource).toMatch(
      /if \(sync\.catchUp\) \{\n(?:\s*\/\/[^\n]*\n)*\s*if \(laneHead\.verified\) \{/,
    );
    expect(flySource).toContain('catch-up sync withheld:');
    // Per firing: the record moves the bit, a changed Claude Code settings file parks it whatever the
    // gate said (THREAT-MODEL T16), a real transition is persisted, and the sync-back waits for green.
    expect(flySource).toMatch(
      /const next = laneHeadAfterSettingsCheck\(\n\s*laneHeadAfterFiring\(laneHead, outcome\.record\),\n\s*claudeSettingsChanged\(\),\n\s*`after firing \$\{outcome\.record\.firing\}`,\n\s*\);\n\s*laneHead = next;\n(?:\s*\/\/[^\n]*\n)*\s*recordLaneHead\(laneHead, await vcs\.head\(\)\);\n\s*if \(!laneHead\.verified\) \{/,
    );
    // Every firing is announced before anything else in it can commit.
    expect(flySource).toMatch(
      /buildPrompt: async \(firing, retro\) => \{\n[^\n]*\n[^\n]*\n\s*if \(!\(await recordFiringStart\(firing\)\)\) return null;/,
    );
    expect(flySource).toContain('sync-back withheld:');
    // Flight end: the settings are looked at once more after the last session, a change parks the
    // head (and is persisted), and only then does the final sync-back read the bit; a withheld one
    // takes the existing stranded-work path (log, event, inbox task).
    expect(flySource).toMatch(
      /const finalHead = laneHeadAfterSettingsCheck\(\s*laneHead,\s*claudeSettingsChanged\(\),\s*'at flight end',?\s*\);\n\s*if \(finalHead !== laneHead\) \{\n\s*laneHead = finalHead;\n\s*recordLaneHead\(laneHead, await vcs\.head\(\)\);\n\s*\}\n(?:[^\n]*\n){0,12}?\s*const finalSync: SyncWorktreeBranchResult = laneHead\.verified\n\s*\? await syncWorktreeBranch\(/,
    );
    expect(flySource).toContain('an unverified head is never published');
  });

  it("the stranded-work inbox task is filed with a value the schema accepts, and only the store's answer counts as filed", () => {
    expect(flySource).not.toContain("dimension: 'process'");
    expect(flySource).toMatch(/const filed = createTask\(\s*store,/);
    // Inbox, not board: firings must never claim a strand task as work.
    expect(flySource).toMatch(
      /title: strandTitle\.slice\(0, 300\),\s*body,\s*(?:\/\/[^\n]*\n\s*)*status: 'needs_approval',/,
    );
    expect(flySource).toContain('stranded-work task could NOT be filed');
  });

  it('a head parked by a previous flight is moved aside at launch and the lane flies fresh', () => {
    expect(flySource).toMatch(
      /if \(!laneHead\.verified\) \{\n(?:\s*\/\/[^\n]*\n)*\s*const aside = await parkAsideWorktreeHead\(\s*worktreePlan\.path,\s*worktreePlan\.branch,\s*targetBranch,?\s*\);/,
    );
    expect(flySource).toContain('parked head moved aside:');
    expect(flySource).toContain('laneHead = FRESH_LANE;');
    expect(flySource).toContain('refs/autopilot/parked/${worktreePlan.branch}/');
  });

  it('the launch reads the persisted marker for this lane branch and judges the head it found', () => {
    expect(flySource).toMatch(
      /laneHead = readLaneHeadAtLaunch\(store, laneAt\(await laneVcs\.head\(\)\)\);/,
    );
    // After the lane moved to the target's tip, the row of a firing that never ended is closed.
    expect(flySource).toMatch(
      /lane worktree left as-is: [^\n]*\n\s*\);\n\s*\}\n(?:\s*\/\/[^\n]*\n)*\s*recordLaneHead\(laneHead, await laneVcs\.head\(\)\);/,
    );
  });
});
