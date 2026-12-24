// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The site's look. Colours come from the product's own tokens, so a new brand
 * is one change in `packages/tokens`, not a second palette here.
 */

const NAMES = /** @type {const} */ ({
  surface: 'bg',
  surfaceRaised: 'raised',
  text: 'text',
  textMuted: 'muted',
  border: 'line',
  borderStrong: 'strong',
  accent: 'accent',
  warning: 'warn',
});

/** @param {Record<string, string>} theme */
const vars = (theme) =>
  Object.entries(NAMES)
    .map(([token, name]) => `--${name}:${theme[token]}`)
    .join(';');

/** @param {{ light: object, dark: object }} themes @param {string} fontFaces */
export function siteCss(themes, fontFaces) {
  return `${fontFaces}:root{${vars(/** @type {Record<string, string>} */ (themes.light))}}
@media (prefers-color-scheme:dark){:root{${vars(/** @type {Record<string, string>} */ (themes.dark))}}}
${LAYOUT}`;
}

const LAYOUT = `*{box-sizing:border-box}
html{color-scheme:light dark;scroll-padding-top:1.5rem}
body{margin:0;background:var(--bg);color:var(--text);font:400 1.0625rem/1.65 Barlow,Assistant,system-ui,sans-serif}
a{color:var(--accent);text-underline-offset:.2em}
a:focus-visible,main:focus-visible,[tabindex="0"]:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
main:focus{outline:0}
.skip{position:absolute;left:1rem;top:-4rem;background:var(--accent);color:var(--bg);padding:.7rem 1rem;font-weight:600}
.skip:focus{top:1rem;z-index:1}
.top{display:flex;flex-wrap:wrap;gap:.5rem 2rem;justify-content:space-between;align-items:center;padding:1.1rem clamp(1.1rem,4vw,3rem);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:.6rem;color:var(--text);text-decoration:none;font-size:1.45rem;letter-spacing:.02em}
.brand img{display:block}
figure{margin:1.5rem 0}
figure img{display:block;max-width:100%;height:auto;border:1px solid var(--line);border-radius:.5rem}
.frame{display:grid;grid-template-columns:15rem minmax(0,44rem) 13rem;gap:clamp(1.5rem,4vw,4rem);padding:2.5rem clamp(1.1rem,4vw,3rem) 3rem;justify-content:center}
nav ul{list-style:none;margin:0;padding:0}
.site a,.toc a{display:block;padding:.45rem 0;text-decoration:none;color:var(--muted)}
.site a{padding-inline:.9rem;border-inline-start:3px solid var(--line)}
.site a:hover,.toc a:hover{color:var(--text);text-decoration:underline}
.site [aria-current]{color:var(--text);font-weight:600;border-color:var(--accent)}
.site span{font-size:.875rem}
.toc{font-size:.9375rem}.toc p{margin:.45rem 0;font-weight:600}
h1,h2,.brand{font-family:"Barlow Condensed",Assistant,system-ui,sans-serif;font-weight:600}
h1{font-size:clamp(2.4rem,1.7rem + 2.8vw,3.6rem);line-height:1.05;margin:0 0 1.2rem;text-wrap:balance}
h2{font-size:1.8rem;line-height:1.2;margin:2.8rem 0 .8rem}
h3{font-size:1.15rem;margin:2rem 0 .5rem}
p,ul,ol{margin:0 0 1.1rem}main ul,main ol{padding-inline-start:1.4rem}main li{margin-bottom:.55rem}
main h1+p{font-size:1.2rem;line-height:1.55;color:var(--muted)}
code{font:.92em/1.5 ui-monospace,Consolas,monospace;background:var(--raised);padding:.1em .35em;border-radius:3px;overflow-wrap:break-word}
pre{overflow-x:auto;background:var(--raised);border:1px solid var(--line);border-radius:6px;padding:1rem 1.2rem;margin:0 0 1.2rem}pre code{background:none;padding:0;overflow-wrap:normal}
.scroll{overflow-x:auto;margin:0 0 1.4rem}table{border-collapse:collapse;width:100%}th,td{text-align:start;vertical-align:top;padding:.6rem 1rem .6rem 0;border-bottom:1px solid var(--line)}th{font-weight:600;border-color:var(--strong)}td:first-child{min-width:8.5rem}
.note{background:var(--raised);border:1px solid var(--strong);border-radius:6px;padding:1rem 1.2rem;margin:0 0 1.4rem}.note p{margin:0}
.pager{display:flex;flex-wrap:wrap;gap:1rem 2rem;justify-content:space-between;margin-top:3rem;padding-top:1.4rem;border-top:1px solid var(--line)}.pager a{font-weight:600;padding:.3rem 0}.pager a span{display:block;font-weight:400;font-size:.9375rem;color:var(--muted)}
footer{border-top:1px solid var(--line);padding:1.4rem clamp(1.1rem,4vw,3rem);color:var(--muted);font-size:.9375rem}footer p{margin:0}
@media (max-width:72rem){.frame{grid-template-columns:15rem minmax(0,44rem)}.toc{display:none}}
@media (max-width:48rem){.frame{grid-template-columns:minmax(0,1fr);padding-top:1.3rem}.site ul{display:flex;flex-wrap:wrap;gap:0 1.2rem}.site a{border:0;padding:.5rem 0}.site [aria-current]{text-decoration:underline;text-decoration-color:var(--accent);text-decoration-thickness:3px;text-underline-offset:.4em}
.names,.names tbody,.names tr,.names td{display:block}.names thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.names td{border:0;padding:0}.names tr{padding:.7rem 0;border-bottom:1px solid var(--line)}.names td+td{margin-top:.3rem}}
@media (forced-colors:active){.site [aria-current]{text-decoration:underline}}
@media print{.site,.toc,.pager,.skip{display:none}.frame{display:block}}
`;
