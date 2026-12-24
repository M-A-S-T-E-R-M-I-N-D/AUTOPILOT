// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THREAT-MODEL T17: the engine's git runs with hooks and fsmonitor off
 * (packages/engine/src/git-pins.ts), or a hook a firing planted in the .git
 * folder a lane shares with the operator's checkout runs as the operator, in
 * the next git command the engine starts. The pins only hold where they are
 * written, so this census reads every production source on disk, never a
 * hand-kept list (the census-must-diff-the-disk law, see gh-exec-census):
 *
 * - every direct git spawn (`execFile`, `execFileSync`, `spawn`, `spawnSync`
 *   or a local runner such as git.ts's `run`) puts the pins first in a
 *   literal argv;
 * - git asked through an injected `CliExec` (`exec('git', …)`) is pinned
 *   inside the real exec (connection/cli-probe.ts), which a run below proves,
 *   and nothing else answers to the name `exec`;
 * - no source builds a git command as one shell string;
 * - git handed to the dashboard's `realRunner` (a `runCommand('git', …)`
 *   call, or a `command: 'git'` plan it runs) is a command an operator
 *   starts from a button and stays unpinned on purpose: those files are
 *   exactly the four listed below, so a new caller is a decision, not an
 *   accident;
 * - onboarding's copy of the pins equals the engine's.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_GIT_PINS, NO_HOOKS_PATH } from '@autopilot/engine';
// From source: the dashboard's tests resolve @autopilot/onboarding to its build.
import { BACKUP_GIT_PINS } from '../../../../packages/onboarding/src/adapters/git-pins.js';
import { makeCliExec } from '../../src/connection/cli-probe.js';

const REPO = fileURLToPath(new URL('../../../../', import.meta.url));

/** Where AUTOPILOT's shipped code lives: each package's and app's `src`. */
function sourceRoots(): string[] {
  return ['packages', 'apps'].flatMap((group) =>
    readdirSync(join(REPO, group), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(REPO, group, entry.name, 'src')),
  );
}

function sourceFiles(dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return []; // a package with no src folder
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.(?:ts|tsx|mts|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : [];
  });
}

interface Source {
  readonly file: string;
  readonly text: string;
}

function sources(): Source[] {
  return sourceRoots()
    .flatMap(sourceFiles)
    .map((path) => ({
      file: relative(REPO, path).split('\\').join('/'),
      text: readFileSync(path, 'utf8'),
    }));
}

/** A call that hands git its argv: `fn('git', <argv>`. */
const GIT_CALL = /\b([A-Za-z_$][\w$]*)\(\s*['"]git['"]\s*,\s*(\S)/g;
/** The pins, first in a literal argv. */
const PINNED_ARGV = /^\[\s*\.\.\.(?:ENGINE|BACKUP)_GIT_PINS\s*,/;
/** The dashboard's command runner, for git an operator starts from a button. */
const OPERATOR_RUNNER = 'runCommand';
/** The injected CliExec, which pins git itself (connection/cli-probe.ts). */
const PINNING_EXEC = 'exec';
/** A spawner renamed to the CliExec's name would pass for it. */
const SPAWNER_AS_EXEC = /\b(?:execFile|execFileSync|spawn|spawnSync)\s+as\s+exec\b/;
/** A whole git command line handed to a shell. */
const SHELL_GIT = /\b(?:execSync|exec)\(\s*[`'"]git\s/;

const OPERATOR_GIT_FILES = [
  'apps/dashboard/src/flight/update-check.ts',
  'apps/dashboard/src/release/execute.ts',
  'packages/engine/src/github-pr-contribute.ts',
  'packages/engine/src/github-sync.ts',
];

describe('every git AUTOPILOT starts on its own runs pinned (THREAT-MODEL T17)', () => {
  const all = sources();

  it('reads the shipped sources of every package and app', () => {
    expect(all.length).toBeGreaterThan(300);
    expect(all.map(({ file }) => file)).toContain('packages/engine/src/adapters/git.ts');
    expect(all.map(({ file }) => file)).toContain('packages/onboarding/src/adapters/git-backup.ts');
    expect(all.map(({ file }) => file)).toContain('apps/dashboard/src/fly.ts');
  });

  it('puts the pins first in the argv of every direct git spawn', () => {
    const offenders: string[] = [];
    let pinned = 0;
    for (const { file, text } of all) {
      for (const match of text.matchAll(GIT_CALL)) {
        if (match[1] === OPERATOR_RUNNER || match[1] === PINNING_EXEC) continue;
        const argv = text.slice((match.index ?? 0) + match[0].length - 1);
        if (PINNED_ARGV.test(argv)) pinned += 1;
        else offenders.push(`${file}: ${match[0]}…`);
      }
    }
    expect(
      offenders,
      'start the argv with ...ENGINE_GIT_PINS (packages/engine/src/git-pins.ts) or, in onboarding, ...BACKUP_GIT_PINS',
    ).toEqual([]);
    // A floor, so that a pattern that stops matching cannot pass by finding nothing.
    expect(pinned).toBeGreaterThanOrEqual(28);
  });

  it('lets nothing but the CliExec answer to the name `exec`', () => {
    expect(all.filter(({ text }) => SPAWNER_AS_EXEC.test(text)).map(({ file }) => file)).toEqual(
      [],
    );
  });

  it('pins git inside the real CliExec: git itself reports the pinned values', async () => {
    const exec = makeCliExec();
    const hooks = await exec('git', ['config', '--get', 'core.hooksPath']);
    const fsmonitor = await exec('git', ['config', '--get', 'core.fsmonitor']);
    expect({ hooks: hooks.stdout.trim(), fsmonitor: fsmonitor.stdout.trim() }).toEqual({
      hooks: NO_HOOKS_PATH,
      fsmonitor: 'false',
    });
  });

  it('builds no git command as one shell string', () => {
    expect(all.filter(({ text }) => SHELL_GIT.test(text)).map(({ file }) => file)).toEqual([]);
  });

  it('hands git to the operator-button runner only from the four known modules', () => {
    const callers = all
      .filter(
        ({ text }) =>
          text.includes(`${OPERATOR_RUNNER}(`) && /runCommand\(\s*['"]git['"]/.test(text),
      )
      .map(({ file }) => file);
    const planners = all
      .filter(({ text }) => /\bcommand:\s*['"]git['"]/.test(text))
      .map(({ file }) => file);
    expect([...new Set([...callers, ...planners])].sort()).toEqual(OPERATOR_GIT_FILES);
  });

  it("keeps onboarding's copy of the pins equal to the engine's", () => {
    expect(BACKUP_GIT_PINS).toEqual(ENGINE_GIT_PINS);
  });
});
