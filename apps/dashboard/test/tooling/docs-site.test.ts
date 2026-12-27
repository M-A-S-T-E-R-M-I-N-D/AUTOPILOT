// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The documentation site (`scripts/docs/site/`). It reads the sources, not a
 * build: a page must fill every fact from the code, keep its links and its
 * headings in order, and load nothing from another host.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import * as engine from '@autopilot/engine';
import { STRINGS } from '@autopilot/tokens';
import { markdownToHtml } from '../../../../scripts/docs/site/markdown.mjs';
import { fillFacts, makeFacts } from '../../../../scripts/docs/site/facts.mjs';
import { readCode, referenceFacts } from '../../../../scripts/docs/site/reference.mjs';
import { withPictureSizes } from '../../../../scripts/docs/site/pictures.mjs';
import {
  PAGES,
  ELSEWHERE,
  pageHtml,
  pageMarkdown,
  siteHref,
} from '../../../../scripts/docs/site/pages.mjs';
import * as routing from '../../src/flight/model-routing.js';
import * as scoreboard from '../../src/flight/model-scoreboard.js';
import * as proof from '../../src/flight/guard-proof.js';
import * as preflight from '../../src/flight/preflight.js';
import * as runner from '../../src/flight/runner.js';

const ROOT = new URL('../../../../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, ROOT), 'utf8');
const sources = {
  pkg: JSON.parse(read('package.json')) as {
    version: string;
    engines: { node: string };
    scripts: Record<string, string>;
  },
  engine,
  routing,
  scoreboard,
  proof,
  preflight,
  runner,
  shellSource: read('apps/dashboard/src/web/shell.ts'),
  cliSource: read('apps/dashboard/src/control/cli.ts'),
  code: readCode(ROOT),
};
const pages = PAGES.map((page, i) => ({
  file: page.file,
  html: pageHtml(i, fillFacts(read(`docs/site/${page.file}`), makeFacts(sources)), '1.2.3'),
}));

describe('markdownToHtml', () => {
  it('escapes text, code and link targets', () => {
    const html = markdownToHtml('A <b> & `<i>` [x](https://e.example/?a="b&c)');
    expect(html).toBe(
      '<p>A &lt;b&gt; &amp; <code>&lt;i&gt;</code> <a href="https://e.example/?a=&quot;b&amp;c">x</a></p>',
    );
  });

  it('keeps blank lines and Markdown signs inside a code block', () => {
    expect(markdownToHtml('```bash\n# one\n\n- two\n```')).toContain('<code># one\n\n- two</code>');
  });

  it.each(['<div>raw</div>', '![image](x.png)', '- one\n  - nested', '#### deep'])(
    'refuses what it cannot render: %s',
    (source) => {
      expect(() => markdownToHtml(source)).toThrow(/does not know/);
    },
  );
});

describe('pictures', () => {
  const page = markdownToHtml('![The Fly bar with "one" task](img/fly-bar.png)');
  const png = Buffer.alloc(24);
  png.write('89504e470d0a1a0a', 0, 'hex');
  png.writeUInt32BE(640, 16);
  png.writeUInt32BE(360, 20);

  it('carry a description and their size', () => {
    expect(withPictureSizes(page, () => png)).toBe(
      '<figure><img src="img/fly-bar.png" width="640" height="360" alt="The Fly bar with &quot;one&quot; task" loading="lazy"></figure>',
    );
  });

  it('come only from our own folder, described, and really are PNG', () => {
    for (const source of ['![](img/a.png)', '![a](https://x.test/a.png)', '![a](img/../a.png)'])
      expect(() => markdownToHtml(source)).toThrow(/does not know/);
    expect(() => withPictureSizes(page, () => Buffer.from('GIF89a'))).toThrow(/not a PNG/);
  });
});

describe('facts', () => {
  it('stops the build for a refusal nobody described', () => {
    const extended = { ...engine, GUARD_DENIAL_KINDS: [...engine.GUARD_DENIAL_KINDS, 'brand-new'] };
    expect(() => makeFacts({ ...sources, engine: extended })).toThrow(/brand-new/);
  });

  it('names the models that a flight really chooses between', () => {
    // The page once described the fallback split, while a new project tried
    // every candidate in turn, the most expensive one included.
    const { routes } = makeFacts(sources);
    const rows = (routes ?? '').split('\n');
    const { mechanical, default: usual, escalated } = scoreboard.TIER_CANDIDATES;
    [mechanical, usual, escalated].forEach((candidates, row) => {
      for (const model of candidates) expect(rows[row]).toContain(model);
    });
  });

  it('stops the build for a fact that does not exist', () => {
    expect(() => fillFacts('{{nothing}}', {})).toThrow(/nothing/);
  });
});

describe('reference', () => {
  const from = {
    scripts: sources.pkg.scripts,
    code: sources.code,
    cliSource: sources.cliSource,
    timeouts: { total: 60_000, idle: 60_000 },
  };

  it.each([
    ['command', { ...from, scripts: { ...from.scripts, 'dashboard:brand-new': '' } }],
    ['setting', { ...from, code: `${from.code}\nenv['AUTOPILOT_BRAND_NEW']` }],
    ['SOUL line', { ...from, code: `${from.code}\nexport const NEW_LINE = 'Brand: off';` }],
  ])('stops the build for a %s nobody described', (_, changed) => {
    expect(() => referenceFacts(changed)).toThrow(/describe these .*brand/i);
  });

  it('stops the build for a described command that is gone', () => {
    const { 'dashboard:demo': _gone, ...scripts } = from.scripts;
    expect(() => referenceFacts({ ...from, scripts })).toThrow(/gone.*dashboard:demo/);
  });

  it('takes its numbers from the code', () => {
    const facts = referenceFacts(from);
    expect(facts['settings_limits']).toContain('1 minutes');
    expect(Object.values(facts).join()).not.toMatch(/NaN|undefined|\{\w+\}/);
  });
});

it('names only pnpm scripts that exist', () => {
  const named = pages.flatMap(({ html }) =>
    [...html.matchAll(/pnpm (?:run )?([a-z]+(?:[:-][a-z-]+)*)/g)].map((match) => match[1] ?? ''),
  );
  const builtIn = ['install'];
  expect(named.length).toBeGreaterThan(20);
  for (const name of named)
    expect([...Object.keys(sources.pkg.scripts), ...builtIn]).toContain(name);
});

it('names every button in the steps as the dashboard writes it', () => {
  const labels = Object.values(STRINGS.en).map((text) => text.replace('{base}', 'main'));
  const steps = pages.flatMap(({ html }) =>
    [...html.matchAll(/<ol>([\s\S]*?)<\/ol>/g)].map((match) => match[1] ?? ''),
  );
  const named = steps.flatMap((step) =>
    [...step.matchAll(/<strong>([^<]+)<\/strong>/g)].map((match) =>
      (match[1] ?? '').replaceAll('&amp;', '&'),
    ),
  );
  expect(named.length).toBeGreaterThan(20);
  expect(named.filter((name) => !labels.includes(name))).toEqual([]);
});

describe.each(pages)('$file', ({ html }) => {
  it('has one h1 and never skips a heading level', () => {
    const levels = [...html.matchAll(/<h([1-6])\b/g)].map((match) => Number(match[1]));
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    levels.reduce((before, level) => {
      expect(level).toBeLessThanOrEqual(before + 1);
      return level;
    }, 0);
  });

  it('leads every in-page link to an id that exists once', () => {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const match of html.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(match[1]);
  });

  it('leads links to other pages to a heading that exists', () => {
    for (const match of html.matchAll(/href="([\w-]+\.html)#([^"]+)"/g)) {
      const target = pages.find((page) => page.file.replace('.md', '.html') === match[1]);
      expect(target?.html).toContain(`id="${match[2]}"`);
    }
  });

  it('runs no script and loads nothing from another host', () => {
    expect(html).not.toMatch(/<script|<iframe|\son\w+=|\sstyle=/i);
    expect(html).not.toMatch(/(?:src|srcset)="(?:https?:)?\/\//i);
    expect(html).not.toMatch(/<link[^>]+href="(?:https?:)?\/\//i);
    expect(html).toContain("default-src 'none'");
  });
});

it('links to repository files that exist', () => {
  for (const { to } of ELSEWHERE) {
    expect(siteHref(to)).toMatch(/^https:\/\/github\.com\/.+\/blob\/main\//);
    expect(existsSync(new URL(to, new URL('docs/site/', ROOT)))).toBe(true);
  }
});

describe('the guide on GitHub (docs/guide/)', () => {
  const lf = (text: string): string => text.replaceAll('\r\n', '\n');

  it.each(PAGES.map((page, i) => [page.file, i] as const))(
    'holds %s as its source says it, with the numbers filled in',
    (file, i) => {
      const source = fillFacts(lf(read(`docs/site/${file}`)), makeFacts(sources));
      // Red: run `pnpm docs:site` and commit docs/guide/.
      expect(lf(read(`docs/guide/${file}`))).toBe(pageMarkdown(i, source));
    },
  );

  it('shows no unfilled mark and every picture', () => {
    for (const { file } of PAGES) {
      const page = read(`docs/guide/${file}`);
      expect(page, file).not.toMatch(/\{\{\w+\}\}/);
      for (const [, path = ''] of page.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g))
        expect(existsSync(new URL(`docs/guide/${path}`, ROOT)), path).toBe(true);
    }
  });
});
