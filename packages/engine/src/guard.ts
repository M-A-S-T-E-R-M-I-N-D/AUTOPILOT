// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Flight escape PREVENTION (docs/FLIGHT-CONTAINMENT.md, layer 2). The detection
 * audit (containment.ts) catches an escape after the fact; this layer BLOCKS the
 * escaping Bash command before it runs, via Claude Code's official PreToolUse
 * hook: the flight is spawned with `--settings` pointing at a generated settings
 * file whose hook pipes every Bash command through a path guard. Any reference
 * to an absolute path outside the target repo, a home-directory credential
 * location, or a bare `cd` (which lands in HOME) is denied with the documented
 * `permissionDecision: "deny"` JSON — enforced by the harness, not by asking the
 * model nicely.
 *
 * Honest scope: this is a TEXTUAL guard over the command string. It blocks the
 * whole class of observed escapes (absolute-path `cd`/`git -C`/reads outside the
 * target) but cannot statically resolve every path (a variable, a script, a link); the detection
 * audit remains the backstop, and the OS-level sandbox (macOS/Linux/WSL2 only —
 * "Native Windows is not supported", per the official sandboxing docs) is the
 * end-state on platforms that have it.
 *
 * The same hook also enforces the SOUL's "additive git only" rule (never
 * force-push, reset --hard, rebase, delete a branch, touch main, or rewrite
 * history) — previously prompt-only, now denied here too.
 */

import { fileURLToPath } from 'node:url';
import { outboundDenial } from './guard-outbound.js';
import {
  climbingPathOutside,
  gitBashToDrive,
  isUnderRoot,
  leavesRoot,
  norm,
  workingFolder,
} from './guard-paths.js';
import type { Dialect } from './guard-shell.js';

export interface ContainmentVerdict {
  readonly allowed: boolean;
  readonly reason: string | null;
}

/**
 * Absolute path of the compiled guard-hook entry (sibling of this module in
 * dist/) — what the generated settings reference. Meaningful at runtime from the
 * built package; callers writing settings should use this, never hardcode.
 */
export function guardHookScriptPath(): string {
  return fileURLToPath(new URL('./guard-hook.js', import.meta.url));
}

// POSIX device files — not real filesystem locations (writing discards the
// data, reading yields EOF or the current stream), so they can neither leak
// project data nor reach anywhere outside the target. Exempt from the
// outside-root check so ordinary redirects like `pnpm test 2>/dev/null` work.
const SAFE_DEVICE_PATH = /^\/dev\/(?:null|stdin|stdout|stderr|tty)$/i;

