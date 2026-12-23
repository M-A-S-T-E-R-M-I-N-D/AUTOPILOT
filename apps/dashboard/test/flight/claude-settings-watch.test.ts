// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * PLANTED CLAUDE CODE SETTINGS (THREAT-MODEL T16). A session started in the
 * flight root runs what its `.claude/` folder and `.mcp.json` name (an `env`
 * block, an `apiKeyHelper`, hooks, a skill's shell lines, an MCP server)
 * outside the PreToolUse guard, and a firing's own Bash can write there. This
 * census pins fly.ts's wiring: the takeoff refusal of a reused lane that
 * already holds such files, the takeoff baseline, the watch in front of every
 * Claude Code session the flight starts in its root (the firing's own, the
 * commit reviewer's and the board triage's), the stop between firings, and
 * the flight-end verdict. The lane-head half (a head that may carry the
 * change is never published, per firing and at flight end) is pinned in
 * lane-head.test.ts.
 */
const source = (relative: string): string =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
const flySource = source('../../src/fly.ts');
const triageSource = source('../../src/flight/board-triage.ts');

describe('planted Claude Code settings (fly.ts census, THREAT-MODEL T16)', () => {
  it('runs git in the flight root as it stands at each call, without a shell, a window or stdin', () => {
    expect(flySource).toMatch(
      /let flightRoot = target;\n(?:\s*\/\/[^\n]*\n)*\s*const settingsGit: GitRunner = \(args\) =>\n\s*execFileSync\('git', \[\.\.\.ENGINE_GIT_PINS, \.\.\.args\], \{\n\s*cwd: flightRoot,\n\s*encoding: 'utf8',\n\s*windowsHide: true,\n\s*stdio: \['ignore', 'pipe', 'pipe'\],\n\s*\}\);/,
    );
  });

  it('refuses a lane whose own commits change watched files, after a parked head is moved aside and before the catch-up publishes anything', () => {
    expect(flySource).toMatch(
      /const laneSettingsCommits = laneCommitsSettingsChanges\(settingsGit, targetBranch\);\n\s*if \(laneSettingsCommits\.length > 0\) \{\n\s*out\(\s*`⛔ \$\{describeLaneSettingsCommits\(laneSettingsCommits, worktreePlan\.branch, targetBranch\)\}`,?\s*\);\n\s*process\.exitCode = 1;\n\s*return;\n\s*\}/,
    );
    const check = flySource.indexOf('laneCommitsSettingsChanges(settingsGit, targetBranch)');
    expect(check).toBeGreaterThan(flySource.indexOf('const aside = await parkAsideWorktreeHead('));
    expect(check).toBeLessThan(flySource.indexOf('if (sync.catchUp) {'));
  });

  it('refuses a reused lane that holds what git cannot account for, or has no head to compare commits with, before the baseline', () => {
    expect(flySource).toMatch(
      /const settingsBaseHead = await new GitVcs\(flightRoot\)\.head\(\);\n\s*if \(flightRoot !== target\) \{\n\s*const unaccounted = laneTakeoffRefusals\(settingsGit, settingsBaseHead\);\n\s*if \(unaccounted\.length > 0\) \{\n\s*out\(`⛔ \$\{describeUnaccountedSettings\(unaccounted, flightRoot\)\}`\);\n\s*process\.exitCode = 1;\n\s*return;\n\s*\}\n\s*\}\n\s*const settingsReader = new FsSettingsReader\(flightRoot\);/,
    );
  });

  it('takes the baseline of every watched file in the flight root at takeoff, and refuses one it could not read in full', () => {
    expect(flySource).toContain('const settingsReader = new FsSettingsReader(flightRoot);');
    expect(flySource).toMatch(
      /const settingsBaseline = snapshotSettings\(settingsReader\);\n\s*const unvouched = unvouchedPaths\(settingsBaseline\);\n\s*if \(unvouched\.length > 0\) \{\n\s*out\(`⛔ \$\{describeUnvouchedSettings\(unvouched, flightRoot\)\}`\);\n\s*process\.exitCode = 1;\n\s*return;\n\s*\}/,
    );
  });

  it('takes the baseline after the flight root last moves', () => {
    const baselineAt = flySource.indexOf('const settingsBaseline = ');
    expect(baselineAt).toBeGreaterThan(-1);
    expect(baselineAt).toBeGreaterThan(flySource.lastIndexOf('flightRoot = '));
  });

  it('a change on disk, in a commit or in the git state is reported once and latched: a file put back later does not reopen the root', () => {
    expect(flySource).toMatch(
      /const claudeSettingsChanged = \(\): readonly string\[\] => \{\n\s*if \(settingsChanged\.length === 0 && gitStateChanged\.length === 0\) \{\n\s*settingsChanged = allPaths\(\n\s*changedPaths\(settingsBaseline, snapshotSettings\(settingsReader\)\),\n\s*committedSettingsChanges\(settingsGit, settingsBaseHead\),\n\s*\);\n\s*gitStateChanged = changedPaths\(gitStateBaseline, snapshotGitState\(\)\);\n\s*if \(settingsChanged\.length > 0\) out\(` {2}⛔ \$\{describeSettingsChange\(settingsChanged\)\}`\);\n\s*if \(gitStateChanged\.length > 0\) out\(` {2}⛔ \$\{describeGitStateChange\(gitStateChanged\)\}`\);\n\s*\}\n\s*return allPaths\(settingsChanged, gitStateChanged\);\n\s*\};/,
    );
  });

  it('fingerprints the git config and the hooks folders at takeoff, after the settings, and refuses what it could not read (THREAT-MODEL T17)', () => {
    expect(flySource).toMatch(
      /const snapshotGitState = \(\): readonly FileFingerprint\[\] => \{\n\s*let listing: string;\n\s*try \{\n\s*listing = settingsGit\(\['config', '--list', '--show-scope', '-z'\]\);\n\s*\} catch \{\n\s*return \[\{ path: 'git config', fingerprint: 'unreadable:git-config' \}\];\n\s*\}\n\s*return \[\n\s*\.\.\.snapshotGitConfig\(listing\),\n\s*\.\.\.hookReader\.snapshot\(hookFolders\(listing, flightRoot, gitCommonDir\), \[\]\),\n\s*\];\n\s*\};\n\s*const gitStateBaseline = snapshotGitState\(\);\n\s*const unreadableGitState =\n\s*gitCommonDir === '' \? \['the git folder'\] : unvouchedPaths\(gitStateBaseline\);\n\s*if \(unreadableGitState\.length > 0\) \{\n\s*out\(`⛔ \$\{describeUnreadableGitState\(unreadableGitState, flightRoot\)\}`\);\n\s*process\.exitCode = 1;\n\s*return;\n\s*\}/,
    );
    expect(flySource.indexOf('const gitStateBaseline = ')).toBeGreaterThan(
      flySource.indexOf('const settingsBaseline = '),
    );
  });

  it('every Claude Code session the flight starts in its root goes through the watch', () => {
    // The firing's own model, whatever the engine, and the commit reviewer's.
    expect(flySource).toMatch(
      /nonClaudeModel\(onActivity\) \?\?\n\s*new StreamingClaudeCliModel\(\{\n\s*repo: flightRoot,/,
    );
    expect(flySource).toContain(
      'model: withSettingsWatch(flightModel(recordActivity), claudeSettingsChanged),',
    );
    // The takeoff proof's two test calls run in the same root (guard-proof.ts).
    expect(flySource).toMatch(
      /const model = withSettingsWatch\(\n\s*flightModel\(\(activity\) => activities\.push\(activity\)\),\n\s*claudeSettingsChanged,/,
    );
    expect(flySource.match(/\bflightModel\(/g)).toHaveLength(2);
    expect(flySource).toMatch(
      /model: withSettingsWatch\(\n\s*new ClaudeCliModel\(\{\n\s*repo: flightRoot,[\s\S]*?\}\),\n\s*claudeSettingsChanged,\n\s*\),/,
    );
    // The board triage, at takeoff and after the flight: in the no-worktree
    // fallback its `target` is the flight root.
    expect(flySource).toMatch(
      /const boardTriageDeps = \{[^}]*\bsettingsChanged: claudeSettingsChanged,?[^}]*\};/,
    );
    expect(triageSource).toMatch(
      /const triageModel: ModelPort = withSettingsWatch\(\n\s*mechanicalModel === localTierModel\n[\s\S]*?\}\),\n\s*settingsChanged,\n\s*\);/,
    );
    // The one other CLI model in fly.ts is the merge-escalation agent, rooted
    // in the operator's checkout, and it only runs on a sync-back a changed
    // file has already withheld.
    expect(flySource.match(/new (?:Streaming)?ClaudeCliModel\(\{/g)).toHaveLength(3);
    expect(flySource).toMatch(/const model = new ClaudeCliModel\(\{\n\s*repo: target,/);
  });

  it('board-triage.ts is the only flight module that starts a Claude Code session of its own', () => {
    const flightDir = fileURLToPath(new URL('../../src/flight/', import.meta.url));
    const starters = readdirSync(flightDir)
      .filter((name) => name.endsWith('.ts'))
      .filter((name) =>
        /new (?:Streaming)?ClaudeCliModel\(/.test(readFileSync(`${flightDir}${name}`, 'utf8')),
      );
    expect(starters).toEqual(['board-triage.ts']);
  });

  it('a change stops the flight between firings', () => {
    expect(flySource).toMatch(
      /const shouldStop = \(\): boolean => \{\n\s*if \(checkContainment\(\)\) return true;\n\s*if \(claudeSettingsChanged\(\)\.length > 0\) return true;/,
    );
  });

  it('a flight whose settings changed ends loudly and non-zero, naming the watched paths', () => {
    expect(flySource).toMatch(
      /if \(claudeSettingsChanged\(\)\.length > 0\) \{\n\s*out\(''\);\n\s*if \(settingsChanged\.length > 0\) \{\n\s*out\(\s*'⛔ CLAUDE CODE SETTINGS OR GIT HOOKS CHANGED — a watched file \(under \.claude\/, \.mcp\.json, \.husky\/ or \.githooks\/\)[\s\S]*?if \(gitStateChanged\.length > 0\) \{\n\s*out\(\s*'⛔ GIT STATE CHANGED[\s\S]*?process\.exitCode = 1;\n\s*\}/,
    );
  });
});
