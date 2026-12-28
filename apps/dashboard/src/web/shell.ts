// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The dashboard shell + client. Token-themed HTML, layout CSS, and a vanilla
 * client script (theme switcher + live Fleet renderer) — all served as separate
 * same-origin files so the CSP stays `default-src 'self'` (no inline script/style).
 * The client fetches GET /api/state and re-renders on a poll, so the page shows
 * live data. It builds the DOM with createElement + textContent (never innerHTML),
 * so project names/paths from the store can never inject markup.
 */

import { DEFAULT_THEME } from '@autopilot/tokens';
import { fontFaceCss, PRELOAD_FONT_PATHS } from '../assets/fonts.js';
import { gogglesMarkInlineSvg } from '../assets/goggles-mark.js';
import { CALLSIGN_WORDS, firingCallsign as sharedFiringCallsign } from '../shared/callsign.js';
import { countTurns as sharedCountTurns } from '../shared/turns.js';
import {
  NARRATOR_TARGET_CAP,
  basename as sharedBasename,
  narratorTarget as sharedNarratorTarget,
  narratorKind as sharedNarratorKind,
  narratorPhrase as sharedNarratorPhrase,
  narratorLine as sharedNarratorLine,
} from '../shared/narrator.js';
import { flightHeadlineOf as sharedFlightHeadlineOf } from '../shared/flight-summary.js';
import {
  SUBAGENT_TOOLS,
  LIVE_SUBAGENT_CAP,
  liveSubagents as sharedLiveSubagents,
  averageFiringDurationMs as sharedAverageFiringDurationMs,
  ORIENT_FIXATION_TURN_THRESHOLD,
  orientFixation as sharedOrientFixation,
  liveFiringOf as sharedLiveFiring,
  liveFiringsOf as sharedLiveFirings,
} from '../shared/live-firing.js';
import { OFFICE_TIPS } from './office-map.js';
import { PRODUCT_VERSION } from '../info.js';
import { whatsNewClientJs, whatsNewCss } from './whats-new.js';
import { benchmarkClientJs, benchmarkCss } from './benchmark-page.js';
import { ICON_SHAPES, iconSvg } from './icons.js';
import {
  fmtBytes as sharedFmtBytes,
  fmtCost as sharedFmtCost,
  fmtTokens as sharedFmtTokens,
  fmtAgo as sharedFmtAgo,
  fmtElapsed as sharedFmtElapsed,
  fmtDuration as sharedFmtDuration,
} from './format.js';
import {
  flightVerdictOf as sharedFlightVerdictOf,
  taskMap as sharedTaskMap,
  taskBurnOf as sharedTaskBurnOf,
  taskBudgetSignalOf as sharedTaskBudgetSignalOf,
  taskHistoryOf as sharedTaskHistoryOf,
  taskDimensionBudgetSignalOf as sharedTaskDimensionBudgetSignalOf,
  fleetCacheShareOf as sharedFleetCacheShareOf,
  flightBarMeta as sharedFlightBarMeta,
} from './flight-metrics.js';
import { metricSparkline as sharedMetricSparkline } from './spark-charts.js';
import { cardSectionSigs as sharedCardSectionSigs } from './card-sections.js';
import {
  langBarSegments as sharedLangBarSegments,
  langSegMeta as sharedLangSegMeta,
  langLegendLine as sharedLangLegendLine,
} from './lang-bar.js';
import {
  gaugeSegments as sharedGaugeSegments,
  cardGaugeLabels as sharedCardGaugeLabels,
  gaugeSegmentMeta as sharedGaugeSegmentMeta,
} from './gauge.js';
import { sparkBars as sharedSparkBars } from './sparkline.js';
import {
  brbOverlayVisible as sharedBrbOverlayVisible,
  BRB_FAIL_THRESHOLD,
} from './be-right-back.js';
import { detailSectionSigs as sharedDetailSectionSigs } from './detail-sections.js';
import {
  liveProgressOf as sharedLiveProgressOf,
  liveWorkerCountLabel as sharedLiveWorkerCountLabel,
  liveWorkerTurnLabel as sharedLiveWorkerTurnLabel,
  liveWorkerHeadMeta as sharedLiveWorkerHeadMeta,
  orientFixationChipMeta as sharedOrientFixationChipMeta,
} from './live-progress.js';
import { actMeta as sharedActMeta } from './activity-log.js';
import {
  taskFocusActive as sharedTaskFocusActive,
  taskQueueCounts as sharedTaskQueueCounts,
  taskHistoryMoreMeta as sharedTaskHistoryMoreMeta,
  probableTaskTitle as sharedProbableTaskTitle,
  moveTaskOrder as sharedMoveTaskOrder,
  domTaskOrder as sharedDomTaskOrder,
  taskBurnLabel as sharedTaskBurnLabel,
  taskRunawayTip as sharedTaskRunawayTip,
  taskRunawayAriaLabel as sharedTaskRunawayAriaLabel,
  suggestedTurnBudget as sharedSuggestedTurnBudget,
  taskBudgetRiskTip as sharedTaskBudgetRiskTip,
  taskDimensionBudgetRiskTip as sharedTaskDimensionBudgetRiskTip,
  DEFAULT_FIRING_TURNS,
  taskStalenessDays as sharedTaskStalenessDays,
  taskStalenessTip as sharedTaskStalenessTip,
  STALE_TASK_DAYS,
  taskTitleTip as sharedTaskTitleTip,
  taskProvenanceOf as sharedTaskProvenanceOf,
  taskMoveTip as sharedTaskMoveTip,
  taskFocusTip as sharedTaskFocusTip,
  taskUnpinTip as sharedTaskUnpinTip,
  taskActionTip as sharedTaskActionTip,
  taskDimensionChip as sharedTaskDimensionChip,
  taskSeverityChip as sharedTaskSeverityChip,
  queueForecastMeta as sharedQueueForecastMeta,
  QUEUE_FORECAST_WINDOW,
} from './task-queue.js';
import {
  taskViewValues as sharedTaskViewValues,
  taskViewKey as sharedTaskViewKey,
  taskFocusValues as sharedTaskFocusValues,
  taskFocusKey as sharedTaskFocusKey,
  parseTaskView as sharedParseTaskView,
  taskViewSearch as sharedTaskViewSearch,
  taskMatchesView as sharedTaskMatchesView,
  groupTasksForView as sharedGroupTasksForView,
  taskDisplayProperties as sharedTaskDisplayProperties,
  parseTaskDisplay as sharedParseTaskDisplay,
  taskDisplaySearch as sharedTaskDisplaySearch,
  taskDisplayShows as sharedTaskDisplayShows,
} from './task-view.js';
import {
  flightLogDisplayRows as sharedFlightLogDisplayRows,
  flightDetailLine as sharedFlightDetailLine,
  flightGroupSummary as sharedFlightGroupSummary,
  sliceChipMeta as sharedSliceChipMeta,
  flightLogRowMeta as sharedFlightLogRowMeta,
  flightGroupHeadMeta as sharedFlightGroupHeadMeta,
  flightCostAgoMeta as sharedFlightCostAgoMeta,
  flightLogMoreMeta as sharedFlightLogMoreMeta,
} from './flight-log-rows.js';
import {
  totalsTileItems as sharedTotalsTileItems,
  statTileItems as sharedStatTileItems,
  statTileAriaLabel as sharedStatTileAriaLabel,
  cardStatItems as sharedCardStatItems,
  cardMetaItems as sharedCardMetaItems,
  liveWorkerItems as sharedLiveWorkerItems,
  liveWorkerChipMeta as sharedLiveWorkerChipMeta,
} from './stat-tiles.js';
import { fleetStateSig as sharedFleetStateSig } from './fleet-view.js';
import { factsMeta as sharedFactsMeta } from './card-facts.js';
import {
  cardRemoveTip as sharedCardRemoveTip,
  cardRemoveAriaLabel as sharedCardRemoveAriaLabel,
  startOverTip as sharedStartOverTip,
  githubSyncTip as sharedGithubSyncTip,
  githubSyncExecuteResult as sharedGithubSyncExecuteResult,
  githubPrLabel as sharedGithubPrLabel,
  githubPrSubmitTip as sharedGithubPrSubmitTip,
  githubPrExecuteResult as sharedGithubPrExecuteResult,
  poolDeliveryIssueNumber as sharedPoolDeliveryIssueNumber,
  isCheckoutOf as sharedIsCheckoutOf,
} from './card-actions.js';
import { UPSTREAM_REPO } from '../info.js';
import { statusPillMeta as sharedStatusPillMeta } from './status-pill.js';
import {
  anomalyChipMeta as sharedAnomalyChipMeta,
  guardDenialChipMeta as sharedGuardDenialChipMeta,
  commitReviewChipMeta as sharedCommitReviewChipMeta,
  anomalyKeySuffix as sharedAnomalyKeySuffix,
  anomalyMeaningKeys as sharedAnomalyMeaningKeys,
  ANOMALY_LABELS as SHARED_ANOMALY_LABELS,
} from './anomaly.js';
import {
  coreFeatureModulesJs,
  projectFeatureModulesJs,
  deferredFeatureModulesJs,
} from './chunks.js';
import {
  headWithEnglish,
  narrowCoreEnglish,
  placeComposedEnglish,
  type EnglishPlacement,
} from './english-heads.js';
import { layoutCss } from './layout-css.js';
import { REPORT_REGION_ATTR } from './report-capture.js';
import {
  themeButtons,
  langButtons,
  escapeAttr,
  subjectNavHtml,
  contextRailHtml,
  benchmarkSubjectHtml,
  giveBackHtml,
  shelfHtml,
  prepareHtml,
} from './shell-html.js';
import { ACT_ICONS, actIconName as sharedActIconName } from './activity-icon.js';
import { tipPosition as sharedTipPosition } from './tip-position.js';
import { dragBeforeIndex as sharedDragBeforeIndex } from './drag-reorder.js';
import {
  OPERATOR_ACTION_LOG_CAP,
  recordOperatorAction as sharedRecordOperatorAction,
  operatorActionsViewText as sharedOperatorActionsViewText,
} from './operator-actions.js';
const REFRESH_MS = 3000;

/**
 * The live Fleet renderer — fetches /api/state and re-renders on a poll. Vanilla,
 * external, DOM-API-only (createElement + textContent), so store-sourced strings
 * cannot inject markup. No template literals here on purpose (this whole body is
 * itself embedded in one), hence string concatenation throughout.
 */
