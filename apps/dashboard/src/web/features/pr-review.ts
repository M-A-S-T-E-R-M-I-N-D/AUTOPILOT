// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The KEEPER PR review panel cluster — the preview/apply renderer
 * (`renderPrReviewPanel`/`loadPrReviewPanel`) and the panel's own
 * confirm-guarded `data-pr-review-execute` click handler, a whole
 * bundle-composing assembler function extracted out of `shell.ts`'s
 * `fleetJs()` into its own file under `web/features/` (epic 0002 "shell
 * decomposition", SHELL HUB RELIEF — see
 * docs/epics/0002-shell-decomposition.md, and `web/features/release.ts` for
 * the prior cluster extraction of this shape).
 * `web/shell.ts`'s `clientJs()` calls this module indirectly through
 * `featureModulesJs()`, so the return value — not this file's compiled
 * source — is what lands in the served `/app.js` text; moving the functions
 * (not splicing them) is therefore zero behavior change. Unlike every panel
 * moved so far, this one is independent of any flown project — the KEEPER
 * rituals act on the one canonical repo the dashboard process itself runs in
 * — so it initializes itself on its own 30s poll timer at the bottom of this
 * module (`loadPrReviewPanel()`/`setInterval(...)`) the same way
 * `web/features/notifications.ts`'s own `notifyInit()` self-initializes,
 * rather than being called from `renderProjectPage()` like every per-project
 * panel. That self-init now runs after `fleetJs()`'s own `startFleetStream()`
 * call instead of before it (the two are independent fetches to different
 * endpoints), the same ordering `notifications.ts`'s `notifyInit()` already
 * established for a fleet-wide panel's init relative to `fleetJs()`'s tail.
 * `discoverFeatureModules('web/features')` finds this file's `prReviewJs`
 * export the same way it already finds `release.ts`'s. This file carries
 * real relative-import splices of its own —
 * `prReviewDecisionLabel`/`prReviewDecisionIcon`/`prReviewConfirmMessage`/
 * `prReviewExecuteResult`/`prReviewExecuteTip` (from `web/pr-review-panel.ts`) and
 * `decisionItemHeadMeta` (from `web/decision-item.ts`) — now resolved
 * relative to this file instead of `shell.ts`; a function's `.toString()`
 * output is unaffected by which local name imports it under, so this remains
 * byte-for-byte the same generated text. `decisionItemHeadMeta` is ALSO
 * relied on by `web/features/issue-triage.ts`'s `issueTriageSection`, which
 * calls it as a bare hoisted identifier rather than importing/re-splicing it
 * there — moving its splice site out of `fleetJs()` and into this module
 * changes nothing for that caller, since function declarations hoist across
 * the whole concatenated bundle regardless of which feature module's text
 * happens to define them or in what order. This cluster keeps its own
 * module-level state (`PR_REVIEW_POLL_MS`/`prReviewPlansByNumber`, read and
 * written only by the functions below) and its click handler reads no
 * fleet-wide mutable state at all — no other module reads or writes either.
 * `el`/`tipChip` stay inline in `fleetJs()` — broadly shared across many
 * panels beyond this cluster, already relied on the same way by
 * `web/features/release.ts`/`web/features/landing.ts`. `translateDom`/`tr`
 * stay inline in `web/features/locale.ts` — called here as bare hoisted
 * identifiers, the same cross-module hoisting shape this cluster already
 * relied on for `translateDom` before the move.
 *
 * i18n (board web-msnsndki-dz3vn1): the spliced `prReviewDecisionLabel`/
 * `prReviewConfirmMessage`/`prReviewExecuteResult`/`prReviewExecuteTip`
 * helpers now take the bundle's `tr()` as their last parameter (own tests in
 * `web/pr-review-panel.ts`'s test file), and the two lines this module
 * writes at click/error time — the "Applying…" label and the generic
 * request-failed fallback (reusing `report-menu.ts`'s `reportRequestFailed`
 * key, byte-identical English) — read from STRINGS too, since neither is
 * swept by `translateDom()`'s markup sweep.
 */
