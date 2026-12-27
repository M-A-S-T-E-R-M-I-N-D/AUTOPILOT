// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Where a path leads. `guard.ts` asks this for every path of a file tool and
 * for every word of a shell command that climbs with `..`, so that
 * `echo x > ../notes.txt` is refused like the same file by its full path.
 *
 * `../..` is ordinary work from `apps/dashboard`, so each word is read from the
 * folder the command stands in: the session's own, then every `cd` in the
 * command. Where that folder is not known (`cd "$DIR"`), or a path starts with
 * a variable, nothing is refused. Links and scripts are not followed. This is a
 * reading of the text, not a sandbox (THREAT-MODEL T1).
 */

import {
  ShellTooDeepError,
  isShellProgram,
  programName,
  runsText,
  shellSteps,
  type Dialect,
  type Words,
} from './guard-shell.js';

/** `..` as a whole step of a path: not `main..HEAD`, not `...`. */
const CLIMBS = /(?:^|[\\/])\.\.(?:[\\/]|$)/;
const ABSOLUTE = /^(?:[A-Za-z]:)?[\\/]/;
const HOME_SHORTHAND = /^~(?:[\\/]|$)/;
/** The folder a command stands in, by its variable. */
const WORKING_FOLDER = /^(?:\$PWD|\$\{PWD\})(?=[\\/]|$)/i;
/** Longer than any real folder: a chain of `cd` that only costs time. */
const MAX_FOLDER_CHARS = 4096;

const setOf = (text: string): ReadonlySet<string> => new Set(text.split(' '));
/** Words in front of a command that leave the next word as the command. */
const IN_FRONT = setOf(
  'then do else elif if while until ! time command builtin exec try finally sudo nohup',
);
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;
/** Programs that print, compare or test their words, and open no file named in them. */
const OPENS_NOTHING = setOf('echo printf write-output write-host test [ [[ case');
/** Programs whose first plain word is a pattern or a script, not a path. */
const PATTERN_FIRST = setOf('grep egrep fgrep rg ag ack sed awk gawk jq select-string');
/** The next word is a pattern, whatever the program. */
const PATTERN_FLAGS = setOf(
  '-e --regexp --expression --grep -S -G -path -ipath -wholename -name -iname -regex -Pattern',
);
/** The next word belongs to the flag, so the pattern comes later. */
const FLAGS_WITH_VALUE = setOf(
  '-g --glob --iglob -t --type -T --type-not --type-add --sort --sortr --replace --color --colour --include --exclude --exclude-dir',
);
/** `git commit -am "…"`, `gh pr view --title "…"`: the next word is prose. */
const MESSAGE_FLAG = /^(?:-[a-z]*m|--message|--body|--title)$/;
const HAS_MESSAGES = setOf('git gh');
const CHANGE_FOLDER = setOf('cd chdir pushd set-location push-location sl');
const REMEMBER_FOLDER = setOf('pushd push-location');
const RETURN_TO_FOLDER = setOf('popd pop-location');
/** Programs that work in the folder behind such a flag. Not `tar`: its archive
 *  is read from the shell's own folder, wherever `-C` stands. */
