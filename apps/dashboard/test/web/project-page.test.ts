// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The per-project inside page (`/p/<id>`): the server anchors the shell to one
 * project via `data-project`, and the client renders that project's full view —
 * everything open — plus its task board, from the SAME live fleet state. These
 * tests drive the REAL served bundle in jsdom against a mocked /api/state.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { STRINGS } from '@autopilot/tokens';
import { renderShell, clientJs } from '../../src/web/shell.js';

// Every boot() below re-registers the client's document/window listeners
// (document.write keeps them, as browsers do); a delegated click handled by
// N stale copies toggles N times. Track what the client attaches and strip
// it after each test — the same discipline app-shell.test.ts uses.
type Tracked = [EventTarget, string, EventListenerOrEventListenerObject, unknown];
const trackedListeners: Tracked[] = [];
for (const target of [document, window] as EventTarget[]) {
  const native = target.addEventListener.bind(target);
  target.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: unknown,
  ) => {
    trackedListeners.push([target, type, listener, options]);
    return native(type, listener, options as AddEventListenerOptions | undefined);
  }) as typeof target.addEventListener;
}
afterEach(() => {
  for (const [target, type, listener, options] of trackedListeners.splice(0)) {
    target.removeEventListener(type, listener, options as EventListenerOptions | undefined);
  }
});

const PROJECT = {
  id: 'p1',
  slug: 'alpha',
  name: 'Alpha',
  status: 'flying',
  createdAt: 1,
  fileCount: 2,
  totalBytes: 100,
  languages: [{ language: 'typescript', files: 2, bytes: 100 }],
  topDirs: [{ dir: 'src', files: 2 }],
  hotFiles: ['src/a.ts'],
  gate: 'js · vitest run',
  backedUp: true,
  firings: 1,
  shipped: 1,
  cost: 0.1,
  tokensIn: 10,
  tokensOut: 5,
  shipRate: 1,
  openFindings: 0,
  gauge: { critical: 0, high: 0, medium: 0, low: 0 },
  lastActivityAt: 1,
  flightLog: [
    {
      id: 'f1',
      item: 'web-abc123',
      kind: 'fix',
      sha: 'a1b2c3d',
      shipped: true,
      gateResult: null,
      cost: 0.1234,
      tokensIn: 100,
      tokensOut: 50,
      turns: 7,
      commitSubject: 'fix: something',
      at: 5,
    },
    {
      id: 'f2',
      item: null,
      kind: 'fix',
      sha: 'e5f6a7b',
      shipped: false,
      gateResult: 'unverifiable',
      failedCheck: 'typecheck',
      cost: 0.05,
      tokensIn: 40,
      tokensOut: 20,
      turns: 3,
      commitSubject: 'fix: something else',
      at: 4,
    },
  ],
  activity: [],
  tasks: [
    {
      id: 't1',
      title: 'Orient — first pass',
      status: 'queued',
      severity: null,
      dimension: null,
      focus: false,
      priority: null,
      at: 1,
    },
    {
      id: 't2',
      title: 'Fix the login',
      status: 'in_progress',
      severity: 'high',
      dimension: 'ux',
      focus: false,
      priority: null,
      at: 2,
    },
  ],
};

const STATE = {
  generatedAt: 1,
  totals: {
    projects: 1,
    flying: 1,
    needsYou: 0,
    firings: 1,
    shipped: 1,
    openFindings: 0,
    cost: 0.1,
  },
  projects: [PROJECT],
  empty: false,
};

function boot(projectId: string): void {
  document.open();
  document.write(renderShell(projectId));
  document.close();
  globalThis.fetch = vi.fn(
    async () => ({ ok: true, json: async () => STATE }) as unknown as Response,
  );
  new Function(clientJs())();
}

