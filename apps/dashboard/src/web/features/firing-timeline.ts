// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The project page's "Per-firing trace" panel cluster — one expandable row
 * per firing (`firingTraceSection`) plus its own Firing Replay viewer
 * (trace drill-down, diff view, step-through playback), extracted out of
 * `shell.ts`'s `fleetJs()` into its own file under `web/features/` (epic
 * 0002 "shell decomposition", SHELL HUB RELIEF — see
 * docs/epics/0002-shell-decomposition.md).
 * `web/shell.ts`'s `clientJs()` calls this module indirectly through
 * `featureModulesJs()`, so the return value — not this file's compiled
 * source — is what lands in the served text; moving the functions (not
 * splicing them) is therefore zero behavior change. It is served in the
 * deferred `/panels.js` chunk (board ap-muo35gze-1, web/chunks.ts), not the
 * render-blocking `/app.js`; its state maps and the guarded
 * `firingTimelineSection(c)` entry stay in core (`firing-timeline-state.ts`).
 * `discoverFeatureModules('web/features')` finds this file's `firingTimelineJs`
 * export the same way it already finds every other extracted module's own.
 * This file carries real relative-import splices of its own —
 * `groupByFiring`/`firingLogEntry` (from `web/activity-log.ts`),
 * `trajectorySignalOf`/`firingTimelineRowMeta` (from `web/flight-metrics.ts`,
 * `firingTimelineRowMeta` calling `trajectorySignalOf` internally the same
 * same-module-call pattern `flightVerdictOf` already uses),
 * `diffLineClass`/`diffLinesForStep`/`diffToggleTip` (from
 * `web/diff-view.ts`), and `clampReplayStep`/`replayNav` (from
 * `web/replay-nav.ts`, `replayNav` calling `clampReplayStep` internally) —
 * now resolved relative to this file instead of `shell.ts`.
 * This cluster owns its state maps (`openFirings`/`firingActivityExtra`/
 * `firingActivityLoading`/`openDiffs`/`firingDiffExtra`/`firingDiffLoading`/
 * `replaySteps`, declared in core by `firing-timeline-state.ts`) AND its own
 * five click handlers plus one keydown handler (event-delegated on
 * `document`, mirroring the phase-toggle handler that stays inline in
 * `fleetJs()` for `openPhases`) — the same self-contained-state shape
 * `landing.ts`'s own `landingRestarting` cluster already proved extractable,
 * just with more state and more handlers since this cluster is a full
 * drill-down/diff/replay feature rather than a single toggle.
 * `fleetJs()`'s own `detailSectionSigsFor` (change-detection for the Details
 * panel's subsection re-render) reads those maps bare on every render, which
 * is why their declarations stay in core while this module is deferred.
 * `firingCallsign`/`CALLSIGN_WORDS` stay inline in `fleetJs()` instead of
 * moving with this cluster — `liveFiring`/`liveFirings` (broadly shared, the
 * live-worker card and others read them) also call `firingCallsign` as an
 * injected function, not just this cluster's own row rendering — the same
 * "shared helper stays behind, the moved cluster calls it as a bare hoisted
 * identifier" shape the issue-triage cut's own `decisionItemHeadMeta`
 * relocation already established. `el`/`tipChip`/`taskMap`/`flightHeadlineOf`/
 * `fmtAgo`/`guardDenialChipMeta`/`actRow`/`lastFleetState`/`lastFleetSig`/
 * `renderFleet`/`rerenderSoon` all stay inline too — broadly shared across
 * many panels beyond this cluster (or, for `lastFleetState`/`lastFleetSig`/
 * `renderFleet`, fleet-wide module state/functions already relied on the
 * same cross-module hoisted-read/call shape by `web/features/landing.ts`'s
 * own click handler) — called/read by name inside this cluster's functions,
 * hoisting the same way every whole-region move in this epic already relies
 * on.
 * `firingTraceSection(c)` (declared below) is called from core's guarded
 * `firingTimelineSection(c)` entry, which `fleetJs()`'s `firingTimelineNode(c)`
 * calls.
 * i18n (board web-msnsndki-dz3vn1): the Firing Replay playback controls —
 * the "Step through" toggle and the Prev / Next / Exit bar — carry
 * `data-i18n` / `data-i18n-aria` / `data-i18n-tip` keys (`replay*` in
 * `@autopilot/tokens`' `STRINGS`) next to their English literals, so
 * `translateDom()` (called by `renderFleet()` after every rebuild, and by a
 * mid-session locale switch) repaints them in place. The "Step N of M"
 * position label is an aria-live region whose text `replayNav()` composes,
 * so the bundle's `tr` is injected into that spliced helper (the
 * `flightProgressOf` route) and the label carries a `data-i18n-template`
 * plus a `data-i18n-args` `{step}`/`{total}` map for the sweep, never a
 * fixed-text `data-i18n` tag. The same row's "View diff" / "Hide diff"
 * toggle carries one state-aware key for its text AND aria-label
 * (`diffView` / `diffHide` — the two are identical) plus a matching tip key,
 * and the "Loading full trace…" / "Loading diff…" / "No diff available"
 * placeholders each carry their own `data-i18n`; the position label itself
 * stays English until `replayNav()` takes a template. The row's own count /
 * started-ago tips carry `firingCountTip` / `firingStartedTip` (their labels
 * are `firingTimelineRowMeta()`'s composed strings and stay as-is), and the
 * "🔧 auto-fixed" chip carries `autoFixed` / `autoFixedTip` /
 * `autoFixedAria` — the same three keys the flight log's copy of that chip
 * (`shell.ts`'s `flightLogSection()`) carries, so one set serves both.
 */
import { groupByFiring, firingLogEntry } from '../activity-log.js';
import { trajectorySignalOf, firingTimelineRowMeta } from '../flight-metrics.js';
import { diffLineClass, diffLinesForStep, diffToggleTip } from '../diff-view.js';
import { clampReplayStep, replayNav } from '../replay-nav.js';

/** The "Per-firing trace" panel cluster client — vanilla, external (keeps CSP script-src 'self'). */
export function firingTimelineJs(): string {
  return `
// The state maps (openFirings, firingActivityExtra, firingActivityLoading,
// openDiffs, firingDiffExtra, firingDiffLoading, replaySteps) are declared
// in core by firing-timeline-state.ts: shell.ts's detailSectionSigsFor reads
// them on every render, and this module rides /panels.js (defer).
// groupByFiring/firingLogEntry are generated FROM web/activity-log.ts below
// (epic 0002 "shell decomposition", slice 2) — their real compiled source
// via .toString(), not a hand-retyped copy. They can no longer drift apart.
${groupByFiring.toString()}
${firingLogEntry.toString()}
// trajectorySignalOf is generated FROM web/flight-metrics.ts below (epic
// 0002 "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
// firingTimelineRowMeta (embedded next) calls it directly, the same
// same-module-call pattern it already uses for flightVerdictOf.
${trajectorySignalOf.toString()}
// firingTimelineRowMeta is generated FROM web/flight-metrics.ts below (epic
// 0002 "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${firingTimelineRowMeta.toString()}
// diffLineClass/diffLinesForStep/diffToggleTip are generated FROM
// web/diff-view.ts below (Firing Replay viewer, diff-capture + per-step diff
// slices, BOARD web-msnt26yk-5fzo6j; diffToggleTip added for the app-wide
// interactivity audit v2, web-msm66jlc-gm4oom) — their real compiled source
// via .toString(), not a hand-retyped copy. They can no longer drift apart;
// firingTraceSection (below) calls diffLineClass to color each patch line
// and diffLinesForStep to narrow the patch to the current replay step's file.
${diffLineClass.toString()}
${diffLinesForStep.toString()}
${diffToggleTip.toString()}
// clampReplayStep/replayNav are generated FROM web/replay-nav.ts below
// (Firing Replay viewer, step-through slice, BOARD web-msnt26yk-5fzo6j) —
// their real compiled source via .toString(), not a hand-retyped copy. They
// can no longer drift apart; replayNav calls clampReplayStep internally, and
// firingTraceSection (below) calls replayNav to drive the playback
// controls.
${clampReplayStep.toString()}
${replayNav.toString()}
// The commit-time independent review (docs/BACKLOG-999.md C5, board
// ap-mui7mo5i-1) that FlightEntry.review carries: one summary line — model
// and finding count, "no findings", or why it was skipped — as a template
// the locale sweep repaints, then the findings as a list the summary names.
// The findings are the reviewer's own words: textContent only, no key.
function firingReviewNode(r, id) {
  var box = el('div', 'firing-review');
  var reviewed = r.status === 'reviewed';
  var n = reviewed ? r.findings.length : 0;
  var key = !reviewed ? 'reviewSkipped' : n ? 'reviewFindings' : 'reviewClean';
  var args = reviewed ? { model: r.model, n: n } : { reason: r.reason };
  var summary = el('p', 'muted firing-review-head', tr(key, args));
  summary.id = id;
  summary.setAttribute('data-i18n-template', key);
  summary.setAttribute('data-i18n-args', JSON.stringify(args));
  summary.setAttribute('tabindex', '0');
  summary.setAttribute('data-tip', tr('reviewTip'));
  summary.setAttribute('data-i18n-tip', 'reviewTip');
  box.appendChild(summary);
  if (!n) return box;
  var list = el('ul', 'firing-detail');
  list.setAttribute('aria-labelledby', id);
  for (var j = 0; j < n; j++) {
    var finding = r.findings[j];
    var item = el('li');
    item.appendChild(el('span', 'chip sev-' + finding.severity, finding.severity));
    if (finding.file) item.appendChild(el('code', null, finding.file));
    item.appendChild(document.createTextNode(' ' + finding.problem));
    list.appendChild(item);
  }
  box.appendChild(list);
  return box;
}
// The "who did what, when, in which firing" view — one expandable row per
// firing, newest first, joined against the flight log for its headline.
function firingTraceSection(c) {
  var acts = c.activity || [];
  if (!acts.length) return null;
  var groups = groupByFiring(acts);
  var wrap = el('div', 'firing-timeline');
  // Task lookup for headline resolution — built once, shared by every row.
  var traceTaskById = taskMap(c.tasks);
  for (var i = 0; i < groups.length; i++) {
    var g = groups[i];
    var f = firingLogEntry(c, g.firingId);
    var isOpen = openFirings[c.id] === g.firingId;
    // The row is a plain flex container, NOT a <button> (board ap-mupzhat7-0):
    // HTML's content model for <button> forbids any descendant with a
    // tabindex attribute, and every roving field below carries one. The
    // disclosure control is the headline <button> itself (aria-expanded, the
    // click delegation's [data-firing-toggle]); the fields sit beside it,
    // and a click on any of them forwards to that button (firingRowToggleFor
    // below) so the whole row still toggles, as it did when it WAS the button.
    // The open state rides .firing-open for the row's accent chrome.
    var row = el('div', 'firing-toggle' + (isOpen ? ' firing-open' : ''));
    var meta = firingTimelineRowMeta(g, f, traceTaskById, flightHeadlineOf, fmtAgo);
    var headlineEl = document.createElement('button');
    headlineEl.type = 'button';
    headlineEl.className = 'firing-headline';
    headlineEl.textContent = meta.headlineDisplay;
    headlineEl.setAttribute('data-firing-toggle', g.firingId);
    headlineEl.setAttribute('data-firing-pid', c.id);
    headlineEl.setAttribute('aria-expanded', String(isOpen));
    // An explicit tabindex="0" enrolls the button in the row's roving set as
    // its leading stop — the seeding loop below walks [tabindex] fields.
    headlineEl.setAttribute('tabindex', '0');
    headlineEl.setAttribute('data-tip', meta.headline);
    // D1 ATTRIBUTE PAYLOAD (epic 0015): the button's own text (the 64-char
    // truncated headline) already names it, so the full headline rides
    // aria-describedby into a visually-hidden span instead of an aria-label
    // duplicating data-tip verbatim (same fix as the flight-map fnodes). The
    // desc lands AFTER the row in the wrap — inside the button its text
    // would join the button's accessible name (a button names itself from
    // its contents, sr-only text included).
    var headlineDescId = 'firing-headline-desc-' + c.id + '-' + i;
    headlineEl.setAttribute('aria-describedby', headlineDescId);
    row.appendChild(headlineEl);
    if (meta.showCallsign) {
      row.appendChild(
        tipChip(firingCallsign(g.firingId), meta.callsignTip, meta.callsignAriaLabel, 'firing-callsign'),
      );
    }
    if (meta.verdict) {
      var verdictEl = el('span', meta.verdictClass, meta.verdict);
      verdictEl.setAttribute('tabindex', '0');
      verdictEl.setAttribute('data-tip', meta.verdictTip);
      verdictEl.setAttribute('aria-label', meta.verdictAriaLabel);
      row.appendChild(verdictEl);
    }
    // Same notable-event chips the flight-log rows carry (headless-surfacing
    // sweep, board web-msnqqjmd-9bx0wd) — the trace row already joins its
    // flight-log entry, so a bounced or rescued firing reads the same here.
    if (f && f.autoformatRescued) {
      // i18n (board web-msnsndki-dz3vn1): the chip's text, tip and aria-label
      // each carry a key — the flight log's copy of this chip (shell.ts)
      // carries the same three, so a rescued firing reads the same in both.
      // Epic 0025 slice 2 continuation (icons, board web-mtzpcw6f-26443t): a
      // wrench icon replaces the 🔧 glyph STRINGS used to bake into the text
      // — setSweptText() (features/locale.ts) already keeps a leading icon
      // child across the [data-i18n] sweep this chip carries.
      var autoFixedChip = tipChip(
        'auto-fixed',
        'The gate failed a formatting check; mechanical remediation fixed it automatically and this firing shipped clean instead of reverting.',
        'auto-fixed: formatting was mechanically remediated before this firing shipped',
        'flight-autoformat-chip',
        'wrench',
      );
      autoFixedChip.setAttribute('data-i18n', 'autoFixed');
      autoFixedChip.setAttribute('data-i18n-tip', 'autoFixedTip');
      autoFixedChip.setAttribute('data-i18n-aria', 'autoFixedAria');
      row.appendChild(autoFixedChip);
    }
    if (f && f.guardDenials) {
      var guardMeta = guardDenialChipMeta(f.guardDenials);
      // A shield icon replaces the 🛡️ glyph guardDenialChipMeta used to bake
      // into its label — same setSweptText() coverage as the chip above, this
      // one via the [data-i18n-template] sweep.
      var guardChip = tipChip(
        guardMeta.label,
        guardMeta.tip,
        guardMeta.ariaLabel,
        'flight-guard-chip',
        'shield',
      );
      // i18n (board web-msnsndki-dz3vn1): text, tip and aria-label each wrap
      // the live denial count, so all three ride the template sweeps with {n}
      // from the args map — the flight log's copy of this chip (shell.ts)
      // carries the same three keys, so a bounced firing reads the same in both.
      guardChip.setAttribute('data-i18n-template', 'flightGuardChip');
      guardChip.setAttribute('data-i18n-tip-template', 'flightGuardChipTip');
      guardChip.setAttribute('data-i18n-aria-template', 'flightGuardChipAria');
      guardChip.setAttribute('data-i18n-args', JSON.stringify({ n: f.guardDenials }));
      row.appendChild(guardChip);
    }
    var countEl = el('span', 'firing-count', meta.countLabel);
    countEl.setAttribute('tabindex', '0');
    // i18n: only the tip is tagged — the label is meta's composed count.
    countEl.setAttribute('data-tip', 'Tool calls and activity recorded for this firing');
    countEl.setAttribute('data-i18n-tip', 'firingCountTip');
    countEl.setAttribute('aria-label', meta.countLabel);
    row.appendChild(countEl);
    if (meta.redundancyLabel) {
      // Epic 0025: the repeat icon leads the chip (was a baked-in ⟲).
      row.appendChild(
        tipChip(meta.redundancyLabel, meta.redundancyTip, meta.redundancyAriaLabel, 'chip-anomaly firing-redundancy', 'repeat'),
      );
    }
    var agoEl = el('span', 'muted firing-ago', meta.startedAgo);
    agoEl.setAttribute('tabindex', '0');
    agoEl.setAttribute('data-tip', 'When this firing started');
    agoEl.setAttribute('data-i18n-tip', 'firingStartedTip');
    agoEl.setAttribute('aria-label', meta.startedAgoAriaLabel);
    row.appendChild(agoEl);
    // D1 TAB-STOP ROVING (board web-mtd1wyte-ssntzi): the fields above each
    // set tabindex="0" — up to ~8 Tab stops PER ROW, the same per-row
    // multiplier the flight-log rows already fixed. Only the FIRST field
    // (the headline button) stays a real Tab stop; Left/Right/Home/End walk
    // the rest (delegated handlers below). Seeded here, once the row is
    // fully assembled, because every chip after the headline is conditional
    // — "which fields exist" is only knowable now.
    var rovingFields = row.querySelectorAll('[tabindex]');
    for (var rf = 0; rf < rovingFields.length; rf++) {
      rovingFields[rf].setAttribute('tabindex', rf === 0 ? '0' : '-1');
    }
    wrap.appendChild(row);
    // .sr-only is position:absolute, so this adds no phantom flex-gap row
    // to the .firing-timeline column.
    var headlineDesc = el('span', 'sr-only', meta.headline);
    headlineDesc.id = headlineDescId;
    wrap.appendChild(headlineDesc);
    if (isOpen) {
      if (f && f.review) wrap.appendChild(firingReviewNode(f.review, 'firing-review-' + c.id + '-' + i));
      var cacheKey = c.id + ':' + g.firingId;
      var fullTrace = firingActivityExtra[cacheKey];
      // An EMPTY fetched trace must not shadow the entries already in state:
      // [] is truthy, so a bare || kept rendering a blank drill-down whenever
      // the trace endpoint answered with nothing (older server, truncated
      // events, or a test's catch-all fetch mock). Fall back unless the fetch
      // actually brought rows.
      var traceEntries = fullTrace && fullTrace.length ? fullTrace : g.entries;
      // Firing Replay viewer, step-through slice (BOARD web-msnt26yk-5fzo6j):
      // a number in replaySteps[cacheKey] means playback mode is active — show
      // just that one step plus Prev/Next/Exit, instead of the full list. The
      // index survives a trace that's still lazy-loading (fewer entries now,
      // more once the fetch lands) since replayNav reclamps it every render.
      var replayIndex = replaySteps[cacheKey];
      var inReplay = typeof replayIndex === 'number';
      if (inReplay) {
        // i18n (board web-msnsndki-dz3vn1): the bundle's tr rides into the
        // spliced helper so the "Step N of M" label is painted in the active
        // locale at build, the same injection route flightProgressOf takes.
        var nav = replayNav(replayIndex, traceEntries.length, tr);
        var replayUl = el('ul', 'activity firing-detail firing-replay-single');
        if (traceEntries.length) replayUl.appendChild(actRow(traceEntries[nav.index], true));
        // D1 TAB-STOP ROVING: the single replayed row is still an .activity
        // group (sentence + step-cost meta) — seed it so it has exactly one
        // Tab stop like every other list. Left/Right here move between those
        // two fields; the replay's own step scrubbing lives on .replay-nav.
        seedRoving(replayUl, '[tabindex]');
        wrap.appendChild(replayUl);
        var navBar = el('div', 'replay-nav');
        var prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'replay-nav-btn';
        prevBtn.setAttribute('data-replay-prev', g.firingId);
        prevBtn.setAttribute('data-replay-pid', c.id);
        prevBtn.disabled = !nav.canPrev;
        // D1 ATTRIBUTE PAYLOAD (epic 0015): aria-label states the action
        // concisely — the full sentence lives in data-tip alone.
        // i18n (board web-msnsndki-dz3vn1): text, aria-label and tip each
        // carry their STRINGS key so translateDom() — renderFleet()'s own
        // post-render sweep AND a mid-session locale switch — repaints them
        // in place; the English literals stay as the byte-identical default.
        prevBtn.setAttribute('aria-label', 'Previous action');
        prevBtn.setAttribute('data-i18n-aria', 'replayPrevAria');
        prevBtn.setAttribute('data-tip', 'Step back to the previous action in this replay');
        prevBtn.setAttribute('data-i18n-tip', 'replayPrevTip');
        // Epic 0025 (board web-mtywp7zq-55f3o9): the vendored chevron replaces
        // the ‹ STRINGS used to bake into the text, so the words ride an inner
        // [data-i18n] span (the back link's shape) and CSS mirrors the icon
        // under dir=rtl, where "previous" points right.
        prevBtn.appendChild(iconEl('chevron-left'));
        var prevText = el('span', '', 'Prev');
        prevText.setAttribute('data-i18n', 'replayPrev');
        prevBtn.appendChild(prevText);
        navBar.appendChild(prevBtn);
        var navLabel = el('span', 'replay-nav-label', nav.label);
        navLabel.setAttribute('role', 'status');
        navLabel.setAttribute('aria-live', 'polite');
        // data-tip + tabindex only — an aria-label here would replace the
        // live region's announced "Step N of M" text with the tip. The text
        // is a two-slot template: data-i18n-template plus a data-i18n-args
        // map let translateDom() flip it in place on a locale switch — never
        // a plain [data-i18n] tag, which would paint a fixed string over the
        // composed position replayNav() painted.
        navLabel.setAttribute('data-i18n-template', nav.total > 0 ? 'replayPosition' : 'replayNoSteps');
        navLabel.setAttribute('data-i18n-args', JSON.stringify({ step: nav.index + 1, total: nav.total }));
        navLabel.setAttribute('data-tip', 'Your position in this replay — Left and Right arrow keys also step');
        navLabel.setAttribute('data-i18n-tip', 'replayPositionTip');
        navLabel.setAttribute('tabindex', '0');
        navBar.appendChild(navLabel);
        var nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'replay-nav-btn';
        nextBtn.setAttribute('data-replay-next', g.firingId);
        nextBtn.setAttribute('data-replay-pid', c.id);
        nextBtn.disabled = !nav.canNext;
        nextBtn.setAttribute('aria-label', 'Next action');
        nextBtn.setAttribute('data-i18n-aria', 'replayNextAria');
        nextBtn.setAttribute('data-tip', 'Advance to the next action in this replay');
        nextBtn.setAttribute('data-i18n-tip', 'replayNextTip');
        // The chevron TRAILS here — setSweptText() keeps only a leading icon,
        // so the inner span is what lets the sweep repaint the words alone.
        var nextText = el('span', '', 'Next');
        nextText.setAttribute('data-i18n', 'replayNext');
        nextBtn.appendChild(nextText);
        nextBtn.appendChild(iconEl('chevron-right'));
        navBar.appendChild(nextBtn);
        var exitBtn = document.createElement('button');
        exitBtn.type = 'button';
        exitBtn.className = 'replay-nav-exit';
        exitBtn.setAttribute('data-replay-exit', g.firingId);
        exitBtn.setAttribute('data-replay-pid', c.id);
        // Text and aria-label are the same sentence, so ONE key serves both.
        exitBtn.setAttribute('aria-label', 'Exit replay');
        exitBtn.setAttribute('data-i18n-aria', 'replayExit');
        exitBtn.setAttribute('data-tip', 'Leave playback and show the full trace list');
        exitBtn.setAttribute('data-i18n-tip', 'replayExitTip');
        // Epic 0025 (board web-mtywp7zq-55f3o9): the dismiss pair's x, since
        // Exit puts the replay away; symmetric, so no dir=rtl mirror like the
        // chevrons beside it. setSweptText() keeps a leading icon across the
        // [data-i18n] sweep.
        exitBtn.appendChild(iconEl('x'));
        exitBtn.appendChild(document.createTextNode('Exit replay'));
        exitBtn.setAttribute('data-i18n', 'replayExit');
        navBar.appendChild(exitBtn);
        wrap.appendChild(navBar);
      } else {
        var ul = el('ul', 'activity firing-detail');
        for (var k = 0; k < traceEntries.length; k++) {
          ul.appendChild(actRow(traceEntries[k], true));
        }
        // D1 TAB-STOP ROVING: the trace drill-down gave up to TWO Tab stops
        // per row (sentence + step-cost meta). One stop for the whole list;
        // wireRoving('.activity [tabindex]', ...) next to actRow moves it.
        seedRoving(ul, '[tabindex]');
        wrap.appendChild(ul);
        if (!fullTrace && firingActivityLoading[cacheKey]) {
          // i18n (board web-msnsndki-dz3vn1): the placeholders in this row
          // carry their STRINGS key next to the English default, like the
          // replay controls — translateDom() repaints them in place.
          var traceLoadingEl = el('div', 'muted firing-trace-loading', 'Loading full trace…');
          traceLoadingEl.setAttribute('data-i18n', 'traceLoading');
          wrap.appendChild(traceLoadingEl);
        }
        if (traceEntries.length > 1) {
          var replayToggle = document.createElement('button');
          replayToggle.type = 'button';
          replayToggle.className = 'diff-toggle';
          replayToggle.setAttribute('data-replay-start', g.firingId);
          replayToggle.setAttribute('data-replay-pid', c.id);
          // D1 ATTRIBUTE PAYLOAD (epic 0015): aria-label states the action
          // concisely — the full sentence lives in data-tip alone.
          // i18n (board web-msnsndki-dz3vn1): tagged like the Prev/Next/Exit
          // bar above — same three keys per control, same sweep.
          replayToggle.setAttribute('aria-label', 'Step through');
          replayToggle.setAttribute('data-i18n-aria', 'replayStartAria');
          replayToggle.setAttribute(
            'data-tip',
            'Replay this firing one action at a time with Prev and Next controls',
          );
          replayToggle.setAttribute('data-i18n-tip', 'replayStartTip');
          // Epic 0025 (board web-mtywp7zq-55f3o9): the vendored play icon
          // replaces the ▶ STRINGS used to bake into the text — setSweptText()
          // (features/locale.ts) keeps it across the [data-i18n] sweep.
          replayToggle.appendChild(iconEl('play'));
          replayToggle.appendChild(document.createTextNode('Step through'));
          replayToggle.setAttribute('data-i18n', 'replayStart');
          wrap.appendChild(replayToggle);
        }
      }
      // Firing Replay viewer, diff-capture slice (BOARD web-msnt26yk-5fzo6j):
      // only a firing that actually shipped a commit (f.sha) has a diff to
      // show — a no-commit firing (turn cap, gate revert) gets no toggle at
      // all rather than a button that always resolves to "nothing to show".
      if (f && f.sha) {
        var diffOpen = openDiffs[cacheKey] === true;
        var diffToggle = document.createElement('button');
        diffToggle.type = 'button';
        diffToggle.className = 'diff-toggle';
        diffToggle.setAttribute('data-diff-toggle', g.firingId);
        diffToggle.setAttribute('data-diff-pid', c.id);
        diffToggle.setAttribute('aria-expanded', String(diffOpen));
        var diffTip = diffToggleTip(diffOpen);
        diffToggle.setAttribute('data-tip', diffTip);
        // i18n (board web-msnsndki-dz3vn1): the tip key follows the toggle's
        // state like diffToggleTip() itself; STRINGS.en's entries are pinned
        // equal to that helper's literals, which stay the spliced default.
        diffToggle.setAttribute('data-i18n-tip', diffOpen ? 'diffHideTip' : 'diffViewTip');
        // D1 ATTRIBUTE PAYLOAD (epic 0015): aria-label states the action
        // concisely (matching the button's own visible text) instead of
        // duplicating the full data-tip sentence verbatim — so ONE key
        // serves both text and aria-label, the Exit-replay shape.
        var diffKey = diffOpen ? 'diffHide' : 'diffView';
        diffToggle.setAttribute('aria-label', diffOpen ? 'Hide diff' : 'View diff');
        diffToggle.setAttribute('data-i18n-aria', diffKey);
        // Epic 0025 (board web-mtywp7zq-55f3o9): the Versions panel's What
        // changed git-compare, decorative — both open a commit's patch against
        // the one before it. The row is rebuilt per render and setSweptText()
        // keeps the icon across the [data-i18n] sweep.
        diffToggle.appendChild(iconEl('git-compare'));
        diffToggle.appendChild(document.createTextNode(diffOpen ? 'Hide diff' : 'View diff'));
        diffToggle.setAttribute('data-i18n', diffKey);
        wrap.appendChild(diffToggle);
        if (diffOpen) {
          var diffPage = firingDiffExtra[cacheKey];
          if (diffPage && diffPage.patch) {
            var pre = el('pre', 'firing-diff');
            var lines = diffPage.patch.split('\\n');
            // Firing Replay viewer, per-step diff slice (BOARD
            // web-msnt26yk-5fzo6j): in step-through mode, narrow the patch
            // down to the CURRENT step's target file instead of showing the
            // whole firing's patch on every step.
            if (inReplay && traceEntries[nav.index]) {
              lines = diffLinesForStep(lines, traceEntries[nav.index].target);
            }
            for (var d = 0; d < lines.length; d++) {
              pre.appendChild(el('div', diffLineClass(lines[d]), lines[d]));
            }
            wrap.appendChild(pre);
          } else if (diffPage) {
            var diffEmptyEl = el('div', 'muted firing-diff-empty', 'No diff available for this firing.');
            diffEmptyEl.setAttribute('data-i18n', 'diffEmpty');
            wrap.appendChild(diffEmptyEl);
          } else if (firingDiffLoading[cacheKey]) {
            var diffLoadingEl = el('div', 'muted firing-trace-loading', 'Loading diff…');
            diffLoadingEl.setAttribute('data-i18n', 'diffLoading');
            wrap.appendChild(diffLoadingEl);
          }
        }
      }
    }
  }
  return wrap;
}
// The row stopped being the <button> (board ap-mupzhat7-0) — its callsign,
// verdict, event chips, count and timestamp now sit BESIDE the headline
// button — but it still paints as ONE disclosure (the hover chrome spans the
// whole row) and toggled wherever it was clicked while it was the button.
// So a click on any non-interactive part of the row reaches the row's
// headline toggle; a click on a real control inside the row (a link, a
// button of its own) stays that control's.
function firingRowToggleFor(target) {
  if (!target || !target.closest) return null;
  var row = target.closest('.firing-toggle');
  if (!row) return null;
  var control = target.closest('a,button,input,select,textarea');
  if (control && row.contains(control)) return null;
  return row.querySelector('[data-firing-toggle]');
}
// Per-firing trace drill-down (event-delegated): click a firing row to open
// its own timeline of tool uses — same pure UI-state-only re-render as the
// phase-toggle handler that stays inline in fleetJs().
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-firing-toggle]');
  if (!b) b = firingRowToggleFor(e.target);
  if (!b) return;
  var pid = b.getAttribute('data-firing-pid');
  var fid = b.getAttribute('data-firing-toggle');
  var wasOpen = openFirings[pid] === fid;
  openFirings[pid] = wasOpen ? null : fid;
  if (lastFleetState) {
    lastFleetSig = null;
    renderFleet(lastFleetState);
  }
  var cacheKey = pid + ':' + fid;
  if (!wasOpen && !firingActivityExtra[cacheKey] && !firingActivityLoading[cacheKey]) {
    firingActivityLoading[cacheKey] = true;
    fetch(
      '/api/firing-activity?project=' + encodeURIComponent(pid) + '&firing=' + encodeURIComponent(fid),
      { headers: { accept: 'application/json' } },
    )
      .then(function (res) { if (!res.ok) throw new Error('bad status'); return res.json(); })
      .then(function (page) {
        firingActivityExtra[cacheKey] = (page && page.entries) || [];
      })
      .catch(function () {
        // Leave firingActivityExtra unset so a future open retries the fetch.
      })
      .then(function () {
        firingActivityLoading[cacheKey] = false;
        rerenderSoon();
      });
  }
});
// Firing diff toggle (event-delegated): click "View diff" inside an open
// firing's drill-down to fetch and show its commit patch — same lazy-fetch-
// and-cache shape as the firing-trace handler above.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-diff-toggle]');
  if (!b) return;
  var pid = b.getAttribute('data-diff-pid');
  var fid = b.getAttribute('data-diff-toggle');
  var cacheKey = pid + ':' + fid;
  var wasOpen = openDiffs[cacheKey] === true;
  openDiffs[cacheKey] = !wasOpen;
  if (lastFleetState) {
    lastFleetSig = null;
    renderFleet(lastFleetState);
  }
  if (!wasOpen && !firingDiffExtra[cacheKey] && !firingDiffLoading[cacheKey]) {
    firingDiffLoading[cacheKey] = true;
    fetch(
      '/api/firing-diff?project=' + encodeURIComponent(pid) + '&firing=' + encodeURIComponent(fid),
      { headers: { accept: 'application/json' } },
    )
      .then(function (res) { if (!res.ok) throw new Error('bad status'); return res.json(); })
      .then(function (page) {
        firingDiffExtra[cacheKey] = page || { patch: null };
      })
      .catch(function () {
        // Leave firingDiffExtra unset so a future open retries the fetch.
      })
      .then(function () {
        firingDiffLoading[cacheKey] = false;
        rerenderSoon();
      });
  }
});
// Firing Replay viewer, step-through slice (BOARD web-msnt26yk-5fzo6j):
// Start/Prev/Next/Exit playback controls (event-delegated), one handler per
// button since each sets replaySteps differently — same cache-key shape as
// the trace/diff handlers above. No fetch here: the trace is already loaded
// (or loading) via the existing firingActivityExtra path: stepping just
// changes which already-fetched entry is on screen.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-replay-start]');
  if (!b) return;
  var cacheKey = b.getAttribute('data-replay-pid') + ':' + b.getAttribute('data-replay-start');
  replaySteps[cacheKey] = 0;
  rerenderSoon();
});
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-replay-exit]');
  if (!b) return;
  var cacheKey = b.getAttribute('data-replay-pid') + ':' + b.getAttribute('data-replay-exit');
  delete replaySteps[cacheKey];
  rerenderSoon();
});
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-replay-prev]');
  if (!b) return;
  var cacheKey = b.getAttribute('data-replay-pid') + ':' + b.getAttribute('data-replay-prev');
  if (typeof replaySteps[cacheKey] === 'number') replaySteps[cacheKey] -= 1;
  rerenderSoon();
});
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-replay-next]');
  if (!b) return;
  var cacheKey = b.getAttribute('data-replay-pid') + ':' + b.getAttribute('data-replay-next');
  if (typeof replaySteps[cacheKey] === 'number') replaySteps[cacheKey] += 1;
  rerenderSoon();
});
// One delegated document handler per slot, however often the bundle runs on
// the same document (a test harness reboots it with document.open() and a
// fresh write). Removing the slot's previous handler before adding the new
// one keeps a re-run from stacking a second copy. A "bound" flag did that
// until jsdom 31: the HTML spec has document.open() erase a document's
// listeners but keep its expando properties, so the flag outlived the
// handler it stood for and every later boot bound nothing at all.
function rebindOnDocument(slot, type, handler) {
  if (document[slot]) document.removeEventListener(type, document[slot]);
  document[slot] = handler;
  document.addEventListener(type, handler);
}
// Firing Replay viewer, playback-scrubbing slice (BOARD web-msnt26yk-5fzo6j):
// Left/Right arrow keys move Prev/Next while focus sits inside the replay
// nav bar — the scrubbing idiom every playback control (video, carousel)
// supports, instead of Tab+Enter/Space on each button. Scoped to
// '.replay-nav' so arrow keys anywhere else on the page (scrolling, other
// widgets) are untouched. Dispatches a REAL click at the target button
// rather than duplicating the step math here, so it shares the exact same
// replaySteps update / clamp / disabled-button guard as a mouse click.
// Bound through rebindOnDocument: a second copy of this handler would click
// twice per keystroke and skip a step.
rebindOnDocument('__replayArrowKeys', 'keydown', function (e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  var bar = e.target && e.target.closest && e.target.closest('.replay-nav');
  if (!bar) return;
  var btn = bar.querySelector(e.key === 'ArrowLeft' ? '[data-replay-prev]' : '[data-replay-next]');
  if (!btn || btn.disabled) return;
  e.preventDefault();
  btn.click();
});
// D1 TAB-STOP ROVING (board web-mtd1wyte-ssntzi): Left/Right/Home/End move
// the single roving Tab stop across a trace row's fields/chips, clamped at
// the row rim so arrows never walk into a neighboring row. Delegated on
// document (rows are rebuilt wholesale on every SSE re-render, so per-field
// listeners would need re-attaching). Scoped to [tabindex] fields INSIDE
// '.firing-toggle', so the replay nav bar's own Left/Right scrubbing above
// stays untouched. Bound through rebindOnDocument like the replay-arrows
// handler, so a re-run never moves the stop twice per keystroke.
rebindOnDocument('__firingTraceRovingKeys', 'keydown', function (e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
  var t = e.target;
  if (!t || !t.hasAttribute || !t.hasAttribute('tabindex') || !t.closest) return;
  var group = t.closest('.firing-toggle');
  if (!group) return;
  var items = Array.prototype.slice.call(group.querySelectorAll('[tabindex]'));
  var i = items.indexOf(t);
  if (i < 0) return;
  var next = i;
  if (e.key === 'ArrowLeft') next = i - 1;
  else if (e.key === 'ArrowRight') next = i + 1;
  else if (e.key === 'Home') next = 0;
  else next = items.length - 1;
  next = Math.max(0, Math.min(items.length - 1, next));
  if (next === i) return;
  e.preventDefault();
  items[i].setAttribute('tabindex', '-1');
  items[next].setAttribute('tabindex', '0');
  if (items[next].focus) items[next].focus();
});
// Mouse/programmatic focus also moves the roving stop (APG roving-tabindex
// recommendation) so Tabbing away and back lands where the user last was,
// not always back on the row's headline.
rebindOnDocument('__firingTraceRovingFocus', 'focusin', function (e) {
  var t = e.target;
  if (!t || !t.hasAttribute || !t.hasAttribute('tabindex') || !t.closest) return;
  var group = t.closest('.firing-toggle');
  if (!group) return;
  var items = Array.prototype.slice.call(group.querySelectorAll('[tabindex]'));
  var i = items.indexOf(t);
  if (i < 0) return;
  for (var j = 0; j < items.length; j++) items[j].setAttribute('tabindex', j === i ? '0' : '-1');
});
`.trim();
}
