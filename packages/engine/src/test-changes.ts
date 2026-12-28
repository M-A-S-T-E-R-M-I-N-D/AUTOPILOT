// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Did a commit make the tests weaker? A green gate says nothing about a test that
 * was switched off or emptied in the same commit, so the firing says it out loud.
 *
 * Counted over the whole commit, so that tests moved from one file to another are
 * not a loss: tests switched off, and lines that check something. Fewer of the
 * second is not always wrong (a tidied table of cases), so this only warns.
 *
 * What it cannot see: a check that still stands and asks for less, and tests that
 * live inside source files, as in Rust. The commit reviewer is asked about both.
 */

/** A file that holds tests, by the habits of the common languages. */
const TEST_FILE =
  /(?:^|\/)(?:tests?|specs?|__tests__|e2e)\/|(?:^|\/)(?:test_[^/]+\.py|tests?\.[a-z]+)$|(?:[._-](?:test|spec)|_tests?|Tests?|Spec)\.[a-z]+$/;

export const isTestFile = (path: string): boolean => TEST_FILE.test(path);

const COMMENT = /^\s*(?:\/\/|\/?\*|#(?!\[))/;

/** A test that is switched off, or that switches the others off (`.only`). */
const SWITCHED_OFF = new RegExp(
  [
    String.raw`\b(?:describe|it|test|suite|context)(?:\.\w+)*\.(?:skip|only|todo|fixme|fails)\b`,
    String.raw`\bx(?:it|describe|test)\s*\(`,
    String.raw`@(?:pytest\.mark\.(?:skip|xfail)|unittest\.skip|Disabled|Ignore)\b`,
    String.raw`\b(?:pytest\.skip|t\.Skip(?:f|Now)?)\s*\(`,
    String.raw`#\[ignore\b|\[Ignore\b`,
  ].join('|'),
);

/** A line that checks something. */
const CHECK =
  /\b(?:expect|assert)\w*\s*[.(!]|\bassert\s+\S|\bt\.(?:Error|Fatal)f?\s*\(|\.should\b/i;

/** What one commit did to the tests, as lines gained less lines lost. */
export interface TestChanges {
  readonly switchedOff: number;
  readonly checks: number;
  /** The test files that lost something, in the order of the diff. */
  readonly files: readonly string[];
}

interface ChangedLine {
  readonly file: string;
  readonly sign: 1 | -1;
  readonly text: string;
}

/** The name in `--- a/x` or `+++ b/x`: in quotes when git had to escape it, with a
 *  tab behind it when it holds a space. `/dev/null` is no name. */
const FILE_LINE = /^(?:---|\+\+\+) "?[ab]\/(.*?)"?\t?$/;

/** How many old and new lines a hunk holds. A count of one is left out by git. */
const HUNK = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/;

/** The added and removed lines of a unified diff. The counts in each `@@` line say
 *  where a hunk ends, so a removed line that looks like a header stays a line. */
function* changedLines(diff: string): Generator<ChangedLine> {
  // Stryker disable next-line StringLiteral: git names a file before its first
  // hunk, so this value is never the file of a line.
  let file = '';
  let removedLeft = 0;
  let addedLeft = 0;
  for (const line of diff.split('\n')) {
    if (removedLeft > 0 || addedLeft > 0) {
      const mark = line.charAt(0);
      if (mark === '\\') continue;
      if (mark !== '+') removedLeft -= 1;
      if (mark !== '-') addedLeft -= 1;
      if (mark === '+' || mark === '-') {
        yield { file, sign: mark === '+' ? 1 : -1, text: line.slice(1) };
      }
      continue;
    }
    const hunk = HUNK.exec(line);
    if (hunk) {
      removedLeft = Number(hunk[1] ?? 1);
      addedLeft = Number(hunk[2] ?? 1);
    } else {
      // A deleted file has its name only in the first of the two lines.
      file = FILE_LINE.exec(line)?.[1] ?? file;
    }
  }
}

/** The lines a diff adds, without blank ones and remarks. */
export const addedLines = (diff: string): readonly string[] =>
  [...changedLines(diff)]
    .filter(({ sign, text }) => sign === 1 && text.trim() !== '' && !COMMENT.test(text))
    .map(({ text }) => text);

export function testChanges(diff: string): TestChanges {
  const byFile = new Map<string, { switchedOff: number; checks: number }>();
  for (const { file, sign, text } of changedLines(diff)) {
    if (!isTestFile(file) || COMMENT.test(text)) continue;
    const soFar = byFile.get(file) ?? { switchedOff: 0, checks: 0 };
    byFile.set(file, {
      switchedOff: soFar.switchedOff + (SWITCHED_OFF.test(text) ? sign : 0),
      checks: soFar.checks + (CHECK.test(text) ? sign : 0),
    });
  }
  const all = [...byFile.values()];
  return {
    switchedOff: all.reduce((sum, one) => sum + one.switchedOff, 0),
    checks: all.reduce((sum, one) => sum + one.checks, 0),
    files: [...byFile].filter(([, one]) => one.switchedOff > 0 || one.checks < 0).map(([f]) => f),
  };
}

const MAX_FILES_NAMED = 3;

/** The warning for a commit that made the tests weaker, or null. */
export function weakerTestsLabel({ switchedOff, checks, files }: TestChanges): string | null {
  const losses = [
    ...(switchedOff > 0 ? [`${switchedOff} switched off`] : []),
    ...(checks < 0 ? [`${-checks} fewer check lines`] : []),
  ];
  if (losses.length === 0) return null;
  const more = files.length - MAX_FILES_NAMED;
  const named = files.slice(0, MAX_FILES_NAMED).join(', ') + (more > 0 ? ` and ${more} more` : '');
  return `tests (WARN ${losses.join(', ')}: ${named})`;
}
