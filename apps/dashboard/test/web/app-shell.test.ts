// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE APP SHELL'S LAWS (epic 0021), pinned mechanically.
 *
 * The dashboard had zero responsive breakpoints, a flat stack of fourteen
 * body-level sections, one panel with no stylesheet at all, and tap targets
 * under the WCAG 2.5.8 floor — and its only responsive test measured the
 * one thing that was fine (horizontal overflow). These tests pin the
 * structure the fix rests on so the next panel cannot quietly opt out:
 * mobile-first queries only, breakpoints from the token package, every
 * body-level section owned by a subject, the nav's anchors resolving to
 * real sections, and the client module actually switching subjects.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { BREAKPOINT, mediaMin, STRINGS, LOCALE_NAMES } from '@autopilot/tokens';
import { layoutCss } from '../../src/web/layout-css.js';
import { renderShell } from '../../src/web/shell.js';
import { subjectNavJs } from '../../src/web/features/subject-nav.js';
import { DEFERRED_OPERATOR_FEATURES, PROJECT_PAGE_FEATURES } from '../../src/web/chunks.js';

const css = layoutCss();
const SUBJECTS = ['fleet', 'fly', 'keeper', 'community', 'benchmark'] as const;
const SUBJECT_KEYS = [
  'subjectNav',
  'subjectFleet',
  'subjectOverview',
  'subjectBoard',
  'subjectPlan',
  'subjectDocs',
  'subjectData',
  'subjectFly',
  'subjectKeeper',
  'subjectCommunity',
  'subjectBenchmark',
  'benchmarkPanel',
  'subjectEmpty',
  'focusMode',
  'focusModeTip',
  'focusExit',
  'paletteOpen',
  'paletteTitle',
  'palettePlaceholder',
  'paletteEmpty',
  'paletteGoTo',
  'paletteOpenProject',
  'paletteTheme',
  'paletteLanguage',
  'paletteSearch',
  'contextRail',
  'contextRailEmpty',
  'keeperQueueTitle',
  'keeperQueueHint',
  'keeperSourcePr',
  'keeperSourcePool',
  'keeperSourceTriage',
  'keeperSourceMirror',
  'keeperSourceBacklog',
  'keeperSourceWisdom',
  'keeperSourceApproval',
  'keeperQueueSettled',
  'keeperQueueClear',
] as const;

/** The client bundle's `tr()` lives in core (locale.ts); the shell module
 *  reads it as a free global, so the tests give it a transparent one. */
function stubTranslator(): void {
  (globalThis as unknown as { tr: unknown }).tr = (key: string, subs?: Record<string, string>) =>
    subs ? `${key}:${Object.values(subs).join(',')}` : key;
}

// jsdom's document.open()/write() keeps every listener registered on the
// `document` and `window` objects themselves (matching browsers), so each
// boot() below would leave its Ctrl+K and hashchange handlers behind for
// the next test — and a toggle shortcut fired through an even number of
// stale handlers opens and re-closes the palette in one keystroke. Track
// what the module attaches and strip it after each test (the a11y harness
// does the same, for the same reason).
type Tracked = [EventTarget, string, EventListenerOrEventListenerObject, unknown];
const trackedListeners: Tracked[] = [];
for (const target of [document, window] as EventTarget[]) {
  const native = target.addEventListener.bind(target);
  target.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: unknown,
  ) => {
    trackedListeners.push([target, type, listener, options]);
    return native(type, listener, options as AddEventListenerOptions | undefined);
  }) as typeof target.addEventListener;
}
function stripTrackedListeners(): void {
  for (const [target, type, listener, options] of trackedListeners.splice(0)) {
    target.removeEventListener(type, listener, options as EventListenerOptions | undefined);
  }
}

function tagFor(html: string, id: string): string | undefined {
  return html.match(new RegExp(`<(?:section|nav|main)(?: [^>]*)? id="${id}"[^>]*>`))?.[0];
}

