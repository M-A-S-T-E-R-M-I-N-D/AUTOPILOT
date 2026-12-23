// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Reads and writes WAV files and measures what a machine can know about one. */

const PCM = 1;
const FLOAT = 3;
const EXTENSIBLE = 0xfffe;

/** A sample this close to full scale has hit the ceiling. */
const CLIP_LEVEL = 0.9999;
/** Below this peak nobody hears anything (-60 dB). */
const SILENCE_PEAK = 0.001;

/** 16-bit mono WAV bytes from numbers between -1 and 1. */
export function wavBytes(samples, sampleRate) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, i) => {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), i * 2);
  });
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(PCM, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(sampleRate, 24);
  head.writeUInt32LE(sampleRate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

function chunks(bytes) {
  const found = {};
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = bytes.toString('latin1', at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    found[id] ??= bytes.subarray(at + 8, Math.min(at + 8 + size, bytes.length));
    at += 8 + size + (size % 2);
  }
  return found;
}

function sampleReader(format, bits) {
  if (format === PCM && bits === 16) return (data, at) => data.readInt16LE(at) / 0x8000;
  if (format === PCM && bits === 24) return (data, at) => data.readIntLE(at, 3) / 0x800000;
  if (format === PCM && bits === 32) return (data, at) => data.readInt32LE(at) / 0x80000000;
  if (format === FLOAT && bits === 32) return (data, at) => data.readFloatLE(at);
  throw new Error(`this WAV format is not known here (format ${format}, ${bits} bits)`);
}

/** Length, loudest point and quiet bars of a WAV file's bytes. */
export function measureWav(bytes, secondsPerBar) {
  if (bytes.length < 12 || bytes.toString('latin1', 0, 4) !== 'RIFF') {
    throw new Error('this is not a WAV file');
  }
  const { 'fmt ': fmt, data } = chunks(bytes);
  if (fmt === undefined || data === undefined) throw new Error('this WAV file is broken');
  const tag = fmt.readUInt16LE(0);
  const format = tag === EXTENSIBLE ? fmt.readUInt16LE(24) : tag;
  const channels = fmt.readUInt16LE(2);
  const sampleRate = fmt.readUInt32LE(4);
  const bits = fmt.readUInt16LE(14);
  const read = sampleReader(format, bits);
  const step = bits / 8;
  const frames = Math.floor(data.length / (step * channels));
  const framesPerBar = Math.max(1, Math.round(secondsPerBar * sampleRate));
  const barPeaks = new Array(Math.ceil(frames / framesPerBar)).fill(0);
  let clipped = 0;
  for (let i = 0; i < frames * channels; i += 1) {
    const level = Math.abs(read(data, i * step));
    if (level >= CLIP_LEVEL) clipped += 1;
    const bar = Math.floor(i / channels / framesPerBar);
    if (level > barPeaks[bar]) barPeaks[bar] = level;
  }
  return {
    frames,
    sampleRate,
    seconds: frames / sampleRate,
    peak: barPeaks.reduce((top, level) => Math.max(top, level), 0),
    clipped,
    silentBars: barPeaks.filter((level) => level < SILENCE_PEAK).length,
    bars: barPeaks.length,
  };
}

/** Every measured fault, in plain words; empty when the file is in order. */
export function soundProblems(sound, expected) {
  const problems = [];
  const wantedFrames = Math.round(expected * sound.sampleRate);
  if (Math.abs(sound.frames - wantedFrames) > 1) {
    problems.push(
      `it is ${sound.seconds.toFixed(3)} s long, and its tempo and bars make ${expected.toFixed(3)} s`,
    );
  }
  if (sound.peak < SILENCE_PEAK) return [...problems, 'it is silent'];
  if (sound.silentBars * 2 > sound.bars) {
    problems.push(`${sound.silentBars} of its ${sound.bars} bars are silent`);
  }
  if (sound.clipped > 0) {
    problems.push(`it is clipped: ${sound.clipped} samples hit the ceiling, so turn a track down`);
  }
  return problems;
}