describe('the flight plan editor (epic 0021 slice 3, second cut)', () => {
  const SPEC = {
    ecosystem: 'js',
    typecheck: { bin: 'pnpm', args: ['run', 'typecheck'], label: 'pnpm run typecheck' },
    test: { bin: 'pnpm', args: ['run', 'test'], label: 'pnpm run test' },
  };
  function bootWithPlan(planStatus = 200, gate: unknown = null): void {
    document.open();
    document.write(renderShell('p1'));
    document.close();
    globalThis.fetch = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.startsWith('/api/plan/publish')) {
        return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
      }
      if (u.startsWith('/api/plan')) {
        return {
          ok: planStatus === 200,
          status: planStatus,
          json: async () => ({ ok: true, spec: SPEC, gate }),
        } as unknown as Response;
      }
      return { ok: true, json: async () => STATE } as unknown as Response;
    });
    new Function(clientJs())();
  }
  function step(kind: string): HTMLElement {
    return document.querySelector(`[data-plan-step="${kind}"]`) as HTMLElement;
  }
  function publishButton(): HTMLButtonElement {
    return document.querySelector('[data-plan-publish]') as HTMLButtonElement;
  }
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders the gate as a chain of steps, edits into a local draft, and publishes on demand', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    const kinds = Array.from(document.querySelectorAll('[data-plan-step]')).map((b) =>
      b.getAttribute('data-plan-step'),
    );
    expect(kinds).toEqual(['typecheck', 'lint', 'format', 'test', 'build']);
    expect(step('lint').classList.contains('plan-step-off')).toBe(true);
    expect(step('test').classList.contains('plan-step-off')).toBe(false);
    expect(publishButton().disabled).toBe(true);

    // Select test and change its command: a draft appears and autosaves locally.
    step('test').click();
    const cmd = document.querySelector('[data-plan-command="test"]') as HTMLInputElement;
    expect(cmd.value).toBe('pnpm run test');
    cmd.value = 'pnpm run test -- --coverage';
    cmd.dispatchEvent(new Event('change', { bubbles: true }));
    const draft = JSON.parse(window.localStorage.getItem('ap-plan-draft:p1') ?? 'null');
    expect(draft.test.args).toEqual(['run', 'test', '--', '--coverage']);
    expect(draft.typecheck).toEqual(SPEC.typecheck);
    expect(publishButton().disabled).toBe(false);
    expect(document.querySelector('.plan-status')?.textContent).toBe(STRINGS.en['planEditorDraft']);

    // Publish posts the draft; it becomes the published plan and the local copy clears.
    publishButton().click();
    await vi.advanceTimersByTimeAsync(1);
    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const publish = calls.find((c) => String(c[0]) === '/api/plan/publish');
    expect(publish).toBeDefined();
    const sent = JSON.parse((publish?.[1] as RequestInit).body as string);
    expect(sent.project).toBe('p1');
    expect(sent.spec.ecosystem).toBe('js');
    expect(sent.spec.test.args).toEqual(['run', 'test', '--', '--coverage']);
    expect(window.localStorage.getItem('ap-plan-draft:p1')).toBeNull();
    expect(publishButton().disabled).toBe(true);
    expect(document.querySelector('.plan-status')?.textContent).toBe(
      STRINGS.en['planEditorPublishedNow'],
    );
  });

  // Epic 0025: the arrows between steps painted a → glyph, which kept pointing
  // right under dir=rtl while the chain ran right to left. Each is the vendored
  // arrow-right stroke now, decorative like the glyph it replaced.
  it('joins the steps with decorative arrow-right icons, not a → glyph', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    const arrows = Array.from(document.querySelectorAll('.plan-chain > .plan-arrow'));
    expect(arrows).toHaveLength(4);
    for (const arrow of arrows) {
      expect(arrow.getAttribute('aria-hidden')).toBe('true');
      expect(arrow.textContent).toBe('');
      expect(arrow.firstElementChild?.getAttribute('class')).toBe('icon icon-arrow-right');
    }
  });

  it('a saved draft survives a reload; Discard returns to the published plan', async () => {
    window.localStorage.setItem(
      'ap-plan-draft:p1',
      JSON.stringify({
        ...SPEC,
        lint: { bin: 'pnpm', args: ['run', 'lint'], label: 'pnpm run lint' },
      }),
    );
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    expect(step('lint').classList.contains('plan-step-off')).toBe(false);
    expect(publishButton().disabled).toBe(false);
    (document.querySelector('[data-plan-discard]') as HTMLElement).click();
    expect(step('lint').classList.contains('plan-step-off')).toBe(true);
    expect(publishButton().disabled).toBe(true);
    expect(window.localStorage.getItem('ap-plan-draft:p1')).toBeNull();
  });

  it('turning a step off drops it from the draft; turning it on with no command seeds one', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    step('lint').click();
    const on = document.querySelector('[data-plan-enabled="lint"]') as HTMLInputElement;
    on.checked = true;
    on.dispatchEvent(new Event('change', { bubbles: true }));
    expect(JSON.parse(window.localStorage.getItem('ap-plan-draft:p1') ?? 'null').lint.bin).toBe(
      'pnpm',
    );
    step('test').click();
    const off = document.querySelector('[data-plan-enabled="test"]') as HTMLInputElement;
    off.checked = false;
    off.dispatchEvent(new Event('change', { bubbles: true }));
    expect(
      JSON.parse(window.localStorage.getItem('ap-plan-draft:p1') ?? 'null').test,
    ).toBeUndefined();
  });

  it('undo and redo walk the draft history — Ctrl+Z / Ctrl+Shift+Z while the editor has focus', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    step('test').click();
    const cmd = () => document.querySelector('[data-plan-command="test"]') as HTMLInputElement;
    cmd().value = 'pnpm run test -- --coverage';
    cmd().dispatchEvent(new Event('change', { bubbles: true }));
    expect(cmd().value).toBe('pnpm run test -- --coverage');
    const undoBtn = () => document.querySelector('[data-plan-undo]') as HTMLButtonElement;
    const redoBtn = () => document.querySelector('[data-plan-redo]') as HTMLButtonElement;
    expect(undoBtn().disabled).toBe(false);
    expect(redoBtn().disabled).toBe(true);

    // Ctrl+Z from the editor: the edit is gone, the draft equals the published plan again.
    cmd().dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(cmd().value).toBe('pnpm run test');
    expect(window.localStorage.getItem('ap-plan-draft:p1')).toBeNull();
    expect(publishButton().disabled).toBe(true);
    expect(redoBtn().disabled).toBe(false);

    // Ctrl+Shift+Z brings it back; the button does the same.
    cmd().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true, bubbles: true }),
    );
    expect(cmd().value).toBe('pnpm run test -- --coverage');
    undoBtn().click();
    expect(cmd().value).toBe('pnpm run test');
    redoBtn().click();
    expect(cmd().value).toBe('pnpm run test -- --coverage');
    // A Discard is itself undoable.
    (document.querySelector('[data-plan-discard]') as HTMLElement).click();
    expect(cmd().value).toBe('pnpm run test');
    undoBtn().click();
    expect(cmd().value).toBe('pnpm run test -- --coverage');
  });

  // Epic 0024 (board web-mtywp7wk-tkdwhi): every edit redraws the editor, and the redraw
  // dropped keyboard focus to <body> — a keyboard user lost their place on each keystroke.
  it('keeps keyboard focus on the same control across a redraw, or on the selected step when it went disabled', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    const focused = (selector: string) => document.activeElement?.matches(selector) ?? false;

    // Enter/Space on a step selects it — focus stays on that step.
    step('test').focus();
    step('test').click();
    expect(focused('[data-plan-step="test"]')).toBe(true);

    // Toggling a step on from its checkbox — focus stays on the checkbox.
    step('lint').click();
    const on = document.querySelector('[data-plan-enabled="lint"]') as HTMLInputElement;
    on.focus();
    on.checked = true;
    on.dispatchEvent(new Event('change', { bubbles: true }));
    expect(focused('[data-plan-enabled="lint"]')).toBe(true);

    // Committing a command (Enter) — focus stays in the field; Ctrl+Z there keeps it too.
    const cmd = document.querySelector('[data-plan-command="lint"]') as HTMLInputElement;
    cmd.focus();
    cmd.value = 'pnpm run lint --fix';
    cmd.dispatchEvent(new Event('change', { bubbles: true }));
    expect(focused('[data-plan-command="lint"]')).toBe(true);
    (document.activeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }),
    );
    expect((document.querySelector('[data-plan-command="lint"]') as HTMLInputElement).value).toBe(
      'pnpm run lint',
    );
    expect(focused('[data-plan-command="lint"]')).toBe(true);

    // Undo walks history back to the published plan, which disables Undo itself:
    // focus lands on the selected step, never on <body>.
    const undoBtn = document.querySelector('[data-plan-undo]') as HTMLButtonElement;
    undoBtn.focus();
    undoBtn.click();
    expect((document.querySelector('[data-plan-undo]') as HTMLButtonElement).disabled).toBe(true);
    expect(focused('[data-plan-step="lint"]')).toBe(true);
  });

  // Epic 0024 (board web-mtywp7wk-tkdwhi, "arrow keys move selection"): the chain was five
  // Tab stops and a keyboard user reached the step's fields only past all of them. It is
  // now the WAI-ARIA tabs pattern: one Tab stop, arrows select, the fields are its panel.
  it('moves the selected step with the arrow keys, Home and End — one Tab stop, the fields its panel', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    const focused = (selector: string) => document.activeElement?.matches(selector) ?? false;
    const key = (k: string) =>
      (document.activeElement as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
      );
    const selectedKind = () =>
      document
        .querySelector('[data-plan-step][aria-selected="true"]')
        ?.getAttribute('data-plan-step');

    const chain = document.querySelector('.plan-chain') as HTMLElement;
    expect(chain.getAttribute('role')).toBe('tablist');
    const title = document.getElementById(chain.getAttribute('aria-labelledby') ?? '');
    expect(title?.textContent).toBe(STRINGS.en['planEditorTitle']);
    const tabs = Array.from(document.querySelectorAll('[data-plan-step]'));
    expect(tabs.map((t) => t.getAttribute('role'))).toEqual(Array(5).fill('tab'));
    expect(tabs.some((t) => t.hasAttribute('aria-pressed'))).toBe(false);
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1', '-1']);
    expect(selectedKind()).toBe('typecheck');
    const panel = document.getElementById(step('typecheck').getAttribute('aria-controls') ?? '');
    expect(panel?.getAttribute('role')).toBe('tabpanel');
    expect(panel?.getAttribute('aria-labelledby')).toBe(step('typecheck').id);
    expect(panel?.querySelector('[data-plan-command="typecheck"]')).not.toBeNull();

    // Right moves the selection and the focus together; the panel follows.
    step('typecheck').focus();
    key('ArrowRight');
    expect(selectedKind()).toBe('lint');
    expect(focused('[data-plan-step="lint"]')).toBe(true);
    expect(step('lint').getAttribute('tabindex')).toBe('0');
    expect(step('typecheck').getAttribute('tabindex')).toBe('-1');
    expect(document.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe(
      step('lint').id,
    );
    expect(document.querySelector('[data-plan-enabled="lint"]')).not.toBeNull();

    // End and Home jump to the ends; Right from the last and Left from the first wrap.
    key('End');
    expect(focused('[data-plan-step="build"]')).toBe(true);
    key('ArrowRight');
    expect(focused('[data-plan-step="typecheck"]')).toBe(true);
    key('ArrowLeft');
    expect(focused('[data-plan-step="build"]')).toBe(true);
    key('Home');
    expect(selectedKind()).toBe('typecheck');
    expect(focused('[data-plan-step="typecheck"]')).toBe(true);

    // Moving the selection is not an edit: no draft, nothing to undo.
    expect(window.localStorage.getItem('ap-plan-draft:p1')).toBeNull();
    expect((document.querySelector('[data-plan-undo]') as HTMLButtonElement).disabled).toBe(true);

    // Right to left (Hebrew), the chain draws mirrored: Left is the next step.
    document.documentElement.dir = 'rtl';
    key('ArrowLeft');
    expect(focused('[data-plan-step="lint"]')).toBe(true);
    document.documentElement.dir = 'ltr';
  });

  it('never pulls focus into the editor when the redraw started elsewhere', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    step('test').click();
    expect(document.activeElement).toBe(outside);
  });

  // Epic 0024 (board web-mtywp7wk-tkdwhi): "the gate as a readable plan with outcomes".
  it('reads as the gate it is: each step carries its last-run outcome, one line tallies the run', async () => {
    bootWithPlan(200, {
      firingId: 'p1:firing-9',
      at: Date.now() - 5 * 60 * 1000,
      checks: [
        { label: 'pnpm run typecheck', pass: true, durationMs: 4200 },
        { label: 'pnpm run test', pass: false, durationMs: 3000 },
        { label: 'pnpm run test', pass: false, durationMs: 61000 },
        { label: 'ci:doc-links', pass: false, durationMs: 200 },
        { label: 'ci:spdx', pass: true, durationMs: null },
      ],
    });
    await vi.advanceTimersByTimeAsync(1);
    const outcome = (kind: string) =>
      step(kind).querySelector('.plan-step-outcome') as HTMLElement | null;
    expect(outcome('typecheck')?.getAttribute('data-outcome')).toBe('pass');
    expect(outcome('typecheck')?.textContent).toBe(`${STRINGS.en['planEditorOutcomePass']} · 4s`);
    // The re-run's verdict and duration are the step's outcome, and the step reads as failed.
    expect(outcome('test')?.getAttribute('data-outcome')).toBe('fail');
    expect(outcome('test')?.textContent).toBe(`${STRINGS.en['planEditorOutcomeFail']} · 1m 1s`);
    expect(step('test').classList.contains('plan-step-failed')).toBe(true);
    expect(step('typecheck').classList.contains('plan-step-failed')).toBe(false);
    // An off step claims no outcome.
    expect(outcome('lint')).toBeNull();
    // The whole run, ci checks included, at a glance — and what failed, by name.
    const lines = Array.from(document.querySelectorAll('.plan-last-run p')).map(
      (p) => p.textContent,
    );
    expect(lines).toEqual([
      'Last gate run 5m ago: 2/4 passed.',
      'Failed: pnpm run test, ci:doc-links',
    ]);

    // A draft that changes the command has not run yet — and says so, until it is undone.
    step('typecheck').click();
    const cmd = document.querySelector('[data-plan-command="typecheck"]') as HTMLInputElement;
    cmd.value = 'tsc -b';
    cmd.dispatchEvent(new Event('change', { bubbles: true }));
    expect(outcome('typecheck')?.getAttribute('data-outcome')).toBe('none');
    expect(outcome('typecheck')?.textContent).toBe(STRINGS.en['planEditorOutcomeNone']);
    (document.querySelector('[data-plan-undo]') as HTMLElement).click();
    expect(outcome('typecheck')?.getAttribute('data-outcome')).toBe('pass');
  });

  it('says plainly when no gate run is recorded yet, and draws no outcomes', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    expect(document.querySelector('.plan-last-run')?.textContent).toBe(
      STRINGS.en['planEditorNoRun'],
    );
    expect(document.querySelector('.plan-step-outcome')).toBeNull();
  });

  it('leads the Plan subject: the editor comes before the observed pipeline', async () => {
    bootWithPlan();
    await vi.advanceTimersByTimeAsync(1);
    const plan = Array.from(document.querySelectorAll('main#fleet > [data-subject="plan"]')).map(
      (el) => el.className,
    );
    expect(plan).toEqual(['plan-editor', 'pipeline-section']);
  });

  it('is read-only where the plan route is not served', async () => {
    bootWithPlan(404);
    await vi.advanceTimersByTimeAsync(1);
    expect(document.querySelector('[data-plan-step]')).toBeNull();
    expect(document.querySelector('.plan-editor')?.textContent).toContain(
      STRINGS.en['planEditorUnavailable'],
    );
  });
});

