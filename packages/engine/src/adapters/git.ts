// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { VcsPort, CommitRef, DiffFileStat } from '../ports.js';
import type { HeadReader } from '../containment.js';
import { ENGINE_GIT_PINS } from '../git-pins.js';
import { afterFailedMerge, DIRTY_TREE_REFUSAL } from './land-wording.js';

// Field separator git emits via `%x1f` in the OUTPUT. We must not put a NUL byte
// in an argv entry (Node's execFile rejects it), so we ask git to emit 0x1F.
const SEP = String.fromCharCode(0x1f);
// Record separator between commits in `recentCommits`'s `--name-only` log —
// distinct from SEP so a record boundary is never confused with a field boundary.
const RECORD_SEP = String.fromCharCode(0x02);

/** A recent commit's identity plus the file paths it touched. */
export interface CommitWithFiles extends CommitRef {
  readonly files: readonly string[];
}

/** File-level impact of a diff (e.g. a flight's pre- vs post-HEAD) — the data a LANDING card's "impact preview" needs. */
export interface DiffStat {
  readonly filesChanged: number;
  readonly insertions: number;
  readonly deletions: number;
}

/** A contiguous span of lines (1-indexed, inclusive) a diff hunk touches — see
 *  {@link GitVcs.changedLineRanges}. A pure insertion is recorded as the
 *  boundary span it touches, `{start: N, end: N + 1}` for "inserted after old
 *  line N" — so `start` is 0 for a top-of-file insertion. */
export interface LineRange {
  readonly start: number;
  readonly end: number;
}

/** Outcome of {@link GitVcs.land} — whether the checked-out branch was merged onto `base` and advanced to it. */
export interface LandResult {
  readonly ok: boolean;
  readonly details: string;
}

/** A git tag's name and creation time (epoch ms) — see {@link GitVcs.lastTag}. */
export interface TagRef {
  readonly name: string;
  readonly at: number;
}

/** Outcome of {@link GitVcs.tag} — whether an annotated tag was created at HEAD. */
export interface CreateTagResult {
  readonly ok: boolean;
  readonly details: string;
}

/** Parses `git diff --shortstat` output; any absent category (e.g. a pure rename) reads as 0. */
function parseShortstat(line: string): DiffStat {
  const files = /(\d+) files? changed/.exec(line);
  const insertions = /(\d+) insertions?\(\+\)/.exec(line);
  const deletions = /(\d+) deletions?\(-\)/.exec(line);
  return {
    filesChanged: files ? Number(files[1]) : 0,
    insertions: insertions ? Number(insertions[1]) : 0,
    deletions: deletions ? Number(deletions[1]) : 0,
  };
}

const OLD_FILE_HEADER = /^--- a\/(.+)$/;
const NEW_FILE_HEADER = /^\+\+\+ b\/(.+)$/;
const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/;

/** Appends `range` to `file`'s entry in `out`, creating it on first use. */
function pushRange(out: Map<string, LineRange[]>, file: string, range: LineRange): void {
  const ranges = out.get(file) ?? [];
  ranges.push(range);
  out.set(file, ranges);
}

/**
 * Parses a `--unified=0` unified diff into per-file OLD-side line ranges —
 * the "-a,b" span of each hunk header, which is the coordinate system shared
 * by every branch diffed against the same base tip. File identity prefers
 * the `+++ b/…` (post-image) path, falling back to `--- a/…` for a deleted
 * file (whose `+++` line is `/dev/null`) — a pure addition needs no fallback
 * since its own `+++ b/…` line names the new path.
 * A hunk with an explicit `,0` old-side count is a pure insertion — recorded
 * as the old-side boundary span it touches, not dropped (see below).
 *
 * A renamed-and-edited file (only reachable when the caller's git has rename
 * detection on, e.g. `diff.renames` configured true — this repo's own `git
 * diff` call passes no `-M`) gets its hunk ranges recorded under BOTH the old
 * and new path: the same "don't collapse to just the new path" hazard
 * `parseCommitLogWithRenames` (below) already closes for `commitsAhead`,
 * left open here previously — a sibling that renamed a file it also edited
 * silently lost hunk-level narrowing precision (`narrowToHunkOverlap`,
 * `landing.ts`, degraded to its conservative "unmeasurable → keep as
 * warning" fallback instead). Every `--- ` line (not just `--- a/…`) resets
 * `oldPath`, including to `null` for `--- /dev/null` — otherwise a brand-new
 * file immediately following a modified/deleted one in the same diff would
 * inherit that file's stale old path and be mistaken for a rename of it.
 */
export function parseHunkRanges(stdout: string): ReadonlyMap<string, readonly LineRange[]> {
  const out = new Map<string, LineRange[]>();
  let oldPath: string | null = null;
  let currentFile: string | null = null;
  for (const line of stdout.split('\n')) {
    if (line.startsWith('--- ')) {
      const oldMatch = OLD_FILE_HEADER.exec(line);
      oldPath = oldMatch ? (oldMatch[1] ?? null) : null;
      continue;
    }
    const newMatch = NEW_FILE_HEADER.exec(line);
    if (newMatch) {
      currentFile = newMatch[1] ?? null;
      continue;
    }
    if (line.startsWith('+++ ')) {
      // "+++ /dev/null" (deleted file) — fall back to the old-side path.
      currentFile = oldPath;
      continue;
    }
    if (currentFile === null) continue;
    const hunkMatch = HUNK_HEADER.exec(line);
    if (!hunkMatch) continue;
    const start = Number(hunkMatch[1]);
    const count = hunkMatch[2] === undefined ? 1 : Number(hunkMatch[2]);
    // A `,0` old-side count is a pure insertion "after line N": no base line
    // changes, but its merge-relevant footprint is the boundary between N and
    // N+1 — git refuses to auto-merge two insertions at the same point, or an
    // insertion abutting another branch's edit, so record that boundary span
    // ({N, N+1}; N is 0 for a top-of-file insertion). Dropped entirely
    // before, which let a file where two siblings edited different lines but
    // both appended at the same point measure as non-overlapping.
    const range = count === 0 ? { start, end: start + 1 } : { start, end: start + count - 1 };
    pushRange(out, currentFile, range);
    if (oldPath !== null && oldPath !== currentFile) pushRange(out, oldPath, range);
  }
  return out;
}

/**
 * Parses `git diff --numstat --no-renames -z` output: one NUL-terminated
 * `<insertions>\t<deletions>\t<path>` record per file, with `-` for both
 * counts on binary content (read as 0 so no NaN poisons a sum downstream).
 * The path is everything after the second tab — a tab inside a path stays in
 * the path. The trailing NUL leaves one empty record, dropped here; every
 * non-empty record carries a path (`--no-renames` keeps the framing to this
 * one shape), so no second filter is needed.
 */
export function parseNumstat(stdout: string): readonly DiffFileStat[] {
  return stdout
    .split('\0')
    .filter((record) => record.length > 0)
    .map((record) => {
      const [ins, del, ...pathParts] = record.split('\t');
      return {
        path: pathParts.join('\t'),
        insertions: ins === '-' ? 0 : Number(ins),
        deletions: del === '-' ? 0 : Number(del),
      };
    });
}

/**
 * Turns a failed `git push`'s combined output into a {@link GitPushResult}.
 * git words a rejected non-fast-forward several ways across versions
 * ("non-fast-forward", "fetch first", "Updates were rejected"); any of them
 * means the same thing to an operator, and all of them have the same remedy.
 * The detail keeps the last three non-blank lines joined on one line — enough
 * to read the reason, never enough to flood a landing record — and never
 * comes back empty, so a push that failed silently still says it failed.
 */
export function describePushFailure(text: string): GitPushResult {
  const nonFastForward =
    /non-fast-forward|fetch first|Updates were rejected|behind its remote/i.test(text);
  return {
    ok: false,
    nonFastForward,
    detail: text.split('\n').filter(Boolean).slice(-3).join(' · ') || 'push failed',
  };
}

/** Run a program with an args array (never a shell string — no injection
 *  surface), resolving with its output and exit code rather than rejecting:
 *  a spawn failure (the program is not on PATH) reads as exit 1 with empty
 *  output, so every caller decides for itself what a failure means. */
function run(
  file: string,
  args: readonly string[],
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      // Stryker disable next-line BooleanLiteral: windowsHide only affects
      // whether a console window flashes on Windows — invisible to stdout,
      // stderr, or the exit code this wrapper actually observes.
      { maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        const code =
          err && typeof (err as NodeJS.ErrnoException & { code?: unknown }).code === 'number'
            ? (err as unknown as { code: number }).code
            : err
              ? 1
              : 0;
        // Stryker disable next-line StringLiteral: Node's execFile callback
        // always passes `stdout`/`stderr` as strings with no `encoding:
        // 'buffer'` override (verified: even an ENOENT spawn failure or a
        // maxBuffer overrun yields '' or partial text, never
        // null/undefined) — this fallback is unreachable defensive typing,
        // not live behavior.
        resolve({ stdout: stdout ?? '', stderr: stderr ?? '', exitCode: code });
      },
    );
  });
}

