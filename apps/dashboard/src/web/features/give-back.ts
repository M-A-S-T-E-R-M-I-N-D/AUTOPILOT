// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The GIVE-BACK panel client (epic 0007 slice 9), a disclosure under the fly
 * bar: when to contribute flights to AUTOPILOT, and the one issue on offer.
 * It reads `GET /api/give-back` once at load and again after every write,
 * with no poll timer, so a rebuild never throws away a half-made choice; the
 * server judges the offer again when it is pressed. Turning on the automatic
 * mode, or letting it spend more, needs the consent box, whose text says what
 * will happen in the operator's name. Same self-init, `tr()`-localized shape
 * as every other `web/features/` module.
 */

/** The give-back panel client — vanilla, external (keeps CSP script-src 'self'). */
export function giveBackJs(): string {
  return `
var GIVE_BACK_WHY = {
  'outdated': 'giveBackWhyOutdated',
  'version-unknown': 'giveBackWhyVersion',
  'no-checkout': 'giveBackWhyCheckout',
  'two-checkouts': 'giveBackWhyTwo',
  'no-identity': 'giveBackWhyIdentity',
  'nothing-open': 'giveBackWhyNothing',
  'awaiting-delivery': 'giveBackWhyDelivery',
  'offer-changed': 'giveBackWhyChanged',
  'turned-off': 'giveBackWhyTurnedOff',
  'flight-running': 'giveBackWhyFlying',
  'preflight': 'giveBackWhyPreflight',
  'claim-failed': 'giveBackWhyClaim',
  'not-queued': 'giveBackWhyNotQueued',
  'start-failed': 'giveBackWhyStart',
  'failed': 'giveBackWhyFailed'
};
var GIVE_BACK_MODES = [['off', 'giveBackOff'], ['suggest', 'giveBackSuggest'], ['auto', 'giveBackAuto']];
function giveBackWhy(reason) {
  var key = Object.prototype.hasOwnProperty.call(GIVE_BACK_WHY, reason) ? GIVE_BACK_WHY[reason] : 'poolRequestFailed';
  return tr(key);
}
/** An element whose words the locale sweep can refresh in place. */
function giveBackText(tag, cls, key) {
  var node = el(tag, cls, tr(key));
  node.setAttribute('data-i18n', key);
  return node;
}
function giveBackNumber(key, id, value, min, max, step) {
  var row = el('div', 'give-back-number');
  var label = giveBackText('label', '', key);
  label.setAttribute('for', id);
  var input = document.createElement('input');
  input.type = 'number';
  input.id = id;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  row.appendChild(label);
  row.appendChild(input);
  return row;
}
function giveBackModeChoices(current) {
  var group = el('fieldset', 'give-back-modes');
  group.appendChild(giveBackText('legend', '', 'giveBackWhen'));
  for (var i = 0; i < GIVE_BACK_MODES.length; i++) {
    var choice = el('label', 'give-back-choice');
    var radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'give-back-mode';
    radio.value = GIVE_BACK_MODES[i][0];
    radio.checked = radio.value === current;
    choice.appendChild(radio);
    choice.appendChild(giveBackText('span', '', GIVE_BACK_MODES[i][1]));
    group.appendChild(choice);
  }
  return group;
}
function giveBackForm(settings) {
  var form = el('form', 'give-back-form');
  form.id = 'give-back-form';
  form.noValidate = true; // a hidden field must not block Save; the range is said below
  form.appendChild(giveBackModeChoices(settings.mode));
  var cap = giveBackNumber('giveBackCap', 'give-back-cap', settings.capUsd, 2, 25, 0.5);
  var every = giveBackNumber('giveBackEvery', 'give-back-every', settings.every, 1, 100, 1);
  form.appendChild(every);
  form.appendChild(cap);
  var consent = el('label', 'give-back-consent');
  var agreed = document.createElement('input');
  agreed.type = 'checkbox';
  agreed.id = 'give-back-agree';
  consent.appendChild(agreed);
  consent.appendChild(giveBackText('span', '', 'giveBackConsent'));
  form.appendChild(consent);
  var save = giveBackText('button', 'give-back-save', 'giveBackSave');
  save.type = 'submit';
  form.appendChild(save);
  function read() {
    return {
      mode: form.querySelector('input[name="give-back-mode"]:checked').value,
      every: Number(every.querySelector('input').value),
      capUsd: Number(cap.querySelector('input').value),
      consent: agreed.checked
    };
  }
  // The box is asked for only when the choice needs it: the same rule the
  // server holds in parseGiveBackRequest.
  function sync() {
    var asked = read();
    var isAgreedAlready = settings.mode === 'auto' && asked.every >= settings.every && asked.capUsd <= settings.capUsd;
    var needsConsent = asked.mode === 'auto' && !isAgreedAlready;
    every.hidden = asked.mode !== 'auto';
    cap.hidden = asked.mode === 'off';
    consent.hidden = !needsConsent;
    save.disabled = needsConsent && !agreed.checked;
  }
  form.addEventListener('input', sync);
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var asked = read();
    if (!Number.isInteger(asked.every) || asked.every < 1 || asked.every > 100 || !(asked.capUsd >= 2 && asked.capUsd <= 25)) {
      giveBackSay(tr('giveBackRange'));
      return;
    }
    if (!asked.consent) delete asked.consent;
    save.disabled = true;
    giveBackPost('/api/give-back', asked)
      .then(function (data) {
        if (!data.ok) throw new Error('refused');
        return loadGiveBackPanel('giveBackSaved');
      })
      .catch(function () { save.disabled = false; giveBackSay(tr('poolRequestFailed')); });
  });
  sync();
  return form;
}
function giveBackPost(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  }).then(function (r) { return r.json(); });
}
function giveBackSay(text) {
  var line = document.getElementById('give-back-result');
  if (line) line.textContent = text;
}
function giveBackOffer(offer, settings) {
  var row = el('div', 'give-back-offer');
  row.appendChild(giveBackText('span', '', offer.isResume ? 'giveBackOfferResume' : 'giveBackOffer'));
  var link = el('a', '', '#' + offer.number + ' ' + offer.title);
  link.setAttribute('href', offer.url);
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
  link.setAttribute('dir', 'auto');
  row.appendChild(link);
  var fly = el('button', 'pool-client-fly give-back-fly', tr(offer.isResume ? 'giveBackResume' : 'giveBackFly'));
  fly.type = 'button';
  fly.prepend(iconEl('send'));
  var subs = { number: offer.number, cap: settings.capUsd };
  fly.setAttribute('data-tip', tr(offer.isResume ? 'giveBackResumeTip' : 'giveBackFlyConfirm', subs));
  fly.addEventListener('click', function () {
    if (!offer.isResume && !window.confirm(tr('giveBackFlyConfirm', subs))) return;
    fly.disabled = true;
    giveBackSay(tr('poolStarting'));
    giveBackPost('/api/give-back/fly', { number: offer.number })
      .then(function (data) {
        if (data.ok) { giveBackSay(tr('giveBackFlying', { number: offer.number })); return; }
        var why = giveBackWhy(data.reason);
        return loadGiveBackPanel().then(function () { giveBackSay(why); });
      })
      .catch(function () { fly.disabled = false; giveBackSay(tr('poolRequestFailed')); });
  });
  row.appendChild(fly);
  return row;
}
function giveBackStatusLines(data) {
  var settings = data.settings;
  var lines = [];
  if (data.refusal) lines.push(giveBackWhy(data.refusal.reason));
  if (settings.mode === 'auto') lines.push(tr('giveBackCount', { since: settings.flightsSince, every: settings.every }));
  if (settings.last && settings.mode !== 'off') {
    var date = new Date(settings.last.at).toLocaleString(document.documentElement.lang || 'en');
    lines.push(settings.last.ok
      ? tr('giveBackLastOk', { date: date })
      : tr('giveBackLastFailed', { date: date }) + ' ' + giveBackWhy(settings.last.reason));
  }
  return lines;
}
function renderGiveBackPanel(data, saidKey) {
  var section = document.getElementById('give-back-panel');
  if (!section || !data || !data.settings) return;
  var before = section.querySelector('details');
  var box = el('details', 'give-back');
  // Open when it has something to offer; else as the operator left it.
  box.open = before ? before.open : !!data.offer;
  var summary = el('summary', 'give-back-summary');
  summary.appendChild(iconEl('handshake'));
  summary.appendChild(giveBackText('span', '', 'giveBackTitle'));
  box.appendChild(summary);
  box.appendChild(giveBackText('p', 'panel-audience', 'giveBackIntro'));
  if (data.offer) box.appendChild(giveBackOffer(data.offer, data.settings));
  giveBackStatusLines(data).forEach(function (line) { box.appendChild(el('p', 'give-back-line', line)); });
  box.appendChild(giveBackForm(data.settings));
  var result = el('p', 'give-back-line', saidKey ? tr(saidKey) : '');
  result.id = 'give-back-result';
  result.setAttribute('role', 'status');
  result.setAttribute('aria-live', 'polite');
  box.appendChild(result);
  section.replaceChildren(box);
  section.hidden = false;
}
function loadGiveBackPanel(saidKey) {
  // Project pages carry no mount, and an unasked question costs a gh call.
  if (!document.getElementById('give-back-panel')) return Promise.resolve();
  return fetch('/api/give-back', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) { renderGiveBackPanel(data, saidKey); })
    .catch(function () {});
}
loadGiveBackPanel();
`.trim();
}