describe('client-built panels survive live-state ticks (the flicker, 2026-09-12)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function bootWithStates(states: unknown[]): void {
    document.open();
    document.write(renderShell('p1'));
    document.close();
    let call = 0;
    globalThis.fetch = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.startsWith('/api/state')) {
        const s = states[Math.min(call, states.length - 1)];
        call += 1;
        return { ok: true, json: async () => s } as unknown as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
    });
    new Function(clientJs())();
  }

  it('keeps the same panel nodes across a tick whose data key did not change, and rebuilds them when a firing lands', async () => {
    const tick2 = { ...STATE, totals: { ...STATE.totals, cost: 0.2 } }; // a new signature, same data key
    const landed = {
      ...STATE,
      projects: [
        {
          ...PROJECT,
          flightLog: [{ ...PROJECT.flightLog[0], id: 'f3', at: 9 }, ...PROJECT.flightLog],
        },
      ],
    };
    bootWithStates([STATE, tick2, landed]);
    await vi.advanceTimersByTimeAsync(1);
    const round1 = document.querySelector('.round-panel');
    const plan1 = document.querySelector('.plan-editor');
    const console1 = document.querySelector('.console-panel');
    expect(round1).not.toBeNull();
    // The poll tick paints tick2: a changed signature, the same data key.
    await vi.advanceTimersByTimeAsync(3000);
    expect(document.querySelector('.round-panel')).toBe(round1);
    expect(document.querySelector('.plan-editor')).toBe(plan1);
    expect(document.querySelector('.console-panel')).toBe(console1);
    expect(round1!.isConnected).toBe(true);
    // A landed firing changes the key: the firing-summarising panels rebuild,
    // the editor and the console (no data dependency) stay.
    await vi.advanceTimersByTimeAsync(3000);
    expect(document.querySelector('.round-panel')).not.toBe(round1);
    expect(document.querySelector('.plan-editor')).toBe(plan1);
    expect(document.querySelector('.console-panel')).toBe(console1);
  });

  const upstream = { ...PROJECT, githubRepo: 'M-A-S-T-E-R-M-I-N-D/AUTOPILOT' };
  const firstTick = { ...STATE, projects: [upstream] };
  const secondTick = { ...firstTick, totals: { ...STATE.totals, cost: 0.2 } };

  it('keeps what the operator typed, ticked and opened across a tick', async () => {
    bootWithStates([firstTick, secondTick]);
    await vi.advanceTimersByTimeAsync(1);
    const pick = <T extends Element>(selector: string): T => document.querySelector<T>(selector)!;
    const board = pick('.tasks, .task-add').parentElement;
    pick<HTMLInputElement>('[data-github-public="p1"]').checked = true;
    pick<HTMLDetailsElement>('.github-pr-details').open = true;
    pick<HTMLInputElement>('.github-pr-title').value = 'Fix the chart';
    pick<HTMLInputElement>('.task-add input').value = 'a new task';
    pick<HTMLTextAreaElement>('.inbox-add textarea').value = 'a note';
    const syncResult = pick('.github-sync-result');

    await vi.advanceTimersByTimeAsync(3000);

    // The tick did rebuild the page around them.
    expect(pick('.task-add').parentElement).not.toBe(board);
    expect(pick<HTMLInputElement>('[data-github-public="p1"]').checked).toBe(true);
    expect(pick<HTMLDetailsElement>('.github-pr-details').open).toBe(true);
    expect(pick<HTMLInputElement>('.github-pr-title').value).toBe('Fix the chart');
    expect(pick<HTMLInputElement>('.task-add input').value).toBe('a new task');
    expect(pick<HTMLTextAreaElement>('.inbox-add textarea').value).toBe('a note');
    // A reply that lands after the tick still writes where the reader looks.
    expect(syncResult.isConnected).toBe(true);
  });

  it('gives keyboard focus back to the control a tick took it from', async () => {
    bootWithStates([firstTick, secondTick]);
    await vi.advanceTimersByTimeAsync(1);
    const startOver = document.querySelector<HTMLButtonElement>('[data-start-over="p1"]')!;
    startOver.focus();

    await vi.advanceTimersByTimeAsync(3000);

    expect(document.activeElement).toBe(startOver);
  });

  it('puts focus on the same board row when the row itself was built new', async () => {
    const task = { id: 't1', title: 'First', status: 'queued', source: 'dashboard', at: 1 };
    const withTask = (state: typeof firstTick): unknown => ({
      ...state,
      projects: [{ ...upstream, tasks: [task] }],
    });
    bootWithStates([withTask(firstTick), withTask(secondTick)]);
    await vi.advanceTimersByTimeAsync(1);
    const before = document.querySelector<HTMLElement>('[data-task-id="t1"] .task-title')!;
    before.focus();
    expect(document.activeElement).toBe(before);

    await vi.advanceTimersByTimeAsync(3000);

    const after = document.querySelector('[data-task-id="t1"] .task-title');
    expect(after).not.toBe(before);
    expect(document.activeElement).toBe(after);
  });
});