import {
  prReviewDecisionLabel,
  prReviewDecisionIcon,
  prReviewConfirmMessage,
  prReviewExecuteResult,
  prReviewExecuteTip,
  prReviewGuestNote,
  prCheckStateIcon,
  formatCheckDuration,
  prCheckRunTip,
  prCheckSummary,
  prDiffStat,
  prUnlistedFilesNote,
  awaitingApprovalChecksUrl,
  humanMergeReadiness,
  humanMergeConfirmMessage,
  humanMergeResult,
  updateBranchConfirmMessage,
  updateBranchResult,
  rerunChecksConfirmMessage,
  rerunChecksResult,
  checkDiagnosisResult,
  fixProposalDiffLines,
  fixProposalApproveDisabledReason,
  fixProposalDiscardTip,
} from '../pr-review-panel.js';
import { decisionItemHeadMeta } from '../decision-item.js';

/** The KEEPER PR review panel cluster client — vanilla, external (keeps CSP script-src 'self'). */
export function prReviewJs(): string {
  return `
// KEEPER PR review (BOARD web-mss50ia0-s6vtbd, "PLATFORM 4/7"): GET
// /api/pr-review previews every open PR's planned decision — merge,
// request-changes, or queue-for-human — and POST /api/pr-review/execute
// (confirm-guarded below) applies one. This is the operator-facing surface
// flight/pr-review.ts's header comment flagged as a deferred follow-up
// slice. Independent of any flown project — the KEEPER rituals act on the
// one canonical repo the dashboard process itself runs in — so it polls on
// its own timer rather than riding the per-project SSE state, and the
// section stays hidden entirely when there is nothing open to review.
// prReviewDecisionLabel/prReviewConfirmMessage/prReviewExecuteResult/
// prReviewExecuteTip are generated FROM web/pr-review-panel.ts below — their
// real compiled source via .toString(), not a hand-retyped copy. They can no
// longer drift apart.
${prReviewDecisionLabel.toString()}
${prReviewDecisionIcon.toString()}
${prReviewConfirmMessage.toString()}
${prReviewExecuteResult.toString()}
${prReviewExecuteTip.toString()}
// prReviewGuestNote is generated FROM web/pr-review-panel.ts below (epic
// 0019 law 1 extended to the UI, board web-mtt3f7j6-3bj899) — its real
// compiled source via .toString(), not a hand-retyped copy. It can no
// longer drift apart.
${prReviewGuestNote.toString()}
// The pipeline strip's four helpers, same .toString() splice — the per-check
// rows GET /api/pr-review now carries (operator's "give the tests/stages
// real expression" catch, 2026-09-09).
${prCheckStateIcon.toString()}
${formatCheckDuration.toString()}
${prCheckRunTip.toString()}
${prCheckSummary.toString()}
// What the PR touches (board ap-mujmnnqt-1), same .toString() splice.
${prDiffStat.toString()}
${prUnlistedFilesNote.toString()}
// GitHub's own Checks-tab URL for a PR stuck in action_required, same
// .toString() splice (board web-mto1tya3-57v8ig) — turns the badge's
// tooltip-only command into a real link to GitHub's own approve control.
${awaitingApprovalChecksUrl.toString()}
// The human merge button (operator, 2026-09-09) — the maintainer's own act
// on a PR the ritual queued for a human and refuses to merge itself.
${humanMergeReadiness.toString()}
${humanMergeConfirmMessage.toString()}
${humanMergeResult.toString()}
${updateBranchConfirmMessage.toString()}
${updateBranchResult.toString()}
${rerunChecksConfirmMessage.toString()}
${rerunChecksResult.toString()}
// The 🔧 Diagnose button (epic 0020 slice 8, board web-mtvpuoj4-tv1z09) — the
// fourth maintainer verb: reads the failing check's own log and classifies
// it flake/defect/unknown instead of leaving re-run as the only answer to a
// real defect.
${checkDiagnosisResult.toString()}
// The diff-approval UI shell (VERDICT ap-mtydvfm1-0 slice (a)) — renders a
// defect verdict's proposed fix commit for operator review. diagnoseFailedCheck
// never populates fixProposal yet (slice (b), fix-commit generation, is a
// separate follow-up), so this renders only once that lands; shipping the
// shell now mirrors how the classifier itself shipped headless before its
// own button did.
${fixProposalDiffLines.toString()}
${fixProposalApproveDisabledReason.toString()}
${fixProposalDiscardTip.toString()}
// decisionItemHeadMeta is generated FROM web/decision-item.ts below (epic
// 0002 "shell decomposition", slice 2, eighty-fourth cut) — its real
// compiled source via .toString(), not a hand-retyped copy. Shared with the
// KEEPER issue-triage panel (web/features/issue-triage.ts, SHELL HUB
// RELIEF), which calls it as a bare hoisted identifier rather than
// re-splicing it there — the same cross-module hoisting every whole-region
// feature-module move already relies on. It can no longer drift apart
// between the two.
${decisionItemHeadMeta.toString()}
var PR_REVIEW_POLL_MS = 30000;
var prReviewPlansByNumber = {};
var prReviewSig = '';
// Every button on a card is built the same way: class, label, the data-
// attribute its delegated handler listens for, a tip that doubles as the
// aria-label, and disabled-with-reason. Four call sites shared this shape
// verbatim, which is bundle bytes on a budgeted chunk for no behavior.
// iconName (optional, epic 0025): a leading stroke icon instead of an emoji
// glyph baked into the label — the label stays the button's own textContent.
function prPanelButton(cls, label, attr, number, tip, disabled, iconName) {
  var b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  if (iconName) {
    b.appendChild(iconEl(iconName));
    b.appendChild(document.createTextNode(label));
  } else {
    b.textContent = label;
  }
  b.setAttribute(attr, String(number));
  b.setAttribute('data-tip', tip);
  b.setAttribute('aria-label', tip);
  if (disabled) {
    b.disabled = true;
    b.setAttribute('aria-disabled', 'true');
  }
  return b;
}
// The diff-approval shell for a 'defect' verdict's proposed fix commit
// (VERDICT ap-mtydvfm1-0 slice (a)) — one per card, rebuilt on every Diagnose
// response. Always clears the previous box first so re-diagnosing (a 'flake'
// or 'unknown' verdict after a 'defect' one) does not leave a stale proposal
// on screen. Approve stays permanently disabled-with-reason
// (fixProposalApproveDisabledReason) until slice (c), the apply-approved-fix
// execute path, exists; Discard only removes this box — nothing on GitHub
// changes, so it needs no confirm dialog and no server round-trip.
function renderFixProposal(item, proposal, number) {
  var existing = item.querySelector('.pr-fix-proposal');
  if (existing) existing.remove();
  if (!proposal) return;
  var box = el('div', 'pr-fix-proposal');
  box.appendChild(el('p', 'pr-fix-proposal-title', proposal.title));
  box.appendChild(el('p', 'muted pr-fix-proposal-summary', proposal.summary));
  var pre = el('pre', 'pr-fix-diff');
  var lines = fixProposalDiffLines(proposal);
  for (var i = 0; i < lines.length; i++) {
    pre.appendChild(el('div', lines[i].className, lines[i].text));
  }
  box.appendChild(pre);
  var actions = el('div', 'pr-fix-proposal-actions');
  // Epic 0025 slice 2: the decision over a proposed commit takes the SOUL
  // card's ratify/dismiss pair, check and x.
  var approveReason = fixProposalApproveDisabledReason();
  var approveBtn = prPanelButton('pr-fix-approve', 'Approve', 'data-pr-fix-approve',
    number, approveReason, true, 'check');
  actions.appendChild(approveBtn);
  var discardTip = fixProposalDiscardTip(proposal);
  var discardBtn = prPanelButton('pr-fix-discard', 'Discard', 'data-pr-fix-discard',
    number, discardTip, false, 'x');
  actions.appendChild(discardBtn);
  box.appendChild(actions);
  var resultEl = item.querySelector('.pr-review-result');
  item.insertBefore(box, resultEl);
}
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-pr-fix-discard]');
  if (!b) return;
  var box = b.closest('.pr-fix-proposal');
  if (box) box.remove();
});
function renderPrReviewPanel(plans, fetchFailed, identity) {
  // The panel self-initializes and then polls forever on its own timer, so
  // its callbacks can land after the page (or, under vitest, the whole jsdom
  // environment) is gone — an unhandled "document is not defined" rejection
  // that fails a run in which every test passed. The sibling issue-triage
  // panel already guards with isConnected; this is the same guard one level
  // up, covering both the fetch .then and the interval.
  if (typeof document === 'undefined') return;
  var section = document.getElementById('pr-review-panel');
  if (!section) return;
  plans = plans || [];
  // A poll that brings nothing new must not take the reader's place: rebuild
  // only when the data or the language (the buttons are built with tr())
  // changed. A finished action clears the signature to force a rebuild.
  var sig = JSON.stringify([plans, fetchFailed, identity, document.documentElement.lang]);
  if (sig === prReviewSig) return;
  prReviewSig = sig;
  prReviewPlansByNumber = {};
  section.replaceChildren();
  // Guarded write: assigning the same boolean still queues a MutationObserver
  // record (attribute set, value-equal or not), and this runs every poll tick
  // — an idempotent tick must mutate nothing (cockpit epic 0015, D2 dedup).
  // A failed gh read keeps the section VISIBLE with an honest outage notice —
  // hiding it rendered an outage identically to a confirmed-empty queue.
  var prPanelHidden = plans.length === 0 && !fetchFailed;
  if (section.hidden !== prPanelHidden) section.hidden = prPanelHidden;
  if (prPanelHidden) return;
  var title = panelHeading('h3', 'pr-review-title', 'prReviewTitle', 'key-round');
  section.appendChild(title);
  if (fetchFailed) {
    // Epic 0025 icon system: a leading triangle-alert stroke icon instead of
    // a baked-in ⚠ glyph — setSweptText() (features/locale.ts) keeps the
    // icon in place across a locale switch since data-i18n stays on this
    // same element.
    var notice = el('p', 'pr-review-fetch-failed');
    notice.appendChild(iconEl('triangle-alert'));
    notice.appendChild(document.createTextNode('The open-PR list could not be read from gh — an outage, not a confirmed-empty queue; the next poll retries.'));
    notice.setAttribute('data-i18n', 'prReviewFetchFailed');
    section.appendChild(notice);
  }
  for (var i = 0; i < plans.length; i++) {
    var plan = plans[i];
    prReviewPlansByNumber[plan.pr.number] = plan;
    var item = el('div', 'pr-review-item');
    var head = el('div', 'pr-review-head');
    // The number is a real link when gh reported the PR's own url (operator,
    // 2026-09-09: "we pull the data from GitHub — why can't we link straight
    // to it?"). An <a> only when there IS a url: a link element that goes
    // nowhere is worse than plain text. rel=noreferrer on a _blank target is
    // the standard reverse-tabnabbing guard.
    var prNumberEl = plan.pr.url
      ? el('a', 'pr-review-number pr-review-number-link', '#' + plan.pr.number)
      : el('span', 'pr-review-number', '#' + plan.pr.number);
    if (plan.pr.url) {
      prNumberEl.setAttribute('href', plan.pr.url);
      prNumberEl.setAttribute('target', '_blank');
      prNumberEl.setAttribute('rel', 'noopener noreferrer');
    }
    // D1 TAB-STOP ROVING (epic 0015): one Tab stop for the whole panel — a
    // busy review round would otherwise cost one Tab press per open PR.
    // wireRoving() below moves it.
    prNumberEl.setAttribute('tabindex', i === 0 ? '0' : '-1');
    var awaitingApproval = !!(plan.pr.awaitingApprovalRunIds && plan.pr.awaitingApprovalRunIds.length > 0);
    var label = prReviewDecisionLabel(plan.decision.decision, tr, awaitingApproval);
    var badgeIcon = prReviewDecisionIcon(plan.decision.decision, awaitingApproval);
    var headMeta = decisionItemHeadMeta(
      'GitHub PR',
      'pull request',
      'pr-review',
      plan.pr,
      plan.decision.decision,
      label,
      plan.decision.reasoning
    );
    prNumberEl.setAttribute('data-tip', headMeta.numberTip);
    prNumberEl.setAttribute('aria-label', headMeta.numberAriaLabel);
    head.appendChild(prNumberEl);
    head.appendChild(tipChip(headMeta.badgeText, headMeta.badgeTip, headMeta.badgeAriaLabel, headMeta.badgeClass, badgeIcon));
    item.appendChild(head);
    item.appendChild(el('p', 'pr-review-pr-title', plan.pr.title));
    // WHAT THE PR TOUCHES (board ap-mujmnnqt-1): its labels, GitHub's own
    // "+N −M · N files", and every path behind a native <details> — keyboard-
    // operable with no script of its own. gh already sent all of it; the card
    // dropped it here. textContent only: a path or label is PR-author text.
    // Classless <li>/<ul>/<p> children, styled by descendant selector: every
    // class string is bytes on the budgeted panels chunk.
    var prLabels = plan.pr.labels || [];
    if (prLabels.length) {
      var labelList = el('ul', 'pr-review-labels');
      labelList.setAttribute('aria-label', 'Labels');
      prLabels.forEach(function (name) { labelList.appendChild(el('li', '', name)); });
      item.appendChild(labelList);
    }
    var diffStat = prDiffStat(plan.pr);
    var paths = plan.pr.touchedPaths || [];
    if (paths.length) {
      var files = el('details', 'pr-review-files');
      files.appendChild(el('summary', 'pr-review-diffstat', diffStat || 'Files'));
      var fileList = el('ul');
      paths.forEach(function (path) { fileList.appendChild(el('li', '', path)); });
      files.appendChild(fileList);
      var unlisted = prUnlistedFilesNote(plan.pr);
      if (unlisted) files.appendChild(el('p', 'muted', unlisted));
      item.appendChild(files);
    } else if (diffStat) {
      item.appendChild(el('p', 'pr-review-diffstat', diffStat));
    }
    // THE PIPELINE STRIP: the stages behind the one-word gate verdict, each
    // its own deep link, each carrying its own elapsed time, running ones
    // animated. The rollup was always fetched and always discarded at this
    // boundary — showing it is what turns "pending" into "e2e is 4m in,
    // windows still queued".
    var checks = plan.pr.checkRuns || [];
    if (checks.length) {
      var checksWrap = el('div', 'pr-review-checks');
      var summary = el('p', 'pr-review-checks-summary', prCheckSummary(checks));
      checksWrap.appendChild(summary);
      var strip = el('div', 'pr-review-check-strip');
      for (var c = 0; c < checks.length; c++) {
        var check = checks[c];
        var chipClass =
          'pr-review-check pr-review-check-' + check.state + (check.optional ? ' pr-review-check-optional' : '');
        var chip = check.url ? el('a', chipClass) : el('span', chipClass);
        // Decorative: the state is already in the tip and the chip text, so
        // iconEl's own aria-hidden keeps a screen reader from hearing it twice.
        chip.appendChild(iconEl(prCheckStateIcon(check.state)));
        chip.appendChild(el('span', 'pr-review-check-name', check.name));
        if (check.elapsedMs !== undefined) {
          chip.appendChild(el('span', 'pr-review-check-time', formatCheckDuration(check.elapsedMs)));
        }
        var checkTip = prCheckRunTip(check);
        chip.setAttribute('data-tip', checkTip);
        chip.setAttribute('aria-label', checkTip);
        if (check.url) {
          chip.setAttribute('href', check.url);
          chip.setAttribute('target', '_blank');
          chip.setAttribute('rel', 'noopener noreferrer');
        }
        strip.appendChild(chip);
      }
      checksWrap.appendChild(strip);
      item.appendChild(checksWrap);
    }
    var actions = el('div', 'pr-review-actions');
    // Read-only, so it never joins the actions div below — the guest role
    // gate only ever hides WRITE buttons (see the gate's own comment), and
    // gating a button that mutates nothing would contradict its own
    // "Classifies... read-only" tooltip. Set inside the queue-for-human
    // branch below, appended to item directly after the gate regardless of
    // which side of it renders.
    var diagnoseBtn = null;
    // Epic 0025 slice 2: Apply leads with the KEEPER key the issue triage
    // run draws; prPanelRestore() brings it back after a failed apply.
    var applyBtn = prPanelButton('pr-review-execute', 'Apply', 'data-pr-review-execute',
      plan.pr.number, prReviewExecuteTip(plan.pr, plan.decision, tr), false, 'key-round');
    applyBtn.setAttribute('data-i18n', 'prReviewApply');
    actions.appendChild(applyBtn);
    // THE MAINTAINER VERBS — only on the cards the ritual deliberately
    // refuses to act on itself. The maintainer's answer had no home in the
    // app before this (operator: "איך אני עושה את זה דרך הדשבורד עצמו?");
    // the panel queued the PR and then sent you to a browser. Each renders
    // disabled-with-reason, and every refusal that names an action gets
    // that action as a button beside it — a red check offers the re-run, a
    // stale branch offers the update.
    if (plan.decision.decision === 'queue-for-human') {
      // Awaiting-approval cards get a real link to GitHub's own "Approve and
      // run" control, ahead of the merge button — nothing can merge before
      // the blocked run is approved, so this is the one actionable next
      // step here (board web-mto1tya3-57v8ig).
      var approveChecksUrl = awaitingApprovalChecksUrl(plan.pr.url);
      if (awaitingApproval && approveChecksUrl) {
        // Epic 0025 icon system: lock-open icon instead of a baked-in glyph.
        var approveLink = el('a', 'pr-review-approve-link');
        approveLink.appendChild(iconEl('lock-open'));
        approveLink.appendChild(document.createTextNode('Review & approve on GitHub'));
        approveLink.setAttribute('href', approveChecksUrl);
        approveLink.setAttribute('target', '_blank');
        approveLink.setAttribute('rel', 'noopener noreferrer');
        var approveLinkTip =
          'Opens the Checks tab for this PR on GitHub, where "Approve and run" starts the blocked workflow run(s).';
        approveLink.setAttribute('data-tip', approveLinkTip);
        approveLink.setAttribute('aria-label', approveLinkTip);
        actions.appendChild(approveLink);
      }
      var readiness = humanMergeReadiness(plan.pr);
      actions.appendChild(prPanelButton('pr-review-human-merge', 'Merge as maintainer',
        'data-pr-human-merge', plan.pr.number, readiness.reason, !readiness.ready, 'handshake'));
      if (readiness.hasFailedChecks) {
        // Epic 0025 icon system: refresh-cw and (below) git-merge replace the
        // ↻/⟳ glyphs these two labels used to bake in.
        actions.appendChild(prPanelButton('pr-review-update-branch', 'Re-run failed',
          'data-pr-rerun-checks', plan.pr.number,
          'Restart only the jobs that failed, not the whole matrix. For a flake — a real failure fails again.',
          false, 'refresh-cw'));
        // The Diagnose button (epic 0020 slice 8) — re-run is the right
        // answer to a flake and useless against a real defect. Read-only: it
        // never mutates anything, so it renders enabled beside a failed
        // check with no readiness gate of its own, and stays outside the
        // actions div so the guest role gate below never hides it either.
        // The wrench stroke icon replaces the 🔧 glyph the label used to bake
        // in (epic 0025 icon system).
        diagnoseBtn = prPanelButton('pr-review-update-branch', 'Diagnose',
          'data-pr-diagnose', plan.pr.number,
          'Classifies the check as flake or defect — read-only.',
          false, 'wrench');
      }
      if (readiness.behindBase) {
        actions.appendChild(prPanelButton('pr-review-update-branch', 'Update branch',
          'data-pr-update-branch', plan.pr.number,
          'Merge the current base into this branch so protection lets it merge. Restarts every check on the new head.',
          false, 'git-merge'));
      }
    }
    // Role gate (epic 0019 law 1 extended to the UI, board web-mtt3f7j6-3bj899):
    // a confirmed non-owner of this repo is a guest — it sees the preview
    // above but never the write buttons (Apply / merge / re-run / update
    // branch). An unresolved identity (no gh, no GitHub remote at all — the
    // common fully-local project) is NOT a known guest, so it falls through
    // and the buttons render exactly as before.
    if (identity && identity.role === 'user') {
      var guestNote = el('p', 'muted pr-review-guest-note', prReviewGuestNote(identity));
      // i18n (epic 0019 law 1's role gate, board web-mtt3f7j6-3bj899): the
      // English literal above stays as the byte-identical default; this
      // two-slot template + args map let the translateDom() sweep below
      // repaint it in the active locale.
      guestNote.setAttribute('data-i18n-template', 'prReviewGuestNote');
      guestNote.setAttribute(
        'data-i18n-args',
        JSON.stringify({ owner: identity.nameWithOwner.split('/')[0], login: identity.login }),
      );
      item.appendChild(guestNote);
    } else {
      item.appendChild(actions);
    }
    // Diagnose rides outside the gate above (read-only — see where it's
    // built) so a guest keeps it exactly like the preview: visible either
    // side of the write-button cutoff.
    if (diagnoseBtn) {
      item.appendChild(diagnoseBtn);
    }
    // The execute outcome lands here AFTER the confirm dialog, once focus has
    // long moved on — a polite live region is what lets a screen reader hear
    // that a real gh merge/review landed or failed, the same role=status shape
    // landing-result / gh-issue-result / report-menu's result already carry.
    var resultEl = el('div', 'pr-review-result');
    resultEl.setAttribute('role', 'status');
    resultEl.setAttribute('aria-live', 'polite');
    item.appendChild(resultEl);
    section.appendChild(item);
  }
  // This panel rebuilds on its own 30s poll (PR_REVIEW_POLL_MS below), not
  // the fleet stream's tick, so it needs the same fix renderFleet() applies
  // to fleet cards: a data-i18n element built after the page's one-time
  // applyLocale() call would otherwise render in English regardless of the
  // active locale (board web-msnsndki-dz3vn1).
  translateDom(document.documentElement.lang || 'en');
}
function loadPrReviewPanel() {
  // Role gate (epic 0019 law 1 extended to the UI, board web-mtt3f7j6-3bj899):
  // fetched alongside the PR review preview on every poll tick, never
  // blocking it — a failed identity read (own .catch()) still lets the
  // panel render, since an unresolved identity means "not a known guest",
  // not "unavailable".
  // socialIdentity() is a hoisted core helper — one read per page load,
  // shared with every other role-gated panel.
  var identityFetch = socialIdentity();
  var plansFetch = fetch('/api/pr-review', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : { plans: [] }; });
  Promise.all([plansFetch, identityFetch])
    .then(function (results) {
      var data = results[0];
      var identityData = results[1];
      renderPrReviewPanel(data && data.plans, !!(data && data.fetchFailed), identityData && identityData.identity);
    })
    .catch(function () {});
}
// Shared by every maintainer-verb click handler below (execute, merge,
// re-run, update-branch, diagnose): re-enable the button with its original
// contents, and — when there is a result line to write — set its class/text.
// Folding this out saved real bundle bytes; it was duplicated at every call
// site before. Restores actual child NODES, not textContent: the Diagnose
// button's leading icon (epic 0025) is a real SVG child, and textContent
// would silently drop it on the first busy/restore round-trip.
function prPanelRestore(b, originalNodes, resultEl, result) {
  b.disabled = false;
  b.replaceChildren.apply(b, originalNodes);
  if (resultEl && result) {
    resultEl.className = result.className;
    resultEl.textContent = result.text;
  }
}
function prPanelReportFailure(b, originalNodes, resultEl) {
  prPanelRestore(b, originalNodes, resultEl, {
    className: 'pr-review-result pr-review-result-fail',
    text: tr('reportRequestFailed'),
  });
}
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-pr-review-execute]');
  if (!b) return;
  var number = parseInt(b.getAttribute('data-pr-review-execute'), 10);
  var plan = prReviewPlansByNumber[number];
  if (!plan) return;
  if (!window.confirm(prReviewConfirmMessage(plan.pr, plan.decision, tr))) return;
  var item = b.closest('.pr-review-item');
  var resultEl = item && item.querySelector('.pr-review-result');
  b.disabled = true;
  var originalNodes = Array.prototype.slice.call(b.childNodes);
  b.textContent = tr('prReviewApplying');
  // expectedDecision pins the execute to the decision KIND the confirm
  // dialog above actually showed — the server re-derives fresh and REFUSES
  // to run anything if the PR changed to a different verdict in the
  // meantime (staleDecision: true), instead of e.g. merging on a confirm
  // that promised only a comment. expectedHeadRefOid pins it to the
  // previewed PR's head SHA too — the re-triage-before-Apply guard: a moved
  // head is caught even when the fresh kind coincidentally matches the stale
  // one. See flight/pr-review-execute.ts.
  ritualFetch('pr-review', '/api/pr-review/execute', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      number: number,
      expectedDecision: plan.decision.decision,
      expectedHeadRefOid: plan.pr.headRefOid,
    }),
  }, { subject: '#' + number })
    .then(function (res) { return res.json().then(function (data) { return { status: res.status, data: data }; }); })
    .then(function (r) {
      var result = prReviewExecuteResult(r.data, tr);
      if (result.className.indexOf('pr-review-result-fail') !== -1) {
        prPanelRestore(b, originalNodes, resultEl, result);
        return;
      }
      // A clean apply changed the PR's state (comment posted, or merged) —
      // reload the panel so it reflects reality instead of the stale plan,
      // same "success re-fetches" convention release/landing execute use.
      prReviewSig = '';
      loadPrReviewPanel();
    })
    .catch(function () {
      prPanelReportFailure(b, originalNodes, resultEl);
    });
});
// The two maintainer verbs — merge and update-branch — are the same
// interaction: confirm, disable with a working label, POST, write the
// outcome into the card's live region, re-poll. One wiring, two configs;
// duplicating it cost real bundle bytes for zero behavior.
function wirePrMaintainerAction(attr, busyKey, url, confirmFor, bodyFor, formatFor, afterFor) {
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[' + attr + ']');
    if (!b || b.disabled) return;
    var number = parseInt(b.getAttribute(attr), 10);
    var plan = prReviewPlansByNumber[number];
    // A GET action (no bodyFor — the 🔧 Diagnose button) carries no confirmFor
    // either: read-only, so nothing to confirm and no plan lookup required.
    if (confirmFor && (!plan || !window.confirm(confirmFor(plan.pr)))) return;
    var item = b.closest('.pr-review-item');
    var resultEl = item && item.querySelector('.pr-review-result');
    var originalNodes = Array.prototype.slice.call(b.childNodes);
    b.disabled = true;
    b.textContent = tr(busyKey);
    var req = bodyFor
      ? fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(bodyFor(number, plan)),
        })
      : fetch(url + number, { headers: { accept: 'application/json' } });
    req
      .then(function (res) { return res.json(); })
      .then(function (data) {
        var result = formatFor(data);
        var changed = !!(data && (data.merged || data.updated || data.rerun));
        // Re-poll ONLY when the action actually changed the PR. A refusal
        // changed nothing, and re-rendering would wipe the very message
        // explaining the refusal before it could be read — the operator saw
        // a button go dead with no reason left on screen (2026-09-09). On a
        // refusal the button comes back so the same click can be retried
        // once its cause is fixed.
        if (changed) {
          prReviewSig = '';
          loadPrReviewPanel();
          return;
        }
        prPanelRestore(b, originalNodes, resultEl, result);
        if (afterFor) afterFor(data, item, number);
      })
      .catch(function () {
        prPanelReportFailure(b, originalNodes, resultEl);
      });
  });
}
// expectedHeadRefOid pins the merge to the head the operator was looking at
// — the server refuses outright if new commits landed since this card was
// drawn, rather than merging something nobody read.
wirePrMaintainerAction(
  'data-pr-human-merge',
  'prReviewMerging',
  '/api/pr-review/human-merge',
  humanMergeConfirmMessage,
  function (n, plan) { return { number: n, expectedHeadRefOid: plan.pr.headRefOid }; },
  humanMergeResult
);
wirePrMaintainerAction(
  'data-pr-rerun-checks',
  'prReviewRerunning',
  '/api/pr-review/rerun-checks',
  rerunChecksConfirmMessage,
  function (n) { return { number: n }; },
  rerunChecksResult
);
wirePrMaintainerAction(
  'data-pr-update-branch',
  'prReviewUpdating',
  '/api/pr-review/update-branch',
  updateBranchConfirmMessage,
  function (n) { return { number: n }; },
  updateBranchResult
);
// The 🔧 Diagnose button rides the same wiring as the three POST verbs above
// — a null confirmFor/bodyFor tells wirePrMaintainerAction this one is a
// read-only GET: no confirm dialog, no body, and (since formatFor's result
// never sets merged/updated/rerun) no re-poll on completion either. afterFor
// renders the diff-approval shell (VERDICT ap-mtydvfm1-0 slice (a)) when the
// verdict carries a fixProposal — always undefined today, since
// diagnoseFailedCheck doesn't populate it yet (slice (b)), but the wiring is
// ready the moment it does.
wirePrMaintainerAction('data-pr-diagnose', 'prReviewDiagnosing', '/api/pr-review/diagnose?number=', null, null, checkDiagnosisResult,
  function (data, item, number) {
    renderFixProposal(item, data && data.diagnosis && data.diagnosis.fixProposal, number);
  });
// Shared roving-tabindex wiring (APG pattern) — wireRoving is a hoisted
// function declaration from fleetJs()'s text in the same concatenated
// bundle, the same top-level call shape coordination.ts already relies on.
// Delegated on document, so renderPrReviewPanel's wholesale poll re-renders
// keep working without re-wiring.
wireRoving('.pr-review-number', '.pr-review-panel');
loadPrReviewPanel();
setInterval(loadPrReviewPanel, PR_REVIEW_POLL_MS);
`.trim();
}
