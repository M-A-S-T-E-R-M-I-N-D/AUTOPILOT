// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  touchesSecuritySensitivePath,
  planPrReview,
  planPrReviewCommands,
  planPrReviewBatch,
  resolvePrReviewAutoMergePolicy,
  prHasHoldLabel,
  prTouchedPathsTruncated,
  prTargetsCanonicalBase,
  diffContainsBinaryContent,
  HOLD_LABEL_MARKERS,
  CANONICAL_BASE_BRANCH,
  MAX_AUTO_MERGE_CHANGED_LINES,
  MAX_PR_LIST_CANDIDATES,
  MAX_PR_LIST_FILES,
  fetchOpenPrCandidates,
  fetchOpenPrCandidateReport,
  assessPrAlreadyApplied,
  assessPrDiff,
  annotateAlreadyApplied,
  annotateReviewThreads,
  fetchUnresolvedReviewThreadCounts,
  fetchAwaitingApprovalRunIds,
  annotateAwaitingApproval,
  parseGitApplyConflictPaths,
  parseDiffRenameSources,
  parseDiffDeletedPaths,
  isTestPath,
  executePrReviewCommands,
  remediateDanglingApproval,
  remediateStalePolicyGreenApprovals,
  isRitualPolicyGreenApprovalBody,
  summarizePrCheckRuns,
} from '../../src/flight/pr-review.js';
import { HOUSE_TAXONOMY_LABELS } from '../../src/flight/taxonomy-seed.js';
import type { CliExec } from '../../src/connection/cli-probe.js';
import type { PrReviewCandidate } from '../../src/flight/pr-review.js';

const ENGINE_ADAPTERS_DIR = fileURLToPath(
  new URL('../../../../packages/engine/src/adapters', import.meta.url),
);

const ENGINE_SRC_DIR = fileURLToPath(new URL('../../../../packages/engine/src', import.meta.url));

const MCP_SRC_DIR = fileURLToPath(new URL('../../../../packages/mcp/src', import.meta.url));

const STORE_SRC_DIR = fileURLToPath(new URL('../../../../packages/store/src', import.meta.url));

const ONBOARDING_BACKUP_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/onboarding/src/backup', import.meta.url),
);

const ONBOARDING_ADAPTERS_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/onboarding/src/adapters', import.meta.url),
);

const ONBOARDING_GATE_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/onboarding/src/gate', import.meta.url),
);

const ONBOARDING_GATE_DETECTORS_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/onboarding/src/gate/detectors', import.meta.url),
);

const ONBOARDING_ONBOARD_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/onboarding/src/onboard', import.meta.url),
);

const ONBOARDING_INDEX_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/onboarding/src/index', import.meta.url),
);

const ONBOARDING_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/onboarding/src', import.meta.url),
);

const FLIGHT_SRC_DIR = fileURLToPath(new URL('../../src/flight', import.meta.url));

const DASHBOARD_SRC_DIR = fileURLToPath(new URL('../../src', import.meta.url));

const ASK_SRC_DIR = fileURLToPath(new URL('../../src/ask', import.meta.url));

const READ_SRC_DIR = fileURLToPath(new URL('../../src/read', import.meta.url));

const SHARED_SRC_DIR = fileURLToPath(new URL('../../src/shared', import.meta.url));

const ASSETS_SRC_DIR = fileURLToPath(new URL('../../src/assets', import.meta.url));

const CONNECTION_SRC_DIR = fileURLToPath(new URL('../../src/connection', import.meta.url));

const CONTROL_SRC_DIR = fileURLToPath(new URL('../../src/control', import.meta.url));

const GITHUB_SRC_DIR = fileURLToPath(new URL('../../src/github', import.meta.url));

const LANDING_SRC_DIR = fileURLToPath(new URL('../../src/landing', import.meta.url));

const RELEASE_SRC_DIR = fileURLToPath(new URL('../../src/release', import.meta.url));

const SERVER_SRC_DIR = fileURLToPath(new URL('../../src/server', import.meta.url));

const INBOX_SRC_DIR = fileURLToPath(new URL('../../src/inbox', import.meta.url));

const WEB_SRC_DIR = fileURLToPath(new URL('../../src/web', import.meta.url));

const WEB_FEATURES_SRC_DIR = fileURLToPath(new URL('../../src/web/features', import.meta.url));

const TOKENS_SRC_DIR = fileURLToPath(new URL('../../../../packages/tokens/src', import.meta.url));

const DOCS_LINKS_SRC_DIR = fileURLToPath(
  new URL('../../../../packages/docs-links/src', import.meta.url),
);

const SCRIPTS_DIR = fileURLToPath(new URL('../../../../scripts', import.meta.url));

/** `flight/*-execute.ts` files with no write/decide power of their own —
 *  deliberately empty: the `-execute.ts` suffix is this codebase's naming
 *  convention for the wiring that actually APPLIES a ritual's decision
 *  (gh merge/comment, store writes, process control), which is
 *  definitionally a write surface. A future entry here needs a written
 *  reason it genuinely carries none. */
const BENIGN_FLIGHT_EXECUTE = new Set<string>([]);

/** `flight/` files with no write/decide power of their own, so the full
 *  flight-directory census below leaves them unflagged: pure parsing,
 *  formatting, read-only detection, or proposal-only mining whose writes go
 *  through already-flagged wiring (post-flight-sweeps.ts, fly.ts) and the
 *  operator's approval gate. `guard-verify.ts` needs no entry — the broad
 *  `guard` substring marker already flags it. */
const BENIGN_FLIGHT = new Set([
  // Pure arithmetic on the weekly window: the words of the usage line. No flight
  // reads it, so weakening it changes what the page SHOWS, never what is spent.
  'usage-pace.ts',
  // Pure too: one step in lanes or model, in words, for that line and for one line
  // of a flight's log. Nothing acts on it; pace-suggestion.test.ts pins fly.ts.
  'pace-suggestion.ts',
  // Read-only: the workshops in samples/, from their cards, for the first-run
  // list. What a click copies is planned by sample-project.ts.
  'sample-workshops.ts',
  // Read-only: the card and whether its tool is on the PATH. Nothing is started.
  // The takeoff refusal is preflight.ts, which is flagged.
  'workshop-facts.ts',
  // Pure status arithmetic (2026-09-18): which of paused/flying/registered a
  // project is left as when ONE of its lanes ends. No I/O — the UPDATE that
  // writes it is fly.ts's own finally, and the lock probe it reads comes in
  // as a boolean. Weakening it changes what the fleet card SHOWS during a
  // round, never what any flight does.
  'flight-end.ts',
  // Read-only `gh repo view --json nameWithOwner,url,isPrivate` plus a pure
  // decision about which watch/star/discussion affordances to SHOW (epic
  // 0007 slice 7). It resolves identity and renders; it never writes to
  // GitHub, so widening it changes what the operator sees, not what the
  // repo does — the pool client's own claim wiring is the flagged half.
  'publicity.ts',
  // Pure marker + body builder for the claim contract (operator, 2026-09-12):
  // no I/O at all. Its three readers (pool-client's claim wiring, the firing
  // done-hook, the mirror pass) are the flagged halves; weakening it makes a
  // claimed task closable by the fleet, which those readers' tests pin.
  'claim-contract.ts',
  // Pure ledger (2026-09-13): derives who holds a pool issue from comments and
  // assignees and how quiet each claim is. Decides nothing outward — the claim/
  // contest/skip decision and every gh write live in pool-client.ts, which is
  // flagged; the flight-end release lives in post-flight-sweeps.ts.
  'claim-ledger.ts',
  // Read-only donations.json parse (FOUNDATION 1/3): reads a file path this
  // module hardcodes itself (never operator/request input), validates every
  // entry's shape, and degrades to an empty list on any missing/malformed
  // input. It never writes; `server/donations.ts`'s `GET /api/donations`
  // wraps it read-only, same as `publicity.ts`'s `/api/publicity` above.
  'donations.ts',
  // Pure probe→plan arithmetic (the Fly bar's 🍀 calibrator): no I/O at
  // all — the server assembles the probe, this only sizes lanes/firings.
  // Its plan FILLS the Fly bar; the launch (and its spend) stays behind
  // the operator's own already-guarded Fly click.
  'lucky-plan.ts',
  // disk-class.ts: asks the platform what kind of disk a folder lives on,
  // so lucky-plan.ts can stop sizing a fleet as if every machine had an
  // NVMe. Read-only by construction — one bounded child process per folder,
  // cached, running a fixed CIM/sysfs/diskutil query with the drive LETTER
  // as its only interpolation (uppercased, matched from /^([a-z]):/). It
  // writes nothing, decides no command, and every failure path returns
  // 'unknown', which the plan treats as 'do not constrain' — so the worst a
  // broken probe can do is restore the previous behaviour.
  'disk-class.ts',
  // contributions.ts: pure parsing of two READ-ONLY gh searches, plus the
  // argv for them. Its own test pins that neither argv can ever contain
  // create/edit/close/comment/merge/delete, and that every malformed or
  // missing answer degrades to 'nothing found' rather than throwing. It
  // decides one thing: whether a checklist row is ticked.
  'contributions.ts',
  // epic-drift.ts: pure markdown-table comparison — does an epic tracking
  // issue still agree with its own epic doc? No I/O, no gh call, and it
  // deliberately does not judge whether an epic is FINISHED, only whether
  // two documents disagree. Its finding becomes a board proposal; closing
  // a public issue stays a decision a human makes.
  'epic-drift.ts',
  // Pure copy PLAN for the onboarding's one-click sample (epic 0032): what to
  // copy, where to, and which refusals to word. No filesystem, no git, no
  // store — server/main.ts performs the copy and the registration, and the
  // route that reaches it (server/onboarding-route.ts) is POST-only,
  // CSRF-guarded and rate-limited. Its own test pins that the target never
  // lands inside this checkout.
  'sample-project.ts',
  // Pure candidates→shortlist arithmetic (the 🍀 button's WHAT-to-fly half,
  // issue #44): no I/O at all; server/main.ts assembles its inputs from the
  // already-flagged pool/contributor reads and the client only paints.
  'lucky-fit.ts',
  // One boolean in, a two-flag plan out (which halves of the launch sync may
  // run under a sibling's lock): no I/O; fly.ts's already-flagged launch
  // path is the only caller and the only writer.
  'lane-freshness.ts',
  // Pure bullet-title parser feeding proposal dedupe — weakening it causes
  // repeat proposals (operator-gated spam), not a safety bypass.
  'backlog.ts',
  // Read-only re-check of closed tasks against the current tree (verified:
  // no store writes) — detection quality, its findings are proposals.
  'closed-task-audit.ts',
  // Pure sequencing over INJECTED dependencies (run an injected GatePort,
  // report via an injected `out`/`recordRed`) — it decides neither which
  // gate commands run nor what gets persisted; both live in fly.ts's
  // already-flagged wiring that constructs and passes those deps in.
  'convergence-gate.ts',
  // Read-only fact gathering for the preflight (git status/config/worktree
  // list/for-each-ref, `claude --version`, statfs, lock files): it runs
  // nothing that writes and decides nothing — the verdict lives in
  // preflight.ts, which is flagged.
  'preflight-facts.ts',
  // Read-only: reads each project's git `origin` and routes a claimed
  // issue's task to the checkout of its repository. It writes nothing; the
  // queueing lives in pool-client.ts.
  'project-repo.ts',
  // Read-only git-timestamp drift detection; proposing doc-update tasks is
  // the same advisory class the scripts/architecture --check scripts are
  // deliberately left unflagged for.
  'doc-freshness.ts',
  // Builds the FLEET prompt digest from read-only git status/log — advisory
  // prompt text, same class as the benign engine prompt.ts.
  'fleet-digest.ts',
  // Cross-project marker counting that PROPOSES fleet-wide wisdom — the
  // write is operator-approval-gated in flagged wiring.
  'fleet-wisdom-mining.ts',
  // Pure log-line formatting of an already-computed flight summary.
  'flight-summary.ts',
  // Claim-ordering / focus-forwarding coordination policy — duplicate-work
  // quality, no write of its own.
  'focus.ts',
  // Pure text for the next firing's prompt from a gate result the engine
  // already judged — advisory, like fleet-digest.ts; firing.ts owns the verdict.
  'gate-feedback.ts',
  // Pure filename filter for the operator's INBOX folder (the task-minting
  // write lives in inbox-triage.ts, flagged).
  'inbox.ts',
  // Writes/retires only the git-ignored .autopilot-intent coordination
  // signal and read-only-verifies ships against sibling claims —
  // anti-duplication quality, not a safety mechanism.
  'intent-claims.ts',
  // Classifies a task into a model tier — spend stays bounded by the
  // flagged budget/runner caps either way.
  'model-routing.ts',
  // Read-only resolver: given touched file paths, finds which Stryker
  // mutation config(s) under config/mutation/ target them (a static regex
  // read of each config's `mutate` array, never imported/executed). It
  // answers "which config maps to this file", not "run it" — no gate
  // execution, no decision about what ships, wired nowhere yet.
  'mutation-scope.ts',
  // Aggregates and surfaces near-miss safety SIGNALS — detection-only, its
  // output is a debrief line and recurrence flag, not an enforcement.
  'near-miss.ts',
  // Pure regex extraction of the b/-side file paths a git-show/git-diff
  // patch touches — no filesystem, no process, no decision. Shared by
  // deliverable.ts's UX-EXPRESSION check and mutation-scope.ts's
  // patch-scoped resolver, both already unflagged/benign in their own
  // right.
  'patch-files.ts',
  // pool-client.ts needs no entry any more: it began as a read-only browse,
  // then grew the claim (planClaimPoolIssueCommands' `gh issue comment` +
  // `--add-assignee`, run by executeClaimPoolIssueCommands) and earned the
  // `flight/pool-client.ts` marker.
  // Cohesion partitioning of board tasks across the fleet — coordination
  // quality, no write of its own.
  'scope-partition.ts',
  // Pure mining decision whose proposeSoulAmendment write is
  // operator-ratification-gated in flagged wiring.
  'soul-mining.ts',
  // Parses dated verify-by headings and PROPOSES which are due — never
  // rewrites the doc.
  'verify-by.ts',
  // LLM ISSUE COMPOSER 1/3 (board web-mtpzdrt1-lirsgh): composeReport only
  // asks a tool-less model to SUGGEST a title/body/labels/action from a
  // free-text note plus captured page context — it never touches the store
  // or `gh` itself. Any operator-facing use still funnels through the
  // ALREADY-flagged 'flight/report-from-here' plan/apply pipeline above,
  // which re-validates the action server-side before anything executes —
  // the same "proposal-only, writes go through already-flagged wiring"
  // class fleet-wisdom-mining.ts/soul-mining.ts are benign for.
  'report-compose.ts',
  // COMPOSER TARGET=TASKS slice 1 (board web-mtq2m6la-ckpxm7): composeReportTasks
  // is the tasks[]-shaped sibling of composeReport just above — same class,
  // same reasoning: it only asks a tool-less model to SUGGEST a
  // title/body/severity/dimension split from a free-text note plus captured
  // page context, and never touches the store or `gh` itself. Applying any
  // composed task (creating it on the board) is a later slice's execute
  // wiring, which will need its own marker once it ships.
  'report-compose-tasks.ts',
  // social-pass.ts needs no entry any more: once its executor shipped
  // (executeSocialCommands' `gh issue create` / `gh issue comment`, d191517d)
  // it earned the `flight/social-pass.ts` marker, which also holds the role
  // resolve and the spam caps that executor obeys.
  // CONTRIBUTOR JOURNEY slice 1 (board web-mtt3hery-l8v0lf): planContributorIssueList
  // is a pure filter/rank over an already-fetched issue array (no `gh` call
  // of its own) — same class as pool-client.ts's pure classifiers. The live
  // `gh issue list` read and the dashboard panel that renders this list are
  // separate, later slices that will need their own markers once they ship.
  'contributor-issue-list.ts',
  // SOCIAL FLIGHT weave-in 3/6 (board web-mtpzzx7v-72q2dv):
  // parseSocialFlightToggle/shouldRunSocialFlight are pure functions over an
  // env-var string and a phase enum — no I/O, no gh call. Their only caller
  // is social-flight-pass.ts below, which owns the I/O.
  'social-flight-trigger.ts',
  // SOCIAL FLIGHT weave-in 3/6, the I/O half (board web-mtpzzx7v-72q2dv):
  // runSocialFlightPass gates on the toggle, refuses a foreign target and a
  // disconnected gh, then composes social-pass.ts's three READ-ONLY resolves
  // (`gh api user`, `gh repo view`, `gh issue|pr list`)
  // with the pure planSocialProtocol over caller-INJECTED candidates — and
  // fly.ts injects none yet. It never calls executeSocialCommands: the
  // execute wiring (once a candidate source exists) is a follow-up slice
  // that will need its own marker once it ships one.
  'social-flight-pass.ts',
  // SOCIAL FLIGHT observability 5/6 (board web-mtpzzxw4-au1b6x):
  // socialFlightDebriefOf/socialFlightDebriefLine are pure sums and text over
  // the outcomes social-flight-pass.ts already returned — no I/O, no gh call,
  // no decision; fly.ts only prints the line they render and stores the
  // digest, which parseSocialFlightDebrief reads back without any I/O either.
  'social-flight-debrief.ts',
  // discussions-triage.ts needs no entry any more: once it grew reply-posting
  // and labeling (board web-mtlsiac0-v8rksh's later slices) it earned the
  // `flight/discussions-triage` marker, which also covers its `-execute`
  // wiring — exactly the "own marker once it ships one" this list promised.
  // EPIC 0020 slice 8 (board web-mtvpuoj4-tv1z09), first derivation:
  // diagnoseFailedCheck classifies an ALREADY-FETCHED job log against the
  // PR's own touchedPaths and the flaky-test quarantine list — no `gh` call
  // of its own, no write, same pure-classifier class as
  // contributor-issue-list.ts above. The `🔧 Diagnose` button, its server
  // route, and the `defect` verdict's diff-for-approval prep are unbuilt
  // follow-on slices that will need their own marker once they ship one.
  'check-diagnosis.ts',
  // STANDING 3/5 (board web-mtq07khu-h1kr9u): loadContributorRegistry/
  // parseContributorRegistry read-parse `.github/TRUSTED-CONTRIBUTORS.md` —
  // a path this module hardcodes itself, never operator/request input — into
  // structured tier facts. Same class as donations.ts above: read-only,
  // degrades to an empty registry (and DEFAULT_STANDING_TIER for every
  // lookup) on any missing/unparseable file, no `gh` call, no write. Which
  // scope a tier actually unlocks is a decision for whichever future ritual
  // consumes tierForLogin/isAtLeastTier — that ritual will need its own
  // marker once it ships one.
  'contributor-registry.ts',
  // COLLABORATION panel slice 1 (board web-mtpzqrxl-z7jgbu): fetchRoadmapItems
  // only LISTS via `gh issue list --label roadmap`, and isRoadmapItem is a
  // pure label classifier — no assign, label, or comment write exists, same
  // class as contributor-issue-list.ts above. The
  // dashboard panel and server route that will render this list are
  // separate, later slices that will need their own markers once they ship.
  'roadmap-items.ts',
  // COLLABORATION panel slice 2 (board web-mtpzqrxl-z7jgbu): fetchHelpWantedItems
  // only LISTS via `gh issue list --label "help wanted"`, and isHelpWantedItem
  // is a pure label classifier — no assign, label, or comment write exists,
  // same class as roadmap-items.ts just above. The dashboard panel that will
  // render this list (with its assignee as claim state) is a separate, later
  // slice that will need its own marker once it ships.
  'help-wanted-items.ts',
  // COLLABORATION panel server-route slice (board web-mtpzqrxl-z7jgbu):
  // fetchCollaborationSnapshot only composes the two read-only LISTS above
  // behind one call (Promise.all of fetchRoadmapItems + fetchHelpWantedItems)
  // — no assign, label, or comment write of its own, same class as the two
  // data sources it combines. The dashboard panel (and any "my-claims"
  // filtering) that will render this snapshot is a separate, later slice
  // that will need its own marker once it ships.
  'collaboration.ts',
  // EPIC 0019 S4 routing console, the model (board web-mtrh1hn3-8x9f0z):
  // planRoutingConsole is a pure derivation over already-fetched milestones
  // and issues, and fetchOpenMilestones only GETs the open milestones through
  // taxonomy-seed.ts's page read (flagged with its seeder). No label, assign,
  // milestone or comment write exists here; the panel beside the board
  // (web/features/routing-console.ts) has its own entry below. fetchRoutingConsole only
  // composes that GET with issue-triage.ts's read-only fetchOpenIssues for
  // GET /api/routing-console (server/, already flagged by its bare marker).
  'routing-console.ts',
]);

/** Adapter files with no write/decide power of their own, so the coverage
 *  guard below leaves them unflagged rather than demanding every adapter
 *  carry a marker: `index.ts` is a pure re-export barrel, `clock.ts` is an
 *  injected system-clock reader, and `pacer.ts` only computes an advisory
 *  cadence suggestion (SELECT-only, no write) that `fly.ts` — already
 *  flagged — is free to use or ignore; the actual budget enforcement lives
 *  in the already-flagged flight-orchestration wiring, not here.
 *  `merge-conflict-context.ts` only runs read-only `git show :N:path`
 *  against the repo's own tracked blobs (sync-back rung-4 context
 *  gathering, docs/EVALUATION-2026-09-03-sync-conflict-taxonomy.md) — no
 *  write, no privacy surface like `usage-pool-scan.ts`'s operator-private
 *  reads, and no decision of its own; the escalation agent that will
 *  consume this context and decide/write a resolution is unbuilt follow-on
 *  work that will need its own marker once it ships. */
const BENIGN_ADAPTERS = new Set([
  'index.ts',
  'clock.ts',
  'pacer.ts',
  'merge-conflict-context.ts',
  // The sentences of a refused or failed landing. Text only, no git.
  'land-wording.ts',
]);

/** Flat `engine/src` files with no write/decide power of their own: static
 *  descriptors and config constants (`info.ts`, `config.ts`), a pure
 *  re-export barrel (`index.ts`), formatting over already-read/computed
 *  data (`inbox.ts`, `repo-map.ts`, `telemetry.ts`), pure arithmetic or
 *  lookup tables (`pace.ts`, `routing.ts`, `resilience.ts`), advisory-only
 *  audits and prompt text with no enforcement power (`prompt-position-audit.ts`,
 *  `ask.ts`, `prompt.ts`), pure NDJSON parsing (`stream.ts`), type/interface
 *  definitions only (`ports.ts`), and pure control-flow orchestration over
 *  already-flagged injected ports — the actual gate/revert/hibernate
 *  decisions live in `firing.ts` and `resilience.ts`, not here (`loop.ts`).
 *  `guard.ts`, `guard-hook.ts`, `auth.ts`, and `containment.ts` need no
 *  entry here either — they're already caught by the broad `guard`/`auth`/
 *  `containment` substring markers above. */
const BENIGN_ENGINE_SRC = new Set([
  // skill-record.ts: reads names out of the CLI's stream and hashes the
  // project's own SKILL.md for the record. It starts no skill, grants nothing
  // and writes nothing; a wrong edit makes a statistic wrong, never a flight.
  'skill-record.ts',
  // models.ts: a PURE descriptive catalogue of model ids/labels/notes plus
  // three total functions over strings — no I/O, no process, no decision
  // surface. It deliberately never gates: an id absent from it is passed
  // to the CLI unchanged (docs/MODELS.md, "the catalogue describes, it
  // never restricts"), so editing it cannot deny a capability, only change
  // what a picker OFFERS. The grant that actually bounds an agent stays in
  // config.ts's tool-grant constants, which the threat-model table renders
  // and `flight/pr-review.ts` flags.
  'models.ts',
  // model-vendor.ts: PURE string→publisher attribution beside models.ts,
  // with models.ts's own rule — it describes, it never restricts. No I/O,
  // no decision surface: an unrecognized model still flies, and the only
  // consequence of editing it is which organisation a provenance line
  // names. Getting it WRONG is a credit error, not a capability one, and
  // its test pins that an unknown id reports itself unknown.
  'model-vendor.ts',
  // provenance.ts: PURE formatting of the disclosure a public artifact
  // carries — one visible line, one HTML comment, one commit trailer, and
  // a profile chosen from the TARGET repo's own published policy text. No
  // I/O and no gh call: github-contribute.ts / github-pr-contribute.ts are
  // the flagged halves that actually file anything, and flight/gh-exec.ts
  // still owns every write. It cannot emit a Signed-off-by, and its test
  // pins that an unread policy fails toward LESS output, never more.
  'provenance.ts',
  // usage-pool.ts: PURE list-price parser over caller-supplied strings — no
  // filesystem, no process, no decision surface; its impure sibling
  // (adapters/usage-pool-scan.ts, which READS the operator's private
  // transcripts) is flagged in SECURITY_SENSITIVE_PATH_MARKERS instead.
  'usage-pool.ts',
  // lts-check.ts: PURE version-compare policy for the CONNECT popover's LTS
  // chip — no I/O, no command decisions; the real `gh api releases/latest`
  // call lives in apps/dashboard/src/connection/gh-lts.ts (dashboard side),
  // and alignment stays an operator action by epic-0006 design.
  'lts-check.ts',
  // github-identity-disclosure.ts: PURE string-template formatter for the
  // identity-law "Flown by AUTOPILOT" disclosure footer (STANDING 1/5,
  // board web-mtq07kf7-lylkor) — no I/O, no decision surface; it is
  // consumed BY the already-flagged github-contribute.ts and
  // github-pr-contribute.ts planners, which decide when and where the
  // footer is appended, the same impure-sibling-is-flagged-instead class
  // usage-pool.ts above is benign for.
  'github-identity-disclosure.ts',
  // diff-size-gate.ts: PURE changed-lines threshold math over caller-supplied
  // DiffFileStat[] (evaluateDiffSize/isMechanicalDiffPath) — no filesystem,
  // no process, no network. Its caller (firing.ts, already flagged by its own
  // exact-path marker below) is what turns a failing verdict into a real
  // revert decision; this module only computes the verdict.
  'diff-size-gate.ts',
  // test-changes.ts: PURE counting over a diff its caller hands in; it only words
  // a warning, and can neither pass nor fail a commit.
  'test-changes.ts',
  // commit-review.ts: the commit-time review (BACKLOG-999 C5) — prompt text,
  // reply parsing, and one call through an injected, tool-less ModelPort. It
  // is advisory by construction: its result only rides FiringRecord.review
  // and one flight-log line, it can never change the gate verdict or revert
  // anything, and a throwing reviewer becomes a recorded skip. WHEN it runs
  // is decided in firing.ts, and the process that makes the call is
  // adapters/claude-cli.ts — both already flagged by their own markers.
  'commit-review.ts',
  'info.ts',
  'index.ts',
  'inbox.ts',
  'pace.ts',
  // rate-limit.ts: pure reading of the CLI's own limit event and the arithmetic
  // of the wait. loop.ts, which acts on it, is flagged.
  'rate-limit.ts',
  'prompt-position-audit.ts',
  'repo-map.ts',
  'routing.ts',
  'config.ts',
  'ask.ts',
  'ports.ts',
  'loop.ts',
  'resilience.ts',
  'stream.ts',
  'prompt.ts',
  'telemetry.ts',
]);

/** `packages/mcp/src` files with no write/decide power of their own:
 *  `index.ts` is a pure re-export barrel and `info.ts` is a static
 *  capability descriptor (`mcpInfo()` returns a hardcoded `readOnly: true`
 *  record, no live transport). `control.ts` — the actual write/destructive
 *  MCP tool handlers — already carries its own `'mcp/src/control.ts'`
 *  marker above, so this census's only role is catching a FUTURE file in
 *  this directory. */
const BENIGN_MCP = new Set(['index.ts', 'info.ts']);

/** `packages/store/src` files with no write/decide power of their own (or
 *  write power too narrow/reversible to earn the destructive/decide class
 *  the five flagged files above it get): `index.ts` (pure re-export barrel),
 *  `types.ts` (type-only), `read.ts` / `read-events.ts` / `stats.ts` /
 *  `rank.ts` / `orient.ts` / `dora.ts` / `warm-sessions.ts` / `eval-gate.ts`
 *  (SELECT-only query/aggregation surfaces — `evaluatePromptVersionGate` is
 *  read-only analysis with no live caller wiring it into an automated
 *  decision yet). `maintenance.ts` (`vacuumStore`) and `search.ts` /
 *  `vector.ts` (index/deindex a project's own FTS5 search cache and vector
 *  table) do write, but the write is scoped to one project's own rebuildable
 *  cache with no destructive or cross-project effect — not the
 *  merge/delete-with-cascade/credential/process class this ritual targets. */
const BENIGN_STORE = new Set([
  'index.ts',
  'types.ts',
  'read.ts',
  'read-events.ts',
  'stats.ts',
  'rank.ts',
  'orient.ts',
  'dora.ts',
  'warm-sessions.ts',
  'eval-gate.ts',
  'maintenance.ts',
  'search.ts',
  'vector.ts',
]);

/** `packages/onboarding/src/backup` files with no write/decide power of
 *  their own: `guard.ts`, `secret-guard.ts`, and `size-guard.ts` already
 *  match the bare `'guard'` marker above so need no explicit allow-listing
 *  here, but are listed anyway for a reader's clarity on why the census
 *  passes without them. `refs.ts` is tag-name constants plus the read-only
 *  `isBackedUp` check (never mutates); `errors.ts` is thrown-error classes;
 *  `types.ts` is interfaces only. `ritual.ts` — the actual folder-lock
 *  write/decide sequence — already carries its own
 *  `'onboarding/src/backup/ritual.ts'` marker above. */
const BENIGN_ONBOARDING_BACKUP = new Set(['refs.ts', 'errors.ts', 'types.ts']);

/** `packages/onboarding/src/adapters` files with no write/decide power of
 *  their own: `fs-file-source.ts` and `fs-snapshot.ts` are both explicitly
 *  read-only (their own header comments state it) walks of the target tree
 *  feeding the index and gate detectors respectively; `ignore.ts` is a pure
 *  constant Set of directory names to skip; `sqlite-index-store.ts` writes
 *  SQLite too, but — like `store/src/search.ts`/`vector.ts` — the write is a
 *  rebuildable content-hash-keyed cache scoped to one project, not the
 *  destructive/decide class `git-backup.ts` and `sqlite-project-store.ts`
 *  above already carry their own markers for. */
const BENIGN_ONBOARDING_ADAPTERS = new Set([
  'fs-file-source.ts',
  'fs-snapshot.ts',
  'ignore.ts',
  'sqlite-index-store.ts',
]);

/** `packages/onboarding/src/gate` flat files with no write/decide power of
 *  their own: `snapshot.ts`'s own header comment states it is "100%
 *  synchronous and side-effect-free" and "CANNOT touch the repo" — a pure
 *  read-only view builder, the same read-only class `adapters/fs-snapshot.ts`
 *  above already stays unflagged for; `types.ts` is interfaces and constants
 *  only, carrying no write power of its own. `detect.ts` and `manifests.ts`
 *  are the two with real decide power here and both already carry their own
 *  marker, so the census below never needs to list them. `gate/detectors/`
 *  is a nested subdirectory swept separately (same split as `web/` vs
 *  `web/features/`). */
const BENIGN_ONBOARDING_GATE = new Set(['snapshot.ts', 'types.ts']);

/** `packages/onboarding/src/gate/detectors` files with no write/decide power
 *  of their own: `js.ts`, `python.ts`, `go.ts`, and `rust.ts` are the four
 *  with real decide power here and each already carries its own marker, so
 *  the census below never needs to list them. `index.ts` is a pure
 *  re-export barrel, the same carries-no-write-power class every other
 *  package's flat `index.ts` already stays unflagged for. */
const BENIGN_ONBOARDING_GATE_DETECTORS = new Set(['index.ts']);

/** `packages/onboarding/src/onboard` files with no write/decide power of
 *  their own: `onboard.ts` (the actual locks/registers/seeds orchestrator)
 *  and `soul.ts` (the starter-doctrine text `onboard.ts` writes verbatim)
 *  are the two with real power here and both already carry their own
 *  marker, so the census below never needs to list them. `types.ts` is
 *  interfaces only, the same carries-no-write-power class every other
 *  package's `types.ts` already stays unflagged for. `folder-triage.ts` and
 *  `detect-issues.ts` are both explicitly pure over a read-only
 *  `FsSnapshot` and never touch the folder they inspect (their own header
 *  comments state it) — advisory classification/duplicate-detection text
 *  only, not the gate/doctrine-deciding class above. `organize.ts` is the
 *  same pure-proposal class — its own header states it "never" performs an
 *  action, only suggests one for a human to review. `backlog.ts` is a pure
 *  filename-pattern/regex reader over the same read-only snapshot, plus an
 *  operator-declared-override parser — detection only, no write power.
 *  `task-id.ts` is a pure collision-proof id-string generator, the same
 *  no-write-power class `adapters/clock.ts`/`pacer.ts` already stay
 *  unflagged for. */
const BENIGN_ONBOARDING_ONBOARD = new Set([
  'types.ts',
  'folder-triage.ts',
  'detect-issues.ts',
  'organize.ts',
  'backlog.ts',
  'task-id.ts',
  // A name made from a folder's path, by hash. No I/O.
  'path-slug.ts',
]);

/** `packages/onboarding/src/index` files with no write/decide power of their
 *  own: `core.ts` is the pure content-hash index (its own header states "No
 *  I/O"), `model.ts` and `ports.ts` are interfaces/types only, `language.ts`
 *  is a pure extension→language lookup table, and `indexer.ts` orchestrates
 *  them plus the persistence port but never writes anything itself — every
 *  actual write it triggers lands in `adapters/sqlite-index-store.ts`'s
 *  `SqliteIndexStore`, already triaged benign (rebuildable content-hash-keyed
 *  cache, same class as `store/src/search.ts`/`vector.ts`) when the
 *  `adapters/` directory was censused. */
const BENIGN_ONBOARDING_INDEX = new Set([
  'core.ts',
  'indexer.ts',
  'language.ts',
  'model.ts',
  'ports.ts',
]);

/** Flat files directly under `packages/onboarding/src/` (not in a
 *  subdirectory): `index.ts` is a pure re-export barrel, the same
 *  carries-no-write-power class every other package's flat `index.ts`
 *  already stays unflagged for, and `info.ts` is a static capability
 *  descriptor (version string + step-name constants), the same
 *  no-write-power class `backup/types.ts`/`onboard/types.ts` stay unflagged
 *  for. */
const BENIGN_ONBOARDING_ROOT = new Set(['index.ts', 'info.ts']);

/** Flat files directly under `apps/dashboard/src/` (not in a subdirectory)
 *  with no write/decide power of their own: `fly.ts` and `gate-commands.ts`
 *  are the two with real power here and both already carry their own
 *  marker, so the census below never needs to list them. Every other flat
 *  file is either a pure re-export barrel / utility, or an operator-typed
 *  CLI entry point (`pnpm dashboard:reset`/`:restore`/`:demo`/`:flight`) —
 *  none of these run automatically inside CI-on-a-PR or an unattended
 *  autopilot flight loop the way the already-flagged engine/adapters files
 *  do; a human explicitly invokes them and directly observes the result,
 *  the same own-action exemption `scripts/github/setup-branch-protection.mjs`
 *  already gets. */
const BENIGN_DASHBOARD_SRC = new Set([
  // Pure command-string builder plus a fire-and-forget `spawn` of the OS's
  // own browser-opener against a loopback URL we constructed ourselves,
  // never user/PR input.
  'browser.ts',
  // `pnpm dashboard:demo` — operator-typed, seeds the LOCAL sample fleet.
  'demo.ts',
  // Playwright's E2E `webServer` entries: they boot the ALREADY-FLAGGED
  // real server (server.ts) with a hand-built or empty fleet for
  // deterministic test content — no security logic of their own.
  'e2e-server-populated.ts',
  'e2e-server.ts',
  // `pnpm dashboard:flight` — a SCRIPTED demo flight (explicitly "no model
  // runs"), distinct from the real orchestrator `fly.ts`, which is flagged.
  'flight.ts',
  // Pure re-export barrel, same class as adapters/index.ts and
  // engine/src/index.ts above.
  'index.ts',
  // Static version constants, no I/O.
  'info.ts',
  // Pure path-equality helper (case-insensitive on win32).
  'paths.ts',
  // Pure health-check poller (injectable fetch/clock/sleep) — decides
  // nothing about the gate or a merge, only when a browser tab opens.
  'ready.ts',
  // `pnpm dashboard:reset`/`:restore` — operator-typed, single-shot local
  // store maintenance; never invoked by CI or a live flight.
  'reset-cli.ts',
  'reset.ts',
  'restore-cli.ts',
  'restore.ts',
]);

/** `ask/` files with no write/decide power of their own: `architect-proposal.ts`
 *  (the one file this directory has ever needed to flag) already carries its
 *  own marker, so the census below only needs to triage its sibling. */
const BENIGN_ASK = new Set([
  // Orchestrates retrieval + the grounded model call and, under the
  // ARCHITECT persona, lifts a proposal out of the answer via the
  // already-flagged parseArchitectProposal — but it neither computes the
  // trusted `safety` tier (architect-proposal.ts's CONTROL_TOOL_SAFETY
  // lookup does) nor executes anything. Widening or dropping the
  // `persona !== 'architect'` check here could attach a proposal to the
  // wrong persona's answer, but the action card + confirm-gated execute
  // endpoint (flight/control-execute.ts, already flagged) still require an
  // explicit operator click before any write/destructive tool runs, so no
  // path here can execute unconfirmed.
  'service.ts',
]);

