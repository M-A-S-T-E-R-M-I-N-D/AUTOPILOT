// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The tables of the Reference page. The names come from the code: the
 * `dashboard` scripts, the `case` lines of the control program (`cliSource`), every
 * `AUTOPILOT_…` name the sources read, and every SOUL line the engine knows.
 * The words are here. A name without words, or words for a name that is gone,
 * stops the build.
 */
import { readdirSync, readFileSync } from 'node:fs';

/** Where a user-facing name can be read. */
const SOURCES = ['apps/dashboard/src/', 'packages/engine/src/', 'packages/onboarding/src/', 'packages/store/src/'];

/** Every source file of the product, as one text.
 * @param {URL} root */
export function readCode(root) {
  return SOURCES.flatMap((folder) =>
    readdirSync(new URL(folder, root), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .sort()
      .map((file) => readFileSync(new URL(folder + file.replaceAll('\\', '/'), root), 'utf8')),
  ).join('\n');
}

/** @type {Record<string, Record<string, readonly [use: string, what: string]>>} */
const COMMANDS = {
  everyday: {
    'dashboard:start': ['', 'Start the dashboard in the background'],
    'dashboard:stop': ['', 'Stop it'],
    'dashboard:restart': ['', 'Stop it and start it again, for example after an update'],
    'dashboard:status': ['', 'Say whether it runs'],
    'dashboard:doctor': ['[folder]', 'Check this computer. With a folder, also say whether a flight there could take off'],
    'dashboard:autostart': ['', 'Start the dashboard when you sign in to Windows. It never starts a flight'],
    'dashboard:autostart:off': ['', 'Take that back'],
    'dashboard:autostart:status': ['', 'Say whether it is on'],
    'dashboard:keepalive': ['', 'Stay open and start the dashboard again whenever it stops. It never starts a flight'],
    dashboard: ['', 'Run the dashboard in this window instead of in the background'],
  },
  flying: {
    'dashboard:fly': ['<folder> [firings] [$ per firing] [total $]', 'Fly one project with a real model'],
    'dashboard:fleet': ['<folder> <lanes> [firings] [$ per firing]', 'Fly one project in several lanes at once. The dashboard must be running'],
    'dashboard:watch': ['[folder] [firings] [$ per firing] [total $]', 'Keep flying this project and merge its finished work, until you stop it. **Without a folder it does this for every project you have added**'],
    'dashboard:flight': ['', 'Play a scripted flight on a sample project. No model, no cost'],
    'dashboard:demo': ['', 'Add sample projects to look at'],
  },
  upkeep: {
    'dashboard:fleet-report': ['[folder] [days]', 'Sum up the last firings of a project, 7 days unless you say otherwise'],
    'dashboard:restore': ['[snapshot or latest]', 'List the saved copies of the dashboard’s data, or go back to one. The present data is moved aside, not deleted'],
    'dashboard:vacuum': ['', 'Make the data file smaller'],
    'dashboard:reset': ['', '**Deletes the dashboard’s data**: projects, flight log and tasks. Your own code and your sign-in stay'],
    'auto-mode': ['on [folder]', 'Let tasks that a flight proposes enter the queue without your approval. `off` ends it, `status` tells you'],
    'evaluation-docs': ['on [folder]', 'Also save the evaluation of each round as a file in the project. Also `off` and `status`'],
    'dashboard:ci-status': ['', 'Show the last run of each GitHub workflow'],
    'dashboard:maintenance-sweep': ['', 'Show in one list what needs care: dependency updates, old documents, the next release, workflow runs'],
    'dashboard:taxonomy-seed': ['[--dry-run] [--labels-only]', '**Writes to GitHub**: creates the labels and milestones AUTOPILOT works with. Only for the maintainer of the repository'],
    'dashboard:owned-work-reconcile': ['[folder]', '**Can write to GitHub**: brings the tasks in line with the issues assigned to you'],
  },
};

/** @type {Record<string, Record<string, string>>} */
const SETTINGS = {
  models: {
    AUTOPILOT_MODEL: 'One model for every task. It also wins over a `Model:` line in the project',
    AUTOPILOT_DEFAULT_MODEL: 'The model for most tasks',
    AUTOPILOT_ESCALATED_MODEL: 'The model for architecture, security reviews and tasks that are stuck',
    AUTOPILOT_MECHANICAL_MODEL: 'The model for routine upkeep. `ollama-local` sorts the task list on your own computer',
    AUTOPILOT_OLLAMA_MODEL: 'Which Ollama model that is',
    AUTOPILOT_OLLAMA_BASE_URL: 'Where Ollama answers, if it is not at its usual address',
    AUTOPILOT_REVIEW_MODEL: 'The model that reads each commit once more. `off` skips it',
    AUTOPILOT_TEST_FIRST: '`on`: the new tests of each commit also run on the old code, and must fail there. `off` never asks. Unset, it is on in a project with a remote called `upstream`',
    AUTOPILOT_REVIEW_EFFORT: 'How hard that model thinks: `low` to `max`. The default is `medium`; `xhigh` finds more and takes longer',
    AUTOPILOT_ENGINE: '`claude`, `codex` or `gemini`. Only `claude` has flown for real',
    AUTOPILOT_ENGINE_MODEL: 'The model for Codex or Gemini. Needed with either of them',
  },
  limits: {
    AUTOPILOT_CLI_TIMEOUT_MS: 'The longest a firing may take. {timeout} minutes unless you change it',
    AUTOPILOT_CLI_IDLE_TIMEOUT_MS: 'How long a firing may be silent before it is stopped. {idle} minutes unless you change it',
    AUTOPILOT_MAX_CONCURRENT_FLIGHTS: 'How many flights may run at once. No limit unless you set one',
    AUTOPILOT_FLEET_STAGGER_MS: 'The pause between two lanes taking off. {stagger} seconds unless you change it',
    AUTOPILOT_FLEET_GATE_SLOTS: 'How many lanes may run their tests at once. {slots} unless you change it',
    AUTOPILOT_FLEET_GATE_WORKERS: 'How many test workers each lane may use. {workers} unless you change it',
    AUTOPILOT_WATCHDOG_INTERVAL_MS: 'How often `watch` and `keepalive` look. Every {watchdog} seconds unless you change it',
  },
  dashboard: {
    AUTOPILOT_DASHBOARD_PORT: 'The port of the dashboard. {port} unless you change it',
    AUTOPILOT_NO_OPEN: '`1` starts the dashboard without opening a browser',
    AUTOPILOT_DB: 'Where the dashboard keeps its data. `.autopilot/autopilot.db` unless you change it',
    AUTOPILOT_SUBSCRIPTION_PRICE_USD: 'What your plan costs a month, to compare it with list prices',
    AUTOPILOT_USAGE_POOL_DIRS: 'Folders of Claude Code session files to count in that comparison, separated by commas',
  },
  github: {
    AUTOPILOT_ATTRIBUTION: '`off` leaves the line about AUTOPILOT out of commits and GitHub posts',
    AUTOPILOT_PR_AUTOMERGE: '`off` means the pull request review never merges by itself',
    AUTOPILOT_CI_REMEDIATION: '`fly` starts a repair flight when a workflow fails after a push. Otherwise you only get a task',
    AUTOPILOT_SOCIAL_FLIGHT: '`start`, `end` or `full`: read the project’s open threads on GitHub during a flight. It posts nothing',
    AUTOPILOT_FLY_TARGET: '`github` does only that reading, and does not touch the code',
  },
};

/** AUTOPILOT sets these for its own programs; they are not for people. */
const OWN_USE = ['AUTOPILOT_FLIGHT', 'AUTOPILOT_FLIGHT_INSTANCE_ID', 'AUTOPILOT_FLEET_TASK_SCOPE'];

/** @type {Record<string, readonly [example: string, what: string]>} */
const SOUL_LINES = {
  'Model:': ['Model: sonnet', 'Always use this model here'],
  'Budget:': ['Budget: $5', 'Lower the limit for each firing. It cannot raise it'],
  'Turns:': ['Turns: 60', 'Lower the number of steps a firing may take. It cannot raise it'],
  'Internet: off': ['Internet: off', 'Take the web search and web page tools away'],
  'Subagents: off': ['Subagents: off', 'Do not let a firing start helpers'],
  'Fleet wisdom: off': ['Fleet wisdom: off', 'Leave out the lessons your other projects learned'],
  'Attribution: off': ['Attribution: off', 'Leave the line about AUTOPILOT out of this project’s commits'],
};

/** Both ways round: nothing in the code without words, no words without code.
 * @param {string} what @param {readonly string[]} inCode @param {readonly string[]} described */
function match(what, inCode, described) {
  const missing = inCode.filter((name) => !described.includes(name));
  const gone = described.filter((name) => !inCode.includes(name));
  if (missing.length > 0)
    throw new Error(`docs site: describe these ${what} in reference.mjs: ${missing.join(', ')}`);
  if (gone.length > 0)
    throw new Error(`docs site: these ${what} are gone, remove them from reference.mjs: ${gone.join(', ')}`);
}

/** @param {string} code @param {RegExp} pattern */
const namesIn = (code, pattern) => [
  ...new Set([...code.matchAll(pattern)].map((found) => found[1] ?? '')),
];

/** A number the code states once. @param {string} code @param {string} before */
function numberAfter(code, before) {
  const at = code.indexOf(before);
  const value = at < 0 ? undefined : /^[\d_]+/.exec(code.slice(at + before.length))?.[0];
  if (value === undefined) throw new Error(`docs site: no number after "${before}" in the code`);
  return Number(value.replaceAll('_', ''));
}

/** @param {readonly (readonly string[])[]} rows */
const rowsOf = (rows) => rows.map((row) => `| ${row.join(' | ')} |`).join('\n');

/** @param {string} name */
const commandLine = (name) =>
  name.startsWith('dashboard')
    ? `pnpm ${name}`
    : `node apps/dashboard/dist/control/cli.js ${name}`;

/**
 * @param {{ scripts: Record<string, string>, code: string, cliSource: string, timeouts: { total: number, idle: number } }} from
 * @returns {Record<string, string>}
 */
export function referenceFacts({ scripts, code, cliSource, timeouts }) {
  const verbs = namesIn(cliSource, /^ {4}case '([a-z-]+)': \{$/gm);
  const pnpm = Object.keys(scripts).filter((name) => /^dashboard(:|$)/.test(name));
  const bare = verbs.filter((verb) => !pnpm.includes(`dashboard:${verb}`));
  match('commands', [...pnpm, ...bare], Object.values(COMMANDS).flatMap(Object.keys));
  const settings = namesIn(code, /'(AUTOPILOT_[A-Z_]+)'/g);
  match('settings', settings, [...Object.values(SETTINGS).flatMap(Object.keys), ...OWN_USE]);
  const lines = namesIn(code, /^export const [A-Z_]+_LINE(?:_PREFIX)? = '([^']+)';$/gm);
  match('SOUL lines', lines, Object.keys(SOUL_LINES));

  /** @type {Record<string, number>} */
  const numbers = {
    timeout: timeouts.total / 60_000,
    idle: timeouts.idle / 60_000,
    stagger: numberAfter(code, "['AUTOPILOT_FLEET_STAGGER_MS'] ?? ") / 1000,
    slots: numberAfter(code, 'FLEET_GATE_SLOTS_DEFAULT = '),
    workers: numberAfter(code, 'FLEET_GATE_WORKERS_DEFAULT = '),
    watchdog: numberAfter(code, 'DEFAULT_WATCHDOG_INTERVAL_MS = ') / 1000,
    port: numberAfter(code, 'export const DEFAULT_PORT = '),
  };
  const filled = (/** @type {string} */ text) =>
    text.replace(/\{(\w+)\}/g, (_, name) => String(numbers[name]));
  return Object.fromEntries([
    ...Object.entries(COMMANDS).map(([group, commands]) => [
      `commands_${group}`,
      rowsOf(
        Object.entries(commands).map(([name, [use, what]]) => [
          [commandLine(name), ...(use.match(/\[[^\]]+\]|<[^>]+>|[^[<]+(?<! )/g) ?? [])]
            .map((part) => `\`${part}\``)
            .join(' '),
          what,
        ]),
      ),
    ]),
    ...Object.entries(SETTINGS).map(([group, entries]) => [
      `settings_${group}`,
      rowsOf(Object.entries(entries).map(([name, what]) => [`\`${name}\``, filled(what)])),
    ]),
    ['soulLines', rowsOf(Object.values(SOUL_LINES).map(([line, what]) => [`\`${line}\``, what]))],
  ]);
}
