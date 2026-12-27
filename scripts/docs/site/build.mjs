// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Builds the documentation site into `dist/docs-site/`, on this machine only,
 * and the same pages for reading on GitHub into `docs/guide/`.
 * Run `pnpm docs:site`; it needs a built workspace, because the facts on the
 * pages come from the compiled code.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fillFacts, makeFacts } from './facts.mjs';
import { PAGES, pageHtml, pageMarkdown } from './pages.mjs';
import { withPictureSizes } from './pictures.mjs';
import { readCode } from './reference.mjs';
import { siteCss } from './theme.mjs';

const root = new URL('../../../', import.meta.url);
const out = new URL('dist/docs-site/', root);
const guide = new URL('docs/guide/', root);
/** @param {string} path */
const text = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
/** @param {string} path */
const compiled = (path) => import(new URL(path, root).href);

const dashboard = 'apps/dashboard/dist';
const [engine, tokens, routing, scoreboard, proof, preflight, runner, fonts] = await Promise.all([
  compiled('packages/engine/dist/index.js'),
  compiled('packages/tokens/dist/index.js'),
  compiled(`${dashboard}/flight/model-routing.js`),
  compiled(`${dashboard}/flight/model-scoreboard.js`),
  compiled(`${dashboard}/flight/guard-proof.js`),
  compiled(`${dashboard}/flight/preflight.js`),
  compiled(`${dashboard}/flight/runner.js`),
  compiled(`${dashboard}/assets/fonts.js`),
]);
const facts = makeFacts({
  pkg: JSON.parse(text('package.json')),
  engine,
  routing,
  scoreboard,
  proof,
  preflight,
  runner,
  shellSource: text('apps/dashboard/src/web/shell.ts'),
  cliSource: text('apps/dashboard/src/control/cli.ts'),
  code: readCode(root),
});

for (const folder of [out, guide]) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
}
const pictures = new URL('docs/site/img/', root);
if (existsSync(pictures)) cpSync(pictures, new URL('img/', out), { recursive: true });
PAGES.forEach((page, i) => {
  const source = fillFacts(text(`docs/site/${page.file}`), facts);
  const file = page.file.replace(/\.md$/, '.html');
  const html = withPictureSizes(pageHtml(i, source, facts.version ?? ''), (path) =>
    readFileSync(new URL(path, new URL('docs/site/', root))),
  );
  writeFileSync(new URL(file, out), html);
  writeFileSync(new URL(page.file, guide), pageMarkdown(i, source));
});
writeFileSync(new URL('site.css', out), siteCss(tokens.THEMES, fonts.fontFaceCss('')));
for (const [path, render] of Object.entries(fonts.FONT_ROUTES))
  writeFileSync(new URL(path.replace('/fonts/', ''), out), render());
for (const theme of ['dark', 'light'])
  writeFileSync(new URL(`mark-${theme}.svg`, out), text(`docs/brand/goggles-mark-${theme}.svg`));
console.log(`docs site: ${PAGES.length} pages in ${fileURLToPath(out)}`);
