// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import type { Theme } from './color.js';

/** Dark — a painted cockpit: green metal, bone lettering, brass where you act. */
export const DARK: Theme = {
  surface: 'oklch(0.270 0.023 163)',
  surfaceRaised: 'oklch(0.319 0.027 161)',
  surfaceSunken: 'oklch(0.226 0.020 160)',
  text: 'oklch(0.954 0.015 111)',
  textMuted: 'oklch(0.806 0.026 140)',
  border: 'oklch(0.411 0.031 161)',
  borderStrong: 'oklch(0.643 0.036 156)',
  accent: 'oklch(0.796 0.126 82)',
  accentText: 'oklch(0.270 0.023 163)',
  success: 'oklch(0.803 0.098 151)',
  // Orange, not yellow: brass is the accent, and a warning must not look like a button.
  warning: 'oklch(0.824 0.106 46)',
  danger: 'oklch(0.812 0.106 28)',
  info: 'oklch(0.819 0.064 236)',
  sevCritical: 'oklch(0.793 0.119 27)',
  sevHigh: 'oklch(0.838 0.106 56)',
  sevMedium: 'oklch(0.885 0.099 102)',
  sevLow: 'oklch(0.808 0.044 225)',
  needsYou: 'oklch(0.834 0.104 316)',
};

/** Light — the same cockpit by day: pale green paper, black-green ink, dark brass. */
export const LIGHT: Theme = {
  surface: 'oklch(0.909 0.018 135)',
  surfaceRaised: 'oklch(0.953 0.011 129)',
  surfaceSunken: 'oklch(0.874 0.022 137)',
  text: 'oklch(0.236 0.018 158)',
  textMuted: 'oklch(0.425 0.028 153)',
  border: 'oklch(0.793 0.028 138)',
  borderStrong: 'oklch(0.535 0.033 153)',
  accent: 'oklch(0.428 0.090 76)',
  accentText: 'oklch(0.980 0.025 89)',
  success: 'oklch(0.428 0.100 150)',
  warning: 'oklch(0.426 0.112 50)',
  danger: 'oklch(0.442 0.160 27)',
  info: 'oklch(0.408 0.077 242)',
  sevCritical: 'oklch(0.442 0.160 27)',
  sevHigh: 'oklch(0.426 0.112 50)',
  sevMedium: 'oklch(0.428 0.088 95)',
  sevLow: 'oklch(0.414 0.053 228)',
  needsYou: 'oklch(0.415 0.164 328)',
};

/** Terminal — phosphor-on-black, honest and high-contrast. */
export const TERMINAL: Theme = {
  surface: 'oklch(0.14 0.01 150)',
  surfaceRaised: 'oklch(0.18 0.015 150)',
  surfaceSunken: 'oklch(0.1 0.008 150)',
  text: 'oklch(0.9 0.16 150)',
  textMuted: 'oklch(0.7 0.13 150)',
  border: 'oklch(0.32 0.06 150)',
  borderStrong: 'oklch(0.48 0.1 150)',
  accent: 'oklch(0.86 0.16 90)',
  accentText: 'oklch(0.14 0.01 150)',
  success: 'oklch(0.86 0.18 150)',
  warning: 'oklch(0.86 0.16 85)',
  danger: 'oklch(0.72 0.2 25)',
  info: 'oklch(0.82 0.11 200)',
  sevCritical: 'oklch(0.72 0.21 25)',
  sevHigh: 'oklch(0.82 0.18 55)',
  sevMedium: 'oklch(0.86 0.15 85)',
  sevLow: 'oklch(0.8 0.12 165)',
  needsYou: 'oklch(0.8 0.19 320)',
};

export const THEME_NAMES = ['dark', 'light', 'terminal'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export const THEMES: Readonly<Record<ThemeName, Theme>> = {
  dark: DARK,
  light: LIGHT,
  terminal: TERMINAL,
};

/** The default theme (an intentional choice for a fleet-of-autopilots cockpit). */
export const DEFAULT_THEME: ThemeName = 'dark';

/**
 * The glass of the goggles mark inside the app. It is not a `Theme` colour:
 * nothing else may use it, and the hue setting does not turn it.
 */
export const BRAND_GLASS: Readonly<Record<ThemeName, string>> = {
  dark: 'oklch(0.842 0.147 115)',
  light: 'oklch(0.742 0.153 115)',
  terminal: TERMINAL.accent,
};
