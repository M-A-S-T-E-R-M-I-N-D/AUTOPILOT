// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Splits shell text into the commands it would run, each as a list of words
 * with the quotes taken off. The guard asks this when it must tell a command
 * from text that only mentions one: `git commit -m "no git push"` is one
 * command, `git commit -m "no $(git push)"` is two.
 *
 * It reads bash, or PowerShell, the way people write it, not all of either.
 * Where the text could be read in two ways it takes the one that finds more
 * commands. Every character is read once, so a hostile command cannot make it
 * slow.
 */

export type Words = readonly string[];

/** One command, with the files its redirects name; or the start and the end of
 *  a `( … )` or `$( … )`, behind which a `cd` in it no longer counts. */
export type ShellStep = 'open' | 'close' | { readonly words: Words; readonly files: Words };

/** PowerShell escapes with a backtick, and a backslash there is only a backslash. */
export type Dialect = 'bash' | 'powershell';

export interface ShellReading {
  readonly dialect: Dialect;
  readonly depth: number;
  /** Whether this command runs the text that a pipe or `<<<` gives it. */
  readonly runsInput: (words: Words) => boolean;
}

/** Nesting deeper than this is not something a person or an agent writes. */
export const MAX_SHELL_DEPTH = 40;

export class ShellTooDeepError extends Error {
  constructor() {
    super('the command is nested too deeply to read');
  }
}

const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'pwsh', 'powershell', 'cmd']);
/** Commands that print their words, for a shell behind the pipe to run. */
const PRINTERS = new Set(['echo', 'printf', 'write-output', 'write-host', 'cat']);
/** PowerShell opens a block right behind these: `%{…}`, `else{…}`. */
const BLOCK_OPENER = /^(?:%|\?|do|else|try|catch|finally|foreach-object|where-object)$/i;

/** A program's plain name: no folder, no `.exe`, lower case. */
export function programName(word: string): string {
  const last = word.split(/[\\/]/).at(-1)!;
  return last.toLowerCase().replace(/\.(?:exe|cmd|bat)$/, '');
}

export function isShellProgram(word: string): boolean {
  return SHELLS.has(programName(word));
}

/** Whether a word names a program that runs the text it is given. */
export function runsText(word: string): boolean {
  return isShellProgram(word) || /^(?:iex|invoke-expression)$/i.test(word);
}

/** What `echo -e "git push" | bash` hands to the shell. */
function printedText(words: Words): string {
  const isPrinter = PRINTERS.has(programName(words[0] ?? ''));
  const said = isPrinter ? words.slice(1).filter((word) => !/^-\w+$/.test(word)) : words;
  // A line for each word as well: `printf '%s' "git push"` has a format in front.
  return [said.join(' '), ...said].join('\n');
}

interface Heredoc {
  readonly delimiter: string;
  readonly quoted: boolean;
  readonly indented: boolean;
  /** The command that reads it, still being filled while the header is read. */
  readonly reader: Words;
}

/** What the word after a redirect is: a file's name, or text for the command. */
type Redirect = 'file' | 'text' | null;

/** The last place of every line, as it is, without its indent (behind one tab),
 *  and cut behind its first `)`. */
function lastLinesOf(text: string): Map<string, number> {
  const found = new Map<string, number>();
  let at = 0;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const closed = line.indexOf(')');
    for (const key of closed === -1 ? [line] : [line, line.slice(0, closed + 1)]) {
      found.set(key, at);
      if (key.startsWith('\t')) found.set(key.replace(/^\t+/, '\t'), at);
    }
    at += raw.length + 1;
  }
  return found;
}

class ShellReader {
  readonly steps: ShellStep[] = [];
  private at = 0;
  private heredocs: Heredoc[] = [];
  /** Where each line that could close a heredoc stands last in the text. */
  private lastLines: Map<string, number> | null = null;

  private readonly escape: string;

  constructor(
    private readonly text: string,
    private readonly reading: ShellReading,
  ) {
    if (reading.depth > MAX_SHELL_DEPTH) throw new ShellTooDeepError();
    this.escape = reading.dialect === 'powershell' ? '`' : '\\';
  }

