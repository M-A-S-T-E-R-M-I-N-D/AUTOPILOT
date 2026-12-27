// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The recommendations panel (plan 0037), a disclosure after GIVE-BACK on the
 * fleet page: the switch with its consent, the button that asks, what
 * AUTOPILOT would answer to each waiting proposal and why, and how often the
 * person answered the same. It has no button that applies a recommendation;
 * each one links to the board where the person answers.
 *
 * It reads `GET /api/autonomy` once at load and after every write, with no
 * poll timer. It mounts itself, so the page's markup and the core script carry
 * nothing for it, and it borrows `giveBackText` and `giveBackPost` from its
 * neighbour in the same chunk.
 */

/** The recommendations panel client — vanilla, external (keeps CSP script-src 'self'). */
export function autonomyJs(): string {
  return `
var AUTONOMY_VERDICTS = { approve: 'autonomyApprove', defer: 'autonomyDefer', leave: 'autonomyLeave' };
var AUTONOMY_WHY = { person: 'autonomyWhyPerson', guarded: 'autonomyWhyGuarded', 'no-answer': 'autonomyWhyNoAnswer' };
var AUTONOMY_STOPS = { cap: 'autonomyStopCap', 'no-answer': 'autonomyStopAnswer', busy: 'autonomyStopBusy' };
/** A line with live values that the locale sweep can refresh in place. */
function autonomyLine(tag, key, subs) {
  var line = el(tag, tag === 'p' ? 'give-back-line' : '', tr(key, subs));
  line.setAttribute('data-i18n-template', key);
  line.setAttribute('data-i18n-args', JSON.stringify(subs));
  return line;
}
function autonomySay(text) {
  var line = document.getElementById('autonomy-result');
  if (line) line.textContent = text;
}
function autonomyButton(key, url, body) {
  var button = giveBackText('button', 'give-back-save', key);
  button.type = 'button';
  button.addEventListener('click', function () {
    button.disabled = true;
    autonomySay(tr('autonomyBusy'));
    giveBackPost(url, body())
      .then(function (data) {
        // A refusal that has a reason is shown by the fresh panel itself.
        if (!data.ok && !data.reason) throw new Error('refused');
        return loadAutonomyPanel(AUTONOMY_STOPS[data.stopped || data.reason]);
      })
      .catch(function () { button.disabled = false; autonomySay(tr('poolRequestFailed')); });
  });
  return button;
}
function autonomyConsent(box, caps) {
  var label = el('label', 'give-back-consent');
  var agreed = document.createElement('input');
  agreed.type = 'checkbox';
  agreed.id = 'autonomy-agree';
  label.appendChild(agreed);
  label.appendChild(autonomyLine('span', 'autonomyConsent', { calls: caps.callsPerDay, usd: caps.usdPerDay }));
  var on = autonomyButton('autonomyOn', '/api/autonomy', function () {
    return { mode: 'recommend', consent: agreed.checked };
  });
  on.disabled = true;
  agreed.addEventListener('change', function () { on.disabled = !agreed.checked; });
  box.appendChild(label);
  box.appendChild(on);
}
function autonomyItem(item) {
  var row = el('div', 'give-back-offer');
  row.appendChild(giveBackText('span', 'chip', AUTONOMY_VERDICTS[item.advice.verdict]));
  var link = el('a', '', item.project + ': ' + item.title);
  link.setAttribute('href', '/p/' + encodeURIComponent(item.projectId));
  link.setAttribute('dir', 'auto');
  row.appendChild(link);
  var known = AUTONOMY_WHY[item.advice.basis];
  var why = known ? giveBackText('span', '', known) : el('span', '', item.advice.why);
  why.setAttribute('dir', 'auto');
  row.appendChild(why);
  return row;
}
function autonomyControls(box, data) {
  var row = el('div', 'give-back-offer');
  if (data.used) {
    row.appendChild(autonomyButton('autonomyAsk', '/api/autonomy/recommend', function () {
      return { lang: document.documentElement.lang };
    }));
  }
  row.appendChild(autonomyButton('autonomyOff', '/api/autonomy', function () { return { mode: 'off' }; }));
  box.appendChild(row);
  if (!data.used) {
    box.appendChild(giveBackText('p', 'give-back-line', 'autonomyUnreadable'));
    return;
  }
  var caps = data.settings.caps;
  box.appendChild(autonomyLine('p', 'autonomyUsed', {
    calls: data.used.calls, max: caps.callsPerDay, usd: data.used.usd.toFixed(2), cap: caps.usdPerDay
  }));
  var advised = data.waiting.filter(function (item) { return item.advice; });
  box.appendChild(autonomyLine('p', 'autonomyLeft', { n: data.waiting.length - advised.length }));
  advised.forEach(function (item) { box.appendChild(autonomyItem(item)); });
}
function autonomySection() {
  var found = document.getElementById('autonomy-panel');
  if (found) return found;
  var before = document.getElementById('give-back-panel');
  var section = el('section', 'give-back-panel');
  section.id = 'autonomy-panel';
  section.setAttribute('aria-label', tr('autonomyTitle'));
  section.setAttribute('data-i18n-aria', 'autonomyTitle');
  section.setAttribute('data-subject', before.dataset.subject);
  // The subject bar has already marked the sections of the page it is on.
  if (before.dataset.subjectInactive) section.setAttribute('data-subject-inactive', 'true');
  before.after(section);
  return section;
}
function renderAutonomyPanel(data, saidKey) {
  if (!data || !data.settings || !data.waiting) return;
  var section = autonomySection();
  var before = section.querySelector('details');
  var box = el('details', 'give-back');
  box.open = !!before && before.open;
  var summary = el('summary', 'give-back-summary');
  summary.appendChild(iconEl('circle-question-mark'));
  summary.appendChild(giveBackText('span', '', 'autonomyTitle'));
  box.appendChild(summary);
  box.appendChild(giveBackText('p', 'panel-audience', 'autonomyIntro'));
  var form = el('div', 'give-back-form');
  if (data.settings.mode === 'recommend') autonomyControls(form, data);
  else autonomyConsent(form, data.settings.caps);
  form.appendChild(data.score.answered
    ? autonomyLine('p', 'autonomyScore', data.score)
    : giveBackText('p', 'give-back-line', 'autonomyScoreNone'));
  box.appendChild(form);
  var result = el('p', 'give-back-line', saidKey ? tr(saidKey) : '');
  result.id = 'autonomy-result';
  result.setAttribute('role', 'status');
  box.appendChild(result);
  section.replaceChildren(box);
}
function loadAutonomyPanel(saidKey) {
  // Project pages carry no GIVE-BACK mount, and so no panel here either.
  if (!document.getElementById('give-back-panel')) return Promise.resolve();
  return fetch('/api/autonomy', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) { renderAutonomyPanel(data, saidKey); })
    .catch(function () {});
}
loadAutonomyPanel();
`.trim();
}