/** Run git in `repo` — see {@link run}. */
export function git(
  repo: string,
  args: readonly string[],
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  return run('git', [...ENGINE_GIT_PINS, '-C', repo, ...args]);
}

/** Every failure-path git command in this file writes its real reason to
 *  stderr (verified — see `docs/` git wrapper audit, board web-mss2y67i-3lmwzi)
 *  with an EMPTY stdout; a hook can still print to stdout instead, so stderr
 *  is preferred but stdout is the fallback rather than the other way round. */
function gitFailureReason(result: { readonly stdout: string; readonly stderr: string }): string {
  return result.stderr.trim() || result.stdout.trim();
}

/** `git grep` exits 1 for a clean no-match; 0 is a match, and anything else
 *  (128: not a repo, an unreadable object) means git could not search. */
const GIT_GREP_NO_MATCH = 1;

function gitGrepFailure(result: {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number;
}): Error {
  return new Error(`git grep failed (exit ${result.exitCode}): ${gitFailureReason(result)}`);
}

/** gpg status keywords (GnuPG doc/DETAILS) for a signature that is not good.
 *  `git verify-tag` already exits non-zero on each of them; the keyword is
 *  kept only so the reason a reader sees names gpg's actual verdict. */
const REFUSED_SIGNATURE_STATUS = ['BADSIG', 'ERRSIG', 'EXPSIG', 'EXPKEYSIG', 'REVKEYSIG'];
/** RFC 9580 §9.5 hash algorithm ids too weak to bind a release — the same
 *  three `scripts/donations/generate-donate-doc.mjs` refuses on DONATE.asc. */
const WEAK_HASH_ALGORITHMS: Record<string, string> = {
  '1': 'MD5',
  '2': 'SHA-1',
  '3': 'RIPEMD-160',
};
const GPG_STATUS_PREFIX = '[GNUPG:] ';

/** Repo-relative path of the operator's published signing key —
 *  `docs/FOUNDATION.md`'s transparency commitment 2, the file `ci:donate`
 *  gates the moment it lands. `docs/RELEASING.md` promises the same key
 *  signs release tags; {@link GitVcs.verifyTag} holds each tag to it. */
export const PUBLISHED_SIGNING_KEY_PATH = 'docs/SIGNING-KEY.asc';

/** What `docs/SIGNING-KEY.asc` publishes, as gpg reads it: the one key's
 *  primary fingerprint, or why gpg could not name exactly one. */
export type PublishedSigningKey = { readonly fingerprint: string } | { readonly problem: string };

/**
 * Reads `gpg --with-colons --show-keys docs/SIGNING-KEY.asc` (GnuPG
 * doc/DETAILS, "Format of the colon listings"): exactly one `pub` record,
 * whose primary fingerprint is the `fpr` record that follows it — a subkey's
 * `fpr` comes after its `sub`, so the first one after `pub` is the primary's.
 * On a non-zero exit the reason is gpg's last stderr line: a fresh homedir's
 * "keybox created" notices come first, the actual error last (verified
 * against gpg 2.4). A `program` that is not on PATH produces no output at
 * all, and is then named so the operator knows which binary to look for.
 */
export function readSigningKeyListing(
  exitCode: number,
  stdout: string,
  stderr: string,
  program = 'gpg',
): PublishedSigningKey {
  if (exitCode !== 0) {
    const lastLine = stderr
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '')
      .at(-1);
    const reason = lastLine?.trim() || `no output — is ${program} on PATH?`;
    return {
      problem: `gpg could not list ${PUBLISHED_SIGNING_KEY_PATH} (exit ${exitCode}: ${reason})`,
    };
  }
  const records = stdout.split(/\r?\n/).map((line) => line.split(':'));
  const primaries = records.filter(([type]) => type === 'pub').length;
  if (primaries !== 1) {
    return {
      problem: `${PUBLISHED_SIGNING_KEY_PATH} must hold exactly one key; gpg listed ${primaries}`,
    };
  }
  const afterPub = records.slice(records.findIndex(([type]) => type === 'pub') + 1);
  const fingerprint = afterPub.find(([type]) => type === 'fpr')?.[9];
  if (!fingerprint) {
    return { problem: `gpg listed no fingerprint for ${PUBLISHED_SIGNING_KEY_PATH}` };
  }
  return { fingerprint };
}

/**
 * The key `docs/SIGNING-KEY.asc` publishes in `repo` — undefined while none
 * is published. `--show-keys` lists what the file holds without importing it
 * into any keyring, in the same default homedir the `git verify-tag` beside
 * it just used, and with the same binary: git resolves its verifier through
 * `gpg.program` (plain `gpg` when unset), so a checkout pointing that at a
 * versioned or wrapped gpg gets git's verdict and this listing from one
 * program. The file is what the operator committed, so its one key is the
 * one the ritual holds a tag's signer to ({@link readTagSignature}).
 */
export async function readPublishedSigningKey(
  repo: string,
): Promise<PublishedSigningKey | undefined> {
  const keyPath = join(repo, PUBLISHED_SIGNING_KEY_PATH);
  if (!existsSync(keyPath)) return undefined;
  const configured = await git(repo, ['config', '--get', 'gpg.program']);
  const program = (configured.exitCode === 0 && configured.stdout.trim()) || 'gpg';
  const listing = await run(program, [
    '--batch',
    '--no-autostart',
    '--with-colons',
    '--show-keys',
    keyPath,
  ]);
  return readSigningKeyListing(listing.exitCode, listing.stdout, listing.stderr, program);
}

/** Holds a verified OpenPGP signer to the published key, when one is
 *  published: the same key passes and is named as the published one; any
 *  other key, or a key file gpg could not read, refuses with both facts. */
function holdSignerToPublishedKey(
  name: string,
  signer: string,
  published: PublishedSigningKey | undefined,
): CreateTagResult {
  const signedBy = `tag '${name}' is signed by ${signer}`;
  if (published === undefined) return { ok: true, details: signedBy };
  if ('problem' in published) {
    return {
      ok: false,
      details: `${signedBy}, but ${published.problem} — so it cannot be held to the published key`,
    };
  }
  if (published.fingerprint.toUpperCase() !== signer.toUpperCase()) {
    return {
      ok: false,
      details: `${signedBy}, not by the key published as ${PUBLISHED_SIGNING_KEY_PATH} (${published.fingerprint})`,
    };
  }
  return { ok: true, details: `${signedBy}, the key published as ${PUBLISHED_SIGNING_KEY_PATH}` };
}

/**
 * Reads the outcome of `git verify-tag --raw <name>` (board
 * web-mtq0rtub-jxpptv, FOUNDATION 3/3 — the release ritual verifies the tag
 * it just made, it never assumes). `--raw` relays gpg's `--status-fd` lines
 * on stderr in place of the human-readable text, and an unsigned tag is
 * `error: no signature found` with exit 1 (verified against git 2.46).
 * Passes only a zero exit — git itself exits non-zero for a bad, expired,
 * revoked or unknown-key signature — and then still refuses a signature made
 * over MD5, SHA-1 or RIPEMD-160, the same line `ci:donate` draws. Names the
 * primary key's fingerprint (VALIDSIG's last field) so the operator can
 * compare it with the one published through an independent channel; a
 * verified signature that carries no gpg status (an ssh signature) quotes
 * the verifier's first line instead. Given the `published` key
 * ({@link readPublishedSigningKey}), a good signature must also be THAT
 * key's: `docs/RELEASING.md` promises the key that signs the address file
 * signs the tags, and a promise nothing checks is a hope — any other key,
 * a non-OpenPGP signature, or a key file gpg could not read refuses, naming
 * what it found.
 */
