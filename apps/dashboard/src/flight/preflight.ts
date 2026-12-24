// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * PREFLIGHT — the go/no-go a flight gets BEFORE it spends a dollar.
 *
 * Every class of failure the 2026-09-19 lane ladder hit had a precondition
 * a check could have named before takeoff: a dirty live checkout (every
 * sync-back into it refuses), a missing git identity (every commit fails),
 * no `claude` on the path, a full disk, a lane worktree left with
 * uncommitted leftovers (it can neither be moved aside nor fast-forwarded),
 * a stale build (the flight runs yesterday's engine), a fleet wider than the
 * disk can feed. The fixes for each are in their own modules; this one is
 * the gate that keeps a simple user from finding them the expensive way.
 *
 * Pure: it judges FACTS someone else gathered (`preflight-facts.ts`), so
 * every verdict is a unit test. Three levels — `block` refuses the flight
 * and says what to do, `warn` lets it fly and says what to expect, `info`
 * states the caps in force — and `go` is simply "no block".
 */

import type { WorkshopFact } from './workshop-facts.js';
import { compareSemver } from '@autopilot/engine';
import type { UnsafeBaseline } from '@autopilot/onboarding';
import type { DoctorCheck } from '../control/types.js';
import { firingEngineCli, type NonClaudeEngine } from './firing-engine.js';

/**
 * The oldest Claude Code CLI this build verified its flight settings against
 * (`buildFlightSettings` in packages/engine/src/guard.ts, `buildClaudeArgs` in
 * packages/engine/src/adapters/claude-cli.ts), by live probes on 2026-12-20.
 *
 * Below it is a BLOCK, not a warning: the guard holds only if the CLI
 * understands the settings that make it hold. A CLI that predates the guard
 * hooks' `onFailure` ignores it, so a crashing guard lets the tool call
 * through again; one that reads a field differently rejects the settings
 * file, and in print mode Claude Code drops a settings file that fails
 * validation without a word, guard hooks included. Either way the flight
 * would run with less containment than it shows, and nothing would say so.
 * Raise this only together with whatever newer CLI surface needs it.
 */
export const MIN_CLAUDE_CODE_VERSION = '2.1.345';

const VERIFIED_FLOOR = 'the oldest Claude Code this AUTOPILOT verified its flight settings against';

/** The `x.y.z` inside a `--version` line, or null when it carries none. Same
 *  digit-anchored scan as `parseCliVersion` (connection/cli-probe.ts), minus
 *  its fall-back to the raw text: only a real number can be compared. */
function semverIn(text: string): string | null {
  return text.match(/(?<!\d)\d+\.\d+\.\d+/)?.[0] ?? null;
}

/** Whether a `claude --version` line names a version that may fly. */
export function isClaudeCodeCurrent(printed: string): boolean {
  const version = semverIn(printed);
  return version !== null && compareSemver(version, MIN_CLAUDE_CODE_VERSION) >= 0;
}

/** A `claude` that answers but whose version cannot be compared: it flies,
 *  with the floor it could not be held to said out loud. */
function unverifiedCliCheck(printed: string, authDescription: string): PreflightCheck {
  return {
    level: 'warn',
    name: 'claude-cli',
    ok: true,
    detail: `claude ${printed} — ${authDescription}; could not confirm it is at least ${MIN_CLAUDE_CODE_VERSION}, ${VERIFIED_FLOOR}`,
  };
}

const SIGNED_OUT =
  'Claude Code is not signed in on this PC — run `claude` once in a terminal and sign in, then fire again';

const CLAUDE_DOCS = 'https://docs.anthropic.com/en/docs/claude-code';

/** A `claude` no flight can start: not there, or npm's copy on Windows. */
function noClaudeCheck(isShellOnly: boolean): PreflightCheck {
  return {
    level: 'block',
    name: 'claude-cli',
    ok: false,
    detail: isShellOnly
      ? `Claude Code was installed through npm, and AUTOPILOT cannot start that copy on Windows — run \`claude install\` in a terminal to get the native version (${CLAUDE_DOCS}), then \`pnpm dashboard:restart\` in a new terminal, and press Fire again`
      : `\`claude\` is not on the PATH — install Claude Code (${CLAUDE_DOCS}), run \`claude\` once to sign in, then press Fire again. If this message stays, run \`pnpm dashboard:restart\` in a new terminal`,
  };
}

/** The `claude-cli` check: missing BLOCKS, signed out BLOCKS a Claude flight,
 *  older than the verified floor BLOCKS, a version that cannot be read WARNS,
 *  anything else is info. */
function claudeCliCheck(facts: PreflightFacts): PreflightCheck {
  const { cli, authDescription } = facts;
  if (!cli.found) return noClaudeCheck(cli.shellOnly === true);
  const signedOut = cli.signedIn === false;
  if (signedOut && facts.engine.kind === 'claude') {
    return { level: 'block', name: 'claude-cli', ok: false, detail: SIGNED_OUT };
  }
  if (cli.version === null) return unverifiedCliCheck('(version unknown)', authDescription);
  const version = semverIn(cli.version);
  if (version === null) return unverifiedCliCheck(cli.version, authDescription);
  if (compareSemver(version, MIN_CLAUDE_CODE_VERSION) < 0) {
    return {
      level: 'block',
      name: 'claude-cli',
      ok: false,
      detail: `claude ${version} is older than ${MIN_CLAUDE_CODE_VERSION}, ${VERIFIED_FLOOR} — an older CLI may ignore the guard's fail-closed setting or drop the settings file outright, and in print mode it says nothing; run \`claude update\`, then press Fire again`,
    };
  }
  // The writer of a Codex or Gemini lane works without it; its reviewer does not.
  if (signedOut) return { level: 'warn', name: 'claude-cli', ok: true, detail: SIGNED_OUT };
  return {
    level: 'info',
    name: 'claude-cli',
    ok: true,
    detail: `claude ${cli.version} — ${authDescription}`,
  };
}

export type PreflightLevel = 'block' | 'warn' | 'info';

/** Where `AUTOPILOT_ENGINE` sends the flight's firings (epic 0036): Claude,
 *  whose CLI is `PreflightFacts.cli`; the refusal `fly.ts` would print at
 *  takeoff; or the Codex or Gemini CLI, and whether it answered `--version`. */
export type EngineFact =
  | { readonly kind: 'claude' }
  | { readonly kind: 'refused'; readonly reason: string }
  | {
      readonly kind: 'cli';
      readonly engine: NonClaudeEngine;
      readonly model: string;
      readonly found: boolean;
      readonly version: string | null;
      /** What `codex login status` answered, present only when it said:
       *  Codex alone has the verb, and a `CODEX_API_KEY` leaves nothing to
       *  ask (`preflight-facts.ts`'s `codexLoginStatus`). */
      readonly signedIn?: boolean;
      /** Whether gemini-cli would find an auth method, present only when the
       *  preflight could tell: Gemini has no status verb, so it reads where
       *  `validateNonInteractiveAuth` looks (`preflight-facts.ts`'s
       *  `geminiAuthConfigured`). */
      readonly authConfigured?: boolean;
    };

export interface PreflightCheck extends DoctorCheck {
  readonly level: PreflightLevel;
}

export interface PreflightFacts {
  /** Changed or untracked paths in the live checkout; null when it is not a
   *  git repository (the first flight makes it one). */
  readonly targetDirty: number | null;
  /** The files that must not go in a first commit, present only for a folder
   *  that has no commit yet and holds some. */
  readonly unsafeBaseline?: UnsafeBaseline;
  /** A repository that has no commit yet: nothing can be stashed there. */
  readonly hasNoCommit?: true;
  readonly gitIdentity: { readonly name: string | null; readonly email: string | null };
  /** Free bytes on the target's volume; null when the platform cannot say. */
  readonly freeBytes: number | null;
  /** The built flight is older than the engine sources it was built from;
   *  null when either side is missing (a packaged install has no sources). */
  readonly distOlderThanSource: boolean | null;
  /** Engine lock files whose owning process is dead. */
  readonly staleLocks: readonly string[];
  /** Registered lane worktrees carrying uncommitted changes. */
  readonly dirtyLanes: readonly string[];
  /** Heads kept aside under `refs/autopilot/parked` — unfinished units
   *  waiting for the operator. */
  readonly parkedHeads: number;
  readonly cli: {
    readonly found: boolean;
    readonly version: string | null;
    /** What `claude auth status` answered, present only when it said, and
     *  only for a flight on Claude Code's own login. */
    readonly signedIn?: boolean;
    /** Present for npm's copy on Windows, which only a shell can start. */
    readonly shellOnly?: true;
  };
  /** A Codex or Gemini lane still needs `claude`: the commit reviewer and
   *  the merge-escalation agent stay on it. */
  readonly engine: EngineFact;
  readonly authDescription: string;
  readonly caps: { readonly wallClockMin: number; readonly idleMin: number };
  /** The labels of the commands that would check this project's work; empty
   *  when it has none. An install is not one of them. */
  readonly gate: readonly string[];
  /** Present only for a workshop (workshop-facts.ts). */
  readonly workshop?: WorkshopFact;
  /** Lanes this launch will run (1 for a plain flight). */
  readonly laneCount: number;
}

export interface PreflightReport {
  readonly go: boolean;
  readonly checks: readonly PreflightCheck[];
}

/** Below this the gate, the store snapshot and a lane worktree cannot all fit. */
export const MIN_FREE_BYTES_BLOCK = 1 * 1024 * 1024 * 1024;
/** Below this a long round is likely to run out mid-flight. */
export const MIN_FREE_BYTES_WARN = 5 * 1024 * 1024 * 1024;
/** Above this many lanes on one disk, gates queue and most firings need the
 *  long wall clock — the measured shape of the eight-lane rung. */
export const WIDE_FLEET_LANES = 4;

function gib(bytes: number): string {
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GiB`;
}

/** A Codex or Gemini lane flies once its setting holds and its CLI answers:
 *  either miss fails every firing, and a firing that commits nothing gives
 *  the demotion count nothing to judge. A Codex CLI that is not signed in
 *  only warns: its own config can route the model to a provider that needs
 *  no sign-in, which no answer here can see. A Gemini CLI with no auth
 *  method set only warns too: the lane looks for a `.env` from its own
 *  worktree up, and the preflight walks up from the target instead. A Claude
 *  lane adds no line. */
function engineCheck(engine: EngineFact): PreflightCheck | null {
  if (engine.kind === 'claude') return null;
  if (engine.kind === 'refused') {
    return { level: 'block', name: 'engine', ok: false, detail: engine.reason };
  }
  const cli = firingEngineCli(engine.engine);
  if (!engine.found) {
    return {
      level: 'block',
      name: 'engine',
      ok: false,
      detail: `\`${engine.engine}\` is not on the PATH — AUTOPILOT_ENGINE=${engine.engine} flies every firing on the ${cli} CLI; install it and sign in once, or unset AUTOPILOT_ENGINE`,
    };
  }
  const running = `${cli} CLI ${engine.version ?? '(version unknown)'} on ${engine.model} (AUTOPILOT_ENGINE)`;
  if (engine.signedIn === false) {
    return {
      level: 'warn',
      name: 'engine',
      ok: true,
      detail: `${running} is not signed in (\`codex login status\`) — every firing fails unless ${cli}'s own config routes the model to a provider that needs no sign-in; run \`codex login\`, or set CODEX_API_KEY`,
    };
  }
  if (engine.authConfigured === false) {
    return {
      level: 'warn',
      name: 'engine',
      ok: true,
      detail: `${running} has no auth method set (\`security.auth.selectedType\` in its settings, or GEMINI_API_KEY, GOOGLE_GENAI_USE_VERTEXAI or GOOGLE_GENAI_USE_GCA in the env or a .env file) — every firing exits before its first turn; run \`gemini\` once and sign in, or set GEMINI_API_KEY`,
    };
  }
  return {
    level: 'info',
    name: 'engine',
    ok: true,
    detail: `${running} — no cost is recorded, since ${cli} reports no price`,
  };
}

