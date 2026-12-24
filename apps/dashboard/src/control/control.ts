// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';
import { serializeState, parseState, classifyStatus, isSafePid } from './state.js';
import type {
  ControlConfig,
  StatusResult,
  StopResult,
  DashboardState,
  DoctorCheck,
} from './types.js';
import { otlpConfigFromEnv } from '../flight/otlp.js';
import { STOP_GRACE_MS } from '../flight/spawn-flight.js';
import { findPortOwnerPid } from './port-owner.js';
import { inspectPort, portTakenLines, type InspectPort } from './port-check.js';
import { commandLineOf, isAnyServer, killServer, runsServerEntry } from './server-process.js';

const STOPPED: StatusResult = { state: 'stopped', pid: null, port: null, url: null };

// SUICIDE GUARD, primary layer (web-msp5g6nf-owl9jp): a prior flight ran the
// dashboard's own stop command live and killed the host process that was
// running it, taking the flight down too. `spawn-flight.ts` sets
// AUTOPILOT_FLIGHT=1 on every flight's process tree, inherited by any
// subprocess the agent spawns (a `pnpm dashboard:stop` Bash call included) —
// checked HERE, in the tool that actually performs the stop/restart, so no
// invocation shape (npm script, CLI arg, .cmd launcher) can slip past it.
// `guard.ts`'s Bash-text pattern match on the same class of command is now
// the backstop, not the primary defense — text patterns are guessable and
// bypassable; this env check is not.
const FLIGHT_GUARD_MESSAGE =
  'refusing: this process is running inside an AUTOPILOT flight (AUTOPILOT_FLIGHT=1). ' +
  'A flight has no legitimate reason to stop or restart the dashboard hosting it — a prior ' +
  'flight did exactly this and killed the very process that was running it. If the dashboard ' +
  'genuinely needs to stop or restart, do it from a normal terminal outside the flight.';

function assertNotInFlight(): void {
  if (process.env['AUTOPILOT_FLIGHT'] === '1') throw new Error(FLIGHT_GUARD_MESSAGE);
}

/** How the control learns whose a process or a port is; tests replace them. */
export interface ControlProbes {
  readonly inspectPort: InspectPort;
  readonly commandLineOf: (pid: number) => string | null;
  readonly uptimeSeconds: () => number;
}

const REAL_PROBES: ControlProbes = { inspectPort, commandLineOf, uptimeSeconds: uptime };

/** The recorded server while its process lives. `isCertain` is false when the
 *  system would not say what that process is: then it is never signalled. */
interface LiveRecord {
  readonly record: DashboardState;
  readonly isCertain: boolean;
}

/**
 * Safe lifecycle control for the read-only dashboard (start/stop/status/restart/
 * doctor). Security posture: spawns only the LOCAL built server via an argv array
 * (no shell, no remote), signals ONLY a process that is proved to be an AUTOPILOT
 * dashboard (the recorded one, or the one that answers as such on our port), and
 * reads the record defensively.
 */
export class DashboardControl {
  private readonly statePath: string;
  private readonly logPath: string;
  /** The process this instance started or has already checked, so a watchdog
   *  that asks every few seconds does not repeat the check. */
  private verified: { readonly pid: number; readonly at: number } | null = null;

  constructor(
    private readonly config: ControlConfig,
    private readonly now: () => number = () => Date.now(),
    /** STOP ESCALATION seam (mirrors `createSpawnFlight`'s `forceKill` param,
     *  same STPA finding web-mt1qa7go-9zjnc0) — tests inject a spy instead of
     *  depending on a real OS process ignoring SIGTERM, which Windows can't
     *  even produce (`process.kill(pid, 'SIGTERM')` unconditionally
     *  terminates there, same as SIGKILL). */
    private readonly forceKill: (pid: number) => void = killServer,
    /** PORT-SQUATTER FALLBACK seam (BUG web-mto5bxd1-x00maq) — tests inject a
     *  stub instead of depending on a real `netstat`/`lsof` probe. */
    private readonly findPortOwner: (port: number) => number | null = findPortOwnerPid,
    private readonly probes: ControlProbes = REAL_PROBES,
  ) {
    this.statePath = join(config.stateDir, 'dashboard.json');
    this.logPath = join(config.stateDir, 'dashboard.log');
  }

