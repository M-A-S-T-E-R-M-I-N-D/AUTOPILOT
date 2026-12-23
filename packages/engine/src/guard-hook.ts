// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The PreToolUse guard entry (`node guard-hook.js <targetRoot>`). Claude Code
 * pipes the tool-call JSON to stdin; we print the official deny JSON (and exit 0)
 * when the Bash command references anything outside the target repo, or print
 * nothing for "no decision". Almost all logic lives in guard.ts (pure, fully
 * tested); this file is mostly the stdin/stdout shim, PLUS the checks that
 * genuinely need I/O:
 * - the pre-commit sibling scan (SLICE-RELAY DUP 2/3): evaluateHookInput's
 *   checks are pure text, but recognizing a stale FLEET digest requires a
 *   fresh `git worktree list` read at the moment a `git commit` is about to
 *   run, so that gather step (adapters/sibling-commit-scan.ts) is invoked
 *   from here, gated behind the cheap isGitCommitCommand text check so
 *   ordinary commands never pay for it. Also skipped while `isMergeCommit`
 *   is true (ap-mtjwbrok-0) — a commit finalizing an in-progress merge
 *   carries forward content git's own merge machinery already reconciled,
 *   not new work the firing is originating, so a stale lane's catch-up
 *   merge can't be starved by an unrelated sibling's claim on one of the
 *   many files it touches.
 * - the WebFetch DNS-rebinding check (THREAT-MODEL.md T6): checkWebFetchTarget
 *   judges the URL's literal hostname with zero I/O, but a hostname that only
 *   resolves to a loopback/private address at request time needs a real DNS
 *   lookup to catch — `checkWebFetchDnsRebinding` runs here, behind the real
 *   `dns.promises.lookup`, only after the literal check has already passed.
 *
 * The Gemini CLI runs this same script as its `BeforeTool` hook (epic 0036,
 * gemini-guard.ts). A Gemini payload is judged as the Claude tool calls it
 * amounts to, through every check above, and its deny goes back in Gemini's
 * own `decision`/`reason` shape.
 *
 * The Codex CLI runs it as its `PreToolUse` hook (epic 0036). A shell call
 * arrives as the Claude `Bash` payload it already is; an `apply_patch` is
 * judged as a Claude `Write`/`Edit` of each file it names (codex-guard.ts),
 * and Codex reads Claude's deny as its own. Codex shows the agent's run no
 * trace of a call its hook blocked, so `CodexCliModel` names a deny log as the
 * argument after the target root (`node guard-hook.js <targetRoot> <denyLog>`),
 * and every deny printed is appended there too, one line per denied call, for
 * it to read back.
 */

import { appendFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import {
  buildDenyDecision,
  checkPreCommitSiblingOverlap,
  checkPreCommitSiblingNewFiles,
  checkWebFetchDnsRebinding,
  evaluateHookInput,
  extractBashCommand,
  extractWebFetchUrl,
  isGitCommitCommand,
  NO_ROOT_REASON,
} from './guard.js';
import {
  gatherSiblingPrimaryClaims,
  gatherSiblingNewFiles,
  gatherStagedAddedFiles,
  gatherStagedFiles,
  isMergeCommit,
} from './adapters/sibling-commit-scan.js';
import { geminiToClaudeHookPayloads, toGeminiDenyDecision } from './gemini-guard.js';
import { codexPatchToClaudeHookPayloads } from './codex-guard.js';

const targetRoot = process.argv[2] ?? '';
const denyLog = process.argv[3] ?? '';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => {
  raw += chunk;
});
process.stdin.on('end', () => {
  handleStdinEnd().catch((error: unknown) => {
    // Claude Code runs the tool when its hook breaks. A guard that could not
    // judge a call has not allowed it.
    const why = error instanceof Error ? error.message : String(error);
    const isGemini = raw.includes('"BeforeTool"');
    answer(buildDenyDecision(`GUARD FAILED, so this call is refused: ${why}`), isGemini);
    process.exit(0);
  });
});