export function readTagSignature(
  name: string,
  exitCode: number,
  rawStatus: string,
  published?: PublishedSigningKey,
): CreateTagResult {
  const lines = rawStatus.split(/\r?\n/);
  const records = lines
    .filter((line) => line.startsWith(GPG_STATUS_PREFIX))
    .map((line) => line.slice(GPG_STATUS_PREFIX.length).split(' '));

  if (exitCode !== 0) {
    if (rawStatus.includes('no signature found')) {
      return {
        ok: false,
        details: `tag '${name}' is not signed (git config tag.gpgSign true signs the next one)`,
      };
    }
    const missingKey = records.find(([keyword]) => keyword === 'NO_PUBKEY');
    if (missingKey) {
      return {
        ok: false,
        details: `tag '${name}' is signed by a key this machine does not hold (gpg: NO_PUBKEY ${missingKey[1] ?? '?'})`,
      };
    }
    // Stryker disable next-line StringLiteral: split(' ') always yields a
    // first element, so `keyword` is never undefined — the fallback only
    // satisfies noUncheckedIndexedAccess and no input reaches it.
    const refused = records.find(([keyword]) => REFUSED_SIGNATURE_STATUS.includes(keyword ?? ''));
    if (refused) {
      return {
        ok: false,
        details: `tag '${name}' has a signature that does not verify (gpg reported ${refused[0]})`,
      };
    }
    return { ok: false, details: `git verify-tag failed (exit ${exitCode}): ${rawStatus.trim()}` };
  }

  const valid = records.find(([keyword]) => keyword === 'VALIDSIG');
  if (!valid) {
    const firstLine = lines.find((line) => line.trim() !== '')?.trim();
    const signed = `tag '${name}' is signed${firstLine ? ` (${firstLine})` : ''}`;
    if (published === undefined) return { ok: true, details: signed };
    return {
      ok: false,
      details: `${signed}, but not with OpenPGP, so not by the key published as ${PUBLISHED_SIGNING_KEY_PATH}`,
    };
  }
  // Stryker disable next-line StringLiteral: a VALIDSIG too short to carry a
  // hash algorithm looks up the fallback, which is no algorithm id — '' and
  // the mutant's "Stryker was here!" miss the table alike.
  const weakHash = WEAK_HASH_ALGORITHMS[valid[8] ?? ''];
  if (weakHash) {
    return {
      ok: false,
      details: `tag '${name}' is signed over ${weakHash} — sign it over SHA-256 or stronger`,
    };
  }
  const signer = valid[10] || valid[1] || 'an unnamed key';
  return holdSignerToPublishedKey(name, signer, published);
}

/** Runs `run` with `message` written to a throwaway temp file, passing that
 *  file's path through instead of the message text itself — `git tag -F
 *  <file>`/`git notes add -F <file>` read the message from disk instead of
 *  argv, which sidesteps the OS command-line length limit (Windows'
 *  ~32K-char `CreateProcess` ceiling) an unbounded message can otherwise
 *  blow past. `tag`/`notes` below both used a `-m <message>` argv string
 *  until board web-mt65yd1p-muhrxp: `v0.14.0`'s git-notes attestation lists
 *  one line per commit since the last release tag (1902 of them, for that
 *  release) and hit `spawn ENAMETOOLONG` on Windows. The temp dir is removed
 *  once `run` settles either way, so a rejected git call never leaks it. */
async function withMessageFile<T>(message: string, run: (file: string) => Promise<T>): Promise<T> {
  // Stryker disable next-line StringLiteral: the directory is removed before
  // this function returns, so its name is unobservable to any caller — the
  // prefix exists for a human reading a temp listing mid-call, nothing else.
  const dir = mkdtempSync(join(tmpdir(), 'autopilot-git-msg-'));
  const file = join(dir, 'message.txt');
  writeFileSync(file, message);
  try {
    return await run(file);
  } finally {
    // No `force`: the directory was created three lines up, so the one thing
    // force could excuse — a missing path — cannot happen here.
    rmSync(dir, { recursive: true });
  }
}

/**
 * Git VcsPort adapter (MASTER-PLAN §7). `revertLast` is additive — it adds a
 * `git revert` commit rather than rewriting history, so a gate-failed firing is
 * undone without ever `reset --hard`ing or touching prior commits.
 */
/** One `git push` attempt's outcome — reported, never thrown, so the
 *  landing ritual can surface it as its own row instead of failing a merge
 *  that already succeeded. */
export interface GitPushResult {
  readonly ok: boolean;
  /** True when the remote refused because it has commits we lack — the one
   *  failure with a specific remedy: integrate, then land again. */
  readonly nonFastForward: boolean;
  readonly detail: string;
}

export class GitVcs implements VcsPort {
  constructor(private readonly repo: string) {}

  async head(): Promise<string> {
    const { stdout, exitCode } = await git(this.repo, ['rev-parse', 'HEAD']);
    return exitCode === 0 ? stdout.trim() : '';
  }

  async lastCommit(): Promise<CommitRef | null> {
    const { stdout, exitCode } = await git(this.repo, ['log', '-1', '--format=%h%x1f%s']);
    // Stryker disable next-line ConditionalExpression: `git log` writes every
    // failure (no commits yet, non-repo path) to stderr with an EMPTY stdout
    // — skipping this early return still lands on the `!shortSha` guard below
    // with the same empty split result, returning `null` either way.
    if (exitCode !== 0) return null;
    const [shortSha, subject] = stdout.trim().split(SEP);
    // Stryker disable next-line ConditionalExpression: the only way `stdout`
    // is empty here is the exact failure case caught above, and a genuinely
    // successful `%h%x1f%s` log always yields a non-empty short sha — this
    // guard can never independently observe a different outcome than the one
    // above.
    if (!shortSha) return null;
    // Stryker disable next-line StringLiteral: `%h%x1f%s` always emits the
    // 0x1f separator, so `split(SEP)` always yields a defined second element
    // once `shortSha` (checked above) is truthy — `subject` is never undefined.
    return { shortSha, subject: subject ?? '' };
  }

  /**
   * True when `sha` is reachable from `headAfter` but NOT reachable from
   * `headBefore` — one of the NEW commits THIS firing itself produced, not
   * merely any commit ever committed to the repo (GATE HOLE 5, board
   * web-mtb8hgj2-xhang0). A plain `cat-file -e` existence check is true for
   * any of the repo's thousands of historical commits, so a hallucinated or
   * stale self-reported sha from an unrelated commit would pass as
   * "verified" — this narrows the check to the un-fakeable range the
   * firing actually advanced HEAD across. `headBefore === ''` (unborn HEAD
   * before the repo's very first commit) carries no ancestor constraint:
   * reachability from `headAfter` alone is sufficient.
   */
  async commitInFiringRange(sha: string, headBefore: string, headAfter: string): Promise<boolean> {
    // Stryker disable next-line all: equivalent, measured 2026-09-16. An
    // empty ref makes `merge-base --is-ancestor` exit 128, so dropping this
    // guard returns false one line later anyway. Same fast-path reasoning as
    // changedFiles above.
    if (headAfter === '') return false;
    const after = await git(this.repo, ['merge-base', '--is-ancestor', sha, headAfter]);
    if (after.exitCode !== 0) return false;
    // Stryker disable next-line all: equivalent, measured 2026-09-16. With
    // an empty `headBefore` the ancestor check below exits 128, so
    // `before.exitCode !== 0` is already true — the guard states the intent
    // (an unborn HEAD carries no ancestor constraint) rather than changing
    // the answer.
    if (headBefore === '') return true;
    const before = await git(this.repo, ['merge-base', '--is-ancestor', sha, headBefore]);
    return before.exitCode !== 0;
  }

  /**
   * Repo-relative paths whose content differs between `fromRef` and `toRef` —
   * the D4 file lens's grouping signal (`FiringRecord.filesTouched` → the
   * exporter's `autopilot.files` span attribute, epic 0015). `-z` keeps
   * non-ASCII paths raw instead of C-quoted (core.quotePath), so the exact
   * on-disk path rides the wire. An unborn-HEAD `''` ref has no tree to diff
   * against, and any git failure degrades to `[]` — the record honestly omits
   * the field rather than fabricating paths.
   */
  async changedFiles(fromRef: string, toRef: string): Promise<readonly string[]> {
    // Stryker disable next-line all: a FAST PATH, not a behaviour change.
    // Measured 2026-09-16: git exits 128 on an empty ref, so deleting this
    // guard reaches the identical `[]` one line later through the
    // `exitCode !== 0` check. Every mutant here is therefore equivalent in
    // output — what the guard actually buys is not spawning a subprocess for
    // an input already known to be invalid, and no assertion on the RESULT
    // can observe that. Killing these would need the git runner injected so
    // a test could assert it was never called; that is a bigger change than
    // the mutants justify, and this comment is the honest alternative.
    if (fromRef === '' || toRef === '') return [];
    const { stdout, exitCode } = await git(this.repo, [
      'diff',
      '--name-only',
      '-z',
      fromRef,
      toRef,
    ]);
    // Stryker disable next-line ConditionalExpression: git writes every
    // failure to stderr with an EMPTY stdout (the same fact isDirty relies
    // on), so the fall-through parses '' into the same [] this early return
    // yields — equivalent by construction, kept for the reader.
    if (exitCode !== 0) return [];
    return stdout.split('\0').filter((path) => path.length > 0);
  }

