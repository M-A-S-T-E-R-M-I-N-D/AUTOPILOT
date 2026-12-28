// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { linkedRuleFiles, summariseRules } from '../../src/github/contribution-rules.js';

const quotes = (text: string, topic: string, path = 'CONTRIBUTING.md') =>
  summariseRules([{ path, text }])
    .quotes.filter((quote) => quote.topic === topic)
    .map(({ line, quote }) => `${line}: ${quote}`);

describe('summariseRules', () => {
  it('quotes the sentence itself, with its line, and without the marks of layout', () => {
    const text =
      '# Hello\n\nSome words first.\n\n- **Keep no more than [three PRs](x.md)\n  open at a time.** Thanks.\n';
    expect(quotes(text, 'limit')).toEqual(['5: Keep no more than three PRs open at a time.']);
  });

  it.each([
    ['before', 'You must open an issue before you send a pull request.'],
    ['before', 'Please claim the issue with `/claim` first.'],
    ['branch', 'A branch is `<kind>/<short-description>` in lowercase words.'],
    ['commits', 'PR title must follow the commit message convention.'],
    ['sign-off', 'Every commit needs a `Signed-off-by:` line of its author.'],
    ['ai', 'All AI usage in any form must be disclosed.'],
    ['tests', 'Tests: required for every change.'],
    ['licence', 'Licence: your contributions are licensed the same way.'],
  ])('finds the rule about %s', (topic, sentence) => {
    expect(quotes(`Welcome.\n\n${sentence}\n`, topic)).toEqual([`3: ${sentence}`]);
  });

  it('puts what forbids or demands before what only names the subject', () => {
    const text = 'We tried an LLM once.\n\nIf you are an AI agent, do not submit pull requests.\n';
    expect(quotes(text, 'ai')).toEqual([
      '3: If you are an AI agent, do not submit pull requests.',
      '1: We tried an LLM once.',
    ]);
  });

  it('reads short orders, and leaves a remark about the program alone', () => {
    const text = [
      '# Contributing',
      '',
      '- One repair in one pull request.',
      '- Add a test that fails without it.',
      '',
      'The parser tests are slow on old disks.',
    ].join('\n');
    const { quotes } = summariseRules([{ path: 'CONTRIBUTING.md', text }]);
    expect(quotes.map(({ topic, line, quote }) => [topic, line, quote])).toEqual([
      ['limit', 3, 'One repair in one pull request.'],
      ['tests', 4, 'Add a test that fails without it.'],
    ]);
  });

  it('gives a weak sentence rather than calling the subject not found', () => {
    const summary = summariseRules([
      { path: 'A.md', text: 'It helps us a lot when tests come with your change.' },
    ]);
    expect(summary.quotes.map(({ topic }) => topic)).toEqual(['tests']);
    expect(summary.notFound).toEqual([
      'before',
      'limit',
      'branch',
      'commits',
      'sign-off',
      'ai',
      'licence',
    ]);
  });

  it('reads a remark to its end, also one that is closed with --!>', () => {
    const text = '<!-- Every commit needs a sign-off. --!>\n';
    const { quotes } = summariseRules([{ path: 'CONTRIBUTING.md', text }]);
    expect(quotes.map(({ quote }) => quote)).toEqual(['Every commit needs a sign-off.']);
  });

  it('reads the remarks of a template, and no code', () => {
    const text =
      '<!--\nPlease target the `main` branch.\n-->\n\n```sh\nnever use AI for your commits\n```\n';
    expect(quotes(text, 'branch', '.github/pull_request_template.md')).toEqual([
      '2: Please target the `main` branch.',
    ]);
    expect(quotes(text, 'ai')).toEqual([]);
  });

  it('cuts a very long sentence, and shows that it did', () => {
    const [quote] = quotes(`You must test your change ${'very '.repeat(100)}well.`, 'tests');
    expect(quote).toMatch(/very …$/);
    expect(quote!.length).toBeLessThan(330);
  });

  it('names the pages elsewhere that hold more rules, once each', () => {
    const text =
      'See [the policy](https://example.org/ai-policy), [again](https://example.org/ai-policy) and [us](https://example.org/).';
    expect(summariseRules([{ path: 'A.md', text }]).elsewhere).toEqual([
      'https://example.org/ai-policy',
    ]);
  });
});

describe('text written to keep the reader busy', () => {
  // Each took from most of a second to minutes before the pieces had a limit.
  it.each([
    ['one endless sentence', 'open issue '.repeat(8000)],
    ['open brackets', '['.repeat(80_000)],
    ['half links', '[a]('.repeat(20_000)],
  ])('is read in a moment: %s', (_name, text) => {
    const startedAt = performance.now();
    const rule = { path: 'CONTRIBUTING.md', text };
    summariseRules([rule]);
    linkedRuleFiles(rule);
    expect(performance.now() - startedAt).toBeLessThan(5000);
  });
});

describe('linkedRuleFiles', () => {
  it('follows links to documents about contributing, and stays inside the repository', () => {
    const text = [
      '[workflow](../docs/workflow.md#tasks) [again](../docs/workflow.md)',
      '[contributing guide](../../../../etc/contributing.md)',
      '[the player](../docs/player.md) [commit list](commits.html) [policy](https://example.org/policy.md)',
      '[contributing](CONTRIBUTING.md)',
    ].join('\n');
    expect(linkedRuleFiles({ path: '.github/CONTRIBUTING.md', text })).toEqual([
      'docs/workflow.md',
      'etc/contributing.md',
    ]);
  });

  it('passes over a link that is no address', () => {
    const text =
      '[contributing](50%.md) [policy](//[x.md) [policy](a%00.md) [commit rules](commits.md)';
    expect(linkedRuleFiles({ path: 'CONTRIBUTING.md', text })).toEqual(['commits.md']);
  });
});
