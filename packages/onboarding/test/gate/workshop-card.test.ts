// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { detectGate } from '../../src/gate/detect.js';
import { makeFsSnapshot } from '../../src/gate/snapshot.js';
import { readWorkshop, CANNOT_JUDGE_EXIT } from '../../src/gate/workshop-card.js';
import { generateStarterSoul } from '../../src/onboard/soul.js';

const CARD = '.claude/skills/tiny-beat/SKILL.md';
const CHECK = '.claude/skills/tiny-beat/scripts/check.mjs';
const PACKAGE = JSON.stringify({ scripts: { test: 'node -e 0' } });

const DESCRIPTION = 'description: Make a tiny v1.2 beat. Use it for tests.';
const card = (...metadata: readonly string[]): string =>
  ['---', 'name: tiny-beat', DESCRIPTION, 'metadata:', ...metadata, '---', '', '# A beat', ''].join(
    '\n',
  );
const GOOD = card(
  '  autopilot-tool: Tiny',
  '  autopilot-source: https://tiny.example/tool',
  '  autopilot-needs: tiny-cli   # a program on the PATH',
  '  autopilot-check: "scripts/check.mjs"',
);

const snap = (text: string, files: readonly string[] = [CHECK]) =>
  makeFsSnapshot({
    files: ['package.json', CARD, ...files],
    contents: { 'package.json': PACKAGE, [CARD]: text },
  });

describe('a workshop: a folder whose card names its own check', () => {
  it('is judged by that check alone, whatever package.json says', () => {
    const { spec, ambiguity } = detectGate(snap(GOOD));
    expect(spec).toEqual({
      ecosystem: 'workshop',
      test: {
        bin: 'node',
        args: [CHECK],
        label: 'tiny-beat check',
        cannotJudgeExit: CANNOT_JUDGE_EXIT,
      },
    });
    expect(ambiguity).toBe('single');
  });

  it('knows the tool and what it needs', () => {
    expect(readWorkshop(snap(GOOD))).toEqual({
      kind: 'card',
      card: {
        name: 'tiny-beat',
        tool: 'Tiny',
        needs: 'tiny-cli',
        makes: 'Make a tiny v1.2 beat.',
        source: 'https://tiny.example/tool',
        show: null,
        check: CHECK,
      },
    });
  });

  it('reads a header with a blank line above it and spaces after ---', () => {
    const text = card('  autopilot-check: scripts/check.mjs').replaceAll('---', '---  ');
    expect(readWorkshop(snap(`\n${text}`)).kind).toBe('card');
  });

  it('calls a card without a readable header broken, not an ordinary folder', () => {
    for (const text of [
      'metadata:\n  autopilot-check: x.mjs',
      '# Title\n---\n  autopilot-check: x\n---',
    ])
      expect(readWorkshop(snap(text)).kind).toBe('broken');
  });

  it('is not fooled by a skill that only mentions the key', () => {
    const text = ['---', 'name: x', 'description: Never edit autopilot-check by hand.', '---'];
    expect(readWorkshop(snap([...text, '  autopilot-check: x.mjs'].join('\n'))).kind).toBe('none');
  });

  it('reads a description that starts on the next line', () => {
    const text = card('  autopilot-check: scripts/check.mjs').replace(
      DESCRIPTION,
      'description: >\n  Make a loop.\n  Use it often.',
    );
    expect(readWorkshop(snap(text))).toMatchObject({ card: { makes: 'Make a loop.' } });
  });

  it('shows one kind of sound or picture from one folder, and nothing else', () => {
    const shown = (show: string) =>
      readWorkshop(snap(card(`  autopilot-show: ${show}`, '  autopilot-check: scripts/check.mjs')));
    for (const show of ['out/*.wav', 'out/pictures/*.png'])
      expect(shown(show)).toMatchObject({ card: { show } });
    for (const show of ['out/*.html', 'out/*.svg', '../out/*.wav', '/out/*.wav', 'out/*', '*.wav'])
      expect(shown(show)).toMatchObject({ problem: expect.stringContaining('autopilot-show') });
  });

  it('makes a link of nothing but an https address', () => {
    for (const source of ['javascript:alert(1)', 'http://tiny.example', 'https://a b', '']) {
      const text = card(`  autopilot-source: ${source}`, '  autopilot-check: scripts/check.mjs');
      expect(readWorkshop(snap(text))).toMatchObject({ card: { source: null } });
    }
  });

  it('reads a card saved by a Windows editor', () => {
    expect(detectGate(snap(`\uFEFF${GOOD.replaceAll('\n', '\r\n')}`)).spec.ecosystem).toBe(
      'workshop',
    );
  });

  it.each([
    ['a plain skill', card('  autopilot-tool: Tiny')],
    ['the key in the text below the header', `${card('  a: b')}\n  autopilot-check: x.mjs\n`],
  ])('leaves %s to the other detectors', (_, text) => {
    expect(readWorkshop(snap(text))).toEqual({ kind: 'none' });
    expect(detectGate(snap(text)).spec.ecosystem).toBe('js');
  });

  it.each([
    ['is missing', 'scripts/other.mjs', /scripts\/other\.mjs/],
    ['leaves the card', '../../../evil.mjs', /inside the card/],
    ['is absolute', '/tmp/check.mjs', /inside the card/],
    ['is empty', '', /inside the card/],
    ['holds a shell sign', 'scripts/a&b.mjs', /inside the card/],
    ['is no Node.js script', 'scripts/check.exe', /\.mjs/],
  ])('refuses a check that %s, and never falls back to package.json', (_, check, why) => {
    const files = [CHECK, '.claude/skills/tiny-beat/scripts/check.exe'];
    const broken = snap(card(`  autopilot-check: ${check}`), files);
    const { spec } = detectGate(broken);
    expect(spec).toMatchObject({ ecosystem: 'workshop', problem: expect.stringMatching(why) });
    expect(spec.test).toBeUndefined();
    expect(spec.problem).toContain(CARD);
  });

  it('names a card whose check is written in a form it does not read', () => {
    for (const line of [
      'metadata: { autopilot-check: x.mjs }',
      'metadata:\n  { autopilot-tool: Tiny, autopilot-check: x.mjs }',
      'metadata:\n  autopilot_check: x.mjs',
      'autopilot-check: x.mjs',
    ]) {
      const text = ['---', line, '---'].join('\n');
      expect(detectGate(snap(text)).spec.problem).toMatch(/line of its own/);
    }
  });

  it('reads a card whose file name is in small letters', () => {
    const path = CARD.replace('SKILL.md', 'skill.md');
    const folder = makeFsSnapshot({ files: [path, CHECK], contents: { [path]: GOOD } });
    expect(readWorkshop(folder).kind).toBe('card');
  });

  it('refuses two cards in one folder', () => {
    const second = '.claude/skills/other/SKILL.md';
    const both = makeFsSnapshot({
      files: [CARD, CHECK, second],
      contents: { [CARD]: GOOD, [second]: GOOD },
    });
    expect(detectGate(both).spec.problem).toMatch(/one card/);
  });
});

describe('the first SOUL of a workshop', () => {
  it('says what to make and starts with low limits', () => {
    const soul = generateStarterSoul('beats', detectGate(snap(GOOD)), undefined, snap(GOOD));
    expect(soul).toContain('Tiny');
    for (const line of ['Budget: $2', 'Turns: 40', 'Internet: off'])
      expect(soul.split('\n')).toContain(line);
  });

  it('leaves another project without those lines', () => {
    expect(
      generateStarterSoul('x', detectGate(snap('# text')), undefined, snap('# text')),
    ).not.toContain('Budget:');
  });
});
