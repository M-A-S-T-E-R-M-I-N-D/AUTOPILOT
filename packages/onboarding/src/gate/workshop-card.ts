// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * A WORKSHOP: a folder that makes things with an outside tool, not code. It
 * says so itself, with a skill card whose header names its own check:
 *
 *     metadata:
 *       autopilot-tool: Suhina
 *       autopilot-needs: suhina-cli
 *       autopilot-check: scripts/check.mjs
 *
 * The gate is that check and nothing else. Read from `package.json` it could be
 * swapped by the work it judges; the files under `.claude/` are watched
 * (THREAT-MODEL T16). So a card with a broken check yields a gate that checks
 * nothing and says why. It never falls back to `package.json`.
 *
 * Only these keys are read, by hand and strictly: a card is somebody's file,
 * and one YAML feature more is one more way to misread it.
 */

import { WORKSHOP_ECOSYSTEM, type GateCommand, type GateSpec } from './types.js';
import type { FsSnapshot } from './snapshot.js';

/** How a check says "I could not judge this": the tool is missing or did not
 *  answer. BSD's EX_TEMPFAIL. The work is then neither reverted nor counted. */
export const CANNOT_JUDGE_EXIT = 75;

/** Where a card may lie; group 1 is its folder, group 2 its name. */
export const CARD_PATH = /^(\.claude\/skills\/([^/]+)\/)SKILL\.md$/i;
/** A folder name that needs no quoting in any shell. */
const PLAIN_NAME = /^\w[\w.-]*$/;
/** The key itself, also inside `{ … }` or with a slip of the pen, so that such a
 *  card is called broken and not overlooked. Not a mention of the key in a text. */