async function handleStdinEnd(): Promise<void> {
  const geminiPayloads = geminiToClaudeHookPayloads(raw);
  if (targetRoot.length === 0) {
    // Misconfigured: with no root there is no inside, so every call is
    // refused rather than let through.
    answer(buildDenyDecision(NO_ROOT_REASON), geminiPayloads !== null);
    process.exit(0);
    return;
  }
  const payloads = geminiPayloads ?? codexPatchToClaudeHookPayloads(raw, targetRoot) ?? [raw];
  for (const payload of payloads) {
    const decision = await decide(payload);
    if (decision !== null) {
      answer(decision, geminiPayloads !== null);
      break;
    }
  }
  process.exit(0);
}

/** Prints one deny in the shape the asking CLI reads, and logs it. */
function answer(decision: string, gemini: boolean): void {
  process.stdout.write(gemini ? toGeminiDenyDecision(decision) : decision);
  logDeny(decision);
}

/**
 * Appends one deny to the log `CodexCliModel` named, if any. A write that
 * fails costs only the count: the deny above was printed first and stands.
 */
function logDeny(decision: string): void {
  // Stryker disable next-line ConditionalExpression: the `false` mutant is
  // equivalent by construction. Without this check, appending to '' throws
  // ENOENT into the catch below and writes nothing, the same outcome. It stays
  // because only a Codex run names a log, and no other run should lean on a throw.
  if (denyLog.length === 0) return;
  try {
    appendFileSync(denyLog, `${decision}\n`);
  } catch {
    // The deny stands; only the Codex run's count of it is lost.
  }
}

/** The deny JSON for one Claude-shaped PreToolUse payload, or null for no decision. */
async function decide(payload: string): Promise<string | null> {
  const decision = evaluateHookInput(payload, targetRoot);
  if (decision !== null) return decision;

  const webFetchUrl = extractWebFetchUrl(payload);
  // Stryker disable next-line ConditionalExpression: equivalent by
  // construction, measured 2026-09-17. Handing null to the rebinding check
  // makes its own `new URL(null)` throw inside its try, and it returns
  // allowed WITHOUT resolving anything — so a non-WebFetch input takes the
  // identical path with or without this guard. It stays because "only a
  // WebFetch gets a DNS check" deserves to be stated, not inferred.
  if (webFetchUrl !== null) {
    const verdict = await checkWebFetchDnsRebinding(webFetchUrl, (hostname) =>
      lookup(hostname, { all: true }),
    );
    if (!verdict.allowed) {
      // Stryker disable next-line StringLiteral: unreachable — every deny the
      // rebinding check returns carries its reason (the resolved address and
      // why it is off-limits); the fallback is defensive typing only.
      return buildDenyDecision(`SSRF GUARD: ${verdict.reason ?? 'blocked'}.`);
    }
  }

  const command = extractBashCommand(payload);
  if (command !== null && isGitCommitCommand(command) && !isMergeCommit(targetRoot)) {
    const claimVerdict = checkPreCommitSiblingOverlap(
      gatherStagedFiles(targetRoot),
      gatherSiblingPrimaryClaims(targetRoot),
    );
    // Only when the claim check passed: two lanes adding the same file
    // (2026-09-25) is the second way a commit can strand a lane.
    const verdict = claimVerdict.allowed
      ? checkPreCommitSiblingNewFiles(
          gatherStagedAddedFiles(targetRoot),
          gatherSiblingNewFiles(targetRoot),
        )
      : claimVerdict;
    if (!verdict.allowed) {
      // Stryker disable next-line StringLiteral: checkPreCommitSiblingOverlap's
      // only `allowed: false` return site always sets an explicit non-null
      // `reason` string — having just failed `verdict.allowed`, `verdict.reason`
      // can never be null here, so the `?? 'blocked'` fallback is unreachable.
      // Provably equivalent, not killable.
      return buildDenyDecision(verdict.reason ?? 'blocked');
    }
  }

  return null;
}