  /**
   * Per-file insertions/deletions between two refs — VcsPort's diff-size gate
   * input (docs/BACKLOG-999.md C4). `--no-renames` sidesteps a rename's
   * ambiguous `--numstat` shape (this repo diffs with no `-M`/rename
   * detection anywhere else either — see {@link changedLineRanges}'s own
   * note); a renamed-and-edited file simply reports as a delete of the old
   * path plus an add of the new one, which sums to the same review-burden
   * line count a reviewer without rename detection would actually see. A
   * binary file's counts print as the literal `-` (git never estimates line
   * counts for binary content) — parsed as 0 rather than `NaN`, since there
   * is no reviewable LINE count to sum for it anyway; its path still rides
   * through for the diff-size gate's mechanical-path classification. `-z`
   * earns its place the same way it does in {@link changedFiles}: without it
   * git C-quotes any path holding non-ASCII bytes, and a quoted path matches
   * none of the gate's anchored mechanical-path patterns — a snapshot or
   * lockfile with an accented name would count as review burden and could
   * revert an otherwise-legitimate commit. It also switches each record's
   * terminator from a newline to a NUL. Degrades to `[]` on an unborn-HEAD
   * `''` ref or an invalid ref, same contract as {@link changedFiles}.
   */
  async diffNumstat(fromRef: string, toRef: string): Promise<readonly DiffFileStat[]> {
    // Stryker disable next-line all: a FAST PATH, not a behaviour change.
    // Measured 2026-09-16: git exits 128 on an empty ref, so deleting this
    // guard reaches the identical `[]` one line later through the
    // `exitCode !== 0` check. Every mutant here is therefore equivalent in
    // output — what the guard actually buys is not spawning a subprocess for
    // an input already known to be invalid, and no assertion on the RESULT
    // can observe that. Killing these would need the git runner injected so
    // a test could assert it was never called; that is a bigger change than
    // the mutants justify, and this comment is the honest alternative.
    if (fromRef === '' || toRef === '') return [];
    const merges = await git(this.repo, [
      'rev-list',
      '--first-parent',
      '--merges',
      `${fromRef}..${toRef}`,
    ]);
    // A failed rev-list prints nothing, like a range with no merge: both read
    // as the plain diff below.
    if (merges.stdout !== '') {
      return this.ownNumstat(fromRef, toRef);
    }
    const { stdout, exitCode } = await git(this.repo, [
      'diff',
      '--numstat',
      '--no-renames',
      '-z',
      fromRef,
      toRef,
    ]);
    // Stryker disable next-line ConditionalExpression: same fact as
    // changedFiles above — a failed diff leaves stdout empty, which
    // parseNumstat reads as [] anyway.
    if (exitCode !== 0) return [];
    return parseNumstat(stdout);
  }

  /**
   * A range holding a merge counts each first-parent commit on its own, and a
   * merge only by its `--remerge-diff`: what the merge changed beyond git's
   * own automatic merge, i.e. its conflict resolution. Round 32 (2026-09-27):
   * a lane merged the base branch in, the base's whole delta read as the
   * firing's own diff, the runaway tier reverted it with `-m 1`, and that
   * revert stripped landed work from the base at the next sync-back.
   */
  private async ownNumstat(fromRef: string, toRef: string): Promise<readonly DiffFileStat[]> {
    const chain = await git(this.repo, [
      'rev-list',
      '--first-parent',
      '--reverse',
      `${fromRef}..${toRef}`,
    ]);
    const totals = new Map<string, DiffFileStat>();
    // Stryker disable next-line MethodExpression,ArrowFunction,ConditionalExpression,EqualityOperator:
    // the filter only spares a subprocess — the trailing empty line would run
    // `git show ''`, which fails with no output, and no output is no stats.
    for (const sha of chain.stdout.split('\n').filter((line) => line.length > 0)) {
      const { stdout } = await git(this.repo, [
        'show',
        '--remerge-diff',
        '--numstat',
        '--no-renames',
        '-z',
        '--format=',
        sha,
      ]);
      for (const stat of parseNumstat(stdout)) {
        const prior = totals.get(stat.path);
        totals.set(stat.path, {
          path: stat.path,
          insertions: (prior?.insertions ?? 0) + stat.insertions,
          deletions: (prior?.deletions ?? 0) + stat.deletions,
        });
      }
    }
    return [...totals.values()];
  }

  /**
   * The unified diff between two refs — what the commit-time reviewer reads
   * (`firing.ts`, docs/BACKLOG-999.md C5). `--no-color`/`--no-ext-diff`
   * keep a user's git config from dressing the text up. Degrades to `''` on
   * an unborn-HEAD `''` ref or any git failure (including a diff too big for
   * the runner's buffer), and the reviewer skips an empty diff.
   */
  async diffText(fromRef: string, toRef: string): Promise<string> {
    if (fromRef === '' || toRef === '') return '';
    const { stdout, exitCode } = await git(this.repo, [
      'diff',
      '--no-color',
      '--no-ext-diff',
      '--no-relative',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      fromRef,
      toRef,
    ]);
    return exitCode === 0 ? stdout : '';
  }

  /**
   * True when `path` is committed at HEAD — the EPIC SPEC convention's
   * existence check (`apps/dashboard/src/flight/epic-spec.ts`): a task title
   * can link a spec file, but only a file actually in the tree at HEAD
   * proves it was committed rather than merely promised. Returns false on a
   * non-repo path or a working-tree-only file rather than throwing.
   */
  async fileExists(path: string): Promise<boolean> {
    const { exitCode } = await git(this.repo, ['cat-file', '-e', `HEAD:${path}`]);
    return exitCode === 0;
  }

  /**
   * True when `pattern` (a literal, case-insensitive substring) appears
   * anywhere in the tracked tree at HEAD — the CLOSED-TASK AUDIT ritual's
   * re-verification primitive (`apps/dashboard/src/flight/closed-task-audit.ts`):
   * a DELIVERABLE clause that grepped clean against its shipping commit's
   * patch only proves the claim true AT SHIP TIME, and a later refactor can
   * delete or rename away the very thing it pointed at with nothing catching
   * the drift. `--fixed-strings` avoids treating the pattern as a regex (the
   * caller always passes plain alphanumeric keywords, but there's no reason
   * to trust that at this layer). False only on a genuine no-match; a grep
   * git could not run at all (a non-repo path, an unreadable object) throws
   * instead, unlike `fileExists`: the audit reads false as "this closed
   * DELIVERABLE drifted", so a git error read as a no-match files a false
   * drift proposal for every closed clause.
   */
  async containsText(pattern: string): Promise<boolean> {
    const result = await git(this.repo, [
      'grep',
      '--quiet',
      '--ignore-case',
      '--fixed-strings',
      '-e',
      pattern,
      'HEAD',
    ]);
    if (result.exitCode === 0) return true;
    if (result.exitCode === GIT_GREP_NO_MATCH) return false;
    throw gitGrepFailure(result);
  }

  /**
   * Committed paths (relative to the repo root) whose content matches
   * `pattern` at HEAD, same literal/case-insensitive semantics as
   * {@link containsText} — the CLOSED-TASK AUDIT ritual's UX-EXPRESSION
   * re-check needs to know WHERE a keyword still lives, not just whether it
   * lives anywhere: a stray mention surviving in a backend comment after the
   * actual UI panel was ripped out would otherwise pass `containsText`
   * undetected. Each `git grep --name-only` line is `<ref>:<path>`; the
   * fixed `HEAD:` prefix is stripped rather than split generically since a
   * path can itself legally contain a colon. `[]` only on a genuine
   * no-match; a grep git could not run throws, same as `containsText`.
   */
  async filesContainingText(pattern: string): Promise<readonly string[]> {
    const result = await git(this.repo, [
      'grep',
      '--ignore-case',
      '--fixed-strings',
      '--name-only',
      '-e',
      pattern,
      'HEAD',
    ]);
    if (result.exitCode === GIT_GREP_NO_MATCH) return [];
    if (result.exitCode !== 0) throw gitGrepFailure(result);
    // No `.trim()`: `--name-only` output is always LF-separated bare paths
    // with no leading/trailing whitespace (verified — same property already
    // established for parseCommitLog below) — only the filter is needed, to
    // drop the trailing empty segment `split('\n')` always yields after the
    // last real line.
    return result.stdout
      .split('\n')
      .filter((line) => line.length > 0)
      .map((line) => line.slice('HEAD:'.length));
  }

