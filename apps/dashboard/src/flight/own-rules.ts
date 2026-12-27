// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * What a Claude flight takes over from the person who starts it.
 *
 * Their rule files (`~/.claude`: CLAUDE.md, AGENTS.md, rules/) often hold
 * prohibitions, so they are followed unless the person switches them off.
 * Claude Code finds them only for a project under the home folder, because it
 * reads the rule files of parent folders; elsewhere the page says so.
 *
 * Their permission rules (`permissions.deny` and `permissions.ask` in
 * `~/.claude/settings.json`) always count, in every folder and with the switch
 * off: a flight starts without the person's settings, so they are passed along.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import type { OperatorLayer, OperatorPermissions } from '@autopilot/engine';

/** Beside the database: `{ "include": false }` once somebody switched them off. */
export const OWN_RULES_FILE = 'own-rules.json';

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}

function field(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[name]
    : undefined;
}

/** Followed unless the file says no: a missing or broken file is no choice. */
export function followsOwnRules(choicePath: string): boolean {
  try {
    return field(readJson(choicePath), 'include') !== false;
  } catch {
    return true;
  }
}

export function saveOwnRulesChoice(choicePath: string, include: boolean): void {
  mkdirSync(dirname(choicePath), { recursive: true });
  const partial = `${choicePath}.${process.pid}.tmp`;
  writeFileSync(partial, `${JSON.stringify({ include })}\n`, 'utf8');
  renameSync(partial, choicePath);
}

/** Whether a `.claude` folder holds any rule file of the person's own. */
export function hasOwnRules(configDir: string): boolean {
  if (['CLAUDE.md', 'AGENTS.md'].some((name) => existsSync(join(configDir, name)))) return true;
  try {
    return readdirSync(join(configDir, 'rules'), { recursive: true }).some((f) =>
      String(f).endsWith('.md'),
    );
  } catch {
    return false;
  }
}

/** The path behind links, in the disk's own spelling. Of a folder that is not there
 *  yet, the part that is: below a home folder with a short Windows name
 *  (`RUNNER~1`) it would look like a folder somewhere else. */
function real(path: string): string {
  const full = resolve(path);
  try {
    return realpathSync.native(full);
  } catch {
    const parent = dirname(full);
    return parent === full ? full : join(real(parent), basename(full));
  }
}

/** Whether Claude Code finds those files from `folder`: only below the home folder. */
export function ownRulesReach(folder: string, home: string): boolean {
  const plain = (path: string): string => real(path).toLowerCase();
  return plain(folder).startsWith(plain(home).replace(/[\\/]+$/, '') + sep);
}

/** Whether the project's own settings leave rule files out: that list also
 *  counts for the person's files (measured on 2.1.357). */
export function projectLeavesRulesOut(folder: string): boolean {
  try {
    const settings = readJson(join(folder, '.claude', 'settings.json'));
    return texts(field(settings, 'claudeMdExcludes')).length > 0;
  } catch {
    return false; // no file, or one Claude Code cannot read either
  }
}

const texts = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** `Read(/x)` and `Edit(/x)` mean "beside the settings file they stand in". A
 *  flight's rules stand in another file, so the place is written out (`//` is
 *  the root of the disk, and Windows drives are `/c`). Any other rule is as is. */
function anchored(rule: string, configDir: string): string {
  const [, tool, path] = /^(Read|Edit)\(\/(?!\/)(.*)\)$/s.exec(rule) ?? [];
  if (tool === undefined) return rule;
  const folder = resolve(configDir)
    .replace(/\\/g, '/')
    .replace(/^([a-z]):/i, (_all, drive: string) => `/${drive.toLowerCase()}`)
    .replace(/[*?[\]{}()!]/g, '?'); // not a pattern: `?` is any one character
  return `${tool}(/${folder}/${path})`;
}

/** The person's own deny and ask rules. No file means none. Throws when there
 *  is a file that cannot be read: what it forbids is then unknown. */
