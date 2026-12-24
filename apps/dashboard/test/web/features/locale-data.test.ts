// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Direct unit coverage for the deferred locale-data chunk
 * (`web/features/locale-data.ts`) — the non-English half of `STRINGS` board
 * ap-mtk2tgvh-0 split out of the render-blocking core chunk.
 */

import { describe, it, expect, vi } from 'vitest';
import { STRINGS } from '@autopilot/tokens';
import { fmtAgo } from '../../../src/web/format.js';
import { localeDataJs } from '../../../src/web/features/locale-data.js';

describe('localeDataJs', () => {
  it('embeds every non-English locale table', () => {
    const nonEnglish = Object.fromEntries(
      Object.entries(STRINGS).filter(([locale]) => locale !== 'en'),
    );
    expect(localeDataJs()).toContain(`Object.assign(STRINGS, ${JSON.stringify(nonEnglish)});`);
  });

  it('excludes the English table — that ships in core (features/locale.ts)', () => {
    expect(localeDataJs()).not.toContain(JSON.stringify(STRINGS.en));
  });

  it('re-sweeps the DOM in the current document language once the data lands', () => {
    expect(localeDataJs()).toContain("translateDom(document.documentElement.lang || 'en');");
  });

  it.each([
    [0, 'הרגע', 'just now'],
    [30, 'לפני 30 שנ׳', '30s ago'],
    [300, 'לפני 5 דק׳', '5m ago'],
    [7200, 'לפני 2 שע׳', '2h ago'],
    [86400, 'לפני יום', '1d ago'],
    [259200, 'לפני 3 ימים', '3d ago'],
  ])('says %i seconds ago in Hebrew on a Hebrew page only', (seconds, hebrew, english) => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    const root = { lang: 'he' };
    const ago = new Function(
      'document',
      'STRINGS',
      'translateDom',
      `${fmtAgo.toString()}\n${localeDataJs()}\nreturn fmtAgo;`,
    )({ documentElement: root }, {}, () => {}) as (ts: number) => string;
    try {
      const at = 1_700_000_000_000 - seconds * 1000;
      expect(ago(at)).toBe(hebrew);
      root.lang = 'en';
      expect(ago(at)).toBe(english);
    } finally {
      now.mockRestore();
    }
  });

  it('is trimmed — no leading/trailing whitespace', () => {
    const out = localeDataJs();
    expect(out).toBe(out.trim());
  });
});