  async revertLast(sinceRef?: string, reason?: string): Promise<void> {
    // GATE HOLE 3 (board web-mtb8hghd-72z52z): a firing's own commit(s) can
    // be more than one — reverting only `HEAD` would leave earlier commits
    // from the same firing in place. `sinceRef..HEAD` reverts the WHOLE
    // range (one revert commit per original commit, newest first) when the
    // caller supplies the firing's `headBefore`; omitted, it reverts only
    // the tip (RemediatingGate undoing just its own autoformat commit).
    // Falsy — not just undefined. `head()` returns '' for an unborn HEAD (see
    // its own contract above), and firing.ts threads that value straight in as
    // `headBefore`. `'' !== undefined` built the literal range `..HEAD`, which
    // git reads as HEAD..HEAD — "error: empty commit set passed", exit 128 —
    // so the throw escaped runFiring uncaught: the bad commit stayed AND the
    // flight died. With no anchor there is nothing to bound the range by, so
    // revert the tip, which is what this did before the range was introduced.
    const target = sinceRef ? `${sinceRef}..HEAD` : 'HEAD';
    let result = await git(this.repo, ['revert', '--no-edit', target]);
    // REVERT RANGE VS MERGE COMMITS (board web-mtbeu5h9-o3mlll, follow-up to
    // d7f19648): a merge commit anywhere in the range makes plain `revert`
    // refuse — git won't guess which parent is "mainline". `revert` also
    // applies newest-first, so it can have already committed reverts for
    // commits after the merge before choking on it; `--abort` rewinds to the
    // pre-attempt HEAD so the retry below starts clean, not stacked on a
    // half-reverted range.
    // The message alone is the signal: git only ever prints it while
    // refusing (non-zero exit), so testing the exit code as well adds no
    // case a test could tell apart (measured 2026-09-17).
    if (/is a merge but no -m option was given/.test(result.stderr)) {
      await git(this.repo, ['revert', '--abort']);
      if (sinceRef) {
        // A plain range walks the FULL graph (both merge parents), so a
        // merge's own side-branch commits appear as SEPARATE entries
        // alongside the merge itself — reverting both double-applies the
        // same inverse diff and stalls with "nothing to commit" partway
        // through. The range's FIRST-PARENT chain instead treats each merge
        // as one atomic commit whose `-m 1` inverse already covers
        // everything its side branch introduced, so nothing is reverted
        // twice.
        const chain = await git(this.repo, ['rev-list', '--first-parent', target]);
        const shas = chain.stdout.split('\n').filter((line) => line.length > 0);
        result = await git(this.repo, ['revert', '--no-edit', '-m', '1', ...shas]);
      } else {
        // No range to walk — HEAD itself is the merge, so reverting it alone
        // with an explicit mainline is unambiguous.
        result = await git(this.repo, ['revert', '--no-edit', '-m', '1', target]);
      }
    }
    if (result.exitCode !== 0) {
      // Best-effort cleanup: any failed revert — the dirty-tree case, or a
      // `-m 1` retry that stalls for its own reason — can leave the sequence
      // mid-flight (partial commits + a pending conflict). Abort before
      // throwing so the NEXT firing inherits a clean tree instead of a stuck
      // "revert in progress" state. Safe even when nothing is in progress:
      // git errors harmlessly and the result here is discarded.
      await git(this.repo, ['revert', '--abort']);
      throw new Error(`git revert failed (exit ${result.exitCode}): ${gitFailureReason(result)}`);
    }
    if (reason) await this.appendRevertReason(reason);
  }

  /**
   * Appends `reason` (the gate's own failure detail, e.g. `GateResult.details`
   * via firing.ts) to the revert commit `revertLast` just created, in place of
   * `--no-edit`'s bare default message ("This reverts commit <sha>."). Two
   * epic-0036 relandings were auto-reverted nine minutes after landing with
   * NOTHING in the revert commit or the firing record saying why — `--no-edit`
   * is exactly what discarded it, since the gate ran, found the reason, and
   * then had nowhere additive to put it. A range revert creates one commit per
   * original commit (newest-first); only the LAST one (HEAD once the whole
   * range is reverted) gets the reason, which is enough — the reason explains
   * the firing's gate verdict as a whole, not any one of its commits.
   *
   * Best-effort: the revert itself already succeeded by the time this runs, so
   * a failure here (an amend hook rejecting the new message, a flaky re-sign)
   * must not be mistaken by the caller for the revert itself having failed —
   * that would wrongly flip a 'reverted' firing to 'unverifiable' over a
   * cosmetic step. `withMessageFile` sidesteps the argv length ceiling a long
   * test-output tail can hit; `--cleanup=whitespace` keeps a line starting
   * with '#' (a vitest/markdown heading in the tail) from being read as a git
   * comment and dropped, same reasoning as {@link tag}'s own use of it.
   */
  private async appendRevertReason(reason: string): Promise<void> {
    try {
      const current = await git(this.repo, ['log', '-1', '--format=%B']);
      if (current.exitCode !== 0) return;
      const amended = `${current.stdout.trimEnd()}\n\n${reason}`;
      await withMessageFile(amended, (file) =>
        git(this.repo, ['commit', '--amend', '-F', file, '--cleanup=whitespace']),
      );
    } catch {
      /* the revert already succeeded; losing the reason trailer is not a revert failure */
    }
  }

  /**
   * Whether the repo already has any git remote configured — the GITHUB SYNC
   * feature's (`github-sync.ts`'s `planGithubSync`) "create vs re-sync"
   * decision input: no remote plans `gh repo create --source --push`, an
   * existing one plans a plain `git push`. Returns false on a non-repo path
   * or a repo with zero remotes rather than throwing.
   */
  async hasRemote(): Promise<boolean> {
    const { stdout, exitCode } = await git(this.repo, ['remote']);
    // Stryker disable next-line ConditionalExpression, MethodExpression: the
    // same shape as isDirty below — a failure leaves stdout empty, and `git
    // remote` prints either nothing or real names, never whitespace alone.
    return exitCode === 0 && stdout.trim().length > 0;
  }

  /**
   * Pushes one branch to `origin`, reporting the outcome instead of
   * throwing. The landing ritual's missing leg (FAILURE-DOCTRINE row 8,
   * "landing push-leg failing silently — GitHub a day stale"): the panel
   * merged into the base branch LOCALLY and stopped, so an operator who
   * clicked "Execute landing → main" saw a green land while GitHub knew
   * nothing. The `postPushWatch` hook next to that merge is even named for
   * a push that never happened.
   *
   * Never forces, and never guesses a ref: the caller names the branch it
   * just landed into. A non-fast-forward is reported as its own outcome
   * rather than an error string to grep, because "someone else pushed
   * first" has a specific remedy (integrate, then land again) that a
   * generic failure cannot offer.
   */
  async pushBranch(branch: string): Promise<GitPushResult> {
    // Git LFS uploads a branch's large files from its pre-push hook, and the
    // engine's git runs no hook (git-pins.ts, THREAT-MODEL T17): the files go
    // up here first, or the remote would hold pointers with nothing behind
    // them.
    if (await this.routesFilesThroughLfs(branch)) {
      const upload = await git(this.repo, ['lfs', 'push', 'origin', branch]);
      if (upload.exitCode !== 0) {
        return {
          ok: false,
          nonFastForward: false,
          detail: `git lfs push failed: ${gitFailureReason(upload)}`,
        };
      }
    }
    const { stdout, stderr, exitCode } = await git(this.repo, ['push', 'origin', branch]);
    if (exitCode === 0) return { ok: true, nonFastForward: false, detail: 'pushed' };
    return describePushFailure(`${stdout}\n${stderr}`);
  }

  /** True when a .gitattributes file at `branch` sends files through Git
   *  LFS (`filter=lfs`, the line `git lfs track` writes). Plain git answers,
   *  so git-lfs, slow to start, only runs where LFS is in use. A missing
   *  branch reads as false; its push then fails on its own. */
  private async routesFilesThroughLfs(branch: string): Promise<boolean> {
    const { exitCode } = await git(this.repo, [
      'grep',
      '-q',
      '--fixed-strings',
      'filter=lfs',
      branch,
      '--',
      ':(glob)**/.gitattributes',
    ]);
    return exitCode === 0;
  }

  async stashLeftovers(message: string): Promise<boolean> {
    const { exitCode } = await git(this.repo, [
      'stash',
      'push',
      '--include-untracked',
      '-m',
      message,
    ]);
    return exitCode === 0 && !(await this.isDirty());
  }

  async isDirty(): Promise<boolean> {
    const { stdout, exitCode } = await git(this.repo, ['status', '--porcelain']);
    // Stryker disable next-line ConditionalExpression, MethodExpression:
    // `git status --porcelain` writes every failure (non-repo path) to
    // stderr with an EMPTY stdout, so `stdout.trim().length > 0` (or the
    // untrimmed equivalent) already evaluates to `false` in every reachable
    // failure case; on success, `--porcelain` output is either genuinely
    // empty (clean tree) or real non-whitespace entries (dirty tree) — never
    // whitespace-only — so trimming never changes whether length is 0.
    return exitCode === 0 && stdout.trim().length > 0;
  }