export function ownPermissions(configDir: string): OperatorPermissions {
  const path = join(configDir, 'settings.json');
  let settings: unknown;
  try {
    settings = readJson(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { deny: [], ask: [] };
    throw new Error(
      `your Claude settings cannot be read, so a flight cannot know what they forbid: ${path}`,
      { cause: error },
    );
  }
  const permissions = field(settings, 'permissions');
  const rules = (name: 'deny' | 'ask'): readonly string[] =>
    texts(field(permissions, name)).map((rule) => anchored(rule, configDir));
  return { deny: rules('deny'), ask: rules('ask') };
}

/** Where Claude Code keeps the person's settings. */
const configDirOf = (env: NodeJS.ProcessEnv, home: string): string =>
  env['CLAUDE_CONFIG_DIR'] || join(home, '.claude');

/** Everything {@link buildFlightSettings} takes over. Throws as {@link ownPermissions}. */
export function operatorLayer(
  choicePath: string,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): OperatorLayer {
  const permissions = ownPermissions(configDirOf(env, home));
  return followsOwnRules(choicePath)
    ? { permissions }
    : { permissions, leaveOutRulesOf: [home, real(home)] };
}

/** What the page says about one launch. */
export interface OwnRulesState {
  /** The rule files: none to speak of, not found from this folder, or a switch. */
  readonly kind: 'none' | 'out-of-reach' | 'switch';
  readonly include: boolean;
  /** The project's own settings leave rule files out, whatever the switch says. */
  readonly projectLeavesOut: boolean;
  /** A lane flies on an engine that knows none of the person's Claude rules. */
  readonly otherEngine: boolean;
}

export interface OwnRulesPlace {
  readonly choicePath: string;
  readonly home: string;
  readonly env: NodeJS.ProcessEnv;
}

function reachOf(folder: string, { home, env }: OwnRulesPlace): OwnRulesState['kind'] {
  const configDir = configDirOf(env, home);
  const usual = join(home, '.claude');
  // Files in a folder of their own are the user's layer, which no flight loads.
  if (real(configDir) !== real(usual) && hasOwnRules(configDir)) return 'out-of-reach';
  if (!hasOwnRules(usual)) return 'none';
  return ownRulesReach(folder, home) ? 'switch' : 'out-of-reach';
}

function forbidsAnything(configDir: string): boolean {
  try {
    const { deny, ask } = ownPermissions(configDir);
    return deny.length + ask.length > 0;
  } catch {
    return true; // unreadable: what it forbids is unknown
  }
}

/** `engines` are those of every lane, as the Fly bar has them now. */
export function ownRulesState(
  folder: string,
  engines: readonly string[],
  place: OwnRulesPlace,
): OwnRulesState {
  const include = followsOwnRules(place.choicePath);
  const nothing = { kind: 'none', include, projectLeavesOut: false, otherEngine: false } as const;
  if (folder === '') return nothing;
  const reach = reachOf(folder, place);
  const hasAny = reach !== 'none' || forbidsAnything(configDirOf(place.env, place.home));
  const kind = engines.includes('claude') ? reach : 'none';
  return {
    kind,
    include,
    projectLeavesOut: kind === 'switch' && include && projectLeavesRulesOut(folder),
    otherEngine: hasAny && engines.some((engine) => engine !== 'claude'),
  };
}

/** What a flight's log says about them at takeoff. */
export function ownRulesLog(
  operator: OperatorLayer,
  engine: string,
  isLeftOutByProject: boolean,
): readonly string[] {
  const { deny, ask } = operator.permissions ?? { deny: [], ask: [] };
  const count = `${deny.length} deny and ${ask.length} ask rule(s)`;
  const hasRules = deny.length + ask.length > 0;
  if (engine !== 'claude') {
    return hasRules
      ? [
          `⚠ This lane flies on ${engine}, which does not know your Claude settings: ${count} do not count here.`,
        ]
      : [];
  }
  const whole = deny.filter((rule) => /^\w+$/.test(rule));
  return [
    ...(hasRules
      ? [
          `Your own Claude settings count here: ${count}. Nobody can answer during a flight, so an ask is refused too.`,
        ]
      : []),
    ...(whole.length > 0 ? [`They forbid these tools altogether: ${whole.join(', ')}.`] : []),
    ...(isLeftOutByProject && operator.leaveOutRulesOf === undefined
      ? [
          '⚠ The settings of this project leave some rule files out (claudeMdExcludes in .claude/settings.json). Yours may be among them.',
        ]
      : []),
  ];
}
