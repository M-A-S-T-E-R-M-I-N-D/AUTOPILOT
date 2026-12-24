// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Pure contributor-issue-list panel formatting — client-only (mirrors
 * `pool-client-panel.ts`'s reasoning: `server/contributor-issue-list.ts`
 * returns raw list entries, and turning a tier into display text is a
 * client presentation concern). CONTRIBUTOR JOURNEY (board
 * web-mtt3hery-l8v0lf) slice 1 of 4's UX expression — a visitor's live
 * good-first-issue/help-wanted pick list — plus slice 2 of 4's
 * `CLAIM_WALKTHROUGH_STEPS` below, the "/claim walkthrough (fork-first
 * etiquette)" the board task names.
 *
 * `web/shell.ts` embeds this module's real compiled source into the
 * generated `/app.js` text via `.toString()` — see `web/features/
 * contributor-issue-list.ts` — instead of hand-retyping it, so the two
 * copies can no longer drift apart. Each exported function stays
 * self-contained (no shared module-scope constants) since `.toString()`
 * serializes only the function body, never its surrounding closure;
 * `CLAIM_WALKTHROUGH_STEPS` is a plain data constant, spliced via
 * `JSON.stringify()` instead, so that constraint does not apply to it.
 */

/** The two tiers `flight/contributor-issue-list.ts`'s `planContributorIssueList`
 *  ever emits — anything else (should never happen) echoes back verbatim
 *  rather than throwing, the same unrecognized-value stance
 *  `poolClaimDecisionLabel` takes. Epic 0025: plain text now — the tier's
 *  glyph is a stroke icon beside it ({@link contributorIssueTierIcon}),
 *  supplied to `tipChip`'s `iconName`, not baked into this string. */
export function contributorIssueTierBadge(tier: string): string {
  if (tier === 'good first issue') return 'good first issue';
  if (tier === 'help wanted') return 'help wanted';
  return tier;
}

/** {@link contributorIssueTierBadge}'s companion icon name — a sprout for a
 *  first-timer's issue (mirrors the panel's own heading icon), a handshake
 *  for one that wants a hand. An unrecognized tier gets no icon (`tipChip`
 *  falls back to plain text when `iconName` is falsy), the same
 *  degrade-to-plain-label stance the badge text takes. */
export function contributorIssueTierIcon(tier: string): string {
  if (tier === 'good first issue') return 'sprout';
  if (tier === 'help wanted') return 'handshake';
  return '';
}

/**
 * CONTRIBUTOR JOURNEY (board web-mtt3hery-l8v0lf) slice 2 of 4 — the
 * "/claim walkthrough (fork-first etiquette)" the board task names.
 * Condensed from `.github/CONTRIBUTING.md`'s "Setup (fork-first)" and
 * "Claiming work" sections — that file, not this one, is the source of
 * truth, the same verbatim-porting relationship `contributor-standing-
 * panel.ts`'s `CONTRIBUTOR_STANDING_TIERS` has with `.github/CONTRIBUTOR-
 * STANDING.md`. Keys into STRINGS, one per step, so the walkthrough reads in
 * the reader's own language. A plain data constant
 * (not a function), so `web/features/contributor-issue-list.ts` splices it
 * via `JSON.stringify()` rather than `.toString()`.
 */
export const CLAIM_WALKTHROUGH_STEPS: readonly string[] = [
  'contributorStepFork',
  'contributorStepClaim',
  'contributorStepBuild',
  'contributorStepShip',
];