export function fleetJs(): string {
  return `
var REFRESH_MS = ${REFRESH_MS};
// Recent-operator-actions log for the Ask view context (web-msnrw1ok-0gsdff,
// third slice) — session-scoped (reset on reload), populated by fly.ts's
// launch/stop/pause handlers, read by search.ts when it builds the view
// string. OPERATOR_ACTION_LOG_CAP/recordOperatorAction/operatorActionsViewText
// are generated FROM web/operator-actions.ts below — their real compiled
// source via .toString()/JSON.stringify(), not a hand-retyped copy. They can
// no longer drift apart.
var operatorActionLog = [];
var OPERATOR_ACTION_LOG_CAP = ${JSON.stringify(OPERATOR_ACTION_LOG_CAP)};
${sharedRecordOperatorAction.toString()}
${sharedOperatorActionsViewText.toString()}
function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
/** A '.chip' span that explains itself on hover/focus via the shared [data-tip] primitive. */
// THE ICON SYSTEM (epic 0025 slice 1): ICON_SHAPES is generated FROM
// web/icons.ts — the vendored Lucide data, embedded via JSON.stringify() the
// same way BRB_FAIL_THRESHOLD is; iconEl() builds the SVG with
// createElementNS (no innerHTML, CSP-clean), currentColor stroke, decorative
// by default — the control or chip that holds it carries the name.
var ICON_SHAPES = ${JSON.stringify(ICON_SHAPES)};
function iconEl(name) {
  var shapes = ICON_SHAPES[name] || [];
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon icon-' + name);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (var i = 0; i < shapes.length; i++) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', shapes[i][0]);
    var attrs = shapes[i][1];
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    svg.appendChild(node);
  }
  return svg;
}
// Epic 0025 slice 2: a panel heading is a leading stroke icon beside an inner
// [data-i18n] span — translateDom() writes textContent on the tagged element,
// so the tag sits on the span and a locale switch never wipes the icon.
function panelHeading(tag, cls, key, iconName) {
  var h = el(tag, cls);
  if (iconName) h.appendChild(iconEl(iconName));
  var label = el('span', 'heading-text', tr(key));
  label.setAttribute('data-i18n', key);
  h.appendChild(label);
  return h;
}
// iconName (optional, epic 0025): a leading stroke icon instead of an emoji
// glyph in the text — the text stays the chip's words and its textContent.
function tipChip(text, tip, ariaLabel, extraClass, iconName) {
  var e = el('span', extraClass ? 'chip ' + extraClass : 'chip', iconName ? '' : text);
  if (iconName) {
    e.appendChild(iconEl(iconName));
    e.appendChild(document.createTextNode(text));
  }
  e.setAttribute('tabindex', '0');
  e.setAttribute('data-tip', tip);
  e.setAttribute('aria-label', ariaLabel);
  return e;
}
/** Same shape as tipChip() but a real anchor element (board
 *  web-mtq03uzp-hubr6g, masthead link): the "flying now" chip strip
 *  navigates to the lane's own card — href is a real /p/id#lane-... URL (a
 *  different project's page falls through to it when that lane isn't in
 *  THIS document), while the click listener below intercepts the same-page
 *  case for a smooth scroll + focus instead of a jarring reload. */
function tipChipLink(text, tip, ariaLabel, extraClass, href, targetId) {
  var e = document.createElement('a');
  e.className = extraClass ? 'chip ' + extraClass : 'chip';
  e.textContent = text;
  e.href = href;
  e.setAttribute('data-tip', tip);
  e.setAttribute('aria-label', ariaLabel);
  e.setAttribute('data-lane-target', targetId);
  return e;
}
// fmtBytes/fmtCost/fmtTokens are generated FROM web/format.ts below (epic
// 0002 "shell decomposition", slice 2) — their real compiled source via
// .toString(), not a hand-retyped copy. They can no longer drift apart.
${sharedFmtBytes.toString()}
${sharedFmtCost.toString()}
${sharedFmtTokens.toString()}
// The ONE honest verdict for a flight-log entry — every surface (flight-log
// chips, per-firing trace) derives from HERE. Two hand-rolled copies drifted
// once already: the trace labeled every non-ship "reverted" while zero
// reverted firings exist in the whole history (operator: "weird REVERTS?!").
// flightVerdictOf is generated FROM web/flight-metrics.ts below (epic 0002
// "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedFlightVerdictOf.toString()}
// flightHeadlineOf is generated FROM shared/flight-summary.ts below (epic
// 0002 "shell decomposition", slice 1) — its real compiled source via
// .toString(), not a hand-retyped copy. EXCEPT a "slice" firing only
// ADVANCED its task (completion.ts taskShouldClose keeps it open) — every
// sibling slice shares that same task title, so leading with it reads as
// duplicate rows (operator: "identical epic titles x15"); a slice leads with
// its OWN commit subject instead. It can no longer drift from the server's
// own function; see flight-summary-parity.test.ts.
${sharedFlightHeadlineOf.toString()}
// A run of 2+ consecutive "slice" firings that advanced the SAME open task —
// collapsed into ONE expandable row (operator: "identical epic titles x15
// read as duplication") instead of N rows repeating the task title. Reuses
// the flight-row click delegation (data-flight-row/data-flight-pid) with a
// synthetic id, so opening it works exactly like opening a normal row.
// flightGroupSummary/flightLogRowMeta are generated FROM
// web/flight-log-rows.ts below (epic 0002 "shell decomposition", slice 2) —
// their real compiled source via .toString(), not a hand-retyped copy. They
// can no longer drift apart.
${sharedFlightGroupSummary.toString()}
${sharedFlightLogRowMeta.toString()}
${sharedFlightGroupHeadMeta.toString()}
${sharedFlightCostAgoMeta.toString()}
function flightGroupRow(c, entry, taskById) {
  var rows = entry.rows;
  var summary = flightGroupSummary(entry, taskById, flightVerdictOf);
  var newest = summary.newest;
  var taskTitle = summary.taskTitle;
  var totalCost = summary.totalCost;
  var groupId = summary.groupId;
  var isOpenRow = openFlightRow[c.id] === groupId;
  var verdict = summary.verdict;
  var headline = summary.headline;

  var li = el('li', 'flight flight-group' + (isOpenRow ? ' flight-open' : ''));
  // A plain container, not a <button> (board ap-muq3t2m5-0): the headline
  // button below is the disclosure control — same shape as flightLogNode's
  // flat row head, which explains why.
  var head = el('div', 'flight-head');
  var headMeta = flightGroupHeadMeta(verdict, rows.length, taskTitle, totalCost, headline, newest.at, fmtCost, fmtAgo, summary.unpriced);
  var dotEl = el('span', 'flight-dot flight-' + verdict.split(' ')[0], '');
  // role="img": an empty span may not carry an aria-label as a generic
  // element — inside the old row <button> it was presentational and axe
  // never looked; beside the headline button it is a labelled graphic.
  dotEl.setAttribute('role', 'img');
  dotEl.setAttribute('tabindex', '0');
  dotEl.setAttribute('data-tip', headMeta.dotTip);
  dotEl.setAttribute('aria-label', headMeta.dotAriaLabel);
  head.appendChild(dotEl);
  var itemEl = document.createElement('button');
  itemEl.type = 'button';
  itemEl.className = 'flight-item';
  itemEl.textContent = headline;
  itemEl.setAttribute('data-flight-row', groupId);
  itemEl.setAttribute('data-flight-pid', c.id);
  itemEl.setAttribute('aria-expanded', String(isOpenRow));
  itemEl.setAttribute('tabindex', '0');
  itemEl.setAttribute('data-tip', headMeta.itemTip);
  itemEl.setAttribute('aria-label', headMeta.itemAriaLabel);
  head.appendChild(itemEl);
  var costEl = el('span', 'flight-cost muted', headMeta.costText);
  costEl.setAttribute('tabindex', '0');
  costEl.setAttribute('data-tip', headMeta.costTip);
  // i18n (board web-msnsndki-dz3vn1): the cost tip wraps the live slice count
  // ("Total spend across all N slices"), so it rides the tip-template sweep
  // with its count as a data-i18n-args map; the text and aria-label are
  // composed from the live sum and stay as-is.
  costEl.setAttribute('data-i18n-tip-template', 'flightGroupCostTip');
  costEl.setAttribute('data-i18n-args', JSON.stringify({ n: rows.length }));
  costEl.setAttribute('aria-label', headMeta.costAriaLabel);
  head.appendChild(costEl);
  var agoEl = el('span', 'flight-ago muted', fmtAgo(newest.at));
  agoEl.setAttribute('tabindex', '0');
  agoEl.setAttribute('data-tip', headMeta.agoTip);
  // i18n: only the tip is tagged — the text and aria-label are composed from
  // live values.
  agoEl.setAttribute('data-i18n-tip', 'flightGroupAgoTip');
  agoEl.setAttribute('aria-label', headMeta.agoAriaLabel);
  head.appendChild(agoEl);
  // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): a
  // flight-log row header used to give its dot/headline/cost/ago fields (and
  // any of the slice/auto-fixed/guard chips below) their own Tab stop each —
  // one of the biggest per-row multipliers the follow-on measured (25.0
  // stops/flight-log row). Only the headline button is now a Tab stop;
  // wireRoving below moves it.
  seedRoving(head, '[tabindex]', itemEl);
  li.appendChild(head);

  if (isOpenRow) {
    var members = el('ol', 'flight-group-members');
    for (var m = 0; m < rows.length; m++) {
      var mf = rows[m];
      var mVerdict = flightVerdictOf(mf);
      var mHeadline = flightHeadlineOf(mf, taskById);
      var mMeta = flightLogRowMeta(mHeadline, mVerdict, mf.sha);
      var member = el('li', 'flight-group-member');
      var mDot = el('span', 'flight-dot flight-' + mVerdict.split(' ')[0], '');
      mDot.setAttribute('role', 'img');
      mDot.setAttribute('tabindex', '0');
      mDot.setAttribute('data-tip', mMeta.dotTip);
      mDot.setAttribute('aria-label', mMeta.dotAriaLabel);
      member.appendChild(mDot);
      var mItem = el('span', 'flight-item', mMeta.itemText);
      mItem.setAttribute('tabindex', '0');
      mItem.setAttribute('data-tip', mMeta.itemTip);
      // D1 ATTRIBUTE PAYLOAD (epic 0015, board web-mtd1wmqc-v7h6cq): no
      // aria-label duplicating the tip — the full headline rides
      // aria-describedby into a visually-hidden span instead (same fix as
      // the flat flight-log row's own headline, below).
      var mItemDescId = 'flight-member-item-desc-' + c.id + '-' + groupId + '-' + m;
      mItem.setAttribute('aria-describedby', mItemDescId);
      member.appendChild(mItem);
      var mItemDesc = el('span', 'sr-only', mMeta.itemTip);
      mItemDesc.id = mItemDescId;
      member.appendChild(mItemDesc);
      if (mf.sha) {
        var mSha = el('span', 'flight-sha', mMeta.shaText);
        mSha.setAttribute('tabindex', '0');
        mSha.setAttribute('data-tip', mMeta.shaTip);
        // i18n: the tip and aria-label wrap the live sha — the same template
        // pair the flat row's sha chip carries in flightLogNode below.
        mSha.setAttribute('data-i18n-tip-template', 'flightShaTip');
        mSha.setAttribute('data-i18n-aria-template', 'flightShaAria');
        mSha.setAttribute('data-i18n-name', mf.sha);
        mSha.setAttribute('aria-label', mMeta.shaAriaLabel);
        member.appendChild(mSha);
      }
      var mCostAgo = flightCostAgoMeta(
        'Spend for this slice',
        'When this slice happened',
        mf.cost,
        mf.at,
        fmtCost,
        fmtAgo,
        mf.realCostUsd,
        mf.costUnpriced,
      );
      var mCost = el('span', 'flight-cost muted', mCostAgo.costText);
      mCost.setAttribute('tabindex', '0');
      mCost.setAttribute('data-tip', mCostAgo.costTip);
      // i18n: the slice-worded tip keys — the flat rows in flightLogNode
      // carry the firing-worded pair; the real-cost tip is shared.
      mCost.setAttribute('data-i18n-tip', 'flightSliceCostTip');
      mCost.setAttribute('aria-label', mCostAgo.costAriaLabel);
      member.appendChild(mCost);
      if (mCostAgo.realCostText) {
        var mRealCost = el('span', 'flight-real-cost muted', mCostAgo.realCostText);
        mRealCost.setAttribute('tabindex', '0');
        mRealCost.setAttribute('data-tip', mCostAgo.realCostTip);
        mRealCost.setAttribute('data-i18n-tip', 'flightRealCostTip');
        mRealCost.setAttribute('aria-label', mCostAgo.realCostAriaLabel);
        member.appendChild(mRealCost);
      }
      var mAgo = el('span', 'flight-ago muted', fmtAgo(mf.at));
      mAgo.setAttribute('tabindex', '0');
      mAgo.setAttribute('data-tip', mCostAgo.agoTip);
      mAgo.setAttribute('data-i18n-tip', 'flightSliceAgoTip');
      mAgo.setAttribute('aria-label', mCostAgo.agoAriaLabel);
      member.appendChild(mAgo);
      // Same roving fix as the row header above, per member — an expanded
      // slice-run group can hold several members at once, each its own group.
      seedRoving(member, '[tabindex]');
      members.appendChild(member);
    }
    li.appendChild(members);
  }
  return li;
}
// taskMap/taskBurnOf/taskBudgetSignalOf are generated FROM
// web/flight-metrics.ts below (epic 0002 "shell decomposition", slice 2;
// taskBudgetSignalOf added for ADAPTIVE TASK BUDGET, board
// web-msnt26wf-wnv3w7) — their real compiled source via .toString(), not a
// hand-retyped copy. They can no longer drift apart.
${sharedTaskMap.toString()}
${sharedTaskBurnOf.toString()}
${sharedTaskBudgetSignalOf.toString()}
// taskHistoryOf is generated FROM web/flight-metrics.ts below (epic 0026
// slice 1: the row detail's history) — its real compiled source via
// .toString(), not a hand-retyped copy.
${sharedTaskHistoryOf.toString()}
// taskDimensionBudgetSignalOf is generated FROM web/flight-metrics.ts below
// (ADAPTIVE TASK BUDGET breadth fallback, board web-msnt26wf-wnv3w7) — its
// real compiled source via .toString(), not a hand-retyped copy.
${sharedTaskDimensionBudgetSignalOf.toString()}
// sparkBars is generated FROM web/sparkline.ts below (epic 0002 "shell
// decomposition", slice 2) — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedSparkBars.toString()}
// Every per-firing spark/timeline bar (metricSparkline, flightTimelineStrip
// in web/features/metrics.ts) needs the same tooltip/aria-label metadata
// derived from a flight-log entry — the two used to hand-duplicate that
// block identically. flightBarMeta is generated FROM web/flight-metrics.ts
// below (epic 0002 "shell decomposition", slice 2) — its real compiled
// source via .toString(), not a hand-retyped copy. It can no longer drift
// apart.
${sharedFlightBarMeta.toString()}
// metricSparkline is generated FROM web/spark-charts.ts below (BOARD
// web-msuflffa-imy6ne, "PARALLEL UNLOCK A2" — the first cut of real
// DOM-building code, not just pure math, out of shell.ts) — its real
// compiled source via .toString(), not a hand-retyped copy. It can no
// longer drift apart. svgNode is the createSvgNode capability that module
// takes injected rather than calling document.createElementNS itself
// (apps/dashboard's build tsconfig has no "DOM" lib — only the typecheck
// config adds it — so a real, buildable module can't name SVGElement).
function svgNode(tag) {
  return document.createElementNS('http://www.w3.org/2000/svg', tag);
}
${sharedMetricSparkline.toString()}
// costSparkline/flightTimelineStrip/metricsSection — the Metrics
// detail-panel cluster, the two sparkline builders that exist solely to be
// assembled into metricsSection's panel — moved out as one coherent cluster
// to web/features/metrics.ts (epic 0002 "shell decomposition", SHELL HUB
// RELIEF). They ride featureModulesJs() into the same concatenated bundle,
// so metricsDetailNode() below still calls metricsSection by name.
// Fleet-wide stat-tile sparks: all four read the same merged, capped,
// oldest→newest firing series (FleetView.recentFirings, see read/fleet.ts's
// fleetChronoLog) so every tile's trend is real telemetry, never invented.
// An unpriced firing (costUnpriced, a Codex or Gemini run, epic 0036) reads
// unpriced as costSparkline's bar does, and the label names how many it left out.
function fleetCostSpark(log, tasks) {
  var unpriced = 0;
  for (var i = 0; i < log.length; i++) if (log[i].costUnpriced === true) unpriced++;
  return metricSparkline(
    log,
    tasks,
    function (f) { return f.costUnpriced === true ? 0 : f.cost || 0; },
    function (f) { return f.costUnpriced === true ? 'unpriced' : fmtCost(f.cost || 0); },
    function (n, total) { return 'Cost per firing across the fleet, last ' + n + ' firings, total ' + fmtCost(total) + (unpriced > 0 ? ', ' + unpriced + ' unpriced left out' : '') + ' — tab through bars for detail'; },
    svgNode, sparkBars, taskMap, flightBarMeta, flightHeadlineOf,
  );
}
function fleetTurnsSpark(log, tasks) {
  return metricSparkline(
    log,
    tasks,
    function (f) { return f.turns || 0; },
    function (f) { return (f.turns || 0) + ((f.turns || 0) === 1 ? ' turn' : ' turns'); },
    function (n) { return 'Turns per firing across the fleet, last ' + n + ' firings — tab through bars for detail'; },
    svgNode, sparkBars, taskMap, flightBarMeta, flightHeadlineOf,
  );
}
// Ship/no-ship "form": every bar the same height, colored by verdict — the
// exact sequence the ship-rate % and streak count both summarize, so the
// ship-rate and streak tiles share this one spark shape.
function fleetFormSpark(log, tasks) {
  return metricSparkline(
    log,
    tasks,
    function () { return 1; },
    function (f) { return f.shipped ? 'shipped' : 'not shipped'; },
    function (n) { return 'Ship outcome per firing across the fleet, last ' + n + ' firings — tab through bars for detail'; },
    svgNode, sparkBars, taskMap, flightBarMeta, flightHeadlineOf,
  );
}
// fleetCacheShareOf is generated FROM web/flight-metrics.ts below (epic 0002
// "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedFleetCacheShareOf.toString()}
function fleetCacheSpark(log, tasks) {
  return metricSparkline(
    log,
    tasks,
    fleetCacheShareOf,
    function (f) { return Math.round(fleetCacheShareOf(f) * 100) + '% cached'; },
    function (n) { return 'Cache-read share per firing across the fleet, last ' + n + ' firings — tab through bars for detail'; },
    svgNode, sparkBars, taskMap, flightBarMeta, flightHeadlineOf,
  );
}
// Roving-tabindex keyboard support for the stat-tile spark bars built above
// (.spark .spark-bar) — wireRoving() (function declaration further down in
// this same generated script, hoisted, so this forward call works) handles
// the Left/Right/Home/End Tab-stop movement generically now. This used to
// be its own hand-copied keydown/focusin pair — the exact duplication
// board ap-mtcktgq1-0's "VERDICT split" flagged as pushing the core bundle
// over its raw budget. Several spark widgets exist on the page at once
// (cost/turns/form/cache); wireRoving reads/writes tabindex straight off
// each group's own DOM, so no shared module-level index is needed.
wireRoving('.spark .spark-bar', '.spark');
// contributionHeatmap — the GitHub-style "Firing activity" calendar, its
// heatRovingIndex roving-tabindex state, and its delegated keydown/focusin
// handlers — moved out as one self-contained region to
// web/features/activity-heatmap.ts (epic 0002 "shell decomposition",
// PARALLEL UNLOCK B). It rides featureModulesJs() into the same
// concatenated bundle, so renderProjectPage() below still calls it by name.
// evaluationTrendPanel/evolutionSection — the two "is the agent improving?"
// evolution-cluster panels that shared the evaluationTrendWeeks/
// evaluationTrendSummary window math — moved out as one coherent cluster to
// web/features/evolution.ts (epic 0002 "shell decomposition", SHELL HUB
// RELIEF). They ride featureModulesJs() into the same concatenated bundle,
// so renderProjectPage() below still calls them by name.
// App-wide tooltip primitive: one shared element, positioned over whichever
// [data-tip] element is hovered or focused. Event-delegated on document
// (cards are rebuilt on every live re-render, so per-element listeners would
// need re-attaching each time). Two content modes: a plain string in
// data-tip (any element), or the richer composed title+meta the cost
// sparkline bars use (data-tip-title/-verdict/-cost/-turns/-sha).
var sparkTipEl = null;
function sparkTip() {
  if (!sparkTipEl) {
    sparkTipEl = el('div', 'spark-tip');
    sparkTipEl.setAttribute('role', 'tooltip');
    sparkTipEl.hidden = true;
    document.body.appendChild(sparkTipEl);
  }
  return sparkTipEl;
}
// tipPosition is generated FROM web/tip-position.ts below (epic 0002 "shell
// decomposition") — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedTipPosition.toString()}
function showTip(target) {
  var tip = sparkTip();
  tip.textContent = '';
  if (target.hasAttribute('data-tip-title')) {
    tip.appendChild(el('strong', 'spark-tip-title', target.getAttribute('data-tip-title')));
    tip.appendChild(el('div', 'spark-tip-meta', [
      target.getAttribute('data-tip-verdict'),
      target.getAttribute('data-tip-cost'),
      target.getAttribute('data-tip-turns'),
      target.getAttribute('data-tip-sha'),
    ].join(' · ')));
  } else {
    tip.textContent = target.getAttribute('data-tip') || '';
  }
  tip.hidden = false;
  var box = target.getBoundingClientRect();
  var tipBox = tip.getBoundingClientRect();
  var pos = tipPosition(box, tipBox, window.innerWidth);
  tip.style.left = pos.left + 'px';
  tip.style.top = pos.top + 'px';
}
function hideTip() {
  if (sparkTipEl) sparkTipEl.hidden = true;
}
function tipTarget(e) {
  return e.target && e.target.closest && e.target.closest('[data-tip], [data-tip-title]');
}
document.addEventListener('mouseover', function (e) {
  var target = tipTarget(e);
  if (target) showTip(target);
});
document.addEventListener('mouseout', function (e) {
  var target = tipTarget(e);
  if (target) hideTip();
});
document.addEventListener('focusin', function (e) {
  var target = tipTarget(e);
  if (target) showTip(target);
});
document.addEventListener('focusout', function (e) {
  var target = tipTarget(e);
  if (target) hideTip();
});
// Which phase is drilled open per project (survives SSE re-renders).
var openPhases = {};
// D1 TAB-STOP ROVING (board web-mtd1wyte-ssntzi): the #live-workers chip
// strip contributed one Tab stop PER LANE (measured 8.0 stops/lane added,
// cockpit-metrics.mjs) — a keyboard trap in practice long before it looked
// like one. Only the chip at this index is a real Tab stop (tabindex="0");
// every other chip is tabindex="-1" and reachable by Left/Right/Home/End
// once the group has focus, the standard roving-tabindex technique. Survives
// SSE re-renders the same way openPhases does; clamped to the live item
// count each render since lanes can finish between polls.
var liveWorkersRovingIndex = 0;
// Flight-log disclosure state (survives SSE re-renders): the expanded row per
// project + whether the full history is shown (vs the compact first rows).
var FLIGHTLOG_COMPACT_ROWS = 8;
var openFlightRow = {};
var openFlightLogAll = {};
// Older firing pages fetched via /api/firings "Load more" (web-msnf2heh-2znbbu):
// entries appended past the server's initial flightLog window, keyed by project id.
// A fresh /api/state pull never carries these — they live only on the client until
// the user asks for them again.
var flightLogExtra = {};
var flightLogMore = {};
var flightLogLoading = {};
// Task-history disclosure state (survives SSE re-renders): how many DONE/
// deferred tasks are shown per project — the open queue is always fully
// visible; only closed history sits behind "Load more" (list-management
// research: NN/g Load-More pattern, chunks of 15).
var TASK_HISTORY_CHUNK = 15;
var openTaskHistory = {};
// Pointer drag-reorder state (HTML5 DnD, zero deps) — the id + source list of
// the task currently being dragged; null between drags.
var draggedTaskId = null;
var draggedTaskList = null;
// narratorTarget/basename/narratorKind/narratorPhrase/narratorLine are
// generated FROM shared/narrator.ts below (epic 0002 "shell decomposition",
// slice 1) — their real compiled source via .toString(), not a hand-retyped
// copy. They can no longer drift apart; see narrator-parity.test.ts. This
// basename is also what activityFileNodes (above) calls internally.
var NARRATOR_TARGET_CAP = ${NARRATOR_TARGET_CAP};
${sharedBasename.toString()}
${sharedNarratorTarget.toString()}
${sharedNarratorKind.toString()}
${sharedNarratorPhrase.toString()}
${sharedNarratorLine.toString()}
// The activity feed's row icons — vendored Lucide strokes from icons.ts (epic
// 0025 law 1), keyed by narratorKind() so the icon always matches the sentence
// next to it; decorative, since the sentence carries the meaning.
// ACT_ICONS/actIconName are generated FROM web/activity-icon.ts below (epic
// 0002 "shell decomposition") — their real compiled source via
// .toString()/JSON.stringify(), not a hand-retyped copy. They can no longer
// drift apart.
var ACT_ICONS = ${JSON.stringify(ACT_ICONS)};
${sharedActIconName.toString()}
function actIcon(kind) {
  var svg = iconEl(actIconName(kind));
  svg.setAttribute('class', svg.getAttribute('class') + ' act-icon');
  return svg;
}
// One row of the humanized activity feed — an icon plus a plain-language
// sentence ("Editing a.ts.", "Running the gate: pnpm test.") instead of the
// raw tool name. The full tool + target explain themselves on hover/focus via
// the shared [data-tip] primitive (app-wide interactivity audit). DECISION
// TRANSPARENCY: when showReasoning is set (the per-firing drill-down only —
// the compact top-level feed stays one line by design) and the agent's
// stated reasoning survived onto this step, it renders as a visible second
// line — the WHY before the tool call, not just the WHAT.
// actMeta is generated FROM web/activity-log.ts below (epic 0002 "shell
// decomposition", slice 2) — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedActMeta.toString()}
function actRow(a, showReasoning) {
  var li = el('li', 'act-wrap-row');
  var row = el('div', 'act');
  row.appendChild(actIcon(narratorKind(a)));
  var sentence = el('span', 'act-sentence', narratorPhrase(a) + '.');
  if (a.target) {
    sentence.setAttribute('tabindex', '0');
    sentence.setAttribute('data-tip', a.tool + ': ' + a.target);
    sentence.setAttribute('aria-label', narratorPhrase(a) + '. ' + a.tool + ': ' + a.target);
  }
  row.appendChild(sentence);
  li.appendChild(row);
  if (showReasoning && a.reasoning) {
    li.appendChild(el('p', 'muted act-reason', a.reasoning));
  }
  if (showReasoning) {
    var meta = actMeta(a, fmtTokens);
    if (meta) {
      var metaEl = el('p', 'muted act-meta', meta);
      metaEl.setAttribute('tabindex', '0');
      // i18n (board web-msnsndki-dz3vn1): the tip is swept as [data-i18n-tip];
      // the aria prefix wraps the live meta text in {name}, so it is painted
      // via tr() here AND tagged [data-i18n-aria-template]/[data-i18n-name]
      // so a mid-session locale switch flips it in place too.
      metaEl.setAttribute('data-tip', 'Model and token usage billed for this step');
      metaEl.setAttribute('data-i18n-tip', 'actMetaTip');
      metaEl.setAttribute('aria-label', tr('actMetaAria', meta));
      metaEl.setAttribute('data-i18n-aria-template', 'actMetaAria');
      metaEl.setAttribute('data-i18n-name', meta);
      li.appendChild(metaEl);
    }
  }
  return li;
}
// D1 TAB-STOP ROVING (board web-mtd1wyte-ssntzi): every actRow field above
// (the sentence, and the step-cost meta in the per-firing drill-down) gave
// itself a Tab stop — one per TOOL CALL in the compact debrief feed, a phase's
// "inside orient/do/gate/commit" list, and the trace drill-down, where a
// fifty-call firing was fifty-plus Tab presses before the next panel. Each
// .activity list is one roving group instead: its builders (activitySection/
// phaseDetail in web/features/activity.ts, firingTimelineSection in
// web/features/firing-timeline.ts) seedRoving() once the list is assembled —
// actRow can't know whether its row is first, and rows without a target carry
// no tabindex at all — and the shared wireRoving() handlers (defined further
// down; function declarations hoist) move the stop with Left/Right/Home/End,
// clamped at the list rim. The replay viewer's own Left/Right scrubbing is
// scoped to its .replay-nav bar, so the two never see the same keystroke.
wireRoving('.activity [tabindex]', '.activity');
// countTurns is generated FROM shared/turns.ts below (epic 0002 "shell
// decomposition", slice 1) — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift from the server's own function;
// see countTurns-parity.test.ts.
${sharedCountTurns.toString()}
// firingCallsign + CALLSIGN_WORDS are generated FROM shared/callsign.ts below
// (epic 0002 "shell decomposition", slice 1) — the word list is its real
// array, and the function is its real compiled source via .toString(), not a
// hand-retyped copy. They can no longer drift apart; see callsign-parity.test.ts.
var CALLSIGN_WORDS = ${JSON.stringify(CALLSIGN_WORDS)};
${sharedFiringCallsign.toString()}
// SUBAGENT_TOOLS/LIVE_SUBAGENT_CAP + liveSubagents are generated FROM
// shared/live-firing.ts below (epic 0002 "shell decomposition", slice 1) —
// their real compiled source via .toString(), not a hand-retyped copy. They
// can no longer drift apart; see live-firing-parity.test.ts.
var SUBAGENT_TOOLS = new Set(${JSON.stringify([...SUBAGENT_TOOLS])});
var LIVE_SUBAGENT_CAP = ${LIVE_SUBAGENT_CAP};
${sharedLiveSubagents.toString()}
// ORIENT_FIXATION_TURN_THRESHOLD + orientFixation are generated FROM
// shared/live-firing.ts below (epic 0002 "shell decomposition", slice 2) —
// their real compiled source via .toString(), not a hand-retyped copy. They
// can no longer drift apart; see live-firing-parity.test.ts.
var ORIENT_FIXATION_TURN_THRESHOLD = ${ORIENT_FIXATION_TURN_THRESHOLD};
${sharedOrientFixation.toString()}
// liveFiringOf is generated FROM shared/live-firing.ts below (epic 0002
// "shell decomposition", slice 2, twentieth cut) — its real compiled source
// via .toString(), not a hand-retyped copy. It can no longer drift from the
// server's own liveFiring (read/fleet.ts); see live-firing-parity.test.ts.
// callsignOf/narratorLineOf/countTurnsOf are injected (mirrors
// flightProgressOf's fmtCost/fmtDuration params) rather than imported, same
// reason every shared module in this epic stays import-free.
${sharedLiveFiring.toString()}
// probableTaskTitle is generated FROM web/task-queue.ts below (epic 0002
// "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedProbableTaskTitle.toString()}
// Wraps liveFiringOf with the client-only probableTask fallback — the honest
// best guess at "what this firing is working" when no focus lock is set: the
// queue head, the same task a firing's board would list first (see fly.ts's
// board build: only 'queued'/'in_progress' rows, already severity/priority-
// ordered by recentTasks). A 'needs_approval' proposal is never actually
// worked, so it's skipped even when it sorts ahead of a real queued task.
// probableTask has no server-side use (only the live worker card renders
// it), so it stays a thin wrapper here instead of joining the shared core —
// same split flightProgressOf/renderTotalProgress uses between pure math and
// DOM-adjacent glue.
function liveFiring(c) {
  var core = liveFiringOf(c, firingCallsign, narratorLine, countTurns);
  if (!core) return null;
  core.phase = core.phase || 'other';
  core.probableTask = core.focusTask ? null : probableTaskTitle(c.tasks || []);
  return core;
}
// liveFiringsOf is generated FROM shared/live-firing.ts below (multi-lane
// board web-mtbp0t86-rnimyi) — its real compiled source via .toString(), not
// a hand-retyped copy. It can no longer drift from the server's own
// liveFirings (read/fleet.ts).
${sharedLiveFirings.toString()}
// The multi-lane counterpart to liveFiring(c) above — every still-live lane
// for this project, newest first, each wrapped with the same client-only
// probableTask fallback.
function liveFirings(c) {
  // The per-firing windows when the read carries them (read/fleet.ts's
  // laneActivity) — the feed's project-wide window hid quiet lanes.
  var lanes = c.laneActivity ? { status: c.status, activity: c.laneActivity, flightLog: c.flightLog, tasks: c.tasks } : c;
  var list = liveFiringsOf(lanes, firingCallsign, narratorLine, countTurns);
  return list.map(function (core) {
    core.phase = core.phase || 'other';
    core.probableTask = core.focusTask ? null : probableTaskTitle(c.tasks || []);
    return core;
  });
}
// averageFiringDurationMs is generated FROM shared/live-firing.ts below
// (epic 0002 "shell decomposition", slice 1) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift from the
// server's own function; see live-firing-parity.test.ts.
${sharedAverageFiringDurationMs.toString()}
// liveProgressOf is generated FROM web/live-progress.ts below (epic 0002
// "shell decomposition", slice 2, eighteenth cut) — its real compiled source
// via .toString(), not a hand-retyped copy. It can no longer drift apart.
// fmtElapsed/fmtDuration are injected (mirrors flightProgressOf's
// fmtCost/fmtDuration params) rather than imported, same reason.
${sharedLiveProgressOf.toString()}
// liveWorkerCountLabel/liveWorkerTurnLabel are generated FROM
// web/live-progress.ts below (epic 0002 "shell decomposition", slice 2,
// forty-second cut) — their real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedLiveWorkerCountLabel.toString()}
${sharedLiveWorkerTurnLabel.toString()}
// liveWorkerHeadMeta is generated FROM web/live-progress.ts below (epic 0002
// "shell decomposition", slice 2, sixty-third cut) — its real compiled
// source via .toString(), not a hand-retyped copy. It can no longer drift
// apart.
${sharedLiveWorkerHeadMeta.toString()}
// orientFixationChipMeta is generated FROM web/live-progress.ts below (epic
// 0002 "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedOrientFixationChipMeta.toString()}
// The live worker card — "what is this firing doing right now?" — rendered on
// both the fleet grid card and the project detail page (same card() markup).
// EPIC 0018 "calm cockpit" slice 2 (many-lanes view, board web-mtq03uzp-hubr6g):
// a project running several concurrent worktree lanes at once used to collapse
// into this ONE card, always the newest lane, silently dropping the rest (board
// web-mtbp0t86-rnimyi, "fleet cockpit shows 1 pilot for 8 lanes"). liveFirings(c)
// already computes every still-live lane (shared/live-firing.ts's liveFiringsOf)
// — it just wasn't consulted here yet. The >1 branch below hands off to
// laneGridCard() and returns immediately, so the single/zero-lane path below is
// completely untouched: same liveFiring(c) call, same fields, same DOM — every
// test pinning THIS card's behavior keeps passing unchanged.
// Stable per-lane DOM id (board web-mtq03uzp-hubr6g, masthead link): every
// lane's own card carries one so the "flying now" chip strip can jump
// straight to it instead of only naming it. Both project id and callsign
// feed the id — a callsign alone is not guaranteed unique across two
// different projects' concurrent lanes, only within one project's own.
function laneAnchorId(projectId, callsign) {
  return 'lane-' + (projectId + '-' + callsign).replace(/[^a-zA-Z0-9_-]+/g, '-');
}
// The live phase pill's leading glyph (epic 0025 slice 3): orient takes the
// orient-drag chip's compass, and DO, which counts edit activity, the pencil.
// An unclassified phase ('other') keeps the bare word.
var LIVE_PHASE_ICONS = {
  orient: 'compass',
  do: 'pencil',
  gate: 'shield-check',
  commit: 'git-commit-horizontal',
};
// The phase pill both live cards head with — liveWorkerCard and laneCard.
function livePhasePill(phase) {
  var phaseTip = OFFICE_TIPS[phase] || 'phase not yet classified from recent activity';
  var phasePill = el('span', 'pill live-phase-' + phase, phase);
  // Decorative beside the word, which stays the pill's text and its name.
  if (LIVE_PHASE_ICONS[phase]) phasePill.insertBefore(iconEl(LIVE_PHASE_ICONS[phase]), phasePill.firstChild);
  phasePill.setAttribute('tabindex', '0');
  phasePill.setAttribute('data-tip', phaseTip + ' (current)');
  // D1 ATTRIBUTE PAYLOAD (epic 0015): the pill's own text already shows the
  // phase name, so aria-label states only the essential "this is the current
  // one" fact — it must not also duplicate data-tip's full descriptive
  // sentence verbatim, the same class of duplication 189137e0/f8779d15/
  // c3c57f5d fixed for the task-chip/search-hit/task-title aria-labels.
  phasePill.setAttribute('aria-label', tr('livePhaseAria', phase));
  phasePill.setAttribute('data-i18n-aria-template', 'livePhaseAria');
  phasePill.setAttribute('data-i18n-name', phase);
  return phasePill;
}
// The engine chip both live cards carry once their lane flies a named engine
// (epic 0036, GitHub #21 slice S1): the CLI, and for Claude Code the backend
// its CLI is routed to, an endpoint by its host — the fly bar row's clause.
// The card's laneEngines (read/lane-engines.ts) is keyed as the engine keys
// the lane's firing ids. A Codex or Gemini model is the model chip's to name.
var LANE_ENGINE_KEYS = { claude: 'engineClaude', codex: 'engineCodex', gemini: 'engineGemini' };
var LANE_BACKEND_KEYS = { bedrock: 'authModeBedrock', vertex: 'authModeVertex', endpoint: 'authModeEndpoint' };
function laneEngineChip(laneEngines, firingId) {
  var own = Object.prototype.hasOwnProperty;
  var cut = firingId ? firingId.lastIndexOf(':firing-') : -1;
  var lane = cut > 0 && laneEngines && own.call(laneEngines, firingId.slice(0, cut)) ? laneEngines[firingId.slice(0, cut)] : null;
  if (!lane || !own.call(LANE_ENGINE_KEYS, lane.engine)) return null;
  // ADR 0012's census: each key reaches tr() in a variable, never as a bracket
  // lookup composed inline, so the scan reads the key maps' literals above and
  // keeps their English in core. Two inline lookups here reverted this chip twice.
  var engineKey = LANE_ENGINE_KEYS[lane.engine];
  var backendKey = own.call(LANE_BACKEND_KEYS, lane.backend) ? LANE_BACKEND_KEYS[lane.backend] : null;
  var engine = tr(engineKey);
  var backend = lane.backendHost || (backendKey ? tr(backendKey) : '');
  var text = backend ? tr('laneEngineChip', { engine: engine, backend: backend }) : engine;
  var chip = tipChip(text, tr('laneEngineTip'), tr('laneEngineAria', text), 'live-engine');
  chip.setAttribute('data-i18n-tip', 'laneEngineTip');
  chip.setAttribute('data-i18n-aria-template', 'laneEngineAria');
  chip.setAttribute('data-i18n-name', text);
  return chip;
}
function liveWorkerCard(c) {
  var lives = liveFirings(c);
  if (lives.length > 1) return laneGridCard(lives, c.id, c.laneEngines);
  var live = liveFiring(c);
  if (!live) return null;
  var wrap = el('div', 'live-worker');
  wrap.id = laneAnchorId(c.id, live.callsign);
  wrap.setAttribute('tabindex', '-1');
  var head = el('div', 'live-worker-head');
  var dot = el('span', 'live-dot');
  dot.setAttribute('aria-hidden', 'true');
  head.appendChild(dot);
  // i18n (board web-msnsndki-dz3vn1): the card's own lines are tagged for
  // translateDom()'s sweeps — [data-i18n] text, [data-i18n-tip] tips, and
  // {name} templates ([data-i18n-template]/[data-i18n-aria-template] with the
  // live value in data-i18n-name) for every line wrapping a phase name, task
  // title, or count label, each painted via tr() at build so a saved locale
  // renders right first time and a mid-session switch flips it in place.
  // The phase pill's data-tip (shared OFFICE_TIPS) and the callsign/model
  // chips built by liveWorkerHeadMeta stay English for now; the fixation
  // chip below now speaks Hebrew too.
  var liveLabel = el('span', 'live-worker-label', 'live — firing in progress');
  liveLabel.setAttribute('data-i18n', 'liveLabel');
  head.appendChild(liveLabel);
  var headMeta = liveWorkerHeadMeta(live.callsign, live.model);
  head.appendChild(tipChip(
    live.callsign,
    headMeta.callsign.tip,
    headMeta.callsign.ariaLabel,
    'live-callsign'
  ));
  head.appendChild(livePhasePill(live.phase));
  if (headMeta.model) {
    head.appendChild(tipChip(
      live.model,
      headMeta.model.tip,
      headMeta.model.ariaLabel,
      'chip-model live-model'
    ));
  }
  var engineChip = laneEngineChip(c.laneEngines, live.firingId);
  if (engineChip) head.appendChild(engineChip);
  if (live.orientFixation) {
    var fixationMeta = orientFixationChipMeta(live.turnsSeen);
    var fixationChip = tipChip(
      'no edit yet',
      fixationMeta.tip,
      fixationMeta.ariaLabel,
      'chip-anomaly live-orient-fixation',
      'triangle-alert'
    );
    // i18n (board web-msnsndki-dz3vn1): tip and aria-label are two distinct
    // sentences, so they need their own template pair (can't share one key
    // like consoleLinesAria's identical tip/aria text) — the singular vs
    // plural key is chosen here by turnsSeen, {n} riding data-i18n-args.
    var fixationKey = live.turnsSeen === 1 ? 'Singular' : 'Plural';
    fixationChip.setAttribute('data-i18n-tip-template', 'orientFixationTip' + fixationKey);
    fixationChip.setAttribute('data-i18n-aria-template', 'orientFixationAria' + fixationKey);
    fixationChip.setAttribute('data-i18n-args', JSON.stringify({ n: live.turnsSeen }));
    head.appendChild(fixationChip);
  }
  wrap.appendChild(head);
  var narratorEl = el('p', 'live-worker-narrator', live.narrator);
  narratorEl.setAttribute('tabindex', '0');
  narratorEl.setAttribute(
    'data-tip',
    "AUTOPILOT's own one-sentence summary of its most recent action this firing",
  );
  narratorEl.setAttribute('data-i18n-tip', 'liveNarratorTip');
  narratorEl.setAttribute('aria-label', live.narrator);
  wrap.appendChild(narratorEl);
  if (live.focusTask) {
    // Epic 0025 slice 2 (icons, shell.ts lane, board web-mtzpcw6f-26443t): a
    // leading target icon replaces the 🎯 glyph the STRINGS template used to
    // bake into the text — translateDom()'s [data-i18n-template] sweep
    // (features/locale.ts's setSweptText()) keeps this icon in place across
    // a locale switch instead of overwriting the whole line's textContent.
    var focusTaskEl = el('p', 'live-worker-line');
    focusTaskEl.appendChild(iconEl('target'));
    focusTaskEl.appendChild(document.createTextNode(tr('liveFocusTask', live.focusTask)));
    focusTaskEl.setAttribute('tabindex', '0');
    focusTaskEl.setAttribute('data-i18n-template', 'liveFocusTask');
    focusTaskEl.setAttribute('data-i18n-aria-template', 'liveFocusTask');
    focusTaskEl.setAttribute('data-i18n-name', live.focusTask);
    focusTaskEl.setAttribute('data-tip', 'The board task this firing is explicitly working on');
    focusTaskEl.setAttribute('data-i18n-tip', 'liveFocusTaskTip');
    focusTaskEl.setAttribute('aria-label', focusTaskEl.textContent);
    wrap.appendChild(focusTaskEl);
  } else if (live.probableTask) {
    var probableTaskEl = el(
      'p',
      'live-worker-line live-worker-guess',
      tr('liveProbableTask', live.probableTask),
    );
    probableTaskEl.setAttribute('tabindex', '0');
    probableTaskEl.setAttribute('data-i18n-template', 'liveProbableTask');
    probableTaskEl.setAttribute('data-i18n-aria-template', 'liveProbableTask');
    probableTaskEl.setAttribute('data-i18n-name', live.probableTask);
    probableTaskEl.setAttribute(
      'data-tip',
      "AUTOPILOT's best guess at the task this firing is working on, inferred from the " +
        'board queue — not a confirmed link',
    );
    probableTaskEl.setAttribute('data-i18n-tip', 'liveProbableTaskTip');
    probableTaskEl.setAttribute('aria-label', probableTaskEl.textContent);
    wrap.appendChild(probableTaskEl);
  }
  var actionLine = el('p', 'live-worker-line');
  var toolSpan = el('span', 'act-tool act-' + (live.kind || 'other'), live.tool);
  toolSpan.setAttribute('tabindex', '0');
  // i18n (board web-msnsndki-dz3vn1): both tips are swept by translateDom()'s
  // [data-i18n-tip] pass. The "tool: "/"target: " aria prefixes wrap a live
  // value in their {name} slot, so each is painted via tr() when the card is
  // built AND tagged [data-i18n-aria-template]/[data-i18n-name] so the sweep
  // flips it in place on a mid-session locale switch.
  toolSpan.setAttribute('data-tip', 'the most recent tool call this firing made');
  toolSpan.setAttribute('data-i18n-tip', 'liveToolTip');
  toolSpan.setAttribute('aria-label', tr('liveToolAria', live.tool));
  toolSpan.setAttribute('data-i18n-aria-template', 'liveToolAria');
  toolSpan.setAttribute('data-i18n-name', live.tool);
  actionLine.appendChild(toolSpan);
  if (live.target) {
    var targetSpan = el('span', 'act-target', live.target);
    targetSpan.setAttribute('tabindex', '0');
    targetSpan.setAttribute('data-tip', 'the file, command, or target that tool call touched');
    targetSpan.setAttribute('data-i18n-tip', 'liveTargetTip');
    targetSpan.setAttribute('aria-label', tr('liveTargetAria', live.target));
    targetSpan.setAttribute('data-i18n-aria-template', 'liveTargetAria');
    targetSpan.setAttribute('data-i18n-name', live.target);
    actionLine.appendChild(targetSpan);
  }
  // Per-action elapsed (EPIC 0020 "the legible surface", slice 4): a four-
  // minute ritual and a stalled one used to render identically — only the
  // whole-firing elapsed counter existed, nothing timed THIS action. The
  // time itself is its name; what it times is the tip, set by the sweep.
  var actionElapsedEl = el('span', 'act-elapsed muted', fmtElapsed(live.currentActionAt));
  actionElapsedEl.setAttribute('data-elapsed-from', String(live.currentActionAt));
  actionElapsedEl.setAttribute('tabindex', '0');
  actionElapsedEl.setAttribute('data-i18n-tip', 'liveActionElapsedTip');
  actionLine.appendChild(actionElapsedEl);
  wrap.appendChild(actionLine);
  var countLabel = liveWorkerCountLabel(live.recentActions, live.recentActionsCapped);
  var countEl = el('p', 'muted live-worker-count', countLabel);
  countEl.setAttribute('tabindex', '0');
  countEl.setAttribute(
    'data-tip',
    live.recentActionsCapped
      ? 'The shared recent-activity window is entirely this firing — it may have taken more actions than are visible here'
      : 'Every action this live firing has taken, within the shared recent-activity window',
  );
  countEl.setAttribute(
    'data-i18n-tip',
    live.recentActionsCapped ? 'liveCountTipCapped' : 'liveCountTip',
  );
  countEl.setAttribute('aria-label', tr('liveCountAria', countLabel));
  countEl.setAttribute('data-i18n-aria-template', 'liveCountAria');
  countEl.setAttribute('data-i18n-name', countLabel);
  wrap.appendChild(countEl);
  var turnLabel = liveWorkerTurnLabel(live.startedAt, live.turnsSeen, fmtElapsed);
  var turnsEl = el('p', 'muted live-worker-turns', turnLabel);
  turnsEl.setAttribute('tabindex', '0');
  turnsEl.setAttribute(
    'data-tip',
    'An approximate turn count — adjacent tool calls collapse into one turn when they ' +
      'share the same model, token usage, and reasoning; the real cost is unknown until ' +
      'this firing lands',
  );
  turnsEl.setAttribute('data-i18n-tip', 'liveTurnsTip');
  turnsEl.setAttribute('aria-label', turnLabel);
  wrap.appendChild(turnsEl);
  // Per-firing PROGRESS (slice of web-msnt5ccp-9bx2ix): elapsed vs. this
  // project's own average firing duration — silent with no history yet
  // (a fresh project has nothing honest to compare against). Capped at 100%
  // visually; a real overrun is called out in the label instead of clipping.
  // The percent/label math itself is liveProgressOf (above); this function
  // stays the DOM-writing half, same split flight-progress's DOM-building
  // half uses.
  if (live.avgFiringDurationMs) {
    var progress = liveProgressOf(live.startedAt, live.avgFiringDurationMs, fmtElapsed, fmtDuration);
    var progressLabel = el('p', 'muted live-worker-progress-label', progress.label);
    progressLabel.setAttribute('tabindex', '0');
    progressLabel.setAttribute(
      'data-tip',
      'Elapsed time for this firing against the average duration of past firings on this project',
    );
    progressLabel.setAttribute('data-i18n-tip', 'liveProgressTip');
    progressLabel.setAttribute('aria-label', progress.label);
    wrap.appendChild(progressLabel);
    var progressBar = el('div', 'live-progress' + (progress.isOver ? ' live-progress-over' : ''));
    progressBar.setAttribute('role', 'progressbar');
    progressBar.setAttribute('tabindex', '0');
    progressBar.setAttribute('aria-valuemin', '0');
    progressBar.setAttribute('aria-valuemax', '100');
    progressBar.setAttribute('aria-valuenow', String(progress.pctCapped));
    progressBar.setAttribute('aria-label', progress.label);
    progressBar.setAttribute(
      'data-tip',
      'Elapsed time for this firing against the average duration of past firings on this project',
    );
    progressBar.setAttribute('data-i18n-tip', 'liveProgressTip');
    var progressFill = el('div', 'live-progress-fill');
    progressFill.style.transform = 'scaleX(' + progress.pctCapped / 100 + ')';
    progressBar.appendChild(progressFill);
    wrap.appendChild(progressBar);
  }
  // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): every
  // explained line above — callsign/phase/model/fixation chips, narrator,
  // task line, tool + target, count, turns, progress label AND bar — used to
  // be its own Tab stop: up to a dozen per flying card, repeated on every
  // flying fleet card and again on the project page. Only the first line (in
  // DOM order) is now a Tab stop; wireRoving() below moves it with Left/
  // Right/Home/End and follows mouse/programmatic focus, scoped to THIS
  // card so End on one flying project never jumps into the next. Seeded
  // after assembly, like the flight-log rows: which line is first depends on
  // the optional model/fixation chips, so it's only knowable here.
  seedRoving(wrap, '[tabindex]');
  return wrap;
}
wireRoving('.live-worker [tabindex]', '.live-worker');
// EPIC 0018 "calm cockpit" slice 2: a COMPACT per-lane card — callsign, phase,
// model, current task, last action, elapsed — deliberately a smaller subset of
// liveWorkerCard's fields (no narrator, no fixation chip, no progress bar) so a
// squadron of lanes reads at a glance instead of repeating that card's full
// detail N times. Reuses the exact same i18n'd helpers (liveWorkerHeadMeta,
// tr(), OFFICE_TIPS) liveWorkerCard already uses, so it needs no new STRINGS
// keys and can't drift from their translations.
function laneCard(live, projectId, laneEngines) {
  var wrap = el('div', 'lane-card');
  wrap.id = laneAnchorId(projectId, live.callsign);
  wrap.setAttribute('tabindex', '-1');
  var head = el('div', 'live-worker-head');
  var headMeta = liveWorkerHeadMeta(live.callsign, live.model);
  head.appendChild(tipChip(
    live.callsign,
    headMeta.callsign.tip,
    headMeta.callsign.ariaLabel,
    'live-callsign'
  ));
  head.appendChild(livePhasePill(live.phase));
  if (headMeta.model) {
    head.appendChild(tipChip(
      live.model,
      headMeta.model.tip,
      headMeta.model.ariaLabel,
      'chip-model live-model'
    ));
  }
  var engineChip = laneEngineChip(laneEngines, live.firingId);
  if (engineChip) head.appendChild(engineChip);
  wrap.appendChild(head);
  var taskKey = live.focusTask ? 'liveFocusTask' : (live.probableTask ? 'liveProbableTask' : null);
  if (taskKey) {
    var taskName = live.focusTask || live.probableTask;
    var taskEl = el(
      'p',
      'live-worker-line' + (taskKey === 'liveProbableTask' ? ' live-worker-guess' : ''),
      tr(taskKey, taskName),
    );
    // Epic 0025 slice 3: a confirmed focus leads with the same target icon as
    // liveWorkerCard's line; setSweptText() keeps it across a locale switch.
    if (taskKey === 'liveFocusTask') taskEl.insertBefore(iconEl('target'), taskEl.firstChild);
    taskEl.setAttribute('tabindex', '0');
    taskEl.setAttribute('data-i18n-template', taskKey);
    taskEl.setAttribute('data-i18n-aria-template', taskKey);
    taskEl.setAttribute('data-i18n-name', taskName);
    taskEl.setAttribute('aria-label', taskEl.textContent);
    wrap.appendChild(taskEl);
  }
  var actionLine = el('p', 'live-worker-line');
  var toolSpan = el('span', 'act-tool act-' + (live.kind || 'other'), live.tool);
  toolSpan.setAttribute('tabindex', '0');
  toolSpan.setAttribute('data-tip', 'the most recent tool call this firing made');
  toolSpan.setAttribute('data-i18n-tip', 'liveToolTip');
  toolSpan.setAttribute('aria-label', tr('liveToolAria', live.tool));
  toolSpan.setAttribute('data-i18n-aria-template', 'liveToolAria');
  toolSpan.setAttribute('data-i18n-name', live.tool);
  actionLine.appendChild(toolSpan);
  if (live.target) {
    var targetSpan = el('span', 'act-target', live.target);
    targetSpan.setAttribute('tabindex', '0');
    targetSpan.setAttribute('data-tip', 'the file, command, or target that tool call touched');
    targetSpan.setAttribute('data-i18n-tip', 'liveTargetTip');
    targetSpan.setAttribute('aria-label', tr('liveTargetAria', live.target));
    targetSpan.setAttribute('data-i18n-aria-template', 'liveTargetAria');
    targetSpan.setAttribute('data-i18n-name', live.target);
    actionLine.appendChild(targetSpan);
  }
  wrap.appendChild(actionLine);
  var elapsedEl = el('p', 'muted live-worker-turns', fmtElapsed(live.startedAt));
  elapsedEl.setAttribute('data-elapsed-from', String(live.startedAt));
  elapsedEl.setAttribute('tabindex', '0');
  elapsedEl.setAttribute('data-tip', 'How long this lane has been running');
  elapsedEl.setAttribute('data-i18n-tip', 'liveElapsedTip');
  elapsedEl.setAttribute('aria-label', elapsedEl.textContent);
  wrap.appendChild(elapsedEl);
  seedRoving(wrap, '[tabindex]');
  return wrap;
}
// The many-lanes squadron board (board web-mtq03uzp-hubr6g): one laneCard()
// per still-live lane, newest first — matches liveFirings(c)'s own order,
// which already matches the masthead's #live-workers chip strip order
// (renderLiveWorkers below), so a lane's position here and in that strip stay
// in sync. STABILITY LAW (epic 0018): bounded by .lane-grid's own max-height
// scroll container (layout-css.ts) rather than letting a busy fleet's card
// grow the page underneath it.
function laneGridCard(lives, projectId, laneEngines) {
  var grid = el('div', 'lane-grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', tr('liveWorkers'));
  for (var i = 0; i < lives.length; i++) grid.appendChild(laneCard(lives[i], projectId, laneEngines));
  return grid;
}
wireRoving('.lane-card [tabindex]', '.lane-card');
// OFFICE_TIPS is generated FROM web/office-map.ts below (epic 0002 "shell
// decomposition", slice 2) — its real value via JSON.stringify(), not a
// hand-retyped copy. It can no longer drift apart. The rest of the agent
// office map (OFFICE_PHASES/OFFICE_LABELS/officeZoneX/officeTargetFor/
// officeEase/officeSatellitePos/officeTweenPos/officeSatellites/
// officeMapSection/prefersReducedMotion) moved to
// web/features/office-map.ts (SHELL HUB RELIEF, web-mt69bego-etc8te) —
// OFFICE_TIPS stays here instead because liveWorkerCard/renderStatTiles
// below and web/features/activity.ts's phaseRail also read it, not just
// officeMapSection.
var OFFICE_TIPS = ${JSON.stringify(OFFICE_TIPS)};
// fmtAgo/fmtElapsed/fmtDuration are generated FROM web/format.ts below (epic
// 0002 "shell decomposition", slice 2) — their real compiled source via
// .toString(), not a hand-retyped copy. They can no longer drift apart.
${sharedFmtAgo.toString()}
${sharedFmtElapsed.toString()}
${sharedFmtDuration.toString()}
// Status pills (project card header, task board rows) used to be plain,
// unexplained text — unlike every other chip/stat on the fleet card, which
// already carries the shared [data-tip] primitive. These maps back the same
// tabindex/data-tip/aria-label wiring stat() uses below. i18n (board
// web-msnsndki-dz3vn1): each entry names the STRINGS key of the status's
// label; its tip is that key + 'Tip' (statusPillMeta). The English text
// itself lives only in STRINGS.en now.
var PROJECT_STATUS_KEYS = {
  registered: 'projectStatusRegistered',
  flying: 'projectStatusFlying',
  paused: 'projectStatusPaused',
  hibernating: 'projectStatusHibernating',
  needs_you: 'projectStatusNeedsYou',
};
// The fleet card's leading status glyph (epic 0025 slice 3): the task row's
// circle family below, so flying reads like an in-progress task and needs
// you like a task awaiting your decision.
var PROJECT_STATUS_ICONS = {
  registered: 'circle',
  flying: 'circle-dot',
  paused: 'circle-pause',
  hibernating: 'moon',
  needs_you: 'circle-question-mark',
};
var TASK_STATUS_KEYS = {
  queued: 'taskStatusQueued',
  in_progress: 'taskStatusInProgress',
  done: 'taskStatusDone',
  needs_approval: 'taskStatusNeedsApproval',
  deferred: 'taskStatusDeferred',
};
// The task row's leading status glyph (epic 0026 row anatomy, epic 0025
// icons): drawn inside the pill, which already names the status.
var TASK_STATUS_ICONS = {
  queued: 'circle',
  in_progress: 'circle-dot',
  done: 'circle-check',
  needs_approval: 'circle-question-mark',
  deferred: 'circle-pause',
};
var TASK_SEVERITY_KEYS = {
  critical: 'taskSeverityCritical',
  high: 'taskSeverityHigh',
  medium: 'taskSeverityMedium',
  low: 'taskSeverityLow',
  none: 'taskSeverityNone',
};
var TASK_SOURCE_KEYS = {
  inbox: 'taskSourceInbox',
  repo: 'taskSourceRepo',
  backlog: 'taskSourceBacklog',
  chat: 'taskSourceChat',
  dashboard: 'taskSourceDashboard',
  self: 'taskSourceSelf',
  github: 'taskSourceGithub',
  none: 'taskSourceNone',
};
// statusPillMeta is generated FROM web/status-pill.ts below (epic 0002 "shell
// decomposition", slice 2, seventy-fourth cut) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedStatusPillMeta.toString()}
function statusPill(classPrefix, status, keys, icons) {
  var meta = statusPillMeta(status, keys, tr);
  var pill = el('span', classPrefix + status, meta.label);
  // setSweptText() (features/locale.ts) keeps a leading icon when a locale
  // switch rewrites the pill's word.
  if (icons[status]) pill.insertBefore(iconEl(icons[status]), pill.firstChild);
  if (meta.tip) {
    pill.setAttribute('tabindex', '0');
    // i18n: painted via tr() at build so a saved locale renders right first
    // time, and tagged for translateDom()'s sweeps so a mid-session switch
    // flips the label, the tip, AND the aria-label in place — the aria is the
    // shared statusAria template, whose {label}/{tip} slots the sweep fills
    // from this element's OWN data-i18n / data-i18n-tip keys rather than a
    // third hand-synced string per status.
    pill.setAttribute('data-i18n', meta.labelKey);
    pill.setAttribute('data-tip', meta.tip);
    pill.setAttribute('data-i18n-tip', meta.tipKey);
    pill.setAttribute('aria-label', meta.ariaLabel);
    pill.setAttribute('data-i18n-aria-template', 'statusAria');
  }
  return pill;
}
// anomalyChipMeta is generated FROM web/anomaly.ts below (epic 0002 "shell
// decomposition", slice 2, seventy-eighth cut) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedAnomalyChipMeta.toString()}
// guardDenialChipMeta is generated FROM web/anomaly.ts below (epic 0002
// "shell decomposition", slice 2, eighty-third cut) — its real compiled
// source via .toString(), not a hand-retyped copy. It can no longer drift
// apart.
${sharedGuardDenialChipMeta.toString()}
// commitReviewChipMeta: the same generated-from-web/anomaly.ts shape.
${sharedCommitReviewChipMeta.toString()}
// ANOMALY_LABELS and the popover key math are generated FROM web/anomaly.ts
// (JSON.stringify / .toString()), never a hand-retyped copy.
var ANOMALY_LABELS = ${JSON.stringify(SHARED_ANOMALY_LABELS)};
${sharedAnomalyKeySuffix.toString()}
${sharedAnomalyMeaningKeys.toString()}
// Epic 0025 slice 2 (icons, shell.ts lane): one of the 8 vendored stroke
// icons per anomaly kind — several kinds share an icon (four ⚠ variants all
// read triangle-alert; convergence-red/guard-verify-failed both read
// octagon-x, the closest stroke shape to the stop-sign emoji they replace);
// convergence-unverifiable has no dedicated glyph and falls back to
// triangle-alert (uncertain-result-as-warning reads closest to the ❓ it
// replaces).
var ANOMALY_ICONS = {
  'cost-spike': 'triangle-alert',
  'death-cluster': 'triangle-alert',
  'gate-fail-streak': 'triangle-alert',
  'ship-rate-drop': 'chart-line',
  'orient-drag': 'compass',
  'family-runaway': 'triangle-alert',
  'intent-collision': 'siren',
  'near-miss-recurring': 'bandage',
  'guard-denial': 'shield',
  'sync-back-refusal': 'repeat',
  'land-gate-alarm': 'siren',
  'convergence-red': 'octagon-x',
  'e2e-land-block': 'ban',
  'convergence-unverifiable': 'triangle-alert',
  'guard-verify-failed': 'octagon-x',
};
/** A needs-you chip for one detected anomaly (see read/anomalies.ts) — label
 *  names the rule, the hover/focus tip carries the evidence that fired it,
 *  and a PRESS opens what it means, what to do and the way to the project's
 *  Health list (operator, 2026-09-18:
 *  "every run has these odd chips and I don't know what they say or what
 *  I can do with them"). A <details> gives the toggle, the keyboard and
 *  the expanded/collapsed semantics for free; the summary IS the chip. */
function anomalyChip(a, pid) {
  var meta = anomalyChipMeta(a, ANOMALY_LABELS);
  var keys = anomalyMeaningKeys(a.kind);
  var pop = document.createElement('details');
  pop.className = 'chip-pop';
  var summary = document.createElement('summary');
  summary.className = 'chip chip-anomaly';
  summary.appendChild(iconEl(ANOMALY_ICONS[a.kind] || 'triangle-alert'));
  summary.appendChild(document.createTextNode(meta.label));
  summary.setAttribute('data-tip', meta.tip);
  summary.setAttribute('aria-label', meta.ariaLabel);
  pop.appendChild(summary);
  var body = el('div', 'chip-pop-body');
  body.appendChild(el('p', 'chip-pop-what', tr(keys.what)));
  var evidence = el('p', 'chip-pop-evidence');
  evidence.appendChild(el('span', 'chip-pop-k', tr('anomalyPopEvidence')));
  evidence.appendChild(document.createTextNode(' ' + meta.tip));
  body.appendChild(evidence);
  var action = el('p', 'chip-pop-action');
  action.appendChild(el('span', 'chip-pop-k', tr('anomalyPopAction')));
  action.appendChild(document.createTextNode(' ' + tr(keys.action)));
  body.appendChild(action);
  // The project's Health list (board ap-mui2h3rw-0) holds every issue with
  // its fix; from any chip it is one press away.
  var more = el('a', 'chip-pop-more', tr('anomalyPopHealth'));
  more.href = '/p/' + encodeURIComponent(pid) + '#health';
  body.appendChild(more);
  pop.appendChild(body);
  return pop;
}
// One open popover at a time, and none after a click elsewhere or Escape —
// the same close discipline the masthead popovers have.
document.addEventListener('click', function (e) {
  var open = document.querySelectorAll('details.chip-pop[open]');
  for (var i = 0; i < open.length; i++) {
    if (!open[i].contains(e.target)) open[i].open = false;
  }
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  var open = document.querySelectorAll('details.chip-pop[open]');
  for (var i = 0; i < open.length; i++) open[i].open = false;
});
// statTileAriaLabel is generated FROM web/stat-tiles.ts below (epic 0002
// "shell decomposition", slice 2, seventy-ninth cut) — its real compiled
// source via .toString(), not a hand-retyped copy. It can no longer drift
// apart. stat() had independently retyped this exact
// label + ': ' + value + ' — ' + tip formula — the same hand-sync
// duplication class the seventy-fifth cut fixed across doraSection/
// gateParallelSection/renderTotals/renderStatTiles, missed there since
// stat() is a fifth, lower-level call site those four route through
// rather than a peer of them.
${sharedStatTileAriaLabel.toString()}
function stat(value, label, tip) {
  var wrap = el('div', 'stat');
  wrap.appendChild(el('span', 'stat-n', String(value)));
  wrap.appendChild(el('span', 'stat-l', label));
  if (tip) {
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('data-tip', tip);
    wrap.setAttribute('aria-label', statTileAriaLabel([String(value), label, tip]));
  }
  return wrap;
}
// gaugeSegments is generated FROM web/gauge.ts below (epic 0002 "shell
// decomposition", slice 2) — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedGaugeSegments.toString()}
// gaugeSegmentMeta is generated FROM web/gauge.ts below (epic 0002 "shell
// decomposition", slice 2, sixty-sixth cut) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedGaugeSegmentMeta.toString()}
function gaugeBar(g) {
  var wrap = el('div', 'gauge');
  var segs = gaugeSegments(g);
  if (!segs.length) {
    var clear = el('span', 'seg seg-clear');
    clear.style.flex = '1';
    clear.setAttribute('tabindex', '0');
    clear.setAttribute('role', 'img');
    clear.setAttribute('data-tip', 'No open findings');
    clear.setAttribute('aria-label', 'No open findings');
    // The tip IS the accessible name, so one key rides both sweeps; the card
    // is rebuilt on every fleet tick and renderFleet()'s post-patch
    // translateDom() keeps a freshly built segment in the current locale.
    clear.setAttribute('data-i18n-tip', 'gaugeClearTip');
    clear.setAttribute('data-i18n-aria', 'gaugeClearTip');
    wrap.appendChild(clear);
    return wrap;
  }
  for (var i = 0; i < segs.length; i++) {
    var seg = el('span', 'seg seg-' + segs[i].kind);
    seg.style.flex = String(segs[i].count);
    // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): only the
    // first segment is a Tab stop — every fleet-card gauge used to add one Tab
    // stop per severity bucket (critical/high/medium/low), so a bigger fleet
    // grid meant a longer keyboard trap before a user ever reached the next
    // card. The keydown/focusin handlers below move the single stop.
    seg.setAttribute('tabindex', i === 0 ? '0' : '-1');
    seg.setAttribute('role', 'img');
    var segMeta = gaugeSegmentMeta(segs[i]);
    seg.setAttribute('data-tip', segMeta.tip);
    seg.setAttribute('aria-label', segMeta.ariaLabel);
    wrap.appendChild(seg);
  }
  return wrap;
}
// Roving-tabindex keyboard support for the findings-gauge segments built
// above (.card-gauge .gauge .seg), via the shared wireRoving() helper
// (hoisted function declaration, defined alongside the langbar group below).
// MANY gauges exist at once (one per fleet card), which wireRoving handles by
// keeping state in each group's own tabindex attributes rather than a shared
// module-level index — this group used to hand-copy those ~15 lines, the
// exact duplication that pushed the core bundle over its raw budget when the
// D1 roving lanes merged.
wireRoving('.gauge .seg', '.gauge');
// Roving-tabindex keyboard support for the gauge label's two spans (findings
// count + last-activity timestamp) built in cardGauge below.
wireRoving('.gauge-label [tabindex]', '.gauge-label');
function cardHead(c) {
  var head = el('div', 'card-head');
  var title = el('h2', 'card-title');
  var titleLink = document.createElement('a');
  titleLink.href = '/p/' + encodeURIComponent(c.id);
  titleLink.className = 'card-link';
  titleLink.textContent = c.name;
  title.appendChild(titleLink);
  head.appendChild(title);
  var badges = el('div', 'card-head-badges');
  badges.appendChild(statusPill('pill pill-', c.status, PROJECT_STATUS_KEYS, PROJECT_STATUS_ICONS));
  if (c.anomalies) {
    for (var ai = 0; ai < c.anomalies.length; ai++) badges.appendChild(anomalyChip(c.anomalies[ai], c.id));
  }
  if (c.soulReviewed === false) badges.appendChild(soulReviewBtn(c.id));
  head.appendChild(badges);
  return head;
}
// The SOUL evolution loop's "unreviewed" surface (B5 closure): a project's
// (possibly LLM-generated) starter SOUL starts unratified — this button is
// the operator's one-click way to say "I've read it" (POST handler below).
function soulReviewBtn(projectId) {
  var tip = "This project's starter SOUL prompt was auto-generated and has not been reviewed by you yet — click to mark it reviewed";
  var btn = el('button', 'soul-review-btn');
  // Epic 0025 (board web-mtywp7zq-55f3o9): the evolution panel's dna icon
  // replaces the baked-in ◐ glyph, as on the proposal summaries below —
  // setSweptText() (features/locale.ts) keeps it across a locale switch.
  btn.appendChild(iconEl('dna'));
  btn.appendChild(document.createTextNode('SOUL unreviewed'));
  btn.setAttribute('type', 'button');
  btn.setAttribute('data-i18n', 'soulUnreviewed');
  btn.setAttribute('data-soul-review', projectId);
  btn.setAttribute('data-tip', tip);
  // D1 ATTRIBUTE PAYLOAD (epic 0015, board web-mtd1wmqc-v7h6cq): the button's
  // own "SOUL unreviewed" text already gives it a short accessible name —
  // an aria-label here would override that name with the full tip sentence
  // AND duplicate data-tip verbatim. The tip instead rides aria-describedby
  // into a visually-hidden sibling span, appended AFTER the button (not
  // inside it, where a button's accessible name absorbs descendant text).
  var descId = 'soul-review-desc-' + projectId;
  btn.setAttribute('aria-describedby', descId);
  var desc = el('span', 'sr-only', tip);
  desc.id = descId;
  var frag = document.createDocumentFragment();
  frag.appendChild(btn);
  frag.appendChild(desc);
  return frag;
}
// cardMetaItems is generated FROM web/stat-tiles.ts below (epic 0002 "shell
// decomposition", slice 2, sixty-first cut) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedCardMetaItems.toString()}
function cardMeta(c) {
  var meta = el('div', 'card-meta');
  var items = cardMetaItems(c, fmtBytes);
  for (var i = 0; i < items.length; i++) meta.appendChild(tipChip(items[i][0], items[i][1], items[i][2]));
  // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): the
  // language/file-count/size chips used to be three Tab stops per card, part
  // of the 23.0 stops/added-card the 2026-09-03 row-axis measurement still
  // counted. Only the first chip is a Tab stop now; wireRoving below moves it.
  seedRoving(meta, '.chip');
  return meta;
}
// cardStatItems is generated FROM web/stat-tiles.ts below (epic 0002 "shell
// decomposition", slice 2, thirty-fifth cut) — its real compiled source via
// .toString(), not a hand-retyped copy. They can no longer drift apart.
${sharedCardStatItems.toString()}
function cardStats(c) {
  var stats = el('div', 'card-stats');
  // #16: labels and tips in the active locale (tr is locale.ts's, core).
  var items = cardStatItems(c, tr);
  for (var i = 0; i < items.length; i++) stats.appendChild(stat(items[i][0], items[i][1], items[i][2]));
  // Same roving fix as cardMeta above for the firings/shipped/ship-rate (and
  // optional recent-form) tiles — one Tab stop per row, not one per tile.
  // Seeded on '[tabindex]' rather than '.stat' because stat() only makes a
  // tile focusable when it carries a tip, so "first tile" and "first
  // focusable tile" are not guaranteed to be the same element.
  seedRoving(stats, '.stat[tabindex]');
  return stats;
}
// cardGaugeLabels is generated FROM web/gauge.ts below (epic 0002 "shell
// decomposition", slice 2, forty-seventh cut) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedCardGaugeLabels.toString()}
function cardGauge(c) {
  var gwrap = el('div', 'card-gauge');
  var glabel = el('div', 'gauge-label');
  var labels = cardGaugeLabels(c, fmtAgo);
  var findingsText = labels.findingsText;
  var findingsEl = el('span', null, findingsText);
  findingsEl.setAttribute('tabindex', '0');
  // i18n (board web-msnsndki-dz3vn1): both tips are swept by translateDom()'s
  // [data-i18n-tip] pass, so a locale switch flips them in place. The
  // activity span's aria prefix carries the live timestamp in its {name}
  // slot, so it is painted via tr() when this section is built AND tagged
  // [data-i18n-aria-template]/[data-i18n-name] so the sweep flips it in
  // place on a mid-session switch too (it used to wait for the next rebuild).
  findingsEl.setAttribute('data-tip', 'Unresolved review findings for this project — see the breakdown below');
  findingsEl.setAttribute('data-i18n-tip', 'cardFindingsTip');
  findingsEl.setAttribute('aria-label', findingsText);
  glabel.appendChild(findingsEl);
  var activityText = labels.activityText;
  var activityEl = el('span', 'muted', activityText);
  activityEl.setAttribute('tabindex', '0');
  activityEl.setAttribute('data-tip', 'When this project last had any activity');
  activityEl.setAttribute('data-i18n-tip', 'cardActivityTip');
  activityEl.setAttribute('aria-label', tr('cardActivityAria', activityText));
  activityEl.setAttribute('data-i18n-aria-template', 'cardActivityAria');
  activityEl.setAttribute('data-i18n-name', activityText);
  glabel.appendChild(activityEl);
  // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): the
  // findings count and last-activity timestamp used to each be their own Tab
  // stop — the remaining per-item stop flagged when the stat-tile family fix
  // shipped. Only the first is a Tab stop now; wireRoving() below moves it.
  seedRoving(glabel, '[tabindex]');
  gwrap.appendChild(glabel);
  gwrap.appendChild(gaugeBar(c.gauge));
  return gwrap;
}
// cardRemoveTip/cardRemoveAriaLabel are generated FROM web/card-actions.ts
// below (epic 0002 "shell decomposition", slice 2, seventy-first cut) —
// their real compiled source via .toString(), not a hand-retyped copy. They
// can no longer drift apart.
${sharedCardRemoveTip.toString()}
${sharedCardRemoveAriaLabel.toString()}
function cardActions(c) {
  var actions = el('div', 'card-actions');
  if (c.soulProposed) actions.appendChild(soulProposalPanel(c.id, c.soulProposed));
  if (c.soulPrevious) actions.appendChild(soulUnratifyChip(c.id));
  actions.appendChild(soulEditorPanel(c.id, c.soul));
  // Epic 0025: leads with the task row delete's trash-2, decorative beside
  // the words; the click below swaps its busy label through setTaggedLabel().
  var rm = el('button', 'card-remove');
  rm.appendChild(iconEl('trash-2'));
  rm.appendChild(document.createTextNode(tr('removeCard')));
  rm.setAttribute('type', 'button');
  rm.setAttribute('data-i18n', 'removeCard');
  rm.setAttribute('data-remove', c.id);
  rm.setAttribute('data-name', c.name);
  rm.setAttribute('data-tip', cardRemoveTip(c.name));
  // D1 ATTRIBUTE PAYLOAD (epic 0015, web-mtd1wmqc-v7h6cq): aria-label stops
  // duplicating the tip's full sentence — see cardRemoveAriaLabel.
  rm.setAttribute('aria-label', cardRemoveAriaLabel(c.name));
  actions.appendChild(rm);
  return actions;
}
// The SOUL evolution loop's "proposed" surface (B5 closure): a post-flight
// step may PROPOSE a SOUL amendment (packages/store's soul_proposed column,
// never applied automatically) — this disclosure lets the operator read the
// pending text before ratifying (replaces the live SOUL) or dismissing
// (discards it, live SOUL untouched) it. <details> keeps the text out of the
// way until opened, with zero focus-trap/modal complexity. Epic 0025: ratify
// and dismiss lead with the vendored check and x icons where their labels
// once baked in ✓/✗; setSweptText() keeps each icon across a locale switch.
function soulProposalPanel(projectId, proposedText) {
  var details = el('details', 'soul-proposal');
  var summaryEl = el('summary', 'soul-proposal-summary');
  summaryEl.appendChild(iconEl('dna'));
  summaryEl.appendChild(document.createTextNode('SOUL proposal pending — review'));
  summaryEl.setAttribute('data-i18n', 'soulProposalSummary');
  details.appendChild(summaryEl);
  details.appendChild(el('pre', 'soul-proposal-text', proposedText));
  var row = el('div', 'soul-proposal-row');
  var ratifyTip = "Replace this project's live SOUL prompt with the proposed text above — undoable afterward with un-ratify";
  var ratifyBtn = el('button', 'soul-ratify-btn');
  ratifyBtn.appendChild(iconEl('check'));
  ratifyBtn.appendChild(document.createTextNode(tr('soulRatify')));
  ratifyBtn.setAttribute('type', 'button');
  ratifyBtn.setAttribute('data-i18n', 'soulRatify');
  ratifyBtn.setAttribute('data-soul-ratify', projectId);
  ratifyBtn.setAttribute('data-tip', ratifyTip);
  ratifyBtn.setAttribute('aria-label', ratifyTip);
  row.appendChild(ratifyBtn);
  var dismissTip = 'Discard this proposed SOUL amendment — the live SOUL prompt is unchanged';
  var dismissBtn = el('button', 'soul-dismiss-btn');
  dismissBtn.appendChild(iconEl('x'));
  dismissBtn.appendChild(document.createTextNode(tr('soulDismiss')));
  dismissBtn.setAttribute('type', 'button');
  dismissBtn.setAttribute('data-i18n', 'soulDismiss');
  dismissBtn.setAttribute('data-soul-dismiss', projectId);
  dismissBtn.setAttribute('data-tip', dismissTip);
  dismissBtn.setAttribute('aria-label', dismissTip);
  row.appendChild(dismissBtn);
  details.appendChild(row);
  return details;
}
// The SOUL evolution loop's "undo" surface (board web-mswqemor-ab3jsu) —
// ratify used to overwrite the live SOUL with no way back short of a manual
// SQL edit (the incident that opened this item: an operator ratified by
// mistake and had the flag "restored by hand"). Shown exactly as long as the
// store has a soul_previous snapshot to restore (cleared by the next ratify
// or by using this chip); POST handler below. Epic 0025: a leading undo-2
// icon replaces the baked-in ↺ glyph; setSweptText() keeps it across a
// locale switch, and the click handler never rewrites the label.
function soulUnratifyChip(projectId) {
  var wrap = el('div', 'soul-unratify-row');
  var tip = "Undo the last SOUL ratification — restores this project's SOUL text to what it was before";
  var btn = el('button', 'soul-unratify-btn');
  btn.appendChild(iconEl('undo-2'));
  btn.appendChild(document.createTextNode('un-ratify'));
  btn.setAttribute('type', 'button');
  btn.setAttribute('data-i18n', 'soulUnratify');
  btn.setAttribute('data-soul-unratify', projectId);
  btn.setAttribute('data-tip', tip);
  btn.setAttribute('aria-label', tip);
  wrap.appendChild(btn);
  return wrap;
}
// FLEET WISDOM (board web-msnt26xe-pc4pzp): the fleet-wide pending wisdom
// amendment's review surface — the fleet-scoped counterpart to
// soulProposalPanel above (same disclosure shape, same CSS), minus the
// project id: there is exactly one pending proposal for the whole fleet.
// Mined post-flight (flight/fleet-wisdom-mining.ts), never applied
// automatically — this banner is where the operator ratifies or dismisses.
function fleetWisdomPanel(proposedText, wisdomKind) {
  var details = el('details', 'soul-proposal fleet-wisdom-panel');
  var summaryText = wisdomKind
    ? 'Fleet wisdom proposal pending (' + wisdomKind + ') — review'
    : 'Fleet wisdom proposal pending — review';
  var summaryEl = el('summary', 'soul-proposal-summary');
  summaryEl.appendChild(iconEl('dna'));
  summaryEl.appendChild(document.createTextNode(summaryText));
  details.appendChild(summaryEl);
  details.appendChild(el('pre', 'soul-proposal-text fleet-wisdom-text', proposedText));
  var row = el('div', 'soul-proposal-row');
  var ratifyTip = "Apply this amendment as the live fleet-wide wisdom — every project's next firing carries it";
  var ratifyBtn = el('button', 'soul-ratify-btn');
  ratifyBtn.appendChild(iconEl('check'));
  ratifyBtn.appendChild(document.createTextNode(tr('soulRatify')));
  ratifyBtn.setAttribute('type', 'button');
  ratifyBtn.setAttribute('data-i18n', 'soulRatify');
  ratifyBtn.setAttribute('data-fleet-wisdom-ratify', '');
  ratifyBtn.setAttribute('data-tip', ratifyTip);
  ratifyBtn.setAttribute('aria-label', ratifyTip);
  row.appendChild(ratifyBtn);
  var dismissTip = 'Discard this proposed fleet wisdom — the live shared wisdom is unchanged';
  var dismissBtn = el('button', 'soul-dismiss-btn');
  dismissBtn.appendChild(iconEl('x'));
  dismissBtn.appendChild(document.createTextNode(tr('soulDismiss')));
  dismissBtn.setAttribute('type', 'button');
  dismissBtn.setAttribute('data-i18n', 'soulDismiss');
  dismissBtn.setAttribute('data-fleet-wisdom-dismiss', '');
  dismissBtn.setAttribute('data-tip', dismissTip);
  dismissBtn.setAttribute('aria-label', dismissTip);
  row.appendChild(dismissBtn);
  details.appendChild(row);
  return details;
}
// wisdomProposed is deliberately NOT part of fleetStateSig (fleet-view.ts),
// so the banner does its own cheap dirty check — DOM identity (an open
// <details>, a focused button) survives ticks where the text is unchanged.
var lastFleetWisdomProposed = null;
function renderFleetWisdom(state) {
  var host = document.getElementById('fleet-wisdom');
  if (!host) return;
  var text = state.wisdomProposed || null;
  if (text === lastFleetWisdomProposed) return;
  lastFleetWisdomProposed = text;
  host.replaceChildren();
  if (!text) { host.hidden = true; return; }
  host.hidden = false;
  host.appendChild(fleetWisdomPanel(text, state.wisdomKind || null));
}
// The SOUL evolution loop's "editor" surface — the remaining half of board
// web-mswqemor-ab3jsu after confirm-before-ratify and the un-ratify chip
// above: a way to VIEW a project's current live SOUL text and PROPOSE a
// hand-written edit, without waiting for an automated post-flight mining
// step. Submitting lands in the exact same soul_proposed pending slot (and
// ratify/dismiss/confirm flow, POST handler below) a mined proposal already
// goes through — this never overwrites the live SOUL directly. <details>
// keeps the full text out of the way until opened, same as soulProposalPanel
// above. Always rendered, even with no SOUL text yet (empty textarea) — the
// entry point itself must always be findable. Locked by default (board
// ap-muo35gzl-2, MASTER-PLAN §5.4 "locked by default; unlock to edit"): the
// text renders read-only and Propose edit disabled until the aria-pressed
// unlock toggle is pressed; pressing it again re-locks.
function soulEditorPanel(projectId, soulText) {
  var details = el('details', 'soul-editor');
  var summary = el('summary', 'soul-editor-summary');
  // Epic 0025 continuation (board web-mtywp7zq-55f3o9): a leading pencil icon
  // replaces the baked-in ✎ glyph — setSweptText() (features/locale.ts) keeps
  // this icon in place across a locale switch instead of overwriting the
  // whole element's textContent.
  summary.appendChild(iconEl('pencil'));
  summary.appendChild(document.createTextNode('view/edit SOUL'));
  summary.setAttribute('data-i18n', 'soulEditorSummary');
  details.appendChild(summary);
  var form = document.createElement('form');
  form.className = 'soul-editor-form';
  form.setAttribute('data-soul-edit', projectId);
  var textareaId = 'soul-editor-text-' + projectId;
  var label = el('label', null, "This project's live SOUL text — edit and propose a change");
  label.setAttribute('for', textareaId);
  label.setAttribute('data-i18n', 'soulEditorLabel');
  var textarea = document.createElement('textarea');
  textarea.id = textareaId;
  textarea.name = 'text';
  textarea.rows = 8;
  textarea.value = soulText || '';
  textarea.readOnly = true;
  // The per-project overrides (FLEET_WISDOM_OPT_OUT_LINE in
  // flight/fleet-wisdom-mining.ts, ATTRIBUTION_OPT_OUT_LINE in
  // flight/attribution.ts, SUBAGENTS_OPT_OUT_LINE, INTERNET_OPT_OUT_LINE,
  // TURN_CAP_LINE_PREFIX, BUDGET_CAP_LINE_PREFIX and MODEL_PIN_LINE_PREFIX in
  // packages/engine config.ts) are SOUL lines, so they are named right where
  // they are written — and read out with the text they describe.
  var hint = el('p', 'soul-editor-hint', 'Per-project override: add the line “Fleet wisdom: off” to keep shared fleet wisdom out of this project’s firings.');
  hint.id = 'soul-editor-hint-' + projectId;
  hint.setAttribute('data-i18n', 'soulEditorWisdomHint');
  var attributionHint = el('p', 'soul-editor-hint', 'Add the line “Attribution: off” to leave the Assisted-by: credit trailer off this project’s commits.');
  attributionHint.id = 'soul-editor-attribution-hint-' + projectId;
  attributionHint.setAttribute('data-i18n', 'soulEditorAttributionHint');
  var subagentsHint = el('p', 'soul-editor-hint', 'Add the line “Subagents: off” to keep this project’s firings from delegating work to subagents.');
  subagentsHint.id = 'soul-editor-subagents-hint-' + projectId;
  subagentsHint.setAttribute('data-i18n', 'soulEditorSubagentsHint');
  var internetHint = el('p', 'soul-editor-hint', 'Add the line “Internet: off” to keep this project’s firings off the open internet (no WebSearch or WebFetch).');
  internetHint.id = 'soul-editor-internet-hint-' + projectId;
  internetHint.setAttribute('data-i18n', 'soulEditorInternetHint');
  var turnsHint = el('p', 'soul-editor-hint', 'Add a line “Turns: 60” to cap this project’s firings at that many turns, under the fleet-wide ceiling — a number above the ceiling leaves it in force.');
  turnsHint.id = 'soul-editor-turns-hint-' + projectId;
  turnsHint.setAttribute('data-i18n', 'soulEditorTurnsHint');
  var budgetHint = el('p', 'soul-editor-hint', 'Add a line “Budget: $5” to cap what each of this project’s firings may spend, under the fleet-wide per-firing budget — an amount above it leaves the fleet figure in force.');
  budgetHint.id = 'soul-editor-budget-hint-' + projectId;
  budgetHint.setAttribute('data-i18n', 'soulEditorBudgetHint');
  var modelHint = el('p', 'soul-editor-hint', 'Add a line “Model: sonnet” to fly every one of this project’s firings on that model in place of the fleet’s routing — a family alias or a full model id, as the CLI spells it; a model set flight-wide at launch still wins.');
  modelHint.id = 'soul-editor-model-hint-' + projectId;
  modelHint.setAttribute('data-i18n', 'soulEditorModelHint');
  textarea.setAttribute(
    'aria-describedby',
    hint.id + ' ' + attributionHint.id + ' ' + subagentsHint.id + ' ' + internetHint.id + ' ' + turnsHint.id + ' ' + budgetHint.id + ' ' + modelHint.id,
  );
  var unlock = el('button', 'soul-editor-unlock');
  unlock.appendChild(iconEl('lock'));
  unlock.appendChild(document.createTextNode('Unlock to edit'));
  unlock.setAttribute('data-i18n', 'soulEditorUnlock');
  unlock.setAttribute('type', 'button');
  unlock.setAttribute('aria-pressed', 'false');
  unlock.setAttribute('aria-controls', textareaId);
  unlock.setAttribute('data-soul-unlock', projectId);
  // data-tip only, no aria-label: the visible (translated) text stays the
  // accessible name.
  unlock.setAttribute('data-tip', 'The live SOUL is locked against accidental edits — unlock it to write a proposed change');
  // Epic 0025: leads with the pencil its summary draws, beside the unlock
  // toggle's lock.
  var btn = el('button', null, 'Propose edit');
  btn.prepend(iconEl('pencil'));
  btn.setAttribute('data-i18n', 'soulEditorSubmit');
  btn.setAttribute('type', 'submit');
  btn.disabled = true;
  var tip = 'Propose this text as the new live SOUL prompt — it only takes effect once you ratify it, same as an automated proposal';
  btn.setAttribute('data-tip', tip);
  form.appendChild(label);
  form.appendChild(textarea);
  form.appendChild(hint);
  form.appendChild(attributionHint);
  form.appendChild(subagentsHint);
  form.appendChild(internetHint);
  form.appendChild(turnsHint);
  form.appendChild(budgetHint);
  form.appendChild(modelHint);
  var row = el('div', 'soul-editor-row');
  row.appendChild(unlock);
  row.appendChild(btn);
  form.appendChild(row);
  details.appendChild(form);
  var status = el('p', 'sr-only');
  status.setAttribute('aria-live', 'polite');
  status.id = 'soul-editor-status-' + projectId;
  details.appendChild(status);
  return details;
}
// Insert/remove/replace a fixed, ordered set of optional child sections in
// place — a section whose node reference is unchanged between prev and
// next (see cardSectionSigs/detailSectionSigs) is never touched, so any
// focus, scroll position, or text selection inside it survives a patch.
// prev/next are { key: Node-or-null } maps.
function patchSections(container, order, prev, next) {
  var cursor = null;
  for (var i = 0; i < order.length; i++) {
    var key = order[i];
    var prevNode = prev[key] || null;
    var nextNode = next[key] || null;
    if (prevNode !== nextNode) {
      if (prevNode && prevNode.parentNode === container) container.removeChild(prevNode);
      if (nextNode) container.insertBefore(nextNode, cursor ? cursor.nextSibling : container.firstChild);
    }
    if (nextNode) cursor = nextNode;
  }
}
var CARD_SECTION_ORDER = ['head', 'meta', 'worker', 'office', 'stats', 'gauge', 'detail', 'actions'];
var CARD_SECTION_BUILDERS = {
  head: cardHead,
  meta: cardMeta,
  worker: liveWorkerCard,
  office: officeMapSection,
  stats: cardStats,
  gauge: cardGauge,
  actions: cardActions,
};
// cardSectionSigs is generated FROM web/card-sections.ts below (epic 0002
// "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedCardSectionSigs.toString()}
// Build a fresh card, or patch an existing one (prev, as returned by a
// previous renderCard call for the same project id) in place, section by
// section. prev is null/undefined for a brand-new project id.
function renderCard(c, prev) {
  var sigs = cardSectionSigs(c);
  var prevSigs = (prev && prev.sigs) || {};
  var prevNodes = (prev && prev.nodes) || {};
  var nodes = {};
  for (var oi = 0; oi < CARD_SECTION_ORDER.length; oi++) {
    var key = CARD_SECTION_ORDER[oi];
    if (key === 'detail') continue;
    nodes[key] = prev && prevSigs[key] === sigs[key] ? prevNodes[key] : CARD_SECTION_BUILDERS[key](c);
  }
  var detailState = updateDetailPanel(c, prev && prev.detailState);
  nodes.detail = detailState.det;
  var art = (prev && prev.art) || el('article', 'card');
  if (!prev) art.dataset.project = c.id; // stable key so live re-renders can restore open state
  patchSections(art, CARD_SECTION_ORDER, prevNodes, nodes);
  return { art: art, sigs: sigs, nodes: nodes, detailState: detailState };
}
// id -> renderCard() result for the per-project INSIDE page (renderProjectPage's
// card(c) call) — kept across ticks so renderCard's own section-by-section diff
// (cardSectionSigs) can do its job here too, exactly like the fleet grid's
// fleetCardStates. Without this, card() passed prev=null on every call, which
// made renderCard rebuild EVERY section (including the head badges' anomaly/
// guard-denial chips and the worker section's live lag chip) from scratch on
// every tick, even a tick where nothing about THIS project changed — the
// "chips repaint identical facts" blink epic 0018 slice 1 names.
var projectCardStates = {};
function card(c) {
  var cardState = renderCard(c, projectCardStates[c.id]);
  projectCardStates[c.id] = cardState;
  return cardState.art;
}
// langBarSegments is generated FROM web/lang-bar.ts below (epic 0002 "shell
// decomposition", slice 2) — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedLangBarSegments.toString()}
// langSegMeta/langLegendLine are generated FROM web/lang-bar.ts below (epic
// 0002 "shell decomposition", slice 2, seventy-seventh cut) — their real
// compiled source via .toString(), not hand-retyped copies. They can no
// longer drift apart.
${sharedLangSegMeta.toString()}
${sharedLangLegendLine.toString()}
function langBar(langs) {
  var segs = langBarSegments(langs);
  if (!segs.length) return null;
  var wrap = el('div', 'langbar');
  for (var i = 0; i < segs.length; i++) {
    var seg = el('span', 'langseg');
    seg.style.flex = String(segs[i].bytes);
    seg.style.opacity = String(segs[i].opacity);
    // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): only
    // the first language segment is a Tab stop, not one per language — the
    // same fix already shipped for task-row chips below. The keydown/focusin
    // handlers after this function move it.
    seg.setAttribute('tabindex', i === 0 ? '0' : '-1');
    seg.setAttribute('role', 'img');
    var segMeta = langSegMeta(segs[i], fmtBytes);
    seg.setAttribute('data-tip', segMeta.tip);
    seg.setAttribute('aria-label', segMeta.ariaLabel);
    wrap.appendChild(seg);
  }
  return wrap;
}
// Generic roving-tabindex wiring (APG pattern) for a group of same-kind
// focusable items: moves the single Tab stop with Left/Right/Home/End, and
// on mouse/programmatic focus. Delegated on document since every caller
// rebuilds its items wholesale on re-render, and shared across callers
// (task-row chips, language-bar segments, gauge segments, spark bars,
// heatmap cells) instead of hand-copying the same ~15 lines per widget,
// which is what pushed the core bundle over its budget last time (board
// ap-mtcktgq1-0's "VERDICT split" already flagged this duplication). The
// #live-workers chip strip is the one holdout that still hand-copies this
// pattern rather than calling wireRoving: it persists the roving index
// across SSE re-renders (liveWorkersRovingIndex) instead of always
// resetting the Tab stop to item 0, a real behavioral difference this
// helper doesn't support.
// ONE identity read per page load, shared by every panel that gates on
// role (KEEPER PR review, the release panel, contributor standing).
// Three panels each ran their own fetch, so a single page asked GitHub who
// the viewer was three times and the hermetic e2e saw the same 404 twice
// over — the duplicate WAS the bug the allowlist was about to be padded
// to hide. The role is one fact and it cannot change while the page is
// open, so it is resolved once and every caller awaits the same promise.
// Failure resolves to a null identity rather than rejecting: an
// unresolved role means "not a known guest", never "unavailable".
var socialIdentityPromise = null;
function socialIdentity() {
  if (!socialIdentityPromise) {
    socialIdentityPromise = fetch('/api/social-identity', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : { identity: null }; })
      .catch(function () { return { identity: null }; });
  }
  return socialIdentityPromise;
}
function wireRoving(itemSel, groupSel) {
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    var item = e.target && e.target.closest && e.target.closest(itemSel);
    if (!item) return;
    // Nested widgets (D1 TAB-STOP ROVING): a keypress on a focusable
    // DESCENDANT of an item — a fleet stat tile's inner spark bars, their own
    // roving group — belongs to that inner widget, never to the group around
    // it. closest() would otherwise resolve the outer item too and both groups
    // would move focus on the same keystroke.
    if (item !== e.target) return;
    var group = item.closest(groupSel);
    if (!group) return;
    var items = Array.prototype.slice.call(group.querySelectorAll(itemSel));
    var idx = items.indexOf(item);
    if (idx < 0) return;
    var next = idx;
    if (e.key === 'ArrowLeft') next = Math.max(0, idx - 1);
    else if (e.key === 'ArrowRight') next = Math.min(items.length - 1, idx + 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next === idx) return;
    e.preventDefault();
    item.setAttribute('tabindex', '-1');
    items[next].setAttribute('tabindex', '0');
    items[next].focus();
  });
  document.addEventListener('focusin', function (e) {
    var item = e.target && e.target.closest && e.target.closest(itemSel);
    if (!item) return;
    // Same nested-widget rule as keydown above: focus landing on an item's
    // focusable descendant must not re-seed the outer group.
    if (item !== e.target) return;
    var group = item.closest(groupSel);
    if (!group) return;
    var items = Array.prototype.slice.call(group.querySelectorAll(itemSel));
    for (var i = 0; i < items.length; i++) items[i].setAttribute('tabindex', items[i] === item ? '0' : '-1');
  });
}
wireRoving('.langbar .langseg', '.langbar');
// The fleet card's .card-meta chip row and .card-stats tile row (cardMeta/
// cardStats above; the project page's Metrics panel in web/features/
// metrics.ts reuses the .card-stats shape and seeds itself the same way).
wireRoving('.card-meta .chip', '.card-meta');
wireRoving('.card-stats .stat[tabindex]', '.card-stats');
// The detail panel's Gate/Backup facts (factsNode above).
wireRoving('.facts [tabindex]', '.facts');
// The stat-tile family (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): the
// fleet-wide #totals count bar (renderTotals) and every .stat-tiles grid —
// the fleet-wide #stat-tiles bento bar (renderStatTiles) plus the project
// page's DORA / parallel-gate / warm-sessions grids (web/features/
// process-health.ts) and approval-summary grid (web/features/evolution.ts).
// Each bar/grid is one group; the fleet tiles' inner sparks stay their own
// (.spark .spark-bar above) via wireRoving's nested-widget guard.
wireRoving('.totals .total', '.totals');
wireRoving('.stat-tiles .stat-tile', '.stat-tiles');
// Seeds the initial roving Tab stop for a wireRoving() group: only the first
// matching item (in DOM order) starts as a real Tab stop; the rest start at
// -1 until a keydown/focusin handler above moves it. The gauge/langbar/task-
// chip groups bake i===0?'0':'-1' straight into their own build loop since
// their items are a simple homogeneous array — the flight-log row groups
// below can't do that: dot/item/chips/sha/cost/real-cost/ago are built as
// separate conditional fields, not one loop, so "which one is first" is only
// knowable once the row is fully assembled. An optional lead item takes the
// Tab stop instead of the first one — a flight-log header's headline button,
// so Tab lands on the control that opens the row rather than its verdict dot.
function seedRoving(container, itemSel, lead) {
  var items = Array.prototype.slice.call(container.querySelectorAll(itemSel));
  var stop = lead && items.indexOf(lead) >= 0 ? lead : items[0];
  for (var i = 0; i < items.length; i++) items[i].setAttribute('tabindex', items[i] === stop ? '0' : '-1');
}
function listOf(items, toText) {
  var ul = el('ul', 'legend');
  for (var i = 0; i < items.length; i++) ul.appendChild(el('li', null, toText(items[i])));
  return ul;
}
// factsMeta is generated FROM web/card-facts.ts below (epic 0002 "shell
// decomposition", slice 2) — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedFactsMeta.toString()}
function factsNode(c) {
  var facts = el('dl', 'facts');
  var meta = factsMeta(c);
  if (meta.gate) {
    var gateDt = el('dt', null, 'Gate');
    gateDt.setAttribute('data-i18n', 'gate');
    facts.appendChild(gateDt);
    var gateDd = el('dd', null, meta.gate.text);
    gateDd.setAttribute('tabindex', '0');
    gateDd.setAttribute('data-tip', meta.gate.tip);
    gateDd.setAttribute('aria-label', meta.gate.ariaLabel);
    facts.appendChild(gateDd);
  }
  if (meta.backup) {
    var backupDt = el('dt', null, 'Backup');
    backupDt.setAttribute('data-i18n', 'backup');
    facts.appendChild(backupDt);
    var backupDd = el('dd', null, meta.backup.text);
    backupDd.setAttribute('tabindex', '0');
    backupDd.setAttribute('data-tip', meta.backup.tip);
    backupDd.setAttribute('aria-label', meta.backup.ariaLabel);
    facts.appendChild(backupDd);
  }
  // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): the Gate
  // and Backup facts used to each be their own Tab stop — the remaining
  // per-item stop flagged when the stat-tile family fix shipped. Only the
  // first is a Tab stop now; wireRoving() below moves it.
  seedRoving(facts, '[tabindex]');
  return facts.childNodes.length ? facts : null;
}
function languagesNode(c) {
  var langs = c.languages || [];
  if (!langs.length) return null;
  var wrap = el('div', 'detail-section');
  // Epic 0025 slice 2: each Details section heading leads with a decorative
  // icon, like the project page's panel headings; setSweptText() keeps it
  // through a locale sweep.
  var languagesH = el('h3', 'detail-h', 'Languages');
  languagesH.prepend(iconEl('code-xml'));
  languagesH.setAttribute('data-i18n', 'languages');
  wrap.appendChild(languagesH);
  var bar = langBar(langs);
  if (bar) wrap.appendChild(bar);
  wrap.appendChild(
    listOf(langs, function (l) {
      return langLegendLine(l, fmtBytes);
    }),
  );
  return wrap;
}
function dirsNode(c) {
  var dirs = c.topDirs || [];
  if (!dirs.length) return null;
  var wrap = el('div', 'detail-section');
  var dirsH = el('h3', 'detail-h', 'Top directories');
  dirsH.prepend(iconEl('folder-tree'));
  dirsH.setAttribute('data-i18n', 'topDirectories');
  wrap.appendChild(dirsH);
  wrap.appendChild(
    listOf(dirs, function (d) {
      return (d.dir || '.') + ' — ' + d.files + ' files';
    }),
  );
  return wrap;
}
function hotFilesNode(c) {
  if (!c.hotFiles || !c.hotFiles.length) return null;
  var wrap = el('div', 'detail-section');
  var hotH = el('h3', 'detail-h', 'Hot files');
  hotH.prepend(iconEl('weight'));
  hotH.setAttribute('data-i18n', 'hotFiles');
  hotH.setAttribute('tabindex', '0');
  hotH.setAttribute(
    'data-tip',
    'The largest tracked files by byte size — "hot" means big here, not frequently changed',
  );
  hotH.setAttribute(
    'aria-label',
    'Hot files: the largest tracked files by byte size, not frequently changed',
  );
  hotH.setAttribute('data-i18n-aria', 'hotFilesAria');
  wrap.appendChild(hotH);
  wrap.appendChild(
    listOf(c.hotFiles, function (f) {
      return f;
    }),
  );
  return wrap;
}
// flightLogDisplayRows/flightDetailLine/sliceChipMeta/flightLogMoreMeta are
// generated FROM web/flight-log-rows.ts below (epic 0002 "shell
// decomposition", slice 2) — their real compiled source via .toString(), not
// a hand-retyped copy. They can no longer drift apart.
${sharedFlightLogDisplayRows.toString()}
${sharedFlightDetailLine.toString()}
${sharedSliceChipMeta.toString()}
${sharedFlightLogMoreMeta.toString()}
function flightLogNode(c) {
  var log = (c.flightLog || []).concat(flightLogExtra[c.id] || []);
  var logHasMore = c.id in flightLogMore ? flightLogMore[c.id] : !!c.flightLogHasMore;
  if (!log.length) return null;
  var wrap = el('div', 'detail-section');
  var flightLogH = el('h3', 'detail-h', 'Flight log');
  flightLogH.prepend(iconEl('scroll-text'));
  flightLogH.setAttribute('data-i18n', 'flightLog');
  flightLogH.setAttribute('tabindex', '0');
  flightLogH.setAttribute(
    'data-tip',
    'Every firing this project has flown, newest first — click a row to expand its full story; consecutive slices of the same open task collapse into one group row',
  );
  flightLogH.setAttribute(
    'aria-label',
    'Flight log: every firing this project has flown, newest first, click a row to expand it',
  );
  flightLogH.setAttribute('data-i18n-aria', 'flightLogAria');
  wrap.appendChild(flightLogH);
  // Progressive disclosure (operator: "it's overloaded — chips I can click"):
  // each firing is a COMPACT one-line chip — verdict dot, truncated headline,
  // cost, ago — that expands on click to the full story (whole title, kind,
  // sha, turns, gate detail). First rows only; the rest behind "Show all".
  var logTaskById = taskMap(c.tasks);
  // Group consecutive firings that all advanced the SAME open task (a
  // "slice" run) into ONE expandable row — otherwise a slice-heavy day
  // floods the compact view with rows that all share the same task title
  // (operator: "identical epic titles x15 read as duplication"). An
  // isolated slice (no run partner) still shows its own commit subject
  // with a "slice of <task>" chip, same as before.
  var displayRows = flightLogDisplayRows(log);
  var visibleRows = openFlightLogAll[c.id]
    ? displayRows.length
    : Math.min(displayRows.length, FLIGHTLOG_COMPACT_ROWS);
  var ol = el('ol', 'flightlog');
  for (var k = 0; k < visibleRows; k++) {
    var entry = displayRows[k];
    if (entry.isGroup) {
      ol.appendChild(flightGroupRow(c, entry, logTaskById));
      continue;
    }
    var f = entry.row;
    // Honest verdicts + headlines — the SHARED derivation (flightVerdictOf /
    // flightHeadlineOf); the per-firing trace uses the same two functions.
    var verdict = flightVerdictOf(f);
    var logHeadline = flightHeadlineOf(f, logTaskById);
    var logMeta = flightLogRowMeta(logHeadline, verdict, f.sha);
    // Guard BOTH halves on f.id existing: an id-less log row (older server,
    // minimal fixture) must never read as "open" via the undefined ===
    // undefined trap — which then threw on f.id.split below and took the
    // whole render down into refresh()'s offline catch (observed: the
    // ADAPTIVE TASK BUDGET chip suite failing with zero cards rendered).
    var isOpenRow = f.id !== undefined && f.id !== null && openFlightRow[c.id] === f.id;
    var isSlice = f.completion === 'slice' && !!f.item;
    var li = el('li', 'flight' + (isOpenRow ? ' flight-open' : ''));

    // The row head is a plain flex container, NOT a <button> (board
    // ap-muq3t2m5-0, the per-firing trace row's ap-mupzhat7-0 fix): HTML's
    // button content model forbids tabindex descendants, and every roving
    // field below carries one. The headline <button> is the disclosure control
    // (aria-expanded, the click delegation's [data-flight-row]); the other
    // fields sit beside it. The open state rides the li's .flight-open.
    var head = el('div', 'flight-head');
    var dotEl = el('span', 'flight-dot flight-' + verdict.split(' ')[0], '');
    // A labelled graphic, the same role="img" flightGroupRow's dot explains.
    dotEl.setAttribute('role', 'img');
    dotEl.setAttribute('tabindex', '0');
    dotEl.setAttribute('data-tip', logMeta.dotTip);
    dotEl.setAttribute('aria-label', logMeta.dotAriaLabel);
    head.appendChild(dotEl);
    var logItemEl = document.createElement('button');
    logItemEl.type = 'button';
    logItemEl.className = 'flight-item';
    logItemEl.textContent = logMeta.itemText;
    logItemEl.setAttribute('data-flight-row', f.id);
    logItemEl.setAttribute('data-flight-pid', c.id);
    logItemEl.setAttribute('aria-expanded', String(isOpenRow));
    // An explicit tabindex enrolls the button in the header's roving set;
    // seedRoving below makes it the row's one Tab stop.
    logItemEl.setAttribute('tabindex', '0');
    logItemEl.setAttribute('data-tip', logMeta.itemTip);
    // D1 ATTRIBUTE PAYLOAD (epic 0015, board web-mtd1wmqc-v7h6cq): no
    // aria-label duplicating the tip — the full headline rides
    // aria-describedby into a visually-hidden span appended after the row
    // head below (inside the button its text would join the button's own
    // accessible name, same reasoning as the per-firing trace headline fix).
    var logItemDescId = 'flight-item-desc-' + c.id + '-' + k;
    logItemEl.setAttribute('aria-describedby', logItemDescId);
    head.appendChild(logItemEl);
    if (isSlice) {
      var sliceTask = logTaskById[f.item];
      var sliceTaskTitle = sliceTask && sliceTask.title;
      if (sliceTaskTitle) {
        var sliceMeta = sliceChipMeta(sliceTaskTitle);
        var sliceChip = tipChip(
          sliceMeta.text,
          sliceMeta.tip,
          sliceMeta.ariaLabel,
          'flight-slice-chip',
        );
        // i18n (board web-msnsndki-dz3vn1): two live values on one chip — the
        // text wraps the 40-char-truncated title, the tip and aria-label the
        // full one — so it rides all three template sweeps: {short} from the
        // args map, {name} from data-i18n-name.
        sliceChip.setAttribute('data-i18n-template', 'flightSliceChip');
        sliceChip.setAttribute('data-i18n-tip-template', 'flightSliceChipTip');
        sliceChip.setAttribute('data-i18n-aria-template', 'flightSliceChipAria');
        sliceChip.setAttribute('data-i18n-name', sliceTaskTitle);
        sliceChip.setAttribute('data-i18n-args', JSON.stringify({ short: sliceMeta.short }));
        head.appendChild(sliceChip);
      }
    }
    if (f.autoformatRescued) {
      // i18n (board web-msnsndki-dz3vn1): the same three keys the per-firing
      // trace row's copy of this chip carries (features/firing-timeline.ts).
      // Epic 0025 slice 2 continuation (icons, board web-mtzpcw6f-26443t): a
      // wrench icon replaces the 🔧 glyph STRINGS used to bake into the text
      // — setSweptText() (features/locale.ts) already keeps a leading icon
      // child across the [data-i18n] sweep this chip carries, so no
      // locale.ts change is needed for this pairing.
      var logAutoFixedChip = tipChip(
        'auto-fixed',
        'The gate failed a formatting check; mechanical remediation fixed it automatically and this firing shipped clean instead of reverting.',
        'auto-fixed: formatting was mechanically remediated before this firing shipped',
        'flight-autoformat-chip',
        'wrench',
      );
      logAutoFixedChip.setAttribute('data-i18n', 'autoFixed');
      logAutoFixedChip.setAttribute('data-i18n-tip', 'autoFixedTip');
      logAutoFixedChip.setAttribute('data-i18n-aria', 'autoFixedAria');
      head.appendChild(logAutoFixedChip);
    }
    if (f.guardDenials) {
      var logGuardMeta = guardDenialChipMeta(f.guardDenials);
      // A shield icon replaces the 🛡️ glyph guardDenialChipMeta used to bake
      // into its label — same setSweptText() coverage as the chip above, this
      // one via the [data-i18n-template] sweep.
      var logGuardChip = tipChip(
        logGuardMeta.label,
        logGuardMeta.tip,
        logGuardMeta.ariaLabel,
        'flight-guard-chip',
        'shield',
      );
      // i18n (board web-msnsndki-dz3vn1): text, tip and aria-label each wrap
      // the live denial count, so all three ride the template sweeps with {n}
      // from the args map — the same three keys the per-firing trace row's
      // copy of this chip carries (features/firing-timeline.ts).
      logGuardChip.setAttribute('data-i18n-template', 'flightGuardChip');
      logGuardChip.setAttribute('data-i18n-tip-template', 'flightGuardChipTip');
      logGuardChip.setAttribute('data-i18n-aria-template', 'flightGuardChipAria');
      logGuardChip.setAttribute('data-i18n-args', JSON.stringify({ n: f.guardDenials }));
      head.appendChild(logGuardChip);
    }
    // The commit-time review (docs/BACKLOG-999.md §L C5, board ap-mui3cjp9-3):
    // a chip only when the reviewer flagged something; its tip leads with the
    // most severe finding. Text, tip and aria-label all wrap live values, so
    // they ride the template sweeps with {n} and {top} from the args map, the
    // guard chip's shape above.
    var logReviewMeta = commitReviewChipMeta(f.review);
    if (logReviewMeta) {
      var logReviewChip = tipChip(
        logReviewMeta.label,
        logReviewMeta.tip,
        logReviewMeta.ariaLabel,
        'flight-review-chip',
        'search',
      );
      logReviewChip.setAttribute('data-i18n-template', 'flightReviewChip');
      logReviewChip.setAttribute('data-i18n-tip-template', 'flightReviewChipTip');
      logReviewChip.setAttribute('data-i18n-aria-template', 'flightReviewChipAria');
      logReviewChip.setAttribute('data-i18n-args', JSON.stringify(logReviewMeta.args));
      head.appendChild(logReviewChip);
    }
    if (f.sha) {
      var logShaEl = el('span', 'flight-sha', logMeta.shaText);
      logShaEl.setAttribute('tabindex', '0');
      logShaEl.setAttribute('data-tip', logMeta.shaTip);
      // i18n (board web-msnsndki-dz3vn1): the tip ("Commit: <sha>") and
      // aria-label ("commit <sha>") wrap the live sha, so they ride the
      // tip/aria template sweeps with the sha as data-i18n-name; the short
      // sha text stays composed. Same pair on flightGroupRow's member rows.
      logShaEl.setAttribute('data-i18n-tip-template', 'flightShaTip');
      logShaEl.setAttribute('data-i18n-aria-template', 'flightShaAria');
      logShaEl.setAttribute('data-i18n-name', f.sha);
      logShaEl.setAttribute('aria-label', logMeta.shaAriaLabel);
      head.appendChild(logShaEl);
    }
    var logCostAgo = flightCostAgoMeta(
      'Total spend for this firing',
      'When this firing happened',
      f.cost,
      f.at,
      fmtCost,
      fmtAgo,
      f.realCostUsd,
      f.costUnpriced,
    );
    var logCostEl = el('span', 'flight-cost muted', logCostAgo.costText);
    logCostEl.setAttribute('tabindex', '0');
    logCostEl.setAttribute('data-tip', logCostAgo.costTip);
    // i18n (board web-msnsndki-dz3vn1): only the tips are tagged — the chips'
    // text and aria-labels are composed from live cost/time values, the same
    // only-the-tip shape the trace row's count/started-ago fields use.
    logCostEl.setAttribute('data-i18n-tip', 'flightCostTip');
    logCostEl.setAttribute('aria-label', logCostAgo.costAriaLabel);
    head.appendChild(logCostEl);
    if (logCostAgo.realCostText) {
      var logRealCostEl = el('span', 'flight-real-cost muted', logCostAgo.realCostText);
      logRealCostEl.setAttribute('tabindex', '0');
      logRealCostEl.setAttribute('data-tip', logCostAgo.realCostTip);
      logRealCostEl.setAttribute('data-i18n-tip', 'flightRealCostTip');
      logRealCostEl.setAttribute('aria-label', logCostAgo.realCostAriaLabel);
      head.appendChild(logRealCostEl);
    }
    var logAgoEl = el('span', 'flight-ago muted', fmtAgo(f.at));
    logAgoEl.setAttribute('tabindex', '0');
    logAgoEl.setAttribute('data-tip', logCostAgo.agoTip);
    logAgoEl.setAttribute('data-i18n-tip', 'flightAgoTip');
    logAgoEl.setAttribute('aria-label', logCostAgo.agoAriaLabel);
    head.appendChild(logAgoEl);
    // Same roving fix as flightGroupRow's header (D1 TAB-STOP ROVING, board
    // web-mtd1wyte-ssntzi) — only the headline button in THIS row is a Tab
    // stop.
    seedRoving(head, '[tabindex]', logItemEl);
    li.appendChild(head);
    // .sr-only is position:absolute, so this adds no phantom flex-gap row to
    // the flight-log list.
    var logItemDesc = el('span', 'sr-only', logMeta.itemTip);
    logItemDesc.id = logItemDescId;
    li.appendChild(logItemDesc);

    if (isOpenRow) {
      var rowDetail = el('div', 'flight-detail');
      rowDetail.appendChild(el('p', 'flight-detail-title', logHeadline));
      var rowMeta = el('p', 'muted');
      rowMeta.textContent = flightDetailLine(f, verdict, fmtCost);
      rowMeta.setAttribute('tabindex', '0');
      rowMeta.setAttribute(
        'data-tip',
        'Verdict, change kind, short commit sha, turns spent, and total spend for this firing — the same facts shown individually in the collapsed row above',
      );
      rowMeta.setAttribute('aria-label', rowMeta.textContent);
      rowDetail.appendChild(rowMeta);
      rowDetail.appendChild(el('p', 'muted', 'Full trace: see the per-firing section below (' + String(f.id).split(':').pop() + ').'));
      li.appendChild(rowDetail);
    }
    ol.appendChild(li);
  }
  wrap.appendChild(ol);
  if (displayRows.length > FLIGHTLOG_COMPACT_ROWS) {
    var moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'flight-more';
    moreBtn.setAttribute('data-flightlog-all', c.id);
    moreBtn.setAttribute('aria-expanded', String(!!openFlightLogAll[c.id]));
    var moreMeta = flightLogMoreMeta(!!openFlightLogAll[c.id], displayRows.length, FLIGHTLOG_COMPACT_ROWS, tr);
    moreBtn.textContent = moreMeta.text;
    moreBtn.setAttribute('data-tip', moreMeta.tip);
    moreBtn.setAttribute('aria-label', moreMeta.tip);
    // Rebuilt from state on every render, so tagged with the CURRENT state's
    // open/closed key pair (the "Load older firings" reasoning below); the
    // tip IS the accessible name, and the live counts ride data-i18n-args so
    // a locale switch re-fills {n}/{compact} in place.
    moreBtn.setAttribute('data-i18n-template', moreMeta.textKey);
    moreBtn.setAttribute('data-i18n-tip-template', moreMeta.tipKey);
    moreBtn.setAttribute('data-i18n-aria-template', moreMeta.tipKey);
    moreBtn.setAttribute('data-i18n-args', JSON.stringify(moreMeta.args));
    wrap.appendChild(moreBtn);
  }
  // A real server round-trip for OLDER firings than the initial window ever
  // carried (web-msnf2heh-2znbbu) — only offered once "Show all" already
  // reveals every locally-held row, so it never competes with that toggle.
  if (openFlightLogAll[c.id] && logHasMore) {
    var loadMoreBtn = document.createElement('button');
    loadMoreBtn.type = 'button';
    loadMoreBtn.className = 'flight-more';
    loadMoreBtn.setAttribute('data-flightlog-more', c.id);
    loadMoreBtn.disabled = !!flightLogLoading[c.id];
    // Tagged with whichever key matches the CURRENT state: renderFleet()'s
    // document-wide translateDom() sweep runs every fleet tick, and a fixed
    // idle tag would repaint "Load older firings" over "Loading…" mid-request.
    var loadMoreKey = flightLogLoading[c.id] ? 'flightLogLoadMoreLoading' : 'flightLogLoadMore';
    loadMoreBtn.textContent = tr(loadMoreKey);
    loadMoreBtn.setAttribute('data-i18n', loadMoreKey);
    // The tip IS the accessible name — one key, tagged for both attributes.
    var loadMoreTip = tr('flightLogLoadMoreTip');
    loadMoreBtn.setAttribute('data-tip', loadMoreTip);
    loadMoreBtn.setAttribute('data-i18n-tip', 'flightLogLoadMoreTip');
    loadMoreBtn.setAttribute('aria-label', loadMoreTip);
    loadMoreBtn.setAttribute('data-i18n-aria', 'flightLogLoadMoreTip');
    wrap.appendChild(loadMoreBtn);
  }
  return wrap;
}
wireRoving('.flight-head [tabindex]', '.flight-head');
wireRoving('.flight-group-member [tabindex]', '.flight-group-member');
function detailSectionNode(heading, content, i18nKey, iconName) {
  if (!content) return null;
  var wrap = el('div', 'detail-section');
  var h = el('h3', 'detail-h', heading);
  if (iconName) h.prepend(iconEl(iconName));
  if (i18nKey) h.setAttribute('data-i18n', i18nKey);
  wrap.appendChild(h);
  wrap.appendChild(content);
  return wrap;
}
function activityDetailNode(c) {
  return detailSectionNode('Activity', activitySection(c), 'activity', 'activity');
}
function firingTimelineNode(c) {
  var firingTimeline = firingTimelineSection(c);
  if (!firingTimeline) return null;
  var wrap = el('div', 'detail-section');
  var traceH = el('h3', 'detail-h', 'Per-firing trace');
  traceH.prepend(iconEl('list-tree'));
  traceH.setAttribute('data-i18n', 'firingTrace');
  traceH.setAttribute('tabindex', '0');
  traceH.setAttribute(
    'data-tip',
    'Every firing for this project, grouped and collapsible — unlike Activity above, which only shows the raw feed of the last flight',
  );
  traceH.setAttribute(
    'aria-label',
    'Per-firing trace: every firing for this project, grouped and collapsible, unlike the Activity feed above which only shows the last flight',
  );
  traceH.setAttribute('data-i18n-aria', 'firingTraceAria');
  wrap.appendChild(traceH);
  wrap.appendChild(firingTimeline);
  return wrap;
}
function metricsDetailNode(c) {
  // metrics rides /panels.js (defer). By the first fleet tick every defer script
  // has executed, so this guard is a boot-window formality, never a user-visible
  // gap — same contract as maybeNotifyFleet/syncPoolClientProjects.
  return detailSectionNode('Metrics', typeof metricsSection === 'function' ? metricsSection(c) : el('div', 'muted'), 'metrics', 'gauge');
}
var DETAIL_SECTION_ORDER = ['facts', 'languages', 'dirs', 'hotfiles', 'flightlog', 'activity', 'timeline', 'metrics'];
var DETAIL_SECTION_BUILDERS = {
  facts: factsNode,
  languages: languagesNode,
  dirs: dirsNode,
  hotfiles: hotFilesNode,
  flightlog: flightLogNode,
  activity: activityDetailNode,
  timeline: firingTimelineNode,
  metrics: metricsDetailNode,
};
// detailSectionSigs is generated FROM web/detail-sections.ts below (epic
// 0002 "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedDetailSectionSigs.toString()}
function detailSectionSigsFor(c) {
  return detailSectionSigs(
    c,
    flightLogExtra[c.id],
    flightLogMore[c.id],
    openFlightLogAll[c.id],
    openFlightRow[c.id],
    flightLogLoading[c.id],
    openPhases[c.id],
    openFirings[c.id],
    // The firing-timeline cluster's own trace/diff/replay maps (declared in
    // features/firing-timeline.ts, same core scope) — whole maps, keyed by
    // cacheKey: over-invalidation across projects is rare and harmless,
    // a missed invalidation froze the diff toggle (see detail-sections.ts).
    [
      firingActivityExtra,
      firingActivityLoading,
      openDiffs,
      firingDiffExtra,
      firingDiffLoading,
      replaySteps,
    ],
  );
}
// The card's "Details" panel keeps ONE <details> DOM node per project for its
// whole life (never rebuilt wholesale) — its open/closed state and any
// scroll position inside it are native DOM state, not something a re-render
// needs to restore by hand. Only the individual subsections whose own data
// changed are rebuilt and swapped in; a subsection nobody touched (e.g. the
// flight log, while only live activity is ticking) keeps its exact node, so
// a reader's scroll position or text selection inside it survives.
function updateDetailPanel(c, prev) {
  var det = (prev && prev.det) || el('details', 'detail');
  var body = (prev && prev.body) || el('div', 'detail-body');
  if (!prev) {
    var detSummary = el('summary', null, 'Details');
    detSummary.setAttribute('data-i18n', 'detailsSummary');
    det.appendChild(detSummary);
    det.appendChild(body);
  }
  var sigs = detailSectionSigsFor(c);
  var prevSigs = (prev && prev.sigs) || {};
  var prevNodes = (prev && prev.nodes) || {};
  var nodes = {};
  for (var i = 0; i < DETAIL_SECTION_ORDER.length; i++) {
    var key = DETAIL_SECTION_ORDER[i];
    nodes[key] = prev && prevSigs[key] === sigs[key] ? prevNodes[key] : DETAIL_SECTION_BUILDERS[key](c);
  }
  patchSections(body, DETAIL_SECTION_ORDER, prevNodes, nodes);
  return { det: det, body: body, sigs: sigs, nodes: nodes };
}
// taskFocusActive/taskQueueCounts are generated FROM web/task-queue.ts below
// (epic 0002 "shell decomposition", slice 2) — their real compiled source
// via .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedTaskFocusActive.toString()}
${sharedTaskQueueCounts.toString()}
// taskHistoryMoreMeta is generated FROM web/task-queue.ts below (epic 0002
// "shell decomposition", slice 2) — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedTaskHistoryMoreMeta.toString()}
// The view functions are generated FROM web/task-view.ts via .toString().
${sharedTaskViewValues.toString()}
${sharedTaskViewKey.toString()}
${sharedTaskFocusValues.toString()}
${sharedTaskFocusKey.toString()}
${sharedParseTaskView.toString()}
${sharedTaskViewSearch.toString()}
${sharedTaskMatchesView.toString()}
${sharedGroupTasksForView.toString()}
${sharedTaskDisplayProperties.toString()}
${sharedParseTaskDisplay.toString()}
${sharedTaskDisplaySearch.toString()}
${sharedTaskDisplayShows.toString()}
// taskBurnLabel/taskRunawayTip/taskRunawayAriaLabel are generated FROM
// web/task-queue.ts below (epic 0002 "shell decomposition", slice 2) — their
// real compiled source via .toString(), not a hand-retyped copy. It can no
// longer drift apart.
${sharedTaskBurnLabel.toString()}
${sharedTaskRunawayTip.toString()}
${sharedTaskRunawayAriaLabel.toString()}
// suggestedTurnBudget/taskBudgetRiskTip/DEFAULT_FIRING_TURNS are generated
// FROM web/task-queue.ts below (ADAPTIVE TASK BUDGET, board
// web-msnt26wf-wnv3w7) — their real compiled source via .toString(), not a
// hand-retyped copy. They can no longer drift apart.
${sharedSuggestedTurnBudget.toString()}
${sharedTaskBudgetRiskTip.toString()}
${sharedTaskDimensionBudgetRiskTip.toString()}
var DEFAULT_FIRING_TURNS = ${DEFAULT_FIRING_TURNS};
// taskStalenessDays/taskStalenessTip/STALE_TASK_DAYS are generated FROM
// web/task-queue.ts below (TRIAGE V2 UX-EXPRESSION, web-mssnofje-bboigi) —
// their real compiled source via .toString(), not a hand-retyped copy.
${sharedTaskStalenessDays.toString()}
${sharedTaskStalenessTip.toString()}
var STALE_TASK_DAYS = ${STALE_TASK_DAYS};
// taskTitleTip/taskMoveTip are generated FROM web/task-queue.ts below (epic
// 0002 "shell decomposition", slice 2) — their real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
// taskProvenanceOf joins them for the row detail's provenance (epic 0026).
${sharedTaskTitleTip.toString()}
${sharedTaskProvenanceOf.toString()}
${sharedTaskMoveTip.toString()}
// taskFocusTip/taskActionTip are generated FROM web/task-queue.ts below (epic
// 0002 "shell decomposition", slice 2) — their real compiled source via
// .toString(), not a hand-retyped copy.
${sharedTaskFocusTip.toString()}
${sharedTaskUnpinTip.toString()}
${sharedTaskActionTip.toString()}
// taskDimensionChip/taskSeverityChip are generated FROM web/task-queue.ts
// below (epic 0002 "shell decomposition") — their real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedTaskDimensionChip.toString()}
${sharedTaskSeverityChip.toString()}
// queueForecastMeta/QUEUE_FORECAST_WINDOW are generated FROM web/task-queue.ts
// below (QUEUE FORECAST, board web-msnsxugi-99uxhx) — its real compiled
// source via .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedQueueForecastMeta.toString()}
var QUEUE_FORECAST_WINDOW = ${QUEUE_FORECAST_WINDOW};
// BOARD AS COLUMNS (epic 0021 slice 9): the same task list, laid out as
// three columns — Queued · In flight & needs you · Done — by CSS grid with
// dense auto-flow and a column per status. NO DOM reorder: the list keeps
// its priority order (drag, ↑/↓, screen readers all read the one list),
// the stylesheet only places each row in its column. Columns from lg by
// default, a list on a phone; the toggle is remembered per browser.
var BOARD_VIEW_KEY = 'ap-board-view';
function boardViewStored() {
  try {
    var v = localStorage.getItem(BOARD_VIEW_KEY);
    return v === 'columns' || v === 'list' ? v : 'auto';
  } catch (e) { return 'auto'; }
}
function boardViewEffective(view) {
  if (view !== 'auto') return view;
  return typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 64rem)').matches ? 'columns' : 'list';
}
// How many of the three columns would have rows: Queued · In flight & needs
// you · Done. Columns exist to show FLOW; thirty queued rows beside two
// empty lanes (seen live at 1280) is a list squeezed to a third of the
// width, so "auto" reads as a list until at least two columns have rows.
// The remembered toggle still forces either view.
function boardFlowGroups(tasks) {
  var queued = 0, flow = 0, done = 0;
  for (var i = 0; i < tasks.length; i++) {
    var s = tasks[i].status;
    if (s === 'in_progress' || s === 'needs_approval') flow++;
    else if (s === 'done' || s === 'deferred') done++;
    else queued++;
  }
  return (queued ? 1 : 0) + (flow ? 1 : 0) + (done ? 1 : 0);
}
function boardViewToggleLabel(btn, view) {
  var effective = boardViewEffective(view);
  var key = effective === 'columns' ? 'boardViewList' : 'boardViewColumns';
  // Epic 0025: the label leads with the view it offers, a list or the Board
  // tab's square-kanban columns; decorative, so the name stays the words.
  // No aria-pressed (board ap-muvciftc-0): a toggle button's pressed state
  // is meant to describe a NAME that stays constant while the state flips
  // underneath it — this button's name IS the state communication, flipping
  // to the view a click would switch to. Stamping aria-pressed on top paired
  // "List" (the offer while columns are showing) with pressed="true" and
  // announced the false "List, pressed" while columns were on screen.
  btn.textContent = '';
  btn.appendChild(iconEl(effective === 'columns' ? 'list' : 'square-kanban'));
  btn.appendChild(document.createTextNode(tr(key)));
  btn.setAttribute('data-i18n', key);
}
// Keyboard legend under the column heads (epic 0026 "the tasks screen",
// board web-mtywp82m-zodn7z): the j/k cursor and the a/d row actions wired
// on the document keydown below are invisible until someone already knows
// them — this one line names them where the rows start. Each label is its
// own [data-i18n] span so the <kbd> keys survive the translateDom() sweep
// (setSweptText swaps text content, and the keys are not translated). The
// first field spells the keys with their joiners: '/' between alternatives
// (j or k), '+' within a chord (Ctrl and A together); boardKeysHint() gives
// each key its own <kbd> and keeps the joiners as text between them.
var BOARD_KEYS = [
  ['j/k', 'boardKeysMove', 'move'],
  ['Enter', 'boardKeysOpen', 'open'],
  ['x', 'boardKeysSelect', 'select'],
  ['Shift+j/k', 'boardKeysExtend', 'extend'],
  ['Ctrl+A', 'boardKeysSelectAll', 'select all'],
  ['a', 'boardKeysApprove', 'approve'],
  ['d', 'boardKeysDone', 'done'],
  ['Esc', 'boardKeysLeave', 'leave'],
];
// ROW SELECTION (epic 0026 "the tasks screen" slice 1, the Linear/M3 half
// of "keyboard selection"): every row leads with a real checkbox — native
// Space/click toggle, native checked semantics for assistive tech, no ARIA
// gymnastics on a list item — and the x key presses the one under the keyboard
// cursor. The set lives here, keyed by task id, because renderProjectPage
// rebuilds the whole list on every changed tick: a fresh row reads its box
// back from this map. syncBoardSelection() derives everything visible from
// the boxes themselves (the .task-selected rows, the list's data-selecting
// flag that surfaces every box while a set exists, the "N selected" status
// line) so a change from the keyboard, the pointer or a rebuild converges
// on one truth. Bulk actions over the set are the epic's slice 4.
var boardSelected = {};
// The rows whose read-only detail is open (epic 0026, Enter), by task id —
// kept here for the same rebuild reason as boardSelected.
var boardOpen = {};
// THE SPLIT PANE (epic 0026 slice 1, Material 3's list-detail from the
// expanded class): from lg, in the list presentation, the open row's detail
// leaves its row for the aside right after the list, headed by the task's
// title. One row is open at a time there — opening another closes the
// first — and the pane hides while nothing is open, so a board with no row
// open lays out exactly as before. Below lg, and in the columns
// presentation (a row is already a card there), the detail stays under its
// row. syncTaskPane() puts every detail where the layout wants it, reading
// which rows are open off the details themselves (the DOM is the truth, as
// syncBoardSelection() reads the set off the boxes) and boardOpen only for
// which of several was opened last; the render, the title's click, the
// view toggle and a breakpoint change all call it.
var TASK_PANE_MQ = '(min-width: 64rem)';
function taskPaneActive(card) {
  return card.getAttribute('data-board-view') === 'list'
    && typeof window.matchMedia === 'function' && window.matchMedia(TASK_PANE_MQ).matches;
}
function taskRowOf(card, id) {
  var rows = card.querySelectorAll('.task');
  for (var i = 0; i < rows.length; i++) if (rows[i].getAttribute('data-task-id') === id) return rows[i];
  return null;
}
function syncTaskPane(card) {
  var pane = card && card.querySelector('.task-pane');
  if (!pane) return;
  var active = taskPaneActive(card);
  var details = card.querySelectorAll('.task-detail');
  var keep = null;
  if (active) {
    var order = Object.keys(boardOpen);
    var rank = -1;
    for (var k = 0; k < details.length; k++) {
      if (details[k].hidden) continue;
      var at = order.indexOf(details[k].getAttribute('data-task-detail'));
      if (at >= rank) { rank = at; keep = details[k]; }
    }
  }
  for (var i = 0; i < details.length; i++) {
    var detail = details[i];
    var id = detail.getAttribute('data-task-detail');
    var row = taskRowOf(card, id);
    if (!row) continue;
    var title = row.querySelector('.task-title');
    if (detail === keep) {
      if (detail.parentNode !== pane) pane.appendChild(detail);
      pane.querySelector('.task-pane-title').textContent = title ? title.textContent : '';
      continue;
    }
    if (active && !detail.hidden) {
      detail.hidden = true;
      if (title) title.setAttribute('aria-expanded', 'false');
      delete boardOpen[id];
    }
    if (detail.parentNode !== row) row.appendChild(detail);
  }
  pane.hidden = !keep;
}
function syncBoardSelection(list) {
  var boxes = list.querySelectorAll('[data-task-select]');
  var n = 0;
  for (var i = 0; i < boxes.length; i++) {
    var box = boxes[i];
    if (box.checked) n++;
    var row = box.closest('.task');
    if (row) row.classList.toggle('task-selected', box.checked);
  }
  if (n) list.setAttribute('data-selecting', 'true');
  else list.removeAttribute('data-selecting');
  var line = list.parentElement && list.parentElement.querySelector('.board-selection');
  if (!line) return;
  // The status line is a live region: it carries the template tag only
  // while it has a count, or the next translateDom() sweep would paint
  // "0 selected" over the blank line every tick.
  if (n) {
    line.setAttribute('data-i18n-template', 'boardSelected');
    line.setAttribute('data-i18n-args', JSON.stringify({ n: n }));
    line.textContent = tr('boardSelected', { n: n });
  } else {
    line.removeAttribute('data-i18n-template');
    line.removeAttribute('data-i18n-args');
    line.textContent = '';
  }
}
// Every box in the list at once — Escape clears (false), Ctrl/Cmd-A takes
// all (true). Each box that actually changes fires its own change event,
// exactly as a click would, so the delegated change listener below stays
// the ONE writer of boardSelected: a whole-list gesture reaches the set the
// next rebuild reads by the same path a single press does, never by a
// second hand on the map.
function setBoardSelection(list, checked) {
  var boxes = list.querySelectorAll('[data-task-select]');
  for (var i = 0; i < boxes.length; i++) setBoardBox(boxes[i], checked);
}
// One box, the same way: Shift+j/k checks the row it leaves and the row it
// lands on through here.
function setBoardBox(box, checked) {
  if (!box || box.checked === checked) return;
  box.checked = checked;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}
function boardKeysHint() {
  var p = el('p', 'board-keys muted');
  for (var i = 0; i < BOARD_KEYS.length; i++) {
    var k = BOARD_KEYS[i];
    if (i) p.appendChild(document.createTextNode(' · '));
    // 'Shift+j/k' splits to Shift, +, j, /, k: keys at even places, joiners between.
    var parts = k[0].split(/([+/])/);
    for (var n = 0; n < parts.length; n++) {
      p.appendChild(n % 2 ? document.createTextNode(parts[n]) : el('kbd', null, parts[n]));
    }
    p.appendChild(document.createTextNode(' '));
    var label = el('span', null, k[2]);
    label.setAttribute('data-i18n', k[1]);
    p.appendChild(label);
  }
  return p;
}
// THE VIEW HEADER (epic 0026 slice 2): the view lives in the query string
// (web/task-view.ts), so a filtered board survives a reload and a shared
// link. A Status, Severity or Source box rewrites it in place (replaceState)
// and rebuilds the list, keeping focus via boardFilterFocus.
var boardFilterFocus = null;
function boardFilterFieldset(view, property, legendKey, wordKeys) {
  return boardChipFieldset('board-filter', legendKey, 'data-task-filter', property, taskViewValues(property), view[property], wordKeys);
}
// The display options (?hide=) after the filters: a box per row property,
// ticked while the row shows it. Filters narrow the list; these change what
// a row shows, so they are their own fieldset and never count as a filter.
var BOARD_DISPLAY_KEYS = { source: 'boardDisplaySource', severity: 'boardDisplaySeverity', dimension: 'boardDisplayDimension', cost: 'boardDisplayCost' };
function boardDisplayFieldset(display) {
  var props = taskDisplayProperties();
  var shown = [];
  for (var i = 0; i < props.length; i++) if (taskDisplayShows(display, props[i])) shown.push(props[i]);
  return boardChipFieldset('board-display', 'boardDisplayShow', 'data-task-display', 'show', props, shown, BOARD_DISPLAY_KEYS);
}
// The grouping (?group=) between the filters and Show: one native radio group,
// so arrow keys move the choice and the fieldset is a single Tab stop.
var BOARD_GROUP_KEYS = { none: 'boardGroupNone', status: 'boardGroupStatus', severity: 'boardGroupSeverity', source: 'boardGroupSource', focus: 'boardGroupFocus' };
function boardGroupFieldset(view) {
  return boardChipFieldset('board-group', 'boardGroup', 'data-task-group', 'group', ['none', 'status', 'severity', 'source', 'focus'], [view.group], BOARD_GROUP_KEYS, true);
}
// A group's head in the list (epic 0026): a list item that is not a .task
// row, so j/k, x, Ctrl+A and the bulk actions pass over it; its heading is
// the group's word and how many tasks the view holds in it. A Focus group
// that is one status wears that status's word.
var TASK_FOCUS_KEYS = {
  focused: 'taskFocusFocused',
  needs_approval: 'taskStatusNeedsApproval',
  urgent: 'taskFocusUrgent',
  next: 'taskFocusNext',
  deferred: 'taskStatusDeferred',
  done: 'taskStatusDone',
};
var BOARD_GROUP_WORDS = { status: TASK_STATUS_KEYS, severity: TASK_SEVERITY_KEYS, source: TASK_SOURCE_KEYS, focus: TASK_FOCUS_KEYS };
function boardGroupHead(group, key, count) {
  var li = el('li', 'task-group');
  var h = el('h4', 'task-group-head');
  var wordKey = BOARD_GROUP_WORDS[group][key];
  var word = el('span', null, wordKey ? tr(wordKey) : key);
  if (wordKey) word.setAttribute('data-i18n', wordKey);
  h.appendChild(word);
  h.appendChild(document.createTextNode(' '));
  h.appendChild(el('span', 'task-group-count', String(count)));
  li.appendChild(h);
  return li;
}
// One fieldset of chip-styled native checkboxes (radios when radio is set):
// a box per value, each carrying attr=key, ticked when checked lists its value.
function boardChipFieldset(cls, legendKey, attr, key, values, checked, wordKeys, radio) {
  var fs = el('fieldset', cls);
  var legend = el('legend', null, tr(legendKey));
  legend.setAttribute('data-i18n', legendKey);
  fs.appendChild(legend);
  var refocus = null;
  for (var i = 0; i < values.length; i++) {
    var option = el('label', 'board-filter-option');
    var box = el('input');
    box.type = radio ? 'radio' : 'checkbox';
    if (radio) box.name = cls;
    box.value = values[i];
    box.setAttribute(attr, key);
    box.checked = checked.indexOf(values[i]) >= 0;
    option.appendChild(box);
    // The key goes through a variable: english-heads.test.ts refuses a tr()
    // call that composes its key inline, where no literal spells it.
    var wordKey = wordKeys[values[i]];
    var word = el('span', null, tr(wordKey));
    word.setAttribute('data-i18n', wordKey);
    option.appendChild(word);
    fs.appendChild(option);
    if (boardFilterFocus === key + ':' + values[i]) refocus = box;
  }
  if (refocus) {
    boardFilterFocus = null;
    setTimeout(function () { refocus.focus(); }, 0); // once the card is attached
  }
  return fs;
}
// A row detail's history (epic 0026 slice 1): how many firings worked the
// task and what they cost, then the newest ones the loaded flight log holds,
// newest first — how each ended, the slice or complete it reported, its
// commit and its cost — and how many older ones it leaves to the flight log.
// Every line rides the translateDom() sweep: counts as data-i18n-template
// with their args, words as data-i18n. An unpriced firing (a Codex or Gemini
// run, epic 0036) reads "unpriced", and the head names such firings beside
// the priced total, as the TASK BURN chip does, never as $0.00.
var TASK_HISTORY_MAX = 5;
function taskHistoryText(tag, cls, key, args) {
  var node = el(tag, cls, tr(key, args));
  if (args) {
    node.setAttribute('data-i18n-template', key);
    node.setAttribute('data-i18n-args', JSON.stringify(args));
  } else {
    node.setAttribute('data-i18n', key);
  }
  return node;
}
function taskHistorySection(t, log) {
  var history = taskHistoryOf(t, log, TASK_HISTORY_MAX);
  var box = el('div', 'task-detail-history');
  if (!history.firings) {
    box.appendChild(taskHistoryText('p', 'task-detail-meta muted', 'taskHistoryNone'));
    return box;
  }
  var totalKey = history.firings === 1 ? 'taskHistoryOne' : 'taskHistoryMany';
  var totalCost = history.unpriced >= history.firings ? 'unpriced'
    : fmtCost(history.cost) + (history.unpriced > 0 ? ' + ' + history.unpriced + ' unpriced' : '');
  box.appendChild(taskHistoryText('p', 'task-detail-meta', totalKey, { n: history.firings, cost: totalCost }));
  if (history.lines.length) {
    var list = el('ol', 'task-history');
    list.setAttribute('aria-label', tr('taskHistoryList'));
    list.setAttribute('data-i18n-aria', 'taskHistoryList');
    for (var hi = 0; hi < history.lines.length; hi++) {
      var line = history.lines[hi];
      var item = el('li', 'task-history-line');
      item.appendChild(el('span', 'flight-verdict flight-' + line.verdict.split(' ')[0], line.verdict));
      if (line.completion) {
        var completionKey = line.completion === 'complete' ? 'taskHistoryComplete' : 'taskHistorySlice';
        item.appendChild(taskHistoryText('span', 'task-history-completion', completionKey));
      }
      if (line.subject) item.appendChild(el('span', 'task-history-subject', line.subject));
      var lineCost = line.cost === null ? 'unpriced' : fmtCost(line.cost);
      var lineMeta = el('span', 'task-history-meta muted', lineCost + ' · ' + fmtAgo(line.at));
      if (line.sha) {
        lineMeta.appendChild(document.createTextNode(' · '));
        lineMeta.appendChild(el('code', null, line.sha));
      }
      item.appendChild(lineMeta);
      list.appendChild(item);
    }
    box.appendChild(list);
  }
  if (history.older > 0) {
    box.appendChild(taskHistoryText('p', 'task-detail-meta muted', 'taskHistoryOlder', { n: history.older }));
  }
  return box;
}
// A row detail's claim (epic 0026 slice 1): on a queued or in-flight task,
// the flight instance holding its board claim, or that none holds it. No
// flight can claim a task awaiting approval, done or deferred, so those draw
// no line; a done task's assignee is who finished it, not a live lease.
function taskClaimLine(t) {
  if (t.status !== 'queued' && t.status !== 'in_progress') return null;
  if (t.claimedBy) return taskHistoryText('p', 'task-detail-meta task-detail-claim', 'taskClaimBy', { who: String(t.claimedBy) });
  return taskHistoryText('p', 'task-detail-meta task-detail-claim muted', 'taskClaimNone');
}
// A row detail's provenance (epic 0026 slice 1): how the task reached the
// board, in a sentence the row's one-word source chip only hints at — and it
// stays when ?hide=source drops that chip. A GitHub task names its issue and,
// on a project whose origin is on GitHub, links it. The sentence and the link
// are sibling nodes, since the translateDom() sweep rewrites a tagged node's
// whole text.
function taskProvenanceLine(t, githubRepo) {
  var from = taskProvenanceOf(t.source, t.id, githubRepo);
  var line = el('p', 'task-detail-meta task-detail-provenance');
  var args = from.issue === null ? undefined : { n: from.issue };
  line.appendChild(taskHistoryText('span', null, from.key, args));
  if (from.url) {
    line.appendChild(document.createTextNode(' '));
    var link = taskHistoryText('a', null, 'taskFromGithubOpen', args);
    link.setAttribute('href', from.url);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    line.appendChild(link);
  }
  return line;
}
// "Showing n of m" (a status line) and the Clear button.
function boardFilterNote(shown, total) {
  var p = el('p', 'board-filter-note muted');
  var args = { n: shown, total: total };
  var count = el('span', null, tr('boardFilterShowing', args));
  count.setAttribute('role', 'status');
  count.setAttribute('data-i18n-template', 'boardFilterShowing');
  count.setAttribute('data-i18n-args', JSON.stringify(args));
  p.appendChild(count);
  p.appendChild(document.createTextNode(' '));
  var clear = el('button', 'board-filter-clear', tr('boardFilterClear'));
  clear.type = 'button';
  clear.setAttribute('data-task-filter-clear', '');
  clear.setAttribute('data-i18n', 'boardFilterClear');
  p.appendChild(clear);
  return p;
}
function setTaskView(view) {
  history.replaceState(history.state, '', location.pathname + taskViewSearch(view, location.search) + location.hash);
  rerenderSoon();
}
function tasksSection(c) {
  var tasks = c.tasks || [];
  var anyFocus = taskFocusActive(tasks);
  // Rows, column counts and the auto view read what the URL's view shows.
  var view = parseTaskView(location.search);
  var filtered = view.status.length + view.severity.length + view.source.length > 0;
  var grouped = view.group !== 'none';
  // What each row draws reads the URL's display options (?hide=).
  var display = parseTaskDisplay(location.search);
  var showSource = taskDisplayShows(display, 'source');
  var showSeverity = taskDisplayShows(display, 'severity');
  var showDimension = taskDisplayShows(display, 'dimension');
  var showCost = taskDisplayShows(display, 'cost');
  var shown = tasks;
  if (filtered) {
    shown = [];
    for (var si = 0; si < tasks.length; si++) if (taskMatchesView(tasks[si], view)) shown.push(tasks[si]);
  }
  var wrap = el('article', 'card');
  // Epic 0025 (icon system): the heading carries a leading target icon in
  // focus mode instead of baking 🎯 into the STRINGS text — setSweptText()
  // (locale.ts) already keeps a leading <svg class="icon"> child through
  // every translateDom() sweep, so the icon survives a locale switch same
  // as panelHeading()'s. Outside focus mode it leads with the square-kanban
  // the Board tab draws, so the icon still tells the two modes apart.
  var head = el('h3', 'detail-h');
  head.appendChild(iconEl(anyFocus ? 'target' : 'square-kanban'));
  head.appendChild(document.createTextNode(anyFocus ? tr('tasksFocusMode') : tr('tasks')));
  head.setAttribute('data-i18n', anyFocus ? 'tasksFocusMode' : 'tasks');
  wrap.appendChild(head);
  var boardView = boardViewStored();
  if (boardView === 'auto' && boardFlowGroups(shown) < 2) boardView = 'list';
  // The columns are a status grouping of their own, so a grouped view is a
  // list with heads and offers no columns toggle.
  if (grouped) boardView = 'list';
  wrap.setAttribute('data-board-view', boardView);
  if (!grouped) {
    var viewToggle = el('button', 'board-view-toggle');
    viewToggle.type = 'button';
    viewToggle.setAttribute('data-board-view-toggle', c.id);
    boardViewToggleLabel(viewToggle, boardView);
    wrap.appendChild(viewToggle);
  }
  // i18n (board web-msnsndki-dz3vn1): the two notes and the per-task decision
  // buttons below carry their English default AND a data-i18n tag; the card
  // rides the same translateDom() sweep its heading already does (the fleet
  // page's per-tick sweep and the project page's), so no local sweep here.
  if (anyFocus) {
    var focusNote = el('p', 'focus-note', 'Focus locked: flights work ONLY the focused task(s) until done.');
    focusNote.setAttribute('data-i18n', 'tasksFocusNote');
    wrap.appendChild(focusNote);
  }
  if (!tasks.length) {
    var emptyNote = el('p', 'muted', 'No tasks yet — add one below, or let the autopilot seed its own board as it flies.');
    emptyNote.setAttribute('data-i18n', 'tasksEmpty');
    wrap.appendChild(emptyNote);
  } else {
    wrap.appendChild(boardFilterFieldset(view, 'status', 'boardFilterStatus', TASK_STATUS_KEYS));
    wrap.appendChild(boardFilterFieldset(view, 'severity', 'boardFilterSeverity', TASK_SEVERITY_KEYS));
    wrap.appendChild(boardFilterFieldset(view, 'source', 'boardFilterSource', TASK_SOURCE_KEYS));
    wrap.appendChild(boardGroupFieldset(view));
    wrap.appendChild(boardDisplayFieldset(display));
    if (filtered) wrap.appendChild(boardFilterNote(shown.length, tasks.length));
    var colCounts = { queued: 0, active: 0, done: 0 };
    for (var ci = 0; ci < shown.length; ci++) {
      var cs = shown[ci].status;
      if (cs === 'queued') colCounts.queued++;
      else if (cs === 'in_progress' || cs === 'needs_approval') colCounts.active++;
      else colCounts.done++;
    }
    var columns = el('p', 'board-columns');
    var colKeys = [['boardColQueued', 'Queued', colCounts.queued], ['boardColActive', 'In flight · needs you', colCounts.active], ['boardColDone', 'Done', colCounts.done]];
    for (var ck = 0; ck < colKeys.length; ck++) {
      var colEl = el('span', 'board-column-head');
      var colLabel = el('span', null, colKeys[ck][1]);
      colLabel.setAttribute('data-i18n', colKeys[ck][0]);
      colEl.appendChild(colLabel);
      colEl.appendChild(el('span', 'board-column-count', String(colKeys[ck][2])));
      columns.appendChild(colEl);
    }
    wrap.appendChild(columns);
    wrap.appendChild(boardKeysHint());
    // "N selected" (epic 0026 row selection): role=status so a screen reader
    // hears the count move; blank — and, via CSS, zero-height — with no set.
    var selectionLine = el('p', 'board-selection');
    selectionLine.setAttribute('role', 'status');
    wrap.appendChild(selectionLine);
    var ul = el('ul', 'tasks');
    // Announcements for keyboard reorder (research: live region, GitHub pattern).
    var live = el('p', 'sr-only');
    live.setAttribute('aria-live', 'polite');
    live.id = 'task-reorder-live';
    wrap.appendChild(live);
    var openIdx = 0;
    // Closed (done/deferred) history is capped to a chunk; the open queue
    // above it is never truncated — recentTasks() already sorts open before
    // closed, so closed rows are the contiguous tail of the tasks array.
    var queueCounts = taskQueueCounts(shown, openTaskHistory[c.id], TASK_HISTORY_CHUNK);
    var openCount = queueCounts.openCount;
    var closedTotal = queueCounts.closedTotal;
    var closedVisible = queueCounts.closedVisible;
    // QUEUE FORECAST (board web-msnsxugi-99uxhx): at the recent completion
    // pace, when does the open queue drain — an extrapolation that says so.
    // The whole queue, whatever the view shows.
    var queueOpen = filtered ? taskQueueCounts(tasks, openTaskHistory[c.id], TASK_HISTORY_CHUNK).openCount : openCount;
    var forecast = queueForecastMeta(queueOpen, c.flightLog || [], fmtCost);
    if (forecast) {
      var forecastEl = el('p', 'queue-forecast muted', forecast.text);
      forecastEl.setAttribute('tabindex', '0');
      forecastEl.setAttribute('data-tip', forecast.tip);
      forecastEl.setAttribute('aria-label', forecast.tip);
      wrap.appendChild(forecastEl);
    }
    // The rows drawn: the closed history capped in board order, then, in a
    // grouped view, split into its groups — each head counting what the view
    // holds in its group, capped history included.
    var rows = [];
    var closedIdx = 0;
    for (var ri = 0; ri < shown.length; ri++) {
      var isClosed = shown[ri].status === 'done' || shown[ri].status === 'deferred';
      if (isClosed && ++closedIdx > closedVisible) continue;
      rows.push(shown[ri]);
    }
    var headAt = {};
    if (grouped) {
      var groupSizes = {};
      var viewGroups = groupTasksForView(shown, view.group);
      for (var gi = 0; gi < viewGroups.length; gi++) groupSizes[viewGroups[gi].key] = viewGroups[gi].tasks.length;
      var rowGroups = groupTasksForView(rows, view.group);
      rows = [];
      for (var gj = 0; gj < rowGroups.length; gj++) {
        headAt[rows.length] = boardGroupHead(view.group, rowGroups[gj].key, groupSizes[rowGroups[gj].key]);
        rows = rows.concat(rowGroups[gj].tasks);
      }
    }
    for (var i = 0; i < rows.length; i++) {
      var t = rows[i];
      if (headAt[i]) ul.appendChild(headAt[i]);
      var isOpen = t.status !== 'done' && t.status !== 'deferred';
      // Reorder/focus apply only to WORKABLE tasks — a proposal awaiting the
      // operator's approve/reject decision can't be prioritized or focused yet.
      var isWorkable = t.status === 'queued' || t.status === 'in_progress';
      var li = el('li', 'task' + (t.focus ? ' task-focused' : anyFocus ? ' task-dimmed' : ''));
      li.setAttribute('data-task-id', t.id);
      li.setAttribute('data-task-status', t.status);
      // The leading selection checkbox (epic 0026 row selection, above):
      // first in DOM order so it is the row's leading element for the eye,
      // the Tab order and a screen reader alike. Its accessible name is the
      // task's title behind a {name} template, so a locale switch repaints
      // it in place. Checked state reads back from boardSelected on rebuild.
      var selectBox = el('input', 'task-select');
      selectBox.type = 'checkbox';
      selectBox.setAttribute('data-task-select', t.id);
      selectBox.checked = !!boardSelected[t.id];
      selectBox.setAttribute('aria-label', tr('taskSelectAria', t.title));
      selectBox.setAttribute('data-i18n-aria-template', 'taskSelectAria');
      selectBox.setAttribute('data-i18n-name', t.title);
      li.appendChild(selectBox);
      if (isWorkable) openIdx++;
      // Reorder posts the order the list shows, so a filtered or grouped list offers none.
      if (isWorkable && !filtered && !grouped) {
        // Pointer drag reorder — the primary interaction for sighted mouse/touch
        // users; feeds the SAME /api/task/reorder as the ↑/↓ buttons below,
        // which stay the accessible primary for keyboard/screen-reader users.
        li.setAttribute('draggable', 'true');
        var handle = el('span', 'task-drag-handle');
        handle.appendChild(iconEl('grip-vertical'));
        handle.setAttribute('aria-hidden', 'true');
        // data-tip (not title) to match the shell's shared tooltip primitive —
        // no tabindex here: this is decorative (aria-hidden) and drag-reorder
        // already has an accessible equivalent in the ↑/↓ buttons below, so it
        // must stay out of the keyboard focus order rather than become a
        // focusable-but-hidden element.
        handle.setAttribute('data-tip', 'Drag to reorder');
        // Tip only — decorative (aria-hidden), so there is no aria-label to
        // translate; the [data-i18n-tip] sweep repaints it on a locale switch.
        handle.setAttribute('data-i18n-tip', 'taskDragTip');
        li.appendChild(handle);
        // Reorder controls — the accessible primary (keyboard-first; no-DnD-quirks).
        // Epic 0025: each face is a vendored arrow stroke (was a ↑/↓ glyph);
        // the aria-label below is its only name.
        var up = el('button', 'task-move');
        up.appendChild(iconEl('arrow-up'));
        up.setAttribute('type', 'button');
        up.setAttribute('data-task-move', 'up');
        var upTip = taskMoveTip('up', t.title, openIdx, openCount);
        up.setAttribute('data-tip', upTip);
        up.setAttribute('aria-label', upTip);
        var down = el('button', 'task-move');
        down.appendChild(iconEl('arrow-down'));
        down.setAttribute('type', 'button');
        down.setAttribute('data-task-move', 'down');
        var downTip = taskMoveTip('down', t.title, openIdx, openCount);
        down.setAttribute('data-tip', downTip);
        down.setAttribute('aria-label', downTip);
        li.appendChild(up);
        li.appendChild(down);
      }
      if (isWorkable) {
        // Focus toggle — the operator's WIP-limit-1 lock.
        var focusBtn = el('button', 'task-focus-btn' + (t.focus ? ' on' : ''));
        focusBtn.appendChild(iconEl('target'));
        focusBtn.setAttribute('type', 'button');
        focusBtn.setAttribute('data-task-focus', t.id);
        focusBtn.setAttribute('aria-pressed', String(!!t.focus));
        var focusTip = taskFocusTip(t.title, !!t.focus);
        focusBtn.setAttribute('data-tip', focusTip);
        focusBtn.setAttribute('aria-label', focusTip);
        li.appendChild(focusBtn);
        // Unpin (🔓) — only on a row the operator explicitly reordered
        // (t.pinned); releases the pin so the next triage ranks it
        // automatically. /api/task/unpin has existed since v16 but until now
        // was reachable only by a direct API call, never from this UI.
        if (t.pinned) {
          var unpinBtn = el('button', 'task-unpin-btn');
          unpinBtn.appendChild(iconEl('lock-open'));
          unpinBtn.setAttribute('type', 'button');
          unpinBtn.setAttribute('data-task-unpin', t.id);
          var unpinTip = taskUnpinTip(t.title);
          unpinBtn.setAttribute('data-tip', unpinTip);
          unpinBtn.setAttribute('aria-label', unpinTip);
          li.appendChild(unpinBtn);
        }
      }
      li.appendChild(statusPill('pill task-', t.status, TASK_STATUS_KEYS, TASK_STATUS_ICONS));
      // Title itself was the last silent element on the row — TaskEntry carries
      // at/priority but nothing ever displayed them (app-wide interactivity
      // audit v2 follow-up: every panel drills down).
      var titleEl = el('span', 'task-title', t.title);
      titleEl.setAttribute('tabindex', '0');
      // The title is the row's disclosure button (epic 0026, Enter): it
      // opens the read-only detail built at the end of the row, below.
      var detailId = 'task-detail-' + t.id;
      titleEl.setAttribute('role', 'button');
      titleEl.setAttribute('aria-expanded', String(!!boardOpen[t.id]));
      titleEl.setAttribute('aria-controls', detailId);
      var titleTipMeta = taskTitleTip(t.at, t.priority, fmtAgo, t.body);
      titleEl.setAttribute('data-tip', titleTipMeta.tip);
      // D1 ATTRIBUTE PAYLOAD (epic 0015): the title's own text already gives
      // it an accessible name, so the tip's facts ride aria-describedby into
      // a visually-hidden span instead of a title-prefixed aria-label that
      // would duplicate data-tip verbatim.
      var titleDescId = 'task-title-desc-' + t.id;
      titleEl.setAttribute('aria-describedby', titleDescId);
      li.appendChild(titleEl);
      var titleDesc = el('span', 'sr-only', titleTipMeta.tip);
      titleDesc.id = titleDescId;
      li.appendChild(titleDesc);
      if (showSource && t.source === 'self') {
        li.appendChild(
          tipChip(
            'proposed',
            'The autopilot proposed this task itself — it stays out of the flight queue until you approve or reject it',
            'Self-proposed task, awaiting your approval',
            'chip-proposed',
            'sparkles',
          ),
        );
      }
      if (showSource && t.source === 'inbox') {
        li.appendChild(
          tipChip(
            'inbox',
            'Auto-triaged from a note you dropped in INBOX/ — already queued, no approval needed',
            'From your INBOX, auto-triaged into this task',
            'chip-inbox',
            'inbox',
          ),
        );
      }
      if (showSource && t.source === 'backlog') {
        li.appendChild(
          tipChip(
            'backlog',
            'The autopilot lifted this from an open docs/BACKLOG-999.md item — it stays out of the flight queue until you approve or reject it',
            'Backlog-sourced task, awaiting your approval',
            'chip-backlog',
            'clipboard-list',
          ),
        );
      }
      if (showSeverity && t.severity) {
        var sevChip = taskSeverityChip(t.severity);
        li.appendChild(tipChip(sevChip[0], sevChip[1], sevChip[2], sevChip[3]));
      }
      if (showDimension && t.dimension) {
        var dimChip = taskDimensionChip(String(t.dimension));
        li.appendChild(tipChip(dimChip[0], dimChip[1], dimChip[2]));
      }
      var burn = taskBurnOf(t.id, c.flightLog);
      if (showCost && burn.slices > 0) {
        var burnLabel = taskBurnLabel(burn, fmtCost, fmtDuration);
        // D1 ATTRIBUTE PAYLOAD (epic 0015, measured 08-28: 3,925 chars/row):
        // aria-label carries the same short text the chip already shows, not
        // the tip's full explanatory sentence duplicated verbatim.
        li.appendChild(tipChip(burnLabel.text, burnLabel.tip, 'Burn: ' + burnLabel.text, 'chip-burn', 'flame'));
      }
      if (t.isRunaway) {
        var runawayTip = taskRunawayTip(t.cumulativeCostUsd, t.firingCount, fmtCost, t.unpricedFirings);
        var runawayAriaLabel = taskRunawayAriaLabel(
          t.cumulativeCostUsd,
          t.firingCount,
          fmtCost,
          t.unpricedFirings,
        );
        li.appendChild(tipChip('runaway', runawayTip, runawayAriaLabel, 'chip-runaway', 'triangle-alert'));
      }
      // ADAPTIVE TASK BUDGET (board web-msnt26wf-wnv3w7): a task that has
      // hit the turn cap before suggests the next firing needs more than the
      // default budget — surfaced here rather than only in the triage
      // prompt, so the operator sees the risk before assigning the task too.
      var budgetSignal = taskBudgetSignalOf(t.id, c.flightLog);
      var suggestedBudget = suggestedTurnBudget(budgetSignal.turnCapped, DEFAULT_FIRING_TURNS);
      if (suggestedBudget) {
        var budgetTip = taskBudgetRiskTip(budgetSignal.turnCapped, suggestedBudget, DEFAULT_FIRING_TURNS);
        li.appendChild(
          tipChip(
            'try ' + suggestedBudget + 't',
            budgetTip,
            'Budget risk: try ' + suggestedBudget + ' turns',
            'chip-budget-risk',
            'timer',
          ),
        );
      } else if (t.dimension) {
        // Breadth fallback (board web-msnt26wf-wnv3w7): this task has never
        // itself turn-capped, but if OTHER tasks in the same dimension have,
        // that is still a useful risk signal BEFORE working it — "similar
        // work" standing in for the file/hub breadth this task hasn't
        // touched yet.
        var dimSignal = taskDimensionBudgetSignalOf(t, tasks, c.flightLog);
        var dimSuggested = suggestedTurnBudget(dimSignal.turnCapped, DEFAULT_FIRING_TURNS);
        if (dimSuggested) {
          var dimTip = taskDimensionBudgetRiskTip(
            t.dimension,
            dimSignal.turnCapped,
            dimSuggested,
            DEFAULT_FIRING_TURNS,
          );
          li.appendChild(
            tipChip(
              'try ' + dimSuggested + 't?',
              dimTip,
              'Budget risk from similar work: try ' + dimSuggested + ' turns',
              'chip-budget-risk-dim',
              'timer',
            ),
          );
        }
      }
      if (t.status === 'queued') {
        var stalenessDays = taskStalenessDays(t.at, Date.now());
        if (stalenessDays >= STALE_TASK_DAYS) {
          var staleTip = taskStalenessTip(stalenessDays);
          li.appendChild(
            tipChip(
              stalenessDays + 'd stale',
              staleTip,
              'Stale: ' + stalenessDays + (stalenessDays === 1 ? ' day' : ' days'),
              'chip-stale',
              'clock',
            ),
          );
        }
      }
      if (t.status === 'needs_approval') {
        // The operator's decision on a PROPOSED task: approve → workable queue,
        // reject → gone. Until then flights skip it entirely. Each decision
        // button leads with a stroke icon (epic 0025) where its label once
        // baked in ✓/✗; setSweptText() keeps the icon across a locale switch.
        var approveBtn = el('button', 'task-done-btn task-approve-btn');
        approveBtn.appendChild(iconEl('check'));
        approveBtn.appendChild(document.createTextNode(tr('taskApprove')));
        approveBtn.setAttribute('type', 'button');
        approveBtn.setAttribute('data-i18n', 'taskApprove');
        approveBtn.setAttribute('data-task-approve', t.id);
        var approveTip = taskActionTip('approve', t.title);
        approveBtn.setAttribute('data-tip', approveTip);
        approveBtn.setAttribute('aria-label', approveTip);
        li.appendChild(approveBtn);
        var rejectBtn = el('button', 'task-delete-btn task-reject-btn');
        rejectBtn.appendChild(iconEl('x'));
        rejectBtn.appendChild(document.createTextNode(tr('taskReject')));
        rejectBtn.setAttribute('type', 'button');
        rejectBtn.setAttribute('data-i18n', 'taskReject');
        rejectBtn.setAttribute('data-task-delete', t.id);
        rejectBtn.setAttribute('data-confirm', 'no');
        var rejectTip = taskActionTip('reject', t.title);
        rejectBtn.setAttribute('data-tip', rejectTip);
        rejectBtn.setAttribute('aria-label', rejectTip);
        li.appendChild(rejectBtn);
      } else if (isOpen) {
        var doneBtn = el('button', 'task-done-btn');
        doneBtn.appendChild(iconEl('check'));
        doneBtn.appendChild(document.createTextNode(tr('taskDone')));
        doneBtn.setAttribute('type', 'button');
        doneBtn.setAttribute('data-i18n', 'taskDone');
        doneBtn.setAttribute('data-task-done', t.id);
        var doneTip = taskActionTip('done', t.title);
        doneBtn.setAttribute('data-tip', doneTip);
        doneBtn.setAttribute('aria-label', doneTip);
        li.appendChild(doneBtn);
        var delBtn = el('button', 'task-delete-btn');
        delBtn.appendChild(iconEl('trash-2'));
        delBtn.setAttribute('type', 'button');
        delBtn.setAttribute('data-task-delete', t.id);
        delBtn.setAttribute('data-confirm', 'yes');
        delBtn.setAttribute('data-name', t.title);
        var delTip = taskActionTip('delete', t.title);
        delBtn.setAttribute('data-tip', delTip);
        delBtn.setAttribute('aria-label', delTip);
        li.appendChild(delBtn);
      }
      // The row's read-only detail (epic 0026, Enter): the WHOLE body the
      // title tip cuts at 240 characters, then the id and age, where it came
      // from, its claim, then the firings that worked it — its own line under
      // the row, hidden until the title opens it.
      var detail = el('div', 'task-detail');
      detail.id = detailId;
      detail.setAttribute('data-task-detail', t.id);
      detail.hidden = !boardOpen[t.id];
      var bodyText = t.body && String(t.body).trim();
      var bodyEl = el('p', bodyText ? 'task-detail-body' : 'task-detail-body muted', bodyText || tr('taskDetailEmpty'));
      if (!bodyText) bodyEl.setAttribute('data-i18n', 'taskDetailEmpty');
      detail.appendChild(bodyEl);
      var detailMeta = el('p', 'task-detail-meta muted');
      detailMeta.appendChild(el('code', null, t.id));
      detailMeta.appendChild(document.createTextNode(' · ' + taskTitleTip(t.at, t.priority, fmtAgo).tip));
      detail.appendChild(detailMeta);
      detail.appendChild(taskProvenanceLine(t, c.githubRepo));
      var claimLine = taskClaimLine(t);
      if (claimLine) detail.appendChild(claimLine);
      detail.appendChild(taskHistorySection(t, c.flightLog));
      li.appendChild(detail);
      // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): a
      // heavily-tagged task row can carry the status pill, the title, and
      // several informational chips at once (source/severity/dimension/burn/
      // runaway/budget-risk/stale) — each used to be its own Tab stop,
      // multiplying tab stops per row the same way the fleet-card gauge
      // segments and heatmap cells did before their own D1 slices. The chips
      // got their own roving group first; the pill and title were the
      // remaining per-item stops flagged then. All three kinds are now ONE
      // roving group — only the pill (first in DOM order) is a Tab stop; the
      // keydown/focusin handlers below move it. Read straight off the row's
      // own [tabindex] elements (not a shared index), since many task rows
      // exist at once.
      seedRoving(li, '[tabindex]');
      ul.appendChild(li);
    }
    wrap.appendChild(ul);
    // The split pane (syncTaskPane above): right after the list, so the
    // card's two-column grid from lg seats it beside the rows; hidden and
    // empty until a row opens into it. A named section (a region landmark),
    // not an aside: the detail is the selection's main content, nothing
    // tangential, and axe wants a complementary landmark at the top level.
    var taskPane = el('section', 'task-pane');
    taskPane.hidden = true;
    taskPane.setAttribute('aria-label', tr('taskPane'));
    taskPane.setAttribute('data-i18n-aria', 'taskPane');
    taskPane.appendChild(el('h4', 'task-pane-title'));
    wrap.appendChild(taskPane);
    syncBoardSelection(ul);
    syncTaskPane(wrap);
    if (closedTotal > closedVisible) {
      var historyBtn = document.createElement('button');
      historyBtn.type = 'button';
      historyBtn.className = 'flight-more';
      historyBtn.setAttribute('data-task-history-more', c.id);
      var historyMeta = taskHistoryMoreMeta(closedVisible, closedTotal, TASK_HISTORY_CHUNK);
      historyBtn.textContent = historyMeta.text;
      historyBtn.setAttribute('data-tip', historyMeta.tip);
      historyBtn.setAttribute('aria-label', historyMeta.tip);
      wrap.appendChild(historyBtn);
    }
  }
  // Add a task — the human side of the board (source: dashboard).
  // Cached like the page's panels: a tick must not eat what is being typed.
  wrap.appendChild(cachedPanel(c.id, 'task-add', '', function () {
    var form = document.createElement('form');
    form.className = 'task-add';
    form.setAttribute('data-task-add', c.id);
    var label = el('label', null, 'New task');
    label.setAttribute('for', 'task-new-title');
    label.setAttribute('data-i18n', 'taskNewLabel');
    var input = document.createElement('input');
    input.type = 'text';
    input.id = 'task-new-title';
    input.name = 'title';
    input.setAttribute('data-i18n-placeholder', 'taskNewPlaceholder');
    input.autocomplete = 'off';
    // Epic 0025: leads with the zoom bar's plus, decorative beside the words;
    // a submit only disables it, and the locale sweep keeps a leading icon.
    var btn = el('button', null, 'Add');
    btn.prepend(iconEl('plus'));
    btn.setAttribute('type', 'submit');
    btn.setAttribute('data-i18n', 'taskAdd');
    // The visible words are the accessible name (WCAG 2.5.3); the tip is only
    // a tip, and the page's own sweep fills it — the inbox below does the same.
    btn.setAttribute('data-i18n-tip', 'taskAddTip');
    form.appendChild(label);
    form.appendChild(input);
    form.appendChild(btn);
    return form;
  }));
  // Drop a note into the operator's own INBOX/ (backlog I) — a free-form
  // message every firing reads fresh at the start, ahead of ORIENT, distinct
  // from the structured task board above. The heading stays a plain,
  // always-visible label (detail-panel-i18n.test.ts's existing contract),
  // but the form itself — a rare, occasional action — now sits behind a
  // closed-by-default <details> (UX weakness sweep, epic 0015, board
  // web-mtju8ekq-dlpe9n, cut 2 of 3), the same shape the Contribute-upstream
  // PR form and soulEditorPanel's .soul-editor already use.
  var inboxH = el('h3', 'detail-h', 'Inbox');
  inboxH.setAttribute('data-i18n', 'inbox');
  wrap.appendChild(inboxH);
  wrap.appendChild(cachedPanel(c.id, 'inbox', '', function () {
    var inboxDetails = document.createElement('details');
    inboxDetails.className = 'inbox-details';
    // Epic 0025 slice 2 continuation (icons, board web-mtzpcw6f-26443t): an
    // inbox icon replaces the 📝 glyph STRINGS used to bake into the summary
    // text — setSweptText() (features/locale.ts) already keeps a leading icon
    // child across the [data-i18n] sweep this summary carries, and the
    // summary > .icon spacing rule (layout-css.ts) already covers this tag.
    var inboxSummary = el('summary', 'inbox-summary');
    inboxSummary.appendChild(iconEl('inbox'));
    inboxSummary.appendChild(document.createTextNode('Drop a note'));
    inboxSummary.setAttribute('data-i18n', 'inboxSummary');
    inboxDetails.appendChild(inboxSummary);
    var inboxForm = document.createElement('form');
    inboxForm.className = 'inbox-add';
    inboxForm.setAttribute('data-inbox-add', c.id);
    var inboxLabelId = 'inbox-new-message-' + c.id;
    var inboxLabel = el('label', null, 'Drop a note for the next firing');
    inboxLabel.setAttribute('for', inboxLabelId);
    inboxLabel.setAttribute('data-i18n', 'inboxNoteLabel');
    var inboxTextarea = document.createElement('textarea');
    inboxTextarea.id = inboxLabelId;
    inboxTextarea.name = 'message';
    inboxTextarea.rows = 3;
    inboxTextarea.setAttribute('data-i18n-placeholder', 'inboxNotePlaceholder');
    // Epic 0025: leads with the inbox its summary draws, the way the triage
    // runs take their heading's icon.
    var inboxBtn = el('button', null, 'Drop note');
    inboxBtn.prepend(iconEl('inbox'));
    inboxBtn.setAttribute('type', 'submit');
    inboxBtn.setAttribute('data-i18n', 'inboxDropNote');
    inboxBtn.setAttribute('data-i18n-tip', 'inboxDropNoteTip');
    inboxForm.appendChild(inboxLabel);
    inboxForm.appendChild(inboxTextarea);
    inboxForm.appendChild(inboxBtn);
    inboxDetails.appendChild(inboxForm);
    var inboxStatus = el('p', 'sr-only');
    inboxStatus.setAttribute('aria-live', 'polite');
    inboxStatus.id = 'inbox-status-' + c.id;
    inboxDetails.appendChild(inboxStatus);
    return inboxDetails;
  }));
  return wrap;
}
// Roving-tabindex keyboard support for the task-row pill/title/chips built
// above (.task [tabindex]), via the shared wireRoving() helper (defined
// alongside the language-bar wiring above). Many task rows exist at once, so
// like the language bar (and unlike the single global live-workers strip),
// state lives in each row's own tabindex attributes rather than a shared
// module-level index — wireRoving() re-derives the group's items fresh on
// every key/focus event rather than caching them.
wireRoving('.task [tabindex]', '.task');
// j/k row-to-row navigation (epic 0026 "the tasks screen" slice 1, board
// web-mtywp82m-zodn7z) — the Linear/Gmail-style single-selection cursor the
// epic's row-anatomy spec calls for, orthogonal to wireRoving above (that
// group moves the Tab stop WITHIN one row's own pill/title/chips via
// Left/Right/Home/End; this one jumps focus BETWEEN rows). It lands on the
// destination row's title span rather than adding a second, competing
// roving-tabindex layer on the list item itself — every row already carries
// exactly one wireRoving Tab stop, and the title is unconditionally
// focusable (D1 ATTRIBUTE PAYLOAD, above) regardless of which row's control
// last had focus. j/k (not only Arrow keys) mirrors the keeper queue's own
// keydown convention (features/subject-nav.ts's keeperQueueKeydown).
// Escape blurs back out. a/d act on the row under the cursor (the epic's
// "a approve, d done"): each presses the row's OWN button, so the keystroke
// shares the button's fetch, disable-while-pending and refresh path exactly,
// and is a no-op on a row that has no such button (a done row; 'a' on a
// queued one). Single-letter keys stay WCAG 2.1.4-clean because they only
// fire with focus inside a task row. x toggles the row's selection box
// (boardSelected, above) the same press-the-row's-own-control way; Escape
// is two-stage like a search field's — with a set, the first press clears
// it and keeps the cursor where it is, the next one leaves. Ctrl/Cmd-A
// (Linear's "takes all") is the one modifier chord the board claims: with
// the cursor in a row it checks every box in that row's list and stops the
// browser's own select-all, and nowhere else — a text field elsewhere on the
// page keeps the native chord. No text field lives inside a row (the boxes,
// the title, the chips and the buttons are its only stops), so the row test
// alone is the guard. Shift+j/k (Linear's "Shift extends") moves like j/k
// and checks both the row it leaves and the row it lands on, so walking a run
// with Shift held selects the run. It only ever adds — walking back keeps the
// run; x unticks one row, Escape clears the lot. At either end of the list it
// does nothing, as j/k does. Enter presses the row's title, which opens its
// read-only detail (the click listener below) — from anywhere in the row but
// one of its buttons, which answer Enter natively; Space does it on the title
// alone, as a button's Space does. The lg split pane stays a follow-up slice.
var BOARD_ACTION_KEYS = { a: '[data-task-approve]', d: '[data-task-done]', x: '[data-task-select]', Enter: '.task-title', ' ': '.task-title' };
document.addEventListener('keydown', function (e) {
  var takeAll = e.key === 'a' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
  var extend = e.shiftKey && (e.key === 'J' || e.key === 'K');
  if (!takeAll) {
    if (e.key !== 'j' && e.key !== 'k' && !extend && e.key !== 'Escape' && !BOARD_ACTION_KEYS[e.key]) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
  }
  // A handler that ran before this one already claimed the key: a toggle
  // (x) pressed twice in one keystroke would undo itself.
  if (e.defaultPrevented) return;
  var row = e.target && e.target.closest && e.target.closest('.task');
  if (!row) return;
  var list = row.closest('.tasks');
  if (!list) return;
  if (takeAll) {
    e.preventDefault();
    setBoardSelection(list, true);
    return;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    if (list.hasAttribute('data-selecting')) { setBoardSelection(list, false); return; }
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    return;
  }
  if (BOARD_ACTION_KEYS[e.key]) {
    if (e.key === 'Enter' ? e.target.closest('button') : e.key === ' ' && e.target.className !== 'task-title') return;
    var actionBtn = row.querySelector(BOARD_ACTION_KEYS[e.key]);
    if (!actionBtn || actionBtn.disabled) return;
    e.preventDefault();
    actionBtn.click();
    return;
  }
  var rows = Array.prototype.slice.call(list.querySelectorAll('.task'));
  var idx = rows.indexOf(row);
  if (idx < 0) return;
  var next = idx + (e.key === 'j' || e.key === 'J' ? 1 : -1);
  if (next < 0 || next >= rows.length) return;
  e.preventDefault();
  if (extend) {
    setBoardBox(row.querySelector('[data-task-select]'), true);
    setBoardBox(rows[next].querySelector('[data-task-select]'), true);
  }
  var title = rows[next].querySelector('.task-title');
  if (title) title.focus();
});
// Row selection (epic 0026): the checkbox is the one source — the x key
// presses it, the pointer clicks it — and this records the row into
// boardSelected and repaints the set. Delegated like the actions below.
document.addEventListener('change', function (e) {
  var box = e.target && e.target.closest && e.target.closest('[data-task-select]');
  if (!box) return;
  var id = box.getAttribute('data-task-select');
  if (box.checked) boardSelected[id] = true;
  else delete boardSelected[id];
  var list = box.closest('.tasks');
  if (list) syncBoardSelection(list);
});
// A filter box sets its property to the checked boxes beside it.
document.addEventListener('change', function (e) {
  var box = e.target && e.target.closest && e.target.closest('[data-task-filter]');
  var fieldset = box && box.closest('.board-filter');
  if (!fieldset) return;
  var property = box.getAttribute('data-task-filter');
  var boxes = fieldset.querySelectorAll('[data-task-filter="' + property + '"]');
  var values = [];
  for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) values.push(boxes[i].value);
  var view = parseTaskView(location.search);
  var next = { group: view.group, status: view.status, severity: view.severity, source: view.source };
  next[property] = values;
  boardFilterFocus = property + ':' + box.value;
  setTaskView(next);
});
// A display box hides the row properties left unticked beside it (?hide=),
// written over the query string like the filters but never through them.
document.addEventListener('change', function (e) {
  var box = e.target && e.target.closest && e.target.closest('[data-task-display]');
  var fieldset = box && box.closest('.board-display');
  if (!fieldset) return;
  var boxes = fieldset.querySelectorAll('[data-task-display]');
  var hide = [];
  for (var i = 0; i < boxes.length; i++) if (!boxes[i].checked) hide.push(boxes[i].value);
  boardFilterFocus = 'show:' + box.value;
  history.replaceState(history.state, '', location.pathname + taskDisplaySearch({ hide: hide }, location.search) + location.hash);
  rerenderSoon();
});
// A group radio regroups the list (?group=) and keeps every filter.
document.addEventListener('change', function (e) {
  var box = e.target && e.target.closest && e.target.closest('[data-task-group]');
  if (!box) return;
  var view = parseTaskView(location.search);
  boardFilterFocus = 'group:' + box.value;
  setTaskView({ group: box.value, status: view.status, severity: view.severity, source: view.source });
});
// Clear drops every filter; focus goes to the first box, as the button goes.
document.addEventListener('click', function (e) {
  if (!(e.target && e.target.closest && e.target.closest('[data-task-filter-clear]'))) return;
  boardFilterFocus = 'status:' + taskViewValues('status')[0];
  setTaskView({ group: parseTaskView(location.search).group, status: [], severity: [], source: [] });
});
// A row's detail (epic 0026): its title is the disclosure button — a click,
// or Enter/Space pressing it above, flips the detail it controls and records
// the row in boardOpen for the next rebuild. The flip claims its click, as
// the keydown above claims its key, so a second listener cannot flip it
// back; boardOpen is then read off what the detail shows, the same way
// syncBoardSelection() reads the set off the boxes.
document.addEventListener('click', function (e) {
  var title = e.target && e.target.closest && e.target.closest('.task-title');
  var detail = title && document.getElementById(title.getAttribute('aria-controls'));
  if (!detail) return;
  if (!e.defaultPrevented) {
    e.preventDefault();
    detail.hidden = !detail.hidden;
    title.setAttribute('aria-expanded', String(!detail.hidden));
  }
  var id = title.closest('.task').getAttribute('data-task-id');
  if (detail.hidden) delete boardOpen[id];
  else boardOpen[id] = true;
  // From lg in the list presentation the detail opens into the pane
  // beside the list, and the row open before it closes.
  syncTaskPane(title.closest('[data-board-view]'));
});
// A breakpoint change moves an open detail between its row and the pane
// without waiting for the next changed tick's rebuild.
if (typeof window.matchMedia === 'function') {
  var taskPaneMq = window.matchMedia(TASK_PANE_MQ);
  if (taskPaneMq.addEventListener) {
    taskPaneMq.addEventListener('change', function () {
      var cards = document.querySelectorAll('[data-board-view]');
      for (var i = 0; i < cards.length; i++) syncTaskPane(cards[i]);
    });
  }
}
// Task-board actions (event-delegated: they survive live re-renders).
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-task-done]');
  if (!b) return;
  b.disabled = true;
  fetch('/api/task/status', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-task-done'), status: 'done' }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Ratify a project's SOUL (the "SOUL unreviewed" badge) — SOUL evolution loop, B5.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-soul-review]');
  if (!b) return;
  b.disabled = true;
  fetch('/api/project/soul-reviewed', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-soul-review') }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Apply a pending SOUL proposal (ratify) — SOUL evolution loop, B5 closure.
// Confirmed: this overwrites the project's live SOUL prompt (undoable
// afterward with un-ratify, below — board web-mswqemor-ab3jsu).
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-soul-ratify]');
  if (!b) return;
  if (!window.confirm(tr('soulRatifyConfirm'))) return;
  b.disabled = true;
  fetch('/api/project/soul-ratify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-soul-ratify') }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Undo a ratified SOUL proposal (un-ratify) — SOUL evolution loop, board
// web-mswqemor-ab3jsu: the fix for "founder ratified by MISTAKE; flag
// restored by hand" — a click instead of a manual SQL edit. Confirmed: this
// overwrites the live SOUL prompt with the pre-ratify snapshot.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-soul-unratify]');
  if (!b) return;
  if (!window.confirm(tr('soulUnratifyConfirm'))) return;
  b.disabled = true;
  fetch('/api/project/soul-unratify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-soul-unratify') }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Discard a pending SOUL proposal (dismiss) — SOUL evolution loop, B5
// closure. No confirm: the live SOUL is untouched, only the proposal is lost.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-soul-dismiss]');
  if (!b) return;
  b.disabled = true;
  fetch('/api/project/soul-dismiss', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-soul-dismiss') }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Apply the fleet-wide pending wisdom amendment (ratify — board
// web-msnt26xe-pc4pzp): the fleet-scoped counterpart to soul-ratify above,
// minus the {id} body — the server route acts on the fleet's single
// pending proposal. Confirmed: this replaces the live shared wisdom text.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-fleet-wisdom-ratify]');
  if (!b) return;
  if (!window.confirm(tr('fleetWisdomRatifyConfirm'))) return;
  b.disabled = true;
  fetch('/api/fleet/wisdom-ratify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Discard the fleet-wide pending wisdom amendment (dismiss) — no confirm:
// the live shared wisdom is untouched, only the proposal is lost.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-fleet-wisdom-dismiss]');
  if (!b) return;
  b.disabled = true;
  fetch('/api/fleet/wisdom-dismiss', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// The SOUL editor entry's submit action (board web-mswqemor-ab3jsu) —
// event-delegated, like task-add/inbox-add elsewhere, so it survives live
// re-renders. Never overwrites the live SOUL directly: it only queues a
// pending proposal, ratified or dismissed through the existing flow above.
// A still-locked (read-only) editor never submits.
document.addEventListener('submit', function (e) {
  var f = e.target && e.target.closest && e.target.closest('[data-soul-edit]');
  if (!f) return;
  e.preventDefault();
  var pid = f.getAttribute('data-soul-edit');
  var textarea = f.querySelector('textarea[name="text"]');
  if (!textarea || textarea.readOnly) return;
  var text = textarea.value ? textarea.value.trim() : '';
  var status = document.getElementById('soul-editor-status-' + pid);
  if (!text) return;
  var btn = f.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  fetch('/api/project/soul-propose', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: pid, text: text }),
  })
    .then(function (r) {
      return r
        .json()
        .catch(function () { return {}; })
        .then(function (body) { return { ok: r.ok, body: body }; });
    })
    .then(function (res) {
      if (res.ok) {
        if (status) status.textContent = tr('soulProposed');
        refresh();
      } else if (status) {
        status.textContent = (res.body && res.body.error) || tr('soulProposeFailed');
      }
    })
    .catch(function () {
      if (status) status.textContent = tr('soulProposeFailed');
    })
    .then(function () { if (btn) btn.disabled = textarea.readOnly; });
});
// The SOUL editor's lock toggle (board ap-muo35gzl-2): unlocking makes the
// text editable, enables Propose edit and moves focus into the text; pressing
// again re-locks both. The flip claims its click, like a task row's detail
// toggle, so a second listener cannot flip it back.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-soul-unlock]');
  if (!b || e.defaultPrevented) return;
  e.preventDefault();
  var f = b.closest('[data-soul-edit]');
  var textarea = f && f.querySelector('textarea[name="text"]');
  var submit = f && f.querySelector('button[type="submit"]');
  if (!textarea || !submit) return;
  var unlocking = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', unlocking ? 'true' : 'false');
  b.replaceChild(iconEl(unlocking ? 'lock-open' : 'lock'), b.firstChild);
  textarea.readOnly = !unlocking;
  submit.disabled = !unlocking;
  if (unlocking) textarea.focus();
});
// Approve a PROPOSED task (✓ approve) — needs_approval → queued (workable).
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-task-approve]');
  if (!b) return;
  b.disabled = true;
  fetch('/api/task/status', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-task-approve'), status: 'queued' }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Delete/reject a task (✗ reject on proposals — no confirm; 🗑 on operator
// tasks — confirms first, since it removes real planning state).
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-task-delete]');
  if (!b) return;
  if (b.getAttribute('data-confirm') === 'yes') {
    var name = b.getAttribute('data-name') || 'this task';
    if (!window.confirm(tr('taskDeleteConfirm', name))) return;
  }
  b.disabled = true;
  fetch('/api/task/delete', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-task-delete') }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Focus lock/release (🎯) — WIP-limit-1: flights work ONLY focused tasks.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-task-focus]');
  if (!b) return;
  b.disabled = true;
  var next = b.getAttribute('aria-pressed') !== 'true';
  fetch('/api/task/focus', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: b.getAttribute('data-task-focus'), focus: next }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Unpin (🔓) — release the operator pin so the next takeoff triage folds the
// task back into the model's own ranking; priority itself is left alone.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-task-unpin]');
  if (!b) return;
  var pid = document.body.dataset.project || '';
  if (!pid) return;
  b.disabled = true;
  fetch('/api/task/unpin', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ project: pid, ids: [b.getAttribute('data-task-unpin')] }),
  })
    .then(function () { refresh(); })
    .catch(function () { b.disabled = false; });
});
// Reorder — shared by the ↑/↓ buttons and pointer drag: POST the given full
// order (open + closed ids; only order among open ones matters) and announce
// the result for assistive tech.
function commitTaskOrder(ids, pid, message) {
  var liveEl = document.getElementById('task-reorder-live');
  if (liveEl && message) liveEl.textContent = message;
  fetch('/api/task/reorder', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ project: pid, ids: ids }),
  })
    .then(function () { refresh(); })
    .catch(function () {});
}
// domTaskOrder/moveTaskOrder are generated FROM web/task-queue.ts below
// (epic 0002 "shell decomposition", slice 2) — their real compiled source
// via .toString(), not a hand-retyped copy. They can no longer drift apart.
${sharedDomTaskOrder.toString()}
${sharedMoveTaskOrder.toString()}
// Reorder (↑/↓) — compute the new full order via the pure moveTaskOrder, POST it, announce it.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-task-move]');
  if (!b) return;
  var li = b.closest('[data-task-id]');
  var pid = document.body.dataset.project || '';
  if (!li || !pid) return;
  var items = domTaskOrder(li.parentElement);
  var dir = b.getAttribute('data-task-move') === 'up' ? -1 : 1;
  var result = moveTaskOrder(items, li.getAttribute('data-task-id'), dir);
  if (!result) return;
  commitTaskOrder(result.order, pid, 'Moved to position ' + (result.toIndex + 1) + ' of ' + result.order.length);
});
// Reorder (pointer drag) — HTML5 DnD, zero deps. dragstart marks the source
// row; dragover live-repositions it among the other OPEN rows only (closed
// history never becomes a drop target); dragend commits whatever order the
// DOM ends up in — same commitTaskOrder() the ↑/↓ buttons use.
document.addEventListener('dragstart', function (e) {
  var li = e.target && e.target.closest && e.target.closest('.task[draggable="true"]');
  if (!li) return;
  draggedTaskId = li.getAttribute('data-task-id');
  draggedTaskList = li.parentElement;
  li.classList.add('task-dragging');
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', draggedTaskId || ''); } catch (err) { /* Firefox requires setData; ignore elsewhere */ }
  }
});
// dragBeforeIndex is generated FROM web/drag-reorder.ts below (epic 0002
// "shell decomposition", slice 2, eightieth cut) — its real compiled source
// via .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedDragBeforeIndex.toString()}
document.addEventListener('dragover', function (e) {
  if (!draggedTaskId || !draggedTaskList) return;
  var list = e.target && e.target.closest && e.target.closest('ul.tasks');
  if (list !== draggedTaskList) return;
  e.preventDefault();
  var dragging = list.querySelector('.task-dragging');
  if (!dragging) return;
  var open = list.querySelectorAll('.task[draggable="true"]:not(.task-dragging)');
  var boxes = [];
  for (var i = 0; i < open.length; i++) boxes.push(open[i].getBoundingClientRect());
  var idx = dragBeforeIndex(boxes, e.clientY);
  if (idx !== null) list.insertBefore(dragging, open[idx]);
  else if (open.length) list.insertBefore(dragging, open[open.length - 1].nextSibling);
});
document.addEventListener('drop', function (e) {
  if (!draggedTaskList) return;
  if (e.target && e.target.closest && e.target.closest('ul.tasks') === draggedTaskList) e.preventDefault();
});
document.addEventListener('dragend', function (e) {
  var li = e.target && e.target.closest && e.target.closest('.task[draggable="true"]');
  if (li) li.classList.remove('task-dragging');
  var pid = document.body.dataset.project || '';
  var list = draggedTaskList;
  draggedTaskId = null;
  draggedTaskList = null;
  if (!list || !pid) return;
  commitTaskOrder(domTaskOrder(list), pid, 'Reordered by drag.');
});
document.addEventListener('submit', function (e) {
  var f = e.target && e.target.closest && e.target.closest('[data-task-add]');
  if (!f) return;
  e.preventDefault();
  var input = f.querySelector('input[name="title"]');
  var title = input && input.value ? input.value.trim() : '';
  if (!title) return;
  var btn = f.querySelector('button');
  if (btn) btn.disabled = true;
  fetch('/api/task/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ project: f.getAttribute('data-task-add'), title: title }),
  })
    .then(function () { if (input) input.value = ''; refresh(); })
    .catch(function () {})
    .then(function () { if (btn) btn.disabled = false; });
});
// Drop a note into the operator's own INBOX/ (backlog I) — event-delegated,
// like the task-add form above, so it survives live re-renders.
document.addEventListener('submit', function (e) {
  var f = e.target && e.target.closest && e.target.closest('[data-inbox-add]');
  if (!f) return;
  e.preventDefault();
  var pid = f.getAttribute('data-inbox-add');
  var textarea = f.querySelector('textarea[name="message"]');
  var message = textarea && textarea.value ? textarea.value.trim() : '';
  var status = document.getElementById('inbox-status-' + pid);
  if (!message) return;
  var btn = f.querySelector('button');
  if (btn) btn.disabled = true;
  fetch('/api/inbox/add', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ project: pid, message: message }),
  })
    .then(function (r) {
      return r
        .json()
        .catch(function () { return {}; })
        .then(function (body) { return { ok: r.ok, body: body }; });
    })
    .then(function (res) {
      if (res.ok) {
        if (textarea) textarea.value = '';
        if (status) status.textContent = tr('inboxNoteDropped');
      } else if (status) {
        status.textContent = (res.body && res.body.error) || tr('inboxNoteDropFailed');
      }
    })
    .catch(function () {
      if (status) status.textContent = tr('inboxNoteDropFailed');
    })
    .then(function () { if (btn) btn.disabled = false; });
});
// EXECUTE the GitHub sync (event-delegated so it survives card re-renders,
// BOARD web-mss4lpwi-p0w1d0 "GITHUB 2/5"). Confirms first — this runs a real
// 'gh repo create --private|--public --source --push' (first sync) or 'git
// push' (re-sync) against the operator's own authenticated gh/git. 'public'
// is the epic's confirm-guarded SECOND choice: it only fires when the
// adjacent checkbox is explicitly checked, and gets its own, more severe
// confirm() wording — never the same prompt as the private default. Same
// result-in-place pattern as release execute above (no alert()).
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-github-sync]');
  if (!b) return;
  var pid = b.getAttribute('data-github-sync');
  var name = b.getAttribute('data-name') || 'this project';
  var resultEl = b.parentElement && b.parentElement.querySelector('.github-sync-result');
  var publicBox = b.parentElement && b.parentElement.querySelector('[data-github-public="' + pid + '"]');
  var visibility = publicBox && publicBox.checked ? 'public' : 'private';
  var syncConfirmKey = visibility === 'public' ? 'githubSyncConfirmPublic' : 'githubSyncConfirmPrivate';
  if (!window.confirm(tr(syncConfirmKey, name))) return;
  b.disabled = true;
  // i18n (board web-msnsndki-dz3vn1): the button carries data-i18n, and
  // renderFleet()'s per-tick translateDom() sweep repaints every tagged
  // element — so for the request's duration the TAG switches to the busy key
  // along with the text: a sweep or a language flip landing mid-request
  // repaints "Syncing…" in the current locale instead of the idle label.
  // Completion restores the idle key and paints it in whatever locale is
  // active THEN, rather than the text captured at click time. Epic 0025:
  // setTaggedLabel() keeps the leading cloud-upload icon through both.
  setTaggedLabel(b, 'githubSyncing');
  function restoreIdle() {
    b.disabled = false;
    setTaggedLabel(b, 'githubSync');
  }
  fetch('/api/github-sync/execute', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ project: pid, visibility: visibility }),
  })
    .then(function (res) { return res.json().then(function (data) { return { status: res.status, data: data }; }); })
    .then(function (r) {
      restoreIdle();
      if (!resultEl) return;
      var result = githubSyncExecuteResult(r.data, tr);
      resultEl.className = result.className;
      resultEl.textContent = result.text;
    })
    .catch(function () {
      restoreIdle();
      if (resultEl) {
        resultEl.className = 'github-sync-result github-sync-result-fail';
        resultEl.textContent = tr('githubRequestFailed');
      }
    });
});
// EXECUTE the "contribute upstream" PR (event-delegated so it survives
// project-page re-renders, epic 0006 "GitHub connected mode" slice 5 — the
// fork + branch-push + gh pr create half; mirrors the github-sync click
// handler above and the CONNECT popover's gh-issue-form submit handler).
// Confirms first — this forks the upstream repo, pushes this project's
// current branch to that fork, and runs a real 'gh pr create' against the
// operator's own authenticated gh/git.
document.addEventListener('submit', function (e) {
  var f = e.target && e.target.closest && e.target.closest('[data-github-pr-form]');
  if (!f) return;
  e.preventDefault();
  var pid = f.getAttribute('data-github-pr-form');
  var name = f.getAttribute('data-name') || 'this project';
  var titleEl = f.querySelector('.github-pr-title');
  var bodyEl = f.querySelector('.github-pr-body');
  var resultEl = f.querySelector('.github-pr-result');
  var title = titleEl ? titleEl.value.trim() : '';
  if (!title) return;
  // CAUGHT BY THE FREE-VARIABLE GUARD (client-bundle-syntax-guard): this
  // delegated click handler has no "state" in scope — that is renderFleet's
  // parameter. Read the module-level cache renderFleet maintains instead;
  // at click time it always holds the latest fleet tick (same pattern the
  // landing/release panels use), and a pre-first-tick click degrades to the
  // no-issue-number prefill rather than throwing.
  var prProjects = (lastFleetState && lastFleetState.projects) || [];
  var prProject = null;
  for (var ppi = 0; ppi < prProjects.length; ppi++) if (prProjects[ppi].id === pid) prProject = prProjects[ppi];
  var prIssueNumber = poolDeliveryIssueNumber(prProject ? prProject.tasks || [] : []);
  var prConfirmMsg =
    tr('githubPrConfirm', { name: name, title: title }) +
    (prIssueNumber === undefined ? '' : tr('githubPrConfirmIssueClause', { issueNumber: prIssueNumber }));
  if (!window.confirm(prConfirmMsg)) return;
  var body = bodyEl ? bodyEl.value : '';
  var submitBtn = f.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  if (resultEl) { resultEl.className = 'github-pr-result'; resultEl.textContent = tr('githubPrOpening'); }
  var prReqBody = { project: pid, title: title, body: body };
  if (prIssueNumber !== undefined) prReqBody.issueNumber = prIssueNumber;
  fetch('/api/github-pr/execute', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(prReqBody),
  })
    .then(function (res) { return res.json().then(function (data) { return { status: res.status, data: data }; }); })
    .then(function (r) {
      if (submitBtn) submitBtn.disabled = false;
      if (!resultEl) return;
      var result = githubPrExecuteResult(r.data, tr);
      resultEl.className = result.className;
      resultEl.textContent = result.text;
      if (r.data && r.data.ok && titleEl) titleEl.value = '';
      if (r.data && r.data.ok && bodyEl) bodyEl.value = '';
    })
    .catch(function () {
      if (submitBtn) submitBtn.disabled = false;
      if (resultEl) {
        resultEl.className = 'github-pr-result github-pr-result-fail';
        resultEl.textContent = tr('githubRequestFailed');
      }
    });
});
// totalsTileItems/statTileItems are generated FROM web/stat-tiles.ts below
// (epic 0002 "shell decomposition", slice 2, twenty-eighth cut) — their real
// compiled source via .toString(), not a hand-retyped copy. They can no longer
// drift apart. statTileAriaLabel (spliced earlier, alongside stat()) joins them
// here too. doraTileItems/gateParallelTileItems/warmSessionTileItems moved out
// with their panels to web/features/process-health.ts.
${sharedTotalsTileItems.toString()}
${sharedStatTileItems.toString()}
// liveWorkerItems/liveWorkerChipMeta are generated FROM web/stat-tiles.ts
// below (epic 0002 "shell decomposition", slice 2) — their real compiled
// source via .toString(), not a hand-retyped copy. They can no longer drift
// apart.
${sharedLiveWorkerItems.toString()}
${sharedLiveWorkerChipMeta.toString()}
// One .stat-tile cell (value/label/tabindex/tip/aria-label) — the shared
// M3 surface the fleet-wide header bar (renderStatTiles) and the four
// project-page stat-tile panels (doraSection/gateParallelSection/
// warmSessionsSection in web/features/process-health.ts, evolutionSection in
// web/features/evolution.ts) each build tiles into. Those four once
// hand-rolled this exact seven-line loop body verbatim (PARALLEL UNLOCK A2,
// web-msuflffa-imy6ne), the same hand-sync duplication class
// statTileAriaLabel's own doc comment already named for their aria-label line
// alone; this closes the rest of the loop body too. Distinct from stat() above
// — that one builds .stat/.stat-n/.stat-l (cardStats/metricsSection's smaller
// tile), a different CSS shape, so the two stay separate rather than merged.
function statTile(value, label, tip, extra) {
  var tile = el('div', 'stat-tile');
  tile.appendChild(el('span', 'stat-tile-n', String(value)));
  tile.appendChild(el('span', 'stat-tile-l', label));
  if (extra) tile.appendChild(extra);
  tile.setAttribute('tabindex', '0');
  tile.setAttribute('data-tip', tip);
  tile.setAttribute('aria-label', statTileAriaLabel([String(value), label, tip]));
  return tile;
}
// doraSection/gateParallelSection/warmSessionsSection — the three
// process-health stat-tile panels that each called statTile above — moved out
// as one coherent cluster to web/features/process-health.ts (epic 0002 "shell
// decomposition", SHELL HUB RELIEF). evaluationTrendPanel/evolutionSection —
// the two "is the agent improving?" evolution-cluster panels — moved out the
// same way to web/features/evolution.ts. They all ride featureModulesJs()
// into the same concatenated bundle, so renderProjectPage() still calls them
// by name below.
// startOverTip is generated FROM web/card-actions.ts below (epic 0002
// "shell decomposition", slice 2, seventy-first cut) — its real compiled
// source via .toString(), not a hand-retyped copy. It can no longer drift
// apart.
${sharedStartOverTip.toString()}
// githubSyncTip is generated FROM web/card-actions.ts below (BOARD
// web-mss4lpwi-p0w1d0 "GITHUB 2/5") — its real compiled source via
// .toString(), not a hand-retyped copy. It can no longer drift apart.
${sharedGithubSyncTip.toString()}
// githubSyncExecuteResult is generated FROM web/card-actions.ts below (epic
// 0002 "shell decomposition") — real compiled source via .toString(), not a
// hand-retyped copy. githubSyncConfirmMessage stays IN card-actions.ts (kept
// as the English source STRINGS.githubSyncConfirmPrivate/Public mirror,
// still unit-tested there) but is no longer embedded here — the
// [data-github-sync] click handler above reads the translated text straight
// from tr(key, name) instead (i18n foundation, board web-msnsndki-dz3vn1).
${sharedGithubSyncExecuteResult.toString()}
// githubPrLabel/githubPrSubmitTip/githubPrExecuteResult are generated FROM
// web/card-actions.ts below (epic 0006 "GitHub connected mode", slice 5
// "contribute upstream" — the fork + branch-push + gh pr create half) —
// real compiled source via .toString(), not a hand-retyped copy.
// githubPrConfirmMessage stays IN card-actions.ts (kept as the English
// source STRINGS.githubPrConfirm/githubPrConfirmIssueClause mirror, still
// unit-tested there) but is no longer embedded here — the
// [data-github-pr-form] submit handler above reads the translated text
// straight from tr(key, subs) instead (i18n foundation, board
// web-msnsndki-dz3vn1).
${sharedGithubPrLabel.toString()}
${sharedGithubPrSubmitTip.toString()}
${sharedGithubPrExecuteResult.toString()}
// poolDeliveryIssueNumber is generated FROM web/card-actions.ts below (epic
// 0007 "PLATFORM 6/7" pool-client's PR-delivery leg) — real compiled source
// via .toString(), not a hand-retyped copy. Prefills the "Contribute
// upstream" form's Closes-# target from the project's own pool-linked tasks.
${sharedPoolDeliveryIssueNumber.toString()}
// isCheckoutOf is generated FROM web/card-actions.ts too: the "Contribute
// upstream" form is drawn only for a checkout of the repository it sends to.
${sharedIsCheckoutOf.toString()}
// REPORT_REGIONS is the single source of truth right-click REPORT-FROM-HERE
// (features/report-menu.ts, features/report-capture-client.ts) resolves an
// owning module from (BOARD web-mss50ia8-nthtf3, "PLATFORM 5/7"; REPORT
// UNIFICATION 2/2, epic 0015). Declared with var at this script's top
// level, so — like every other chunk sharing this page's one global scope
// (web/chunks.ts's header comment) — it is reachable as a real global
// (window.REPORT_REGIONS) from report-capture-client.ts's /panels.js
// chunk, deferred and therefore always executing after this core script:
// the client reads the real top-level literal directly, no attribute
// plumbing. renderProjectPage() below tags each region's own container
// with REPORT_REGION_ATTR (imported from report-capture.ts, spliced by
// value below) at render — the resolver then walks up from whatever
// element a contextmenu fired on to the nearest tagged ancestor and looks
// its regionId up here. Spliced under REPORT_REGION_ATTR_VALUE, not
// REPORT_REGION_ATTR — report-capture-client.ts's assembled output already
// declares its own REPORT_REGION_ATTR const from the same source constant,
// and every chunk on this page shares one global scope, so reusing that
// exact name here would collide.
var REPORT_REGION_ATTR_VALUE = ${JSON.stringify(REPORT_REGION_ATTR)};
var REPORT_REGIONS = {
  'flight-console': {
    regionId: 'flight-console',
    regionLabel: 'Flight console',
    moduleSources: ['apps/dashboard/src/web/features/flight-console.ts'],
  },
  'issue-triage': {
    regionId: 'issue-triage',
    regionLabel: 'KEEPER issue triage',
    moduleSources: [
      'apps/dashboard/src/web/features/issue-triage.ts',
      'apps/dashboard/src/flight/issue-triage.ts',
    ],
  },
  'mirror-pass': {
    regionId: 'mirror-pass',
    regionLabel: 'Mirror pass',
    moduleSources: [
      'apps/dashboard/src/web/features/mirror-pass.ts',
      'apps/dashboard/src/web/mirror-pass-panel.ts',
    ],
  },
  // KEEPER Discussions triage (epic 0007 S8): the lane that built the panel
  // tagged its container but never registered the region, so a right-click
  // there resolved no owning module — the census caught it.
  'discussions-triage': {
    regionId: 'discussions-triage',
    regionLabel: 'KEEPER Discussions triage',
    moduleSources: [
      'apps/dashboard/src/web/features/discussions-triage.ts',
      'apps/dashboard/src/web/discussions-triage-panel.ts',
    ],
  },
  'backlog': {
    regionId: 'backlog',
    regionLabel: 'Detected backlog',
    moduleSources: ['apps/dashboard/src/web/features/backlog.ts'],
  },
  'docs': {
    regionId: 'docs',
    regionLabel: 'Docs',
    moduleSources: ['apps/dashboard/src/web/features/docs-viewer.ts'],
  },
  'round': {
    regionId: 'round',
    regionLabel: 'This round',
    moduleSources: ['apps/dashboard/src/web/features/round-panel.ts'],
  },
  'release': {
    regionId: 'release',
    regionLabel: 'Next release',
    moduleSources: ['apps/dashboard/src/web/shell.ts', 'packages/engine/src/release.ts'],
  },
  'landing': {
    regionId: 'landing',
    regionLabel: 'Landing',
    moduleSources: [
      'apps/dashboard/src/web/features/landing.ts',
      'apps/dashboard/src/landing/execute.ts',
    ],
  },
  'tasks': {
    regionId: 'tasks',
    regionLabel: 'Tasks',
    moduleSources: ['apps/dashboard/src/web/shell.ts', 'apps/dashboard/src/web/task-queue.ts'],
  },
};
// APP SHELL (epic 0021 slice 5): a project-page section declares the SUBJECT
// it belongs to — Overview ('fleet'), 'board', 'keeper', 'plan', 'docs', 'data'
// — so the shell shows one at a time (0018: the center becomes tabs).
function subj(node, name) {
  if (node && node.dataset && node.dataset.subject !== name) node.dataset.subject = name;
  return node;
}
// PANEL CACHE (2026-09-12, "everything flickers"): renderProjectPage rebuilds
// on every live-state tick — 1.5 s apart during a flight, since the state
// signature hashes activity and live lanes — and every client-built panel
// (landing, console, triage, mirror pass, discussions, backlog, coordination,
// plan editor, pipeline, round, release) came back as a fresh node showing
// "Loading…" and refiring its fetch, ~15 requests a tick, an open <details>
// closing, an undo stack dying. The docs reader already kept its nodes
// (docsPanelCache, "the reader is sacred"); this is that rule for every
// panel: a panel is built once per project and per DATA KEY, and reattached
// on every rebuild in between. The key names what the panel actually depends
// on — the newest landed firing, the task count, the flying status — so a
// landed firing rebuilds the panels that summarise firings, and nothing else
// does. Live sections (the card, tasks, summary, data charts) keep their own
// synchronous, in-place patching (patchSections) and stay outside the cache.
var projectPanelCache = {}; // pid -> { fleet, panels: { name -> { key, node } } }
// A new <main> element is a new page (a full re-render of the shell): cached
// nodes belong to the document that built them, so the bucket resets.
function panelBucket(pid, fleet) {
  var bucket = projectPanelCache[pid];
  if (!bucket || bucket.fleet !== fleet) {
    bucket = { fleet: fleet, panels: {} };
    projectPanelCache[pid] = bucket;
  }
  return bucket.panels;
}
function panelDataKey(c) {
  var head = c.flightLog && c.flightLog.length ? c.flightLog[0].id : '';
  return head + ':' + (c.tasks ? c.tasks.length : 0) + ':' + (c.status || '');
}
function cachedPanel(pid, name, key, build) {
  var panels = panelBucket(pid, document.getElementById('fleet'));
  var entry = panels[name];
  if (entry && entry.key === key) return entry.node;
  var node = build();
  panels[name] = { key: key, node: node };
  return node;
}
/** A closed Keeper group under the inbox: its title, a hint, a body. */
function keeperGroup(key, hintKey) {
  var group = el('details', 'keeper-rituals');
  var summary = el('summary', 'keeper-rituals-summary');
  var title = el('span', 'keeper-rituals-title', tr(key));
  title.setAttribute('data-i18n', key);
  var hint = el('span', 'keeper-rituals-hint', tr(hintKey));
  hint.setAttribute('data-i18n', hintKey);
  // Epic 0025: the vendored chevron, turned by CSS (a rotation reads the same
  // under dir=rtl, where the old logical-border box pointed sideways).
  var chevron = iconEl('chevron-right');
  chevron.classList.add('keeper-rituals-chevron');
  summary.append(title, hint, chevron);
  group.append(summary, el('div', 'keeper-rituals-body'));
  return group;
}
// The page-level panels a project page folds into its Keeper groups, held
// by reference: renderProjectPage empties main every tick, detaching them.
var keeperAdopted = {};
function adoptPanels(into, ids) {
  ids.forEach(function (id) {
    var p = keeperAdopted[id] || document.getElementById(id);
    if (p) into.appendChild((keeperAdopted[id] = p));
  });
}
function renderProjectPage(state, pid) {
  var fleet = document.getElementById('fleet');
  if (!fleet) return;
  fleet.classList.add('project-mode'); // one full-width column, not card cells
  var active = document.activeElement;
  var activeRow = active && active.closest('.task');
  fleet.replaceChildren();
  fleet.setAttribute('aria-busy', 'false');
  var back = el('p', 'back');
  var a = document.createElement('a');
  a.href = '/';
  // #16: the back link reads in the active locale; the tag lets a locale
  // switch repaint it without a rerender.
  // The arrow is an ICON, not a character in the sentence: a glyph baked
  // into the string cannot mirror, and in Hebrew it landed on the wrong side
  // of the words (operator, 2026-09-14). CSS flips the icon under dir=rtl.
  a.appendChild(iconEl('arrow-left'));
  var backText = el('span', '', tr('backToFleet'));
  backText.setAttribute('data-i18n', 'backToFleet');
  a.appendChild(backText);
  back.appendChild(a);
  fleet.appendChild(subj(back, 'fleet'));
  var c = null;
  var list = state.projects || [];
  for (var i = 0; i < list.length; i++) if (list[i].id === pid) c = list[i];
  if (!c) {
    var e = el('div', 'empty');
    // A decorative no-results shape leads the words (epic 0025); the sweep's
    // setSweptText() keeps it across a locale switch.
    var notFoundH = el('h2', null);
    notFoundH.appendChild(iconEl('search-x'));
    notFoundH.appendChild(document.createTextNode('Project not found'));
    notFoundH.setAttribute('data-i18n', 'projectNotFound');
    e.appendChild(notFoundH);
    var notFoundP = el('p', 'muted');
    notFoundP.setAttribute('data-i18n', 'projectNotFoundBody');
    e.appendChild(notFoundP);
    fleet.appendChild(e);
    return;
  }
  // The human story first: what shipped, what it cost, which task it closed.
  var summary = flightSummarySection(c);
  if (summary) fleet.appendChild(subj(summary, 'fleet'));
  // What's next: unmerged commits sitting on the checked-out branch, ready to land.
  var dataKey = panelDataKey(c);
  // The landing panel also rebuilds when its rebuild-and-restart grace state
  // flips (landing.ts forces that repaint; the key must let it through).
  var landingKey = dataKey + (landingRestarting[pid] ? ':restarting' : '');
  var landingEl = cachedPanel(pid, 'landing', landingKey, function () { return landingSection(pid, c.flightLog, c.tasks); });
  landingEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'landing');
  fleet.appendChild(subj(landingEl, 'fleet'));
  // The raw process console — collapsed by default, lazy-loaded on expand.
  var flightConsoleEl = cachedPanel(pid, 'console', '', function () { return flightConsoleSection(pid); });
  flightConsoleEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'flight-console');
  fleet.appendChild(subj(flightConsoleEl, 'fleet'));
  // HEALTH (board ap-mui2h3rw-0): what went wrong and the proposed fix lead
  // the Data tab, ahead of the charts.
  fleet.appendChild(subj(healthSection(c), 'data'));
  var heatmap = contributionHeatmap(c);
  if (heatmap) fleet.appendChild(subj(heatmap, 'data'));
  var evalTrend = evaluationTrendPanel(c);
  if (evalTrend) fleet.appendChild(subj(evalTrend, 'data'));
  // The trend chart's own stat-tile summary sits right after it (UX weakness
  // sweep cut 3/3, epic 0015, board web-mtju8ekq-dlpe9n) — both read the
  // same evaluationLabelDayCounts window, so scattering them apart (this
  // used to sit below DORA/gate-parallel/warm-sessions) made the summary
  // read as an unrelated, disconnected repeat of "Evolution" rather than the
  // chart's own companion row.
  var evolution = evolutionSection(c);
  if (evolution) fleet.appendChild(subj(evolution, 'data'));
  var cardEl = card(c);
  var det = cardEl.querySelector('details.detail');
  if (det) det.open = true; // the inside page shows everything, always
  fleet.appendChild(subj(cardEl, 'fleet'));
  var dora = doraSection(c);
  if (dora) fleet.appendChild(subj(dora, 'data'));
  var gateParallel = gateParallelSection(c);
  if (gateParallel) fleet.appendChild(subj(gateParallel, 'data'));
  var warmSessions = warmSessionsSection(c);
  if (warmSessions) fleet.appendChild(subj(warmSessions, 'fleet'));
  var tasksEl = tasksSection(c);
  tasksEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'tasks');
  fleet.appendChild(subj(tasksEl, 'board'));
  // Routing console (epic 0019 S4): what the GitHub page says — milestone
  // progress, label queues, claims — right beside the board it steers.
  adoptPanels(fleet, ['routing-console-panel']);
  // KEEPER issue triage: incoming GitHub issues judged accept-or-duplicate
  // against this project's board/backlog — sits right before Detected
  // backlog, since an accepted issue becomes a new task that panel itself
  // could later flag as shipped.
  // Inbox first: the queue lists these panels' items, so the panels fold into
  // cached groups below it (each keeps its open state across ticks), and the
  // CI strip stays in view between them.
  adoptPanels(fleet, ['ci-status-panel']);
  var keeperRituals = cachedPanel(pid, 'keeper-rituals', '', function () { return keeperGroup('keeperRituals', 'keeperRitualsHint'); });
  var keeperRitualsBody = keeperRituals.lastElementChild;
  keeperRitualsBody.replaceChildren();
  fleet.appendChild(subj(keeperRituals, 'keeper'));
  var keeperCommunity = cachedPanel(pid, 'keeper-community', '', function () { return keeperGroup('keeperCommunity', 'keeperCommunityHint'); });
  var keeperCommunityBody = keeperCommunity.lastElementChild;
  keeperCommunityBody.replaceChildren();
  adoptPanels(keeperCommunityBody, ['contributor-issue-list-panel', 'contributor-standing-panel', 'collaboration-panel', 'publicity-panel']);
  fleet.appendChild(subj(keeperCommunity, 'keeper'));
  var issueTriageEl = cachedPanel(pid, 'issue-triage', dataKey, function () { return issueTriageSection(pid); });
  issueTriageEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'issue-triage');
  keeperRitualsBody.appendChild(issueTriageEl);
  // Mirror pass: read-only board↔GitHub reconciliation findings (EPIC 0019
  // S3, VERDICT ap-mtsg3nc0-3 slice (c)) — sits right after KEEPER issue
  // triage, the other project-scoped GitHub-governance preview panel.
  // Its per-project gate (epic 0019 S3) reads the project's own origin repo
  // off the fleet state, so the panel can say up front when this checkout is
  // not the repository gh acts on — and that repo rides the cache key, so a
  // repointed origin rebuilds the verdict instead of serving the stale one.
  var mirrorPassKey = dataKey + ':' + (c.githubRepo || '');
  var mirrorPassEl = cachedPanel(pid, 'mirror-pass', mirrorPassKey, function () { return mirrorPassSection(pid, c.githubRepo); });
  mirrorPassEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'mirror-pass');
  keeperRitualsBody.appendChild(mirrorPassEl);
  // KEEPER Discussions triage (epic 0007 S8, board web-mtlsiac0-v8rksh): the
  // same accept/skip preview+execute shape as issue triage, extended to
  // GitHub Discussions — sits right after Mirror pass, the other
  // read-only-preview-plus-role-gated-execute GitHub-governance panel.
  var discussionsTriageEl = cachedPanel(pid, 'discussions-triage', dataKey, function () { return discussionsTriageSection(pid); });
  discussionsTriageEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'discussions-triage');
  keeperRitualsBody.appendChild(discussionsTriageEl);
  // Detected backlog: open tasks a recent commit may have already shipped
  // (interactive-session work with no METRICS line) — sits right after the
  // task board it proposes edits to.
  var backlogEl = cachedPanel(pid, 'backlog', dataKey, function () { return backlogSection(pid); });
  backlogEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'backlog');
  keeperRitualsBody.appendChild(backlogEl);
  // Fleet coordination: which sibling lanes hold what board claim / what a
  // sibling branch is touching right now — sits right after Detected
  // backlog, since a board claim is the same "who already has this?"
  // question an operator would otherwise have to piece together by hand.
  keeperRitualsBody.appendChild(cachedPanel(pid, 'coordination', dataKey, function () { return coordinationSection(pid); }));
  adoptPanels(keeperRitualsBody, ['pr-review-panel', 'pool-client-panel', 'fleet-wisdom']);
  // Pipeline view (epic 0015 D4): the OTLP span graph — which firings ran in
  // which lane, and what continued what — server-rendered by /api/pipeline
  // and fetched on demand, right after Fleet coordination since both answer
  // the same "what is the fleet actually doing?" question at different depths.
  // The editor first — what the operator changes — then the observed pipeline
  // (RTL/density audit, 2026-09-12: the 13k-px span tree buried the editor).
  // The editor keeps its draft, selection and undo stack for the whole visit.
  fleet.appendChild(subj(cachedPanel(pid, 'plan-editor', '', function () { return planEditorSection(pid); }), 'plan'));
  fleet.appendChild(subj(cachedPanel(pid, 'pipeline', dataKey, function () { return pipelineSection(pid); }), 'plan'));
  var docsEl = docsSection(pid);
  docsEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'docs');
  fleet.appendChild(subj(docsEl, 'docs'));
  // This round: the non-destructive answer to "how am I doing lately?" —
  // pairs with Start over just below, which is the destructive version of
  // the same question.
  var roundEl = cachedPanel(pid, 'round', dataKey, function () { return roundSection(pid); });
  roundEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'round');
  fleet.appendChild(subj(roundEl, 'fleet'));
  // Next release: the SemVer bump the commits since the last release tag
  // would cut, if any — pairs with This round just above (same "since the
  // last tag" boundary, different question: how am I doing vs. what ships next).
  var releaseEl = cachedPanel(pid, 'release', dataKey, function () { return releaseSection(pid); });
  releaseEl.setAttribute(REPORT_REGION_ATTR_VALUE, 'release');
  fleet.appendChild(subj(releaseEl, 'fleet'));
  // Versions (board ap-mui2h3s1-1): MYTH, LEGACY and the flight log, each with
  // what it changed. A landed firing is a new version, so it rides dataKey.
  fleet.appendChild(subj(cachedPanel(pid, 'versions', dataKey, function () { return versionsSection(pid); }), 'data'));
  // Start over: a DECLARED telemetry reset (fresh 0/0 round) — the project,
  // its tasks, its index, and its git backups are untouched. Epic 0025: a
  // leading rotate-ccw icon replaces the baked-in ↺ glyph; setSweptText()
  // keeps it across a locale switch and the click handler's busy label.
  fleet.appendChild(cachedPanel(pid, 'start-over', c.name, function () {
    var so = el('section', 'start-over');
    var soBtn = document.createElement('button');
    soBtn.type = 'button';
    soBtn.appendChild(iconEl('rotate-ccw'));
    soBtn.appendChild(document.createTextNode(tr('startOver')));
    soBtn.setAttribute('data-i18n', 'startOver');
    soBtn.setAttribute('data-start-over', c.id);
    soBtn.setAttribute('data-name', c.name);
    var soTip = startOverTip(c.name);
    soBtn.setAttribute('data-tip', soTip);
    so.appendChild(soBtn);
    // i18n (board web-msnsndki-dz3vn1): the hint follows the button beside it —
    // painted via tr() at birth, tagged for the page-level and toggle sweeps.
    var soHint = el('span', 'muted', tr('startOverHint'));
    soHint.setAttribute('data-i18n', 'startOverHint');
    so.appendChild(soHint);
    return so;
  }));
  // Sync to GitHub (BOARD web-mss4lpwi-p0w1d0, "GITHUB 2/5 - sync any
  // project"): one action = 'gh repo create --private --source --push' when
  // this project has no remote yet, or a plain 'git push' re-sync when it
  // already does — the server decides which, this button just triggers it.
  fleet.appendChild(cachedPanel(pid, 'github-sync', c.name, function () {
    var gh = el('section', 'github-sync');
    var ghBtn = document.createElement('button');
    ghBtn.type = 'button';
    // i18n (board web-msnsndki-dz3vn1): tr() at birth + tag, the Start-over
    // button's route — the click handler below swaps the tag to the busy key
    // for the request's duration, so a mid-request sweep cannot repaint this
    // idle label over "Syncing…". Epic 0025: a leading cloud-upload icon
    // replaces the baked-in ⇪ glyph, built like Start over's rotate-ccw.
    ghBtn.appendChild(iconEl('cloud-upload'));
    ghBtn.appendChild(document.createTextNode(tr('githubSync')));
    ghBtn.setAttribute('data-i18n', 'githubSync');
    ghBtn.setAttribute('data-github-sync', c.id);
    ghBtn.setAttribute('data-name', c.name);
    var ghTip = githubSyncTip(c.name);
    ghBtn.setAttribute('data-tip', ghTip);
    gh.appendChild(ghBtn);
    var ghHint = el('span', 'muted', tr('githubSyncHint'));
    ghHint.setAttribute('data-i18n', 'githubSyncHint');
    gh.appendChild(ghHint);
    // "public" is the epic's confirm-guarded SECOND choice (BOARD
    // web-mss4lpwi-p0w1d0): an explicit opt-in checkbox, off by default, read
    // at click time by the sync handler below to pick which confirm() wording
    // (and which visibility) the request uses — never a silent default.
    var ghPublicLabel = document.createElement('label');
    ghPublicLabel.className = 'github-sync-public';
    var ghPublicCheckbox = document.createElement('input');
    ghPublicCheckbox.type = 'checkbox';
    ghPublicCheckbox.setAttribute('data-github-public', c.id);
    ghPublicLabel.appendChild(ghPublicCheckbox);
    // i18n (board web-msnsndki-dz3vn1): the text gets its own tagged span
    // rather than tagging the <label> — translateDom() writes textContent,
    // which on the label itself would wipe the checkbox out along with the
    // words. .github-sync-public is inline-flex with a gap, so the old leading
    // space is not needed.
    var ghPublicText = el('span', null, tr('githubSyncPublicLabel'));
    ghPublicText.setAttribute('data-i18n', 'githubSyncPublicLabel');
    ghPublicLabel.appendChild(ghPublicText);
    gh.appendChild(ghPublicLabel);
    var ghResult = el('span', 'github-sync-result');
    ghResult.setAttribute('aria-live', 'polite');
    gh.appendChild(ghResult);
    return gh;
  }));
  // Contribute upstream (epic 0006 "GitHub connected mode", slice 5
  // "contribute upstream" — the fork + branch-push + 'gh pr create' half;
  // the sibling issue-report half lives in the CONNECT popover's
  // '.gh-issue-form' instead, global rather than per-project since a bug
  // report isn't tied to any one branch). One submit = 'gh repo fork' +
  // 'git push' + 'gh pr create' against the upstream AUTOPILOT repo, run
  // from this project's current branch. UX weakness sweep (epic 0015, board
  // web-mtju8ekq-dlpe9n): this form used to render fully expanded on every
  // visit even though opening a PR is a rare, occasional action — now it
  // sits behind a closed-by-default <details>, same shape as
  // soulEditorPanel's .soul-editor.
  if (isCheckoutOf(c, ${JSON.stringify(UPSTREAM_REPO)})) fleet.appendChild(cachedPanel(pid, 'github-pr', c.name, function () {
    var ghPr = el('section', 'github-pr');
    var ghPrDetails = document.createElement('details');
    ghPrDetails.className = 'github-pr-details';
    var ghPrSummary = panelHeading('summary', 'github-pr-summary', 'githubPrSummary', 'git-pull-request');
    ghPrDetails.appendChild(ghPrSummary);
    var ghPrForm = document.createElement('form');
    ghPrForm.className = 'gh-issue-form';
    ghPrForm.setAttribute('data-github-pr-form', c.id);
    ghPrForm.setAttribute('data-name', c.name);
    var ghPrTitleId = 'github-pr-title-' + c.id;
    var ghPrBodyId = 'github-pr-body-' + c.id;
    var ghPrTitleLabel = el('label', null, githubPrLabel(c.name));
    ghPrTitleLabel.setAttribute('for', ghPrTitleId);
    ghPrTitleLabel.setAttribute('data-i18n-template', 'githubPrLabel');
    ghPrTitleLabel.setAttribute('data-i18n-name', c.name);
    ghPrForm.appendChild(ghPrTitleLabel);
    var ghPrTitle = document.createElement('input');
    ghPrTitle.type = 'text';
    ghPrTitle.id = ghPrTitleId;
    ghPrTitle.name = 'title';
    ghPrTitle.className = 'github-pr-title';
    ghPrTitle.placeholder = 'Title';
    ghPrTitle.setAttribute('data-i18n-placeholder', 'titlePlaceholder');
    ghPrTitle.autocomplete = 'off';
    ghPrTitle.required = true;
    ghPrForm.appendChild(ghPrTitle);
    var ghPrBodyLabel = el('label', null, 'Details (optional)');
    ghPrBodyLabel.setAttribute('for', ghPrBodyId);
    ghPrBodyLabel.setAttribute('data-i18n', 'detailsOptionalPlaceholder');
    ghPrForm.appendChild(ghPrBodyLabel);
    var ghPrBody = document.createElement('textarea');
    ghPrBody.id = ghPrBodyId;
    ghPrBody.name = 'body';
    ghPrBody.className = 'github-pr-body';
    ghPrBody.rows = 3;
    ghPrForm.appendChild(ghPrBody);
    var ghPrSubmit = el('button', null, 'Open pull request');
    ghPrSubmit.type = 'submit';
    // Epic 0025: leads with the summary's git-pull-request, decorative — it
    // opens the pull request the summary names. A submit only disables it.
    // el() + prepend() keeps core inside its raw budget.
    ghPrSubmit.prepend(iconEl('git-pull-request'));
    ghPrSubmit.setAttribute('data-i18n', 'openPullRequest');
    var ghPrSubmitTip = githubPrSubmitTip(c.name);
    ghPrSubmit.setAttribute('data-tip', ghPrSubmitTip);
    ghPrForm.appendChild(ghPrSubmit);
    var ghPrResult = el('span', 'github-pr-result');
    ghPrResult.setAttribute('aria-live', 'polite');
    ghPrForm.appendChild(ghPrResult);
    ghPrDetails.appendChild(ghPrForm);
    ghPr.appendChild(ghPrDetails);
    return ghPr;
  }));
  // Taking a node out of the page drops its focus, even when the same node
  // goes back in: hand it back, so a tick never costs the reader their place.
  // A board row is built new, and its buttons may have changed: its title is
  // the safe place, as for j/k.
  if (activeRow && !activeRow.isConnected) {
    activeRow = taskRowOf(fleet, activeRow.getAttribute('data-task-id'));
    active = activeRow && activeRow.querySelector('.task-title');
  }
  if (active && active.isConnected) active.focus({ preventScroll: true });
  // Pin the search/ask bar to this project.
  var sel = document.getElementById('search-project');
  if (sel) sel.value = pid;
  // APP SHELL (epic 0021 slice 5): anything not tagged above is Overview,
  // then the nav re-reads the page (guarded writes — an identical render
  // changes nothing).
  Array.prototype.forEach.call(fleet.children, function (k) { if (k.dataset && !k.dataset.subject) k.dataset.subject = 'fleet'; });
  if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent('ap:subjects-changed'));

}
// HIERARCHY.md §3/§6 (epic 0030 slice 3): on a phone the totals bar
// collapses to the two actionable numbers — flying (what's happening now)
// and need you (what needs a human) — the same "quiet unless it needs you"
// doctrine the rest of the bar already follows; the other counts stay one
// tap away on the fleet page proper. Fixed positions in totalsTileItems'
// documented render order (stat-tiles.test.ts): 1 = flying, 6 = need you.
var TOTALS_PHONE_KEEP = [1, 6];
var TOTALS_PHONE_MQ = '(min-width: 48rem)';
function totalsPhoneCollapsed() {
  return typeof window.matchMedia === 'function' && !window.matchMedia(TOTALS_PHONE_MQ).matches;
}
function renderTotals(t) {
  var bar = document.getElementById('totals');
  if (!bar) return;
  bar.replaceChildren();
  // #16: labels and tips in the active locale (tr is locale.ts's, core).
  var items = totalsTileItems(t, fmtCost, tr);
  // The seeded Tab stop must be a cell that is actually visible — on phone
  // that is the first kept cell (flying), never the collapsed "projects"
  // cell at 0, which display:none already drops out of the tab order.
  var seedIndex = totalsPhoneCollapsed() ? TOTALS_PHONE_KEEP[0] : 0;
  for (var i = 0; i < items.length; i++) {
    var cell = el('div', 'total');
    if (TOTALS_PHONE_KEEP.indexOf(i) < 0) cell.classList.add('total-collapse');
    cell.appendChild(el('span', 'total-n', String(items[i][0])));
    cell.appendChild(el('span', 'total-l', items[i][1]));
    // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): only
    // one count is a Tab stop, not one per cell — seven or eight stops
    // before a keyboard user ever reached the stat-tile grid below.
    // wireRoving('.totals .total', '.totals') moves it.
    cell.setAttribute('tabindex', i === seedIndex ? '0' : '-1');
    cell.setAttribute('data-tip', items[i][2]);
    cell.setAttribute('aria-label', statTileAriaLabel(items[i]));
    bar.appendChild(cell);
  }
}
// Fleet-wide "who works on what" rollup (backlog web-mssn106m-bqvxi8, fourth
// slice; multi-lane board web-mtbp0t86-rnimyi): every currently-flying LANE
// alongside the model running it — the whole-fleet complement to the
// per-project live-worker card's model badge (previous slice, liveWorkerCard)
// and the Metrics panel's historical MODEL MIX breakdown (modelMixItems),
// which only covers *finished* firings. Hidden entirely when nothing is
// flying rather than showing an empty strip. A project running several
// concurrent worktree lanes at once contributes one chip per lane, not one
// per project — see liveWorkerItems (web/stat-tiles.ts).
var liveWorkersSig = '';
function renderLiveWorkers(state) {
  var section = document.getElementById('live-workers');
  if (!section) return;
  var cards = (state.projects || []).map(function (p) {
    return { id: p.id, name: p.name, lives: liveFirings(p) };
  });
  var items = liveWorkerItems(cards);
  // Guarded (2026-09-12): this strip lives in the context rail, and an
  // unguarded rebuild every tick made its chips and the rail's empty line
  // blink together. Same chips, same lanes → nothing is touched.
  var liveSig = JSON.stringify(items);
  if (liveSig === liveWorkersSig) return;
  liveWorkersSig = liveSig;
  section.replaceChildren();
  section.hidden = items.length === 0;
  if (items.length === 0) return;
  if (liveWorkersRovingIndex >= items.length) liveWorkersRovingIndex = items.length - 1;
  if (liveWorkersRovingIndex < 0) liveWorkersRovingIndex = 0;
  // i18n (board web-msnsndki-dz3vn1): the strip's visible label — distinct
  // from the section's fuller liveWorkers aria-label ("Who's flying now").
  // Rebuilt every tick, so it also rides renderFleet()'s translateDom() sweep.
  var stripLabel = el('span', 'live-workers-label', tr('liveWorkersLabel'));
  stripLabel.setAttribute('data-i18n', 'liveWorkersLabel');
  section.appendChild(stripLabel);
  for (var i = 0; i < items.length; i++) {
    var w = items[i];
    var meta = liveWorkerChipMeta(w, OFFICE_TIPS);
    var targetId = laneAnchorId(w.projectId, w.callsign);
    var href = '/p/' + encodeURIComponent(w.projectId) + '#' + targetId;
    var chip = tipChipLink(meta.text, meta.tip, meta.ariaLabel, 'live-worker-chip', href, targetId);
    chip.setAttribute('tabindex', i === liveWorkersRovingIndex ? '0' : '-1');
    section.appendChild(chip);
  }
}
// Activating a "flying now" chip (click or Enter) jumps to its lane's own
// card (board web-mtq03uzp-hubr6g): same-page — the id already exists in
// THIS document (the fleet grid, or this exact project's own page) —
// scrolls (smoothly unless motion is reduced: the stylesheet's scroll-behavior
// decides) and focuses it in place; a lane belonging to a DIFFERENT project's
// page isn't in this document, so the anchor's own href does a real
// navigation there instead, landing directly on the fragment.
document.addEventListener('click', function (e) {
  var chip = e.target && e.target.closest && e.target.closest('.live-worker-chip');
  if (!chip) return;
  var targetId = chip.getAttribute('data-lane-target');
  if (!targetId) return;
  var target = document.getElementById(targetId);
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ block: 'center' });
  target.focus({ preventScroll: true });
});
// Roving-tabindex keyboard support for the #live-workers strip above: moves
// the single Tab stop with Left/Right/Home/End instead of leaving every chip
// individually tabbable. Delegated on document (chips are rebuilt wholesale
// on every SSE re-render, so per-chip listeners would need re-attaching).
document.addEventListener('keydown', function (e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
  var chip = e.target && e.target.closest && e.target.closest('.live-worker-chip');
  if (!chip) return;
  var group = chip.closest('.live-workers');
  if (!group) return;
  var chips = Array.prototype.slice.call(group.querySelectorAll('.live-worker-chip'));
  var i = chips.indexOf(chip);
  if (i < 0) return;
  var next = i;
  if (e.key === 'ArrowLeft') next = Math.max(0, i - 1);
  else if (e.key === 'ArrowRight') next = Math.min(chips.length - 1, i + 1);
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = chips.length - 1;
  if (next === i) return;
  e.preventDefault();
  chip.setAttribute('tabindex', '-1');
  chips[next].setAttribute('tabindex', '0');
  chips[next].focus();
  liveWorkersRovingIndex = next;
});
// Mouse/programmatic focus also moves the roving tab stop (APG roving-
// tabindex recommendation) so Tabbing away and back lands where the user
// last was, not always back at chip 0.
document.addEventListener('focusin', function (e) {
  var chip = e.target && e.target.closest && e.target.closest('.live-worker-chip');
  if (!chip) return;
  var group = chip.closest('.live-workers');
  if (!group) return;
  var chips = Array.prototype.slice.call(group.querySelectorAll('.live-worker-chip'));
  var i = chips.indexOf(chip);
  if (i < 0 || i === liveWorkersRovingIndex) return;
  for (var j = 0; j < chips.length; j++) chips[j].setAttribute('tabindex', j === i ? '0' : '-1');
  liveWorkersRovingIndex = i;
});
// The fleet's derived-rate metrics (not raw counts, see renderTotals) as an M3
// elevated bento grid — v1 (2352ce3) shipped these as plain .total cells
// mixed into the counts row; 5404a89 gave them their own M3 card surface
// (elevation + shape scale, hover/focus lift) but with plain numbers, no
// trend. Each tile now also carries a spark built from the same merged,
// real fleet-wide firing series (state.recentFirings, see read/fleet.ts's
// fleetChronoLog) — never a fake/interpolated series.
function renderStatTiles(state) {
  var t = state.totals;
  var grid = document.getElementById('stat-tiles');
  if (!grid) return;
  grid.replaceChildren();
  var log = state.recentFirings || [];
  var tasks = (state.projects || []).reduce(function (acc, p) { return acc.concat(p.tasks || []); }, []);
  var items = statTileItems(t, fmtCost);
  var sparks = [
    fleetCostSpark(log, tasks),
    fleetFormSpark(log, tasks),
    fleetFormSpark(log, tasks),
    fleetTurnsSpark(log, tasks),
    fleetCacheSpark(log, tasks),
  ];
  for (var i = 0; i < items.length; i++) {
    grid.appendChild(statTile(items[i][0], items[i][1], items[i][2], sparks[i]));
  }
  // Roving tabindex (D1 TAB-STOP ROVING, board web-mtd1wyte-ssntzi): one Tab
  // stop for the grid, not one per tile. Seeded by .stat-tile, NOT [tabindex]
  // — each tile wraps a spark whose bars are their own roving group.
  seedRoving(grid, '.stat-tile');
}
var lastFleetSig = null;
var lastFleetState = null;
var fleetCardsById = {};
var fleetCardStates = {}; // id -> renderCard() result, reused/patched section by section
var fleetShowingEmpty = null; // null = not yet rendered
// BE-RIGHT-BACK overlay state (BOARD web-msqgho43-yeqne3): brbFailStreak
// counts consecutive refresh() failures; brbEl is the lazily-created
// full-screen card. BRB_FAIL_THRESHOLD/brbOverlayVisible are generated FROM
// web/be-right-back.ts below (epic 0002 "shell decomposition", slice 2) —
// the constant via JSON.stringify() (the same embedding convention this
// bundle uses for other shared constants), the function via its real
// compiled source via .toString(), not a hand-retyped copy. They can no
// longer drift apart.
var BRB_FAIL_THRESHOLD = ${JSON.stringify(BRB_FAIL_THRESHOLD)};
${sharedBrbOverlayVisible.toString()}
var brbFailStreak = 0;
var brbEl = null;
function setBrbVisible(visible) {
  if (visible) {
    if (!brbEl) {
      brbEl = el('div', 'brb-overlay');
      brbEl.setAttribute('role', 'status');
      brbEl.setAttribute('aria-live', 'polite');
      var card = el('div', 'brb-card');
      // Epic 0025 (icon system): reuses the landing panel's already-vendored
      // plane-landing shape instead of baking in a literal ✈️ glyph — no new
      // SVG data invented for this decorative reuse (law 1, "vendor only
      // what is used"). '.brb-plane' still carries the bob animation/sizing;
      // iconEl() adds its own 'icon icon-plane-landing' classes alongside it.
      var brbPlane = iconEl('plane-landing');
      brbPlane.classList.add('brb-plane');
      card.appendChild(brbPlane);
      // i18n (board web-msnsndki-dz3vn1): built once, then only toggled via
      // hidden — no successful tick sweeps it while it shows, so tr() paints
      // the locale active at birth and the data-i18n tags let the language
      // toggle's document-wide translateDom() (which reaches hidden nodes)
      // keep it current across heals and later outages.
      var brbTitle = el('p', 'brb-title', tr('brbTitle'));
      brbTitle.setAttribute('data-i18n', 'brbTitle');
      card.appendChild(brbTitle);
      var brbSub = el('p', 'brb-sub', tr('brbSub'));
      brbSub.setAttribute('data-i18n', 'brbSub');
      card.appendChild(brbSub);
      var bar = el('div', 'brb-progress');
      bar.setAttribute('aria-hidden', 'true');
      bar.appendChild(el('span', ''));
      card.appendChild(bar);
      brbEl.appendChild(card);
      document.body.appendChild(brbEl);
    }
    brbEl.hidden = false;
  } else if (brbEl) {
    brbEl.hidden = true;
  }
}
// fleetStateSig is generated FROM web/fleet-view.ts below (epic 0002 "shell
// decomposition", slice 2) — its real compiled source via .toString(), not a
// hand-retyped copy. It can no longer drift apart.
${sharedFleetStateSig.toString()}
// One client instance paints one page: the <main> it booted on. Once that
// element is gone (the document was rewritten) every later tick is a stale
// instance's, and it paints nothing — it must not repaint a page it does not
// own with panels it cached for another.
var renderOwnerFleet = document.getElementById('fleet');
function renderFleet(state) {
  if (renderOwnerFleet && !renderOwnerFleet.isConnected) return;
  // DEFER-ORDER LAW (2026-09-12): /project.js and /panels.js are defer
  // scripts that execute AFTER this one, and a state response can land
  // between them (the fixture answers in 2ms). A render that ran then threw
  // a ReferenceError on a project page right after the back link, and the
  // dirty-check below skipped every identical tick after it: the page stayed
  // blank until the data changed (CI: "flight log never painted" 3 of 3;
  // phone: "six tabs" 2 of 3). DOMContentLoaded fires only after every defer
  // script has executed, so a tick that arrives earlier waits for it.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { renderFleet(state); }, { once: true });
    return;
  }
  lastFleetState = state; // kept so UI-only toggles (phase drill) can re-render instantly
  // Notifications channel (board web-msnsndlk-exw3t9): evaluated every tick,
  // ahead of the dirty-check sig below — a needs-you/death-cluster condition
  // must still fire a notification even on a tick where nothing else in the
  // rendered DOM changed. maybeNotifyFleet is defined in
  // features/notifications.ts; hoisting makes it callable here despite that
  // module's script text landing after fleetJs()'s in the concatenated
  // clientJs() bundle (same contract translateDom relies on, below).
  if (typeof maybeNotifyFleet === 'function') maybeNotifyFleet(state.projects || []);
  if (typeof paintStoreNote === 'function') paintStoreNote(state);
  // Refresh the "updated Xs ago" stamp cheaply every tick (just text, no repaint).
  // Every write below is guarded — setAttribute queues a MutationObserver
  // record even when the new value equals the old one, and this runs every
  // tick: an idempotent tick must mutate nothing (cockpit epic 0015, D2).
  var u = document.getElementById('updated');
  if (u) {
    var updatedText = tr('updatedAgo', fmtAgo(state.generatedAt));
    if (u.textContent !== updatedText) u.textContent = updatedText;
    // i18n (board web-msnsndki-dz3vn1): the SSR placeholder ("connecting…")
    // carries data-i18n="updatedConnecting" so a Hebrew reader sees it
    // translated before the first tick lands — but once real "ago" data
    // replaces it, that marker must go, or a LATER translateDom() sweep
    // (this same renderFleet() calls one below on every rebuilt tick) would
    // revert this line straight back to the placeholder text forever.
    if (u.hasAttribute('data-i18n')) u.removeAttribute('data-i18n');
    if (u.getAttribute('tabindex') !== '0') u.setAttribute('tabindex', '0');
    var updatedTip = tr('updatedAgoTip');
    if (u.getAttribute('data-tip') !== updatedTip) u.setAttribute('data-tip', updatedTip);
  }
  // Env-driven, fixed for the process's life (see server/main.ts) — a plain
  // show/hide, not part of the dirty-check sig below.
  var otlpChip = document.getElementById('otlp-chip');
  var otlpHidden = !state.otlpConfigured;
  if (otlpChip && otlpChip.hidden !== otlpHidden) otlpChip.hidden = otlpHidden;
  // FLEET WISDOM banner (board web-msnt26xe-pc4pzp): evaluated every tick,
  // ahead of the dirty-check sig below — wisdomProposed is not part of
  // fleetStateSig, so the banner runs its own dirty check.
  renderFleetWisdom(state);
  // Only rebuild the DOM when the DATA actually changed. The live stream ticks
  // every ~1.5s even when nothing moved; rebuilding identical cards is what makes
  // the page "flash". Exclude generatedAt (it changes every push) from the compare.
  var sig = fleetStateSig(state);
  if (sig === lastFleetSig) return;
  lastFleetSig = sig;
  // A render that throws must not consume the tick: with the sig kept, the
  // dirty-check would skip every identical tick after it and the page would
  // stay half-built until the data changed. Forget the sig, let the error
  // surface, and the next tick tries again.
  try {
    renderFleetBody(state);
  } catch (e) {
    lastFleetSig = null;
    throw e;
  }
}
function renderFleetBody(state) {
  renderTotals(state.totals);
  renderLiveWorkers(state);
  renderStatTiles(state);
  // The per-project inside page: same live state, one project, everything open.
  var pinned = document.body.dataset.project || '';
  if (pinned) {
    renderProjectPage(state, pinned);
    if (typeof syncSearchProjects === 'function') syncSearchProjects(state.projects || []);
    if (typeof syncFlyFolderOptions === 'function') syncFlyFolderOptions(state.projects || []);
    if (typeof syncPoolClientProjects === 'function') syncPoolClientProjects(state.projects || []);
  if (typeof syncOnboarding === 'function') syncOnboarding(state);
  if (typeof syncShelf === 'function') syncShelf(state);
    var sel2 = document.getElementById('search-project');
    if (sel2) sel2.value = pinned;
    translateDom(document.documentElement.lang || 'en');
    return;
  }
  var fleet = document.getElementById('fleet');
  if (fleet) {
    fleet.setAttribute('aria-busy', 'false');
    if (state.empty) {
      if (fleetShowingEmpty !== true) {
        fleet.replaceChildren();
        var empty = el('div', 'empty');
        // i18n (board web-msnsndki-dz3vn1): built ONCE behind the
        // fleetShowingEmpty guard, so the heading/hint are painted in the
        // active locale here and kept there by the per-tick translateDom()
        // sweep below. The demo command is a shell literal — same in every
        // locale — so it stays untagged on purpose.
        // The rail's Fleet icon, a grid with no cards in it yet, leads the
        // words (epic 0025), decorative and kept by every later sweep.
        var emptyTitle = el('h2', null);
        emptyTitle.appendChild(iconEl('layout-grid'));
        emptyTitle.appendChild(document.createTextNode(tr('fleetEmptyTitle')));
        emptyTitle.setAttribute('data-i18n', 'fleetEmptyTitle');
        empty.appendChild(emptyTitle);
        var emptyHint = el('p', 'muted', tr('fleetEmptyHint'));
        emptyHint.setAttribute('data-i18n', 'fleetEmptyHint');
        empty.appendChild(emptyHint);
        empty.appendChild(el('code', 'cmd', 'pnpm dashboard:demo'));
        fleet.appendChild(empty);
        fleetCardsById = {};
        fleetCardStates = {};
        fleetShowingEmpty = true;
        // tour rides /panels.js (defer) — if its script has not executed yet,
        // leave a flag the tour module's own tail consumes on load, so the
        // empty-fleet gate decided HERE still governs the auto-open there.
        if (typeof maybeAutoOpenTour === 'function') maybeAutoOpenTour();
        else window.__apTourAutoOpenPending = true;
      }
    } else {
      if (fleetShowingEmpty !== false) {
        fleet.replaceChildren();
        fleetCardsById = {};
        fleetCardStates = {};
        fleetShowingEmpty = false;
      }
      // Keyed per-project diff (operator report: SSE ticks jump and reset
      // scroll) — patch only the SECTIONS whose data actually changed (see
      // renderCard/cardSectionSigs) and reposition the rest in place, instead
      // of tearing down whole cards every tick. A section left untouched
      // keeps its DOM identity, so an open <details>, a focused control, a
      // text selection, or an inner scrollable region's scrollTop all survive
      // a live update elsewhere in the fleet — or elsewhere in the SAME card.
      var seen = {};
      for (var i = 0; i < state.projects.length; i++) {
        var proj = state.projects[i];
        var id = proj.id;
        var cardState = renderCard(proj, fleetCardStates[id]);
        fleetCardStates[id] = cardState;
        fleetCardsById[id] = cardState.art;
        seen[id] = true;
        var ref = fleet.children[i];
        if (ref !== cardState.art) fleet.insertBefore(cardState.art, ref || null);
      }
      for (var oldId in fleetCardsById) {
        if (!seen[oldId]) {
          var oldNode = fleetCardsById[oldId];
          if (oldNode && oldNode.parentNode === fleet) fleet.removeChild(oldNode);
          delete fleetCardsById[oldId];
          delete fleetCardStates[oldId];
        }
      }
    }
  }
  // Keep the search bar's project picker in sync with the live fleet.
  if (typeof syncSearchProjects === 'function') syncSearchProjects(state.projects || []);
  // Keep the fly bar's known-folders datalist in sync too (FLY-BAR folder UX).
  if (typeof syncFlyFolderOptions === 'function') syncFlyFolderOptions(state.projects || []);
  // Keep the pool client's project picker in sync too (epic 0007 slice 6).
  if (typeof syncPoolClientProjects === 'function') syncPoolClientProjects(state.projects || []);
  if (typeof syncOnboarding === 'function') syncOnboarding(state);
  if (typeof syncShelf === 'function') syncShelf(state);
  // Fleet cards are client-rendered and patched on every tick — a card built
  // or patched after the page's one-time applyLocale() call would otherwise
  // render in English regardless of the active locale (board
  // web-msnsndki-dz3vn1). translateDom() is defined in features/locale.ts;
  // hoisting makes it callable here despite that module's script text
  // landing after fleetJs()'s in the concatenated clientJs() bundle.
  translateDom(document.documentElement.lang || 'en');
}
function refresh() {
  fetch('/api/state', { headers: { accept: 'application/json' } })
    .then(function (res) { if (!res.ok) throw new Error('bad status'); return res.json(); })
    .then(renderFleet)
    .then(function () {
      // Healed: one success clears the streak and the overlay instantly,
      // however long the outage lasted (BOARD web-msqgho43-yeqne3).
      brbFailStreak = 0;
      setBrbVisible(false);
    })
    .catch(function () {
      var u = document.getElementById('updated');
      if (u) {
        var offlineText = tr('offlineRetrying');
        if (u.textContent !== offlineText) u.textContent = offlineText;
        u.setAttribute('tabindex', '0');
        u.setAttribute('data-tip', tr('offlineRetryingTip'));
      }
      brbFailStreak++;
      setBrbVisible(brbOverlayVisible(brbFailStreak));
    });
}
// LIVE CLOCKS (2026-09-12, "not real time"): every elapsed counter was
// computed once at build and only moved when a lane's activity changed the
// section's signature — frozen for a minute, then a jump. One 1 s timer now
// advances every [data-elapsed-from] text in place; nothing else is touched,
// and a hidden tab does not tick at all.
var clocksOwnerFleet = document.getElementById('fleet');
function tickElapsedClocks() {
  // This client instance's page is gone (a rewritten document): stop ticking.
  if (clocksOwnerFleet && !clocksOwnerFleet.isConnected) {
    clearInterval(clocksTimer);
    return;
  }
  if (document.visibilityState === 'hidden') return;
  var nodes = document.querySelectorAll('[data-elapsed-from]');
  for (var i = 0; i < nodes.length; i++) {
    var from = Number(nodes[i].getAttribute('data-elapsed-from'));
    if (!from) continue;
    var text = fmtElapsed(from);
    if (nodes[i].textContent === text) continue;
    nodes[i].textContent = text;
    if (nodes[i].hasAttribute('aria-label')) nodes[i].setAttribute('aria-label', text);
  }
}
var clocksTimer = setInterval(tickElapsedClocks, 1000);
// A hidden tab keeps the stream open but paints nothing; the newest state
// waits and paints once when the tab is shown again.
var pendingStreamState = null;
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState !== 'visible' || !pendingStreamState) return;
  var pending = pendingStreamState;
  pendingStreamState = null;
  try { renderFleet(pending); } catch (err) {}
});
function startFleetStream() {
  refresh(); // immediate first paint
  if (typeof EventSource !== 'undefined') {
    try {
      var es = new EventSource('/api/stream');
      es.onmessage = function (e) {
        try {
          var next = JSON.parse(e.data);
          if (document.visibilityState === 'hidden') { pendingStreamState = next; return; }
          renderFleet(next);
        } catch (err) {}
      };
      setInterval(refresh, 15000); // slow backup poll behind the live stream
      return;
    } catch (err) {}
  }
  setInterval(refresh, REFRESH_MS); // no SSE — fall back to polling
}
// Remove a project (event-delegated so it survives card re-renders). Confirms
// first, and is explicit that only the dashboard record is removed. The busy
// label goes through setTaggedLabel() below, so the trash-2 icon survives it.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-remove]');
  if (!b) return;
  var id = b.getAttribute('data-remove');
  var name = b.getAttribute('data-name') || 'this project';
  if (!window.confirm(tr('removeProjectConfirm', name))) return;
  b.disabled = true;
  setTaggedLabel(b, 'removing');
  fetch('/api/project/delete', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: id }),
  })
    .then(function (res) {
      if (!res.ok) throw new Error('delete failed');
      refresh();
    })
    .catch(function () { b.disabled = false; setTaggedLabel(b, 'removeCard'); });
});
// Flight-log chips (event-delegated): expand one row / toggle full history.
// The re-render is DEFERRED past the click dispatch (rebuilding the DOM while
// the event bubbles through it is fragile) and goes through refresh() — fresh
// state objects every time; re-rendering a CACHED state object aliases DOM
// nodes some sections memoize per-object (observed: HierarchyRequestError).
function rerenderSoon() {
  setTimeout(function () {
    lastFleetSig = null;
    refresh();
  }, 0);
}
document.addEventListener('click', function (e) {
  var row = e.target && e.target.closest && e.target.closest('[data-flight-row]');
  if (row) {
    var rpid = row.getAttribute('data-flight-pid');
    var fid = row.getAttribute('data-flight-row');
    openFlightRow[rpid] = openFlightRow[rpid] === fid ? null : fid;
    rerenderSoon();
    return;
  }
  var all = e.target && e.target.closest && e.target.closest('[data-flightlog-all]');
  if (all) {
    var apid = all.getAttribute('data-flightlog-all');
    openFlightLogAll[apid] = !openFlightLogAll[apid];
    rerenderSoon();
    return;
  }
  var more = e.target && e.target.closest && e.target.closest('[data-flightlog-more]');
  if (more) {
    var mpid = more.getAttribute('data-flightlog-more');
    if (flightLogLoading[mpid]) return;
    var proj = null;
    var projects = (lastFleetState && lastFleetState.projects) || [];
    for (var pi = 0; pi < projects.length; pi++) {
      if (projects[pi].id === mpid) { proj = projects[pi]; break; }
    }
    var offset = ((proj && proj.flightLog) || []).length + (flightLogExtra[mpid] || []).length;
    flightLogLoading[mpid] = true;
    rerenderSoon();
    fetch('/api/firings?project=' + encodeURIComponent(mpid) + '&offset=' + offset, {
      headers: { accept: 'application/json' },
    })
      .then(function (res) { if (!res.ok) throw new Error('bad status'); return res.json(); })
      .then(function (page) {
        flightLogExtra[mpid] = (flightLogExtra[mpid] || []).concat(page.entries || []);
        flightLogMore[mpid] = !!page.hasMore;
      })
      .catch(function () {
        // Leave flightLogMore untouched so the button reappears for a retry.
      })
      .then(function () {
        flightLogLoading[mpid] = false;
        rerenderSoon();
      });
    return;
  }
  var viewBtn = e.target && e.target.closest && e.target.closest('[data-board-view-toggle]');
  if (viewBtn) {
    var card = viewBtn.closest('[data-board-view]');
    var current = card ? card.getAttribute('data-board-view') : 'auto';
    var next = boardViewEffective(current) === 'columns' ? 'list' : 'columns';
    try { localStorage.setItem(BOARD_VIEW_KEY, next); } catch (err) { /* private mode */ }
    if (card) card.setAttribute('data-board-view', next);
    boardViewToggleLabel(viewBtn, next);
    // The list presentation seats an open detail in the pane beside the
    // rows; the columns presentation keeps it inside the row's card.
    if (card) syncTaskPane(card);
    return;
  }
  var hist = e.target && e.target.closest && e.target.closest('[data-task-history-more]');
  if (hist) {
    var hpid = hist.getAttribute('data-task-history-more');
    openTaskHistory[hpid] = (openTaskHistory[hpid] || TASK_HISTORY_CHUNK) + TASK_HISTORY_CHUNK;
    rerenderSoon();
  }
});
// Phase drill-down (event-delegated): click orient/do/gate/commit to look
// inside that phase — pure UI state, re-rendered from the cached fleet state.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-phase-toggle]');
  if (!b) return;
  var pid = b.getAttribute('data-phase-pid');
  var phase = b.getAttribute('data-phase-toggle');
  openPhases[pid] = openPhases[pid] === phase ? null : phase;
  if (lastFleetState) {
    lastFleetSig = null; // force the rebuild (data unchanged, UI state changed)
    renderFleet(lastFleetState);
  }
});
// A busy/idle label swap for a button that leads with a vendored icon (Start
// over's rotate-ccw, Sync to GitHub's cloud-upload, Remove's trash-2 — epic
// 0025): the
// data-i18n tag moves with the text, so a mid-request sweep repaints the
// current label, and setSweptText() (features/locale.ts) keeps the icon.
function setTaggedLabel(b, key) {
  b.setAttribute('data-i18n', key);
  setSweptText(b, tr(key));
}
// "Start over" (event-delegated): clears telemetry ONLY after an explicit,
// honest confirm. Counters restart at 0/0; nothing else is touched. The busy
// label goes through setTaggedLabel() above, so a mid-request sweep repaints
// "Resetting…", not the idle label.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest && e.target.closest('[data-start-over]');
  if (!b) return;
  var id = b.getAttribute('data-start-over');
  var name = b.getAttribute('data-name') || 'this project';
  if (!window.confirm(tr('startOverConfirm', name))) return;
  b.disabled = true;
  setTaggedLabel(b, 'resetting');
  function restoreIdle() {
    b.disabled = false;
    setTaggedLabel(b, 'startOver');
  }
  fetch('/api/project/reset', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: id }),
  })
    .then(function (res) {
      if (!res.ok) throw new Error('reset failed');
      refresh();
      restoreIdle();
    })
    .catch(restoreIdle);
});
startFleetStream();
`.trim();
}

