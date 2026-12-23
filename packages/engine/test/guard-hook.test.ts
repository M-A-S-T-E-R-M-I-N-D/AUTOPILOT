// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import type * as NodeFs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureWorktree } from '../src/adapters/worktree.js';
import { buildDenyDecision, NO_ROOT_REASON } from '../src/guard.js';
import { toGeminiDenyDecision } from '../src/gemini-guard.js';

/**
 * guard-hook.ts wires the real `dns.promises.lookup` for the WebFetch
 * DNS-rebinding check (THREAT-MODEL.md T6) — mocked here so the wiring is
 * provable without a real network dependency; `checkWebFetchDnsRebinding`
 * itself (guard.test.ts) already covers the pure decision logic against a
 * fake resolver.
 */
const lookupMock = vi.fn();
vi.mock('node:dns/promises', () => ({
  lookup: (hostname: string, opts?: unknown) => lookupMock(hostname, opts),
}));

/**
 * The deny log is written for real (the Codex tests below read it back); the
 * spy is only there to prove a run that names no log appends nowhere at all.
 */
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof NodeFs>();
  return { ...actual, appendFileSync: vi.fn(actual.appendFileSync) };
});
const appendFileSyncMock = vi.mocked(appendFileSync);

/**
 * guard-hook.ts is the stdin/stdout process shim around the pure, fully-tested
 * evaluateHookInput (guard.ts) — excluded from the coverage threshold like the
 * other CLI entry shims (vitest.config.ts), but its own wiring (stdin buffering,
 * the fail-closed empty-targetRoot path, exit-always-0) is real behavior worth
 * pinning directly, since it's what Claude Code actually invokes as the
 * PreToolUse hook.
 */

class FakeStdin extends EventEmitter {
  encoding: string | null = null;
  setEncoding(enc: string): void {
    this.encoding = enc;
  }
}

interface RunResult {
  readonly output: string;
  readonly exitCodes: readonly (number | undefined)[];
  readonly stdinEncoding: string | null;
}

/**
 * Import a fresh instance of guard-hook.ts with process.argv/stdin/stdout/exit
 * mocked, feed it stdin chunks + end, and capture what it wrote/exited with.
 * `targetRootArg` of `undefined` omits argv[2] entirely, so `process.argv[2]`
 * is itself `undefined` — the only way to exercise the `?? ''` fallback on
 * guard-hook.ts's first line rather than an explicit empty string.
 *
 * guard-hook.ts's stdin `'end'` handler is async (the WebFetch DNS-rebinding
 * check needs to await a real lookup), so `process.exit` can now be invoked
 * after an `await` — throwing there would only reject an unawaited promise,
 * not unwind synchronously the way the pre-async-handler version relied on.
 * The mock below just records instead; guard-hook.ts's own explicit `return`
 * after every `process.exit(0)` call keeps control flow correct without
 * that crutch. `vi.waitFor` polls until the (possibly still-pending) handler
 * has recorded its one exit code.
 */
async function runGuardHook(
  targetRootArg: string | undefined,
  chunks: readonly string[],
  extraArgs: readonly string[] = [],
): Promise<RunResult> {
  vi.resetModules();

  const fakeStdin = new FakeStdin();
  const originalArgv = process.argv;
  const originalStdin = process.stdin;
  const originalExit = process.exit;
  const originalWrite = process.stdout.write.bind(process.stdout);

  let output = '';
  const exitCodes: (number | undefined)[] = [];

  process.argv =
    targetRootArg === undefined
      ? [originalArgv[0] ?? 'node', 'guard-hook.js']
      : [originalArgv[0] ?? 'node', 'guard-hook.js', targetRootArg, ...extraArgs];
  Object.defineProperty(process, 'stdin', { value: fakeStdin, configurable: true });
  process.stdout.write = ((chunk: string) => {
    output += chunk;
    return true;
  }) as typeof process.stdout.write;
  process.exit = ((code?: number) => {
    exitCodes.push(code);
  }) as never;

  try {
    await import('../src/guard-hook.js');
    for (const chunk of chunks) fakeStdin.emit('data', chunk);
    fakeStdin.emit('end');
    await vi.waitFor(() => {
      expect(exitCodes.length).toBeGreaterThan(0);
    });
  } finally {
    process.argv = originalArgv;
    Object.defineProperty(process, 'stdin', { value: originalStdin, configurable: true });
    process.exit = originalExit;
    process.stdout.write = originalWrite;
  }

  return { output, exitCodes, stdinEncoding: fakeStdin.encoding };
}