/** `read/` files with no write/decide power of their own: `mutate.ts` (the one
 *  file this directory has ever needed to flag) already carries its own
 *  marker, so the census below only needs to triage its siblings — every one
 *  of which documents itself, in its own file header, as read-only/pure. */
const BENIGN_READ = new Set([
  // THE FLEET REPORT (2026-09-25): pure summaries over firing rows, and the
  // read-only SELECTs that feed them. Neither writes nor decides anything.
  'fleet-report.ts',
  'fleet-report-source.ts',
  // Epic 0036 (GitHub #21 slice S1): a pure merge of the registry's running
  // flights' engine/backend into the fleet view's project cards, so a lane
  // card can name its engine. No I/O, no store write, and it decides nothing
  // a flight does: the chip is display-only.
  'lane-engines.ts',
  // Read-only facts for the what's-new message: the CHANGELOG section, the
  // round, GitHub counts via `gh api` GETs, CI via the cached run list. It
  // writes nothing and decides nothing.
  'whats-new.ts',
  // The benchmark page's data: SELECTs over metrics, firing events and the
  // scoreboard's routing events, on a read-only connection. No writes.
  'benchmark.ts',
  // The Versions screen's timeline (ap-mui2h3s1-1): MYTH/LEGACY tags and the
  // flight log since LEGACY, read with `git log`, and the diff between two
  // versions, read with plumbing `git diff-tree`. It restores nothing; the
  // additive restore is a later slice that will need its own marker.
  'versions.ts',
  // D4 pipeline view read-models (epic 0015): pure graph/geometry/selection
  // derivations over stored firing records — no store writes, no I/O of
  // their own (verified: no writeFileSync/INSERT/UPDATE/DELETE).
  'pipeline-canvas.ts',
  'pipeline-tree.ts',
  'pipeline-spans.ts',
  'pipeline-graph.ts',
  'pipeline-layout.ts',
  'pipeline-selection.ts',
  // "pure read-model derivations" over a project's flight log (module
  // header) — cost-spike/death-cluster/gate-fail-streak threshold checks,
  // no I/O of its own.
  'anomalies.ts',
  // Pure selection logic over an already-fetched snapshot list for the
  // operator-typed `dashboard:restore` CLI (already-benign restore.ts) —
  // no filesystem access, no store write.
  'backups.ts',
  // Resolves the store's file PATH from an env var/cwd default — never
  // opens or writes the file itself.
  'config.ts',
  // "The Fleet read-model — pure transforms ... No I/O here" (module
  // header): the DB gather lives in source.ts, this stays deterministic.
  'fleet.ts',
  // Reads only the trailing 64KB of a flight's log file, bounded, with a
  // missing file yielding an honest empty tail — no write path.
  'flightlog.ts',
  // The nine persisted-event parsers split out of source.ts (SHELL DECOMP
  // 5/5) — each takes already-fetched `events` rows for one type and
  // JSON.parses/validates them into a typed array; defensive by convention
  // (a malformed payload is skipped, never thrown), no store writes, no I/O
  // of its own.
  'persisted-events.ts',
  // "each function here opens its own store handle on demand and degrades
  // to an honest empty/null result on any failure, the same read-only
  // contract as the rest of read/" (module header).
  'project-detail.ts',
  // "Pure and proposal-only: nothing here mutates the store: a caller ...
  // decides what to do with the candidates" (module header) — proposes
  // board-task-done candidates by title/commit token overlap, never writes.
  'reconcile.ts',
  // Read-only: every task's lifetime firings/cost for one project, keyed by
  // task id (the 🍀 fit scorer's history signal, issue #44). Opens the store
  // readonly like project-detail.ts's search read and degrades to an empty
  // map; it decides nothing and writes nothing.
  'task-economics.ts',
  // "All SQLite access is confined here so read/fleet.ts stays pure ...
  // the read-only dashboard must never crash the way in" (module header) —
  // the `/api/state` gather seam; degrades to empty/partial on failure.
  'source.ts',
]);

/** `shared/` files with no write/decide power of their own — every file in
 *  this directory carries the identical module-header convention: "Pure
 *  logic shared by the server read-model ... and the hand-authored client
 *  bundle ... embeds this module's real compiled source into the generated
 *  `/app.js` text via `.toString()`". That splicing scheme is itself the
 *  guarantee: a `.toString()`-embedded function body runs standalone in the
 *  browser under a CSP `self`-only policy, so it can import no Node builtin
 *  (`fs`, `child_process`, `gh`) and therefore can perform no I/O or write —
 *  the same architectural constraint the `read/` files self-document one at
 *  a time, enforced here directory-wide by the embedding mechanism itself. */
const BENIGN_SHARED = new Set([
  // Formats the DETECTED BACKLOG panel's reconciliation-candidate line —
  // read `read/reconcile.ts`'s already-benign candidates, never writes.
  'backlog-match.ts',
  // Derives a firing's pronounceable callsign suffix from a hash of its
  // number — pure string/number math, no I/O.
  'callsign.ts',
  // Collapses a flat activity-file list into the flight map's tree nodes —
  // pure array/string transforms over an already-fetched list.
  'file-nodes.ts',
  // Resolves a finished flight's headline (task title → commit subject →
  // item → kind) — pure string fallback chain, no I/O.
  'flight-summary.ts',
  // Already flagged false by its own explicit test above ("only formats
  // activity for the UI, no gate/revert concern of its own") — listed here
  // too so the census does not re-litigate it.
  'live-firing.ts',
  // Classifies/phrases a single activity entry for the narrator line — pure
  // classification logic, no I/O.
  'narrator.ts',
  // Collapses consecutive same-model/same-tokens activity entries into a
  // turn count — pure array-collapsing loop, no I/O.
  'turns.ts',
]);

/** `assets/` files with no write/decide power of their own — every file here
 *  is a leaf data/encoding module (brand hex constants, vendored base64 font
 *  binaries, hand-rolled PNG/ICO chunk framing, the goggles mark's numeric
 *  geometry) with no filesystem, network, or child-process access anywhere in
 *  the directory — confirmed by grepping the whole directory for
 *  readFile/writeFile/fetch/exec/spawn/child_process/require and finding
 *  nothing. None of it runs at PR-review or merge time; it only feeds the
 *  already-reviewed client-bundle build. */
const BENIGN_ASSETS = new Set([
  // The dark-theme brand hex trio — standalone leaf, no imports.
  'brand-colors.ts',
  // Raster favicon/app-icon pipeline built from goggles-geometry.ts's shape
  // and brand-colors.ts's hex trio via the already-benign png.ts encoder.
  'brandmark.ts',
  // Vendored, generated base64 font binaries (Google Fonts latin subset) —
  // "do not hand-edit" (module header); pure data, no logic at all.
  'font-data.ts',
  // `@font-face` declarations pointing at font-data.ts's self-hosted
  // `/fonts/*.woff2` — no fetch of its own, CSP stays `default-src 'self'`.
  'fonts.ts',
  // The goggles mark's shape: four path strings and a canvas size.
  'goggles-geometry.ts',
  // Vector SVG mark built from goggles-geometry.ts's shape and
  // brand-colors.ts's hex trio — string templating only.
  'goggles-mark.ts',
  // Turns those path strings into points for the raster — pure arithmetic.
  'path-polygon.ts',
  // Hand-rolled PNG/ICO chunk framing + CRC-32 over Node's built-in zlib
  // deflate — pure encoding math, no dependency, no I/O.
  'png.ts',
]);

/** `connection/` files: every one already matches the bare `'connection'`
 *  substring marker above, so none needs its own entry here — this census
 *  exists to keep that guaranteed the moment a future file lands (e.g. if
 *  the marker were ever narrowed to `'connection/'`), the same
 *  forward-looking guarantee every other directory census gives. Confirmed
 *  by grepping the whole directory: `cli-probe.ts` builds the injectable
 *  `execFile`-based exec primitive shared by the already-flagged
 *  connection/PR-review write paths, `gh-probe.ts` and `gh-lts.ts` only ever
 *  run read-only `gh --version`/`gh auth status`/`gh api .../releases/latest`
 *  checks, and `config.ts`/`login.ts`/`service.ts`/`verify.ts` already carry
 *  their own credential-handling reasons to flag.
 */
const BENIGN_CONNECTION = new Set<string>([]);

/** `control/` files: every one already matches the bare `'control/'`
 *  substring marker above, so none needs its own entry here — this census
 *  exists to keep that guaranteed the moment a future file lands, the same
 *  forward-looking guarantee every other directory census gives. Confirmed
 *  by reading the whole directory: `control.ts` spawns/kills the dashboard
 *  process itself, `cli.ts` is the process entrypoint that wires it,
 *  `state.ts`/`types.ts` (de)serialize its pid/port run record,
 *  `watchdog.ts`/`flight-watchdog.ts`/`fleet-watchdog.ts`/`land-watchdog.ts`/
 *  `boot-reconcile.ts` all decide WHEN to spawn, revive, or reconcile a
 *  flight or the server itself, and `ci-status.ts`/`gh-doctor.ts`/
 *  `maintenance-sweep.ts` are read-only `gh`-backed reports that already sit
 *  in the same directory as that write/decide power.
 */
const BENIGN_CONTROL = new Set<string>([]);

/** `github/` files: every one already matches the `'src/github/'` marker
 *  above, so none needs its own entry here — this census exists to keep
 *  that guaranteed the moment a future file lands, the same forward-looking
 *  guarantee every other directory census gives. Confirmed by reading the
 *  whole directory: `execute.ts`, `issue-execute.ts`, and `pr-execute.ts`
 *  are the dashboard-side EXECUTE layer that spawns `gh repo create --push`
 *  / `git push`, `gh issue create`, and fork + push + `gh pr create`
 *  against the operator's OWN GitHub — the run-the-planned-write class the
 *  marker was added for.
 */
const BENIGN_GITHUB = new Set<string>([]);

/** `landing/` files: every one already matches the `'landing/'` marker above,
 *  so none needs its own entry here — this census exists to keep that
 *  guaranteed the moment a future file lands, the same forward-looking
 *  guarantee every other directory census gives. Confirmed by reading the
 *  whole directory: `execute.ts` gate-then-merges the CSRF-guarded landing
 *  action, `self-restart.ts` is the process-swap half that rebuilds and
 *  respawns a self-hosted dashboard after that merge, and `overlap.ts`
 *  detects a sibling flight branch's unlanded commits touching the same
 *  files or lines THIS landing is about to bring into `base` — advisory
 *  detection that feeds the same landing decision, sitting in the directory
 *  the marker already covers.
 */
const BENIGN_LANDING = new Set<string>([]);

/** `release/` files: the sole file already matches the `'release/'` marker
 *  above, so it needs no entry here — this census exists to keep that
 *  guaranteed the moment a future file lands, the same forward-looking
 *  guarantee every other directory census gives. Confirmed by reading the
 *  directory: `execute.ts` writes `package.json` + `CHANGELOG.md`, runs
 *  `git commit --signoff` + `git tag`, and — opted into via `ghRelease` —
 *  pushes that tag and runs `gh release create` against the operator's own
 *  GitHub remote, the same real-write class `landing/execute.ts` and
 *  `github/execute.ts` already earned their markers for.
 */
const BENIGN_RELEASE = new Set<string>([]);

/** `server/` files: every one already matches the bare `'server'` marker
 *  above, so none needs its own entry here — this census exists to keep that
 *  guaranteed the moment a future file lands, the same forward-looking
 *  guarantee every other directory census gives. Confirmed by reading the
 *  whole directory: `server.ts`/`main.ts` boot the HTTP server and wire its
 *  router, `routes.ts` renders the shell and serves the minified client
 *  bundle `client-bundle.ts` builds, `security.ts` implements the CSP and
 *  DNS-rebind guard, `ask.ts` and `github-execute.ts` are CSRF-guarded write
 *  endpoints (the latter runs `gh`/`git` write commands against the
 *  operator's own GitHub), `gh-connection.ts` and `pool-client.ts` are their
 *  read/browse and pool-claim counterparts, `rate-limit.ts` bounds
 *  quota-spending endpoints, `browse-folder.ts` reveals filesystem paths to
 *  the client, `self-onboard.ts` registers a project on boot, and
 *  `http-util.ts` is the shared request/response plumbing every handler
 *  above runs through.
 */
const BENIGN_SERVER = new Set<string>([]);

/** `inbox/` files: its lone file, `add.ts`, already matches the new
 *  `'inbox/add.ts'` marker below, so none needs its own entry here — this
 *  census exists to keep that guaranteed the moment a future file lands, the
 *  same forward-looking guarantee every other directory census gives.
 *  Confirmed by reading the whole directory: `add.ts` is the ONLY way an
 *  operator-facing HTTP request can drop a file into a project's `INBOX/`
 *  folder — the exact folder `flight/inbox-triage.ts` (already flagged) mints
 *  a `'queued'` board task from with NO approval gate, by design, because the
 *  operator is trusted to have authored the note. `add.ts` is the write half
 *  of that trust: a PR that widened its path handling (e.g. let `projectId`
 *  or `message` escape the project's own `root_path`) would let arbitrary
 *  written content ride the same no-approval-gate path straight to an
 *  unattended board task.
 */
const BENIGN_INBOX = new Set<string>([]);

/** `web/` files (the flat 58 directly under it — `web/features/` is a
 *  separate, not-yet-censused subdirectory): this is the client-bundle
 *  splice source, spliced verbatim into the generated `/app.js` the
 *  operator's OWN browser runs. Confirmed by reading every file plus
 *  grepping the whole directory for `innerHTML`/`outerHTML`/
 *  `insertAdjacentHTML`/`eval`/`document.write`: zero hits. `shell.ts`'s own
 *  header states it builds the DOM via `createElement`/`textContent` only,
 *  and the one interpolated dynamic value (`renderShell`'s `data-project`
 *  attribute) runs through `shell-html.ts`'s centralized `escapeAttr`. None
 *  of these files call `gh`, touch the filesystem, or decide a merge/gate
 *  outcome — every gh-planning/execute surface they front-end for
 *  (github-sync, PR review, issue triage, pool-client claim, LANDING,
 *  RELEASE, report-from-here) already carries its own marker outside
 *  `web/`, and this census exists to keep that guaranteed the moment a
 *  future `web/` file starts building HTML from untrusted content instead
 *  of pure display math. */
const BENIGN_WEB = new Set([
  // The what's-new chunk: builds its dialog with createElement/textContent
  // only (changelog text is never parsed as markup — pinned by
  // whats-new-client.test.ts) and writes only its own localStorage keys.
  'whats-new.ts',
  // The benchmark page: its document interpolates only the asset hash, and
  // its chunk draws with createElement/textContent only (model names never
  // parsed as markup — pinned by benchmark-client.test.ts). Writes nothing.
  'benchmark-page.ts',
  // Pure label-fitting text math for the pipeline canvas (2026-09-18): no
  // HTML, no I/O — pipeline-svg.ts escapes what it emits, this only decides
  // where a path label is cut and which part is the leaf.
  'pipeline-label.ts',
  // ADR 0012's English placement (2026-09-26): scans our own chunk text for
  // quoted key literals and emits the STRINGS.en heads as JSON.stringify'd
  // data — no HTML, no I/O, only our own bundled strings.
  'english-heads.ts',
  // Pure label/item/confirm/result text for the KEEPER Discussions triage
  // panel (epic 0007 S8): no HTML building, no I/O — the same class as
  // issue-triage-panel.ts; the execute route lives under the flagged server.
  'discussions-triage-panel.ts',
  // Pure spec<->steps transforms for the flight plan editor (epic 0021 slice 3):
  // no HTML, no I/O. The server-side validator that gates what gets STORED
  // carries its own marker; this only shapes the form the operator edits.
  'plan-editor.ts',
  // Pure icon/label/tooltip/badge text math for narrator, activity, anomaly,
  // gate/backup fact, console, docs, decision, flight-map, publicity, and
  // status chips — no HTML building, no I/O.
  'activity-icon.ts',
  'activity-log.ts',
  'anomaly.ts',
  'card-facts.ts',
  'console-panel.ts',
  'decision-item.ts',
  'docs-panel.ts',
  'flight-log-rows.ts',
  'flight-map.ts',
  'flight-summary-panel.ts',
  'fly-hint.ts',
  'publicity-panel.ts',
  // icons.ts (epic 0025): pure vendored icon data + a markup printer that
  // escapes every attribute value; decides nothing, fetches nothing.
  'icons.ts',
  'status-pill.ts',
  'stat-tiles.ts',
  'tour.ts',
  // onboarding.ts (epic 0032): the ladder's pure model — a step table and
  // one derivation from a signals snapshot to which steps are done. Builds
  // no markup, reads no DOM, performs no I/O; the same 'fixed doctrine, not
  // a live fact' shape as tour.ts's TOUR_STEPS. Its client half is censused
  // under web/features/ below, and every write it can reach goes through the
  // already-flagged /api/onboarding/sample route.
  'onboarding.ts',
  // Pure CONTRIBUTOR_STANDING_TIERS data + one-line summary formatter, ported
  // verbatim from `.github/CONTRIBUTOR-STANDING.md` — no HTML building, no
  // I/O, the same "fixed doctrine, not a live fact" shape `tour.ts`'s
  // TOUR_STEPS already establishes.
  'contributor-standing-panel.ts',
  // Pure APG tabs markup (attr-escaped literals, no untrusted HTML), the
  // pure roving-focus model, and pure location.hash tab-routing math (epic
  // 0015 D2.13) — DOM-free, no I/O, not yet spliced into the served bundle.
  'tab-route.ts',
  'tabs.ts',
  // Pure location.search view-state math for the tasks screen (epic 0026
  // slice 2): parse/write a grouping and filters, match and group task
  // entries — DOM-free, no HTML, no I/O; shell.ts splices it in via
  // .toString() for the Tasks card's view header.
  'task-view.ts',
  // Pure bulk-action planning for the tasks screen's selection (epic 0026
  // slice 4): which selected rows an action reaches and the request each
  // row's OWN button already posts — no new write path, no fetch, no DOM,
  // no HTML. features/subject-nav.ts splices it in via .toString() for the
  // command palette's bulk actions.
  'task-bulk.ts',
  // Pure geometry/percent/bucketing math for gauges, sparklines, the
  // heatmap, timeline, office map, and tooltip positioning — no dynamic
  // text, no I/O.
  'drag-reorder.ts',
  'flight-progress.ts',
  // flight-result.ts: picks a string key and the newest firing out of fetched
  // data; features/fly.ts writes the line as text, never as markup.
  'flight-result.ts',
  'gauge.ts',
  'heatmap.ts',
  'lang-bar.ts',
  'live-progress.ts',
  'office-map.ts',
  'replay-nav.ts',
  'spark-charts.ts',
  'sparkline.ts',
  'timeline-strip.ts',
  'tip-position.ts',
  // Confirm-dialog / result-text formatting that mirrors an
  // already-flagged execute surface elsewhere — the display-only class
  // `flight/pr-review*`'s own marker comment already excludes.
  'backlog-panel.ts',
  'card-actions.ts',
  'connect-panel.ts',
  'issue-triage-panel.ts',
  'landing-panel.ts',
  'pool-client-panel.ts',
  'pr-review-panel.ts',
  'release-panel.ts',
  'report-panel.ts',
  // Pure JSON.stringify diff-signature math shared by several panels — no
  // HTML, no I/O.
  'card-sections.ts',
  'detail-sections.ts',
  'fleet-view.ts',
  // Pure parsing/classification/dedupe math over already-fetched data — no
  // HTML building, no gh, no writes.
  'ask-stream.ts',
  'coordination-panel.ts',
  'diff-view.ts',
  'evaluation-trend.ts',
  'flight-debrief.ts',
  'flight-metrics.ts',
  'flights.ts',
  'markdown.ts',
  // mirror-pass-panel.ts: pure MIRROR PASS finding-to-line formatting over
  // the server's four already-flagged read-only preview endpoints
  // (`flight/mirror-pass.ts` + `flight/mirror-pass-execute.ts`) — no HTML
  // building, no fetch, no writes, preview-only (the mutating execute path
  // is a separate, unwired VERDICT slice).
  'mirror-pass-panel.ts',
  'notifications.ts',
  'operator-actions.ts',
  'phase-rail.ts',
  'search-history.ts',
  'task-queue.ts',
  // Right-click report-from-here capture math (epic 0015): pure duck-typed
  // helpers — region resolution via closest(), an immutable console-error
  // ring buffer, a bounded JSON-safe DOM snapshot, a computed-CSS allowlist
  // read, and a PLAIN-TEXT formatter for the report description box. No
  // HTML building, no fetch, no writes — the capture only ever rides the
  // operator-previewed report flow whose execute path is already flagged
  // under 'flight/report-from-here'.
  'report-capture.ts',
  // The client-bundle assembler and its structural leaves: `shell.ts`
  // builds DOM via createElement/textContent (never innerHTML) and escapes
  // its one dynamic attribute via `shell-html.ts`'s `escapeAttr`;
  // `chunks.ts` is a static chunk-name-to-module map; `layout-css.ts` is
  // static CSS text with zero dynamic interpolation; `format.ts` is pure
  // number/date formatting; `be-right-back.ts` is pure threshold math for
  // the offline overlay.
  'be-right-back.ts',
  'chunks.ts',
  'format.ts',
  'layout-css.ts',
  'shell-html.ts',
  'shell.ts',
  // A trimmed vendor copy of `qrcode-generator` (MIT) — pure matrix math
  // (Reed-Solomon over GF(256), mask-pattern scoring, module placement), no
  // HTML building, no I/O, no gh, no fetch. Spliced verbatim into
  // `foundation.ts`'s output as `${QRCODE_LIB_JS}` (the same bare-identifier
  // shape `office-map.ts`'s OFFICE_W/OFFICE_H already use); the trim's
  // behavioral equivalence to the real upstream package is a devDependency
  // cross-check in `test/web/qrcode-lib.test.ts`, not a hand-audit here.
  'qrcode-lib.ts',
  // contributor-issue-list-panel.ts: pure tier→badge label formatting for
  // the CONTRIBUTOR JOURNEY slice 1/4 issue list (board web-mtt3hery-l8v0lf)
  // — same "unrecognized value echoes back verbatim" shape as
  // `poolClaimDecisionLabel`, no HTML building, no I/O. The same class as
  // the other pure icon/label/badge text-math files above.
  'contributor-issue-list-panel.ts',
  // collaboration-panel.ts: pure claim-state label formatting + the
  // "my-claims" login-membership predicate for the COLLABORATION panel
  // (board web-mtpzqrxl-z7jgbu) — no HTML building, no I/O, the same class
  // as the other pure icon/label/badge text-math files above.
  'collaboration-panel.ts',
  // routing-console-panel.ts: pure progress-line and issue-list text for the
  // routing console (epic 0019 S4) — no HTML building, no I/O, the same
  // class as collaboration-panel.ts above.
  'routing-console-panel.ts',
  // versions-panel.ts: pure row math for the VERSIONS panel (board
  // ap-mui2h3s1-1 slice 4) — flattens an already-fetched MYTH/LEGACY/flight
  // timeline newest first and picks each row's older neighbour to diff
  // against. No HTML building, no I/O; features/versions.ts splices it in via
  // .toString().
  'versions-panel.ts',
]);

/** `web/features/` files (epic 0002 "shell decomposition") — each is a
 *  bundle-composing assembler `web/shell.ts`'s `clientJs()` calls directly or
 *  through `featureModulesJs()`/`discoverFeatureModules('web/features')`, so
 *  its RETURN VALUE, not its compiled source, lands in the served `/app.js`
 *  text. Confirmed by grepping the whole directory for `innerHTML`/
 *  `outerHTML`/`insertAdjacentHTML`/`eval`/`document.write` (only three
 *  comment mentions in `search.ts` reassuring the reader those are NOT used)
 *  and for any Node built-in (`fs`, `child_process`, `node:*`) or `exec(`/
 *  `spawn(`/`readFileSync`/`writeFileSync` (the one `exec(` hit, in
 *  `search.ts`, is `RegExp.prototype.exec` over already-fetched text, not
 *  `child_process`): zero I/O of any kind anywhere in the directory, the same
 *  architectural guarantee `web/`'s own census establishes one level up. */
const BENIGN_WEB_FEATURES = new Set([
  // Two notes on the Fly bar: how the last flight ended, and that the dollars
  // are no bill on a subscription. Text only, no request.
  'fly-notes.ts',
  // PREPARE: sends a draft to this computer's own check and shows the answer, the
  // other project's rules and its issues as textContent. The route that reads
  // them, server/contribution-route.ts, is flagged.
  'prepare.ts',
  // Plays or shows a made file and posts "keep" or "try again" to this computer.
  // Which files exist at all is decided by flight/shelf.ts, which is flagged.
  'shelf.ts',
  // One line of text from GET /api/usage-limit, set as textContent; no write.
  'usage-limit.ts',
  // Confirm-gated panel clients whose own `POST .../execute` (or, for
  // connect.ts/fly.ts, their write action) targets a server endpoint this
  // census already flags under a directory or `flight/*` marker — the panel
  // only builds the request body and renders the response text; parsing,
  // validating, and running the actual write lives entirely server-side.
  // connect.ts: POST /api/connection, /api/connection/login,
  // /api/connection/gh-lts, /api/github-issue/execute — the credential store
  // and gh-issue write live under the already-flagged `connection` and
  // `src/github/` markers.
  'connect.ts',
  // fly.ts: POST /api/fly, /api/fly/stop, /api/fly/pause — routed to the
  // already-flagged flight/flight-api.ts and apps/dashboard/src/fly.ts;
  // already directly tested unflagged above (the Fly-bar UI client test).
  'fly.ts',
  // issue-triage.ts: POST /api/issue-triage/execute — already-flagged
  // `flight/issue-triage`.
  'issue-triage.ts',
  // discussions-triage.ts: POST /api/discussions-triage/execute — same
  // confirm-gated preview+execute shape as issue-triage.ts; the write lives
  // under the flagged server route and the flight/discussions-triage marker.
  'discussions-triage.ts',
  // landing.ts: POST /api/landing/execute — already-flagged `landing/`.
  'landing.ts',
  // pool-client.ts: POST /api/pool-client/execute and /api/fly —
  // already-flagged `flight/pool-client-execute.ts` and
  // `flight/flight-api.ts`.
  'pool-client.ts',
  // pr-review.ts: POST /api/pr-review/execute — already-flagged
  // `flight/pr-review`.
  'pr-review.ts',
  // release.ts: POST /api/release/execute — already-flagged `release/`.
  'release.ts',
  // report-menu.ts: the single right-click "📮 Report from here" menu +
  // dialog (REPORT UNIFICATION 1/2 + 2/2, epic 0015, superseding the eight
  // always-open per-region `report.ts` panels this file used to also list
  // here) — POSTs to /api/report-from-here and /api/report-from-here/execute,
  // already flagged under `flight/report-from-here`.
  'report-menu.ts',
  // snackbar.ts: a transient message surface — appends text nodes to its own
  // host, no HTML from content, no fetch of its own (epic 0031).
  'snackbar.ts',
  // search.ts: POST /api/control/execute and /api/ask/stream —
  // already-flagged `flight/control-execute` and `server`.
  'search.ts',
  // Pure display panels: GET-only (or no fetch at all) — read an
  // already-fetched fleet-state snapshot or hit a read-only GET endpoint and
  // render it, no execute action of their own.
  'activity-heatmap.ts',
  'activity.ts',
  'backlog.ts',
  // ci-status.ts: GET /api/ci-status only, no execute pair — renders each
  // workflow's name/detail as chip textContent (el()'s textContent
  // assignment, never innerHTML), the same read-only shape backlog.ts and
  // contributor-standing.ts already stay unflagged for.
  'ci-status.ts',
  'contributor-standing.ts',
  // subject-nav.ts (epic 0021 app shell): toggles `<body data-subject>` and
  // the nav's aria state from clicks, the URL hash and localStorage. Its one
  // fetch is the command palette's bulk actions on the tasks board's
  // selection (epic 0026 slice 4): POST /api/task/status and
  // /api/task/delete, the requests each row's own button already sends from
  // shell.ts, planned by web/task-bulk.ts — no endpoint of its own, delete
  // confirm-gated, labels and snacks from STRINGS via textContent.
  'subject-nav.ts',
  // prefs.ts (epic 0029 slice 1): no fetch at all — reads/writes one
  // localStorage key and toggles data attributes on <html>; never writes
  // anywhere but the DOM.
  'popovers.ts',
  'prefs.ts',
  // ask-sheet.ts (epic 0026 slice 3): no fetch at all — moves the existing
  // search/ask section into a sheet and back, toggles aria/data attributes
  // and a sessionStorage flag; never writes anywhere but the DOM.
  'ask-sheet.ts',
  // busy.ts (2026-09-13, the ritual scrim): ritualFetch is a drop-in wrapper
  // around the caller's own fetch — every URL, method and body is the
  // already-flagged EXECUTE panel's; this file adds no endpoint and builds its
  // DOM from STRINGS and the landing job's step labels, never from untrusted
  // content.
  'busy.ts',
  'coordination.ts',
  'docs-viewer.ts',
  'evolution.ts',
  'firing-timeline.ts',
  // firing-timeline-state.ts (board ap-muo35gze-1): seven empty state maps
  // and a guarded call into firing-timeline.ts's renderer — no fetch, no DOM.
  'firing-timeline-state.ts',
  'flight-console.ts',
  'flight-summary.ts',
  // foundation.ts: GET /api/donations only — read-only, no execute pair (a
  // copy-to-clipboard button is a client-local no-op, never a write). Same
  // shape as publicity.ts below.
  'foundation.ts',
  // contributor-issue-list.ts: GET /api/contributor-issues only — read-only,
  // no execute pair (claiming an issue is slice 2's separate /claim
  // walkthrough). Renders each gh-returned issue url via `setAttribute`
  // with target="_blank"/rel="noopener noreferrer", the same unvalidated
  // gh-URL-as-href pattern pool-client.ts's issue link below already uses.
  'contributor-issue-list.ts',
  // collaboration.ts: GET /api/collaboration only — read-only, no execute
  // pair (claiming an issue happens on GitHub itself, same as the
  // contributor-issue-list.ts /claim walkthrough above). Renders each
  // gh-returned issue url via `setAttribute` with
  // target="_blank"/rel="noopener noreferrer", the same unvalidated
  // gh-URL-as-href pattern contributor-issue-list.ts already uses; the
  // viewer login for its "my-claims" filter rides the already-flagged
  // socialIdentity() resolver, not a fetch of its own.
  'collaboration.ts',
  // routing-console.ts (epic 0019 S4): GET /api/routing-console only —
  // read-only, no execute pair. Milestone titles, label names, logins and
  // issue numbers all render as textContent via el(); its one href is a
  // milestone's gh-returned page link via `setAttribute` with
  // target="_blank"/rel="noopener noreferrer", already narrowed server-side
  // to https:// (flight/routing-console.ts's httpsUrl).
  'routing-console.ts',
  // locale-data.ts: no fetch, no I/O — the non-English half of the
  // build-time STRINGS table (board ap-mtk2tgvh-0's BUNDLE DIET),
  // Object.assign'd into core's already-benign locale.ts data.
  'locale-data.ts',
  'locale.ts',
  'metrics.ts',
  // mirror-pass.ts: GET-only fetch of the four already-flagged
  // `flight/mirror-pass*` preview endpoints, folded via the already-flagged
  // `mirror-pass-panel.ts` and rendered read-only — no execute button, the
  // mutating path is a separate, unwired VERDICT slice.
  'mirror-pass.ts',
  'notifications.ts',
  'office-map.ts',
  // onboarding.ts (epic 0032): the ladder panel. createElement/textContent
  // only (zero innerHTML, icons via createElementNS from spliced shape data),
  // and its single fetch targets POST /api/onboarding/sample — a POST-only,
  // CSRF-guarded, rate-limited route whose planner (flight/sample-project.ts)
  // is itself censused. Every other action clicks a control already on the
  // page rather than reaching an endpoint of its own.
  'onboarding.ts',
  'process-health.ts',
  'publicity.ts',
  'round-panel.ts',
  'switcher.ts',
  'tour.ts',
  // versions.ts (board ap-mui2h3s1-1 slice 4): GET /api/versions and
  // /api/versions/diff only — read-only, no execute pair (the one-click
  // additive restore is a later slice). createElement/textContent only
  // (zero innerHTML); commit subjects and paths render as el() text, and the
  // diff query's shas come from the server's own timeline response.
  'versions.ts',
  // report-menu.ts: the right-click context menu + the ONE report dialog
  // (epic-0015 directive 09-02) — createElement/textContent only (zero
  // innerHTML), and its two fetches target /api/report-from-here and its
  // execute, both already flagged under 'flight/report-from-here' with the
  // preview-then-confirm contract enforced server-side; the same
  // panel-fronting-a-flagged-EXECUTE class report.ts above is benign for.
  'report-menu.ts',
  // report-capture-client.ts: the live contextmenu/console.error wiring for
  // right-click report-from-here — captures a DOM/CSS/error snapshot onto
  // `window.__autopilotReportCapture`, but never fetches, never injects HTML
  // (createElement-free entirely — attributes and window state only), and
  // never submits anything: the captured text reaches a server only through
  // report-menu.ts's operator-previewed execute, already flagged under
  // 'flight/report-from-here'.
  'report-capture-client.ts',
  // Auto-generated pure re-export barrel (its own header: "do not
  // hand-edit").
  'index.ts',
]);

/** `@autopilot/tokens` — the design-token package (`packages/tokens/src/`):
 *  palette/type/space primitives, theme definitions, CSS custom-property
 *  emission, and the i18n locale/string foundation. Every file here is pure
 *  computation over constant data (no `fs`/`fetch`/`exec`/`spawn`, confirmed
 *  by grep across the whole directory) — `color.ts`'s OKLCH→WCAG contrast
 *  math, `css.ts`'s `--color-*`/`--space-*` custom-property string builders,
 *  `scale.ts`/`m3.ts`/`mx.ts`/`themes.ts`'s constant token tables,
 *  `locales.ts`/`strings.ts`'s i18n lookup tables, and `index.ts`'s
 *  re-export barrel. None decide a merge, write to disk, or call out over
 *  the network, so none earn a marker — the same no-write-power class every
 *  other package's flat `index.ts`/`types.ts` already stays unflagged for. */
const BENIGN_TOKENS = new Set([
  'color.ts',
  'css.ts',
  'index.ts',
  'locales.ts',
  'm3.ts',
  'mx.ts',
  'scale.ts',
  'strings.ts',
  'themes.ts',
]);

/** `@autopilot/docs-links` (`packages/docs-links/src/`): Markdown local-link
 *  resolution shared by the CI link-check script and the docs reader panel.
 *  Both files are pure — `local-link.ts`'s own header states "no fs access",
 *  and its exported functions only parse and resolve strings against each
 *  other, never the real filesystem — and `index.ts` is a re-export barrel,
 *  the same no-write-power class every other package's flat `index.ts`
 *  already stays unflagged for. */
const BENIGN_DOCS_LINKS = new Set(['index.ts', 'local-link.ts']);

/** `scripts/` files (paths relative to `scripts/`, `/`-separated) with no
 *  write/decide power that reaches past the operator's own explicit action,
 *  so the recursive scripts-tree census below leaves them unflagged. Classes,
 *  each with established precedent in `SECURITY_SENSITIVE_PATH_MARKERS`'s own
 *  triage notes: doc/diagram/dataset GENERATORS and their `--check` drift
 *  modes (neutering one lets stale docs merge — a quality concern, not an
 *  enforcement bypass, per the `scripts/ci/` marker's triage of
 *  `scripts/architecture`/`citation`/`data-model`); read-only ANALYZERS
 *  (i18n string/RTL sweeps, cockpit-metrics' measurement of the served
 *  shell); operator-typed SINGLE-SHOT tools never invoked by CI or a live
 *  flight (the codemods, whose rewrites still ride normal git review + the
 *  gate, and the self-study tools — including `check-prompt-gate.mjs`,
 *  enforcement-shaped but run locally against a git-ignored telemetry store)
 *  — the same own-action exemption `demo.ts`/`reset.ts` get in
 *  `BENIGN_DASHBOARD_SRC`; `setup.mjs`, deliberately unflagged per the
 *  `setup.sh`/`setup.cmd` markers' own note; and `.d.mts` DECLARATION STUBS
 *  (types only, no runtime). NOT here, so the census proves them flagged:
 *  everything under `scripts/ci/` (CI runs them from the PR's own checkout),
 *  `scripts/github/` (real `gh` writes under the operator's identity), and
 *  the launcher `.cmd` files (shell the operator double-clicks). */