/** The full client script served at /app.js (theme switcher + live fleet + connect + fly + search). */
export function clientJs(): string {
  // PRODUCTION LOAD ORDER, not the barrel's alphabetical order: core
  // (/app.js) first, then /project.js, then the deferred /panels.js — the
  // exact sequence a browser executes the three served chunks in. Function
  // declarations hoist across the whole concatenation either way, but
  // top-level STATEMENTS do not: locale-data.ts (deferred, sorts
  // alphabetically BEFORE locale.ts) runs `Object.assign(STRINGS, …)`
  // against core locale.ts's `let STRINGS` — alphabetical concatenation
  // put that assign in the let's temporal dead zone and crashed the whole
  // bundle eval ("Cannot access 'STRINGS' before initialization"), an
  // order production never loads in. Composing from the chunk composers
  // keeps this test/guard surface byte-complete (the chunks test asserts
  // the three together carry the same module set as the barrel) while
  // matching the only execution order that is contractual.
  return `${coreClientJs()}\n${projectClientJs()}\n${panelsClientJs()}`;
}

/**
 * CLIENT CODE-SPLITTING (epic 0002 slice 2 / BUNDLE DIET): the three chunks
 * the server actually serves — see `web/chunks.ts` for the chunk map and the
 * safety argument. `clientJs()` above stays the FULL concatenation: it is
 * what the jsdom test suites evaluate and what the bundle-wide free-variable
 * guard analyzes, and hoisting makes resolution order-independent, so
 * validating the whole is exactly as strong as before. The chunk composers
 * below are the transport split only — together they carry byte-for-byte the
 * same module set (the chunk test asserts that).
 *
 * ADR 0012 option B: English travels with its first caller. Core keeps only
 * the `STRINGS.en` entries core (or project code shared with a later
 * every-page chunk) references; `/project.js` and `/panels.js` each open
 * with an `Object.assign(STRINGS.en, …)` head carrying the rest
 * (`web/english-heads.ts`). The placement is scanned from the composed
 * chunks once per process — the same premise `server/client-bundle.ts`'s
 * minify cache rests on: the source never changes within a process.
 */