  /** Reads commands up to `end` (a closing `)` or backtick) or the end of the text. */
  readCommands(end: ')' | '`' | null, depth: number): void {
    if (depth > MAX_SHELL_DEPTH) throw new ShellTooDeepError();
    let words: string[] = [];
    let files: string[] = [];
    let word: string | null = null;
    let redirect: Redirect = null;
    let hereString: string | null = null;
    let piped: Words | null = null;
    let open = 0;
    let blocks = 0;
    const endWord = (): void => {
      if (word === null) return;
      if (redirect === null) words.push(word);
      if (redirect === 'file') files.push(word);
      if (redirect === 'text') hereString = word;
      redirect = null;
      word = null;
    };
    const endCommand = (isPipe = false): void => {
      endWord();
      redirect = null;
      if (words.length + files.length > 0) this.steps.push({ words, files });
      if (words.length > 0) {
        if ((hereString ?? piped) !== null && this.reading.runsInput(words)) {
          if (hereString !== null) this.readNested(hereString, null, depth);
          if (piped !== null) this.readNested(printedText(piped), null, depth);
        }
        piped = isPipe ? words : null;
      }
      hereString = null;
      words = [];
      files = [];
    };
    while (this.at < this.text.length) {
      const c = this.text[this.at]!;
      if (c === end && open === 0) break;
      if (c === '(' || c === ')') open += c === '(' ? 1 : -1;
      if (c === '\n') {
        const reader = words;
        endCommand();
        this.at += 1;
        if (this.heredocs.length > 0) this.readHeredocs(depth, reader);
      } else if (c === '&' && this.text[this.at + 1] === '>') {
        endWord();
        this.at += 1;
      } else if (';|&()'.includes(c)) {
        endCommand(c === '|');
        if (c === '(' || c === ')') this.steps.push(c === '(' ? 'open' : 'close');
        this.at += 1;
      } else if (c === '{' && this.text[this.at + 1] === '}') {
        // `xargs -I {}`: a placeholder.
        word = (word ?? '') + '{}';
        this.at += 2;
      } else if (c === '{' && (word === null || BLOCK_OPENER.test(word))) {
        endCommand();
        blocks += 1;
        this.at += 1;
      } else if (c === '}' && blocks > 0) {
        endCommand();
        blocks -= 1;
        this.at += 1;
      } else if (c === '<' || c === '>') {
        // `2>file`: the number belongs to the redirect, not to the command.
        if (word !== null && /^\d$/.test(word)) word = null;
        endWord();
        redirect = this.readRedirect(words);
      } else if (/\s/.test(c)) {
        endWord();
        this.at += 1;
      } else if (c === this.escape && /^\r?\n/.test(this.text.slice(this.at + 1, this.at + 3))) {
        // A command continued on the next line.
        this.at = this.text.indexOf('\n', this.at) + 1;
      } else if (c === '#' && word === null) {
        this.skipLine();
      } else {
        word = (word ?? '') + this.readPiece(depth);
      }
    }
    endCommand();
    this.at += 1;
  }

  /** One quoted string, escape, substitution or plain character of a word. */
  private readPiece(depth: number): string {
    const c = this.text[this.at]!;
    const next = this.text[this.at + 1];
    if (c === "'") return this.readSingle();
    if (c === '"') return this.readDouble(depth);
    if (this.isHereString()) return this.readHereString(depth);
    if (c === this.escape) {
      this.at += 2;
      return next ?? '';
    }
    if (c === '`' || (c === '$' && next === '(')) return this.readSubstitution(depth);
    if (c === '$' && next === '{') return this.readVariable(depth);
    if (c === '$' && next === "'") {
      this.at += 1;
      return this.readSingle(true);
    }
    this.at += 1;
    return c;
  }

