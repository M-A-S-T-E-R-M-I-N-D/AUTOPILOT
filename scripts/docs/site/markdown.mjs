// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The small part of Markdown our own documentation pages use, turned into
 * HTML. Everything is escaped, and a construct it does not know throws, so a
 * page can never render wrongly in silence. No dependency on purpose.
 */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** @param {string} text */
export const escapeHtml = (text) =>
  text.replace(/[&<>"]/g, (c) => ESCAPES[/** @type {'&'|'<'|'>'|'"'} */ (c)]);

/** @param {string} text */
export const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * @param {string} text
 * @param {(target: string) => string} href
 * @returns {string}
 */
export function inline(text, href) {
  return text
    .split(/(`[^`]+`)/)
    .map((part) =>
      part.startsWith('`') && part.length > 1
        ? `<code>${escapeHtml(part.slice(1, -1))}</code>`
        : escapeHtml(part)
            .replace(
              /\[([^\]]+)\]\(([^)\s]+)\)/g,
              (_, label, to) => `<a href="${href(to)}">${label}</a>`,
            )
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'),
    )
    .join('');
}

/** @param {string} line */
const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

/**
 * @param {readonly string[]} lines
 * @param {(target: string) => string} href
 */
function table(lines, href) {
  const [head = '', , ...rows] = lines;
  const row = (/** @type {string} */ line, /** @type {string} */ tag) =>
    `<tr role="row">${cells(line)
      .map((cell) => `<${tag}>${inline(cell, href)}</${tag}>`)
      .join('')}</tr>`;
  const header = row(head, 'th').replaceAll('<th>', '<th scope="col" role="columnheader">');
  // Two columns that start with a name in code: on a phone the text goes under
  // the name (theme.mjs). The roles keep it a table for a screen reader there.
  const isNames = cells(head).length === 2 && rows.every((line) => /^\|\s*`/.test(line));
  const label = escapeHtml(`Table: ${cells(head).join(', ')}`);
  return `<div class="scroll" role="group" tabindex="0" aria-label="${label}"><table role="table"${isNames ? ' class="names"' : ''}><thead role="rowgroup">${header}</thead><tbody role="rowgroup">${rows.map((line) => row(line, 'td').replaceAll('<td>', '<td role="cell">')).join('')}</tbody></table></div>`;
}

/**
 * @param {readonly string[]} lines
 * @param {RegExp} marker
 */
function items(lines, marker) {
  /** @type {string[]} */
  const out = [];
  for (const line of lines) {
    if (marker.test(line)) out.push(line.replace(marker, ''));
    else if (/^\s{2,}\S/.test(line) && !/^\s+([-*]|\d+\.)\s/.test(line))
      out[out.length - 1] += ` ${line.trim()}`;
    else throw new Error(`a list line this renderer does not know: "${line}"`);
  }
  return out;
}

/**
 * @param {string} block
 * @param {(target: string) => string} href
 */
function render(block, href) {
  const lines = block.split('\n');
  const first = lines[0] ?? '';
  const heading = /^(#{1,3}) (.+)$/.exec(first);
  if (heading && lines.length === 1) {
    const level = (heading[1] ?? '').length;
    const text = heading[2] ?? '';
    return `<h${level} id="${slug(text)}">${inline(text, href)}</h${level}>`;
  }
  if (first.startsWith('|')) return table(lines, href);
  if (first.startsWith('> '))
    return `<div class="note" role="note"><p>${inline(lines.map((l) => l.replace(/^> ?/, '')).join(' '), href)}</p></div>`;
  for (const [marker, tag] of /** @type {const} */ ([
    [/^- /, 'ul'],
    [/^\d+\. /, 'ol'],
  ]))
    if (marker.test(first))
      return `<${tag}>${items(lines, marker)
        .map((item) => `<li>${inline(item, href)}</li>`)
        .join('')}</${tag}>`;
  const picture = /^!\[([^\]]+)\]\((img\/[a-z0-9-]+\.png)\)$/.exec(block);
  if (picture)
    return `<figure><img src="${picture[2]}" alt="${escapeHtml(picture[1] ?? '')}" loading="lazy"></figure>`;
  if (/^(#|<|!\[|\s{4}|---)/.test(first))
    throw new Error(`a block this renderer does not know: "${first}"`);
  return `<p>${inline(lines.map((line) => line.trim()).join(' '), href)}</p>`;
}

/**
 * @param {string} source
 * @param {(target: string) => string} [href]
 * @returns {string}
 */
export function markdownToHtml(source, href = (target) => target) {
  const text = source.replaceAll('\r\n', '\n').replace(/^<!--[\s\S]*?-->\s*/, '');
  return text
    .split(/^```\w*\n([\s\S]*?)^```$/m)
    .flatMap((part, i) =>
      i % 2 === 1
        ? [
            `<pre role="group" tabindex="0" aria-label="${escapeHtml(`Code: ${part.split('\n')[0]}`)}"><code>${escapeHtml(part.trimEnd())}</code></pre>`,
          ]
        : part
            .split(/\n{2,}/)
            .map((block) => block.replace(/^\n+|\s+$/g, ''))
            .filter(Boolean)
            .map((block) => render(block, href)),
    )
    .join('\n');
}
