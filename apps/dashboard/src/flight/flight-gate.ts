// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * WHICH GATE A FLIGHT RUNS (2026-12-23).
 *
 * `gate_config` holds two different things: what onboarding detected once, and
 * the plan a person edited and published. A flight detects afresh, so a project
 * nobody edited gains a check the day it adds one. But it did so for a published
 * plan too: the editor said "this is what every landing and firing runs", and
 * only the landing did. A person could not narrow the gate of a large project to
 * the part a flight works on.
 *
 * A published plan carries `published: true`, and a flight runs that plan. A
 * plan published before the mark existed counts as detected until it is
 * published once more.
 */
import { WORKSHOP_ECOSYSTEM, type GateCommand, type GateSpec } from '@autopilot/onboarding';
import { listProjects, openStore } from '@autopilot/store';
import { existsSync } from 'node:fs';
import { samePath } from '../paths.js';

/** The spec to store when a person publishes a plan. */
export function asPublished(spec: GateSpec): GateSpec {
  return { ...spec, published: true };
}

/** The stored plan, when a person published it; null for a detected one. */
export function publishedPlanOf(gateConfig: string | null | undefined): GateSpec | null {
  if (!gateConfig) return null;
  try {
    const spec = JSON.parse(gateConfig) as GateSpec | null;
    return spec?.published === true && typeof spec.ecosystem === 'string' ? spec : null;
  } catch {
    return null;
  }
}

function sameCommand(a: GateCommand | undefined, b: GateCommand | undefined): boolean {
  return a?.bin === b?.bin && JSON.stringify(a?.args) === JSON.stringify(b?.args);
}

/** A workshop's plan. Its card names the judge (`workshop-card.ts`), so the
 *  test step is the card's, whatever a plan saved before or beside it says. The
 *  person's other steps stay. */
export function workshopPlan(plan: GateSpec, detected: GateSpec): GateSpec {
  if (detected.test === undefined) return detected;
  const { testImpacted: _unseen, problem: _old, ...own } = plan;
  return { ...own, ecosystem: detected.ecosystem, test: detected.test };
}

/**
 * The gate for a flight: the published plan, or what was `detected`. The editor
 * never draws `testImpacted`, which most firings run in place of `test`, so it
 * is left out when the person changed or removed the test step: their choice
 * must not be replaced by a command they never saw.
 */
export function flightGateSpec(
  gateConfig: string | null | undefined,
  detected: GateSpec,
): GateSpec {
  const plan = publishedPlanOf(gateConfig);
  if (plan === null) return detected;
  if (detected.ecosystem === WORKSHOP_ECOSYSTEM) return workshopPlan(plan, detected);
  if (sameCommand(plan.test, detected.test)) return plan;
  const { testImpacted: _unseen, ...own } = plan;
  return own;
}

/** The stored `gate_config` of the project at `folder`, or null when the store
 *  has none. Read-only, and never throws: a preflight must still answer. */
export function storedGateOf(dbPath: string, folder: string): string | null {
  if (!existsSync(dbPath)) return null;
  try {
    const store = openStore(dbPath, { readonly: true });
    try {
      return listProjects(store.db).find((p) => samePath(p.root_path, folder))?.gate_config ?? null;
    } finally {
      store.close();
    }
  } catch {
    return null;
  }
}