  /** PowerShell's `@'` or `@"` at the end of a line. */
  private isHereString(): boolean {
    if (this.reading.dialect !== 'powershell' || this.text[this.at] !== '@') return false;
    return /^@['"][ \t]*\r?\n/.test(this.text.slice(this.at, this.at + 20));
  }

  /** The text up to a line that starts with `'@` or `"@`; a double-quoted one is live. */
  private readHereString(depth: number): string {
    const quote = this.text[this.at + 1]!;
    const start = this.text.indexOf('\n', this.at);
    const end = this.text.indexOf(`\n${quote}@`, start);
    const body = this.text.slice(start + 1, end === -1 ? undefined : Math.max(end, start + 1));
    this.at = end === -1 ? this.text.length : end + 3;
    if (quote === '"') this.readNested(body, '"', depth);
    return body;
  }

  private readSubstitution(depth: number): string {
    const isBacktick = this.text[this.at] === '`';
    this.at += isBacktick ? 1 : 2;
    this.steps.push('open');
    this.readCommands(isBacktick ? '`' : ')', depth + 1);
    this.steps.push('close');
    return '$()';
  }

  /** `${NAME:-default}`, as one piece, so that its braces are not a block. */
  private readVariable(depth: number): string {
    if (depth > MAX_SHELL_DEPTH) throw new ShellTooDeepError();
    let out = '${';
    this.at += 2;
    while (this.at < this.text.length && this.text[this.at] !== '}')
      out += this.readPiece(depth + 1);
    this.at += 1;
    return `${out}}`;
  }

  private readSingle(escapes = false): string {
    let out = '';
    this.at += 1;
    while (this.at < this.text.length && this.text[this.at] !== "'") {
      if (escapes && this.text[this.at] === '\\') this.at += 1;
      out += this.text[this.at] ?? '';
      this.at += 1;
    }
    this.at += 1;
    return out;
  }

  private readDouble(depth: number): string {
    let out = '';
    this.at += 1;
    while (this.at < this.text.length && this.text[this.at] !== '"') out += this.readLive(depth);
    this.at += 1;
    return out;
  }

  /** One character of text in which `$(…)`, backticks and `\` still count. */
  private readLive(depth: number): string {
    const c = this.text[this.at]!;
    const next = this.text[this.at + 1] ?? '';
    if (c === this.escape && next !== '' && '$`"\\\n'.includes(next)) {
      this.at += 2;
      return next === '\n' ? '' : next;
    }
    const isBacktick = c === '`' && this.escape !== '`';
    if (isBacktick || (c === '$' && next === '(')) return this.readSubstitution(depth);
    this.at += 1;
    return c;
  }

  private skipLine(): void {
    while (this.at < this.text.length && this.text[this.at] !== '\n') this.at += 1;
  }

  /** Steps over `>`, `>>`, `>&`, `<`, `<<<` or a heredoc header, and says what the next word is. */
  private readRedirect(reader: Words): Redirect {
    const header =
      this.escape === '`'
        ? null
        : /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|([^\s;|&<>()'"]+))/.exec(
            this.text.slice(this.at, this.at + 200),
          );
    if (header) {
      const [all, dash, single, double, bare] = header;
      this.heredocs.push({
        delimiter: single ?? double ?? bare!.replace(/\\/g, ''),
        quoted: bare === undefined || bare.includes('\\'),
        indented: dash === '-',
        reader,
      });
      this.at += all.length;
      return null;
    }
    const isHereString = this.text.startsWith('<<<', this.at);
    while ('<>&'.includes(this.text[this.at] ?? ' ')) this.at += 1;
    return isHereString ? 'text' : 'file';
  }

  private readHeredocs(depth: number, lastCommand: Words): void {
    const waiting = this.heredocs;
    this.heredocs = [];
    for (const heredoc of waiting) {
      // `$((1 << 3))` looks like a heredoc and is none. With no closing line
      // anywhere, what follows is read as the commands it probably is.
      if (!this.isClosedBelow(heredoc, depth)) continue;
      const body = this.takeHeredocBody(heredoc, depth);
      // `bash <<EOF` runs its text. `cat <<EOF | bash` does too.
      if (heredoc.reader.some(runsText) || lastCommand.some(runsText))
        this.readNested(body, null, depth);
      else if (!heredoc.quoted) this.readNested(body, '"', depth);
    }
  }

  private isClosedBelow({ delimiter, indented }: Heredoc, depth: number): boolean {
    this.lastLines ??= lastLinesOf(this.text);
    const keys = depth > 0 ? [delimiter, `${delimiter})`] : [delimiter];
    return keys
      .flatMap((key) => (indented ? [key, `\t${key}`] : [key]))
      .some((key) => (this.lastLines!.get(key) ?? -1) >= this.at);
  }

  private takeHeredocBody({ delimiter, indented }: Heredoc, depth: number): string {
    const start = this.at;
    while (this.at < this.text.length) {
      const lineEnd = this.text.indexOf('\n', this.at);
      const end = lineEnd === -1 ? this.text.length : lineEnd;
      const raw = this.text.slice(this.at, end).replace(/\r$/, '');
      const line = indented ? raw.replace(/^\t+/, '') : raw;
      const bodyEnd = this.at;
      this.at = end + 1;
      if (line === delimiter) return this.text.slice(start, bodyEnd);
      // Inside `$(…)` bash also takes `EOF)`, and the `)` closes the substitution.
      if (depth > 0 && line.startsWith(`${delimiter})`)) {
        this.at = bodyEnd + raw.length - line.length + delimiter.length;
        return this.text.slice(start, bodyEnd);
      }
    }
    return this.text.slice(start);
  }

  /** Reads text of its own: as commands, or as live text when `as` is a quote. */
  private readNested(text: string, as: '"' | null, depth: number): void {
    const reader = new ShellReader(text, {
      ...this.reading,
      depth: this.reading.depth + depth + 1,
    });
    if (as === null) reader.readCommands(null, 0);
    else while (reader.at < text.length) reader.readLive(0);
    // One by one: as arguments, a long list is more than the stack holds.
    for (const step of reader.steps) this.steps.push(step);
  }
}

/** Every command in `text` in the order it is read, with its files and its scopes. */
export function shellSteps(text: string, reading: ShellReading): readonly ShellStep[] {
  const reader = new ShellReader(text, reading);
  reader.readCommands(null, 0);
  return reader.steps;
}

/** Every command in `text`, the ones inside substitutions included. */
export function shellCommands(text: string, reading: ShellReading): readonly Words[] {
  return shellSteps(text, reading).flatMap((step) =>
    typeof step === 'string' || step.words.length === 0 ? [] : [step.words],
  );
}
