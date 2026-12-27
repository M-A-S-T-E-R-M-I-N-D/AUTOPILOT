// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  followsOwnRules,
  hasOwnRules,
  operatorLayer,
  ownPermissions,
  ownRulesLog,
  ownRulesReach,
  ownRulesState,
  projectLeavesRulesOut,
  saveOwnRulesChoice,
} from '../../src/flight/own-rules.js';

let box: string;
let home: string;
let choice: string;
const put = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const settings = (value: unknown): void =>
  put(join(home, '.claude', 'settings.json'), JSON.stringify(value));

beforeEach(() => {
  box = mkdtempSync(join(tmpdir(), 'own-rules-'));
  home = join(box, 'home');
  choice = join(box, 'state', 'own-rules.json');
  mkdirSync(home);
});
afterEach(() => rmSync(box, { recursive: true, force: true }));

describe("the choice to follow the person's own rule files", () => {
  it('is yes until somebody says no, also with a broken or odd file', () => {
    expect(followsOwnRules(choice)).toBe(true);
    for (const text of ['{', 'null', '[]', '{"include":"no"}', '{"include":0}']) {
      put(choice, text);
      expect(followsOwnRules(choice), text).toBe(true);
    }
  });

  it('is kept, both ways, with no half-written file left behind', () => {
    saveOwnRulesChoice(choice, false);
    expect(followsOwnRules(choice)).toBe(false);
    saveOwnRulesChoice(choice, true);
    expect(followsOwnRules(choice)).toBe(true);
    expect(readdirSync(dirname(choice))).toEqual(['own-rules.json']);
  });
});

describe('which rule files there are, and from where they are found', () => {
  it('sees a CLAUDE.md, an AGENTS.md or a rule in any folder below rules', () => {
    expect(hasOwnRules(join(home, '.claude'))).toBe(false);
    put(join(home, '.claude', 'rules', 'notes.txt'), 'x');
    expect(hasOwnRules(join(home, '.claude'))).toBe(false);
    for (const file of ['rules/deep/one.md', 'CLAUDE.md', 'AGENTS.md']) {
      rmSync(join(home, '.claude'), { recursive: true, force: true });
      put(join(home, '.claude', file), 'never push');
      expect(hasOwnRules(join(home, '.claude')), file).toBe(true);
    }
  });

  it('reaches a folder below the home folder only', () => {
    expect(ownRulesReach(join(home, 'shop'), home)).toBe(true);
    expect(ownRulesReach(join(home.toUpperCase(), 'shop', 'deep'), home)).toBe(true);
    expect(ownRulesReach(join(box, 'home-two', 'shop'), home)).toBe(false);
    expect(ownRulesReach(home, home)).toBe(false);
  });

  it('follows a link to where the folder really is', () => {
    mkdirSync(join(box, 'disk', 'shop'), { recursive: true });
    symlinkSync(join(box, 'disk'), join(home, 'code'), 'junction');
    expect(ownRulesReach(join(home, 'code', 'shop'), home)).toBe(false);
    symlinkSync(home, join(box, 'home-link'), 'junction');
    mkdirSync(join(home, 'shop'));
    expect(ownRulesReach(join(home, 'shop'), join(box, 'home-link'))).toBe(true);
    // Not there yet, and named through the link.
    expect(ownRulesReach(join(box, 'home-link', 'new', 'deep'), home)).toBe(true);
    expect(ownRulesReach(join(home, 'code', 'new'), home)).toBe(false);
  });

  it('sees a project that leaves rule files out', () => {
    const shop = join(home, 'shop');
    expect(projectLeavesRulesOut(shop)).toBe(false);
    for (const [text, isOut] of [
      ['{"claudeMdExcludes":["**/.claude/**"]}', true],
      ['{"claudeMdExcludes":[]}', false],
      ['{', false],
    ] as const) {
      put(join(shop, '.claude', 'settings.json'), text);
      expect(projectLeavesRulesOut(shop), text).toBe(isOut);
    }
  });
});