  async dirtyPaths(): Promise<readonly string[]> {
    // `--untracked-files=all` — without it, an entirely-untracked directory
    // collapses to one `?? dir/` entry instead of the individual files inside,
    // which would make an add-only change inside a NEW directory invisible to
    // the before/after diff RemediatingGate relies on.
    const { stdout, exitCode } = await git(this.repo, [
      'status',
      '--porcelain',
      '--untracked-files=all',
    ]);
    // Stryker disable next-line ConditionalExpression: same fact as
    // changedFiles above — a failed status leaves stdout empty, and the
    // parse below reads '' as [].
    if (exitCode !== 0) return [];
    return stdout
      .split('\n')
      .map((line) => line.slice(3))
      .filter((path) => path !== '')
      .map((path) => {
        // A rename/copy entry reads "orig -> new" — the new path is the one
        // that actually needs (re-)staging.
        const arrow = path.indexOf(' -> ');
        return arrow === -1 ? path : path.slice(arrow + 4);
      });
  }

  /**
   * Stage and commit ONLY the given paths — the scoped-ritual primitive
   * (RITUAL SWEEP fix): a post-flight ritual must never sweep unrelated
   * working-tree state into its own commit the way the whole-tree
   * checkpoint staging would. Returns false (no commit) when the paths hold
   * no changes — a clean ritual is a no-op, not an error; other failures
   * (hook rejection) throw like commitAll.
   */
  async commitPaths(paths: readonly string[], message: string): Promise<boolean> {
    await git(this.repo, ['add', '--', ...paths]);
    // Scope the emptiness probe to the paths, not the whole index: unrelated
    // work a supervising agent (or the operator) pre-staged before the ritual
    // fired leaves the index non-empty, and a whole-index probe would fall
    // through to `git commit -- <paths>` — which finds nothing under the
    // pathspec and throws. Scoped, the clean ritual stays a no-op (RITUAL SWEEP).
    const staged = await git(this.repo, ['diff', '--cached', '--quiet', '--', ...paths]);
    if (staged.exitCode === 0) return false; // nothing staged under these paths
    const { exitCode, stdout, stderr } = await git(this.repo, [
      'commit',
      '--signoff',
      '-m',
      message,
      '--',
      ...paths,
    ]);
    if (exitCode !== 0) {
      throw new Error(
        `git commit (scoped) failed (exit ${exitCode}): ${gitFailureReason({ stdout, stderr })}`,
      );
    }
    return true;
  }

  async commitAll(message: string): Promise<void> {
    await git(this.repo, ['add', '-A']);
    // --signoff: the DCO trailer this repo's commit-msg hook asks of every
    // commit (commitlint.config.js). The engine's own git runs no hook
    // (git-pins.ts), so the flag, not the hook, is what keeps an engine
    // commit acceptable when it reaches a pull request's commitlint.
    const { exitCode, stdout, stderr } = await git(this.repo, [
      'commit',
      '--signoff',
      '-m',
      message,
    ]);
    if (exitCode !== 0) {
      throw new Error(
        `git commit (checkpoint) failed (exit ${exitCode}): ${gitFailureReason({ stdout, stderr })}`,
      );
    }
  }

  /** Files changed/insertions/deletions between two refs — degrades to all-zero on an invalid range rather than throwing. */
  async diffstat(fromRef: string, toRef: string): Promise<DiffStat> {
    const { stdout, exitCode } = await git(this.repo, ['diff', '--shortstat', fromRef, toRef]);
    // Stryker disable next-line ConditionalExpression: an invalid ref writes
    // "fatal: ambiguous argument" to stderr with an EMPTY stdout, and
    // `parseShortstat('')` already yields all-zero — skipping this early
    // return reaches the identical result via the fallback regexes below.
    if (exitCode !== 0) return { filesChanged: 0, insertions: 0, deletions: 0 };
    return parseShortstat(stdout);
  }

  /**
   * Per-file line ranges `ref` changed relative to `base`'s CURRENT tree — a
   * plain two-tree diff (`git diff base ref`), not a merge-base-anchored
   * `base...ref`, since every sibling flight branch is compared against the
   * SAME base tip and needs ranges in that one shared coordinate system to
   * be comparable against each other (the landing-time hunk overlap
   * detector's data source, narrowing `commitsAhead`'s file-level warning
   * down to files whose actual changed lines intersect). `--unified=0` keeps
   * each hunk's range tight to only the changed lines, not the context git
   * would otherwise pad it with. Degrades to an empty map on an invalid
   * ref/non-repo path rather than throwing.
   */
  async changedLineRanges(
    base: string,
    ref: string,
  ): Promise<ReadonlyMap<string, readonly LineRange[]>> {
    const { stdout, exitCode } = await git(this.repo, [
      'diff',
      '--unified=0',
      '--no-color',
      base,
      ref,
    ]);
    // Stryker disable next-line ConditionalExpression: same fact as
    // changedFiles above — a failed diff leaves stdout empty, and
    // parseHunkRanges('') is already an empty map.
    if (exitCode !== 0) return new Map();
    return parseHunkRanges(stdout);
  }

  /**
   * The last `count` commits (newest first), each with the file paths it
   * touched — feeds the board/git reconciliation proposal (BACKLOG-999 "Board
   * hygiene"): interactive-session work has no METRICS line, so it needs a
   * title↔subject fuzzy match against real commit history instead, with the
   * changed file paths as a fallback signal for a commit whose subject is
   * generic (e.g. a WIP checkpoint — see `reconcile.ts`'s `filePathMatchesTitle`).
   * Degrades to `[]` on an invalid repo rather than throwing.
   */
  async recentCommits(count: number): Promise<readonly CommitWithFiles[]> {
    const { stdout, exitCode } = await git(this.repo, [
      'log',
      `-${count}`,
      `--format=${RECORD_SEP}%h%x1f%s`,
      '--name-only',
    ]);
    // Stryker disable next-line ConditionalExpression: an invalid revision
    // (e.g. no commits yet) writes to stderr with an EMPTY stdout, and
    // `parseCommitLog('')` already yields `[]` — skipping this early return
    // reaches the identical `[]` via the parser's own leading-segment filter.
    if (exitCode !== 0) return [];
    return parseCommitLog(stdout);
  }

  /**
   * Commits reachable from `ref` (default `HEAD`) but not from `base` (newest
   * first), each with the file paths it touched — the "unmerged commits" list
   * a LANDING card needs to preview what a flight branch would bring into
   * `base` before the operator confirms the merge. The optional `ref` widens
   * this past "my own checked-out branch": passing a SIBLING branch name
   * reads that branch's own unlanded commits without checking it out —
   * refs are shared across a repo's linked worktrees, so no worktree path is
   * needed (the landing-time same-file overlap detector's data source,
   * RESEARCH-LIBRARY fleet anti-duplication, defense-stack item 3). Degrades
   * to `[]` when `base` or `ref` doesn't exist (not yet fetched, typo'd) or
   * `ref` is already even with `base`, rather than throwing — an
   * unmergeable-looking preview is just an empty list, not an error.
   *
   * Uses `--name-status` (not `--name-only`, unlike {@link recentCommits}):
   * git's default rename detection collapses a renamed file down to only its
   * NEW path under `--name-only`, which would make the overlap detector
   * blind to a sibling that independently edited the file under its FORMER
   * path — a real same-file collision with an empty set intersection.
   * `parseCommitLogWithRenames` lists BOTH paths for a rename/copy so that
   * intersection still catches it.
   */
  // Stryker disable next-line StringLiteral: `base..` with an empty right
  // side already means `base..HEAD` to git, so an emptied default reaches the
  // identical range — the literal is documentation, not behaviour.
  async commitsAhead(base: string, ref = 'HEAD'): Promise<readonly CommitWithFiles[]> {
    const { stdout, exitCode } = await git(this.repo, [
      'log',
      `${base}..${ref}`,
      `--format=${RECORD_SEP}%h%x1f%s`,
      '--name-status',
    ]);
    // Stryker disable next-line ConditionalExpression: a `base` that doesn't
    // exist writes to stderr with an EMPTY stdout, and
    // `parseCommitLogWithRenames('')` already yields `[]` — skipping this
    // early return reaches the identical `[]` via the parser's own
    // leading-segment filter.
    if (exitCode !== 0) return [];
    return parseCommitLogWithRenames(stdout);
  }

