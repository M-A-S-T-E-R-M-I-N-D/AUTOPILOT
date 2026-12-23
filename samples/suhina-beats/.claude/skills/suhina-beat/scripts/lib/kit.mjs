// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Three drum sounds made from arithmetic, so there is no licence question.
 *  The same numbers come out every time: a recipe always sounds the same. */

import { wavBytes } from './wav.mjs';

const RATE = 48_000;

/** A small repeatable noise source (mulberry32), between -1 and 1. */
function noiseFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x80000000 - 1;
  };
}

const make = (seconds, sampleAt) =>
  Array.from({ length: Math.round(seconds * RATE) }, (_, i) => sampleAt(i / RATE));

function kick() {
  let phase = 0;
  return make(0.3, (t) => {
    phase += (2 * Math.PI * (48 + 110 * Math.exp(-t * 35))) / RATE;
    return 0.9 * Math.sin(phase) * Math.exp(-t * 11);
  });
}

function snare() {
  const noise = noiseFrom(1);
  return make(
    0.2,
    (t) => (0.5 * noise() + 0.3 * Math.sin(2 * Math.PI * 190 * t)) * Math.exp(-t * 22),
  );
}

function hat() {
  const noise = noiseFrom(2);
  let last = 0;
  return make(0.06, (t) => {
    const now = noise();
    const value = 0.4 * (now - last) * Math.exp(-t * 80);
    last = now;
    return value;
  });
}

/** The kit as file name and bytes. */
export function kitFiles() {
  return { 'kick.wav': kick(), 'snare.wav': snare(), 'hat.wav': hat() };
}

export function kitBytes(name) {
  return wavBytes(kitFiles()[name], RATE);
}