/** NO GATE IS NOT GREEN (2026-12-23): a flight without one may fly, but its
 *  operator should know before it spends that no commit will count as shipped. */
function gateCheck(labels: readonly string[]): PreflightCheck {
  return labels.length === 0
    ? {
        level: 'warn',
        name: 'gate',
        ok: true,
        detail:
          'nothing checks this project: no test, build or lint command was found, so every commit is recorded as unchecked and none counts as shipped — add a test command first',
      }
    : { level: 'info', name: 'gate', ok: true, detail: `checked by ${labels.join(' · ')}` };
}

/** A workshop flies only with a card that works and a tool that is there. */
export function workshopCheck(workshop: WorkshopFact): PreflightCheck {
  const block = (detail: string): PreflightCheck => ({
    level: 'block',
    name: 'workshop',
    ok: false,
    detail,
  });
  if (workshop.kind === 'broken')
    return block(
      `this folder is a workshop, but its card is broken, so nothing would check what it makes: ${workshop.problem}`,
    );
  const { tool, needs, found } = workshop;
  if (found === false)
    return block(
      `${needs} is not on the PATH. This workshop makes things with ${tool}: install it, add its folder to the PATH, and start the dashboard again`,
    );
  return {
    level: 'info',
    name: 'workshop',
    ok: true,
    detail:
      found === true
        ? `makes things with ${tool} (${needs} found)`
        : `makes things with ${tool}${needs === null ? '' : `; it needs ${needs}, which was not looked for`}`,
  };
}

