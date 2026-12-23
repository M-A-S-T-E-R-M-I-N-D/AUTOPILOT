// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE SHELF, client half (`flight/shelf.ts`): what workshops made, to hear or
 * to see, with the check's own note and two answers. Green means "made and in
 * order"; whether it is good is the person's to say, so both answers are plain
 * and neither is pre-chosen.
 *
 * It is read again when the number of firings changes, once more a little later
 * (the firing is counted before its files are copied), and never while
 * something plays: a repaint would stop the sound. Text is
 * set as text, since a title and a note come out of a folder an agent worked in.
 */
export function shelfJs(): string {
  return `
var SHELF_SHOWN = 6;
var SHELF_COPY_MS = 5000;
var shelfFirings = null;
var shelfAll = false;
function syncShelf(state) {
  if (!document.getElementById('shelf')) return;
  var pinned = document.body.dataset.project || '';
  var firings = 0;
  ((state && state.projects) || []).forEach(function (project) {
    if (!pinned || project.id === pinned) firings += Number(project.firings || 0);
  });
  if (firings === shelfFirings || shelfIsPlaying()) return;
  shelfFirings = firings;
  if (firings === 0) return;
  loadShelf();
  setTimeout(function () { if (!shelfIsPlaying()) loadShelf(); }, SHELF_COPY_MS);
}
function shelfIsPlaying() {
  return Array.prototype.some.call(document.querySelectorAll('#shelf audio'), function (player) {
    return !player.paused && !player.ended;
  });
}
function loadShelf() {
  var pinned = document.body.dataset.project || '';
  return fetch('/api/shelf' + (pinned ? '?project=' + encodeURIComponent(pinned) : ''), { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (res) { renderShelf((res && res.pieces) || []); })
    .catch(function () { shelfFirings = null; });
}
function renderShelf(pieces) {
  var panel = document.getElementById('shelf');
  var list = document.getElementById('shelf-list');
  var more = document.getElementById('shelf-more');
  if (!panel || !list || !more) return;
  panel.hidden = pieces.length === 0;
  list.textContent = '';
  (shelfAll ? pieces : pieces.slice(0, SHELF_SHOWN)).forEach(function (piece) {
    list.appendChild(shelfItem(piece));
  });
  more.hidden = shelfAll || pieces.length <= SHELF_SHOWN;
  more.onclick = function () { shelfAll = true; renderShelf(pieces); };
}
function shelfItem(piece) {
  var li = el('li', 'shelf-item');
  var title = el('h3', 'shelf-title', piece.title);
  title.dir = 'auto';
  li.appendChild(title);
  piece.files.forEach(function (file) { li.appendChild(shelfMedia(piece, file)); });
  var facts = [tr('shelfMadeWith', { tool: piece.tool })];
  if (piece.costUsd != null) facts.push('$' + Number(piece.costUsd).toFixed(2));
  li.appendChild(el('p', 'shelf-facts muted', facts.join(' · ')));
  li.appendChild(shelfAnswers(piece));
  return li;
}
function shelfMedia(piece, file) {
  var figure = el('figure', 'shelf-media');
  var isSound = /\\.(wav|mp3|ogg|flac)$/i.test(file.name);
  var media = document.createElement(isSound ? 'audio' : 'img');
  var address = '/api/shelf/file?project=' + encodeURIComponent(piece.projectId) +
    '&piece=' + encodeURIComponent(piece.id) + '&name=' + encodeURIComponent(file.name);
  if (isSound) {
    media.controls = true;
    media.preload = 'none';
    media.setAttribute('aria-label', piece.title + ', ' + file.name);
  } else {
    media.loading = 'lazy';
    media.alt = piece.title;
  }
  media.src = address;
  figure.appendChild(media);
  if (file.note) {
    var note = el('figcaption', 'shelf-note', file.note);
    note.dir = 'auto';
    figure.appendChild(note);
  }
  return figure;
}
function shelfAnswers(piece) {
  var row = el('div', 'shelf-answers');
  [['kept', 'shelfKeep'], ['again', 'shelfAgain']].forEach(function (answer) {
    var button = el('button', 'shelf-answer', tr(answer[1]));
    button.type = 'button';
    button.setAttribute('aria-pressed', String(piece.verdict === answer[0]));
    button.setAttribute('aria-label', tr(answer[1]) + ': ' + piece.title);
    button.addEventListener('click', function () { shelfAnswer(piece, answer[0], row); });
    row.appendChild(button);
  });
  return row;
}
// Only the two buttons are painted again, so a playing sound goes on.
function shelfAnswer(piece, verdict, row) {
  row.querySelectorAll('button').forEach(function (button) { button.disabled = true; });
  function paint(next) {
    var fresh = shelfAnswers(next);
    row.replaceWith(fresh);
    var pressed = fresh.children[verdict === 'kept' ? 0 : 1];
    if (pressed) pressed.focus();
  }
  fetch('/api/shelf/verdict', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ projectId: piece.projectId, id: piece.id, verdict: verdict }),
  })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (res) {
      if (!res || !res.piece) throw new Error('not saved');
      paint(res.piece);
      snack(tr(verdict === 'kept' ? 'shelfKept' : 'shelfAsked'), 'ok');
    })
    .catch(function () { paint(piece); snack(tr('shelfNotSaved'), 'err'); });
}
`.trim();
}
