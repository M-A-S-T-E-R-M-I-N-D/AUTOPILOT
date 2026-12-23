// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * DOC-FRESHNESS (BACKLOG web-msnsjxqu-25trfq): each doc below governs a set of
 * subject paths; when a subject was touched more recently than the doc that
 * describes it, the doc has likely drifted out of date and is worth a look.
 * `computeDocDrift` is pure — git timestamp lookup is injected (same seam as
 * `LandWatchdogControl`'s `landableCommitCount`) so drift detection is testable
 * without shelling out, and `gitLastTouchedAt` is the real implementation a
 * future post-flight sweep wires in to actually propose update tasks.
 */

import { execFileSync } from 'node:child_process';
import { slugify } from '@autopilot/onboarding';
import { ENGINE_GIT_PINS } from '@autopilot/engine';

export interface DocSubjectEntry {
  readonly doc: string;
  readonly subjects: readonly string[];
}

/** The initial backfill — docs with a well-defined, live-code subject area.
 *  Narrative/history docs (CHANGELOG, MASTER-PLAN) are deliberately excluded:
 *  their "subject" is the whole repo, so every commit would drift them. */
export const DOC_SUBJECTS: readonly DocSubjectEntry[] = [
  {
    doc: 'docs/epics/0001-parallel-flights.md',
    subjects: [
      'apps/dashboard/src/fly.ts',
      'apps/dashboard/src/flight/runner.ts',
      'apps/dashboard/src/flight/registry.ts',
    ],
  },
  {
    // The decomposition's structure, not every UI edit. This entry used to
    // watch all of web/, which drew 86 commits in the week to 2026-09-27
    // against ONE change to the barrel, so each freshness pass found volume,
    // never a cut (three passes in ~30h). A cut adds or drops a feature
    // module, which regenerates the barrel and usually moves a chunk.
    // `shell.ts` is left off on purpose, because its line count saw-tooths
    // with ordinary feature work (the epic's own 2026-08-27 entry says so).
    doc: 'docs/epics/0002-shell-decomposition.md',
    subjects: [
      'apps/dashboard/src/web/features/index.ts',
      'apps/dashboard/src/web/chunks.ts',
      'apps/dashboard/src/shared/',
      'scripts/codemod/generate-splice-manifest.mjs',
    ],
  },
  {
    doc: 'docs/epics/0003-ring-0-fleet-watchdog.md',
    subjects: [
      'apps/dashboard/src/control/cli.ts',
      'apps/dashboard/src/control/flight-watchdog.ts',
      'apps/dashboard/src/control/land-watchdog.ts',
    ],
  },
  {
    doc: 'docs/epics/0004-bash-containment-worktree.md',
    subjects: ['apps/dashboard/src/flight/worktree.ts', 'apps/dashboard/src/fly.ts'],
  },
  {
    // Active epic, slices 1-2 landed (connect panel + sync-any-project) with a
    // well-defined subject area — the `gh` probe/doctor and the connect
    // panel's UI. Narrowed 2026-10-03: epic 0036 (provider parity) started
    // landing unrelated auth-mode work in the same directory AND the same
    // file — connection/config.ts + connection/service.ts (2bea3407) store
    // the endpoint/Bedrock/Vertex modes, and connect-panel.ts's
    // connectModeMeta/connectRequestBody half (42df2d51) added their
    // fieldsets — none of it GitHub, so watching the whole directory or the
    // whole mixed-concern file drew false drift the same way epic 0002's
    // entry above already explains. connect-panel.ts is dropped outright
    // rather than narrowed: its gh half (ghStatusMeta, ghLtsMeta,
    // githubIssueConfirmMessage, githubIssueExecuteResult,
    // reportComposeStatusMeta) and its auth-mode half share one file, and
    // file-level tracking cannot separate them.
    doc: 'docs/epics/0006-github-connected-mode.md',
    subjects: [
      'apps/dashboard/src/github/',
      'apps/dashboard/src/connection/gh-probe.ts',
      'apps/dashboard/src/connection/gh-login.ts',
      'apps/dashboard/src/connection/gh-lts.ts',
    ],
  },
  {
    // Active epic; slices 3 (issue triage), 4 (PR review), 5 (report-from-
    // here), 6 (pool client), 7 (publicity), and 8 (discussions triage) have
    // all landed pure-decision-core + execute files — their well-defined
    // subject area. Its UI panels are left unwatched: a panel edit is routine
    // feature work, the volume epic 0002's entry above stopped watching.
    doc: 'docs/epics/0007-platform-maintainer-and-pool.md',
    subjects: [
      'apps/dashboard/src/flight/issue-triage.ts',
      'apps/dashboard/src/flight/issue-triage-execute.ts',
      'apps/dashboard/src/flight/discussions-triage.ts',
      'apps/dashboard/src/flight/discussions-triage-execute.ts',
      'apps/dashboard/src/flight/pr-review.ts',
      'apps/dashboard/src/flight/pr-review-execute.ts',
      'apps/dashboard/src/flight/report-from-here.ts',
      'apps/dashboard/src/flight/report-from-here-execute.ts',
      'apps/dashboard/src/flight/pool-client.ts',
      'apps/dashboard/src/flight/pool-client-execute.ts',
      'apps/dashboard/src/flight/give-back.ts',
      'apps/dashboard/src/flight/give-back-execute.ts',
      'apps/dashboard/src/flight/give-back-work.ts',
      'apps/dashboard/src/flight/publicity.ts',
    ],
  },
  {
    // Active epic; the goggles mark and brandmark are its landed, well-defined
    // subject area — the mark itself, not every surface that later embeds it.
    doc: 'docs/epics/0008-brand-identity.md',
    subjects: [
      'apps/dashboard/src/assets/goggles-mark.ts',
      'apps/dashboard/src/assets/brandmark.ts',
    ],
  },
  {
    // Draft epic, but its resume-session code path has landed slices with a
    // well-defined subject area (the CLI adapter that threads `--resume` and
    // the store instrument that measures the saving), so drift is watchable.
    doc: 'docs/epics/0009-warm-sessions.md',
    subjects: ['packages/engine/src/adapters/claude-cli.ts', 'packages/store/src/warm-sessions.ts'],
  },
  {
    // Active epic (slices 2-3 shipped, slice 4 open); the CI-run report and
    // the unifying sweep it composes into are its well-defined subject area.
    doc: 'docs/epics/0010-maintenance-ritual.md',
    subjects: [
      'apps/dashboard/src/control/ci-status.ts',
      'apps/dashboard/src/control/maintenance-sweep.ts',
    ],
  },
  {
    // Shipped epic (slices 1-3 landed; slice 4 deliberately deferred); the
    // confirm-gated execute endpoint and the ARCHITECT proposal parser are
    // its well-defined subject area — narrower than the shared Ask panel
    // client (web/features/search.ts) that hosts them, which is left
    // unwatched for the reason epic 0002's entry above gives.
    doc: 'docs/epics/0011-architect-chat-v2.md',
    subjects: [
      'apps/dashboard/src/flight/control-execute.ts',
      'apps/dashboard/src/ask/architect-proposal.ts',
    ],
  },
  {
    // Shipped epic (all 3 slices landed); the escalation logic and its
    // service-layer call site are its well-defined subject area.
    doc: 'docs/epics/0012-agentic-ask-escalation.md',
    subjects: ['packages/engine/src/ask-escalation.ts', 'apps/dashboard/src/ask/service.ts'],
  },
  {
    // Active epic (slice 1 landed, slices 2-3 not started); the read-only
    // usage-pool aggregator is its well-defined subject area.
    doc: 'docs/epics/0013-cost-semantics-v3.md',
    subjects: [
      'packages/engine/src/usage-pool.ts',
      'packages/engine/src/adapters/usage-pool-scan.ts',
    ],
  },
  {
    // Shipped epic (all four slices landed); the marker-registry mining seam
    // named in its own "Related" section as "the two seams every slice lands
    // in" is its well-defined subject area.
    doc: 'docs/epics/0014-fleet-wisdom-generalization.md',
    subjects: [
      'apps/dashboard/src/flight/soul-mining.ts',
      'apps/dashboard/src/flight/fleet-wisdom-mining.ts',
    ],
  },
  {
    // Active epic, Phase 0 (measure) open; the metrics script is the current
    // phase's own named deliverable ("Board task carries the EPIC-SPEC marker
    // for this file"). Later phases' UI work lands across web/, which no
    // entry watches wholesale (see epic 0002's entry above). Epic 0005
    // (cockpit redesign v1) is deliberately NOT tracked here: this epic's own
    // doc supersedes it, and its subject was the whole dashboard surface, the
    // whole-system scope this list excludes.
    doc: 'docs/epics/0015-cockpit-supervisory-control.md',
    subjects: ['scripts/cockpit-metrics.mjs'],
  },
  {
    // Active epic (2 of 4 doctrine pieces shipped, 1 already-true-by-
    // construction, 1 blocked on a shared strings file per its own
    // Constraints section); the tier-1 grounded-answer flow and its prompt
    // builder are its well-defined subject area — narrower than the shared
    // Ask panel client (web/features/search.ts), which is left unwatched for
    // the reason epic 0002's entry above gives.
    doc: 'docs/epics/0022-ask-answer-quality-doctrine.md',
    subjects: [
      'apps/dashboard/src/ask/service.ts',
      'apps/dashboard/src/server/ask.ts',
      'packages/engine/src/ask.ts',
    ],
  },
  {
    // Non-epic doc, first of its kind here — its own "Defense in depth" list
    // names layer (1) as `containment.ts` and layer (2) as `guard.ts` +
    // `guard-hook.ts` by exact filename, giving it the same well-defined,
    // live-code subject area an epic has. Worktree isolation (layer 4) is
    // deliberately left off: that mechanism is already tracked under epic
    // 0004's own entry above, and duplicating it here would just double-fire
    // one drift as two proposals. ACTION-PLAN/FEATURE-COVERAGE/BACKLOG-999/
    // RUNBOOK remain excluded (see MODEL-CARD's entry below for why one of
    // the original five was narrow enough after all) — each of these four
    // spans the whole roadmap or the whole system the way CHANGELOG/
    // MASTER-PLAN already are, with no comparably narrow subject to pin
    // without guessing (RUNBOOK alone names 30+ files across every layer of
    // the engine as of this writing — genuinely whole-system, not narrow).
    doc: 'docs/FLIGHT-CONTAINMENT.md',
    subjects: [
      'packages/engine/src/containment.ts',
      'packages/engine/src/guard.ts',
      'packages/engine/src/guard-hook.ts',
    ],
  },
  {
    // Non-epic doc, re-examined after the FLIGHT-CONTAINMENT precedent above:
    // unlike the four still-excluded broad docs, MODEL-CARD's own §2 and §5
    // name two exact, non-overlapping implementation files as the load-bearing
    // subject behind its narrative claims — `prompt.ts` backs the
    // Firing-Prompt-Version claims in §2/§6 and IS "the operating instructions
    // handed to the agent each firing" §1 describes; `eval-gate.ts` backs the
    // PICK DISCIPLINE / BOARD DIVERSITY audit claims §5 names by exact
    // filename. `containment.ts` (also cited in §4/§6) is deliberately left
    // off: already tracked under FLIGHT-CONTAINMENT.md above, and duplicating
    // it here would double-fire one drift as two proposals, same as epic
    // 0004's worktree.ts reasoning. `package.json`'s version field is excluded
    // too — already drift-checked by the separate, more precise `pnpm run
    // ci:citation` gate (MODEL-CARD.md §6), so doc-freshness would just add a
    // noisier, redundant second signal for the same fact.
    doc: 'docs/MODEL-CARD.md',
    subjects: ['packages/engine/src/prompt.ts', 'packages/store/src/eval-gate.ts'],
  },
];

export interface DocFreshnessFinding {
  readonly doc: string;
  readonly docTouchedAt: number;
  /** Among subjects touched more recently than the doc, the one touched most
   *  recently — the single most useful pointer for "what changed since". */
  readonly newestStaleSubject: string;
  readonly newestStaleSubjectTouchedAt: number;
}

/** Whether `subject` is still what `doc`'s last commit saw: `true` or `false`
 *  from the repository, `undefined` when it cannot say. */
export type DocSawSubject = (doc: string, subject: string) => boolean | undefined;

/**
 * Compare each doc's last-touch time against its subjects'. A doc or subject
 * missing from `lastTouchedAt` (e.g. untracked, or outside the git history
 * window a caller chose to fetch) is skipped rather than treated as infinitely
 * stale or infinitely fresh — no finding beats a wrong one.
 *
 * Clocks only approximate "the doc saw the change". Across fleet lanes a doc
 * commit made later on a sibling lane can still be blind to a subject commit
 * that landed beside it (board ap-mularw4d-0: 63da8342 edited epic 0004 at
 * 01:59 without ever seeing dbe57b94's 00:33 fly.ts change). So when
 * `docSawSubject` gives an answer, the repository decides, and the clock
 * comparison is only the fallback for when it cannot.
 */
export function computeDocDrift(
  entries: readonly DocSubjectEntry[],
  lastTouchedAt: ReadonlyMap<string, number>,
  docSawSubject: DocSawSubject = () => undefined,
): readonly DocFreshnessFinding[] {
  const findings: DocFreshnessFinding[] = [];
  for (const { doc, subjects } of entries) {
    const docTouchedAt = lastTouchedAt.get(doc);
    if (docTouchedAt === undefined) continue;
    let newest: { subject: string; touchedAt: number } | null = null;
    for (const subject of subjects) {
      const touchedAt = lastTouchedAt.get(subject);
      if (touchedAt === undefined) continue;
      if (docSawSubject(doc, subject) ?? touchedAt <= docTouchedAt) continue;
      if (!newest || touchedAt > newest.touchedAt) newest = { subject, touchedAt };
    }
    if (newest) {
      findings.push({
        doc,
        docTouchedAt,
        newestStaleSubject: newest.subject,
        newestStaleSubjectTouchedAt: newest.touchedAt,
      });
    }
  }
  return findings;
}

/**
 * The id every proposal for `doc` starts with — the doc's whole dedup
 * identity. `docFreshnessTaskId` folds the newest-stale-subject's touch time
 * in AFTER this prefix, so every later commit to a subject mints a NEW id
 * while old, unresolved proposals stay open: keyed-by-id dedup alone let the
 * board accumulate 13 near-identical DOC-FRESHNESS rows (observed
 * 2026-08-20, amplified by fleet runs — every instance's flight-end sweep
 * fires). The sweep must skip proposing while ANY open proposal with this
 * prefix exists, regardless of which subject touch minted it.
 */
export function docFreshnessIdPrefix(doc: string): string {
  return `docfresh-${slugify(doc)}-`;
}

/** The proposal task id for `finding` — byte-identical to the inline
 *  construction the sweep has always used, now derived from
 *  `docFreshnessIdPrefix` so id and dedup-prefix can never drift apart. */
export function docFreshnessTaskId(finding: DocFreshnessFinding): string {
  return `${docFreshnessIdPrefix(finding.doc)}${finding.newestStaleSubjectTouchedAt}`;
}

/**
 * Prune counterpart to the mint side above (same VERIFY-BY doctrine
 * `findStaleVerifyByProposalIds` established): once a doc catches up past a
 * finding's subject-touch time — fixed by hand, or a further subject edit
 * ages the id out — `computeDocDrift` stops reporting it under its old id,
 * but the OLDER open proposal for that id can still be sitting
 * `needs_approval` forever: the mint-side dedup check (LIKE prefix, any open
 * status) treats it as "already covered" regardless, so it never gets
 * superseded on its own even though the drift it named is already resolved.
 * Given the ids of every currently-open docfresh proposal and the findings
 * `computeDocDrift` currently reports, returns the ids that no longer match
 * ANY current finding — safe to retire.
 */
export function findStaleDocFreshnessProposalIds(
  openProposalIds: readonly string[],
  findings: readonly DocFreshnessFinding[],
): readonly string[] {
  const currentIds = new Set(findings.map(docFreshnessTaskId));
  return openProposalIds.filter((id) => !currentIds.has(id));
}

/** Real git-backed lookup: epoch-ms of a path's most recent commit, or `null`
 *  when the path has no history yet (git prints nothing, same as an untracked
 *  or not-yet-committed path) — or when `git` itself fails (`repo` is not a
 *  git repository, e.g. a transient sweep against a non-repo cwd), the same
 *  "skip, don't guess" degradation `computeDocDrift` already gives a missing
 *  lookup. */
export function gitLastTouchedAt(repo: string, path: string): number | null {
  // The catch deliberately does nothing: `out` stays empty and the single
  // `!out` guard below answers for BOTH failure shapes — git not there (or the
  // path not in a repo) and git there but silent about this path. It used to
  // `return null` here as well, which read as two guards but was one: measured
  // 2026-09-17, emptying the catch changed no result, because the guard on the
  // next line already returned the same null one step later. Saying it once is
  // both simpler and honest about there being a single decision.
  let out = '';
  try {
    out = execFileSync(
      'git',
      [...ENGINE_GIT_PINS, '-C', repo, 'log', '-1', '--format=%ct', '--', path],
      {
        encoding: 'utf8',
        windowsHide: true,
      },
    );
  } catch {
    /* leave `out` empty — the guard below is the one decision */
  }
  if (!out) return null;
  return Number(out) * 1000;
}

/**
 * The impure half `computeDocDrift` is deliberately kept free of: look up a
 * real git last-touch timestamp for every unique doc/subject path across
 * `entries` (a post-flight sweep's actual data source). A path with no
 * history (`gitLastTouchedAt` returns null) is simply absent from the map —
 * `computeDocDrift` already treats a missing lookup as "skip, don't guess".
 */
export function collectDocFreshnessTimestamps(
  repo: string,
  entries: readonly DocSubjectEntry[],
): ReadonlyMap<string, number> {
  const paths = new Set<string>();
  for (const { doc, subjects } of entries) {
    paths.add(doc);
    for (const subject of subjects) paths.add(subject);
  }
  const map = new Map<string, number>();
  for (const path of paths) {
    const touchedAt = gitLastTouchedAt(repo, path);
    if (touchedAt !== null) map.set(path, touchedAt);
  }
  return map;
}

/** One git read: trimmed stdout, or `null` when git fails — kept apart from
 *  an empty answer, because "no difference" is itself the answer. */
function gitOutput(repo: string, args: readonly string[]): string | null {
  try {
    return execFileSync('git', [...ENGINE_GIT_PINS, '-C', repo, ...args], {
      encoding: 'utf8',
      windowsHide: true,
    }).trim();
  } catch {
    return null;
  }
}

/**
 * The real `DocSawSubject`: the doc saw `subject` when the subject at HEAD is
 * exactly what it was in the doc's own last commit. It compares content, not
 * history, on purpose. On 2026-09-29 a history walk flagged MODEL-CARD.md
 * against prompt.ts over a merge, its revert and the reland (a5e156a8,
 * 5780614b, f8cf80bf), which left prompt.ts byte-identical to what the doc
 * last saw. The doc's last commit is looked up once per doc, not per subject.
 * A doc git cannot resolve answers `undefined`, which leaves the decision to
 * the clock.
 */
export function gitDocSawSubject(repo: string): DocSawSubject {
  const docHeads = new Map<string, string | null>();
  const docHead = (doc: string): string | null => {
    if (!docHeads.has(doc)) {
      docHeads.set(doc, gitOutput(repo, ['log', '-1', '--format=%H', '--', doc]) || null);
    }
    return docHeads.get(doc) ?? null;
  };
  return (doc, subject) => {
    const head = docHead(doc);
    if (!head) return undefined;
    const changed = gitOutput(repo, ['diff', '--name-only', head, 'HEAD', '--', subject]);
    return changed === null ? undefined : changed === '';
  };
}
