// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The two notes of the Fly bar that can wait for the page to be drawn: what the
 * last flight left behind (web/flight-result.ts), and, for a person who flies on
 * a Claude subscription, that the dollars beside Fire are not a bill.
 *
 * Deferred (web/chunks.ts): `features/fly.ts` calls `paintFlightResult` behind a
 * typeof guard at every poll, so the note is there one poll after the script.
 */

import { hasStoppedBeforeWork, lastFlightResult } from '../flight-result.js';

export function flyNotesJs(): string {
  return `
${lastFlightResult.toString()}
${hasStoppedBeforeWork.toString()}
var RESULT_SHOWN_MS = 24 * 3600 * 1000;
// Text and class of the line: a flight that died says so in red, a landed one
// says what it made, and a running one says nothing here.
function flightResultLine(exit, running) {
  // Before the first fleet answer nobody knows what the flight did.
  var projects = lastFleetState && lastFleetState.projects;
  if (running || !projects) return { text: '', cls: 'fly-result' };
  if (hasStoppedBeforeWork(projects, exit)) {
    return { text: tr('flyStoppedBeforeWork', { folder: exit.folder, log: exit.log || '.autopilot' }), cls: 'fly-status fly-err' };
  }
  var result = lastFlightResult(projects, Date.now(), RESULT_SHOWN_MS, (exit && exit.startedAt) || 0);
  // The result carries {made}, {folder} and {name} itself.
  return { cls: 'fly-result', text: result ? tr(result.key, Object.assign({
    time: new Date(result.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }, result)) : '' };
}
function paintFlightResult(status, running) {
  var el = document.getElementById('fly-result');
  if (!el) return;
  var line = flightResultLine(status.lastExit, running);
  // Guarded: runs every poll tick.
  if (el.textContent !== line.text) el.textContent = line.text;
  if (el.className !== line.cls) el.className = line.cls;
  if (el.hidden !== !line.text) el.hidden = !line.text;
}
// The mode comes from the Connect panel, which asks the server at boot and after
// a save: a second request for the same fact would be one too many.
function paintListPriceNote() {
  var hint = document.getElementById('fly-hint');
  var status = document.getElementById('connect-status');
  var mode = document.getElementById('connect-mode');
  if (!hint || !status || !mode) return;
  var isPlan = status.classList.contains('connect-ok') && /^(subscription|oauth-token)$/.test(mode.value);
  var note = document.getElementById('fly-list-price');
  if (!note) {
    if (!isPlan) return;
    note = document.createElement('p');
    note.id = 'fly-list-price';
    note.className = 'fly-hint';
    note.setAttribute('data-i18n', 'flyListPrice');
    note.textContent = tr('flyListPrice');
    hint.after(note);
  }
  if (note.hidden !== !isPlan) note.hidden = !isPlan;
}
(function () {
  var status = document.getElementById('connect-status');
  if (status) new MutationObserver(paintListPriceNote).observe(status, { attributes: true, childList: true });
  paintListPriceNote();
})();
`.trim();
}