describe('the board as columns (epic 0021 slice 9)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** jsdom 31.3 answers matchMedia from its 1024px window; the tests pin the answer. */
  function stubMatchMedia(matches: boolean): void {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media: string) =>
        ({
          matches,
          media,
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        }) as MediaQueryList,
    );
  }

  it('places every row in a column by status, counts the columns, and remembers the toggle', async () => {
    stubMatchMedia(false);
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);
    const card = document.querySelector('[data-board-view]') as HTMLElement;
    expect(card.getAttribute('data-board-view')).toBe('auto');
    expect(document.querySelector('[data-task-id="t1"]')?.getAttribute('data-task-status')).toBe(
      'queued',
    );
    expect(document.querySelector('[data-task-id="t2"]')?.getAttribute('data-task-status')).toBe(
      'in_progress',
    );
    const counts = Array.from(document.querySelectorAll('.board-column-count')).map(
      (n) => n.textContent,
    );
    expect(counts).toEqual(['1', '1', '0']);

    // A narrow window: "auto" reads as a list, so the toggle offers Columns.
    const toggle = document.querySelector('[data-board-view-toggle]') as HTMLButtonElement;
    expect(toggle.textContent).toBe('Columns');
    expect(toggle.hasAttribute('aria-pressed')).toBe(false);
    toggle.click();
    expect(card.getAttribute('data-board-view')).toBe('columns');
    expect(window.localStorage.getItem('ap-board-view')).toBe('columns');
    expect(toggle.textContent).toBe('List');
    expect(toggle.hasAttribute('aria-pressed')).toBe(false);

    // The next render (a state tick) keeps the remembered view.
    await vi.advanceTimersByTimeAsync(3000);
    expect(
      (document.querySelector('[data-board-view]') as HTMLElement).getAttribute('data-board-view'),
    ).toBe('columns');
  });

  it('"auto" reads as columns on a wide window, so the toggle offers List', async () => {
    stubMatchMedia(true);
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 64rem)');
    const card = document.querySelector('[data-board-view]') as HTMLElement;
    expect(card.getAttribute('data-board-view')).toBe('auto');
    const toggle = document.querySelector('[data-board-view-toggle]') as HTMLButtonElement;
    expect(toggle.textContent).toBe('List');
  });

  it('"auto" reads as a list until at least two columns would have rows — columns show flow, not a queue', async () => {
    const allQueued = {
      ...STATE,
      projects: [
        {
          ...PROJECT,
          tasks: PROJECT.tasks.map((t) => ({ ...t, status: 'queued' })),
        },
      ],
    };
    document.open();
    document.write(renderShell('p1'));
    document.close();
    globalThis.fetch = vi.fn(
      async () => ({ ok: true, json: async () => allQueued }) as unknown as Response,
    );
    new Function(clientJs())();
    await vi.advanceTimersByTimeAsync(1);
    const card = document.querySelector('[data-board-view]') as HTMLElement;
    expect(card.getAttribute('data-board-view')).toBe('list');
    // The toggle still forces columns, and the choice is remembered.
    (document.querySelector('[data-board-view-toggle]') as HTMLButtonElement).click();
    expect(card.getAttribute('data-board-view')).toBe('columns');
    expect(window.localStorage.getItem('ap-board-view')).toBe('columns');
  });

  it('the stylesheet lays the columns out by status with dense auto-flow, from md by choice and from lg by default', async () => {
    const { layoutCss } = await import('../../src/web/layout-css.js');
    const css = layoutCss();
    expect(css).toContain('[data-board-view="columns"] .tasks { display: grid;');
    expect(css).toContain('grid-auto-flow: row dense');
    expect(css).toContain('[data-board-view="auto"] .task[data-task-status="done"]');
    const mdAt = css.indexOf('@media (min-width: 48rem) {\n  [data-board-view="columns"]');
    const lgAt = css.indexOf('@media (min-width: 64rem) {\n  [data-board-view="auto"]');
    expect(mdAt).toBeGreaterThan(-1);
    expect(lgAt).toBeGreaterThan(mdAt);
  });
});

