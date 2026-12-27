// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Under the Fly bar, before the first flight: whether a flight in the chosen
 * folder follows the person's own Claude rule files (`flight/own-rules.ts`).
 * Below the home folder it is a switch, on until somebody turns it off. In any
 * other folder those files do not reach a flight, and the line says that, as it
 * does for a lane on another engine. A person without such files sees nothing.
 *
 * What is chosen is compared twice a second and asked about only when it
 * changed: "Use this folder" and "Resume" fill the bar in without an event.
 */
export function ownRulesJs(): string {
  return `
var OWN_RULES_LOOK_MS = 500;
var ownRulesAsked = null;
var ownRulesNow = null;
var ownRulesSaving = false;
function ownRulesQuery() {
  var all = function (selector) {
    return Array.from(document.querySelectorAll(selector), function (field) { return field.value.trim(); }).join(',');
  };
  return '?' + new URLSearchParams({
    folder: all('#fly-folder'), engines: all('#fly-engine, #fly-lane-engines select'),
  });
}
function saveOwnRules(box) {
  // Not the disabled attribute: it would take the keyboard focus away.
  if (ownRulesSaving) { box.checked = !box.checked; return; }
  var include = box.checked;
  ownRulesSaving = true;
  fetch('/api/own-rules', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ include: include }),
  })
    .then(function (r) { return r.ok; })
    .catch(function () { return false; })
    .then(function (kept) {
      ownRulesSaving = false;
      if (!kept) { box.checked = !include; snack(tr('ownRulesNotKept'), 'err'); }
      loadOwnRules(true);
    });
}
function ownRulesSwitch(host) {
  var label = el('label');
  var box = el('input');
  box.type = 'checkbox';
  box.id = 'own-rules-on';
  box.setAttribute('aria-describedby', 'own-rules-note');
  box.addEventListener('change', function () { saveOwnRules(box); });
  label.append(box, ' ', el('span'));
  host.append(label, ' ');
  return box;
}
function ownRulesText(state) {
  var parts = [];
  if (state.kind === 'switch') parts.push(tr(state.include ? 'ownRulesOn' : 'ownRulesOff'));
  if (state.kind === 'out-of-reach') parts.push(tr('ownRulesOutOfReach'));
  if (state.projectLeavesOut) parts.push(tr('ownRulesProjectLeavesOut'));
  if (state.otherEngine) parts.push(tr('ownRulesOtherEngine'));
  return parts.join(' ');
}
function paintOwnRules(state) {
  if (typeof document === 'undefined') return;
  var host = document.getElementById('own-rules');
  if (!host) return;
  ownRulesNow = state;
  var text = state ? ownRulesText(state) : '';
  host.hidden = !text;
  if (!text) { host.replaceChildren(); return; }
  var box = document.getElementById('own-rules-on');
  var note = document.getElementById('own-rules-note');
  if (!note || (state.kind === 'switch') !== !!box) {
    host.replaceChildren();
    box = state.kind === 'switch' ? ownRulesSwitch(host) : null;
    note = el('span');
    note.id = 'own-rules-note';
    note.setAttribute('aria-live', 'polite');
    host.appendChild(note);
  }
  if (box) {
    box.checked = state.include;
    box.nextElementSibling.textContent = tr('ownRulesFollow');
  }
  if (note.textContent !== text) note.textContent = text;
}
function loadOwnRules(again) {
  // The timer, or an answer, can outlive the page (under a test, always).
  if (typeof document === 'undefined') return;
  var query = ownRulesQuery();
  if (query === ownRulesAsked && again !== true) {
    // The language can change under it.
    if (ownRulesNow && !ownRulesSaving) paintOwnRules(ownRulesNow);
    return;
  }
  // Until the answer is here, the old sentence is about another launch.
  if (query !== ownRulesAsked) paintOwnRules(null);
  ownRulesAsked = query;
  fetch('/api/own-rules' + query, { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (state) {
      // An answer about an earlier choice says nothing about this one.
      if (query === ownRulesAsked && !ownRulesSaving) paintOwnRules(state);
    });
}
loadOwnRules();
setInterval(loadOwnRules, OWN_RULES_LOOK_MS);
// Another tab can have changed the switch.
window.addEventListener('focus', function () { loadOwnRules(true); });
`.trim();
}