/** Enough names to find the files by; a long list hides what to do. */
const MAX_NAMED_FILES = 5;

function namedFiles(paths: readonly string[]): string {
  const more = paths.length - MAX_NAMED_FILES;
  return `${paths.slice(0, MAX_NAMED_FILES).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
}

/** A folder with no commit gets its first one from the flight, and the flight
 *  refuses to put these files in it: said here, before anything is changed. */
function baselineCheck({ secrets, oversized }: UnsafeBaseline): PreflightCheck {
  const found = [
    ...(secrets.length > 0 ? [`files that look like secrets (${namedFiles(secrets)})`] : []),
    ...(oversized.length > 0 ? [`files over 100 MB (${namedFiles(oversized)})`] : []),
  ].join(' and ');
  return {
    level: 'block',
    name: 'first-copy',
    ok: false,
    detail: `this folder has ${found} — AUTOPILOT saves a first copy of the folder in git, and they must not go in it. Move them out, or list them in .gitignore and make the first commit yourself, then press Fire again. Nothing was changed`,
  };
}

const FIRST_COMMIT_MISSING: PreflightCheck = {
  level: 'block',
  name: 'target-clean',
  ok: false,
  detail:
    'this git repository has no commit yet — AUTOPILOT needs one to start from. Make it with `git add -A` and `git commit -m "first"`, then press Fire again',
};

export function evaluatePreflight(facts: PreflightFacts): PreflightReport {
  const checks: PreflightCheck[] = [];

  if (facts.targetDirty === null) {
    checks.push({
      level: 'info',
      name: 'target-clean',
      ok: true,
      detail:
        'not a git repository yet — the first flight creates one here, saves everything in it, and works on a branch named autopilot/flight',
    });
  } else if (facts.targetDirty > 0 && facts.hasNoCommit === true) {
    // With unsafe files the next line says it: 'commit it all' would be wrong.
    if (facts.unsafeBaseline === undefined) checks.push(FIRST_COMMIT_MISSING);
  } else if (facts.targetDirty > 0) {
    checks.push({
      level: 'block',
      name: 'target-clean',
      ok: false,
      detail: `${facts.targetDirty} file(s) here have changes you have not committed — AUTOPILOT needs a clean folder so it never mixes its work with yours. Commit them, or run \`git stash -u\`, then press Fire again`,
    });
  } else {
    checks.push({
      level: 'info',
      name: 'target-clean',
      ok: true,
      detail: 'live checkout is clean',
    });
  }

  if (facts.unsafeBaseline !== undefined) checks.push(baselineCheck(facts.unsafeBaseline));

  const identity = facts.gitIdentity;
  if (facts.targetDirty !== null && (identity.name === null || identity.email === null)) {
    checks.push({
      level: 'block',
      name: 'git-identity',
      ok: false,
      detail:
        'git user.name / user.email are not set in this checkout — every commit the flight makes would fail; run `git config user.name … && git config user.email …`',
    });
  } else if (facts.targetDirty !== null) {
    checks.push({
      level: 'info',
      name: 'git-identity',
      ok: true,
      detail: `${identity.name} <${identity.email}>`,
    });
  }

  checks.push(claudeCliCheck(facts));

  const engine = engineCheck(facts.engine);
  if (engine !== null) checks.push(engine);

  // A broken card is the reason there is no gate; one line says it.
  if (facts.workshop?.kind !== 'broken') checks.push(gateCheck(facts.gate));
  if (facts.workshop !== undefined) checks.push(workshopCheck(facts.workshop));

  if (facts.freeBytes !== null && facts.freeBytes < MIN_FREE_BYTES_BLOCK) {
    checks.push({
      level: 'block',
      name: 'disk-space',
      ok: false,
      detail: `${gib(facts.freeBytes)} free — under ${gib(MIN_FREE_BYTES_BLOCK)}; the gate, the store snapshot and a lane worktree cannot all fit`,
    });
  } else if (facts.freeBytes !== null && facts.freeBytes < MIN_FREE_BYTES_WARN) {
    checks.push({
      level: 'warn',
      name: 'disk-space',
      ok: true,
      detail: `${gib(facts.freeBytes)} free — under ${gib(MIN_FREE_BYTES_WARN)}; a long round may run out mid-flight`,
    });
  } else if (facts.freeBytes !== null) {
    checks.push({
      level: 'info',
      name: 'disk-space',
      ok: true,
      detail: `${gib(facts.freeBytes)} free`,
    });
  }

  if (facts.distOlderThanSource === true) {
    checks.push({
      level: 'warn',
      name: 'build-fresh',
      ok: true,
      detail:
        "the built flight is older than the engine sources — run `pnpm run build` (or `pnpm dashboard:restart`) or this flight runs yesterday's engine",
    });
  } else if (facts.distOlderThanSource === false) {
    checks.push({
      level: 'info',
      name: 'build-fresh',
      ok: true,
      detail: 'built flight matches its sources',
    });
  }

  if (facts.staleLocks.length > 0) {
    checks.push({
      level: 'warn',
      name: 'stale-locks',
      ok: true,
      detail: `${facts.staleLocks.length} engine lock(s) left by dead processes (${facts.staleLocks.join(', ')}) — reclaimed automatically at launch`,
    });
  }

  if (facts.dirtyLanes.length > 0) {
    checks.push({
      level: 'warn',
      name: 'lanes-clean',
      ok: true,
      detail: `${facts.dirtyLanes.length} lane worktree(s) carry uncommitted leftovers (${facts.dirtyLanes.join(', ')}) — such a lane can neither be moved aside nor fast-forwarded and launches stale; \`git -C <lane> stash\` to clear`,
    });
  }

  if (facts.parkedHeads > 0) {
    checks.push({
      level: 'info',
      name: 'parked-heads',
      ok: true,
      detail: `${facts.parkedHeads} unfinished unit(s) kept under refs/autopilot/parked — \`git for-each-ref refs/autopilot/parked\` lists them; their inbox tasks name the branch`,
    });
  }

  if (facts.laneCount > WIDE_FLEET_LANES) {
    checks.push({
      level: 'warn',
      name: 'fleet-width',
      ok: true,
      detail: `${facts.laneCount} lanes on one disk — gates queue behind ${WIDE_FLEET_LANES} lanes and most firings need the long wall clock; expect fewer ships per lane`,
    });
  }

  checks.push({
    level: 'info',
    name: 'per-firing-caps',
    ok: true,
    detail: `wall clock ${facts.caps.wallClockMin} min, idle ${facts.caps.idleMin} min without output`,
  });

  return { go: checks.every((c) => c.level !== 'block'), checks };
}