// Home-directory references — where credentials live; never legitimate in-flight.
// Git Bash on Windows inherits USERPROFILE, APPDATA, LOCALAPPDATA and HOMEPATH
// from the Windows environment (ap-muoadbyf-0), so Bash's `$USERPROFILE` is
// the same place as cmd's `%USERPROFILE%`. Bash names are case-sensitive, like
// TEMP_DIR_REF below; `\b` keeps a longer name like `$APPDATA_DIR` out.
const HOME_REF =
  /(?:^|[\s"'`;|&<>(=])~(?:[\\/]|$|[\s"'`;|&<>)])|\$\{?HOME\}?|\$\{?(?:USERPROFILE|APPDATA|LOCALAPPDATA|HOMEPATH)\b|%USERPROFILE%|%APPDATA%|%LOCALAPPDATA%|%HOMEPATH%/;
// The same places as PowerShell spells them (ap-muniun5g-2): `$env:X` or
// `${env:X}` for the variables above, and the automatic `$HOME`. PowerShell
// variable names are case-insensitive, so `$home` and `$Env:UserProfile`
// are the same reference; `\b` keeps a longer name like `$homepage` out.
const POWERSHELL_HOME_REF = /\$\{?(?:env:(?:USERPROFILE|APPDATA|LOCALAPPDATA|HOMEPATH)|home)\b/i;

// The system temp directory (ap-muniun5k-3): outside every target, so firing
// 606's redirect into "$TMPDIR/x" wrote a file no gate, census or audit of the
// target ever sees. Bash spells it `$TMPDIR`/`$TEMP`/`$TMP`, case-sensitively,
// so a script's own lowercase `$tmp` stays allowed. cmd's `%TEMP%`/`%TMP%` and
// PowerShell's `$env:TEMP`/`$env:TMP`/`$env:TMPDIR` are case-insensitive, like
// those shells. `\b` keeps a longer name like `$TEMPLATE` or `$TMP_FILE` out.
const TEMP_DIR_REF = /\$\{?(?:TMPDIR|TEMP|TMP)\b/;
const CASELESS_TEMP_DIR_REF = /%(?:TEMP|TMP)%|\$\{?env:(?:TMPDIR|TEMP|TMP)\b/i;

// A bare `cd` (no argument) changes to HOME — outside any target by definition.
// A newline is a command separator too (the Bash tool can send a multi-line
// script as one string), so it must count as a boundary alongside && / || / ;.
// So must a single `&` (ap-muoadbyk-1): `true & cd` backgrounds only `true`
// and runs the `cd` in this shell. One `&` alternative covers `&&` as well.
//
// The padding is HORIZONTAL whitespace only (CodeQL js/polynomial-redos,
// 2026-09-16). With a plain `\s*` the padding and the `[\r\n]` separator both
// matched a newline, so a script with many blank lines gave the engine an
// ambiguous split at every one of them and the cost grew quadratically —
// in the guard that decides whether a command may run at all. `[^\S\r\n]*`
// takes spaces and tabs and leaves newlines to the separator alternatives,
// which is what they already meant. Same matches, no overlap.
const BARE_CD = /(?:^|&|\|\||;|[\r\n])[^\S\r\n]*cd[^\S\r\n]*(?:$|&|\|\||;|[\r\n])/;

// A `Signed-off-by:` trailer typed into a commit message. `git commit -s`
// writes this line itself from the configured identity, so its presence in
// the command text means the message is asserting an authorship address of
// its own choosing — see commitSignoffDenial for why that is refused.
const HAND_TYPED_SIGNOFF = /Signed-off-by\s*:/i;

// Boundary characters that can precede a path token in shell text, and the
// characters that end one. Built as plain strings (backtick included) to stay
// readable; doubled backslashes survive the string → RegExp round-trip.
const BOUNDARY = '(?:^|[\\s"\'`;|&<>(=])';
const TOKEN_BODY = '[^\\s"\'`;|&<>)]*';
const DRIVE_PATH_RE = new RegExp(`${BOUNDARY}([A-Za-z]:[\\\\/]${TOKEN_BODY})`, 'g');
const SLASH_PATH_RE = new RegExp(`${BOUNDARY}(\\/[A-Za-z0-9_.~-]${TOKEN_BODY})`, 'g');
// UNC paths (\\host\share, //host/share) are absolute too — on native Windows
// \\localhost\c$\... reaches the ENTIRE local filesystem without ever using a
// drive-letter or single-slash form, so leaving them unextracted was a guard
// bypass. The host segment must be followed by another separator (\\host\...,
// //host/...) so a bare `//` comment marker or quoted escape text like '\n'
// never false-positives as a path; a URL's `//` sits after `:` (not a
// boundary), so it never matches either. Built as plain strings like BOUNDARY
// above — doubled backslashes survive the string → RegExp round-trip.
const UNC_HOST = '[^\\s"\'`;|&<>)\\\\/]+';
const UNC_PATH_RE = new RegExp(`${BOUNDARY}((?:\\\\\\\\|//)${UNC_HOST}[\\\\/]${TOKEN_BODY})`, 'g');

// Flags whose argument is a TEXT PATTERN (regex/glob) that grep/rg/find/sed
// filter with — the shell never opens that string as a path, so a
// slash-shaped pattern there (e.g. grep -v "/dist/") is not a filesystem
// escape, unlike the same string passed to `cat`, `cd`, or `git -C`.
const PATTERN_ONLY_FLAGS = new Set(['-v', '-e', '--include', '--exclude', '--exclude-dir']);

// …but ONLY for commands whose flags actually mean "pattern". `-v` on cat
// means show-nonprinting and its next argument IS a file path — an unscoped
// exemption would let `cat -v "/outside/secret"` slip the guard entirely.
const PATTERN_COMMANDS = new Set(['grep', 'egrep', 'fgrep', 'rg', 'sed', 'awk', 'find']);

// sed/awk take their SCRIPT as the first POSITIONAL argument far more often
// than the `-e`/flag form above — a leading `/regex/` address (e.g.
// `/^<<<<<<</,/^>>>>>>>/d`, standard idiom for stripping merge-conflict
// markers, web-mtjqs32x-m7yq1o) is completely ordinary sed syntax and is
// textually indistinguishable from a path only because it starts with `/`.
// Unlike grep's positional argument (denied by design just above — a bare
// quoted string there is a real search target, not a self-evidently-a-script
// syntax) or find's positional argument (a real directory to search), sed and
// awk have no legitimate use for a bare leading quoted argument OTHER than
// the script, so the first one is always exempt.
const SCRIPT_FIRST_ARG_COMMANDS = new Set(['sed', 'awk']);
// Only simple flags (`-i`, `-i.bak`, `-n`, `--posix`, …) may sit between the
// command word and the script — any bare word or an earlier quote there
// means this quoted argument is NOT the first positional one, so it must
// still be checked as a real path (a file argument, not the script).
const FLAGS_ONLY_RE = /^(?:\s+-{1,2}[A-Za-z][\w.-]*)*\s*$/;

/**
 * True when the quoted string at `index` is the first positional argument to
 * a `sed`/`awk` invocation — i.e. its script, not a file path. Mirrors
 * {@link precededByPatternOnlyFlag}'s command-word extraction.
 */
function isSedAwkScriptArgument(command: string, index: number): boolean {
  const before = command.slice(0, index);
  // Stryker disable next-line StringLiteral: `.split()` always yields >= 1
  // element, so `.pop()` never returns undefined — the fallback is
  // unreachable (same as precededByPatternOnlyFlag below).
  const segment = before.split(/\||&&|;/).pop() ?? '';
  // Stryker disable next-line StringLiteral: the fallback only feeds
  // `SCRIPT_FIRST_ARG_COMMANDS.has(...)` through `bin` below, and neither ''
  // nor any placeholder text is a member — unobservable, same as the `token`
  // fallback in precededByPatternOnlyFlag.
  const word = /^\s*(?:\S+=\S+\s+)*([^\s"'`]+)/.exec(segment)?.[1] ?? '';
  // Stryker disable next-line StringLiteral: `.pop()` on a `.split()` result
  // is never undefined (see `segment` above).
  const bin = word.split(/[\\/]/).pop() ?? '';
  if (!SCRIPT_FIRST_ARG_COMMANDS.has(bin.toLowerCase())) return false;
  const afterCommandWord = segment.slice(segment.lastIndexOf(word) + word.length);
  return FLAGS_ONLY_RE.test(afterCommandWord);
}

/**
 * True when the quoted string at `index` is the argument of a pattern-only
 * flag AND the pipeline segment it sits in is run by a known pattern command
 * (grep/rg/sed/…). Both conditions must hold — command-agnostic flag matching
 * is a guard bypass (`cat -v "/etc/passwd"` must stay denied).
 */
function precededByPatternOnlyFlag(command: string, index: number): boolean {
  const before = command.slice(0, index).trimEnd();
  // Stryker disable next-line StringLiteral: only reachable when `before` has
  // no trailing char the regex's `[^\s"'`]` class accepts (empty, or ending
  // in a quote/backtick) — the fallback value only feeds `PATTERN_ONLY_FLAGS.
  // has(token)` below, and neither '' nor any placeholder text is ever a
  // member, so the literal fallback text is unobservable. Provably
  // equivalent, not killable.
  const token = (/([^\s"'`]+)$/.exec(before)?.[1] ?? '').replace(/=$/, '');
  if (!PATTERN_ONLY_FLAGS.has(token)) return false;
  // The command word of the CURRENT pipeline segment (after the last |, &&, ||, ;).
  // Stryker disable next-line StringLiteral: `.split()` always returns an
  // array of length >= 1 (splitting a string that contains none of the
  // delimiters just yields the whole string as its one element), so
  // `.pop()` can never return undefined here — the fallback is dead code.
  // Provably equivalent, not killable.
  const segment = before.split(/\||&&|;/).pop() ?? '';
  // Stryker disable next-line OptionalChaining,StringLiteral: reaching this
  // line already required `token` to be an exact PATTERN_ONLY_FLAGS member
  // (line above), which means the trailing run of `before` that produced it
  // contains no `|`/`&`/`;` (those chars would have been swept into `token`
  // too, since its char class doesn't exclude them, and no flag name
  // contains one) — so `segment` (computed by splitting on those same
  // delimiters) always starts at-or-after that run, and this regex always
  // finds it: `.exec()` can never return null here, so both the optional
  // chaining and its fallback text are unobservable. Provably equivalent,
  // not killable.
  const word = /^\s*(?:\S+=\S+\s+)*([^\s"'`]+)/.exec(segment)?.[1] ?? '';
  // Stryker disable next-line StringLiteral: same reasoning as `segment`
  // above — `.split()` always yields >= 1 element, so `.pop()` never
  // returns undefined. Provably equivalent, not killable.
  const bin = word.split(/[\\/]/).pop() ?? '';
  return PATTERN_COMMANDS.has(bin.toLowerCase());
}

/** Extract candidate absolute-path tokens (quoted first, then bare). */
function extractAbsolutePaths(command: string): string[] {
  const found: string[] = [];

  // 1) Quoted segments — a quoted path may contain spaces; take it whole,
  // unless it's the argument to a pattern-only flag (see above).
  let rest = command;
  for (const m of command.matchAll(/"[^"]+"|'[^']+'/g)) {
    const q = m[0];
    rest = rest.replace(q, ' ');
    if (precededByPatternOnlyFlag(command, m.index ?? 0)) continue;
    if (isSedAwkScriptArgument(command, m.index ?? 0)) continue;
    const inner = q.slice(1, -1);
    // Third alternative: a quoted backslash-UNC path ("\\host\share\..." —
    // host segment then another separator, same shape UNC_PATH_RE requires,
    // so quoted escape text like "\\n" stays inert). The //host form already
    // enters through the /^\// test above.
    if (/^[A-Za-z]:[\\/]/.test(inner) || /^\//.test(inner) || /^\\\\[^\\/\s"']+[\\/]/.test(inner)) {
      found.push(inner);
    }
  }

  // 2) Bare drive-letter absolute paths in the unquoted remainder.
  // Stryker disable next-line StringLiteral: DRIVE_PATH_RE's capture group is
  // not optional — every match has a group 1 — so `m[1]` is never undefined
  // and the `?? ''` fallback text is unobservable. Provably equivalent, not
  // killable.
  for (const m of rest.matchAll(DRIVE_PATH_RE)) found.push(m[1] ?? '');

  // 3) Bare leading-slash paths (/etc/x, /c/Users) in the remainder.
  // Stryker disable next-line StringLiteral: same reasoning as DRIVE_PATH_RE
  // above — SLASH_PATH_RE's capture group is mandatory too, so `m[1]` is
  // never undefined here either. Provably equivalent, not killable.
  for (const m of rest.matchAll(SLASH_PATH_RE)) found.push(m[1] ?? '');

  // 4) Bare UNC paths (//host/share, \\host\share) in the remainder — see
  // UNC_PATH_RE above; norm() folds both spellings to //host/..., which can
  // never sit under a drive-letter root and is prefix-compared against a
  // UNC target root like any other path.
  // Stryker disable next-line StringLiteral: same mandatory-capture-group
  // reasoning as DRIVE_PATH_RE/SLASH_PATH_RE above — `m[1]` is never
  // undefined. Provably equivalent, not killable.
  for (const m of rest.matchAll(UNC_PATH_RE)) found.push(m[1] ?? '');

  // Stryker disable next-line MethodExpression,ConditionalExpression,EqualityOperator:
  // every push site above is a mandatory (non-optional) regex capture group
  // or a quoted-slice of length >= 1 — `m[1]` on a matched DRIVE_PATH_RE/
  // SLASH_PATH_RE result and `q.slice(1, -1)` on a `[^"]+`/`[^']+` match are
  // never empty — so this filter never actually removes anything from
  // `found`; it exists only as defense against the (also unreachable) `?? ''`
  // fallbacks above. Provably equivalent, not killable.
  return found.filter((p) => p.length > 0);
}

// Destructive git operations the SOUL "additive git only" rule forbids
// (prompt.ts: "NEVER force-push, reset --hard, rebase, or touch the main
// branch") — enforced HERE too, at the hook layer, instead of trusting the
// model to obey the prompt. Flags are matched with a preceding/following
// boundary so `-f` doesn't false-positive inside an unrelated token, and the
// short-flag patterns tolerate combined forms (`-fd`, `-Dr`). These are only
// ever tested against `rest` (checkDestructiveGit's `[, sub, rest = ''] = m`),
// which is either empty or — because `rest` is exactly whatever followed the
// greedily-matched `\S+` subcommand token — always STARTS with the whitespace
// that separated it from `sub`. A leading `^` alternative here can therefore
// never be the one that fires: plain `\s` covers every reachable case.
// BUNDLED SHORT FLAGS, MATCHED ONCE (CodeQL js/polynomial-redos, 2026-09-16).
//
// These checks used to spell "a short-flag cluster containing f" as
// `-[A-Za-z]*f[A-Za-z]*` — two unbounded character classes around the letter.
// That is ambiguous: for a token like `-ffffffff…` the engine can split the
// run at every position, so the matching cost grows with the SQUARE of the
// token length. This guard reads agent-proposed commands and decides whether
// they may run, so a crafted flag run could stall the very check standing
// between the agent and the command — a denial of service on the gate.
//
// One unambiguous match per token, then ask which letters it holds. Same
// answers, linear cost, and the intent reads as English instead of as an
// alternation. Every caller below pairs this with its own LONG-form pattern.
const SHORT_FLAG_CLUSTER_RE = /\s-([A-Za-z]+)(?=\s|$)/g;

/** True when some bundled short-flag token carries EVERY one of `letters`.
 *  Case-sensitive on purpose: `git branch -D` is not `git branch -d`. */
function hasBundledFlags(rest: string, ...letters: readonly string[]): boolean {
  for (const match of rest.matchAll(SHORT_FLAG_CLUSTER_RE)) {
    // Stryker disable next-line StringLiteral: the cluster group is not
    // optional — every match has a group 1 — so the fallback is unreachable.
    const cluster = match[1] ?? '';
    if (letters.every((letter) => cluster.includes(letter))) return true;
  }
  return false;
}

// git's own option parser accepts `-f` bundled with any other single-letter
// push flags (`git push -fd`, `-uf`, …), so a bare-`-f`-only pattern let
// exactly that bundled form sail through unmatched — the same bypass class
// `branch -D` was already hardened against. The bundled half now lives in
// hasBundledFlags(rest, 'f'); this constant keeps only the long spellings.
const FORCE_PUSH_RE = /\s(?:--force|--force-with-lease(?:=\S+)?)(?=\s|$)/;
// `git push` has a SECOND, flag-less spelling of force-push: prefixing the
// refspec itself with `+` (`git push origin +main`, `git push origin
// +feature:feature`) means "allow non-fast-forward" for that ref, identical
// in effect to --force. Only FORCE_PUSH_RE was ever tested against a `push`
// subcommand, so this sailed straight through — the same bypass shape
// PUSH_REFSPEC_DELETE_RE closed for the `:branch` empty-refspec delete form.
// The `+` must be the first character of its token (preceded by whitespace)
// so it can only be the refspec-prefix form, never a `+` occurring elsewhere
// mid-token.
const PUSH_FORCE_REFSPEC_RE = /\s\+\S/;
// `git push` deletes a remote branch two ways: the explicit `-d`/`--delete`
// flag, or the empty-refspec form `git push <remote> :<branch>` (an empty
// source ref before the colon means "push nothing", i.e. delete the
// destination). Only FORCE_PUSH_RE was ever tested against a `push`
// subcommand, so `git push origin --delete main` sailed straight through —
// the exact "delete a branch, touch main" outcome ADDITIVE_GIT_ONLY forbids,
// reachable via `push` instead of the already-guarded `branch -D`. The
// refspec form requires the colon to be the FIRST character of its token
// (preceded by whitespace, not by a source ref name) so an ordinary
// `HEAD:refs/heads/main` push — colon preceded by "D", not whitespace —
// stays unmatched. The short-flag half bundles the same way FORCE_PUSH_RE's
// did, for the same reason (`-fd`/`-df` bypassed a bare-`-d` pattern too),
// and now lives in hasBundledFlags(rest, 'd').
const PUSH_DELETE_RE = /\s--delete(?=\s|$)/;
const PUSH_REFSPEC_DELETE_RE = /\s:\S/;
const HARD_RESET_RE = /\s--hard(?=\s|$)/;
// `git commit --amend` rewrites the commit under HEAD. A lane's HEAD may
// already be synced into the flight branch — on 2026-09-24 a firing amended a
// commit the previous firing had shipped and sync-back had already merged, so
// the rewritten copy merged in beside the original: the same change twice, a
// second task's edit filed under the first task's message, and the firing
// recorded as shipping nothing. A firing makes a new commit instead.
const AMEND_RE = /\s--amend(?=\s|$)/;
// `git revert` of anything but the flight's own most recent commit is a
// history-hunting operation, not a self-correction — a specific SHA,
// `HEAD~N`/`HEAD^`, a branch/tag name, or a range (`A..B`, which reverts the
// WHOLE range in one invocation) all walk back through commits OTHER than
// the one the flight just made. This is the exact shape of the CRITICAL
// flight-safety failure in docs/debriefs/2026-09-06-red-main-revert-cascade.md:
// a live flight saw a stale red-main verdict and ran a nine-deep revert
// cascade on the primary checkout, destroying already-landed fixes (including
// a sibling's own feature and a doc slice already on origin/main) because it
// never checked whether the tip already superseded the red it was reacting
// to. Only a bare `HEAD` target (optionally with the no-argument flags below)
// is allowed — the one shape a flight's own mid-firing self-correction
// ("gate every change... or revert cleanly") ever legitimately needs, since
// the commit it might need to undo is always the one it just made. Anything
// broader is an operator verb: propose it as a board task with evidence
// instead of executing it.
const REVERT_NO_ARG_FLAG_RE = /^\s*(?:--no-edit|--edit|-n|--no-commit|-S|--signoff|-s)(?=\s|$)/;

/** Strip git-revert's no-argument flags, in any order, leaving the target ref text. */
function stripRevertFlags(rest: string): string {
  let s = rest;
  for (;;) {
    const m = REVERT_NO_ARG_FLAG_RE.exec(s);
    if (!m) return s;
    s = s.slice(m[0].length);
  }
}

/** True when a `git revert` invocation's argument text targets ONLY `HEAD` itself. */
function isSelfRevertOfHead(rest: string): boolean {
  return /^\s*HEAD\s*$/.test(stripRevertFlags(rest));
}

const REVERT_NOT_HEAD =
  'revert of anything but your own most recent commit (`HEAD`) is an operator verb — ' +
  'propose it as a board task with evidence (see docs/debriefs/2026-09-06-red-main-revert-cascade.md) ' +
  'instead of executing it; a bare `git revert HEAD` to undo the commit you just made stays allowed';
// The `D[A-Za-z]*` branch alone matches `-D`/`-Da`/`-aD`; the other two
// alternatives close a real bypass: `git branch -fd`/`-df` is git's own
// bundled short-flag form of `--force --delete`, equivalent to `-D`, but
// neither letter alone (case-sensitively) is a `D` — without the extra
// alternatives a bundled lowercase force+delete pair sailed through unmatched.
/** `git branch` force-deletes two ways: a cluster carrying `D`, or one
 *  carrying both `f` and `d` in either order (git's bundled spelling of
 *  `--force --delete`). Expressed as letter membership rather than three
 *  regex alternatives of unbounded classes — see hasBundledFlags. */
function isBranchForceDelete(rest: string): boolean {
  return hasBundledFlags(rest, 'D') || hasBundledFlags(rest, 'f', 'd');
}
const BRANCH_DELETE_LONG_RE = /\s(?:-d|--delete)(?=\s|$)/;
const BRANCH_FORCE_RE = /\s(?:-f|--force)(?=\s|$)/;
const FORCE_CLEAN_RE = /\s--force(?=\s|$)/;
const MAIN_TARGET_RE = /\smain(?=\s|$)/;

const ADDITIVE_GIT_ONLY =
  'additive git only — never force-push, reset --hard, rebase, delete a branch, touch main, or rewrite history';

// Git accepts global options BEFORE the subcommand (`git -C <path> reset
// --hard`, `git -c k=v push -f`, `git --no-pager log`, …). Naive "first token
// after git" subcommand extraction is fooled by these — `sub` would capture
// `-C` itself and none of the destructive checks below would ever fire, a
// total bypass of this guard while staying inside the target repo. Stripped
// here so the real subcommand is always what gets matched.
const GIT_GLOBAL_OPT_WITH_ARG_RE =
  /^\s*(?:-C|-c|--git-dir|--work-tree|--namespace|--super-prefix|--exec-path|--config-env)(?:=\S*|\s+\S+)/;
// The lookahead's `$` alternative only matters when the bare option is the
// very LAST thing in the string — but that means nothing follows it, so
// there is no subcommand left to mis-detect whether or not it gets stripped
// here (the outer `sub` capture in checkDestructiveGit falls through to
// "not destructive" either way). `\s` alone covers every reachable case.
const GIT_GLOBAL_OPT_BARE_RE = /^\s*(?:--[A-Za-z][\w-]*(?:=\S*)?|-[A-Za-z])(?=\s)/;

/** Strip any leading git global options, leaving `<subcommand><rest>`. */
function stripGitGlobalOptions(afterGit: string): string {
  let s = afterGit;
  for (;;) {
    const withArg = GIT_GLOBAL_OPT_WITH_ARG_RE.exec(s);
    if (withArg) {
      s = s.slice(withArg[0].length);
      continue;
    }
    const bare = GIT_GLOBAL_OPT_BARE_RE.exec(s);
    if (bare) {
      s = s.slice(bare[0].length);
      continue;
    }
    return s;
  }
}

/**
 * Splits a shell command into the segments that run as separate commands:
 * `&`, `|`, `;`, and a line break (CRLF or bare LF). A `&&` or `||` splits
 * into an empty middle segment that every consumer skips, so the single
 * characters are all the pattern needs. Shared by every per-segment check
 * below.
 *
 * A single `&` counts (ap-muoadbyk-1): `true & git push --force` runs the push
 * as a command of its own, and PowerShell's call operator `& git …` puts the
 * same character in front of a command word. The `&` of a redirect (`2>&1`,
 * `&>log`) splits too; the piece after it starts with a descriptor or a file
 * name, never a command word, and the flags before it stay in their segment.
 */
const SEGMENT_SPLIT_RE = /[&|;]|\r?\n/;

/**
 * A segment whose command word is git, capturing everything after it. The
 * Windows spelling `git.exe` runs the same program, and neither Windows nor
 * PowerShell cares about the letter case of a program name (ap-muoadbyk-1).
 * Environment assignments (`GIT_DIR=x git …`, quoted or not) and the `env`,
 * `command` and `exec` words in front still start git (THREAT-MODEL T17): a
 * prefix must not be a way past the git rules below.
 *
 * An assignment's value is read the way bash reads it, one piece at a time:
 * a "…" string (where a backslash takes the next character), a $'…' string
 * (likewise), a '…' string, a backslash with the character after it, or one
 * other character that is not white space. Each piece starts with a
 * different character (a `$` counts as plain only when no `'` follows it), so
 * there is one way to read any value. A value of `\S*` beside the quoted forms
 * read `""` two ways, and a crafted run of empty assignments then cost the
 * guard exponential time (CodeQL js/redos, 2026-12-21); a value that skipped
 * the escapes missed `A=\" git …`, which bash runs as git.
 */
const GIT_COMMAND_RE =
  /^\s*(?:(?:[A-Za-z_]\w*=(?:"(?:\\[\s\S]|[^"\\])*"|\$'(?:\\[\s\S]|[^'\\])*'|'[^']*'|\\[\s\S]|\$(?!')|[^\s"'\\$])*|env|command|exec)\s+)*git(?:\.exe)?\s([\s\S]*)/i;

/**
 * Decide whether a git invocation is one of the destructive operations the
 * SOUL forbids. Matched per pipeline segment (split on & / && / | / || / ; / newline)
 * so a flag on one command can't leak onto an unrelated earlier one.
 */
function checkDestructiveGit(command: string): ContainmentVerdict {
  for (const segment of command.split(SEGMENT_SPLIT_RE)) {
    // No trailing `$` on GIT_COMMAND_RE on purpose: `([\s\S]*)` already greedily consumes
    // to the true end of `segment` with nothing after it in the pattern to
    // backtrack for, so a `$` anchor can never change what gets captured —
    // it would be a permanently-unkillable mutant, so it is simply not
    // written. The leading `^` stays: it IS load-bearing (it is what stops
    // e.g. "echo git reset --hard" from having "git reset --hard" detected
    // starting mid-string). Same reasoning rules out `\s+` (one-or-more) in
    // favor of plain `\s` (exactly one) after "git": any whitespace beyond
    // the first just rides along inside the capture, and every consumer of
    // it (stripGitGlobalOptions's own `^\s*` branches, and the `^\s*(\S+)`
    // extraction below) strips leading whitespace again before use — so a
    // `+` here could never change `sub`/`rest`, another permanently-
    // unkillable mutant simply not written.
    const gitMatch = GIT_COMMAND_RE.exec(segment);
    if (!gitMatch) continue;
    // Stryker disable next-line Regex,StringLiteral: unlike gitMatch above,
    // BOTH anchors on this regex are redundant. Leading `^`: `\s*` already
    // skips any leading whitespace from position 0, and `(\S+)` then matches
    // the first non-whitespace run wherever it is — an unanchored search can
    // never find an earlier or different leftmost match than that, because
    // there IS no earlier possible start. Trailing `$`: same reasoning as
    // gitMatch's regex above, `([\s\S]*)` already consumes to the true end.
    // And `gitMatch[1]` is a mandatory (always-matching) capture group from
    // gitMatch above, never undefined, so the `?? ''` fallback is
    // unreachable too. Provably equivalent, not killable.
    const m = /^\s*(\S+)([\s\S]*)/.exec(stripGitGlobalOptions(gitMatch[1] ?? ''));
    if (!m) continue;
    // Stryker disable next-line StringLiteral: `m[2]` — destructured here as
    // `rest` — is `([\s\S]*)`, a mandatory capture group from the regex
    // above (always matches, possibly as an empty string) and so never
    // undefined; the `= ''` default is unreachable. Provably equivalent, not
    // killable.
    const [, sub, rest = ''] = m;
    if (
      sub === 'push' &&
      (FORCE_PUSH_RE.test(rest) || hasBundledFlags(rest, 'f') || PUSH_FORCE_REFSPEC_RE.test(rest))
    ) {
      return { allowed: false, reason: `\`git push --force\` is ${ADDITIVE_GIT_ONLY}` };
    }
    if (
      sub === 'push' &&
      (PUSH_DELETE_RE.test(rest) || hasBundledFlags(rest, 'd') || PUSH_REFSPEC_DELETE_RE.test(rest))
    ) {
      return { allowed: false, reason: `\`git push --delete\` is ${ADDITIVE_GIT_ONLY}` };
    }
    if (sub === 'reset' && HARD_RESET_RE.test(rest)) {
      return { allowed: false, reason: `\`git reset --hard\` is ${ADDITIVE_GIT_ONLY}` };
    }
    // `--help`/`-h` is exempted here (not a real revert target) so a `git
    // revert --help` invocation still falls through to checkGitHelpEscape
    // below, which reports the more specific browser-escape reason —
    // GIT_HELP_FLAG_RE is declared further down this module but this
    // function only ever RUNS after the whole module has finished loading,
    // so the forward reference is safe.
    if (sub === 'revert' && !GIT_HELP_FLAG_RE.test(rest) && !isSelfRevertOfHead(rest)) {
      return { allowed: false, reason: `\`git revert\` ${REVERT_NOT_HEAD}` };
    }
    if (sub === 'commit' && AMEND_RE.test(rest)) {
      return { allowed: false, reason: `\`git commit --amend\` is ${ADDITIVE_GIT_ONLY}` };
    }
    if (sub === 'rebase') {
      return { allowed: false, reason: `\`git rebase\` is ${ADDITIVE_GIT_ONLY}` };
    }
    if (
      sub === 'branch' &&
      (isBranchForceDelete(rest) ||
        (BRANCH_DELETE_LONG_RE.test(rest) && BRANCH_FORCE_RE.test(rest)))
    ) {
      return { allowed: false, reason: `\`git branch -D\` is ${ADDITIVE_GIT_ONLY}` };
    }
    if ((sub === 'checkout' || sub === 'switch') && MAIN_TARGET_RE.test(rest)) {
      return { allowed: false, reason: `\`git ${sub} main\` is ${ADDITIVE_GIT_ONLY}` };
    }
    if (sub === 'clean' && (FORCE_CLEAN_RE.test(rest) || hasBundledFlags(rest, 'f'))) {
      return { allowed: false, reason: `\`git clean -f\` is ${ADDITIVE_GIT_ONLY}` };
    }
    if (sub === 'filter-branch') {
      return { allowed: false, reason: `\`git filter-branch\` is ${ADDITIVE_GIT_ONLY}` };
    }
  }
  return { allowed: true, reason: null };
}

/**
 * True when a Bash command contains a real `git commit` invocation, in any
 * pipeline segment — global options before the subcommand are stripped
 * first, same as {@link checkDestructiveGit}, so `git -C . commit` is still
 * recognized. `--dry-run` never actually creates a commit, so it's exempt —
 * scanning staged files for a commit that was never going to happen would
 * only produce false warnings.
 */
export function isGitCommitCommand(command: string): boolean {
  for (const segment of command.split(SEGMENT_SPLIT_RE)) {
    const gitMatch = GIT_COMMAND_RE.exec(segment);
    if (!gitMatch) continue;
    // Stryker disable next-line Regex,StringLiteral: the same line as in
    // checkDestructiveGit, with the same reasoning — both anchors are
    // redundant and `gitMatch[1]` is a mandatory capture.
    const m = /^\s*(\S+)([\s\S]*)/.exec(stripGitGlobalOptions(gitMatch[1] ?? ''));
    if (!m) continue;
    // Stryker disable next-line StringLiteral: `m[2]` is a mandatory capture
    // (possibly empty, never undefined), so the default is unreachable.
    const [, sub, rest = ''] = m;
    if (sub === 'commit' && !/\s--dry-run(?=\s|$)/.test(rest)) return true;
  }
  return false;
}

/**
 * The reason a `git commit` must be refused for hand-writing its own
 * `Signed-off-by:` trailer, or null when there is nothing to refuse.
 *
 * `git commit -s` derives the trailer from the repo's configured identity. A
 * trailer typed into the message body instead carries whatever address the
 * message happened to name — and an agent composing that line from context
 * has no reliable way to know which of the identities it can see is the one
 * git would have used. Observed in the wild across a single flight: of five
 * `git commit` invocations, four hand-wrote the trailer, three of those named
 * the right address and one named a maintainer's personal email, which then
 * had to be scrubbed out of the branch before anything could be pushed. The
 * failure is silent (the commit-msg hook checks Conventional Commits, not
 * trailer provenance) and non-deterministic, so it survives spot-checking.
 *
 * Denying the tool call is the fix rather than a prompt instruction: the
 * agent receives this reason as the tool result and can simply re-run with
 * `-s`, and no prompt revision — hence no gated `FIRING_PROMPT_VERSION`
 * bump (`docs/MODEL-CARD.md` §2) — is needed to make it hold.
 *
 * Scans the WHOLE command rather than only the `git commit` segment on
 * purpose: the observed failures all used a heredoc message
 * (`git commit -m "$(cat <<'EOF' … EOF)"`), whose trailer line is separated
 * from the `git commit` token by the very newlines
 * {@link isGitCommitCommand} splits on — a per-segment scan would miss
 * exactly the shape that leaks. The cost is a false deny on a compound that
 * both commits and greps for the literal in one call; the reason text says
 * to split those, which is cheap next to letting a wrong address through.
 *
 * Returns the reason string rather than a {@link ContainmentVerdict} so the
 * caller has no unreachable `?? 'blocked'` fallback to suppress.
 */
export function commitSignoffDenial(command: string): string | null {
  if (!isGitCommitCommand(command)) return null;
  if (!HAND_TYPED_SIGNOFF.test(command)) return null;
  return (
    'the commit message hand-writes a `Signed-off-by:` trailer. Git derives that trailer from ' +
    'the repository identity when you pass `-s`; a hand-typed one carries whatever address the ' +
    'message names, which has published a personal email into DCO trailers before. Remove the ' +
    'line from the message and run `git commit -s` instead. If you were only reading a trailer ' +
    'rather than writing one, run that in a separate call.'
  );
}

/** The key of a `Co-authored-by:` trailer. */
const CO_AUTHOR_KEY = /co-authored-by\s*:/i;

/** A model, an AI tool or its vendor, named as a word of its own. */
const MODEL_NAME = /\b(?:claude|anthropic|openai|codex|chatgpt|gpt|gemini|copilot|cursor|aider)\b/i;

/**
 * Whether a line carries a `Co-authored-by:` trailer whose value names a
 * model, an AI tool or its vendor. A human co-author, a GitHub no-reply
 * address included, names none. Only the first key on a line is read, and
 * the rest of that line once: a single pattern that searched from every key
 * cost the guard quadratic time on a line of repeated keys (CodeQL
 * js/polynomial-redos, 2026-12-21).
 */
function namesModelCoAuthor(command: string): boolean {
  return command.split('\n').some((line) => {
    const key = CO_AUTHOR_KEY.exec(line);
    return key !== null && MODEL_NAME.test(line.slice(key.index + key[0].length));
  });
}

/**
 * The reason a `git commit` must be refused for crediting a model as a
 * co-author, or null when there is nothing to refuse. provenance.ts rule 3
 * says AUTOPILOT never writes that line; this is where it is enforced,
 * because the line a model adds on its own habit, or on an agent CLI's
 * default (Claude Code's `attribution`, which `buildFlightSettings` empties),
 * would otherwise reach history unread, as it did in over a thousand
 * commits before 2026-12-21 (docs/ATTRIBUTION.md). Scans the whole command for the same
 * reason {@link commitSignoffDenial} does: the heredoc message.
 */
export function commitCoAuthorDenial(command: string): string | null {
  if (!isGitCommitCommand(command)) return null;
  if (!namesModelCoAuthor(command)) return null;
  return (
    'the commit message carries a `Co-authored-by` trailer naming a model or an AI tool. ' +
    'AUTOPILOT never credits a model as a co-author (docs/ATTRIBUTION.md; provenance.ts rule 3): ' +
    'GitHub matches the address to an account, and several projects forbid the form. ' +
    "AUTOPILOT's own trailers already say how the work was made where the project allows them. " +
    'Remove the line and commit again.'
  );
}

// PRE-COMMIT SIBLING SCAN (SLICE-RELAY DUP 2/3, docs/EVALUATION-2026-08-20-sota.md
// lever 4; DUP 1/3 was auto-declaring an intent claim the instant a board pick
// succeeds). The FLEET digest a firing's prompt carries is built ONCE, at prompt
// build time — a long-running firing can outlive it, so by the time the agent
// actually runs `git commit` a sibling may since have declared (or landed) a
// claim on the very file about to be committed, invisible to the prompt that
// started the firing. This re-reads sibling state at the moment of the commit
// itself, via the SAME PreToolUse deny mechanism as the containment checks
// above: a denial here IS "inject a warning turn" — Claude Code hands the
// agent the deny reason as that tool call's result, and the firing gets a
// chance to reshape before ever recording the collision in history (the
// existing post-ship verify in fly.ts, readSiblingIntentClaims/
// detectIntentCollisions, stays as the backstop for whatever slips past this).
// ---------------------------------------------------------------------------

/** A sibling's standing intent claim, resolved to a comparable primary-file path. */
export interface SiblingPrimaryClaim {
  readonly branch: string;
  readonly primaryFile: string;
}

/**
 * Decide whether the files about to be committed land on a sibling's
 * standing primary-file claim. Pure — takes already-gathered staged files
 * and claims, same split as every other check in this file: the actual git/
 * filesystem read (a fresh `git worktree list` plus each sibling's
 * `.autopilot-intent`) lives in adapters/sibling-commit-scan.ts, called only
 * from the guard-hook shim.
 */
export function checkPreCommitSiblingOverlap(
  stagedFiles: readonly string[],
  siblingClaims: readonly SiblingPrimaryClaim[],
): ContainmentVerdict {
  const staged = new Set(stagedFiles.map(norm));
  for (const claim of siblingClaims) {
    if (staged.has(norm(claim.primaryFile))) {
      return {
        allowed: false,
        reason:
          `PRE-COMMIT SIBLING SCAN: ${claim.primaryFile} is claimed right now by sibling ` +
          `${claim.branch} — a fresh re-check at commit time (not just this firing's starting ` +
          'prompt) found the overlap. Do not commit this file — reshape the unit to avoid it, or ' +
          'pick different work.',
      };
    }
  }
  return { allowed: true, reason: null };
}

/** A file a sibling lane is creating right now: untracked or staged in its
 *  worktree, or committed on its lane but not yet synced to the flight. */
export interface SiblingNewFile {
  readonly branch: string;
  readonly path: string;
}

/**
 * TWO LANES NEVER CREATE THE SAME FILE (2026-09-25). Two lanes each added
 * the same Stryker config within seven minutes; the second lane's sync-back
 * hit an add/add conflict, aborted, and every later commit on that lane sat
 * stranded for a whole flight. The intent check above sees only a sibling's
 * one declared primary file, and neither lane had declared this one. A file
 * this commit ADDS that a sibling is adding too is a certain conflict, so
 * the commit is refused and the agent told whose it is.
 */
export function checkPreCommitSiblingNewFiles(
  stagedAdded: readonly string[],
  siblingNewFiles: readonly SiblingNewFile[],
): ContainmentVerdict {
  const staged = new Set(stagedAdded.map(norm));
  for (const file of siblingNewFiles) {
    if (staged.has(norm(file.path))) {
      return {
        allowed: false,
        reason:
          `PRE-COMMIT SIBLING SCAN: sibling ${file.branch} is creating ${file.path} too — two lanes ` +
          'adding the same file cannot both merge, and the second sync-back would strand this ' +
          "lane's work. Leave that file to the sibling and pick different work.",
      };
    }
  }
  return { allowed: true, reason: null };
}

// SUICIDE GUARD, BACKSTOP layer (web-msp5g6nf-owl9jp; root-caused: a firing ran
// the dashboard's own stop command live and killed the host process that was
// running it, taking the flight down too). The PRIMARY defense now lives IN
// the tool: `DashboardControl.stop()`/`restart()` (apps/dashboard/src/control/
// control.ts) refuse outright when AUTOPILOT_FLIGHT=1, which every flight's
// process tree carries — no invocation shape can slip past a check made by
// the thing that actually performs the action. This regex match on the raw
// Bash command TEXT stays as a last-resort layer: it fires before the CLI
// process even spawns (cheaper) and it's the only layer that covers a bare
// `kill`/`taskkill`/`pkill`/`killall`/`Stop-Process` of an arbitrary pid or
// name, which the env-var check can't — but text patterns are guessable and
// bypassable, so treat this as defense-in-depth, not the guarantee. Matched
// per pipeline segment like the destructive-git checks above.
const DASHBOARD_STOP_RESTART_RE =
  /dashboard[:/](?:stop|restart)\b|control[\\/]cli(?:\.[jt]s)?["']?\s+(?:stop|restart)\b|\b(?:stop|restart)-dashboard\.(?:cmd|sh)\b|\bautopilot-dashboard["']?\s+(?:stop|restart)\b/i;
// A leading `sudo` (optionally with its own flags, e.g. `-n`/`-u root`) was a
// total bypass of the START anchor below: `sudo kill 1234` never matched
// because the first word at position 0 was "sudo", not one of the kill
// words. `(?:-\S+\s+)*` absorbs any number of sudo's own flags (each
// followed by whitespace) between `sudo` and the real command, mirroring the
// same "handle the general shape, not just the one bypass sample" approach
// stripGitGlobalOptions takes for git's global options above. The optional
// `.exe` is the Windows spelling of the same program (`taskkill.exe`,
// ap-muoadbyk-1), which the word-boundary lookahead alone refused to see.
const PROCESS_KILL_RE =
  /^\s*(?:sudo\s+(?:-\S+\s+)*)?(?:taskkill|killall|pkill|kill|stop-process)(?:\.exe)?(?=[\s"'`;|&<>)]|$)/i;

const SUICIDE_GUARD =
  'SUICIDE GUARD: a prior flight killed its own dashboard host this way — this action is never legitimate from a flight';

// A quoted argument (a commit message, a grep pattern, …) is inert text, not
// something the shell executes — matching the patterns above against it would
// flag e.g. `git commit -m "explains pnpm dashboard:stop"` as if it actually
// invoked the CLI. Stripped before testing, same spirit as the absolute-path
// extraction above.
function stripQuoted(segment: string): string {
  return segment.replace(/"[^"]*"|'[^']*'/g, ' ');
}

// GIT HELP BROWSER ESCAPE (board web-mtbozqli-y0wn2i, observed 2026-08-27): a
// `git ... --help`/`-h`/`git help ...` invocation is textually harmless — it
// touches no files — but on the Windows git-for-windows install these flights
// run under, git's `help.format` default opens the local HTML docs in the
// OPERATOR'S OWN default browser, not a pager in the flight's own terminal. A
// lane ran `git revert --help` and popped a browser window on the operator's
// desktop mid-flight: a real escape of the flight's headless boundary, even
// though no file or git state was touched. An unattended flight has no
// legitimate reason to open a GUI window outside its own process tree.
// Matched per pipeline segment like the destructive-git checks above; quoted
// text (e.g. a commit message that happens to mention "--help") is stripped
// first so it can never be mistaken for a live flag.
const GIT_HELP_FLAG_RE = /(?:^|\s)(?:--help|-h)(?=\s|$)/;
const GIT_HELP_OPENS_BROWSER =
  "opens the local HTML docs in the operator's own default browser on Windows (git's `help.format` default) — a flight must never pop a GUI window on the operator's desktop";

function checkGitHelpEscape(command: string): ContainmentVerdict {
  for (const segment of command.split(SEGMENT_SPLIT_RE)) {
    const unquoted = stripQuoted(segment);
    const gitMatch = GIT_COMMAND_RE.exec(unquoted);
    if (!gitMatch) continue;
    // Stryker disable next-line StringLiteral: `gitMatch[1]` is a mandatory
    // capture, so the fallback is unreachable.
    const afterGit = gitMatch[1] ?? '';
    // Stryker disable next-line Regex,StringLiteral: `\s*` already runs from
    // position 0 and `\S+` then takes the first word wherever it is, so the
    // `^` anchor changes nothing; and the '' fallback (an all-whitespace
    // remainder) only ever feeds `=== 'help'`, which no placeholder passes.
    const sub = /^\s*(\S+)/.exec(stripGitGlobalOptions(afterGit))?.[1] ?? '';
    if (sub === 'help' || GIT_HELP_FLAG_RE.test(afterGit)) {
      return { allowed: false, reason: `\`git help\` ${GIT_HELP_OPENS_BROWSER}` };
    }
  }
  return { allowed: true, reason: null };
}

// ---------------------------------------------------------------------------
// SHARED GIT STATE (THREAT-MODEL T17). A lane worktree shares its repository's
// .git folder with the operator's checkout. The config there, and the user's
// ~/.gitconfig, can name programs git runs later (core.hooksPath,
// core.fsmonitor, a `!` alias, a pager, an editor, a filter or diff driver),
// and the hooks folder holds programs git runs on commit, checkout and merge.
// What a firing writes there runs again in a git command started after the
// session, outside this guard. So a firing reads git config and never writes
// it, and never reaches into a .git folder. Textual, like everything here: a
// script can still write those files, which is why the flight also watches
// them (git-state-watch.ts) and the engine's own git runs with hooks and
// fsmonitor off (git-pins.ts).
// ---------------------------------------------------------------------------

/**
 * The long flags that make `git config` write. git takes any unambiguous
 * start of a long option (`--unset-a`, `--ed`), so each counts from its
 * first two letters on.
 */
const GIT_CONFIG_WRITE_LONG_FLAGS = [
  '--add',
  '--unset',
  '--unset-all',
  '--replace-all',
  '--rename-section',
  '--remove-section',
  '--edit',
];
/** True for a flag that makes `git config` write, abbreviated or not. */
function isGitConfigWriteFlag(word: string): boolean {
  if (word === '-e') return true;
  return word.length >= 4 && GIT_CONFIG_WRITE_LONG_FLAGS.some((flag) => flag.startsWith(word));
}
/**
 * A shell redirection, which is not a word git sees: `2>/dev/null`, `>out`,
 * and `2>` whose target is the next word (or `&1`, which the segment split
 * already took away).
 */
const REDIRECTION = /^\d*[<>]/;
const REDIRECTION_ALONE = /^\d*[<>]+$/;
/** Flags that make it only read. */
const GIT_CONFIG_READ_FLAG =
  /^(?:--get|--get-all|--get-regexp|--get-urlmatch|--get-color|--get-colorbool|-l|--list)$/;
/** Options whose value is the next word. */
const GIT_CONFIG_VALUE_OPTION = /^(?:-f|--file|--blob|--type|--default|--comment|--value)$/;
/** The subcommands of the newer syntax, and the two of them that only read. */
const GIT_CONFIG_SUBCOMMANDS = new Set([
  'get',
  'list',
  'set',
  'unset',
  'rename-section',
  'remove-section',
  'edit',
]);
const GIT_CONFIG_READ_SUBCOMMANDS = new Set(['get', 'list']);

const GIT_CONFIG_WRITE_REASON =
  'git config writes are refused (THREAT-MODEL T17): a lane shares its .git/config with ' +
  "the operator's checkout and git also reads ~/.gitconfig, so a value written there " +
  '(core.hooksPath, core.fsmonitor, an alias, a pager, a filter) runs again in a git ' +
  'command started after this session, outside this guard. Read config with ' +
  '`git config --get <key>` or `git config --list`';

/**
 * True when the words after `git config` only read. A write flag decides
 * first, then a subcommand of the newer syntax, then a read flag; otherwise
 * the legacy form reads with one name and writes with a name and a value.
 * Every word after `--` is a name or a value, whatever it starts with. A
 * redirection is the shell's, not a name: `git config user.name 2>/dev/null`
 * only reads.
 */
function gitConfigOnlyReads(rest: string): boolean {
  // Stryker disable next-line Regex: splitting on one white-space character
  // leaves an empty word inside each longer run, and the filter drops it, so
  // the words come out the same.
  const words = rest.split(/\s+/).filter((word) => word.length > 0);
  if (words.some(isGitConfigWriteFlag)) return false;
  const positional: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i] as string;
    if (word === '--') {
      positional.push(...words.slice(i + 1));
      break;
    }
    if (REDIRECTION.test(word)) {
      if (REDIRECTION_ALONE.test(word)) i++;
      continue;
    }
    if (GIT_CONFIG_VALUE_OPTION.test(word)) {
      i++;
      continue;
    }
    if (!word.startsWith('-')) positional.push(word);
  }
  const first = positional[0];
  // Stryker disable next-line ConditionalExpression: narrows `first` for
  // TypeScript; at runtime `Set.has(undefined)` is already false.
  if (first !== undefined && GIT_CONFIG_SUBCOMMANDS.has(first)) {
    return GIT_CONFIG_READ_SUBCOMMANDS.has(first);
  }
  if (words.some((word) => GIT_CONFIG_READ_FLAG.test(word))) return true;
  return positional.length <= 1;
}

/** Refuses any `git config` that would write, in either syntax, behind any prefix. */
function checkGitConfigWrite(command: string): ContainmentVerdict {
  for (const segment of command.split(SEGMENT_SPLIT_RE)) {
    const gitMatch = GIT_COMMAND_RE.exec(segment);
    if (!gitMatch) continue;
    // Stryker disable next-line Regex,StringLiteral: the same line as in
    // isGitCommitCommand, with the same reasoning — both anchors are
    // redundant and `gitMatch[1]` is a mandatory capture.
    const m = /^\s*(\S+)([\s\S]*)/.exec(stripGitGlobalOptions(gitMatch[1] ?? ''));
    if (!m) continue;
    // Stryker disable next-line StringLiteral: `m[2]` is a mandatory capture
    // (possibly empty, never undefined), so the default is unreachable.
    const [, sub, rest = ''] = m;
    if (sub === 'config' && !gitConfigOnlyReads(rest)) {
      return { allowed: false, reason: GIT_CONFIG_WRITE_REASON };
    }
  }
  return { allowed: true, reason: null };
}

/**
 * `.git/` or `.git\` at the start of a path word, in shell text, in any letter
 * case: Windows and macOS read `.GIT\hooks` as the same folder.
 */
const GIT_FOLDER_IN_COMMAND = /(?:^|[\s"'`=:;|&<>(\\/])\.git[\\/]/i;
/** A `.git` path component, in a file tool's path field, in any letter case. */
const GIT_FOLDER_IN_PATH = /(?:^|[\\/])\.git(?:[\\/]|$)/i;
const GIT_FOLDER_REASON =
  "the command reaches into a .git folder, whose config and hooks are shared with the operator's " +
  'checkout and run outside this guard (THREAT-MODEL T17); use git commands, not its files. ' +
  'To leave it out of a search, name it without a slash: `-not -name .git`, `--exclude-dir=.git`';

/**
 * Husky's generated hooks folder, which core.hooksPath names where husky is
 * installed: git runs the files in `.husky/_` on commit, checkout and merge.
 * It is not tracked, so neither watch reads it (a dependency install remakes
 * it mid-flight); a firing never writes there.
 */
const HUSKY_HOOKS_IN_COMMAND = /(?:^|[\s"'`=:;|&<>(\\/])\.husky[\\/]_[\\/]/i;
const HUSKY_HOOKS_IN_PATH = /(?:^|[\\/])\.husky[\\/]_(?:[\\/]|$)/i;
const HUSKY_HOOKS_REASON =
  'the command reaches into .husky/_, the folder git runs hooks from where husky is installed: ' +
  'a file written there runs in a later git command, outside this guard (THREAT-MODEL T17); ' +
  'change the tracked hooks in .husky/ instead';

function checkProcessControl(command: string): ContainmentVerdict {
  // Split on a bare LF too (`\r?\n`), matching checkDestructiveGit: on
  // macOS/Linux/WSL2 a multi-line command uses plain `\n`, and PROCESS_KILL_RE
  // is `^`-anchored — without splitting the LF, a later-line `kill`/`pkill`
  // sits mid-string, never matches, and the SUICIDE GUARD is bypassed.
  for (const segment of command.split(SEGMENT_SPLIT_RE)) {
    const unquoted = stripQuoted(segment);
    if (PROCESS_KILL_RE.test(unquoted)) {
      return {
        allowed: false,
        reason: `process-kill commands (kill/taskkill/pkill/killall/Stop-Process) are denied — ${SUICIDE_GUARD}`,
      };
    }
    if (DASHBOARD_STOP_RESTART_RE.test(unquoted)) {
      return {
        allowed: false,
        reason: `stopping or restarting the dashboard from a flight is denied — ${SUICIDE_GUARD}`,
      };
    }
  }
  return { allowed: true, reason: null };
}

// The system temp directory reached WITHOUT spelling it (ap-munlrqtg-0, the
// follow-up to TEMP_DIR_REF above): Bash's `mktemp` with no directory falls
// back to $TMPDIR or /tmp, PowerShell's `New-TemporaryFile` always writes to
// $env:TEMP, and .NET's `[IO.Path]::GetTempPath()`/`GetTempFileName()` hand
// back (or create a file in) the same place.
const POWERSHELL_TEMP_CREATOR = /New-TemporaryFile|::GetTemp(?:Path|FileName)/i;
// `mktemp` in command position — a segment start, `$(`, a backtick or `(` —
// after any `NAME=value` prefixes (group 1); its arguments (group 2) run to
// the end of the substitution. A prefix value stops at `(` and backtick, the
// characters the `$(`, backtick and `(` starts end in, so no start rescans past
// the next one (the polynomial-backtracking shape CodeQL flagged in BARE_CD).
const MKTEMP_CALL =
  /(?:^|\$\(|`|\()\s*((?:[A-Za-z_]\w*=[^\s(`]*\s+)*)mktemp(?=[\s)`<>]|$)([^)`]*)/g;
// Neither says where the file goes: a redirection and its target
// (`2>/dev/null`, `> out`, `>&2`), and `--suffix`'s value. A file-descriptor
// digit run is only tried after whitespace, for the same linear-time reason.
const MKTEMP_IGNORED_ARGS = /(?:^|\s)\d*[<>]+\s*\S*|[<>]+\s*\S*|--suffix(?:=|\s+)\S*/g;
const TMPDIR_PREFIX = /(?:^|\s)TMPDIR=\S/;
const MKTEMP_TMPDIR_FLAG = /^--tmpdir(?:=(.*))?$/;
const SHORT_FLAG_CLUSTER = /^-[^-]/;
const MKTEMP_TEMPLATE = /^[^-]/;
const WHITESPACE_RUN = /\s+/;
// Quoted text is inert — a commit message or grep pattern that merely names
// these commands — so it becomes one placeholder word (still an argument, so a
// quoted template counts as one). The exception is a double-quoted `$(…)`,
// which Bash and PowerShell both still run: `d="$(mktemp -d)"` is the
// idiomatic spelling of the very call this check exists for.
const QUOTED_TEXT = /'[^']*'|"[^"]*"/g;
const LIVE_DOUBLE_QUOTED = /^"[^"]*\$\(/;

const TEMP_CREATOR_REASON =
  'the command writes to the system temp directory without naming it (a bare `mktemp`, ' +
  '`New-TemporaryFile`, `[IO.Path]::GetTempPath()`), outside the target — keep scratch files ' +
  'in the git-ignored .tmp-autopilot/ instead, e.g. `mktemp -p .tmp-autopilot`';

function keepLiveSubstitutions(segment: string): string {
  return segment.replace(QUOTED_TEXT, (quoted) => (LIVE_DOUBLE_QUOTED.test(quoted) ? quoted : 'Q'));
}

/**
 * Whether one `mktemp` call names where its file goes: a non-empty `TMPDIR=`
 * prefix, `-p DIR` (alone or in a flag cluster like `-dp`), `--tmpdir=DIR`, or
 * a template that `-t`/a bare `--tmpdir` does not re-root under the temp dir.
 */
function mktempNamesItsDirectory(prefix: string, rawArgs: string): boolean {
  if (TMPDIR_PREFIX.test(prefix)) return true;
  let hasTemplate = false;
  let underTmpdir = false;
  for (const arg of rawArgs.replace(MKTEMP_IGNORED_ARGS, '').split(WHITESPACE_RUN)) {
    const tmpdir = MKTEMP_TMPDIR_FLAG.exec(arg);
    if (tmpdir) {
      if (tmpdir[1]) return true;
      underTmpdir = true;
    } else if (SHORT_FLAG_CLUSTER.test(arg)) {
      if (arg.includes('p')) return true;
      if (arg.includes('t')) underTmpdir = true;
    } else if (MKTEMP_TEMPLATE.test(arg)) {
      hasTemplate = true;
    }
  }
  return hasTemplate && !underTmpdir;
}

function createsSystemTempFile(command: string): boolean {
  for (const segment of command.split(SEGMENT_SPLIT_RE)) {
    const live = keepLiveSubstitutions(segment);
    if (POWERSHELL_TEMP_CREATOR.test(live)) return true;
    // Both groups always participate in a MKTEMP_CALL match (each may be
    // empty), so the '' fallbacks are unreachable.
    // Stryker disable next-line StringLiteral
    for (const [, prefix = '', args = ''] of live.matchAll(MKTEMP_CALL)) {
      if (!mktempNamesItsDirectory(prefix, args)) return true;
    }
  }
  return false;
}

/**
 * Decide whether one Bash or PowerShell command stays inside the target repo. Pure text
 * analysis — no filesystem access — so it is deterministic and fast enough to
 * run on every command.
 */
export function checkCommandContainment(
  command: string,
  targetRoot: string,
  folder: string = targetRoot,
  // Stryker disable next-line StringLiteral: equivalent. A dialect is only ever
  // compared with 'powershell'.
  dialect: Dialect = 'bash',
): ContainmentVerdict {
  const gitVerdict = checkDestructiveGit(command);
  if (!gitVerdict.allowed) return gitVerdict;
  const gitConfigVerdict = checkGitConfigWrite(command);
  if (!gitConfigVerdict.allowed) return gitConfigVerdict;
  if (GIT_FOLDER_IN_COMMAND.test(command)) return { allowed: false, reason: GIT_FOLDER_REASON };
  if (HUSKY_HOOKS_IN_COMMAND.test(command)) return { allowed: false, reason: HUSKY_HOOKS_REASON };
  const gitHelpVerdict = checkGitHelpEscape(command);
  if (!gitHelpVerdict.allowed) return gitHelpVerdict;
  const processVerdict = checkProcessControl(command);
  if (!processVerdict.allowed) return processVerdict;
  if (HOME_REF.test(command) || POWERSHELL_HOME_REF.test(command)) {
    return {
      allowed: false,
      reason: 'the command references the home directory (credentials live there)',
    };
  }
  if (TEMP_DIR_REF.test(command) || CASELESS_TEMP_DIR_REF.test(command)) {
    return {
      allowed: false,
      reason:
        'the command references the system temp directory, outside the target — keep scratch ' +
        'files in the git-ignored .tmp-autopilot/ instead',
    };
  }
  if (createsSystemTempFile(command)) {
    return { allowed: false, reason: TEMP_CREATOR_REASON };
  }
  if (BARE_CD.test(command)) {
    return { allowed: false, reason: 'a bare `cd` changes to HOME, outside the target' };
  }
  for (const token of extractAbsolutePaths(command)) {
    if (SAFE_DEVICE_PATH.test(token)) continue;
    if (!isUnderRoot(token, targetRoot)) {
      return {
        allowed: false,
        reason: `absolute path outside the target repo: ${token} (target: ${targetRoot})`,
      };
    }
  }
  const climbs = climbingPathOutside(command, targetRoot, folder, dialect);
  if (climbs !== null) {
    return {
      allowed: false,
      reason:
        `${climbs} leads outside the target repo (target: ${targetRoot}) — keep scratch ` +
        'files in the git-ignored .tmp-autopilot/ instead',
    };
  }
  return { allowed: true, reason: null };
}

// ---------------------------------------------------------------------------
// READ HYGIENE (SOTA-MAP B7): generated, vendored, and build-output paths are
// context poison — one Read of a bundled artifact burns tens of thousands of
// cache-read tokens for zero signal (measured: cacheRead is ~55% of firing
// cost). Deterministic tier-1 denial, with a reason that redirects the agent
// to the source it actually needs.
// ---------------------------------------------------------------------------

const WASTE_SEGMENT = /(?:^|\/)(dist|coverage|node_modules|\.git)(?:\/|$)/;

/** True when a path (or glob pattern) clearly targets generated/vendored output. */
function isWastedReadTarget(p: string): boolean {
  return WASTE_SEGMENT.test(norm(gitBashToDrive(p)));
}

/**
 * Decide whether one Read/Grep/Glob call targets generated or vendored output.
 * Checks the explicit path fields and the Glob pattern — pure text, fail-open
 * on anything ambiguous (the goal is saving context, not blocking work).
 */
export function checkReadHygiene(
  toolInput: { readonly file_path?: unknown; readonly path?: unknown; readonly pattern?: unknown },
  isGlob: boolean,
): ContainmentVerdict {
  // Stryker disable next-line ArrayDeclaration: Stryker's seeded placeholder
  // ("Stryker was here") never matches WASTE_SEGMENT (no dist/coverage/
  // node_modules/.git segment), so appending it changes the loop's iteration
  // count but never its output — every possible input still evaluates to the
  // same allowed/denied verdict. Provably equivalent, not killable.
  const candidates: string[] = [];
  if (typeof toolInput.file_path === 'string') candidates.push(toolInput.file_path);
  if (typeof toolInput.path === 'string') candidates.push(toolInput.path);
  // A Glob PATTERN names paths ("dist/**", "**/node_modules/**"); a Grep
  // pattern is content regex — never a path — so only Glob patterns count.
  if (isGlob && typeof toolInput.pattern === 'string') candidates.push(toolInput.pattern);
  for (const c of candidates) {
    if (isWastedReadTarget(c)) {
      return {
        allowed: false,
        reason: `generated/vendored path (${c}) — read the SOURCE instead; build output, coverage, node_modules and .git carry no signal worth their tokens`,
      };
    }
  }
  return { allowed: true, reason: null };
}

// ---------------------------------------------------------------------------
// WEBFETCH SSRF GUARD (THREAT-MODEL.md T6): WebFetch reaches the open
// internet — including this machine's own loopback interface, where the
// dashboard's own API listens (T8: "any local process reaching localhost at
// the dashboard port has the same access an operator does") and, on a cloud
// VM, the instance-metadata endpoint (169.254.169.254) that leaks
// provisioning credentials. Two layers judge the same well-known SSRF target
// shapes: `checkWebFetchTarget` below is pure URL-literal analysis, same
// honest scope as the rest of this file (zero I/O); `checkWebFetchDnsRebinding`
// further down actually resolves the hostname, closing the case where a
// hostname NAMES no private address but resolves to one. Neither closes a
// true TOCTOU DNS-rebinding attack (a second, independent lookup performed
// by Claude Code's own WebFetch fetch, moments after this guard's check,
// returning a different address) — this guard cannot pin the resolved IP for
// that downstream request, since it isn't the one making it. The detection
// audit remains the backstop for that residual class, same as the Bash guard
// above.
// ---------------------------------------------------------------------------

const LOOPBACK_HOST_RE = /^(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])$/i;
const PRIVATE_IPV4_RE =
  /^(?:10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|192\.168(?:\.\d{1,3}){2}|169\.254(?:\.\d{1,3}){2})$/;
const PRIVATE_IPV6_RE = /^\[(?:f[cd][0-9a-f]{2}:|fe80:)/i;

/**
 * An IPv4-mapped IPv6 literal (`::ffff:a.b.c.d`), bracketed or not, in either
 * the dotted-quad form or the compressed hex form `new URL(...).hostname`
 * actually normalizes it to (e.g. `[::ffff:127.0.0.1]` becomes
 * `[::ffff:7f00:1]`) — neither shape matches `PRIVATE_IPV4_RE`/`PRIVATE_IPV6_RE`
 * on its own, which otherwise lets this well-known SSRF-filter-bypass shape
 * sail through as "public" (THREAT-MODEL.md T6).
 */
const IPV4_MAPPED_IPV6_RE =
  /^\[?::ffff:(?:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})|([0-9a-f]{1,4}):([0-9a-f]{1,4}))\]?$/i;

/** Decodes an IPv4-mapped IPv6 literal to its plain dotted-quad form, or null when `host` isn't one. */
function ipv4MappedToDotted(host: string): string | null {
  const match = IPV4_MAPPED_IPV6_RE.exec(host);
  if (match === null) return null;
  if (match[1] !== undefined) return match[1];
  const hi = match[2]!.padStart(4, '0');
  const lo = match[3]!.padStart(4, '0');
  return [hi.slice(0, 2), hi.slice(2, 4), lo.slice(0, 2), lo.slice(2, 4)]
    .map((byte) => parseInt(byte, 16))
    .join('.');
}

/**
 * Whether a hostname (or a DNS-resolved address, bracketed if IPv6) is
 * loopback, an RFC 1918 private range, or link-local — shared by the
 * URL-literal check below and `checkWebFetchDnsRebinding`'s resolved-address
 * check, so both judge the exact same address space.
 */
function isLoopbackOrPrivateHost(host: string): boolean {
  if (LOOPBACK_HOST_RE.test(host) || PRIVATE_IPV4_RE.test(host) || PRIVATE_IPV6_RE.test(host)) {
    return true;
  }
  const mapped = ipv4MappedToDotted(host);
  // Stryker disable next-line ConditionalExpression: `.test(null)` tests the string "null", which neither pattern accepts, so the guard narrows the type and never changes the verdict.
  if (mapped === null) return false;
  return LOOPBACK_HOST_RE.test(mapped) || PRIVATE_IPV4_RE.test(mapped);
}

/** `new URL(url)`, or null when the text is not a URL at all. */
function parseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/**
 * Decide whether a WebFetch URL targets a loopback, private, or link-local
 * address. Fails open on an unparsable URL — the fetch itself will reject a
 * malformed target; this guard's job is judging real targets, not validating
 * syntax.
 */
export function checkWebFetchTarget(url: string): ContainmentVerdict {
  const parsed = parseUrl(url);
  if (parsed === null) return { allowed: true, reason: null };
  if (isLoopbackOrPrivateHost(parsed.hostname)) {
    return {
      allowed: false,
      reason:
        `WebFetch target ${url} is a loopback/private-network address — never a legitimate ` +
        "flight target (the dashboard's own API and the local network are outside the flight's remit)",
    };
  }
  return { allowed: true, reason: null };
}

/** One DNS-resolved address for a WebFetch hostname — `family` mirrors `dns.promises.lookup`'s own result shape so guard-hook.ts can pass the real resolver in directly, no adapter needed. */
export interface ResolvedAddress {
  readonly address: string;
  readonly family: number;
}

/** Resolves a hostname to its real addresses — injected so this stays unit-testable without a real DNS dependency; guard-hook.ts is the only real caller, wiring `dns.promises.lookup`. */
export type DnsResolver = (hostname: string) => Promise<readonly ResolvedAddress[]>;

/**
 * Narrows the DNS-rebinding gap `checkWebFetchTarget` leaves open on purpose
 * (THREAT-MODEL.md T6): a hostname that resolves to a loopback/private/
 * link-local address names no such address itself, so it sails past the
 * literal check above. Judging that needs real I/O, so — unlike the rest of
 * this file — this check is async and lives behind an injected resolver;
 * `guard-hook.ts` is the only real caller, using the real `dns.promises.lookup`
 * at the moment of the tool call. Honest scope: this closes the "hostname
 * simply resolves to a private address" case, not a true TOCTOU rebinding
 * attack — a target with a zero-TTL DNS record could still answer with a
 * public address here and a private one moments later when Claude Code's own
 * WebFetch implementation performs its OWN, independent lookup to actually
 * fetch; this guard has no way to pin that downstream request to the address
 * it resolved. Fails open on an unparsable URL or a DNS resolution error
 * (NXDOMAIN, timeout): neither is evidence the target is local, and the
 * detection audit remains the backstop for whatever this can't observe.
 */
export async function checkWebFetchDnsRebinding(
  url: string,
  resolveAddresses: DnsResolver,
): Promise<ContainmentVerdict> {
  const parsed = parseUrl(url);
  if (parsed === null) return { allowed: true, reason: null };
  const { hostname } = parsed;
  let addresses: readonly ResolvedAddress[];
  try {
    addresses = await resolveAddresses(hostname);
  } catch {
    return { allowed: true, reason: null };
  }
  const bad = addresses.find(({ address, family }) =>
    isLoopbackOrPrivateHost(family === 6 ? `[${address}]` : address),
  );
  if (bad === undefined) return { allowed: true, reason: null };
  return {
    allowed: false,
    reason:
      `WebFetch target ${url} resolves to ${bad.address}, a loopback/private-network address — ` +
      'DNS rebinding to a local/internal target is never a legitimate flight fetch',
  };
}

interface HookInput {
  readonly tool_name?: unknown;
  /** The folder the session stands in; a `cd` of an earlier call moved it. */
  readonly cwd?: unknown;
  readonly tool_input?: {
    readonly command?: unknown;
    readonly file_path?: unknown;
    readonly path?: unknown;
    readonly pattern?: unknown;
    readonly notebook_path?: unknown;
    readonly url?: unknown;
  };
}

/** The official PreToolUse deny JSON, given a human-readable reason — shared
 *  by every check in this file plus the pre-commit sibling scan below, which
 *  runs OUTSIDE evaluateHookInput (it needs a fresh git read, not just the
 *  raw payload text) but must print the identical decision shape. */
export function buildDenyDecision(reason: string): string {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  });
}

/**
 * The tools whose `command` is shell text the guard judges. PowerShell joined
 * Bash on 2026-09-30 (ap-muniun5g-2): the flight never grants it, but a
 * user-level allowlist can, and its commands then ran with no guard at all.
 */
function isShellTool(toolName: unknown): boolean {
  return toolName === 'Bash' || toolName === 'PowerShell';
}

/**
 * Pull the shell command string out of a raw Bash or PowerShell PreToolUse
 * payload, or null for any other tool call or malformed JSON. Exposed so the
 * pre-commit sibling scan (guard-hook.ts) — which only needs to recognize a
 * `git commit` invocation — doesn't duplicate evaluateHookInput's own parsing.
 */
export function extractBashCommand(raw: string): string | null {
  let input: HookInput;
  try {
    input = JSON.parse(raw) as HookInput;
  } catch {
    return null;
  }
  if (!isShellTool(input.tool_name)) return null;
  const command = input.tool_input?.command;
  return typeof command === 'string' ? command : null;
}

/**
 * Pull the WebFetch URL out of a raw PreToolUse payload, or null for any
 * non-WebFetch tool call, malformed JSON, or a missing/non-string `url`.
 * Exposed so `guard-hook.ts` can run the DNS-rebinding check (which needs
 * real I/O, so it can't live inside the pure `evaluateHookInput`) without
 * re-deriving this same parsing.
 */
export function extractWebFetchUrl(raw: string): string | null {
  let input: HookInput;
  try {
    input = JSON.parse(raw) as HookInput;
  } catch {
    return null;
  }
  if (input.tool_name !== 'WebFetch') return null;
  const url = input.tool_input?.url;
  return typeof url === 'string' ? url : null;
}

/**
 * Evaluate one PreToolUse hook payload (the JSON Claude Code pipes to stdin).
 * Returns the official deny JSON to print, or null for "no decision" (normal
 * permission flow continues). Malformed input fails OPEN — a wedged parser must
 * not brick every command; the detection audit remains the backstop.
 */
export function evaluateHookInput(raw: string, targetRoot: string): string | null {
  let input: HookInput;
  try {
    input = JSON.parse(raw) as HookInput;
  } catch {
    return null;
  }
  const deny = buildDenyDecision;
  const folder = workingFolder(input.cwd, targetRoot);

  // Read/Grep/Glob/Write/Edit/NotebookEdit: containment first (these tools
  // were never path-guarded — only Bash was — so `Read /etc/passwd` or
  // `Edit /etc/passwd` sailed past the Bash guard), then read hygiene (B7) on
  // generated/vendored output for the read-only trio (Write/Edit/NotebookEdit
  // have no analogous waste concern). NotebookEdit is disallowed by default
  // (config.ts DEFAULT_DISALLOWED_TOOLS) — this is defense-in-depth against
  // config drift, closing the same class of hole for its `notebook_path`
  // field before it can ever be relied on.
  if (
    input.tool_name === 'Read' ||
    input.tool_name === 'Grep' ||
    input.tool_name === 'Glob' ||
    input.tool_name === 'Write' ||
    input.tool_name === 'Edit' ||
    input.tool_name === 'NotebookEdit'
  ) {
    const ti = input.tool_input ?? {};
    const writes =
      input.tool_name === 'Write' ||
      input.tool_name === 'Edit' ||
      input.tool_name === 'NotebookEdit';
    for (const field of [ti.file_path, ti.path, ti.notebook_path]) {
      if (typeof field !== 'string') continue;
      // Before the absolute-path test: a relative path reaches a sibling
      // checkout's .git folder just as well (THREAT-MODEL T17).
      if (writes && GIT_FOLDER_IN_PATH.test(field)) {
        return deny(
          `CONTAINMENT: this flight is confined to ${targetRoot} — ${input.tool_name} into a ` +
            `.git folder: ${field}. Its config and hooks are shared with the operator's checkout ` +
            'and run outside this guard (THREAT-MODEL T17); change the repository with git commands.',
        );
      }
      if (writes && HUSKY_HOOKS_IN_PATH.test(field)) {
        return deny(
          `CONTAINMENT: this flight is confined to ${targetRoot} — ${input.tool_name} into ` +
            `.husky/_, the folder git runs hooks from where husky is installed: ${field}. A file ` +
            'there runs in a later git command, outside this guard (THREAT-MODEL T17); change the ' +
            'tracked hooks in .husky/ instead.',
        );
      }
      // A file-tool path field is a literal filesystem path (no shell-escape
      // ambiguity), so a bare leading \\ IS a UNC path — no host-then-
      // separator shape check needed here, unlike the Bash-text extraction.
      if (SAFE_DEVICE_PATH.test(field)) continue;
      if (leavesRoot(field, targetRoot, folder)) {
        return deny(
          `CONTAINMENT: this flight is confined to ${targetRoot} — ${input.tool_name} of a path ` +
            `outside the target repo: ${field}. Work only inside the target repository.`,
        );
      }
    }
    // A Glob pattern is a path of its own: `../*`, or a full one.
    if (input.tool_name === 'Glob' && typeof ti.pattern === 'string') {
      const from = workingFolder(ti.path, targetRoot, folder);
      if (leavesRoot(ti.pattern, targetRoot, from)) {
        return deny(
          `CONTAINMENT: this flight is confined to ${targetRoot} — Glob of a pattern outside the ` +
            `target repo: ${ti.pattern}. Work only inside the target repository.`,
        );
      }
    }
    if (input.tool_name === 'Read' || input.tool_name === 'Grep' || input.tool_name === 'Glob') {
      const verdict = checkReadHygiene(ti, input.tool_name === 'Glob');
      if (verdict.allowed) return null;
      return deny(
        // Stryker disable next-line StringLiteral: checkReadHygiene's only
        // `allowed: false` return site always sets an explicit non-null
        // `reason` string — having just failed the `verdict.allowed` check
        // above, `verdict.reason` can never be null here, so the
        // `?? 'blocked'` fallback is unreachable. Provably equivalent, not
        // killable.
        `READ HYGIENE: ${verdict.reason ?? 'blocked'}. Consult the repo source or official docs.`,
      );
    }
    return null;
  }

  if (input.tool_name === 'WebFetch') {
    const url = input.tool_input?.url;
    if (typeof url !== 'string') return null;
    const verdict = checkWebFetchTarget(url);
    if (verdict.allowed) return null;
    return deny(
      // Stryker disable next-line StringLiteral: checkWebFetchTarget's only
      // `allowed: false` return site always sets an explicit non-null
      // `reason` string — having just failed the `verdict.allowed` check
      // above, `verdict.reason` can never be null here, so the
      // `?? 'blocked'` fallback is unreachable. Provably equivalent, not
      // killable.
      `SSRF GUARD: ${verdict.reason ?? 'blocked'}.`,
    );
  }

  if (!isShellTool(input.tool_name)) return null;
  const command = input.tool_input?.command;
  if (typeof command !== 'string') return null;

  // Trailer provenance before containment: a hand-typed `Signed-off-by:` is
  // not a containment breach, so it needs its own prefix and its own reason
  // rather than being folded into the CONTAINMENT message below.
  const signoffReason = commitSignoffDenial(command);
  if (signoffReason !== null) return deny(`DCO TRAILER: ${signoffReason}`);
  const coAuthorReason = commitCoAuthorDenial(command);
  if (coAuthorReason !== null) return deny(`AI CO-AUTHOR: ${coAuthorReason}`);

  // Stryker disable next-line StringLiteral: equivalent for 'bash', which is only
  // ever compared with 'powershell'; the PowerShell tests hold the other two.
  const dialect = input.tool_name === 'PowerShell' ? 'powershell' : 'bash';
  const verdict = checkCommandContainment(command, targetRoot, folder, dialect);
  if (verdict.allowed) {
    const outboundReason = outboundDenial(command, dialect);
    return outboundReason === null ? null : deny(`OUTBOUND: ${outboundReason}`);
  }

  return deny(
    // Stryker disable next-line StringLiteral: every `allowed: false` return
    // site inside checkCommandContainment (via checkDestructiveGit,
    // checkProcessControl, or its own HOME_REF/BARE_CD/absolute-path checks)
    // sets an explicit non-null `reason` string — having just failed the
    // `verdict.allowed` check above, `verdict.reason` can never be null
    // here, so the `?? 'blocked'` fallback is unreachable. Provably
    // equivalent, not killable.
    `CONTAINMENT: this flight is confined to ${targetRoot} — ${verdict.reason ?? 'blocked'}. ` +
      'Work only inside the target repository.',
  );
}

/** The two permission lists that restrict, as Claude Code's settings hold them. */
export interface OperatorPermissions {
  readonly deny: readonly string[];
  readonly ask: readonly string[];
}

/** What a flight takes over from the person who started it. */
export interface OperatorLayer {
  /** The home folder, in each spelling it has, whose `~/.claude` rule files
   *  stay out of the flight. Not set, they are followed wherever Claude Code
   *  finds them. */
  readonly leaveOutRulesOf?: readonly string[];
  readonly permissions?: OperatorPermissions;
}

/** The generated `--settings` payload shape (the documented hooks schema). */
export interface FlightSettings {
  /** Always false: the `--settings` layer outranks the target repo's own
   *  settings files, so a repo that turns hooks off cannot take this guard
   *  down with them (see `buildFlightSettings`). */
  readonly disableAllHooks: false;
  /** Always empty: Claude Code's own credit lines (a `Co-Authored-By` trailer
   *  naming the model, a PR footer, a session link) stay out of a flight's
   *  commits and PRs. AUTOPILOT's provenance trailers say who made the work. */
  readonly attribution: { readonly commit: ''; readonly pr: ''; readonly sessionUrl: false };
  /** The operator's own rule files, when the operator chose to leave them out
   *  ({@link operatorMemoryExcludes}). Absent when they are followed. */
  readonly claudeMdExcludes?: readonly string[];
  /** What the operator's own Claude settings forbid or want to be asked about.
   *  Never an allow: this can only narrow a flight. Absent when empty. */
  readonly permissions?: OperatorPermissions;
  readonly hooks: {
    readonly PreToolUse: readonly {
      readonly matcher: string;
      readonly hooks: readonly {
        readonly type: 'command';
        readonly command: string;
        readonly timeout: number;
        /** Always 'block': a guard command that errors denies the call. */
        readonly onFailure: 'block';
      }[];
    }[];
  };
}

export const GUARD_TIMEOUT_S = 20;

/**
 * What the guard answers every call when it was started with no target root:
 * it cannot tell the target from the rest of the disk, so it refuses rather
 * than lets everything through. A flight never builds that command line
 * ({@link guardHookCommand} always names its root); a hand-edited or
 * truncated settings file can.
 */
export const NO_ROOT_REASON =
  'CONTAINMENT: this guard was started with no target root, so it cannot tell the target from ' +
  'the rest of the disk; every tool call is refused until the flight settings name one.';

/**
 * The guard hook's command line, `node "<script>" "<targetRoot>"` with forward
 * slashes so every shell reads it the same. Shared by the `--settings` payload
 * below and Gemini's (`gemini-guard.ts`), so both CLIs run one guard.
 */
export function guardHookCommand(targetRoot: string, guardScriptPath: string): string {
  return `node "${guardScriptPath.replace(/\\/g, '/')}" "${targetRoot.replace(/\\/g, '/')}"`;
}

/** A path with forward slashes and none at its end. A loop and no `/\/+$/`: that
 *  pattern starts again at every slash, so a hundred thousand of them took five seconds. */
function barePath(path: string): string {
  const forward = path.replace(/\\/g, '/');
  let end = forward.length;
  while (forward.charAt(end - 1) === '/') end -= 1;
  return forward.slice(0, end);
}

/**
 * The glob for the operator's own `~/.claude` rule files. A flight loads the
 * project's settings only, but Claude Code also reads the rule files of every
 * parent folder, and for a project under the home folder one of those parents
 * is the home folder itself. Measured on 2.1.357 with one person's rules:
 * 22,097 tokens written to the cache for a session with them, 1,039 without.
 *
 * Empty when the home folder is unknown, and when the target is the home
 * folder or lies inside `~/.claude`: there the files are the project's own.
 * A character that a glob would read stands as `?`, any one character: a
 * backslash cannot escape it, since on Windows that is a path separator.
 * Claude Code spells the home folder as the project's own path does, and the
 * match is by letter case (measured: `c:/users/…` was not left out by
 * `C:/Users/…`), so that spelling is named as well.
 */
export function operatorMemoryExcludes(targetRoot: string, homeDir: string): readonly string[] {
  const home = barePath(homeDir);
  if (home === '') return [];
  const target = barePath(targetRoot).toLowerCase();
  const own = `${home}/.claude`.toLowerCase();
  if (target === home.toLowerCase() || target === own || target.startsWith(`${own}/`)) return [];
  const asTyped = barePath(targetRoot).slice(0, home.length);
  const spellings = target.startsWith(`${home.toLowerCase()}/`) ? [home, asTyped] : [home];
  return [...new Set(spellings)].map(
    (path) => `${path.replace(/[()[\]{}!*?+@]/g, '?')}/.claude/**`,
  );
}

/**
 * Build the settings object a flight passes via `--settings`: PreToolUse hooks
 * that run the guard script with the target root — Bash and PowerShell go through the
 * containment + destructive-git checks, Read/Grep/Glob/Write/Edit/NotebookEdit
 * through path containment (Read/Grep/Glob additionally through the B7
 * read-hygiene check), WebFetch through the SSRF target guard. Command-line-
 * scoped, so it layers on top of (never edits) the user's own settings files.
 *
 * Two fields make the guard hold when something around it does not, both
 * measured against Claude Code 2.1.345 in print mode (2026-12-20):
 * - `disableAllHooks: false`. A target repo's `.claude/settings.local.json`
 *   with `"disableAllHooks": true` switched this guard off for the whole
 *   flight. This layer outranks the repo's files, so pinning it false keeps
 *   the guard running whatever they say.
 * - `onFailure: 'block'` on every guard command. By default a hook command
 *   that crashes (exit code other than 0 or 2) is "no decision" and the call
 *   goes ahead. With it, the call is denied, so a missing guard script or a
 *   node that will not start stops the flight's tools instead of freeing them.
 * A CLI that predates `onFailure` ignores it (the guard fails open again), and
 * one that reads a field differently drops the whole settings file without a
 * word in print mode, which is why preflight refuses a CLI older than
 * `MIN_CLAUDE_CODE_VERSION` (apps/dashboard/src/flight/preflight.ts).
 *
 * The same layer also empties Claude Code's own `attribution`. By default the
 * CLI tells the model to end every commit with a `Co-Authored-By:` trailer
 * that credits the model, and every PR with a "Generated with" line;
 * a print-mode session asked only to "commit it" did so in both runs
 * (2026-12-21), and in both runs with the empty object it did not. That
 * trailer is the one provenance.ts rule 3 forbids, and the firing's own
 * trailers already name the model. The object form, not `false`, because
 * older CLIs reject a boolean there.
 *
 * `operator` adds what the person who started the flight brings: their own
 * deny and ask rules, which `--setting-sources project` would lose (in print
 * mode nobody can answer, so an ask refuses; both measured on 2.1.357), and,
 * when they chose so, the exclusion of their own rule files.
 */
export function buildFlightSettings(
  targetRoot: string,
  guardScriptPath: string,
  operator: OperatorLayer = {},
): FlightSettings {
  const claudeMdExcludes = [
    ...new Set(
      (operator.leaveOutRulesOf ?? []).flatMap((home) => operatorMemoryExcludes(targetRoot, home)),
    ),
  ];
  const { deny, ask } = operator.permissions ?? { deny: [], ask: [] };
  const guardCommand = {
    type: 'command' as const,
    command: guardHookCommand(targetRoot, guardScriptPath),
    timeout: GUARD_TIMEOUT_S,
    onFailure: 'block' as const,
  };
  return {
    disableAllHooks: false,
    attribution: { commit: '', pr: '', sessionUrl: false },
    ...(claudeMdExcludes.length > 0 ? { claudeMdExcludes } : {}),
    ...(deny.length + ask.length > 0 ? { permissions: { deny, ask } } : {}),
    hooks: {
      PreToolUse: [
        { matcher: 'Bash|PowerShell', hooks: [guardCommand] },
        { matcher: 'Read|Grep|Glob|Write|Edit|NotebookEdit', hooks: [guardCommand] },
        { matcher: 'WebFetch', hooks: [guardCommand] },
      ],
    },
  };
}
