// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The documentation site: its structure, and one page as HTML. Nothing on a
 * page loads from another host and no page has a script; the policy in the
 * head enforces both.
 */
import { markdownToHtml, escapeHtml, slug } from './markdown.mjs';

export const REPOSITORY = 'https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT';

/** In reading order. `out` is for a part that still lives in the repository. */
export const PAGES = [
  { file: 'index.md', title: 'Your first flight' },
  { file: 'own-project.md', title: 'Fly your own project' },
  { file: 'limits.md', title: 'Set limits' },
  { file: 'stop-undo.md', title: 'Stop and undo' },
  { file: 'landing.md', title: 'See and merge the work' },
  { file: 'guard.md', title: 'How the guard works' },
  { file: 'models.md', title: 'Models and cost' },
  { file: 'privacy.md', title: 'What leaves your computer' },
  { file: 'troubleshooting.md', title: 'When something is wrong' },
  { file: 'remove.md', title: 'Remove AUTOPILOT' },
  { file: 'reference.md', title: 'Reference' },
  { file: 'contributing.md', title: 'Contributing' },
];
export const ELSEWHERE = [
  { to: '../README.md', title: 'All documents' },
];

/** A link from a page: a sibling page, a file of the repository, or as written.
 * @param {string} target */
export function siteHref(target) {
  if (/^(https?:|#)/.test(target)) return target;
  const [path = '', anchor] = target.split('#');
  const hash = anchor === undefined ? '' : `#${anchor}`;
  if (PAGES.some((page) => page.file === path)) return path.replace(/\.md$/, '.html') + hash;
  const parts = ['docs', 'site'];
  for (const step of path.split('/'))
    if (step === '..') parts.pop();
    else if (step !== '.') parts.push(step);
  return `${REPOSITORY}/blob/main/${parts.join('/')}${hash}`;
}

/** @param {string} source */
const headings = (source) => [...source.matchAll(/^## (.+)$/gm)].map((match) => match[1] ?? '');

/** @param {number} current */
function siteNav(current) {
  const own = PAGES.map(
    (page, i) =>
      `<li><a href="${siteHref(page.file)}"${i === current ? ' aria-current="page"' : ''}>${page.title}</a></li>`,
  );
  const other = ELSEWHERE.map(
    (page) => `<li><a href="${siteHref(page.to)}">${page.title} <span>on GitHub</span></a></li>`,
  );
  return `<nav class="site" aria-label="Documentation"><ul>${[...own, ...other].join('')}</ul></nav>`;
}

/** @param {number} current */
function pager(current) {
  const link = (/** @type {number} */ i, /** @type {string} */ word) => {
    const page = PAGES[i];
    return page
      ? `<a href="${siteHref(page.file)}"><span>${word}</span> ${page.title}</a>`
      : '<span></span>';
  };
  return `<nav class="pager" aria-label="Previous and next page">${link(current - 1, 'Previous')}${link(current + 1, 'Next')}</nav>`;
}

/**
 * @param {number} current
 * @param {string} source the page's Markdown, facts already filled in
 * @param {string} version
 */
export function pageHtml(current, source, version) {
  const page = PAGES[current];
  if (!page) throw new Error(`docs site: no page ${current}`);
  const toc = headings(source)
    .map((text) => `<li><a href="#${slug(text)}">${escapeHtml(text)}</a></li>`)
    .join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${page.title} · AUTOPILOT</title>
<link rel="stylesheet" href="site.css">
<link rel="icon" type="image/svg+xml" href="mark-dark.svg">
</head>
<body>
<a class="skip" href="#content">Skip to the page</a>
<header class="top"><a class="brand" href="index.html"><picture><source media="(prefers-color-scheme: dark)" srcset="mark-dark.svg"><img src="mark-light.svg" alt="" width="40" height="40"></picture>AUTOPILOT</a><a href="${REPOSITORY}">Source on GitHub</a></header>
<div class="frame">
${siteNav(current)}
<main id="content" tabindex="-1">
${markdownToHtml(source, siteHref)}
${pager(current)}
</main>
<nav class="toc" aria-label="On this page"><p>On this page</p><ul>${toc}</ul></nav>
</div>
<footer><p>AUTOPILOT ${version}, a public beta. Apache-2.0. This site sets no cookies and counts no visits.</p></footer>
</body>
</html>
`;
}