describe('the per-project inside page', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders the anchored project with its detail open, tasks, and a back link', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    expect(document.body.dataset['project']).toBe('p1');
    expect(document.querySelector('.card-title')?.textContent).toBe('Alpha');
    // The inside page is a single full-width column (readable boards, not
    // 300px card cells that crush long task titles into 1-char lines).
    expect(document.getElementById('fleet')?.classList.contains('project-mode')).toBe(true);
    // The inside page opens everything.
    const det = document.querySelector('details.detail') as HTMLDetailsElement | null;
    expect(det?.open).toBe(true);
    // The task board is rendered from live data.
    const tasks = Array.from(document.querySelectorAll('.task')).map((t) => t.textContent ?? '');
    expect(tasks).toHaveLength(2);
    expect(tasks[1]).toContain('Fix the login');
    expect(tasks[1]).toContain('high');
    // Back to the fleet.
    expect(document.querySelector('.back a')?.getAttribute('href')).toBe('/');
  });

  it('shows the real per-firing cost and turn count in the flight log', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    const row = document.querySelector('.flightlog .flight') as HTMLLIElement | null;
    expect(row).not.toBeNull();
    // Compact chip shows the cost; turns live in the click-to-expand detail
    // (progressive disclosure — the operator's "it's overloaded" feedback).
    expect(row!.querySelector('.flight-cost')?.textContent).toBe('$0.12');
    // The compact row also carries a truncated sha chip — no click needed to
    // find which commit a firing produced (GitHub-familiar flight history).
    expect(row!.querySelector('.flight-sha')?.textContent).toBe('a1b2c3d');
    (row!.querySelector('.flight-head .flight-item') as HTMLButtonElement).click();
    // The deferred re-render goes through refresh() (fetch → json → render):
    // step the fake clock a few times so the whole promise chain settles.
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(10);
    const open = document.querySelector('.flightlog .flight-open .flight-detail');
    expect(open).not.toBeNull();
    expect(open!.textContent).toContain('7 turns');
    // Drain every pending timer/microtask INSIDE this document — the click
    // re-render schedules async paints (docs fetch etc.) that must not leak
    // past teardown into the next test's freshly-written document.
    await vi.advanceTimersByTimeAsync(5000);
  });

  it('explains an unverified row: which check crashed, and that the commit was left in place', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    const rows = Array.from(document.querySelectorAll('.flightlog .flight'));
    const unverifiedRow = rows[1] as HTMLLIElement;
    expect(unverifiedRow.querySelector('.flight-dot')?.className).toContain('flight-unverified');
    (unverifiedRow.querySelector('.flight-head .flight-item') as HTMLButtonElement).click();
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(10);
    const open = document.querySelectorAll('.flightlog .flight-open .flight-detail')[0];
    expect(open).not.toBeUndefined();
    expect(open!.textContent).toContain('typecheck crashed before it could judge the work');
    expect(open!.textContent).toContain('commit left in place');
    await vi.advanceTimersByTimeAsync(5000);
  });

  it('shows an honest not-found state for an unknown project id', async () => {
    boot('ghost');
    await vi.advanceTimersByTimeAsync(1);
    expect(document.querySelector('.empty h2')?.textContent).toBe('Project not found');
  });

  it('marks a task done from the board (delegated button → POST /api/task/status)', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    const done = document.querySelector('[data-task-done="t2"]') as HTMLButtonElement | null;
    expect(done).not.toBeNull();
    done!.click();
    await vi.advanceTimersByTimeAsync(1);

    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const statusCall = calls.find((c) => String(c[0]).includes('/api/task/status'));
    expect(statusCall).toBeDefined();
    expect(JSON.parse((statusCall?.[1] as RequestInit).body as string)).toEqual({
      id: 't2',
      status: 'done',
    });
  });

  it('adds a task from the board form (POST /api/task/create with the project id)', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    const form = document.querySelector('[data-task-add="p1"]') as HTMLFormElement | null;
    expect(form).not.toBeNull();
    const input = form!.querySelector('input[name="title"]') as HTMLInputElement;
    input.value = 'Review the auth flow';
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(1);

    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const createCall = calls.find((c) => String(c[0]).includes('/api/task/create'));
    expect(createCall).toBeDefined();
    expect(JSON.parse((createCall?.[1] as RequestInit).body as string)).toEqual({
      project: 'p1',
      title: 'Review the auth flow',
    });
  });

  it('locks focus from the board (🎯 → POST /api/task/focus)', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    const btn = document.querySelector('[data-task-focus="t1"]') as HTMLButtonElement | null;
    expect(btn).not.toBeNull();
    expect(btn!.getAttribute('aria-pressed')).toBe('false');
    btn!.click();
    await vi.advanceTimersByTimeAsync(1);

    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const focusCall = calls.find((c) => String(c[0]).includes('/api/task/focus'));
    expect(focusCall).toBeDefined();
    expect(JSON.parse((focusCall?.[1] as RequestInit).body as string)).toEqual({
      id: 't1',
      focus: true,
    });
  });

  it('reorders from the board (↓ → POST /api/task/reorder with the full new order)', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    const down = document.querySelector(
      '[data-task-id="t1"] [data-task-move="down"]',
    ) as HTMLButtonElement | null;
    expect(down).not.toBeNull();
    down!.click();
    await vi.advanceTimersByTimeAsync(1);

    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const reorderCall = calls.find((c) => String(c[0]).includes('/api/task/reorder'));
    expect(reorderCall).toBeDefined();
    expect(JSON.parse((reorderCall?.[1] as RequestInit).body as string)).toEqual({
      project: 'p1',
      ids: ['t2', 't1'],
    });
    // The move was announced for assistive tech.
    expect(document.getElementById('task-reorder-live')?.textContent).toContain('position 2 of 2');
  });

  it('reorders from the board via pointer drag (dragstart→dragover→drop→dragend → POST /api/task/reorder)', async () => {
    boot('p1');
    await vi.advanceTimersByTimeAsync(1);

    const li = document.querySelector('[data-task-id="t1"]') as HTMLLIElement | null;
    const list = document.querySelector('ul.tasks') as HTMLUListElement | null;
    expect(li).not.toBeNull();
    expect(list).not.toBeNull();
    // Only workable (queued/in_progress) rows get the drag affordance.
    expect(li!.getAttribute('draggable')).toBe('true');

    li!.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    expect(li!.classList.contains('task-dragging')).toBe(true);
    list!.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    list!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    li!.dispatchEvent(new Event('dragend', { bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(1);

    // Dragging class is cleared once the drag ends.
    expect(li!.classList.contains('task-dragging')).toBe(false);
    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const reorderCall = calls.find((c) => String(c[0]).includes('/api/task/reorder'));
    expect(reorderCall).toBeDefined();
    expect(JSON.parse((reorderCall?.[1] as RequestInit).body as string)).toEqual({
      project: 'p1',
      ids: ['t2', 't1'],
    });
    expect(document.getElementById('task-reorder-live')?.textContent).toBe('Reordered by drag.');
  });

  it('caps done-task history to a chunk of 15, revealing more on click (open queue stays full)', async () => {
    const doneTasks = Array.from({ length: 20 }, (_, i) => ({
      id: `d${i}`,
      title: `Old task ${i}`,
      status: 'done',
      severity: null,
      dimension: null,
      focus: false,
      priority: null,
      at: 100 + i,
    }));
    const project2 = {
      ...PROJECT,
      id: 'p2',
      slug: 'beta',
      tasks: [...PROJECT.tasks, ...doneTasks],
    };
    const state2 = { ...STATE, projects: [project2] };
    document.open();
    document.write(renderShell('p2'));
    document.close();
    globalThis.fetch = vi.fn(
      async () => ({ ok: true, json: async () => state2 }) as unknown as Response,
    );
    new Function(clientJs())();
    await vi.advanceTimersByTimeAsync(1);

    // Open queue (2) always fully visible; done history capped at 15 of 20.
    expect(document.querySelectorAll('.task').length).toBe(17);
    expect(document.querySelectorAll('.task .task-done').length).toBe(15);
    const more = document.querySelector('[data-task-history-more="p2"]');
    expect(more?.textContent).toBe('Load more done (showing 15 of 20)');

    (more as HTMLButtonElement).click();
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(10);

    expect(document.querySelectorAll('.task').length).toBe(22);
    expect(document.querySelector('[data-task-history-more="p2"]')).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it('fleet cards link INTO the inside page', async () => {
    document.open();
    document.write(renderShell()); // fleet mode
    document.close();
    globalThis.fetch = vi.fn(
      async () => ({ ok: true, json: async () => STATE }) as unknown as Response,
    );
    new Function(clientJs())();
    await vi.advanceTimersByTimeAsync(1);

    expect(document.querySelector('.card-title a')?.getAttribute('href')).toBe('/p/p1');
  });
});
