// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What setup says about Claude Code: the same three questions takeoff asks
 * (`apps/dashboard/src/flight/claude-cli-probe.ts`), so that an OK here is not
 * refused at the first Fire. Setup runs before anything is built or installed,
 * so it cannot import that code; it reads the minimum version from its source.
 */

/** The file whose `MIN_CLAUDE_CODE_VERSION` line both sides use. */
export const MIN_VERSION_SOURCE = 'apps/dashboard/src/flight/preflight.ts';

const CLAUDE_DOCS = 'https://docs.anthropic.com/en/docs/claude-code';

/** @param {string} source @returns {string | null} */
export function parseMinClaudeVersion(source) {
  return source.match(/MIN_CLAUDE_CODE_VERSION = '(\d+\.\d+\.\d+)'/)?.[1] ?? null;
}

/**
 * Asks without a shell first, as a flight starts it. On Windows npm installs a
 * `claude.cmd`, which only a shell can run.
 * @param {(inShell: boolean) => string} run prints `claude --version`, throws on failure
 * @param {boolean} isWindows
 * @returns {import('./setup-claude.mjs').ClaudeAnswer}
 */
export function probeClaude(run, isWindows) {
  try {
    return { kind: 'found', version: run(false).trim() };
  } catch (err) {
    if (!isWindows || err?.code !== 'ENOENT') return { kind: 'missing' };
  }
  try {
    run(true);
    return { kind: 'shell-only' };
  } catch {
    return { kind: 'missing' };
  }
}

/** @param {string} version @param {string} min @returns {boolean} */
function isOlder(version, min) {
  const [have, need] = [version, min].map((text) => text.split('.').map(Number));
  const at = need.findIndex((part, i) => part !== have[i]);
  return at >= 0 && have[at] < need[at];
}

/**
 * @param {import('./setup-claude.mjs').ClaudeAnswer} answer
 * @param {string | null} min
 * @returns {{ name: string, ok: boolean, detail: string }}
 */
export function claudeCheck(answer, min) {
  const check = (ok, detail) => ({ name: 'claude-cli', ok, detail });
  if (answer.kind === 'missing') return check(false, `not found. Install it: ${CLAUDE_DOCS}`);
  if (answer.kind === 'shell-only') {
    return check(
      false,
      'installed through npm, and AUTOPILOT cannot start that copy on Windows.' +
        ` For the native version run: claude install (${CLAUDE_DOCS})`,
    );
  }
  const version = answer.version.match(/\d+\.\d+\.\d+/)?.[0];
  if (version && min && isOlder(version, min)) {
    return check(
      false,
      `${version} is too old, AUTOPILOT needs ${min} or newer. Run: claude update`,
    );
  }
  return check(true, version ?? 'available');
}
