// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Runs GIVE-BACK's decisions (`give-back.ts`, epic 0007 slice 9): stores the
 * operator's choice in a git-ignored file beside the store, offers the one
 * issue `give-back-work.ts` finds, and starts a contribution flight from a
 * click or, with consent given in advance, after every N landed flights.
 *
 * Every check that can refuse runs BEFORE the claim, because the claim is a
 * public comment and assignment in the operator's name; the operator's own
 * choice is read again right before the claim and right before takeoff, so
 * turning give-back off always wins. A contribution is one firing under the
 * operator's own cap, limited to its issue, with the social pass off. Its
 * result stays on this machine: the pull request is the operator's own press.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { sessionBudgetWithin } from '@autopilot/engine';
import { recentFirings, type ProjectRow } from '@autopilot/store';
import type { CliExec } from '../connection/cli-probe.js';
import { ghExec } from './gh-exec.js';
import {
  claimGiveBackWork,
  findGiveBackWork,
  refuse,
  withStore,
  type FoundWork,
  type GiveBackRefusal,
  type GiveBackWorkDeps,
  type Refused,
} from './give-back-work.js';
import { issueTaskId } from './issue-triage.js';
import { deriveFlyProjectId } from './lock.js';
import { isQuotaDeath } from './model-scoreboard.js';
import type { StartFlightInput, StartFlightResult } from './runner.js';
import { STRICT_SCOPE } from './scope-partition.js';
import {
  parseGiveBackRequest,
  parseGiveBackSettings,
  planGiveBackEnd,
  type FlightEndFacts,
  type GiveBackActor,
  type GiveBackSettings,
} from './give-back.js';

export interface GiveBackOffer {
  readonly number: number;
  readonly title: string;
  readonly url: string;
  /** True when the operator already claimed it and only goes on with it. */
  readonly isResume: boolean;
}

export interface GiveBackState {
  readonly settings: GiveBackSettings;
  readonly offer: GiveBackOffer | null;
  readonly refusal: { readonly reason: GiveBackRefusal; readonly detail: string } | null;
}

export type GiveBackConfigureResult =
  | { readonly ok: true; readonly settings: GiveBackSettings }
  | { readonly ok: false; readonly error: string };

interface Flown {
  readonly ok: true;
  readonly folder: string;
  readonly issueNumber: number;
  readonly detail: string;
}

export type GiveBackFlyResult = Flown | Refused;

export interface GiveBackApi {
  readonly state: () => Promise<GiveBackState>;
  readonly configure: (request: unknown) => GiveBackConfigureResult;
  readonly fly: (issueNumber: number) => Promise<GiveBackFlyResult>;
  /** Called when any flight this server started ends. Never rejects. */
  readonly onFlightEnd: (folder: string, exitCode: number | null) => Promise<void>;
}

