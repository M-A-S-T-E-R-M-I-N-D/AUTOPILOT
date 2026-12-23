// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * GIVE-BACK's reads and its one public act (epic 0007 slice 9): which
 * registered project is a checkout of AUTOPILOT, which issue a contribution
 * would fly, and the claim that takes it. `give-back.ts` decides,
 * `give-back-execute.ts` says when.
 */

import {
  isClaimableTitle,
  listProjects,
  openStore,
  setTaskFocus,
  type ProjectRow,
  type Store,
} from '@autopilot/store';
import type { CliExec } from '../connection/cli-probe.js';
import {
  pickGiveBackWork,
  versionGate,
  type BoardSlot,
  type GiveBackActor,
  type GiveBackWork,
} from './give-back.js';
import { issueTaskId } from './issue-triage.js';
import {
  claimPoolIssue,
  fetchPoolIssues,
  queueClaimedPoolIssueTask,
  type PoolIssue,
} from './pool-client.js';
import { fetchViewerLogin } from './pr-review.js';
import { projectRemotesOf, projectRepoOf, routeClaimToProject } from './project-repo.js';
import type { UpdateCheckApi } from './update-check.js';

/** Why no contribution can start now. The panel words each in the
 *  operator's language; `detail` is the same thing said in the log. */
export type GiveBackRefusal =
  | 'outdated'
  | 'version-unknown'
  | 'no-checkout'
  | 'two-checkouts'
  | 'no-identity'
  | 'nothing-open'
  | 'awaiting-delivery'
  | 'offer-changed'
  | 'turned-off'
  | 'flight-running'
  | 'preflight'
  | 'claim-failed'
  | 'not-queued'
  | 'start-failed'
  | 'failed';

export interface Refused {
  readonly ok: false;
  readonly reason: GiveBackRefusal;
  readonly detail: string;
}

export function refuse(reason: GiveBackRefusal, detail: string): Refused {
  return { ok: false, reason, detail };
}

export interface GiveBackWorkDeps {
  readonly dbPath: string;
  readonly upstreamRepo: string;
  readonly updateCheck: UpdateCheckApi;
}

export interface FoundWork {
  readonly ok: true;
  readonly issue: PoolIssue;
  readonly isResume: boolean;
  readonly project: ProjectRow;
}

/** Said in the claim itself: other contributors, and the maintainer, should
 *  know when nobody pressed a button. */
const AUTO_CLAIM_NOTE =
  'This claim was made automatically, by an AUTOPILOT the claimant allowed in advance to fly ' +
  '`agent-ok` issues. A person reviews the result before any pull request is opened.';

/** GitHub's word for people the repository itself trusts. */
const MAINTAINER_ROLES: readonly string[] = ['OWNER', 'MEMBER', 'COLLABORATOR'];
/** How many issues one automatic turn looks at before it gives up. */
const MAX_AUTHOR_CHECKS = 5;

export function withStore<T>(dbPath: string, use: (store: Store) => T): T {
  const store = openStore(dbPath);
  try {
    return use(store);
  } finally {
    store.close();
  }
}

/** Task ids are unique across the whole store, so another project's task for
 *  the same issue number blocks this one, and has to be seen as that. */
function boardSlotIn(store: Store, projectId: string, issueNumber: number): BoardSlot {
  const row = store.db
    .prepare('SELECT status, project_id AS projectId, title FROM tasks WHERE id = ?')
    .get(issueTaskId(issueNumber)) as
    { status: string; projectId: string; title: string } | undefined;
  if (row === undefined) return 'absent';
  if (row.projectId !== projectId) return 'elsewhere';
  // No flight may claim such a row, so it is not open work.
  return isClaimableTitle(row.title) ? row.status : 'unclaimable';
}

/** The registered project that is a checkout of AUTOPILOT, or why not. */
function contributionProject(deps: GiveBackWorkDeps) {
  const projects = withStore(deps.dbPath, (store) => listProjects(store.db));
  const route = routeClaimToProject(
    deps.upstreamRepo,
    projects.map((p) => ({
      id: p.id,
      repo: projectRepoOf(p.root_path),
      remotes: projectRemotesOf(p.root_path),
    })),
  );
  if (!route.ok) {
    return refuse(route.reason === 'ambiguous' ? 'two-checkouts' : 'no-checkout', route.detail);
  }
  const project = projects.find((p) => p.id === route.projectId);
  return project
    ? ({ ok: true, project } as const)
    : refuse('no-checkout', 'the project is no longer registered');
}

