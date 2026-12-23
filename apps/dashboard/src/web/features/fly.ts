// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The Fly bar's client — the third of `web/shell.ts`'s bundle-composing
 * assembler functions extracted into its own file under `web/features/`
 * (epic 0002 "shell decomposition", PARALLEL UNLOCK B's real extraction —
 * see docs/epics/0002-shell-decomposition.md, and `web/features/switcher.ts`/
 * `web/features/connect.ts` for the first two). `web/shell.ts`'s `clientJs()`
 * imports and calls it directly, so its return value — not its compiled
 * source — is what lands in the served `/app.js` text; moving the function
 * itself (not splicing it) is therefore zero behavior change.
 * `discoverFeatureModules('web/features')` finds this file's `flyJs` export
 * the same way it already finds `switcher.ts`'s and `connect.ts`'s. Like
 * `connectJs()`, this one still carries real relative-import splices of its
 * own — `flyHintText`; `activeFlights`/`flightsSig`/`typedFolderFlightStatus`;
 * and `flightProgressOf`/
 * `sessionFlightDataFor` — now resolved relative to this file instead of
 * `shell.ts`; a function's `.toString()` output is unaffected by which local
 * name imports it under, so this remains byte-for-byte the same generated
 * text. `operatorActionLog`/`recordOperatorAction`/`OPERATOR_ACTION_LOG_CAP`
 * (web-msnrw1ok-0gsdff, third slice) are not imported here either — they
 * come from `fleetJs()`'s own output the same way `el` does, and the launch/
 * stop/pause handlers below reassign the hoisted `operatorActionLog` var
 * directly so `search.ts`'s Ask handler sees the latest log on the next ask.
 */
import { flyHintText } from '../fly-hint.js';
import {
  activeFlights,
  flightsSig,
  typedFolderFlightStatus,
  folderOptionsSig,
  parseFlySettingsStore,
  flySettingsFor,
  withFlySettings,
} from '../flights.js';
import { flightProgressOf, sessionFlightDataFor } from '../flight-progress.js';
import { flightNowKey, lastFlightResult } from '../flight-result.js';
import { rememberedHistory } from '../search-history.js';