describe('layout-css — mobile-first laws', () => {
  it('uses the token package breakpoints, so the stylesheet and the tests read one width', () => {
    expect(css).toContain(mediaMin('md'));
    expect(css).toContain(mediaMin('lg'));
    expect(css).toContain(mediaMin('xl'));
    expect(BREAKPOINT.md).toBe('48rem');
    expect(BREAKPOINT.lg).toBe('64rem');
  });

  it('adds at width — no max-width media query anywhere', () => {
    expect(css).not.toMatch(/@media[^{]*max-width/);
  });

  it('hides an inactive subject through one state attribute only the nav module sets', () => {
    // No range query and no width-keyed hide rule: which subjects exist is
    // the nav's business, and without the module nothing is hidden at all.
    expect(css).not.toMatch(/@media \(width </);
    expect(css).toContain('[data-subject-inactive="true"] { display: none !important; }');
  });

  it('gives every pointer target the WCAG 2.5.8 floor, and 44px under a coarse pointer', () => {
    expect(css).toContain('button, summary, select, [role="button"] { min-block-size: 1.5rem; }');
    const coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse).toContain('min-block-size: 2.75rem');
    // iOS Safari zooms a focused input under 16px — the coarse block lifts inputs to ≥1rem.
    expect(coarse).toContain('font-size: max(1rem, var(--text-sm))');
  });

  it('spaces every row of controls: a flex or grid actions/buttons/controls/toolbar/row container always sets a gap (2026-09-26)', () => {
    // The operator found two ritual buttons touching: eight such rows laid
    // controls out as flex with no gap, so every button beyond the first
    // sat flush against its neighbour. A row of controls without a gap now
    // fails here instead of reaching the screen.
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      sel: m[1]!,
      body: m[2]!,
    }));
    const rowClass =
      /\.([a-z0-9]+(?:-[a-z0-9]+)*-(?:actions|buttons|btns|controls|toolbar|row))(?![a-z0-9-])/g;
    const names = new Set(rules.flatMap((r) => [...r.sel.matchAll(rowClass)].map((m) => m[1]!)));
    expect(names.size).toBeGreaterThan(10);
    const unspaced = [...names].filter((name) => {
      const own = rules.filter((r) => new RegExp(`\\.${name}(?![a-z0-9-])`).test(r.sel));
      const body = own.map((r) => r.body).join(';');
      return (
        /display:\s*(inline-)?(flex|grid)/.test(body) &&
        !/(^|[;\s])(column-|row-)?gap\s*:/.test(body)
      );
    });
    expect(unspaced).toEqual([]);
  });

  it('styles the good-first-issues panel — it had no rules at all before epic 0021', () => {
    expect(css).toMatch(
      /\.contributor-issue-list-panel \{[^}]*background: var\(--color-surface-raised\)/,
    );
    expect(css).toMatch(/\.contributor-issue-list-number \{[^}]*color: var\(--color-accent\)/);
  });

  it('shares one inline edge across body-level sections via --page-inline', () => {
    expect(css).toContain(':root { --page-inline: var(--space-3)');
    for (const sel of ['.masthead', '.totals', '.stat-tiles', '.flightbar', '.searchbar']) {
      const rule = css.slice(css.indexOf(`\n${sel} {`));
      expect(rule.slice(0, rule.indexOf('}')), `${sel} pads with --page-inline`).toContain(
        'var(--page-inline)',
      );
    }
    expect(css).toMatch(
      /body > \.pool-client-panel[^{]*\{ margin-inline: var\(--page-inline\); \}/,
    );
  });

  it('keeps user content in its own direction and code LTR (the bidi laws), and bounds the pipeline view', () => {
    const bidi = css.match(
      /^([^\n]*\.keeper-queue-open[^\n]*) \{ unicode-bidi: plaintext; text-align: start; \}/m,
    );
    expect(bidi, 'a plaintext rule names the queue title').not.toBeNull();
    for (const sel of [
      '.task-title',
      '.pool-client-issue-title',
      '.pr-review-pr-title',
      '#search-q',
    ]) {
      expect(bidi![1], sel).toContain(sel);
    }
    expect(css).toMatch(
      /\.plan-step-label[^\n]*#fly-folder[^\n]* \{ direction: ltr; unicode-bidi: isolate; text-align: start; \}/,
    );
    expect(css).toContain('.pipeline-tree {');
    expect(css).toMatch(/\.pipeline-tree \{[^\n]*max-block-size: 70vh; overflow: auto;/);
    expect(css).toMatch(/\.pipeline-canvas \{[^\n]*block-size: min\(70vh, 40rem\)/);
    // Pool rows stack at every width: no md grid puts the actions beside the title.
    expect(css).not.toContain('grid-template-areas: "head actions" "title actions"');
    expect(css).toMatch(
      /\.pool-client-actions \{ display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start;/,
    );
  });

  it('uses desktop width: a two-column project Overview from lg, five-up tiles beside the rail, an untracked rail label, a compact board toggle', () => {
    // Overview only — the subject id is "fleet" on a project page; every other
    // subject keeps its single column. The card takes the inline-start column,
    // the operational stack the inline-end one, DOM order kept within each.
    expect(css).toContain(
      '@media (min-width: 64rem) {\n  body[data-subject="fleet"] main.project-mode { grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); align-items: start; }',
    );
    expect(css).toContain('body[data-subject="fleet"] main.project-mode > * { grid-column: 2; }');
    expect(css).toContain(
      'body[data-subject="fleet"] main.project-mode > .back { grid-column: 1 / -1; grid-row: 1; }',
    );
    expect(css).toContain(
      'body[data-subject="fleet"] main.project-mode > .card { grid-column: 1; grid-row: 2 / span 40; }',
    );
    // Five tiles fit the ~780px main column the rail leaves at 1280.
    expect(css).toContain(
      '.stat-tiles { grid-template-columns: repeat(auto-fit, minmax(136px, 1fr));',
    );
    // "Community" fits the 5rem rail and a phone's bottom bar: no tracking, no wide padding.
    expect(css).toContain('min-inline-size: 2.75rem; padding: var(--space-1) 2px;');
    expect(css).toContain(
      'font-size: var(--text-xs); font-weight: 600; color: var(--color-text-muted); text-decoration: none;',
    );
    // The board view toggle is a compact control, not a full-width bar.
    expect(css).toContain(
      '.board-view-toggle { display: block; inline-size: fit-content; margin: 0 0 var(--space-2) auto;',
    );
    // Reorder arrows show on hover/focus-within with a hover-capable pointer from lg.
    expect(css).toContain(
      '@media (min-width: 64rem) and (hover: hover) {\n  .task-move { opacity: 0;',
    );
    expect(css).toContain('.task:hover .task-move, .task:focus-within .task-move { opacity: 1; }');
  });

  it('the themes reach the native chrome and the stray buttons: color-scheme per theme, themed scrollbars, the toggle and plan actions styled, the CI panel inset', () => {
    expect(css).toContain('[data-theme="dark"], [data-theme="terminal"] { color-scheme: dark; }');
    expect(css).toContain('[data-theme="light"] { color-scheme: light; }');
    expect(css).toContain(
      'html { scrollbar-width: thin; scrollbar-color: var(--color-border-strong) var(--color-surface-sunken); }',
    );
    expect(css).toMatch(
      /\.board-view-toggle, \.plan-actions button \{ font: inherit;[^\n]*border: 1px solid var\(--color-border\); background: transparent;/,
    );
    expect(css).toContain('.plan-actions button:disabled { opacity: 0.5; cursor: default; }');
    expect(css).toMatch(
      /body > \.fleet-wisdom, body > \.ci-status-panel,\nbody > \.collaboration-panel, body > \.benchmark-panel \{ margin-inline: var\(--page-inline\); \}/,
    );
  });

  it('never tracks Hebrew: under dir=rtl every letter-spacing rule is undone, last in the sheet', () => {
    const law = '[dir="rtl"] * { letter-spacing: normal; }';
    expect(css).toContain(law);
    expect(css).toContain('[dir="rtl"] body { line-height: 1.6; }');
    // Every tracked rule precedes the law, so order alone decides the tie.
    const lawAt = css.indexOf(law);
    const tracked = [...css.matchAll(/letter-spacing: 0\.0\dem/g)];
    expect(tracked.length).toBeGreaterThan(20);
    for (const m of tracked) expect(m.index, m[0]).toBeLessThan(lawAt);
    // The ⌘K chip is a Latin token an RTL paragraph must not reorder.
    expect(css).toMatch(/\.palette-btn, code, pre, kbd \{ direction: ltr; unicode-bidi: isolate;/);
  });

  it('the masthead popovers are a viewport sheet below md and an anchored menu from md', () => {
    expect(css).toMatch(/^\.connect-body \{ position: fixed; inset-inline: var\(--space-3\);/m);
    const md = css.indexOf('@media (min-width: 48rem) {\n  /* From md the popover is a menu');
    expect(md).toBeGreaterThan(-1);
    expect(css.slice(md, md + 700)).toContain(
      '.connect-body { position: absolute; inset-inline-start: auto; inset-inline-end: 0;',
    );
    // The skip link hides by clipping, never by a physical off-screen offset.
    expect(css).toContain(
      '.skip-link:not(:focus) { inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%);',
    );
    expect(css).not.toContain('-9999px');
  });

  it('places the subject nav as a bottom bar at base and a rail from md', () => {
    expect(css).toMatch(/\.subject-nav \{\s*position: fixed; inset-block-end: 0; inset-inline: 0;/);
    const md = css.slice(css.indexOf(mediaMin('md')));
    expect(md).toMatch(
      /\.subject-nav \{\s*inset-block: 0; inset-inline-end: auto; inline-size: var\(--shell-rail-size\)/,
    );
    expect(md).toContain(
      'body { padding-block-end: 0; padding-inline-start: var(--shell-rail-size); }',
    );
  });
});

describe('renderShell — every section belongs to a subject', () => {
  const html = renderShell();

  it('renders the body with the default subject and a nav of the four subjects', () => {
    expect(html).toContain('<body data-subject="fleet">');
    expect(html).toContain(
      '<nav class="subject-nav" id="subject-nav" aria-label="Sections" data-i18n-aria="subjectNav">',
    );
    for (const s of SUBJECTS) expect(html).toContain(`data-subject-link="${s}"`);
    expect(html).toContain('data-subject-link="fleet" aria-current="page"');
  });

  it('tags every body-level section with its subject', () => {
    const owned: Record<string, (typeof SUBJECTS)[number]> = {
      totals: 'fleet',
      'live-workers': 'fleet',
      'stat-tiles': 'fleet',
      fleet: 'fleet',
      flightbar: 'fly',
      searchbar: 'fly',
      'pr-review-panel': 'keeper',
      'pool-client-panel': 'keeper',
      'fleet-wisdom': 'keeper',
      'contributor-issue-list-panel': 'community',
      'publicity-panel': 'community',
      'contributor-standing-panel': 'community',
      'benchmark-panel': 'benchmark',
    };
    for (const [id, subject] of Object.entries(owned)) {
      const tag = tagFor(html, id);
      expect(tag, `#${id} exists`).toBeDefined();
      expect(tag, `#${id} → ${subject}`).toContain(`data-subject="${subject}"`);
    }
  });

  it('gives every body-level section class at least one stylesheet rule', () => {
    // The good-first-issues panel shipped for weeks with ZERO rules —
    // browser-blue links flush to the viewport edge — and nothing said a
    // word. This is the structural stop: a body-level section is a
    // designed surface, and a designed surface has a rule.
    const classes = [...html.matchAll(/\n {2}<(?:section|nav|main|p) class="([a-z-]+)"/g)].map(
      (m) => m[1]!,
    );
    expect(classes.length).toBeGreaterThan(10);
    for (const cls of classes) {
      expect(css, `.${cls} is styled`).toMatch(new RegExp(`(^|[\\s,])\\.${cls}[\\s,{:>]`, 'm'));
    }
  });

  it('points every nav anchor at a section its own subject owns (no dead ends)', () => {
    const links = [...html.matchAll(/href="#([^"]+)" data-subject-link="([a-z]+)"/g)];
    expect(links).toHaveLength(5);
    for (const [, id, subject] of links) {
      expect(tagFor(html, id!), `#${id} for ${subject}`).toContain(`data-subject="${subject}"`);
    }
  });

  it('keeps ONE global rail on every page: the same five places, a project page included (2026-09-27)', () => {
    // Benchmark was unreachable from inside a project: the project page
    // swapped the whole rail for its own tabs. NN/g's global-navigation rule
    // and M3's rail both say the top-level places stay put on every screen.
    const railOf = (page: string): string[] => {
      const nav = page.slice(page.indexOf('id="subject-nav"'), page.indexOf('</nav>'));
      return [...nav.matchAll(/data-(?:subject|global)-link="([a-z]+)"/g)].map((m) => m[1]!);
    };
    const places = ['fleet', 'fly', 'keeper', 'community', 'benchmark'];
    expect(railOf(html)).toEqual(places);
    expect(railOf(renderShell('demo'))).toEqual(places);
    // On a project page they lead to the fleet page's places, and Fleet is
    // marked as where the project lives.
    const project = renderShell('demo');
    expect(project).toContain('href="/?project=demo#benchmark-panel" data-global-link="benchmark"');
    expect(project).toMatch(/href="\/" data-global-link="fleet" aria-current="true"/);
    // The project's own subjects are its tab row, not the rail.
    const tabs = project.slice(project.indexOf('id="project-tabs"'));
    expect(tabs.slice(0, tabs.indexOf('</nav>'))).toContain('data-subject-link="board"');
    expect(html).not.toContain('id="project-tabs"');
  });

  it('a project page has six subjects (0018 tabs) and is marked as tabs at every width', () => {
    const project = renderShell('demo');
    expect(html).toContain('data-i18n="subjectFleet"');
    expect(project).toContain(
      '<body data-project="demo" data-subject="fleet" data-subject-mode="tabs">',
    );
    const links = [...project.matchAll(/data-subject-link="([a-z]+)"/g)].map((m) => m[1]);
    expect(links).toEqual(['fleet', 'board', 'keeper', 'plan', 'docs', 'data']);
    for (const key of [
      'subjectOverview',
      'subjectBoard',
      'subjectPlan',
      'subjectDocs',
      'subjectData',
    ]) {
      expect(project).toContain(`data-i18n="${key}"`);
    }
    // main#fleet is the CONTAINER of a project page's subjects, not one of them;
    // the fly sections join Overview there and the community sections join Keeper.
    expect(tagFor(project, 'fleet')).not.toContain('data-subject=');
    expect(tagFor(html, 'fleet')).toContain('data-subject="fleet"');
    expect(tagFor(project, 'flightbar')).toContain('data-subject="fleet"');
    expect(tagFor(project, 'contributor-standing-panel')).toContain('data-subject="keeper"');
  });

  it('carries every subject string in every locale', () => {
    for (const key of SUBJECT_KEYS) {
      for (const locale of LOCALE_NAMES)
        expect(STRINGS[locale][key], `${locale}.${key}`).toBeTruthy();
    }
  });

  it('renders the context rail on the fleet page only, hidden until the nav module fills it', () => {
    expect(html).toMatch(/<aside class="context-rail" id="context-rail"[^>]* hidden>/);
    expect(html).toContain('data-i18n="contextRailEmpty"');
    expect(renderShell('demo')).not.toContain('id="context-rail"');
    expect(css).toContain('.context-rail {');
    expect(css).toContain('body[data-rail="on"] > .context-rail');
  });

  it('ships the nav module in the DEFERRED chunk — self-initializing, nothing in core calls it', () => {
    expect(DEFERRED_OPERATOR_FEATURES).toContain('subject-nav');
    expect(PROJECT_PAGE_FEATURES).not.toContain('subject-nav');
  });
});

describe('subject-nav client — switching subjects', () => {
  let stacked = false;
  let wide = false;
  let mqListeners: Array<[string, () => void]> = [];

  beforeEach(() => {
    document.open();
    document.write(renderShell());
    document.close();
    window.localStorage.clear();
    stacked = false;
    wide = false;
    mqListeners = [];
    (window as unknown as { matchMedia: unknown }).matchMedia = (query: string) => ({
      get matches() {
        return query.includes('80rem') ? wide : stacked;
      },
      addEventListener: (_type: string, fn: () => void) => {
        mqListeners.push([query, fn]);
      },
    });
    (window as unknown as { scrollTo: unknown }).scrollTo = () => {};
    stubTranslator();
  });
  afterEach(async () => {
    // jsdom defers an anchor's fragment navigation to a later task (a real
    // browser navigates synchronously on click). Flush it here so the
    // stacked-regime test's un-prevented click cannot land its hash change
    // inside a later test.
    await new Promise((r) => setTimeout(r, 0));
    window.location.hash = '';
    await new Promise((r) => setTimeout(r, 0));
    stripTrackedListeners();
  });

  function boot(): void {
    new Function(subjectNavJs())();
  }
  function link(name: string): HTMLAnchorElement {
    return document.querySelector(`[data-subject-link="${name}"]`) as HTMLAnchorElement;
  }
  function tap(name: string): MouseEvent {
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    link(name).dispatchEvent(ev);
    return ev;
  }

  it('boots into the fleet subject and marks its link current', () => {
    // Server-rendered markup carries no data-nav: without the script every
    // subject is on the page. Boot is what turns the one-subject rule on.
    expect(document.body.dataset['nav']).toBeUndefined();
    boot();
    expect(document.body.dataset['nav']).toBe('on');
    expect(document.body.dataset['subject']).toBe('fleet');
    expect(link('fleet').getAttribute('aria-current')).toBe('page');
    expect(link('fly').getAttribute('aria-current')).toBeNull();
  });

  it('a tap on Fly switches the subject below lg without navigating', () => {
    boot();
    const ev = tap('fly');
    expect(ev.defaultPrevented).toBe(true);
    expect(document.body.dataset['subject']).toBe('fly');
    expect(link('fly').getAttribute('aria-current')).toBe('page');
    expect(window.localStorage.getItem('ap-subject')).toBe('fly');
    // The inactive subjects leave the page through the one state attribute.
    expect(document.getElementById('totals')?.getAttribute('data-subject-inactive')).toBe('true');
    expect(document.getElementById('flightbar')?.hasAttribute('data-subject-inactive')).toBe(false);
  });

  it('from lg up on the fleet page nothing is marked inactive — every subject stacks', () => {
    stacked = true;
    boot();
    tap('keeper');
    expect(document.querySelector('[data-subject-inactive]')).toBeNull();
  });

  it('from xl the fleet page gains the context rail — lanes and the Keeper queue move beside the reader, and back below it', () => {
    stacked = true;
    wide = true;
    boot();
    const rail = document.getElementById('context-rail')!;
    expect(rail.hidden).toBe(false);
    expect(document.body.dataset['rail']).toBe('on');
    for (const id of ['live-workers', 'pr-review-panel', 'pool-client-panel']) {
      expect(document.getElementById(id)!.parentElement, id).toBe(rail);
    }
    expect(document.getElementById('totals')!.parentElement).toBe(document.body);
    // Every railed section is hidden in this fixture: the rail says so.
    expect((rail.querySelector('.context-rail-empty') as HTMLElement).hidden).toBe(false);
    // Nothing is marked inactive — the rail's sections are part of the stacked page.
    expect(document.querySelector('[data-subject-inactive]')).toBeNull();

    // The window narrows: every section returns to where the server put it, in order.
    wide = false;
    for (const [query, fn] of mqListeners) if (query.includes('80rem')) fn();
    expect(rail.hidden).toBe(true);
    expect(document.body.dataset['rail']).toBeUndefined();
    const ids = Array.from(document.body.children)
      .map((k) => k.id)
      .filter(Boolean);
    expect(ids.indexOf('live-workers')).toBe(ids.indexOf('totals') + 1);
    // Epic 0030 slice 3 (docs/HIERARCHY.md): the project cards come before what
    // waits on a human, so the Keeper panels now follow <main>, not the tiles.
    expect(ids.indexOf('pr-review-panel')).toBe(ids.indexOf('fleet') + 1);
    expect(ids.indexOf('pool-client-panel')).toBe(ids.indexOf('pr-review-panel') + 1);
  });

  it("the rail's empty line yields the moment a railed section shows content", () => {
    stacked = true;
    wide = true;
    boot();
    const rail = document.getElementById('context-rail')!;
    const empty = rail.querySelector('.context-rail-empty') as HTMLElement;
    expect(empty.hidden).toBe(false);
    document.getElementById('live-workers')!.hidden = false;
    // The hidden-attribute observer re-marks on the next microtask/task.
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(empty.hidden).toBe(true);
        resolve();
      }, 0);
    });
  });

  it('a project page never grows a rail, however wide', () => {
    document.open();
    document.write(renderShell('demo'));
    document.close();
    stacked = true;
    wide = true;
    boot();
    expect(document.getElementById('context-rail')).toBeNull();
    expect(document.body.dataset['rail']).toBeUndefined();
  });

  it('a project page is tabs at every width: a wide window still shows one subject', () => {
    document.open();
    document.write(renderShell('demo'));
    document.close();
    stacked = true;
    boot();
    const ev = tap('docs');
    expect(ev.defaultPrevented).toBe(true);
    expect(document.body.dataset['subject']).toBe('docs');
    expect(document.getElementById('totals')?.getAttribute('data-subject-inactive')).toBe('true');
  });

  it('focus mode hides the chrome through one body attribute and Escape brings it back', () => {
    boot();
    const toggle = document.getElementById('focus-toggle') as HTMLButtonElement;
    const exit = document.getElementById('focus-exit') as HTMLButtonElement;
    expect(exit.hidden).toBe(true);
    toggle.click();
    expect(document.body.dataset['focus']).toBe('on');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(exit.hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.body.dataset['focus']).toBeUndefined();
    expect(exit.hidden).toBe(true);
    // Never persisted: nothing about focus reaches localStorage.
    expect(window.localStorage.getItem('ap-focus')).toBeNull();
  });

  it('Ctrl+K opens the palette with the page’s places and actions, typing filters, Enter runs', () => {
    document.open();
    document.write(renderShell('demo'));
    document.close();
    stubTranslator();
    boot();
    const dialog = document.getElementById('palette') as HTMLDialogElement;
    expect(dialog.hasAttribute('open')).toBe(false);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }),
    );
    expect(dialog.hasAttribute('open')).toBe(true);
    const labels = () =>
      [...document.querySelectorAll('#palette-list li')].map((li) => li.textContent);
    expect(labels()).toEqual(
      expect.arrayContaining(['paletteGoTo:Docs', 'paletteTheme:dark', 'focusMode', 'tour']),
    );

    const input = document.getElementById('palette-input') as HTMLInputElement;
    input.value = 'docs';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(labels()).toEqual(['paletteGoTo:Docs']);
    expect(input.getAttribute('aria-activedescendant')).toBe('palette-opt-0');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.body.dataset['subject']).toBe('docs');
  });

  it('the masthead offers ⌘K from md and the shell carries one dialog for it', () => {
    const html = renderShell();
    expect(html).toContain('id="palette-btn"');
    expect(html).toContain('<dialog class="palette" id="palette" aria-labelledby="palette-title">');
    expect(html).toContain('role="combobox"');
    expect(css).toContain('.palette-btn { display: none;');
    expect(css.slice(css.indexOf(mediaMin('md')))).toContain(
      '.palette-btn { display: inline-flex;',
    );
    expect(css).toContain('body[data-focus="on"] .masthead, body[data-focus="on"] .subject-nav');
  });

  it('the Keeper place shows how many things wait on a human, and says so to a reader', async () => {
    const panel = document.getElementById('pr-review-panel') as HTMLElement;
    panel.hidden = false;
    panel.innerHTML = '<div class="pr-review-item"></div><div class="pr-review-item"></div>';
    boot();
    const badge = link('keeper').querySelector('.subject-badge') as HTMLElement;
    expect(badge.textContent).toBe('2');
    expect(badge.hidden).toBe(false);
    expect(link('keeper').getAttribute('aria-label')).toBe('Keeper, keeperWaiting:2');
    // The panel empties on a later poll; the observer recounts.
    panel.hidden = true;
    await new Promise((r) => setTimeout(r, 0));
    expect(badge.hidden).toBe(true);
    expect(link('keeper').getAttribute('aria-label')).toBe('Keeper');
  });

  it('the Keeper queue lists everything waiting on a human — source, what, why, one exit action — keyboard-first', () => {
    const pr = document.getElementById('pr-review-panel') as HTMLElement;
    pr.hidden = false;
    pr.innerHTML =
      '<div class="pr-review-item"><div class="pr-review-head"><a class="pr-review-number" href="#x">#7</a>' +
      '<span class="chip" data-tip="gate green, one approval">✓ merge</span></div><p class="pr-review-pr-title">Fix nav</p>' +
      '<div class="pr-review-actions"><button type="button" data-pr-review-execute="7">Apply</button></div></div>';
    const pool = document.getElementById('pool-client-panel') as HTMLElement;
    pool.hidden = false;
    pool.innerHTML =
      '<div class="pool-client-item"><div class="pool-client-head"><span class="pool-client-number">#9</span>' +
      '<span class="chip">claim</span></div><p class="pool-client-issue-title">Add dark mode</p>' +
      '<div class="pool-client-actions"><button type="button" data-pool-client-execute="9">Claim</button></div></div>';
    boot();
    const queue = document.getElementById('keeper-queue') as HTMLElement;
    expect(queue.hidden).toBe(false);
    expect(queue.dataset['subject']).toBe('keeper');
    // Placed as the first Keeper section: right before the PR review panel.
    expect(queue.nextElementSibling).toBe(pr);
    const rows = queue.querySelectorAll('.keeper-queue-item');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.querySelector('.keeper-queue-source')!.textContent).toBe('PR');
    expect(rows[0]!.querySelector('.keeper-queue-open')!.textContent).toBe('#7 Fix nav');
    expect(rows[0]!.querySelector('.keeper-queue-why')!.textContent).toBe('✓ merge');
    expect(rows[0]!.querySelector('.keeper-queue-open')!.getAttribute('data-tip')).toBe(
      'gate green, one approval',
    );
    expect(rows[0]!.querySelector('.keeper-queue-act')!.textContent).toBe('Apply');
    expect(rows[1]!.querySelector('.keeper-queue-source')!.textContent).toBe('Pool');
    // The badge and the queue count the same things.
    expect(link('keeper').querySelector('.subject-badge')!.textContent).toBe('2');

    // "a" acts through the panel's own button; j moves the roving focus.
    let applied = 0;
    pr.querySelector('button')!.addEventListener('click', () => applied++);
    const first = rows[0]!.querySelector('.keeper-queue-open') as HTMLElement;
    first.focus();
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(applied).toBe(1);
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true }));
    const second = rows[1]!.querySelector('.keeper-queue-open') as HTMLElement;
    expect(document.activeElement).toBe(second);
    expect(second.getAttribute('tabindex')).toBe('0');
    expect(first.getAttribute('tabindex')).toBe('-1');

    // Open lands on the item itself: scrolled into view, its first control focused.
    let scrolled = 0;
    (pool.querySelector('.pool-client-item') as HTMLElement).scrollIntoView = () => {
      scrolled++;
    };
    second.click();
    expect(scrolled).toBe(1);
    expect(document.activeElement).toBe(pool.querySelector('button'));

    // An identical tick rewrites nothing: the same row nodes survive a re-mark.
    document.dispatchEvent(new CustomEvent('ap:subjects-changed'));
    expect(queue.querySelectorAll('.keeper-queue-item')[0]).toBe(rows[0]);
  });

  it('a settled item — a triage plan already answered with "skip" — waits on nobody and leaves the queue and the count', () => {
    const triage = document.getElementById('pr-review-panel') as HTMLElement;
    // Any Keeper section will do for the census; the item's own class names decide.
    triage.hidden = false;
    triage.innerHTML =
      '<div class="issue-triage-item"><div class="issue-triage-head"><span class="issue-triage-number">#40</span>' +
      '<span class="chip issue-triage-badge issue-triage-badge-skip"><svg class="icon icon-skip-forward" aria-hidden="true"></svg>skip</span></div><p class="issue-triage-issue-title">Old</p></div>' +
      '<div class="issue-triage-item"><div class="issue-triage-head"><span class="issue-triage-number">#49</span>' +
      '<span class="chip issue-triage-badge issue-triage-badge-accept">✓ accept</span></div><p class="issue-triage-issue-title">New</p></div>';
    boot();
    const rows = document.querySelectorAll('#keeper-queue .keeper-queue-item');
    expect(Array.from(rows).map((r) => r.querySelector('.keeper-queue-open')!.textContent)).toEqual(
      ['#49 New'],
    );
    expect(link('keeper').querySelector('.subject-badge')!.textContent).toBe('1');
  });

  it('on a project page the queue leads the Keeper subject, and Open unfolds the collapsed rituals at the item (2026-09-30)', () => {
    // The queue landed AFTER the panels it lists — every item read twice.
    const main = document.getElementById('fleet') as HTMLElement;
    const rituals = document.createElement('details');
    rituals.className = 'keeper-rituals';
    rituals.dataset['subject'] = 'keeper';
    rituals.innerHTML =
      '<summary>Rituals</summary><div class="keeper-rituals-body"><section class="backlog-panel">' +
      '<ul><li class="backlog-item"><span>Old task</span><button type="button" data-task-done="t1">Mark done</button></li></ul>' +
      '</section></div>';
    main.appendChild(rituals);
    const pr = document.getElementById('pr-review-panel') as HTMLElement;
    pr.hidden = false;
    pr.innerHTML = '<div class="pr-review-item"><p class="pr-review-pr-title">Fix nav</p></div>';
    boot();
    const queue = document.getElementById('keeper-queue') as HTMLElement;
    expect(queue.nextElementSibling).toBe(rituals);
    const rows = queue.querySelectorAll('.keeper-queue-item');
    const backlogRow = Array.from(rows).find(
      (r) => r.querySelector('.keeper-queue-source')!.textContent === 'Backlog',
    )!;
    expect(rituals.open).toBe(false);
    (rituals.querySelector('.backlog-item') as HTMLElement).scrollIntoView = () => {};
    (backlogRow.querySelector('.keeper-queue-open') as HTMLElement).click();
    expect(rituals.open).toBe(true);
    expect(document.activeElement).toBe(rituals.querySelector('[data-task-done]'));
  });

  it('the Keeper queue is never built for an empty queue; a settled item becomes the session history', async () => {
    boot();
    expect(document.getElementById('keeper-queue')).toBeNull();
    const pr = document.getElementById('pr-review-panel') as HTMLElement;
    pr.hidden = false;
    pr.innerHTML =
      '<div class="pr-review-item"><p class="pr-review-pr-title">One</p></div>' +
      '<div class="pr-review-item"><p class="pr-review-pr-title">Two</p></div>';
    await new Promise((r) => setTimeout(r, 0));
    const queue = document.getElementById('keeper-queue') as HTMLElement;
    expect(queue.hidden).toBe(false);
    expect(queue.querySelector('.keeper-queue-settled')).toBeNull();
    // One item settles: the title records it, the list keeps the other.
    pr.innerHTML = '<div class="pr-review-item"><p class="pr-review-pr-title">Two</p></div>';
    await new Promise((r) => setTimeout(r, 0));
    expect(queue.querySelectorAll('.keeper-queue-item')).toHaveLength(1);
    expect(queue.querySelector('.keeper-queue-settled')?.textContent).toBe(
      ' · keeperQueueSettled:1',
    );
    // The last one settles too: the queue stays, saying the session cleared two.
    pr.hidden = true;
    await new Promise((r) => setTimeout(r, 0));
    expect(queue.hidden).toBe(false);
    expect(queue.querySelectorAll('.keeper-queue-item')).toHaveLength(0);
    expect(queue.querySelector('.keeper-queue-title')?.textContent).toBe(
      'Nothing waiting on you · keeperQueueSettled:2',
    );
    // ...and the badge is honest: nothing waits.
    expect((link('keeper').querySelector('.subject-badge') as HTMLElement).hidden).toBe(true);
  });

  it('re-marks the sections renderProjectPage rebuilds when the page announces them', () => {
    document.open();
    document.write(renderShell('demo'));
    document.close();
    boot();
    tap('board');
    const main = document.getElementById('fleet') as HTMLElement;
    const tasks = document.createElement('section');
    tasks.dataset['subject'] = 'board';
    const docs = document.createElement('section');
    docs.dataset['subject'] = 'docs';
    main.append(tasks, docs);
    document.dispatchEvent(new CustomEvent('ap:subjects-changed'));
    expect(tasks.hasAttribute('data-subject-inactive')).toBe(false);
    expect(docs.getAttribute('data-subject-inactive')).toBe('true');
  });

  it('from lg up the anchor jump IS the navigation — the click is not prevented', () => {
    stacked = true;
    boot();
    const ev = tap('keeper');
    expect(ev.defaultPrevented).toBe(false);
    expect(link('keeper').getAttribute('aria-current')).toBe('page');
  });

  it('a deep link lands on the subject that owns the anchored section', () => {
    window.location.hash = '#pool-client-panel';
    boot();
    expect(document.body.dataset['subject']).toBe('keeper');
  });

  it('a deep link to a project panel the first state tick renders lands once it renders, then lets go', () => {
    // An anomaly chip links to /p/<id>#health: the Health list is built by
    // renderProjectPage on the first state tick, after this module boots.
    document.open();
    document.write(renderShell('demo'));
    document.close();
    window.location.hash = '#health';
    boot();
    expect(document.body.dataset['subject']).toBe('fleet');
    const health = document.createElement('section');
    health.id = 'health';
    health.dataset['subject'] = 'data';
    (document.getElementById('fleet') as HTMLElement).append(health);
    document.dispatchEvent(new CustomEvent('ap:subjects-changed'));
    expect(document.body.dataset['subject']).toBe('data');
    expect(health.hasAttribute('data-subject-inactive')).toBe(false);
    // Landed once: the next tab the reader picks is not pulled back to it.
    tap('board');
    document.dispatchEvent(new CustomEvent('ap:subjects-changed'));
    expect(document.body.dataset['subject']).toBe('board');
  });

  it('says "nothing here yet" for a subject whose sections are all hidden, never on the fleet', () => {
    boot();
    // Every keeper section is server-rendered hidden until a poll fills it.
    tap('keeper');
    expect((document.getElementById('subject-empty') as HTMLElement).hidden).toBe(false);
    // data-empty (a style hook), never aria-disabled: the link still works.
    expect(link('keeper').getAttribute('data-empty')).toBe('true');
    expect(link('keeper').hasAttribute('aria-disabled')).toBe(false);
    tap('fleet');
    expect((document.getElementById('subject-empty') as HTMLElement).hidden).toBe(true);
  });

  it('an identical tick writes nothing — the hidden-attribute observer cannot loop', async () => {
    boot();
    const writes: MutationRecord[] = [];
    const nav = document.getElementById('subject-nav') as HTMLElement;
    const mo = new MutationObserver((records) => writes.push(...records));
    mo.observe(nav, { attributes: true, subtree: true, attributeOldValue: true });
    (document.getElementById('pool-client-panel') as HTMLElement).hidden = true; // already hidden
    await new Promise((r) => setTimeout(r, 0));
    mo.disconnect();
    expect(
      writes.map(
        (r) =>
          ((r.target as Element).getAttribute('data-subject-link') ??
            (r.target as Element).tagName) +
          ' ' +
          r.attributeName +
          ' was=' +
          r.oldValue +
          ' now=' +
          (r.target as Element).getAttribute(r.attributeName!),
      ),
    ).toEqual([]);
  });
});