  /**
   * The branch HEAD currently points at (e.g. `autopilot/flight`) — the
   * LANDING card's "what am I about to merge" label. Returns `'HEAD'` for a
   * detached HEAD (git's own `--abbrev-ref` behavior) and `''` on a non-repo
   * path rather than throwing.
   */
  async currentBranch(): Promise<string> {
    const { stdout, exitCode } = await git(this.repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
    return exitCode === 0 ? stdout.trim() : '';
  }

  /**
   * Full patch (commit message + diff) for a single ref — the DELIVERABLE
   * verifier's cheap grep target (BACKLOG web-msnqeei0-71zb5a): a
   * `"completion":"complete"` claim on a task whose title carries a
   * DELIVERABLE clause is checked against this text instead of trusted on
   * the agent's word alone. Returns '' on an invalid ref/non-repo path
   * rather than throwing — an unreadable patch just fails the grep, same as
   * a patch that genuinely doesn't mention the clause.
   */
  async showPatch(ref: string): Promise<string> {
    const { stdout, exitCode } = await git(this.repo, ['show', ref]);
    // Stryker disable next-line ConditionalExpression: unlike `rev-parse`,
    // `git show` never echoes its argument back to stdout on failure
    // (verified for both an invalid sha and an unborn-HEAD repo) — stdout is
    // always '' whenever exitCode isn't 0, so this ternary can't be observed
    // to pick the wrong branch.
    return exitCode === 0 ? stdout : '';
  }

  /**
   * Full content of a file as committed at HEAD — the executable-DELIVERABLE
   * predicate evaluator's read target (flight/deliverable-predicates.ts): a
   * measurable claim like "under 300 lines" is counted against the tree the
   * firing actually shipped, not the agent's word. Returns '' for a missing
   * path or non-repo, mirroring showPatch — an unreadable file simply fails
   * the measurement.
   */
  async showFile(path: string): Promise<string> {
    const { stdout, exitCode } = await git(this.repo, ['show', `HEAD:${path}`]);
    // Stryker disable next-line ConditionalExpression: same shape as
    // showPatch above — `git show` writes every failure to stderr with an
    // EMPTY stdout, so the ternary can't be observed picking a wrong branch.
    return exitCode === 0 ? stdout : '';
  }

  /**
   * Tracked files matching any of the given pathspecs (a star-slash-name
   * pattern resolves a bare basename to its committed location) — the
   * predicate evaluator's resolver. `--` guards against a pattern lexing as an option;
   * `-z` NUL-separation survives any filename. Returns [] on a non-repo path
   * or when nothing matches — both are "no committed file", not errors.
   */
  async lsFiles(patterns: readonly string[]): Promise<readonly string[]> {
    const { stdout, exitCode } = await git(this.repo, ['ls-files', '-z', '--', ...patterns]);
    // Stryker disable next-line ConditionalExpression: `git ls-files` writes
    // every failure (non-repo path, bad pathspec) to stderr with an EMPTY
    // stdout, and ''.split('\0') is [''] which the length filter below
    // already discards — skipping this early return reaches the same [].
    if (exitCode !== 0) return [];
    return stdout.split('\0').filter((f) => f.length > 0);
  }

  /**
   * The most recently CREATED tag (by creation date, not name) — the CURRENT
   * ROUND view's boundary (web-msntc6cx-yios2n's "since last release tag"),
   * a non-destructive alternative to wiping firing history for a fresh-looking
   * count. `creatordate` covers annotated and lightweight tags identically
   * (git falls back to the commit date for a lightweight tag automatically).
   * Returns null when the repo has no tags yet or isn't a repo at all —
   * "no round boundary defined" is a normal state, not an error.
   */
  async lastTag(): Promise<TagRef | null> {
    const { stdout, exitCode } = await git(this.repo, [
      'for-each-ref',
      '--sort=-creatordate',
      '--count=1',
      '--format=%(refname:short)\t%(creatordate:unix)',
      'refs/tags',
    ]);
    // Stryker disable next-line ConditionalExpression: a non-repo path writes
    // to stderr with an EMPTY stdout, and the `!line` guard below already
    // returns `null` for that same empty stdout — this guard can't
    // independently observe a different outcome.
    if (exitCode !== 0) return null;
    // Stryker disable next-line MethodExpression: `Number()` already trims
    // surrounding whitespace per the spec (verified: `Number('123\n') ===
    // 123`), and `name` (the field before the tab) never has trailing
    // whitespace to strip — this `.trim()` changes nothing `!line`,
    // `line.split('\t')`, or `Number(atSeconds)` below can observe.
    const line = stdout.trim();
    // Stryker disable next-line ConditionalExpression: the only way `line` is
    // empty is the same no-tags/non-repo case the `exitCode !== 0` guard
    // above already returns `null` for when it fires — and when it's
    // deliberately bypassed to test THIS mutant, an empty `line` still routes
    // to `null` via the `!name` guard below (`''.split('\t')` yields a falsy
    // `name`), so this guard is a redundant backstop either way.
    if (!line) return null;
    const [name, atSeconds] = line.split('\t');
    const at = Number(atSeconds);
    // Stryker disable next-line ConditionalExpression, LogicalOperator:
    // `for-each-ref`'s fixed `%(refname:short)\t%(creatordate:unix)` format
    // guarantees a non-empty name and a numeric creatordate for any tag it
    // lists at all — the only way either half could fail is the empty-stdout
    // case the `!line` guard above already returns `null` for.
    if (!name || !Number.isFinite(at)) return null;
    return { name, at: at * 1000 };
  }

  /**
   * The branch a flight branch would merge into — the LANDING card's "what
   * would this ship on top of" anchor for `commitsAhead`/`diffstat`. Checked
   * as local refs in preference order ('main' then 'master', the two
   * conventional defaults), not `init.defaultBranch` (an ambient/global
   * setting, unset in CI and irrelevant to which branches actually exist in
   * THIS repo). Returns '' when neither exists (e.g. a repo with only the
   * flight branch) rather than throwing.
   */
  async defaultBranch(): Promise<string> {
    for (const candidate of ['main', 'master']) {
      const { exitCode } = await git(this.repo, [
        'rev-parse',
        '--verify',
        '--quiet',
        `refs/heads/${candidate}`,
      ]);
      if (exitCode === 0) return candidate;
    }
    return '';
  }

  /**
   * Lands the checked-out branch onto `base` (BACKLOG web-msnqeegt-ki7dm0,
   * "Landing EXECUTE v3"): checks `base` out, merges the branch in with
   * `--no-ff --signoff` (this repo's own merge convention — see `chore: land
   * ...` in git history — and required by the commit-msg hook's
   * `Signed-off-by:` rule), then force-moves the branch onto the new `base`
   * tip and checks it back out, so the next flight continues from the landed
   * history. Additive: never `reset --hard`s; a merge conflict is
   * `--abort`ed and the tree is returned to the branch untouched. Refuses
   * (`ok: false`, touches nothing) up front when the tree is dirty or there
   * is no branch distinct from `base` checked out — callers are expected to
   * gate this behind a green verification gate (see `executeLanding`).
   */
  async land(base: string, message?: string): Promise<LandResult> {
    const branch = await this.currentBranch();
    if (!branch || branch === base) {
      return {
        ok: false,
        details: `nothing to land: no branch distinct from '${base}' is checked out (got '${branch || '(detached)'}')`,
      };
    }
    if (await this.isDirty()) {
      return { ok: false, details: DIRTY_TREE_REFUSAL };
    }

    const checkout = await git(this.repo, ['checkout', base]);
    if (checkout.exitCode !== 0) {
      return {
        ok: false,
        details: `checkout of '${base}' failed (exit ${checkout.exitCode}): ${gitFailureReason(checkout)}`,
      };
    }

    const merge = await git(this.repo, [
      'merge',
      '--no-ff',
      '--signoff',
      '-m',
      message ?? `chore: land ${branch} into ${base}`,
      branch,
    ]);
    if (merge.exitCode !== 0) {
      const undo = await git(this.repo, ['merge', '--abort']);
      const back = await git(this.repo, ['checkout', branch]);
      const wayOn = afterFailedMerge({
        branch,
        base,
        isUndone: undo.exitCode === 0,
        isBack: back.exitCode === 0,
      });
      return {
        ok: false,
        details: `merge of '${branch}' into '${base}' failed (exit ${merge.exitCode}): ${gitFailureReason(merge)}\n${wayOn}`,
      };
    }

    const advance = await git(this.repo, ['branch', '-f', branch, base]);
    if (advance.exitCode !== 0) {
      await git(this.repo, ['checkout', branch]);
      return {
        ok: false,
        details: `landed onto '${base}' but failed to fast-forward '${branch}' (exit ${advance.exitCode}): ${gitFailureReason(advance)}`,
      };
    }

    const back = await git(this.repo, ['checkout', branch]);
    if (back.exitCode !== 0) {
      return {
        ok: false,
        details: `landed and advanced '${branch}' but failed to check it back out (exit ${back.exitCode}): ${gitFailureReason(back)}`,
      };
    }

    return { ok: true, details: `landed ${branch} onto ${base}` };
  }

  /**
   * Creates an annotated tag at HEAD (BACKLOG web-msnshavs-z0obmh, "Release
   * automation") — `docs/RELEASING.md`'s "Git tags" table. Name-agnostic:
   * `release.ts`'s `executeRelease` calls this once for the `v<semver>`
   * release tag and, when the caller names a milestone, a second time for
   * the paired `m<N>` tag at the same HEAD (`notes`, just below, covers the
   * attestation leg). Refuses (`ok: false`, touches nothing) when `name`
   * already exists rather than silently overwriting a tag that may anchor a
   * prior release — same fail-loud-on-conflict stance as `land`'s dirty-tree
   * refusal.
   */
  async tag(name: string, message: string): Promise<CreateTagResult> {
    const existing = await git(this.repo, [
      'rev-parse',
      '--verify',
      '--quiet',
      `refs/tags/${name}`,
    ]);
    if (existing.exitCode === 0) {
      return { ok: false, details: `tag '${name}' already exists` };
    }

    const create = await withMessageFile(message, (file) =>
      // --cleanup=whitespace: git's default cleanup treats ANY line whose
      // first character is the comment char as commentary and drops it
      // whole, with no regard for what follows — a release note's markdown
      // "### Added"/"### Fixed" headings (release.ts's groupedReleaseNotes)
      // start with '#' too, so the default silently flattened them into one
      // bullet list (board web-mtongs56-uswvds). whitespace mode still trims
      // leading/trailing blank lines and collapses runs of blanks, it just
      // stops treating a markdown heading as a comment.
      git(this.repo, ['tag', '-a', name, '-F', file, '--cleanup=whitespace']),
    );
    if (create.exitCode !== 0) {
      return {
        ok: false,
        details: `git tag failed (exit ${create.exitCode}): ${gitFailureReason(create)}`,
      };
    }

    return { ok: true, details: `created annotated tag '${name}' at HEAD` };
  }

  /**
   * Verifies the signature on an existing tag (`git verify-tag --raw`) and
   * reports it, never throws — board web-mtq0rtub-jxpptv, FOUNDATION 3/3,
   * `docs/RELEASING.md`'s "Signed tags". `release.ts`'s `executeRelease`
   * calls this on the `v<semver>` tag it just created, so the RELEASE panel
   * says whether the tag is signed and by which key. Signing needs no code
   * of its own: `tag` above runs `git tag -a`, which git signs whenever
   * `tag.gpgSign` is true and `user.signingkey` names the operator's key —
   * so an unsigned tag here is a configuration fact, reported as one. Once
   * `docs/SIGNING-KEY.asc` is published, a verified signature is also held
   * to that key ({@link readPublishedSigningKey}, read only when there is a
   * verified signature to hold). See {@link readTagSignature} for exactly
   * what passes.
   */
  async verifyTag(name: string): Promise<CreateTagResult> {
    const verify = await git(this.repo, ['verify-tag', '--raw', name]);
    const published = verify.exitCode === 0 ? await readPublishedSigningKey(this.repo) : undefined;
    return readTagSignature(name, verify.exitCode, verify.stderr, published);
  }

  /**
   * Attaches a `git notes add` attestation to `commitish` — `docs/
   * RELEASING.md`'s "Git notes" section, the third leg of the tags / commits
   * / notes version-management triad (BACKLOG web-msnshavs-z0obmh, "Release
   * automation"). Refuses (`ok: false`, touches nothing) when a note already
   * exists at that commit rather than silently overwriting a prior
   * attestation — same fail-loud-on-conflict stance as `tag`.
   */
  async notes(commitish: string, message: string): Promise<CreateTagResult> {
    const existing = await git(this.repo, ['notes', 'show', commitish]);
    if (existing.exitCode === 0) {
      return { ok: false, details: `a note already exists on '${commitish}'` };
    }

    const add = await withMessageFile(message, (file) =>
      git(this.repo, ['notes', 'add', '-F', file, commitish]),
    );
    if (add.exitCode !== 0) {
      return {
        ok: false,
        details: `git notes add failed (exit ${add.exitCode}): ${gitFailureReason(add)}`,
      };
    }

    return { ok: true, details: `attached a note to '${commitish}'` };
  }
}

/**
 * Shared by {@link GitVcs.recentCommits} and {@link GitVcs.commitsAhead} —
 * both emit the same `RECORD_SEP`/`SEP`-delimited `--name-only` log format.
 *
 * No `.trim()` on either the per-record or per-file strings below: the only
 * whitespace `--name-only`'s RECORD_SEP-prefixed format ever produces is a
 * single trailing `\n` (verified — no leading whitespace, no `\r`), and every
 * downstream step already discards it identically whether trimmed first or
 * not (`indexOf('\n')` finds the same header boundary either way; the extra
 * empty string a trailing `\n` adds to `.split('\n')` is filtered out below
 * regardless). And only one guard is needed against the empty leading
 * segment `split(RECORD_SEP)` always yields before any real record (the
 * format string opens with RECORD_SEP) — the final `.filter` here catches it
 * via its empty `shortSha`, so an earlier `record.length > 0` filter would
 * only ever be a redundant backstop.
 *
 * No `headerEnd === -1` special case either: every real record has a
 * trailing `\n` (see above), so `indexOf('\n')` only ever returns -1 for
 * that same empty leading artifact, where `record` is `''` — and `''.slice(0,
 * -1)` and `''.slice(0)` both evaluate to `''` too, the exact same header/
 * files starting point the explicit `[] : record` branches produced.
 */
function parseCommitLog(stdout: string): readonly CommitWithFiles[] {
  return stdout
    .split(RECORD_SEP)
    .map((record) => {
      const headerEnd = record.indexOf('\n');
      const [shortSha, subject] = record.slice(0, headerEnd).split(SEP);
      const files = record
        .slice(headerEnd + 1)
        .split('\n')
        .filter((f) => f.length > 0);
      // Stryker disable next-line StringLiteral: `header.split(SEP)` always
      // has at least the pre-SEP segment as `shortSha`, and once `headerEnd
      // !== -1` (the only way `subject` could be missing at all), the format
      // string guarantees a `%x1f%s` segment exists — both fallbacks are
      // unreachable defensive typing for `string | undefined`.
      return { shortSha: shortSha ?? '', subject: subject ?? '', files };
    })
    .filter((c) => c.shortSha.length > 0);
}

/**
 * Parses `--name-status` log output — used only by {@link GitVcs.commitsAhead}.
 * Same record framing as {@link parseCommitLog} (RECORD_SEP-delimited header,
 * one status line per changed path), but each status line is
 * `<status>\t<path>` for an add/modify/delete, or `<status>\t<old>\t<new>`
 * for a rename/copy (`R`/`C`, each followed by a similarity percentage git
 * strips no differently here) — both paths are pushed for the latter so a
 * rename's OLD path stays visible to a path-based intersection even though
 * git's own rename detection would otherwise report only the new one.
 */
export function parseCommitLogWithRenames(stdout: string): readonly CommitWithFiles[] {
  return (
    stdout
      .split(RECORD_SEP)
      // The empty segment `split` yields before the first record separator.
      .filter((record) => record.length > 0)
      .map((record) => {
        // `split('\n')` always yields at least one element, so the header is
        // never undefined — the tuple assertion says so instead of a runtime
        // fallback no input can reach.
        const [header, ...lines] = record.split('\n') as [string, ...string[]];
        const [shortSha, subject = ''] = header.split(SEP) as [string, ...string[]];
        const files: string[] = [];
        for (const line of lines) {
          // `<status>\t<path>` for an add/modify/delete, `<status>\t<old>\t<new>`
          // for a rename/copy: every column after the status is a path worth
          // listing, so the status itself never needs inspecting.
          const [, ...paths] = line.split('\t');
          for (const path of paths) {
            if (path.length > 0) files.push(path);
          }
        }
        return { shortSha, subject, files };
      })
  );
}

/**
 * Synchronous HEAD reader for the flight containment audit (a cheap between-firing
 * check). Returns '' when the path is not a git repo or git is unavailable — a
 * non-repo that never changes is simply never a breach.
 */
export class GitHeadReader implements HeadReader {
  headOf(repoPath: string): string {
    try {
      return execFileSync('git', [...ENGINE_GIT_PINS, '-C', repoPath, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
        // Stryker disable next-line BooleanLiteral: same reasoning as git()'s
        // own windowsHide — invisible to the returned sha or the catch below.
        windowsHide: true,
        // Stryker disable next-line ArrayDeclaration, StringLiteral: Node
        // falls back to default stdio behavior for a missing/invalid array
        // element (verified: `stdio: []` and an invalid stdio[2] value both
        // still return the real HEAD sha here) — neither mutation is
        // observable through this method's string return value.
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      return '';
    }
  }
}
