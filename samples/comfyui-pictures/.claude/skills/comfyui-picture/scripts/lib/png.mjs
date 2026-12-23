// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Just enough PNG to know what came back, with nothing to install: 8 bits per
 * colour, not interlaced, which is what ComfyUI saves.
 */

import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** The parts a picture needs. ComfyUI writes the whole flow, the words included,
 *  into other parts; those are dropped. */
const NEEDED = new Set(['IHDR', 'IDAT', 'IEND']);
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };
/** Larger than any allowed picture; a broken header must not ask for more. */
const MAX_PIXELS = 2048 * 2048;

function chunksOf(bytes) {
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) throw new Error('the file is not a PNG picture');
  const chunks = [];
  for (let at = 8; at + 12 <= bytes.length;) {
    const end = at + 12 + bytes.readUInt32BE(at);
    if (end > bytes.length) break;
    chunks.push({
      type: bytes.toString('latin1', at + 4, at + 8),
      data: bytes.subarray(at + 8, end - 4),
      all: bytes.subarray(at, end),
    });
    at = end;
  }
  if (chunks[0]?.type !== 'IHDR' || chunks.at(-1)?.type !== 'IEND')
    throw new Error('the picture is cut off');
  return chunks;
}

/** The same picture without its hidden texts. */
export function withoutTexts(bytes) {
  const kept = chunksOf(bytes).filter(({ type }) => NEEDED.has(type));
  return Buffer.concat([SIGNATURE, ...kept.map(({ all }) => all)]);
}

function paeth(left, up, corner) {
  const guess = left + up - corner;
  const a = Math.abs(guess - left);
  const b = Math.abs(guess - up);
  const c = Math.abs(guess - corner);
  if (a <= b && a <= c) return left;
  return b <= c ? up : corner;
}

/** What each of PNG's five row filters took away from a byte. */
const FILTERS = [() => 0, (left) => left, (_left, up) => up, (left, up) => (left + up) >> 1, paeth];

/** Undoes the filter of one row, in place in `rows`. */
function unfilter(rows, at, length, step, filter) {
  const taken = FILTERS[filter];
  if (taken === undefined) throw new Error('the picture cannot be read');
  const hasUp = at >= length;
  for (let i = 0; i < length; i++) {
    const left = i >= step ? rows[at + i - step] : 0;
    const up = hasUp ? rows[at + i - length] : 0;
    const corner = i >= step && hasUp ? rows[at + i - length - step] : 0;
    rows[at + i] += taken(left, up, corner);
  }
}

function unpack(bytes, most) {
  try {
    return inflateSync(bytes, { maxOutputLength: most });
  } catch {
    throw new Error('the picture cannot be read');
  }
}

function pixelsOf(chunks) {
  const header = chunks[0].data;
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  const channels = CHANNELS[header[9]];
  if (header[8] !== 8 || channels === undefined || header[12] !== 0)
    throw new Error('this kind of PNG is not known here');
  if (width * height > MAX_PIXELS) throw new Error(`the picture is ${width} x ${height}`);
  const length = width * channels;
  const parts = chunks.filter(({ type }) => type === 'IDAT').map(({ data }) => data);
  const packed = unpack(Buffer.concat(parts), (length + 1) * height);
  if (packed.length !== (length + 1) * height) throw new Error('the picture is cut off');
  const rows = Buffer.alloc(length * height);
  for (let y = 0; y < height; y++) {
    packed.copy(rows, y * length, y * (length + 1) + 1, (y + 1) * (length + 1));
    unfilter(rows, y * length, length, channels, packed[y * (length + 1)]);
  }
  return { width, height, channels, rows };
}

/** Size, how far the colours are spread, and how many different ones there are. */
export function measurePng(bytes) {
  const { width, height, channels, rows } = pixelsOf(chunksOf(bytes));
  const colours = channels < 3 ? 1 : 3;
  const sum = [0, 0, 0];
  const squares = [0, 0, 0];
  const seen = new Set();
  for (let at = 0; at < rows.length; at += channels) {
    let colour = 0;
    for (let c = 0; c < colours; c++) {
      const value = rows[at + c];
      sum[c] += value;
      squares[c] += value * value;
      colour = colour * 256 + value;
    }
    seen.add(colour);
  }
  const count = width * height;
  const spread = Math.max(
    ...sum.map((total, c) => Math.sqrt(Math.max(0, squares[c] / count - (total / count) ** 2))),
  );
  return { width, height, spread, colours: seen.size };
}

/** Starting values: a black, grey or one-colour picture stays far below them. */
const MIN_SPREAD = 4;
const MIN_COLOURS = 64;

/** What is wrong with a picture, in plain words. */
export function pictureProblems(picture, { width, height }) {
  const problems = [];
  if (picture.width !== width || picture.height !== height)
    problems.push(`it is ${picture.width} x ${picture.height}, not ${width} x ${height}`);
  if (picture.spread < MIN_SPREAD || picture.colours < MIN_COLOURS)
    problems.push('it is empty: almost one colour from edge to edge');
  return problems;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, sum]);
}

/** A PNG from a colour per pixel, `(x, y) => [r, g, b]`. For the tests. */
export function pngBytes(width, height, colourAt, texts = {}) {
  const rows = Array.from({ length: height }, (_, y) =>
    Buffer.from([0, ...Array.from({ length: width }, (_x, x) => colourAt(x, y)).flat()]),
  );
  const header = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    ...Object.entries(texts).map(([key, text]) => chunk('tEXt', Buffer.from(`${key}\0${text}`))),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
