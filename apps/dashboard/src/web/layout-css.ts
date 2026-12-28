// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Layout CSS on top of the token custom properties (makes the themes
 * visible) — served at `GET /tokens.css` (see `server/routes.ts`) alongside
 * the token stylesheet and font-face rules, never shipped as part of the
 * browser-executed `/app.js` bundle `clientJs()` builds. Because nothing here
 * reads any other module's state (pure static text, zero `${}` interpolation
 * of a binding), it needed no `.toString()`/`JSON.stringify()` splice
 * treatment the way `web/shell.ts`'s client-bundle helpers do — a real
 * `import` from `web/layout-css.js` is enough, on both the server
 * (`routes.ts`) and in tests, the same way `web/format.ts`'s `fmtCost` etc.
 * are consumed directly rather than through `shell.ts` (epic 0002 "shell
 * decomposition", slice 2 follow-on: this cut moves the whole function, not
 * just a pure-logic half, since there is no DOM-building half to leave
 * behind).
 */

/** Layout CSS on top of the token custom properties (makes the themes visible). */
export function layoutCss(): string {
  return `
* { box-sizing: border-box; }
::placeholder { color: var(--color-text-muted); opacity: 1; }
/* APP SHELL (epic 0021). Base styles ARE the phone; wider windows add via
   min-width queries at the END of this sheet (one cascade, one direction).
   --page-inline is the ONE inline padding every body-level section shares —
   one left edge on every width. The shell sizes are the bottom bar's height
   (compact) and the rail's width (medium and up). */
:root { --page-inline: var(--space-3); --shell-nav-size: 3.5rem; --shell-rail-size: 5rem; --shell-context-size: 22.5rem; }
/* THE THEMES REACH THE NATIVE CHROME (operator, 2026-09-12: "the scrollbars
   and some buttons are not adapted to our themes"): color-scheme tells the
   browser which palette its OWN controls render in — scrollbars, unstyled
   buttons and selects, checkboxes, the date picker — per theme, so nothing
   the stylesheet never reached stays light-grey inside a dark cockpit;
   scrollbar-color then paints the bars in the theme's own tokens where the
   browser lets a page decide. */
[data-theme="dark"], [data-theme="terminal"] { color-scheme: dark; }
[data-theme="light"] { color-scheme: light; }
html { scrollbar-width: thin; scrollbar-color: var(--color-border-strong) var(--color-surface-sunken); }
@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
body {
  margin: 0; font-family: var(--font-sans);
  background: var(--color-surface); color: var(--color-text);
  transition: background var(--duration-normal) var(--ease), color var(--duration-normal) var(--ease);
  /* Page-level overflow guard (operator hit sudden horizontal scroll): the page
     itself never scrolls sideways — inner panels own their overflow-x. The real
     offender gets a browser-E2E scrollWidth assertion (Playwright task queued). */
  overflow-x: clip;
}
/* Long unbroken tokens (shas, ids, paths in headlines) must wrap, not stretch. */
.firing-headline, .flight-item, .flight-detail-title, .task-title { overflow-wrap: anywhere; }
/* OTA UPDATE BANNER (operator ask 2026-09-05): a sticky strip ABOVE the
   masthead, success-voiced (an update is good news, not an alarm), visible
   from every scroll position — that is the "sticky" in the ask. Hidden by
   default; the update feature module reveals it only when /api/update-check
   reports a genuinely newer released version. */
.update-banner { position: sticky; top: 0; z-index: 60; display: flex; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-4); background: color-mix(in srgb, var(--color-success) 14%, var(--color-surface-raised)); border-bottom: 1px solid var(--color-success); color: var(--color-text); font-size: var(--text-sm); }
/* display:flex on the base class OVERRIDES the UA's [hidden]{display:none}
   — without this guard the EMPTY banner strip rendered sticky on every page
   (caught by the fleet-populated visual baselines, all three themes). */
.update-banner[hidden] { display: none; }
.update-banner-text { flex: 1 1 auto; min-width: 0; }
.update-banner-go { font: inherit; font-weight: 600; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-success); background: var(--color-success); color: var(--color-surface); cursor: pointer; }
.update-banner-go:hover, .update-banner-go:focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.update-banner-later { font: inherit; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); cursor: pointer; }
.update-banner-later:hover, .update-banner-later:focus-visible { color: var(--color-text); border-color: var(--color-text-muted); }
.update-banner-go > .icon, .update-banner-later > .icon { margin-inline-end: 0.35em; }
.masthead {
  /* Two rows of 44px touch targets (the coarse-pointer floor) plus the old
     8px padding and row gap put the sticky chrome at 113px on a phone — over
     the two-row ceiling shell-mobile pins. The rows are distinct shapes, so
     they can sit flush: 4px of block padding, no row gap, 97px total. The md
     rule below restores the roomier spacing. */
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 var(--space-3);
  padding: var(--space-1) var(--page-inline);
  background: var(--color-surface-raised); border-bottom: 1px solid var(--color-border);
  position: sticky; top: 0; z-index: 10;
}
/* The controls SHARE the brand's row instead of being pushed under it
   whole (operator catch on a phone, 2026-09-19: the masthead spent one
   full row on the wordmark and the next on five near-identical dark
   circles). A flex basis of 0 with min-width 0 lets this block take whatever
   the brand leaves and wrap INSIDE itself, so Connect rides beside the
   wordmark and only the icon cluster falls to a second row. */
.masthead-right { display: flex; flex: 1 1 0; min-width: 0; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0 var(--space-2); }
/* …and that cluster is ONE segmented control, not five floating dots: the
   icon-only menus live in their own nowrap group so a wrap can never split
   them mid-cluster, and they sit shoulder to shoulder sharing hairlines with
   only the outer corners rounded. Narrow is the default (mobile-first — the
   md rule below spaces them back into separate pills once there is room). */
.masthead-icons { display: flex; flex-wrap: nowrap; align-items: center; }
.masthead-icons > details > summary { border-radius: 0; margin-inline-start: -1px; }
.masthead-icons > details:first-child > summary { border-start-start-radius: var(--radius-full); border-end-start-radius: var(--radius-full); margin-inline-start: 0; }
.masthead-icons > details:last-child > summary { border-start-end-radius: var(--radius-full); border-end-end-radius: var(--radius-full); }
/* An open or hovered cell lifts above its neighbours so its full border is
   drawn, not clipped by the next cell's overlap. */
.masthead-icons > details > summary:hover,
.masthead-icons > details > summary:focus-visible,
.masthead-icons > details[open] > summary { position: relative; z-index: 1; }
@media (min-width: 48rem) {
  .masthead-icons { gap: var(--space-2); }
  .masthead-icons > details > summary { border-radius: var(--radius-full); margin-inline-start: 0; }
}
h1, h2, .brand, .total-n { font-family: var(--font-display); }
.brand { display: flex; align-items: center; gap: var(--space-2); font-weight: 700; letter-spacing: 0.02em; font-size: var(--text-xl); }
.brand-mark { display: inline-flex; width: 32px; height: 32px; margin-block: -4px; flex-shrink: 0; }
.brand-mark svg { width: 100%; height: 100%; }
/* Compact windows drop the "updated Ns ago" readout from the masthead — it is
   the one control worth a whole row on a phone least; it returns from md up. */
.updated { display: none; font-size: var(--text-xs); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.switch { display: flex; gap: var(--space-2); }
/* Masthead pill designed states (COCKPIT 6/6): shape-morph no-ops on full
   radius (stateRadius, packages/tokens), so the pill idiom is elevation
   alone — lift on hover/focus-visible, flatten pressed. */
.switch button {
  font: inherit; font-size: var(--text-sm); cursor: pointer;
  padding: var(--space-1) var(--space-3); border-radius: var(--radius-full);
  color: var(--color-text-muted); background: transparent; border: 1px solid var(--color-border);
  transition: box-shadow var(--duration-short2) var(--easing-standard);
}
.switch button:hover, .switch button:focus-visible { color: var(--color-text); box-shadow: var(--elevation-level-1); }
.switch button:active { box-shadow: none; }
.switch button[aria-pressed='true'] { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }

.connect { position: relative; }
/* DISPLAY & ACCESSIBILITY (epic 0029 slice 1, web/features/prefs.ts): every
   preference is an attribute on <html>; a default carries none. Text scales
   the root (every rem follows — WCAG 1.4.4 up to 125%); density rewrites the
   space tokens (1.4.12); motion can be reduced regardless of the OS (2.3.3);
   the phosphor re-tints the terminal theme only. */
html[data-text="sm"] { font-size: 93.75%; }
html[data-text="lg"] { font-size: 112.5%; }
html[data-text="xl"] { font-size: 125%; }
html[data-font="system"] { --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; --font-display: var(--font-sans); }
html[data-font="mono"] { --font-sans: var(--font-mono); --font-display: var(--font-mono); }
html[data-density="compact"] { --space-1: 0.125rem; --space-2: 0.375rem; --space-3: 0.5rem; --space-4: 0.75rem; --space-5: 1rem; --space-6: 1.25rem; --space-8: 1.75rem; }
html[data-density="relaxed"] { --space-1: 0.375rem; --space-2: 0.75rem; --space-3: 1rem; --space-4: 1.375rem; --space-5: 1.75rem; --space-6: 2.25rem; --space-8: 3.25rem; }
html[data-motion="reduce"] *, html[data-motion="reduce"] *::before, html[data-motion="reduce"] *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
html[data-theme="terminal"][data-phosphor="amber"] { --color-accent: oklch(0.82 0.16 80); --color-accent-text: oklch(0.18 0.03 80); --color-text: oklch(0.9 0.1 85); --color-text-muted: oklch(0.72 0.09 85); --color-success: oklch(0.82 0.16 80); --color-border-strong: oklch(0.55 0.08 85); }
html[data-theme="terminal"][data-phosphor="white"] { --color-accent: oklch(0.93 0 0); --color-accent-text: oklch(0.15 0 0); --color-text: oklch(0.94 0 0); --color-text-muted: oklch(0.74 0 0); --color-success: oklch(0.86 0.12 150); --color-border-strong: oklch(0.5 0 0); }
.settings-body { display: grid; gap: var(--space-3); }
.pref { border: 0; margin: 0; padding: 0; min-inline-size: 0; }
.pref legend { padding: 0; margin: 0 0 var(--space-1); font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.pref-switch { flex-wrap: wrap; }
/* HUE (epic 0029 slice 7, operator 2026-09-13: "a full hue for the whole
   design, not only the phosphor"): the rotation is COMPUTED BY THE CLIENT
   (web/features/prefs.ts) from the --color-*-base twins the tokens emit, and
   written as inline --color-* on <html> — never through relative colour
   syntax: this Chromium answers CSS.supports('color', 'oklch(from …)') with
   false, and an unparseable custom property at computed time made every
   colour fall back to the UA default, so the terminal theme "vanished" the
   moment a hue was set. Surfaces, text, borders, the accent, info, the low
   severity and needs-you rotate; success, warning, danger and the other
   severities keep their meaning. The rows below style the control. */
.pref-hue { display: flex; align-items: center; gap: var(--space-2); }
.pref-hue input[type="range"] { flex: 1 1 auto; min-inline-size: 8rem; accent-color: var(--color-accent); }
.pref-hue output { min-inline-size: 4ch; text-align: end; font-variant-numeric: tabular-nums; font-size: var(--text-sm); color: var(--color-text-muted); }
.pref-terminal { display: none; }
html[data-theme="terminal"] .pref-terminal { display: block; }
#prefs-reset > .icon { margin-inline-end: 0.35em; }
/* EPIC 0017 slice 2: the OTLP chip lives inside the Connect popover body now
   (folded in beside Claude/gh, not its own scattered masthead control), so
   the phone-masthead-row budget this used to compete for no longer applies —
   only the [hidden] override survives, since .chip's own display:inline-block
   would otherwise win the cascade over the UA's [hidden]{display:none}. */
.connect-body .otlp-chip[hidden] { display: none; }
/* THE VERSION MENU (2026-09-13): the chip is the running version; the dot
   turns accent when a newer release exists. The popover reuses .connect's
   body and actions so the two masthead menus read as one family. */
.version-menu > summary { font-variant-numeric: tabular-nums; display: inline-flex; align-items: center; gap: var(--space-2); }
/* A phone masthead has two rows to give (shell-mobile.spec pins <= 100px) and the
   right cluster fills them to the pixel — even the dot-only chip pushed the tour
   button to a third row. Below md the chip stays out; the update banner still
   covers a phone when a newer release exists, and the chip returns from md. */
.version-menu { display: none; }
@media (min-width: 48rem) { .version-menu { display: block; } }
.version-dot { inline-size: 0.5rem; block-size: 0.5rem; border-radius: 50%; background: var(--color-border-strong); flex: none; }
.version-menu[data-update="current"] .version-dot { background: var(--color-success); }
.version-menu[data-update="available"] .version-dot { background: var(--color-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-accent) 25%, transparent); }
.version-note { margin: var(--space-2) 0 0; font-size: var(--text-xs); color: var(--color-text-muted); }
.version-run > .icon, .version-check > .icon { margin-inline-end: 0.35em; }
.connect > summary { cursor: pointer; list-style: none; font-size: var(--text-sm); color: var(--color-text-muted); padding: var(--space-1) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-full); transition: box-shadow var(--duration-short2) var(--easing-standard); }
.connect > summary::-webkit-details-marker { display: none; }
/* Icon-only summaries (theme, language, bell, settings, foundation): the
   stroke icon sits at the type scale, centred in the pill. */
h2 > .icon, h3 > .icon, summary > .icon:not(:only-child) { margin-inline-end: var(--space-2); }
.connect > summary > .icon { inline-size: 1.125rem; block-size: 1.125rem; vertical-align: -0.2em; }
.connect > summary:hover, .connect > summary:focus-visible { color: var(--color-text); box-shadow: var(--elevation-level-1); }
.connect > summary:active { box-shadow: none; }
.connect[open] > summary { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }
/* A popover never outgrows the viewport: the Connect panel with its report
   form open ran past the bottom of a phone sheet and a 330px desktop menu
   alike, and the page's own scroll never reaches a fixed or masthead-anchored
   box (operator catch, 2026-10-02). The box caps its block size at what the
   viewport leaves under it and scrolls inside; the sheet's cap keeps one
   gutter clear at the bottom, the menu's leaves the masthead's own height. */
.connect-body { position: fixed; inset-inline: var(--space-3); inset-block-start: 6.5rem; margin-top: 0; width: auto; max-width: none; max-block-size: calc(100dvh - 6.5rem - var(--space-3)); overflow-y: auto; overscroll-behavior: contain; z-index: 20; background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-4); display: flex; flex-direction: column; gap: var(--space-3); box-shadow: var(--elevation-level-2); }
/* The theme/language popovers hold a single short pill row — the 320px
   connect-panel width left the buttons swimming at the start of a mostly
   empty box (operator catch, 2026-09-07). Size these two to content. */
@media (min-width: 48rem) {
  /* From md the popover is a menu anchored to its control (inline-end, so it
     grows toward the page's centre in both directions); below md it is a
     sheet pinned to the viewport's inline edges, which no control's position
     can push off-screen (RTL audit, 2026-09-12: 412px, Hebrew). */
  .connect-body { position: absolute; inset-inline-start: auto; inset-inline-end: 0; inset-block-start: auto; margin-top: var(--space-2); width: 320px; max-width: 88vw; max-block-size: calc(100dvh - 8rem); }
  .theme-menu > .connect-body, .lang-menu > .connect-body { width: max-content; }
}
.connect-status { margin: 0; font-size: var(--text-sm); }
.connect-ok { color: var(--color-success); }
.connect-bad { color: var(--color-sev-high); }
.connect-form { display: flex; flex-direction: column; gap: var(--space-2); }
.connect-form label { font-size: var(--text-xs); color: var(--color-text-muted); }
.connect-form select, .connect-form input { font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.connect-form button { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); position: relative; overflow: hidden; box-shadow: var(--elevation-level-1); transition: box-shadow var(--duration-short4) var(--easing-standard); }
#connect-login > .icon, #connect-test > .icon, #connect-form > button > .icon { margin-inline-end: 0.35em; }
.gh-auth > button > .icon { margin-inline-end: 0.35em; }
.connect-hint { margin: 0; font-size: var(--text-xs); color: var(--color-text-muted); }
/* The endpoint/Bedrock/Vertex field groups (epic 0036) sit in the form's own
   column, without the UA fieldset's border and padding. display:flex would
   override the UA's [hidden]{display:none}, so the hidden groups say so. */
.connect-fields { display: flex; flex-direction: column; gap: var(--space-2); margin: 0; padding: 0; border: 0; min-width: 0; }
.connect-fields[hidden] { display: none; }
/* TEXT FIELDS (2026-09-13, operator: "the resize grip looks awfully old in every
   theme"): the browser's diagonal grip is gone. Every textarea sizes itself to
   its content (field-sizing: content — Baseline 2026: Chrome 123, Safari 26.2,
   Firefox 152) between a three-line floor and a 40vh ceiling, then scrolls —
   the composer idiom of every modern writing surface, no handle to draw. A
   browser without field-sizing keeps a manual vertical resize instead of a
   fixed box; the grip shows only there. */
textarea { field-sizing: content; min-block-size: 3lh; max-block-size: 40vh; resize: none; }
@supports not (field-sizing: content) { textarea { resize: vertical; } }
/* The CONNECT popover's GitHub half reads as three things, not one wall
   (operator, 2026-09-14: "the GitHub connection area is really cramped"):
   the account (identity, its three verbs, the hint), updates (a line and its
   one button, side by side), and reporting upstream — a disclosure, closed
   until wanted, because the form is most of the height. */
.connect-gh { display: grid; gap: var(--space-3); }
.gh-group { display: grid; gap: var(--space-2); }
.gh-auth { flex-wrap: wrap; }
.gh-auth button { flex: 0 1 auto; }
.gh-updates { grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: var(--space-3); }
.gh-report-summary { cursor: pointer; list-style: none; font-size: var(--text-xs); color: var(--color-text-muted); padding-block: var(--space-1); }
.gh-report-summary::-webkit-details-marker { display: none; }
/* The marker is the vendored chevron (epic 0025): it points along the
   reading direction while closed and turns down once the form opens. */
.gh-report-chevron { margin-inline-end: 0.25em; }
[dir='rtl'] .gh-report:not([open]) .gh-report-chevron { transform: scaleX(-1); }
.gh-report[open] > .gh-report-summary .gh-report-chevron { transform: rotate(90deg); }
.gh-report-summary:hover, .gh-report-summary:focus-visible { color: var(--color-text); }
.gh-issue-form { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-2); }
.gh-issue-form label { font-size: var(--text-xs); color: var(--color-text-muted); }
.gh-issue-form input, .gh-issue-form textarea { font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
/* gh-issue-form CTA designed states (COCKPIT 6/6): same shape-morph + elevation
   hover/active pair as .tour-actions button / .browse-actions button. Rest radius
   swaps --radius-sm for --shape-extra-small (both 4px) so the state tokens pair
   with their own rest value. Reaches both the CONNECT popover's bug-report submit
   and the per-project "Open pull request" submit, which reuses this class. */
.gh-issue-form button {
  font: inherit; font-size: var(--text-sm); cursor: pointer;
  padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small);
  border: 1px solid var(--color-border); background: transparent; color: var(--color-text);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
.gh-issue-form button:not(:disabled):hover, .gh-issue-form button:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-accent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.gh-issue-form button:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
#gh-issue-form button > .icon { margin-inline-end: 0.35em; }
.gh-issue-result { margin: 0; font-size: var(--text-sm); }
.gh-issue-result:empty { display: none; }
.gh-issue-result-ok { color: var(--color-success); }
.gh-issue-result-fail { color: var(--color-sev-critical); }
.gh-issue-compose-status { margin: 0; font-size: var(--text-sm); }
.gh-issue-compose-status:empty { display: none; }
.gh-issue-compose-ok { color: var(--color-success); }
.gh-issue-compose-fail { color: var(--color-sev-critical); }
.conn-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--color-text-muted); margin-inline-end: 6px; vertical-align: middle; }
.conn-dot.on { background: var(--color-success); }
.conn-dot.off { background: var(--color-sev-high); }
.connect-actions { display: flex; gap: var(--space-2); }
.connect-login { flex: 1; font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); position: relative; overflow: hidden; box-shadow: var(--elevation-level-1); transition: box-shadow var(--duration-short4) var(--easing-standard); }
/* connect-test CTA designed states (COCKPIT 6/6): same shape-morph +
   elevation hover/active pair as .gh-issue-form button / .tour-actions button
   / .browse-actions button — this outline button shipped with a static rule
   and zero hover/focus/active feedback next to its filled sibling .connect-login. */
.connect-test {
  font: inherit; font-size: var(--text-sm); cursor: pointer;
  padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small);
  border: 1px solid var(--color-border); background: transparent; color: var(--color-text);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
.connect-test:not(:disabled):hover, .connect-test:not(:disabled):focus-visible { border-color: var(--color-accent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.connect-test:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.connect-sep { border: none; border-top: 1px solid var(--color-border); margin: var(--space-1) 0; }
.notify-enable { display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); color: var(--color-text-muted); cursor: pointer; }
.notify-enable input { accent-color: var(--color-accent); cursor: pointer; }
/* Checkbox-label trio designed states (COCKPIT 6/6): .notify-enable /
   .github-sync-public / .release-ghrelease each wrap a native checkbox in a
   muted-text label with zero hover/focus feedback on the label itself. Focus
   lands on the child <input>, not the label, so this follows the
   .fly-flight / .card idiom (:hover, :focus-within) rather than
   :focus-visible, brightening text the same "plain content" way
   .card-link / .back a already do. */
.notify-enable:hover, .notify-enable:focus-within,
.github-sync-public:hover, .github-sync-public:focus-within,
.release-ghrelease:hover, .release-ghrelease:focus-within { color: var(--color-text); }
.notify-quiet { display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); }
.notify-quiet label { color: var(--color-text-muted); }
.notify-quiet input[type='time'] { font: inherit; font-size: var(--text-sm); padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.foundation > summary { color: var(--color-sev-high); }
.foundation-body { gap: var(--space-2); }
.foundation-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); padding: var(--space-2) 0; border-bottom: 1px solid var(--color-border); }
.foundation-row:last-child { border-bottom: none; }
.foundation-chain { font-size: var(--text-xs); font-weight: 600; letter-spacing: 0.04em; padding: var(--space-1) var(--space-2); border-radius: var(--shape-extra-small); background: var(--color-surface); border: 1px solid var(--color-border); color: var(--color-text-muted); }
.foundation-label { font-size: var(--text-xs); color: var(--color-text-muted); }
.foundation-address { font-size: var(--text-xs); word-break: break-all; flex: 1 1 auto; min-width: 0; }
.foundation-copy { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface-raised); color: var(--color-text); }
.foundation-copy:hover, .foundation-copy:focus-visible { border-color: var(--color-accent); color: var(--color-accent); }
.foundation-copy > .icon { margin-inline-end: 0.35em; }
.foundation-qr { flex: 0 0 auto; width: 88px; height: 88px; background: #fff; padding: var(--space-1); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); shape-rendering: crispEdges; }

/* M3 filled-button interaction: state-layer overlay (hover/focus/press) + elevation lift. */
.connect-form button::after, .connect-login::after, .task-add button::after, .inbox-add button::after, .soul-editor-form button::after {
  content: ''; position: absolute; inset: 0; background: var(--color-accent-text); opacity: 0; pointer-events: none;
  transition: opacity var(--duration-short2) var(--easing-standard);
}
.connect-form button:hover::after, .connect-login:hover::after, .task-add button:hover::after, .inbox-add button:hover::after, .soul-editor-form button:hover::after { opacity: var(--state-hover); }
.connect-form button:focus-visible::after, .connect-login:focus-visible::after, .task-add button:focus-visible::after, .inbox-add button:focus-visible::after, .soul-editor-form button:focus-visible::after { opacity: var(--state-focus); }
.connect-form button:active::after, .connect-login:active::after, .task-add button:active::after, .inbox-add button:active::after, .soul-editor-form button:active::after { opacity: var(--state-pressed); }
.connect-form button:hover, .connect-form button:focus-visible, .connect-login:hover, .connect-login:focus-visible, .task-add button:hover, .task-add button:focus-visible, .inbox-add button:hover, .inbox-add button:focus-visible, .soul-editor-form button:hover, .soul-editor-form button:focus-visible { box-shadow: var(--elevation-level-2); }
.connect-form button:active, .connect-login:active, .task-add button:active, .inbox-add button:active, .soul-editor-form button:active { box-shadow: var(--elevation-level-0); }
.connect-form button:disabled, .connect-login:disabled, .task-add button:disabled, .inbox-add button:disabled, .soul-editor-form button:disabled { box-shadow: none; }
/* Epic 0025: Add, Drop note and Propose edit lead with a decorative icon. */
.task-add button > .icon, .inbox-add button > .icon, .soul-editor-form button > .icon { margin-inline-end: 0.35em; }

.totals {
  display: flex; flex-wrap: wrap; gap: var(--space-4) var(--space-5);
  padding: var(--space-3) var(--page-inline); border-bottom: 1px solid var(--color-border);
}
.total { display: flex; flex-direction: column; gap: 2px; border-radius: var(--radius-sm); }
/* HIERARCHY.md §3/§6 (epic 0030 slice 3): the totals bar collapses to two
   numbers on a phone (flying, need you); the rest return at 48rem — see the
   min-width block below and TOTALS_PHONE_KEEP in shell.ts. */
.total-collapse { display: none; }
/* Hero number (COCKPIT 3/6): the fleet home's first, most-glanced-at
   figures get real scale-contrast against their quiet labels below — the
   M3 headline role, not the ad hoc --text-xl scale.ts step, is the first
   consumer of the type-scale tokens m3Vars() has emitted since COCKPIT 1/6. */
.total-n { font-size: var(--type-headline-medium-size); line-height: var(--type-headline-medium-line-height); font-weight: 700; font-variant-numeric: tabular-nums; }
.total-l { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }

/* Fleet-wide "who's flying now" rollup (backlog web-mssn106m-bqvxi8) — a
   thin chip strip between the raw-count totals and the derived-rate stat
   tiles, hidden outright when nothing is flying (see renderLiveWorkers). */
.live-workers {
  display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap;
  padding: var(--space-2) var(--page-inline); border-bottom: 1px solid var(--color-border);
}
.live-workers-label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }

/* M3 elevated stat cards (bento grid) for the fleet's performance metrics —
   distinct from the plain .total count row above: these are derived rates,
   not raw counts, and read better as their own visual tier. */
.stat-tiles {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2); padding: var(--space-3) var(--page-inline);
  border-bottom: 1px solid var(--color-border);
}
.stat-tile {
  display: flex; flex-direction: column; gap: 2px;
  background: var(--color-surface-raised); border-radius: var(--shape-medium);
  padding: var(--space-4); box-shadow: var(--elevation-level-1);
  transition: box-shadow var(--duration-short4) var(--easing-standard);
}
.stat-tile:hover, .stat-tile:focus-visible { box-shadow: var(--elevation-level-2); }
.stat-tile-n { font-size: var(--text-2xl); font-weight: 700; font-variant-numeric: tabular-nums; }
.stat-tile-l { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }

.flightbar { padding: var(--space-3) var(--page-inline); border-bottom: 1px solid var(--color-border); background: var(--color-surface-raised); }
.fly-form { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
.fly-form label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.fly-form input { font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
/* HIERARCHY.md §3/§6 (epic 0030 slice 3, second phone variant): the Fly bar
   is one line on a phone — folder chip + Fire — with the rest of the fields
   (browse, mode, firings/total, budget, lanes, Lucky) behind an
   show-or-hide settings panel (.fly-options below) rather than wrapping onto
   several rows. The folder label goes visually-hidden below 48rem so the
   input + Fire fit one row; its accessible name survives via the label
   element itself (clipped, not display:none), same technique as
   .visually-hidden. #fly-options's own "order" pushes it after every
   default-order-0 sibling (folder, Fire/Pause/Stop, status, hint, fit,
   progress) so those stay adjacent; at 48rem+ (see the min-width block
   below) display:contents unwraps it back into the plain flex row §4
   specifies (folder, browse, mode, firings, $/firing, lanes, Lucky, Fire),
   so desktop's already-captured README frames stay accurate. */
.fly-folder-label { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
/* A small basis, not the path's own width: with flex-wrap on, a long folder
   name would otherwise push Lucky, Fire and the gear onto their own line. */
#fly-folder { flex: 1 1 8rem; min-width: 0; min-block-size: 2.25rem; font-family: var(--font-mono); }
/* The settings panel is a plain container toggled by the hidden attribute,
   at every width — NOT a <details>. A closed <details> keeps hiding its
   content even under display:contents, so the desktop unwrap silently swallowed
   browse, the budget mode, firings, $/firing, lanes and Lucky (operator,
   2026-09-14: "why did the lucky button disappear?"). Lucky and Fire now sit
   in the row itself and never collapse. */
.fly-options { order: 3; flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); padding-block-start: var(--space-2); }
.fly-options[hidden] { display: none; }
/* No order override: the gear keeps its DOM place right after Fire, so it
   rides the first row instead of dropping below the hint (order 2 put it
   after every default-order sibling, the status and hint included). */
.fly-options-toggle { display: inline-flex; align-items: center; justify-content: center; min-inline-size: 2.25rem; min-block-size: 2.25rem; padding: var(--space-1); font: inherit; cursor: pointer; color: var(--color-text-muted); background: transparent; border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); transition: box-shadow var(--duration-short2) var(--easing-standard); }
.fly-options-toggle:hover, .fly-options-toggle:focus-visible { color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.fly-options-toggle:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.fly-options-toggle[aria-expanded='true'] { color: var(--color-accent); border-color: var(--color-accent); }
#fly-firings { width: 68px; }
#fly-budget { width: 76px; }
#fly-total { width: 76px; }
#fly-mode { font: inherit; font-size: var(--text-sm); background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); padding: 2px var(--space-1); }
/* Engine per lane (epic 0036): its own full-width row under the launch
   settings, one label + select (+ model field) per lane, so a fleet's lanes
   read as a list instead of crowding the settings row. */
.fly-lane-engines { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); margin: 0; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); }
.fly-lane-engines[hidden], .fly-lane-engine [hidden] { display: none; }
.fly-lane-engines legend { padding-inline: var(--space-1); font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.fly-lane-engine { display: inline-flex; align-items: center; gap: var(--space-2); }
.visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
/* 🍀 I'm-feeling-lucky: a square icon sibling in #fly-go's MX shape-morph
   family, voiced in --color-success (the clover's own semantic green — ≥4.5:1
   on every theme's surfaces per the contrast matrix) instead of the CTA
   accent, so it reads "advisory roll" next to the "spend" button. The
   vendored clover strokes in currentColor, so both themes (and terminal)
   restyle it for free; hover/focus fill with success + accent-text (≥4.5:1
   on the success fill in all three themes) and spin the clover a quarter
   turn — its four leaves land on themselves, luck spun. The global
   reduced-motion block collapses the spin to static. */
#fly-lucky { display: inline-flex; align-items: center; justify-content: center; font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-success); background: transparent; color: var(--color-success); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard), background var(--duration-short2) var(--easing-standard), color var(--duration-short2) var(--easing-standard); }
#fly-lucky svg { inline-size: 1.35em; block-size: 1.35em; transition: transform var(--duration-short2) var(--easing-standard); }
#fly-lucky:disabled { cursor: default; opacity: 0.6; }
#fly-lucky:not(:disabled):hover, #fly-lucky:not(:disabled):focus-visible { background: var(--color-success); color: var(--color-accent-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
#fly-lucky:not(:disabled):hover svg, #fly-lucky:not(:disabled):focus-visible svg { transform: rotate(90deg); }
#fly-lucky:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
#fly-go { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-4); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
#fly-go:disabled { cursor: default; opacity: 0.6; }
#fly-go:not(:disabled):hover, #fly-go:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
#fly-go:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
#fly-stop { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-4); border-radius: var(--shape-extra-small); border: 1px solid var(--color-sev-high); background: transparent; color: var(--color-sev-high); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
#fly-stop:disabled { cursor: default; opacity: 0.6; }
#fly-stop:not(:disabled):hover, #fly-stop:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
#fly-stop:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
#fly-pause { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-4); border-radius: var(--shape-extra-small); border: 1px solid var(--color-sev-medium); background: transparent; color: var(--color-sev-medium); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
#fly-pause:disabled { cursor: default; opacity: 0.6; }
#fly-pause:not(:disabled):hover, #fly-pause:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
#fly-pause:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
/* Browse… outline chip (COCKPIT 6/6): the same MX shape-morph + elevation
   hover/active pair its fly-bar siblings #fly-go/#fly-stop/#fly-pause carry.
   Never disabled, so no :not(:disabled) guard — the pairing pin tracks the
   bare selector. Rest gains only the transition — rest-state pixels do not move. */
#fly-browse-btn { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
#fly-browse-btn:hover, #fly-browse-btn:focus-visible { color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
#fly-browse-btn:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
#fly-browse-btn > .icon { margin-inline-end: 0.35em; }
.pill-paused { color: var(--color-sev-medium); border-color: var(--color-sev-medium); }
.fly-status { order: 6; flex-basis: 100%; font-size: var(--text-sm); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.fly-status:empty { display: none; }
/* One cluster, one height. Without this the clover, Fire and the gear each
   sized themselves from their own padding and sat at three different
   heights beside a full-height input — the "weird" the operator saw. */
#fly-lucky, #fly-go, .fly-options-toggle, #fly-pause, #fly-stop { min-block-size: 2.25rem; }
#fly-lucky, #fly-go { display: inline-flex; align-items: center; justify-content: center; }
#fly-go > .icon, #fly-pause > .icon, #fly-stop > .icon { margin-inline-end: 0.35em; }
.fly-status.fly-ok { color: var(--color-success); font-weight: 600; }
.fly-status.fly-err { color: var(--color-sev-high); font-weight: 600; }
.fly-hint { flex-basis: 100%; margin: 0; font-size: var(--text-xs); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.fly-usage { flex-basis: 100%; margin: 0; font-size: var(--text-sm); color: var(--color-text-muted); overflow-wrap: anywhere; }
.fly-result { flex-basis: 100%; margin: 0; font-size: var(--text-sm); color: var(--color-text); overflow-wrap: anywhere; }
/* 🍀 WHAT to fly (issue #44): the fit shortlist under the bar — one issue per
   line with its score and the why; the attention toggle re-rolls. Titles and
   reasons are user/server text: plaintext bidi, never forced either way. */
.fly-fit { order: 5; flex-basis: 100%; margin: var(--space-2) 0 0; padding-block-start: var(--space-2); border-top: 1px solid var(--color-border); }
.fly-fit-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); font-size: var(--text-xs); color: var(--color-text-muted); }
.fly-fit-head-title { display: inline-flex; align-items: center; gap: var(--space-1); }
.fly-fit-attention { display: inline-flex; flex-wrap: wrap; gap: var(--space-1); }
.fly-fit-attention button { font: inherit; font-size: var(--text-xs); min-block-size: 1.75rem; padding: 0 var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); cursor: pointer; }
.fly-fit-attention button[aria-pressed="true"] { border-color: var(--color-success); color: var(--color-success); font-weight: 600; }
.fly-fit-attention button:hover, .fly-fit-attention button:focus-visible { border-color: var(--color-success); color: inherit; }
.fly-fit-list { margin: var(--space-2) 0 0; padding-inline-start: 1.25rem; font-size: var(--text-sm); }
.fly-fit-list li { margin-block: var(--space-3); }
/* A shortlist row is a title line, a meta line and one reason — never one
   run-on sentence (operator, 2026-09-14). */
.fly-fit-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2) var(--space-3); }
.fly-fit-row .fly-fit-title { flex: 1 1 16rem; min-inline-size: 0; }
.fly-fit-hand { flex: 0 0 auto; font: inherit; font-size: var(--text-xs); cursor: pointer; min-block-size: 1.75rem; padding: 0 var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text); }
.fly-fit-hand:not(:disabled):hover, .fly-fit-hand:not(:disabled):focus-visible { border-color: var(--color-accent); color: var(--color-accent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.fly-fit-hand:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.fly-fit-hand:disabled { opacity: 0.6; cursor: default; }
.fly-fit-meta { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); font-size: var(--text-xs); color: var(--color-text-muted); }
.fly-fit-why { margin: var(--space-1) 0 0; font-size: var(--text-xs); color: var(--color-text-muted); }
/* The roll's arithmetic: one row per reason, under the bar. */
.fly-why { order: 4; flex-basis: 100%; margin-block-start: var(--space-2); padding-block-start: var(--space-2); border-block-start: 1px solid var(--color-border); }
.fly-why[hidden] { display: none; }
.fly-why-title { margin: 0; font-size: var(--text-xs); text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-text-muted); }
.fly-why-list { margin: var(--space-1) 0 0; padding-inline-start: 1.25rem; font-size: var(--text-xs); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.fly-why-list li { margin-block: 2px; }
.fly-fit-title { unicode-bidi: plaintext; }
.fly-fit-score { margin-inline-start: var(--space-2); color: var(--color-success); font-weight: 600; font-variant-numeric: tabular-nums; }
.fly-fit-source { margin-inline-start: var(--space-2); font-size: var(--text-xs); color: var(--color-text-muted); }
.fly-fit-why { display: block; font-size: var(--text-xs); color: var(--color-text-muted); unicode-bidi: plaintext; text-align: start; }
.fly-progress-label { flex-basis: 100%; margin: 0; font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
#fly-progress-bar { flex-basis: 100%; }
.fly-flights { display: flex; flex-direction: column; gap: var(--space-2); }
.fly-flights:not(:empty) { margin: var(--space-2) var(--space-5) 0; }
/* Flight cards (COCKPIT 3/6): same elevation-on-hover/focus-within language
   as .card (fleet home's project cards) and the same MX shape-morph
   hover/active language the fly-bar CTAs (#fly-go/-stop/-pause) already
   carry — a live flight row was the one interactive surface left with no
   designed states at all. */
.fly-flight { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); background: var(--color-surface); font-size: var(--text-sm); font-variant-numeric: tabular-nums; box-shadow: var(--elevation-level-0); transition: box-shadow var(--duration-short4) var(--easing-standard); }
.fly-flight:hover, .fly-flight:focus-within { box-shadow: var(--elevation-level-1); }
.fly-flight-actions { display: flex; gap: var(--space-2); }
.fly-flight-actions button { font: inherit; font-size: var(--text-xs); font-weight: 600; cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.fly-flight-actions button:disabled { cursor: default; opacity: 0.6; }
.fly-flight-actions button:not(:disabled):hover, .fly-flight-actions button:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.fly-flight-actions button:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.fly-flight-actions .fly-flight-stop { border-color: var(--color-sev-high); color: var(--color-sev-high); }
.fly-flight-actions .fly-flight-pause { border-color: var(--color-sev-medium); color: var(--color-sev-medium); }
.fly-flight-actions button > .icon { margin-inline-end: 0.35em; }

.searchbar { padding: var(--space-3) var(--page-inline); border-bottom: 1px solid var(--color-border); }
.search-form { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
.search-form label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.search-form select, .search-form input { font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
#search-q { flex: 1 1 100%; min-width: 0; }
/* search/ask CTA designed states (COCKPIT 6/6): the pair joins the MX
   shape-morph treatment their structural twin #fly-go already carries —
   rest radius swaps --radius-sm for --shape-extra-small (both 4px) so the
   state tokens pair with their own rest value. */
#search-go { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-4); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
#search-go:not(:disabled):hover, #search-go:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
#search-go:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
#ask-go { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-4); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: transparent; color: var(--color-accent); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
#ask-go:not(:disabled):hover, #ask-go:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
#ask-go:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
#ask-go:disabled { cursor: default; opacity: 0.6; }
#search-go > .icon, #ask-go > .icon { margin-inline-end: 0.35em; }
.ask-answer:empty { display: none; }
.ask-answer { margin-top: var(--space-3); padding: var(--space-3) var(--space-4); border: 1px solid var(--color-accent); border-radius: var(--radius-sm); background: var(--color-surface-raised); font-size: var(--text-sm); word-break: break-word; }
.ask-answer > :first-child { margin-top: 0; }
.ask-answer p { margin: var(--space-2) 0; white-space: pre-wrap; }
.ask-answer h1, .ask-answer h2, .ask-answer h3, .ask-answer h4, .ask-answer h5, .ask-answer h6 { margin: var(--space-3) 0 var(--space-1); font-size: var(--text-sm); font-weight: 700; }
.ask-answer ul, .ask-answer ol { margin: var(--space-2) 0; padding-inline-start: var(--space-5); }
.ask-answer li { margin: 2px 0; }
.ask-answer pre { margin: var(--space-2) 0; padding: var(--space-2) var(--space-3); overflow-x: auto; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-sm); }
.ask-answer code { font-family: var(--font-mono); font-size: var(--text-xs); }
.ask-answer pre code { white-space: pre; }
.ask-answer table { margin: var(--space-2) 0; border-collapse: collapse; }
.ask-answer th, .ask-answer td { border: 1px solid var(--color-border); padding: 2px var(--space-2); text-align: start; font-size: var(--text-xs); }
/* A cell that holds a long path used to hold its min-content width and squeeze every
   other column to one character ("li ne", "8 8" — seen in the Ask sheet, 2026-09-13).
   Cells break anywhere, so a numeric column keeps its natural width; the table itself
   never exceeds its container. */
.ask-answer table { max-inline-size: 100%; }
.ask-answer th, .ask-answer td { overflow-wrap: anywhere; min-inline-size: 3ch; }
.ask-meta { margin: var(--space-2) 0 0; font-size: var(--text-xs); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.ask-sources { display: block; margin-top: var(--space-2); font-family: var(--font-mono); font-size: var(--text-xs); color: var(--color-text-muted); }
.ask-offer:empty { display: none; }
.ask-offer { margin-top: var(--space-2); }
.ask-offer-btn { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: transparent; color: var(--color-accent); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.ask-offer-btn:hover, .ask-offer-btn:focus-visible { background: color-mix(in srgb, var(--color-accent) 15%, transparent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.ask-offer-btn:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.search-results:empty { display: none; }
.search-results { margin-top: var(--space-3); }
.search-empty { margin: 0; font-size: var(--text-sm); color: var(--color-text-muted); }
.search-hits { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.search-hit { display: flex; flex-direction: column; gap: 2px; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: var(--color-surface-raised); }
.search-path { font-family: var(--font-mono); font-size: var(--text-sm); color: var(--color-accent); }
.search-snippet { font-family: var(--font-mono); font-size: var(--text-xs); color: var(--color-text-muted); white-space: pre-wrap; word-break: break-word; }

main { padding: var(--space-3) var(--page-inline) var(--space-5); display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); }
/* THE grid-blowout guard (operator: page breaks above 80% zoom): grid/flex
   children default to min-width:auto, so one wide row inside a card forces its
   whole column past the viewport. min-width:0 lets every card shrink; inner
   text already ellipsizes/wraps. */
main > * { min-width: 0; }
.card {
  background: var(--color-surface-raised); border: 1px solid var(--color-border);
  border-radius: var(--shape-medium); padding: var(--space-4);
  display: flex; flex-direction: column; gap: var(--space-3);
  box-shadow: var(--elevation-level-1);
  transition: box-shadow var(--duration-short4) var(--easing-standard);
}
.card:hover, .card:focus-within { box-shadow: var(--elevation-level-2); }
.card-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-2); }
.card-title { margin: 0; font-size: var(--text-lg); }
.pill { font-size: var(--text-xs); padding: 2px var(--space-2); border-radius: var(--radius-full); border: 1px solid var(--color-border); color: var(--color-text-muted); white-space: nowrap; }
.pill-flying { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }
.pill-needs_you { color: var(--color-needs-you); border-color: var(--color-needs-you); }
.card-meta, .card-stats { display: flex; flex-wrap: wrap; gap: var(--space-2); }
/* THE ICON SYSTEM (epic 0025 slice 1): one stroke family sized by the type
   scale, currentColor everywhere — the three themes need no per-icon work. */
.icon { display: inline-block; inline-size: 1em; block-size: 1em; vertical-align: -0.125em; flex: none; }
.chip > .icon, .pill > .icon { margin-inline-end: 0.35em; }
.task-move > .icon, .task-focus-btn > .icon, .task-delete-btn > .icon, .task-unpin-btn > .icon { inline-size: 1.1em; block-size: 1.1em; vertical-align: middle; }
.task-drag-handle > .icon { vertical-align: middle; }
/* The decision buttons pair their icon with a word (approve/done take check,
   reject takes x): text-sized, not the icon-only 1.1em the reject button's
   .task-delete-btn class would otherwise give it. */
.task-done-btn > .icon, .task-reject-btn > .icon { inline-size: 1em; block-size: 1em; vertical-align: -0.125em; margin-inline-end: 0.35em; }
.chip { font-size: var(--text-xs); color: var(--color-text-muted); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); padding: 2px var(--space-2); text-decoration: none; display: inline-block; }
.chip-proposed { color: var(--color-needs-you); border-color: var(--color-needs-you); }
.chip-anomaly { color: var(--color-needs-you); border-color: var(--color-needs-you); }
/* THE CHIP POPOVER (operator, 2026-09-18): an anomaly chip is the summary of
   a <details>; its body floats under the chip with what it means, why it
   fired and what to do. Above the card it sits in, below every masthead
   popover (z 30 < .connect-body's). */
.chip-pop { display: inline-block; position: relative; }
.chip-pop > summary { list-style: none; cursor: pointer; }
.chip-pop > summary::-webkit-details-marker { display: none; }
.chip-pop > summary:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.chip-pop[open] > summary { background: var(--color-surface-sunken); }
.chip-pop-body { position: absolute; inset-block-start: calc(100% + 4px); inset-inline-start: 0; z-index: 30; min-inline-size: 18rem; max-inline-size: min(26rem, 80vw); padding: var(--space-3); background: var(--color-surface-raised); color: var(--color-text); border: 1px solid var(--color-border); border-radius: var(--shape-small); box-shadow: var(--elevation-level-2); font-size: var(--text-sm); line-height: 1.5; text-align: start; white-space: normal; }
.chip-pop-what { margin: 0 0 var(--space-2); font-weight: 600; }
.chip-pop-evidence { margin: 0 0 var(--space-2); color: var(--color-text-muted); }
.chip-pop-action { margin: 0; }
.chip-pop-more { display: inline-block; min-block-size: 1.5rem; margin-block-start: var(--space-2); font-weight: 600; }
.chip-pop-k { font-weight: 600; }
.chip-runaway { color: var(--color-needs-you); border-color: var(--color-needs-you); }
.chip-inbox { color: var(--color-accent); border-color: var(--color-accent); }
.chip-backlog { color: var(--color-needs-you); border-color: var(--color-needs-you); }
.soul-review-btn { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-needs-you); background: transparent; color: var(--color-needs-you); white-space: nowrap; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.soul-review-btn:not(:disabled):hover, .soul-review-btn:not(:disabled):focus-visible { background: color-mix(in srgb, var(--color-needs-you) 15%, transparent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.soul-review-btn:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.soul-review-btn:disabled { opacity: 0.6; cursor: default; }
.card-head-badges { display: flex; align-items: baseline; gap: var(--space-2); flex-wrap: wrap; }
.card-stats { gap: var(--space-4); }
.stat { display: flex; flex-direction: column; }
.stat-n { font-weight: 600; font-variant-numeric: tabular-nums; }
.stat-l { font-size: var(--text-xs); color: var(--color-text-muted); }
.gauge-label { display: flex; justify-content: space-between; font-size: var(--text-xs); margin-bottom: 4px; font-variant-numeric: tabular-nums; }
.gauge { display: flex; gap: 3px; height: 8px; }
.gauge .seg { border-radius: var(--radius-sm); min-width: 3px; }
.seg-critical { background: var(--color-sev-critical); }
.seg-high { background: var(--color-sev-high); }
.seg-medium { background: var(--color-sev-medium); }
.seg-low { background: var(--color-sev-low); }
.seg-clear { background: var(--color-border); }
.hotfiles { margin: 0; padding-inline-start: var(--space-4); font-size: var(--text-xs); color: var(--color-text-muted); }
.muted { color: var(--color-text-muted); }
.card-link { color: inherit; text-decoration: none; }
/* Link pairing (COCKPIT 6/6): the firing-236 audit's last hover-only
   stragglers — a keyboard operator tabbing to these links gets the same
   accent/underline feedback a mouse operator gets, layered on the global
   :focus-visible ring. */
.card-link:hover, .card-link:focus-visible { color: var(--color-accent); text-decoration: underline; }
.back { grid-column: 1 / -1; margin: 0; font-size: var(--text-sm); }
.back a { color: var(--color-accent); text-decoration: none; }
.back a:hover, .back a:focus-visible { text-decoration: underline; }
/* The inside page is ONE full-width column — boards need room, not card cells. */
main.project-mode { grid-template-columns: 1fr; }
/* DESKTOP OVERVIEW (operator, 2026-09-12: "on desktop we have more width"):
   from lg a project page's Overview reads as two columns — the project card
   on the inline-start side, the operational stack (recently shipped, landing,
   console, this round, next release, start over, sync, contribute) on the
   inline-end side, each column in DOM order. Overview only ("fleet" is its
   subject id on a project page): Board, Keeper, Plan, Docs and Data keep the
   single column their panels were built for. The card spans a generous row
   range so the stack never spills under it; empty spanned rows cost nothing. */
@media (min-width: 64rem) {
  body[data-subject="fleet"] main.project-mode { grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); align-items: start; }
  body[data-subject="fleet"] main.project-mode > * { grid-column: 2; }
  body[data-subject="fleet"] main.project-mode > .back { grid-column: 1 / -1; grid-row: 1; }
  body[data-subject="fleet"] main.project-mode > .card { grid-column: 1; grid-row: 2 / span 40; }
}
.act-label { margin: 0 0 var(--space-1); font-size: var(--text-xs); text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-text-muted); }
.act-label-live { color: var(--color-accent); }
.act-label > .icon { margin-inline-end: 0.35em; }
.docs-panel { border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.docs-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.dora-panel { border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); overflow: hidden; }
.dora-title { margin: 0; padding: var(--space-3) var(--space-4) 0; font-size: var(--text-base); }
.dora-panel .stat-tiles { border-bottom: none; }
.gate-parallel-panel { border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); overflow: hidden; }
.gate-parallel-title { margin: 0; padding: var(--space-3) var(--space-4) 0; font-size: var(--text-base); }
.gate-parallel-panel .stat-tiles { border-bottom: none; }
/* HEALTH (board ap-mui2h3rw-0): the Data tab's anomaly list — each entry
   marked by the needs-you rule down its inline-start edge, the evidence in
   muted text under what it means, the proposed fix last. */
.health-panel { border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); padding: 0 var(--space-4) var(--space-3); }
.health-title { margin: 0; padding: var(--space-3) 0 var(--space-2); font-size: var(--text-base); }
.health-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); }
.health-item { border-inline-start: 3px solid var(--color-needs-you); padding-inline-start: var(--space-3); }
.health-item-title { margin: 0 0 var(--space-1); font-size: var(--text-sm); color: var(--color-needs-you); }
.health-item-title > .icon { margin-inline-end: 0.35em; }
.health-what, .health-evidence, .health-fix, .health-clear { margin: 0 0 var(--space-1); font-size: var(--text-sm); }
.health-evidence { color: var(--color-text-muted); overflow-wrap: anywhere; }
.health-k { font-weight: 600; }
.evolution-panel { border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); overflow: hidden; }
.evolution-title { margin: 0; padding: var(--space-3) var(--space-4) 0; font-size: var(--text-base); }
.evolution-panel .stat-tiles { border-bottom: none; }
/* The docs panel reads as a reader, not a form (operator-reported 2026-09-17:
   the documents view looks strange). It was a wrapping wall of bordered chips,
   each carrying a full repo-relative path at the smallest type size, stacked
   ABOVE the document — so the index dominated the thing being read, and twenty
   near-identical docs/… prefixes dominated the index. Now it is a file rail:
   one row per document, the directory muted and clipped first, the basename
   kept. From md it sits BESIDE the document instead of on top of it. */
.docs-list { list-style: none; margin: 0 0 var(--space-3); padding: 0; display: flex; flex-direction: column; gap: 1px; max-block-size: 18rem; overflow: auto; overscroll-behavior: contain; }
/* Docs-file chips (COCKPIT 6/6): the same MX shape-morph + elevation
   hover/active pair .task-delete-btn / .replay-nav-btn carry. Rest radius
   swaps --radius-sm for --shape-extra-small (both 4px) so the state tokens
   pair with their own rest value — rest-state pixels do not move. The .on
   rule stays AFTER the hover pair so the open doc keeps its accent through
   hover/press. */
.docs-file { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: none; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.docs-file:hover, .docs-file:focus-visible { border-color: var(--color-accent); color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.docs-file:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.docs-file.on { border-color: var(--color-accent); color: var(--color-accent); }
/* Row shape: full width, one line, the directory spent on the ellipsis before
   the basename — the same two-span idiom .pipeline-item uses, so a path reads
   the same way everywhere in the cockpit. */
.docs-file { display: flex; align-items: baseline; inline-size: 100%; min-width: 0; text-align: start; border-color: transparent; }
.docs-file-dir, .docs-file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.docs-file-dir { flex: 0 999 auto; color: var(--color-text-muted); }
.docs-file-name { flex: 0 1 auto; color: var(--color-text); }
.docs-file.on .docs-file-name, .docs-file.on .docs-file-dir { color: var(--color-accent); }
/* The pinned explainer earns a standing marker instead of the emoji it used
   to carry (epic 0025: emoji reads cheap). */
.docs-file-pinned { border-inline-start: 2px solid var(--color-accent); }
/* Superseded records (epic 0023 slice 5 "hygiene") read as kept-for-citations,
   not current doctrine: a dashed edge and a quiet badge instead of the pin's
   solid accent, echoing .ob-badge's unearned dashed state. */
.docs-file-archived { opacity: 0.72; border-inline-start: 2px dashed var(--color-border); }
.docs-file-archived-badge { flex: 0 0 auto; margin-inline-start: var(--space-2); padding: 0 var(--space-1); border: 1px dashed var(--color-border); border-radius: var(--radius-full); font-size: 0.6875rem; color: var(--color-text-muted); }
.docs-viewer-headrow { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-3); }
.docs-viewer-path { margin: 0 0 var(--space-2); font-size: var(--text-sm); color: var(--color-text-muted); font-family: var(--font-mono); }
.docs-viewer-freshness { margin: 0 0 var(--space-3); font-size: var(--text-xs); color: var(--color-text-muted); }
/* The split-preview editor's own toggle/actions (epic 0023 slice 3) reuse the
   SOUL ratify/dismiss shape-morph language (radius grows on hover, flattens
   on press) instead of a flat default button, per the design-quality law that
   every interactive control needs a designed hover/focus/active state. */
.docs-viewer-edit-btn { display: inline-flex; align-items: center; gap: var(--space-1); flex: 0 0 auto; font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.docs-viewer-edit-btn .icon { width: 0.875rem; height: 0.875rem; }
.docs-viewer-edit-btn:hover, .docs-viewer-edit-btn:focus-visible { color: var(--color-text); border-color: var(--color-text-muted); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.docs-viewer-edit-btn:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.docs-viewer-edit-btn[aria-pressed="true"] { color: var(--color-accent); border-color: var(--color-accent); }
.docs-editor-panes { display: flex; flex-direction: column; gap: var(--space-3); }
.docs-editor-textarea, .docs-editor-preview { min-height: 16rem; max-height: 32rem; }
.docs-editor-textarea { font-family: var(--font-mono); font-size: var(--text-xs); line-height: 1.6; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface-raised); color: inherit; }
.docs-editor-textarea:focus-visible { outline: 2px solid var(--color-accent); outline-offset: -1px; }
.docs-editor-preview { overflow-y: auto; border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: var(--space-2) var(--space-3); }
.docs-editor-actions { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-3); }
.docs-editor-save, .docs-editor-cancel { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); background: transparent; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.docs-editor-save { border: 1px solid var(--color-accent); color: var(--color-accent); }
.docs-editor-cancel { border: 1px solid var(--color-border); color: var(--color-text-muted); }
.docs-editor-save > .icon, .docs-editor-cancel > .icon { margin-inline-end: 0.35em; }
.docs-editor-save:not(:disabled):hover, .docs-editor-save:not(:disabled):focus-visible { background: color-mix(in srgb, var(--color-accent) 15%, transparent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.docs-editor-cancel:hover, .docs-editor-cancel:focus-visible { color: var(--color-text); border-color: var(--color-text-muted); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.docs-editor-save:active, .docs-editor-cancel:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.docs-editor-save:disabled { opacity: 0.6; cursor: default; }
.docs-editor-result { margin: 0; font-size: var(--text-xs); color: var(--color-warning); }
.docs-editor-result:empty { display: none; }
/* Split pane from lg up (the epic's own "a split pane at lg"); a single
   scrollable column below it — both the source and the preview stay fully
   usable stacked, just not side by side. */
@media (min-width: 64rem) {
  .docs-editor-panes { flex-direction: row; }
  .docs-editor-textarea, .docs-editor-preview { flex: 1 1 50%; min-width: 0; }
}
/* Table of contents (epic 0023 slice 2) — a quiet reference block, not
   another wall of accent color; indentation alone carries the hierarchy. */
.docs-toc { margin: 0 0 var(--space-3); padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); background: var(--color-surface-raised); }
.docs-toc-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; font-size: var(--text-xs); }
.docs-toc-link { display: block; padding: 1px 0; color: var(--color-text-muted); text-decoration: none; cursor: pointer; }
.docs-toc-link:hover, .docs-toc-link:focus-visible { color: var(--color-accent); text-decoration: underline; }
.docs-toc-h2 .docs-toc-link { padding-inline-start: var(--space-3); }
.docs-toc-h3 .docs-toc-link { padding-inline-start: var(--space-4); }
.docs-toc-h4 .docs-toc-link, .docs-toc-h5 .docs-toc-link, .docs-toc-h6 .docs-toc-link { padding-inline-start: var(--space-5); }
/* "What links here" backlinks (epic 0023 slice 2) — a footer, not a header:
   it sits below the rendered body, the same quiet reference treatment as the
   ToC above it. */
.docs-linkshere { margin: var(--space-3) 0 0; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); background: var(--color-surface-raised); }
.docs-linkshere-heading { margin: 0 0 var(--space-1); font-size: var(--text-xs); font-weight: 600; color: var(--color-text-muted); }
.docs-linkshere-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; font-size: var(--text-xs); font-family: var(--font-mono); }
.docs-linkshere-link { display: block; padding: 1px 0; color: var(--color-text-muted); text-decoration: none; cursor: pointer; }
.docs-linkshere-link:hover, .docs-linkshere-link:focus-visible { color: var(--color-accent); text-decoration: underline; }
/* Reading typography. The body used to inherit --text-sm with no measure, no
   heading scale and no rhythm, so a rendered document came out as flat grey
   mass. A measure cap is the single highest-value line here: unbounded line
   length is what made long docs unreadable in a wide panel. */
.docs-viewer-body { position: relative; max-height: 32rem; overflow-y: auto; font-size: var(--text-sm); line-height: 1.65; }
/* The live-refresh diff highlight (epic 0023 slice 4): an overlay, not a
   background-color transition, so the only animated property is opacity
   (compositor-friendly) — this file's global prefers-reduced-motion block
   strips this like every other animation, and docs-viewer.ts's
   flashDocChanged() carries its own timer fallback for that case. */
.docs-viewer-diff-flash { position: absolute; inset: 0; background: var(--color-accent); pointer-events: none; animation: docs-diff-flash 2s ease-out forwards; }
@keyframes docs-diff-flash { from { opacity: 0.16; } to { opacity: 0; } }
.docs-viewer-body > * { max-inline-size: 72ch; }
.docs-viewer-body > :first-child { margin-top: 0; }
.docs-viewer-body h1, .docs-viewer-body h2, .docs-viewer-body h3,
.docs-viewer-body h4, .docs-viewer-body h5, .docs-viewer-body h6 { margin: var(--space-4) 0 var(--space-2); line-height: 1.25; font-weight: 700; }
.docs-viewer-body h1 { font-size: var(--text-lg); }
.docs-viewer-body h2 { font-size: var(--text-base); }
.docs-viewer-body h3, .docs-viewer-body h4, .docs-viewer-body h5, .docs-viewer-body h6 { font-size: var(--text-sm); color: var(--color-text-muted); }
.docs-viewer-body p { margin: var(--space-3) 0; }
.docs-viewer-body ul, .docs-viewer-body ol { margin: var(--space-3) 0; padding-inline-start: var(--space-5); }
.docs-viewer-body li { margin: var(--space-1) 0; }
.docs-viewer-body code { font-family: var(--font-mono); font-size: var(--text-xs); }
.docs-viewer-body table { margin: var(--space-3) 0; border-collapse: collapse; max-inline-size: 100%; }
.docs-viewer-body th, .docs-viewer-body td { border: 1px solid var(--color-border); padding: 2px var(--space-2); text-align: start; font-size: var(--text-xs); }
.docs-viewer-body pre { background: var(--color-surface-raised); padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); overflow-x: auto; }
.docs-viewer-body svg { max-width: 100%; height: auto; display: block; margin: var(--space-2) 0; }
.docs-viewer-body svg [data-tip] { cursor: default; }
/* THE PARITY SLICE (operator, 2026-09-18: "like MDVIEWER — tables, charts,
   diagrams, styling, checkboxes"): quotes, rules, task lists, nested lists,
   strikethrough, a language label on every fence, diagram source blocks,
   and the two link kinds the reader resolves itself. */
.docs-viewer-body blockquote { margin: var(--space-3) 0; padding: var(--space-1) var(--space-3); border-inline-start: 3px solid var(--color-border-strong, var(--color-border)); color: var(--color-text-muted); }
.docs-viewer-body blockquote > :first-child { margin-top: 0; }
.docs-viewer-body blockquote > :last-child { margin-bottom: 0; }
/* GitHub-style alert callouts ([!NOTE] etc., epic 0023 "the docs reader"):
   same block shape as a blockquote, colored per kind via the theme's own
   semantic tokens — never a hardcoded hex, so every theme (dark/light/
   terminal) stays in gamut. */
.docs-callout { margin: var(--space-3) 0; padding: var(--space-2) var(--space-3); border-inline-start: 3px solid var(--callout-color); border-radius: var(--shape-extra-small); background: color-mix(in oklab, var(--callout-color) 10%, var(--color-surface-raised)); }
.docs-callout > :first-child { margin-top: 0; }
.docs-callout > :last-child { margin-bottom: 0; }
.docs-callout-label { margin: 0 0 var(--space-1); font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--callout-color); }
.docs-callout-note { --callout-color: var(--color-info); }
.docs-callout-tip { --callout-color: var(--color-success); }
.docs-callout-important { --callout-color: var(--color-accent); }
.docs-callout-warning { --callout-color: var(--color-warning); }
.docs-callout-caution { --callout-color: var(--color-danger); }
.docs-viewer-body hr { border: 0; border-top: 1px solid var(--color-border); margin: var(--space-4) 0; }
.docs-viewer-body li.task { list-style: none; margin-inline-start: calc(var(--space-4) * -1); }
.docs-viewer-body li.task > input { margin: 0 var(--space-1) 0 0; vertical-align: -2px; accent-color: var(--color-accent); }
.docs-viewer-body ul ul, .docs-viewer-body ul ol, .docs-viewer-body ol ul, .docs-viewer-body ol ol { margin: var(--space-1) 0; }
.docs-viewer-body s { color: var(--color-text-muted); }
.docs-viewer-body pre { position: relative; }
.docs-viewer-body pre[data-lang]::before { content: attr(data-lang); position: absolute; inset-block-start: 4px; inset-inline-end: var(--space-2); font-family: var(--font-mono); font-size: 0.6875rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted); }
.docs-viewer-body pre.docs-diagram { border-inline-start: 3px solid var(--color-accent); }
.docs-viewer-body a.docs-link, .docs-viewer-body a.docs-anchor { color: var(--color-accent); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.docs-viewer-body a.docs-link-dead { color: var(--color-warning); text-decoration-style: wavy; }
.docs-viewer-body h1[id], .docs-viewer-body h2[id], .docs-viewer-body h3[id], .docs-viewer-body h4[id], .docs-viewer-body h5[id], .docs-viewer-body h6[id] { scroll-margin-top: var(--space-3); }
.console-panel { border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); }
.console-details { padding: var(--space-3) var(--space-4); }
.console-title { margin: 0; font-size: var(--text-base); cursor: pointer; border-radius: var(--shape-extra-small); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.console-title:hover, .console-title:focus-visible { background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.console-title:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.console-body { margin-top: var(--space-2); }
.console-lines { max-height: 24rem; overflow-y: auto; margin: 0; padding: var(--space-2) var(--space-3); background: var(--color-surface-raised); border-radius: var(--radius-md); font-size: var(--text-xs); white-space: pre-wrap; overflow-wrap: anywhere; }
.start-over { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); border: 1px dashed var(--color-border); border-radius: var(--radius-lg); }
/* Start-over + github-sync CTAs (COCKPIT 6/6): the MX shape-morph + elevation
   hover/active pair their sibling chips carry. Rest radius swaps --radius-md
   for --shape-small (both 8px — the .flight-head precedent) so the state
   tokens pair; the sync button is disabled mid-request, so states guard with
   :not(:disabled). */
.start-over button { background: none; border: 1px solid var(--color-border); border-radius: var(--shape-small); color: var(--color-text-muted); padding: var(--space-1) var(--space-3); cursor: pointer; font: inherit; font-size: var(--text-sm); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.start-over button:not(:disabled):hover, .start-over button:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-accent); border-radius: var(--shape-small-hover); box-shadow: var(--elevation-level-1); }
.start-over button:not(:disabled):active { border-radius: var(--shape-small-pressed); box-shadow: none; }
.start-over button > .icon { margin-inline-end: 0.35em; }
.start-over .muted { font-size: var(--text-sm); }
.github-sync { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); border: 1px dashed var(--color-border); border-radius: var(--radius-lg); }
.github-sync button { background: none; border: 1px solid var(--color-border); border-radius: var(--shape-small); color: var(--color-text-muted); padding: var(--space-1) var(--space-3); cursor: pointer; font: inherit; font-size: var(--text-sm); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.github-sync button:not(:disabled):hover, .github-sync button:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-accent); border-radius: var(--shape-small-hover); box-shadow: var(--elevation-level-1); }
.github-sync button:not(:disabled):active { border-radius: var(--shape-small-pressed); box-shadow: none; }
.github-sync button:disabled { opacity: 0.6; cursor: default; }
.github-sync button > .icon { margin-inline-end: 0.35em; }
.github-sync .muted { font-size: var(--text-sm); }
.github-sync-public { display: inline-flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); color: var(--color-text-muted); cursor: pointer; }
.github-sync-public input { accent-color: var(--color-accent); cursor: pointer; }
.github-sync-result { font-size: var(--text-sm); }
.github-sync-result:empty { display: none; }
.github-sync-result-ok { color: var(--color-success); }
.github-sync-result-fail { color: var(--color-sev-critical); }
.github-pr { padding: var(--space-3) var(--space-4); border: 1px dashed var(--color-border); border-radius: var(--radius-lg); }
.github-pr button > .icon { margin-inline-end: 0.35em; }
.github-pr-summary { font-size: var(--text-sm); font-weight: 600; cursor: pointer; border-radius: var(--shape-extra-small); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.github-pr-summary:hover, .github-pr-summary:focus-visible { color: var(--color-text); background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.github-pr-summary:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.github-pr-result { font-size: var(--text-sm); }
.github-pr-result:empty { display: none; }
.github-pr-result-ok { color: var(--color-success); }
.github-pr-result-fail { color: var(--color-sev-critical); }
.inbox-details { margin-top: var(--space-2); }
.inbox-summary { font-size: var(--text-sm); font-weight: 600; cursor: pointer; border-radius: var(--shape-extra-small); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.inbox-summary:hover, .inbox-summary:focus-visible { color: var(--color-text); background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.inbox-summary:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.flight-summary { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.flight-summary-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.flight-summary-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); font-size: var(--text-sm); }
.flight-summary-headline { flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; font-weight: 600; }
.flight-summary-cost { font-variant-numeric: tabular-nums; color: var(--color-text-muted); }
.flight-summary-task { font-size: var(--text-xs); padding: 0 var(--space-2); border-radius: var(--radius-full); color: var(--color-accent-text); background: var(--color-success); }
.flight-summary-ago { font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.landing-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.landing-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.landing-restarting > .icon, .landing-worktree-divergence > .icon, .landing-overlap > .icon { margin-inline-end: var(--space-2); }
.landing-branch { margin: 0 0 var(--space-2); font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
.landing-branch-name, .landing-base-name { font-weight: 600; }
.landing-branch-arrow { color: var(--color-text-muted); padding: 0 var(--space-1); }
/* Epic 0025: the branch line's merge arrow and the plan chain's step
   separators draw the vendored arrow-right, which the → glyph they replaced
   never did under dir=rtl: there the row runs right to left, so it mirrors
   like the back link to keep pointing at the base and the next step. */
[dir='rtl'] .landing-branch-arrow > .icon, [dir='rtl'] .plan-arrow > .icon { transform: scaleX(-1); }
.flight-debrief { margin: 0 0 var(--space-3); padding-bottom: var(--space-3); border-bottom: 1px solid var(--color-border); }
.flight-debrief-title { margin: 0 0 var(--space-2); font-size: var(--text-sm); }
.flight-debrief-chips { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: 0 0 var(--space-2); }
.flight-debrief-ship { color: var(--color-success); border-color: var(--color-success); }
.flight-debrief-death { color: var(--color-sev-critical); border-color: var(--color-sev-critical); }
.flight-debrief-best, .flight-debrief-worst { margin: 0 0 var(--space-1); font-size: var(--text-sm); }
.flight-debrief-best > .icon, .flight-debrief-worst > .icon { margin-inline-end: var(--space-2); }
.flight-debrief-label { font-weight: 600; }
.flight-debrief-notable { margin: var(--space-1) 0 0; font-size: var(--text-xs); }
.flight-debrief-social { margin: var(--space-1) 0 0; font-size: var(--text-sm); }
.flight-debrief-social > .icon { margin-inline-end: var(--space-2); }
.landing-overlaps { list-style: none; margin: 0 0 var(--space-3); padding: var(--space-2) var(--space-3); display: flex; flex-direction: column; gap: var(--space-1); border: 1px solid var(--color-sev-medium); border-radius: var(--shape-extra-small); background: color-mix(in srgb, var(--color-sev-medium) 12%, transparent); }
.landing-overlap { font-size: var(--text-sm); color: var(--color-sev-medium); }
.landing-worktree-divergence { margin: 0 0 var(--space-3); padding: var(--space-2) var(--space-3); font-size: var(--text-sm); color: var(--color-sev-high); border: 1px solid var(--color-sev-high); border-radius: var(--shape-extra-small); background: color-mix(in srgb, var(--color-sev-high) 12%, transparent); }
.landing-diffstat { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: 0 0 var(--space-3); }
.landing-ins { color: var(--color-success); border-color: var(--color-success); }
.landing-del { color: var(--color-sev-critical); border-color: var(--color-sev-critical); }
.landing-commits { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.landing-commit { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); font-size: var(--text-sm); }
.landing-commit-sha { font-variant-numeric: tabular-nums; color: var(--color-text-muted); }
.landing-commit-subject { flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; }
.landing-commit-files { font-size: var(--text-xs); }
.landing-commit-group { display: flex; flex-direction: column; gap: var(--space-1); }
/* COCKPIT 6/6 (epic 0005): the collapsed commit-group toggle joins the MX
   designed-states family with the exact idiom its structural twin
   .flight-head (the flight log's own group row — same full-width borderless
   row, same border + surface-raise hover wash) carries:
   shape-morph + --elevation-level-1 lift on hover/focus-visible, pressed-flat
   on active. Rest radius swaps --radius-md for --shape-small (both 8px) so
   the state tokens pair with their own rest value — rest-state pixels do not
   move. Never disabled, so no :not(:disabled) guard. Pinned by
   landing-group-toggle-designed-states.test.ts. */
.landing-group-toggle { display: flex; align-items: baseline; gap: var(--space-2); width: 100%; background: none; border: 1px solid transparent; border-radius: var(--shape-small); padding: 3px var(--space-2); font: inherit; font-size: var(--text-sm); color: inherit; cursor: pointer; text-align: start; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.landing-group-toggle:hover, .landing-group-toggle:focus-visible { border-color: var(--color-border); background: var(--color-surface-raised); border-radius: var(--shape-small-hover); box-shadow: var(--elevation-level-1); }
.landing-group-toggle:active { border-radius: var(--shape-small-pressed); box-shadow: none; }
.landing-group-label { font-weight: 600; }
.landing-group-count { font-size: var(--text-xs); }
.landing-commit-nested { list-style: none; margin: 0; padding-inline-start: var(--space-4); display: flex; flex-direction: column; gap: var(--space-2); border-inline-start: 1px solid var(--color-border); }
/* display:flex on the base class OVERRIDES the UA's [hidden]{display:none}
   — without this guard the toggle (landingCommitGroupNode, features/landing.ts)
   relabels itself ("Show all (N)" ↔ "Hide") but the nested commit list never
   actually expands or collapses (report-landing-1ufcu6l), same bug class as
   .update-banner/.tour-overlay/.browse-overlay/.brb-overlay above. */
.landing-commit-nested[hidden] { display: none; }
.landing-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: flex-end; margin-top: var(--space-3); }
.landing-execute { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
.landing-execute:disabled { opacity: 0.6; cursor: default; }
/* pre-line: a red gate's details now carry the failing command's last lines. */
.landing-result { margin-top: var(--space-2); font-size: var(--text-sm); text-align: end; white-space: pre-line; }
.landing-result:empty { display: none; }
.landing-result-ok { color: var(--color-success); }
.landing-result-fail { color: var(--color-sev-critical); }
.round-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.round-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.round-line { margin: 0 0 var(--space-2); font-size: var(--text-sm); }
.round-stats { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: 0; }
.versions-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.versions-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.version-list, .version-files { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.version-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); font-size: var(--text-sm); }
.version-row .diff-toggle { margin: 0; }
.version-diff { flex-basis: 100%; padding-inline-start: var(--space-4); border-inline-start: 2px solid var(--color-border); }
.version-diff p { margin: 0 0 var(--space-1); }
.version-file { display: flex; flex-wrap: wrap; gap: var(--space-2); font-size: var(--text-xs); }
.version-file code, .version-sha { font-family: var(--font-mono); word-break: break-all; }
.version-legacy, .version-myth { border-color: var(--color-accent); }
.backlog-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.backlog-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.backlog-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.backlog-item { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); font-size: var(--text-sm); }
.backlog-match { color: var(--color-text-muted); font-size: var(--text-xs); }
.coordination-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.coordination-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.coordination-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.coordination-line { font-size: var(--text-sm); font-family: var(--font-mono); white-space: pre-wrap; word-break: break-word; }
.coordination-line-claim { font-weight: 600; }
.pipeline-section { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.pipeline-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.pipeline-controls { display: flex; flex-wrap: wrap; gap: var(--space-3); margin: 0 0 var(--space-3); }
.pipeline-panel { display: flex; flex-direction: column; align-items: stretch; gap: var(--space-3); }
/* The sidebar holds the drill-in toggle above the tree (epic 0024); the tree
   opens on the latest firing and the earlier lanes wait [hidden] — which
   .pipeline-lane's own display:flex would otherwise override. */
.pipeline-sidebar { flex: none; min-width: 0; display: flex; flex-direction: column; gap: var(--space-2); }
.pipeline-lane[hidden] { display: none; }
/* The drill-in is the same disclosure row as .firing-toggle: muted at rest,
   the shape-morph lift on hover/focus, accent-bordered while open. */
.pipeline-lanes-toggle { display: flex; align-items: center; width: 100%; text-align: start; padding: 3px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: none; font: inherit; font-size: var(--text-xs); color: var(--color-text-muted); cursor: pointer; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.pipeline-lanes-toggle:hover, .pipeline-lanes-toggle:focus-visible { border-color: var(--color-accent); color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.pipeline-lanes-toggle:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.pipeline-lanes-toggle[aria-expanded="true"] { border-color: var(--color-accent); color: var(--color-text); }
.pipeline-tree { flex: none; min-width: 0; display: flex; flex-direction: column; gap: var(--space-2); font-size: var(--text-sm); max-block-size: 70vh; overflow: auto; overscroll-behavior: contain; }
.pipeline-lane { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
.pipeline-lane-label { color: var(--color-text-muted); font-size: var(--text-xs); font-family: var(--font-mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Pipeline tree rows (COCKPIT 6/6): the role="treeitem" rows are structural
   twins of .phase / .report-ctx-menu-item (transparent-bordered rows that
   recolor their border on hover) and now share their MX idiom — shape-morph
   + --elevation-level-1 lift on hover/focus-visible, pressed-flat active,
   the radius/shadow transition at rest. Rest radius was already
   --shape-extra-small, so rest-state pixels do not move. The
   [aria-selected] / [data-connected] rules stay AFTER the hover pair so a
   selected row keeps its surface fill through hover/press. */
.pipeline-item { cursor: pointer; padding: var(--space-1) var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid transparent; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.pipeline-item:hover, .pipeline-item:focus-visible { border-color: var(--color-accent); outline: none; border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.pipeline-item:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.pipeline-item[aria-selected='true'] { border-color: var(--color-accent); background: var(--color-surface); }
.pipeline-item[data-connected='true'] { background: color-mix(in srgb, var(--color-accent) 12%, transparent); }
/* Item labels never widen their row (operator-reported 2026-09-17): in the file
   lens every label is a repo-relative path, and unclipped they blew past the
   sidebar and turned .pipeline-tree's own overflow:auto into a horizontal
   scroll of the whole tree. The row is a flex line of two clipped spans; the
   directory prefix carries a huge flex-shrink so it is spent on the ellipsis
   FIRST and the basename — the part that names the node — survives to the last
   character. Nothing here is animated: the row's transition stays radius+shadow. */
.pipeline-item { display: flex; min-width: 0; }
.pipeline-item-dir, .pipeline-item-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pipeline-item-dir { flex: 0 999 auto; color: var(--color-text-muted); }
.pipeline-item-name { flex: 0 1 auto; }
/* flex-grow 0, NOT 1: the svg carries its natural width/height attributes
   (1 viewBox unit = 1px) and must render at that size — growing it to fill
   the panel row re-inflates the preserved aspect ratio until one node fills
   a whole screen (the 43-lane single-column flight the operator caught).
   max-width + height:auto still SHRINK a canvas wider than the panel. */
.pipeline-canvas { flex: 1 1 auto; min-width: 0; inline-size: 100%; max-inline-size: 100%; block-size: min(70vh, 40rem); }
.pipeline-empty { color: var(--color-text-muted); font-size: var(--text-sm); margin: 0; }
/* Canvas status colors mirror .spark-shipped/-errored/-no's OTLP status→token mapping exactly —
   one status vocabulary, not a second one invented for the node-graph lens. */
.pipeline-node rect { fill: var(--color-surface-raised); stroke: var(--color-border); stroke-width: 1.5px; }
.pipeline-node[data-status='ok'] rect { stroke: var(--color-success); }
.pipeline-node[data-status='error'] rect { stroke: var(--color-sev-high); }
.pipeline-node[data-connected='true'] rect { fill: color-mix(in srgb, var(--color-accent) 12%, var(--color-surface-raised)); }
.pipeline-node[data-selected='true'] rect { stroke: var(--color-accent); stroke-width: 2.5px; }
.pipeline-node text { fill: var(--color-text); font-size: var(--text-xs); text-anchor: middle; dominant-baseline: middle; pointer-events: none; }
/* A path label is a muted head and an emphasised leaf (pipeline-label.ts):
   the file name is what a reader scans for, the directories are context. */
.pipeline-node text .pipeline-label-head { fill: var(--color-text-muted); }
.pipeline-node text .pipeline-label-leaf { font-weight: 600; }
.pipeline-edge { fill: none; stroke: var(--color-border); stroke-width: 1.5px; }
.pipeline-edge[data-connected='true'] { stroke: var(--color-accent); stroke-width: 2px; }
.release-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.release-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.release-line { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: 0; }
.release-milestone { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-3); }
.release-milestone label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.release-milestone-input { width: 6em; font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.release-ghrelease { display: inline-flex; align-items: center; gap: var(--space-2); margin-top: var(--space-3); font-size: var(--text-sm); color: var(--color-text-muted); cursor: pointer; }
.release-ghrelease input { accent-color: var(--color-accent); cursor: pointer; }
/* RELEASE PHASE row (release/maturity.ts): structural twin of
   .release-milestone — same uppercase micro-label, same field chrome — with
   a one-line hint underneath spelling out the auto-detection's reasoning so
   the --prerelease decision is never a silent guess. */
.release-maturity { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-3); }
.release-maturity label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.release-maturity-select { font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); cursor: pointer; }
.release-maturity-hint { margin: var(--space-1) 0 0; font-size: var(--text-xs); color: var(--color-text-muted); }
.release-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: flex-end; margin-top: var(--space-3); }
.release-execute { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
.release-execute:disabled { opacity: 0.6; cursor: default; }
.release-result { margin-top: var(--space-2); font-size: var(--text-sm); text-align: end; }
.release-result:empty { display: none; }
.release-result-ok { color: var(--color-success); }
.release-result-fail { color: var(--color-sev-critical); }
.pr-review-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); margin-bottom: var(--space-3); }
.pr-review-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.pr-review-item { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-2) 0; border-top: 1px solid var(--color-border); }
.pr-review-item:first-of-type { border-top: none; }
.pr-review-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
.pr-review-number { font-family: var(--font-mono); color: var(--color-text-muted); }
.pr-review-pr-title { margin: 0; font-size: var(--text-sm); }
.pr-review-labels { display: flex; flex-wrap: wrap; gap: var(--space-1); margin: 0; padding: 0; list-style: none; }
.pr-review-labels li { padding: 0 var(--space-2); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); font-size: var(--text-xs); color: var(--color-text-muted); }
.pr-review-diffstat { margin: 0; font-family: var(--font-mono); font-size: var(--text-xs); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
summary.pr-review-diffstat { cursor: pointer; }
.pr-review-files ul { margin: var(--space-1) 0 0; padding-inline-start: var(--space-4); font-family: var(--font-mono); font-size: var(--text-xs); overflow-wrap: anywhere; unicode-bidi: plaintext; }
.pr-review-files p { margin: var(--space-1) 0 0; font-size: var(--text-xs); }
.landing-result-warn { color: var(--color-needs-you); }
.contributor-standing-tier-you { color: var(--color-accent); font-weight: 600; }
.pr-review-number-link { color: var(--color-accent); text-decoration: none; border-bottom: 1px solid transparent; }
.pr-review-number-link:hover, .pr-review-number-link:focus-visible { border-bottom-color: currentColor; }
.pr-review-checks { display: flex; flex-direction: column; gap: var(--space-1); margin-top: var(--space-1); }
.pr-review-checks-summary { margin: 0; font-size: var(--text-xs); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.pr-review-check-strip { display: flex; flex-wrap: wrap; gap: var(--space-1); }
.pr-review-check { display: inline-flex; align-items: center; gap: var(--space-1); padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface); font-size: var(--text-xs); color: var(--color-text-muted); text-decoration: none; }
a.pr-review-check:hover, a.pr-review-check:focus-visible { border-color: currentColor; }
.pr-review-check-name { font-family: var(--font-mono); }
.pr-review-check-time { font-variant-numeric: tabular-nums; opacity: 0.75; }
.pr-review-check-pass { color: var(--color-success); border-color: color-mix(in oklab, var(--color-success) 40%, var(--color-border)); }
.pr-review-check-fail { color: var(--color-sev-critical); border-color: var(--color-sev-critical); }
.pr-review-check-running { color: var(--color-accent); border-color: var(--color-accent); }
/* The one moving thing on the card: a running check breathes so a glance
   tells work-in-flight from work-parked, the loader affordance GitHub's own
   checks list uses. Opacity only — compositor-friendly, no layout. No local
   prefers-reduced-motion block: the sheet's global kill switch (last rule,
   census-pinned by reduced-motion-kill-switch.test.ts) already zeroes every
   animation with !important, and a local one would break that census. */
.pr-review-check-running > .icon { animation: pr-check-pulse 1.4s ease-in-out infinite; }
@keyframes pr-check-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.pr-review-check-queued { color: var(--color-text-muted); border-style: dashed; }
.pr-review-check-skipped { opacity: 0.6; }
.pr-review-check-optional { opacity: 0.7; border-style: dotted; }
.pr-review-badge-merge { color: var(--color-success); border-color: var(--color-success); }
.pr-review-badge-request-changes { color: var(--color-sev-high); border-color: var(--color-sev-high); }
.pr-review-badge-queue-for-human { color: var(--color-needs-you); border-color: var(--color-needs-you); }
.pr-review-actions { display: flex; justify-content: flex-end; margin-top: var(--space-1); }
.pr-review-execute { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
.pr-review-execute:disabled { opacity: 0.6; cursor: default; }
.pr-review-actions { gap: var(--space-2); }
.pr-review-human-merge { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-needs-you); background: transparent; color: var(--color-needs-you); }
.pr-review-human-merge:hover:not(:disabled), .pr-review-human-merge:focus-visible:not(:disabled) { background: color-mix(in oklab, var(--color-needs-you) 14%, transparent); }
.pr-review-human-merge:disabled { opacity: 0.5; cursor: default; }
/* The awaiting-approval card's "Review & approve on GitHub" link (board
   web-mto1tya3-57v8ig): a real <a> to the PR's Checks tab, sitting in the
   same actions row as the maintainer buttons, so it wears the human-merge
   button's exact needs-you outline shell — text-decoration off and
   inline-flex so the anchor sizes like its button siblings. Hover and
   focus-visible pair on one line (hover-focus-visible-pairing.test.ts), the
   body byte-identical to .pr-review-human-merge's so the twins cannot
   drift (pr-review-approve-link-designed-states.test.ts). */
.pr-review-approve-link { display: inline-flex; align-items: center; font: inherit; font-size: var(--text-sm); padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-needs-you); background: transparent; color: var(--color-needs-you); text-decoration: none; }
.pr-review-approve-link:hover, .pr-review-approve-link:focus-visible { background: color-mix(in oklab, var(--color-needs-you) 14%, transparent); }
.pr-review-update-branch { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); }
.pr-review-update-branch:hover, .pr-review-update-branch:focus-visible { border-color: currentColor; color: var(--color-text); }
.pr-review-update-branch:disabled { opacity: 0.5; cursor: default; }
.pr-review-result { margin-top: var(--space-1); font-size: var(--text-sm); text-align: end; }
.pr-review-result:empty { display: none; }
.pr-review-result-ok { color: var(--color-success); }
.pr-review-result-fail { color: var(--color-sev-critical); }
.pr-review-result-warn { color: var(--color-sev-medium); }
/* The diff-approval shell for a defect verdict's proposed fix commit
   (VERDICT ap-mtydvfm1-0 slice (a)) — .pr-fix-diff reuses the same
   monospace-block treatment .firing-diff already established for a patch,
   and its line divs carry the shared .diff-add/.diff-remove/.diff-hunk/
   .diff-meta/.diff-file/.diff-context classes (already defined above) rather
   than duplicating that palette here. */
.pr-fix-proposal { margin-top: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); background: var(--color-surface-raised); }
.pr-fix-proposal-title { margin: 0; font-weight: 700; }
.pr-fix-proposal-summary { margin: var(--space-1) 0 0; }
.pr-fix-diff { margin: var(--space-2) 0 0; padding: var(--space-2); border-inline-start: 2px solid var(--color-border); background: var(--color-surface); font-family: var(--font-mono); font-size: var(--text-xs); overflow-x: auto; white-space: pre; }
.pr-fix-proposal-actions { display: flex; justify-content: flex-end; gap: var(--space-2); margin-top: var(--space-2); }
.pr-fix-approve, .pr-fix-discard { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); }
.pr-fix-approve:hover:not(:disabled), .pr-fix-approve:focus-visible:not(:disabled), .pr-fix-discard:hover, .pr-fix-discard:focus-visible { border-color: currentColor; color: var(--color-text); }
.pr-fix-approve:disabled { opacity: 0.5; cursor: default; }
.pr-fix-approve > .icon, .pr-fix-discard > .icon { margin-inline-end: 0.35em; }
.issue-triage-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.issue-triage-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.issue-triage-list { display: flex; flex-direction: column; }
.issue-triage-item { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-2) 0; border-top: 1px solid var(--color-border); }
.issue-triage-item:first-of-type { border-top: none; }
.issue-triage-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
.issue-triage-number { font-family: var(--font-mono); color: var(--color-text-muted); }
.issue-triage-number-link { color: var(--color-accent); text-decoration: none; border-bottom: 1px solid transparent; }
.issue-triage-number-link:hover, .issue-triage-number-link:focus-visible { border-bottom-color: currentColor; }
.issue-triage-issue-title { margin: 0; font-size: var(--text-sm); }
.issue-triage-labels { display: flex; flex-wrap: wrap; gap: var(--space-1); }
.issue-triage-badge-accept { color: var(--color-success); border-color: var(--color-success); }
.issue-triage-badge-duplicate { color: var(--color-text-muted); border-color: var(--color-border); }
.issue-triage-badge-skip { color: var(--color-text-muted); border-color: var(--color-border); opacity: 0.7; }
.issue-triage-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: flex-end; margin-top: var(--space-2); }
.issue-triage-execute { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
.issue-triage-execute:disabled { opacity: 0.6; cursor: default; }
/* Panel execute CTAs (COCKPIT 4/6): the landing/release/PR-review/issue-triage
   "Execute" buttons — the project-page panels' primary actions — were the last
   controls whose hover was an off-system brightness-filter recolor. One combined
   block (the .connect-form-button state-layer group sets the precedent) gives
   all four the same MX shape-morph + elevation hover/active pair as #fly-go,
   the fly bar's filled-accent CTA, guarded by :not(:disabled) like .task-move.
   Rest declarations only gain the transition — rest-state pixels do not move. */
.landing-execute, .release-execute, .pr-review-execute, .issue-triage-execute, .pool-client-execute, .report-execute, .pool-client-fly, .mirror-pass-execute, .discussions-triage-execute { transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.landing-execute:not(:disabled):hover, .landing-execute:not(:disabled):focus-visible, .release-execute:not(:disabled):hover, .release-execute:not(:disabled):focus-visible, .pr-review-execute:not(:disabled):hover, .pr-review-execute:not(:disabled):focus-visible, .issue-triage-execute:not(:disabled):hover, .issue-triage-execute:not(:disabled):focus-visible, .pool-client-execute:not(:disabled):hover, .pool-client-execute:not(:disabled):focus-visible, .report-execute:not(:disabled):hover, .report-execute:not(:disabled):focus-visible, .pool-client-fly:not(:disabled):hover, .pool-client-fly:not(:disabled):focus-visible, .mirror-pass-execute:not(:disabled):hover, .mirror-pass-execute:not(:disabled):focus-visible, .discussions-triage-execute:not(:disabled):hover, .discussions-triage-execute:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.landing-execute:not(:disabled):active, .release-execute:not(:disabled):active, .pr-review-execute:not(:disabled):active, .issue-triage-execute:not(:disabled):active, .pool-client-execute:not(:disabled):active, .report-execute:not(:disabled):active, .pool-client-fly:not(:disabled):active, .mirror-pass-execute:not(:disabled):active, .discussions-triage-execute:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
/* Epic 0025: an execute button's leading icon sat flush against its words. */
.landing-execute > .icon, .release-execute > .icon, .pr-review-execute > .icon, .issue-triage-execute > .icon, .mirror-pass-execute > .icon, .discussions-triage-execute > .icon, .pr-review-human-merge > .icon, .pr-review-update-branch > .icon, .pool-client-execute > .icon, .pool-client-fly > .icon, .report-execute > .icon { margin-inline-end: 0.35em; }
.issue-triage-result { margin-top: var(--space-1); font-size: var(--text-sm); text-align: end; }
.issue-triage-result:empty { display: none; }
.issue-triage-result-ok { color: var(--color-success); }
.issue-triage-result-fail { color: var(--color-sev-critical); }
.issue-triage-comment-link { color: var(--color-accent); text-decoration: none; border-bottom: 1px solid transparent; }
.issue-triage-comment-link:hover, .issue-triage-comment-link:focus-visible { border-bottom-color: currentColor; }
.mirror-pass-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: flex-end; margin-top: var(--space-2); }
.mirror-pass-execute { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
.mirror-pass-execute:disabled { opacity: 0.6; cursor: default; }
.mirror-pass-result { margin-top: var(--space-1); font-size: var(--text-sm); text-align: end; }
.mirror-pass-result:empty { display: none; }
.mirror-pass-result-ok { color: var(--color-success); }
.mirror-pass-result-fail { color: var(--color-sev-critical); }
.discussions-triage-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.discussions-triage-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.discussions-triage-list { display: flex; flex-direction: column; }
.discussions-triage-item { padding: var(--space-2) 0; border-top: 1px solid var(--color-border); font-size: var(--text-sm); }
.discussions-triage-item:first-of-type { border-top: none; }
.discussions-triage-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: flex-end; margin-top: var(--space-2); }
.discussions-triage-execute { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
.discussions-triage-execute:disabled { opacity: 0.6; cursor: default; }
.discussions-triage-result { margin-top: var(--space-1); font-size: var(--text-sm); text-align: end; }
.discussions-triage-result:empty { display: none; }
.discussions-triage-result-ok { color: var(--color-success); }
.discussions-triage-result-fail { color: var(--color-sev-critical); }
.report-panel { border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); margin-top: var(--space-3); }
.report-details { padding: var(--space-3) var(--space-4); }
.report-title { margin: 0; font-size: var(--text-base); cursor: pointer; border-radius: var(--shape-extra-small); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.report-title:hover, .report-title:focus-visible { background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.report-title:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.report-body { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-2); }
.report-body label { font-size: var(--text-xs); color: var(--color-text-muted); }
.report-desc, .report-action, .report-language { font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.report-preview, .report-compose {
  font: inherit; font-size: var(--text-sm); cursor: pointer; align-self: flex-start;
  padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small);
  border: 1px solid var(--color-border); background: transparent; color: var(--color-text);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
.report-preview:not(:disabled):hover, .report-preview:not(:disabled):focus-visible, .report-compose:not(:disabled):hover, .report-compose:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-accent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.report-preview:not(:disabled):active, .report-compose:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.report-preview:disabled, .report-compose:disabled { opacity: 0.6; cursor: default; }
.report-preview > .icon, .report-compose > .icon { margin-inline-end: 0.35em; }
.report-compose-status { margin: 0; font-size: var(--text-sm); }
.report-compose-status:empty { display: none; }
.report-compose-ok { color: var(--color-success); }
.report-compose-fail { color: var(--color-sev-critical); }
.report-plan:empty, .report-result:empty { display: none; }
.report-summary { margin: 0 0 var(--space-2); font-size: var(--text-sm); }
.report-execute { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); align-self: flex-start; }
.report-execute:disabled { opacity: 0.6; cursor: default; }
.report-result { margin-top: var(--space-1); font-size: var(--text-sm); }
.report-result-ok { color: var(--color-success); }
.report-result-fail { color: var(--color-sev-critical); }
/* REPORT UNIFICATION 1/2 (epic 0015, operator course correction): the single
   right-click "📮 Report from here" custom context menu + hidden dialog
   (web/features/report-menu.ts) — additive, alongside the eight
   .report-panel forms above until REPORT UNIFICATION 2/2 removes them. The
   dialog reuses .report-desc/.report-action/.report-preview/.report-plan/
   .report-result/.report-summary/.report-execute verbatim (same preview/
   execute UX, different container), so only the menu popup and the dialog
   shell itself need new rules here. */
.report-ctx-menu {
  position: fixed; z-index: 60; min-width: 200px; padding: var(--space-1);
  background: var(--color-surface-raised); border: 1px solid var(--color-border);
  border-radius: var(--shape-medium); box-shadow: var(--elevation-level-2);
}
.report-ctx-menu-item {
  display: block; width: 100%; text-align: start; font: inherit; font-size: var(--text-sm);
  cursor: pointer; padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small);
  border: 1px solid transparent; background: transparent; color: var(--color-text);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
.report-ctx-menu-item:hover, .report-ctx-menu-item:focus-visible { background: var(--color-surface); border-color: var(--color-border); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.report-ctx-menu-item:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.report-ctx-menu-head { font-family: var(--font-mono, monospace); font-size: var(--text-xs, 11px); color: var(--color-text-muted); padding: var(--space-1) var(--space-2); max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.report-ctx-menu-sep { border-top: 1px solid var(--color-border); margin: var(--space-1) 0; }
.report-dialog-overlay {
  position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.5);
  display: flex; align-items: center; justify-content: center; padding: var(--space-4);
}
.report-dialog-overlay[hidden] { display: none; }
/* A short window is the hard case (operator, 2026-09-14: "too thin, clips
   text at short viewport heights"): dvh follows the mobile browser's own
   chrome, min-block-size:0 lets the flex children shrink instead of
   overflowing their parent, and the capture block yields first because the
   words the operator is typing matter more than the context they can
   re-read. */
.report-dialog {
  position: relative; width: 100%; max-width: 560px; max-block-size: min(85vh, 85dvh); overflow-y: auto; min-block-size: 0;
  background: var(--color-surface-raised); border: 1px solid var(--color-border);
  border-radius: var(--shape-medium); padding: var(--space-5); box-shadow: var(--elevation-level-2);
  display: flex; flex-direction: column; gap: var(--space-2);
}
.report-dialog-title { margin: 0 var(--space-6) 0 0; font-size: var(--text-lg); }
.report-dialog-capture {
  margin: 0; max-block-size: clamp(3.5rem, 22vh, 12rem); min-block-size: 0; flex: 0 1 auto; overflow: auto; white-space: pre-wrap; word-break: break-word;
  font-size: var(--text-xs); color: var(--color-text-muted); background: var(--color-surface);
  border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: var(--space-2);
}
/* Report dialog ✕ (COCKPIT 6/6): the same MX shape-morph + elevation
   hover/active pair its outline-chip siblings #fly-browse-btn / .docs-file
   carry, keeping its surface wash. Never disabled, so no guard. */
.report-dialog textarea { min-block-size: 3lh; }
@media (max-height: 640px) {
  .report-dialog { padding: var(--space-3); gap: var(--space-1); }
  .report-dialog-title { font-size: var(--text-base); }
}
/* The back link's arrow mirrors with the writing direction — Material's own
   rule for a directional icon, and the reason the glyph left the string. */
.back .icon { flex: 0 0 auto; }
[dir='rtl'] .back .icon { transform: scaleX(-1); }
.report-dialog-close {
  position: absolute; top: var(--space-3); inset-inline-end: var(--space-3); font: inherit; font-size: var(--text-sm);
  cursor: pointer; width: 28px; height: 28px; line-height: 1; border-radius: var(--shape-extra-small);
  border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
.report-dialog-close:hover, .report-dialog-close:focus-visible { color: var(--color-text); background: var(--color-surface); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.report-dialog-close:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.pool-client-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); margin-bottom: var(--space-3); }
.pool-client-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
/* #43: a list says who it is for, right under its title. */
.panel-audience { margin: 0 0 var(--space-2); font-size: var(--text-xs); color: var(--color-text-muted); }
.pool-client-item { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-2) 0; border-top: 1px solid var(--color-border); }
/* The visitor-facing GOOD FIRST ISSUES panel had NO stylesheet at all until
   epic 0021 — browser-blue links flush to the viewport edge. Its markup is the
   Pool panel's structural twin (contributor-issue-list.ts), so it shares the
   Pool's surface and row idiom rather than growing a second one. */
.contributor-issue-list-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); margin-bottom: var(--space-3); }
.contributor-issue-list-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.contributor-issue-list-item { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-2) 0; border-top: 1px solid var(--color-border); }
.contributor-issue-list-item:first-of-type { border-top: none; }
.contributor-issue-list-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
.contributor-issue-list-number { font-family: var(--font-mono); color: var(--color-accent); text-decoration: none; border-bottom: 1px solid transparent; }
.contributor-issue-list-number:hover, .contributor-issue-list-number:focus-visible { border-bottom-color: currentColor; }
.contributor-issue-list-issue-title { margin: 0; font-size: var(--text-sm); }
.contributor-claim-walkthrough { margin-top: var(--space-3); font-size: var(--text-sm); color: var(--color-text-muted); }
.contributor-claim-walkthrough > summary { cursor: pointer; color: var(--color-text); }
.contributor-claim-walkthrough ol { margin: var(--space-2) 0 0; padding-inline-start: var(--space-5); }
/* The COLLABORATION panel (board web-mtpzqrxl-z7jgbu): the same surface,
   title, and row idiom the Pool/Good-first-issues panels share — a fourth
   list, not a new visual language. */
/* THE BENCHMARK subject (2026-09-26): a bare container — the benchmark
   chunk draws its own cards inside. */
.benchmark-panel { margin-block: var(--space-3); }
.benchmark-panel .bm-page { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-4); }
.collaboration-panel, .routing-console-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); margin-bottom: var(--space-3); }
.collaboration-title, .routing-console-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.collaboration-group-title, .routing-console-group-title { margin: var(--space-3) 0 var(--space-1); font-size: var(--text-sm); color: var(--color-text-muted); }
/* Routing console (epic 0019 S4): one row per milestone, queue or claim —
   its name, then the issue numbers it holds. */
body > .routing-console-panel { margin-inline: var(--page-inline); }
.routing-console-list { list-style: none; margin: 0; padding: 0; }
.routing-console-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); padding: var(--space-1) 0; border-top: 1px solid var(--color-border); }
.routing-console-row:first-child { border-top: none; }
.routing-console-name { font-weight: 600; min-inline-size: 12ch; }
.routing-console-issues { font-family: var(--font-mono); color: var(--color-text-muted); overflow-wrap: anywhere; }
.routing-console-row progress { inline-size: 8rem; accent-color: var(--color-accent); }
/* The route (steering from the dashboard's side): a "No priority yet" issue,
   its priority picker and its Route CTA, then one status line for the result. */
.routing-console-route-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); padding: var(--space-1) 0; }
.routing-console-priority { font: inherit; font-size: var(--text-sm); padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.routing-console-route { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
.routing-console-route:disabled { opacity: 0.6; cursor: default; }
.routing-console-route-result { margin: var(--space-1) 0 0; font-size: var(--text-sm); }
.routing-console-route-result:empty { margin: 0; }
.routing-console-route-result-fail { color: var(--color-sev-critical); }
.collaboration-group-title:first-of-type { margin-top: var(--space-2); }
.collaboration-item { display: flex; flex-direction: column; gap: var(--space-1); padding: var(--space-2) 0; border-top: 1px solid var(--color-border); }
.collaboration-item:first-of-type { border-top: none; }
.collaboration-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
.collaboration-number { font-family: var(--font-mono); color: var(--color-accent); text-decoration: none; border-bottom: 1px solid transparent; }
.collaboration-number:hover, .collaboration-number:focus-visible { border-bottom-color: currentColor; }
.collaboration-issue-title { margin: 0; font-size: var(--text-sm); }
.collaboration-badge-claimed { color: var(--color-warning); border-color: var(--color-warning); }
.collaboration-badge-open { color: var(--color-success); border-color: var(--color-success); }
/* My-claims toggle: a real checkbox + label, keyboard-reachable like every
   other control here — never a click-only div. */
.collaboration-my-claims { display: flex; align-items: center; gap: var(--space-2); margin: var(--space-2) 0; font-size: var(--text-sm); cursor: pointer; }
.pool-client-item:first-of-type { border-top: none; }
.pool-client-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
.pool-client-number { font-family: var(--font-mono); color: var(--color-text-muted); }
.pool-client-number-link { color: var(--color-accent); text-decoration: none; border-bottom: 1px solid transparent; }
.pool-client-number-link:hover, .pool-client-number-link:focus-visible { border-bottom-color: currentColor; }
.pool-client-issue-title { margin: 0; font-size: var(--text-sm); }
.pool-client-badge-claim { color: var(--color-success); border-color: var(--color-success); }
.pool-client-badge-contest { color: var(--color-warning); border-color: var(--color-warning); }
/* The claims ledger line (claim-ledger.ts): who holds the issue, since when,
   when it releases. Muted — context under the title, never the headline. */
.pool-client-ledger { margin: 0; font-size: var(--text-xs); color: var(--color-text-muted); }
.pool-client-badge-skip { color: var(--color-text-muted); border-color: var(--color-border); opacity: 0.7; }
/* Compact: the row's actions span the width — the Claim button lands in the
   thumb zone. From md up the item becomes one row (see the shell block). */
.ci-status-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); margin-bottom: var(--space-3); }
.ci-status-title { margin: 0 0 var(--space-2); font-size: var(--text-base); }
.ci-status-list { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.ci-status-badge-ok { color: var(--color-success); border-color: var(--color-success); }
.ci-status-badge-fail { color: var(--color-sev-critical); border-color: var(--color-sev-critical); }
.pool-client-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: var(--space-2); margin-top: var(--space-2); }
.pool-client-actions > select { flex: 1 1 auto; min-width: 0; }
.pool-client-project { font: inherit; font-size: var(--text-sm); padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
/* .pool-client-fly (COCKPIT 6/6): the post-claim "Fly" button
   features/pool-client.ts appends to the item after a claim that queued a
   local board task (disabled for its /api/fly round-trip) had NO rule at all —
   a raw UA-default <button> stretched across the item column, right where the
   styled Claim CTA had just been. Its className is assigned two statements
   after createElement, so the grep-adjacent rule-less-control audit saw an
   anonymous button. It IS a panel execute CTA, so it SHARES the Claim rules
   (rest, :disabled, and a seat in the execute-CTA family block above) rather
   than copying their bodies; its only own declaration parks it at the column
   end, where the Claim row's flex-end actions row sat. */
.pool-client-execute, .pool-client-fly { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }
/* A deliberate second claim is the outlined, warning-toned variant — it reads
   as "you know someone holds this", never as the default action. */
.pool-client-execute-contest { background: transparent; color: var(--color-warning); border-color: var(--color-warning); }
.pool-client-execute:disabled, .pool-client-fly:disabled { opacity: 0.6; cursor: default; }
.pool-client-fly { align-self: flex-end; }
.pool-client-result { margin-top: var(--space-1); font-size: var(--text-sm); text-align: end; }
.pool-client-result:empty { display: none; }
.pool-client-result-ok { color: var(--color-success); }
.pool-client-result-fail { color: var(--color-sev-critical); }
.prepare { margin-block: var(--space-4); margin-inline: var(--page-inline); }
.prepare select { font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.prepare > :not(.prepare-answer), .prepare-answer > :not(.prepare-fold) { max-inline-size: 72ch; }
.prepare-answer h3 { margin-block: var(--space-4) var(--space-2); font-size: var(--text-base); }
.prepare-stop, .prepare-clear { margin-block: var(--space-4) 0; font-size: var(--text-lg); font-weight: 600; }
.prepare-stop { color: var(--color-sev-critical); }
.prepare-clear { color: var(--color-success); }
.prepare-findings { display: grid; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.prepare-findings li { display: grid; gap: var(--space-1); padding-inline-start: var(--space-3); border-inline-start: 3px solid var(--color-warning); font-size: var(--text-sm); overflow-wrap: anywhere; }
.prepare-blocks li { border-inline-start-color: var(--color-sev-critical); }
.prepare-note { margin: 0; font-size: var(--text-xs); }
.prepare-target:empty { display: none; }
.prepare-target { font-size: var(--text-sm); }
.prepare-target h3 { margin-block: var(--space-3) var(--space-2); font-size: var(--text-base); }
.prepare-target ul { display: grid; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
.prepare-target li { display: grid; gap: var(--space-1); padding-inline-start: var(--space-3); border-inline-start: 3px solid var(--color-border); overflow-wrap: anywhere; }
.prepare-target li.prepare-taken { border-inline-start-color: var(--color-warning); }
.prepare-target blockquote { margin: 0; }
.prepare-issue-list { max-block-size: 32rem; overflow: auto; }
.prepare-target li button { justify-self: start; }
.prepare-fold { margin-block-start: var(--space-2); }
.prepare-fold > summary { cursor: pointer; font-size: var(--text-sm); font-weight: 600; min-block-size: 2.25rem; align-content: center; }
.prepare-lines { max-block-size: 28rem; margin: 0; padding: var(--space-3); overflow: auto; background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-small); font-size: var(--text-xs); }
.prepare-lines:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.shelf { margin-block: var(--space-4); margin-inline: var(--page-inline); }
.shelf-head { margin: 0; font-size: var(--text-lg); }
.shelf-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr)); gap: var(--space-4); margin: var(--space-3) 0; padding: 0; list-style: none; }
.shelf-item { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-4); background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); }
.shelf-title { margin: 0; font-size: var(--text-base); overflow-wrap: anywhere; }
.shelf-media { margin: 0; }
.shelf-media audio { display: block; inline-size: 100%; }
.shelf-media img { display: block; max-inline-size: 100%; block-size: auto; border-radius: var(--shape-small); }
.shelf-note { margin-block-start: var(--space-2); font-size: var(--text-sm); white-space: pre-line; overflow-wrap: anywhere; }
.shelf-facts { margin: 0; font-size: var(--text-sm); }
.shelf-answers { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-block-start: auto; }
.shelf-answer, .shelf-more { font: inherit; font-size: var(--text-sm); font-weight: 600; min-block-size: 2.25rem; padding: var(--space-1) var(--space-3); border: 1px solid var(--color-accent); border-radius: var(--shape-extra-small); background: transparent; color: var(--color-accent); cursor: pointer; }
.shelf-answer:hover, .shelf-more:hover, .shelf-answer[aria-pressed='true'] { background: var(--color-accent); color: var(--color-accent-text); }
.shelf-answer:focus-visible, .shelf-more:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.shelf-answer[disabled] { opacity: 0.55; cursor: progress; }
.give-back-panel { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); margin-block: var(--space-3); }
body > .give-back-panel { margin-inline: var(--page-inline); }
.give-back-summary { cursor: pointer; font-weight: 600; }
.give-back-summary .chip { margin-inline-start: var(--space-2); }
.give-back-form { display: grid; gap: var(--space-2); justify-items: start; margin-block: var(--space-2); font-size: var(--text-sm); }
.give-back-modes { display: grid; gap: var(--space-1); margin: 0; padding: 0; border: 0; }
.give-back-choice, .give-back-consent { display: flex; align-items: baseline; gap: var(--space-2); }
.give-back-consent { max-inline-size: 65ch; }
.give-back-number { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.give-back-number input { inline-size: 5rem; font: inherit; padding: var(--space-1) var(--space-2); color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); }
.give-back-choice input, .give-back-consent input { accent-color: var(--color-accent); }
.give-back-form [hidden] { display: none; }
.give-back-save { font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: transparent; color: var(--color-accent); }
.give-back-save:hover:not(:disabled), .give-back-save:focus-visible { background: var(--color-surface); }
.give-back-save:disabled { opacity: 0.6; cursor: default; }
.give-back-offer { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-block-start: var(--space-2); }
.give-back-offer a { color: var(--color-accent); }
.give-back-line { margin: var(--space-1) 0 0; font-size: var(--text-sm); color: var(--color-text-muted); }
.give-back-line:empty { display: none; }
.publicity-panel { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-3); }
.publicity-link { font-size: var(--text-sm); padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface-raised); color: var(--color-text); text-decoration: none; }
/* Publicity anchor chips (COCKPIT 6/6): the live affordance links are
   outline chips — structural twins of .docs-file (same --shape-extra-small
   rest radius, same accent-border hover) — and now share its MX idiom:
   shape-morph + --elevation-level-1 lift on hover/focus-visible, pressed-flat
   active, the radius/shadow transition at rest. An <a href> takes its
   pointer cursor from the UA, which is how it escaped the cursor: pointer
   audit. The transition sits on the -live class, NOT the shared base, so the
   dormant aria-disabled <span> stays state-free. */
.publicity-link-live { transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.publicity-link-live:hover, .publicity-link-live:focus-visible { border-color: var(--color-accent); color: var(--color-accent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.publicity-link-live:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.publicity-link-dormant { color: var(--color-text-muted); cursor: default; opacity: 0.7; }
/* The affordance's live GitHub count (stars/watchers/forks), served by
   /api/publicity so the number lives IN the page instead of only behind the
   link — tabular-nums like .phase-count so a rolling count never jitters
   the chip's width, and inherit-colored so the -live hover's accent voice
   recolors the badge together with its label. */
.publicity-count { margin-inline-start: var(--space-2); padding: 0 var(--space-2); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); font-size: var(--text-xs); font-variant-numeric: tabular-nums; color: inherit; background: var(--color-surface); }
.contributor-standing-panel { margin-bottom: var(--space-3); }
.contributor-standing-title { margin: 0 0 var(--space-1); }
.contributor-standing-intro { color: var(--color-text-muted); font-size: var(--text-sm); margin: 0 0 var(--space-2); }
.contributor-standing-list { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-1) var(--space-3); margin: 0; }
.contributor-standing-tier { font-weight: 600; }
.contributor-standing-summary { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); }
.contributor-standing-apply { display: inline-block; margin-top: var(--space-2); font-size: var(--text-sm); padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface-raised); color: var(--color-text); text-decoration: none; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.contributor-standing-apply:hover, .contributor-standing-apply:focus-visible { border-color: var(--color-accent); color: var(--color-accent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.contributor-standing-apply:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.heatmap-wrap { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.heatmap-grid { display: block; margin-top: var(--space-2); }
.heat-cell { cursor: default; }
.heat-cell:hover, .heat-cell:focus-visible { stroke: var(--color-accent); stroke-width: 2px; }
.heat-empty { fill: var(--color-border); }
.heat-other { fill: var(--color-sev-medium); opacity: 0.55; }
.heat-death { fill: var(--color-sev-high); }
.heat-ship-1 { fill: var(--color-success); opacity: 0.4; }
.heat-ship-2 { fill: var(--color-success); opacity: 0.65; }
.heat-ship-3 { fill: var(--color-success); opacity: 0.85; }
.heat-ship-4 { fill: var(--color-success); opacity: 1; }
.heatmap-legend { margin: var(--space-2) 0 0; font-size: var(--text-xs); }
.eval-trend-wrap { background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); padding: var(--space-3) var(--space-4); box-shadow: var(--elevation-level-1); }
.eval-trend-grid { display: block; margin-top: var(--space-2); max-width: 24rem; }
.eval-trend-bar { cursor: default; }
.eval-trend-bar:hover, .eval-trend-bar:focus-visible { stroke: var(--color-accent); stroke-width: 2px; }
/* Verdict-free week: a flat baseline marker in the shared no-data neutral
   (.heat-empty/.spark-no convention) — without this rule the rect painted in
   the SVG default fill, black, in BOTH themes. Focusable like its bar
   siblings, so it carries the same designed ring. */
.eval-trend-empty { fill: var(--color-border); cursor: default; }
.eval-trend-empty:hover, .eval-trend-empty:focus-visible { stroke: var(--color-accent); stroke-width: 2px; }
.eval-approve { fill: var(--color-success); }
.eval-reject { fill: var(--color-sev-high); }
.eval-trend-legend { margin: var(--space-2) 0 0; font-size: var(--text-xs); }
.tasks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); }
/* flex-wrap + a growing title (min ~16rem before wrapping) — a long task title
   fills the row and wraps as TEXT, never collapses to one-character columns
   (overflow-wrap:anywhere makes min-content ≈ 1ch, so the title must GROW). */
.task { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); font-size: var(--text-sm); }
.task-title { flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; color: var(--color-text); }
.task-queued { color: var(--color-text-muted); }
.task-in_progress { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }
.task-done { color: var(--color-success); border-color: var(--color-success); }
.task-needs_approval { color: var(--color-needs-you); border-color: var(--color-needs-you); }
.chip.sev-critical { color: var(--color-sev-critical); border-color: var(--color-sev-critical); }
.chip.sev-high { color: var(--color-sev-high); border-color: var(--color-sev-high); }
.task-focused { border-inline-start: 3px solid var(--color-accent); padding-inline-start: var(--space-2); background: color-mix(in srgb, var(--color-accent) 8%, transparent); border-radius: var(--shape-extra-small); }
.task-dimmed { opacity: 0.45; }
/* BOARD AS COLUMNS (epic 0021 slice 9): one list, three columns by status
   through dense grid auto-flow — no DOM reorder, so drag, ↑/↓ and screen
   readers keep the priority order. Columns from lg by default ("auto"),
   never below md; the remembered toggle overrides either way. The grid is
   bounded (72vh, its own scroll): a board of thirty queued tasks is one
   column six screens tall otherwise (seen live), and the column heads stay
   above it. */
.board-view-toggle { display: block; inline-size: fit-content; margin: 0 0 var(--space-2) auto; font-size: var(--text-xs); }
/* SECONDARY ACTION BUTTONS (2026-09-12): the board view toggle and the plan
   editor's Publish · Undo · Redo · Discard rendered as the browser's default
   button — grey, square, theme-blind. They share the task row's button
   design: bordered, quiet, the M3 shape morph on hover and press, dimmed
   when disabled; Publish carries the accent when it has something to publish. */
.board-view-toggle, .plan-actions button { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard), color var(--duration-short2) var(--easing-standard); }
.board-view-toggle:not(:disabled):hover, .board-view-toggle:not(:disabled):focus-visible, .plan-actions button:not(:disabled):hover, .plan-actions button:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-text-muted); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.board-view-toggle:not(:disabled):active, .plan-actions button:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.plan-actions button:disabled { opacity: 0.5; cursor: default; }
.plan-publish:not(:disabled) { border-color: var(--color-accent); color: var(--color-accent); }
/* Each action leads with its icon (epic 0025); Undo and Redo point the way
   the row reads, like the SOUL card's un-ratify chip. */
.plan-actions button > .icon { margin-inline-end: 0.35em; }
/* The board toggle leads with the view it offers (epic 0025). */
.board-view-toggle > .icon { margin-inline-end: 0.35em; }
[dir='rtl'] .plan-undo > .icon, [dir='rtl'] .plan-redo > .icon { transform: scaleX(-1); }
.board-columns { display: none; margin: 0 0 var(--space-1); font-size: var(--text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted); }
.board-column-head { display: flex; justify-content: space-between; gap: var(--space-2); padding-inline: var(--space-2); }
.board-column-count { font-variant-numeric: tabular-nums; }
/* The board's keyboard legend (epic 0026): the j/k cursor and a/d row actions
   named in one muted line above the rows. Keys wear the same mono cap the
   palette button's ⌘K does; a coarse primary pointer has no keys to press, so
   the line steps aside there. */
.board-keys { margin: 0 0 var(--space-2); font-size: var(--text-xs); color: var(--color-text-muted); }
.board-keys kbd { font: inherit; font-family: var(--font-mono); padding: 0 var(--space-1); border: 1px solid var(--color-border); border-block-end-width: 2px; border-radius: var(--shape-extra-small); background: var(--color-surface-raised); color: var(--color-text); }
@media (pointer: coarse) { .board-keys { display: none; } }
/* ROW SELECTION (epic 0026): the leading checkbox in every row's selection
   slot, the accent wash on a selected row (a border in the columns view,
   where rows are cards; the focus lock's wash is lighter and carries its
   own start bar, so the two read apart), and the "N selected" status line
   — a live region that stays in the tree while blank, so its next count is
   announced, and gives up its margin meanwhile. */
.task-select { margin: 0; accent-color: var(--color-accent); cursor: pointer; }
.task-selected { background: color-mix(in srgb, var(--color-accent) 14%, transparent); border-color: var(--color-accent); border-radius: var(--shape-extra-small); }
.board-selection { margin: 0 0 var(--space-2); font-size: var(--text-xs); font-weight: 600; color: var(--color-accent); }
.board-selection:empty { margin: 0; }
/* A row's read-only detail (epic 0026, Enter): the title is its disclosure
   button, so it takes the pointer and weighs in while open; the detail takes
   its own full line under the row's strip, the body as prose (an INBOX note
   keeps its line breaks), the id and age muted beneath. */
.task-title[role="button"] { cursor: pointer; }
.task-title[aria-expanded="true"] { font-weight: 600; }
.task-detail { flex: 1 1 100%; margin: 0 0 var(--space-1); padding-inline-start: var(--space-3); border-inline-start: 2px solid var(--color-border); }
.task-detail-body { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.task-detail-meta { margin: var(--space-1) 0 0; font-size: var(--text-xs); }
/* THE SPLIT PANE (epic 0026 slice 1, Material 3's list-detail from the
   expanded class): from lg, in the list presentation, the open row's detail
   sits in the aside right after the list. The card — a flex column at rest —
   turns into a two-column grid ONLY while the pane shows, every other child
   spanning both columns, so a board with nothing open lays out exactly as
   before; the pane sticks while the rows scroll past. Its title is the
   heading the detail lost by leaving its row. */
.task-pane { padding: var(--space-3); border: 1px solid var(--color-border); border-radius: var(--shape-small); background: var(--color-surface); }
.task-pane-title { margin: 0 0 var(--space-2); font-size: var(--text-sm); font-weight: 600; overflow-wrap: anywhere; }
.task-pane .task-detail { margin: 0; padding: 0; border: 0; }
@media (min-width: 64rem) {
  [data-board-view="list"]:has(> .task-pane:not([hidden])) { display: grid; grid-template-columns: minmax(0, 1fr) minmax(16rem, 24rem); column-gap: var(--space-4); align-items: start; }
  [data-board-view="list"]:has(> .task-pane:not([hidden])) > * { grid-column: 1 / -1; min-width: 0; }
  [data-board-view="list"]:has(> .task-pane:not([hidden])) > .tasks { grid-column: 1; }
  [data-board-view="list"]:has(> .task-pane:not([hidden])) > .task-pane { grid-column: 2; position: sticky; inset-block-start: var(--space-3); }
}
.task-history { list-style: none; margin: var(--space-1) 0 0; padding: 0; font-size: var(--text-xs); }
.task-history-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1); }
.task-history-subject { overflow-wrap: anywhere; }
/* The view header's Status, Severity and Source filters (epic 0026 slice 2): Material 3 filter
   chips over native checkboxes — a wrapping row led by its legend (floated,
   so it lays out as a row item), each chip a 2rem target with the accent wash
   the selected rows wear once checked; the note under it counts what shows.
   The Group radios (?group=) and the display options' Show fieldset (?hide=)
   after them wear the same row. A grouped list's heads take the column heads'
   type, a step of space above each group but the first. */
.board-filter, .board-group, .board-display { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-2); min-inline-size: 0; margin: 0 0 var(--space-2); padding: 0; border: 0; }
.task-group:not(:first-child) { margin-block-start: var(--space-2); }
.task-group-head { margin: 0; font-size: var(--text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted); }
.task-group-count { font-variant-numeric: tabular-nums; }
.board-filter legend, .board-group legend, .board-display legend { float: inline-start; padding: 0; font-size: var(--text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted); }
.board-filter-option { display: inline-flex; align-items: center; gap: var(--space-1); min-block-size: 2rem; padding-inline: var(--space-2); border: 1px solid var(--color-border); border-radius: var(--shape-small); font-size: var(--text-xs); cursor: pointer; }
.board-filter-option input { margin: 0; accent-color: var(--color-accent); cursor: pointer; }
.board-filter-option:has(input:checked) { background: color-mix(in srgb, var(--color-accent) 14%, transparent); border-color: var(--color-accent); }
.board-filter-note { margin: 0 0 var(--space-2); font-size: var(--text-xs); }
@media (min-width: 48rem) {
  [data-board-view="columns"] .board-columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-2); }
  [data-board-view="columns"] .tasks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-flow: row dense; gap: var(--space-2); align-items: start; max-block-size: 72vh; overflow: auto; overscroll-behavior: contain; }
  [data-board-view="columns"] .task { grid-column: 1; align-content: start; align-items: center; justify-content: flex-start; row-gap: var(--space-1); padding: var(--space-2); border: 1px solid var(--color-border); border-radius: var(--shape-small); background: var(--color-surface); }
  /* A card, not a row (operator 2026-09-13: "columns lay out oddly — part
     justified, part aligned one way"): in a narrow column the 16rem title
     basis wrapped mid-strip and the rest scattered around it. The title now
     takes its own full line under the compact control strip (handle · ↑↓ ·
     focus · status); chips and actions wrap start-aligned beneath. DOM order
     — and so keyboard and screen-reader order — is unchanged. */
  [data-board-view="columns"] .task-title { flex: 1 1 100%; }
  [data-board-view="columns"] .task[data-task-status="in_progress"], [data-board-view="columns"] .task[data-task-status="needs_approval"] { grid-column: 2; }
  [data-board-view="columns"] .task[data-task-status="done"], [data-board-view="columns"] .task[data-task-status="deferred"] { grid-column: 3; }
}
@media (min-width: 64rem) {
  [data-board-view="auto"] .board-columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-2); }
  [data-board-view="auto"] .tasks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-flow: row dense; gap: var(--space-2); align-items: start; max-block-size: 72vh; overflow: auto; overscroll-behavior: contain; }
  [data-board-view="auto"] .task { grid-column: 1; align-content: start; padding: var(--space-2); border: 1px solid var(--color-border); border-radius: var(--shape-small); background: var(--color-surface); }
  [data-board-view="auto"] .task[data-task-status="in_progress"], [data-board-view="auto"] .task[data-task-status="needs_approval"] { grid-column: 2; }
  [data-board-view="auto"] .task[data-task-status="done"], [data-board-view="auto"] .task[data-task-status="deferred"] { grid-column: 3; }
}
.task-drag-handle { cursor: grab; color: var(--color-text-muted); font-size: var(--text-sm); padding: 0 2px; user-select: none; touch-action: none; }
.task[draggable="true"]:active { cursor: grabbing; }
.task-dragging { opacity: 0.4; }
.focus-note { margin: 0 0 var(--space-2); font-size: var(--text-xs); font-weight: 600; color: var(--color-accent); }
.task-move { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 0 6px; border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.task-move:not(:disabled):hover, .task-move:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-text-muted); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.task-move:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
/* DESKTOP DENSITY (2026-09-12): thirty rows × (↑ ↓) is sixty arrows nobody is
   pressing. With a hover-capable pointer from lg a row's reorder arrows show
   on hover and on focus-within — keyboard users land on them and see them;
   screen readers never lost them (opacity, not display). Touch keeps them.
   Placed AFTER the button's own rules: the shape tests read the first
   ".task-move {" in the sheet, and that must stay the rest-state rule. */
@media (min-width: 64rem) and (hover: hover) {
  .task-move { opacity: 0; transition: opacity var(--duration-short2) var(--easing-standard); }
  .task:hover .task-move, .task:focus-within .task-move { opacity: 1; }
  /* The selection box follows the same desktop-density rule (Linear's
     leading slot): faint at rest, full on hover and focus-within, always
     once checked, and on EVERY row while any set exists so the set reads
     at a glance. Touch keeps it solid — there is no hover to reveal it. */
  .task-select { opacity: 0.35; transition: opacity var(--duration-short2) var(--easing-standard); }
  .task:hover .task-select, .task:focus-within .task-select, .task-select:checked, .tasks[data-selecting] .task-select { opacity: 1; }
}
.task-focus-btn { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 0 5px; border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; filter: grayscale(1); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.task-focus-btn.on { filter: none; border-color: var(--color-accent); background: color-mix(in srgb, var(--color-accent) 15%, transparent); }
.task-focus-btn:not(:disabled):hover, .task-focus-btn:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.task-focus-btn:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.task-done-btn { margin-inline-start: auto; font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-success); background: transparent; color: var(--color-success); white-space: nowrap; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.task-done-btn:not(:disabled):hover, .task-done-btn:not(:disabled):focus-visible { color: var(--color-accent-text); background: var(--color-success); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.task-done-btn:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.task-done-btn:disabled { opacity: 0.6; cursor: default; }
.task-approve-btn { border-color: var(--color-accent); color: var(--color-accent); }
.task-approve-btn:not(:disabled):hover, .task-approve-btn:not(:disabled):focus-visible { background: var(--color-accent); color: var(--color-accent-text); }
.task-delete-btn { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); white-space: nowrap; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.task-delete-btn:not(:disabled):hover, .task-delete-btn:not(:disabled):focus-visible { border-color: var(--color-sev-critical); color: var(--color-sev-critical); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.task-delete-btn:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.task-delete-btn:disabled { opacity: 0.6; cursor: default; }
.task-unpin-btn { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 0 5px; border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.task-unpin-btn:not(:disabled):hover, .task-unpin-btn:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-text-muted); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.task-unpin-btn:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.task-unpin-btn:disabled { opacity: 0.6; cursor: default; }
.task-add { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-3); }
.task-add label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.task-add input { flex: 1; min-width: 120px; font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.task-add button { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); position: relative; overflow: hidden; box-shadow: var(--elevation-level-1); transition: box-shadow var(--duration-short4) var(--easing-standard); }
.task-add button:disabled { opacity: 0.6; cursor: default; }
.inbox-add { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-2); margin-top: var(--space-3); }
.inbox-add label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.inbox-add textarea { width: 100%; box-sizing: border-box; font: inherit; font-size: var(--text-sm); padding: var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.inbox-add button { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); position: relative; overflow: hidden; box-shadow: var(--elevation-level-1); transition: box-shadow var(--duration-short4) var(--easing-standard); }
.inbox-add button:disabled { opacity: 0.6; cursor: default; }
.card-actions { display: flex; flex-wrap: wrap; column-gap: var(--space-2); justify-content: flex-end; margin-top: var(--space-1); }
.card-remove { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.card-remove:not(:disabled):hover, .card-remove:not(:disabled):focus-visible { color: var(--color-accent-text); background: var(--color-sev-high); border-color: var(--color-sev-high); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.card-remove:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.card-remove:disabled { opacity: 0.6; cursor: default; }
.card-remove > .icon { margin-inline-end: 0.35em; }
.soul-proposal { width: 100%; margin-bottom: var(--space-2); border: 1px solid var(--color-needs-you); border-radius: var(--shape-extra-small); padding: var(--space-2); }
/* SOUL-surface controls (COCKPIT 4/6): the same MX shape-morph + elevation
   hover/active pair the board's task buttons and the flight-log toggles
   carry. The summary and ratify button keep --color-needs-you through hover
   (magenta = needs the operator — a meaning, so it may not wash out on
   state); ratify strengthens with a translucent needs-you wash, the same
   color-mix pattern .task-focus-btn.on uses with accent, never a solid fill
   (needs-you is contrast-verified as TEXT, not as a backdrop). Rest
   declarations only gain their transition — rest-state pixels do not move. */
.soul-proposal-summary { font-size: var(--text-xs); color: var(--color-needs-you); cursor: pointer; border-radius: var(--shape-extra-small); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.soul-proposal-summary:hover, .soul-proposal-summary:focus-visible { background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.soul-proposal-summary:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.soul-proposal-summary > .icon, .soul-review-btn > .icon { margin-inline-end: 0.35em; }
.soul-proposal-text { white-space: pre-wrap; word-break: break-word; font-size: var(--text-xs); max-height: 16rem; overflow: auto; margin: var(--space-2) 0; }
.soul-proposal-row { display: flex; gap: var(--space-2); }
.soul-ratify-btn, .soul-dismiss-btn { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); background: transparent; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.soul-ratify-btn { border: 1px solid var(--color-needs-you); color: var(--color-needs-you); }
.soul-dismiss-btn { border: 1px solid var(--color-border); color: var(--color-text-muted); }
.soul-ratify-btn:not(:disabled):hover, .soul-ratify-btn:not(:disabled):focus-visible { background: color-mix(in srgb, var(--color-needs-you) 15%, transparent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.soul-dismiss-btn:not(:disabled):hover, .soul-dismiss-btn:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-text-muted); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.soul-ratify-btn:not(:disabled):active, .soul-dismiss-btn:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.soul-ratify-btn:disabled, .soul-dismiss-btn:disabled { opacity: 0.6; cursor: default; }
.soul-ratify-btn > .icon, .soul-dismiss-btn > .icon { margin-inline-end: 0.35em; }
.soul-unratify-row { width: 100%; display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: flex-end; margin-bottom: var(--space-2); }
.soul-unratify-btn { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.soul-unratify-btn:not(:disabled):hover, .soul-unratify-btn:not(:disabled):focus-visible { color: var(--color-text); border-color: var(--color-text-muted); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.soul-unratify-btn:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.soul-unratify-btn:disabled { opacity: 0.6; cursor: default; }
.soul-unratify-btn > .icon { margin-inline-end: 0.35em; }
[dir='rtl'] .soul-unratify-btn > .icon { transform: scaleX(-1); }
.soul-editor { width: 100%; margin-bottom: var(--space-2); border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); padding: var(--space-2); }
.soul-editor-summary { font-size: var(--text-xs); color: var(--color-text-muted); cursor: pointer; border-radius: var(--shape-extra-small); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.soul-editor-summary > .icon { margin-inline-end: 0.35em; }
.soul-editor-summary:hover, .soul-editor-summary:focus-visible { color: var(--color-text); background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.soul-editor-summary:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.soul-editor-form { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-2); margin-top: var(--space-2); }
.soul-editor-form label { font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.soul-editor-form textarea { width: 100%; box-sizing: border-box; font: inherit; font-size: var(--text-xs); padding: var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-text); }
.soul-editor-form button { font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); position: relative; overflow: hidden; box-shadow: var(--elevation-level-1); transition: box-shadow var(--duration-short4) var(--easing-standard); }
.soul-editor-form button:disabled { opacity: 0.6; cursor: default; }
/* Locked by default (board ap-muo35gzl-2): a dashed read-only textarea, and an
   outlined unlock toggle beside Propose edit in the textarea's own text-on-surface
   pair, its state layer tinted with the text color instead of accent-text. */
.soul-editor-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.soul-editor-form textarea[readonly] { border-style: dashed; cursor: default; }
.soul-editor-form .soul-editor-unlock { background: var(--color-surface); color: var(--color-text); border-color: var(--color-border); font-weight: 500; }
.soul-editor-form .soul-editor-unlock::after { background: var(--color-text); }
.soul-editor-form .soul-editor-unlock[aria-pressed="true"] { border-color: var(--color-accent); }
.soul-editor-unlock > .icon { margin-inline-end: 0.35em; }
.soul-editor-hint { margin: 0; font-size: var(--text-xs); color: var(--color-text-muted); }

.control-proposal { width: 100%; margin-bottom: var(--space-2); border: 1px solid var(--color-needs-you); border-radius: var(--shape-extra-small); padding: var(--space-2); }
.control-proposal-summary { font-size: var(--text-xs); color: var(--color-needs-you); }
.control-proposal-text { white-space: pre-wrap; word-break: break-word; font-size: var(--text-xs); max-height: 16rem; overflow: auto; margin: var(--space-2) 0; }
.control-proposal-row { display: flex; gap: var(--space-2); }
/* ARCHITECT confirm CTA (COCKPIT 6/6): the needs-you outline-chip twin of
   .soul-ratify-btn, which shipped with zero hover/focus/active feedback on the
   one button that authorizes a possibly destructive action. Same treatment as
   its twin — translucent needs-you wash (never a solid fill: needs-you is
   contrast-verified as TEXT, not a backdrop) + MX shape-morph + elevation on
   hover/focus-visible, pressed-flat active. Rest gains only the transition —
   rest-state pixels do not move. */
.control-proposal-confirm { font: inherit; font-size: var(--text-xs); cursor: pointer; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-needs-you); background: transparent; color: var(--color-needs-you); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.control-proposal-confirm:not(:disabled):hover, .control-proposal-confirm:not(:disabled):focus-visible { background: color-mix(in srgb, var(--color-needs-you) 15%, transparent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.control-proposal-confirm:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.control-proposal-confirm:disabled { opacity: 0.6; cursor: default; }
.control-proposal-confirm > .icon, .ask-offer-btn > .icon { margin-inline-end: 0.35em; }
.control-proposal-status { font-size: var(--text-xs); color: var(--color-text-muted); }

.detail { margin-top: var(--space-1); }
/* Project-card "Details" disclosure (COCKPIT 4/6): the same MX shape-morph +
   elevation hover/active pair .soul-editor-summary and the flight-log toggles
   carry. Rest gains only border-radius + transition — no background/border at
   rest, so rest-state pixels (and the checked-in visual baselines) do not move. */
.detail summary { cursor: pointer; font-size: var(--text-sm); color: var(--color-text-muted); border-radius: var(--shape-extra-small); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.detail summary:hover, .detail summary:focus-visible { color: var(--color-text); background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.detail summary:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.detail-body { margin-top: var(--space-2); display: flex; flex-direction: column; gap: var(--space-2); }
.detail-h { margin: var(--space-2) 0 0; font-size: var(--text-xs); text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-text-muted); font-weight: 600; }
/* One patchable subsection (heading + content) inside .detail-body — see
   updateDetailPanel in shell.ts. Same nested flex/gap as .detail-body so
   wrapping a heading with its content changes nothing visually. */
.detail-section { display: flex; flex-direction: column; gap: var(--space-2); }
.facts { display: grid; grid-template-columns: auto 1fr; gap: 2px var(--space-3); margin: 0; font-size: var(--text-xs); }
.facts dt { color: var(--color-text-muted); }
.facts dd { margin: 0; font-family: var(--font-mono); }
.langbar { display: flex; gap: 2px; height: 6px; border-radius: var(--radius-sm); overflow: hidden; }
.langseg { min-width: 3px; background: var(--color-accent); }
.legend { margin: 0; padding-inline-start: var(--space-4); font-size: var(--text-xs); color: var(--color-text-muted); }
.flightlog { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: var(--text-xs); max-height: 32rem; overflow-y: auto; }
.flight { display: flex; flex-direction: column; gap: 0; }
/* Flight-log toggles (COCKPIT 4/6): the same MX shape-morph + elevation
   hover/active pair the phase-rail segments, board buttons, and fly-bar CTAs
   carry. Rest radius swaps --radius-md for --shape-small (both 8px) so the
   state tokens pair with their own rest value — rest-state pixels do not
   move. The .flight-open rule stays AFTER the hover pair so an open row
   keeps its accent border through hover/press.
   The row head is a flex container, not a <button> (board ap-muq3t2m5-0,
   the .firing-toggle fix's twin): HTML's button content model forbids
   tabindex descendants, and the row's roving fields each carry one. The
   disclosure control is the .flight-item button inside it, so the row's
   focus chrome keys off :has(:focus-visible) and its pressed state off
   the headline's own :active. */
.flight-head { display: flex; align-items: center; gap: var(--space-2); width: 100%; border: 1px solid transparent; border-radius: var(--shape-small); padding: 3px var(--space-2); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.flight-head:hover, .flight-head:has(:focus-visible) { border-color: var(--color-border); background: var(--color-surface-raised); border-radius: var(--shape-small-hover); box-shadow: var(--elevation-level-1); }
.flight-head:has(.flight-item:active) { border-radius: var(--shape-small-pressed); box-shadow: none; }
.flight-open .flight-head { border-color: var(--color-accent); }
.flight-dot { width: 8px; height: 8px; border-radius: var(--radius-full); flex: none; }
/* Flight-row hierarchy (COCKPIT 4/6): the same content-over-chrome pair the
   firing rows carry (.firing-toggle muted, .firing-headline full) — the
   headline is the content, explicit at full strength; cost/turns/ago are
   chrome and read muted like .flight-sha already did. */
.flight-item { font-size: var(--text-sm); color: var(--color-text); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1 1 auto; }
/* A row head's headline is a real <button> reset to read as the row's text:
   no chrome of its own, stretched to the row's full height so the whole
   headline band stays the click target (the global button floor keeps it
   ≥ 24px tall). Size, color and the group row's weight come from the
   .flight-item rules around it — this sets neither. */
.flight-head > .flight-item { align-self: stretch; margin: 0; padding: 0; border: 0; background: none; font-family: inherit; line-height: inherit; text-align: start; cursor: pointer; }
.flight-slice-chip { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-accent); border-color: var(--color-accent); }
.flight-autoformat-chip { flex: none; }
.flight-guard-chip { flex: none; }
.flight-review-chip { flex: none; }
.flight-group .flight-item { font-weight: 600; }
.flight-group-members { list-style: none; margin-block: 2px var(--space-2); margin-inline: var(--space-4) 0; padding-inline-start: var(--space-3); display: flex; flex-direction: column; gap: 2px; border-inline-start: 2px solid var(--color-border); }
.flight-group-member { display: flex; align-items: center; gap: var(--space-2); padding: 2px var(--space-2); font-size: var(--text-xs); }
.flight-group-member .flight-item { font-size: var(--text-xs); opacity: 0.85; }
.flight-detail { margin-block: 2px var(--space-2); margin-inline: var(--space-4) 0; padding: var(--space-2) var(--space-3); border-inline-start: 2px solid var(--color-accent); }
.flight-detail-title { margin: 0 0 var(--space-1); font-size: var(--text-sm); }
.flight-detail p { margin: 0 0 2px; font-size: var(--text-xs); }
.flight-more { font: inherit; font-size: var(--text-xs); font-variant-numeric: tabular-nums; cursor: pointer; margin-top: var(--space-1); padding: 2px var(--space-3); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: none; color: var(--color-text-muted); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.flight-more:hover, .flight-more:focus-visible { border-color: var(--color-accent); color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.flight-more:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.flight-verdict { padding: 0 6px; border-radius: var(--radius-full); font-size: var(--text-xs); }
.flight-shipped { color: var(--color-accent-text); background: var(--color-success); }
.flight-reverted { color: var(--color-accent-text); background: var(--color-sev-high); }
.flight-no { color: var(--color-text-muted); border: 1px solid var(--color-border); }
.flight-dot.flight-no { background: var(--color-border); border: 0; }
/* NOOP→VERDICT (lever 6): a no-commit firing that still named a verdict via
   PROPOSALS reads as real information, not the same waste as a silent
   no-commit — distinct accent color instead of collapsing into .flight-no. */
.flight-verdict-carrying { color: var(--color-accent-text); background: var(--color-accent); }
.flight-turn-capped, .flight-timed-out, .flight-errored { color: var(--color-accent-text); background: var(--color-sev-high); }
.flight-unverified, .flight-unchecked, .flight-checkpointed { color: var(--color-accent-text); background: var(--color-sev-medium); }
.flight-reason { font-style: italic; }
.flight-sha { font-family: var(--font-mono); color: var(--color-text-muted); }
.flight-cost { font-family: var(--font-mono); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
/* Cost semantics v3 (epic 0013): the real, subscription-apportioned cost sits
   next to (never replaces) the list-price .flight-cost figure — smaller and
   italic marks it as the secondary, derived number. */
.flight-real-cost { font-family: var(--font-mono); font-size: var(--text-xs); font-style: italic; color: var(--color-text-muted); opacity: 0.75; font-variant-numeric: tabular-nums; }
.flight-turns { font-family: var(--font-mono); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.flight-ago { margin-inline-start: auto; color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
.metrics { display: flex; flex-direction: column; gap: var(--space-2); }
.model-mix { display: flex; align-items: baseline; gap: var(--space-2); flex-wrap: wrap; }
.chip-model { font-family: var(--font-mono); }
.spark { width: 100%; height: 34px; display: block; }
.spark-shipped { fill: var(--color-success); }
.spark-reverted, .spark-turn-capped, .spark-timed-out, .spark-errored { fill: var(--color-sev-high); }
.spark-unverified, .spark-unchecked, .spark-checkpointed { fill: var(--color-sev-medium); }
.spark-no { fill: var(--color-border); }
.spark-verdict-carrying { fill: var(--color-accent); }
.spark-bar { cursor: pointer; }
.spark-bar:hover, .spark-bar:focus-visible { stroke: var(--color-accent); stroke-width: 2px; }
/* FLIGHT TIMELINE strip: same verdict-color rects as .spark, but width (not
   height) encodes each firing's relative duration across the whole flight. */
.timeline-strip { width: 100%; height: 14px; display: block; margin-top: var(--space-2); }
/* Per-firing PROGRESS bar (live worker card): elapsed vs. this project's own
   average firing duration — a single fill, unlike .gauge's multi-segment
   composition. .live-progress-over recolors the fill when a firing is
   running longer than its own history, an informational cue, not an alarm.
   The fill animates scaleX, not width (compositor-only motion contract);
   width-based growth followed inline-start for free, a transform needs the
   :dir(rtl) origin flip to keep it. */
.live-progress { width: 100%; height: 6px; border-radius: var(--radius-sm); background: var(--color-border); overflow: hidden; margin-top: 4px; }
.live-progress-fill, .fly-progress-fill { height: 100%; background: var(--color-accent); border-radius: var(--radius-sm); transform: scaleX(0); transform-origin: left; transition: transform var(--duration-normal) var(--ease); }
.live-progress-fill:dir(rtl), .fly-progress-fill:dir(rtl) { transform-origin: right; }
.live-progress-over .live-progress-fill { background: var(--color-sev-medium); }
/* THE STRAP: a flight is a piece of goggle strap, sewn as it flies. Each
   firing is one part of it (--firings of them, --flown behind us): a flown
   part has its thread, a part still ahead has only the holes, and the one in
   the air is lit. The thread is the fill under a mask of stitches, so it can
   scale without stretching them; the mask sits on .fly-seam and not on the
   bar, which would lose its focus ring to it. A flight with a dollar total has
   no known number of parts: one plain strap. */
.fly-progress { --firings: 1; position: relative; height: 1.25rem; margin-top: var(--space-1); overflow: hidden; border-radius: var(--shape-extra-small); background: repeating-linear-gradient(90deg, transparent 0 calc(100% / var(--firings) - 1px), var(--color-border-strong) 0 calc(100% / var(--firings))) var(--color-surface-sunken); }
.fly-progress[data-firings]::before { content: ""; position: absolute; inset-block: 0; inset-inline-start: calc(100% * var(--flown) / var(--firings)); inline-size: calc(100% / var(--firings)); background: color-mix(in srgb, var(--color-accent) 24%, transparent); }
.fly-seam { --stitch: repeating-linear-gradient(90deg, var(--color-text) 0 10px, transparent 10px 15px); position: absolute; inset-block: 3px; inset-inline: 2px; background: repeating-linear-gradient(90deg, transparent 0 3px, var(--color-border-strong) 3px 7px, transparent 7px 15px); mask: var(--stitch) top / 100% 3px no-repeat, var(--stitch) bottom / 100% 3px no-repeat; }
.fly-seam .fly-progress-fill { border-radius: 0; }
/* Shared tooltip primitive: any [data-tip] element gets a focus ring + the
   same hover/focus tooltip as the spark bars (see showTip/hideTip below). */
[data-tip]:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 1px; }
.spark-tip { position: fixed; z-index: 60; max-width: 240px; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface-raised); color: var(--color-text); font-size: var(--text-xs); line-height: 1.4; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.3); pointer-events: none; overflow-wrap: anywhere; }
.spark-tip-title { display: block; margin-bottom: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.spark-tip-meta { font-family: var(--font-mono); color: var(--color-text-muted); }
/* LAYOUT STABILITY LAW (epic 0018 "calm cockpit" slice 1): a live firing's
   tool-call feed grows one entry per act with no cap — left unbounded it
   pushes every sibling section down the page on every tick. Scroll inside
   the region instead of reflowing the page under it. */
.activity { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: var(--text-xs); max-height: 24rem; overflow-y: auto; }
.act { display: flex; gap: var(--space-2); align-items: center; min-width: 0; }
.act-tool { font-weight: 600; padding: 0 5px; border-radius: var(--radius-sm); border: 1px solid var(--color-border); white-space: nowrap; }
.act-command { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }
.act-file { color: var(--color-sev-low); border-color: var(--color-sev-low); }
.act-search { color: var(--color-sev-medium); border-color: var(--color-sev-medium); }
.act-target { font-family: var(--font-mono); color: var(--color-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* The vendored icon (epic 0025 law 1) keeps the 14px box the hand-authored
   glyph had, so .act-reason/.act-meta's 22px indent still clears it; its
   stroke comes from iconEl()'s attributes like every other icon. */
.act-icon { inline-size: 14px; block-size: 14px; flex: none; color: var(--color-text-muted); }
.act-sentence { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.act-wrap-row { display: flex; flex-direction: column; gap: 2px; }
.act-reason { margin: 0; padding-inline-start: 22px; font-style: italic; white-space: normal; }
.act-meta { margin: 0; padding-inline-start: 22px; font-family: var(--font-mono); font-size: 0.85em; }
.act-wrap { display: flex; flex-direction: column; gap: var(--space-2); }
.phaserail { display: flex; align-items: center; gap: 4px; }
/* Phase-rail segments (COCKPIT 4/6): the same MX shape-morph + elevation
   hover/active pair the board's .task-move/.task-focus-btn buttons and the
   fly-bar CTAs already carry. Rest radius swaps --radius-sm for
   --shape-extra-small so the hover/pressed shape tokens pair with their own
   rest value — both are 4px, so rest-state pixels (and the checked-in visual
   baselines) do not move. The [aria-expanded="true"] rule stays LAST so an
   expanded segment keeps its inset accent indicator through hover/press. */
.phase { display: flex; flex-direction: column; align-items: center; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); color: var(--color-text-muted); min-width: 46px; background: none; font: inherit; cursor: pointer; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.phase:hover, .phase:focus-visible { border-color: var(--color-accent); color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.phase:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.phase[aria-expanded="true"] { border-color: var(--color-accent); color: var(--color-text); box-shadow: inset 0 -2px 0 var(--color-accent); }
.phase-detail { margin-top: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px dashed var(--color-border); border-radius: var(--radius-md); }
.phase-detail-title { margin: 0 0 var(--space-1); font-size: var(--text-xs); font-variant-numeric: tabular-nums; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-text-muted); }
.phase-acts { max-height: 14rem; overflow-y: auto; }
.phase-on { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }
.phase-name { display: inline-flex; align-items: center; gap: 3px; text-transform: uppercase; letter-spacing: 0.04em; font-size: 9px; }
/* Epic 0025: each segment's word leads with its live phase pill's icon. */
.phase-name > .icon { inline-size: 1.25em; block-size: 1.25em; }
.phase-count { font-weight: 700; font-variant-numeric: tabular-nums; font-size: var(--text-sm); color: var(--color-text); }
.phase-on .phase-count { color: var(--color-accent-text); }
.phase-arrow { display: flex; color: var(--color-text-muted); }
/* Epic 0025: the separators draw the vendored chevron-right; under dir=rtl the
   rail runs right to left, so it mirrors like the plan chain's arrows. */
[dir='rtl'] .phase-arrow > .icon { transform: scaleX(-1); }
.flightmap { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px; }
.fnode { display: inline-flex; align-items: center; gap: 4px; font-family: var(--font-mono); font-size: var(--text-xs); padding: 2px var(--space-2); border-radius: var(--radius-sm); border: 1px solid var(--color-border); color: var(--color-text-muted); max-width: 100%; }
.fnode-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnode-count { font-weight: 700; font-variant-numeric: tabular-nums; }
.fnode-do { color: var(--color-sev-low); border-color: var(--color-sev-low); }
.fnode-gate { color: var(--color-sev-medium); border-color: var(--color-sev-medium); }
.fnode-commit { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }
/* LAYOUT STABILITY LAW (epic 0018 "calm cockpit" slice 1): the per-firing
   trace grows one row per firing across the whole flight with no cap —
   scroll inside the list instead of reflowing the page under it. */
.firing-timeline { display: flex; flex-direction: column; gap: 4px; max-height: 32rem; overflow-y: auto; }
/* The row is a flex container, not a <button> (board ap-mupzhat7-0): HTML's
   button content model forbids tabindex descendants, and the row's roving
   fields each carry one. The disclosure control is the .firing-headline
   button inside it, so the row's focus chrome keys off :has(:focus-visible)
   and its open state off .firing-open rather than its own aria-expanded.
   A click anywhere on the row forwards to that button (firing-timeline.ts
   firingRowToggleFor), so the row keeps the pointer cursor its hover chrome
   already promises. */
.firing-toggle { display: flex; align-items: center; gap: var(--space-2); width: 100%; text-align: start; padding: 3px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: none; font: inherit; font-size: var(--text-xs); color: var(--color-text-muted); cursor: pointer; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.firing-toggle:hover, .firing-toggle:has(:focus-visible) { border-color: var(--color-accent); color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.firing-toggle:has(.firing-headline:active) { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.firing-toggle.firing-open { border-color: var(--color-accent); color: var(--color-text); }
/* A real <button> reset to read as the row's headline text: no chrome of
   its own, stretched to the row's full height so the whole headline band
   stays the click target (the global button floor keeps it ≥ 24px tall). */
.firing-headline { align-self: stretch; margin: 0; padding: 0; border: 0; background: none; font: inherit; font-family: var(--font-mono); color: var(--color-text); text-align: start; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1 1 auto; }
.firing-count { font-variant-numeric: tabular-nums; }
.firing-ago { margin-inline-start: auto; font-variant-numeric: tabular-nums; }
.firing-detail { margin-block: 0 var(--space-2); margin-inline-start: var(--space-3); padding-inline-start: var(--space-3); border-inline-start: 2px solid var(--color-border); }
.diff-toggle, .version-restore-btn { display: inline-flex; align-items: center; margin-block: 0 var(--space-2); margin-inline-start: var(--space-3); padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: none; font: inherit; font-size: var(--text-xs); color: var(--color-text-muted); cursor: pointer; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.diff-toggle:hover, .diff-toggle:focus-visible, .version-restore-btn:hover:not(:disabled), .version-restore-btn:focus-visible:not(:disabled) { border-color: var(--color-accent); color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.diff-toggle:active, .version-restore-btn:active:not(:disabled) { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.diff-toggle[aria-expanded="true"] { border-color: var(--color-accent); color: var(--color-text); }
.diff-toggle > .icon, .version-restore-btn > .icon { margin-inline-end: 0.35em; }
.version-restore-btn:disabled { opacity: 0.4; cursor: default; }
.firing-diff { margin-block: 0 var(--space-2); margin-inline-start: var(--space-3); padding: var(--space-2); border-inline-start: 2px solid var(--color-border); background: var(--color-surface-raised); font-family: var(--font-mono); font-size: var(--text-xs); overflow-x: auto; white-space: pre; }
.firing-diff-empty { margin-block: 0 var(--space-2); margin-inline-start: var(--space-3); }
.firing-review { margin-block: 0 var(--space-2); font-size: var(--text-xs); }
.firing-review-head { margin-block: 0 var(--space-1); margin-inline-start: var(--space-3); }
.firing-review ul { list-style: none; display: flex; flex-direction: column; gap: 3px; }
.firing-review li { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); overflow-wrap: anywhere; }
/* Designed loading state (COCKPIT 5/6): the "Loading full trace…"/"Loading
   diff…" indicators shipped as bare .muted text with no rule — an undesigned
   loading state that read like any other muted caption. They now share their
   firing-replay siblings' indentation and breathe via the shared live-pulse
   opacity animation so the panel reads as ACTIVELY fetching; the global
   prefers-reduced-motion block (below) collapses that breath to static. */
.firing-trace-loading { margin-block: 0 var(--space-2); margin-inline-start: var(--space-3); animation: live-pulse 1.6s ease-in-out infinite; }
.diff-add { color: var(--color-success); }
.diff-remove { color: var(--color-sev-high); }
.diff-hunk, .diff-meta { color: var(--color-text-muted); }
.diff-file { color: var(--color-text-muted); font-weight: 700; }
.diff-context { color: var(--color-text); }
.firing-replay-single { border-inline-start-color: var(--color-accent); }
.replay-nav { display: flex; align-items: center; gap: var(--space-2); margin-block: 0 var(--space-2); margin-inline-start: var(--space-3); }
/* Replay prev/next (COCKPIT 4/6): the same MX shape-morph + elevation
   hover/active pair their flight-log siblings .firing-toggle and .diff-toggle
   carry, guarded by :not(:disabled) — replay pins prev/next disabled at the
   ends of the firing list. */
.replay-nav-btn { display: inline-flex; align-items: center; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: none; font: inherit; font-size: var(--text-xs); color: var(--color-text-muted); cursor: pointer; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.replay-nav-btn:hover:not(:disabled), .replay-nav-btn:focus-visible:not(:disabled) { border-color: var(--color-accent); color: var(--color-text); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.replay-nav-btn:active:not(:disabled) { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.replay-nav-btn:disabled { opacity: 0.4; cursor: default; }
/* Epic 0025: Prev leads with a chevron and Next trails one, in place of the
   ‹ › the labels used to carry; under dir=rtl both mirror, the back link's
   rule for a directional icon. */
.replay-nav-btn > .icon:first-child { margin-inline-end: 0.25em; }
.replay-nav-btn > .icon:last-child { margin-inline-start: 0.25em; }
[dir='rtl'] .replay-nav-btn > .icon { transform: scaleX(-1); }
.replay-nav-label { font-size: var(--text-xs); color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
/* Replay exit (COCKPIT 4/6): a link-style tertiary control, so its MX pair is
   the surface-raise treatment .detail summary and .soul-editor-summary carry
   (borderless text controls raise a surface instead of recoloring a border),
   with the same shape-morph + elevation hover/active as its .replay-nav-btn
   siblings. Never disabled, so no :not(:disabled) guard. */
.replay-nav-exit { display: inline-flex; align-items: center; margin-inline-start: auto; padding: 2px var(--space-2); border-radius: var(--shape-extra-small); border: none; background: none; font: inherit; font-size: var(--text-xs); color: var(--color-text-muted); cursor: pointer; text-decoration: underline; transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.replay-nav-exit:hover, .replay-nav-exit:focus-visible { color: var(--color-text); background: var(--color-surface-raised); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.replay-nav-exit:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.replay-nav-exit > .icon { margin-inline-end: 0.35em; }

.live-worker { display: flex; flex-direction: column; gap: 4px; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-accent); border-radius: var(--radius-md); background: var(--color-surface-raised); box-shadow: var(--elevation-level-1); }
.live-worker-head { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2); }
.live-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--color-accent); flex-shrink: 0; animation: live-pulse 1.6s ease-in-out infinite; }
@keyframes live-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.live-worker-label { font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--color-accent); }
.live-worker-narrator { margin: 0; font-size: var(--text-sm); color: var(--color-text); min-width: 0; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
.live-worker-line { margin: 0; font-size: var(--text-xs); display: flex; gap: var(--space-2); align-items: baseline; flex-wrap: wrap; }
.live-worker-guess { color: var(--color-text-muted); font-style: italic; }
.live-worker-count, .live-worker-turns { margin: 0; font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.live-phase-do { color: var(--color-sev-low); border-color: var(--color-sev-low); }
.live-phase-gate { color: var(--color-sev-medium); border-color: var(--color-sev-medium); }
.live-phase-commit { color: var(--color-accent-text); background: var(--color-accent); border-color: var(--color-accent); }

/* EPIC 0018 "calm cockpit" slice 2, many-lanes view (board web-mtq03uzp-hubr6g):
   one compact .lane-card per concurrent lane, replacing the single
   .live-worker card once >1 lane is live (shell.ts's laneGridCard()).
   STABILITY LAW: bounded max-height + inner scroll — a busy fleet growing
   past a few lanes scrolls INSIDE the grid, never reflows the page under it. */
.lane-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); gap: var(--space-2); max-height: 32rem; overflow-y: auto; }
.lane-card { display: flex; flex-direction: column; gap: 4px; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-accent); border-radius: var(--radius-md); background: var(--color-surface-raised); box-shadow: var(--elevation-level-1); }

.office-map-wrap { margin: var(--space-2) 0; }
.office-map { width: 100%; max-width: 320px; height: auto; display: block; }
.office-zone { fill: var(--color-surface); stroke: var(--color-border); stroke-width: 1; }
.office-zone-active { fill: var(--color-accent); stroke: var(--color-accent); }
.office-zone-label { font-size: 8px; letter-spacing: 0.04em; text-transform: uppercase; fill: var(--color-text-muted); font-family: var(--font-sans); }
/* The name stands under the zone, on the card, so it takes the accent itself. */
.office-zone-label-active { fill: var(--color-accent); font-weight: 700; }
/* Each zone's phase icon (epic 0025 slice 3): sized in the map's user units
   past the generic .icon rule's 1em, muted on a plain zone and drawn in the
   on-accent tone inside the lit zone's accent fill. Pointer events fall
   through to the zone rect, which carries the tip. */
.office-map .office-zone-icon { inline-size: 12px; block-size: 12px; color: var(--color-text-muted); pointer-events: none; }
.office-map .office-zone-icon-active { color: var(--color-accent-text); }
.office-dot { fill: var(--color-accent); stroke: var(--color-surface); stroke-width: 1.5; }
.office-dot-idle { fill: var(--color-text-muted); opacity: 0.6; }
.office-satellite { fill: var(--color-accent); opacity: 0.55; stroke: var(--color-surface); stroke-width: 1; }

.empty { grid-column: 1 / -1; text-align: center; padding: var(--space-6) var(--space-4); color: var(--color-text-muted); }
.empty h2 { margin: 0 0 var(--space-2); color: var(--color-text); }
.empty .cmd { display: inline-block; margin-top: var(--space-3); font-family: var(--font-mono); background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: var(--space-2) var(--space-3); }
.hint { padding: 0 var(--space-5) var(--space-5); color: var(--color-text-muted); font-size: var(--text-sm); }

/* Accessibility: keyboard skip-link, visible focus, respect reduced motion. */
.skip-link {
  position: absolute; inset-inline-start: var(--space-3); top: var(--space-2); z-index: 100;
  background: var(--color-accent); color: var(--color-accent-text);
  padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm);
}
.skip-link:not(:focus) { inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; padding: 0; }
:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
main:focus { outline: none; }
/* THE ASK SHEET (epic 0026 slice 3, web/features/ask-sheet.ts): the one
   floating action button of the page, bottom trailing above the phone nav
   (56px, the accent); the sheet slides in beside the page from lg and rises
   as a bottom sheet below it. Non-modal: the page stays live beneath. */
.ask-fab { position: fixed; inset-block-end: calc(var(--shell-nav-size) + var(--space-3) + env(safe-area-inset-bottom)); inset-inline-end: var(--space-3); z-index: 60; display: inline-flex; align-items: center; justify-content: center; inline-size: 3.5rem; block-size: 3.5rem; border-radius: var(--shape-large, 1rem); border: 0; background: var(--color-accent); color: var(--color-accent-text); cursor: pointer; box-shadow: var(--elevation-level-3, var(--elevation-level-2)); transition: transform var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard), border-radius var(--duration-short2) var(--easing-standard); }
.ask-fab:hover, .ask-fab:focus-visible { transform: translateY(-2px); border-radius: var(--shape-large-hover, 1.25rem); }
.ask-fab:active { transform: translateY(0); box-shadow: var(--elevation-level-1); }
.ask-fab[aria-expanded="true"] { background: var(--color-surface-raised); color: var(--color-accent); border: 1px solid var(--color-accent); }
.ask-fab > .icon { inline-size: 1.5rem; block-size: 1.5rem; }
.ask-sheet { position: fixed; inset-inline: 0; inset-block-end: 0; z-index: 55; display: grid; grid-template-rows: auto 1fr auto; max-block-size: 70vh; background: var(--color-surface-raised); border-block-start: 1px solid var(--color-border); border-start-start-radius: var(--shape-large, 1rem); border-start-end-radius: var(--shape-large, 1rem); box-shadow: var(--elevation-level-3, var(--elevation-level-2)); padding-block-end: calc(var(--shell-nav-size) + env(safe-area-inset-bottom)); }
.ask-sheet[hidden] { display: none; }
.ask-sheet-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-block-end: 1px solid var(--color-border); }
.ask-sheet-title { margin: 0; font-size: var(--text-base); }
.ask-sheet-close { display: inline-flex; align-items: center; justify-content: center; inline-size: 2.5rem; block-size: 2.5rem; border-radius: var(--radius-full); border: 1px solid transparent; background: transparent; color: var(--color-text-muted); cursor: pointer; }
.ask-sheet-close:hover, .ask-sheet-close:focus-visible { color: var(--color-text); border-color: var(--color-border); }
.ask-sheet-close > .icon { inline-size: 1.25rem; block-size: 1.25rem; }
.ask-sheet-body { overflow: auto; overscroll-behavior: contain; padding: var(--space-3) var(--space-4); }
/* The composer sits at the bottom, like every chat (operator, 2026-09-13): the
   form moves into the foot while the sheet is open, answers stack above it. */
.ask-sheet-foot { padding: var(--space-3) var(--space-4); border-block-start: 1px solid var(--color-border); background: var(--color-surface-raised); }
.ask-sheet-foot:empty { display: none; }
/* The moved section drops its card chrome inside the sheet: the sheet is the surface. */
.ask-sheet-body > .searchbar { margin: 0; padding: 0; border: 0; box-shadow: none; background: transparent; }
@media (min-width: 64rem) {
  .ask-sheet { inset-inline: auto 0; inset-block: 0; inline-size: min(28rem, 100vw); max-block-size: none; border-block-start: 0; border-inline-start: 1px solid var(--color-border); border-radius: 0; padding-block-end: 0; }
  .ask-fab { inset-block-end: var(--space-4); }
  html[data-ask-sheet="open"] .ask-fab { inset-inline-end: calc(min(28rem, 100vw) + var(--space-3)); }
}
/* Other floating controls step up out of the button's way. */
html[data-ask-sheet="open"] .ritual-pill, .ritual-pill { inset-block-end: calc(var(--shell-nav-size) + var(--space-3) + 4rem + env(safe-area-inset-bottom)); }
@media (min-width: 64rem) { .ritual-pill { inset-block-end: calc(var(--space-4) + 4rem); } }
/* THE TERMINAL HUD (epic 0029 slice 3, web/features/prefs.ts): "free to play"
   under the terminal theme only, and only while not dismissed — the same
   "attribute on <html>, no attribute at default" law the rest of this
   preference set follows (data-hud="hidden" once dismissed). Bottom
   inline-start, the mirror of the Ask FAB's inline-end corner, so the two
   floating controls never collide. */
.terminal-hud { display: none; }
html[data-theme="terminal"]:not([data-hud="hidden"]) .terminal-hud {
  position: fixed; z-index: 60; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3);
  inset-block-end: calc(var(--shell-nav-size) + var(--space-3) + env(safe-area-inset-bottom));
  inset-inline-start: var(--space-3); max-inline-size: calc(100vw - var(--space-6));
  padding: var(--space-2) var(--space-3); border-radius: var(--shape-large, 1rem);
  background: var(--color-surface-raised); border: 1px solid var(--color-border-strong);
  box-shadow: var(--elevation-level-3, var(--elevation-level-2));
}
@media (min-width: 64rem) { html[data-theme="terminal"]:not([data-hud="hidden"]) .terminal-hud { inset-block-end: var(--space-4); } }
.terminal-hud-label { margin: 0; font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.terminal-hud-close { display: inline-flex; align-items: center; justify-content: center; inline-size: 2rem; block-size: 2rem; border-radius: var(--radius-full); border: 1px solid transparent; background: transparent; color: var(--color-text-muted); cursor: pointer; }
.terminal-hud-close:hover, .terminal-hud-close:focus-visible { color: var(--color-text); border-color: var(--color-border); }
.terminal-hud-close > .icon { inline-size: 1.125rem; block-size: 1.125rem; }
/* The effects themselves — decorative only, gated on the same two rows the
   HUD's buttons write (data-scanlines, data-glow), terminal theme only, and
   inert to pointer/selection so they never sit between a click and its
   target. Scanlines paint on the viewport, not the HUD card, so the whole
   cockpit gets the phosphor texture, not just the control that toggled it. */
html[data-theme="terminal"][data-scanlines="on"] body { position: relative; }
html[data-theme="terminal"][data-scanlines="on"] body::after {
  content: ""; position: fixed; inset: 0; z-index: 90; pointer-events: none;
  background: repeating-linear-gradient(to bottom, color-mix(in srgb, var(--color-text) 8%, transparent) 0, color-mix(in srgb, var(--color-text) 8%, transparent) 1px, transparent 1px, transparent 3px);
}
html[data-theme="terminal"][data-glow="on"] .brand, html[data-theme="terminal"][data-glow="on"] .terminal-hud-label { text-shadow: 0 0 6px color-mix(in srgb, var(--color-accent) 65%, transparent); }
@media (prefers-contrast: more) { html[data-theme="terminal"][data-scanlines="on"] body::after { display: none; } }
/* BUSY STATES (2026-09-13, web/features/busy.ts): the ritual scrim. One modal
   over a glass field while an outward write runs; the card carries a spinner,
   the elapsed clock, the note, a progress bar (determinate for the landing's
   real gate steps, a sweep otherwise), the step list and the one escape:
   Minimize. Minimized, a corner pill keeps the clock and the "writes paused"
   word; every other write button dims and refuses with a spoken reason. */
.ritual-scrim { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: var(--space-4); background: color-mix(in srgb, var(--color-surface) 58%, transparent); -webkit-backdrop-filter: blur(10px) saturate(120%); backdrop-filter: blur(10px) saturate(120%); }
.ritual-scrim[hidden] { display: none; }
@media (prefers-reduced-transparency: reduce) { .ritual-scrim { background: var(--color-surface); -webkit-backdrop-filter: none; backdrop-filter: none; } }
.ritual-card { inline-size: min(100%, 34rem); display: grid; gap: var(--space-3); padding: var(--space-4) var(--space-5); background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-2); }
.ritual-head { display: flex; align-items: center; gap: var(--space-3); }
.ritual-title { flex: 1 1 auto; margin: 0; font-size: var(--text-base); }
.ritual-clock, .ritual-pill-clock { font-variant-numeric: tabular-nums; color: var(--color-text-muted); font-size: var(--text-sm); }
.ritual-spinner, .ritual-pill-dot { flex: none; inline-size: 1.125rem; block-size: 1.125rem; border-radius: 50%; border: 2px solid var(--color-border-strong); border-inline-start-color: var(--color-accent); animation: ritual-spin 900ms linear infinite; }
.ritual-pill-dot { inline-size: 0.75rem; block-size: 0.75rem; }
[data-ritual-state="done"] .ritual-spinner, [data-ritual-state="done"] .ritual-pill-dot { animation: none; border-color: var(--color-success); }
[data-ritual-state="failed"] .ritual-spinner, [data-ritual-state="failed"] .ritual-pill-dot { animation: none; border-color: var(--color-sev-high); }
@keyframes ritual-spin { to { transform: rotate(360deg); } }
.ritual-note { margin: 0; font-size: var(--text-sm); color: var(--color-text); }
.ritual-progress { position: relative; block-size: 6px; border-radius: var(--radius-full); background: var(--color-surface-sunken); overflow: hidden; }
.ritual-progress-fill { position: absolute; inset-block: 0; inset-inline-start: 0; inline-size: 0; border-radius: inherit; background: var(--color-accent); transition: inline-size var(--duration-medium2) var(--easing-standard); }
/* The sweep rides transform only (compositor-composited, never layout): the
   fill starts off the start edge and travels the track's width plus its own. */
.ritual-progress[data-indeterminate] .ritual-progress-fill { inline-size: 32%; inset-inline-start: 0; animation: ritual-sweep 1.5s var(--easing-standard) infinite; }
@keyframes ritual-sweep { from { transform: translateX(-100%); } to { transform: translateX(312.5%); } }
[dir="rtl"] .ritual-progress[data-indeterminate] .ritual-progress-fill { animation-name: ritual-sweep-rtl; }
@keyframes ritual-sweep-rtl { from { transform: translateX(100%); } to { transform: translateX(-312.5%); } }
[data-ritual-state="failed"] .ritual-progress-fill { background: var(--color-sev-high); }
[data-ritual-state="done"] .ritual-progress-fill { background: var(--color-success); }
.ritual-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-family: var(--font-mono); font-size: var(--text-xs); }
.ritual-steps:empty { display: none; }
.ritual-step { display: flex; justify-content: space-between; gap: var(--space-3); color: var(--color-text-muted); }
/* Epic 0025: each step leads with a circle-family icon (busy.ts), not a
   ::before glyph. A one-line-tall box centres it on a wrapped label's first line. */
.ritual-step > .icon { block-size: 1lh; }
.ritual-step[data-state="running"] { color: var(--color-text); }
.ritual-step[data-state="pass"] { color: var(--color-success); }
.ritual-step[data-state="fail"] { color: var(--color-sev-high); }
.ritual-step-label { flex: 1 1 auto; min-inline-size: 0; overflow-wrap: anywhere; }
.ritual-warning { margin: 0; font-size: var(--text-xs); color: var(--color-text-muted); }
.ritual-warning:empty { display: none; }
.ritual-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); justify-content: flex-end; }
.ritual-minimize { font: inherit; font-size: var(--text-sm); cursor: pointer; min-block-size: 2.25rem; padding: var(--space-1) var(--space-4); border-radius: var(--shape-extra-small); border: 1px solid var(--color-border); background: transparent; color: var(--color-text); transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard); }
.ritual-minimize:hover, .ritual-minimize:focus-visible { border-color: var(--color-accent); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.ritual-minimize:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.ritual-minimize > .icon { margin-inline-end: 0.35em; }
.ritual-pill { position: fixed; inset-block-end: calc(var(--shell-nav-size) + var(--space-3) + env(safe-area-inset-bottom)); inset-inline-end: var(--space-3); z-index: 70; display: flex; align-items: center; gap: var(--space-2); min-block-size: 2.75rem; padding: var(--space-2) var(--space-4); border-radius: var(--radius-full); border: 1px solid var(--color-border); color: var(--color-text); font: inherit; font-size: var(--text-sm); cursor: pointer; background: color-mix(in srgb, var(--color-surface-raised) 84%, transparent); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: var(--elevation-level-2); }
.ritual-pill[hidden] { display: none; }
.ritual-pill:hover, .ritual-pill:focus-visible { border-color: var(--color-accent); }
@media (min-width: 64rem) { .ritual-pill { inset-block-end: var(--space-4); } }
/* THE SNACKBAR (epic 0031): one place for a transient outcome, above the
   phone's nav bar and inside the safe area. The host is a fixed overlay that
   never takes layout from the page — nothing moves when a snack appears —
   and it only catches pointer events on the snacks themselves. */
.snackbar-host { position: fixed; inset-block-end: calc(var(--shell-nav-size) + var(--space-3) + env(safe-area-inset-bottom)); inset-inline: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; gap: var(--space-2); padding-inline: var(--space-3); pointer-events: none; }
.snack { pointer-events: auto; display: flex; align-items: center; gap: var(--space-3); max-inline-size: min(34rem, 100%); padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); border: 1px solid var(--color-border); background: var(--color-surface-raised); color: var(--color-text); box-shadow: var(--elevation-level-3); font-size: var(--text-sm); animation: snack-in var(--duration-short2) var(--easing-standard); }
@keyframes snack-in { from { opacity: 0; transform: translateY(var(--space-2)); } to { opacity: 1; transform: none; } }
.snack-text { flex: 1 1 auto; min-inline-size: 0; overflow-wrap: anywhere; }
.snack-ok { border-inline-start: 3px solid var(--color-success); }
.snack-warn { border-inline-start: 3px solid var(--color-warning); }
.snack-err { border-inline-start: 3px solid var(--color-sev-high); }
.snack-action { flex: 0 0 auto; font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; padding: var(--space-1) var(--space-2); min-block-size: 1.75rem; border: 0; border-radius: var(--shape-extra-small); background: transparent; color: var(--color-accent); }
.snack-action:hover, .snack-action:focus-visible { background: var(--color-surface-sunken); border-radius: var(--shape-extra-small-hover); }
.snack-close { flex: 0 0 auto; font: inherit; font-size: var(--text-sm); cursor: pointer; inline-size: 1.75rem; block-size: 1.75rem; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: var(--radius-full); background: transparent; color: var(--color-text-muted); }
.snack-close:hover, .snack-close:focus-visible { color: var(--color-text); background: var(--color-surface-sunken); }
.ritual-toast { position: fixed; inset-block-end: calc(var(--shell-nav-size) + var(--space-3) + env(safe-area-inset-bottom)); inset-inline-start: 50%; transform: translateX(-50%); z-index: 90; max-inline-size: min(90vw, 28rem); padding: var(--space-2) var(--space-4); border-radius: var(--shape-small); background: var(--color-text); color: var(--color-surface); font-size: var(--text-sm); box-shadow: var(--elevation-level-2); }
.ritual-toast[hidden] { display: none; }
html[data-busy] :is(.landing-execute, .release-execute, .pr-review-execute, .issue-triage-execute, .pool-client-execute, .pool-client-fly, .mirror-pass-execute, .discussions-triage-execute, .report-execute, .gh-issue-form button, .update-banner button) { opacity: 0.55; cursor: progress; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
}

/* First-run guided tour — a dismissible dialog explaining core vocabulary
   (firing/slice/gate/flight), opened via the masthead "Tour" button. */
/* The overflow menu (epic 0017 slice 3): Tour, the docs and Report from here
   behind one ellipsis, so the masthead keeps its icon cluster and the phone
   its two rows. Items are one column of icon + words. */
.more-body { display: grid; gap: 2px; min-inline-size: 13rem; }
.more-item { display: flex; align-items: center; gap: var(--space-2); inline-size: 100%; min-block-size: 2.25rem; padding: var(--space-1) var(--space-2); border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-text); font: inherit; font-size: var(--text-sm); text-align: start; text-decoration: none; cursor: pointer; }
.more-item:hover, .more-item:focus-visible { background: var(--color-surface-sunken); color: var(--color-text); }
.more-item > .icon { inline-size: 1.1em; block-size: 1.1em; color: var(--color-text-muted); }
.tour-btn {
  font: inherit; font-size: var(--text-sm); cursor: pointer;
  padding: var(--space-1) var(--space-3); border-radius: var(--radius-full);
  color: var(--color-text-muted); background: transparent; border: 1px solid var(--color-border);
  transition: box-shadow var(--duration-short2) var(--easing-standard);
}
.tour-btn:hover, .tour-btn:focus-visible { color: var(--color-text); box-shadow: var(--elevation-level-1); }
.tour-btn:active { box-shadow: none; }
.tour-overlay {
  position: fixed; inset: 0; z-index: 50; background: rgba(0, 0, 0, 0.5);
  display: flex; align-items: center; justify-content: center; padding: var(--space-4);
}
/* The explicit display beats the hidden attribute's UA default — without this
   rule, closeTour() cleared the dialog but the full-screen backdrop stayed,
   leaving the whole page dimmed (field report, 2026-08-14). */
.tour-overlay[hidden] { display: none; }
/* THE GUIDED WALK (operator, 2026-09-15): the tour points at each real
   control in turn. An anchored card is positioned by paintTour() from
   measured geometry, so it drops out of the overlay's centring flex. */
.tour-dialog.is-anchored { position: fixed; margin: 0; }
/* The spotlight. A positioned ring — never a filter or clip-path on the page
   itself, so nothing under it reflows and a control cannot shift out from
   under the pointer mid-tour. It lives INSIDE .tour-overlay (a stacking
   context of its own), between the backdrop and the card: as a body
   sibling its 9999px shadow painted over the whole overlay, card included,
   whatever z-index the card carried (operator, 2026-09-18). Pinned by
   tour-stacking.test.ts. */
.tour-ring {
  position: fixed; inset-block-start: 0; inset-inline-start: 0; z-index: 51; pointer-events: none;
  border-radius: var(--shape-small); outline: 2px solid var(--color-accent); outline-offset: 3px;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.5);
  transition: transform var(--duration-normal, 300ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
}
.tour-ring[hidden] { display: none; }
/* With the ring drawing its own backdrop, the overlay must not double it. */
.tour-overlay:has(> .tour-ring:not([hidden])) { background: transparent; }
.tour-dialog { z-index: 52; }
.tour-step-count {
  margin-inline-start: var(--space-2); font-size: 0.6875rem; font-weight: 700;
  letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted);
}
@media (prefers-reduced-motion: reduce) { .tour-ring { transition: none; } }
.tour-dialog {
  width: 100%; max-width: 420px; background: var(--color-surface-raised);
  border: 1px solid var(--color-border); border-radius: var(--shape-medium);
  padding: var(--space-5); box-shadow: var(--elevation-level-2);
  display: flex; flex-direction: column; gap: var(--space-3);
}
.tour-dialog h2 { margin: 0; font-size: var(--text-lg); }
.tour-dialog p { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); line-height: 1.5; }
.tour-dots { display: flex; gap: var(--space-2); justify-content: center; }
.tour-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--color-border); }
.tour-dot[aria-current='true'] { background: var(--color-accent); }
.tour-actions { display: flex; justify-content: space-between; align-items: center; gap: var(--space-2); }
.tour-nav { display: flex; gap: var(--space-2); }
/* Epic 0025: Back leads and Next trails with the replay's chevrons, mirrored
   under dir=rtl like that pair, where "back" points right. */
.tour-nav button > .icon:first-child { margin-inline-end: 0.25em; }
.tour-nav button > .icon:last-child { margin-inline-start: 0.25em; }
[dir='rtl'] .tour-nav button > .icon { transform: scaleX(-1); }
/* Skip tour / Close lead with the x, symmetric, so it takes no mirror. */
.tour-skip > .icon { margin-inline-end: 0.25em; }
/* Tour CTA designed states (COCKPIT 6/6): the same MX shape-morph + elevation
   hover/active pair .fly-flight-actions button carries. Rest radius swaps
   --radius-sm for --shape-extra-small (both 4px) so the state tokens pair
   with their own rest value — rest-state pixels do not move. The group rule
   also reaches the filled .tour-next: its !important border/background win,
   but radius + shadow pass through (the .landing-execute treatment). */
.tour-actions button {
  font: inherit; font-size: var(--text-sm); cursor: pointer;
  padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small);
  border: 1px solid var(--color-border); background: transparent; color: var(--color-text);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
.tour-actions button:not(:disabled):hover, .tour-actions button:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.tour-actions button:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.tour-next, .tour-start {
  border-color: var(--color-accent) !important; background: var(--color-accent) !important;
  color: var(--color-accent-text) !important; font-weight: 600;
}

/* FLY-BAR folder UX, second slice (BOARD web-msrhr2d9-xxwa3a): the
   server-backed browse-a-folder modal. Same fixed-overlay/dialog shape as
   .tour-overlay/.tour-dialog (including the explicit [hidden] display:none —
   see the 2026-08-14 field report above), scoped to its own .browse-* classes
   rather than sharing the tour's since the two dialogs evolve independently. */
.browse-overlay {
  position: fixed; inset: 0; z-index: 50; background: rgba(0, 0, 0, 0.5);
  display: flex; align-items: center; justify-content: center; padding: var(--space-4);
}
.browse-overlay[hidden] { display: none; }
.browse-dialog {
  width: 100%; max-width: 480px; max-height: 80vh; background: var(--color-surface-raised);
  border: 1px solid var(--color-border); border-radius: var(--shape-medium);
  padding: var(--space-5); box-shadow: var(--elevation-level-2);
  display: flex; flex-direction: column; gap: var(--space-3);
}
.browse-dialog h2 { margin: 0; font-size: var(--text-lg); }
.browse-path { margin: 0; color: var(--color-text-muted); font-size: var(--text-xs); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.browse-drives { display: flex; flex-wrap: wrap; gap: var(--space-1); }
.browse-list { display: flex; flex-direction: column; gap: var(--space-1); overflow-y: auto; max-height: 40vh; }
.browse-entry, .browse-drive {
  font: inherit; font-size: var(--text-sm); text-align: start; cursor: pointer;
  padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small);
  border: 1px solid transparent; background: transparent; color: var(--color-text);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
/* Browse-row designed states (COCKPIT 6/6): the firing-236 hover/focus pairing
   shipped twice — byte-identical rules with shuffled selector order, a
   union-merge sync-back artifact — collapsed here to one rule and joined to
   the .flight-head row-button idiom: shape-morph + lift on hover/focus-visible,
   pressed radius flat on active. */
.browse-entry:hover, .browse-entry:focus-visible, .browse-drive:hover, .browse-drive:focus-visible { background: var(--color-surface); border-color: var(--color-border); border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.browse-entry:active, .browse-drive:active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.browse-drive { border-color: var(--color-border); font-variant-numeric: tabular-nums; }
.browse-up { color: var(--color-text-muted); }
.browse-empty { margin: 0; }
.browse-actions { display: flex; justify-content: flex-end; gap: var(--space-2); }
.browse-actions button > .icon { margin-inline-end: 0.35em; }
/* Browse CTA designed states (COCKPIT 6/6): same pair as .tour-actions button
   above; radius + shadow reach the filled .browse-use through its !important
   border/background overrides. */
.browse-actions button {
  font: inherit; font-size: var(--text-sm); cursor: pointer;
  padding: var(--space-2) var(--space-3); border-radius: var(--shape-extra-small);
  border: 1px solid var(--color-border); background: transparent; color: var(--color-text);
  transition: border-radius var(--duration-short2) var(--easing-standard), box-shadow var(--duration-short2) var(--easing-standard);
}
.browse-actions button:not(:disabled):hover, .browse-actions button:not(:disabled):focus-visible { border-radius: var(--shape-extra-small-hover); box-shadow: var(--elevation-level-1); }
.browse-actions button:not(:disabled):active { border-radius: var(--shape-extra-small-pressed); box-shadow: none; }
.browse-use {
  border-color: var(--color-accent) !important; background: var(--color-accent) !important;
  color: var(--color-accent-text) !important; font-weight: 600;
}

/* BE-RIGHT-BACK overlay (BOARD web-msqgho43-yeqne3): a full-screen card shown
   on sustained /api/state loss (see web/shell.ts's refresh()/brbFailStreak),
   healing the instant a poll succeeds again. Same fixed-overlay shape as
   .tour-overlay, including its [hidden] fix (field report, 2026-08-14) — an
   explicit display:none beats the hidden attribute's UA default here too. */
.brb-overlay {
  position: fixed; inset: 0; z-index: 70; background: var(--color-surface);
  display: flex; align-items: center; justify-content: center; padding: var(--space-4);
}
.brb-overlay[hidden] { display: none; }
.brb-card { display: flex; flex-direction: column; align-items: center; gap: var(--space-3); text-align: center; }
.brb-plane { font-size: 2.5rem; display: inline-block; animation: brb-bob 2.4s ease-in-out infinite; }
@keyframes brb-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
.brb-title { margin: 0; font-size: var(--text-lg); font-weight: 600; color: var(--color-text); }
.brb-sub { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); }
.brb-progress {
  width: 160px; height: 4px; border-radius: var(--radius-full); overflow: hidden;
  background: var(--color-border);
}
.brb-progress span {
  display: block; width: 40%; height: 100%; border-radius: var(--radius-full);
  background: var(--color-accent); animation: brb-progress 1.4s ease-in-out infinite;
}
@keyframes brb-progress {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(250%); }
}

/* ===================================================================
   APP SHELL (epic 0021) — the subject nav, the tap-target floors, and
   every min-width override. This block is LAST on purpose: base rules
   above are the phone; these add at width. Breakpoints are the token
   package's BREAKPOINT (md 48rem, lg 64rem) — app-shell.test.ts pins
   that these literals and mediaMin() agree.
   =================================================================== */
/* WCAG 2.5.8 (AA): every pointer target clears 24×24 CSS px. Under a coarse
   pointer (a finger) the floor is 44px (Apple HIG; Google says 48), and
   inputs render at ≥1rem so iOS Safari never zooms a focused field. */
button, summary, select, [role="button"] { min-block-size: 1.5rem; }
/* Link CONTROLS (a chip that links out, a card's title link) are standalone
   targets, not inline prose — they take the same floor; inline-flex centers
   the label inside it without moving the surrounding line. */
a.chip, .card-link { display: inline-flex; align-items: center; min-block-size: 1.5rem; }
@media (pointer: coarse) {
  button, summary, select, [role="button"], .subject-link { min-block-size: 2.75rem; align-content: center; }
  input:not([type="checkbox"]):not([type="radio"]), select, textarea { min-block-size: 2.75rem; font-size: max(1rem, var(--text-sm)); }
  input[type="checkbox"], input[type="radio"] { inline-size: 1.5rem; block-size: 1.5rem; }
}
/* Body-level panels share main's inline edge: one left edge on every width. */
body > .pr-review-panel, body > .pool-client-panel, body > .contributor-issue-list-panel,
body > .contributor-standing-panel, body > .publicity-panel, body > .fleet-wisdom, body > .ci-status-panel,
body > .collaboration-panel, body > .benchmark-panel { margin-inline: var(--page-inline); }
/* The CI-status panel arrived from a lane without the page inset every other
   body-level panel shares — it read a different width (operator, 2026-09-12). */
body > .pr-review-panel, body > .pool-client-panel, body > .contributor-issue-list-panel, body > .ci-status-panel { margin-block-start: var(--space-3); }
/* Anchored sections clear the sticky masthead when a deep link lands. */
body > [data-subject] { scroll-margin-block-start: 5rem; }
/* The subject nav: a bottom bar on a compact window — the thumb zone — as
   one translucent layer floating above content (the Liquid-Glass idiom:
   structure above, content beneath, never stealing focus). */
.subject-nav {
  position: fixed; inset-block-end: 0; inset-inline: 0; z-index: 30;
  display: flex; align-items: stretch; justify-content: space-around;
  block-size: calc(var(--shell-nav-size) + env(safe-area-inset-bottom)); padding-block-end: env(safe-area-inset-bottom);
  background: color-mix(in srgb, var(--color-surface-raised) 84%, transparent);
  -webkit-backdrop-filter: blur(16px) saturate(140%); backdrop-filter: blur(16px) saturate(140%);
  border-block-start: 1px solid var(--color-border);
}
.subject-link {
  flex: 1 1 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  min-inline-size: 2.75rem; padding: var(--space-1) 2px;
  font-size: var(--text-xs); font-weight: 600; color: var(--color-text-muted); text-decoration: none;
  border-radius: var(--shape-small);
  transition: color var(--duration-short2) var(--easing-standard), background var(--duration-short2) var(--easing-standard);
}
.subject-link svg { inline-size: 1.375rem; block-size: 1.375rem; flex: none; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
/* Six places share the bar. From about 375px every label fits ("Community" and
   "Benchmark" were cut at 412px until 2026-12-23, by 8px of padding on each
   side); narrower, the label yields, the icon never does. */
.subject-link > span { max-inline-size: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.subject-link:hover, .subject-link:focus-visible { color: var(--color-text); outline: none; background: color-mix(in srgb, var(--color-accent) 12%, transparent); }
.subject-link:focus-visible { box-shadow: 0 0 0 2px var(--color-accent) inset; }
.subject-link[aria-current="page"] { color: var(--color-accent); }
.subject-link[aria-current="page"] svg { stroke-width: 2.25; }
.subject-link[data-empty="true"] { opacity: 0.55; }
/* ONE GLOBAL NAV (2026-09-27): on a project page the rail keeps the fleet's
   places and marks Fleet as where the project lives; the project's own
   subjects are a tab row at the top of its content (M3 tabs as the
   secondary layer under a navigation rail; Primer's repository tabs). */
.subject-link[aria-current="true"] { color: var(--color-accent); }
.project-tabs { display: flex; gap: var(--space-1); margin: var(--space-2) var(--page-inline) var(--space-3); border-block-end: 1px solid var(--color-border); overflow-x: auto; scrollbar-width: none; }
.project-tabs::-webkit-scrollbar { display: none; }
.project-tab { position: relative; display: inline-flex; flex: none; align-items: center; gap: var(--space-2); min-block-size: 2.75rem; padding: var(--space-2) var(--space-3); margin-block-end: -1px; border-block-end: 2px solid transparent; color: var(--color-text-muted); font-size: var(--text-sm); font-weight: 600; text-decoration: none; white-space: nowrap; transition: color var(--duration-short2) var(--easing-standard), border-color var(--duration-short2) var(--easing-standard); }
.project-tab svg { inline-size: 1.125rem; block-size: 1.125rem; flex: none; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.project-tab:hover, .project-tab:focus-visible { color: var(--color-text); outline: none; background: color-mix(in srgb, var(--color-accent) 10%, transparent); }
.project-tab:focus-visible { box-shadow: 0 0 0 2px var(--color-accent) inset; }
.project-tab[aria-current="page"] { color: var(--color-accent); border-block-end-color: var(--color-accent); }
.project-tab[data-empty="true"] { opacity: 0.55; }
.project-tab .subject-badge { position: static; margin-inline-start: var(--space-1); }
body[data-focus="on"] .project-tabs { display: none; }
.subject-empty { margin: var(--space-6) var(--page-inline); text-align: center; color: var(--color-text-muted); font-size: var(--text-sm); }
body { padding-block-end: calc(var(--shell-nav-size) + env(safe-area-inset-bottom)); }
/* One subject at a time — below lg on the fleet page, at every width on a
   project page (0018: the center is tabs). The nav module marks each
   inactive section with ONE attribute and this is the only rule that reads
   it, so the subject set is the nav's business, not the stylesheet's, and
   with no script every subject is on the page and the bar's anchors scroll
   the stack — nothing hides behind an attribute nobody wrote. */
[data-subject-inactive="true"] { display: none !important; }
@media (min-width: 48rem) {
  :root { --page-inline: var(--space-5); }
  .masthead { padding: var(--space-4) var(--page-inline); gap: var(--space-4); }
  .masthead-right { gap: var(--space-4); }
  .updated { display: inline; }
  .totals { padding: var(--space-4) var(--page-inline); }
  .total-collapse { display: flex; }
  .live-workers { padding: var(--space-3) var(--page-inline); }
  /* 136px, not 150: five tiles must fit the ~780px main column the context
     rail leaves at 1280, where 150px wrapped the fifth tile onto its own row. */
  .stat-tiles { grid-template-columns: repeat(auto-fit, minmax(136px, 1fr)); gap: var(--space-3); padding: var(--space-4) var(--page-inline); }
  #fly-folder, #search-q { flex: 1 1 260px; min-width: 200px; }
  .fly-folder-label { position: static; width: auto; height: auto; margin: 0; padding: 0; overflow: visible; clip: auto; white-space: normal; border: 0; }
  /* From md the panel is the same flex row it is on a phone — it simply has
     the width to sit on one line under the folder. */
  main { padding: var(--space-5) var(--page-inline); gap: var(--space-4); }
  .pipeline-panel { flex-direction: row; align-items: flex-start; }
  .pipeline-sidebar { flex: 0 1 32%; min-width: 12em; }
  /* The docs reader goes two-pane from md: the file rail beside the document
     rather than stacked above it, so the index stops competing with the thing
     being read. The heading spans both columns. Below md it stays stacked —
     a rail and a reading measure do not both fit on a phone. */
  .docs-panel { display: grid; grid-template-columns: minmax(11em, 22%) 1fr; grid-template-rows: auto 1fr; gap: 0 var(--space-4); align-items: start; }
  .docs-title { grid-column: 1 / -1; }
  .docs-list { margin: 0; max-block-size: 32rem; }
  /* Pool rows stay stacked from md too — the side-by-side grid squeezed the
     title beside a select and a button (operator, 2026-09-12: one under the
     other); the actions keep their own line and their own breathing room. */
  .pool-client-item { padding-block: var(--space-3); }
  .pool-client-actions > select { flex: 0 1 auto; }
  /* The bar becomes a rail: fixed to the inline-start edge, icon over
     label (M3 navigation rail), mirrored under RTL by the logical inset. */
  .subject-nav {
    inset-block: 0; inset-inline-end: auto; inline-size: var(--shell-rail-size); block-size: auto;
    flex-direction: column; justify-content: flex-start; gap: var(--space-1);
    padding: var(--space-3) var(--space-1) env(safe-area-inset-bottom);
    border-block-start: 0; border-inline-end: 1px solid var(--color-border);
  }
  /* "Community" ellipsised inside the 5rem rail: the label measured 67px in a
     63px box (the link's own 4px inline padding on each side plus tracking).
     The rail's padding already keeps the link off the edge, so the link goes
     edge to edge, 71px for 67. */
  .subject-link { flex: 0 0 auto; min-block-size: 3.5rem; padding-inline: 0; }
  body { padding-block-end: 0; padding-inline-start: var(--shell-rail-size); }
}
@media (min-width: 64rem) {
  .subject-empty { display: none; }
}
/* CONTEXT RAIL (epic 0021 slice 6): from xl the fleet page gains M3's
   supporting pane — the lanes in flight and the Keeper queue stay beside
   whatever the reader is on, sticky, with their own scroll. The nav module
   moves those sections into the aside at xl and back to their places below
   it; with no script the aside stays hidden and empty and every section
   sits where it always did. Body becomes a two-column grid only while the
   module says so (body[data-rail]); the masthead and the update banner span
   both columns, the rail spans every content row. */
/* KEEPER QUEUE (epic 0021 slice 4): one list of everything waiting on a
   human — a view the nav module builds over the panels' own items, so it
   needs no second data source. Source · what · why · one exit action. */
.keeper-queue { margin: var(--space-3) var(--page-inline); padding: var(--space-3) var(--space-4); background: var(--color-surface-raised); border: 1px solid var(--color-needs-you); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); }
.keeper-queue-title { margin: 0 0 var(--space-1); font-size: var(--text-lg); }
.keeper-queue-settled { font-size: var(--text-sm); font-weight: 400; color: var(--color-text-muted); }
.keeper-queue-hint { margin: 0 0 var(--space-2); color: var(--color-text-muted); font-size: var(--text-xs); }
.keeper-queue-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-1); }
.keeper-queue-item { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: "source open act" "source why act"; align-items: center; column-gap: var(--space-2); padding: var(--space-1) 0; border-block-end: 1px solid var(--color-border); }
.keeper-queue-item:last-child { border-block-end: 0; }
.keeper-queue-source { grid-area: source; min-inline-size: 4.5rem; font-size: var(--text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted); }
.keeper-queue-open { grid-area: open; background: none; border: 0; padding: 0; min-block-size: 1.5rem; font: inherit; color: var(--color-text); text-align: start; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.keeper-queue-open:hover, .keeper-queue-open:focus-visible { color: var(--color-accent); text-decoration: underline; }
.keeper-queue-why { grid-area: why; font-size: var(--text-xs); color: var(--color-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.keeper-queue-act { grid-area: act; }
.keeper-queue-act > .icon { margin-inline-end: 0.35em; }
/* KEEPER RITUALS (2026-09-30): the ritual panels, folded into one group under
   the queue so no item reads twice. The summary is the group's heading: a
   title, a one-line hint, and a chevron that turns when it opens. */
.keeper-rituals { margin: var(--space-3) var(--page-inline); border: 1px solid var(--color-border); border-radius: var(--shape-medium); background: var(--color-surface); }
.keeper-rituals-summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "title chevron" "hint chevron"; align-items: center; column-gap: var(--space-2); padding: var(--space-3) var(--space-4); cursor: pointer; list-style: none; }
.keeper-rituals-summary::-webkit-details-marker { display: none; }
/* The chevron is the vendored chevron-right (epic 0025), turned down while
   closed and up once open; a rotation reads the same under dir=rtl. */
.keeper-rituals-chevron { grid-area: chevron; inline-size: 1.25rem; block-size: 1.25rem; color: var(--color-text-muted); transform: rotate(90deg); transition: transform var(--duration-fast, 150ms) ease-out; }
.keeper-rituals[open] > .keeper-rituals-summary .keeper-rituals-chevron { transform: rotate(-90deg); }
.keeper-rituals-summary:hover .keeper-rituals-title, .keeper-rituals-summary:focus-visible .keeper-rituals-title { color: var(--color-accent); }
.keeper-rituals-summary:focus-visible { outline: 2px solid var(--color-accent); outline-offset: -2px; border-radius: var(--shape-medium); }
.keeper-rituals-title { grid-area: title; font-size: var(--text-lg); font-weight: 600; }
.keeper-rituals-hint { grid-area: hint; font-size: var(--text-xs); color: var(--color-text-muted); }
.keeper-rituals-body { display: grid; gap: var(--space-3); padding: 0 var(--space-4) var(--space-4); }
.keeper-rituals-body > * { margin-inline: 0; }
.project-mode > .keeper-queue, .project-mode > .keeper-rituals { margin-inline: 0; }
.discussions-triage-skipped { margin-block-start: var(--space-2); color: var(--color-text-muted); font-size: var(--text-sm); }
.discussions-triage-skipped > summary { cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .keeper-rituals-chevron { transition: none; } }
/* FLIGHT PLAN EDITOR (epic 0021 slice 3, second cut): the gate as a chain of
   step nodes, the selected one editable in a properties pane; a draft line
   that says so, Publish and Discard. */
.plan-editor { margin: var(--space-3) 0; padding: var(--space-3) var(--space-4); background: var(--color-surface-raised); border: 1px solid var(--color-border); border-radius: var(--shape-medium); box-shadow: var(--elevation-level-1); }
.plan-editor-title { margin: 0 0 var(--space-2); font-size: var(--text-lg); }
.plan-chain { display: flex; flex-wrap: wrap; align-items: stretch; gap: var(--space-1); margin-block-end: var(--space-3); }
.plan-arrow { align-self: center; color: var(--color-text-muted); }
.plan-step { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-inline-size: 7rem; max-inline-size: 16rem; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--shape-small); background: var(--color-surface); color: var(--color-text); font: inherit; text-align: start; cursor: pointer; }
.plan-step:hover { border-color: var(--color-accent); }
.plan-step-selected { border-color: var(--color-accent); box-shadow: 0 0 0 1px var(--color-accent) inset; }
/* The chain is a tablist (epic 0024): its one Tab stop IS the selected step,
   whose border is already the accent — so focus draws its own ring outside it. */
.plan-step:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.plan-step-off { opacity: 0.6; border-style: dashed; }
.plan-step-kind { font-size: var(--text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted); }
.plan-step-label { font-family: var(--font-mono, ui-monospace, monospace); font-size: var(--text-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-inline-size: 100%; }
.plan-props { display: grid; gap: var(--space-2); margin-block-end: var(--space-2); }
.plan-prop { display: grid; grid-template-columns: 7rem minmax(0, 1fr); align-items: center; gap: var(--space-2); font-size: var(--text-sm); }
.plan-prop input[type="text"] { min-inline-size: 0; padding: var(--space-1) var(--space-2); font: inherit; font-family: var(--font-mono, ui-monospace, monospace); font-size: var(--text-sm); color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--shape-small); }
.plan-status { margin: 0 0 var(--space-2); font-size: var(--text-xs); color: var(--color-text-muted); }
.plan-status-draft { color: var(--color-needs-you); }
.plan-actions { display: flex; gap: var(--space-2); }
/* THE PLAN WITH ITS OUTCOMES (epic 0024): one line tallies the last recorded
   gate run and names what failed; each step says what that run did with it,
   in words — color only reinforces, and a failed step's border says so too. */
.plan-last-run { margin: 0 0 var(--space-2); font-size: var(--text-xs); color: var(--color-text-muted); }
.plan-last-run p { margin: 0; }
.plan-last-run-failed { color: var(--color-sev-critical); }
.plan-step-outcome { font-size: var(--text-xs); color: var(--color-text-muted); }
.plan-step-outcome[data-outcome="pass"] { color: var(--color-success); }
.plan-step-outcome[data-outcome="fail"] { color: var(--color-sev-critical); font-weight: 600; }
.plan-step-failed { border-color: var(--color-sev-critical); }
/* BIDI LAWS (RTL audit, 2026-09-12): user content keeps its own direction —
   an English issue title inside a Hebrew page reads left-to-right, is
   ellipsised at its own end and keeps its number first; code, commands and
   paths are always LTR. unicode-bidi: plaintext is the stylesheet's form of
   dir="auto"; text-align: start then follows the resolved direction. */
.keeper-queue-open, .keeper-queue-why, .pool-client-issue-title, .pr-review-pr-title, .issue-triage-issue-title, .task-title, .mirror-pass-item, .palette-input, #search-q { unicode-bidi: plaintext; text-align: start; }
.plan-step-label, .plan-prop input[type="text"], #fly-folder, .search-path, .browse-path, .palette-btn, code, pre, kbd { direction: ltr; unicode-bidi: isolate; text-align: start; }
.context-rail { display: none; }
.context-rail-empty { margin: var(--space-4) var(--space-3); color: var(--color-text-muted); font-size: var(--text-sm); }
@media (min-width: 80rem) {
  body[data-rail="on"] { display: grid; grid-template-columns: minmax(0, 1fr) var(--shell-context-size); align-items: start; }
  body[data-rail="on"] > * { grid-column: 1; min-inline-size: 0; }
  /* No explicit rows: an explicit masthead row leaves an empty row 1 that
     auto-placement fills with the first content section (seen on CI: the
     totals strip rendered ABOVE the masthead). Both span the columns in
     document order; the rail takes the next row in column 2 and spans down. */
  body[data-rail="on"] > .update-banner, body[data-rail="on"] > .masthead { grid-column: 1 / -1; }
  body[data-rail="on"] > .context-rail {
    display: block; grid-column: 2; grid-row: span 200; align-self: start;
    position: sticky; inset-block-start: 0; max-block-size: 100dvh; overflow: auto; overscroll-behavior: contain;
    padding: var(--space-3) 0; border-inline-start: 1px solid var(--color-border);
  }
  .context-rail > .live-workers, .context-rail > .pr-review-panel, .context-rail > .pool-client-panel { margin-inline: var(--space-3); padding-inline: var(--space-3); }
  .context-rail > .live-workers { padding-block: var(--space-2); }
}
/* FOCUS MODE (epic 0021 slice 8): the chrome leaves, the work stays. The
   toggle is the nav's last item (a button, not a place); the exit pill is
   the one floating control, in the thumb-reachable top corner, 44px. */
.subject-focus { background: none; border: 0; cursor: pointer; font: inherit; font-size: var(--text-xs); font-weight: 600; }
.subject-focus[aria-pressed="true"] { color: var(--color-accent); }
.focus-exit {
  position: fixed; inset-block-start: var(--space-3); inset-inline-end: var(--space-3); z-index: 40;
  min-block-size: 2.75rem; padding: var(--space-2) var(--space-4); border-radius: var(--radius-full);
  border: 1px solid var(--color-border); color: var(--color-text); font: inherit; font-size: var(--text-sm); cursor: pointer;
  background: color-mix(in srgb, var(--color-surface-raised) 84%, transparent);
  -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: var(--elevation-level-2);
}
.focus-exit:hover, .focus-exit:focus-visible { border-color: var(--color-accent); }
/* Its minimize icon (epic 0025) is spaced by a margin: a display on the pill
   would beat the UA's [hidden]{display:none} outside focus mode. */
.focus-exit > .icon { margin-inline-end: 0.35em; }
body[data-focus="on"] .masthead, body[data-focus="on"] .subject-nav, body[data-focus="on"] .update-banner { display: none; }
body[data-focus="on"] { padding-block-end: 0; padding-inline-start: 0; }
/* COMMAND PALETTE (epic 0021 slice 7): one modal, top-anchored so the list
   grows downward; a combobox over a listbox — the Linear / VS Code shape.
   The masthead's ⌘K pill is a keyboard affordance, so it appears from md. */
.palette-btn { display: none; font: inherit; font-size: var(--text-sm); cursor: pointer; padding: var(--space-1) var(--space-3); border-radius: var(--radius-full); color: var(--color-text-muted); background: transparent; border: 1px solid var(--color-border); transition: box-shadow var(--duration-short2) var(--easing-standard); }
.palette-btn kbd { font: inherit; font-family: var(--font-mono); }
.palette-btn:hover, .palette-btn:focus-visible { color: var(--color-text); box-shadow: var(--elevation-level-1); }
.palette {
  inset: 0; margin: 12vh auto 0; inline-size: min(36rem, 92vw); padding: 0;
  border: 1px solid var(--color-border); border-radius: var(--shape-medium);
  background: var(--color-surface-raised); color: var(--color-text); box-shadow: var(--elevation-level-3);
}
.palette::backdrop { background: rgba(0, 0, 0, 0.5); }
.palette-title { margin: 0; padding: var(--space-3) var(--space-4) 0; font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.palette-input { display: block; inline-size: 100%; font: inherit; font-size: var(--text-lg); padding: var(--space-3) var(--space-4); border: 0; border-block-end: 1px solid var(--color-border); background: transparent; color: var(--color-text); outline: none; }
.palette-list { list-style: none; margin: 0; padding: var(--space-2); max-block-size: 50vh; overflow-y: auto; }
.palette-list li { padding: var(--space-2) var(--space-3); border-radius: var(--shape-small); cursor: pointer; min-block-size: 2.25rem; }
.palette-list li[aria-selected="true"] { background: color-mix(in srgb, var(--color-accent) 16%, transparent); }
.palette-list li:hover { background: color-mix(in srgb, var(--color-accent) 10%, transparent); }
.palette-empty { color: var(--color-text-muted); cursor: default; }
@media (min-width: 48rem) {
  .palette-btn { display: inline-flex; align-items: center; }
}
/* PLAN CANVAS (epic 0021 slice 3, first cut): the pipeline SVG is a camera —
   wheel or pinch zooms about the pointer, a drag pans, double-click or 0
   fits. touch-action: none hands the gestures to the canvas, not the page. */
.pipeline-canvas { touch-action: none; cursor: grab; outline: none; }
.pipeline-canvas:focus-visible { box-shadow: 0 0 0 2px var(--color-accent); border-radius: var(--shape-small); }
.pipeline-canvas.is-panning { cursor: grabbing; }
.plan-zoom { display: inline-flex; gap: var(--space-1); margin: 0 0 var(--space-2); }
.plan-zoom button { font: inherit; font-size: var(--text-sm); min-inline-size: 2rem; min-block-size: 1.75rem; cursor: pointer; border: 1px solid var(--color-border); border-radius: var(--shape-extra-small); background: transparent; color: var(--color-text-muted); }
.plan-zoom button:hover, .plan-zoom button:focus-visible { color: var(--color-text); border-color: var(--color-accent); }
/* KEEPER BADGE (epic 0021 slice 4, first cut): how many things wait on a
   human, shown on the place where they wait. Needs-you ink, by definition. */
.subject-link { position: relative; }
/* THE ONBOARDING LADDER (epic 0032): a checklist that performs its own
   steps. Deliberately NOT a card grid — one accent rail down the left, the
   current step lifted off the surface, everything already done receding.
   Hierarchy by weight and elevation, not by uniform boxes. */
/* Padding steps up with the panel (operator, 2026-09-18: "squeezed against the
   panel edges"): --space-4 on a phone, --space-5 from tablet up, and the
   ladder itself keeps an inner gutter on both sides. */
/* Inset by the page gutter, like main's own content — a rounded panel flush
   against the rail and sidebar borders read as a glitch (operator,
   2026-09-18: "I dislike the interaction of the round corners with the
   borders without any gap"). main's top padding is the gap below. */
.onboarding { margin: var(--space-3) var(--page-inline) 0; padding: var(--space-4); border: 1px solid var(--color-border); border-radius: var(--shape-medium); background: var(--color-surface); box-shadow: var(--elevation-1, 0 1px 2px rgb(0 0 0 / 0.06)); }
/* MINIMIZED, NOT GONE: the head (title, badges) and one strip line stay. */
.onboarding.is-collapsed { padding-block: var(--space-3); }
.onboarding.is-collapsed .ob-tip, .onboarding.is-collapsed .ob-tour-link, .onboarding.is-collapsed .ob-snooze { display: none; }
.ob-body[hidden] { display: none; }
.ob-minimize { margin-inline-start: var(--space-1); inline-size: 2rem; block-size: 2rem; display: inline-flex; align-items: center; justify-content: center; border: 1px solid transparent; border-radius: var(--radius-full); background: transparent; color: var(--color-text-muted); cursor: pointer; }
.ob-minimize:hover, .ob-minimize:focus-visible { color: var(--color-text); border-color: var(--color-border); }
.ob-minimize .icon { transform: rotate(90deg); transition: transform var(--duration-fast, 150ms) ease; }
.ob-minimize[aria-expanded='false'] .icon { transform: rotate(-90deg); }
.ob-strip { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); margin: var(--space-2) 0 0; font-size: var(--text-sm); }
.ob-strip[hidden] { display: none; }
.ob-strip-social { font: inherit; font-size: var(--text-sm); font-weight: 600; padding: var(--space-1) var(--space-3); border: 1px solid var(--color-accent); border-radius: var(--shape-extra-small); background: transparent; color: var(--color-accent); cursor: pointer; }
.ob-strip-social:hover, .ob-strip-social:focus-visible { background: var(--color-accent); color: var(--color-accent-text); }
.ob-strip-social[hidden], .ob-strip-social-on[hidden] { display: none; }
.ob-strip-social-on { color: var(--color-success); font-weight: 600; }
.ob-strip-social > .icon, .ob-strip-social-on > .icon { margin-inline-end: 0.35em; }
@media (min-width: 48rem) { .onboarding { padding: var(--space-5) var(--space-6); } }
.onboarding[hidden] { display: none; }
.ob-complete { margin: var(--space-3) 0 0; padding: var(--space-2) var(--space-3); border-radius: var(--shape-small); background: color-mix(in srgb, var(--color-accent) 12%, var(--color-surface-raised)); font-size: var(--text-sm); }
.ob-complete[hidden] { display: none; }
.ob-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2) var(--space-3); }
.ob-title { display: inline-flex; align-items: center; gap: var(--space-2); margin: 0; font-size: var(--text-lg); letter-spacing: 0.01em; }
.ob-title .icon { color: var(--color-accent); flex: none; }
.ob-tip { margin: 0; font-size: var(--text-sm); flex: 1 1 12rem; }
.ob-tour-link { margin-inline-start: auto; font: inherit; font-size: var(--text-sm); padding: var(--space-1) var(--space-2); border: 0; background: transparent; color: var(--color-accent); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.ob-tour-link:hover, .ob-tour-link:focus-visible { text-decoration-thickness: 2px; }
.ob-snooze {  font: inherit; font-size: var(--text-sm); padding: var(--space-1) var(--space-2); border: 1px solid transparent; border-radius: var(--shape-extra-small); background: transparent; color: var(--color-text-muted); cursor: pointer; }
.ob-snooze:hover, .ob-snooze:focus-visible { color: var(--color-text); border-color: var(--color-border); }
.ob-tour-link > .icon, .ob-snooze > .icon { margin-inline-end: 0.35em; }

/* Progress: a hairline, not a chunky meter — it reports, it does not shout. */
.ob-progress { margin-block-start: var(--space-3); block-size: 4px; border-radius: var(--radius-full); background: var(--color-border); overflow: hidden; }
.ob-progress-fill { block-size: 100%; inline-size: 0; border-radius: inherit; background: var(--color-accent); transition: inline-size var(--duration-normal, 300ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1)); }
.ob-progress-label { margin: var(--space-1) 0 0; font-size: var(--text-sm); }

/* Badges: the two ticks. An unearned badge is outlined and muted; an earned
   one fills. Never colour alone — each carries its own state in words. */
.ob-badges { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.ob-badge { display: inline-flex; align-items: baseline; gap: var(--space-1); padding: 2px var(--space-2); border: 1px dashed var(--color-border); border-radius: var(--radius-full); font-size: var(--text-sm); color: var(--color-text-muted); }
.ob-badge-name { font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; font-size: 0.6875rem; }
.ob-badge.is-earned { border-style: solid; border-color: var(--color-accent); background: var(--color-accent); color: var(--color-accent-text); }

/* Steps. The rail is the spine: done steps sit quietly against it, the
   current one steps forward off it. */
.ob-steps { margin: var(--space-4) var(--space-2) 0; padding: 0 0 0 var(--space-4); list-style: none; border-inline-start: 2px solid var(--color-border); }
[dir="rtl"] .ob-steps { padding: 0 var(--space-4) 0 0; }
.ob-level { margin-block: var(--space-3) var(--space-2); margin-inline-start: calc(var(--space-4) * -1 - 2px); padding-inline-start: calc(var(--space-4) - 2px); }
.ob-level:first-child { margin-block-start: 0; }
.ob-level-title { margin: 0; font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-text-muted); }
.ob-level-note { margin: 2px 0 0; font-size: var(--text-sm); }
.ob-step { position: relative; display: flex; gap: var(--space-3); margin-block: var(--space-2); padding: var(--space-3) var(--space-4); border-radius: var(--shape-small); transition: background var(--duration-fast, 150ms) ease, transform var(--duration-fast, 150ms) ease; }
.ob-step-mark { flex: none; display: grid; place-items: center; inline-size: 2rem; block-size: 2rem; border-radius: var(--radius-full); border: 1px solid var(--color-border); color: var(--color-text-muted); background: var(--color-surface); }
.ob-step-body { min-inline-size: 0; }
.ob-step-title { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); font-weight: 600; }
.ob-step-status { font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-text-muted); }
.ob-step-text { margin: 2px 0 0; font-size: var(--text-sm); }
.ob-step-action { margin-block-start: var(--space-2); font: inherit; font-size: var(--text-sm); font-weight: 600; padding: var(--space-1) var(--space-3); border: 1px solid var(--color-accent); border-radius: var(--shape-extra-small); background: transparent; color: var(--color-accent); cursor: pointer; transition: background var(--duration-fast, 150ms) ease, color var(--duration-fast, 150ms) ease; }
.ob-step-action:hover { background: var(--color-accent); color: var(--color-accent-text); }
.ob-step-action:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
.ob-step-action[disabled] { opacity: 0.55; cursor: progress; }
.ob-make { margin-block-start: var(--space-3); font-size: var(--text-sm); }
.ob-make > summary { cursor: pointer; padding-block: var(--space-2); font-weight: 600; }
.ob-make-list { margin: 0; padding: 0; list-style: none; }
.ob-make-list a { color: var(--color-accent); }
.ob-make-list > li { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-1) var(--space-3); padding-block: var(--space-2); border-block-start: 1px solid var(--color-border); }

/* The one step that matters right now. */
.ob-step.is-current { background: var(--color-surface-variant, var(--color-surface)); box-shadow: var(--elevation-1, 0 1px 2px rgb(0 0 0 / 0.08)); }
.ob-step.is-current .ob-step-mark { border-color: var(--color-accent); color: var(--color-accent); }
.ob-step.is-current .ob-step-status { color: var(--color-accent); }

/* Done recedes — legible, never invisible (it still has to pass contrast). */
.ob-step.is-done .ob-step-title { font-weight: 500; }
.ob-step.is-done .ob-step-mark { border-color: var(--color-accent); color: var(--color-accent-text); background: var(--color-accent); }
.ob-step-mark > .icon-check { inline-size: 1.25rem; block-size: 1.25rem; stroke-width: 2.5; }

@media (prefers-reduced-motion: reduce) {
  .ob-progress-fill, .ob-step, .ob-step-action { transition: none; }
}

/* THE WATERMARK (epic 0032): one permanent line on every page — what built
   this, who holds the copyright, under which licence. Quiet, never hidden. */
.watermark { margin: var(--space-6, 3rem) 0 var(--space-4); padding-block-start: var(--space-3); border-top: 1px solid var(--color-border); display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); justify-content: center; font-size: var(--text-sm); color: var(--color-text-muted); }
.watermark-mark { font-family: var(--font-mono); font-size: 0.75rem; }

/* HEBREW TYPOGRAPHY (RTL audit, 2026-09-12): Hebrew letterforms are not
   designed to be tracked, so under dir="rtl" every tracked label (24 rules,
   0.02–0.06em) loses its letter-spacing — this block is LAST so it wins the
   specificity ties by order — and body copy gets the looser line Hebrew
   reads best at (1.6 vs. the Latin default). Uppercase transforms are a
   no-op for Hebrew and stay. */
[dir="rtl"] body { line-height: 1.6; }
[dir="rtl"] * { letter-spacing: normal; }
.subject-badge { position: absolute; inset-block-start: 4px; inset-inline-end: calc(50% - 1.375rem); min-inline-size: 1.125rem; block-size: 1.125rem; padding: 0 4px; border-radius: var(--radius-full); background: var(--color-needs-you); color: var(--color-accent-text); font-size: 0.6875rem; font-weight: 700; line-height: 1.125rem; text-align: center; }
`.trim();
}
