// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * BUNDLE DIET (board ap-mtk2tgvh-0): the non-English half of
 * `@autopilot/tokens`' `STRINGS` table, split out of the render-blocking
 * core chunk (`features/locale.ts`, which keeps only `STRINGS.en` — the
 * table `tr()`/`translateDom()` need synchronously for confirm-dialog text
 * and the default English paint) into its own deferred module. Board
 * ap-muo35gze-1 then took it off every page: composed into `/panels.js` for
 * `clientJs()`, it is served apart as `/locales.js`
 * (`server/client-bundle.ts`), which core's `ensureLocaleData()` inserts only
 * once a non-English locale is applied.
 *
 * Widens core's `let STRINGS` in place (`Object.assign`, not reassignment —
 * `applyLocale()`/`translateDom()` closures already captured the object
 * identity) then re-sweeps the DOM, so a saved non-English locale — which
 * read English via `translateDom`'s `STRINGS[l] || STRINGS.en` fallback for
 * the brief window before this chunk executed — settles into its real
 * translation. `translateDom` is core's hoisted top-level `function`, so
 * this deferred script (which always runs after core, non-deferred /app.js
 * having already executed in full) can call it unguarded, the same
 * direction `pr-review.ts`/`pool-client.ts` already call it from.
 */
import { STRINGS } from '@autopilot/tokens';

/**
 * Core's `fmtAgo` in Hebrew ("5m ago" → "לפני 5 דק׳"). It wraps core's own
 * function from here, so an English reader pays nothing for it, and every
 * caller — the masthead, the flight log, the round — follows at once.
 */
export const HEBREW_AGO_JS = `
var fmtAgoEnglish = fmtAgo;
var AGO_UNITS_HE = { s: 'שנ׳', m: 'דק׳', h: 'שע׳', d: 'ימים' };
fmtAgo = function (ts) {
  var text = fmtAgoEnglish(ts);
  if (document.documentElement.lang !== 'he') return text;
  if (text === '1d ago') return 'לפני יום';
  var parts = /^([0-9]+)([smhd])/.exec(text);
  return parts ? 'לפני ' + parts[1] + ' ' + AGO_UNITS_HE[parts[2]] : 'הרגע';
};
`.trim();

/** Every locale's table except English, which core already carries. */
export function localeDataJs(): string {
  const nonEnglish = Object.fromEntries(
    Object.entries(STRINGS).filter(([locale]) => locale !== 'en'),
  );
  const json = JSON.stringify(nonEnglish);
  return `
Object.assign(STRINGS, ${json});
${HEBREW_AGO_JS}
translateDom(document.documentElement.lang || 'en');
`.trim();
}
