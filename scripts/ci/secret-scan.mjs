// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * secret-scan — fail CI if a high-confidence credential pattern appears in a
 * tracked file. Deliberately format-based (not entropy/keyword heuristics) to
 * keep false positives near zero on our own source (PATTERNS-AND-STANDARDS §2).
 *
 * The scanner directory itself is excluded because it *contains* these patterns
 * as detection rules; those files are hand-audited.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const NUL = String.fromCharCode(0);

/** @type {{ id: string, re: RegExp }[]} */
const RULES = [
  // `(?: BLOCK)?` covers OpenPGP's armor header (RFC 9580 §6.2), which ends in
  // "PRIVATE KEY BLOCK" rather than "PRIVATE KEY" — `gpg --export-secret-keys`
  // is one flag from the public export docs/SIGNING-KEY.asc ships as.
  { id: 'private-key-block', re: /-----BEGIN(?: [A-Z0-9]+)* PRIVATE KEY(?: BLOCK)?-----/ },
  { id: 'aws-access-key-id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: 'github-token', re: /\bgh[posru]_[A-Za-z0-9]{36,}\b/ },
  { id: 'github-fine-grained-pat', re: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { id: 'slack-token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: 'stripe-secret-key', re: /\bsk_live_[0-9a-zA-Z]{24,}\b/ },
  { id: 'anthropic-api-key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { id: 'openai-api-key', re: /\bsk-[A-Za-z0-9]{48}\b/ },
  { id: 'openai-scoped-key', re: /\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}\b/ },
  { id: 'npm-token', re: /\bnpm_[A-Za-z0-9]{36}\b/ },
  {
    id: 'jwt',
    re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  },
  {
    id: 'slack-webhook',
    re: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]{20,}/,
  },
  {
    id: 'url-embedded-credentials',
    re: /:\/\/[^/\s:@]+:[^/\s:@]+@/,
  },
];

// Exclude only the hand-audited scanner files by exact path (they contain these
// patterns as detection rules). A prefix exclusion would silently exempt any
// future file dropped under scripts/ci/ — an allow-list scans new files by default.
export const EXCLUDED_FILES = new Set([
  'scripts/ci/secret-scan.mjs',
  'scripts/ci/validate-no-personal-paths.mjs',
  'scripts/ci/validate-configs.mjs',
  'scripts/ci/validate-spdx-headers.mjs',
]);
export const BINARY_EXT = /\.(png|jpe?g|gif|ico|woff2?|ttf|eot|pdf|zip|gz|tgz|db|wasm|node)$/i;

// Stryker disable all: `listTrackedFiles` shells out to `git ls-files` — it
// can only be exercised by running the gate for real. The logic it feeds,
// `findSecrets` (and its `redact` helper), IS mutation-tested
// (config/mutation/stryker.ci-secret-scan.config.mjs).
/** @returns {string[]} repo-relative tracked file paths */
function listTrackedFiles() {
  const out = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { windowsHide: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  return out.split(NUL).filter(Boolean);
}
// Stryker restore all

/**
 * Redact a matched secret to a safe evidence fingerprint — enough to confirm
 * a true positive (or spot a regex-precision bug) without printing the live
 * credential into CI logs, which are more widely retained/shared than the
 * tracked file itself.
 * @param {string} value
 * @returns {string}
 */
function redact(value) {
  if (value.length <= 8) return '*'.repeat(value.length);
  return `${value.slice(0, 4)}${'*'.repeat(value.length - 8)}${value.slice(-4)}`;
}

/**
 * Scan one file's text for credential patterns. Pure — no fs/git access — so
 * it can be unit-tested directly against fixture strings.
 * @param {string} text
 * @returns {{ line: number, rule: string, match: string }[]}
 */
export function findSecrets(text) {
  /** @type {{ line: number, rule: string, match: string }[]} */
  const findings = [];
  const lines = text.split('\n');
  // Stryker disable next-line EqualityOperator: the `<=` bound runs one extra
  // iteration over `lines[lines.length]`, which the `?? ''` below turns into
  // an empty line no RULES entry can match (every rule needs at least one
  // character) — no finding, no observable change. Its sibling `>=` mutant
  // behaves exactly like the `if (false)` ConditionalExpression mutant on
  // this same line (zero iterations, no findings), which secret-scan.test.ts's
  // positive fixtures DO kill, so nothing is lost by disabling the operator.
  for (let i = 0; i < lines.length; i++) {
    // Stryker disable next-line StringLiteral: the `''` fallback only exists
    // to satisfy noUncheckedIndexedAccess — every index the loop above reaches
    // is in bounds, so the fallback is never evaluated and no test can cover
    // a mutant sitting on it. The `??` -> `&&` LogicalOperator mutant on this
    // line stays live and IS killed (it blanks every line, so nothing matches).
    const line = lines[i] ?? '';
    for (const rule of RULES) {
      const m = rule.re.exec(line);
      if (m) {
        findings.push({ line: i + 1, rule: rule.id, match: redact(m[0]) });
      }
    }
  }
  return findings;
}

// Stryker disable all: `main` is the process shell — it reads every tracked
// file from disk and calls `process.exit`, so it can only be exercised by
// running the gate for real. The logic it delegates to, `findSecrets`, IS
// mutation-tested.
function main() {
  const files = listTrackedFiles();
  /** @type {{ file: string, line: number, rule: string, match: string }[]} */
  const findings = [];

  for (const file of files) {
    if (EXCLUDED_FILES.has(file)) continue;
    if (BINARY_EXT.test(file)) continue;

    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (text.includes(NUL)) continue; // skip binary files

    for (const finding of findSecrets(text)) {
      findings.push({ file, ...finding });
    }
  }

  if (findings.length > 0) {
    console.error(`secret-scan FAILED: ${findings.length} potential secret(s) found:`);
    for (const f of findings) {
      console.error(`  ${f.file}:${f.line}  [${f.rule}]  ${f.match}`);
    }
    console.error('\nRemove the secret, rotate it, and use the user keychain / env vars instead.');
    process.exit(1);
  }

  console.log(`secret-scan OK: clean (${files.length} tracked files scanned)`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