/** The Fly bar client — vanilla, external (keeps CSP script-src 'self'). */
export function flyJs(): string {
  return `
// FLY-BAR folder UX (board web-msrhr2d9-xxwa3a), first slice: a native
// <datalist> of registered-project root paths + recently-typed folders —
// keyboard-operable and axe-clean by construction (a datalist needs no
// extra ARIA wiring). Top-level (not nested in flyInit) so renderFleet can
// push the live project list here every fleet tick, the same hoisted-
// function contract syncSearchProjects already uses. The server-backed
// "browse a brand-new folder" modal (browsers cannot reveal an absolute
// filesystem path from a plain file input) is the second slice, wired
// inside flyInit below (openBrowseModal) since it only reacts to the
// Browse… button click, not to every fleet tick.
// folderOptionsSig is generated FROM web/flights.ts below — its real
// compiled source via .toString(), not a hand-retyped copy.
${folderOptionsSig.toString()}
// rememberedHistory is generated FROM web/search-history.ts below (already
// reused by the search bar's own remembered-queries list) — its real
// compiled source via .toString(), not a hand-retyped copy.
${rememberedHistory.toString()}
var FLY_FOLDER_HISTORY_KEY = 'ap-fly-folder-history';
var FLY_FOLDER_HISTORY_MAX = 10;
function loadFlyFolderHistory() {
  try {
    var raw = localStorage.getItem(FLY_FOLDER_HISTORY_KEY);
    var list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
var lastFolderProjects = [];
function renderFlyFolderOptions() {
  var dl = document.getElementById('fly-folder-options');
  if (!dl) return;
  while (dl.firstChild) dl.removeChild(dl.firstChild);
  var seen = {};
  var history = loadFlyFolderHistory();
  for (var i = 0; i < history.length; i++) {
    if (seen[history[i]]) continue;
    seen[history[i]] = true;
    var opt = document.createElement('option');
    opt.value = history[i];
    dl.appendChild(opt);
  }
  for (var j = 0; j < lastFolderProjects.length; j++) {
    var p = lastFolderProjects[j];
    if (!p.rootPath || seen[p.rootPath]) continue;
    seen[p.rootPath] = true;
    var popt = document.createElement('option');
    popt.value = p.rootPath;
    if (p.name || p.slug) popt.label = p.name || p.slug;
    dl.appendChild(popt);
  }
}
var lastFolderOptionsSig = null;
function syncFlyFolderOptions(projects) {
  lastFolderProjects = projects || [];
  var sig = folderOptionsSig(lastFolderProjects);
  if (sig === lastFolderOptionsSig) return;
  lastFolderOptionsSig = sig;
  renderFlyFolderOptions();
}
function rememberFlyFolder(folder) {
  if (!folder) return;
  var list = rememberedHistory(loadFlyFolderHistory(), folder, FLY_FOLDER_HISTORY_MAX);
  try { localStorage.setItem(FLY_FOLDER_HISTORY_KEY, JSON.stringify(list)); } catch {}
  renderFlyFolderOptions();
}
renderFlyFolderOptions();
// FLY-BAR STATE PERSISTENCE (board web-mss4ie59-mwlogo): per-folder
// mode/firings/total/budget, remembered the same way the folder history
// above is — client-only localStorage, so it survives a dashboard server
// restart for free (nothing server-side to lose). parseFlySettingsStore/
// flySettingsFor/withFlySettings are generated FROM web/flights.ts below —
// their real compiled source via .toString(), not a hand-retyped copy.
${parseFlySettingsStore.toString()}
${flySettingsFor.toString()}
${withFlySettings.toString()}
var FLY_SETTINGS_KEY = 'ap-fly-settings';
function loadFlySettingsStore() {
  try { return parseFlySettingsStore(localStorage.getItem(FLY_SETTINGS_KEY)); } catch { return {}; }
}
function saveFlySettingsFor(folder, settings) {
  if (!folder) return;
  var next = withFlySettings(loadFlySettingsStore(), folder, settings);
  try { localStorage.setItem(FLY_SETTINGS_KEY, JSON.stringify(next)); } catch {}
}
function flyInit() {
  var bar = document.getElementById('flightbar');
  if (!bar) return;
  var form = document.getElementById('fly-form');
  var folderEl = document.getElementById('fly-folder');
  var firingsEl = document.getElementById('fly-firings');
  var budgetEl = document.getElementById('fly-budget');
  var modeEl = document.getElementById('fly-mode');
  var totalEl = document.getElementById('fly-total');
  var lanesEl = document.getElementById('fly-lanes');
  var targetEl = document.getElementById('fly-target');
  var socialEl = document.getElementById('fly-social');
  var engineEl = document.getElementById('fly-engine');
  var engineModelEl = document.getElementById('fly-engine-model');
  var engineModelLabel = document.getElementById('fly-engine-model-label');
  var firingsLabel = document.getElementById('fly-firings-label');
  var totalLabel = document.getElementById('fly-total-label');
  // The budget TOGGLE (operator's ask): choose N-firings mode or a total-$
  // target where the flight keeps firing until the budget can't fund another.
  // A live HINT sentence spells the plan out — the operator found two bare $
  // fields and a silent turn cap unreadable ("the mechanism is confusing").
  var flyHintEl = document.getElementById('fly-hint');
  var flyMaxTurns = null; // learned from /api/fly (server-owned cap, never hardcoded here)
  // flyHintText is generated FROM web/fly-hint.ts below (epic 0002 "shell
  // decomposition", slice 2, twenty-fourth cut) — its real compiled source
  // via .toString(), not a hand-retyped copy. It can no longer drift apart.
${flyHintText.toString()}
  function updateFlyHint() {
    if (!flyHintEl) return;
    var perFiring = budgetEl ? (Number(budgetEl.value) || 0) : 0;
    var isTotalMode = !!(modeEl && modeEl.value === 'total');
    var totalUsd = totalEl ? (Number(totalEl.value) || 0) : 0;
    var count = firingsEl ? (Number(firingsEl.value) || 1) : 1;
    flyHintEl.textContent = flyHintText(isTotalMode, perFiring, totalUsd, count, flyMaxTurns, tr);
  }
  function applyMode() {
    var total = modeEl && modeEl.value === 'total';
    if (firingsEl) firingsEl.hidden = total;
    if (firingsLabel) firingsLabel.hidden = total;
    if (totalEl) totalEl.hidden = !total;
    if (totalLabel) totalLabel.hidden = !total;
    updateFlyHint();
  }
  if (modeEl) modeEl.addEventListener('change', applyMode);
  if (firingsEl) firingsEl.addEventListener('input', updateFlyHint);
  if (budgetEl) budgetEl.addEventListener('input', updateFlyHint);
  if (totalEl) totalEl.addEventListener('input', updateFlyHint);
  // Deferred, not called synchronously here: 'fly' precedes 'locale' in
  // chunks.ts's FEATURE_JS_BY_NAME core order, so calling applyMode() (which
  // calls updateFlyHint(), which calls tr(), referencing locale.ts's "let
  // STRINGS") this early hits STRINGS' temporal dead zone and throws
  // "Cannot access 'STRINGS' before initialization" — crashing the whole
  // bundle eval, the same hazard shell.ts's clientJs() comment documents for
  // locale-data.ts's ordering. A queued microtask runs after the WHOLE
  // script (including locale.ts's "let STRINGS = ..." later in this same
  // core chunk) finishes executing, by which point tr() is safe to call;
  // every later call (mode/firings/budget/total input listeners) only fires
  // from user interaction, which cannot happen until the full script has
  // already run.
  if (typeof queueMicrotask === 'function') queueMicrotask(applyMode);
  else setTimeout(applyMode, 0);
  // FLY-BAR STATE PERSISTENCE: switching to a folder the operator has flown
  // before restores its last-used mode/firings/total/budget — the settings
  // fields, unlike the folder history datalist, carry no meaning of their
  // own until there is a remembered match, so a never-flown folder leaves
  // them exactly as the operator last left them (no surprise resets).
  function restoreFlySettingsFor(folder) {
    var settings = folder ? flySettingsFor(loadFlySettingsStore(), folder) : undefined;
    if (!settings) return;
    if (settings.mode && modeEl) modeEl.value = settings.mode;
    if (typeof settings.firings === 'number' && firingsEl) firingsEl.value = String(settings.firings);
    if (typeof settings.total === 'number' && totalEl) totalEl.value = String(settings.total);
    if (typeof settings.budget === 'number' && budgetEl) budgetEl.value = String(settings.budget);
    if (typeof settings.lanes === 'number' && lanesEl) lanesEl.value = String(settings.lanes);
    // The engine is restored even when the folder saved none: Resume relaunches
    // through this, and a folder last flown on the default must not take on
    // whatever engine another launch left in the select.
    if (engineEl) engineEl.value = typeof settings.engine === 'string' ? settings.engine : '';
    if (engineModelEl) engineModelEl.value = typeof settings.engineModel === 'string' ? settings.engineModel : '';
    applyEngine();
    // Same for each lane's engine: a fleet's Resume flies the lanes it last flew.
    restoreLaneEngines(settings.laneEngines);
    applyMode();
  }
  if (folderEl) folderEl.addEventListener('change', function () { restoreFlySettingsFor(folderEl.value.trim()); });
  // FLY-BAR folder UX, second slice (board web-msrhr2d9-xxwa3a): the
  // server-backed "browse a brand-new folder" modal the datalist slice's own
  // comment called out as a follow-up — a plain file input cannot reveal an
  // absolute filesystem path, so GET /api/browse-folder (browse-folder.ts)
  // does the listing. Mirrors the Tour dialog's accessibility contract
  // (role=dialog, aria-modal, Escape closes, Tab wraps inside) rather than
  // inventing a second one.
  var browseBtn = document.getElementById('fly-browse-btn');
  var browseEl = null;
  var browseLastFocus = null;
  function browseFocusable() {
    return browseEl ? Array.prototype.slice.call(browseEl.querySelectorAll('button')) : [];
  }
  function closeBrowseModal() {
    if (!browseEl) return;
    browseEl.hidden = true;
    browseEl.textContent = '';
    if (browseLastFocus && typeof browseLastFocus.focus === 'function') browseLastFocus.focus();
    browseLastFocus = null;
  }
  function onBrowseKeydown(e) {
    if (e.key === 'Escape') { e.preventDefault(); closeBrowseModal(); return; }
    if (e.key !== 'Tab') return;
    var items = browseFocusable();
    if (items.length === 0) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function loadBrowsePath(path) {
    fetch('/api/browse-folder?path=' + encodeURIComponent(path || ''), { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { if (data) paintBrowse(data); else paintBrowseError(); })
      .catch(function () { paintBrowseError(); });
  }
  // Both paints' title (epic 0025): a decorative folder-open leads the words,
  // so the name the dialog takes through aria-labelledby stays the words.
  function browseTitle() {
    var h = el('h2', '');
    h.id = 'browse-title';
    h.appendChild(iconEl('folder-open'));
    h.appendChild(document.createTextNode(tr('browseFolderTitle')));
    return h;
  }
  // A failed/non-ok fetch used to leave browseEl empty: a full-screen
  // darkened overlay with no dialog inside it, so nothing was focused into
  // it and Escape/Tab (bound to browseEl, reached only by bubbling from
  // whatever has focus) never fired — an unclosable dead end. Painting a
  // real dialog here, same as the success path, keeps the modal escapable.
  function paintBrowseError() {
    browseEl.textContent = '';
    var dialog = el('div', 'browse-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'browse-title');
    dialog.appendChild(browseTitle());
    dialog.appendChild(el('p', 'browse-path', tr('browseError')));
    var actions = el('div', 'browse-actions');
    var close = document.createElement('button');
    close.type = 'button';
    close.appendChild(iconEl('x'));
    close.appendChild(document.createTextNode(tr('close')));
    close.setAttribute('data-tip', tr('browseCloseTip'));
    close.addEventListener('click', closeBrowseModal);
    actions.appendChild(close);
    dialog.appendChild(actions);
    browseEl.appendChild(dialog);
    close.focus();
  }
  function paintBrowse(data) {
    browseEl.textContent = '';
    var dialog = el('div', 'browse-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'browse-title');
    dialog.appendChild(browseTitle());
    dialog.appendChild(el('p', 'browse-path', data.path));
    if ((data.drives || []).length > 1) {
      var drivesRow = el('div', 'browse-drives', null);
      drivesRow.setAttribute('role', 'group');
      drivesRow.setAttribute('aria-label', tr('browseDrives'));
      for (var d = 0; d < data.drives.length; d++) {
        var driveBtn = document.createElement('button');
        driveBtn.type = 'button';
        driveBtn.className = 'browse-drive';
        driveBtn.textContent = data.drives[d];
        driveBtn.setAttribute('data-tip', tr('browseDriveTip', { drive: data.drives[d] }));
        driveBtn.addEventListener('click', function (p) { return function () { loadBrowsePath(p); }; }(data.drives[d]));
        drivesRow.appendChild(driveBtn);
      }
      dialog.appendChild(drivesRow);
    }
    var list = el('div', 'browse-list', null);
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', tr('browseSubfoldersOf', { path: data.path }));
    if (data.parent) {
      var up = document.createElement('button');
      up.type = 'button';
      up.className = 'browse-entry browse-up';
      up.textContent = '.. (up)';
      up.setAttribute('aria-label', tr('browseUpParent'));
      up.setAttribute('data-tip', tr('browseUpTip'));
      up.addEventListener('click', function () { loadBrowsePath(data.parent); });
      list.appendChild(up);
    }
    for (var i = 0; i < (data.entries || []).length; i++) {
      var entry = data.entries[i];
      var entryBtn = document.createElement('button');
      entryBtn.type = 'button';
      entryBtn.className = 'browse-entry';
      entryBtn.textContent = entry.name;
      entryBtn.setAttribute('data-tip', tr('browseEntryTip', { name: entry.name }));
      entryBtn.addEventListener('click', function (p) { return function () { loadBrowsePath(p); }; }(entry.path));
      list.appendChild(entryBtn);
    }
    if ((data.entries || []).length === 0 && !data.parent) {
      list.appendChild(el('p', 'muted browse-empty', tr('noSubfolders')));
    }
    dialog.appendChild(list);
    // The actions lead with decorative icons (epic 0025): Cancel the x that
    // puts the dialog away, Use this folder the check that accepts it.
    var actions = el('div', 'browse-actions');
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.appendChild(iconEl('x'));
    cancel.appendChild(document.createTextNode(tr('cancel')));
    cancel.setAttribute('data-tip', tr('browseCloseTip'));
    cancel.addEventListener('click', closeBrowseModal);
    actions.appendChild(cancel);
    var use = document.createElement('button');
    use.type = 'button';
    use.className = 'browse-use';
    use.appendChild(iconEl('check'));
    use.appendChild(document.createTextNode(tr('useThisFolder')));
    use.setAttribute('data-tip', tr('browseUseTip', { path: data.path }));
    use.addEventListener('click', function () {
      if (folderEl) {
        folderEl.value = data.path;
        restoreFlySettingsFor(data.path);
      }
      closeBrowseModal();
      if (folderEl) folderEl.focus();
    });
    actions.appendChild(use);
    dialog.appendChild(actions);
    browseEl.appendChild(dialog);
    use.focus();
  }
  function openBrowseModal() {
    if (!browseEl) {
      browseEl = el('div', 'browse-overlay');
      browseEl.addEventListener('keydown', onBrowseKeydown);
      document.body.appendChild(browseEl);
    }
    browseLastFocus = document.activeElement;
    browseEl.hidden = false;
    loadBrowsePath(folderEl ? folderEl.value.trim() : '');
  }
  if (browseBtn) browseBtn.addEventListener('click', openBrowseModal);
  var goEl = document.getElementById('fly-go');
  var stopEl = document.getElementById('fly-stop');
  var pauseEl = document.getElementById('fly-pause');
  var statusEl = document.getElementById('fly-status');
  var progressLabelEl = document.getElementById('fly-progress-label');
  var progressBarEl = document.getElementById('fly-progress-bar');
  var progressFillEl = document.getElementById('fly-progress-fill');
  var flightsEl = document.getElementById('fly-flights');
  // App-wide interactivity audit v2 (web-msm66jlc-gm4oom): the fly bar's own
  // three controls explain their real consequences before the click — the
  // same runtime-setAttribute pattern connect.ts uses for the CONNECT
  // popover, since their markup lives in shell.ts but their behavior here.
  // i18n (board web-msnsndki-dz3vn1): each tip is a STRINGS key — setTip
  // writes tr(key) now AND tags data-i18n-tip so translateDom()'s sweep
  // retranslates these persistent controls on a locale switch, the same
  // two-part contract setGoLabel below uses for #fly-go's label.
  // The catch covers exactly one case: this module's text is composed BEFORE
  // locale.ts's in the shared bundle scope, so the seven init-time calls
  // below run while tr()'s "const STRINGS" is still in its temporal dead
  // zone. The tag is already set by then, and locale.ts's unconditional
  // first sweep fills the tip the same tick the bundle finishes executing;
  // every later call (flightRow, renderTotalProgress) hits the live tr().
  // Every write is guarded: renderTotalProgress calls this on every poll
  // tick, and rewriting an identical attribute still queues a
  // MutationObserver record — an idempotent tick must mutate nothing
  // (cockpit epic 0015, D2).
  function setTip(target, key) {
    if (!target) return;
    if (target.dataset.i18nTip !== key) target.dataset.i18nTip = key;
    try {
      var text = tr(key);
      if (target.getAttribute('data-tip') !== text) target.setAttribute('data-tip', text);
    } catch {}
  }
  setTip(goEl, 'flyGoTip');
  setTip(pauseEl, 'flyPauseTip');
  setTip(stopEl, 'flyStopTip');
  // Same audit, same pattern: the firings/budget/mode/total inputs only
  // carried a visible <label> (shell.ts) — no hover/focus explanation of
  // what each number actually controls or when it applies.
  setTip(firingsEl, 'flyFiringsTip');
  setTip(budgetEl, 'flyBudgetTip');
  setTip(modeEl, 'flyModeTip');
  setTip(totalEl, 'flyTotalTip');
  // 🍀 "I'M FEELING LUCKY" (GET /api/lucky): probe the machine + board and
  // fill Lanes/Firings/$ with flight/lucky-plan.ts's calibrated launch —
  // born of the 2026-09-03 incident where a blind 8-lane launch pegged the
  // 12-core box at 99% CPU and froze the operator's foreground work. The
  // plan only ever FILLS the form; flying (and its quota spend) stays the
  // operator's click, so the handler ends at goEl.focus(), never
  // goEl.click(). i18n (board web-msnsndki-dz3vn1): the tip rides setTip
  // like the persistent fly-bar controls above, and every status message
  // the handler paints is a tr() key — only the server's own
  // reasoning/refusal line (flight/lucky-plan.ts, English) passes through
  // as {reason}, the same server-message stance fly-status-i18n.test.ts
  // documents for res.message.
  // Sustained-load hint (board web-mtsvcibf-bh6asp): reasoning[0] is always
  // the CPU bound line ("CPU: N% load on M cores leaves ~K idle → L lane(s)
  // at 3 cores each") — it was computed but never painted, so the operator
  // only ever saw the FINAL lane/firing count, never the load reading that
  // justified it. Prepending it to the rolled summary still fits the single
  // {reason} slot above, so no new STRINGS key (and no new Hebrew string) is
  // needed for it.
  // WHAT to fly (issue #44): the roll also carries the page's locale and the
  // operator's stated attention, and the answer's fit shortlist paints under
  // the bar — on a refusal too, since "nothing queued" is exactly when the
  // claimable work one panel over matters. The attention toggle re-rolls.
  // THE SETTINGS TOGGLE (operator, 2026-09-14): two buttons always in the
  // row — Lucky and Fire — and the manual fields behind one gear, minimal by
  // default and remembered. A plain [hidden] flip, never a <details>: a
  // closed <details> hides its content even under display:contents, which is
  // exactly how the fields vanished from the desktop bar.
  var FLY_OPTIONS_KEY = 'ap-fly-options';
  var optionsEl = document.getElementById('fly-options');
  var optionsToggle = document.getElementById('fly-options-toggle');
  function paintFlyOptions(open) {
    if (!optionsEl || !optionsToggle) return;
    if (optionsEl.hidden === open) optionsEl.hidden = !open;
    var expanded = open ? 'true' : 'false';
    if (optionsToggle.getAttribute('aria-expanded') !== expanded) optionsToggle.setAttribute('aria-expanded', expanded);
  }
  if (optionsToggle) {
    var remembered = null;
    try { remembered = localStorage.getItem(FLY_OPTIONS_KEY); } catch (e) {}
    paintFlyOptions(remembered === 'open');
    optionsToggle.addEventListener('click', function () {
      var open = optionsToggle.getAttribute('aria-expanded') !== 'true';
      paintFlyOptions(open);
      try { localStorage.setItem(FLY_OPTIONS_KEY, open ? 'open' : 'closed'); } catch (e) {}
    });
  }
  var luckyEl = document.getElementById('fly-lucky');
  setTip(luckyEl, 'flyLuckyTip');
  var FLY_ATTENTION_KEY = 'ap-fly-attention';
  var FLY_ATTENTIONS = ['evening', 'day', 'week'];
  function flyAttention() {
    var v = '';
    try { v = localStorage.getItem(FLY_ATTENTION_KEY) || ''; } catch {}
    return FLY_ATTENTIONS.indexOf(v) >= 0 ? v : 'evening';
  }
  function luckyQuery(folder) {
    var q = '?locale=' + encodeURIComponent(document.documentElement.lang || 'en') + '&attention=' + flyAttention();
    return q + (folder ? '&folder=' + encodeURIComponent(folder) : '');
  }
  var fitEl = document.getElementById('fly-fit');
  var fitListEl = document.getElementById('fly-fit-list');
  function paintLuckyFit(fit) {
    if (!fitEl || !fitListEl) return;
    var lines = (fit && fit.shortlist) || [];
    var toggles = fitEl.querySelectorAll('[data-fly-attention]');
    for (var t = 0; t < toggles.length; t++) toggles[t].setAttribute('aria-pressed', toggles[t].getAttribute('data-fly-attention') === flyAttention() ? 'true' : 'false');
    fitListEl.textContent = '';
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var li = document.createElement('li');
      // The title owns its row; score, source and the one-line reasoning sit
      // under it. They used to run together into one unreadable sentence
      // (operator, 2026-09-14: "#5 Add the…התאמה 0.70צעד ראשון — ביד").
      var head = document.createElement('div');
      head.className = 'fly-fit-row';
      var a = document.createElement('a');
      a.className = 'fly-fit-title';
      a.href = line.url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = '#' + line.number + ' ' + line.title;
      head.appendChild(a);
      // Work the pilot may fly gets the verb the panel was missing: hand it
      // over. It writes one board task — no GitHub claim, no launch.
      if (line.source === 'pool') {
        var hand = document.createElement('button');
        hand.type = 'button';
        hand.className = 'fly-fit-hand';
        hand.textContent = tr('luckyHandToPilot');
        hand.dataset.i18n = 'luckyHandToPilot';
        setTip(hand, 'luckyHandToPilotTip');
        hand.addEventListener('click', function (ln, btn) {
          return function () { handToPilot(ln, btn); };
        }(line, hand));
        head.appendChild(hand);
      }
      li.appendChild(head);
      var meta = document.createElement('div');
      meta.className = 'fly-fit-meta';
      var score = document.createElement('span');
      score.className = 'fly-fit-score';
      score.textContent = tr('luckyFitScore', { score: Number(line.fit).toFixed(2) });
      var source = document.createElement('span');
      source.className = 'fly-fit-source';
      source.textContent = tr(line.source === 'pool' ? 'luckyFitSourcePool' : 'luckyFitSourcePeople');
      meta.appendChild(score); meta.appendChild(source);
      li.appendChild(meta);
      var why = document.createElement('p');
      why.className = 'fly-fit-why';
      why.textContent = line.reasoning;
      li.appendChild(why);
      fitListEl.appendChild(li);
    }
    fitEl.hidden = lines.length === 0;
  }
  // HAND TO THE PILOT (epic 0031): the shortlist used to rank work and
  // then leave the operator with nothing to press. One click queues the
  // issue on the board the roll itself read — the next firing can pick it
  // up, and flying still waits for Fire.
  var luckyProjectId = '';
  function handToPilot(line, btn) {
    if (!luckyProjectId) { snack(tr('luckyHandOffFailed', { number: line.number }), 'err'); return; }
    btn.disabled = true;
    var title = ('#' + line.number + ' ' + line.title).slice(0, 240) + ' — ' + line.url;
    fetch('/api/task/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project: luckyProjectId, title: title.slice(0, 300), severity: 'medium' }),
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (res) {
        btn.disabled = false;
        if (!res || res.ok !== true) { snack(tr('luckyHandOffFailed', { number: line.number }), 'err'); return; }
        snack(tr('luckyHandedOff', { number: line.number }), 'ok', {
          label: tr('luckyOpenBoard'),
          run: function () {
            var link = document.querySelector('[data-subject-link="board"], [data-subject-link="fleet"]');
            if (link) link.click();
          },
        });
      })
      .catch(function () { btn.disabled = false; snack(tr('luckyHandOffFailed', { number: line.number }), 'err'); });
  }
  // The roll's arithmetic, one row per reason — never one paragraph in a
  // status line (operator, 2026-09-14).
  function paintLuckyWhy(reasoning) {
    var whyEl = document.getElementById('fly-why');
    var whyList = document.getElementById('fly-why-list');
    if (!whyEl || !whyList) return;
    var rows = reasoning || [];
    whyList.textContent = '';
    for (var i = 0; i < rows.length; i++) {
      var li = document.createElement('li');
      li.textContent = rows[i];
      whyList.appendChild(li);
    }
    whyEl.hidden = rows.length === 0;
  }
  if (luckyEl) luckyEl.addEventListener('click', rollLucky);
  if (fitEl) fitEl.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('[data-fly-attention]') : null;
    if (!btn) return;
    try { localStorage.setItem(FLY_ATTENTION_KEY, btn.getAttribute('data-fly-attention')); } catch {}
    rollLucky();
  });
  function rollLucky() {
    if (!luckyEl) return;
    var folder = folderEl ? folderEl.value.trim() : '';
    luckyEl.disabled = true;
    fetch('/api/lucky' + luckyQuery(folder), { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        luckyEl.disabled = false;
        if (!data || !data.plan) { setMsg(tr('luckyNoAnswer'), 'err'); snack(tr('luckyNoAnswer'), 'err'); return; }
        luckyProjectId = data.projectId || '';
        paintLuckyFit(data.fit);
        paintLuckyWhy(data.plan.reasoning);
        if (!data.plan.ok) {
          var refusal = tr('luckyNotNow', { reason: data.plan.refusal || tr('luckyNoPlan') });
          setMsg(refusal, 'err');
          snack(refusal, 'warn');
          return;
        }
        if (modeEl) modeEl.value = 'firings';
        if (lanesEl) lanesEl.value = String(data.plan.lanes);
        applyLanes();
        if (firingsEl) firingsEl.value = String(data.plan.firings);
        if (budgetEl) budgetEl.value = String(data.plan.budgetUsd);
        updateFlyHint();
        // One short, localized sentence — the arithmetic is in the why panel.
        var rolled = tr('luckyRolled', {
          lanes: data.plan.lanes,
          firings: data.plan.firings,
          budget: data.plan.budgetUsd,
        });
        // The snackbar alone (epic 0031 law 1). It used to ALSO write the
        // inline status, and a long localized sentence there stretched the
        // whole fly bar sideways. A refusal still writes inline below —
        // an error should not leave on a timer.
        snack(rolled, 'ok');
        if (goEl) goEl.focus();
        // lucky: plan painted — flying stays the operator's click.
      })
      .catch(function () { luckyEl.disabled = false; setMsg(tr('luckyDashboardDown'), 'err'); snack(tr('luckyDashboardDown'), 'err'); });
  }
  // FLEET LAUNCH FROM THE FLY BAR (board web-mtdcfel4-0bxf4h): more than 1
  // lane launches the SAME hub-aware partitioned multi-lane plan the
  // "dashboard fleet" CLI command already gives (flight/fleet-launch.ts) —
  // the open board is split into disjoint per-lane scopes so no two lanes
  // ever claim the same-area task, instead of every lane pulling from the
  // whole board unpartitioned.
  setTip(lanesEl, 'flyLanesTip');
  // FLY TARGET (epic 0016 slice 4, board web-mtpzzxn4-69csqx): this one
  // flight's AUTOPILOT_FLY_TARGET, sent as StartFlightInput.flyTarget — the
  // code tree, or GitHub only. The empty default sends nothing, so the child
  // inherits the dashboard's own env exactly as before this control.
  setTip(targetEl, 'flyTargetTip');
  // SOCIAL PASS (epic 0016 slice 3, board web-mtpzzx7v-72q2dv): this one
  // flight's AUTOPILOT_SOCIAL_FLIGHT override, sent as
  // StartFlightInput.socialFlight. The empty default sends nothing, so the
  // child inherits the dashboard's own env exactly as before this control.
  setTip(socialEl, 'flySocialTip');
  // ENGINE (epic 0036, GitHub #21 slice S-last): the CLI this one flight's
  // firings fly on, sent as StartFlightInput.engine/engineModel, which the
  // server reads through firingEngineFromRequest. The empty default sends
  // nothing, so the child inherits the dashboard's own AUTOPILOT_ENGINE. Only
  // Codex and Gemini run a model named here, so only they show the field.
  function engineNeedsModel() {
    return !!(engineEl && (engineEl.value === 'codex' || engineEl.value === 'gemini'));
  }
  function applyEngine() {
    var hide = !engineNeedsModel();
    if (engineModelEl) engineModelEl.hidden = hide;
    if (engineModelLabel) engineModelLabel.hidden = hide;
  }
  if (engineEl) engineEl.addEventListener('change', applyEngine);
  applyEngine();
  setTip(engineEl, 'flyEngineTip');
  setTip(engineModelEl, 'flyEngineModelTip');
  // ENGINE PER LANE (epic 0036, GitHub #21 slice S-last's heterogeneous
  // fleet): with Lanes above 1, one select per lane in roster order (base,
  // fleet-2, … as fleetLaneNames mints them), sent as POST /api/fleet's
  // laneEngines, which fleetLaneEnginesFromRequest judges lane by lane. A lane
  // left on "same as Engine" sends {}, so it flies the Engine above, and a
  // launch that leaves every lane so sends no laneEngines at all. Rows are
  // built only from applyLanes(), never during init: tr() is not safe yet.
  var laneEnginesEl = document.getElementById('fly-lane-engines');
  var LANE_ENGINE_OPTIONS = [['', 'laneEngineSame'], ['claude', 'engineClaude'], ['codex', 'engineCodex'], ['gemini', 'engineGemini']];
  function laneEngineNeedsModel(value) { return value === 'codex' || value === 'gemini'; }
  function laneEngineName(i) { return i === 0 ? 'base' : 'fleet-' + (i + 1); }
  function laneEngineRow(i) {
    var name = laneEngineName(i);
    var row = el('div', 'fly-lane-engine');
    var label = el('label', '', tr('laneEngineLabel', name));
    label.htmlFor = 'fly-lane-engine-' + i;
    label.setAttribute('data-i18n-template', 'laneEngineLabel');
    label.setAttribute('data-i18n-name', name);
    var select = document.createElement('select');
    select.id = 'fly-lane-engine-' + i;
    setTip(select, 'flyLaneEnginesTip');
    LANE_ENGINE_OPTIONS.forEach(function (o) {
      var option = el('option', '', tr(o[1]));
      option.value = o[0];
      option.setAttribute('data-i18n', o[1]);
      select.appendChild(option);
    });
    var model = document.createElement('input');
    model.type = 'text';
    model.id = 'fly-lane-engine-model-' + i;
    model.maxLength = 128;
    model.autocomplete = 'off';
    model.spellcheck = false;
    model.placeholder = tr('engineModelPlaceholder');
    model.setAttribute('data-i18n-placeholder', 'engineModelPlaceholder');
    model.setAttribute('aria-label', tr('laneEngineModelAria', name));
    model.setAttribute('data-i18n-aria-template', 'laneEngineModelAria');
    model.setAttribute('data-i18n-name', name);
    model.hidden = true;
    select.addEventListener('change', function () { model.hidden = !laneEngineNeedsModel(select.value); });
    row.appendChild(label);
    row.appendChild(select);
    row.appendChild(model);
    return row;
  }
  // One row per lane while Lanes is above 1, capped at the field's own max; a
  // lane past the last row flies the Engine above, as the server reads a
  // short list. Rows already there keep their choice when Lanes changes.
  function applyLanes() {
    if (!laneEnginesEl) return;
    var cap = lanesEl ? (Number(lanesEl.max) || 8) : 8;
    var lanes = Math.min(Math.floor(lanesEl ? (Number(lanesEl.value) || 1) : 1), cap);
    var want = lanes > 1 ? lanes : 0;
    var rows = laneEnginesEl.querySelectorAll('.fly-lane-engine');
    for (var i = rows.length; i < want; i++) laneEnginesEl.appendChild(laneEngineRow(i));
    for (var j = rows.length - 1; j >= want; j--) rows[j].remove();
    laneEnginesEl.hidden = want === 0;
  }
  // Writes a folder's remembered per-lane choice back into the rows — every
  // row, so a lane the folder saved none for returns to "same as Engine".
  function restoreLaneEngines(saved) {
    applyLanes();
    if (!laneEnginesEl) return;
    var selects = laneEnginesEl.querySelectorAll('select');
    for (var i = 0; i < selects.length; i++) {
      var entry = (Array.isArray(saved) && saved[i]) || {};
      var model = document.getElementById('fly-lane-engine-model-' + i);
      selects[i].value = typeof entry.engine === 'string' ? entry.engine : '';
      if (model) {
        model.value = typeof entry.engineModel === 'string' ? entry.engineModel : '';
        model.hidden = !laneEngineNeedsModel(selects[i].value);
      }
    }
  }
  // { list } — the laneEngines body, or null when no lane names its own
  // engine — or { lane, input } for the first Codex/Gemini lane with no model.
  function laneEnginesChoice() {
    applyLanes();
    var selects = laneEnginesEl ? laneEnginesEl.querySelectorAll('select') : [];
    var list = [];
    var named = false;
    for (var i = 0; i < selects.length; i++) {
      var value = selects[i].value;
      var model = document.getElementById('fly-lane-engine-model-' + i);
      var modelName = model ? model.value.trim() : '';
      if (!value) { list.push({}); continue; }
      named = true;
      if (!laneEngineNeedsModel(value)) { list.push({ engine: value }); continue; }
      if (!modelName) return { lane: laneEngineName(i), input: model };
      list.push({ engine: value, engineModel: modelName });
    }
    return { list: named ? list : null };
  }
  if (lanesEl) lanesEl.addEventListener('input', applyLanes);
  var lastMsg = '';
  var lastKind = ''; // '' | 'ok' | 'err' — drives the status colour
  var lastFlightsSig = null; // dedupes renderFlights rebuilds — a stop/pause click mid-poll must survive

  // activeFlights/flightsSig/typedFolderFlightStatus are generated FROM
  // web/flights.ts below (epic 0002 "shell decomposition", slice 2) — their
  // real compiled source via .toString(), not a hand-retyped copy. They can
  // no longer drift apart.
${activeFlights.toString()}
${flightsSig.toString()}
${typedFolderFlightStatus.toString()}

  // flightProgressOf is generated FROM web/flight-progress.ts below (epic
  // 0002 "shell decomposition", slice 2, sixteenth cut) — its real compiled
  // source via .toString(), not a hand-retyped copy. It can no longer drift
  // apart. fmtCost/fmtDuration are injected (mirrors actMeta's fmtTokens
  // param) rather than imported, same reason heatmapDays/verdictOf are.
${flightProgressOf.toString()}
  // sessionFlightDataFor is generated FROM web/flight-progress.ts below
  // (epic 0002 "shell decomposition", slice 2, thirty-first cut) — its real
  // compiled source via .toString(), not a hand-retyped copy. It can no
  // longer drift apart. averageFiringDurationMs is injected, same reason
  // fmtCost/fmtDuration are above.
${sessionFlightDataFor.toString()}
  // What it does now, and what it left behind (web/flight-result.ts).
${flightNowKey.toString()}
${lastFlightResult.toString()}
  var RESULT_SHOWN_MS = 24 * 3600 * 1000;
  var resultEl = document.getElementById('fly-result');
  var wasFlying = false;
  function renderFlightResult(running) {
    // "flying …" is what the launch answered. After the landing it is not true any
    // more, and it stood in bold under the line that says "Finished".
    if (wasFlying && !running && lastKind === 'ok') setMsg();
    wasFlying = running;
    if (!resultEl) return;
    var projects = (lastFleetState && lastFleetState.projects) || [];
    var result = running ? null : lastFlightResult(projects, Date.now(), RESULT_SHOWN_MS);
    var time = result ? new Date(result.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    var resultKey = result ? result.key : '';
    var text = result ? tr(resultKey, { time: time, made: result.made, folder: result.folder, name: result.name }) : '';
    // Guarded: runs every poll tick.
    if (resultEl.textContent !== text) resultEl.textContent = text;
    if (resultEl.hidden !== !text) resultEl.hidden = !text;
  }
  // The TOTAL flight-level progress bar (the other half of web-msnt5ccp-9bx2ix
  // — per-firing progress lives on the live worker card). At most one flight
  // runs at a time (FlightRunner), so the flying project in the shared fleet
  // snapshot IS the one this status describes — no folder-to-project lookup
  // needed. Firings landed since s.startedAt give real spend/count instead of
  // guessing; the ETA leans on THIS flight's own average firing duration once
  // one has landed, falling back to the project's full history before that.
  // The percent/spend/ETA math itself is flightProgressOf (above); this
  // function stays the DOM-writing half, same split office-map/sparkline/
  // timeline-strip's DOM-building halves use.
  function renderTotalProgress(s, running) {
    if (!progressLabelEl || !progressBarEl || !progressFillEl) return;
    // Every write below is guarded: this runs every poll tick, and rewriting
    // an identical attribute/label still queues MutationObserver records —
    // an idempotent tick must mutate nothing (cockpit epic 0015, D2).
    if (!running || !s || !s.startedAt) {
      hideTotalProgress();
      return;
    }
    var projects = (lastFleetState && lastFleetState.projects) || [];
    // s.instanceId scopes the shared project log to this lane's own firings.
    var sessionData = sessionFlightDataFor(projects, s.startedAt, averageFiringDurationMs, s.instanceId);
    // i18n (board web-msnsndki-dz3vn1): the spend/ETA clauses are composed
    // inside the spliced flightProgressOf, so the bundle's tr() rides in as
    // its sixth param — the same injection route fmtCost/fmtDuration take —
    // and the label around them is a {elapsed}/{progress}/{pct}/{eta}
    // template, so each locale's grammar decides where the clauses land.
    // Re-evaluated every poll tick, so a locale switch retranslates within one.
    var progress = flightProgressOf(s, sessionData.sessionFirings, sessionData.historicalAvgDurationMs, fmtCost, fmtDuration, tr);
    if (!progress) {
      hideTotalProgress();
      return;
    }

    var nowKey = flightNowKey(projects, s.startedAt);
    var label = tr('flightProgressLabel', { elapsed: fmtElapsed(s.startedAt), now: tr(nowKey), progress: progress.progressBit, pct: progress.pct, eta: progress.etaBit });
    if (progressLabelEl.hidden) progressLabelEl.hidden = false;
    if (progressLabelEl.textContent !== label) progressLabelEl.textContent = label;
    if (progressBarEl.hidden) progressBarEl.hidden = false;
    if (progressBarEl.getAttribute('aria-valuenow') !== String(progress.pct)) progressBarEl.setAttribute('aria-valuenow', String(progress.pct));
    if (progressBarEl.getAttribute('aria-label') !== label) progressBarEl.setAttribute('aria-label', label);
    setTip(progressBarEl, 'flyProgressTip');
    var progressScale = 'scaleX(' + progress.pct / 100 + ')';
    if (progressFillEl.style.transform !== progressScale) progressFillEl.style.transform = progressScale;
    // The strap (layout-css.ts): one part per firing, while they can be told apart.
    var parts = !s.totalBudgetUsd && s.firings <= 40 ? String(s.firings) : '';
    var flown = String(sessionData.sessionFirings.length);
    if ((progressBarEl.getAttribute('data-firings') || '') !== parts) {
      if (parts) progressBarEl.setAttribute('data-firings', parts);
      else progressBarEl.removeAttribute('data-firings');
      progressBarEl.style.setProperty('--firings', parts || '1');
    }
    if (progressBarEl.style.getPropertyValue('--flown') !== flown) progressBarEl.style.setProperty('--flown', flown);
  }
  function hideTotalProgress() {
    if (!progressLabelEl.hidden) progressLabelEl.hidden = true;
    if (!progressBarEl.hidden) progressBarEl.hidden = true;
  }

  // A folder-targeted stop/pause POST (epic slice 4/6 — the per-flight card
  // action; the legacy stopEl/pauseEl below send no folder at all).
  function targetedAction(action, folder, btn) {
    if (btn) btn.disabled = true;
    operatorActionLog = recordOperatorAction(operatorActionLog, (action === 'stop' ? 'stopped ' : 'paused ') + folder, OPERATOR_ACTION_LOG_CAP);
    fetch('/api/fly/' + action, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ folder: folder }),
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        lastMsg = (res && res.message) ? res.message : tr(action === 'stop' ? 'stoppingName' : 'pausingName', folder);
        lastKind = '';
        poll();
      })
      .catch(function () {
        lastMsg = tr(action === 'stop' ? 'stopFailedName' : 'pauseFailedName', folder);
        lastKind = 'err';
        if (statusEl) { statusEl.textContent = lastMsg; statusEl.className = 'fly-status fly-err'; }
        if (btn) btn.disabled = false;
      });
  }
  // One row for one live (running or paused) folder — its own status line and
  // its own Stop/Pause (or Resume), independent of every other folder's flight.
  // The status sentence and the action tips read tr() at build time (the row
  // is rebuilt on every state change, same as its buttons' own tr() text);
  // web/flights.ts's row-status/action-label helpers stay the tested English
  // source these keys mirror (fly-rows-i18n.test.ts) but are no longer
  // spliced into this bundle.
  // Epic 0025: each row action leads with a decorative icon beside its tr()
  // words; the row is rebuilt on every state change, so nothing swaps it out.
  function flightActionBtn(cls, icon, key) {
    var b = el('button', cls);
    b.type = 'button';
    b.appendChild(iconEl(icon));
    b.appendChild(document.createTextNode(tr(key)));
    return b;
  }
  function flightRow(f) {
    var row = el('div', 'fly-flight');
    var statusText;
    if (f.running) {
      statusText = f.totalBudgetUsd
        ? tr('flightRowFlyingTotal', { name: f.folder, total: f.totalBudgetUsd })
        : tr('flightRowFlyingFirings', { name: f.folder, count: f.firings || 1 });
      // Epic 0036: the engine this lane flies on, so a fleet flying several
      // CLIs reads at a glance: the launch's own choice, or else the
      // dashboard's AUTOPILOT_ENGINE; none when neither names one. A Claude
      // flight routed off Anthropic's own API (GitHub #21 slice S1) names its
      // backend in the model's place, an endpoint by its host.
      var engineName = f.engine === 'codex' ? tr('engineCodex')
        : f.engine === 'gemini' ? tr('engineGemini')
          : (f.engine === 'claude' || f.backend) ? tr('engineClaude') : '';
      var backendName = f.backend === 'endpoint' && f.backendHost ? f.backendHost
        : f.backend === 'bedrock' ? tr('authModeBedrock') : f.backend === 'vertex' ? tr('authModeVertex')
          : f.backend === 'endpoint' ? tr('authModeEndpoint') : '';
      var engineDetail = f.engineModel || backendName;
      if (engineName) {
        statusText += engineDetail
          ? tr('flightRowEngineModelSuffix', { engine: engineName, model: engineDetail })
          : tr('flightRowEngineSuffix', { engine: engineName });
      }
      if (f.initiatedBy === 'fleet-watchdog') statusText += tr('flightRowWatchdogSuffix');
    } else if (f.queued) {
      statusText = tr('flightRowQueued', f.folder);
    } else {
      statusText = tr('pausedUntilResumed', f.folder);
    }
    var statusSpan = el('span', 'fly-flight-status', statusText);
    statusSpan.setAttribute('tabindex', '0');
    statusSpan.setAttribute('aria-label', statusText);
    var statusTipKey = f.running ? 'flightRunningTip' : (f.queued ? 'flightQueuedTip' : 'flightPausedTip');
    setTip(statusSpan, statusTipKey);
    row.appendChild(statusSpan);
    var actions = el('div', 'fly-flight-actions');
    // D1 ATTRIBUTE PAYLOAD (epic 0015, board web-mtd1wmqc-v7h6cq): each
    // button's aria-label below states the action + folder concisely instead
    // of duplicating the full tip sentence verbatim — same pattern as
    // 189137e0's task chips and b92dc664's replay/diff toggles, applied here
    // to a per-row control whose folder name is the one piece of context
    // worth keeping (a bare "Pause" would be ambiguous with several flights
    // running at once).
    if (f.running) {
      var pauseBtn = flightActionBtn('fly-flight-pause', 'circle-pause', 'pause');
      var pauseTip = tr('pauseFlightOn', f.folder);
      pauseBtn.setAttribute('data-tip', pauseTip);
      pauseBtn.setAttribute('aria-label', tr('pause') + ': ' + f.folder);
      pauseBtn.addEventListener('click', function () { targetedAction('pause', f.folder, pauseBtn); });
      actions.appendChild(pauseBtn);
      var stopBtn = flightActionBtn('fly-flight-stop', 'circle-stop', 'stop');
      var stopTip = tr('stopFlightOn', f.folder);
      stopBtn.setAttribute('data-tip', stopTip);
      stopBtn.setAttribute('aria-label', tr('stop') + ': ' + f.folder);
      stopBtn.addEventListener('click', function () { targetedAction('stop', f.folder, stopBtn); });
      actions.appendChild(stopBtn);
    } else if (f.queued) {
      // Cancelling a queued (never-started) folder is still "stop" server-side
      // (FlightRunnerRegistry.stop() removes it from the queue instead of
      // killing a child that was never spawned).
      var cancelBtn = flightActionBtn('fly-flight-stop', 'x', 'cancel');
      var cancelTip = tr('cancelQueuedFlightOn', f.folder);
      cancelBtn.setAttribute('data-tip', cancelTip);
      cancelBtn.setAttribute('aria-label', tr('cancel') + ': ' + f.folder);
      cancelBtn.addEventListener('click', function () { targetedAction('stop', f.folder, cancelBtn); });
      actions.appendChild(cancelBtn);
    } else {
      var resumeBtn = flightActionBtn('fly-flight-resume', 'play', 'resume');
      var resumeTip = tr('resumeFlightOn', f.folder);
      resumeBtn.setAttribute('data-tip', resumeTip);
      resumeBtn.setAttribute('aria-label', tr('resume') + ': ' + f.folder);
      resumeBtn.addEventListener('click', function () {
        if (folderEl) folderEl.value = f.folder;
        restoreFlySettingsFor(f.folder);
        if (goEl) goEl.click();
      });
      actions.appendChild(resumeBtn);
    }
    row.appendChild(actions);
    return row;
  }
  // Renders every folder the registry has something live to report — skipped
  // (not rebuilt) when nothing actually changed, so a click mid-poll on a
  // Stop/Pause button never gets torn out from under the operator's cursor.
  function renderFlights(list) {
    if (!flightsEl) return;
    var active = activeFlights(list);
    var sig = flightsSig(active);
    if (sig === lastFlightsSig) return;
    lastFlightsSig = sig;
    while (flightsEl.firstChild) flightsEl.removeChild(flightsEl.firstChild);
    for (var j = 0; j < active.length; j++) flightsEl.appendChild(flightRow(active[j]));
  }
  // Paint the bar from a status object (running/idle) + the last message.
  // s.flights (epic slice 3/6, dashboard/src/flight/registry.ts) means this
  // FlightApi is a real multi-flight registry: every live folder gets its own
  // row + its own Stop/Pause (renderFlights), and the launch controls target
  // only the TYPED folder — a flight on some OTHER folder never locks this
  // form, satisfying the epic's "the path field is never globally locked".
  // Without flights (an older single-flight FlightApi), behaviour is
  // unchanged from before this slice.
  function paint(s) {
    // The server owns the per-firing caps — surface them the moment we learn them.
    if (s && s.maxTurnsPerFiring && s.maxTurnsPerFiring !== flyMaxTurns) {
      flyMaxTurns = s.maxTurnsPerFiring;
      updateFlyHint();
    }
    var multi = !!(s && Array.isArray(s.flights));
    // Only touch the flights list when this call actually carries one — setMsg's
    // paint(null) (a launch/stop/pause in flight) must never wipe rows for OTHER
    // folders just because this round-trip's payload has nothing to say about them.
    if (multi) {
      renderFlights(s.flights);
      var typedFolder = folderEl ? folderEl.value.trim() : '';
      var status = typedFolderFlightStatus(s.flights, typedFolder);
      if (goEl) goEl.disabled = status.activeHere || status.queuedHere;
      setGoLabel(status.activeHere ? 'flying' : (status.queuedHere ? 'queued' : null));
      // Superseded by each row's own Stop/Pause — a single global button can't
      // say which of several live folders it would target. Guarded writes:
      // re-setting an identical hidden still queues a mutation record.
      if (stopEl && !stopEl.hidden) stopEl.hidden = true;
      if (pauseEl && !pauseEl.hidden) pauseEl.hidden = true;
      if (folderEl) folderEl.disabled = false;
      if (firingsEl) firingsEl.disabled = false;
      if (modeEl) modeEl.disabled = false;
      if (totalEl) totalEl.disabled = false;
      if (budgetEl) budgetEl.disabled = false;
      if (lanesEl) lanesEl.disabled = false;
      if (targetEl) targetEl.disabled = false;
      if (socialEl) socialEl.disabled = false;
      if (engineEl) engineEl.disabled = false;
      if (engineModelEl) engineModelEl.disabled = false;
      if (laneEnginesEl) laneEnginesEl.disabled = false;
      if (statusEl) {
        if (statusEl.textContent !== lastMsg) statusEl.textContent = lastMsg;
        var multiStatusClass = 'fly-status' + (lastKind ? ' fly-' + lastKind : '');
        if (statusEl.className !== multiStatusClass) statusEl.className = multiStatusClass;
      }
      // Exactly one live flight is unambiguous — show its total progress just
      // like the single-flight FlightApi path below. With zero or 2+ running,
      // there's no single flight to describe, so the bar stays hidden and
      // each row's own line carries the detail instead.
      if (status.runningFlights.length === 1) {
        renderTotalProgress(status.runningFlights[0], true);
      } else {
        renderTotalProgress(null, false);
      }
      renderFlightResult(status.runningFlights.length > 0);
      return;
    }
    var running = !!(s && s.running);
    // Held after its last firing (Pause landed): the same folder, not running —
    // offer Resume (a normal launch against that folder) instead of a bare "Fly it".
    var paused = !running && !!(s && s.paused);
    if (goEl) goEl.disabled = running;
    setGoLabel(running ? 'flying' : (paused ? 'resume' : null));
    // Guarded writes: re-setting an identical hidden still queues a
    // mutation record, and this runs every poll tick.
    if (stopEl) { if (stopEl.hidden !== !running) stopEl.hidden = !running; stopEl.disabled = false; }
    if (pauseEl) { if (pauseEl.hidden !== !running) pauseEl.hidden = !running; pauseEl.disabled = false; }
    if (folderEl) folderEl.disabled = running;
    if (firingsEl) firingsEl.disabled = running;
    if (modeEl) modeEl.disabled = running;
    if (totalEl) totalEl.disabled = running;
    if (budgetEl) budgetEl.disabled = running;
    if (lanesEl) lanesEl.disabled = running;
    if (targetEl) targetEl.disabled = running;
    if (socialEl) socialEl.disabled = running;
    if (engineEl) engineEl.disabled = running;
    if (engineModelEl) engineModelEl.disabled = running;
    if (laneEnginesEl) laneEnginesEl.disabled = running;
    // Client-generated status text goes through tr() (board web-msnsndki-dz3vn1)
    // — the folder name is {name}-templated so each locale's grammar decides
    // where it lands, not English word order. Re-evaluated on every 3s poll's
    // paint(), so a mid-flight locale switch retranslates within one poll.
    // Guarded writes: this runs every poll tick, and rewriting an identical
    // text/class still queues a mutation record — an idempotent tick must
    // mutate nothing (cockpit epic 0015, D2 dedup renders).
    var statusName = (s && s.folder) || tr('aFolder');
    if (statusEl) {
      var flyStatusText = running
        ? (s.totalBudgetUsd
            ? tr('flyingUpToTotal', { name: statusName, total: s.totalBudgetUsd })
            : tr('flyingFirings', { name: statusName, count: s.firings || 1 }))
        : (paused ? tr('pausedUntilResumed', statusName) : lastMsg);
      if (statusEl.textContent !== flyStatusText) statusEl.textContent = flyStatusText;
      var flyStatusClass = 'fly-status' + (running ? ' fly-ok' : (paused ? '' : (lastKind ? ' fly-' + lastKind : '')));
      if (statusEl.className !== flyStatusClass) statusEl.className = flyStatusClass;
    }
    renderTotalProgress(s, running);
    if (s) renderFlightResult(running);
  }
  // #fly-go's markup carries data-i18n="flyIt" (shell.ts) and translateDom()
  // re-sweeps the whole document after every fleet patch — so every label
  // this bar paints, dynamic ('flying'/'queued'/'resume') or idle ('flyIt'),
  // is written as a STRINGS key: setGoLabel swaps data-i18n to the state's
  // key and paints tr(key), so the very next sweep re-asserts the same text
  // in the active locale instead of clobbering it back to the idle label —
  // and a locale switch mid-flight retranslates the live label immediately
  // (board web-msnsndki-dz3vn1; this replaces the earlier drop-the-attribute
  // fix, whose dynamic texts stayed English literals until their keys
  // existed in STRINGS). The label leads with the vendored send (epic 0025),
  // so the text goes through setSweptText(), which keeps that icon.
  function setGoLabel(dynamicKey) {
    if (!goEl) return;
    // Guarded writes: this runs every poll tick, and rewriting an identical
    // label/attribute still queues MutationObserver records — an idempotent
    // tick must mutate nothing (cockpit epic 0015, D2 dedup renders).
    var key = dynamicKey || 'flyIt';
    var goText = tr(key);
    if (goEl.dataset.i18n !== key) goEl.dataset.i18n = key;
    if (goEl.textContent !== goText) setSweptText(goEl, goText);
  }
  function setMsg(text, kind) { lastMsg = text || ''; lastKind = kind || ''; paint(null); }
  function poll() {
    fetch('/api/fly', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) { if (s) paint(s); })
      .catch(function () {});
  }
  function load() {
    fetch('/api/fly', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) {
        if (!s) return; // endpoint absent — keep the bar hidden
        bar.hidden = false;
        // Prefill the dashboard's own folder, unless that is AUTOPILOT itself and
        // nobody flew it from here: a newcomer's first Fire went to the tool.
        var isChosen = !s.defaultFolderIsTool || loadFlyFolderHistory().indexOf(s.defaultFolder) >= 0;
        if (folderEl && !folderEl.value && s.defaultFolder && isChosen) folderEl.value = s.defaultFolder;
        // Restore that folder's remembered settings too — covers the very
        // first paint, not just a later folder switch (the 'change' listener
        // above only fires on operator interaction).
        restoreFlySettingsFor(folderEl ? folderEl.value.trim() : '');
        paint(s);
        setInterval(poll, 3000);
      })
      .catch(function () {});
  }
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var folder = folderEl ? folderEl.value.trim() : '';
    var firings = firingsEl ? (Number(firingsEl.value) || 1) : 1;
    var budgetUsd = budgetEl ? (Number(budgetEl.value) || 10) : 10;
    var lanes = lanesEl ? (Number(lanesEl.value) || 1) : 1;
    if (!folder) { setMsg(tr('enterFolderPath'), 'err'); if (folderEl) folderEl.focus(); return; }
    var isTotal = !!(modeEl && modeEl.value === 'total');
    // FLEET LAUNCH FROM THE FLY BAR: multi-lane launches a fixed firing
    // count per lane (exactly what the "dashboard fleet" CLI command takes)
    // — total-spend mode has no per-lane target to partition against, so it
    // is refused here rather than silently ignored.
    if (lanes > 1 && isTotal) {
      setMsg(tr('lanesFixedFiringCount'), 'err');
      return;
    }
    // /api/fleet carries no fly target or per-lane social override, so a
    // chosen one is refused here rather than silently dropped from a
    // multi-lane launch.
    var flyTarget = targetEl ? targetEl.value : '';
    if (lanes > 1 && flyTarget) {
      setMsg(tr('flyTargetSingleLane'), 'err');
      return;
    }
    var socialFlight = socialEl ? socialEl.value : '';
    if (lanes > 1 && socialFlight) {
      setMsg(tr('socialPassSingleLane'), 'err');
      return;
    }
    // The engine does ride /api/fleet: every lane without its own flies on it.
    var engineChoice = engineEl ? engineEl.value : '';
    var engineModel = engineModelEl ? engineModelEl.value.trim() : '';
    if (engineNeedsModel() && !engineModel) {
      setMsg(tr('engineModelNeeded'), 'err');
      if (engineModelEl) engineModelEl.focus();
      return;
    }
    // Each lane's own engine rides /api/fleet as laneEngines, refused the same
    // way when a Codex or Gemini lane names no model.
    var laneEngines = null;
    if (lanes > 1) {
      var laneChoice = laneEnginesChoice();
      if (laneChoice.input) {
        setMsg(tr('laneEngineModelNeeded', laneChoice.lane), 'err');
        laneChoice.input.focus();
        return;
      }
      laneEngines = laneChoice.list;
    }
    rememberFlyFolder(folder);
    var totalUsd = totalEl ? (Number(totalEl.value) || budgetUsd) : budgetUsd;
    saveFlySettingsFor(folder, {
      mode: isTotal ? 'total' : 'firings',
      firings: firings,
      total: totalUsd,
      budget: budgetUsd,
      lanes: lanes,
      engine: engineChoice || undefined,
      engineModel: engineNeedsModel() ? engineModel : undefined,
      laneEngines: laneEngines || undefined,
    });
    operatorActionLog = recordOperatorAction(
      operatorActionLog,
      'launched ' + folder + (lanes > 1 ? ' (' + lanes + ' lanes)' : ''),
      OPERATOR_ACTION_LOG_CAP
    );
    setMsg(tr('launching'), '');
    if (lanes > 1) {
      var fleetBody = { folder: folder, laneCount: lanes, firings: firings, budgetUsd: budgetUsd };
      if (engineChoice) fleetBody.engine = engineChoice;
      if (engineNeedsModel()) fleetBody.engineModel = engineModel;
      if (laneEngines) fleetBody.laneEngines = laneEngines;
      fetch('/api/fleet', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(fleetBody),
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          // A refused launch (400) answers with its reason as "error".
          lastMsg = (res.j && Array.isArray(res.j.lines)) ? res.j.lines.join(' · ')
            : (res.j && typeof res.j.error === 'string') ? res.j.error
            : (res.ok ? tr('fleetLaunched') : tr('fleetLaunchFailed'));
          lastKind = (res.ok && res.j && res.j.ok !== false) ? 'ok' : 'err';
          poll();
        })
        .catch(function () { setMsg(tr('fleetLaunchDashboardDown'), 'err'); });
      return;
    }
    var payload = { folder: folder, firings: firings, budgetUsd: budgetUsd };
    if (isTotal) {
      payload = { folder: folder, budgetUsd: budgetUsd, totalBudgetUsd: totalUsd };
    }
    if (flyTarget) payload.flyTarget = flyTarget;
    if (socialFlight) payload.socialFlight = socialFlight;
    if (engineChoice) payload.engine = engineChoice;
    if (engineNeedsModel()) payload.engineModel = engineModel;
    fetch('/api/fly', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        var started = !!(res.j && res.j.started);
        lastMsg = (res.j && res.j.message) ? res.j.message : (started ? tr('launched') : tr('couldNotLaunch'));
        lastKind = started ? 'ok' : 'err';
        // Repaint from a fresh GET rather than this POST's bare per-runner
        // status (no flights) — painting that directly would flash the
        // form back into the legacy globally-locked look for a multi-flight
        // registry until the next 3s poll caught up.
        poll();
      })
      .catch(function () { setMsg(tr('launchFailed'), 'err'); });
  });
  if (stopEl) stopEl.addEventListener('click', function () {
    stopEl.disabled = true;
    operatorActionLog = recordOperatorAction(operatorActionLog, 'stopped the flight', OPERATOR_ACTION_LOG_CAP);
    setMsg(tr('stopping'), '');
    fetch('/api/fly/stop', { method: 'POST', headers: { 'content-type': 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (res) { lastMsg = (res && res.message) ? res.message : tr('stopping'); lastKind = ''; poll(); })
      .catch(function () { setMsg(tr('stopFailed'), 'err'); });
  });
  if (pauseEl) pauseEl.addEventListener('click', function () {
    pauseEl.disabled = true;
    operatorActionLog = recordOperatorAction(operatorActionLog, 'paused the flight', OPERATOR_ACTION_LOG_CAP);
    setMsg(tr('pausing'), '');
    fetch('/api/fly/pause', { method: 'POST', headers: { 'content-type': 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (res) { lastMsg = (res && res.message) ? res.message : tr('pausing'); lastKind = ''; poll(); })
      .catch(function () { setMsg(tr('pauseFailed'), 'err'); });
  });
  load();
}
flyInit();
`.trim();
}
