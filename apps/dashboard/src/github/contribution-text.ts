// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Whether a pull request is finished, and what the target's own rules ask of
 * it. Pure, beside `contribution-check.ts`, which looks for what is private.
 *
 * Only rules that text can prove are judged. The rest of the target's files is
 * shown to the person, and an unjudged rule is never called fulfilled.
 */

import type {
  ContributionCommit,
  ContributionDraft,
  ContributionFinding,
  TargetRule,
} from './contribution-check.js';

const SHORT_SHA = 9;
/** What a writer leaves for later. Capitals only: the words are common ones. */
const OPEN_PLACE = /\b(?:TO FILL IN|FILL (?:ME |THIS )?IN|TO CHANGE|TBD|TODO|FIXME)\b/;
const UNTICKED = /^\s*[-*+] \[ \]/;
const HEADING = /^#{1,6}\s/;
const TEMPLATE_FILE = /(^|\/)pull_request_template\.md$/i;
const ASKS_FOR_SIGN_OFF = /signed-off-by|developer certificate of origin|\bDCO\b/i;
const UTC_ZONE = '+0000';

const ofCommit = ({ sha }: ContributionCommit): string => `commit ${sha.slice(0, SHORT_SHA)}`;

function openPlaces(text: string, where: string): readonly ContributionFinding[] {
  return text.split('\n').flatMap((line, i) =>
    OPEN_PLACE.test(line)
      ? [
          {
            kind: 'open-place' as const,
            weight: 'blocks' as const,
            where: `${where}, line ${i + 1}`,
            found: line.trim(),
          },
        ]
      : [],
  );
}

function untickedBoxes(body: string): readonly ContributionFinding[] {
  const count = body.split('\n').filter((line) => UNTICKED.test(line)).length;
  if (count === 0) return [];
  const found = `${count} ${count === 1 ? 'box is' : 'boxes are'} not ticked: each one is your own word`;
  return [{ kind: 'checklist', weight: 'look', where: 'the text', found }];
}

// The template comes from outside. One pattern for each of the next two takes minutes on
// a text that is written for it, so both walk through it once.
function withoutRemarks(text: string): string {
  let kept = '';
  let at = 0;
  for (;;) {
    const open = text.indexOf('<!--', at);
    const close = open === -1 ? -1 : text.indexOf('-->', open);
    if (close === -1) return kept + text.slice(at);
    kept += text.slice(at, open);
    at = close + '-->'.length;
  }
}

function headingOf(line: string): readonly string[] {
  if (!HEADING.test(line)) return [];
  const text = line.trim();
  let start = 0;
  let end = text.length;
  while (text[start] === '#') start += 1;
  while (end > start && text[end - 1] === '#') end -= 1;
  const name = text.slice(start, end).trim();
  return name === '' ? [] : [name];
}

const headings = (text: string): readonly string[] =>
  withoutRemarks(text).split('\n').flatMap(headingOf);

function missingSections(
  body: string,
  rules: readonly TargetRule[],
): readonly ContributionFinding[] {
  const present = new Set(headings(body).map((heading) => heading.toLowerCase()));
  return rules
    .filter(({ path }) => TEMPLATE_FILE.test(path))
    .flatMap(({ path, text }) =>
      headings(text)
        .filter((heading) => !present.has(heading.toLowerCase()))
        .map((heading) => ({
          kind: 'section' as const,
          weight: 'look' as const,
          where: 'the text',
          found: `"${heading}" of ${path} is missing`,
        })),
    );
}

function missingSignOffs(
  commits: readonly ContributionCommit[],
  rules: readonly TargetRule[],
): readonly ContributionFinding[] {
  const asking = rules.find(({ text }) => ASKS_FOR_SIGN_OFF.test(text));
  if (asking === undefined) return [];
  return commits
    .filter(({ authorName, authorEmail, message }) => {
      const wanted = `signed-off-by: ${authorName} <${authorEmail}>`.toLowerCase();
      return !message.split('\n').some((line) => line.trim().toLowerCase() === wanted);
    })
    .map((commit) => ({
      kind: 'sign-off' as const,
      weight: 'blocks' as const,
      where: ofCommit(commit),
      found: `no sign-off by its author, which ${asking.path} asks for`,
    }));
}

/** A zone tells roughly where a person lives, which a noreply address hides. */
function localZones(commits: readonly ContributionCommit[]): readonly ContributionFinding[] {
  return commits.flatMap((commit) => {
    const zones = [...new Set(commit.zones)].filter((zone) => zone !== UTC_ZONE);
    if (zones.length === 0) return [];
    const found = `shows your time zone, ${zones.join(' and ')}`;
    return [
      { kind: 'time-zone' as const, weight: 'look' as const, where: ofCommit(commit), found },
    ];
  });
}

/** What is unfinished in `draft`, or against a rule of the target. */
export function checkFinished(
  { title, body, commits }: ContributionDraft,
  rules: readonly TargetRule[],
): readonly ContributionFinding[] {
  return [
    ...openPlaces(title, 'the title'),
    ...openPlaces(body, 'the text'),
    ...commits.flatMap((commit) => openPlaces(commit.message, `${ofCommit(commit)}, message`)),
    ...missingSignOffs(commits, rules),
    ...untickedBoxes(body),
    ...missingSections(body, rules),
    ...localZones(commits),
  ];
}
