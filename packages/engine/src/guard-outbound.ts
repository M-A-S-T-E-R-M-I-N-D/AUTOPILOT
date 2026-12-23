// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * A firing sends nothing. It commits; a person decides what leaves the
 * computer. So the guard refuses every way git has to send commits, and every
 * GitHub CLI command except the ones known to only read.
 *
 * The engine's own pushes (a landing, a contribution the operator confirmed)
 * do not pass through the guard and keep working. Like every rule in
 * `guard.ts` this reads the text of a command: a script or a program that
 * sends by itself is not seen (THREAT-MODEL T20).
 */

import {
  ShellTooDeepError,
  isShellProgram,
  programName,
  runsText,
  shellCommands,
  type Dialect,
  type Words,
} from './guard-shell.js';

/** Words in front of a command that leave the next word as the command. */
const KEYWORDS = new Set('then do else elif if while until ! coproc return try finally'.split(' '));
/** Programs that start the command named somewhere after their own options. */
const LAUNCHERS = new Set(
  (
    'env command exec builtin time nohup sudo doas nice ionice timeout xargs winpty stdbuf setsid ' +
    'unbuffer flock parallel watch busybox start start-process saps'
  ).split(' '),
);
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;
/** PowerShell: `$out = git push`, `[string]$out = …`, or `$out=git push` in one word. */
const POWERSHELL_VARIABLE = /^(?:\[[\w.[\]]+\])?\$[\w:]+(?:\+?=)?/;

const GIT_OPTIONS_WITH_VALUE = new Set(
  '-C -c --git-dir --work-tree --namespace --super-prefix --exec-path --config-env --attr-source'.split(
    ' ',
  ),
);
const GIT_SENDERS = new Set(['push', 'send-pack', 'http-push', 'send-email']);
/** Subcommands of other git programs that send. */
const GIT_NESTED_SENDERS: Readonly<Record<string, string>> = {
  subtree: 'push',
  lfs: 'push',
  svn: 'dcommit',
};

/** The `gh` commands that only read. Everything else, extensions included, is refused. */
const GH_READS: Readonly<Record<string, readonly string[]>> = {
  attestation: ['verify', 'download', 'trusted-root'],
  auth: ['status'],
  cache: ['list'],
  config: ['get', 'list'],
  extension: ['list', 'search'],
  gist: ['view', 'list'],
  issue: ['view', 'list', 'status'],
  label: ['list'],
  org: ['list'],
  pr: ['view', 'list', 'status', 'diff', 'checks', 'checkout'],
  project: ['view', 'list', 'field-list', 'item-list'],
  release: ['view', 'list', 'download', 'verify', 'verify-asset'],
  repo: ['view', 'list', 'clone'],
  ruleset: ['view', 'list', 'check'],
  run: ['view', 'list', 'watch', 'download'],
  secret: ['list'],
  variable: ['get', 'list'],
  workflow: ['view', 'list'],
};
const GH_READ_GROUPS = new Set(['search', 'status', 'version', 'help', 'completion']);

function isGitSend(args: Words, depth: number): string | null {
  let i = 0;
  while (args[i]?.startsWith('-')) {
    // `-c alias.x=push` would give the push another name.
    if (args[i] === '-c' && /^alias\./i.test(args[i + 1] ?? '')) return 'git -c alias';
    i += GIT_OPTIONS_WITH_VALUE.has(args[i]!) ? 2 : 1;
  }
  const [name = '', ...rest] = args.slice(i);
  if (GIT_SENDERS.has(name)) return `git ${name}`;
  const nested = GIT_NESTED_SENDERS[name];
  if (nested !== undefined && rest.includes(nested)) return `git ${name} ${nested}`;
  const started = commandGitRuns(name, rest);
  return started === '' ? null : findSend(started, depth + 1, 'bash');
}

/** The command that `git submodule foreach`, `git bisect run` or `git rebase -x` starts. */
function commandGitRuns(name: string, rest: Words): string {
  const after = (word: string): Words =>
    rest.includes(word) ? rest.slice(rest.indexOf(word) + 1) : [];
  if (name === 'submodule')
    return after('foreach')
      .filter((w) => !w.startsWith('--'))
      .join(' ');
  if (name === 'bisect') return after('run').join(' ');
  if (name !== 'rebase') return '';
  return rest
    .map((w, i) =>
      /^(?:-x|--exec)$/.test(w)
        ? (rest[i + 1] ?? '')
        : (/^(?:-x|--exec=)(.+)$/s.exec(w)?.[1] ?? ''),
    )
    .join('\n');
}

/** The value of `-X POST`, `-XPOST`, `--method POST` or `--method=POST`; the last one counts. */
function ghApiMethod(args: Words): string | null {
  const i = args.map((w) => /^(?:-i?X|--method(?:=|$))/.test(w)).lastIndexOf(true);
  if (i === -1) return null;
  const value = args[i]!.replace(/^(?:-i?X=?|--method=?)/, '');
  return (value === '' ? (args[i + 1] ?? '') : value).toUpperCase();
}

/** `gh api` reads with GET, and turns into POST by itself once it has a field. */
function isGhApiRead(args: Words): boolean {
  const method = ghApiMethod(args);
  if (method !== null && method !== 'POST') return method === 'GET' || method === 'HEAD';
  const hasInput = args.some((w) => /^--input(?:=|$)/.test(w));
  const hasField = args.some((w) => /^(?:-i?[fF]|--(?:raw-)?field(?:=|$))/.test(w));
  if (method === null && !hasInput && !hasField) return true;
  // GraphQL reads are POST requests too, when the query can be read here.
  const isQuery = args.includes('graphql') && !hasInput && args.some(isReadableQuery);
  return isQuery && !args.some((w) => /\bmutation\b/i.test(w));
}