  private read(): DashboardState | null {
    if (!existsSync(this.statePath)) return null;
    try {
      return parseState(readFileSync(this.statePath, 'utf8'));
    } catch {
      return null;
    }
  }

  private pidAlive(pid: number): boolean {
    if (!isSafePid(pid)) return false;
    try {
      process.kill(pid, 0); // signal 0 = existence/permission probe, kills nothing
      return true;
    } catch {
      return false;
    }
  }

  private clear(): void {
    rmSync(this.statePath, { force: true });
  }

  /** Not for ever: the number may pass to another program between two looks. */
  private static readonly VERIFIED_MS = 60_000;

  private isVouched(pid: number): boolean {
    if (this.verified?.pid !== pid) return false;
    return this.now() - this.verified.at < DashboardControl.VERIFIED_MS;
  }

  private vouchFor(pid: number): void {
    this.verified = { pid, at: this.now() };
  }

  /** Is the recorded process our server? A number alone is no proof: after the
   *  server ended (a reboot, a crash) the system gives it to other programs. */
  private identify(record: DashboardState): 'ours' | 'other' | 'unknown' {
    if (this.findPortOwner(record.port) === record.pid) return 'ours';
    // Nothing that was started before the last boot can still run. Asked after
    // the port, so a corrected clock cannot disown a server that serves.
    const bootedAt = this.now() - this.probes.uptimeSeconds() * 1000;
    if (record.startedAt < bootedAt) return 'other';
    const commandLine = this.probes.commandLineOf(record.pid);
    if (commandLine === null) return 'unknown';
    return runsServerEntry(commandLine, this.config.serverEntry) ? 'ours' : 'other';
  }

  private liveRecord(): LiveRecord | null {
    const record = this.read();
    if (record === null) return null;
    if (!this.pidAlive(record.pid)) return null;
    if (this.isVouched(record.pid)) return { record, isCertain: true };
    const identity = this.identify(record);
    if (identity === 'other') return null;
    if (identity === 'ours') this.vouchFor(record.pid);
    return { record, isCertain: identity === 'ours' };
  }

  /** The recorded server, or null when none runs. Throws when its process is
   *  alive but could be anybody's: whoever calls this is about to signal it. */
  private serverToSignal(): DashboardState | null {
    const live = this.liveRecord();
    if (live === null) return null;
    if (live.isCertain) return live.record;
    throw new Error(
      `refused: process ${live.record.pid} is recorded as the dashboard, but the system does not ` +
        'say what it is, so it was not stopped. If it is the dashboard, end it yourself. ' +
        `If it is not, delete ${this.statePath} and try again.`,
    );
  }

  status(): StatusResult {
    const hasRecord = this.read() !== null;
    const record = this.liveRecord()?.record;
    const state = classifyStatus(hasRecord, record !== undefined);
    if (state === 'stale') this.clear();
    if (state === 'running' && record) {
      return { state, pid: record.pid, port: record.port, url: `http://127.0.0.1:${record.port}` };
    }
    return STOPPED;
  }

  /** `replace: true` is for a server replacing ITSELF (post-landing
   *  self-restart): the caller IS the recorded live process, so the plain
   *  reuse check would see the caller's own pid alive, spawn nothing, and
   *  leave the health probe polling a port whose listener just closed — the
   *  exact thrice-observed field failure. It skips the reuse check and
   *  overwrites the run record with the replacement's pid. */
  start(options: { replace?: boolean } = {}): StatusResult {
    if (!options.replace) {
      const current = this.status();
      if (current.state === 'running') return current;
    }

    mkdirSync(this.config.stateDir, { recursive: true });
    const fd = openSync(this.logPath, 'a');
    const child = spawn(this.config.nodeBin, [this.config.serverEntry], {
      detached: true,
      stdio: ['ignore', fd, fd],
      windowsHide: true,
      env: {
        ...process.env,
        AUTOPILOT_DASHBOARD_PORT: String(this.config.port),
        // The detached server must NOT open a browser; the CLI opens it once,
        // after a readiness probe, so we never get a double tab or a race.
        AUTOPILOT_NO_OPEN: '1',
      },
    });
    closeSync(fd);

    const pid = child.pid;
    if (pid === undefined || !isSafePid(pid)) {
      throw new Error('failed to start the dashboard server (no pid)');
    }
    child.unref();
    this.vouchFor(pid);

    const state: DashboardState = { pid, port: this.config.port, startedAt: this.now() };
    writeFileSync(this.statePath, serializeState(state));
    return {
      state: 'running',
      pid,
      port: this.config.port,
      url: `http://127.0.0.1:${this.config.port}`,
    };
  }

