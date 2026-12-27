// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What is left of the Claude account, under the Fly bar: how full each window
 * is and when it resets, or that nothing is left and when it comes back. It is
 * what a flight last heard from Claude Code (`flight/usage-limit.ts`), so before
 * the first flight, and with an API key, there is nothing to say and no line.
 * With it, one step for what is chosen now (`flight/pace-suggestion.ts`). It is a
 * sentence: it fills in no field.
 *
 * Two sentences of the core page wait here as well, because the core script has no
 * room for them: that a stopped flight is over (`features/fly.ts` asks at every
 * poll) and that the store cannot be read (`shell.ts` asks at every tick). Both
 * call behind a typeof guard, so they are told one poll after this script.
 */
export function usageLimitJs(): string {
  return `
var USAGE_LIMIT_POLL_MS = 60000;
var toldStopAt = 0;
function stopNote(status, shown) {
  var exit = status && status.lastExit;
  if (!exit || !exit.stopped) return '';
  // The answer to Stop can arrive after the poll that already told its end.
  if (exit.at <= toldStopAt && shown !== 'stopping ' + exit.folder + '…') return '';
  toldStopAt = Math.max(toldStopAt, exit.at);
  return tr('flyStopped', { name: exit.folder });
}
function storeNote() {
  var note = el('div', 'empty');
  note.id = 'store-unreadable';
  note.setAttribute('role', 'alert');
  var title = el('h2');
  title.appendChild(iconEl('triangle-alert'));
  title.appendChild(el('span'));
  note.append(title, el('p', 'muted'), el('code', 'cmd', 'pnpm dashboard:restore latest'));
  return note;
}
function paintStoreNote(state) {
  var fleet = document.getElementById('fleet');
  if (!fleet) return;
  var path = state.unreadableStore;
  var note = document.getElementById('store-unreadable');
  // Guarded: runs every tick.
  // Not the hidden attribute: main is a grid, which wins over it.
  var display = path ? 'none' : '';
  if (fleet.style.display !== display) fleet.style.display = display;
  if (!path) { if (note) note.remove(); return; }
  if (!note) { note = storeNote(); fleet.before(note); }
  var words = [['h2 span', tr('storeUnreadableTitle')], ['p', tr('storeUnreadableBody', { path: path })]];
  words.forEach(function (w) {
    var node = note.querySelector(w[0]);
    if (node.textContent !== w[1]) node.textContent = w[1];
  });
}
function usageWindowName(window) {
  if (window === 'five_hour') return tr('usageWindowFiveHour');
  if (window === 'seven_day') return tr('usageWindowWeek');
  return tr('usageWindowOther', { name: window.replace(/_/g, ' ') });
}
function usageTime(ms) {
  return new Date(ms).toLocaleString(document.documentElement.lang || [], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
}
function usageLimitText(windows) {
  // Only these stop everything. One model's own weekly limit leaves the others free.
  var refused = windows.filter(function (w) { return w.refused && /^(five_hour|seven_day|usage)$/.test(w.window); });
  if (refused.length > 0) {
    // Several can be used up: work starts again when the last of them is back.
    var last = refused.reduce(function (a, b) { return (b.resetsAt || 0) > (a.resetsAt || 0) ? b : a; });
    return last.resetsAt
      ? tr('usageLimitGone', { window: usageWindowName(last.window), time: usageTime(last.resetsAt) })
      : tr('usageLimitGoneUndated', { window: usageWindowName(last.window) });
  }
  var known = windows.filter(function (w) { return (w.refused || w.utilization !== null) && w.resetsAt; });
  if (known.length === 0) return '';
  return tr('usageLimitUsed', { list: known.map(function (w) {
    return tr('usageLimitItem', { pct: w.refused ? 100 : Math.round(w.utilization * 100), window: usageWindowName(w.window), time: usageTime(w.resetsAt) });
  }).join(' · ') });
}
function usagePaceText(pace) {
  if (!pace) return '';
  if (pace.advice === 'nearly-out') return ' ' + tr('usagePaceNearlyOut');
  if (pace.advice === 'ahead') return ' ' + tr('usagePaceAhead', { time: usageTime(pace.runsOutAt) });
  return pace.advice === 'room' ? ' ' + tr('usagePaceRoom', { pct: Math.round(pace.usedAtReset * 100) }) : '';
}
function usageSuggestionText(step) {
  if (!step) return '';
  if (step.kind === 'lanes') return ' ' + tr('usagePaceLanes', { lanes: step.lanes });
  return ' ' + tr(step.kind === 'small' ? 'usagePaceSmall' : 'usagePaceModel', { model: step.model });
}
// What is chosen in the Fly bar now: the server says what the week means for it.
function usageQuery() {
  var value = function (field) { return field.value.trim(); };
  var all = function (selector) { return Array.from(document.querySelectorAll(selector), value).join(','); };
  return '?' + new URLSearchParams({
    lanes: all('#fly-lanes'), engines: all('#fly-engine, #fly-lane-engines select'), folder: all('#fly-folder'),
    mode: all('#fly-mode'),
  });
}
var usageAsked = '';
// The line without its suggestion, and the choice that suggestion was for.
var usageShown = { query: '', plain: '' };
function loadUsageLimit() {
  var line = document.getElementById('usage-limit');
  if (!line) return;
  var query = usageAsked = usageQuery();
  fetch('/api/usage-limit' + query, { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (data) {
      // An answer about an earlier choice says nothing about this one.
      if (query !== usageAsked) return;
      if (!data) {
        if (query !== usageShown.query) line.textContent = usageShown.plain;
        return;
      }
      var text = usageLimitText(data.windows || []);
      if (text) text += usagePaceText(data.pace);
      usageShown = { query: query, plain: text };
      if (text) text += usageSuggestionText(data.suggestion);
      if (line.textContent !== text) line.textContent = text;
      if (line.hidden !== !text) line.hidden = !text;
    });
}
loadUsageLimit();
setInterval(loadUsageLimit, USAGE_LIMIT_POLL_MS);
(function () {
  var again = function () { if (usageQuery() !== usageAsked) loadUsageLimit(); };
  var form = document.getElementById('fly-form');
  var hint = document.getElementById('fly-hint');
  if (form) form.addEventListener('change', again);
  // features/fly.ts rewrites the hint also when Lucky or a saved folder sets the lanes.
  if (hint) new MutationObserver(again).observe(hint, { childList: true });
})();
`.trim();
}
