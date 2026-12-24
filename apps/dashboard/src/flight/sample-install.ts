// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Carries out the plan of `sample-project.ts`: copy the sample, make it a
 * repository, register it. All of it or nothing: a copy that failed half way
 * used to stay, and the next click called it "ready to fly" while takeoff
 * refused it for its uncommitted files.
 */

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { ENGINE_GIT_PINS } from '@autopilot/engine';
import { SAMPLE_IDENTITY, sampleIdentityCommands, type SamplePlanReady } from './sample-project.js';

export interface SampleInstallDeps {
  /** Makes the folder; throws when something is there already. */
  readonly create: (target: string) => void;
  readonly copy: (source: string, target: string) => void;
  /** Runs git in `cwd` and answers its output; throws on any failure. */
  readonly git: (cwd: string, args: readonly string[]) => string;
  /** Registers the folder; answers the project's id when it is a new one. */
  readonly register: (target: string) => Promise<string | undefined>;
  readonly remove: (target: string) => void;
}

export interface SampleInstallResult {
  readonly ok: boolean;
  readonly message: string;
  readonly folder?: string;
  readonly projectId?: string;
}

/** The onboarding signs its own commit, whoever the operator is. */
const COMMIT_ENV = {
  GIT_AUTHOR_NAME: SAMPLE_IDENTITY.name,
  GIT_AUTHOR_EMAIL: SAMPLE_IDENTITY.email,
  GIT_COMMITTER_NAME: SAMPLE_IDENTITY.name,
  GIT_COMMITTER_EMAIL: SAMPLE_IDENTITY.email,
};

export const realSampleInstallDeps: Omit<SampleInstallDeps, 'register'> = {
  create: (target) => {
    mkdirSync(dirname(target), { recursive: true });
    // Not recursive: it must fail for a folder that this call did not make.
    mkdirSync(target);
  },
  copy: (source, target) => cpSync(source, target, { recursive: true }),
  git: (cwd, args) =>
    execFileSync('git', [...ENGINE_GIT_PINS, ...args], {
      cwd,
      windowsHide: true,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...COMMIT_ENV },
    }),
  remove: (target) =>
    rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
};

/** What went wrong, in git's own words when git said it. */
function reasonOf(error: unknown): string {
  const { code, path, stderr } = error as { code?: unknown; path?: unknown; stderr?: unknown };
  if (code === 'ENOENT' && path === 'git')
    return 'git was not found. Install it from https://git-scm.com';
  if (typeof stderr === 'string' && stderr.trim() !== '') return stderr.trim();
  return error instanceof Error ? error.message : 'unknown error';
}

function makeRepository(plan: SamplePlanReady, deps: SampleInstallDeps): void {
  const git = (...args: readonly string[]): string => deps.git(plan.target, args);
  const configured = (key: string): string | null => {
    try {
      return git('config', key);
    } catch {
      return null; // `git config` exits 1 for a key that is not set
    }
  };
  git('init', '-q', '-b', 'main');
  const identity = { name: configured('user.name'), email: configured('user.email') };
  for (const args of sampleIdentityCommands(identity)) git(...args);
  git('add', '-A');
  // Unsigned, like AUTOPILOT's other own commits: nobody has a key for this
  // identity, so a global `commit.gpgsign` would fail the very first step.
  git('commit', '--no-gpg-sign', '-q', '-m', plan.commitSubject);
}

/** Removes the unfinished copy and says whether anything is left. */
function cleanUp(target: string, remove: SampleInstallDeps['remove']): string {
  try {
    remove(target);
    return 'Nothing was left behind: fix this, then press Add it again.';
  } catch {
    return `The unfinished copy is still at ${target}: delete it, then press Add it again.`;
  }
}

export async function installSample(
  plan: SamplePlanReady,
  deps: SampleInstallDeps,
): Promise<SampleInstallResult> {
  const { sample, source, target } = plan;
  let isCreated = false;
  try {
    deps.create(target);
    isCreated = true;
    deps.copy(source, target);
    makeRepository(plan, deps);
    const projectId = await deps.register(target);
    return {
      ok: true,
      folder: target,
      ...(projectId === undefined ? {} : { projectId }),
      message: `copied the ${sample} sample to ${target} and registered it — press Fire when you are ready`,
    };
  } catch (error) {
    const message = `could not add the sample: ${reasonOf(error)}`;
    // Only a folder this very call made may go: another one is the person's.
    return {
      ok: false,
      message: isCreated ? `${message}. ${cleanUp(target, deps.remove)}` : message,
    };
  }
}