  /**
   * STOP ESCALATION (STPA finding web-mt1qa7go-9zjnc0, "SOUL/LESSON PRUNE"
   * board web-mt1qajrv-ukabrc — the STPA harvest named this same
   * "children never escalate past SIGTERM" gap that `spawn-flight.ts`'s
   * `kill()` already closed for FLIGHT children; this closes it for the
   * dashboard SERVER's own process, the one caller that never got it).
   * Previously `stop()` sent one SIGTERM, unconditionally cleared the state
   * record, and returned — a server that didn't actually exit (wedged, or
   * the signal lost a race) was left running forever with no record of it,
   * so the NEXT `start()` would spawn a second instance instead of noticing
   * the orphan. `stop()` stays synchronous (unchanged contract, every
   * existing caller) by not awaiting the escalation: it schedules a
   * `forceKill` re-check `STOP_GRACE_MS` out, unref'd so a pending timer
   * never keeps the dashboard alive on its own, and it is a no-op once the
   * pid is confirmed gone.
   */
  stop(): StopResult {
    assertNotInFlight();
    const pid = this.serverToSignal()?.pid ?? null;
    if (pid !== null) {
      this.askToEnd(pid);
      setTimeout(() => {
        if (this.pidAlive(pid)) this.forceKill(pid);
      }, STOP_GRACE_MS).unref();
    }
    this.clear();
    return { ...STOPPED, stoppedPid: pid };
  }

  /** Waits until a stopped server is really gone, by force if it must. The
   *  timer in `stop()` cannot do that for the CLI, which exits before it runs. */
  confirmStopped(pid: number): Promise<boolean> {
    return this.confirmDead(pid, STOP_GRACE_MS);
  }

  private askToEnd(pid: number): void {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }

  /** Poll interval while `restart()` waits for the OLD pid to actually exit
   *  before spawning the replacement — see `waitForExit`. */
  private static readonly RESTART_EXIT_POLL_MS = 20;

  /** Polls until `pid` is no longer alive or `timeoutMs` elapses. Used only
   *  by `restart()` (BUG ap-mt2sz1zv-2) to confirm the OLD server is
   *  actually gone, not just signaled, before the replacement binds the same
   *  port. Bounded by `timeoutMs` so a pid that never exits (signal lost,
   *  wedged process) can't hang restart() forever — `stop()`'s own
   *  forceKill escalation already guarantees the pid is gone by
   *  STOP_GRACE_MS, so that is the same bound used here. */
  private waitForExit(pid: number, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    return new Promise((resolve) => {
      const tick = (): void => {
        if (!this.pidAlive(pid) || Date.now() >= deadline) {
          resolve();
          return;
        }
        setTimeout(tick, DashboardControl.RESTART_EXIT_POLL_MS);
      };
      tick();
    });
  }

  /** Bounded wait after `forceKill` before giving up on a pid — `forceKill`
   *  is itself asynchronous (Windows spawns a detached `taskkill`, POSIX
   *  sends SIGKILL to a process group), so even a WORKING kill needs a short
   *  buffer, not an instant confirmation. */
  private static readonly FORCE_KILL_CONFIRM_MS = 2_000;

  /**
   * Confirms `pid` is actually dead, escalating through `forceKill` ITSELF
   * if SIGTERM alone hasn't worked by `sigtermWaitMs` — never a background
   * fire-and-forget timer. Returns whether death is now confirmed; never
   * throws.
   */
  private async confirmDead(pid: number, sigtermWaitMs: number): Promise<boolean> {
    await this.waitForExit(pid, sigtermWaitMs);
    if (!this.pidAlive(pid)) return true;
    this.forceKill(pid);
    await this.waitForExit(pid, DashboardControl.FORCE_KILL_CONFIRM_MS);
    return !this.pidAlive(pid);
  }