/** A `query=…` with its text: that has a `{`, which one in a file (`query=@x`)
 *  or in a variable (`query=$Q`) has not. */
function isReadableQuery(word: string): boolean {
  const at = word.indexOf('query=');
  if (at === -1 || word[at + 6] === '@') return false;
  return word
    .slice(at)
    .replace(/\$\{[^{}]*\}/g, '')
    .includes('{');
}

function isGhWrite(args: Words): string | null {
  // A last `--help` prints and stops, unless an option before it takes it as a value.
  if (/^(?:--help|-h)$/.test(args.at(-1) ?? '') && !args.at(-2)?.startsWith('-')) return null;
  let i = 0;
  while (args[i]?.startsWith('-')) i += /^(?:-R|--repo)$/.test(args[i]!) ? 2 : 1;
  const [group, action = ''] = args.slice(i);
  if (group === undefined || GH_READ_GROUPS.has(group)) return null;
  if (group === 'api') return isGhApiRead(args.slice(i + 1)) ? null : 'gh api';
  if (Object.hasOwn(GH_READS, group) && GH_READS[group]!.includes(action)) return null;
  return action.startsWith('-') || action === '' ? `gh ${group}` : `gh ${group} ${action}`;
}

/** The text a shell was told to run: `bash -c "…"`, `cmd /c …`, `powershell -Command …`. */
function shellPayload(args: Words, dialect: Dialect): string {
  const option =
    dialect === 'powershell' ? /^[-/]c(?:o[a-z]*)?$/i : /^(?:-[a-z]*c|\/{1,2}[ck]|-command)$/i;
  const flag = args.findIndex((w) => option.test(w));
  if (flag !== -1) return args.slice(flag + 1).join(' ');
  // `powershell "git push"` needs no option.
  const isFile = args.some((w) => /^-f/i.test(w));
  return dialect === 'powershell' && !isFile
    ? args.filter((w) => !w.startsWith('-')).join('\n')
    : '';
}

/** The words from the program's name on, without what may stand in front of it. */
function fromProgram(words: Words): Words {
  let i = 0;
  while (i < words.length && (ASSIGNMENT.test(words[i]!) || KEYWORDS.has(words[i]!.toLowerCase())))
    i += 1;
  const variable = POWERSHELL_VARIABLE.exec(words[i] ?? '')?.[0];
  if (variable === undefined) return words.slice(i);
  const rest = words.slice(i + 1);
  if (/^\+?=$/.test(rest[0] ?? '')) return rest.slice(1);
  return variable.endsWith('=') ? [words[i]!.slice(variable.length), ...rest] : words.slice(i);
}

/** The command behind `timeout 60 …`, `find … -exec …` and the like. */
function fromLaunched(words: Words): Words {
  const launcher = programName(words[0] ?? '');
  const isFind = launcher === 'find';
  if (!isFind && !LAUNCHERS.has(launcher)) return words;
  const from = isFind ? words.findIndex((w) => /^-(?:exec|ok)(?:dir)?$/.test(w)) : 0;
  if (from === -1) return [];
  // `Start-Process git -ArgumentList 'push','origin'`
  const all = /^(?:start-process|saps|start)$/.test(launcher)
    ? words.flatMap((w) => w.split(','))
    : words;
  const isTarget = (w: string): boolean =>
    runsText(w) || ['git', 'gh', 'eval'].includes(programName(w));
  const next = all.findIndex((w, at) => at > from && isTarget(w));
  return next === -1 ? [] : all.slice(next);
}

function programOf(words: Words): Words {
  return fromLaunched(fromProgram(words));
}

function sendIn(words: Words, depth: number, dialect: Dialect): string | null {
  const [name = '', ...args] = programOf(words);
  const program = programName(name);
  if (program === 'git') return isGitSend(args, depth);
  if (program === 'gh') return isGhWrite(args);
  if (isShellProgram(program)) {
    const inner = /^(?:pwsh|powershell)$/.test(program) ? 'powershell' : 'bash';
    return findSend(shellPayload(args, inner), depth + 1, inner);
  }
  if (program === 'trap') return findSend(args[0] ?? '', depth + 1, dialect);
  return program === 'eval' || runsText(program)
    ? findSend(args.join(' '), depth + 1, dialect)
    : null;
}

function findSend(command: string, depth: number, dialect: Dialect): string | null {
  const runsInput = (words: Words): boolean => runsText(programOf(words)[0] ?? '');
  for (const words of shellCommands(command, { dialect, depth, runsInput })) {
    const send = sendIn(words, depth, dialect);
    if (send !== null) return send;
  }
  return null;
}

const WHAT_TO_DO =
  'a firing sends nothing off this computer. Commit the work and stop there: the operator decides ' +
  'what is pushed, opened or answered, from the dashboard. If this was text for a file, write it ' +
  'with the Write tool.';

/** Why a shell command must be refused for sending something, or null. */
export function outboundDenial(command: string, dialect: Dialect = 'bash'): string | null {
  try {
    const send = findSend(command, 0, dialect);
    return send === null ? null : `\`${send}\` is refused, because ${WHAT_TO_DO}`;
  } catch (error) {
    if (error instanceof ShellTooDeepError) return `${error.message}, and ${WHAT_TO_DO}`;
    throw error;
  }
}
