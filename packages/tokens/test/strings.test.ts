// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { LOCALE_NAMES } from '../src/locales.js';
import { STRINGS, translate, type StringKey } from '../src/strings.js';

/** Keys whose value is deliberately identical in every locale — Latin-script
 *  mode names (like "KEEPER" and "OTLP" elsewhere in the table) that
 *  `strings.ts` documents as staying untranslated by design, and the
 *  punctuation-only `{slot}` templates (a product name beside a version, or
 *  separators between server-sent clauses) that carry no prose to translate. */
const LATIN_SCRIPT_KEYS: ReadonlySet<StringKey> = new Set<StringKey>([
  'personaGenius',
  // The Settings popover's font choice names the typeface itself (epic 0029).
  'prefFontBarlow',
  'personaArchitect',
  'flightRowWatchdogSuffix',
  'connectCliVersion',
  'connectStatusLine',
  'connectTestStatusLine',
  // The Keeper queue's source chip for a pull request: "PR" is the Latin
  // acronym every locale's developers use, the same way KEEPER stays KEEPER.
  'keeperSourcePr',
  // The tasks screen's Source filter box for an imported issue names the
  // product, which every locale's table already writes as "GitHub".
  'taskSourceGithub',
  // The CONNECT popover's cloud auth modes name the products themselves
  // (epic 0036), as the providers write them in every language.
  'authModeBedrock',
  'authModeVertex',
  // The fly bar's Engine select names the CLIs themselves (epic 0036).
  'engineClaude',
  'engineCodex',
  'engineGemini',
  // A running flight row's engine clause is punctuation around that name and
  // the model id (epic 0036).
  'flightRowEngineSuffix',
  'flightRowEngineModelSuffix',
  // A lane card's engine chip is the same punctuation around the engine name
  // and its backend (epic 0036).
  'laneEngineChip',
]);

describe('STRINGS', () => {
  it('has a table for every known locale', () => {
    for (const name of LOCALE_NAMES) {
      expect(STRINGS[name]).toBeTruthy();
    }
  });

  it('every locale defines the same key set as English', () => {
    const enKeys = Object.keys(STRINGS.en).sort();
    for (const name of LOCALE_NAMES) {
      expect(Object.keys(STRINGS[name]).sort()).toEqual(enKeys);
    }
  });

  it('no translated string is empty', () => {
    for (const name of LOCALE_NAMES) {
      for (const value of Object.values(STRINGS[name])) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('non-English locales translate every key except the Latin-script mode names', () => {
    for (const name of LOCALE_NAMES) {
      if (name === 'en') continue;
      for (const [key, value] of Object.entries(STRINGS[name])) {
        if (LATIN_SCRIPT_KEYS.has(key as StringKey)) continue;
        expect(value, `${name}.${key} is identical to English — untranslated?`).not.toBe(
          STRINGS.en[key as StringKey],
        );
      }
    }
  });

  it('every locale carries exactly the {placeholder}s its English source defines', () => {
    const placeholders = (text: string): string[] => (text.match(/\{[a-z]+\}/gi) ?? []).sort();
    for (const name of LOCALE_NAMES) {
      for (const [key, value] of Object.entries(STRINGS[name])) {
        expect(placeholders(value), `${name}.${key}`).toEqual(
          placeholders(STRINGS.en[key as StringKey]),
        );
      }
    }
  });
});

/**
 * The Hebrew table keeps one word for one idea. Each pattern is a wrong or
 * second word that once stood beside the settled one, so a new string cannot
 * bring it back.
 */
describe('the Hebrew table', () => {
  const entries = Object.entries(STRINGS.he);
  const offenders = (pattern: RegExp): string[] =>
    entries.filter(([, value]) => pattern.test(value)).map(([key]) => key);

  it.each([
    [
      'a firing is הפעלה, never a gunshot',
      /(?<!\p{L})[בהולמכש]{0,3}(?:ירי|ירייה|יריות)(?!\p{L})|לירות/u,
    ],
    ['the pool is מאגר המשימות, never a swimming pool', /בריכה/],
    [
      'shipped is נקלט, never launched, released or sent',
      /שוגרו|ששוגרה|שילוח|שיעור שיגור|שוחררו|לשלוח\.|נשלח שבור/,
    ],
    ['the dashboard is לוח הבקרה', /דשבורד|לוח המחוונים/],
    ['a failing flight is not dying', /גווע|גוסס|מיתות/],
    ['the mirror pass is מעבר שיקוף', /מעבר[ -]ה?מראה/],
    ['an issue is an issue, as on GitHub', /סוגי[הו]|אישיוז/],
    ['the reader is addressed in the plural', /(?<!\p{L})(?:לך|אותך|שלך)(?!\p{L})/u],
  ])('%s', (_rule, pattern) => {
    expect(offenders(pattern)).toEqual([]);
  });

  it('puts a count beside its noun, not before it, where the count is often 1', () => {
    expect(offenders(/\{(?:count|firings)\} הפעלות/)).toEqual([]);
    expect(offenders(/נתיב\/ים/)).toEqual([]);
  });

  it('isolates a folder path, so its first slash stays at its start in right-to-left text', () => {
    const paths = entries.filter(([, value]) => /\{(?:folder|path)\}/.test(value));
    expect(paths.length).toBeGreaterThan(0);
    for (const [key, value] of paths) {
      expect(value, key).toMatch(/\u2066\{(?:folder|path)\}\u2069/);
    }
  });

  it('points a version arrow the way its left-to-right run reads', () => {
    expect(offenders(/←/)).toEqual([]);
  });
});

describe('githubPrLabel', () => {
  it('carries a {name} placeholder in every locale, wherever that grammar puts it', () => {
    for (const name of LOCALE_NAMES) {
      expect(STRINGS[name].githubPrLabel).toContain('{name}');
    }
  });
});

describe('translate', () => {
  it('returns the requested locale entry', () => {
    expect(translate('he', 'connect')).toBe(STRINGS.he.connect);
    expect(translate('en', 'connect')).toBe(STRINGS.en.connect);
  });

  it('falls back to the default locale for an unknown locale', () => {
    expect(translate('fr', 'connect')).toBe(STRINGS.en.connect);
    expect(translate('', 'connect')).toBe(STRINGS.en.connect);
  });
});
