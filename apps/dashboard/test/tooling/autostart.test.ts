// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * SURVIVING A REBOOT (2026-09-18: the machine restarted and the dashboard
 * stayed down until a hand start). `pnpm dashboard:autostart`
 * drops a two-line VBScript into the current user's Startup folder — no
 * admin rights, unlike Task Scheduler's logon trigger, which is denied
 * without elevation on a standard account — that runs the KEEPALIVE
 * launcher hidden: the server-lifecycle watchdog and nothing else. Pinned
 * here through the script's own `--print-plan`: the entry runs the KEEPALIVE
 * launcher (never `dashboard watch`, which spawns flights for every idle
 * project), it lands in the Startup folder under APPDATA, and every path in
 * the plan is absolute inside this checkout.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  plan,
  unsupportedNote,
  type AutostartPlan,
} from '../../../../scripts/dashboard/autostart.mjs';

const REPO = fileURLToPath(new URL('../../../../', import.meta.url)).replace(/[\\/]+$/, '');

function printPlan(env: NodeJS.ProcessEnv = process.env): AutostartPlan {
  const out = execFileSync(process.execPath, ['scripts/dashboard/autostart.mjs', '--print-plan'], {
    cwd: REPO,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
    env,
  });
  return JSON.parse(out) as AutostartPlan;
}

describe('dashboard autostart — the plan the Startup entry is written from', () => {
  const p = printPlan({ ...process.env, APPDATA: join(REPO, 'fake-appdata') });

  it('runs the KEEPALIVE launcher of THIS checkout, hidden, from a VBScript in the Startup folder under APPDATA', () => {
    expect(p.launcherPath).toBe(join(REPO, 'KEEPALIVE-DASHBOARD.cmd'));
    expect(existsSync(p.launcherPath)).toBe(true);
    expect(p.vbs).toContain(`Run """${p.launcherPath}""", 0, False`);
    expect(p.vbs).not.toContain('WATCH-DASHBOARD');
    expect(p.logPath).toBe(join(REPO, '.autopilot', 'keepalive.log'));
    if (p.platform === 'win32') {
      expect(p.supported).toBe(true);
      expect(p.startupDir).toBe(
        join(REPO, 'fake-appdata', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup'),
      );
      expect(p.startupPath).toBe(join(p.startupDir!, `${p.taskName}.vbs`));
    } else {
      expect(p.supported).toBe(false);
      expect(p.startupPath).toBeNull();
    }
  });

  it('never registers the fleet supervisor — the launcher it points at runs `keepalive`, not `watch`, and never builds', () => {
    const launcher = readFileSync(p.launcherPath, 'utf8');
    expect(launcher).toContain('cli.js keepalive');
    expect(launcher).not.toMatch(/cli\.js watch/);
    expect(launcher).not.toContain('pnpm run build');
    expect(launcher).toContain('keepalive.log');
  });

  it('is unsupported without APPDATA even on Windows, and says so instead of guessing a folder', () => {
    const env = { ...process.env };
    delete env['APPDATA'];
    const q = printPlan(env);
    expect(q.supported).toBe(false);
    expect(q.startupPath).toBeNull();
  });
});

describe('dashboard autostart — the advice where nothing can be registered', () => {
  const here = { nodeDir: '/opt/node/bin', path: '/opt/me/.local/bin:/opt/node/bin:/usr/bin' };
  const linux = plan('/repo', { platform: 'linux' });
  const mac = plan('/repo', { platform: 'darwin' });

  it('gives the service a PATH with node first, and each folder once', () => {
    const note = unsupportedNote(linux, '--install', here);
    expect(note).toContain('"PATH=/opt/node/bin:/opt/me/.local/bin:/usr/bin"');
    expect(note).toContain('/repo/KEEPALIVE-DASHBOARD.sh');
  });

  it('answers --remove with how to remove, not with how to register', () => {
    expect(unsupportedNote(linux, '--remove', here)).toContain('systemctl --user disable --now');
    expect(unsupportedNote(mac, '--remove', here)).toContain('launchctl bootout');
    expect(unsupportedNote(mac, '--remove', here)).not.toContain('Register');
  });
});
