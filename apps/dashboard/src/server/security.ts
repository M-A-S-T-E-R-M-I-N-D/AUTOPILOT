// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Security posture for the localhost dashboard (web/security rules; ACTION-PLAN
 * M3/M8). A strict `default-src 'self'` CSP (the shell serves script/style as
 * separate same-origin files, so no `unsafe-inline`), a Permissions-Policy
 * that disclaims the powerful browser features the client never uses, plus a
 * DNS-rebind guard that only answers requests whose Host is a loopback name and
 * a cross-site guard that refuses writes another page sends.
 */

export function securityHeaders(): Record<string, string> {
  return {
    'Content-Security-Policy':
      "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    // Empty allowlists: no origin — not even our own — may ask the browser
    // for a location fix, a camera, a microphone or a USB device from a
    // dashboard page. Nothing in the client uses them, so a future script
    // (or a CSP slip) gets no permission prompt to abuse. `clipboard-write`
    // is deliberately NOT listed: report-menu.ts and foundation.ts copy via
    // navigator.clipboard.writeText, and denying it would silently break both.
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), usb=()',
    // Everything here is live/localhost — never let a browser serve a stale
    // client bundle (a cached /app.js is why a fixed dashboard can still look
    // broken after a restart). Nothing is worth caching.
    'Cache-Control': 'no-store',
  };
}

/** DNS-rebind guard: only loopback Host values are served. */
export function isAllowedHost(host: string | undefined): boolean {
  if (host === undefined) return false;
  // Bracketed IPv6 (e.g. "[::1]" or "[::1]:4317") must be unwrapped before
  // stripping the port — a naive split(':')[0] chops it at the first colon
  // inside the brackets and never matches, even for loopback.
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(host);
  // Stryker disable next-line StringLiteral: both `?? ''` fallbacks are
  // provably unreachable — `bracketed[1]`'s capture group (`[^\]]+`)
  // requires at least one char, so a successful match always populates it;
  // and String.prototype.split always returns a non-empty array, so
  // `[0]` is always defined too.
  const name = (bracketed ? (bracketed[1] ?? '') : (host.split(':')[0] ?? '')).toLowerCase();
  return name === 'localhost' || name === '127.0.0.1' || name === '::1';
}

const READ_METHODS: readonly string[] = ['GET', 'HEAD', 'OPTIONS'];

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null; // "null" (a sandboxed page) and anything malformed
  }
}

/**
 * True for a write another site's page sends. The JSON content-type check on the
 * write routes is not enough on its own to stop one. Every browser names the
 * page's origin on a POST, so a foreign one is refused here, before any route.
 * A caller that names no origin is not a page (the control CLI, curl) and passes.
 */
export function isCrossSiteWrite(req: {
  readonly method?: string | undefined;
  readonly headers: {
    readonly host?: string | undefined;
    readonly origin?: string | undefined;
    readonly 'sec-fetch-site'?: string | string[] | undefined;
  };
}): boolean {
  if (READ_METHODS.includes(req.method ?? 'GET')) return false;
  const { host, origin } = req.headers;
  if (origin !== undefined) {
    const page = originHost(origin);
    // Stryker disable next-line StringLiteral: equivalent. With no Host, both '' and the
    // mutant's text make an invalid URL, so originHost returns null for either.
    return page === null || page !== originHost(`http://${host ?? ''}`);
  }
  const site = req.headers['sec-fetch-site'];
  return site === 'cross-site' || site === 'same-site';
}