const BENIGN_SCRIPTS = new Set([
  // Writes the five pictures of the mark into docs/brand/ from the drawing in
  // apps/dashboard/src/assets/. Fixed file names, no arguments, no network.
  'brand/export.mjs',
  // The documentation site: Markdown in docs/site/ becomes pages in the
  // git-ignored dist/docs-site/. Local files only, nothing is published.
  'docs/site/build.mjs',
  'docs/site/facts.d.mts',
  'docs/site/facts.mjs',
  'docs/site/markdown.d.mts',
  'docs/site/markdown.mjs',
  'docs/site/pages.d.mts',
  'docs/site/pages.mjs',
  'docs/site/pictures.d.mts',
  'docs/site/pictures.mjs',
  'docs/site/reference.d.mts',
  'docs/site/reference.mjs',
  'docs/site/theme.mjs',
  // Build stamp (2026-09-18): hashes three source files it names itself and
  // writes one JSON file under dist/ — never the tree, the store, or GitHub.
  'build/stamp-landing-code.mjs',
  'architecture/generate-diagram.mjs',
  // Read-only merge-integrity audit over `chore: sync` merges (git plumbing
  // reads only — rev-parse/merge-base/diff/log); writes nothing to the tree,
  // the store, or GitHub. Same measure-only class as cockpit-metrics.mjs.
  'audit-sync-merges.d.mts',
  'audit-sync-merges.mjs',
  'citation/generate-citation.d.mts',
  'citation/generate-citation.mjs',
  'cockpit-metrics.mjs',
  // Pure interaction-timing math (INP-p75 proxy summarizer) split out of
  // cockpit-metrics.mjs plus its .d.mts declaration stub — same
  // measure-only, no-gh/no-store class as the parent script above.
  'cockpit-metrics-interaction.d.mts',
  'cockpit-metrics-interaction.mjs',
  // Doc GENERATOR's pure fold (string in, string out) + stub; cockpit-metrics.mjs writes.
  'cockpit-baseline-doc.d.mts',
  'cockpit-baseline-doc.mjs',
  'codemod/generate-splice-manifest.d.mts',
  'codemod/generate-splice-manifest.mjs',
  'codemod/split-top-level-regions.d.mts',
  'codemod/split-top-level-regions.mjs',
  'data-model/generate-doc.mjs',
  // generate-doc.mjs's store loader plus its .d.mts stub: runs this
  // checkout's own `tsc -b packages/store` (writes only that package's
  // dist/) before importing the build — never the tree, the store, or GitHub.
  'data-model/fresh-store.d.mts',
  'data-model/fresh-store.mjs',
  // .d.mts declaration stub for the sibling .mjs — types only, no runtime,
  // the same class as every other codemod/i18n .d.mts already listed here.
  'docs/check-links.d.mts',
  'docs/check-links.mjs',
  // Doc GENERATOR (epic 0030 slice 1): retakes the README's frames from the
  // populated e2e fixture into docs/screens/ — writes PNGs only, reads a
  // loopback fixture, never the store, git, or GitHub. Same class as the
  // architecture/citation generators above.
  'docs/capture-screens.mjs',
  // Doc GENERATOR: composes docs/screens/evolution.png from the repository's
  // own history (git show of past docs/screens frames) — reads git, writes one
  // PNG, touches nothing else.
  'docs/compose-evolution.mjs',
  // The staged scene the two README generators share (payloads + the
  // Playwright open()/settle() helpers, extracted from capture-screens.mjs) —
  // pure data and browser-driving helpers; imports no Playwright, writes
  // nothing, reads nothing but the loopback fixture its callers point it at.
  // Plus its .d.mts stub (payload declarations for demo-scene.test.ts).
  'docs/demo-scene.d.mts',
  'docs/demo-scene.mjs',
  // Writes docs/debriefs/README.md from the debrief files' own headings —
  // the same generate-a-committed-doc-from-the-tree class as
  // data-model/generate-doc.mjs; reads the docs folder, writes one index
  // file, touches no store and no GitHub.
  'docs/generate-debriefs-index.mjs',
  // Rewrites one marked STATUS:FACTS block per status page from counts the
  // tree itself holds (package.json, the configs, the anomaly union, the
  // doctrine table, the epics' Status lines; `git ls-files` for the test
  // count) — the same generate-a-committed-doc-from-the-tree class as the
  // debriefs index above; touches no store and no GitHub (2026-10-03).
  'docs/refresh-status.d.mts',
  'docs/refresh-status.mjs',
  // Doc GENERATOR (board web-mtnd3yeq-oyprf0 slice 1/2): records the README
  // demo's frame sequence from the populated e2e fixture into the git-ignored
  // docs/screens/demo-frames/ — writes PNGs + one JSON manifest there, boots
  // and stops the loopback fixture it reads, never the store, git, or GitHub.
  // Same class as docs/capture-screens.mjs above. Plus its .d.mts stub.
  'docs/record-demo-frames.d.mts',
  'docs/record-demo-frames.mjs',
  // Renders docs/DONATE.md from docs/donations.json via the SAME parser
  // flight/donations.ts gives GET /api/donations — same generate-a-committed
  // -doc-from-data class as data-model/generate-doc.mjs and
  // threat-model/generate-table.mjs above. Its only write is that one doc
  // (--check compares instead); it reads no credentials, calls no GitHub API,
  // and decides nothing — donations.json doesn't exist yet, so today it only
  // ever renders the fail-closed "not published" placeholder.
  'donations/generate-donate-doc.d.mts',
  'donations/generate-donate-doc.mjs',
  'i18n/find-rtl-hazards.d.mts',
  'i18n/find-rtl-hazards.mjs',
  'i18n/find-untagged-strings.d.mts',
  'i18n/find-untagged-strings.mjs',
  'self-study/check-prompt-gate.mjs',
  'self-study/export-dataset.mjs',
  'self-study/generate-data.mjs',
  'self-study/pin-eval-suite.mjs',
  'setup.mjs',
  // What setup says about `claude --version`. The refusal itself is
  // flight/preflight.ts, which is flagged.
  'setup-claude.d.mts',
  'setup-claude.mjs',
  'threat-model/generate-table.mjs',
  // The pure render half of generate-table.mjs — string formatting only: no
  // fs, no built output, no credentials, no decisions. It exists so the unit
  // test can import it on a tree that has never been built; the dist-reading
  // half stays in generate-table.mjs, out of every test import graph (see
  // apps/dashboard/test/tooling/tests-need-no-build.test.ts).
  'threat-model/render-table.mjs',
  // .d.mts declaration stub for the sibling .mjs — types only, no runtime,
  // the same class as every other generator .d.mts already listed here.
  'threat-model/render-table.d.mts',
  // Same declaration-stub class for generate-table.mjs itself — added in the
  // same refactor, missed in this list's first pass (the census caught it,
  // as designed).
  'threat-model/generate-table.d.mts',
  // Renders docs/CONTRAST-MATRIX.md from @autopilot/tokens' own pure
  // contrastMatrix() — the same generate-a-committed-doc-from-pure-data class
  // as data-model/generate-doc.mjs and threat-model/generate-table.mjs above.
  // Its only write is that one doc (--check compares instead), it reads no
  // credentials, and it decides nothing: the DATA's own regression gate lives
  // in packages/tokens/test/contrast-matrix.test.ts.
  'tokens/generate-contrast-matrix.mjs',
]);

/** Every benign census above, with the directory its entries are relative
 *  to, so the write guard below reads each file it lets through. */
const BENIGN_CENSUSES: ReadonlyArray<readonly [string, string, ReadonlySet<string>]> = [
  ['BENIGN_ADAPTERS', ENGINE_ADAPTERS_DIR, BENIGN_ADAPTERS],
  ['BENIGN_ENGINE_SRC', ENGINE_SRC_DIR, BENIGN_ENGINE_SRC],
  ['BENIGN_MCP', MCP_SRC_DIR, BENIGN_MCP],
  ['BENIGN_STORE', STORE_SRC_DIR, BENIGN_STORE],
  ['BENIGN_ONBOARDING_BACKUP', ONBOARDING_BACKUP_SRC_DIR, BENIGN_ONBOARDING_BACKUP],
  ['BENIGN_ONBOARDING_ADAPTERS', ONBOARDING_ADAPTERS_SRC_DIR, BENIGN_ONBOARDING_ADAPTERS],
  ['BENIGN_ONBOARDING_GATE', ONBOARDING_GATE_SRC_DIR, BENIGN_ONBOARDING_GATE],
  [
    'BENIGN_ONBOARDING_GATE_DETECTORS',
    ONBOARDING_GATE_DETECTORS_SRC_DIR,
    BENIGN_ONBOARDING_GATE_DETECTORS,
  ],
  ['BENIGN_ONBOARDING_ONBOARD', ONBOARDING_ONBOARD_SRC_DIR, BENIGN_ONBOARDING_ONBOARD],
  ['BENIGN_ONBOARDING_INDEX', ONBOARDING_INDEX_SRC_DIR, BENIGN_ONBOARDING_INDEX],
  ['BENIGN_ONBOARDING_ROOT', ONBOARDING_SRC_DIR, BENIGN_ONBOARDING_ROOT],
  ['BENIGN_FLIGHT_EXECUTE', FLIGHT_SRC_DIR, BENIGN_FLIGHT_EXECUTE],
  ['BENIGN_FLIGHT', FLIGHT_SRC_DIR, BENIGN_FLIGHT],
  ['BENIGN_DASHBOARD_SRC', DASHBOARD_SRC_DIR, BENIGN_DASHBOARD_SRC],
  ['BENIGN_ASK', ASK_SRC_DIR, BENIGN_ASK],
  ['BENIGN_READ', READ_SRC_DIR, BENIGN_READ],
  ['BENIGN_SHARED', SHARED_SRC_DIR, BENIGN_SHARED],
  ['BENIGN_ASSETS', ASSETS_SRC_DIR, BENIGN_ASSETS],
  ['BENIGN_CONNECTION', CONNECTION_SRC_DIR, BENIGN_CONNECTION],
  ['BENIGN_CONTROL', CONTROL_SRC_DIR, BENIGN_CONTROL],
  ['BENIGN_GITHUB', GITHUB_SRC_DIR, BENIGN_GITHUB],
  ['BENIGN_LANDING', LANDING_SRC_DIR, BENIGN_LANDING],
  ['BENIGN_RELEASE', RELEASE_SRC_DIR, BENIGN_RELEASE],
  ['BENIGN_SERVER', SERVER_SRC_DIR, BENIGN_SERVER],
  ['BENIGN_INBOX', INBOX_SRC_DIR, BENIGN_INBOX],
  ['BENIGN_WEB', WEB_SRC_DIR, BENIGN_WEB],
  ['BENIGN_WEB_FEATURES', WEB_FEATURES_SRC_DIR, BENIGN_WEB_FEATURES],
  ['BENIGN_TOKENS', TOKENS_SRC_DIR, BENIGN_TOKENS],
  ['BENIGN_DOCS_LINKS', DOCS_LINKS_SRC_DIR, BENIGN_DOCS_LINKS],
  ['BENIGN_SCRIPTS', SCRIPTS_DIR, BENIGN_SCRIPTS],
];

/** The `gh` write shapes the flight's GitHub writers build: a write
 *  subcommand argv; an explicit `--method`/`-X`; a REST `gh api` call with
 *  fields or a body, which gh sends as a POST unless told otherwise
 *  (taxonomy-seed.ts's milestone create); and a GraphQL mutation string
 *  (discussions-triage.ts's reply and label, its only writes). A `gh api
 *  graphql` READ carries `-f query=…` too, so fields on a graphql call are
 *  not a write by themselves: only the mutation is. */
