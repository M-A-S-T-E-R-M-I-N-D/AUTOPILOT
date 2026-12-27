// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The workshops in `samples/` stand alone, so their own tests are `node --test`
 * files that no part of this repository would run. This runs them, with a
 * stand-in for the tool, and holds the promises a sample makes about itself.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { soulBudgetCapUsd, soulOptsOutOfInternet, soulTurnCap } from '@autopilot/engine';
import { detectGate, generateStarterSoul, readFsSnapshot } from '@autopilot/onboarding';
import { gateLabelsOf } from '../../src/flight/preflight-facts.js';

const SAMPLES = fileURLToPath(new URL('../../../../samples', import.meta.url));

describe.each([
  ['suhina-beats', 'suhina-beat', 'GPL-3.0-or-later'],
  ['comfyui-pictures', 'comfyui-picture', 'GPL-3.0'],
])('samples/%s', (sample, name, licence) => {
  const workshop = `${SAMPLES}/${sample}`;
  const card = `${workshop}/.claude/skills/${name}`;

  it("passes the card's own tests, without the tool", () => {
    // node --test inside a test runner reports to its parent unless told not to.
    const { NODE_TEST_CONTEXT: _parent, ...env } = process.env;
    const files = readdirSync(`${card}/tests`).filter((file) => file.endsWith('.test.mjs'));
    const said = execFileSync(
      process.execPath,
      ['--test', '--test-reporter=tap', ...files.map((file) => `${card}/tests/${file}`)],
      { encoding: 'utf8', env, windowsHide: true },
    );
    expect(files).toContain('check.test.mjs');
    expect(said).toMatch(/^# pass [1-9]\d*$/m);
    expect(said).toMatch(/^# fail 0$/m);
  }, 60_000);

  it('is judged by its own check when a flight locks onto it', () => {
    expect(gateLabelsOf(workshop)).toEqual([`${name} check`]);
    // `npm test` is for a person without AUTOPILOT, and runs the same check.
    const { scripts } = JSON.parse(readFileSync(`${workshop}/package.json`, 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(scripts['test']).toBe(`node .claude/skills/${name}/scripts/check.mjs`);
  });

  it('starts with limits that the engine really reads', () => {
    const snapshot = readFsSnapshot(workshop);
    const soul = generateStarterSoul('made', detectGate(snapshot), undefined, snapshot);
    expect(soulBudgetCapUsd(soul)).toBe(2);
    expect(soulTurnCap(soul)).toBe(40);
    expect(soulOptsOutOfInternet(soul)).toBe(true);
  });

  it('names the tool, its licence and its check in the card', () => {
    const text = readFileSync(`${card}/SKILL.md`, 'utf8');
    expect(text).toContain(`\nname: ${name}\n`);
    expect(text).toContain(`\n  autopilot-tool-license: ${licence}\n`);
    expect(text).toMatch(/^ {2}autopilot-check: scripts\/check\.mjs$/m);
  });
});
