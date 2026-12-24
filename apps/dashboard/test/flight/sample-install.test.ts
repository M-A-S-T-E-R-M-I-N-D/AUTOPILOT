// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import { installSample, type SampleInstallDeps } from '../../src/flight/sample-install.js';

const PLAN = {
  ok: true,
  sample: 'calculator',
  source: '/engine/samples/calculator',
  target: '/srv/pilot/AUTOPILOT-samples/calculator',
  commitSubject: 'chore: the calculator sample',
} as const;

function fakeDeps(overrides: Partial<SampleInstallDeps> = {}): SampleInstallDeps {
  return {
    create: vi.fn(),
    copy: vi.fn(),
    git: () => 'Pilot',
    register: async () => 'self-calculator',
    remove: vi.fn(),
    ...overrides,
  };
}
/** A git that fails for one verb, as execFileSync throws it. */
const gitFailing = (verb: string, stderr: string) => (_cwd: string, args: readonly string[]) => {
  if (args[0] === verb) throw Object.assign(new Error('Command failed: git'), { stderr });
  return 'Pilot';
};

describe('installSample', () => {
  it('copies, commits without a signature, registers, and answers the folder', async () => {
    const git = vi.fn<SampleInstallDeps['git']>(() => 'Pilot');
    const deps = fakeDeps({ git });
    expect(await installSample(PLAN, deps)).toMatchObject({
      ok: true,
      folder: PLAN.target,
      projectId: 'self-calculator',
    });
    expect(deps.copy).toHaveBeenCalledWith(PLAN.source, PLAN.target);
    const commit = git.mock.calls.map(([, args]) => args).find((a) => a[0] === 'commit');
    expect(commit).toContain('--no-gpg-sign');
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it('gives the copy a name only when Git has none', async () => {
    const git = vi.fn<SampleInstallDeps['git']>(gitFailing('config', ''));
    // `git config user.name` fails here, and so does setting it.
    expect((await installSample(PLAN, fakeDeps({ git }))).ok).toBe(false);
    const calls = git.mock.calls.map(([, args]) => args.join(' '));
    expect(calls).toContain('config --local user.name AUTOPILOT onboarding');
  });

  it.each([
    ['git', { git: gitFailing('commit', 'gpg failed to sign the data\n') }, 'gpg failed to sign'],
    [
      'the registration',
      {
        register: async () => {
          throw new Error('database is locked');
        },
      },
      'database is locked',
    ],
  ])('removes its own copy when %s fails, and says why', async (_, broken, reason) => {
    const deps = fakeDeps(broken);
    const result = await installSample(PLAN, deps);
    expect(result.ok).toBe(false);
    expect(result.message).toContain(reason);
    expect(result.message).toContain('Nothing was left behind');
    expect(deps.remove).toHaveBeenCalledExactlyOnceWith(PLAN.target);
  });

  it('never removes a folder it did not make', async () => {
    const create = (): never => {
      throw new Error('EEXIST: file already exists');
    };
    const deps = fakeDeps({ create });
    const result = await installSample(PLAN, deps);
    expect(result).toEqual({
      ok: false,
      message: 'could not add the sample: EEXIST: file already exists',
    });
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it('names what is missing, and a copy that could not be removed', async () => {
    const noGit = (): never => {
      throw Object.assign(new Error('spawnSync git ENOENT'), { code: 'ENOENT', path: 'git' });
    };
    const remove = (): never => {
      throw new Error('EBUSY');
    };
    const { message } = await installSample(PLAN, fakeDeps({ git: noGit, remove }));
    expect(message).toContain('git was not found');
    expect(message).toContain(`still at ${PLAN.target}`);
  });
});