const GH_WRITE_SHAPES: readonly RegExp[] = [
  /\[\s*'(?:issue|pr|label|release|repo)',\s*'(?:create|comment|edit|close|reopen|merge|review|delete|lock|transfer)'/,
  /'(?:--method|-X)'/,
  /'api',(?!\s*'graphql')[^\]]*?'(?:-f|-F|--field|--raw-field|--input)'/,
  /['"`]\s*mutation\s*\w*\s*[({]/,
];

/** Does this source build a `gh` call that writes to GitHub? */
function buildsGhWrite(source: string): boolean {
  return GH_WRITE_SHAPES.some((shape) => shape.test(source));
}

/** The shared fixture's reviewed head SHA — the pin a merge carries and the
 *  ancestry the verify-necessity stand-in check runs against. */
const HEAD_SHA = '0123456789abcdef0123456789abcdef01234567';

function candidate(overrides: Partial<PrReviewCandidate> = {}): PrReviewCandidate {
  return {
    number: 12,
    title: 'Fix flaky sparkline test',
    gateStatus: 'pass',
    mergeable: true,
    touchedPaths: ['apps/dashboard/src/web/sparkline.ts'],
    // A merge is only plannable pinned (planPrReview queues pin-less
    // candidates for a human), so the shared fixture carries a pin.
    headRefOid: HEAD_SHA,
    // Auto-merge is confined to the canonical 'main' base (epic 0007's "one
    // canonical main"); the shared fixture targets it so merge-path tests
    // reach their intended guard.
    baseRefName: 'main',
    // A merge also needs the gh-reported size CONFIRMED (an unassessed size
    // queues for a human), so the shared fixture carries a small in-cap one.
    additions: 12,
    deletions: 3,
    // A merge also needs the diff-parsed rename sweep CONFIRMED — absent
    // means no diff was ever fetched, so the rename half of the security
    // sweep never ran and planPrReview queues for a human. The shared
    // fixture carries a confirmed-empty sweep.
    renamedFromPaths: [],
    // A merge also needs the review-thread sweep CONFIRMED — absent means
    // the `gh api graphql` reviewThreads read never ran (or missed this PR),
    // so planPrReview queues for a human rather than merging over a
    // conversation nobody checked. The shared fixture carries a confirmed
    // zero.
    unresolvedReviewThreads: 0,
    ...overrides,
  };
}

/** {@link candidate} with the review-thread sweep NOT assessed — the shape
 *  `fetchOpenPrCandidates` emits before `annotateReviewThreads` runs. */
function unassessedThreadsCandidate(overrides: Partial<PrReviewCandidate> = {}): PrReviewCandidate {
  const { unresolvedReviewThreads: _unassessed, ...pr } = candidate(overrides);
  return pr;
}

describe('touchesSecuritySensitivePath', () => {
  it('flags a path containing a security-sensitive marker', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/focus.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/containment-guard.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/server/security.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['.github/workflows/ci.yml'])).toBe(true);
  });

  it('is case-insensitive', () => {
    expect(touchesSecuritySensitivePath(['apps/AUTH/login.ts'])).toBe(true);
  });

  it('returns false when no path matches', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/sparkline.ts'])).toBe(false);
  });

  it('returns false for an empty path list', () => {
    expect(touchesSecuritySensitivePath([])).toBe(false);
  });

  it('flags governance files that gate who can approve/merge, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['.github/CODEOWNERS'])).toBe(true);
    expect(touchesSecuritySensitivePath(['.github/branch-protection.json'])).toBe(true);
  });

  it(".github/TRUSTED-CONTRIBUTORS.md is where standing is granted: CONTRIBUTOR-STANDING.md says nothing is auto-approved and a row lands only after the maintainer decides, so a green PR adding its author's row would be an auto-verdict, and it queues for a human", () => {
    expect(touchesSecuritySensitivePath(['.github/TRUSTED-CONTRIBUTORS.md'])).toBe(true);
    expect(touchesSecuritySensitivePath(['.github/trusted-contributors.md'])).toBe(true);
    // Path-anchored: the registry's read-only parser stays the benign
    // module the unflagged list above records it as.
    expect(
      touchesSecuritySensitivePath(['apps/dashboard/src/flight/contributor-registry.ts']),
    ).toBe(false);
  });

  it("flags the project's license grant — LICENSE, NOTICE, the LICENSES/ texts and REUSE.toml: neither ci:license-check (dependencies) nor ci:spdx (headers present) reads them, so a green PR could relicense the project or strip its attribution notice, a decision only the copyright holder makes, and it queues for a human", () => {
    expect(touchesSecuritySensitivePath(['LICENSE'])).toBe(true);
    expect(touchesSecuritySensitivePath(['NOTICE'])).toBe(true);
    expect(touchesSecuritySensitivePath(['LICENSES/Apache-2.0.txt'])).toBe(true);
    expect(touchesSecuritySensitivePath(['LICENSES/ISC.txt'])).toBe(true);
    expect(touchesSecuritySensitivePath(['REUSE.toml'])).toBe(true);
    // A second grant added beside the first, or one nested in a package,
    // is the same act as editing the root file.
    expect(touchesSecuritySensitivePath(['LICENSE.md'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/tokens/LICENSE'])).toBe(true);
  });

  it('anchors the license markers to the file name: the license-check gate, its test and the third-party credits doc stay judged by their own markers', () => {
    expect(
      touchesSecuritySensitivePath(['apps/dashboard/test/tooling/license-check.test.ts']),
    ).toBe(false);
    expect(touchesSecuritySensitivePath(['docs/THIRD-PARTY-LICENSES.md'])).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/notice-banner.ts'])).toBe(false);
    // scripts/ci/ already queues on its own marker, unchanged.
    expect(touchesSecuritySensitivePath(['scripts/ci/license-check.mjs'])).toBe(true);
  });

  it('flags the connection module that persists API-key/OAuth-token credentials, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/connection/config.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/connection/login.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/connection/service.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/connection/verify.ts'])).toBe(true);
  });

  it('flags the server module that implements the CSRF guard, rate limiter, and auth-probe wiring, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/server/server.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/server/rate-limit.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/server/main.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/server/routes.ts'])).toBe(true);
  });

  it('flags the landing module that merges to main and self-restarts the process behind the CSRF-guarded EXECUTE endpoint, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/landing/execute.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/landing/self-restart.ts'])).toBe(true);
  });

  it('does not flag the landing-panel UI display component — it only renders, no merge/restart/CSRF concern', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/landing-panel.ts'])).toBe(false);
  });

  it('flags the release module that writes package.json/CHANGELOG.md and runs git commit/tag behind the CSRF-guarded EXECUTE endpoint, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/release/execute.ts'])).toBe(true);
  });

  it('does not flag the release-panel UI display component — it only formats a result message, no git/commit concern', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/release-panel.ts'])).toBe(false);
  });

  it('flags the control module that kills/spawns the dashboard process and self-restarts it, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/control/control.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/control/cli.ts'])).toBe(true);
  });

  it('flags this very KEEPER PR-review ritual — its decision core and its gh-merge execute wiring — even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/pr-review.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/pr-review-execute.ts'])).toBe(
      true,
    );
  });

  it('does not flag the pr-review-panel UI display component — it only formats a result message, no decide/merge concern', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/pr-review-panel.ts'])).toBe(false);
  });

  it('flags the sibling KEEPER triage ritual — its decision core that labels/comments GitHub issues via gh, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/issue-triage.ts'])).toBe(true);
  });

  it("flags the report-from-here ritual — it both plans the gh issue create argv AND ships the apply layer that executes it and writes board tasks, yet ends in neither '-execute.ts' (the flight census misses it) nor any security keyword", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/report-from-here.ts'])).toBe(
      true,
    );
  });

  it('does not flag a future report-from-here display panel — directory-prefixed anchoring, same as pr-review-panel', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/report-from-here-panel.ts'])).toBe(
      false,
    );
  });

  it('flags the mirror-pass ritual — it decides board-done↔issue-closed reconcile and plans gh close/reopen/comment argv, yet ends in neither "-execute.ts" nor any security keyword', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/mirror-pass.ts'])).toBe(true);
  });

  it('flags the board→issues export planner — it decides which board tasks become public GitHub issues and plans the gh issue create/edit argv, yet ends in neither "-execute.ts" nor any security keyword', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/board-issue-export.ts'])).toBe(
      true,
    );
  });

  it('flags the engine package modules that perform the real git merge/tag writes behind the landing and release EXECUTE endpoints, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/landing.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/src/release.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/git.ts'])).toBe(true);
  });

  it('does not flag unrelated engine modules that carry no merge/tag/write concern of their own', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/index.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/engine/src/ports.ts'])).toBe(false);
  });

  it('flags the engine adapters that decide the gate verdict, remediate and commit around it, invoke the Claude CLI with its own tool-permission flags, or create the containment worktree, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/gate.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/remediating-gate.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/claude-cli.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/worktree.ts'])).toBe(true);
  });

  it('flags the real flight orchestrator that wires the live engine loop (real Claude CLI, real gate, containment breach detection, worktree, budget cap) onto a real target repo, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/fly.ts'])).toBe(true);
  });

  it('does not flag the Fly-bar UI client — it only renders flight status in the browser, no orchestration concern of its own', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/features/fly.ts'])).toBe(false);
  });

  it("flags the flight spawn wiring that sets AUTOPILOT_FLIGHT=1, the env var control.ts's self-kill guard checks, even without a security-keyword path", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/spawn-flight.ts'])).toBe(true);
  });

  it('flags the dashboard-side worktree placement policy — deriveWorktreePlan decides WHERE the containment worktree lives (a sibling of target, never nested inside it), so nesting it back under target would reopen the Bash escape hatch, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/worktree.ts'])).toBe(true);
  });

  it("flags the lock/log/guard-settings identity keying — guardSettingsFileName decides which settings file a running flight's containment guard reads, so a keying change that shared it across instances would redirect a live containment boundary, even without a security-keyword path", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/lock.ts'])).toBe(true);
  });

  it('flags the FlightRunner that decides what flight child process gets spawned against which folder and owns the budget floor + firings cap, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/runner.ts'])).toBe(true);
  });

  it('flags the ritual lock that serializes flight-end git commits across processes — weakening its acquire/wait loop reintroduces the cross-flight commit race, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/ritual-lock.ts'])).toBe(true);
  });

  it("flags the flight-side OTLP config that decides where firing spans get POSTed and which headers ride along — the 'engine/src/otlp.ts' marker cannot match it, even without a security-keyword path", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/otlp.ts'])).toBe(true);
  });

  it('flags the end-of-flight sweeps that write board tasks and propose SOUL/fleet-wisdom amendments — a sweep taught to self-approve its own proposals would bypass the operator, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/post-flight-sweeps.ts'])).toBe(
      true,
    );
  });

  it('flags the per-firing hooks that decide which board tasks close as shipped the moment a firing lands — weakening that verification corrupts the board the way a weakened store.ts would corrupt telemetry, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/firing-hooks.ts'])).toBe(true);
  });

  it('flags the runner registry that enforces the same-folder refusal and the maxConcurrent quota cap — one layer upstream of the flagged runner.ts, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/registry.ts'])).toBe(true);
  });

  it("flags the flight-api routing that targets the operator's stop/pause kill commands — its own header records the live bug where dropped routing silently disabled stop, even without a security-keyword path", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/flight-api.ts'])).toBe(true);
  });

  it('flags the shared gate-command mapping that fly.ts and landing/execute.ts both gate through, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/gate-commands.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/flight-gate.ts'])).toBe(true);
  });

  it('flags the ARCHITECT control-tool execute wiring that dispatches write/destructive store operations (tasks_delete, project_reset) and owns their argument validation, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/control-execute.ts'])).toBe(
      true,
    );
  });

  it('flags the atomic firing that decides gate-pass/revert/checkpoint after every commit, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/firing.ts'])).toBe(true);
  });

  it('does not flag the live-firing display module — it only formats activity for the UI, no gate/revert concern of its own', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/shared/live-firing.ts'])).toBe(false);
  });

  it('flags the SQLite adapter that writes the un-fakeable telemetry chain — the append-only events log and the metrics projection every firing is judged from — even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/store.ts'])).toBe(true);
  });

  it('flags the filesystem-control adapter that implements the STOP-sentinel kill switch and the restart-safe runner state, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/fs-control.ts'])).toBe(true);
  });

  it('flags the single-instance lock that stops two flights racing the same store and target repo, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/instance-lock.ts'])).toBe(
      true,
    );
  });

  it('flags the npm-shim resolver that decides which program a Windows Codex lane launches in place of cmd.exe, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/npm-shim.ts'])).toBe(true);
  });

  it('flags the engine choice that decides which agent CLI a lane flies on, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/firing-engine.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/test/flight/firing-engine.test.ts'])).toBe(
      false,
    );
  });

  it('keeps pace with new engine/src/adapters files automatically: every adapter is either flagged or explicitly allow-listed as benign, so a future adapter can never silently slip past this ritual the way fs-control.ts and instance-lock.ts just did', () => {
    const adapterFiles = readdirSync(ENGINE_ADAPTERS_DIR).filter((name) => name.endsWith('.ts'));
    expect(adapterFiles.length).toBeGreaterThan(0);

    const untriaged = adapterFiles.filter(
      (file) =>
        !BENIGN_ADAPTERS.has(file) &&
        !touchesSecuritySensitivePath([`packages/engine/src/adapters/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/engine/src/adapters/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ADAPTERS with why not`,
    ).toEqual([]);
  });

  it('flags the engine git pins and the git-state watch (THREAT-MODEL T17), whose paths carry no security keyword', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/git-pins.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/adapters/git-pins.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['packages/engine/test/git-pins.test.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/engine/src/git-state-watch.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/test/git-state-watch.test.ts'])).toBe(
      false,
    );
  });

  it('flags the planted-settings watch (THREAT-MODEL T16), whose paths carry no security keyword', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/settings-watch.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/src/adapters/settings-reader.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/lane-settings.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/test/settings-watch.test.ts'])).toBe(
      false,
    );
    expect(
      touchesSecuritySensitivePath(['packages/engine/test/adapters/settings-reader.test.ts']),
    ).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/test/flight/lane-settings.test.ts'])).toBe(
      false,
    );
  });

  it('flags the GitHub-sync policy that decides the repo-create/push write command a project-page sync action runs, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/github-sync.ts'])).toBe(true);
  });

  it('flags the OTLP exporter that performs a real outbound POST of firing-record data to an external endpoint, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/engine/src/otlp.ts'])).toBe(true);
  });

  it("flags the dashboard-side github/ EXECUTE layer that runs the planned gh/git write commands against the operator's GitHub — the engine planners (github-sync, github-contribute, github-pr-contribute) are flagged but the wiring that actually spawns `gh repo create --push`, `gh issue create`, and fork+push+`gh pr create` carries no security keyword", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/github/execute.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/github/issue-execute.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/github/pr-execute.ts'])).toBe(true);
  });

  it("does not flag .github/ templates or github test fixtures — the src/ anchoring keeps issue templates and test/github/ out; .github's own enforcement surfaces (workflows, CODEOWNERS, branch-protection) already have their own markers", () => {
    expect(touchesSecuritySensitivePath(['.github/ISSUE_TEMPLATE/bug_report.md'])).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/test/github/execute.test.ts'])).toBe(
      false,
    );
  });

  it('keeps pace with new flat engine/src files automatically: every file directly under engine/src is either flagged or explicitly allow-listed as benign, so a future engine module can never silently slip past this ritual the way github-sync.ts and otlp.ts just did', () => {
    const engineSrcFiles = readdirSync(ENGINE_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(engineSrcFiles.length).toBeGreaterThan(0);

    const untriaged = engineSrcFiles.filter(
      (file) =>
        !BENIGN_ENGINE_SRC.has(file) &&
        !touchesSecuritySensitivePath([`packages/engine/src/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/engine/src/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ENGINE_SRC with why not`,
    ).toEqual([]);
  });

  it('keeps pace with packages/mcp/src/ files automatically: every file in the control-as-MCP package is either flagged or explicitly allow-listed as benign, so a future MCP tool with write/destructive power can never silently slip past this ritual the way control.ts just did', () => {
    const mcpSrcFiles = readdirSync(MCP_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(mcpSrcFiles.length).toBeGreaterThan(0);

    const untriaged = mcpSrcFiles.filter(
      (file) =>
        !BENIGN_MCP.has(file) && !touchesSecuritySensitivePath([`packages/mcp/src/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/mcp/src/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_MCP with why not`,
    ).toEqual([]);
  });

  it("flags the real store-mutation implementation behind read/mutate.ts's thin wrappers — deleteProject, the setTaskStatus VERDICT-close cascade, claimTask's race-proof board claim, and the SOUL/fleet-wisdom ratify overwrites — even without a security-keyword path", () => {
    expect(touchesSecuritySensitivePath(['packages/store/src/mutate.ts'])).toBe(true);
  });

  it('flags the one writable SQLite connection every package shares — the NUL-byte path guard, the foreign_keys pragma, and the busy-retry hardening — even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/store/src/db.ts'])).toBe(true);
  });

  it('flags the schema-drift checksum check and downgrade refusal, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/store/src/migrate.ts'])).toBe(true);
  });

  it('flags the CHECK-constraint domain invariants and the migration-collision validator, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/store/src/schema.ts'])).toBe(true);
  });

  it('flags the backup ritual whose integrity-check-then-compact ordering and retention pruning decide which backups survive, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/store/src/snapshot.ts'])).toBe(true);
  });

  it("does not flag the search/vector index writers — they only rebuild a project's own FTS5/vector cache, no destructive or cross-project effect", () => {
    expect(touchesSecuritySensitivePath(['packages/store/src/search.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/store/src/vector.ts'])).toBe(false);
  });

  it('keeps pace with packages/store/src/ files automatically: every file in the persistence package is either flagged or explicitly allow-listed as benign, so a future store write can never silently slip past this ritual the way mutate.ts and db.ts just did', () => {
    const storeSrcFiles = readdirSync(STORE_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(storeSrcFiles.length).toBeGreaterThan(0);

    const untriaged = storeSrcFiles.filter(
      (file) =>
        !BENIGN_STORE.has(file) && !touchesSecuritySensitivePath([`packages/store/src/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/store/src/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_STORE with why not`,
    ).toEqual([]);
  });

  it('flags the folder-lock ritual that decides the commit/tag/checkout sequence minting the MYTH+LEGACY backup snapshot, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/backup/ritual.ts'])).toBe(true);
  });

  it('does not flag the tag-name constants and read-only isBackedUp check that back the folder-lock ritual — refs.ts never mutates', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/backup/refs.ts'])).toBe(false);
  });

  it('keeps pace with packages/onboarding/src/backup/ files automatically: every file in the folder-lock ritual directory is either flagged or explicitly allow-listed as benign, so a future backup write can never silently slip past this ritual the way ritual.ts just did', () => {
    const onboardingBackupFiles = readdirSync(ONBOARDING_BACKUP_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(onboardingBackupFiles.length).toBeGreaterThan(0);

    const untriaged = onboardingBackupFiles.filter(
      (file) =>
        !BENIGN_ONBOARDING_BACKUP.has(file) &&
        !touchesSecuritySensitivePath([`packages/onboarding/src/backup/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/onboarding/src/backup/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ONBOARDING_BACKUP with why not`,
    ).toEqual([]);
  });

  it("flags the real git-write implementation behind the backup ritual's BackupVcs port — the secret-scan-then-huge-file-scan-then-commit sequence and the actual init/tag/branch/checkout writes, even without a security-keyword path", () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/adapters/git-backup.ts'])).toBe(
      true,
    );
  });

  it('flags the direct SQLite writer behind project registration and board seeding — INSERTs into projects, versions, and tasks with no approval gate, even without a security-keyword path', () => {
    expect(
      touchesSecuritySensitivePath(['packages/onboarding/src/adapters/sqlite-project-store.ts']),
    ).toBe(true);
  });

  it("does not flag the index store's rebuildable project cache, or the read-only fs walks and pure ignore-list feeding it", () => {
    expect(
      touchesSecuritySensitivePath(['packages/onboarding/src/adapters/sqlite-index-store.ts']),
    ).toBe(false);
    expect(
      touchesSecuritySensitivePath(['packages/onboarding/src/adapters/fs-file-source.ts']),
    ).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/adapters/fs-snapshot.ts'])).toBe(
      false,
    );
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/adapters/ignore.ts'])).toBe(
      false,
    );
  });

  it('keeps pace with packages/onboarding/src/adapters/ files automatically: every file in the onboarding I/O layer is either flagged or explicitly allow-listed as benign, so a future adapter write can never silently slip past this ritual the way git-backup.ts and sqlite-project-store.ts just did', () => {
    const onboardingAdaptersFiles = readdirSync(ONBOARDING_ADAPTERS_SRC_DIR, {
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(onboardingAdaptersFiles.length).toBeGreaterThan(0);

    const untriaged = onboardingAdaptersFiles.filter(
      (file) =>
        !BENIGN_ONBOARDING_ADAPTERS.has(file) &&
        !touchesSecuritySensitivePath([`packages/onboarding/src/adapters/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/onboarding/src/adapters/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ONBOARDING_ADAPTERS with why not`,
    ).toEqual([]);
  });

  it('flags detectGate, which ranks every ecosystem detector and returns the primary GateSpec that drives the engine GatePort — deciding a brand-new project’s gate from its first firing on, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/detect.ts'])).toBe(true);
  });

  it('flags the GateCommand argv builders and script/tool-config evidence deciders every ecosystem detector calls, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/manifests.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/workshop-card.ts'])).toBe(
      true,
    );
  });

  it('does not flag the pure read-only FsSnapshot builder or the gate’s type/constant declarations', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/snapshot.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/types.ts'])).toBe(false);
  });

  it('keeps pace with packages/onboarding/src/gate/ files automatically: every flat file in the onboarding gate-detection directory is either flagged or explicitly allow-listed as benign, so a future detector-support file can never silently slip past this ritual the way detect.ts and manifests.ts just did', () => {
    const onboardingGateFiles = readdirSync(ONBOARDING_GATE_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(onboardingGateFiles.length).toBeGreaterThan(0);

    const untriaged = onboardingGateFiles.filter(
      (file) =>
        !BENIGN_ONBOARDING_GATE.has(file) &&
        !touchesSecuritySensitivePath([`packages/onboarding/src/gate/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/onboarding/src/gate/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ONBOARDING_GATE with why not`,
    ).toEqual([]);
  });

  it('flags each ecosystem gate detector — js.ts, python.ts, go.ts, and rust.ts each independently decide the typecheck/test/build/lint command a brand-new project of that ecosystem runs from its first firing on, even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/detectors/js.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/detectors/python.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/detectors/go.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/detectors/rust.ts'])).toBe(
      true,
    );
  });

  it('does not flag the detectors barrel — index.ts is a pure re-export with no decide power of its own', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/gate/detectors/index.ts'])).toBe(
      false,
    );
  });

  it('keeps pace with packages/onboarding/src/gate/detectors/ files automatically: every file in the per-ecosystem gate-detection directory is either flagged or explicitly allow-listed as benign, so a future fifth-language detector can never silently slip past this ritual the way js.ts, python.ts, go.ts, and rust.ts just did', () => {
    const onboardingGateDetectorsFiles = readdirSync(ONBOARDING_GATE_DETECTORS_SRC_DIR, {
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(onboardingGateDetectorsFiles.length).toBeGreaterThan(0);

    const untriaged = onboardingGateDetectorsFiles.filter(
      (file) =>
        !BENIGN_ONBOARDING_GATE_DETECTORS.has(file) &&
        !touchesSecuritySensitivePath([`packages/onboarding/src/gate/detectors/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/onboarding/src/gate/detectors/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ONBOARDING_GATE_DETECTORS with why not`,
    ).toEqual([]);
  });

  it('flags the onboarding orchestrator — onboard.ts backs up, registers/resumes, and seeds a new project with no further review step', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/onboard/onboard.ts'])).toBe(true);
  });

  it('flags the starter-SOUL generator — soul.ts decides the actual safety doctrine text baked into every onboarded project', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/onboard/soul.ts'])).toBe(true);
  });

  it('does not flag the pure advisory helpers — folder-triage.ts, organize.ts, and detect-issues.ts only classify/propose, never act', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/onboard/folder-triage.ts'])).toBe(
      false,
    );
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/onboard/organize.ts'])).toBe(
      false,
    );
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/onboard/detect-issues.ts'])).toBe(
      false,
    );
  });

  it('keeps pace with packages/onboarding/src/onboard/ files automatically: every file in the onboarding-ritual orchestration directory is either flagged or explicitly allow-listed as benign, so a future write/decide surface can never silently slip past this ritual the way onboard.ts and soul.ts just did', () => {
    const onboardingOnboardFiles = readdirSync(ONBOARDING_ONBOARD_SRC_DIR, {
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(onboardingOnboardFiles.length).toBeGreaterThan(0);

    const untriaged = onboardingOnboardFiles.filter(
      (file) =>
        !BENIGN_ONBOARDING_ONBOARD.has(file) &&
        !touchesSecuritySensitivePath([`packages/onboarding/src/onboard/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/onboarding/src/onboard/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ONBOARDING_ONBOARD with why not`,
    ).toEqual([]);
  });

  it('does not flag the content-hash index — core.ts/model.ts/ports.ts/language.ts are pure, and indexer.ts only orchestrates the already-benign SqliteIndexStore cache', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/index/core.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/index/indexer.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/index/language.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/index/model.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/index/ports.ts'])).toBe(false);
  });

  it('keeps pace with packages/onboarding/src/index/ files automatically: every file in the content-hash index directory is either flagged or explicitly allow-listed as benign, so a future index write surface can never silently slip past this ritual', () => {
    const onboardingIndexFiles = readdirSync(ONBOARDING_INDEX_SRC_DIR, {
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(onboardingIndexFiles.length).toBeGreaterThan(0);

    const untriaged = onboardingIndexFiles.filter(
      (file) =>
        !BENIGN_ONBOARDING_INDEX.has(file) &&
        !touchesSecuritySensitivePath([`packages/onboarding/src/index/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/onboarding/src/index/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ONBOARDING_INDEX with why not`,
    ).toEqual([]);
  });

  it('does not flag the package barrel or its static capability descriptor — index.ts is a pure re-export and info.ts is version/step constants only', () => {
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/index.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['packages/onboarding/src/info.ts'])).toBe(false);
  });

  it('keeps pace with flat packages/onboarding/src/ files automatically: every file directly in the package root is either flagged or explicitly allow-listed as benign, closing out the full census of @autopilot/onboarding', () => {
    const onboardingRootFiles = readdirSync(ONBOARDING_SRC_DIR, {
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(onboardingRootFiles.length).toBeGreaterThan(0);

    const untriaged = onboardingRootFiles.filter(
      (file) =>
        !BENIGN_ONBOARDING_ROOT.has(file) &&
        !touchesSecuritySensitivePath([`packages/onboarding/src/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/onboarding/src/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ONBOARDING_ROOT with why not`,
    ).toEqual([]);
  });

  it('flags the docs editor write planner that decides which repo-relative paths an in-app doc edit may land on (the allow-list under docs/, README.md, CHANGELOG.md), even without a security-keyword path', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/docs-write.ts'])).toBe(true);
  });

  it("flags the Versions screen's restore, which creates a git branch in a project's own repository from an HTTP request, even without a security-keyword path", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/version-restore.ts'])).toBe(
      true,
    );
  });

  it('flags the social pass: resolveSocialIdentity decides maintainer or guest (epic 0019 law 1), planSocialProtocol holds the anti-spam caps (law 4), and executeSocialCommands runs the `gh issue create`/`gh issue comment` they admit, so a PR touching it queues for a human', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/social-pass.ts'])).toBe(true);
    // Its pure toggle parser and its read-only fly.ts weave-in stay the
    // benign modules the census records them as.
    expect(
      touchesSecuritySensitivePath(['apps/dashboard/src/flight/social-flight-trigger.ts']),
    ).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/social-flight-pass.ts'])).toBe(
      false,
    );
  });

  it("flags the pool client: it decides whether to claim, contest or skip a pool issue and plans and runs the claim's `gh issue comment` and `--add-assignee` writes on the canonical repo under the operator's login, so a PR touching it queues for a human", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/pool-client.ts'])).toBe(true);
    // The pure claim ledger and marker builder it reads stay benign.
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/claim-ledger.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/claim-contract.ts'])).toBe(
      false,
    );
  });

  it('keeps every benign census honest: no file any census lets through unflagged builds a `gh` write, so a benign module that later grows an executor (as social-pass.ts and pool-client.ts did) fails a test instead of staying auto-mergeable', () => {
    // The guard covers every census this file declares, and each one is read
    // from the directory its entries actually live in.
    const declared = [
      ...readFileSync(fileURLToPath(import.meta.url), 'utf8').matchAll(
        /^const (BENIGN_\w+) = new Set\b/gm,
      ),
    ].map((match) => match[1]);
    expect(BENIGN_CENSUSES.map(([name]) => name).sort()).toEqual(declared.sort());
    const unread = BENIGN_CENSUSES.filter(
      ([, dir, files]) =>
        files.size > 0 && ![...files].some((file) => existsSync(`${dir}/${file}`)),
    ).map(([name]) => name);
    expect(
      unread,
      'censuses none of whose entries exist in their BENIGN_CENSUSES directory',
    ).toEqual([]);

    const writers = BENIGN_CENSUSES.flatMap(([name, dir, files]) =>
      [...files]
        .filter((file) => existsSync(`${dir}/${file}`))
        .filter((file) => buildsGhWrite(readFileSync(`${dir}/${file}`, 'utf8')))
        .map((file) => `${name}: ${file}`),
    );
    expect(
      writers,
      'benign census files that build a gh write — for EACH: give it a marker in SECURITY_SENSITIVE_PATH_MARKERS and drop it from its census',
    ).toEqual([]);
  });

  it.each([
    ['a write subcommand', "exec('gh', ['issue', 'comment', String(n), '--body', body])"],
    ['an explicit method', "exec('gh', ['api', path, '--method', 'PATCH', '-f', 'state=closed'])"],
    ['a short explicit method', "exec('gh', ['api', '-X', 'DELETE', path])"],
    [
      "a REST `gh api` call with fields, which gh sends as a POST (taxonomy-seed.ts's milestone create)",
      "exec('gh', [\n  'api',\n  'repos/{owner}/{repo}/milestones',\n  '-f',\n  `title=${t}`,\n])",
    ],
    ['a REST `gh api` call with a request body', "exec('gh', ['api', path, '--input', file])"],
    [
      "a GraphQL mutation (discussions-triage.ts's reply)",
      "const M = 'mutation($id: ID!) { addDiscussionComment(input: {discussionId: $id}) { comment { id } } }';",
    ],
  ])('the write guard sees %s', (_shape, source) => {
    expect(buildsGhWrite(source)).toBe(true);
  });

  it.each([
    ['a list', "exec('gh', ['issue', 'list', '--json', 'number'])"],
    ['a REST read', "exec('gh', ['api', 'repos/{owner}/{repo}/milestones', '--jq', '.[].title'])"],
    [
      'a GraphQL query, whose fields carry the query itself',
      "exec('gh', [\n  'api',\n  'graphql',\n  '-F',\n  'owner={owner}',\n  '-f',\n  `query=${Q}`,\n])",
    ],
    ['prose about mutation testing', '// a mutation (Stryker) survivor is a test gap'],
  ])('the write guard lets %s through', (_shape, source) => {
    expect(buildsGhWrite(source)).toBe(false);
  });

  it('the write guard sees the writes the flagged GitHub writers actually build, including discussions-triage.ts, whose only writes are GraphQL mutations', () => {
    const missed = [
      'discussions-triage.ts',
      'taxonomy-seed.ts',
      'social-pass.ts',
      'pool-client.ts',
    ].filter((file) => !buildsGhWrite(readFileSync(`${FLIGHT_SRC_DIR}/${file}`, 'utf8')));
    expect(missed).toEqual([]);
  });

  it("keeps pace with new flight/*-execute.ts files automatically: every execute-wiring file in the flight directory is either flagged or explicitly allow-listed as benign, so a future ritual's write wiring can never silently slip past this ritual the way control-execute.ts did", () => {
    const executeFiles = readdirSync(FLIGHT_SRC_DIR).filter((name) => name.endsWith('-execute.ts'));
    expect(executeFiles.length).toBeGreaterThan(0);

    const untriaged = executeFiles.filter(
      (file) =>
        !BENIGN_FLIGHT_EXECUTE.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/flight/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/flight/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_FLIGHT_EXECUTE with why not`,
    ).toEqual([]);
  });

  it('keeps pace with ALL flight/ files automatically, not just *-execute.ts: every file in apps/dashboard/src/flight is either flagged or explicitly allow-listed as benign, so the next report-from-here-shaped gap (a decide/write file whose name fits no narrower census) fails a test until triaged', () => {
    const flightFiles = readdirSync(FLIGHT_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(flightFiles.length).toBeGreaterThan(0);

    const untriaged = flightFiles.filter(
      (file) =>
        !BENIGN_FLIGHT.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/flight/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/flight/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_FLIGHT with why not`,
    ).toEqual([]);
  });

  it('keeps pace with flat apps/dashboard/src files automatically: every file directly under dashboard src/ (not in a subdirectory) is either flagged or explicitly allow-listed as benign, so a future top-level module can never silently slip past this ritual the way fly.ts and gate-commands.ts once could have', () => {
    const dashboardSrcFiles = readdirSync(DASHBOARD_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(dashboardSrcFiles.length).toBeGreaterThan(0);

    const untriaged = dashboardSrcFiles.filter(
      (file) =>
        !BENIGN_DASHBOARD_SRC.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_DASHBOARD_SRC with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/ask/ files automatically: every file in the ARCHITECT chat service directory is either flagged or explicitly allow-listed as benign, so a future proposal-adjacent file can never silently slip past this ritual the way architect-proposal.ts almost did', () => {
    const askFiles = readdirSync(ASK_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(askFiles.length).toBeGreaterThan(0);

    const untriaged = askFiles.filter(
      (file) =>
        !BENIGN_ASK.has(file) && !touchesSecuritySensitivePath([`apps/dashboard/src/ask/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/ask/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ASK with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/read/ files automatically: every file in the dashboard read-model directory is either flagged or explicitly allow-listed as benign, so a future write slipped in beside mutate.ts can never silently escape this ritual', () => {
    const readFiles = readdirSync(READ_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(readFiles.length).toBeGreaterThan(0);

    const untriaged = readFiles.filter(
      (file) =>
        !BENIGN_READ.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/read/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/read/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_READ with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/shared/ files automatically: every file in the server/client shared-logic directory is either flagged or explicitly allow-listed as benign, so a future shared module can never silently slip past this ritual', () => {
    const sharedFiles = readdirSync(SHARED_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(sharedFiles.length).toBeGreaterThan(0);

    const untriaged = sharedFiles.filter(
      (file) =>
        !BENIGN_SHARED.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/shared/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/shared/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_SHARED with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/assets/ files automatically: every file in the brand/font/icon data directory is either flagged or explicitly allow-listed as benign, so a future asset module can never silently slip past this ritual', () => {
    const assetsFiles = readdirSync(ASSETS_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(assetsFiles.length).toBeGreaterThan(0);

    const untriaged = assetsFiles.filter(
      (file) =>
        !BENIGN_ASSETS.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/assets/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/assets/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_ASSETS with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/connection/ files automatically: every file in the GitHub/Claude-CLI connection directory is either flagged or explicitly allow-listed as benign, so a future connection module can never silently slip past this ritual even if the bare "connection" marker were ever narrowed', () => {
    const connectionFiles = readdirSync(CONNECTION_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(connectionFiles.length).toBeGreaterThan(0);

    const untriaged = connectionFiles.filter(
      (file) =>
        !BENIGN_CONNECTION.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/connection/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/connection/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_CONNECTION with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/control/ files automatically: every file in the dashboard process/watchdog control directory is either flagged or explicitly allow-listed as benign, so a future control module can never silently slip past this ritual even if the bare "control/" marker were ever narrowed', () => {
    const controlFiles = readdirSync(CONTROL_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(controlFiles.length).toBeGreaterThan(0);

    const untriaged = controlFiles.filter(
      (file) =>
        !BENIGN_CONTROL.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/control/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/control/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_CONTROL with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/github/ files automatically: every file in the dashboard-side GitHub EXECUTE-layer directory is either flagged or explicitly allow-listed as benign, so a future github module can never silently slip past this ritual even if the "src/github/" marker were ever narrowed', () => {
    const githubFiles = readdirSync(GITHUB_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(githubFiles.length).toBeGreaterThan(0);

    const untriaged = githubFiles.filter(
      (file) =>
        !BENIGN_GITHUB.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/github/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/github/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_GITHUB with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/landing/ files automatically: every file in the LANDING gate-then-merge directory is either flagged or explicitly allow-listed as benign, so a future landing module can never silently slip past this ritual even if the "landing/" marker were ever narrowed', () => {
    const landingFiles = readdirSync(LANDING_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(landingFiles.length).toBeGreaterThan(0);

    const untriaged = landingFiles.filter(
      (file) =>
        !BENIGN_LANDING.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/landing/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/landing/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_LANDING with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/release/ files automatically: every file in the RELEASE write directory is either flagged or explicitly allow-listed as benign, so a future release module can never silently slip past this ritual even if the "release/" marker were ever narrowed', () => {
    const releaseFiles = readdirSync(RELEASE_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(releaseFiles.length).toBeGreaterThan(0);

    const untriaged = releaseFiles.filter(
      (file) =>
        !BENIGN_RELEASE.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/release/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/release/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_RELEASE with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/server/ files automatically: every file in the HTTP server directory is either flagged or explicitly allow-listed as benign, so a future server module can never silently slip past this ritual even if the bare "server" marker were ever narrowed', () => {
    const serverFiles = readdirSync(SERVER_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(serverFiles.length).toBeGreaterThan(0);

    const untriaged = serverFiles.filter(
      (file) =>
        !BENIGN_SERVER.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/server/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/server/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_SERVER with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/inbox/ files automatically: every file in the operator-note-drop directory is either flagged or explicitly allow-listed as benign, so a future inbox module can never silently slip past this ritual even if the "inbox/add.ts" marker were ever narrowed', () => {
    const inboxFiles = readdirSync(INBOX_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(inboxFiles.length).toBeGreaterThan(0);

    const untriaged = inboxFiles.filter(
      (file) =>
        !BENIGN_INBOX.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/inbox/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/inbox/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_INBOX with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/web/ files automatically: every flat file in the client-bundle splice source is either flagged or explicitly allow-listed as benign, so a future web/ module that starts building HTML from untrusted content can never silently slip past this ritual (web/features/ is censused separately below)', () => {
    const webFiles = readdirSync(WEB_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(webFiles.length).toBeGreaterThan(0);

    const untriaged = webFiles.filter(
      (file) =>
        !BENIGN_WEB.has(file) && !touchesSecuritySensitivePath([`apps/dashboard/src/web/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/web/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_WEB with why not`,
    ).toEqual([]);
  });

  it('keeps pace with apps/dashboard/src/web/features/ files automatically: every shell-decomposition feature module is either flagged or explicitly allow-listed as benign, so a future feature module that starts building HTML from untrusted content, or wires a new write path outside an already-flagged EXECUTE endpoint, can never silently slip past this ritual', () => {
    const webFeaturesFiles = readdirSync(WEB_FEATURES_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(webFeaturesFiles.length).toBeGreaterThan(0);

    const untriaged = webFeaturesFiles.filter(
      (file) =>
        !BENIGN_WEB_FEATURES.has(file) &&
        !touchesSecuritySensitivePath([`apps/dashboard/src/web/features/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under apps/dashboard/src/web/features/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_WEB_FEATURES with why not`,
    ).toEqual([]);
  });

  it('keeps pace with packages/tokens/src/ files automatically: every file in the design-token package is either flagged or explicitly allow-listed as benign, so a future token module that starts writing to disk or deciding a merge can never silently slip past this ritual unmarked', () => {
    const tokensSrcFiles = readdirSync(TOKENS_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(tokensSrcFiles.length).toBeGreaterThan(0);

    const untriaged = tokensSrcFiles.filter(
      (file) =>
        !BENIGN_TOKENS.has(file) && !touchesSecuritySensitivePath([`packages/tokens/src/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/tokens/src/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_TOKENS with why not`,
    ).toEqual([]);
  });

  it('keeps pace with packages/docs-links/src/ files automatically: every file in the Markdown local-link package is either flagged or explicitly allow-listed as benign, so a future file there that starts reading link targets off disk can never silently slip past this ritual unmarked', () => {
    const docsLinksSrcFiles = readdirSync(DOCS_LINKS_SRC_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => entry.name);
    expect(docsLinksSrcFiles.length).toBeGreaterThan(0);

    const untriaged = docsLinksSrcFiles.filter(
      (file) =>
        !BENIGN_DOCS_LINKS.has(file) &&
        !touchesSecuritySensitivePath([`packages/docs-links/src/${file}`]),
    );
    expect(
      untriaged,
      `untriaged files under packages/docs-links/src/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_DOCS_LINKS with why not`,
    ).toEqual([]);
  });

  it("flags the operator-run gh write scripts under scripts/github/ — sync-labels.mjs applies .github/labels.json via `gh label create --force` under the operator's identity, so a PR teaching it to rename or delete a hold label would disarm the HOLD_LABEL_MARKERS guard this very ritual honors", () => {
    expect(touchesSecuritySensitivePath(['scripts/github/sync-labels.mjs'])).toBe(true);
    expect(touchesSecuritySensitivePath(['scripts/github/setup-branch-protection.mjs'])).toBe(true);
    expect(touchesSecuritySensitivePath(['scripts/i18n/find-untagged-strings.mjs'])).toBe(false);
  });

  it('keeps pace with the scripts/ tree automatically (recursively): every file under scripts/ is either flagged or explicitly allow-listed as benign, so a future script that writes to GitHub, the store, or the tree can never silently slip past this ritual unmarked', () => {
    const scriptsFiles = readdirSync(SCRIPTS_DIR, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        `${entry.parentPath}/${entry.name}`.slice(SCRIPTS_DIR.length + 1).replaceAll('\\', '/'),
      );
    expect(scriptsFiles.length).toBeGreaterThan(0);

    const untriaged = scriptsFiles.filter(
      (file) => !BENIGN_SCRIPTS.has(file) && !touchesSecuritySensitivePath([`scripts/${file}`]),
    );
    expect(
      untriaged,
      'untriaged files under scripts/ — for EACH: add a marker if it writes/decides anything, or add it to BENIGN_SCRIPTS with why not',
    ).toEqual([]);
  });

  it('the new census-driven flight/ markers stay .ts-anchored: the close-decision and gate-cadence surfaces flag, their test files do not', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/completion.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/gate-schedule.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/triage-factors.ts'])).toBe(
      true,
    );
    expect(touchesSecuritySensitivePath(['apps/dashboard/test/flight/triage.test.ts'])).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/test/flight/budget.test.ts'])).toBe(false);
  });

  it("flags the package-manager supply-chain manifests — CI runs the PR's own scripts, so a PR that neuters a gate script in any package.json, swaps a tarball in pnpm-lock.yaml, enables postinstall via pnpm-workspace.yaml, retargets the registry via .npmrc, or plants a .husky hook would pass its own green gate", () => {
    expect(touchesSecuritySensitivePath(['package.json'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/package.json'])).toBe(true);
    expect(touchesSecuritySensitivePath(['pnpm-lock.yaml'])).toBe(true);
    expect(touchesSecuritySensitivePath(['pnpm-workspace.yaml'])).toBe(true);
    expect(touchesSecuritySensitivePath(['.npmrc'])).toBe(true);
    expect(touchesSecuritySensitivePath(['.husky/commit-msg'])).toBe(true);
  });

  it("flags the CI enforcement scripts themselves — ci.yml runs scripts/ci/*.mjs from the PR's own checkout, so a PR that neuters secret-scan.mjs or validate-configs.mjs passes the very check it disabled; the package.json marker only catches rewiring the script LINE, not the script FILE", () => {
    expect(touchesSecuritySensitivePath(['scripts/ci/secret-scan.mjs'])).toBe(true);
    expect(touchesSecuritySensitivePath(['scripts/ci/validate-no-personal-paths.mjs'])).toBe(true);
    expect(touchesSecuritySensitivePath(['scripts/ci/validate-spdx-headers.mjs'])).toBe(true);
    expect(touchesSecuritySensitivePath(['scripts/ci/validate-configs.mjs'])).toBe(true);
  });

  it("flags the gate's own config files — tsc, vitest, eslint, prettier, commitlint, playwright, and Stryker all read their config from the PR's own checkout, so a PR that excludes tests in vitest.config.ts, narrows a tsconfig, widens .prettierignore, or trivializes a mutation config would pass the very gate it neutered; the package.json marker only catches rewiring the script LINE, not the config the tool reads", () => {
    expect(touchesSecuritySensitivePath(['vitest.config.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['vitest.setup.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['tsconfig.base.json'])).toBe(true);
    expect(touchesSecuritySensitivePath(['packages/engine/tsconfig.typecheck.json'])).toBe(true);
    expect(touchesSecuritySensitivePath(['eslint.config.js'])).toBe(true);
    expect(touchesSecuritySensitivePath(['.prettierignore'])).toBe(true);
    expect(touchesSecuritySensitivePath(['commitlint.config.js'])).toBe(true);
    expect(touchesSecuritySensitivePath(['apps/dashboard/e2e/playwright.config.ts'])).toBe(true);
    expect(touchesSecuritySensitivePath(['config/mutation/stryker.dashboard-ask.config.mjs'])).toBe(
      true,
    );
  });

  it('does not flag the flaky-test quarantine list — vitest never reads it (no gate exclusion), only the already-flagged scripts/ci reporting tools do, so editing it cannot narrow what the gate runs', () => {
    expect(touchesSecuritySensitivePath(['config/quarantine/flaky-tests.json'])).toBe(false);
  });

  it('does not flag the doc-freshness --check scripts outside scripts/ci/ — neutering a diagram/citation drift check lets stale docs merge, a quality concern, not a security enforcement bypass', () => {
    expect(touchesSecuritySensitivePath(['scripts/architecture/generate-diagram.mjs'])).toBe(false);
    expect(touchesSecuritySensitivePath(['scripts/citation/generate-citation.mjs'])).toBe(false);
    expect(touchesSecuritySensitivePath(['scripts/setup.mjs'])).toBe(false);
  });

  it("flags the operator-executed launcher scripts — root SETUP/START/STOP/RESTART/STATUS/WATCH-DASHBOARD.cmd/.sh and scripts/launchers/ — shell the operator runs by double-click, so a PR editing one injects commands straight onto the operator's machine, the same execute-on-the-maintainer-box class as the .husky/ hooks", () => {
    expect(touchesSecuritySensitivePath(['SETUP.cmd'])).toBe(true);
    expect(touchesSecuritySensitivePath(['SETUP.sh'])).toBe(true);
    expect(touchesSecuritySensitivePath(['START-DASHBOARD.cmd'])).toBe(true);
    expect(touchesSecuritySensitivePath(['STOP-DASHBOARD.sh'])).toBe(true);
    expect(touchesSecuritySensitivePath(['RESTART-DASHBOARD.cmd'])).toBe(true);
    expect(touchesSecuritySensitivePath(['STATUS-DASHBOARD.sh'])).toBe(true);
    expect(touchesSecuritySensitivePath(['WATCH-DASHBOARD.cmd'])).toBe(true);
    expect(touchesSecuritySensitivePath(['scripts/launchers/DEMO-DASHBOARD.cmd'])).toBe(true);
    expect(touchesSecuritySensitivePath(['scripts/launchers/FLY-DASHBOARD.cmd'])).toBe(true);
  });

  it('keeps the launcher markers extension-anchored: dashboard-named source and docs stay judged by their own per-file markers, not swept up by the launcher rule', () => {
    expect(touchesSecuritySensitivePath(['docs/dashboard.md'])).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/web/sparkline.ts'])).toBe(false);
  });

  it("flags .nvmrc — CI installs the gate's Node runtime from it (node-version-file in ci.yml), so a quiet downgrade re-runs every gate under an older runtime: the same gate-config class as the tsconfig/vitest markers", () => {
    expect(touchesSecuritySensitivePath(['.nvmrc'])).toBe(true);
  });

  it('flags .github/dependabot.yml — the config that mints automated dependency PRs: a quiet edit could enable insecure-external-code-execution (update jobs running external code with registry credentials), retarget a registry, or redirect target-branch away from protected main — the same supply-chain class as the package-manager manifests, outside .github/workflows and with no security keyword in its path', () => {
    expect(touchesSecuritySensitivePath(['.github/dependabot.yml'])).toBe(true);
  });

  it('does not flag the .github label/template metadata — label colors and issue/PR templates execute nothing and gate nothing', () => {
    expect(touchesSecuritySensitivePath(['.github/labels.json'])).toBe(false);
    expect(touchesSecuritySensitivePath(['.github/ISSUE_TEMPLATE/bug_report.yml'])).toBe(false);
    expect(touchesSecuritySensitivePath(['.github/PULL_REQUEST_TEMPLATE.md'])).toBe(false);
  });

  it('flags the ARCHITECT proposal parser that computes the safety tier (CONTROL_TOOL_SAFETY[tool]) the client trusts to auto-run "read" proposals without a click — a PR that mislabeled a write/destructive tool as "read" here would let it auto-execute (e.g. project_reset) with no operator confirmation, and the path carries no security keyword', () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/ask/architect-proposal.ts'])).toBe(
      true,
    );
  });

  it("flags read/mutate.ts — despite living under a directory named 'read', it is the store-mutation wrapper (deleteProject, resetProjectTelemetry, setTaskStatus, deleteTask, ratifySoulAmendment, ratifyFleetWisdomAmendment among others) every dashboard write API call goes through; a PR that weakened its fail-safe-to-false error handling or exposed a new dangerous mutation would carry no security keyword and match no other marker", () => {
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/read/mutate.ts'])).toBe(true);
  });

  it('flags docs/donations.json, docs/DONATE.md, and .github/FUNDING.yml — the donation address surface: a PR that swapped an address in the source data, the generated public page, or GitHub\'s own sponsor-button config would redirect real funds toward an attacker, the highest-value attack this repo will ever face, with no "guard"/"auth"/"security" keyword in any of the three paths', () => {
    expect(touchesSecuritySensitivePath(['docs/donations.json'])).toBe(true);
    expect(touchesSecuritySensitivePath(['docs/DONATE.md'])).toBe(true);
    expect(touchesSecuritySensitivePath(['.github/FUNDING.yml'])).toBe(true);
  });

  it('flags docs/DONATE.asc — the clearsigned copy of the address file that ci:donate requires to sign exactly docs/donations.json: a PR that swapped an address would re-sign it here, and a donor checking `gpg --verify` trusts this file, so it queues for a human beside the data it signs', () => {
    expect(touchesSecuritySensitivePath(['docs/DONATE.asc'])).toBe(true);
    expect(touchesSecuritySensitivePath(['docs/donate.asc'])).toBe(true);
  });

  it("flags docs/SIGNING-KEY.asc — the one public key ci:donate holds DONATE.asc to and the release ritual holds a new tag's signer to: a PR that swapped it alone would re-anchor both checks to an attacker's key before any address or tag changes, so it queues for a human beside the file it vouches for", () => {
    expect(touchesSecuritySensitivePath(['docs/SIGNING-KEY.asc'])).toBe(true);
    expect(touchesSecuritySensitivePath(['docs/signing-key.asc'])).toBe(true);
  });

  it('keeps the donation markers path-anchored: prose that only discusses donations, and the already-benign read-only docs/donations.json parser, stay unflagged', () => {
    expect(touchesSecuritySensitivePath(['docs/FOUNDATION.md'])).toBe(false);
    expect(touchesSecuritySensitivePath(['apps/dashboard/src/flight/donations.ts'])).toBe(false);
  });
});

describe('planPrReview', () => {
  it('merges a policy-green PR: gate passed, mergeable, no sensitive paths', () => {
    const decision = planPrReview(candidate());

    expect(decision).toMatchObject({ decision: 'merge' });
    expect(decision.reasoning).toContain('#12');
    expect(decision.reasoning).toContain('policy-green');
  });

  it('never merges a policy-green PR that edits the license grant, or renames it away — it queues for a human', () => {
    expect(planPrReview(candidate({ touchedPaths: ['LICENSE'] }))).toMatchObject({
      decision: 'queue-for-human',
    });
    expect(
      planPrReview(
        candidate({ touchedPaths: ['docs/old-license.txt'], renamedFromPaths: ['LICENSE'] }),
      ),
    ).toMatchObject({ decision: 'queue-for-human' });
  });

  it('requests changes when the gate failed', () => {
    const decision = planPrReview(candidate({ gateStatus: 'fail' }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('failed');
  });

  it('requests changes when the gate is still pending', () => {
    const decision = planPrReview(candidate({ gateStatus: 'pending' }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('still running');
  });

  it('queues for a human when no gating check reported at all — an unreported gate is no verdict, not "still running", and nothing the author can fix', () => {
    const decision = planPrReview(candidate({ gateStatus: 'unreported' }));

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('#12');
    expect(decision.reasoning).toContain('no gating check');
    expect(decision.reasoning).toContain("MASTERMIND's human eyes");
    // The old verdict asserted a run nobody observed: with zero checks
    // nothing may be running (a base outside CI's trigger filter, a fork's
    // first run awaiting approval, only "(optional)" checks reporting).
    expect(decision.reasoning).not.toContain('still running');
    expect(decision.reasoning).not.toContain('failed');
  });

  it('an unreported gate never outranks the security-hard rule', () => {
    const decision = planPrReview(
      candidate({ gateStatus: 'unreported', touchedPaths: ['.github/workflows/ci.yml'] }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('security-hard rule');
    expect(decision.reasoning).not.toContain('no gating check');
  });

  it('an unreported gate sits at the gate tier — judged ahead of the conflict verdict, exactly where a pending gate is', () => {
    const decision = planPrReview(candidate({ gateStatus: 'unreported', mergeable: false }));

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('no gating check');
    expect(decision.reasoning).not.toContain('conflicts');
  });

  it('an unreported gate plans nothing — queueing for a human posts no message', () => {
    const pr = candidate({ gateStatus: 'unreported' });
    const decision = planPrReview(pr);

    expect(decision.decision).toBe('queue-for-human');
    expect(planPrReviewCommands(pr, decision)).toEqual([]);
  });

  it('confirms a specific awaiting-approval reasoning when a matching action_required run was found — not the generic "nothing may be running" guess', () => {
    const decision = planPrReview(
      candidate({ gateStatus: 'unreported', awaitingApprovalRunIds: [4242] }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('#12');
    expect(decision.reasoning).toContain('4242');
    expect(decision.reasoning).toContain('action_required');
    expect(decision.reasoning).toContain('approve');
    expect(decision.reasoning).not.toContain('no gating check');
  });

  it('names every confirmed run id when more than one is awaiting approval on the same head', () => {
    const decision = planPrReview(
      candidate({ gateStatus: 'unreported', awaitingApprovalRunIds: [1, 2] }),
    );

    expect(decision.reasoning).toContain('1');
    expect(decision.reasoning).toContain('2');
  });

  it('an empty confirmed run-id list falls back to the generic unreported reasoning, same as absent', () => {
    const decision = planPrReview(
      candidate({ gateStatus: 'unreported', awaitingApprovalRunIds: [] }),
    );

    expect(decision.reasoning).toContain('no gating check');
  });

  it('an unreported gate with a confirmed run still outranks the security-hard rule the same way the generic reasoning does', () => {
    const decision = planPrReview(
      candidate({
        gateStatus: 'unreported',
        awaitingApprovalRunIds: [4242],
        touchedPaths: ['.github/workflows/ci.yml'],
      }),
    );

    expect(decision.reasoning).toContain('security-hard rule');
    expect(decision.reasoning).not.toContain('action_required');
  });

  it('requests changes when there are merge conflicts', () => {
    const decision = planPrReview(candidate({ mergeable: false }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('conflicts');
  });

  it('names the actual conflicting files when a local git apply --check confirmed them', () => {
    const decision = planPrReview(
      candidate({ mergeable: false, conflictingPaths: ['apps/dashboard/src/web/shell.ts'] }),
    );

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('apps/dashboard/src/web/shell.ts');
    expect(decision.reasoning).toContain('conflicts');
  });

  it('requests changes on an uncomputed merge state with honest reasoning — never a false conflicts claim', () => {
    const decision = planPrReview(candidate({ mergeable: false, mergeStateUnknown: true }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).not.toContain('conflicts');
    expect(decision.reasoning).toContain('not finished computing');
  });

  it('requests changes when the PR touches zero files — an empty diff cannot genuinely improve the tree, so a green gate must not carry it to a merge', () => {
    const decision = planPrReview(candidate({ touchedPaths: [] }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('touches no files');
  });

  it('queues for a human when gh enumerated fewer paths than the changed-file total — a truncated files list (gh caps it at 100) means the security sweep cannot claim to have checked every path', () => {
    const decision = planPrReview(
      candidate({ touchedPaths: ['docs/a.md', 'docs/b.md'], changedFiles: 150 }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('150');
    expect(decision.reasoning).toContain('truncated');
  });

  it('ranks truncation above the empty-diff verdict: zero enumerated paths with a positive changed-file total is a truncated list, not an empty diff', () => {
    const decision = planPrReview(candidate({ touchedPaths: [], changedFiles: 5 }));

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('truncated');
  });

  it('still merges when the changed-file total matches the enumerated paths — the truncation guard only narrows', () => {
    const decision = planPrReview(candidate({ changedFiles: 1 }));

    expect(decision).toMatchObject({ decision: 'merge' });
  });

  it('queues for a human when the enumerated paths sit AT the 100-entry cap and gh reported no changed-file total — an unconfirmed total cannot confirm the sweep saw every path', () => {
    const decision = planPrReview(
      candidate({
        touchedPaths: Array.from({ length: 100 }, (_, i) => `docs/note-${i}.md`),
      }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('100');
    expect(decision.reasoning).toContain('truncated');
  });

  it('queues for a human when the files list itself was never assessed — a garbage gh files value must not masquerade as an empty diff, since the security sweep then checked nothing', () => {
    const decision = planPrReview(candidate({ touchedPaths: [], touchedPathsUnassessed: true }));

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('files list');
    expect(decision.reasoning).not.toContain('touches no files');
  });

  it('ranks the unassessed-files guard above the empty-diff verdict even with paths enumerated — a partially-dropped list cannot back a complete security sweep', () => {
    const decision = planPrReview(
      candidate({ touchedPaths: ['docs/a.md'], touchedPathsUnassessed: true }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
  });

  it('treats a negative changed-file total as unconfirmed rather than "not truncated" — garbage at the cap fails closed toward a human, never toward a merge', () => {
    const decision = planPrReview(
      candidate({
        touchedPaths: Array.from({ length: 100 }, (_, i) => `docs/note-${i}.md`),
        changedFiles: -5,
      }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
  });

  it('still merges an absent changed-file total when the enumerated list sits UNDER the cap — gh truncates only at the cap, so an under-cap list is complete', () => {
    const decision = planPrReview(candidate({ touchedPaths: ['docs/a.md'] }));

    expect(decision).toMatchObject({ decision: 'merge' });
  });

  it('still merges at the cap when the confirmed total matches it exactly — a complete 100-file enumeration is not truncation', () => {
    const decision = planPrReview(
      candidate({
        touchedPaths: Array.from({ length: 100 }, (_, i) => `docs/note-${i}.md`),
        changedFiles: 100,
      }),
    );

    expect(decision).toMatchObject({ decision: 'merge' });
  });

  it('lets the security-hard rule win over truncation when a sensitive path is already visible in the partial list', () => {
    const decision = planPrReview(
      candidate({
        touchedPaths: ['apps/dashboard/src/server/security.ts'],
        changedFiles: 150,
      }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('security-hard rule');
  });

  it('queues for a human when a security-sensitive path is touched, even with a green gate', () => {
    const decision = planPrReview(
      candidate({ touchedPaths: ['apps/dashboard/src/server/security.ts'] }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('security-hard rule');
  });

  it('queues for a human even when the gate failed too — security always wins', () => {
    const decision = planPrReview(
      candidate({
        gateStatus: 'fail',
        mergeable: false,
        touchedPaths: ['apps/dashboard/src/flight/worktree-guard.ts'],
      }),
    );

    expect(decision.decision).toBe('queue-for-human');
  });

  it('queues an otherwise policy-green PR for a human when no reviewed head SHA was captured — an unpinned merge would reopen the review-to-merge TOCTOU window', () => {
    const pinless: PrReviewCandidate = {
      number: 12,
      title: 'Fix flaky sparkline test',
      gateStatus: 'pass',
      mergeable: true,
      touchedPaths: ['apps/dashboard/src/web/sparkline.ts'],
      baseRefName: 'main',
      additions: 12,
      deletions: 3,
      renamedFromPaths: [],
      unresolvedReviewThreads: 0,
    };

    const decision = planPrReview(pinless);

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('pinned');
  });
});

describe('planPrReviewCommands', () => {
  it('plans an approve review followed by a squash merge for a merge decision', () => {
    const pr = candidate();
    const decision = planPrReview(pr);

    expect(planPrReviewCommands(pr, decision)).toEqual([
      {
        command: 'gh',
        args: ['pr', 'review', '12', '--approve', '--body', decision.reasoning],
        details: 'approving #12 — policy-green',
      },
      {
        command: 'gh',
        args: [
          'pr',
          'merge',
          '12',
          '--squash',
          '--match-head-commit',
          '0123456789abcdef0123456789abcdef01234567',
        ],
        details: 'merging #12 (squash, head pinned to 01234567)',
      },
    ]);
  });

  it('pins the merge to the reviewed head SHA when the candidate carries one — a commit pushed between review and merge must not slip into the squash', () => {
    const pr = candidate({ headRefOid: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678' });
    const decision = planPrReview(pr);

    expect(planPrReviewCommands(pr, decision)[1]).toEqual({
      command: 'gh',
      args: [
        'pr',
        'merge',
        '12',
        '--squash',
        '--match-head-commit',
        'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
      ],
      details: 'merging #12 (squash, head pinned to a1b2c3d4)',
    });
  });

  it('fails closed on a merge decision for a candidate with no reviewed head SHA — the command layer never plans an unpinned merge', () => {
    const { headRefOid: _dropped, ...pinless } = candidate();

    expect(() =>
      planPrReviewCommands(pinless, {
        decision: 'merge',
        reasoning: 'a merge decision a buggy or bypassing caller might hand over',
      }),
    ).toThrow(/unpinned merge/);
  });

  it('plans only a request-changes review, never a merge', () => {
    const pr = candidate({ gateStatus: 'fail' });
    const decision = planPrReview(pr);

    expect(planPrReviewCommands(pr, decision)).toEqual([
      {
        command: 'gh',
        args: ['pr', 'review', '12', '--request-changes', '--body', decision.reasoning],
        details: 'requesting changes on #12',
      },
    ]);
  });

  it('plans NOTHING for queue-for-human — the routing is internal, not a message', () => {
    // Operator, 2026-09-09: this used to publish decision.reasoning verbatim
    // on the contributor's PR. That text is written for the MAINTAINER — it
    // names the internal rule and refers to the operator in the third person
    // — so on a contributor's PR it addressed nobody. Queueing for a human
    // is routing; the maintainer sees it in the KEEPER panel, and a human
    // who wants to say something says it in their own voice.
    const pr = candidate({ touchedPaths: ['apps/dashboard/src/server/security.ts'] });
    const decision = planPrReview(pr);

    expect(decision.decision).toBe('queue-for-human');
    expect(planPrReviewCommands(pr, decision)).toEqual([]);
  });
});

describe('planPrReviewBatch', () => {
  it('plans a decision and its commands for every PR, independently', () => {
    const prs = [candidate({ number: 1 }), candidate({ number: 2, gateStatus: 'fail' })];

    const plans = planPrReviewBatch(prs);

    expect(plans).toHaveLength(2);
    expect(plans[0]).toMatchObject({ pr: prs[0], decision: { decision: 'merge' } });
    expect(plans[1]).toMatchObject({ pr: prs[1], decision: { decision: 'request-changes' } });
    expect(plans[0]?.commands).toEqual(planPrReviewCommands(prs[0]!, plans[0]!.decision));
  });

  it('returns an empty array for an empty PR batch', () => {
    expect(planPrReviewBatch([])).toEqual([]);
  });
});

describe('fetchOpenPrCandidates', () => {
  it('calls gh pr list with the expected argv', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: '[]' });

    await fetchOpenPrCandidates(exec);

    expect(exec).toHaveBeenCalledWith('gh', [
      'pr',
      'list',
      '--state',
      'open',
      '--limit',
      String(MAX_PR_LIST_CANDIDATES),
      '--json',
      'number,title,author,mergeable,mergeStateStatus,baseRefName,headRefOid,statusCheckRollup,files,labels,changedFiles,additions,deletions,latestReviews,isDraft,autoMergeRequest,reviews,url',
    ]);
  });

  it("passes an explicit --limit — gh pr list's default caps the fetch at the 30 newest PRs, so without it the oldest open PRs silently never receive any verdict", async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: '[]' });

    await fetchOpenPrCandidates(exec);

    const argv = (exec as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as readonly string[];
    const limitFlag = argv.indexOf('--limit');
    expect(limitFlag).toBeGreaterThan(-1);
    expect(Number(argv[limitFlag + 1])).toBe(MAX_PR_LIST_CANDIDATES);
    // The cap must WIDEN gh's default (30), never narrow it — a lower value
    // would shrink the ritual's coverage instead of fixing the silent gap.
    expect(MAX_PR_LIST_CANDIDATES).toBeGreaterThan(30);
  });

  it('captures the additions/deletions totals gh reports, so the size guard can judge them', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 15,
          title: 'Big sweep',
          mergeable: 'MERGEABLE',
          additions: 900,
          deletions: 350,
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/HELLO.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.additions).toBe(900);
    expect(prs[0]?.deletions).toBe(350);
  });

  it('leaves additions/deletions absent when gh reports a non-numeric value — an unassessed size beats judging garbage', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 16, title: 'Odd counts', mergeable: 'MERGEABLE', additions: '900', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('additions');
    expect(prs[0]).not.toHaveProperty('deletions');
  });

  it('marks touchedPathsUnassessed when gh reports a non-array files value — an unreported files list must not masquerade as a confirmed-empty diff', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 17, title: 'No files key', mergeable: 'MERGEABLE', files: 'garbage' },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.touchedPaths).toEqual([]);
    expect(prs[0]?.touchedPathsUnassessed).toBe(true);
  });

  it('marks touchedPathsUnassessed when a files entry carries a non-string path — a silently-dropped path is an unswept path', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 18,
          title: 'Partial files',
          mergeable: 'MERGEABLE',
          files: [{ path: 42 }, { path: 'docs/a.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.touchedPaths).toEqual(['docs/a.md']);
    expect(prs[0]?.touchedPathsUnassessed).toBe(true);
  });

  it('leaves touchedPathsUnassessed absent for a real files array — a confirmed-empty diff keeps its request-changes verdict', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 19, title: 'Truly empty', mergeable: 'MERGEABLE', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('touchedPathsUnassessed');
  });

  it('leaves negative or fractional additions/deletions absent — only a non-negative integer is a confirmed line count', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 16,
          title: 'Garbage counts',
          mergeable: 'MERGEABLE',
          additions: -900,
          deletions: 3.5,
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('additions');
    expect(prs[0]).not.toHaveProperty('deletions');
  });

  it('captures the changed-file total gh reports, so the truncation guard can compare it against the enumerated paths', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 17,
          title: 'Wide sweep',
          mergeable: 'MERGEABLE',
          changedFiles: 150,
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/HELLO.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.changedFiles).toBe(150);
  });

  it('leaves changedFiles absent when gh reports a non-numeric value — an unassessed total beats judging garbage', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 18, title: 'Odd total', mergeable: 'MERGEABLE', changedFiles: '150', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('changedFiles');
  });

  it('drops a negative changed-file total to absent — only a non-negative integer can confirm the enumeration is complete', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 18, title: 'Bad total', mergeable: 'MERGEABLE', changedFiles: -5, files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('changedFiles');
  });

  it('defaults touchedPaths to empty when gh reports a non-array files value — malformed output beats a crash, not a guess', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 19, title: 'Odd files', mergeable: 'MERGEABLE', files: 'oops' },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.touchedPaths).toEqual([]);
  });

  it('captures the head commit SHA gh reports, so a planned merge can pin the exact reviewed commit', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 9,
          title: 'Pin me',
          mergeable: 'MERGEABLE',
          headRefOid: 'deadbeef00112233445566778899aabbccddeeff',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.headRefOid).toBe('deadbeef00112233445566778899aabbccddeeff');
  });

  it('captures the base branch gh reports, so the canonical-base guard can confirm the PR targets main', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 14,
          title: 'Targets main',
          mergeable: 'MERGEABLE',
          baseRefName: 'main',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.baseRefName).toBe('main');
  });

  it('leaves baseRefName absent when gh reports a non-string or empty value — an unconfirmed base fails closed toward a human, never a wrong-branch merge', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 15, title: 'No base', mergeable: 'MERGEABLE', baseRefName: 7, files: [] },
        { number: 16, title: 'Empty base', mergeable: 'MERGEABLE', baseRefName: '', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('baseRefName');
    expect(prs[1]).not.toHaveProperty('baseRefName');
  });

  it('leaves headRefOid absent when gh reports a non-string or empty value — an unpinned merge beats passing garbage argv to gh', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 10, title: 'No oid', mergeable: 'MERGEABLE', headRefOid: 42, files: [] },
        { number: 11, title: 'Empty oid', mergeable: 'MERGEABLE', headRefOid: '', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('headRefOid');
    expect(prs[1]).not.toHaveProperty('headRefOid');
  });

  it('parses a well-formed PR into a candidate with a derived pass gate status', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 3,
          title: 'Add feature',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }, { conclusion: 'SUCCESS' }],
          files: [{ path: 'apps/dashboard/src/web/gauge.ts' }],
          // Confirmed-empty label/review reports keep the candidate free of
          // the unassessed flags an unreadable report would mint.
          labels: [],
          latestReviews: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs).toEqual([
      {
        number: 3,
        title: 'Add feature',
        gateStatus: 'pass',
        mergeable: true,
        touchedPaths: ['apps/dashboard/src/web/gauge.ts'],
      },
    ]);
  });

  it('derives a fail gate status when any check failed', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 4,
          title: 'Broken PR',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }, { conclusion: 'FAILURE' }],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.gateStatus).toBe('fail');
  });

  it('derives a fail gate status for terminal non-success conclusions — a cancelled run is not "still running"', async () => {
    const terminalConclusions = [
      'CANCELLED',
      'TIMED_OUT',
      'ACTION_REQUIRED',
      'STARTUP_FAILURE',
      'STALE',
    ];
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify(
        terminalConclusions.map((conclusion, index) => ({
          number: 20 + index,
          title: `Terminal ${conclusion}`,
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }, { conclusion }],
          files: [],
        })),
      ),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.gateStatus)).toEqual(['fail', 'fail', 'fail', 'fail', 'fail']);
  });

  it('derives a fail gate status when a commit-status entry reports state FAILURE or ERROR — gh mixes StatusContext entries (context/state) into statusCheckRollup, and a red external status is not "still running"', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 40,
          title: 'External status failed',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [
            { name: 'verify (ubuntu-latest)', conclusion: 'SUCCESS' },
            { context: 'ci/external: build', state: 'FAILURE' },
          ],
          files: [],
        },
        {
          number: 41,
          title: 'External status errored',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ context: 'ci/external: build', state: 'ERROR' }],
          files: [],
        },
        {
          // Pins the deliberate conservative half: a green commit status does
          // NOT count toward a pass — only conclusion-SUCCESS CheckRuns may
          // pass the gate, since recognizing a green status could only WIDEN
          // what auto-merges, and every check in this ritual may only narrow.
          number: 42,
          title: 'External status green',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [
            { name: 'verify (ubuntu-latest)', conclusion: 'SUCCESS' },
            { context: 'ci/external: build', state: 'SUCCESS' },
          ],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.gateStatus)).toEqual(['fail', 'fail', 'pending']);
  });

  it('derives a pending gate status when a gating check exists but has not concluded', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 6,
          title: 'Still running',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }, { conclusion: null }],
          files: [],
        },
        {
          number: 7,
          title: 'Queued, not started',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [
            { name: 'verify (ubuntu-latest)', status: 'QUEUED', conclusion: null },
          ],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.gateStatus)).toEqual(['pending', 'pending']);
  });

  it('derives an unreported gate status when NO gating check exists — an absent rollup, an empty one, or only "(optional)" checks: nothing is "still running" there', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 5, title: 'No rollup at all', mergeable: 'MERGEABLE', files: [] },
        {
          number: 8,
          title: 'Empty rollup — CI never triggered for this base',
          mergeable: 'MERGEABLE',
          baseRefName: 'autopilot/flight',
          statusCheckRollup: [],
          files: [],
        },
        {
          number: 9,
          title: 'Rollup is not a list',
          mergeable: 'MERGEABLE',
          statusCheckRollup: 'oops',
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.gateStatus)).toEqual(['unreported', 'unreported', 'unreported']);
  });

  it('survives a null or garbage entry in statusCheckRollup — an unreadable check cannot confirm a pass, so the gate stays pending instead of a TypeError crashing the whole fetch', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 7,
          title: 'Null check entry',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [null, { conclusion: 'SUCCESS' }],
          files: [],
        },
        {
          number: 8,
          title: 'Garbage check entry',
          mergeable: 'MERGEABLE',
          statusCheckRollup: ['oops', { conclusion: 'SUCCESS' }],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.gateStatus)).toEqual(['pending', 'pending']);
  });

  it('ignores checks named (optional) when rolling up the gate status', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 9,
          title: 'Optional informational check failed',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [
            { name: 'verify (ubuntu-latest)', conclusion: 'SUCCESS' },
            { name: 'reuse lint (optional)', conclusion: 'FAILURE' },
          ],
          files: [],
        },
        {
          number: 10,
          title: 'Only optional checks reported',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ name: 'reuse lint (optional)', conclusion: 'FAILURE' }],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    // Only optional checks reporting is no verdict at all — unreported, the
    // same as no checks, never a pass and never "still running".
    expect(prs.map((pr) => pr.gateStatus)).toEqual(['pass', 'unreported']);
  });

  it('excludes draft PRs from the sweep — a draft is its author saying "not ready", so no automated verdict may touch it', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 30,
          title: 'Draft: work in progress',
          isDraft: true,
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/HELLO.md' }],
        },
        {
          number: 31,
          title: 'Ready for review',
          isDraft: false,
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/HELLO.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.number)).toEqual([31]);
  });

  it('treats a non-boolean isDraft as not-a-draft — defensive parsing fails toward reviewing, never silently skipping', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 32, title: 'Odd isDraft', isDraft: 'yes', mergeable: 'MERGEABLE', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.number)).toEqual([32]);
  });

  it('treats an unclear mergeable state as not mergeable', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 7, title: 'Conflicting', mergeable: 'CONFLICTING', files: [] },
        { number: 8, title: 'Unknown', mergeable: 'UNKNOWN', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.mergeable)).toEqual([false, false]);
  });

  it('marks only an uncomputed merge state as unknown — CONFLICTING is a real conflicts verdict', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 7, title: 'Conflicting', mergeable: 'CONFLICTING', files: [] },
        { number: 8, title: 'Unknown', mergeable: 'UNKNOWN', files: [] },
        { number: 9, title: 'Missing state', files: [] },
        { number: 10, title: 'Clean', mergeable: 'MERGEABLE', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs.map((pr) => pr.mergeStateUnknown)).toEqual([undefined, true, true, undefined]);
  });

  it('drops entries missing a numeric number or string title', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 1, title: 'Valid', mergeable: 'MERGEABLE', files: [] },
        { number: 'not-a-number', title: 'Bad number' },
        { title: 'Missing number' },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs).toHaveLength(1);
    expect(prs[0]?.number).toBe(1);
  });

  it('returns an empty array on a non-zero exit', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });

    expect(await fetchOpenPrCandidates(exec)).toEqual([]);
  });

  it('returns an empty array on unparseable stdout', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: 'not json' });

    expect(await fetchOpenPrCandidates(exec)).toEqual([]);
  });

  it('returns an empty array when stdout parses to a non-array', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: '{"not":"an array"}' });

    expect(await fetchOpenPrCandidates(exec)).toEqual([]);
  });
});

describe('assessPrAlreadyApplied', () => {
  it('reports true when the diff reverse-applies cleanly on a tree that stands in for the base, feeding git apply the fetched patch', async () => {
    let patchPath = '';
    let patchContents = '';
    const exec: CliExec = vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      if (args[0] === 'status') return { code: 0, stdout: '' }; // clean tree
      if (args[0] === 'merge-base') return { code: 1, stdout: '' }; // history excludes the PR head
      patchPath = args[args.length - 1] ?? '';
      patchContents = readFileSync(patchPath, 'utf8');
      return { code: 0, stdout: '' };
    });

    const verdict = await assessPrAlreadyApplied(12, exec, HEAD_SHA);

    expect(verdict).toBe(true);
    expect(exec).toHaveBeenNthCalledWith(1, 'gh', ['pr', 'diff', '12']);
    expect(exec).toHaveBeenNthCalledWith(2, 'git', ['apply', '--reverse', '--check', patchPath]);
    expect(patchContents).toBe('diff --git a/x b/x\n');
  });

  it('reports false when the diff does not reverse-apply', async () => {
    const exec: CliExec = vi.fn(async (bin) =>
      bin === 'gh'
        ? { code: 0, stdout: 'diff --git a/x b/x\n' }
        : { code: 1, stdout: 'error: patch failed' },
    );

    expect(await assessPrAlreadyApplied(12, exec)).toBe(false);
  });

  it('reports not-assessed when the diff fetch fails, without running git', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });

    expect(await assessPrAlreadyApplied(12, exec)).toBeUndefined();
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('reports not-assessed for an empty diff, without running git', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: '  \n' });

    expect(await assessPrAlreadyApplied(12, exec)).toBeUndefined();
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('removes the temp patch file even when the check fails', async () => {
    let patchPath = '';
    const exec: CliExec = vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      patchPath = args[args.length - 1] ?? '';
      return { code: 1, stdout: '' };
    });

    await assessPrAlreadyApplied(12, exec);

    expect(patchPath).not.toBe('');
    expect(existsSync(patchPath)).toBe(false);
  });
});

describe('annotateAlreadyApplied', () => {
  it('passes a truncated-list candidate through without spending a gh pr diff call — truncation already queues it for a human, so no diff verdict could change the decision', async () => {
    const pr = candidate({ changedFiles: 150 });
    const exec: CliExec = vi.fn();

    const annotated = await annotateAlreadyApplied([pr], exec);

    expect(exec).not.toHaveBeenCalled();
    expect(annotated[0]).toBe(pr);
  });

  it('annotates a non-security candidate with the reverse-apply verdict, immutably', async () => {
    const pr = candidate();
    const exec: CliExec = vi.fn(async (bin, args) => ({
      // A clean tree whose history excludes the PR head stands in for the
      // base, so the clean reverse-apply below mints the positive verdict.
      code: args[0] === 'merge-base' ? 1 : 0,
      stdout: bin === 'gh' ? 'diff --git a/x b/x\n' : '',
    }));

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated?.alreadyApplied).toBe(true);
    expect('alreadyApplied' in pr).toBe(false);
  });

  it('assesses a candidate with no headRefOid without passing one through — the tree stand-in confirmation is left not-assessed', async () => {
    const { headRefOid: _headRefOid, ...pr } = candidate();
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1, // reverse-apply fails: not already applied
      stdout: bin === 'gh' ? 'diff --git a/x b/x\n' : '',
    }));

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated?.alreadyApplied).toBe(false);
    expect(exec).toHaveBeenCalledTimes(2); // diff + reverse check only, no tree stand-in spend
  });

  it('passes security-sensitive candidates through without spending a gh call', async () => {
    const pr = candidate({ touchedPaths: ['apps/dashboard/src/server/security.ts'] });
    const exec: CliExec = vi.fn();

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated).toBe(pr);
    expect(exec).not.toHaveBeenCalled();
  });

  it('passes the candidate through unchanged when the verdict is not-assessed', async () => {
    const pr = candidate();
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated).toBe(pr);
    expect(annotated && 'alreadyApplied' in annotated).toBe(false);
  });

  it('passes a viewer-authored candidate through without spending a gh pr diff call — self-authorship already queues it for a human, so no diff verdict could change the decision', async () => {
    const pr = candidate({ viewerIsAuthor: true });
    const exec: CliExec = vi.fn();

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated).toBe(pr);
    expect(exec).not.toHaveBeenCalled();
  });

  it('passes a zero-file candidate through without spending a gh pr diff call — an empty diff already requests changes ahead of every diff verdict, and the fetch could only return an empty diff that assesses nothing', async () => {
    const pr = candidate({ touchedPaths: [] });
    const exec: CliExec = vi.fn();

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated).toBe(pr);
    expect(exec).not.toHaveBeenCalled();
  });

  it('passes a touchedPathsUnassessed candidate through without spending a gh pr diff call — an unreadable files list already queues it for a human ahead of every diff verdict', async () => {
    const pr = candidate({ touchedPaths: ['docs/a.md'], touchedPathsUnassessed: true });
    const exec: CliExec = vi.fn();

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated).toBe(pr);
    expect(exec).not.toHaveBeenCalled();
  });

  it('requests the forward conflict-path check for a gh-confirmed conflict and folds the paths in', async () => {
    const pr = candidate({ mergeable: false });
    const exec: CliExec = vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      if (args.includes('--reverse')) return { code: 1, stdout: '' };
      if (args[0] === 'status') return { code: 0, stdout: '' }; // clean tree
      if (args[0] === 'merge-base') return { code: 1, stdout: '' }; // history excludes the PR head
      return { code: 1, stdout: '', stderr: 'error: patch failed: x.ts:3\n' };
    });

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated?.conflictingPaths).toEqual(['x.ts']);
    expect(exec).toHaveBeenCalledTimes(5); // diff + reverse check + tree stand-in (status, ancestry) + forward check
  });

  it('does not request the forward conflict-path check for a mergeable candidate — the reverse-apply failure there means nothing about a conflict', async () => {
    const pr = candidate({ mergeable: true });
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1,
      stdout: bin === 'gh' ? 'diff --git a/x b/x\n' : '',
    }));

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated && 'conflictingPaths' in annotated).toBe(false);
    expect(exec).toHaveBeenCalledTimes(2);
  });

  it('does not request the forward conflict-path check for an uncomputed merge state — nothing to name yet', async () => {
    const pr = candidate({ mergeable: false, mergeStateUnknown: true });
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1,
      stdout: bin === 'gh' ? 'diff --git a/x b/x\n' : '',
    }));

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated && 'conflictingPaths' in annotated).toBe(false);
    expect(exec).toHaveBeenCalledTimes(2);
  });
});

describe('executePrReviewCommands', () => {
  it('runs every planned command through exec, in order, and pairs each with its result', async () => {
    const pr = candidate();
    const decision = planPrReview(pr);
    const commands = planPrReviewCommands(pr, decision);
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 0, stdout: 'approved' })
      .mockResolvedValueOnce({ code: 0, stdout: 'merged' });

    const results = await executePrReviewCommands(commands, exec);

    expect(exec).toHaveBeenNthCalledWith(1, 'gh', [
      'pr',
      'review',
      '12',
      '--approve',
      '--body',
      decision.reasoning,
    ]);
    expect(exec).toHaveBeenNthCalledWith(2, 'gh', [
      'pr',
      'merge',
      '12',
      '--squash',
      '--match-head-commit',
      '0123456789abcdef0123456789abcdef01234567',
    ]);
    expect(results).toEqual([
      { command: commands[0], code: 0, stdout: 'approved' },
      { command: commands[1], code: 0, stdout: 'merged' },
    ]);
  });

  it('stops after the first failing command instead of continuing', async () => {
    const pr = candidate();
    const decision = planPrReview(pr);
    const commands = planPrReviewCommands(pr, decision);
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 1, stdout: 'approve failed' })
      .mockResolvedValueOnce({ code: 0, stdout: 'merged' });

    const results = await executePrReviewCommands(commands, exec);

    expect(exec).toHaveBeenCalledTimes(1);
    expect(results).toEqual([{ command: commands[0], code: 1, stdout: 'approve failed' }]);
  });

  it('returns an empty array for an empty plan without calling exec', async () => {
    const exec: CliExec = vi.fn();

    expect(await executePrReviewCommands([], exec)).toEqual([]);
    expect(exec).not.toHaveBeenCalled();
  });
});

describe('resolvePrReviewAutoMergePolicy', () => {
  it("defaults to 'green' when AUTOPILOT_PR_AUTOMERGE is unset or unrecognized", () => {
    expect(resolvePrReviewAutoMergePolicy({})).toBe('green');
    expect(resolvePrReviewAutoMergePolicy({ AUTOPILOT_PR_AUTOMERGE: 'no' })).toBe('green');
  });

  it("disables auto-merge only on the explicit value 'off' — any case, padding tolerated", () => {
    expect(resolvePrReviewAutoMergePolicy({ AUTOPILOT_PR_AUTOMERGE: 'off' })).toBe('off');
    expect(resolvePrReviewAutoMergePolicy({ AUTOPILOT_PR_AUTOMERGE: ' OFF ' })).toBe('off');
  });
});

describe('planPrReview with the auto-merge policy lever', () => {
  const policyGreen: PrReviewCandidate = {
    number: 91,
    title: 'docs: clarify a paragraph',
    baseRefName: 'main',
    gateStatus: 'pass',
    mergeable: true,
    touchedPaths: ['docs/HELLO.md'],
    headRefOid: '0123456789abcdef0123456789abcdef01234567',
    additions: 4,
    deletions: 2,
    renamedFromPaths: [],
    unresolvedReviewThreads: 0,
  };

  it("policy 'off' turns a policy-green merge into queue-for-human, naming the lever", () => {
    const decision = planPrReview(policyGreen, 'off');

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('AUTOPILOT_PR_AUTOMERGE=off');
  });

  it("policy 'off' changes nothing for red-gate or security-touching PRs", () => {
    const redGate = planPrReview({ ...policyGreen, gateStatus: 'fail' }, 'off');
    expect(redGate.decision).toBe('request-changes');

    const security = planPrReview(
      { ...policyGreen, touchedPaths: ['packages/engine/src/guard.ts'] },
      'off',
    );
    expect(security.decision).toBe('queue-for-human');
    expect(security.reasoning).not.toContain('AUTOPILOT_PR_AUTOMERGE');
  });

  it('planPrReviewBatch threads an explicit policy to every PR', () => {
    const plans = planPrReviewBatch([policyGreen], 'off');

    expect(plans[0]?.decision.decision).toBe('queue-for-human');
    // A queued PR plans no commands at all — the routing is internal.
    expect(plans[0]?.commands).toEqual([]);
  });

  it('planPrReviewBatch defaults from the environment, still merging when unset', () => {
    delete process.env['AUTOPILOT_PR_AUTOMERGE'];

    const plans = planPrReviewBatch([policyGreen]);

    expect(plans[0]?.decision.decision).toBe('merge');
  });
});

describe('planPrReview verify-necessity (already-applied PRs)', () => {
  const applied: PrReviewCandidate = {
    number: 92,
    title: 'fix: something already landed',
    gateStatus: 'pass',
    mergeable: true,
    touchedPaths: ['docs/HELLO.md'],
    alreadyApplied: true,
  };

  it('requests changes on an otherwise policy-green PR whose diff is already in the tree', () => {
    const decision = planPrReview(applied);

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('already present in the current tree');
  });

  it('security-hard still wins: an already-applied security-touching PR queues for a human', () => {
    const security = planPrReview({
      ...applied,
      touchedPaths: ['packages/engine/src/guard.ts'],
    });

    expect(security.decision).toBe('queue-for-human');
  });

  it('outranks the gate: an already-applied red-gate PR reports the necessity reason', () => {
    const redGate = planPrReview({ ...applied, gateStatus: 'fail' });

    expect(redGate.decision).toBe('request-changes');
    expect(redGate.reasoning).toContain('already present');
  });

  it('an unassessed candidate (field absent) still merges when policy-green', () => {
    const unassessed: PrReviewCandidate = {
      number: 93,
      title: 'docs: tweak a sentence',
      baseRefName: 'main',
      gateStatus: 'pass',
      mergeable: true,
      touchedPaths: ['docs/HELLO.md'],
      headRefOid: '0123456789abcdef0123456789abcdef01234567',
      additions: 4,
      deletions: 2,
      renamedFromPaths: [],
      unresolvedReviewThreads: 0,
    };

    expect(planPrReview(unassessed).decision).toBe('merge');
  });
});

describe('planPrReview content judgment (binary diffs)', () => {
  const binary: PrReviewCandidate = {
    number: 94,
    title: 'chore: refresh the logo asset',
    gateStatus: 'pass',
    mergeable: true,
    touchedPaths: ['docs/logo.png'],
    hasBinaryDiff: true,
  };

  it('queues an otherwise policy-green PR for a human when its diff carries binary content byte-review cannot read', () => {
    const decision = planPrReview(binary);

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('binary');
  });

  it('outranks the gate: no automated review verdict gets posted on bytes the ritual cannot read', () => {
    const redGate = planPrReview({ ...binary, gateStatus: 'fail' });

    expect(redGate.decision).toBe('queue-for-human');
    expect(redGate.reasoning).toContain('binary');
  });

  it('security-hard still wins: a binary-carrying security-touching PR reports the security reason', () => {
    const security = planPrReview({ ...binary, touchedPaths: ['packages/engine/src/guard.ts'] });

    expect(security.decision).toBe('queue-for-human');
    expect(security.reasoning).toContain('security-hard rule');
  });

  it('an unassessed candidate (field absent) still merges when policy-green', () => {
    expect(planPrReview(candidate()).decision).toBe('merge');
  });
});

describe('assessPrDiff (binary content detection)', () => {
  it('flags a "Binary files ... differ" diff and skips the reverse-apply spawn — the API diff omits the payload, so the check could never pass anyway', async () => {
    const exec: CliExec = vi.fn(async () => ({
      code: 0,
      stdout: 'diff --git a/logo.png b/logo.png\nBinary files a/logo.png and b/logo.png differ\n',
    }));

    expect(await assessPrDiff(12, exec)).toEqual({ hasBinaryDiff: true, renamedFromPaths: [] });
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('flags a "GIT binary patch" diff the same way', async () => {
    const exec: CliExec = vi.fn(async () => ({
      code: 0,
      stdout: 'diff --git a/x.bin b/x.bin\nGIT binary patch\nliteral 8\n',
    }));

    expect(await assessPrDiff(12, exec)).toEqual({ hasBinaryDiff: true, renamedFromPaths: [] });
  });

  it('does not flag a text diff that merely ADDS a line quoting a binary marker — diff body lines start with +/-/space, never at column 0', async () => {
    const exec: CliExec = vi.fn(async (bin, args) => ({
      code: args[0] === 'merge-base' ? 1 : 0,
      stdout: bin === 'gh' ? 'diff --git a/x.md b/x.md\n+Binary files a/x and b/x differ\n' : '',
    }));

    expect(await assessPrDiff(12, exec, { headRefOid: HEAD_SHA })).toEqual({
      alreadyApplied: true,
      hasBinaryDiff: false,
      renamedFromPaths: [],
    });
  });

  it('assesses nothing on a failed diff fetch', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });

    expect(await assessPrDiff(12, exec)).toEqual({});
    expect(exec).toHaveBeenCalledTimes(1);
  });
});

describe('parseDiffRenameSources', () => {
  it("extracts the OLD path from a rename header pair — the path gh's files list no longer shows", () => {
    const diff =
      'diff --git a/packages/engine/src/firing.ts b/packages/engine/src/util2.ts\n' +
      'similarity index 97%\n' +
      'rename from packages/engine/src/firing.ts\n' +
      'rename to packages/engine/src/util2.ts\n';

    expect(parseDiffRenameSources(diff)).toEqual(['packages/engine/src/firing.ts']);
  });

  it('strips git core-quoting from a rename-from path with special characters', () => {
    const diff = 'rename from "docs/we ird.md"\nrename to docs/weird.md\n';

    expect(parseDiffRenameSources(diff)).toEqual(['docs/we ird.md']);
  });

  it('never matches a diff BODY line quoting the header — real headers sit at column 0', () => {
    const diff = 'diff --git a/x.md b/x.md\n+rename from packages/engine/src/firing.ts\n';

    expect(parseDiffRenameSources(diff)).toEqual([]);
  });

  it('returns nothing for a rename-free diff', () => {
    expect(parseDiffRenameSources('diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n')).toEqual(
      [],
    );
  });
});

describe('assessPrDiff rename-source capture', () => {
  it('captures rename-from paths off the same fetched diff — no extra gh spend', async () => {
    const diff =
      'diff --git a/packages/engine/src/firing.ts b/packages/engine/src/util2.ts\n' +
      'similarity index 90%\n' +
      'rename from packages/engine/src/firing.ts\n' +
      'rename to packages/engine/src/util2.ts\n' +
      '--- a/packages/engine/src/firing.ts\n' +
      '+++ b/packages/engine/src/util2.ts\n';
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1,
      stdout: bin === 'gh' ? diff : '',
    }));

    expect(await assessPrDiff(12, exec)).toEqual({
      alreadyApplied: false,
      hasBinaryDiff: false,
      renamedFromPaths: ['packages/engine/src/firing.ts'],
    });
    expect(exec).toHaveBeenCalledTimes(2);
  });
});

describe('planPrReview rename-source guard (security-hard rule vs renames)', () => {
  it('queues for a human when the diff renames a file OUT of a security-sensitive path — the files list reports only the NEW name, so the path sweep alone would miss the move', () => {
    const decision = planPrReview(
      candidate({
        touchedPaths: ['packages/engine/src/util2.ts'],
        renamedFromPaths: ['packages/engine/src/firing.ts'],
      }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('rename');
    expect(decision.reasoning).toContain('packages/engine/src/firing.ts');
  });

  it('outranks the gate: a guarded-path move gets no automated verdict regardless of gate result', () => {
    const decision = planPrReview(
      candidate({
        gateStatus: 'fail',
        touchedPaths: ['packages/engine/src/util2.ts'],
        renamedFromPaths: ['packages/engine/src/firing.ts'],
      }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('rename');
  });

  it('a rename between two unguarded paths stays policy-green', () => {
    const decision = planPrReview(
      candidate({ touchedPaths: ['docs/new.md'], renamedFromPaths: ['docs/old.md'] }),
    );

    expect(decision.decision).toBe('merge');
  });

  it('queues for a human when the rename sweep was never assessed (field absent) on an otherwise policy-green PR — a failed diff fetch must not silently void the rename half of the security sweep', () => {
    const { renamedFromPaths: _dropped, ...unswept } = candidate();

    const decision = planPrReview(unswept);

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('rename');
    expect(decision.reasoning).toContain('never assessed');
  });

  it('a confirmed-empty rename sweep still merges — the guard demands the sweep RAN, not that it found anything', () => {
    expect(planPrReview(candidate({ renamedFromPaths: [] })).decision).toBe('merge');
  });

  it('the unassessed-sweep guard sits in the merge tier: a red-gate PR with no rename assessment still gets the honest "gate failed" feedback', () => {
    const { renamedFromPaths: _dropped, ...unswept } = candidate({ gateStatus: 'fail' });

    const decision = planPrReview(unswept);

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('failed');
  });
});

describe('parseDiffDeletedPaths', () => {
  it('extracts the path of a deleted file from its "deleted file mode" + "--- a/<path>" header pair', () => {
    const diff =
      'diff --git a/apps/dashboard/test/web/foo.test.ts b/apps/dashboard/test/web/foo.test.ts\n' +
      'deleted file mode 100644\n' +
      'index 1111111..0000000\n' +
      '--- a/apps/dashboard/test/web/foo.test.ts\n' +
      '+++ /dev/null\n' +
      '@@ -1,2 +0,0 @@\n' +
      "-import { it } from 'vitest';\n" +
      '-it.todo("x");\n';

    expect(parseDiffDeletedPaths(diff)).toEqual(['apps/dashboard/test/web/foo.test.ts']);
  });

  it('strips git core-quoting and the trailing tab git appends after a path with spaces', () => {
    const quoted = 'deleted file mode 100644\n--- "a/docs/we\\303\\244ird.md"\n+++ /dev/null\n';
    const spaced = 'deleted file mode 100644\n--- a/docs/we ird.md\t\n+++ /dev/null\n';

    expect(parseDiffDeletedPaths(quoted)).toEqual(['docs/we\\303\\244ird.md']);
    expect(parseDiffDeletedPaths(spaced)).toEqual(['docs/we ird.md']);
  });

  it('ignores a modified file whose body happens to contain a "--- a/" line and a later "deleted file mode" string in its body', () => {
    const diff =
      'diff --git a/x.md b/x.md\n' +
      '--- a/x.md\n' +
      '+++ b/x.md\n' +
      '@@ -1,2 +1,2 @@\n' +
      '-deleted file mode 100644\n' +
      '+--- a/never-a-header.ts\n';

    expect(parseDiffDeletedPaths(diff)).toEqual([]);
  });

  it('does not let a deletion header bleed into the NEXT file block when its own --- line is missing', () => {
    const diff =
      'diff --git a/gone.ts b/gone.ts\n' +
      'deleted file mode 100644\n' +
      'diff --git a/kept.ts b/kept.ts\n' +
      '--- a/kept.ts\n' +
      '+++ b/kept.ts\n';

    expect(parseDiffDeletedPaths(diff)).toEqual([]);
  });

  it('dedupes, sorts, and tolerates CRLF', () => {
    const diff =
      'deleted file mode 100644\r\n--- a/b.ts\r\n+++ /dev/null\r\n' +
      'diff --git a/a.ts b/a.ts\r\ndeleted file mode 100644\r\n--- a/a.ts\r\n+++ /dev/null\r\n';

    expect(parseDiffDeletedPaths(diff)).toEqual(['a.ts', 'b.ts']);
  });
});

describe('isTestPath', () => {
  it.each([
    'apps/dashboard/test/flight/pr-review.test.ts',
    'packages/engine/test/firing.test.ts',
    'apps/dashboard/e2e/visual.spec.ts',
    'apps/dashboard/e2e/visual.spec.ts-snapshots/x.png',
    'src/__tests__/thing.js',
    'src/__snapshots__/thing.snap',
    'lib/util.spec.tsx',
    'lib/util.test.mjs',
    'TEST/Fixture.json',
  ])('recognizes %s as a test path', (path) => {
    expect(isTestPath(path)).toBe(true);
  });

  it.each([
    'apps/dashboard/src/flight/pr-review.ts',
    'docs/testing-guide.md',
    'src/contest.ts',
    'src/latest/index.ts',
    'packages/tokens/src/test-ids.ts',
  ])('leaves %s unflagged — a source file whose name merely contains "test"', (path) => {
    expect(isTestPath(path)).toBe(false);
  });
});

describe('assessPrDiff deleted-test-file capture', () => {
  const DELETED_TEST =
    'diff --git a/apps/dashboard/test/web/foo.test.ts b/apps/dashboard/test/web/foo.test.ts\n' +
    'deleted file mode 100644\n' +
    '--- a/apps/dashboard/test/web/foo.test.ts\n' +
    '+++ /dev/null\n' +
    '@@ -1 +0,0 @@\n' +
    '-x\n';

  it('captures deleted test paths off the same fetched diff — no extra gh spend', async () => {
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1,
      stdout: bin === 'gh' ? DELETED_TEST : '',
    }));

    expect(await assessPrDiff(12, exec)).toEqual({
      alreadyApplied: false,
      hasBinaryDiff: false,
      renamedFromPaths: [],
      deletedTestPaths: ['apps/dashboard/test/web/foo.test.ts'],
    });
    expect(exec).toHaveBeenCalledTimes(2);
  });

  it('rides the binary verdict too — the deletion headers are present even when the payload is not', async () => {
    const exec: CliExec = vi.fn(async () => ({
      code: 0,
      stdout: DELETED_TEST + 'diff --git a/x.bin b/x.bin\nGIT binary patch\nliteral 8\n',
    }));

    expect(await assessPrDiff(12, exec)).toEqual({
      hasBinaryDiff: true,
      renamedFromPaths: [],
      deletedTestPaths: ['apps/dashboard/test/web/foo.test.ts'],
    });
  });

  it('leaves the key absent when the diff deletes only non-test files — the field is present only when it can narrow', async () => {
    const diff =
      'diff --git a/docs/old.md b/docs/old.md\ndeleted file mode 100644\n--- a/docs/old.md\n+++ /dev/null\n';
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1,
      stdout: bin === 'gh' ? diff : '',
    }));

    expect(await assessPrDiff(12, exec)).toEqual({
      alreadyApplied: false,
      hasBinaryDiff: false,
      renamedFromPaths: [],
    });
  });
});

describe('planPrReview deleted-test-file guard (the first deterministic "genuinely improves" slice)', () => {
  it('queues an otherwise policy-green PR that deletes a test file — removing a test makes the gate easier, so its green result cannot vouch for the change', () => {
    const decision = planPrReview(
      candidate({
        touchedPaths: ['apps/dashboard/src/web/foo-panel.ts'],
        deletedTestPaths: ['apps/dashboard/test/web/foo-panel.test.ts'],
      }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('deletes test file(s)');
    expect(decision.reasoning).toContain('apps/dashboard/test/web/foo-panel.test.ts');
  });

  it('sits in the merge tier: a red-gate PR that deletes a test still gets the honest "gate failed" feedback', () => {
    const decision = planPrReview(
      candidate({ gateStatus: 'fail', deletedTestPaths: ['apps/dashboard/test/web/x.test.ts'] }),
    );

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('failed');
  });

  it('a confirmed-empty deletion list, or the key absent, still merges — the guard only narrows', () => {
    expect(planPrReview(candidate({ deletedTestPaths: [] })).decision).toBe('merge');
    expect(planPrReview(candidate()).decision).toBe('merge');
  });

  it('flows through annotateAlreadyApplied into a queue-for-human plan that posts nothing', async () => {
    const diff =
      'diff --git a/packages/engine/test/x.test.ts b/packages/engine/test/x.test.ts\n' +
      'deleted file mode 100644\n' +
      '--- a/packages/engine/test/x.test.ts\n' +
      '+++ /dev/null\n';
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1,
      stdout: bin === 'gh' ? diff : '',
    }));

    const [annotated] = await annotateAlreadyApplied([candidate()], exec);
    const decision = planPrReview(annotated!);
    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('packages/engine/test/x.test.ts');
    expect(planPrReviewCommands(annotated!, decision)).toEqual([]);
  });

  it('neutralizes an @-leading deleted test path in the posted reasoning without weakening the guard', () => {
    const ZWSP = '​';
    const decision = planPrReview(candidate({ deletedTestPaths: ['@acme/test/x.test.ts'] }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain(`@${ZWSP}acme/test/x.test.ts`);
    expect(decision.reasoning).not.toContain('@acme');
  });
});

describe('parseGitApplyConflictPaths', () => {
  it('extracts the path from a "patch failed: <path>:<line>" hunk-mismatch line', () => {
    const stderr = 'error: patch failed: apps/dashboard/src/web/shell.ts:42\n';

    expect(parseGitApplyConflictPaths(stderr)).toEqual(['apps/dashboard/src/web/shell.ts']);
  });

  it('extracts the path from a "<path>: <reason>" apply-failure line', () => {
    const stderr = 'error: apps/dashboard/src/web/shell.ts: patch does not apply\n';

    expect(parseGitApplyConflictPaths(stderr)).toEqual(['apps/dashboard/src/web/shell.ts']);
  });

  it('dedupes and sorts when both line shapes name the same or different files', () => {
    const stderr =
      'error: patch failed: b.ts:10\n' +
      'error: b.ts: patch does not apply\n' +
      'error: a.ts: already exists in working directory\n';

    expect(parseGitApplyConflictPaths(stderr)).toEqual(['a.ts', 'b.ts']);
  });

  it('returns an empty array for stderr with no recognizable error lines', () => {
    expect(parseGitApplyConflictPaths('')).toEqual([]);
    expect(parseGitApplyConflictPaths('warning: something unrelated\n')).toEqual([]);
  });
});

// EPIC 0019 additive-only law (board web-mtsylqbd-q2rg8k): the binary
// verdict is pinned DIRECTLY on the exported content judgment, not only
// through assessPrDiff's spawn-skipping above — a future edit that loses the
// column-0 anchor, the whole-line `\s*$` tail, or git's own casing must trip
// a test even when the assessPrDiff fixtures still happen to agree.
describe('diffContainsBinaryContent', () => {
  it('is false for an empty diff and for an ordinary text diff', () => {
    expect(diffContainsBinaryContent('')).toBe(false);
    expect(
      diffContainsBinaryContent(
        'diff --git a/x.md b/x.md\n--- a/x.md\n+++ b/x.md\n@@ -1 +1 @@\n-old\n+new\n',
      ),
    ).toBe(false);
  });

  it('recognizes both marker shapes git writes, anywhere in a multi-file diff', () => {
    expect(diffContainsBinaryContent('Binary files a/logo.png and b/logo.png differ')).toBe(true);
    expect(diffContainsBinaryContent('GIT binary patch')).toBe(true);
    expect(
      diffContainsBinaryContent(
        'diff --git a/x.md b/x.md\n+text\ndiff --git a/x.bin b/x.bin\nGIT binary patch\nliteral 8\n',
      ),
    ).toBe(true);
  });

  it('tolerates trailing whitespace and CRLF line endings on the marker line', () => {
    expect(diffContainsBinaryContent('GIT binary patch  \nliteral 8\n')).toBe(true);
    expect(
      diffContainsBinaryContent('diff --git a/x b/x\r\nBinary files a/x and b/x differ\r\n'),
    ).toBe(true);
  });

  it('never trips on a diff BODY line quoting a marker — +, -, and context lines all start off column 0', () => {
    expect(diffContainsBinaryContent('+Binary files a/x and b/x differ\n')).toBe(false);
    expect(diffContainsBinaryContent('-GIT binary patch\n')).toBe(false);
    expect(diffContainsBinaryContent(' GIT binary patch\n')).toBe(false);
  });

  it("never trips on a near-miss spelling — the marker must be the whole line, in git's own casing", () => {
    expect(diffContainsBinaryContent('git binary patch\n')).toBe(false);
    expect(diffContainsBinaryContent('GIT binary patches\n')).toBe(false);
    expect(diffContainsBinaryContent('Binary files a/x and b/x differ in size\n')).toBe(false);
  });
});

describe('assessPrDiff conflicting-path detection', () => {
  it('skips the forward apply check when checkConflictPaths is not requested', async () => {
    const exec: CliExec = vi.fn(async (bin) => ({
      code: bin === 'gh' ? 0 : 1,
      stdout: bin === 'gh' ? 'diff --git a/x b/x\n' : '',
    }));

    expect(await assessPrDiff(12, exec)).toEqual({
      alreadyApplied: false,
      hasBinaryDiff: false,
      renamedFromPaths: [],
    });
    expect(exec).toHaveBeenCalledTimes(2);
  });

  it('runs a forward apply check and captures the conflicting paths when requested and not already applied', async () => {
    const exec: CliExec = vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      if (args.includes('--reverse')) return { code: 1, stdout: '' };
      if (args[0] === 'status') return { code: 0, stdout: '' }; // clean tree
      if (args[0] === 'merge-base') return { code: 1, stdout: '' }; // history excludes the PR head
      return { code: 1, stdout: '', stderr: 'error: patch failed: x.ts:3\n' };
    });

    const result = await assessPrDiff(12, exec, { checkConflictPaths: true, headRefOid: HEAD_SHA });

    expect(result).toEqual({
      alreadyApplied: false,
      hasBinaryDiff: false,
      conflictingPaths: ['x.ts'],
      renamedFromPaths: [],
    });
    expect(exec).toHaveBeenCalledTimes(5);
    expect(exec).toHaveBeenNthCalledWith(5, 'git', ['apply', '--check', expect.any(String)]);
  });

  it('omits conflictingPaths when the forward check cannot name a file (or unexpectedly succeeds)', async () => {
    const exec: CliExec = vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      if (args.includes('--reverse')) return { code: 1, stdout: '' };
      if (args[0] === 'merge-base') return { code: 1, stdout: '' }; // history excludes the PR head
      return { code: 0, stdout: '' }; // clean status, and a forward check that unexpectedly succeeds
    });

    const result = await assessPrDiff(12, exec, { checkConflictPaths: true, headRefOid: HEAD_SHA });

    expect(result).toEqual({ alreadyApplied: false, hasBinaryDiff: false, renamedFromPaths: [] });
    expect(exec).toHaveBeenCalledTimes(5);
  });

  it('omits conflictingPaths when the forward check fails without reporting any stderr', async () => {
    // Distinct from the case above: here the forward check fails (a real
    // conflict, from the earlier gh-confirmed-conflicting stance) but its
    // result carries no stderr field at all — falling back to an empty
    // string rather than crashing parseGitApplyConflictPaths on undefined.
    const exec: CliExec = vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      if (args.includes('--reverse')) return { code: 1, stdout: '' };
      if (args[0] === 'status') return { code: 0, stdout: '' }; // clean tree
      if (args[0] === 'merge-base') return { code: 1, stdout: '' }; // history excludes the PR head
      return { code: 1, stdout: '' }; // forward check fails, no stderr reported
    });

    const result = await assessPrDiff(12, exec, { checkConflictPaths: true, headRefOid: HEAD_SHA });

    expect(result).toEqual({ alreadyApplied: false, hasBinaryDiff: false, renamedFromPaths: [] });
    expect(exec).toHaveBeenCalledTimes(5);
  });

  it('never runs the forward check when the reverse-apply already succeeded (already applied)', async () => {
    const exec: CliExec = vi.fn(async (bin, args) => ({
      code: args[0] === 'merge-base' ? 1 : 0,
      stdout: bin === 'gh' ? 'diff --git a/x b/x\n' : '',
    }));

    const result = await assessPrDiff(12, exec, { checkConflictPaths: true, headRefOid: HEAD_SHA });

    expect(result).toEqual({ alreadyApplied: true, hasBinaryDiff: false, renamedFromPaths: [] });
    expect(exec).toHaveBeenCalledTimes(4); // diff + reverse check + tree stand-in (status, ancestry); no forward check
  });
});

describe('assessPrDiff (working-tree stand-in confirmation)', () => {
  // The reverse-apply check judges the dashboard's own working tree, which is
  // NOT guaranteed to stand in for the base branch: a tree with uncommitted
  // edits, or one whose history already contains the PR's own head (the
  // `gh pr checkout` a human review starts with), reverse-applies the PR's
  // diff cleanly for reasons that say nothing about the PR being "already
  // fixed elsewhere". So the positive verdict — and conflict-path naming — is
  // minted only after confirming the tree can stand in; a plain "not applied"
  // needs no confirmation since it can only fall through.
  function standInExec(git: {
    readonly apply?: number;
    readonly status?: { readonly code: number; readonly stdout: string };
    readonly ancestor?: number;
  }): CliExec {
    return vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      if (args[0] === 'status') return git.status ?? { code: 0, stdout: '' };
      if (args[0] === 'merge-base') return { code: git.ancestor ?? 1, stdout: '' };
      return { code: git.apply ?? 0, stdout: '' };
    });
  }

  it('mints already-applied only after confirming a clean tree whose history excludes the PR head — exact argv, in order', async () => {
    const exec = standInExec({});

    const result = await assessPrDiff(12, exec, { headRefOid: HEAD_SHA });

    expect(result).toEqual({ alreadyApplied: true, hasBinaryDiff: false, renamedFromPaths: [] });
    expect(exec).toHaveBeenNthCalledWith(3, 'git', [
      'status',
      '--porcelain',
      '--untracked-files=no',
    ]);
    expect(exec).toHaveBeenNthCalledWith(4, 'git', [
      'merge-base',
      '--is-ancestor',
      HEAD_SHA,
      'HEAD',
    ]);
    expect(exec).toHaveBeenCalledTimes(4);
  });

  it('withholds the verdict on a dirty tree — uncommitted edits make a clean reverse-apply prove nothing, and the ancestry spend is skipped', async () => {
    const exec = standInExec({ status: { code: 0, stdout: ' M apps/dashboard/src/web/x.ts\n' } });

    const result = await assessPrDiff(12, exec, { headRefOid: HEAD_SHA });

    expect(result).toEqual({ hasBinaryDiff: false, renamedFromPaths: [] });
    expect('alreadyApplied' in result).toBe(false);
    expect(exec).toHaveBeenCalledTimes(3);
  });

  it('withholds the verdict when the tree could not be confirmed clean (git status failed)', async () => {
    const exec = standInExec({ status: { code: 128, stdout: '' } });

    const result = await assessPrDiff(12, exec, { headRefOid: HEAD_SHA });

    expect('alreadyApplied' in result).toBe(false);
    expect(exec).toHaveBeenCalledTimes(3);
  });

  it('withholds the verdict when local history already contains the PR head — a checked-out PR IS the PR, not evidence it was fixed elsewhere', async () => {
    const exec = standInExec({ ancestor: 0 });

    const result = await assessPrDiff(12, exec, { headRefOid: HEAD_SHA });

    expect(result).toEqual({ hasBinaryDiff: false, renamedFromPaths: [] });
    expect('alreadyApplied' in result).toBe(false);
  });

  it('treats a head git does not know locally (merge-base exit 128) as not contained — a never-fetched PR cannot be the tree', async () => {
    const exec = standInExec({ ancestor: 128 });

    expect(await assessPrDiff(12, exec, { headRefOid: HEAD_SHA })).toEqual({
      alreadyApplied: true,
      hasBinaryDiff: false,
      renamedFromPaths: [],
    });
  });

  it('withholds the verdict with no head SHA to check ancestry against, spending nothing on the tree — the stand-in cannot be confirmed', async () => {
    const exec = standInExec({});

    const result = await assessPrDiff(12, exec);

    expect(result).toEqual({ hasBinaryDiff: false, renamedFromPaths: [] });
    expect('alreadyApplied' in result).toBe(false);
    expect(exec).toHaveBeenCalledTimes(2); // diff + reverse check only
  });

  it('needs no confirmation for a failed reverse-apply — "not applied" can only fall through, never mint a verdict', async () => {
    const exec = standInExec({ apply: 1 });

    expect(await assessPrDiff(12, exec, { headRefOid: HEAD_SHA })).toEqual({
      alreadyApplied: false,
      hasBinaryDiff: false,
      renamedFromPaths: [],
    });
    expect(exec).toHaveBeenCalledTimes(2);
  });

  it("confirms the tree before naming conflicting paths too — a dirty tree would name the operator's own edits as conflicts", async () => {
    let forwardChecks = 0;
    const exec: CliExec = vi.fn(async (bin, args) => {
      if (bin === 'gh') return { code: 0, stdout: 'diff --git a/x b/x\n' };
      if (args.includes('--reverse')) return { code: 1, stdout: '' };
      if (args[0] === 'status') return { code: 0, stdout: ' M x.ts\n' }; // dirty
      forwardChecks += 1;
      return { code: 1, stdout: '', stderr: 'error: patch failed: x.ts:3\n' };
    });

    const result = await assessPrDiff(12, exec, { checkConflictPaths: true, headRefOid: HEAD_SHA });

    expect(result).toEqual({ alreadyApplied: false, hasBinaryDiff: false, renamedFromPaths: [] });
    expect(forwardChecks).toBe(0);
    expect(exec).toHaveBeenCalledTimes(3); // diff + reverse check + status
  });
});

describe('annotateAlreadyApplied (binary verdict wiring)', () => {
  it('annotates a candidate whose fetched diff carries binary content, immutably', async () => {
    const pr = candidate();
    const exec: CliExec = vi.fn(async () => ({
      code: 0,
      stdout: 'diff --git a/logo.png b/logo.png\nBinary files a/logo.png and b/logo.png differ\n',
    }));

    const [annotated] = await annotateAlreadyApplied([pr], exec);

    expect(annotated?.hasBinaryDiff).toBe(true);
    expect('hasBinaryDiff' in pr).toBe(false);
  });
});

describe('planPrReview size judgment (oversized diffs)', () => {
  const oversized: PrReviewCandidate = {
    number: 95,
    title: 'refactor: sweeping rename across the tree',
    gateStatus: 'pass',
    mergeable: true,
    touchedPaths: ['docs/HELLO.md'],
    headRefOid: '0123456789abcdef0123456789abcdef01234567',
    baseRefName: 'main',
    additions: MAX_AUTO_MERGE_CHANGED_LINES,
    deletions: 1,
    renamedFromPaths: [],
    unresolvedReviewThreads: 0,
  };

  it('queues an otherwise policy-green PR for a human when its changed-line total exceeds the cap — an auto-merge implicitly claims byte-review, which is not honest at that scale', () => {
    const decision = planPrReview(oversized);

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain(String(MAX_AUTO_MERGE_CHANGED_LINES));
  });

  it('merges at exactly the cap — the guard triggers strictly above it', () => {
    const atCap = planPrReview({
      ...oversized,
      additions: MAX_AUTO_MERGE_CHANGED_LINES,
      deletions: 0,
    });

    expect(atCap.decision).toBe('merge');
  });

  it('queues an otherwise policy-green PR for a human when gh reported no size at all — a merge asserts a byte-review within the cap, which an unassessed size cannot honestly back', () => {
    const { additions: _additions, deletions: _deletions, ...unsized } = oversized;

    const decision = planPrReview(unsized);

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('size');
  });

  it('queues when only one of the two size totals is present — a partial size is not a confirmed size', () => {
    const { deletions: _deletions, ...additionsOnly } = oversized;

    const decision = planPrReview({ ...additionsOnly, additions: 1 });

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('size');
  });

  it('queues on a negative size total — a negative count undercounts changedLines, the one way garbage could still slip an oversized diff under the cap', () => {
    const decision = planPrReview({ ...oversized, additions: -2000, deletions: 1 });

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('size');
  });

  it('queues on a fractional size total — a line count is a whole number, anything else is not a confirmed size', () => {
    const decision = planPrReview({ ...oversized, additions: 3.5, deletions: 2 });

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('size');
  });

  it('does not outrank the gate: a red-gate oversized PR still gets the honest gate verdict — size only guards the merge step', () => {
    const redGate = planPrReview({ ...oversized, gateStatus: 'fail' });

    expect(redGate.decision).toBe('request-changes');
    expect(redGate.reasoning).toContain('gate');
  });

  it('does not outrank conflicts: an oversized conflicting PR still requests changes for the conflicts', () => {
    const conflicting = planPrReview({ ...oversized, mergeable: false });

    expect(conflicting.decision).toBe('request-changes');
    expect(conflicting.reasoning).toContain('conflicts');
  });

  it('security-hard still wins: an oversized security-touching PR reports the security reason', () => {
    const security = planPrReview({ ...oversized, touchedPaths: ['packages/engine/src/guard.ts'] });

    expect(security.decision).toBe('queue-for-human');
    expect(security.reasoning).toContain('security-hard rule');
  });

  it('reports the size reason ahead of the policy lever: oversized queues as oversized even under AUTOPILOT_PR_AUTOMERGE=off', () => {
    const decision = planPrReview(oversized, 'off');

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).not.toContain('AUTOPILOT_PR_AUTOMERGE');
  });
});

describe('planPrReview viewer-authored (own) PRs', () => {
  it('queues a policy-green own PR for a human — a self-review is no review, and GitHub 422s self-approval outright', () => {
    const decision = planPrReview(candidate({ viewerIsAuthor: true }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('same GitHub identity');
  });

  it('queues an own PR whose gate failed — gh pr review --request-changes 422s on an own PR, so that verdict could never land', () => {
    const decision = planPrReview(candidate({ viewerIsAuthor: true, gateStatus: 'fail' }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('same GitHub identity');
  });

  it('queues an own PR touching zero files instead of requesting changes, for the same 422 reason', () => {
    const decision = planPrReview(candidate({ viewerIsAuthor: true, touchedPaths: [] }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('same GitHub identity');
  });

  it('keeps the security-hard reasoning when an own PR also touches a security-sensitive path', () => {
    const decision = planPrReview(
      candidate({ viewerIsAuthor: true, touchedPaths: ['apps/dashboard/src/web/guard.ts'] }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('security-hard');
  });

  it('leaves a non-own or unassessed PR untouched — absent means not assessed and can only narrow', () => {
    expect(planPrReview(candidate({ viewerIsAuthor: false })).decision).toBe('merge');
    expect(planPrReview(candidate()).decision).toBe('merge');
  });
});

describe('planPrReview canonical-base guard (one canonical main)', () => {
  it('merges an otherwise policy-green PR that targets the canonical main branch', () => {
    expect(planPrReview(candidate({ baseRefName: 'main' })).decision).toBe('merge');
  });

  it('queues an otherwise policy-green PR that targets a non-canonical base branch — a squash-merge into any branch but main is never automated', () => {
    const decision = planPrReview(candidate({ baseRefName: 'release/2.0' }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain("'release/2.0' branch");
    expect(decision.reasoning).toContain('one canonical main');
  });

  it('queues when gh reported no base branch at all — like the head-SHA pin, the merge path needs the base CONFIRMED, so absent fails closed toward a human', () => {
    // exactOptionalPropertyTypes forbids an explicit `undefined` override, so
    // the absent-base candidate is built by dropping the fixture's key.
    const { baseRefName: _base, ...baseless } = candidate();
    const decision = planPrReview(baseless);

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('a branch gh did not report');
  });

  it('does not outrank the gate: a red-gate non-main PR still gets the honest gate verdict — the base guard only narrows the merge step', () => {
    const decision = planPrReview(candidate({ baseRefName: 'develop', gateStatus: 'fail' }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('the gate');
  });

  it('does not outrank conflicts: a non-main conflicting PR still requests changes for the conflicts first', () => {
    const decision = planPrReview(candidate({ baseRefName: 'develop', mergeable: false }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('merge conflicts');
  });

  it('security-hard still wins: a non-main security-touching PR reports the security reason', () => {
    const decision = planPrReview(
      candidate({ baseRefName: 'develop', touchedPaths: ['apps/dashboard/src/web/guard.ts'] }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('security-hard');
  });
});

describe('prHasHoldLabel', () => {
  it('matches the canonical do-not-merge label in every common spelling', () => {
    for (const spelling of [
      'do-not-merge',
      'Do Not Merge',
      'do_not_merge',
      'status: do-not-merge',
    ]) {
      expect(prHasHoldLabel(candidate({ labels: [spelling] }))).toBe(true);
    }
  });

  it('matches hold, blocked, wip, and work-in-progress at token boundaries', () => {
    expect(prHasHoldLabel(candidate({ labels: ['hold'] }))).toBe(true);
    expect(prHasHoldLabel(candidate({ labels: ['on hold'] }))).toBe(true);
    expect(prHasHoldLabel(candidate({ labels: ['blocked'] }))).toBe(true);
    expect(prHasHoldLabel(candidate({ labels: ['blocked-by-upstream'] }))).toBe(true);
    expect(prHasHoldLabel(candidate({ labels: ['WIP'] }))).toBe(true);
    expect(prHasHoldLabel(candidate({ labels: ['work in progress'] }))).toBe(true);
  });

  it('never trips on a bare substring — "threshold" is not "hold", "swipe" is not "wip"', () => {
    expect(prHasHoldLabel(candidate({ labels: ['threshold-tuning'] }))).toBe(false);
    expect(prHasHoldLabel(candidate({ labels: ['swipe-gesture'] }))).toBe(false);
    expect(prHasHoldLabel(candidate({ labels: ['household'] }))).toBe(false);
  });

  it('is false with no labels, an empty list, or only non-hold labels', () => {
    expect(prHasHoldLabel(candidate())).toBe(false);
    expect(prHasHoldLabel(candidate({ labels: [] }))).toBe(false);
    expect(prHasHoldLabel(candidate({ labels: ['bug', 'enhancement', 'good-first-firing'] }))).toBe(
      false,
    );
  });

  // EPIC 0019 additive-only law (board web-mtsylqbd-q2rg8k): a steward
  // slice's own taxonomy is a neighboring flow's real input, not just its
  // own contract — taxonomy-seed.ts's HOUSE_TAXONOMY_LABELS stamps three
  // maintainer marks that say "not this one, not yet" onto owned repos:
  // `status: blocked`, `status: awaiting-human` ("waiting on an
  // operator/maintainer decision by design") and `declined` (answered no,
  // the reason in a comment). Issue triage already holds every one of them
  // (issue-triage.ts DECLINED_LABEL / HOLD_LABELS, epic 0019 law 2), so the
  // auto-merge hold guard must too — otherwise the same mark that stops
  // triage lets a policy-green PR squash-merge. Reading the real
  // HOUSE_TAXONOMY_LABELS constant, rather than hand-typed strings, means
  // renaming or dropping one of them in taxonomy-seed.ts breaks this test
  // instead of silently unwiring the guard. Every other house label is
  // confirmed to NOT read as a hold — the steward's own
  // priority/area/epic/community taxonomy must never accidentally freeze
  // auto-merge.
  const MAINTAINER_HOLD_LABELS = ['status: blocked', 'status: awaiting-human', 'declined'];

  it.each(MAINTAINER_HOLD_LABELS)(
    'the steward-stamped "%s" label trips the auto-merge hold guard',
    (name) => {
      const seeded = HOUSE_TAXONOMY_LABELS.find((label) => label.name === name);
      expect(seeded).toBeDefined();
      expect(prHasHoldLabel(candidate({ labels: [seeded!.name] }))).toBe(true);
    },
  );

  it('every other house label does not trip the auto-merge hold guard', () => {
    const nonHoldLabels = HOUSE_TAXONOMY_LABELS.filter(
      (label) => !MAINTAINER_HOLD_LABELS.includes(label.name),
    );
    expect(nonHoldLabels.length).toBeGreaterThan(0);
    for (const label of nonHoldLabels) {
      expect(prHasHoldLabel(candidate({ labels: [label.name] }))).toBe(false);
    }
  });
});

// EPIC 0019 additive-only law (board web-mtsylqbd-q2rg8k): the two other
// narrowing-only guards the auto-merge ritual exports are pinned DIRECTLY
// here, not only through planPrReview's tier ordering — a future refactor
// that loosens one (a `>=` turned `>` at gh's files cap, a case-fold or
// trim on the base name) must trip a test even if planPrReview's ordering
// still happens to queue the same fixtures for some other reason.
describe('prTouchedPathsTruncated', () => {
  const atCap = Array.from({ length: MAX_PR_LIST_FILES }, (_, i) => `docs/note-${i}.md`);

  it("pins gh's files-list cap at 100 — the count `gh pr list --json files` actually stops at", () => {
    expect(MAX_PR_LIST_FILES).toBe(100);
  });

  it('is truncated when the confirmed changed-file total exceeds the enumerated paths, and complete when it matches', () => {
    expect(
      prTouchedPathsTruncated(candidate({ touchedPaths: ['a.md', 'b.md'], changedFiles: 3 })),
    ).toBe(true);
    expect(
      prTouchedPathsTruncated(candidate({ touchedPaths: ['a.md', 'b.md'], changedFiles: 2 })),
    ).toBe(false);
  });

  it('is NOT truncated when the confirmed total is smaller than the enumerated list — the guard asks only whether gh hid paths, never whether its totals agree', () => {
    expect(
      prTouchedPathsTruncated(candidate({ touchedPaths: ['a.md', 'b.md'], changedFiles: 1 })),
    ).toBe(false);
    expect(prTouchedPathsTruncated(candidate({ touchedPaths: [], changedFiles: 0 }))).toBe(false);
  });

  it('with no confirmed total, an enumerated list UNDER the cap is complete — gh only truncates at the cap', () => {
    expect(prTouchedPathsTruncated(candidate({ touchedPaths: ['a.md'] }))).toBe(false);
    expect(prTouchedPathsTruncated(candidate({ touchedPaths: atCap.slice(0, -1) }))).toBe(false);
  });

  it('with no confirmed total, an enumerated list AT or past the cap counts as truncated', () => {
    expect(prTouchedPathsTruncated(candidate({ touchedPaths: atCap }))).toBe(true);
    expect(prTouchedPathsTruncated(candidate({ touchedPaths: [...atCap, 'docs/extra.md'] }))).toBe(
      true,
    );
  });

  it('treats a fractional, NaN, or negative total as unconfirmed — at the cap it fails closed toward truncated, under the cap it stays complete', () => {
    for (const garbage of [1.5, Number.NaN, -1]) {
      expect(
        prTouchedPathsTruncated(candidate({ touchedPaths: atCap, changedFiles: garbage })),
      ).toBe(true);
      expect(
        prTouchedPathsTruncated(candidate({ touchedPaths: ['a.md'], changedFiles: garbage })),
      ).toBe(false);
    }
  });
});

describe('prTargetsCanonicalBase', () => {
  it("pins the canonical base to main — the repo's actual default branch", () => {
    expect(CANONICAL_BASE_BRANCH).toBe('main');
  });

  it('is true only for a base gh confirmed as exactly main', () => {
    expect(prTargetsCanonicalBase(candidate({ baseRefName: 'main' }))).toBe(true);
    expect(prTargetsCanonicalBase(candidate({ baseRefName: CANONICAL_BASE_BRANCH }))).toBe(true);
  });

  it('never widens by case-folding or trimming — Main, MAIN, and a padded main are not the canonical branch', () => {
    for (const near of ['Main', 'MAIN', ' main', 'main ', 'main\n']) {
      expect(prTargetsCanonicalBase(candidate({ baseRefName: near }))).toBe(false);
    }
  });

  it('never widens to a ref-qualified, remote-qualified, or prefix-sharing spelling of main', () => {
    for (const qualified of ['refs/heads/main', 'origin/main', 'main-2', 'maintenance']) {
      expect(prTargetsCanonicalBase(candidate({ baseRefName: qualified }))).toBe(false);
    }
  });

  it('fails closed on an empty or absent base — the merge path needs a positive verdict, never the absence of a negative one', () => {
    expect(prTargetsCanonicalBase(candidate({ baseRefName: '' }))).toBe(false);
    // exactOptionalPropertyTypes forbids an explicit `undefined` override, so
    // the absent-base candidate is built by dropping the fixture's key.
    const { baseRefName: _base, ...baseless } = candidate();
    expect(prTargetsCanonicalBase(baseless)).toBe(false);
  });
});

describe('planPrReview hold-label guard (human "do not merge yet" signal)', () => {
  it('queues an otherwise policy-green PR for a human when a maintainer applied a hold label', () => {
    const decision = planPrReview(candidate({ labels: ['do-not-merge'] }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('hold label');
  });

  it.each(['status: awaiting-human', 'declined'])(
    'queues an otherwise policy-green PR the maintainer marked "%s" instead of merging it',
    (label) => {
      const decision = planPrReview(candidate({ labels: [label] }));

      expect(decision.decision).toBe('queue-for-human');
      expect(decision.reasoning).toContain('hold label');
    },
  );

  it('names every hold marker in the reasoning so the operator knows which labels to clear', () => {
    const decision = planPrReview(candidate({ labels: ['hold'] }));

    for (const marker of HOLD_LABEL_MARKERS) {
      expect(decision.reasoning).toContain(marker);
    }
  });

  it('does not outrank the gate: a red-gate held PR still gets the honest gate verdict — the hold guard only narrows the merge step', () => {
    const decision = planPrReview(candidate({ labels: ['blocked'], gateStatus: 'fail' }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('the gate');
  });

  it('does not outrank conflicts: a held conflicting PR still requests changes for the conflicts first', () => {
    const decision = planPrReview(candidate({ labels: ['wip'], mergeable: false }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('merge conflicts');
  });

  it('security-hard still wins: a held security-touching PR reports the security reason', () => {
    const decision = planPrReview(
      candidate({ labels: ['hold'], touchedPaths: ['apps/dashboard/src/web/guard.ts'] }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('security-hard');
  });

  it('leads the merge tier: a held PR that also targets a non-canonical base reports the hold, not the base', () => {
    const decision = planPrReview(candidate({ labels: ['do-not-merge'], baseRefName: 'develop' }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('hold label');
  });

  it('leaves an unlabeled or non-hold-labeled policy-green PR merging — the guard only narrows', () => {
    expect(planPrReview(candidate()).decision).toBe('merge');
    expect(planPrReview(candidate({ labels: ['enhancement'] })).decision).toBe('merge');
  });
});

describe('planPrReview changes-requested guard (human reviewer\'s standing "not yet")', () => {
  it('queues an otherwise policy-green PR for a human when a human reviewer has a standing changes-requested review', () => {
    const decision = planPrReview(candidate({ reviewChangesRequested: true }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('changes-requested review');
  });

  it('does not outrank the gate: a red-gate PR with a changes-requested review still gets the honest gate verdict', () => {
    const decision = planPrReview(candidate({ reviewChangesRequested: true, gateStatus: 'fail' }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('the gate');
  });

  it('does not outrank conflicts: a conflicting PR with a changes-requested review still requests changes for the conflicts first', () => {
    const decision = planPrReview(candidate({ reviewChangesRequested: true, mergeable: false }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('merge conflicts');
  });

  it('security-hard still wins: a changes-requested PR touching a security path reports the security reason', () => {
    const decision = planPrReview(
      candidate({
        reviewChangesRequested: true,
        touchedPaths: ['apps/dashboard/src/web/guard.ts'],
      }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('security-hard');
  });

  it('leads the merge tier over a wrong base: a changes-requested PR targeting a non-canonical base reports the review, not the base', () => {
    const decision = planPrReview(
      candidate({ reviewChangesRequested: true, baseRefName: 'develop' }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('changes-requested review');
  });

  it('leaves a policy-green PR with no standing changes-requested review merging — the guard only narrows', () => {
    expect(planPrReview(candidate()).decision).toBe('merge');
    expect(planPrReview(candidate({ reviewChangesRequested: false })).decision).toBe('merge');
  });
});

describe('planPrReview unverified changes-requested guard (viewer lookup failed)', () => {
  it('queues an otherwise policy-green PR whose standing changes-requested review could not be attributed — merging over a possibly-human "not yet" is the one irreversible outcome', () => {
    const decision = planPrReview(candidate({ reviewChangesRequestedUnverified: true }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('could not');
    expect(decision.reasoning).toContain('changes-requested review');
  });

  it('does not outrank the gate: a red-gate PR with an unverified review still gets the honest gate verdict', () => {
    const decision = planPrReview(
      candidate({ reviewChangesRequestedUnverified: true, gateStatus: 'fail' }),
    );

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('the gate');
  });

  it('yields to the confirmed flag when both are set — a verified other-reviewer review posts the stronger, attributed reasoning', () => {
    const decision = planPrReview(
      candidate({ reviewChangesRequested: true, reviewChangesRequestedUnverified: true }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('reviewer other than this ritual');
  });
});

describe('planPrReview unassessed label/review-facts guards (garbage gh output must not disarm the human-signal sweeps)', () => {
  it("queues an otherwise policy-green PR whose gh label report was unreadable — a human's standing hold label could be invisible", () => {
    const decision = planPrReview(candidate({ labelsUnassessed: true }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('label');
    expect(decision.reasoning).toContain('never ran');
  });

  it('does not outrank the gate: a red-gate PR with an unreadable label report still gets the honest gate verdict', () => {
    const decision = planPrReview(candidate({ labelsUnassessed: true, gateStatus: 'fail' }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('the gate');
  });

  it('yields to a readable hold label when both are set — the attributed hold reasoning is the more actionable verdict', () => {
    const decision = planPrReview(candidate({ labels: ['do-not-merge'], labelsUnassessed: true }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('hold label');
  });

  it('queues an otherwise policy-green PR whose gh latest-reviews report was unreadable — a human\'s standing "not yet" could be invisible', () => {
    const decision = planPrReview(candidate({ latestReviewsUnassessed: true }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('review');
    expect(decision.reasoning).toContain('never ran');
  });

  it('does not outrank the gate: a red-gate PR with an unreadable latest-reviews report still gets the honest gate verdict', () => {
    const decision = planPrReview(candidate({ latestReviewsUnassessed: true, gateStatus: 'fail' }));

    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain('the gate');
  });

  it('still merges when both facts are confirmed (flags absent) — the guards only narrow', () => {
    expect(planPrReview(candidate()).decision).toBe('merge');
  });
});

describe('planPrReview unassessed files guard (unreadable gh files report)', () => {
  it('queues an otherwise policy-green PR whose gh files report was unreadable — the security-hard path sweep judged only a subset nobody confirmed', () => {
    const decision = planPrReview(
      candidate({ touchedPaths: ['docs/HELLO.md'], touchedPathsUnassessed: true }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('usable files list');
    expect(decision.reasoning).toContain('path sweep');
  });

  it('never posts the false "touches no files" verdict on a fully unreadable report — that request-changes would tell the author something actionably wrong', () => {
    const decision = planPrReview(candidate({ touchedPaths: [], touchedPathsUnassessed: true }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).not.toContain('touches no files');
  });

  it('queues regardless of gate result, like the truncated-list guard — an unreadably-swept PR might be security-touching, and those always queue', () => {
    const decision = planPrReview(candidate({ touchedPathsUnassessed: true, gateStatus: 'fail' }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('usable files list');
  });

  it('security-hard still wins: a readable guarded path posts the standing security reasoning, not the unreadable-report one', () => {
    const decision = planPrReview(
      candidate({ touchedPaths: ['packages/engine/src/guard.ts'], touchedPathsUnassessed: true }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('security-hard rule');
  });

  it("outranks the truncated-list guard when both hold — unreadability is the root cause, so the reasoning names it, not gh's enumeration cap", () => {
    const decision = planPrReview(
      candidate({ touchedPaths: ['docs/HELLO.md'], touchedPathsUnassessed: true, changedFiles: 5 }),
    );

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('usable files list');
    expect(decision.reasoning).not.toContain('truncated');
  });

  it('still merges when the flag is absent — the guard only narrows', () => {
    expect(planPrReview(candidate()).decision).toBe('merge');
  });
});

describe('planPrReview behind-base guard (stale gate against a moved base)', () => {
  it('requests changes on an otherwise policy-green PR whose branch is behind the base — its green gate was computed against a base that has since moved, and the strict-up-to-date protection would refuse the planned merge AFTER the approve landed', () => {
    const decision = planPrReview(candidate({ behindBase: true }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('behind');
    expect(decision.reasoning).toContain('#12');
  });

  it('still gives the honest "gate failed" feedback on a behind-base PR with a red gate — being behind never hides the more actionable verdict', () => {
    const decision = planPrReview(candidate({ behindBase: true, gateStatus: 'fail' }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('failed');
    expect(decision.reasoning).not.toContain('behind');
  });

  it('lets a confirmed conflict outrank the behind verdict — resolving conflicts is the more specific branch work', () => {
    const decision = planPrReview(candidate({ behindBase: true, mergeable: false }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('conflicts');
  });

  it("still merges when behindBase is absent or false — an unassessed merge state can only narrow, never change today's behavior", () => {
    expect(planPrReview(candidate()).decision).toBe('merge');
    expect(planPrReview(candidate({ behindBase: false })).decision).toBe('merge');
  });
});

describe('fetchOpenPrCandidates behind-base capture', () => {
  it('asks gh for mergeStateStatus and flags a BEHIND PR, so planPrReview can stop a doomed approve+merge up front', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 31,
          title: 'Out of date',
          mergeable: 'MERGEABLE',
          mergeStateStatus: 'BEHIND',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/HELLO.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    const argv = (exec as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as readonly string[];
    expect(argv[argv.indexOf('--json') + 1]).toContain('mergeStateStatus');
    expect(prs[0]?.behindBase).toBe(true);
  });

  it('leaves behindBase absent for any other status — only the literal BEHIND narrows; recognizing a "good" state could widen what auto-merges', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 32,
          title: 'Clean',
          mergeable: 'MERGEABLE',
          mergeStateStatus: 'CLEAN',
          files: [],
        },
        {
          number: 33,
          title: 'Blocked',
          mergeable: 'MERGEABLE',
          mergeStateStatus: 'BLOCKED',
          files: [],
        },
        { number: 34, title: 'No status', mergeable: 'MERGEABLE', files: [] },
        { number: 35, title: 'Garbage', mergeable: 'MERGEABLE', mergeStateStatus: 42, files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    for (const pr of prs) {
      expect(pr).not.toHaveProperty('behindBase');
    }
  });
});

describe('planPrReview auto-merge-armed guard (GitHub auto-merge)', () => {
  it("queues an otherwise policy-green PR for a human when GitHub's own auto-merge is armed — the ritual's approve would itself trigger a merge with whatever method and head the arming chose, before the pinned squash runs", () => {
    const decision = planPrReview(candidate({ autoMergeArmed: true }));

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('auto-merge');
    expect(decision.reasoning).toContain('#12');
  });

  it('still gives the honest "gate failed" feedback on an armed PR with a red gate — arming never hides the more actionable verdict', () => {
    const decision = planPrReview(candidate({ autoMergeArmed: true, gateStatus: 'fail' }));

    expect(decision).toMatchObject({ decision: 'request-changes' });
    expect(decision.reasoning).toContain('failed');
  });

  it('reports the armed reason even under AUTOPILOT_PR_AUTOMERGE=off — the policy lever only narrows what the RITUAL merges; it cannot disarm GitHub, and the human merging by hand must know it is armed', () => {
    const decision = planPrReview(candidate({ autoMergeArmed: true }), 'off');

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('auto-merge');
    expect(decision.reasoning).not.toContain('AUTOPILOT_PR_AUTOMERGE');
  });

  it('security-hard still wins: an armed security-touching PR reports the security reason', () => {
    const decision = planPrReview(
      candidate({ autoMergeArmed: true, touchedPaths: ['packages/engine/src/guard.ts'] }),
    );

    expect(decision).toMatchObject({ decision: 'queue-for-human' });
    expect(decision.reasoning).toContain('security-hard rule');
  });

  it("still merges when autoMergeArmed is absent or false — an unarmed PR can only narrow, never change today's behavior", () => {
    expect(planPrReview(candidate()).decision).toBe('merge');
    expect(planPrReview(candidate({ autoMergeArmed: false })).decision).toBe('merge');
  });
});

describe('fetchOpenPrCandidates auto-merge capture', () => {
  it("asks gh for autoMergeRequest and flags an armed PR, so planPrReview can stop the approve that would trigger GitHub's own merge", async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 51,
          title: 'Armed to merge itself',
          mergeable: 'MERGEABLE',
          autoMergeRequest: { enabledAt: '2026-08-28T00:00:00Z', mergeMethod: 'MERGE' },
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/HELLO.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    const argv = (exec as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as readonly string[];
    expect(argv[argv.indexOf('--json') + 1]).toContain('autoMergeRequest');
    expect(prs[0]?.autoMergeArmed).toBe(true);
  });

  it('leaves autoMergeArmed absent when gh reports null or omits the field, while a garbage non-null value still counts as armed — narrowing toward a human beats trusting garbage', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 52,
          title: 'Disarmed',
          mergeable: 'MERGEABLE',
          autoMergeRequest: null,
          files: [],
        },
        { number: 53, title: 'Not reported', mergeable: 'MERGEABLE', files: [] },
        {
          number: 54,
          title: 'Garbage',
          mergeable: 'MERGEABLE',
          autoMergeRequest: 'yes',
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('autoMergeArmed');
    expect(prs[1]).not.toHaveProperty('autoMergeArmed');
    expect(prs[2]?.autoMergeArmed).toBe(true);
  });
});

describe('fetchOpenPrCandidates hold-label capture', () => {
  it('captures the label names gh reports, so the hold-label guard can judge them', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 41,
          title: 'Held for now',
          mergeable: 'MERGEABLE',
          labels: [{ name: 'do-not-merge' }, { name: 'enhancement' }],
          files: [{ path: 'docs/HELLO.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.labels).toEqual(['do-not-merge', 'enhancement']);
    expect(prHasHoldLabel(prs[0] as PrReviewCandidate)).toBe(true);
  });

  it('leaves labels absent on a confirmed-empty report, and flags an unreadable one (non-array, nameless entry, or missing key) as unassessed instead of silently disarming the hold sweep', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 42, title: 'No labels', mergeable: 'MERGEABLE', labels: [], files: [] },
        { number: 43, title: 'Bad labels', mergeable: 'MERGEABLE', labels: 'oops', files: [] },
        {
          number: 44,
          title: 'Nameless',
          mergeable: 'MERGEABLE',
          labels: [{ color: 'f00' }],
          files: [],
        },
        { number: 45, title: 'Missing key', mergeable: 'MERGEABLE', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    for (const pr of prs) {
      expect(pr).not.toHaveProperty('labels');
    }
    expect(prs[0]).not.toHaveProperty('labelsUnassessed');
    expect(prs[1]?.labelsUnassessed).toBe(true);
    expect(prs[2]?.labelsUnassessed).toBe(true);
    expect(prs[3]?.labelsUnassessed).toBe(true);
  });
});

describe('fetchOpenPrCandidates latest-reviews unassessed capture', () => {
  it('flags an unreadable latest-reviews report (non-array, stateless entry, or missing key) as unassessed instead of silently disarming the changes-requested sweep', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 51,
          title: 'Confirmed empty',
          mergeable: 'MERGEABLE',
          latestReviews: [],
          files: [],
        },
        {
          number: 52,
          title: 'Garbage reviews',
          mergeable: 'MERGEABLE',
          latestReviews: 'oops',
          files: [],
        },
        {
          number: 53,
          title: 'Stateless entry',
          mergeable: 'MERGEABLE',
          latestReviews: [{ author: { login: 'copilot' } }],
          files: [],
        },
        { number: 54, title: 'Missing key', mergeable: 'MERGEABLE', files: [] },
        {
          number: 55,
          title: 'Readable',
          mergeable: 'MERGEABLE',
          latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
          files: [],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('latestReviewsUnassessed');
    expect(prs[1]?.latestReviewsUnassessed).toBe(true);
    expect(prs[2]?.latestReviewsUnassessed).toBe(true);
    expect(prs[3]?.latestReviewsUnassessed).toBe(true);
    expect(prs[4]).not.toHaveProperty('latestReviewsUnassessed');
  });

  it('survives a null entry in latestReviews — flagged unassessed instead of a TypeError crashing the whole fetch, and a readable human CR beside it still counts', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 56,
              title: 'Null review entry',
              mergeable: 'MERGEABLE',
              latestReviews: [null],
              files: [],
            },
            {
              number: 57,
              title: 'Null entry beside a human CR',
              mergeable: 'MERGEABLE',
              latestReviews: [null, { state: 'CHANGES_REQUESTED', author: { login: 'human' } }],
              files: [],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.latestReviewsUnassessed).toBe(true);
    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[1]?.latestReviewsUnassessed).toBe(true);
    expect(prs[1]?.reviewChangesRequested).toBe(true);
  });
});

describe('fetchOpenPrCandidates files unassessed capture', () => {
  it('flags an unreadable files report (non-array, pathless or null entry, or missing key) as unassessed instead of silently shrinking the security sweep — readable paths still ride along', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 61, title: 'Confirmed empty', mergeable: 'MERGEABLE', files: [] },
        { number: 62, title: 'Garbage files', mergeable: 'MERGEABLE', files: 'oops' },
        {
          number: 63,
          title: 'Pathless entry',
          mergeable: 'MERGEABLE',
          files: [{ path: 'docs/HELLO.md' }, { additions: 3 }, { path: '' }],
        },
        {
          number: 64,
          title: 'Null entry',
          mergeable: 'MERGEABLE',
          files: [null, { path: 'docs/HELLO.md' }],
        },
        { number: 65, title: 'Missing key', mergeable: 'MERGEABLE' },
        {
          number: 66,
          title: 'Readable',
          mergeable: 'MERGEABLE',
          files: [{ path: 'docs/HELLO.md' }],
        },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('touchedPathsUnassessed');
    expect(prs[1]?.touchedPathsUnassessed).toBe(true);
    expect(prs[2]?.touchedPathsUnassessed).toBe(true);
    expect(prs[2]?.touchedPaths).toEqual(['docs/HELLO.md']);
    expect(prs[3]?.touchedPathsUnassessed).toBe(true);
    expect(prs[3]?.touchedPaths).toEqual(['docs/HELLO.md']);
    expect(prs[4]?.touchedPathsUnassessed).toBe(true);
    expect(prs[5]).not.toHaveProperty('touchedPathsUnassessed');
    expect(prs[5]?.touchedPaths).toEqual(['docs/HELLO.md']);
  });
});

describe('fetchOpenPrCandidates viewer-authored detection', () => {
  it('resolves the viewer once via gh api user and marks each candidate the viewer authored (login compared case-insensitively)', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 21,
              title: 'Own',
              mergeable: 'MERGEABLE',
              author: { login: 'MASTERMIND' },
              files: [],
            },
            {
              number: 22,
              title: 'Theirs',
              mergeable: 'MERGEABLE',
              author: { login: 'copilot' },
              files: [],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'mastermind' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.viewerIsAuthor).toBe(true);
    expect(prs[1]?.viewerIsAuthor).toBe(false);
    expect(exec).toHaveBeenCalledTimes(2);
    expect(exec).toHaveBeenCalledWith('gh', ['api', 'user']);
  });

  it('skips the gh api user spend entirely when no candidate reports an author login', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        { number: 23, title: 'No author', mergeable: 'MERGEABLE', files: [] },
      ]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('viewerIsAuthor');
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('spends no gh api user lookup off an authored comment alone — PR comments are not consulted, so a comment never pays for the viewer read', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 26,
              title: 'No author, no reviews, one comment',
              mergeable: 'MERGEABLE',
              files: [],
              comments: [{ author: { login: 'mastermind' }, body: 'a comment' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'mastermind' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('viewerIsAuthor');
    expect(prs[0]).not.toHaveProperty('ownComments');
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('leaves viewerIsAuthor absent when gh api user fails — ownership stays not-assessed and can only narrow', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 24,
              title: 'Own?',
              mergeable: 'MERGEABLE',
              author: { login: 'MASTERMIND' },
              files: [],
            },
          ]),
        };
      }
      return { code: 1, stdout: '' };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('viewerIsAuthor');
  });

  it('leaves viewerIsAuthor absent when gh api user returns malformed JSON — a parse failure is not-assessed, same as a failed exec', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 25,
              title: 'Own?',
              mergeable: 'MERGEABLE',
              author: { login: 'MASTERMIND' },
              files: [],
            },
          ]),
        };
      }
      return { code: 0, stdout: 'not json' };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('viewerIsAuthor');
  });

  it('leaves viewerIsAuthor absent when gh api user parses fine but reports no usable login — a valid-JSON, bad-shape response is not-assessed too', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 26,
              title: 'Own?',
              mergeable: 'MERGEABLE',
              author: { login: 'MASTERMIND' },
              files: [],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: '' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('viewerIsAuthor');
  });
});

describe('fetchOpenPrCandidates changes-requested detection', () => {
  it('flags a PR whose latest review from a reviewer OTHER than the KEEPER is CHANGES_REQUESTED (login compared case-insensitively)', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 51,
              title: 'A human said no',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'CHANGES_REQUESTED', author: { login: 'copilot' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
    expect(exec).toHaveBeenCalledWith('gh', ['api', 'user']);
  });

  it("flags CHANGES_REQUESTED from a second reviewer even when the first reviewer in the list only approved — each reviewer's latest review is checked, not just the first", async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 58,
              title: 'One approved, one requested changes',
              mergeable: 'MERGEABLE',
              latestReviews: [
                { state: 'APPROVED', author: { login: 'copilot' } },
                { state: 'CHANGES_REQUESTED', author: { login: 'another-human' } },
              ],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
  });

  it("ignores the KEEPER's OWN changes-requested review — a green PR the ritual once flagged is not stalled forever by its own stale review", async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 52,
              title: 'Only the KEEPER flagged it',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'CHANGES_REQUESTED', author: { login: 'mastermind' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
  });

  it("does not flag when a human reviewer's latest review is APPROVED or COMMENTED, not CHANGES_REQUESTED", async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 53,
              title: 'Approved',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
            {
              number: 54,
              title: 'Just commented',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'COMMENTED', author: { login: 'copilot' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[1]).not.toHaveProperty('reviewChangesRequested');
  });

  it("flags a CHANGES_REQUESTED review whose author gh did not report — an unattributed review counts as a human's, failing toward queue-for-human", async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 57,
              title: 'CR with no reported author',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'CHANGES_REQUESTED' }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
  });

  it('fetches the viewer login even when no PR reports an author, as long as a changes-requested review is present', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 55,
              title: 'No author field, but a human requested changes',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'CHANGES_REQUESTED', author: { login: 'copilot' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
    expect(exec).toHaveBeenCalledWith('gh', ['api', 'user']);
  });

  it('flags reviewChangesRequestedUnverified when a CR review exists but the viewer lookup failed — a standing "not yet" nobody could attribute fails closed, never toward a merge over it', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 56,
              title: 'CR but viewer unknown',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'CHANGES_REQUESTED', author: { login: 'copilot' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 1, stdout: '' };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[0]?.reviewChangesRequestedUnverified).toBe(true);
  });

  it('leaves both review flags absent when the viewer lookup fails on a PR with no changes-requested review — a mere lookup outage must not queue every PR', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 58,
              title: 'No standing review at all',
              mergeable: 'MERGEABLE',
              author: { login: 'someone-else' },
              latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 1, stdout: '' };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[0]).not.toHaveProperty('reviewChangesRequestedUnverified');
  });

  it('leaves reviewChangesRequestedUnverified absent when the viewer lookup succeeds — a verified review uses the confirmed flag alone', async () => {
    const exec: CliExec = vi.fn(async (_cmd: string, args: readonly string[]) => {
      if (args[0] === 'pr') {
        return {
          code: 0,
          stdout: JSON.stringify([
            {
              number: 59,
              title: 'CR with the viewer known',
              mergeable: 'MERGEABLE',
              latestReviews: [{ state: 'CHANGES_REQUESTED', author: { login: 'copilot' } }],
              files: [{ path: 'docs/HELLO.md' }],
            },
          ]),
        };
      }
      return { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
    expect(prs[0]).not.toHaveProperty('reviewChangesRequestedUnverified');
  });
});

describe('fetchOpenPrCandidates changes-requested detection through the review history', () => {
  // gh's `latestReviews` is the latest review per reviewer of ANY state, so a
  // human's CHANGES_REQUESTED followed by their own comment-only review shows
  // up there as COMMENTED — while GitHub keeps the request standing until that
  // reviewer approves or it is dismissed. The full `reviews` history (with
  // `submittedAt`) is the only gh-reported fact that sees through the mask.
  const row = {
    number: 61,
    title: 'Masked by a follow-up comment',
    mergeable: 'MERGEABLE',
    files: [{ path: 'docs/HELLO.md' }],
  };
  const viewerKnown = { code: 0, stdout: JSON.stringify({ login: 'MASTERMIND' }) };
  const viewerUnknown = { code: 1, stdout: '' };
  const execFor = (fields: Record<string, unknown>, viewer = viewerKnown): CliExec =>
    vi.fn(async (command: string, args: readonly string[]) => {
      if (command === 'gh' && args[0] === 'api') return viewer;
      return { code: 0, stdout: JSON.stringify([{ ...row, ...fields }]) };
    });

  it("flags a human's CHANGES_REQUESTED that a later comment-only review from the same reviewer masks in latestReviews — and spends the viewer lookup for it even with no author field", async () => {
    const exec = execFor({
      latestReviews: [{ state: 'COMMENTED', author: { login: 'copilot' } }],
      reviews: [
        {
          state: 'CHANGES_REQUESTED',
          author: { login: 'copilot' },
          submittedAt: '2026-09-01T09:00:00Z',
        },
        { state: 'COMMENTED', author: { login: 'copilot' }, submittedAt: '2026-09-01T10:00:00Z' },
      ],
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
    expect(exec).toHaveBeenCalledWith('gh', ['api', 'user']);
  });

  it("does not flag a CHANGES_REQUESTED the same reviewer later superseded with an approval, or one that was dismissed — only APPROVED/CHANGES_REQUESTED/DISMISSED set a reviewer's standing verdict", async () => {
    const exec: CliExec = vi.fn(async (command: string, args: readonly string[]) => {
      if (command === 'gh' && args[0] === 'api') return viewerKnown;
      return {
        code: 0,
        stdout: JSON.stringify([
          {
            ...row,
            number: 62,
            latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
            reviews: [
              {
                state: 'CHANGES_REQUESTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T09:00:00Z',
              },
              {
                state: 'APPROVED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T10:00:00Z',
              },
            ],
          },
          {
            ...row,
            number: 63,
            latestReviews: [{ state: 'COMMENTED', author: { login: 'copilot' } }],
            reviews: [
              {
                state: 'DISMISSED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T09:00:00Z',
              },
              {
                state: 'COMMENTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T10:00:00Z',
              },
            ],
          },
        ]),
      };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[1]).not.toHaveProperty('reviewChangesRequested');
  });

  it("ignores the KEEPER's OWN masked changes-requested review — the history sweep excludes the viewer the same way the latestReviews sweep does", async () => {
    const exec = execFor({
      latestReviews: [{ state: 'COMMENTED', author: { login: 'mastermind' } }],
      reviews: [
        {
          state: 'CHANGES_REQUESTED',
          author: { login: 'Mastermind' },
          submittedAt: '2026-09-01T09:00:00Z',
        },
        {
          state: 'COMMENTED',
          author: { login: 'mastermind' },
          submittedAt: '2026-09-01T10:00:00Z',
        },
      ],
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[0]).not.toHaveProperty('reviewChangesRequestedUnverified');
  });

  it('orders the history by submittedAt, not by array position — the LATER opinionated review is the standing one', async () => {
    const exec: CliExec = vi.fn(async (command: string, args: readonly string[]) => {
      if (command === 'gh' && args[0] === 'api') return viewerKnown;
      return {
        code: 0,
        stdout: JSON.stringify([
          {
            ...row,
            number: 64,
            latestReviews: [{ state: 'COMMENTED', author: { login: 'copilot' } }],
            // Listed CR-first, but the approval was submitted EARLIER — array
            // order alone would read the approval as standing; the request is.
            reviews: [
              {
                state: 'CHANGES_REQUESTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T10:00:00Z',
              },
              {
                state: 'APPROVED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T09:00:00Z',
              },
              {
                state: 'COMMENTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T11:00:00Z',
              },
            ],
          },
          {
            ...row,
            number: 65,
            latestReviews: [{ state: 'COMMENTED', author: { login: 'copilot' } }],
            // Listed approval-first, but the approval was submitted LATER —
            // array order alone would read the request as standing; it is not.
            reviews: [
              {
                state: 'APPROVED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T10:00:00Z',
              },
              {
                state: 'CHANGES_REQUESTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T09:00:00Z',
              },
              {
                state: 'COMMENTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T11:00:00Z',
              },
            ],
          },
        ]),
      };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
    expect(prs[1]).not.toHaveProperty('reviewChangesRequested');
  });

  it('flags an unattributed CHANGES_REQUESTED in the history as standing even when a later unattributed approval follows — nothing proves the two came from the same reviewer, so it fails toward a human', async () => {
    const exec = execFor({
      latestReviews: [{ state: 'COMMENTED', author: { login: 'copilot' } }],
      reviews: [
        { state: 'CHANGES_REQUESTED', submittedAt: '2026-09-01T09:00:00Z' },
        { state: 'APPROVED', submittedAt: '2026-09-01T10:00:00Z' },
      ],
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]?.reviewChangesRequested).toBe(true);
  });

  it('flags reviewChangesRequestedUnverified when the masked CR exists but the viewer lookup failed — and leaves both flags absent when the history shows no standing CR at all', async () => {
    const exec: CliExec = vi.fn(async (command: string, args: readonly string[]) => {
      if (command === 'gh' && args[0] === 'api') return viewerUnknown;
      return {
        code: 0,
        stdout: JSON.stringify([
          {
            ...row,
            number: 66,
            latestReviews: [{ state: 'COMMENTED', author: { login: 'copilot' } }],
            reviews: [
              {
                state: 'CHANGES_REQUESTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T09:00:00Z',
              },
              {
                state: 'COMMENTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T10:00:00Z',
              },
            ],
          },
          {
            ...row,
            number: 67,
            latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
            reviews: [
              {
                state: 'CHANGES_REQUESTED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T09:00:00Z',
              },
              {
                state: 'APPROVED',
                author: { login: 'copilot' },
                submittedAt: '2026-09-01T10:00:00Z',
              },
            ],
          },
        ]),
      };
    });

    const prs = await fetchOpenPrCandidates(exec);

    expect(prs[0]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[0]?.reviewChangesRequestedUnverified).toBe(true);
    expect(prs[1]).not.toHaveProperty('reviewChangesRequested');
    expect(prs[1]).not.toHaveProperty('reviewChangesRequestedUnverified');
  });

  it("judges nothing from an absent or unreadable history — the sweep is additive, so latestReviews alone still decides (today's behavior, narrowing-only)", async () => {
    const exec: CliExec = vi.fn(async (command: string, args: readonly string[]) => {
      if (command === 'gh' && args[0] === 'api') return viewerKnown;
      return {
        code: 0,
        stdout: JSON.stringify([
          {
            ...row,
            number: 68,
            latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
          },
          {
            ...row,
            number: 69,
            latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
            reviews: 'oops',
          },
          {
            ...row,
            number: 70,
            latestReviews: [{ state: 'APPROVED', author: { login: 'copilot' } }],
            reviews: [null, { author: { login: 'copilot' } }],
          },
        ]),
      };
    });

    const prs = await fetchOpenPrCandidates(exec);

    for (const pr of prs) {
      expect(pr).not.toHaveProperty('reviewChangesRequested');
      expect(pr).not.toHaveProperty('reviewChangesRequestedUnverified');
    }
  });
});

describe('remediateDanglingApproval', () => {
  // The exact dangling-approval shape: a merge decision whose approve landed
  // (code 0) but whose pinned merge was refused (code !== 0) — the
  // --match-head-commit TOCTOU refusal leaves the "policy-green" approval
  // standing over bytes the ritual never judged.
  function dangling() {
    const pr = candidate();
    const decision = planPrReview(pr);
    const commands = planPrReviewCommands(pr, decision);
    const results = [
      { command: commands[0]!, code: 0, stdout: 'approved' },
      { command: commands[1]!, code: 1, stdout: 'head mismatch' },
    ];
    return { pr, decision, results };
  }

  it('skips the dismissal when the PR actually MERGED despite the nonzero merge exit — gh can exit nonzero after the merge API call landed (e.g. a network error on a follow-up call), and the approval then accurately vouches for exactly the pinned bytes that merged', async () => {
    const { pr, decision, results } = dangling();
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 0, stdout: JSON.stringify({ state: 'MERGED' }) });

    const remediation = await remediateDanglingApproval(pr, decision, results, exec);

    expect(exec).toHaveBeenCalledTimes(1);
    expect(exec).toHaveBeenCalledWith('gh', ['pr', 'view', '12', '--json', 'state']);
    expect(remediation).toHaveLength(1);
    expect(remediation[0]?.code).toBe(0);
  });

  it('proceeds with the dismissal when the merged-state probe fails, returns garbage, or reports any non-MERGED state — only a CONFIRMED merge skips it; on a genuinely refused merge, dismissing stays the safe direction', async () => {
    for (const probe of [
      { code: 1, stdout: '' },
      { code: 0, stdout: 'not json' },
      { code: 0, stdout: JSON.stringify({ state: 'OPEN' }) },
    ]) {
      const { pr, decision, results } = dangling();
      const reviews = JSON.stringify([{ id: 1, state: 'APPROVED', body: decision.reasoning }]);
      const exec: CliExec = vi
        .fn()
        .mockResolvedValueOnce(probe)
        .mockResolvedValueOnce({ code: 0, stdout: reviews })
        .mockResolvedValue({ code: 0, stdout: '{}' });

      const remediation = await remediateDanglingApproval(pr, decision, results, exec);

      expect(exec).toHaveBeenNthCalledWith(3, 'gh', [
        'api',
        '--method',
        'PUT',
        'repos/{owner}/{repo}/pulls/12/reviews/1/dismissals',
        '-f',
        expect.stringMatching(/^message=/),
      ]);
      expect(remediation).toHaveLength(3);
    }
  });

  it("dismisses only the ritual's own dangling approval(s) — APPROVED reviews whose body is the posted reasoning — never anyone else's review", async () => {
    const { pr, decision, results } = dangling();
    const reviews = JSON.stringify([
      { id: 1, state: 'APPROVED', body: decision.reasoning },
      { id: 2, state: 'APPROVED', body: "someone else's approval" },
      { id: 3, state: 'CHANGES_REQUESTED', body: decision.reasoning },
      { id: 4, state: 'APPROVED', body: decision.reasoning },
      { id: 'nan', state: 'APPROVED', body: decision.reasoning },
    ]);
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 0, stdout: JSON.stringify({ state: 'OPEN' }) })
      .mockResolvedValueOnce({ code: 0, stdout: reviews })
      .mockResolvedValue({ code: 0, stdout: '{}' });

    const remediation = await remediateDanglingApproval(pr, decision, results, exec);

    expect(exec).toHaveBeenNthCalledWith(1, 'gh', ['pr', 'view', '12', '--json', 'state']);
    expect(exec).toHaveBeenNthCalledWith(2, 'gh', [
      'api',
      'repos/{owner}/{repo}/pulls/12/reviews?per_page=100',
    ]);
    expect(exec).toHaveBeenNthCalledWith(3, 'gh', [
      'api',
      '--method',
      'PUT',
      'repos/{owner}/{repo}/pulls/12/reviews/1/dismissals',
      '-f',
      expect.stringMatching(/^message=/),
    ]);
    expect(exec).toHaveBeenNthCalledWith(4, 'gh', [
      'api',
      '--method',
      'PUT',
      'repos/{owner}/{repo}/pulls/12/reviews/4/dismissals',
      '-f',
      expect.stringMatching(/^message=/),
    ]);
    expect(exec).toHaveBeenCalledTimes(4);
    expect(remediation).toHaveLength(4);
    expect(remediation.every((entry) => entry.code === 0)).toBe(true);
  });

  it('lists reviews with per_page=100 — GitHub pages reviews oldest-first at a default 30, so on a busy PR the freshly-posted dangling approval (chronologically LAST) would fall outside an unsized first page and the remediation would silently dismiss nothing', async () => {
    const { pr, decision, results } = dangling();
    const reviews = JSON.stringify([{ id: 9, state: 'APPROVED', body: decision.reasoning }]);
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 0, stdout: JSON.stringify({ state: 'OPEN' }) })
      .mockResolvedValueOnce({ code: 0, stdout: reviews })
      .mockResolvedValue({ code: 0, stdout: '{}' });

    await remediateDanglingApproval(pr, decision, results, exec);

    expect(exec).toHaveBeenNthCalledWith(2, 'gh', [
      'api',
      'repos/{owner}/{repo}/pulls/12/reviews?per_page=100',
    ]);
  });

  it('does not assert a specific unverified cause in the dismissal message — the pinned merge can fail for reasons other than a moved head (e.g. an unmet branch-protection requirement), and the ritual never re-checks which one actually happened', async () => {
    const { pr, decision, results } = dangling();
    const reviews = JSON.stringify([{ id: 1, state: 'APPROVED', body: decision.reasoning }]);
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 0, stdout: JSON.stringify({ state: 'OPEN' }) })
      .mockResolvedValueOnce({ code: 0, stdout: reviews })
      .mockResolvedValue({ code: 0, stdout: '{}' });

    await remediateDanglingApproval(pr, decision, results, exec);

    const mockExec = exec as unknown as ReturnType<typeof vi.fn>;
    const dismissArgs = mockExec.mock.calls[2]?.[1] as string[];
    const message = dismissArgs.find((arg) => arg.startsWith('message='));
    expect(message).toBeDefined();
    expect(message).not.toMatch(/the head moved/i);
  });

  it('does nothing when the merge succeeded, when the approve itself failed, or when the decision was not a merge', async () => {
    const exec: CliExec = vi.fn();
    const { pr, decision, results } = dangling();

    const merged = results.map((entry) => ({ ...entry, code: 0 }));
    expect(await remediateDanglingApproval(pr, decision, merged, exec)).toEqual([]);

    const approveFailed = [{ ...results[0]!, code: 1 }];
    expect(await remediateDanglingApproval(pr, decision, approveFailed, exec)).toEqual([]);

    const rcPr = candidate({ gateStatus: 'fail' });
    const rcDecision = planPrReview(rcPr);
    const rcCommands = planPrReviewCommands(rcPr, rcDecision);
    const rcResults = [{ command: rcCommands[0]!, code: 1, stdout: '' }];
    expect(await remediateDanglingApproval(rcPr, rcDecision, rcResults, exec)).toEqual([]);

    expect(exec).not.toHaveBeenCalled();
  });

  it('fails soft when the review list cannot be fetched or parsed — reports the probe and fetch attempts, dismisses nothing', async () => {
    const { pr, decision, results } = dangling();

    const failing: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });
    const fetchFailed = await remediateDanglingApproval(pr, decision, results, failing);
    expect(fetchFailed).toHaveLength(2);
    expect(fetchFailed[1]?.code).toBe(1);
    expect(failing).toHaveBeenCalledTimes(2);

    const garbage: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: 'not json' });
    const parseFailed = await remediateDanglingApproval(pr, decision, results, garbage);
    expect(parseFailed).toHaveLength(2);
    expect(garbage).toHaveBeenCalledTimes(2);

    const notArray: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: JSON.stringify({}) });
    const nonArrayResult = await remediateDanglingApproval(pr, decision, results, notArray);
    expect(nonArrayResult).toHaveLength(2);
    expect(notArray).toHaveBeenCalledTimes(2);
  });
});

/**
 * The cross-run twin of remediateDanglingApproval: a CRASHED earlier run
 * posted a policy-green approval and never got to merge, or a later pass
 * simply no longer judges the PR merge-worthy (a new commit landed, gate
 * flipped red). Either way the approval stands over bytes the ritual would
 * no longer vouch for, and it must not keep satisfying branch protection
 * while THIS pass posts only a request-changes review, or nothing at all.
 */
describe('remediateStalePolicyGreenApprovals', () => {
  it('returns [] and lists nothing when the fresh decision IS a merge — a merge posts its own fresh approval, so no earlier one needs sweeping', async () => {
    const pr = candidate();
    const decision = planPrReview(pr);
    expect(decision.decision).toBe('merge');
    const exec: CliExec = vi.fn();

    expect(await remediateStalePolicyGreenApprovals(pr, decision, exec)).toEqual([]);
    expect(exec).not.toHaveBeenCalled();
  });

  it("dismisses the ritual's own stale policy-green approval when a fresh pass no longer decides merge", async () => {
    const pr = candidate({ gateStatus: 'fail' });
    const decision = planPrReview(pr);
    expect(decision.decision).toBe('request-changes');
    // The exact body an earlier pass's merge decision posted for this PR.
    const staleBody = planPrReview(candidate()).reasoning;
    const reviews = JSON.stringify([{ id: 7, state: 'APPROVED', body: staleBody }]);
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 0, stdout: reviews })
      .mockResolvedValue({ code: 0, stdout: '{}' });

    const remediation = await remediateStalePolicyGreenApprovals(pr, decision, exec);

    expect(exec).toHaveBeenNthCalledWith(1, 'gh', [
      'api',
      'repos/{owner}/{repo}/pulls/12/reviews?per_page=100',
    ]);
    expect(exec).toHaveBeenNthCalledWith(2, 'gh', [
      'api',
      '--method',
      'PUT',
      'repos/{owner}/{repo}/pulls/12/reviews/7/dismissals',
      '-f',
      expect.stringMatching(/^message=/),
    ]);
    expect(exec).toHaveBeenCalledTimes(2);
    expect(remediation).toHaveLength(2);
    expect(remediation.every((entry) => entry.code === 0)).toBe(true);
  });

  it("dismisses only the ritual's own matching APPROVED reviews — never someone else's, a non-APPROVED state, or a non-integer id", async () => {
    const pr = candidate({ gateStatus: 'fail' });
    const decision = planPrReview(pr);
    const staleBody = planPrReview(candidate()).reasoning;
    const reviews = JSON.stringify([
      { id: 1, state: 'APPROVED', body: staleBody },
      { id: 2, state: 'APPROVED', body: "someone else's approval" },
      { id: 3, state: 'CHANGES_REQUESTED', body: staleBody },
      { id: 4, state: 'APPROVED', body: staleBody },
      { id: 'nan', state: 'APPROVED', body: staleBody },
    ]);
    const exec: CliExec = vi
      .fn()
      .mockResolvedValueOnce({ code: 0, stdout: reviews })
      .mockResolvedValue({ code: 0, stdout: '{}' });

    const remediation = await remediateStalePolicyGreenApprovals(pr, decision, exec);

    expect(exec).toHaveBeenNthCalledWith(2, 'gh', [
      'api',
      '--method',
      'PUT',
      'repos/{owner}/{repo}/pulls/12/reviews/1/dismissals',
      '-f',
      expect.stringMatching(/^message=/),
    ]);
    expect(exec).toHaveBeenNthCalledWith(3, 'gh', [
      'api',
      '--method',
      'PUT',
      'repos/{owner}/{repo}/pulls/12/reviews/4/dismissals',
      '-f',
      expect.stringMatching(/^message=/),
    ]);
    expect(exec).toHaveBeenCalledTimes(3);
    expect(remediation).toHaveLength(3);
  });

  it('returns [] outright when the list succeeds but nothing stale is found — no dismissal call is planned', async () => {
    const pr = candidate({ gateStatus: 'fail' });
    const decision = planPrReview(pr);
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: '[]' });

    expect(await remediateStalePolicyGreenApprovals(pr, decision, exec)).toEqual([]);
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('fails soft — returns [] — when the review list cannot be fetched or parsed, or is not an array', async () => {
    const pr = candidate({ gateStatus: 'fail' });
    const decision = planPrReview(pr);

    const failing: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });
    expect(await remediateStalePolicyGreenApprovals(pr, decision, failing)).toEqual([]);

    const garbage: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: 'not json' });
    expect(await remediateStalePolicyGreenApprovals(pr, decision, garbage)).toEqual([]);

    const notArray: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: JSON.stringify({}) });
    expect(await remediateStalePolicyGreenApprovals(pr, decision, notArray)).toEqual([]);
  });
});

describe('isRitualPolicyGreenApprovalBody', () => {
  it('round-trips the exact reasoning planPrReview posts on a merge', () => {
    // The stale-approval sweep recognizes the ritual's own approvals by this
    // shape — if the merge reasoning's wording ever drifts from the matcher,
    // crashed-run approvals become undismissable, so the coupling is pinned.
    const decision = planPrReview(candidate());
    expect(decision.decision).toBe('merge');
    expect(isRitualPolicyGreenApprovalBody(decision.reasoning, 12)).toBe(true);
  });

  it('matches despite a title edited after the approve was posted', () => {
    const body =
      '#12 "A title long since renamed" is policy-green — gate passed, no conflicts, no security-sensitive paths touched.';
    expect(isRitualPolicyGreenApprovalBody(body, 12)).toBe(true);
  });

  it('rejects other PR numbers, non-strings, and human review bodies', () => {
    const body = planPrReview(candidate()).reasoning;
    expect(isRitualPolicyGreenApprovalBody(body, 13)).toBe(false);
    expect(isRitualPolicyGreenApprovalBody(undefined, 12)).toBe(false);
    expect(isRitualPolicyGreenApprovalBody(42, 12)).toBe(false);
    expect(isRitualPolicyGreenApprovalBody('LGTM, nice work', 12)).toBe(false);
    expect(
      isRitualPolicyGreenApprovalBody(
        '#12 "x" — the gate failed; an agent\'s judgment never substitutes for it.',
        12,
      ),
    ).toBe(false);
  });
});

describe('planPrReview @-mention neutralization (posted verdicts never ping from the founder identity)', () => {
  // Every reasoning string is posted verbatim under the founder's own gh
  // login (comment, request-changes body, or approve body), and GitHub
  // linkifies @name anywhere in a posted body — so a contributor-controlled
  // title like "fix typo @acme/everyone" would make the KEEPER ping
  // arbitrary users/teams AS MASTERMIND the moment it posts its verdict.
  const ZWSP = '​';

  it('neutralizes @-mentions a contributor plants in the PR title before they reach a posted verdict body', () => {
    const decision = planPrReview(
      candidate({ title: 'Fix typo — thanks @octocat and @acme/release-team' }),
    );
    expect(decision.reasoning).toContain(`@${ZWSP}octocat`);
    expect(decision.reasoning).toContain(`@${ZWSP}acme/release-team`);
    expect(decision.reasoning).not.toContain('@octocat');
    expect(decision.reasoning).not.toContain('@acme');
  });

  it('neutralizes the policy-green approve body too, and the stale-approval matcher still recognizes it', () => {
    const decision = planPrReview(candidate({ title: 'apply @octocat suggestion' }));
    expect(decision.decision).toBe('merge');
    expect(decision.reasoning).toContain(`@${ZWSP}octocat`);
    expect(decision.reasoning).not.toContain('@octocat');
    expect(isRitualPolicyGreenApprovalBody(decision.reasoning, 12)).toBe(true);
  });

  it('neutralizes @-leading conflict paths named in a request-changes reasoning — an attacker names files too', () => {
    const decision = planPrReview(
      candidate({ mergeable: false, conflictingPaths: ['@octocat', 'src/a.ts'] }),
    );
    expect(decision.decision).toBe('request-changes');
    expect(decision.reasoning).toContain(`@${ZWSP}octocat`);
    expect(decision.reasoning).not.toContain('@octocat');
  });

  it('neutralizes @-leading rename sources in the security-hard rename verdict WITHOUT weakening the sweep', () => {
    const decision = planPrReview(candidate({ renamedFromPaths: ['@acme/auth-helpers.ts'] }));
    // The guarded-rename queue-for-human still fires (the 'auth' marker
    // match is untouched — no marker contains '@'), only the posted text
    // is neutralized.
    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain(`@${ZWSP}acme/auth-helpers.ts`);
    expect(decision.reasoning).not.toContain('@acme');
  });

  it('leaves a bare @ (not followed by an alphanumeric) and mention-free titles byte-identical', () => {
    const decision = planPrReview(candidate({ title: 'Sparkline fix @ last' }));
    expect(decision.reasoning).toContain('"Sparkline fix @ last"');
    expect(decision.reasoning).not.toContain(ZWSP);
  });

  it('neutralizes @-leading base branch names in the canonical-base queue-for-human reasoning', () => {
    // gh reports baseRefName from the PR's own metadata — a base branch
    // named with an npm-scoped-package-style '@' segment is valid git ref
    // syntax anyone with push access to the base repo can create.
    const decision = planPrReview(candidate({ baseRefName: 'release/@octocat' }));
    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain(`@${ZWSP}octocat`);
    expect(decision.reasoning).not.toContain('@octocat');
  });

  it('is idempotent — an already-neutralized mention is not double-escaped', () => {
    const decision = planPrReview(candidate({ title: `ping @${ZWSP}octocat` }));
    expect(decision.reasoning).toContain(`@${ZWSP}octocat`);
    expect(decision.reasoning).not.toContain(`@${ZWSP}${ZWSP}`);
  });
});

describe('planPrReviewCommands request-changes idempotency (re-runs mint nothing twice)', () => {
  // A red-gate PR: planPrReview requests changes on every pass while the
  // author leaves it red — exactly the shape that was collecting one
  // identical request-changes review per pass.
  const redGate: PrReviewCandidate = {
    number: 90,
    title: 'plain change, red gate',
    gateStatus: 'fail',
    mergeable: true,
    touchedPaths: ['apps/dashboard/src/web/sparkline.ts'],
  };

  it("plans NO command when the ritual's own standing changes-requested review already carries this exact reasoning", () => {
    const decision = planPrReview(redGate);
    expect(decision.decision).toBe('request-changes');
    const commands = planPrReviewCommands(
      { ...redGate, ownRequestChangesBody: decision.reasoning },
      decision,
    );
    expect(commands).toEqual([]);
  });

  it('still plans the review when the standing body carries DIFFERENT text — a changed fact posts fresh', () => {
    const decision = planPrReview(redGate);
    const commands = planPrReviewCommands(
      { ...redGate, ownRequestChangesBody: 'an earlier pass requested different changes' },
      decision,
    );
    expect(commands).toHaveLength(1);
    expect(commands[0]?.args).toContain('--request-changes');
  });

  it('a standing request-changes body never causes a queued PR to post anything', () => {
    const queued: PrReviewCandidate = {
      number: 91,
      title: 'touches a guarded path',
      gateStatus: 'pass',
      mergeable: true,
      touchedPaths: ['apps/dashboard/src/server/server.ts'],
    };
    const decision = planPrReview(queued);
    expect(decision.decision).toBe('queue-for-human');
    expect(
      planPrReviewCommands({ ...queued, ownRequestChangesBody: decision.reasoning }, decision),
    ).toEqual([]);
  });
});

describe('fetchOpenPrCandidates own request-changes review capture (request-changes dedup wiring)', () => {
  const row = {
    number: 6,
    title: 'y',
    author: { login: 'someone' },
    mergeable: 'MERGEABLE',
    baseRefName: 'main',
    headRefOid: 'abc123',
    statusCheckRollup: [],
    files: [{ path: 'a.ts' }],
  };

  const execFor =
    (latestReviews: unknown): CliExec =>
    async (command, args) => {
      if (command === 'gh' && args[0] === 'api') return { code: 0, stdout: '{"login":"Keeper"}' };
      return { code: 0, stdout: JSON.stringify([{ ...row, latestReviews }]) };
    };

  it("captures the viewer's own standing CHANGES_REQUESTED body (case-insensitive login match) without tripping the human changes-requested guard", async () => {
    const [pr] = await fetchOpenPrCandidates(
      execFor([
        { state: 'CHANGES_REQUESTED', author: { login: 'keeper' }, body: 'prior reasoning' },
      ]),
    );
    expect(pr?.ownRequestChangesBody).toBe('prior reasoning');
    expect('reviewChangesRequested' in (pr ?? {})).toBe(false);
  });

  it("leaves it absent when the standing changes-requested review is someone ELSE's — that one trips the human guard instead", async () => {
    const [pr] = await fetchOpenPrCandidates(
      execFor([
        { state: 'CHANGES_REQUESTED', author: { login: 'copilot' }, body: 'their reasoning' },
      ]),
    );
    expect('ownRequestChangesBody' in (pr ?? {})).toBe(false);
    expect(pr?.reviewChangesRequested).toBe(true);
  });

  it("leaves it absent when the viewer's own latest review is not CHANGES_REQUESTED", async () => {
    const [pr] = await fetchOpenPrCandidates(
      execFor([{ state: 'APPROVED', author: { login: 'keeper' }, body: 'looks good' }]),
    );
    expect('ownRequestChangesBody' in (pr ?? {})).toBe(false);
  });

  it('leaves it absent on an empty or non-string body rather than deduping against garbage', async () => {
    const [empty] = await fetchOpenPrCandidates(
      execFor([{ state: 'CHANGES_REQUESTED', author: { login: 'keeper' }, body: '' }]),
    );
    expect('ownRequestChangesBody' in (empty ?? {})).toBe(false);

    const [garbage] = await fetchOpenPrCandidates(
      execFor([{ state: 'CHANGES_REQUESTED', author: { login: 'keeper' }, body: 42 }]),
    );
    expect('ownRequestChangesBody' in (garbage ?? {})).toBe(false);
  });
});

describe('isRitualPolicyGreenApprovalBody', () => {
  it('round-trips the exact reasoning planPrReview posts on a merge', () => {
    // The stale-approval sweep recognizes the ritual's own approvals by this
    // shape — if the merge reasoning's wording ever drifts from the matcher,
    // crashed-run approvals become undismissable, so the coupling is pinned.
    const decision = planPrReview(candidate());
    expect(decision.decision).toBe('merge');
    expect(isRitualPolicyGreenApprovalBody(decision.reasoning, 12)).toBe(true);
  });

  it('matches despite a title edited after the approve was posted', () => {
    const body =
      '#12 "A title long since renamed" is policy-green — gate passed, no conflicts, no security-sensitive paths touched.';
    expect(isRitualPolicyGreenApprovalBody(body, 12)).toBe(true);
  });

  it('rejects other PR numbers, non-strings, and human review bodies', () => {
    const body = planPrReview(candidate()).reasoning;
    expect(isRitualPolicyGreenApprovalBody(body, 13)).toBe(false);
    expect(isRitualPolicyGreenApprovalBody(undefined, 12)).toBe(false);
    expect(isRitualPolicyGreenApprovalBody(42, 12)).toBe(false);
    expect(isRitualPolicyGreenApprovalBody('LGTM, nice work', 12)).toBe(false);
    expect(
      isRitualPolicyGreenApprovalBody(
        '#12 "x" — the gate failed; an agent\'s judgment never substitutes for it.',
        12,
      ),
    ).toBe(false);
  });
});

describe('fetchOpenPrCandidateReport', () => {
  it('flags a nonzero gh pr list exit as fetchFailed instead of masquerading as an empty queue', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });

    const report = await fetchOpenPrCandidateReport(exec);

    expect(report.candidates).toEqual([]);
    expect(report.fetchFailed).toBe(true);
  });

  it('flags unparseable gh output as fetchFailed', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: 'not json' });

    const report = await fetchOpenPrCandidateReport(exec);

    expect(report.candidates).toEqual([]);
    expect(report.fetchFailed).toBe(true);
  });

  it('flags a non-array gh report as fetchFailed', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: '{"oops":true}' });

    const report = await fetchOpenPrCandidateReport(exec);

    expect(report.candidates).toEqual([]);
    expect(report.fetchFailed).toBe(true);
  });

  it('leaves fetchFailed absent on a successful read — a CONFIRMED empty queue stays a plain empty list', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 0, stdout: '[]' });

    const report = await fetchOpenPrCandidateReport(exec);

    expect(report.candidates).toEqual([]);
    expect('fetchFailed' in report).toBe(false);
  });

  it('returns parsed candidates on success, same shapes fetchOpenPrCandidates emits', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 7,
          title: 'docs: fix typo',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/README.md' }],
        },
      ]),
    });

    const report = await fetchOpenPrCandidateReport(exec);

    expect(report.fetchFailed).toBeUndefined();
    expect(report.candidates).toHaveLength(1);
    expect(report.candidates[0]?.number).toBe(7);
    expect(report.candidates[0]?.touchedPaths).toEqual(['docs/README.md']);
  });

  it('skips a null or non-object row instead of rejecting the whole open-PR read', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        null,
        {
          number: 7,
          title: 'docs: fix typo',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }],
          files: [{ path: 'docs/README.md' }],
        },
        'nope',
      ]),
    });

    const report = await fetchOpenPrCandidateReport(exec);

    expect(report.fetchFailed).toBeUndefined();
    expect(report.candidates.map((c) => c.number)).toEqual([7]);
  });

  it('keeps fetchOpenPrCandidates returning a bare [] on failure — the execute miss path probes that case itself', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });

    expect(await fetchOpenPrCandidates(exec)).toEqual([]);
  });
});

describe('unresolved review-thread guard (branch protection requires conversation resolution)', () => {
  it('queues an otherwise policy-green PR for a human when a reviewer\'s line-level thread is still unresolved — a human "look at this" the ritual must not squash-merge over, and the merge would be refused after the approve posted anyway', () => {
    const decision = planPrReview(candidate({ unresolvedReviewThreads: 2 }));

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('2 unresolved review thread');
    expect(decision.reasoning).toContain('conversation resolution');
  });

  it('queues for a human when the thread sweep was never assessed — a merge asserts every conversation is resolved, so an absent read fails closed, never toward a merge', () => {
    const decision = planPrReview(unassessedThreadsCandidate());

    expect(decision.decision).toBe('queue-for-human');
    expect(decision.reasoning).toContain('could not be read');
  });

  it('merges on a CONFIRMED zero — the only state a merge may treat as clean', () => {
    expect(planPrReview(candidate({ unresolvedReviewThreads: 0 })).decision).toBe('merge');
  });

  it('sits last in the merge tier: the security-hard rule still leads, a red gate still gets its honest request-changes, and every earlier merge-tier guard still names its own reason', () => {
    expect(
      planPrReview(
        candidate({
          unresolvedReviewThreads: 1,
          touchedPaths: ['apps/dashboard/src/server/server.ts'],
        }),
      ).reasoning,
    ).toContain('security-hard');
    expect(
      planPrReview(candidate({ unresolvedReviewThreads: 1, gateStatus: 'fail' })),
    ).toMatchObject({
      decision: 'request-changes',
    });
    expect(
      planPrReview(candidate({ unresolvedReviewThreads: 1, baseRefName: 'develop' })).reasoning,
    ).toContain("'develop'");
    expect(
      planPrReview(candidate({ unresolvedReviewThreads: 1, autoMergeArmed: true })).reasoning,
    ).toContain('auto-merge armed');
    expect(planPrReview(unassessedThreadsCandidate({ labels: ['hold'] })).reasoning).toContain(
      'hold label',
    );
  });

  it('outranks the operator policy lever — a human merging by hand under AUTOPILOT_PR_AUTOMERGE=off must know a thread is still open', () => {
    expect(planPrReview(candidate({ unresolvedReviewThreads: 1 }), 'off').reasoning).toContain(
      'unresolved review thread',
    );
    expect(planPrReview(unassessedThreadsCandidate(), 'off').reasoning).toContain(
      'could not be read',
    );
  });

  it('plans nothing when unresolved review threads queue the PR for a human', () => {
    const pr = candidate({ unresolvedReviewThreads: 1 });
    const decision = planPrReview(pr);

    expect(decision.decision).toBe('queue-for-human');
    expect(planPrReviewCommands(pr, decision)).toEqual([]);
  });
});

function reviewThreadsGraphql(nodes: unknown): string {
  return JSON.stringify({ data: { repository: { pullRequests: { nodes } } } });
}

describe('fetchUnresolvedReviewThreadCounts', () => {
  it("spends one gh api graphql read scoped to the current repo via {owner}/{repo} placeholders and counts each open PR's unresolved threads", async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: reviewThreadsGraphql([
        {
          number: 12,
          reviewThreads: {
            totalCount: 3,
            nodes: [{ isResolved: false }, { isResolved: true }, { isResolved: false }],
          },
        },
        { number: 13, reviewThreads: { totalCount: 0, nodes: [] } },
      ]),
    });

    const counts = await fetchUnresolvedReviewThreadCounts(exec);

    expect(exec).toHaveBeenCalledTimes(1);
    const [bin, args] = vi.mocked(exec).mock.calls[0] as [string, readonly string[]];
    expect(bin).toBe('gh');
    expect(args.slice(0, 7)).toEqual([
      'api',
      'graphql',
      '-F',
      'owner={owner}',
      '-F',
      'name={repo}',
      '-f',
    ]);
    expect(args[7]).toMatch(/^query=/);
    expect(args[7]).toContain('pullRequests(states: OPEN, first: 100');
    expect(args[7]).toContain('reviewThreads(first: 100)');
    expect(args[7]).toContain('isResolved');
    expect([...counts]).toEqual([
      [12, 2],
      [13, 0],
    ]);
  });

  it('confirms nothing when the read fails or the output is unreadable — an empty map leaves every candidate unassessed', async () => {
    for (const reply of [
      { code: 1, stdout: '' },
      { code: 0, stdout: 'not json' },
      { code: 0, stdout: '{"data":null}' },
      { code: 0, stdout: reviewThreadsGraphql('oops') },
    ]) {
      const exec: CliExec = vi.fn().mockResolvedValue(reply);

      expect((await fetchUnresolvedReviewThreadCounts(exec)).size).toBe(0);
    }
  });

  it('confirms only a PR whose thread page is COMPLETE and every entry readable — a truncated page (totalCount past the fetched nodes), a non-boolean isResolved, a garbage node, or an unreadable number stays unconfirmed', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: reviewThreadsGraphql([
        { number: 1, reviewThreads: { totalCount: 101, nodes: [{ isResolved: true }] } },
        { number: 2, reviewThreads: { totalCount: 1, nodes: [{ isResolved: 'no' }] } },
        null,
        { number: 'x', reviewThreads: { totalCount: 0, nodes: [] } },
        { number: 3, reviewThreads: 'oops' },
        { number: 5, reviewThreads: { totalCount: 'many', nodes: [] } },
        { number: 4, reviewThreads: { totalCount: 1, nodes: [{ isResolved: false }] } },
      ]),
    });

    const counts = await fetchUnresolvedReviewThreadCounts(exec);

    expect([...counts]).toEqual([[4, 1]]);
  });
});

describe('annotateReviewThreads', () => {
  it('spends the read only when some candidate would otherwise merge — a batch with nothing at the merge tier passes through untouched, no gh call', async () => {
    const red = unassessedThreadsCandidate({ gateStatus: 'fail' });
    const held = unassessedThreadsCandidate({ labels: ['do-not-merge'] });
    const exec: CliExec = vi.fn();

    const annotated = await annotateReviewThreads([red, held], exec);

    expect(exec).not.toHaveBeenCalled();
    expect(annotated[0]).toBe(red);
    expect(annotated[1]).toBe(held);
  });

  it('annotates every confirmed candidate from the one read, immutably, and leaves an unconfirmed one absent so the merge tier fails closed on it', async () => {
    const green = unassessedThreadsCandidate({ number: 12 });
    const missing = unassessedThreadsCandidate({ number: 13 });
    const red = unassessedThreadsCandidate({ number: 14, gateStatus: 'fail' });
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: reviewThreadsGraphql([
        { number: 12, reviewThreads: { totalCount: 1, nodes: [{ isResolved: false }] } },
        { number: 14, reviewThreads: { totalCount: 0, nodes: [] } },
      ]),
    });

    const annotated = await annotateReviewThreads([green, missing, red], exec);

    expect(exec).toHaveBeenCalledTimes(1);
    expect(annotated[0]).toEqual({ ...green, unresolvedReviewThreads: 1 });
    expect('unresolvedReviewThreads' in green).toBe(false);
    expect(annotated[1]).toBe(missing);
    expect(annotated[2]).toEqual({ ...red, unresolvedReviewThreads: 0 });
    expect(planPrReview(annotated[0]!).decision).toBe('queue-for-human');
    expect(planPrReview(annotated[1]!).reasoning).toContain('could not be read');
  });

  it('spends the read for a would-merge candidate even under the off policy — the policy-off queue reasoning must still be honest about an open thread', async () => {
    const green = unassessedThreadsCandidate();
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: reviewThreadsGraphql([
        { number: 12, reviewThreads: { totalCount: 1, nodes: [{ isResolved: false }] } },
      ]),
    });

    const [annotated] = await annotateReviewThreads([green], exec);

    expect(exec).toHaveBeenCalledTimes(1);
    expect(planPrReview(annotated!, 'off').reasoning).toContain('unresolved review thread');
  });

  it('a would-merge candidate whose read failed stays unassessed — the decision queues it with the honest "could not be read" reason rather than merging over a thread nobody checked', async () => {
    const green = unassessedThreadsCandidate();
    const exec: CliExec = vi.fn().mockResolvedValue({ code: 1, stdout: '' });

    const [annotated] = await annotateReviewThreads([green], exec);

    expect(annotated).toBe(green);
    expect(planPrReview(annotated!)).toMatchObject({ decision: 'queue-for-human' });
    expect(planPrReview(annotated!).reasoning).toContain('could not be read');
  });
});

function workflowRunsJson(runs: unknown): string {
  return JSON.stringify({ workflow_runs: runs });
}

describe('fetchAwaitingApprovalRunIds', () => {
  it('spends one gh api read of the Actions run list, filtered server-side to pull_request/action_required, and groups confirmed run ids by head sha', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: workflowRunsJson([
        { id: 111, head_sha: 'aaa', status: 'action_required' },
        { id: 222, head_sha: 'aaa', status: 'action_required' },
        { id: 333, head_sha: 'bbb', status: 'action_required' },
      ]),
    });

    const byHeadSha = await fetchAwaitingApprovalRunIds(exec);

    expect(exec).toHaveBeenCalledTimes(1);
    expect(exec).toHaveBeenCalledWith('gh', [
      'api',
      `repos/{owner}/{repo}/actions/runs?event=pull_request&status=action_required&per_page=${MAX_PR_LIST_CANDIDATES}`,
    ]);
    expect([...byHeadSha]).toEqual([
      ['aaa', [111, 222]],
      ['bbb', [333]],
    ]);
  });

  it('confirms nothing when the read fails or the output is unreadable', async () => {
    for (const reply of [
      { code: 1, stdout: '' },
      { code: 0, stdout: 'not json' },
      { code: 0, stdout: '{"workflow_runs": null}' },
      { code: 0, stdout: workflowRunsJson('oops') },
    ]) {
      const exec: CliExec = vi.fn().mockResolvedValue(reply);

      expect((await fetchAwaitingApprovalRunIds(exec)).size).toBe(0);
    }
  });

  it('drops an unreadable entry instead of guessing at it — a non-integer id, an empty/non-string head sha, a status other than the literal action_required, or a garbage node', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: workflowRunsJson([
        { id: 'x', head_sha: 'aaa', status: 'action_required' },
        { id: 1, head_sha: '', status: 'action_required' },
        { id: 2, head_sha: 'bbb', status: 'completed' },
        null,
        { id: 3, head_sha: 'ccc', status: 'action_required' },
      ]),
    });

    const byHeadSha = await fetchAwaitingApprovalRunIds(exec);

    expect([...byHeadSha]).toEqual([['ccc', [3]]]);
  });
});

describe('annotateAwaitingApproval', () => {
  it('spends the read only when some candidate is unreported — every other gate status skips it entirely, no gh call', async () => {
    const green = candidate();
    const failed = candidate({ number: 13, gateStatus: 'fail' });
    const exec: CliExec = vi.fn();

    const annotated = await annotateAwaitingApproval([green, failed], exec);

    expect(exec).not.toHaveBeenCalled();
    expect(annotated[0]).toBe(green);
    expect(annotated[1]).toBe(failed);
  });

  it('annotates an unreported candidate whose head sha matches a confirmed action_required run, immutably, and leaves a non-matching one unchanged', async () => {
    const unreported = candidate({ gateStatus: 'unreported', headRefOid: HEAD_SHA });
    const noMatch = candidate({ number: 13, gateStatus: 'unreported', headRefOid: 'ffff' });
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: workflowRunsJson([{ id: 555, head_sha: HEAD_SHA, status: 'action_required' }]),
    });

    const annotated = await annotateAwaitingApproval([unreported, noMatch], exec);

    expect(exec).toHaveBeenCalledTimes(1);
    expect(annotated[0]).toEqual({ ...unreported, awaitingApprovalRunIds: [555] });
    expect('awaitingApprovalRunIds' in unreported).toBe(false);
    expect(annotated[1]).toBe(noMatch);
    expect(planPrReview(annotated[0]!).reasoning).toContain('555');
  });

  it('an unreported candidate with no confirmed head-sha match, or an absent headRefOid, passes through unchanged', async () => {
    const noHead = candidate({ gateStatus: 'unreported' });
    const { headRefOid: _omitted, ...rest } = noHead;
    const unpinned = rest as PrReviewCandidate;
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: workflowRunsJson([{ id: 1, head_sha: 'unrelated', status: 'action_required' }]),
    });

    const annotated = await annotateAwaitingApproval([noHead, unpinned], exec);

    expect(annotated[0]).toBe(noHead);
    expect(annotated[1]).toBe(unpinned);
  });
});

/**
 * summarizePrCheckRuns — the display rows behind `gateStatus`'s one word
 * (operator, 2026-09-09: "לתת יותר ביטוי לטסטים שמתרחשים, השלבים").
 * Display-only by construction: no decision in this file reads them, so
 * these assert the SHAPE and the honesty of the mapping, never a policy.
 */
describe('summarizePrCheckRuns', () => {
  it('maps every rollup entry to a named row with its display state', () => {
    const rows = summarizePrCheckRuns([
      { name: 'verify (ubuntu-latest)', conclusion: 'SUCCESS', status: 'COMPLETED' },
      { name: 'verify (windows-latest)', status: 'IN_PROGRESS' },
      { name: 'e2e', status: 'QUEUED' },
      { name: 'lint', conclusion: 'FAILURE', status: 'COMPLETED' },
      { name: 'codeql', conclusion: 'SKIPPED', status: 'COMPLETED' },
    ]);

    expect(rows.map((r) => r.state)).toEqual(['pass', 'running', 'queued', 'fail', 'skipped']);
  });

  it('flags the (optional) jobs rather than hiding them — a hidden red is an unanswerable question', () => {
    const [row] = summarizePrCheckRuns([{ name: 'reuse lint (optional)', conclusion: 'FAILURE' }]);
    expect(row?.optional).toBe(true);
    expect(row?.state).toBe('fail');
  });

  it('classifies an external commit status by its state, not a missing conclusion', () => {
    expect(summarizePrCheckRuns([{ name: 'vercel', state: 'FAILURE' }])[0]?.state).toBe('fail');
    expect(summarizePrCheckRuns([{ name: 'vercel', state: 'PENDING' }])[0]?.state).toBe('queued');
  });

  it('computes elapsed time from the reported timestamps, and from start-to-now while running', () => {
    const rows = summarizePrCheckRuns(
      [
        {
          name: 'done',
          conclusion: 'SUCCESS',
          startedAt: '2026-09-09T00:00:00Z',
          completedAt: '2026-09-09T00:00:17Z',
        },
        { name: 'moving', status: 'IN_PROGRESS', startedAt: '2026-09-09T00:00:00Z' },
      ],
      Date.parse('2026-09-09T00:04:20Z'),
    );
    expect(rows[0]?.elapsedMs).toBe(17_000);
    expect(rows[1]?.elapsedMs).toBe(260_000);
  });

  it('carries only an https details url, never a garbage or javascript one', () => {
    const rows = summarizePrCheckRuns([
      { name: 'a', detailsUrl: 'https://github.com/o/r/runs/1' },
      { name: 'b', detailsUrl: 'javascript:alert(1)' },
      { name: 'c', targetUrl: 'https://vercel.com/x' },
      { name: 'd', detailsUrl: 42 },
    ]);
    expect(rows.map((r) => r.url)).toEqual([
      'https://github.com/o/r/runs/1',
      undefined,
      'https://vercel.com/x',
      undefined,
    ]);
  });

  it('drops entries gh reported without a usable name — there is nothing to label a chip with', () => {
    expect(summarizePrCheckRuns([{ conclusion: 'SUCCESS' }, { name: '' }, null as never])).toEqual(
      [],
    );
  });

  it('never disagrees with the gate the same candidate carries', async () => {
    const rollup = [
      { name: 'a', conclusion: 'SUCCESS' },
      { name: 'b', conclusion: 'TIMED_OUT' },
    ];
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 5,
          title: 'Red PR',
          mergeable: 'MERGEABLE',
          statusCheckRollup: rollup,
          files: [],
          labels: [],
          latestReviews: [],
          url: 'https://github.com/o/r/pull/5',
        },
      ]),
    });

    const [candidate] = await fetchOpenPrCandidates(exec);

    expect(candidate?.gateStatus).toBe('fail');
    expect(candidate?.checkRuns?.some((r) => r.state === 'fail')).toBe(true);
    expect(candidate?.url).toBe('https://github.com/o/r/pull/5');
  });

  it('keeps a non-https PR url off the candidate rather than rendering a link nobody can trust', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([
        {
          number: 6,
          title: 'Odd url',
          mergeable: 'MERGEABLE',
          statusCheckRollup: [],
          files: [],
          labels: [],
          latestReviews: [],
          url: 'javascript:alert(1)',
        },
      ]),
    });

    const [candidate] = await fetchOpenPrCandidates(exec);

    expect(candidate?.url).toBeUndefined();
  });
});

const repoPath = (rel: string): string =>
  fileURLToPath(new URL(`../../../../${rel}`, import.meta.url));
const read = (rel: string): string => readFileSync(repoPath(rel), 'utf8');
/** The `## <heading>…` section of `text`, up to the next `## ` heading; '' when absent. */
const sectionFrom = (text: string, heading: string): string => {
  const start = text.indexOf(`\n## ${heading}`);
  if (start < 0) return '';
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end < 0 ? undefined : end);
};

// EPIC 0019 additive-only law (board web-mtsylqbd-q2rg8k), the KEEPER review
// ritual as contributors are told about it. CONTRIBUTING.md's "What happens
// after you open a PR" is the one place a contributor learns what the ritual
// will do to their PR, and it cites RUNBOOK §8 and pr-review.ts for the rest.
// It said the KEEPER "posts one of" merge, request-changes or queue-for-human,
// and RUNBOOK §8 said a queued PR's reasoning is "posted as a comment", but
// c85a7d5d made queue-for-human plan no gh call at all (internal routing: a
// human speaks to the contributor). Nothing read the promise against the
// commands, so a contributor whose PR was queued waited for a comment that
// was never going to come.
describe('the KEEPER promise in CONTRIBUTING.md × what the ritual plans (regression, epic 0019 additive-only law)', () => {
  const contributing = read('.github/CONTRIBUTING.md');
  const promise = sectionFrom(contributing, 'What happens after you open a PR\n');
  const citedSection = /\[`docs\/RUNBOOK\.md`\]\([^)]*\) §(\d+)/.exec(promise)?.[1];
  const runbook = sectionFrom(read('docs/RUNBOOK.md'), `${citedSection ?? '?'}. `);
  const sourceOfTruth = /source of truth is `([^`]+)`/.exec(promise)?.[1] ?? '';

  const merged = candidate();
  const bounced = candidate({ gateStatus: 'fail' });
  const queued = candidate({ touchedPaths: ['package.json'] });

  it('cites the RUNBOOK section that holds the decision policy, and a source of truth that exists', () => {
    expect(promise).not.toBe('');
    expect(runbook.split('\n', 2)[1]).toContain('KEEPER review ritual');
    expect(sourceOfTruth).toBe('apps/dashboard/src/flight/pr-review.ts');
    expect(existsSync(repoPath(sourceOfTruth))).toBe(true);
    expect(runbook).toContain(`\`${sourceOfTruth}\``);
  });

  it('names exactly the decisions planPrReview reaches, in CONTRIBUTING and in the RUNBOOK table', () => {
    const reached = [merged, bounced, queued].map((pr) => planPrReview(pr).decision);
    expect(reached).toEqual(['merge', 'request-changes', 'queue-for-human']);
    for (const decision of reached) expect(promise).toContain(`**${decision}**`);

    const tableDecisions = runbook
      .split('\n')
      .filter((line) => line.startsWith('| ') && !line.startsWith('| Check'))
      .map((row) => /^[\w-]+/.exec(row.split('|').at(-2)?.trim() ?? '')?.[0]);
    expect(tableDecisions.length).toBeGreaterThan(0);
    expect(new Set(tableDecisions)).toEqual(new Set(reached));
  });

  it('queues the dependency-touching and security-sensitive PRs it tells contributors a human decides', () => {
    for (const path of [
      'package.json',
      'pnpm-lock.yaml',
      '.github/workflows/ci.yml',
      'apps/dashboard/src/flight/pr-review.ts',
    ]) {
      expect(planPrReview(candidate({ touchedPaths: [path] })).decision, path).toBe(
        'queue-for-human',
      );
    }
  });

  it('says a merge is an approval then a squash-merge, and a request-changes names its reason', () => {
    const [approve, merge] = planPrReviewCommands(merged, planPrReview(merged));
    expect(approve?.args).toContain('--approve');
    expect(merge?.args.slice(0, 3)).toEqual(['pr', 'merge', String(merged.number)]);
    expect(merge?.args).toContain('--squash');
    expect(contributing).toContain('squash-merged');

    const decision = planPrReview(bounced);
    const [review, ...rest] = planPrReviewCommands(bounced, decision);
    expect(rest).toEqual([]);
    expect(review?.args).toEqual([
      'pr',
      'review',
      String(bounced.number),
      '--request-changes',
      '--body',
      decision.reasoning,
    ]);
    expect(contributing).toContain('fix the named reason');
  });

  it('promises no post for a queued PR, in both docs, because the ritual plans no gh call for it', () => {
    expect(planPrReviewCommands(queued, planPrReview(queued))).toEqual([]);
    for (const [doc, text] of [
      ['CONTRIBUTING.md', promise],
      ['RUNBOOK §8', runbook],
    ] as const) {
      expect(text, doc).toMatch(/queue-for-human\**[^.]*\bposts nothing on\b/);
      expect(text, doc).not.toMatch(/posted as a comment/);
      expect(text, doc).not.toMatch(/\bposts one of\b/);
    }
  });
});

// EPIC 0019 additive-only law (board web-mtsylqbd-q2rg8k), the TEMPLATES flow
// for pull requests. PULL_REQUEST_TEMPLATE.md asks every contributor to tick a
// "Verification boundary" box, and said the human-judgment box gets the PR
// "flagged for sign-off" while the other one merges it "autonomously when
// green". The KEEPER never reads the description (the fetch asks gh for no
// `body`), so neither box routed anything: a small green PR with the
// human-judgment box ticked still planned a merge, and the maintainer's panel
// never showed the box. The one not-ready signal a contributor sets that the
// ritual does honor is draft status, which keeps the PR out of the sweep.
describe("the PR template's verification boundary × what the ritual reads (regression, epic 0019 additive-only law)", () => {
  /** `text` with every whitespace run as one space, so a pin never depends on where prose wraps. */
  const flat = (text: string): string => text.replace(/\s+/g, ' ');
  const template = read('.github/PULL_REQUEST_TEMPLATE.md');
  const boundary = sectionFrom(template, 'Verification boundary\n');
  const promise = flat(
    sectionFrom(read('.github/CONTRIBUTING.md'), 'What happens after you open a PR\n'),
  );
  const tickedBody =
    '## Verification boundary\n\n- [ ] This change is fully machine-verifiable\n' +
    '- [x] This change needs human judgment (visual/UX/ethics/intent/fork)';
  const ghRow = (number: number, isDraft: boolean): Record<string, unknown> => ({
    number,
    title: 'docs: reword the hero',
    body: tickedBody,
    isDraft,
    mergeable: 'MERGEABLE',
    statusCheckRollup: [{ conclusion: 'SUCCESS' }],
    files: [{ path: 'docs/HELLO.md' }],
  });

  it('asks gh for no description, so a ticked box never reaches a candidate; only a draft stays out', async () => {
    const exec: CliExec = vi.fn().mockResolvedValue({
      code: 0,
      stdout: JSON.stringify([ghRow(40, true), ghRow(41, false)]),
    });

    const prs = await fetchOpenPrCandidates(exec);

    const argv = (exec as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as readonly string[];
    const fields = argv[argv.indexOf('--json') + 1]?.split(',') ?? [];
    expect(fields).toContain('isDraft');
    expect(fields).not.toContain('body');
    expect(prs.map((pr) => pr.number)).toEqual([41]);
    expect(JSON.stringify(prs)).not.toContain('human judgment');
  });

  it('tells the contributor the KEEPER does not read it, and sends the human-judgment box through a draft', () => {
    expect(boundary).not.toBe('');
    expect(flat(boundary)).not.toMatch(/flagged for sign-off/);
    expect(flat(boundary)).not.toMatch(/merge autonomously/);
    expect(flat(boundary)).toMatch(/KEEPER[^.]*never reads this description/);
    const humanBox = boundary
      .split('\n')
      .find((line) => line.startsWith('- [ ]') && line.includes('**human judgment**'));
    expect(humanBox).toMatch(/\*\*draft\*\*/);
  });

  it('cites the CONTRIBUTING section that tells the same draft rule', () => {
    expect(flat(boundary)).toContain('CONTRIBUTING.md "What happens after you open a PR"');
    expect(promise).toMatch(/\*\*draft\*\* PR never enters the KEEPER's sweep/);
    expect(promise).toMatch(/KEEPER never reads your description/);
  });
});

// EPIC 0019 additive-only law (board web-mtsylqbd-q2rg8k), the CI half of what
// a contributor is told happens to their PR: the gate the KEEPER then reads.
// CONTRIBUTING.md's step 1 said CI runs "commitlint on the PR title", but
// commitlint.yml lints the PR's commit range (--from base.sha --to head.sha)
// and no workflow reads `pull_request.title`. Step 6 of "Development workflow"
// says that title becomes the squash subject, so a contributor who trusted the
// promise left unchecked the one line they were told reaches main.
describe("CONTRIBUTING.md's CI step × the workflows a PR runs (regression, epic 0019 additive-only law)", () => {
  /** `text` with every whitespace run as one space, so a pin never depends on where prose wraps. */
  const flat = (text: string): string => text.replace(/\s+/g, ' ');
  const contributing = read('.github/CONTRIBUTING.md');
  const promise = flat(sectionFrom(contributing, 'What happens after you open a PR\n'));
  const ciStep = /1\. \*\*CI runs\*\*.*?(?= 2\. \*\*)/.exec(promise)?.[0] ?? '';
  const workflows = readdirSync(repoPath('.github/workflows'))
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => [file, read(`.github/workflows/${file}`)] as const);
  const ci = read('.github/workflows/ci.yml');
  const commitlint = read('.github/workflows/commitlint.yml');

  it('names commitlint over the commits it lints, never a PR title no workflow reads', () => {
    expect(ciStep).not.toBe('');
    expect(commitlint).toMatch(/^on: pull_request$/m);
    expect(flat(commitlint)).toContain(
      'pnpm commitlint --from ${{ github.event.pull_request.base.sha }} ' +
        '--to ${{ github.event.pull_request.head.sha }}',
    );
    expect(workflows.length).toBeGreaterThan(1);
    for (const [file, text] of workflows) expect(text, file).not.toMatch(/pull_request\.title/);
    expect(ciStep).not.toMatch(/commitlint on the PR title/);
    expect(ciStep).toContain('commitlint on every commit in the PR');
  });

  it('says outright that no check reads the title step 6 tells them becomes the squash subject', () => {
    expect(flat(sectionFrom(contributing, 'Development workflow\n'))).toMatch(
      /TITLE of the PR must itself be a valid Conventional Commit \(it becomes the squash subject\)/,
    );
    expect(ciStep).toContain('No check reads the PR title');
  });

  it('names the OS count and the license check the ci workflow runs', () => {
    const oses = /^\s+os: \[([^\]]+)\]$/m.exec(ci)?.[1]?.split(',') ?? [];
    expect(oses.map((os) => os.trim())).toEqual([
      'ubuntu-latest',
      'windows-latest',
      'macos-latest',
    ]);
    expect(ciStep).toContain('on three OSes');
    expect(ci).toMatch(/^\s+run: reuse lint$/m);
    expect(ciStep).toContain('a REUSE license check');
  });
});
