// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { securityHeaders, isAllowedHost, isCrossSiteWrite } from '../../src/server/security.js';

describe('security', () => {
  it('sets a strict CSP and hardening headers', () => {
    const h = securityHeaders();
    expect(h['Content-Security-Policy']).toContain("default-src 'self'");
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['Cross-Origin-Opener-Policy']).toBe('same-origin');
    // No caching: a stale /app.js must never survive a restart.
    expect(h['Cache-Control']).toBe('no-store');
  });

  it('disclaims the powerful browser features the dashboard never uses', () => {
    const h = securityHeaders();
    // Permissions-Policy empty allowlists: no origin, not even our own, can
    // ask the browser for a location fix, a camera, a microphone or a USB
    // device from a dashboard page — nothing in the client needs them, so a
    // future script (or a CSP slip) gets no prompt to abuse.
    expect(h['Permissions-Policy']).toBe('camera=(), geolocation=(), microphone=(), usb=()');
  });

  it('leaves clipboard-write at its default so the copy buttons keep working', () => {
    const h = securityHeaders();
    // report-menu.ts and foundation.ts copy via navigator.clipboard.writeText;
    // an explicit `clipboard-write=()` would silently break both, so the
    // policy must never name that feature.
    expect(h['Permissions-Policy']).not.toContain('clipboard');
  });

  it('allows only loopback hosts (DNS-rebind guard)', () => {
    expect(isAllowedHost('localhost:4317')).toBe(true);
    expect(isAllowedHost('127.0.0.1')).toBe(true);
    expect(isAllowedHost('evil.example.com')).toBe(false);
    expect(isAllowedHost(undefined)).toBe(false);
  });

  it('allows bracketed IPv6 loopback hosts, with or without a port', () => {
    expect(isAllowedHost('[::1]')).toBe(true);
    expect(isAllowedHost('[::1]:4317')).toBe(true);
    expect(isAllowedHost('[::2]:4317')).toBe(false);
  });

  it('requires the bracketed form to span the whole host, not just contain it', () => {
    // A bracketed loopback trailing other text must not sneak past the
    // start/end anchors — e.g. an attacker-controlled Host header that
    // merely embeds "[::1]" inside a larger, non-loopback string.
    expect(isAllowedHost('evil[::1]')).toBe(false);
    expect(isAllowedHost('[::1]evil')).toBe(false);
  });
});

describe('isCrossSiteWrite', () => {
  const host = '127.0.0.1:4317';
  const post = (headers: Record<string, string>) =>
    isCrossSiteWrite({ method: 'POST', headers: { host, ...headers } });

  it('refuses a write from any other page, another local port included', () => {
    expect(post({ origin: 'https://evil.example' })).toBe(true);
    expect(post({ origin: 'http://127.0.0.1:3000' })).toBe(true);
    expect(post({ origin: 'http://localhost:4317' })).toBe(true);
    expect(post({ origin: 'null' })).toBe(true);
    expect(post({ 'sec-fetch-site': 'cross-site' })).toBe(true);
    expect(post({ 'sec-fetch-site': 'same-site' })).toBe(true);
  });

  it('refuses a write when neither the origin nor the Host can be read', () => {
    expect(post({ host: 'not a host', origin: 'null' })).toBe(true);
    expect(isCrossSiteWrite({ method: 'POST', headers: { origin: 'null' } })).toBe(true);
  });

  it('lets the dashboard itself, and callers that are no page, write', () => {
    expect(post({ origin: 'http://127.0.0.1:4317', 'sec-fetch-site': 'same-origin' })).toBe(false);
    expect(post({})).toBe(false);
    const ipv6 = { host: '[::1]:4317', origin: 'http://[::1]:4317' };
    expect(isCrossSiteWrite({ method: 'POST', headers: ipv6 })).toBe(false);
  });

  it('leaves reads alone', () => {
    const headers = { host, origin: 'https://evil.example' };
    expect(isCrossSiteWrite({ method: 'GET', headers })).toBe(false);
    expect(isCrossSiteWrite({ headers })).toBe(false);
  });
});