export interface GiveBackDeps extends GiveBackWorkDeps {
  readonly settingsPath: string;
  readonly startFlight: (input: StartFlightInput) => StartFlightResult;
  /** Why a flight on `folder` would be refused at takeoff, or null. */
  readonly preflightRefusal: (folder: string) => string | null;
  readonly isPaused: (folder: string) => boolean;
  /** Any flight of this server up, or any other launch or restart under way. */
  readonly isAnythingFlying: () => boolean;
  /** The checkout is held outside this server's own flights: a flight started
   *  from a terminal, or a landing. */
  readonly isCheckoutBusy: (project: ProjectRow) => boolean;
  /** Runs a launch so that a self-restart waits for it. */
  readonly holdRestart: <T>(launch: () => Promise<T>) => Promise<T>;
  readonly log: (line: string) => void;
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The stored settings, the defaults when no file exists yet, or null when a
 *  file is there but cannot be read. */
function loadSettings(path: string): GiveBackSettings | null {
  try {
    return parseGiveBackSettings(JSON.parse(readFileSync(path, 'utf8')));
  } catch (error) {
    const isMissing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    return isMissing ? parseGiveBackSettings(undefined) : null;
  }
}

/** For decisions: a file that cannot be read means off. */
function readSettings(path: string): GiveBackSettings {
  return loadSettings(path) ?? parseGiveBackSettings(undefined);
}

function writeSettings(path: string, settings: GiveBackSettings): void {
  mkdirSync(dirname(path), { recursive: true });
  const partial = `${path}.tmp`;
  writeFileSync(partial, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
  renameSync(partial, path);
}

/** Why `by` may not go on with `work` at this moment, or null. */
function groundedBy(deps: GiveBackDeps, by: GiveBackActor, work: FoundWork): Refused | null {
  const { mode } = readSettings(deps.settingsPath);
  const isAllowed = by === 'auto' ? mode === 'auto' : mode !== 'off';
  if (!isAllowed) return refuse('turned-off', 'give-back was turned off');
  if (deps.isAnythingFlying()) return refuse('flight-running', 'another flight is up');
  if (deps.isCheckoutBusy(work.project)) {
    return refuse('flight-running', 'the checkout is held by another flight or a landing');
  }
  return null;
}

async function launch(
  deps: GiveBackDeps,
  exec: CliExec,
  by: GiveBackActor,
  offered?: number,
): Promise<GiveBackFlyResult> {
  if (deps.isAnythingFlying()) return refuse('flight-running', 'another flight is up');
  const { flownIssues } = readSettings(deps.settingsPath);
  const work = await findGiveBackWork(deps, exec, by, flownIssues);
  if (!work.ok) return work;
  const { issue, project } = work;
  if (offered !== undefined && offered !== issue.number) {
    return refuse('offer-changed', `#${offered} is no longer the one on offer`);
  }
  const notReady = deps.preflightRefusal(project.root_path);
  if (notReady !== null) return refuse('preflight', notReady);
  const grounded =
    groundedBy(deps, by, work) ??
    (work.isResume ? null : await claimGiveBackWork(deps, exec, by, work)) ??
    // The claim took seconds of network time: ask again.
    groundedBy(deps, by, work);
  if (grounded) return grounded;
  // Written down BEFORE takeoff, so a paid flight is never one that auto has no
  // record of; a write that fails throws here, and nothing flies.
  const before = readSettings(deps.settingsPath);
  writeSettings(deps.settingsPath, {
    ...before,
    flownIssues: [...before.flownIssues.filter((n) => n !== issue.number), issue.number],
  });
  const started = deps.startFlight({
    folder: project.root_path,
    firings: 1,
    budgetUsd: sessionBudgetWithin(before.capUsd),
    // Named outright: only Claude's driver holds a session to a dollar cap.
    engine: 'claude',
    taskScope: [issueTaskId(issue.number), STRICT_SCOPE],
    socialFlight: 'off',
    flyTarget: 'code',
  });
  if (!started.started) {
    writeSettings(deps.settingsPath, before); // it never flew
    return refuse('start-failed', started.message);
  }
  return {
    ok: true,
    folder: project.root_path,
    issueNumber: issue.number,
    detail: `flying #${issue.number}: ${issue.title}`,
  };
}

/** Keeps the outcome where the operator can read it. Settings that cannot be
 *  read are left alone: writing here would erase the consent and the history. */
function noteOutcome(settingsPath: string, result: GiveBackFlyResult): void {
  const settings = loadSettings(settingsPath);
  if (settings === null) return;
  writeSettings(settingsPath, {
    ...settings,
    flightsSince: result.ok ? 0 : settings.flightsSince,
    last: {
      at: Date.now(),
      ok: result.ok,
      reason: result.ok ? null : result.reason,
      text: result.detail,
    },
  });
}

async function readState(deps: GiveBackDeps, exec: CliExec): Promise<GiveBackState> {
  const settings = readSettings(deps.settingsPath);
  if (settings.mode === 'off') return { settings, offer: null, refusal: null };
  // A failed read still answers with the settings: the panel is where the
  // operator turns give-back off.
  const work = await findGiveBackWork(deps, exec, 'operator', settings.flownIssues).catch(
    (error: unknown) => refuse('failed', messageOf(error)),
  );
  if (!work.ok) {
    return { settings, offer: null, refusal: { reason: work.reason, detail: work.detail } };
  }
  const { number, title, url } = work.issue;
  return { settings, offer: { number, title, url, isResume: work.isResume }, refusal: null };
}

function endFacts(
  deps: GiveBackDeps,
  folder: string,
  exitCode: number | null,
  wasGiveBack: boolean,
): FlightEndFacts {
  const lastFiring = withStore(
    deps.dbPath,
    (store) => recentFirings(store.db, deriveFlyProjectId(folder), 1)[0],
  );
  return {
    exitCode,
    paused: deps.isPaused(folder),
    othersFlying: deps.isAnythingFlying(),
    quotaDry: isQuotaDeath(lastFiring?.payload ?? null),
    wasGiveBack,
  };
}

export function createGiveBackApi(deps: GiveBackDeps, exec: CliExec = ghExec): GiveBackApi {
  let isStarting = false;
  let flyingFolder: string | null = null;

  /** One launch at a time, its outcome always noted. */
  async function launchOnce(by: GiveBackActor, offered?: number): Promise<GiveBackFlyResult> {
    if (isStarting) return refuse('flight-running', 'a contribution is already starting');
    isStarting = true;
    try {
      const result = await deps
        .holdRestart(() => launch(deps, exec, by, offered))
        .catch((error: unknown) => refuse('failed', messageOf(error)));
      if (result.ok) flyingFolder = result.folder;
      deps.log(`give-back (${by}): ${result.detail}`);
      try {
        noteOutcome(deps.settingsPath, result);
      } catch (error) {
        deps.log(`give-back: the outcome was not saved: ${messageOf(error)}`);
      }
      return result;
    } finally {
      isStarting = false;
    }
  }

  return {
    state: () => readState(deps, exec),
    configure(request) {
      const asked = parseGiveBackRequest(request, readSettings(deps.settingsPath), Date.now());
      if (asked.ok) writeSettings(deps.settingsPath, asked.settings);
      return asked;
    },
    async fly(issueNumber) {
      if (readSettings(deps.settingsPath).mode === 'off') {
        return refuse('turned-off', 'give-back is off');
      }
      return launchOnce('operator', issueNumber);
    },
    async onFlightEnd(folder, exitCode) {
      const wasGiveBack = flyingFolder === folder;
      if (wasGiveBack) flyingFolder = null;
      try {
        const settings = readSettings(deps.settingsPath);
        if (settings.mode !== 'auto' || isStarting) return;
        const plan = planGiveBackEnd(settings, endFacts(deps, folder, exitCode, wasGiveBack));
        if (plan.action === 'ignore') return;
        writeSettings(deps.settingsPath, { ...settings, flightsSince: plan.flightsSince });
        if (plan.action === 'fly') await launchOnce('auto');
      } catch (error) {
        deps.log(`give-back: ${messageOf(error)}`);
      }
    },
  };
}
