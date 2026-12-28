// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE TARGET'S RULES IN SHORT. Pure: it picks, from the target's own files, the
 * sentences a contributor must know before the first line of code, and says
 * where each stands. It quotes and never rewords, so a wrong pick is a sentence
 * too many and not a false rule. A subject without a sentence is named as not
 * found: silence in a file is not a permission.
 */

import type { TargetRule } from './contribution-check.js';

export const RULE_TOPICS = [
  'before',
  'limit',
  'branch',
  'commits',
  'sign-off',
  'ai',
  'tests',
  'licence',
] as const;
export type RuleTopic = (typeof RULE_TOPICS)[number];

export interface RuleQuote {
  readonly topic: RuleTopic;
  readonly path: string;
  readonly line: number;
  /** The words of the target, with their marks of layout taken off. */
  readonly quote: string;
}

export interface RuleSummary {
  readonly quotes: readonly RuleQuote[];
  /** No sentence was found. That is not the same as "there is no such rule". */
  readonly notFound: readonly RuleTopic[];
  /** Pages outside the repository that its files name for more rules. */
  readonly elsewhere: readonly string[];
}

const MAX_PER_TOPIC = 3;
const MAX_QUOTE = 320;
const MAX_ELSEWHERE = 6;
const MIN_WORDS = 4;