beforeEach(() => {
  lookupMock.mockReset();
  appendFileSyncMock.mockClear();
});

afterEach(() => {
  vi.resetModules();
});

describe('guard-hook stdin/stdout shim', () => {
  it('prints the deny JSON and exits 0 for an escaping Bash command', async () => {
    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'cat /etc/passwd' },
    });
    const { output, exitCodes, stdinEncoding } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toContain('"permissionDecision":"deny"');
    expect(output).toContain('/work/sbx');
    expect(exitCodes).toEqual([0]);
    expect(stdinEncoding).toBe('utf8');
  });

  it('prints nothing and exits 0 for an in-bounds command (no decision)', async () => {
    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'pnpm test' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });

  it('buffers multiple stdin chunks before deciding', async () => {
    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'cat /etc/passwd' },
    });
    const half = Math.floor(payload.length / 2);
    const { output, exitCodes } = await runGuardHook('/work/sbx', [
      payload.slice(0, half),
      payload.slice(half),
    ]);
    expect(output).toContain('"permissionDecision":"deny"');
    expect(exitCodes).toEqual([0]);
  });

  it.each([
    ['Claude', { tool_name: 'Bash', tool_input: { command: 'ls' } }, '"permissionDecision":"deny"'],
    [
      'Gemini',
      {
        hook_event_name: 'BeforeTool',
        tool_name: 'run_shell_command',
        tool_input: { command: 'ls' },
      },
      '"decision":"deny"',
    ],
  ])('fails CLOSED when the guard itself breaks, for %s', async (_cli, payload, deny) => {
    vi.doMock('../src/guard-outbound.js', () => ({
      outboundDenial: () => {
        throw new RangeError('stack');
      },
    }));
    try {
      const { output, exitCodes } = await runGuardHook('/work/sbx', [JSON.stringify(payload)]);
      expect(output).toContain(deny);
      expect(output).toContain('GUARD FAILED');
      expect(exitCodes).toEqual([0]);
    } finally {
      vi.doUnmock('../src/guard-outbound.js');
    }
  });

  it('fails CLOSED (a deny, exit 0) when the target root is empty', async () => {
    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'cat /etc/passwd' },
    });
    const { output, exitCodes } = await runGuardHook('', [payload]);
    expect(JSON.parse(output)).toEqual(JSON.parse(buildDenyDecision(NO_ROOT_REASON)));
    expect(exitCodes).toEqual([0]);
  });

  it("fails closed when argv carries no target root at all (the ?? '' fallback)", async () => {
    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'cat /etc/passwd' },
    });
    const { output, exitCodes } = await runGuardHook(undefined, [payload]);
    expect(output).toContain('no target root');
    expect(exitCodes).toEqual([0]);
  });

  it('refuses every call on a missing root, even one nothing else would refuse', async () => {
    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'git status' },
    });
    const { output, exitCodes } = await runGuardHook('', [payload]);
    expect(output).toContain('no target root');
    expect(exitCodes).toEqual([0]);
  });

  it("answers a missing root in Gemini's own deny shape when Gemini asked", async () => {
    const payload = JSON.stringify({
      session_id: 's',
      transcript_path: 't.json',
      cwd: '/work/sbx',
      hook_event_name: 'BeforeTool',
      timestamp: '2026-12-21T00:00:00Z',
      tool_name: 'run_shell_command',
      tool_input: { command: 'git status' },
    });
    const { output, exitCodes } = await runGuardHook('', [payload]);
    expect(output).toBe(toGeminiDenyDecision(buildDenyDecision(NO_ROOT_REASON)));
    expect(exitCodes).toEqual([0]);
  });

  it('DENIES a Read outside the target (the tool-containment gap, closed)', async () => {
    const payload = JSON.stringify({
      tool_name: 'Read',
      tool_input: { file_path: '/etc/passwd' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toContain('CONTAINMENT');
    expect(exitCodes).toEqual([0]);
  });

  it('DENIES an Edit outside the target (the same escape hole the Read fix left open)', async () => {
    const payload = JSON.stringify({
      tool_name: 'Edit',
      tool_input: { file_path: '/etc/passwd' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toContain('CONTAINMENT');
    expect(exitCodes).toEqual([0]);
  });

  it('prints nothing for tools outside the guarded set', async () => {
    const payload = JSON.stringify({
      tool_name: 'WebFetch',
      tool_input: { file_path: '/etc/passwd' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
    expect(lookupMock).not.toHaveBeenCalled();
  });

  it('DENIES a WebFetch whose hostname resolves via DNS to a private address, even though the literal URL names none (rebinding, THREAT-MODEL.md T6)', async () => {
    lookupMock.mockResolvedValueOnce([{ address: '10.0.0.5', family: 4 }]);
    const payload = JSON.stringify({
      tool_name: 'WebFetch',
      tool_input: { url: 'https://attacker-controlled.example/', prompt: 'x' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toContain('"permissionDecision":"deny"');
    expect(output).toContain('10.0.0.5');
    expect(exitCodes).toEqual([0]);
    // `all: true` is load-bearing, not a preference: without it Node's lookup
    // resolves ONE address as a bare string, the check's `.find` over it
    // throws, and the deny is never written. Every address must be seen.
    expect(lookupMock).toHaveBeenCalledWith('attacker-controlled.example', { all: true });
  });

  it('ALLOWS a WebFetch whose hostname resolves only to public addresses', async () => {
    lookupMock.mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }]);
    const payload = JSON.stringify({
      tool_name: 'WebFetch',
      tool_input: { url: 'https://example.com/', prompt: 'x' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });

  it('never calls DNS for a WebFetch already denied by the literal-URL check', async () => {
    const payload = JSON.stringify({
      tool_name: 'WebFetch',
      tool_input: { url: 'http://127.0.0.1/', prompt: 'x' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toContain('SSRF GUARD');
    expect(exitCodes).toEqual([0]);
    expect(lookupMock).not.toHaveBeenCalled();
  });

  it('ALLOWS (fails open) when DNS resolution itself errors', async () => {
    lookupMock.mockRejectedValueOnce(new Error('ENOTFOUND'));
    const payload = JSON.stringify({
      tool_name: 'WebFetch',
      tool_input: { url: 'https://nonexistent.example/', prompt: 'x' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });

  it('prints nothing for malformed JSON on stdin', async () => {
    const { output, exitCodes } = await runGuardHook('/work/sbx', ['not json at all']);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });

  it('prints nothing for a git commit when there is no real repo to scan (fails open)', async () => {
    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'git commit -m "feat: x"' },
    });
    const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });
});

/** A Gemini CLI `BeforeTool` hook payload (epic 0036, gemini-guard.ts). */
function geminiPayload(toolName: string, toolInput: unknown): string {
  return JSON.stringify({
    hook_event_name: 'BeforeTool',
    tool_name: toolName,
    tool_input: toolInput,
  });
}

describe('guard-hook as the Gemini CLI BeforeTool hook', () => {
  it("prints Gemini's deny shape, not Claude's, for an escaping shell command", async () => {
    const { output, exitCodes } = await runGuardHook('/work/sbx', [
      geminiPayload('run_shell_command', { command: 'cat /etc/passwd' }),
    ]);
    const decision = JSON.parse(output) as { decision: string; reason: string };
    expect(decision.decision).toBe('deny');
    expect(decision.reason).toContain('/work/sbx');
    expect(output).not.toContain('permissionDecision');
    expect(exitCodes).toEqual([0]);
  });

  it('prints nothing for an in-bounds shell command or a tool the guard does not judge', async () => {
    for (const payload of [
      geminiPayload('run_shell_command', { command: 'pnpm test' }),
      geminiPayload('save_memory', { fact: 'x' }),
    ]) {
      const { output, exitCodes } = await runGuardHook('/work/sbx', [payload]);
      expect(output).toBe('');
      expect(exitCodes).toEqual([0]);
    }
  });

  it('prints ONE deny for a call whose second translated payload escapes', async () => {
    const { output } = await runGuardHook('/work/sbx', [
      geminiPayload('read_many_files', { include: ['src/a.ts', '/etc/passwd', '/etc/shadow'] }),
    ]);
    const decision = JSON.parse(output) as { decision: string; reason: string };
    expect(decision.reason).toContain('/etc/passwd');
    expect(decision.reason).not.toContain('/etc/shadow');
  });

  it('runs the DNS-rebinding check on a web_fetch URL too', async () => {
    lookupMock.mockResolvedValueOnce([{ address: '10.0.0.5', family: 4 }]);
    const { output } = await runGuardHook('/work/sbx', [
      geminiPayload('web_fetch', { prompt: 'summarize https://rebind.example/x' }),
    ]);
    expect(lookupMock).toHaveBeenCalledWith('rebind.example', { all: true });
    expect((JSON.parse(output) as { reason: string }).reason).toContain('10.0.0.5');
  });
});

/** A Codex CLI `PreToolUse` hook payload (epic 0036, codex-guard.ts). */
function codexPayload(toolName: string, toolInput: unknown): string {
  return JSON.stringify({
    hook_event_name: 'PreToolUse',
    cwd: '/work/sbx',
    tool_name: toolName,
    tool_input: toolInput,
  });
}

describe('guard-hook as the Codex CLI PreToolUse hook', () => {
  it("prints Claude's deny for an apply_patch that writes outside the target", async () => {
    const { output, exitCodes } = await runGuardHook('/work/sbx', [
      codexPayload('apply_patch', {
        command: '*** Begin Patch\n*** Add File: ../escape.ts\n+x\n*** End Patch',
      }),
    ]);
    const decision = JSON.parse(output) as {
      hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string };
    };
    expect(decision.hookSpecificOutput.permissionDecision).toBe('deny');
    expect(decision.hookSpecificOutput.permissionDecisionReason).toContain('/work/escape.ts');
    expect(exitCodes).toEqual([0]);
  });

  it('prints nothing for an in-bounds apply_patch, and judges a Codex shell call as it stands', async () => {
    const inBounds = await runGuardHook('/work/sbx', [
      codexPayload('apply_patch', {
        command: '*** Begin Patch\n*** Update File: src/a.ts\n@@\n-a\n+b\n*** End Patch',
      }),
    ]);
    expect(inBounds.output).toBe('');
    expect(inBounds.exitCodes).toEqual([0]);

    const shell = await runGuardHook('/work/sbx', [
      codexPayload('Bash', { command: 'cat /etc/passwd' }),
    ]);
    expect(shell.output).toContain('permissionDecision');
  });

  describe('the deny log a Codex run reads back, since `exec --json` never shows a blocked call', () => {
    let dir: string;

    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'guard-hook-denials-'));
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it('appends each deny it prints to the log named after the target root, one line per denied call', async () => {
      const log = join(dir, 'denials.jsonl');

      const first = await runGuardHook(
        '/work/sbx',
        [codexPayload('Bash', { command: 'cat /etc/passwd' })],
        [log],
      );
      const second = await runGuardHook(
        '/work/sbx',
        [codexPayload('Bash', { command: 'git push --force origin main' })],
        [log],
      );

      expect(readFileSync(log, 'utf8')).toBe(`${first.output}\n${second.output}\n`);
      expect(first.exitCodes).toEqual([0]);
    });

    it('logs nothing for a call it allows', async () => {
      const log = join(dir, 'denials.jsonl');

      const { output } = await runGuardHook(
        '/work/sbx',
        [codexPayload('Bash', { command: 'pnpm run test' })],
        [log],
      );

      expect(output).toBe('');
      expect(existsSync(log)).toBe(false);
    });

    it('appends nowhere for a deny when the run names no log (every Claude and Gemini run)', async () => {
      // The hook runs with the target repo as its cwd: any fallback path in
      // place of "no log" would land the deny as a stray file in the tree.
      const { output } = await runGuardHook('/work/sbx', [
        JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'cat /etc/passwd' } }),
      ]);

      expect(output).toContain('"permissionDecision":"deny"');
      expect(appendFileSyncMock).not.toHaveBeenCalled();
    });

    it('still prints the deny, and exits 0, when the log cannot be written', async () => {
      const log = join(dir, 'missing', 'denials.jsonl');

      const { output, exitCodes } = await runGuardHook(
        '/work/sbx',
        [codexPayload('Bash', { command: 'cat /etc/passwd' })],
        [log],
      );

      expect(output).toContain('"permissionDecision":"deny"');
      expect(exitCodes).toEqual([0]);
      expect(existsSync(log)).toBe(false);
    });
  });
});

function gitSync(repo: string, args: string[]): string {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
}

function initRepo(dir: string): void {
  gitSync(dir, ['init', '-q']);
  gitSync(dir, ['config', 'user.email', 'test@autopilot.dev']);
  gitSync(dir, ['config', 'user.name', 'Test']);
  gitSync(dir, ['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(dir, 'a.txt'), 'one');
  gitSync(dir, ['add', '-A']);
  gitSync(dir, ['commit', '-q', '-m', 'feat: AP-1 first']);
}

/**
 * End-to-end proof the pre-commit sibling scan (SLICE-RELAY DUP 2/3) is
 * actually wired into the PreToolUse hook a flight runs — real git worktrees,
 * not a mocked adapter, same spirit as fleet-digest.test.ts's real-worktree
 * coverage of the render half of this same intent-claims mechanism.
 */
describe('guard-hook pre-commit sibling scan (real git worktrees)', () => {
  let scratch: string;
  let target: string;

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), 'autopilot-guard-hook-scan-'));
    target = join(scratch, 'target-repo');
    mkdirSync(target);
    initRepo(target);
  });

  afterEach(() => {
    rmSync(scratch, { recursive: true, force: true });
  });

  it('DENIES a commit that stages a file a sibling claims right now', async () => {
    const branch = 'autopilot/flight-worktree-p--fleet-2';
    const siblingPath = join(scratch, '.autopilot-worktrees', 'p--fleet-2');
    mkdirSync(join(scratch, '.autopilot-worktrees'), { recursive: true });
    await ensureWorktree(target, siblingPath, branch);
    writeFileSync(join(siblingPath, '.autopilot-intent'), 'parser.ts — fix quoting\n');

    writeFileSync(join(target, 'parser.ts'), 'export {};');
    gitSync(target, ['add', 'parser.ts']);

    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'git commit -m "feat: touch parser"' },
    });
    const { output, exitCodes } = await runGuardHook(target, [payload]);
    expect(output).toContain('"permissionDecision":"deny"');
    expect(output).toContain('PRE-COMMIT SIBLING SCAN');
    expect(output).toContain('parser.ts');
    expect(exitCodes).toEqual([0]);
  });

  it('ALLOWS a commit whose staged files avoid every sibling claim', async () => {
    const branch = 'autopilot/flight-worktree-p--fleet-2';
    const siblingPath = join(scratch, '.autopilot-worktrees', 'p--fleet-2');
    mkdirSync(join(scratch, '.autopilot-worktrees'), { recursive: true });
    await ensureWorktree(target, siblingPath, branch);
    writeFileSync(join(siblingPath, '.autopilot-intent'), 'parser.ts — fix quoting\n');

    writeFileSync(join(target, 'unrelated.ts'), 'export {};');
    gitSync(target, ['add', 'unrelated.ts']);

    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'git commit -m "feat: touch unrelated"' },
    });
    const { output, exitCodes } = await runGuardHook(target, [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });

  it('never scans for a non-commit command, even with a colliding staged file (no false positives)', async () => {
    const branch = 'autopilot/flight-worktree-p--fleet-2';
    const siblingPath = join(scratch, '.autopilot-worktrees', 'p--fleet-2');
    mkdirSync(join(scratch, '.autopilot-worktrees'), { recursive: true });
    await ensureWorktree(target, siblingPath, branch);
    writeFileSync(join(siblingPath, '.autopilot-intent'), 'parser.ts — fix quoting\n');

    writeFileSync(join(target, 'parser.ts'), 'export {};');
    gitSync(target, ['add', 'parser.ts']);

    const payload = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } });
    const { output, exitCodes } = await runGuardHook(target, [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });

  it('ALLOWS a commit finalizing an in-progress merge even when it touches a file a sibling claims right now — a stale lane catching up is not "originating" conflicting work (ap-mtjwbrok-0)', async () => {
    const branch = 'autopilot/flight-worktree-p--fleet-2';
    const siblingPath = join(scratch, '.autopilot-worktrees', 'p--fleet-2');
    mkdirSync(join(scratch, '.autopilot-worktrees'), { recursive: true });
    await ensureWorktree(target, siblingPath, branch);
    writeFileSync(join(siblingPath, '.autopilot-intent'), 'parser.ts — fix quoting\n');

    const base = gitSync(target, ['rev-parse', '--abbrev-ref', 'HEAD']);
    gitSync(target, ['checkout', '-b', 'catch-up']);
    writeFileSync(join(target, 'parser.ts'), 'export {};');
    gitSync(target, ['add', 'parser.ts']);
    gitSync(target, ['commit', '-q', '-m', 'feat: add parser on the catch-up branch']);
    gitSync(target, ['checkout', base]);
    gitSync(target, ['merge', '--no-commit', '--no-ff', 'catch-up']);

    const payload = JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: 'git commit -m "chore: finish merge"' },
    });
    const { output, exitCodes } = await runGuardHook(target, [payload]);
    expect(output).toBe('');
    expect(exitCodes).toEqual([0]);
  });
});