describe('what the page says about a launch', () => {
  const stateOf = (folder: string, engines = ['claude'], env: NodeJS.ProcessEnv = {}) =>
    ownRulesState(folder, engines, { choicePath: choice, home, env });
  const plain = { include: true, projectLeavesOut: false, otherEngine: false };
  const ownFile = (): void => put(join(home, '.claude', 'CLAUDE.md'), 'never push');

  it('is nothing without rule files or without a folder', () => {
    expect(stateOf(join(home, 'shop'))).toEqual({ ...plain, kind: 'none' });
    ownFile();
    expect(stateOf('')).toEqual({ ...plain, kind: 'none' });
  });

  it('is a switch below the home folder, and out of reach elsewhere', () => {
    ownFile();
    expect(stateOf(join(home, 'shop'))).toEqual({ ...plain, kind: 'switch' });
    expect(stateOf(join(box, 'work'))).toEqual({ ...plain, kind: 'out-of-reach' });
    saveOwnRulesChoice(choice, false);
    expect(stateOf(join(home, 'shop'))).toEqual({ ...plain, kind: 'switch', include: false });
  });

  it('is out of reach when Claude Code keeps the files in a folder of their own', () => {
    ownFile();
    const other = join(box, 'other');
    const env = { CLAUDE_CONFIG_DIR: other };
    expect(stateOf(join(home, 'shop'), ['claude'], env).kind).toBe('switch');
    put(join(other, 'rules', 'one.md'), 'never push');
    expect(stateOf(join(home, 'shop'), ['claude'], env).kind).toBe('out-of-reach');
    const same = { CLAUDE_CONFIG_DIR: join(home, '.claude') };
    expect(stateOf(join(home, 'shop'), ['claude'], same).kind).toBe('switch');
  });

  it('says that the project leaves files out, only while they would be followed', () => {
    ownFile();
    put(join(home, 'shop', '.claude', 'settings.json'), '{"claudeMdExcludes":["**"]}');
    expect(stateOf(join(home, 'shop')).projectLeavesOut).toBe(true);
    saveOwnRulesChoice(choice, false);
    expect(stateOf(join(home, 'shop')).projectLeavesOut).toBe(false);
  });

  it('names a lane on another engine when there is anything it does not know', () => {
    const shop = join(home, 'shop');
    expect(stateOf(shop, ['codex']).otherEngine).toBe(false);
    settings({ permissions: { deny: ['Bash(rm:*)'] } });
    expect(stateOf(shop, ['codex'])).toEqual({ ...plain, kind: 'none', otherEngine: true });
    ownFile();
    expect(stateOf(shop, ['claude', 'gemini'])).toEqual({
      ...plain,
      kind: 'switch',
      otherEngine: true,
    });
    expect(stateOf(shop, ['gemini']).kind).toBe('none');
    put(join(home, '.claude', 'settings.json'), '{');
    expect(stateOf(shop, ['codex']).otherEngine).toBe(true);
  });
});

describe("the person's own permission rules", () => {
  it('reads what is denied and what must be asked, and never what is allowed', () => {
    settings({ permissions: { allow: ['Bash'], deny: ['Bash(rm:*)', 7], ask: ['WebFetch'] } });
    expect(ownPermissions(join(home, '.claude'))).toStrictEqual({
      deny: ['Bash(rm:*)'],
      ask: ['WebFetch'],
    });
  });

  it('has none without a file, or with a file that names none', () => {
    const none = { deny: [], ask: [] };
    expect(ownPermissions(join(home, '.claude'))).toEqual(none);
    for (const value of [{}, null, { permissions: null }, { permissions: { deny: 'Bash' } }]) {
      settings(value);
      expect(ownPermissions(join(home, '.claude')), JSON.stringify(value)).toEqual(none);
    }
  });

  it('reads a file saved with a byte order mark', () => {
    put(join(home, '.claude', 'settings.json'), '\uFEFF{"permissions":{"deny":["Bash(rm:*)"]}}');
    expect(ownPermissions(join(home, '.claude')).deny).toEqual(['Bash(rm:*)']);
  });

  // `/x` is relative to the settings file it stands in, and a flight's is elsewhere.
  it('writes out the place of a path that is relative to the settings file', () => {
    const beside = resolve(home, '.claude')
      .replace(/\\/g, '/')
      .replace(/^([A-Za-z]):/, (_all, drive: string) => `/${drive.toLowerCase()}`);
    const asIs = [
      'Read(//etc/**)',
      'Read(~/x)',
      'Read(./x)',
      'Read(!/x)',
      'Bash(/bin/rm:*)',
      'Read',
    ];
    settings({ permissions: { deny: ['Read(/secrets/**)', ...asIs], ask: ['Edit(/a (b).md)'] } });
    expect(ownPermissions(join(home, '.claude'))).toEqual({
      deny: [`Read(/${beside}/secrets/**)`, ...asIs],
      ask: [`Edit(/${beside}/a (b).md)`],
    });
  });

  it('refuses a settings.json that is there and is no file', () => {
    mkdirSync(join(home, '.claude', 'settings.json'), { recursive: true });
    expect(() => ownPermissions(join(home, '.claude'))).toThrow('cannot be read');
  });

  it('refuses a file that it cannot read, and names it', () => {
    put(join(home, '.claude', 'settings.json'), '{ "permissions": ');
    expect(() => ownPermissions(join(home, '.claude'))).toThrow(
      `your Claude settings cannot be read, so a flight cannot know what they forbid: ${join(home, '.claude', 'settings.json')}`,
    );
  });
});

