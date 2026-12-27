// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE LADDER'S WIRING (operator, 2026-09-15). Three defects reported live,
 * each pinned here as source the bundle really carries:
 *
 *  1. "I click Connect to GitHub and nothing happens." Connect is a masthead
 *     <details> popover, not one of the subject panels, so the generic
 *     subject opener found no element and the button did nothing at all.
 *  2. "I think I am already connected." The step read a `data-connected`
 *     attribute that NOTHING in the codebase ever sets, so it could never
 *     tick no matter how connected the machine was.
 *  3. "The tour was supposed to be connected to the onboarding." The tour
 *     taught four words and then stopped, leaving a reader with vocabulary
 *     and nothing to press.
 *
 * Asserting on the generated client text (the `fly-status-i18n.test.ts`
 * convention) rather than booting a DOM: what matters is that the wiring
 * reaches the right element and the right endpoint, and a string census
 * says that without simulating a popover.
 */

import { describe, it, expect } from 'vitest';
import { onboardingJs } from '../../../src/web/features/onboarding.js';
import { tourJs } from '../../../src/web/features/tour.js';
import { connectJs } from '../../../src/web/features/connect.js';
import { renderShell } from '../../../src/web/shell.js';

const ob = onboardingJs();
const tour = tourJs();

describe('the GitHub step reads the connection, not a DOM attribute nobody sets', () => {
  it('READS the connection the Connect panel already resolved, rather than asking again', () => {
    // Two modules fetching the same fact at boot is one request too many,
    // and the e2e boot smoke test counts the exact set the shell makes.
    // features/connect.ts publishes it; the ladder reads it.
    expect(ob).toContain('apGhAuthenticated === true');
    expect(ob).not.toContain("fetch('/api/connection/gh'");
  });

  it('no longer sniffs the invented data-connected attribute', () => {
    // The bug: this attribute appears nowhere else in the product. A census
    // for it here is what stops a future refactor reintroducing the guess.
    expect(ob).not.toContain('dataset.connected');
    expect(ob).not.toContain('data-connected');
  });

  it('re-syncs when the answer lands, since the model is computed synchronously', () => {
    const connect = connectJs();
    expect(connect).toContain('apGhAuthenticated = !!(s && s.authenticated === true);');
    expect(connect).toContain("typeof syncOnboarding === 'function'");
  });
});

describe('the GitHub step opens the thing it is asking about', () => {
  it('opens the Connect popover by id and focuses the sign-in control', () => {
    expect(ob).toContain("document.getElementById('connect')");
    expect(ob).toContain('panel.open = true;');
    expect(ob).toContain("document.getElementById('gh-login')");
  });

  it('no longer routes the step through the subject opener that found nothing', () => {
    expect(ob).not.toContain("obOpenSubject('connect')");
  });

  it('the element it opens really exists in the shell', () => {
    const html = renderShell();
    expect(html).toContain('id="connect"');
    expect(html).toContain('id="connect-summary"');
  });
});

describe('the first visit in a narrow window', () => {
  const source = /var OB_LED_KEY[\s\S]*?\n}\n/.exec(ob)?.[0] ?? '';
  const signals = /function obSignals\([\s\S]*?\n}\n/.exec(ob)?.[0] ?? '';
  const visit = (options: {
    projects?: readonly unknown[];
    isWide?: boolean;
    hash?: string;
    subject?: string;
    mode?: string;
  }) => {
    const shown: string[] = [];
    const memory = new Map<string, string>();
    const lead = new Function(
      'document',
      'localStorage',
      'location',
      'subjectIsStacked',
      'showSubject',
      `var obContrib = {}; function obMarks() { return {}; } function obGithubConnected() { return false; }
${signals}\n${source}\nreturn obLeadToFly;`,
    )(
      { body: { dataset: { subject: options.subject, subjectMode: options.mode } } },
      {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => void memory.set(key, value),
      },
      { hash: options.hash ?? '' },
      () => options.isWide === true,
      (name: string) => void shown.push(name),
    ) as (state: unknown) => void;
    lead(null);
    lead({ projects: options.projects ?? [] });
    lead({ projects: [] });
    return shown;
  };

  it('opens Fly, where the first steps are, and only once', () => {
    expect(visit({})).toEqual(['fly']);
  });

  it('opens it too beside the folder that the dashboard added by itself', () => {
    expect(visit({ projects: [{ firings: 0 }] })).toEqual(['fly']);
  });

  it('stays where it is when there is a project, a link, a choice, or room for everything', () => {
    expect(visit({ projects: [{}, {}] })).toEqual([]);
    expect(visit({ projects: [{ firings: 1 }] })).toEqual([]);
    expect(visit({ hash: '#health' })).toEqual([]);
    expect(visit({ subject: 'community' })).toEqual([]);
    expect(visit({ isWide: true })).toEqual([]);
    expect(visit({ mode: 'tabs' })).toEqual([]);
  });
});

describe('adding the sample while the dashboard does not answer', () => {
  it('says what to do, not the title of the button', () => {
    expect(ob).toContain("snack(tr('obAddSampleDown'), 'err')");
    expect(ob).not.toContain("tr('obAddSample')");
  });
});

describe('the tour and the ladder are one path', () => {
  it('the tour’s last step hands over to the checklist', () => {
    expect(tour).toContain("tr('tourToLadder')");
    // Its own class: reusing tour-next would make any 'advance' walk exit
    // the dialog, which is exactly what it did the first time.
    expect(tour).toContain("'tour-start'");
    expect(tour).toContain("typeof obFocusLadder === 'function'");
  });

  it('the hand-over target exists, and clears a stale snooze so it is visible', () => {
    expect(ob).toContain('function obFocusLadder()');
    expect(ob).toContain('localStorage.removeItem(OB_SNOOZE_KEY)');
  });

  it('it lands on the step being nudged about, not the top of the panel', () => {
    expect(ob).toContain('.ob-step.is-current .ob-step-action');
  });

  it('the ladder links back to the tour, and the control exists in the shell', () => {
    expect(ob).toContain("document.getElementById('ob-tour-link')");
    expect(ob).toContain("typeof openTour === 'function'");
    expect(renderShell()).toContain('id="ob-tour-link"');
  });
});

/**
 * THE CONTRIBUTION STEPS READ GITHUB (operator, 2026-09-15: "it looks like
 * the system never really checked GitHub — there are a sea of issues there
 * and fixes I already submitted"). They were ticked from marks this browser
 * wrote, so contributions made anywhere else counted for nothing.
 */
describe('the contribution steps read what GitHub says, not what this browser saw', () => {
  it('asks the server, and ORs the answer with the local mark', () => {
    expect(ob).toContain("fetch('/api/onboarding/contributions'");
    // The mark stays as a fast local yes, so an action just completed here
    // ticks immediately rather than waiting for the next answer.
    expect(ob).toContain("marks['publish-finding'] === 1 || obContrib.hasIssue === true");
    expect(ob).toContain("marks['submit-fix'] === 1 || obContrib.hasPr === true");
  });

  it('asks once, and only once the connection makes the question meaningful', () => {
    expect(ob).toContain('obContribAsked');
    expect(ob).toContain('if (obGithubConnected()) obAskContributions();');
  });

  it('re-syncs when the answer lands, since the model is computed synchronously', () => {
    expect(ob).toContain('syncOnboarding(obLastState);');
  });
});