const WORKS_ELSEWHERE = setOf('git make gmake ninja pnpm npm npx yarn bun uv poetry vitest vite');
/** The program reads what follows from this folder. */
const FOLDER_FLAG = /^(?:-C|--dir|--cwd|--directory)(?:=(.+))?$/;
/** From this folder or from the shell's own: the programs differ. */
const ROOT_FLAG = /^(?:--root|--prefix)(?:=(.+))?$/;
/** The program works in the folder of each package that the flag picks. */
const PACKAGE_FLAG = /^(?:--filter|-F|--workspaces?|-w|-r|--recursive|workspaces?)(?:=(.*))?$/;
/** To pnpm this is the first folder of the project, and no package. */
const PNPM_ROOT_FLAG = setOf('-w --workspace-root');
const PACKAGE_MANAGERS = setOf('pnpm npm yarn');
/** `pnpm exec cat`, `yarn dlx cat`, `bun x cat`; and `uv run cat`. */
const RUNS_PROGRAM = setOf('exec dlx x');
const RUNS_WITH_RUN = setOf('uv poetry');
/** Their own flags stand in front of their first plain word. */
const FLAGS_FIRST = setOf('git pnpm yarn npx');
/** Where a package that is named, and not placed, usually stands. */
const SOME_PACKAGE = 'packages/any';
/** A package by its folder, `./apps/web`, and not by its name, `@app/web`. */
const PLACED_PACKAGE = /^[^@]*\//;
/** What stands before the path in `--out=../x`, `-Path:../x`, `-o../x` and `@../x`. */
const BEFORE_PATH = /^(?:-{0,2}[\w.-]+=|-\w+:|(?:-[A-Za-z]|@)(?=\.\.(?:[\\/]|$)))/;
/** The ways to ask the shell where it stands that end up as `$PWD`. */
const ASKS_WORKING_FOLDER = /\$\(pwd(?: -[A-Z])?\)|`pwd(?: -[A-Z])?`|(?<![^\s"'=])~\+(?=[\\/])/g;
/** The first folder of the repository, which a flight takes for the project's. */
const ASKS_ROOT = /\$\(git rev-parse --show-toplevel\)|`git rev-parse --show-toplevel`/g;
const WINDOWS_SHELLS = setOf('pwsh powershell cmd');

/** Forward slashes, lower case, no slash at the end, no `./` in front. */
export function norm(p: string): string {
  const s = p.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
  return s.endsWith('/') && s.length > 1 ? s.slice(0, -1) : s;
}

/** Map a git-bash drive path (`/c/x`) onto its drive-letter form. */
export function gitBashToDrive(p: string): string {
  return /^\/[a-z]\//.test(p) ? `${p.charAt(1)}:${p.slice(2)}` : p;
}

/** `/a//b/../c` as `/a/c`. A climb above the first folder stays there. */
function withoutClimbs(absolute: string): string {
  const host = /^[\\/]{2}/.test(absolute) ? '/' : '';
  const [start, ...steps] = absolute.split(/[\\/]/);
  // Changed in place: a copy for each step would make a long path slow.
  const kept: string[] = [];
  for (const step of steps) {
    if (step === '..') kept.pop();
    else if (step !== '.' && step !== '') kept.push(step);
  }
  return `${host}${[start, ...kept].join('/')}`;
}

export function isUnderRoot(path: string, root: string): boolean {
  const p = withoutClimbs(gitBashToDrive(norm(path)));
  const r = norm(root);
  return p === r || p.startsWith(`${r}/`);
}

/** The full path of `word`, read from the folder `from`. */
function resolveFrom(from: string, word: string): string {
  const path = word.replace(WORKING_FOLDER, () => from);
  return withoutClimbs(ABSOLUTE.test(path) ? path : `${from}/${path}`);
}

/** The folder that a call names, read from `start`; `start` where it names none
 *  inside the target. */
export function workingFolder(named: unknown, root: string, start: string = root): string {
  if (typeof named !== 'string') return start;
  const folder = resolveFrom(start, named);
  return isUnderRoot(folder, root) ? folder : start;
}

/** Whether a path of a file tool leads outside, also as `../x` or `~/x`. */
export function leavesRoot(path: string, root: string, folder: string): boolean {
  return HOME_SHORTHAND.test(path) || !isUnderRoot(resolveFrom(folder, path), root);
}

/** Where the program stands, behind `then`, `time`, `NAME=value` and the like. */
function programPlace(command: Words): number {
  return command.findIndex((word) => !IN_FRONT.has(word.toLowerCase()) && !ASSIGNMENT.test(word));
}

/** The program a command starts. */
function programOf(command: Words): string {
  // Stryker disable next-line StringLiteral: equivalent. Only assignments, so no
  // program; any text that is in none of the sets above says the same.
  return programName(command[programPlace(command)] ?? '');
}

/** The places that hold a pattern or a message because the word in front says so. */
function flaggedPlaces(command: Words): ReadonlySet<number> {
  const hasMessages = HAS_MESSAGES.has(programOf(command));
  return new Set(
    command.flatMap((word, i) =>
      PATTERN_FLAGS.has(word) || (hasMessages && MESSAGE_FLAG.test(word)) ? [i + 1] : [],
    ),
  );
}

/** The places in `command` that hold a pattern, a script or a message. */
function textPlaces(command: Words): ReadonlySet<number> {
  const flagged = flaggedPlaces(command);
  const program = command.findIndex(
    (word, i) => PATTERN_FIRST.has(programName(word)) && !flagged.has(i),
  );
  // `find -name x -exec grep y`: the flag of `find` says nothing about `y`.
  const isNamed = flaggedPlaces(command.slice(program)).size > 0;
  if (program === -1 || isNamed || command.includes('--files')) return flagged;
  const first = command.findIndex(
    (word, i) => i > program && !/^(?:-|\d+$)/.test(word) && !FLAGS_WITH_VALUE.has(command[i - 1]!),
  );
  return new Set([...flagged, first]);
}

/** Prose, code or an address: `..` in it is no path. */
function isText(word: string): boolean {
  return /:\/\/|\n/.test(word) || (/\s/.test(word) && /['"`()]/.test(word));
}

/** Whether `path` climbs, from a folder that the text names. */
function isClimbingPath(path: string): boolean {
  return CLIMBS.test(path) && (!path.startsWith('$') || WORKING_FOLDER.test(path));
}

/** What in one word can be a path: all of it behind a flag, and each part of a
 *  list: `{a,../x}` in bash, `a,../x` in PowerShell and for many programs. */
function pathsInWord(word: string): readonly string[] {
  const path = word.replace(BEFORE_PATH, '');
  const listed = path
    .split(',')
    .flatMap((part) => part.slice(part.lastIndexOf('{') + 1).split('}', 1));
  return [path, ...listed];
}

/** The first climbing path in `command` that `leaves` the project, asked with its place. */
function findClimbing(
  command: Words,
  leaves: (path: string, at: number) => boolean,
): string | undefined {
  if (OPENS_NOTHING.has(programOf(command))) return undefined;
  const texts = textPlaces(command);
  return command
    .flatMap((word, at) =>
      texts.has(at) || isText(word)
        ? []
        : pathsInWord(word).filter((path) => isClimbingPath(path) && leaves(path, at)),
    )
    .at(0);
}

/** The folder after `cd …`; null when the text does not say which. */
function folderAfter(command: Words, folder: string | null, start: string): string | null {
  const at = command.findIndex((word) => CHANGE_FOLDER.has(programName(word)));
  const target = command.slice(at + 1).find((word) => word === '-' || !/^(?:-|\/d$)/i.test(word));
  if (target === undefined) return folder;
  if (target === '-') return start;
  // Stryker disable next-line StringLiteral: equivalent. Any text without a `$`
  // in the place of `$PWD` leaves the same question.
  if (target.replace(WORKING_FOLDER, '').includes('$')) return null;
  if (folder === null && !ABSOLUTE.test(target)) return null;
  // Stryker disable next-line StringLiteral: equivalent. Without a folder the
  // target is a full path here, which is read without it.
  const next = resolveFrom(folder ?? '', target);
  // Stryker disable next-line EqualityOperator: equivalent for every real path;
  // the bound only keeps a chain of `cd` from costing time.
  return next.length > MAX_FOLDER_CHARS ? null : next;
}

/** Where a program reads its words from, as far as its flags have said. */
interface Reading {
  /** Whose flags these are: `pnpm exec rm -r` hands them on to `rm`. */
  readonly program: string;
  /** The next plain word is a program. */
  readonly starts: boolean;
  readonly own: string;
  /** Any of these instead of `own`: the packages it runs in, or behind `--root`
   *  that folder and `own`, since the programs differ. */
  readonly anyOf: readonly string[];
  /** The flag whose value is the next word. */
  readonly open: 'folder' | 'root' | 'package' | null;
}

/** `reading` after the value of an open flag. */
function withValue(reading: Reading, flag: Reading['open'], value: string): Reading {
  const next = { ...reading, open: null };
  const named = resolveFrom(reading.own, value);
  // Stryker disable next-line EqualityOperator: equivalent for every real path, as in `folderAfter`.
  if (named.length > MAX_FOLDER_CHARS) return next;
  if (flag === 'folder') return { ...next, own: named };
  if (flag === 'root') return { ...next, anyOf: [reading.own, named] };
  return PLACED_PACKAGE.test(value) ? { ...next, anyOf: [...reading.anyOf, named] } : next;
}

/** `reading` after a word that is no flag and no value of one. */
function afterPlainWord(reading: Reading, word: string): Reading {
  const { program, starts } = reading;
  if (starts) return { ...reading, program: programName(word), starts: false };
  if (RUNS_PROGRAM.has(word) || (RUNS_WITH_RUN.has(program) && word === 'run')) {
    return { ...reading, starts: true };
  }
  // Behind its first word git means other things by `-C`, and pnpm and yarn
  // hand every flag to the script.
  return word !== 'run' && FLAGS_FIRST.has(program)
    ? { ...reading, program: programName(word) }
    : reading;
}

/** `reading` after one more word. */
function afterWord(reading: Reading, word: string, root: string): Reading {
  const { program, open } = reading;
  if (open !== null && !word.startsWith('-')) return withValue(reading, open, word);
  if (!WORKS_ELSEWHERE.has(program)) return reading;
  if (word === '--') return reading.starts ? reading : { ...reading, program: word, open: null };
  if (program === 'pnpm' && PNPM_ROOT_FLAG.has(word)) return { ...reading, own: root, open: null };
  const flags: readonly (readonly [Reading['open'], RegExp, boolean])[] = [
    ['folder', FOLDER_FLAG, true],
    ['root', ROOT_FLAG, true],
    ['package', PACKAGE_FLAG, PACKAGE_MANAGERS.has(program)],
  ];
  for (const [kind, flag, isKnown] of flags) {
    const match = isKnown ? flag.exec(word) : null;
    if (match === null) continue;
    const anyOf = kind === 'package' ? [resolveFrom(root, SOME_PACKAGE)] : reading.anyOf;
    const opened = { ...reading, anyOf, open: kind };
    return match[1] === undefined ? opened : withValue(opened, kind, match[1]);
  }
  const closed = { ...reading, open: null };
  return word.startsWith('-') ? closed : afterPlainWord(closed, word);
}

/**
 * For each word the folders that it may be read from: the shell's own, or what
 * the flags in front of it say. `pnpm --dir a exec cat ../b` reads from `a`, and
 * `cat ../b --dir a` does not.
 */
function readFrom(command: Words, { root, folder }: Place): readonly (readonly string[])[] {
  const start = programPlace(command);
  const program = programOf(command);
  let reading: Reading = { program, starts: false, own: folder, anyOf: [], open: null };
  return command.map((word, at) => {
    const { own, anyOf } = reading;
    // Stryker disable next-line EqualityOperator: equivalent. The program's own
    // word leaves the reading as it is.
    if (at > start) reading = afterWord(reading, word, root);
    return anyOf.length > 0 ? anyOf : [own];
  });
}

/** `cd..` and `cd\` as PowerShell and cmd read them. */
function withSpaceAfterCd(command: Words): Words {
  // Stryker disable next-line StringLiteral: equivalent. A redirect with no
  // command in front of it is no `cd`.
  const glued = /^(cd|chdir)((?:\.\.|[\\/]).*)/i.exec(command[0] ?? '');
  return glued === null ? command : [glued[1]!, glued[2]!];
}

/** The first word of `command` that climbs out of `root`, or null. */
export function climbingPathOutside(
  command: string,
  root: string,
  start: string,
  dialect: Dialect,
): string | null {
  let folder: string | null = start;
  const outer: (string | null)[] = [];
  const remembered: (string | null)[] = [];
  const asked = command
    .replace(ASKS_WORKING_FOLDER, '$$PWD')
    .replace(ASKS_ROOT, () => root.replace(/\\/g, '/'));
  for (const step of stepsOf(asked, dialect)) {
    if (step === 'open') outer.push(folder);
    else if (step === 'close') folder = outer.length > 0 ? outer.pop()! : folder;
    else {
      const read = withSpaceAfterCd(step.words);
      const outside = folder && outsideInCommand(read, step.files, { root, folder, dialect });
      if (outside) return outside;
      const program = programOf(read);
      if (REMEMBER_FOLDER.has(program)) remembered.push(folder);
      if (CHANGE_FOLDER.has(program)) folder = folderAfter(read, folder, start);
      if (RETURN_TO_FOLDER.has(program) && remembered.length > 0) folder = remembered.pop()!;
    }
  }
  return null;
}

interface Place {
  readonly root: string;
  readonly folder: string;
  readonly dialect: Dialect;
}

function outsideInCommand(command: Words, files: Words, place: Place): string | null {
  const leavesFrom = (path: string, bases: readonly string[]): boolean =>
    bases.every((base) => !isUnderRoot(resolveFrom(base, path), place.root));
  const bases = readFrom(command, place);
  return (
    // The shell opens the file of a redirect, so `-C` does not count for it.
    files.filter(isClimbingPath).find((path) => leavesFrom(path, [place.folder])) ??
    findClimbing(command, (path, at) => leavesFrom(path, bases[at]!)) ??
    outsideInScript(command, place)
  );
}

/** The same question for the text in `bash -c "…"`, `cmd /c "…"` or `eval "…"`. */
function outsideInScript(command: Words, { root, folder, dialect }: Place): string | null {
  const shell = command.find((word) => runsText(word) || word === 'eval');
  if (shell === undefined) return null;
  const isWindows = WINDOWS_SHELLS.has(programName(shell));
  // Stryker disable next-line StringLiteral: equivalent for 'bash'. A dialect is
  // only ever compared with 'powershell'; that word is held by the tests.
  const inner = isWindows ? 'powershell' : isShellProgram(shell) ? 'bash' : dialect;
  // Without the shell's own word, each text is shorter than the command: this ends.
  for (const text of command.filter((word) => word !== shell)) {
    const outside = climbingPathOutside(text, root, folder, inner);
    if (outside !== null) return outside;
  }
  return null;
}

/** Text nested too deeply to read is refused by `guard-outbound.ts`. */
function stepsOf(command: string, dialect: Dialect): ReturnType<typeof shellSteps> {
  // Stryker disable next-line all: a fast path. Without `..` nothing climbs, and
  // the whole reading says the same.
  if (!command.includes('..')) return [];
  try {
    return shellSteps(command, {
      dialect,
      depth: 0,
      runsInput: (words) => runsText(words[0]!),
    });
  } catch (error) {
    // Stryker disable next-line ConditionalExpression: equivalent for `true`: the
    // reader throws nothing else. A rethrow (`false`) is held by the tests.
    if (error instanceof ShellTooDeepError) return [];
    throw error;
  }
}
