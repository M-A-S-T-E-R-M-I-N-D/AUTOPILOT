// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * setup — first-run bootstrap. Detects missing prerequisites (git, pnpm,
 * project dependencies, the Claude Code CLI) and installs what it safely can,
 * then prints a doctor-style report. Node itself must already be present to
 * run this script at all (SETUP.cmd checks that first); everything else here
 * is idempotent, so re-running is always safe.
 *
 * Field-tested failure this file must survive (2026-08-13, a fresh Windows
 * machine): `corepack enable pnpm` writes its shim into the Node install
 * directory (under Program Files) and dies with EPERM in any
 * non-elevated shell. pnpm acquisition is therefore a LADDER, not one
 * command: PATH → corepack enable → `npm install -g pnpm` (lands in the
 * user-writable npm prefix, no admin needed) → run-through-`corepack pnpm`
 * as a last resort — with explicit guidance only when every rung fails.
 */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MIN_VERSION_SOURCE,
  claudeCheck,
  parseMinClaudeVersion,
  probeClaude,
} from './setup-claude.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const IS_WINDOWS = process.platform === 'win32';
const PNPM_FIX = IS_WINDOWS
  ? 'run SETUP.cmd as Administrator once, or run: npm install -g pnpm'
  : 'install Node with a version manager (nvm, fnm), then run: npm install -g pnpm';
const START_HINT = IS_WINDOWS ? 'double-click START-DASHBOARD.cmd' : 'run ./START-DASHBOARD.sh';

/**
 * @typedef {{ name: string, ok: boolean, detail: string }} Check
 */

/** @param {string} range e.g. ">=22.23.2" @returns {[number, number, number]} */
function parseMinVersion(range) {
  const match = range.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) return [0, 0, 0];
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** @param {string} version @param {[number, number, number]} min @returns {boolean} */
function versionAtLeast(version, min) {
  const parts = version.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const part = parts[i] ?? 0;
    if (part > min[i]) return true;
    if (part < min[i]) return false;
  }
  return true;
}

/** Run a FIXED command string silently; true on exit 0. Never takes user
 *  input (string-only, no arg concatenation — avoids DEP0190 entirely). */
function trySilent(command) {
  try {
    execSync(command, { windowsHide: true, stdio: 'ignore', cwd: ROOT });
    return true;
  } catch {
    return false;
  }
}

/** Run a FIXED command string with inherited stdio (visible progress). */
function tryLoud(command) {
  try {
    execSync(command, { windowsHide: true, stdio: 'inherit', cwd: ROOT });
    return true;
  } catch {
    return false;
  }
}

/** @returns {Check} */
function checkNode() {
  const min = parseMinVersion(pkg.engines?.node ?? '>=22.23.2');
  const ok = versionAtLeast(process.version, min);
  return { name: 'node', ok, detail: process.version };
}

/** @returns {Check} */
function checkGit() {
  const ok = trySilent('git --version');
  return {
    name: 'git',
    ok,
    detail: ok
      ? 'available'
      : 'not found — AUTOPILOT cannot back up or fly a repo without it. Install: https://git-scm.com/download',
  };
}

/** Not needed to install, but takeoff refuses a repository whose commits have no
 *  name: better to read it here than after the first Fire. @returns {Check} */
function checkGitIdentity() {
  const ok = trySilent('git config user.name') && trySilent('git config user.email');
  return {
    name: 'git-identity',
    ok,
    detail: ok
      ? 'set'
      : 'the bundled samples fly without it; for your own repository run:' +
        ' git config --global user.name "Your Name" and' +
        ' git config --global user.email "you@example.com"',
  };
}

/**
 * The pnpm ladder. Resolves BOTH a doctor check and the command prefix the
 * dependency install should use (`pnpm` when a real shim exists, `corepack
 * pnpm` when only the corepack passthrough works).
 * @returns {{ check: Check, invoke: string | null }}
 */