let placementMemo: EnglishPlacement | undefined;

function englishPlacement(): EnglishPlacement {
  placementMemo ??= placeComposedEnglish({
    core: composedCoreJs(),
    project: projectFeatureModulesJs(),
    panels: deferredFeatureModulesJs(),
    whatsNew: whatsNewChunkJs(),
  });
  return placementMemo;
}

function composedCoreJs(): string {
  return `${fleetJs()}\n${coreFeatureModulesJs()}`;
}

export function coreClientJs(): string {
  return narrowCoreEnglish(composedCoreJs(), englishPlacement().core);
}

/** The `/project.js` chunk — renderProjectPage's panels, `/p/<id>` pages only. */
export function projectClientJs(): string {
  return headWithEnglish(projectFeatureModulesJs(), englishPlacement().project);
}

/** The `/panels.js` chunk — self-init operator panels, every page, defer. */
export function panelsClientJs(): string {
  return headWithEnglish(deferredFeatureModulesJs(), englishPlacement().panels);
}

/** The `/whats-new.js` chunk — the once-per-version message (web/whats-new.ts).
 *  Deliberately outside `clientJs()`: it opens a dialog on load, which the
 *  jsdom suites that evaluate the whole client must not get. */
export function whatsNewChunkJs(): string {
  return whatsNewClientJs(PRODUCT_VERSION);
}

