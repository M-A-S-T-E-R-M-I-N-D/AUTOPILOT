// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Every number, name and table in the documentation that the code also holds.
 * A page writes `{{name}}`; this file answers from the code itself, so a
 * changed default changes the page, and a new kind of refusal without a
 * description stops the build instead of going missing.
 */
import { referenceFacts } from './reference.mjs';

/** What each refusal means to a reader. The list itself comes from the engine. */
const REFUSALS = {
  containment:
    'Anything outside the project folder, git commands that rewrite or discard work, changes to git settings, and stopping processes',
  'read-hygiene': 'Reading generated, vendored and build files, which only waste tokens',
  ssrf: 'Fetching an address on your own computer or local network',
  outbound:
    'Sending work away: `git push` and every GitHub command that writes. A firing commits, and you decide what leaves your computer',
  'dco-trailer': 'A commit with a hand-written sign-off line, which could carry the wrong address',
  'ai-co-author': 'A commit that names an AI as co-author',
  'sibling-scan': 'A commit of a file that another lane is working on right now',
  'guard-failed': 'Any call, when the guard itself crashed or was too slow to answer',
};

/** @param {readonly (readonly string[])[]} rows */
const rowsOf = (rows) => rows.map((row) => `| ${row.join(' | ')} |`).join('\n');

/** @param {number} value */
const usd = (value) => `$${Number.isInteger(value) ? value : value.toFixed(2)}`;

/** @param {readonly string[]} models */
const oneOf = (models) => `${models.slice(0, -1).join(', ')} or ${models.at(-1)}`;

/** The pages promise a cap, so a cap somebody removed must not read as a number.
 * @param {number | undefined} cap */
function capOf(cap) {
  if (cap === undefined) throw new Error('docs site: the takeoff check no longer has this cap');
  return cap;
}

/** @param {readonly string[]} kinds */
function refusals(kinds) {
  const known = /** @type {Record<string, string>} */ (REFUSALS);
  const missing = kinds.filter((kind) => !known[kind]);
  if (missing.length > 0)
    throw new Error(`docs site: describe these refusals in facts.mjs: ${missing.join(', ')}`);
  return rowsOf(kinds.map((kind) => [`\`${kind}\``, known[kind] ?? '']));
}

/** @param {string} shellSource */
function flyBarDefaults(shellSource) {
  const read = (/** @type {string} */ id) => {
    const value = new RegExp(`id="${id}"[^>]*\\bvalue="([\\d.]+)"`).exec(shellSource)?.[1];
    if (value === undefined) throw new Error(`docs site: the Fly bar has no default for ${id}`);
    return Number(value);
  };
  return { budget: read('fly-budget'), firings: read('fly-firings') };
}

/**
 * @param {import('./facts.mjs').FactSources} sources
 * @returns {Record<string, string>}
 */
export function makeFacts({ pkg, engine, routing, scoreboard, proof, preflight, runner, shellSource, cliSource, code }) {
  const bar = flyBarDefaults(shellSource);
  // The session keeps to the typed amount on every model; only the one
  // extension that saves unfinished work is scaled by the model's price.
  const cap = (/** @type {string} */ model) => {
    const maxBudgetUsd = routing.firingBudgetForModel(bar.budget, model, false);
    return usd(bar.budget + engine.finishLineCaps({ maxTurns: 0, maxBudgetUsd }).maxBudgetUsd);
  };
  return {
    ...referenceFacts({
      scripts: pkg.scripts,
      code,
      cliSource,
      timeouts: { total: engine.DEFAULT_CLI_TIMEOUT_MS, idle: engine.DEFAULT_CLI_IDLE_TIMEOUT_MS },
    }),
    version: pkg.version,
    node: pkg.engines.node.replace('>=', ''),
    claudeCode: preflight.MIN_CLAUDE_CODE_VERSION,
    budget: usd(bar.budget),
    firings: String(bar.firings),
    totalFirings: String(runner.MAX_DASHBOARD_FIRINGS),
    guardTimeout: String(engine.GUARD_TIMEOUT_S),
    proofTurns: String(capOf(proof.GUARD_PROOF_CAPS.maxTurns)),
    proofBudget: usd(capOf(proof.GUARD_PROOF_CAPS.maxBudgetUsd)),
    refusals: refusals(engine.GUARD_DENIAL_KINDS),
    routes: rowsOf([
      ['Routine upkeep', oneOf(scoreboard.TIER_CANDIDATES.mechanical)],
      ['Most tasks', oneOf(scoreboard.TIER_CANDIDATES.default)],
      [
        'Architecture, security reviews and tasks that are stuck',
        oneOf(scoreboard.TIER_CANDIDATES.escalated),
      ],
    ]),
    tryFirings: String(scoreboard.MIN_ARM_FIRINGS),
    watchOneIn: String(scoreboard.WATCH_ONE_IN),
    caps: rowsOf(engine.MODEL_FAMILIES.map((family) => [family, cap(family)])),
    models: rowsOf(
      engine.MODEL_CATALOGUE.map((model) => [model.label, `\`${model.id}\``]),
    ),
  };
}

/**
 * @param {string} source
 * @param {Record<string, string>} facts
 */
export function fillFacts(source, facts) {
  return source.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    const value = facts[name];
    if (value === undefined) throw new Error(`docs site: no fact named "${name}"`);
    return value;
  });
}