  /**
   * restart() = stop() then start(), but chaining them naively raced: stop()
   * returns the instant SIGTERM is sent — before the OS has actually
   * reclaimed the OLD process's listening socket — so the immediate start()
   * that followed could bind onto a port the old pid was still holding and
   * fail with EADDRINUSE (BUG ap-mt2sz1zv-2).
   *
   * A first fix bounded the wait by STOP_GRACE_MS and trusted the bare
   * timeout as proof of death — but that timeout fires whether or not the
   * pid actually died, racing `stop()`'s OWN unref'd forceKill-escalation
   * timer (same delay, no ordering guarantee) and sometimes losing: `start()`
   * would fire while the old server was still very much alive and still
   * holding the port — "two main.js processes, stale one holding the port"
   * (BUG web-mto5bxd1-x00maq, recurred twice in the field). `confirmDead`
   * now escalates through `forceKill` itself, in-line, instead of racing a
   * side timer — `restart()` refuses to guess by spawning a replacement it
   * cannot confirm won't collide.
   *
   * Even a confirmed-dead recorded pid doesn't guarantee the port is free:
   * the RUNBOOK "stale server" gap (docs/RUNBOOK.md #2) — a server this
   * control never tracked (a plain `pnpm dashboard`, a crashed IDE task) can
   * hold the same port invisibly. `replaceStaleServer` ends that one too, but
   * only a server that answers as an AUTOPILOT dashboard: anything else on the
   * port is a program of the person's own, and restart refuses instead.
   */
  async restart(say: (line: string) => void = () => {}): Promise<StatusResult> {
    assertNotInFlight();
    const own = this.serverToSignal();
    const isOwnPort = own?.port === this.config.port;
    // When our server is not the one on the port, a refusal must come before
    // our server is stopped, or the person is left with no dashboard at all.
    if (!isOwnPort) await this.replaceStaleServer(say);
    this.stop();
    if (own !== null && !(await this.confirmDead(own.pid, STOP_GRACE_MS))) {
      throw new Error(
        `restart refused: the previous dashboard server (pid ${own.pid}) is still running ` +
          'after SIGTERM and a forceful kill — see docs/RUNBOOK.md before restarting.',
      );
    }
    if (isOwnPort) await this.replaceStaleServer(say);
    return this.start();
  }

  private async replaceStaleServer(say: (line: string) => void): Promise<void> {
    const { port } = this.config;
    const holder = await this.probes.inspectPort(port);
    if (holder.kind === 'free') return;
    if (holder.kind !== 'autopilot' || holder.pid === null) {
      throw new Error(portTakenLines(port, holder).join('\n'));
    }
    if (!isAnyServer(this.probes.commandLineOf(holder.pid))) {
      const stranger = { kind: 'other', pid: holder.pid } as const;
      throw new Error(portTakenLines(port, stranger).join('\n'));
    }
    // SIGTERM first: the forced kill takes the whole process tree on Windows,
    // and a flight that this server launched must outlive it.
    this.askToEnd(holder.pid);
    // The port is the proof: a server of another account looks gone from here.
    const isGone = await this.confirmDead(holder.pid, STOP_GRACE_MS);
    if (!isGone || (await this.probes.inspectPort(port)).kind !== 'free') {
      throw new Error(
        `restart refused: an older AUTOPILOT server (process ${holder.pid}) holds port ${port} ` +
          'and could not be stopped. End that process yourself, then restart again.',
      );
    }
    say(`Stopped an older AUTOPILOT server (process ${holder.pid}).`);
  }

  doctor(): DoctorCheck[] {
    const nodeMajor = Number(process.version.replace(/^v/, '').split('.')[0] ?? '0');
    let writable: boolean;
    try {
      mkdirSync(this.config.stateDir, { recursive: true });
      writable = true;
    } catch {
      writable = false;
    }
    const otlp = otlpConfigFromEnv(process.env);
    return [
      { name: 'node>=22', ok: nodeMajor >= 22, detail: process.version },
      {
        name: 'server-built',
        ok: existsSync(this.config.serverEntry),
        detail: this.config.serverEntry,
      },
      { name: 'state-dir-writable', ok: writable, detail: this.config.stateDir },
      {
        name: 'otlp (optional)',
        ok: true,
        detail: otlp
          ? `exporting flight traces to ${otlp.endpoint}`
          : 'not configured — flights export no spans; set OTEL_EXPORTER_OTLP_ENDPOINT ' +
            '(or _TRACES_ENDPOINT) to enable',
      },
    ];
  }
}