describe('what a flight takes over', () => {
  it('always carries the permission rules; the rule files stay out only by choice', () => {
    settings({ permissions: { deny: ['Bash(rm:*)'] } });
    const permissions = { deny: ['Bash(rm:*)'], ask: [] };
    expect(operatorLayer(choice, {}, home)).toStrictEqual({ permissions });
    saveOwnRulesChoice(choice, false);
    expect(operatorLayer(choice, {}, home)).toStrictEqual({
      permissions,
      leaveOutRulesOf: [home, realpathSync.native(home)],
    });
  });

  it('reads the settings where Claude Code was told to keep them', () => {
    const other = join(box, 'other');
    put(join(other, 'settings.json'), '{"permissions":{"ask":["WebFetch"]}}');
    expect(operatorLayer(choice, { CLAUDE_CONFIG_DIR: other }, home).permissions).toEqual({
      deny: [],
      ask: ['WebFetch'],
    });
  });
});

describe('what the log says at takeoff', () => {
  const permissions = { deny: ['Bash(rm:*)', 'WebFetch'], ask: ['Edit(x)'] };

  it('counts the rules that hold, and names a tool that is forbidden altogether', () => {
    expect(ownRulesLog({ permissions }, 'claude', false)).toEqual([
      'Your own Claude settings count here: 2 deny and 1 ask rule(s). Nobody can answer during a flight, so an ask is refused too.',
      'They forbid these tools altogether: WebFetch.',
    ]);
    expect(ownRulesLog({ permissions: { deny: [], ask: [] } }, 'claude', false)).toEqual([]);
  });

  it('says that they do not count on another engine', () => {
    expect(ownRulesLog({ permissions }, 'codex', true)).toEqual([
      '⚠ This lane flies on codex, which does not know your Claude settings: 2 deny and 1 ask rule(s) do not count here.',
    ]);
    expect(ownRulesLog({}, 'codex', true)).toEqual([]);
  });

  it('warns that the project leaves rule files out, unless the person does so too', () => {
    expect(ownRulesLog({}, 'claude', true)[0]).toContain('claudeMdExcludes');
    expect(ownRulesLog({ leaveOutRulesOf: [home] }, 'claude', true)).toEqual([]);
  });
});

describe('where a flight takes them over', () => {
  const read = (name: string): string =>
    readFileSync(fileURLToPath(new URL(`../../src/${name}`, import.meta.url)), 'utf8');

  it('passes them to every session on Claude, and refuses when they cannot be read', () => {
    const fly = read('fly.ts');
    expect(fly).toContain('buildFlightSettings(flightRoot, guardScriptPath, operator)');
    expect(fly).toMatch(
      /operator = operatorLayer\([^;]+;\s+\} catch \(error\) \{[^}]+\}`\);\s+out\([^;]+;\s+process\.exitCode = 1;\s+return;/,
    );
    // The commit reviewer, the firings, the merge agent, and the board triage
    // (its own test holds the other end): each has the file.
    expect(fly.match(/new (?:Streaming)?ClaudeCliModel\(/g)).toHaveLength(3);
    expect(fly.match(/settingsPath: guardSettingsPath,/g)).toHaveLength(4);
    expect(read('server/main.ts')).toMatch(
      /buildFlightSettings\(\s*root,\s*guardHookScriptPath\(\),\s*operatorLayer\(ownRulesPath\),?\s*\)/,
    );
  });
});