/**
 * A short content hash of the served bundle. Appended to the /app.js and
 * /tokens.css URLs so ANY code change produces a new URL the browser cannot have
 * cached — a stale bundle can never survive a restart (belt to `no-store`'s
 * suspenders). Cheap djb2 over the JS + CSS; recomputed per render (fine — the
 * shell is served no-store anyway).
 */
export function assetVersion(): string {
  const s = `${clientJs()}\n${whatsNewChunkJs()}\n${benchmarkClientJs()}\n${layoutCss()}\n${whatsNewCss()}\n${benchmarkCss()}\n${fontFaceCss()}`;
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** The full HTML document for `GET /` (fleet) or `/p/<id>` (one project). */
/** THE VERSION MENU (2026-09-13): the masthead chip that always shows the
 *  running version, and its popover (newest-release check, "Run the latest",
 *  "Check now") — see web/features/update.ts. Built by concatenation, not a
 *  template substitution, so the splice registry sees no new splice site.
 *  Epic 0025: each button leads with a decorative stroke (the banner's
 *  rocket, the round panel's refresh-cw); the sweep keeps a leading icon. */
export function versionMenuHtml(): string {
  return (
    `      <details class="connect version-menu" id="version-menu" name="masthead-popover">
        <summary id="version-summary" data-tip="Running v` +
    PRODUCT_VERSION +
    ` — open for the newest-release check and the run-the-latest button" data-i18n-tip="versionSummaryTip" aria-label="Version v` +
    PRODUCT_VERSION +
    `" data-i18n-aria="versionSummaryAria"><span class="version-dot" id="version-dot" aria-hidden="true"></span><span id="version-label">v` +
    PRODUCT_VERSION +
    `</span></summary>
        <div class="connect-body version-body">
          <p class="connect-status version-status" id="version-status" role="status" aria-live="polite" data-i18n="versionChecking">checking for the newest release…</p>
          <div class="connect-actions">
            <button type="button" class="connect-login version-run" id="version-run" data-i18n="versionRunLatest" data-tip="Pulls the newest release, reinstalls, rebuilds and restarts the dashboard — a clean reset onto the latest, even when you are already on it" data-i18n-tip="versionRunTip">` +
    iconSvg('rocket') +
    `Run the latest</button>
            <button type="button" class="connect-test version-check" id="version-check" data-i18n="versionCheckNow">` +
    iconSvg('refresh-cw') +
    `Check now</button>
          </div>
          <p class="connect-hint version-note" data-i18n="versionRunNote">Local progress is never touched: with uncommitted changes you are asked before they are parked in git stash.</p>
        </div>
      </details>`
  );
}

/** One row of a preference: a legend and a segmented group of buttons the
 *  prefs client toggles by `data-pref`/`data-pref-value` (epic 0029). */
function prefRowHtml(
  pref: string,
  legendKey: string,
  legend: string,
  choices: ReadonlyArray<readonly [value: string, key: string, label: string]>,
  extraClass = '',
): string {
  let buttons = '';
  for (const [value, key, label] of choices) {
    buttons +=
      '<button type="button" data-pref="' +
      pref +
      '" data-pref-value="' +
      value +
      '" aria-pressed="false" data-i18n="' +
      key +
      '">' +
      label +
      '</button>';
  }
  return (
    '<fieldset class="pref' +
    (extraClass ? ' ' + extraClass : '') +
    '"><legend data-i18n="' +
    legendKey +
    '">' +
    legend +
    '</legend><div class="switch pref-switch" role="group">' +
    buttons +
    '</div></fieldset>'
  );
}

/** DISPLAY & ACCESSIBILITY (epic 0029 slice 1): the masthead's Settings
 *  popover — text size, font, density, motion, the terminal phosphor, one
 *  Reset. Built by concatenation, not a template substitution, so the splice
 *  registry sees one call slot (like versionMenuHtml). */
export function settingsMenuHtml(): string {
  return (
    '      <details class="connect settings-menu" id="settings-menu" name="masthead-popover">\n' +
    '        <summary id="settings-summary" aria-label="Display and accessibility" data-i18n-aria="settingsNav" data-tip="Display and accessibility settings" data-i18n-tip="settingsTip">' +
    iconSvg('settings') +
    '</summary>\n' +
    '        <div class="connect-body settings-body">' +
    prefRowHtml('text', 'prefText', 'Text size', [
      ['sm', 'prefTextSm', 'Small'],
      ['md', 'prefTextMd', 'Default'],
      ['lg', 'prefTextLg', 'Large'],
      ['xl', 'prefTextXl', 'Larger'],
    ]) +
    prefRowHtml('font', 'prefFont', 'Font', [
      ['barlow', 'prefFontBarlow', 'Barlow'],
      ['system', 'prefFontSystem', 'System'],
      ['mono', 'prefFontMono', 'Mono'],
    ]) +
    prefRowHtml('density', 'prefDensity', 'Spacing', [
      ['compact', 'prefDensityCompact', 'Compact'],
      ['comfortable', 'prefDensityComfortable', 'Default'],
      ['relaxed', 'prefDensityRelaxed', 'Relaxed'],
    ]) +
    prefRowHtml('motion', 'prefMotion', 'Motion', [
      ['system', 'prefMotionSystem', 'Follow the system'],
      ['reduce', 'prefMotionReduce', 'Reduce'],
    ]) +
    prefRowHtml(
      'phosphor',
      'prefPhosphor',
      'Terminal phosphor',
      [
        ['green', 'prefPhosphorGreen', 'Green'],
        ['amber', 'prefPhosphorAmber', 'Amber'],
        ['white', 'prefPhosphorWhite', 'White'],
      ],
      'pref-terminal',
    ) +
    // THE HUD ROWS, HERE TOO (operator, 2026-09-18): the terminal HUD bar's
    // own scanlines/glow rows and a Shown/Hidden row for the bar itself, so
    // a dismissed bar comes back from Settings without a full reset. Same
    // data-pref names as the bar — applyPrefs keeps both copies pressed alike.
    prefRowHtml(
      'scanlines',
      'terminalHudScanlines',
      'Scanlines',
      [
        ['off', 'terminalHudScanlinesOff', 'Off'],
        ['on', 'terminalHudScanlinesOn', 'On'],
      ],
      'pref-terminal',
    ) +
    prefRowHtml(
      'glow',
      'terminalHudGlow',
      'Glow',
      [
        ['off', 'terminalHudGlowOff', 'Off'],
        ['on', 'terminalHudGlowOn', 'On'],
      ],
      'pref-terminal',
    ) +
    prefRowHtml(
      'hud',
      'prefHud',
      'HUD bar',
      [
        ['shown', 'prefHudShown', 'Shown'],
        ['hidden', 'prefHudHidden', 'Hidden'],
      ],
      'pref-terminal',
    ) +
    '<fieldset class="pref"><legend data-i18n="prefHue">Hue</legend><div class="pref-hue"><input type="range" id="pref-hue" min="0" max="359" step="1" value="0" aria-label="Rotate every colour of the design, in degrees; 0 is the theme as designed" data-i18n-aria="prefHueAria" /><output id="pref-hue-out" for="pref-hue">0°</output></div></fieldset>' +
    // Epic 0025: Reset leads with the rotate-ccw Start over draws, since both
    // put something back as it began; the sweep keeps a leading icon.
    '<div class="connect-actions"><button type="button" class="connect-test" id="prefs-reset" data-i18n="prefsReset">' +
    iconSvg('rotate-ccw') +
    'Reset to defaults</button></div>' +
    '<p class="connect-hint" data-i18n="prefsHint">Saved in this browser only. Text resizes to 125% and spacing widens without loss; Reduce motion holds even when the system does not ask for it.</p>' +
    '</div>\n' +
    '      </details>'
  );
}

/** THE TERMINAL HUD (epic 0029 slice 3): a floating bar, visible only under
 *  the terminal theme, offering scanlines and glow as the same kind of
 *  choice-list preference `settingsMenuHtml()`'s rows already are — plus a
 *  dismiss button, itself a preference (`web/features/prefs.ts`'s `hud`
 *  boolean), so "Reset to defaults" in Settings brings a dismissed HUD back
 *  too. Server-rendered like the rest of the chrome so nothing pops in. */
export function terminalHudHtml(): string {
  return (
    '  <div class="terminal-hud" id="terminal-hud" role="region" aria-label="Terminal HUD" data-i18n-aria="terminalHudAria">\n' +
    '    <p class="terminal-hud-label" data-i18n="terminalHudLabel">Terminal HUD</p>\n' +
    prefRowHtml('scanlines', 'terminalHudScanlines', 'Scanlines', [
      ['off', 'terminalHudScanlinesOff', 'Off'],
      ['on', 'terminalHudScanlinesOn', 'On'],
    ]) +
    prefRowHtml('glow', 'terminalHudGlow', 'Glow', [
      ['off', 'terminalHudGlowOff', 'Off'],
      ['on', 'terminalHudGlowOn', 'On'],
    ]) +
    '    <button type="button" class="terminal-hud-close" id="terminal-hud-close" aria-label="Dismiss the terminal HUD" data-i18n-aria="terminalHudDismiss" data-tip="Settings › HUD bar › Shown brings it back (so does Reset to defaults)" data-i18n-tip="terminalHudDismissTip">' +
    iconSvg('x') +
    '</button>\n' +
    '  </div>'
  );
}

export function renderShell(project?: string): string {
  const v = assetVersion();
  const anchor = project !== undefined ? ` data-project="${escapeAttr(project)}"` : '';
  return `<!doctype html>
<html lang="en" data-theme="${DEFAULT_THEME}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AUTOPILOT — dashboard</title>
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta name="theme-color" content="#1c2a23" />
  ${PRELOAD_FONT_PATHS.map((p) => `<link rel="preload" href="${p}" as="font" type="font/woff2" crossorigin="anonymous" />`).join('\n  ')}
  <link rel="stylesheet" href="/tokens.css?v=${v}" />
</head>
<body${anchor} data-subject="fleet"${project !== undefined ? ' data-subject-mode="tabs"' : ''}>
  <a class="skip-link" href="#fleet" data-i18n="skipToFleet">Skip to fleet</a>
  <div id="update-banner" class="update-banner" role="status" aria-live="polite" data-i18n-aria="updateBannerAria" aria-label="Software update available" hidden></div>
  <header class="masthead">
    <div class="brand"><span class="brand-mark" aria-hidden="true">${gogglesMarkInlineSvg()}</span>AUTOPILOT</div>
    <div class="masthead-right">
      <span class="updated" id="updated" role="status" aria-live="polite" data-i18n="updatedConnecting">connecting…</span>
${versionMenuHtml()}
      <details class="connect" id="connect" name="masthead-popover">
        <summary id="connect-summary"><span class="conn-dot" id="conn-dot" aria-hidden="true"></span><span id="connect-label" data-i18n="connect">Connect</span></summary>
        <div class="connect-body">
          <p class="connect-status" id="connect-status" role="status" aria-live="polite" data-i18n="connectCheckingConnection">checking connection…</p>
          <div class="connect-actions">
            <button type="button" class="connect-login" id="connect-login" data-i18n="loginClaude">${iconSvg('square-terminal')}Log in with Claude</button>
            <button type="button" class="connect-test" id="connect-test" data-i18n="testConnection">${iconSvg('activity')}Test connection</button>
          </div>
          <hr class="connect-sep" />
          <form class="connect-form" id="connect-form">
            <label for="connect-mode" data-i18n="claudeAuthLabel">Claude authentication</label>
            <select id="connect-mode" name="mode">
              <option value="subscription" data-i18n="authModeSubscription">Subscription (default)</option>
              <option value="api-key" data-i18n="authModeApiKey">API key</option>
              <option value="oauth-token" data-i18n="authModeOauthToken">Subscription token (headless)</option>
              <option value="endpoint" data-i18n="authModeEndpoint">Compatible endpoint (gateway or local server)</option>
              <option value="bedrock" data-i18n="authModeBedrock">Amazon Bedrock</option>
              <option value="vertex" data-i18n="authModeVertex">Google Vertex AI</option>
            </select>
            <label for="connect-secret" id="connect-secret-label" data-i18n="credentialLabel" hidden>Credential</label>
            <input type="password" id="connect-secret" name="secret" autocomplete="off" spellcheck="false" hidden />
            <fieldset class="connect-fields" data-connect-fields="endpoint" hidden disabled>
              <label for="connect-base-url" data-i18n="connectBaseUrlLabel">Endpoint base URL</label>
              <input type="url" id="connect-base-url" name="baseUrl" placeholder="https://" autocomplete="off" spellcheck="false" dir="ltr" required />
              <label for="connect-auth-token" data-i18n="connectAuthTokenLabel">Endpoint token (optional)</label>
              <input type="password" id="connect-auth-token" name="authToken" autocomplete="off" spellcheck="false" />
            </fieldset>
            <fieldset class="connect-fields" data-connect-fields="bedrock" hidden disabled>
              <label for="connect-aws-region" data-i18n="connectAwsRegionLabel">AWS region (optional)</label>
              <input type="text" id="connect-aws-region" name="awsRegion" placeholder="us-east-1" autocomplete="off" spellcheck="false" dir="ltr" />
            </fieldset>
            <fieldset class="connect-fields" data-connect-fields="vertex" hidden disabled>
              <label for="connect-gcp-project" data-i18n="connectGcpProjectLabel">Google Cloud project</label>
              <input type="text" id="connect-gcp-project" name="gcpProjectId" autocomplete="off" spellcheck="false" dir="ltr" required />
              <label for="connect-gcp-region" data-i18n="connectGcpRegionLabel">Region (optional)</label>
              <input type="text" id="connect-gcp-region" name="gcpRegion" placeholder="us-east5" autocomplete="off" spellcheck="false" dir="ltr" />
            </fieldset>
            <button type="submit" data-i18n="saveVerify">${iconSvg('shield-check')}Save &amp; verify</button>
            <p class="connect-hint" id="connect-hint"></p>
          </form>
          <hr class="connect-sep" />
          <div class="connect-gh">
            <div class="gh-group">
            <p class="connect-status" id="gh-status" role="status" aria-live="polite" data-i18n="ghChecking">checking GitHub…</p>
            <div class="connect-actions gh-auth" id="gh-auth" hidden>
              <button type="button" class="connect-login" id="gh-login" data-i18n="ghLogin">${iconSvg('square-terminal')}Log in with GitHub</button>
              <button type="button" class="connect-test" id="gh-switch" data-i18n="ghSwitch" hidden>${iconSvg('users')}Switch account</button>
              <button type="button" class="connect-test" id="gh-logout" data-i18n="ghLogout" hidden>${iconSvg('lock')}Log out</button>
            </div>
            <p class="connect-hint" id="gh-hint"></p>
            </div>
            <div class="gh-group gh-updates">
              <p class="connect-status" id="gh-lts" role="status" aria-live="polite" data-i18n="ltsChecking">checking for updates…</p>
              <button type="button" class="connect-test version-check" id="gh-lts-check" data-i18n="checkForUpdates">${iconSvg('refresh-cw')}Check for updates</button>
            </div>
            <details class="gh-report">
            <summary class="gh-report-summary">${iconSvg('chevron-right', 'gh-report-chevron')}<span data-i18n="reportBugLabel">Report a bug or request a feature upstream</span></summary>
            <form class="gh-issue-form" id="gh-issue-form">
              <label for="gh-issue-note" data-i18n="reportComposeNoteLabel">Or describe it in your own words — Compose writes the title and body for you</label>
              <textarea id="gh-issue-note" name="note" placeholder="What happened, or what you wish existed…" data-i18n-placeholder="reportComposeNotePlaceholder" rows="2" dir="auto"></textarea>
              <button type="button" id="gh-issue-compose" data-i18n="reportComposeButton">${iconSvg('sparkles')}Compose</button>
              <p class="gh-issue-compose-status" id="gh-issue-compose-status" role="status" aria-live="polite"></p>
              <label for="gh-issue-title" class="visually-hidden" data-i18n="titleLabel">Title</label>
              <input type="text" id="gh-issue-title" name="title" placeholder="Title" data-i18n-placeholder="titlePlaceholder" autocomplete="off" required dir="auto" />
              <textarea id="gh-issue-body" name="body" placeholder="Details (optional)" data-i18n-placeholder="detailsOptionalPlaceholder" rows="3" dir="auto"></textarea>
              <label for="gh-issue-action" data-i18n="reportActionPrompt">One click files a…</label>
              <select id="gh-issue-action" name="action"></select>
              <button type="submit" data-i18n="openGithubIssue">${iconSvg('flag')}Open GitHub issue</button>
              <p class="gh-issue-result" id="gh-issue-result" role="status" aria-live="polite"></p>
            </form>
            </details>
          </div>
          <span class="chip otlp-chip" id="otlp-chip" tabindex="0" data-tip="An OTEL_EXPORTER_OTLP_* endpoint is configured — every flight exports its spans there" data-i18n-tip="otlpExportTip" aria-label="OTLP export: configured" data-i18n-aria="otlpExportConfigured" hidden>OTLP</span>
        </div>
      </details>
      <div class="masthead-icons">
      <details class="connect theme-menu" id="theme-menu" name="masthead-popover">
        <summary id="theme-menu-summary" aria-label="Theme" data-i18n-aria="themeNav" data-tip="Choose a color theme" data-i18n-tip="themeMenuTip">${iconSvg('palette')}</summary>
        <div class="connect-body"><div class="switch">${themeButtons()}</div></div>
      </details>
      <details class="connect lang-menu" id="lang-menu" name="masthead-popover">
        <summary id="lang-menu-summary" aria-label="Language" data-i18n-aria="languageNav" data-tip="Choose a language" data-i18n-tip="langMenuTip">${iconSvg('globe')}</summary>
        <div class="connect-body"><div class="switch">${langButtons()}</div></div>
      </details>
      <details class="connect notify" id="notify" name="masthead-popover">
        <summary id="notify-summary" data-tip="Browser notifications when a flight needs you or is dying" data-i18n-tip="notifySettingsTip" aria-label="Notification settings" data-i18n-aria="notifySettings">${iconSvg('bell')}</summary>
        <div class="connect-body">
          <label class="notify-enable" for="notify-enable">
            <input type="checkbox" id="notify-enable" />
            <span data-i18n="notifyEnable">Notify me when a flight needs me or is dying</span>
          </label>
          <div class="notify-quiet">
            <label for="notify-quiet-start" data-i18n="quietHours">Quiet hours</label>
            <input type="time" id="notify-quiet-start" aria-label="Quiet hours start" data-i18n-aria="quietHoursStart" />
            <span aria-hidden="true">–</span>
            <input type="time" id="notify-quiet-end" aria-label="Quiet hours end" data-i18n-aria="quietHoursEnd" />
          </div>
          <p class="connect-hint" id="notify-hint" role="status" aria-live="polite"></p>
        </div>
      </details>
${settingsMenuHtml()}
      <details class="connect foundation" id="foundation" name="masthead-popover" hidden>
        <summary id="foundation-summary" data-tip="Support AUTOPILOT — verified donation addresses" data-i18n-tip="foundationTip" aria-label="Foundation" data-i18n-aria="foundation">${iconSvg('heart')}</summary>
        <div class="connect-body foundation-body" id="foundation-body"></div>
      </details>
      <button type="button" class="palette-btn" id="palette-btn" aria-haspopup="dialog" aria-controls="palette" aria-label="Commands (Ctrl or ⌘ K)" data-i18n-aria="paletteOpen" data-tip="Commands (Ctrl or ⌘ K)" data-i18n-tip="paletteOpen"><kbd>⌘K</kbd></button>
      <details class="connect more-menu" id="more-menu" name="masthead-popover">
        <summary id="more-summary" aria-label="More: tour, docs, report from here" data-i18n-aria="moreNav" data-tip="Tour, the docs, report from here" data-i18n-tip="moreTip">${iconSvg('ellipsis')}</summary>
        <div class="connect-body more-body">
          <button type="button" class="more-item" id="tour-btn" aria-haspopup="dialog" data-tip="A short guided tour: firing, slice, gate, flight" data-i18n-tip="tourTip">${iconSvg('compass')}<span data-i18n="tour">Tour</span></button>
          <button type="button" class="more-item" id="progress-btn" data-tip="Your getting-started ladder, badges and standing — at any time, snoozed or finished" data-i18n-tip="progressBtnTip">${iconSvg('trophy')}<span data-i18n="progressBtn">My progress</span></button>
          <a class="more-item" id="docs-link" href="https://github.com/M-A-S-T-E-R-M-I-N-D/AUTOPILOT/blob/main/docs/README.md" target="_blank" rel="noopener" data-tip="The documentation index on GitHub (opens a new tab)" data-i18n-tip="docsLinkTip">${iconSvg('book-open')}<span data-i18n="docsLink">Docs</span></a>
          <a class="more-item" id="benchmark-link" href="/#benchmark-panel" data-tip="Every model the fleet has flown, compared on its own firings" data-i18n-tip="benchmarkLinkTip">${iconSvg('chart-line')}<span data-i18n="benchmarkLink">Benchmark</span></a>
          <button type="button" class="more-item" id="report-btn" data-tip="Capture this page for an issue, a quick fix or a note — a preview first, always" data-i18n-tip="reportBtnTip">${iconSvg('flag')}<span data-i18n="reportBtn">Report from here</span></button>
        </div>
      </details>
      </div>
    </div>
  </header>
${subjectNavHtml(project)}
  <dialog class="palette" id="palette" aria-labelledby="palette-title">
    <h2 class="palette-title" id="palette-title">${iconSvg('search')}<span data-i18n="paletteTitle">Go to, open, or do</span></h2>
    <input class="palette-input" id="palette-input" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Type a place, a project or an action…" data-i18n-placeholder="palettePlaceholder" />
    <ul class="palette-list" id="palette-list" role="listbox" aria-labelledby="palette-title"></ul>
  </dialog>
${contextRailHtml(project)}
  <section class="onboarding" id="onboarding" aria-labelledby="ob-title" data-subject="${project !== undefined ? 'fleet' : 'fly'}" hidden>
    <div class="ob-head">
      <h2 class="ob-title" id="ob-title">${iconSvg('compass')}<span data-i18n="obTitle">Getting started</span></h2>
      <p class="ob-tip muted" data-i18n="obTip">Your first flight, one small step at a time</p>
      <div class="ob-badges" id="ob-badges" role="group" aria-label="Badges earned" data-i18n-aria="obBadgesAria"></div>
      <button type="button" class="ob-tour-link" id="ob-tour-link" data-i18n="obTourLink" data-i18n-tip="obTourLinkTip" data-tip="Opens the short tour: firing, slice, gate, flight">${iconSvg('compass')}What do these words mean?</button>
      <button type="button" class="ob-snooze" id="ob-snooze" data-i18n="obSnooze">${iconSvg('clock')}Remind me later</button>
      <button type="button" class="ob-minimize" id="ob-minimize" aria-expanded="true" aria-controls="ob-body" aria-label="Minimize the checklist" data-i18n-aria="obMinimize" data-tip="Keeps your standing at the top; My progress, or this button, brings the steps back" data-i18n-tip="obMinimizeTip">${iconSvg('arrow-left')}</button>
    </div>
    <p class="ob-strip" id="ob-strip" hidden><span class="ob-strip-text" id="ob-strip-text"></span><span class="ob-strip-social-on" id="ob-strip-social-on" hidden data-i18n="obSocialOn">GitHub connected — social unlocked</span><button type="button" class="ob-strip-social" id="ob-strip-social" hidden data-i18n="obSocialOff">Go social: connect GitHub</button></p>
    <div class="ob-body" id="ob-body">
    <div class="ob-progress" id="ob-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-labelledby="ob-title">
      <div class="ob-progress-fill" id="ob-progress-fill"></div>
    </div>
    <p class="ob-progress-label muted" id="ob-progress-label" role="status" aria-live="polite"></p>
    <p class="ob-complete" id="ob-complete" data-i18n="obComplete" hidden>Both ticks earned. Thank you — contributors are why this gets better.</p>
    <ol class="ob-steps" id="ob-steps"></ol>
    <details class="ob-make" id="ob-make">
      <summary data-i18n="obMake">Or make something with another tool</summary>
      <p class="muted" data-i18n="obMakeBody">A workshop holds small recipes, and a tool on your computer turns them into a sound or a picture. AUTOPILOT writes the recipe and checks the result.</p>
      <ul class="ob-make-list" id="ob-make-list"></ul>
    </details>
    </div>
  </section>
  <section class="flightbar" id="flightbar" aria-label="Fly a folder" data-i18n-aria="flyFolder" data-subject="${project !== undefined ? 'fleet' : 'fly'}" hidden>
    <form class="fly-form" id="fly-form">
      <label for="fly-folder" class="fly-folder-label" data-i18n="flyFolder">Fly a folder</label>
      <input type="text" id="fly-folder" name="folder" list="fly-folder-options" placeholder="absolute path to a git repo" data-i18n-placeholder="flyFolderPlaceholder" autocomplete="off" spellcheck="false" />
      <datalist id="fly-folder-options"></datalist>
      <div class="fly-options" id="fly-options" hidden>
          <button type="button" id="fly-browse-btn" aria-haspopup="dialog" data-tip="Browse the filesystem to pick a folder" data-i18n-tip="flyBrowseTip" data-i18n="browse">${iconSvg('folder-open')}Browse…</button>
          <label for="fly-mode" class="visually-hidden" data-i18n="budgetModeLabel">Budget mode</label>
          <select id="fly-mode" name="mode" aria-label="Budget mode: fixed firing count or total spend target" data-i18n-aria="budgetMode">
            <option value="firings" selected data-i18n="byCount">by count</option>
            <option value="total" data-i18n="byTotal">by total $</option>
          </select>
          <label for="fly-firings" id="fly-firings-label" data-i18n="firings">Firings</label>
          <input type="number" id="fly-firings" name="firings" min="1" max="20" value="1" />
          <label for="fly-total" id="fly-total-label" data-i18n="stopAtTotal" hidden>Stop at total $</label>
          <input type="number" id="fly-total" name="total" min="0.5" step="0.5" value="30" hidden />
          <label for="fly-budget" data-i18n="perFiringBudget">$ / firing</label>
          <input type="number" id="fly-budget" name="budget" min="0.5" step="0.5" value="10" />
          <label for="fly-lanes" data-i18n="lanes">Lanes</label>
          <input type="number" id="fly-lanes" name="lanes" min="1" max="8" value="1" />
          <label for="fly-target" data-i18n="flyTarget">Fly target</label>
          <select id="fly-target" name="target">
            <option value="" selected data-i18n="flyTargetDefault">default</option>
            <option value="code" data-i18n="flyTargetCode">the code tree</option>
            <option value="github" data-i18n="flyTargetGithub">GitHub only</option>
          </select>
          <label for="fly-social" data-i18n="socialPass">Social pass</label>
          <select id="fly-social" name="social">
            <option value="" selected data-i18n="socialPassDefault">default</option>
            <option value="off" data-i18n="socialPassOff">off</option>
            <option value="start" data-i18n="socialPassStart">at takeoff</option>
            <option value="end" data-i18n="socialPassEnd">at landing</option>
            <option value="full" data-i18n="socialPassFull">takeoff, between firings, landing</option>
          </select>
          <label for="fly-engine" data-i18n="engine">Engine</label>
          <select id="fly-engine" name="engine">
            <option value="" selected data-i18n="engineDefault">default</option>
            <option value="claude" data-i18n="engineClaude">Claude Code</option>
            <option value="codex" data-i18n="engineCodex">Codex</option>
            <option value="gemini" data-i18n="engineGemini">Gemini</option>
          </select>
          <label for="fly-engine-model" id="fly-engine-model-label" data-i18n="engineModel" hidden>Engine model</label>
          <input type="text" id="fly-engine-model" name="engineModel" maxlength="128" placeholder="gpt-5-codex or gemini-2.5-pro" data-i18n-placeholder="engineModelPlaceholder" autocomplete="off" spellcheck="false" hidden />
          <fieldset class="fly-lane-engines" id="fly-lane-engines" hidden><legend data-i18n="laneEngines">Engine per lane</legend></fieldset>
      </div>
      <button type="button" id="fly-lucky" aria-label="I'm feeling lucky — probe this machine and fill a calibrated launch" data-i18n-aria="flyLuckyAria">${iconSvg('clover')}</button>
      <button type="submit" id="fly-go" data-i18n="flyIt">${iconSvg('send')}Fire</button>
      <button type="button" class="fly-options-toggle" id="fly-options-toggle" aria-expanded="false" aria-controls="fly-options" aria-label="Show or hide the launch settings: browse, budget mode, firings, $ per firing, lanes, fly target, social pass, engine" data-i18n-aria="flyOptionsAria" data-tip="Show or hide the launch settings — browse, budget mode, firings, $ per firing, lanes, fly target, social pass, engine" data-i18n-tip="flyOptionsTip">${iconSvg('settings')}</button>
      <button type="button" id="fly-pause" data-i18n="pause" hidden>${iconSvg('circle-pause')}Pause</button>
      <button type="button" id="fly-stop" data-i18n="stop" hidden>${iconSvg('circle-stop')}Stop</button>
      <span class="fly-status" id="fly-status" role="status" aria-live="polite"></span>
      <p class="fly-hint" id="fly-hint"></p>
      <p class="fly-result" id="fly-result" role="status" dir="auto" hidden></p>
      <p class="fly-usage" id="usage-limit" dir="auto" hidden></p>
      <div class="fly-usage" id="own-rules" dir="auto" hidden></div>
      <div class="fly-why" id="fly-why" hidden>
        <p class="fly-why-title" data-i18n="luckyWhyTitle">Why this size</p>
        <ul class="fly-why-list" id="fly-why-list"></ul>
      </div>
      <div class="fly-fit" id="fly-fit" hidden>
        <div class="fly-fit-head">
          <span class="fly-fit-head-title">${iconSvg('sparkles')}<span data-i18n="luckyFitTitle">Work that fits you</span></span>
          <div class="fly-fit-attention" role="group" aria-label="How much attention you have" data-i18n-aria="luckyFitAttentionAria">
            <button type="button" data-fly-attention="evening" aria-pressed="true" data-i18n="luckyFitEvening">one evening</button>
            <button type="button" data-fly-attention="day" aria-pressed="false" data-i18n="luckyFitDay">a day</button>
            <button type="button" data-fly-attention="week" aria-pressed="false" data-i18n="luckyFitWeek">a week</button>
          </div>
        </div>
        <ol class="fly-fit-list" id="fly-fit-list"></ol>
      </div>
      <p class="muted fly-progress-label" id="fly-progress-label" hidden></p>
      <div class="fly-progress" id="fly-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" tabindex="0" hidden>
        <div class="fly-seam"><div class="fly-progress-fill" id="fly-progress-fill"></div></div>
      </div>
    </form>
    <div class="fly-flights" id="fly-flights" role="group" aria-label="Active flights" data-i18n-aria="activeFlights"></div>
  </section>
${shelfHtml(project)}${prepareHtml(project)}${giveBackHtml(project)}  <section class="searchbar" id="searchbar" aria-label="Search a project" data-i18n-aria="searchProject" data-subject="${project !== undefined ? 'fleet' : 'fly'}" hidden>
    <form class="search-form" id="search-form">
      <label for="search-project" data-i18n="search">Search</label>
      <select id="search-project" name="project"></select>
      <input type="search" id="search-q" name="q" list="search-history" placeholder="find code — or ask a question…" data-i18n-placeholder="searchPlaceholder" aria-label="Search query or question" data-i18n-aria="searchQueryAria" autocomplete="off" spellcheck="false" />
      <datalist id="search-history"></datalist>
      <button type="submit" id="search-go" data-i18n="search" data-i18n-tip="searchTip" data-tip="Find matching code in the selected project — hits list the file, line, and surrounding excerpt.">${iconSvg('search')}Search</button>
      <label for="ask-deep" class="ask-deep-label" data-i18n-tip="askDeepTip" data-tip="Escalate to a read-only agentic session (Read/Grep/Glob, up to 10 turns) that can go looking for the answer instead of relying on the indexed excerpts">
        <input type="checkbox" id="ask-deep" />
        <span data-i18n="deep">Deep</span>
      </label>
      <button type="button" id="ask-go" data-i18n="ask" data-i18n-tip="askTip" data-tip="Ask the question instead of searching — an AI answer built from the indexed code streams in below.">${iconSvg('message-circle')}Ask</button>
      <span class="switch ask-persona" id="ask-persona" role="group" aria-label="Ask persona" data-i18n-aria="askPersona">
        <button type="button" data-persona-btn="genius" aria-pressed="true" data-i18n="personaGenius" data-i18n-tip="personaGeniusTip" data-tip="Read-only persona (default): answers questions but never touches the dashboard.">GENIUS</button>
        <button type="button" data-persona-btn="architect" aria-pressed="false" data-i18n="personaArchitect" data-i18n-tip="personaArchitectTip" data-tip="Can propose dashboard actions for you to approve — opt-in per session, resets to GENIUS on reload.">ARCHITECT</button>
      </span>
    </form>
    <div class="ask-activity" id="ask-activity" aria-live="polite"></div>
    <div class="ask-answer" id="ask-answer" role="status" aria-live="polite"></div>
    <div class="ask-offer" id="ask-offer" role="status" aria-live="polite"></div>
    <div class="ask-proposal" id="ask-proposal" role="status" aria-live="polite"></div>
    <div class="search-results" id="search-results" aria-live="polite"></div>
  </section>
  <section class="totals" id="totals" aria-label="Fleet summary" data-i18n-aria="fleetSummary" data-subject="fleet"></section>
  <section class="live-workers" id="live-workers" role="group" aria-label="Who's flying now" data-i18n-aria="liveWorkers" data-subject="fleet" hidden></section>
  <section class="stat-tiles" id="stat-tiles" aria-label="Fleet performance" data-i18n-aria="fleetPerformance" data-subject="fleet"></section>
  <main id="fleet" tabindex="-1" aria-label="Fleet" data-i18n-aria="fleetMain" aria-busy="true"${project !== undefined ? '' : ' data-subject="fleet"'}>
    <p class="hint" id="placeholder" data-i18n="connectingFleet">Connecting to the fleet…</p>
  </main>
  <section class="pr-review-panel" id="pr-review-panel" aria-label="KEEPER PR review" data-i18n-aria="keeperPrReview" data-subject="keeper" hidden></section>
  <section class="pool-client-panel" id="pool-client-panel" aria-label="Contributor pool" data-i18n-aria="poolClientPanel" data-subject="keeper" hidden></section>
  <section class="ci-status-panel" id="ci-status-panel" aria-label="CI status" data-i18n-aria="ciStatusPanel" data-subject="keeper" hidden></section>
  <section class="fleet-wisdom" id="fleet-wisdom" aria-label="Fleet wisdom proposal" data-i18n-aria="fleetWisdomProposal" data-subject="keeper" hidden></section>
  <section class="contributor-issue-list-panel" id="contributor-issue-list-panel" aria-label="Good first issues" data-i18n-aria="contributorIssueListPanel" data-subject="${project !== undefined ? 'keeper' : 'community'}" hidden></section>
  <nav class="publicity-panel" id="publicity-panel" aria-label="Publicity" data-i18n-aria="publicityPanel" data-subject="${project !== undefined ? 'keeper' : 'community'}" hidden></nav>
  <section class="contributor-standing-panel" id="contributor-standing-panel" aria-label="Contributor standing" data-i18n-aria="contributorStandingPanel" data-subject="${project !== undefined ? 'keeper' : 'community'}" hidden></section>
  <section class="collaboration-panel" id="collaboration-panel" aria-label="Collaboration" data-i18n-aria="collaborationPanel" data-subject="${project !== undefined ? 'keeper' : 'community'}" hidden></section>
  <section class="routing-console-panel" id="routing-console-panel" aria-label="Routing console" data-i18n-aria="routingConsolePanel" data-subject="${project !== undefined ? 'board' : 'community'}" hidden></section>
${benchmarkSubjectHtml(project)}  <div class="snackbar-host" id="snackbar-host" aria-live="polite" aria-atomic="false"></div>
  <button type="button" class="ask-fab" id="ask-fab" aria-expanded="false" aria-controls="ask-sheet" aria-label="Ask" data-i18n-aria="askFab" data-tip="Ask Architect or Genius about this page — opens beside it" data-i18n-tip="askFabTip">${iconSvg('message-circle')}</button>
  <aside class="ask-sheet" id="ask-sheet" role="dialog" aria-modal="false" aria-labelledby="ask-sheet-title" hidden>
    <div class="ask-sheet-head">
      <h2 class="ask-sheet-title" id="ask-sheet-title">${iconSvg('message-circle')}<span data-i18n="askSheetTitle">Ask</span></h2>
      <button type="button" class="ask-sheet-close" id="ask-sheet-close" aria-label="Close" data-i18n-aria="askSheetClose">${iconSvg('x')}</button>
    </div>
    <div class="ask-sheet-body" id="ask-sheet-body"></div>
    <div class="ask-sheet-foot" id="ask-sheet-foot"></div>
  </aside>
${terminalHudHtml()}
  <footer class="watermark">
    <span data-i18n="obWatermark">Built with AUTOPILOT</span>
    <span class="watermark-mark">© 2026 1337 · REL AZEUS · MΔSTERMIND · Apache-2.0</span>
  </footer>
  <script src="/app.js?v=${v}"></script>${
    project !== undefined
      ? `
  <script src="/project.js?v=${v}" defer></script>`
      : ''
  }
  <script src="/panels.js?v=${v}" defer></script>
  <script src="/whats-new.js?v=${v}" defer></script>${
    project === undefined
      ? `
  <script src="/benchmark.js?v=${v}" defer></script>`
      : ''
  }
</body>
</html>
`;
}