/** The one-line refusal a blocked flight answers with: every blocking
 *  check's advice, joined — what the Fly button and the fleet launcher show. */
export function preflightRefusal(report: PreflightReport): string {
  const blocking = report.checks.filter((c) => c.level === 'block');
  return `preflight refused: ${blocking.map((c) => `${c.name}: ${c.detail}`).join(' | ')}`;
}

/** The clause a flight that flies past warnings adds to its start message:
 *  every warning check's advice, joined, or null when none warned. A
 *  dashboard launch shows only its start message, so without it the `[--]`
 *  lines reached `doctor` alone (a Codex CLI not signed in among them). */
export function preflightWarnings(report: PreflightReport): string | null {
  const warning = report.checks.filter((c) => c.level === 'warn');
  if (warning.length === 0) return null;
  return `preflight warns: ${warning.map((c) => `${c.name}: ${c.detail}`).join(' | ')}`;
}

/** `[ok]`/`[!!]`/`[--]` lines for the doctor command. */
export function formatPreflight(report: PreflightReport): readonly string[] {
  const tag = (c: PreflightCheck): string =>
    c.level === 'block' ? '!!' : c.level === 'warn' ? '--' : 'ok';
  return [
    ...report.checks.map((c) => `[${tag(c)}] ${c.name}: ${c.detail}`),
    report.go ? 'preflight: GO' : 'preflight: NO-GO — fix the [!!] lines above',
  ];
}
