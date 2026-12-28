// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { skillRecord, skillsOfferedFromEvent, skillsUsedFromEvent } from '../src/skill-record.js';

describe('skillsOfferedFromEvent', () => {
  it('reads the names from the first event of a session', () => {
    const event = { type: 'system', subtype: 'init', skills: ['release-notes', 'verify'] };
    expect(skillsOfferedFromEvent(event)).toEqual(['release-notes', 'verify']);
  });

  it('tells a session with no skills from an event that says nothing about them', () => {
    expect(skillsOfferedFromEvent({ type: 'system', subtype: 'init', skills: [] })).toEqual([]);
    expect(skillsOfferedFromEvent({ type: 'system', subtype: 'init' })).toBeNull();
    expect(skillsOfferedFromEvent({ type: 'system', subtype: 'status', skills: [] })).toBeNull();
    expect(skillsOfferedFromEvent({ type: 'result', subtype: 'init', skills: [] })).toBeNull();
  });

  it('keeps only names', () => {
    const event = { type: 'system', subtype: 'init', skills: ['a', '', 7, null, 'b'] };
    expect(skillsOfferedFromEvent(event)).toEqual(['a', 'b']);
  });
});

describe('skillsUsedFromEvent', () => {
  const call = (input: unknown, name = 'Skill', type = 'tool_use') => ({ type, name, input });
  const said = (...content: unknown[]) => ({ type: 'assistant', message: { content } });

  it('reads the name of each skill the message calls, in order', () => {
    const event = said(call({ skill: 'verify' }), call({ skill: 'team:notes', args: 'x' }));
    expect(skillsUsedFromEvent(event)).toEqual(['verify', 'team:notes']);
  });

  it('reads nothing from other tools, other blocks and calls without a name', () => {
    const others = said(
      call({ skill: 'x' }, 'Bash'),
      call({ skill: 'x' }, 'Skill', 'text'),
      call({ skill: '' }),
      call({ skill: 7 }),
      call(undefined),
      null,
    );
    expect(skillsUsedFromEvent(others)).toEqual([]);
  });

  it('reads nothing from an event that is no assistant message', () => {
    const { message } = said(call({ skill: 'verify' }));
    expect(skillsUsedFromEvent({ type: 'user', message })).toEqual([]);
    expect(skillsUsedFromEvent({ type: 'assistant' })).toEqual([]);
    expect(skillsUsedFromEvent({ type: 'assistant', message: { content: 'text' } })).toEqual([]);
  });
});

describe('skillRecord', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'autopilot-skill-'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const writeSkill = (folder: string, text: string): void => {
    mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, folder, 'SKILL.md'), text);
  };

  it('hashes the text of a skill that the project holds', () => {
    writeSkill('.claude/skills/notes.v2', 'how to write notes');
    const hash = createHash('sha256').update('how to write notes').digest('hex');
    expect(skillRecord(root, 'notes.v2')).toEqual({ name: 'notes.v2', hash });
  });

  it('has no hash for a skill from elsewhere', () => {
    expect(skillRecord(root, 'verify')).toEqual({ name: 'verify', hash: null });
  });

  it('never reads outside the folder of the skills', () => {
    writeSkill('secret', 'not a skill');
    writeSkill('.claude/skills/a/b', 'deeper');
    for (const name of ['../../secret', 'a/b', '..', 'a/../../../secret'])
      expect(skillRecord(root, name)).toEqual({ name, hash: null });
  });
});
