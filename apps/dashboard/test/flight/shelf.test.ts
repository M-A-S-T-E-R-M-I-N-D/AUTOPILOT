// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** THE SHELF: what is taken out of a lane, and what never is. */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  judgePiece,
  mediaTypeOf,
  putOnShelf,
  readShelf,
  shelfFile,
} from '../../src/flight/shelf.js';

const SHOW = 'out/*.wav';
let box = '';
let state = '';
let lane = '';

const made = (firing: number, over: object = {}) => ({
  projectId: 'fly-beats',
  firing,
  tool: 'Suhina',
  title: 'A calm beat',
  costUsd: 0.4,
  since: Date.now() - 60_000,
  madeAt: firing,
  ...over,
});
const make = (name: string, text = 'sound'): string => {
  const path = join(lane, 'out', name);
  writeFileSync(path, text);
  return path;
};

beforeEach(() => {
  box = mkdtempSync(join(tmpdir(), 'shelf-'));
  state = join(box, 'state');
  lane = join(box, 'lane');
  mkdirSync(join(lane, 'out'), { recursive: true });
});
afterEach(() => rmSync(box, { recursive: true, force: true, maxRetries: 5 }));

describe('putOnShelf', () => {
  it('keeps the made file and its note after the lane is gone', () => {
    make('calm.wav');
    make('calm.txt', '8 bars, 90 bpm\n');
    make('calm.json', '{}');
    putOnShelf(state, lane, SHOW, made(1));
    rmSync(lane, { recursive: true });
    const [piece] = readShelf(state, 'fly-beats');
    expect(piece).toMatchObject({
      firing: 1,
      title: 'A calm beat',
      verdict: null,
      files: [{ name: 'calm.wav', note: '8 bars, 90 bpm', sha256: expect.any(String) }],
    });
    expect(readFileSync(shelfFile(state, 'fly-beats', '1-1', 'calm.wav') ?? '', 'utf8')).toBe(
      'sound',
    );
  });

  it('leaves what an earlier firing made', () => {
    const old = new Date(Date.now() - 3_600_000);
    utimesSync(make('old.wav'), old, old);
    expect(putOnShelf(state, lane, SHOW, made(1))).toBeNull();
    expect(readShelf(state)).toEqual([]);
  });

  it('does not follow a folder that leads out of the lane', () => {
    const secret = join(box, 'secret');
    mkdirSync(secret);
    writeFileSync(join(secret, 'private.wav'), 'private');
    symlinkSync(secret, join(lane, 'link'), 'junction');
    expect(putOnShelf(state, lane, 'link/*.wav', made(1))).toBeNull();
  });

  it('does not take a second name of a file that lies elsewhere', () => {
    writeFileSync(join(box, 'private.wav'), 'private');
    linkSync(join(box, 'private.wav'), join(lane, 'out', 'calm.wav'));
    expect(putOnShelf(state, lane, SHOW, made(1))).toBeNull();
  });

  it('takes a picture only when its first bytes say so too', () => {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
    writeFileSync(join(lane, 'out', 'title.png'), png);
    make('page.png', '<html><script>1</script></html>');
    make('drawing.png', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    make('empty.png', '');
    writeFileSync(join(lane, 'out', 'photo.png'), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    writeFileSync(join(lane, 'out', 'huge.png'), png);
    truncateSync(join(lane, 'out', 'huge.png'), 40 * 1024 * 1024 + 1);
    const piece = putOnShelf(state, lane, 'out/*.png', made(1));
    expect(piece?.files.map((file) => file.name)).toEqual(['title.png']);
  });

  it.each([
    ['jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
    ['webp', Buffer.from('RIFF\0\0\0\0WEBPVP8 ')],
  ])('knows a real .%s, and no text with that name', (extension, bytes) => {
    writeFileSync(join(lane, 'out', `real.${extension}`), bytes);
    make(`words.${extension}`, 'RIFF of words');
    const piece = putOnShelf(state, lane, `out/*.${extension}`, made(1));
    expect(piece?.files.map((file) => file.name)).toEqual([`real.${extension}`]);
  });

  it('takes only what is new when the check made the old ones again', () => {
    make('a-old.wav', 'old');
    putOnShelf(state, lane, SHOW, made(1));
    make('a-old.wav', 'old');
    expect(putOnShelf(state, lane, SHOW, made(2))).toBeNull();
    make('b-new.wav', 'new');
    expect(putOnShelf(state, lane, SHOW, made(3))?.files.map((f) => f.name)).toEqual(['b-new.wav']);
  });

  it('keeps an old piece when the firing numbers begin again', () => {
    make('calm.wav');
    putOnShelf(state, lane, SHOW, made(1));
    judgePiece(state, 'fly-beats', '1-1', 'kept');
    make('calm.wav', 'after Start over');
    putOnShelf(state, lane, SHOW, made(1, { madeAt: 2 }));
    const [fresh, kept] = readShelf(state, 'fly-beats');
    expect([fresh?.verdict, kept?.verdict]).toEqual([null, 'kept']);
    expect(readFileSync(shelfFile(state, 'fly-beats', '1-1', 'calm.wav') ?? '', 'utf8')).toBe(
      'sound',
    );
    make('calm.wav', 'the same moment');
    expect(() => putOnShelf(state, lane, SHOW, made(1))).toThrow();
  });

  it('takes at most eight files', () => {
    for (let i = 0; i < 12; i++) make(`take-${i}.wav`, `take ${i}`);
    expect(putOnShelf(state, lane, SHOW, made(1))?.files).toHaveLength(8);
  });

  it('forgets the oldest pieces, but never a kept one', () => {
    make('calm.wav');
    putOnShelf(state, lane, SHOW, made(1));
    judgePiece(state, 'fly-beats', '1-1', 'kept');
    for (let firing = 2; firing <= 33; firing++) {
      make('calm.wav', `sound ${firing}`);
      putOnShelf(state, lane, SHOW, made(firing));
    }
    const firings = readShelf(state, 'fly-beats').map((piece) => piece.firing);
    expect(firings).toHaveLength(31);
    expect(firings).toContain(1);
    expect(firings).not.toContain(2);
  });
});

describe('reading and judging', () => {
  it('hands out only a file that its own record lists', () => {
    make('calm.wav');
    putOnShelf(state, lane, SHOW, made(1));
    writeFileSync(join(state, 'shelf', 'fly-beats', '1-1', 'other.wav'), 'x');
    writeFileSync(join(state, 'secret.json'), '{}');
    for (const [project, name] of [
      ['fly-beats', 'other.wav'],
      ['fly-beats', 'piece.json'],
      ['fly-beats', '../../../secret.json'],
      ['..', 'secret.json'],
      ['fly-other', 'calm.wav'],
    ] as const)
      expect(shelfFile(state, project, '1-1', name)).toBeNull();
    expect(shelfFile(state, 'fly-beats', '../1-1', 'calm.wav')).toBeNull();
  });

  it('passes over a record that something else damaged', () => {
    make('calm.wav');
    const piece = putOnShelf(state, lane, SHOW, made(1));
    const record = join(state, 'shelf', 'fly-beats', '1-1', 'piece.json');
    for (const damaged of [{}, null, { ...piece, files: [{}] }, { ...piece, id: '2-2' }]) {
      writeFileSync(record, JSON.stringify(damaged));
      expect(readShelf(state)).toEqual([]);
      expect(shelfFile(state, 'fly-beats', '1-1', 'calm.wav')).toBeNull();
    }
  });

  it('saves the answer, and only for a piece that is there', () => {
    make('calm.wav');
    putOnShelf(state, lane, SHOW, made(1));
    expect(judgePiece(state, 'fly-beats', '1-1', 'again')?.verdict).toBe('again');
    expect(readShelf(state)[0]?.verdict).toBe('again');
    expect(judgePiece(state, 'fly-beats', '9-9', 'kept')).toBeNull();
    expect(existsSync(join(state, 'shelf', 'fly-beats', '9-9'))).toBe(false);
  });

  it('knows sounds and pictures and nothing that can run', () => {
    expect(mediaTypeOf('a.WAV')).toBe('audio/wav');
    expect(mediaTypeOf('a.png')).toBe('image/png');
    for (const name of ['a.svg', 'a.html', 'a.js', 'a']) expect(mediaTypeOf(name)).toBeNull();
  });
});