function resolvePnpm() {
  if (trySilent('pnpm --version')) {
    return { check: { name: 'pnpm', ok: true, detail: 'available' }, invoke: 'pnpm' };
  }

  console.log('pnpm not found — trying corepack enable...');
  if (!trySilent('corepack enable pnpm')) {
    console.log(
      '  corepack could not write its shim (on Windows this needs an elevated shell' +
        ' when Node lives in Program Files) — falling back to "npm install -g pnpm"...',
    );
  }
  if (trySilent('pnpm --version')) {
    return { check: { name: 'pnpm', ok: true, detail: 'enabled via corepack' }, invoke: 'pnpm' };
  }

  // npm's global prefix is user-writable (no admin) and already on PATH.
  tryLoud('npm install -g pnpm@10');
  if (trySilent('pnpm --version')) {
    return {
      check: { name: 'pnpm', ok: true, detail: 'installed via npm (user scope)' },
      invoke: 'pnpm',
    };
  }

  // Last resort: corepack can RUN pnpm without ever installing a shim.
  if (trySilent('corepack pnpm --version')) {
    return {
      check: {
        name: 'pnpm',
        ok: true,
        detail:
          'usable via "corepack pnpm" (no shim on PATH — the dashboard launchers need one:' +
          ` ${PNPM_FIX})`,
      },
      invoke: 'corepack pnpm',
    };
  }

  return {
    check: {
      name: 'pnpm',
      ok: false,
      detail: PNPM_FIX,
    },
    invoke: null,
  };
}

/** @param {string | null} pnpmInvoke @returns {Check} */
function checkDependencies(pnpmInvoke) {
  if (!pnpmInvoke) {
    return { name: 'dependencies', ok: false, detail: 'pnpm unavailable — cannot install' };
  }
  console.log(`Installing dependencies (${pnpmInvoke} install)...`);
  const installed = tryLoud(`${pnpmInvoke} install`);
  const ok = installed && existsSync(join(ROOT, 'node_modules'));
  return { name: 'dependencies', ok, detail: ok ? 'installed' : `run: ${pnpmInvoke} install` };
}

/** Prints `claude --version`; throws when it cannot be started. */
function runClaudeVersion(inShell) {
  const options = { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] };
  return inShell
    ? execSync('claude --version', options)
    : execFileSync('claude', ['--version'], options);
}

/** The version takeoff asks for; null when the source is not there to read. */
function minClaudeVersion() {
  try {
    return parseMinClaudeVersion(readFileSync(join(ROOT, MIN_VERSION_SOURCE), 'utf8'));
  } catch {
    return null;
  }
}

/** npm's copy cannot fly on Windows, so there setup only says how to install.
 *  @returns {Check} */
function checkClaudeCli() {
  const probe = () => probeClaude(runClaudeVersion, IS_WINDOWS);
  let answer = probe();
  if (answer.kind === 'missing' && !IS_WINDOWS) {
    console.log('Claude Code CLI not found — installing via npm...');
    tryLoud('npm install -g @anthropic-ai/claude-code');
    answer = probe();
  }
  return claudeCheck(answer, minClaudeVersion());
}

/** @param {Check[]} checks */
function printReport(checks) {
  console.log('\nAUTOPILOT setup — doctor report');
  for (const check of checks) {
    console.log(`  [${check.ok ? 'OK' : 'MISSING'}] ${check.name} — ${check.detail}`);
  }
}

function main() {
  const nodeCheck = checkNode();
  if (!nodeCheck.ok) {
    printReport([nodeCheck]);
    console.error(`\nNode.js ${pkg.engines?.node ?? '>=22.23.2'} required. Install a newer`);
    console.error('Node.js (https://nodejs.org/), then re-run this setup.');
    process.exitCode = 1;
    return;
  }

  const gitCheck = checkGit();
  const pnpm = resolvePnpm();
  const dependenciesCheck = checkDependencies(pnpm.invoke);
  const claudeCheck = checkClaudeCli();
  const identity = gitCheck.ok ? [checkGitIdentity()] : [];
  const checks = [nodeCheck, gitCheck, ...identity, pnpm.check, dependenciesCheck, claudeCheck];
  printReport(checks);

  const criticalOk = [nodeCheck, gitCheck, pnpm.check, dependenciesCheck].every(
    (check) => check.ok,
  );
  if (!criticalOk) {
    console.error('\nSetup could not finish — see MISSING items above.');
    process.exitCode = 1;
    return;
  }

  if (claudeCheck.ok) {
    console.log('\nAll set. Run `claude` once to log in if you have not already, then');
    console.log(`${START_HINT} (or \`pnpm dashboard:start\`).`);
  } else {
    console.log('\nCore setup is done. The Claude Code CLI is optional for setup but required');
    console.log('to fly a repo: do what its line above says, then run `claude` once to log in.');
  }
}

main();