/** What a sentence is about. The subject alone: whether it asks for something is `ASKS`. */
const SUBJECT: Readonly<Record<RuleTopic, RegExp>> = {
  before:
    /\/claim\b|\bclaim (?:a|an|the|it)\b|\bvouch|\bassign(?:ed|ee)?\b.*\bissue|\b(?:open|create|file|start|discuss)\b.*\b(?:issue|discussion)\b.*\b(?:before|first|prior)\b|\bbefore\b.*\b(?:pull request|PR|cod(?:e|ing)|work)\b.*\b(?:issue|discuss)/i,
  limit:
    /\b(?:at most|no more than|maximum of)\b.*(?:\b(?:pull requests?|PRs?)\b|\bopen at (?:a|one) time)|\bone (?:pull request|PR|feature|fix|repair|bug|change|thing|issue) (?:per|in (?:one|each|a single))\b|\b(?:small|focused|single|separate)\b.*\b(?:pull requests?|PRs?)\b/i,
  branch:
    /\bbranch(?:es)?\b.*(?:\bnamed?\b|\bis `|<|\bagainst\b|\bfrom\b|\btarget)|\b(?:target|against|base[ds]?|submit)\b.*`[\w./-]+`? branch/i,
  commits: /\bcommit (?:messages?|titles?|subjects?)\b|\bconventional commits\b|\bPR titles?\b/i,
  'sign-off':
    /\bsign(?:ed)?[- ]?off\b|\bDCO\b|developer certificate of origin|\bCLA\b|contributor licen[cs]e agreement/i,
  ai: /\b(?:AI|LLMs?|A\.I\.)\b|\b(?:language models?|coding agents?|copilot|claude|chatgpt)\b/i,
  tests: /\btests?\b/i,
  licence: /\blicen[cs]ed?\b/i,
};
/** A demand, and a softer request. */
const DEMANDS =
  /\b(?:must|require[ds]?|never|do not|don['’]t|at most|no more than|not allowed|banned|disclosed?|only|will be closed|cannot|not accept(?:ed)?)\b/i;
const REQUESTS = /\b(?:should|need(?:s|ed)?|please|always|make sure|ensure|prefer(?:red)?)\b/i;
/** A sentence that opens with its subject is usually the rule itself. */
const OPENING_CHARS = 45;
const LONG_SENTENCE = 260;
const SURE_SCORE = 2;
/** The words that make a sentence about this contribution and not about the program. */
const ABOUT_SENDING =
  /\b(?:pull requests?|PRs?|contribut\w*|commits?|changes?|patch(?:es)?|submi\w+|issues?|you|your)\b/i;
/** So does a line that tells the reader what to do: "Add a test that fails without it." */
const TELLS = /^(?:please )?(?:add|include|write|provide|update|run)\b/i;
/** Common words in any technical text. */
const NEEDS_SENDING: ReadonlySet<RuleTopic> = new Set(['tests', 'licence', 'limit']);

const FENCE = /^\s*(?:```|~~~)/;
const NEW_BLOCK = /^\s*(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>|\|)/;
const HEADING_LINE = /^\s*#{1,6}\s/;
const SENTENCE_END = /(?<=[.!?]["')*`]*)\s+(?=["'(*`[]*[A-Z0-9])/;
const LINK =
  /\[([^\]]{1,200})\]\((\S{1,500}?)(?:\s{1,9}"[^"]{0,200}")?\)|^[ \t]{0,9}\[([^\]]{1,200})\]:[ \t]{0,9}(\S{1,500})/gm;
/** The text is somebody else's, and a pattern can take minutes on one endless
 *  line. So nothing longer than this is matched at once; the rest is its own piece. */
const MAX_BLOCK = 4000;
const MAX_SENTENCE = 1000;
const MAX_HEADING = 200;

/** A document of the same repository, or a page, that holds more of the rules. */
const MORE_RULES =
  /contribut|polic(?:y|ies)|guideline|workflow|checklist|pull.?request|commit|code.?of.?conduct|\bAI\b|\bLLM\b/i;

interface Block {
  readonly line: number;
  /** The heading it stands under. */
  readonly heading: string;
  readonly text: string;
}

function inPieces(text: string, max: number): readonly string[] {
  if (text.length <= max) return [text];
  return Array.from({ length: Math.ceil(text.length / max) }, (_, i) =>
    text.slice(i * max, (i + 1) * max),
  );
}

/** Paragraphs and list items, each on one line, with the line it starts on. */
function blocksOf(text: string): readonly Block[] {
  const blocks: Block[] = [];
  let open: { line: number; parts: string[] } | null = null;
  let isCode = false;
  let heading = '';
  const close = (): void => {
    if (open !== null) blocks.push({ line: open.line, heading, text: open.parts.join(' ') });
    open = null;
  };
  text.split(/\r?\n/).forEach((raw, i) => {
    // A template speaks to the writer inside its remarks, so those are read too.
    const line = raw.replace(/<!--|--!?>/g, ' ');
    if (FENCE.test(line)) {
      close();
      isCode = !isCode;
      return;
    }
    if (isCode) return;
    if (line.trim() === '' || NEW_BLOCK.test(line)) close();
    if (HEADING_LINE.test(line)) heading = line.replace(/#/g, '').trim().slice(0, MAX_HEADING);
    if (line.trim() === '' || HEADING_LINE.test(line)) return;
    open ??= { line: i + 1, parts: [] };
    open.parts.push(line.trim());
  });
  close();
  return blocks;
}

/** Without the marks of a list, a link or bold text. The words stay. */
const plain = (text: string): string =>
  text
    .replace(/^(?:[-*+]|\d+[.)]|>)\s+(?:\\?\[[ x]\]\s*)?/i, '')
    .replace(/\[([^\]]{1,200})\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const shortened = (text: string): string =>
  text.length <= MAX_QUOTE ? text : `${text.slice(0, MAX_QUOTE).replace(/\s\S*$/, '')} …`;

const isAbout = (topic: RuleTopic, sentence: string): boolean =>
  SUBJECT[topic].test(sentence) &&
  (!NEEDS_SENDING.has(topic) || ABOUT_SENDING.test(sentence) || TELLS.test(sentence)) &&
  sentence.split(' ').length >= MIN_WORDS;

/** How surely a sentence is the rule about `topic`, and not one that only names it. */
function scoreOf(topic: RuleTopic, sentence: string, heading: string): number {
  const demand = DEMANDS.test(sentence) ? 2 : Number(REQUESTS.test(sentence));
  const opens = SUBJECT[topic].test(sentence.slice(0, OPENING_CHARS)) ? 2 : 0;
  const titled = SUBJECT[topic].test(heading) || heading.toLowerCase().includes(topic) ? 1 : 0;
  return demand + opens + titled - (sentence.length > LONG_SENTENCE ? 1 : 0);
}

function quotesOf(topic: RuleTopic, rules: readonly TargetRule[]): readonly RuleQuote[] {
  const found = rules.flatMap(({ path, text }) =>
    blocksOf(text).flatMap(({ line, heading, text: block }) =>
      inPieces(block, MAX_BLOCK)
        .flatMap((piece) => plain(piece).split(SENTENCE_END))
        .flatMap((sentence) => inPieces(sentence, MAX_SENTENCE))
        .filter((sentence) => isAbout(topic, sentence))
        .map((quote) => ({
          rule: { topic, path, line, quote: shortened(quote) },
          score: scoreOf(topic, quote, heading),
        })),
    ),
  );
  // The sort is stable: of equal ones the first in the file stays first.
  const ranked = [...found].sort((a, b) => b.score - a.score);
  const sure = ranked.filter(({ score }) => score >= SURE_SCORE).slice(0, MAX_PER_TOPIC);
  // A weak pick is better than "not found", which a person could take for "no rule".
  return (sure.length > 0 ? sure : ranked.slice(0, 1)).map(({ rule }) => rule);
}

interface NamedLink {
  readonly name: string;
  readonly to: string;
}

const linksOf = (text: string): readonly NamedLink[] =>
  [...text.matchAll(LINK)].map(([, name, to, refName, refTo]) => ({
    name: (name ?? refName)!,
    to: (to ?? refTo)!.replace(/^<|>$/g, ''),
  }));

const isWeb = (to: string): boolean => /^https?:\/\//i.test(to);

/** The web address rules resolve `..` and can never leave the root. A link that is
 *  no address, such as `50%.md`, names no document. */
function pathFromRoot(to: string, from: string): readonly string[] {
  try {
    return [decodeURI(new URL(to, `https://root/${from}`).pathname).slice(1)];
  } catch {
    return [];
  }
}

/** Documents of the same repository that `rule` names for more rules, as paths from its root. */
export function linkedRuleFiles(rule: TargetRule): readonly string[] {
  const paths = linksOf(rule.text)
    .filter(({ name, to }) => !isWeb(to) && MORE_RULES.test(`${name} ${to}`))
    .map(({ to }) => to.replace(/[#?].*$/, ''))
    .filter((to) => /\.(?:md|markdown|rst|txt)$/i.test(to))
    .flatMap((to) => pathFromRoot(to, rule.path));
  // No name of a file holds a NUL, and no program can be asked for one.
  return [...new Set(paths)].filter((path) => path !== rule.path && !path.includes('\0'));
}

/** The sentences a contributor needs, by subject, in the order of `RULE_TOPICS`. */
export function summariseRules(rules: readonly TargetRule[]): RuleSummary {
  const quotes = RULE_TOPICS.flatMap((topic) => quotesOf(topic, rules));
  const pages = rules
    .flatMap(({ text }) => linksOf(text))
    .filter(({ name, to }) => isWeb(to) && MORE_RULES.test(`${name} ${to}`))
    .map(({ to }) => to);
  return {
    quotes,
    notFound: RULE_TOPICS.filter((topic) => !quotes.some((quote) => quote.topic === topic)),
    elsewhere: [...new Set(pages)].slice(0, MAX_ELSEWHERE),
  };
}