const CHECK_KEY = /^\s*(?:metadata\s*:\s*)?(?:\{.*)?["']?autopilot[-_]check["']?\s*:/i;

/** A path below the card that needs no quoting in any shell. */
const PLAIN_PATH = /^\w[\w.-]*(?:\/\w[\w.-]*)*$/;

export interface WorkshopCard {
  /** The skill's folder name. */
  readonly name: string;
  readonly tool: string;
  /** The program or address the tool needs, or null when the card names none. */
  readonly needs: string | null;
  /** What it makes: the first sentence of the card's description. */
  readonly makes: string;
  /** The tool's own page, when the card names one with https. */
  readonly source: string | null;
  /** What to show the person, such as `out/*.wav`; null when the card names
   *  nothing. A text file with the same name is the check's note about it. */
  readonly show: string | null;
  /** The check, from the project root. */
  readonly check: string;
}

export type Workshop =
  | { readonly kind: 'none' }
  | { readonly kind: 'card'; readonly card: WorkshopCard }
  | { readonly kind: 'broken'; readonly problem: string };

/** The lines between the two `---` at the top of a card; null without them. */
function headerOf(lines: readonly string[]): readonly string[] | null {
  const [open, close] = lines.flatMap((line, at) => (line.trimEnd() === '---' ? [at] : []));
  if (open === undefined || close === undefined) return null;
  const isAtTop = lines.slice(0, open).every((line) => line.trim() === '');
  return isAtTop ? lines.slice(open + 1, close) : null;
}

/** The `autopilot-…` entries under `metadata:`. */
function cardMetadata(header: readonly string[]): ReadonlyMap<string, string> {
  const start = header.indexOf('metadata:');
  if (start < 0) return new Map();
  const block = header.slice(start + 1);
  const next = block.findIndex((line) => /^\S/.test(line));
  return new Map(
    (next < 0 ? block : block.slice(0, next)).flatMap((line): [string, string][] => {
      const entry = /^\s+(autopilot-[a-z-]+):(.*)$/.exec(line);
      return entry ? [[entry[1] ?? '', scalar(entry[2] ?? '')]] : [];
    }),
  );
}

/** One plain or quoted value, without a comment after it. */
function scalar(raw: string): string {
  const value = raw.replace(/\s#.*$/, '').trim();
  return /^(["']).*\1$/.exec(value) ? value.slice(1, -1) : value;
}

/** The first sentence of the header's `description:`, or nothing. */
function firstSentence(header: readonly string[]): string {
  const at = header.findIndex((entry) => entry.startsWith('description:'));
  const own = scalar((header[at] ?? '').slice('description:'.length));
  // `>` or `|` puts the text on the indented lines below.
  const below = header.slice(at + 1);
  const end = below.findIndex((entry) => /^\S/.test(entry));
  const block = (end < 0 ? below : below.slice(0, end)).map((entry) => entry.trim()).join(' ');
  const text = /^[>|][+-]?$/.test(own) ? block : own;
  return /^.*?\.(?=\s|$)/.exec(text)?.[0] ?? text;
}

/** It becomes a link, so it is a plain https address or nothing. */
const webPage = (address: string | undefined): string | null =>
  address !== undefined && /^https:\/\/[\w.-]+(?:\/[\w./-]*)?$/.test(address) ? address : null;

/** One folder and one kind of sound or picture. Nothing here can run in a page. */
const SHOW = /^(?:\w[\w.-]*\/)+\*\.(?:wav|mp3|ogg|flac|png|jpe?g|webp)$/;

/** What is wrong with a card's check, or null. */
function checkProblem(snap: FsSnapshot, folder: string, check: string): string | null {
  if (!PLAIN_PATH.test(check))
    return 'autopilot-check must be a plain path inside the card, such as scripts/check.mjs';
  if (!check.endsWith('.mjs')) return `autopilot-check must be a .mjs script, not ${check}`;
  return snap.has(folder + check) ? null : `its check ${check} does not exist`;
}

/** The workshop card of a folder, if it has one. */
export function readWorkshop(snap: FsSnapshot): Workshop {
  const cards = snap.files.flatMap((path) => {
    const at = CARD_PATH.exec(path);
    const lines = at ? (snap.read(path) ?? '').replace(/^\uFEFF/, '').split(/\r?\n/) : [];
    const header = headerOf(lines) ?? [];
    // Without a readable header the whole text is searched: a card written a
    // little wrong is a broken workshop, never an ordinary folder.
    const isWorkshop = (headerOf(lines) ?? lines).some((line) => CHECK_KEY.test(line));
    return at && isWorkshop ? [{ path, at, header, metadata: cardMetadata(header) }] : [];
  });
  const [only, second] = cards;
  if (!only) return { kind: 'none' };
  if (second)
    return {
      kind: 'broken',
      problem: `a workshop has one card with autopilot-check; here are ${only.path} and ${second.path}`,
    };
  const [, folder = '', name = ''] = only.at;
  if (!PLAIN_NAME.test(name))
    return {
      kind: 'broken',
      problem: `${only.path}: name the card's folder with letters, digits, dots and dashes only`,
    };
  const check = only.metadata.get('autopilot-check');
  if (check === undefined)
    return {
      kind: 'broken',
      problem: `${only.path}: write autopilot-check on a line of its own, indented under metadata:, between the two --- lines at the top`,
    };
  const problem = checkProblem(snap, folder, check);
  if (problem !== null) return { kind: 'broken', problem: `${only.path}: ${problem}` };
  const show = only.metadata.get('autopilot-show') || null;
  if (show !== null && !SHOW.test(show))
    return {
      kind: 'broken',
      problem: `${only.path}: autopilot-show must be a folder and one kind of sound or picture, such as out/*.wav`,
    };
  return {
    kind: 'card',
    card: {
      name,
      tool: only.metadata.get('autopilot-tool') || name,
      needs: only.metadata.get('autopilot-needs') || null,
      makes: firstSentence(only.header),
      source: webPage(only.metadata.get('autopilot-source')),
      show,
      check: folder + check,
    },
  };
}

/** The gate of a workshop, or null when the folder is not one. */
export function workshopGate(snap: FsSnapshot): GateSpec | null {
  const workshop = readWorkshop(snap);
  if (workshop.kind === 'none') return null;
  if (workshop.kind === 'broken')
    return { ecosystem: WORKSHOP_ECOSYSTEM, problem: workshop.problem };
  const { name, check } = workshop.card;
  const test: GateCommand = {
    bin: 'node',
    args: [check],
    label: `${name} check`,
    cannotJudgeExit: CANNOT_JUDGE_EXIT,
  };
  return { ecosystem: WORKSHOP_ECOSYSTEM, test };
}