/** Did a maintainer write this issue? An author can rewrite their text after
 *  `agent-ok` was given, and nobody watches an automatic flight read it. */
async function isMaintainerWritten(
  exec: CliExec,
  repo: string,
  issueNumber: number,
): Promise<boolean> {
  const { code, stdout } = await exec('gh', ['api', `repos/${repo}/issues/${issueNumber}`]);
  if (code !== 0) return false;
  try {
    const { author_association: role } = JSON.parse(stdout) as { author_association?: unknown };
    return typeof role === 'string' && MAINTAINER_ROLES.includes(role);
  } catch {
    return false;
  }
}

/** Runs `pick`, and for an automatic turn again without each issue somebody
 *  outside the project wrote. */
async function pickTrusted(
  pick: (issues: readonly PoolIssue[]) => GiveBackWork,
  issues: readonly PoolIssue[],
  by: GiveBackActor,
  isTrusted: (issueNumber: number) => Promise<boolean>,
): Promise<GiveBackWork> {
  let candidates = issues;
  for (let checks = 0; checks < MAX_AUTHOR_CHECKS; checks++) {
    const work = pick(candidates);
    if (by === 'operator' || work.kind === 'none') return work;
    const { number } = work.issue;
    if (await isTrusted(number)) return work;
    if (work.kind === 'resume') return { kind: 'none', reason: 'awaiting-delivery', number };
    candidates = candidates.filter((i) => i.number !== number);
  }
  return { kind: 'none', reason: 'nothing-open' };
}

/** The issue `by` would fly now, or why there is none. Writes nothing. */
export async function findGiveBackWork(
  deps: GiveBackWorkDeps,
  exec: CliExec,
  by: GiveBackActor,
  flownIssues: readonly number[],
): Promise<FoundWork | Refused> {
  const check = await deps.updateCheck();
  const gate = versionGate(check);
  if (gate === 'outdated') {
    return refuse('outdated', `running ${check.current}, the newest is ${check.latest}`);
  }
  if (gate === 'unknown') {
    return refuse('version-unknown', 'the newest release could not be read');
  }
  const target = contributionProject(deps);
  if (!target.ok) return target;
  const { project } = target;
  const [issues, viewer] = await Promise.all([
    fetchPoolIssues(exec, deps.upstreamRepo),
    fetchViewerLogin(exec),
  ]);
  if (viewer === undefined) return refuse('no-identity', 'gh is not signed in');
  const work = await pickTrusted(
    (candidates) =>
      withStore(deps.dbPath, (store) =>
        pickGiveBackWork({
          issues: candidates,
          viewer,
          by,
          flownIssues,
          boardSlot: (n) => boardSlotIn(store, project.id, n),
          now: Date.now(),
        }),
      ),
    issues,
    by,
    (n) => isMaintainerWritten(exec, deps.upstreamRepo, n),
  );
  if (work.kind !== 'none') {
    return { ok: true, issue: work.issue, isResume: work.kind === 'resume', project };
  }
  return work.reason === 'awaiting-delivery'
    ? refuse(work.reason, `#${work.number} is still held and waits for its owner`)
    : refuse(work.reason, 'no free issue in the pool');
}

/** Claims the issue in public and puts it on the board, focused. Null when
 *  both worked. */
export async function claimGiveBackWork(
  deps: GiveBackWorkDeps,
  exec: CliExec,
  by: GiveBackActor,
  { issue, project }: FoundWork,
): Promise<Refused | null> {
  const result = await claimPoolIssue(issue.number, exec, Date.now, {
    repo: deps.upstreamRepo,
    onlyFree: true,
    ...(by === 'auto' ? { note: AUTO_CLAIM_NOTE } : {}),
  });
  // The comment IS the claim; the assignment after it needs rights an outside
  // contributor does not have, so its failure is expected.
  const comment = result.commandResults.filter((r) => r.command.args[1] === 'comment').at(-1);
  if (result.decision.decision !== 'claim' || comment?.code !== 0) {
    return refuse('claim-failed', result.decision.reasoning);
  }
  const isOnBoard = withStore(deps.dbPath, (store) => {
    if (queueClaimedPoolIssueTask(result, project.id, store).taskQueued) return true;
    // Triage may have filed the same issue on this board already.
    const isQueued = boardSlotIn(store, project.id, issue.number) === 'queued';
    return isQueued && setTaskFocus(store, issueTaskId(issue.number), true, Date.now());
  });
  return isOnBoard
    ? null
    : refuse('not-queued', `#${issue.number} was claimed but could not be put on the board`);
}
