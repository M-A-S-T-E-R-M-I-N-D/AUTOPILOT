// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * PREPARE, on a project page: what a pull request from a local branch to
 * somebody else's repository would make public, and what speaks against it
 * (`github/contribution-prepare.ts`). Nothing here sends anything, and the page
 * says so before the form and again in its best answer.
 *
 * An answer belongs to the text it was asked with: the first change in the form
 * takes it away. Everything shown is set as text, since commits, rules and
 * names come from outside.
 */
export function prepareJs(): string {
  return `
var PREPARE_FIELDS = ['remote', 'base', 'branch', 'title', 'body'];
var PREPARE_KINDS = {
  'secret': 'prepareKindSecret',
  'home-folder': 'prepareKindHome',
  'private-mail': 'prepareKindMail',
  'private-word': 'prepareKindWord',
  'session-link': 'prepareKindSession',
  'author': 'prepareKindPerson',
  'merge': 'prepareKindMerge',
  'binary': 'prepareKindBinary',
  'open-place': 'prepareKindOpen',
  'checklist': 'prepareKindBoxes',
  'section': 'prepareKindSection',
  'sign-off': 'prepareKindSignOff',
  'time-zone': 'prepareKindZone',
};
var PREPARE_TOPICS = {
  'before': 'prepareTopicBefore',
  'limit': 'prepareTopicLimit',
  'branch': 'prepareTopicBranch',
  'commits': 'prepareTopicCommits',
  'sign-off': 'prepareTopicSignOff',
  'ai': 'prepareTopicAi',
  'tests': 'prepareTopicTests',
  'licence': 'prepareTopicLicence',
};
var PREPARE_SIGNS = {
  'assigned': 'prepareSignAssigned',
  'request': 'prepareSignRequest',
  'mentioned': 'prepareSignMentioned',
  'claim': 'prepareSignClaim',
};
var prepareAsked = 0;
// Which repository the rules and the issues on the page belong to.
var prepareTargetAsked = 0;
var prepareTargets = [];
// The id with "title" is the heading of the section.
function prepareField(name) { return document.getElementById('prepare-' + (name === 'title' ? 'heading' : name)); }
function prepareOption(value, text) {
  var option = el('option', null, text);
  option.value = value;
  return option;
}
function prepareBase() {
  var chosen = prepareTargets.find(function (t) { return t.remote === prepareField('remote').value; });
  prepareField('base').value = (chosen && chosen.base) || '';
}
function prepareHost(id, nodes) {
  var host = document.getElementById(id);
  host.replaceChildren.apply(host, nodes);
}
// One read about the chosen repository. It gives the answer, or the words of what went wrong.
function prepareRead(what, more) {
  var query = new URLSearchParams(Object.assign({ project: document.body.dataset.project, remote: prepareField('remote').value }, more));
  return fetch('/api/contribution/' + what + '?' + query, { headers: { accept: 'application/json' } })
    .then(function (r) {
      return r.json().then(function (body) { return r.ok ? { body: body } : { why: body.error }; });
    })
    .catch(function () { return { why: tr('prepareNoAnswer') }; });
}
function prepareQuote(rule) {
  var item = el('li');
  var topicKey = PREPARE_TOPICS[rule.topic];
  item.appendChild(el('strong', null, tr(topicKey)));
  item.appendChild(prepareText('blockquote', null, rule.quote));
  var place = el('span', 'muted', rule.path + ':' + rule.line);
  place.dir = 'ltr';
  item.appendChild(place);
  return item;
}
function prepareRulesNodes(got) {
  var answer = got.body;
  if (!answer) return [prepareText('p', 'muted', tr('prepareRulesNotRead', { why: got.why }))];
  if (!answer.ok) return [prepareText('p', 'muted', tr('prepareRulesNotRead', { why: answer.details }))];
  var summary = answer.summary;
  var nodes = [el('h3', null, tr('prepareRulesTitle'))];
  if (!answer.paths.length) return nodes.concat([el('p', 'muted', tr('prepareNoRules'))]);
  var list = el('ul');
  list.replaceChildren.apply(list, summary.quotes.map(prepareQuote));
  nodes.push(list);
  if (summary.notFound.length) {
    var missing = summary.notFound.map(function (topic) {
      var topicKey = PREPARE_TOPICS[topic];
      return tr(topicKey);
    }).join(' · ');
    nodes.push(prepareText('p', 'muted', tr('prepareRulesMissing', { list: missing })));
  }
  if (summary.elsewhere.length) nodes.push(prepareFold(tr('prepareElsewhere'), summary.elsewhere.join('\\n')));
  return nodes;
}
function loadPrepareRules() {
  var mine = ++prepareTargetAsked;
  prepareHost('prepare-rules', []);
  prepareHost('prepare-issues', []);
  if (!prepareField('base').value.trim()) return;
  prepareRead('rules', { base: prepareField('base').value.trim() }).then(function (got) {
    if (mine === prepareTargetAsked) prepareHost('prepare-rules', prepareRulesNodes(got));
  });
}
function prepareSign(sign) {
  var signKey = PREPARE_SIGNS[sign.kind];
  return prepareText('span', null, tr(signKey, { who: sign.who }) + (sign.quote ? ' ' + sign.quote : ''));
}
function prepareIssue(repo, issue) {
  var item = el('li', issue.signs.length ? 'prepare-taken' : null);
  var link = prepareText('a', null, '#' + issue.number + ' ' + issue.title);
  link.href = 'https://github.com/' + repo + '/issues/' + issue.number;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  item.appendChild(link);
  if (issue.labels.length) item.appendChild(prepareText('span', 'muted', issue.labels.join(' · ')));
  issue.signs.forEach(function (sign) { item.appendChild(prepareSign(sign)); });
  if (!issue.signs.length) item.appendChild(el('span', 'muted', tr('prepareNoSign')));
  if (issue.comments) item.appendChild(prepareClaimsButton(item, issue));
  return item;
}
function prepareClaimsButton(item, issue) {
  var button = el('button', null, tr('prepareReadComments', { count: issue.comments }));
  button.type = 'button';
  button.addEventListener('click', function () {
    button.disabled = true;
    prepareRead('claims', { number: issue.number }).then(function (got) {
      if (!got.body) {
        button.disabled = false;
        button.textContent = tr('prepareIssuesNotRead', { why: got.why });
        return;
      }
      var said = got.body.signs.map(prepareSign);
      if (said.length) item.classList.add('prepare-taken');
      else said.push(el('span', 'muted', tr('prepareNoClaim')));
      if (!got.body.allRead) said.push(el('span', 'muted', tr('prepareClaimsPart')));
      button.replaceWith.apply(button, said);
    });
  });
  return button;
}
function prepareIssuesNodes(got) {
  var answer = got.body;
  if (!answer) return [prepareText('p', 'muted', tr('prepareIssuesNotRead', { why: got.why }))];
  // Those without a sign first; the order of GitHub stays inside each part.
  var free = answer.issues.filter(function (issue) { return !issue.signs.length; });
  var taken = answer.issues.filter(function (issue) { return issue.signs.length; });
  var list = el('ul', 'prepare-issue-list');
  list.tabIndex = 0;
  list.setAttribute('aria-label', tr('prepareIssuesAsk'));
  list.replaceChildren.apply(list, free.concat(taken).map(function (issue) { return prepareIssue(answer.repo, issue); }));
  var nodes = [
    el('h3', null, tr('prepareIssuesTitle', { shown: answer.issues.length, total: answer.total })),
    el('p', 'muted', tr('prepareIssuesFree', { count: free.length })),
  ];
  if (!answer.allRequestsRead) nodes.push(el('p', 'muted', tr('prepareIssuesPart')));
  return answer.issues.length ? nodes.concat([list]) : nodes.slice(0, 1);
}
function askPrepareIssues() {
  var mine = prepareTargetAsked;
  var button = document.getElementById('prepare-issues-ask');
  button.disabled = true;
  prepareHost('prepare-issues', [el('p', 'muted', tr('prepareIssuesReading'))]);
  prepareRead('issues').then(function (got) {
    button.disabled = false;
    if (mine === prepareTargetAsked) prepareHost('prepare-issues', prepareIssuesNodes(got));
  });
}
function loadPrepare() {
  var project = document.body.dataset.project;
  var panel = document.getElementById('prepare');
  if (!project || !panel) return;
  fetch('/api/contribution/choices?project=' + encodeURIComponent(project), { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (choices) {
      var branches = (choices && choices.branches) || [];
      prepareTargets = (choices && choices.targets) || [];
      if (!prepareTargets.length || !branches.length) return;
      prepareField('remote').replaceChildren.apply(prepareField('remote'), prepareTargets.map(function (t) {
        return prepareOption(t.remote, t.repo + ' (' + t.remote + ')');
      }));
      prepareField('branch').replaceChildren.apply(prepareField('branch'), branches.map(function (name) {
        return prepareOption(name, name);
      }));
      prepareBase();
      panel.hidden = false;
      loadPrepareRules();
    });
}
function prepareText(tag, cls, text) {
  var node = el(tag, cls, text);
  node.dir = 'auto';
  return node;
}
function prepareFold(title, text) {
  var fold = el('details', 'prepare-fold');
  // The page's own words: guessed from the first letter, "commits …" would turn a Hebrew line.
  fold.appendChild(el('summary', null, title));
  var lines = el('pre', 'prepare-lines', text);
  lines.dir = 'ltr';
  lines.tabIndex = 0;
  lines.setAttribute('role', 'region');
  lines.setAttribute('aria-label', title);
  fold.appendChild(lines);
  return fold;
}
function prepareFindings(findings, weight, key) {
  var chosen = findings.filter(function (f) { return f.weight === weight; });
  if (!chosen.length) return [];
  var list = el('ul', 'prepare-findings prepare-' + weight);
  chosen.forEach(function (f) {
    var item = el('li');
    var kindKey = PREPARE_KINDS[f.kind];
    item.appendChild(el('strong', null, tr(kindKey)));
    item.appendChild(prepareText('span', 'muted', f.where));
    item.appendChild(prepareText('span', null, f.found));
    list.appendChild(item);
  });
  return [el('h3', null, tr(key, { count: chosen.length })), list];
}
function preparePerson(name, email) { return name + ' <' + email + '>'; }
function prepareCommit(c) {
  var author = preparePerson(c.authorName, c.authorEmail);
  var committer = preparePerson(c.committerName, c.committerEmail);
  return c.sha + '\\n' + author + (committer === author ? '' : '\\n' + committer) + '\\n\\n' + c.message;
}
function prepareAnswer(answer) {
  var p = answer.prepared;
  if (!p.ok) return [prepareText('p', 'prepare-stop', tr('prepareNotRead', { why: p.details }))];
  var words = answer.privateWords == null ? tr('prepareNoWords') : tr('prepareWords', { count: answer.privateWords });
  return [el('p', p.canSend ? 'prepare-clear' : 'prepare-stop', tr(p.canSend ? 'prepareClear' : 'prepareStopped'))]
    .concat(prepareFindings(p.findings, 'blocks', 'prepareBlocks'))
    .concat(prepareFindings(p.findings, 'look', 'prepareLook'))
    .concat([
      el('p', 'muted', words),
      prepareText('p', null, tr('prepareTarget', { repo: p.repo, base: p.base, login: p.draft.login })),
      prepareFold(tr('prepareCommits', { count: p.draft.commits.length }), p.draft.commits.map(prepareCommit).join('\\n\\n')),
      prepareFold(tr('prepareDiff', { count: p.draft.files.length }), p.diff),
    ])
    .concat(p.rules.length
      ? p.rules.map(function (rule) { return prepareFold(tr('prepareRule', { path: rule.path }), rule.text); })
      : [el('p', 'muted', tr('prepareNoRules'))]);
}
function showPrepare(nodes) { prepareHost('prepare-answer', nodes); }
function askPrepare(event) {
  event.preventDefault();
  var ask = { project: document.body.dataset.project };
  PREPARE_FIELDS.forEach(function (name) { ask[name] = prepareField(name).value; });
  var mine = ++prepareAsked;
  showPrepare([el('p', 'muted', tr('prepareReading'))]);
  fetch('/api/contribution/prepare', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(ask),
  })
    .then(function (r) {
      if (r.status === 429) return { tooMany: true };
      return r.ok ? r.json() : null;
    })
    .catch(function () { return null; })
    .then(function (answer) {
      // Asked again, or changed, in the meantime: this one is about another text.
      if (mine !== prepareAsked) return;
      if (answer && !answer.tooMany) return showPrepare(prepareAnswer(answer));
      showPrepare([el('p', 'prepare-stop', tr(answer ? 'prepareTooMany' : 'prepareFailed'))]);
    });
}
(function () {
  var form = document.getElementById('prepare-form');
  if (!form) return;
  form.addEventListener('submit', askPrepare);
  form.addEventListener('input', function (event) {
    prepareAsked += 1;
    showPrepare([]);
    if (event.target === prepareField('remote')) prepareBase();
  });
  form.addEventListener('change', function (event) {
    if (event.target === prepareField('remote') || event.target === prepareField('base')) loadPrepareRules();
  });
  document.getElementById('prepare-issues-ask').addEventListener('click', askPrepareIssues);
  loadPrepare();
})();
`.trim();
}
