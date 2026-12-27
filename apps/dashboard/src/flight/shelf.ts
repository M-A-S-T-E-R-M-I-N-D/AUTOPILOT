// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE SHELF: what a workshop made, kept where the person can hear or see it.
 *
 * A made file is git-ignored and lies in a lane that is removed after the
 * flight. So after a green firing the files that the card shows
 * (`autopilot-show`) are copied beside the database, one folder per firing,
 * and never into a repository. A text file with the same name is the check's
 * own note about it: what it measured, and the licences.
 *
 * The files come out of a folder an agent worked in. Only listed sound and
 * picture types are taken, a picture must also be one by its first bytes, no
 * link is followed out of the lane, and size and number are capped. The person's
 * answer is kept here too; it counts nowhere else, so easy green pieces cannot
 * make the flight record look better.
 *
 * "Start over" begins the firing numbers again, so a piece has an id of its own
 * and a new one never lands on an old one. Removing a project from the
 * dashboard promises not to touch files; its pieces are files, so they stay.
 */

import { createHash } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join, sep } from 'node:path';

const MEDIA: Readonly<Record<string, string>> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
const PNG_START = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);
const startsWith = (bytes: Buffer, start: Buffer): boolean =>
  bytes.subarray(0, start.length).equals(start);
/** How a picture begins. A name is only what the agent's work calls it. */
const PICTURE_STARTS: Readonly<Record<string, (bytes: Buffer) => boolean>> = {
  'image/png': (bytes) => startsWith(bytes, PNG_START),
  'image/jpeg': (bytes) => startsWith(bytes, JPEG_START),
  'image/webp': (bytes) =>
    bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP',
};
const MAX_FILES = 8;
const MAX_FIRING_BYTES = 100 * 1024 * 1024;
/** One picture is shown whole, in the page. A long sound may be larger. */
const MAX_PICTURE_BYTES = 40 * 1024 * 1024;
const MAX_NOTE_BYTES = 4 * 1024;
/** Pieces without a "keep" beyond this many leave, the oldest first. */
const MAX_UNDECIDED = 30;
const RECORD = 'piece.json';
/** Clocks and file systems round differently; a check takes longer than this. */
const CLOCK_SLACK_MS = 2000;

export type ShelfVerdict = 'kept' | 'again';

export interface ShelfFile {
  readonly name: string;
  readonly note: string | null;
  /** Of the contents: a check may write an old piece again beside a new one. */
  readonly sha256: string;
}

export interface ShelfPiece {
  /** The firing and the moment, so that it is never used twice. */
  readonly id: string;
  readonly projectId: string;
  readonly firing: number;
  readonly madeAt: number;
  readonly tool: string;
  /** What was asked for. */
  readonly title: string;
  readonly costUsd: number | null;
  readonly files: readonly ShelfFile[];
  readonly verdict: ShelfVerdict | null;
}

export interface MadeByFiring {
  readonly projectId: string;
  readonly firing: number;
  readonly tool: string;
  readonly title: string;
  readonly costUsd: number | null;
  /** When the firing began: an older file is an earlier firing's. */
  readonly since: number;
  readonly madeAt: number;
}

const isPlainName = (name: string): boolean => /^\w[\w.-]*$/.test(name);
const shelfRoot = (stateDir: string): string => join(stateDir, 'shelf');
const pieceDir = (stateDir: string, projectId: string, id: string): string | null =>
  isPlainName(projectId) && /^\d+-\d+$/.test(id) ? join(shelfRoot(stateDir), projectId, id) : null;

/** The media type of a file the shelf holds, or null for any other. */
export const mediaTypeOf = (name: string): string | null =>
  MEDIA[extname(name).toLowerCase()] ?? null;

/** A regular file really inside `root`, or null: links lead anywhere, and a
 *  second name for one file (a hard link) may belong to a private one. */
function insideFile(root: string, path: string): { bytes: number; modified: number } | null {
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.nlink > 1) return null;
    if (!realpathSync(path).startsWith(realpathSync(root) + sep)) return null;
    return { bytes: stat.size, modified: stat.mtimeMs };
  } catch {
    return null;
  }
}

const hashOf = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');

const pictureStart = (name: string): ((bytes: Buffer) => boolean) | undefined =>
  PICTURE_STARTS[mediaTypeOf(name) ?? ''];
const largestOf = (name: string): number =>
  pictureStart(name) === undefined ? MAX_FIRING_BYTES : MAX_PICTURE_BYTES;

interface MadeFile {
  readonly path: string;
  readonly sha256: string;
  /** What was looked at is what is kept: the file may change in between. */
  readonly bytes: Buffer;
}

/** The files `show` (such as `out/*.wav`) names that this firing made. A check
 *  makes every recipe again, so what is on the shelf already is not new. */
function madeFiles(
  root: string,
  show: string,
  since: number,
  shelved: ReadonlySet<string>,
): readonly MadeFile[] {
  const folder = join(root, show.slice(0, show.lastIndexOf('/')));
  const extension = extname(show).toLowerCase();
  let names: readonly string[];
  try {
    names = readdirSync(folder).sort();
  } catch {
    return [];
  }
  let room = MAX_FIRING_BYTES;
  return names
    .filter((name) => isPlainName(name) && extname(name).toLowerCase() === extension)
    .flatMap((name): readonly MadeFile[] => {
      const path = join(folder, name);
      const file = insideFile(root, path);
      if (!file || file.modified < since - CLOCK_SLACK_MS) return [];
      if (file.bytes > Math.min(room, largestOf(name))) return [];
      const bytes = readFileSync(path);
      const sha256 = hashOf(bytes);
      if (pictureStart(name)?.(bytes) === false || shelved.has(sha256)) return [];
      room -= bytes.length;
      return [{ path, sha256, bytes }];
    })
    .slice(0, MAX_FILES);
}

function noteBeside(root: string, path: string): string | null {
  const note = path.slice(0, -extname(path).length) + '.txt';
  const file = insideFile(root, note);
  if (!file || file.bytes > MAX_NOTE_BYTES) return null;
  return readFileSync(note, 'utf8').trim() || null;
}

/** The record is written last and whole, so a half-copied piece is no piece. */
function writeRecord(folder: string, piece: ShelfPiece): void {
  const draft = join(folder, `${RECORD}.new`);
  writeFileSync(draft, JSON.stringify(piece));
  renameSync(draft, join(folder, RECORD));
}

/** Copies what a green firing made. Null when the card shows nothing new. */
export function putOnShelf(
  stateDir: string,
  root: string,
  show: string,
  made: MadeByFiring,
): ShelfPiece | null {
  const id = `${made.firing}-${made.madeAt}`;
  const folder = pieceDir(stateDir, made.projectId, id);
  const earlier = readShelf(stateDir, made.projectId).flatMap((piece) => piece.files);
  const files = madeFiles(root, show, made.since, new Set(earlier.map((file) => file.sha256)));
  if (folder === null || files.length === 0) return null;
  mkdirSync(dirname(folder), { recursive: true });
  mkdirSync(folder); // fails when it is there: a piece is never written over
  for (const { path, bytes } of files) writeFileSync(join(folder, basename(path)), bytes);
  const { since: _since, ...facts } = made;
  const piece: ShelfPiece = {
    id,
    ...facts,
    files: files.map(({ path, sha256 }) => ({
      name: basename(path),
      note: noteBeside(root, path),
      sha256,
    })),
    verdict: null,
  };
  writeRecord(folder, piece);
  forgetOldest(stateDir, made.projectId);
  return piece;
}

const isShelfFile = (value: unknown): boolean => {
  const { name, note, sha256 } = (value ?? {}) as Partial<ShelfFile>;
  const isNote = note === null || typeof note === 'string';
  return typeof name === 'string' && isNote && typeof sha256 === 'string';
};

/** A record damaged from outside must break neither the list nor the page. */
function isPieceOf(value: unknown, projectId: string, id: string): value is ShelfPiece {
  const piece = (value ?? {}) as Partial<ShelfPiece>;
  return (
    piece.projectId === projectId &&
    piece.id === id &&
    [piece.firing, piece.madeAt].every(Number.isFinite) &&
    [piece.tool, piece.title].every((text) => typeof text === 'string') &&
    Array.isArray(piece.files) &&
    piece.files.every(isShelfFile)
  );
}

function readPiece(stateDir: string, projectId: string, id: string): ShelfPiece | null {
  const folder = pieceDir(stateDir, projectId, id);
  if (folder === null) return null;
  try {
    const value: unknown = JSON.parse(readFileSync(join(folder, RECORD), 'utf8'));
    return isPieceOf(value, projectId, id) ? value : null;
  } catch {
    return null;
  }
}

const namesIn = (folder: string): readonly string[] => {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
};

/** Newest first; of one project, or of all. */
export function readShelf(stateDir: string, projectId?: string): readonly ShelfPiece[] {
  const projects = projectId === undefined ? namesIn(shelfRoot(stateDir)) : [projectId];
  return projects
    .filter(isPlainName)
    .flatMap((project) =>
      namesIn(join(shelfRoot(stateDir), project)).flatMap((id) => {
        const piece = readPiece(stateDir, project, id);
        return piece ? [piece] : [];
      }),
    )
    .sort((a, b) => b.madeAt - a.madeAt);
}

function forgetOldest(stateDir: string, projectId: string): void {
  const undecided = readShelf(stateDir, projectId).filter((piece) => piece.verdict !== 'kept');
  for (const piece of undecided.slice(MAX_UNDECIDED)) {
    const folder = pieceDir(stateDir, projectId, piece.id);
    if (folder !== null) rmSync(folder, { recursive: true, force: true });
  }
}

/** Where a shelved file lies, or null: only a name its own record lists. */
export function shelfFile(
  stateDir: string,
  projectId: string,
  id: string,
  name: string,
): string | null {
  const folder = pieceDir(stateDir, projectId, id);
  const piece = readPiece(stateDir, projectId, id);
  const isListed = piece?.files.some((file) => file.name === name) === true;
  return folder !== null && isListed && isPlainName(name) ? join(folder, name) : null;
}

/** Saves the person's answer. Null when there is no such piece. */
export function judgePiece(
  stateDir: string,
  projectId: string,
  id: string,
  verdict: ShelfVerdict,
): ShelfPiece | null {
  const folder = pieceDir(stateDir, projectId, id);
  const piece = readPiece(stateDir, projectId, id);
  if (folder === null || piece === null) return null;
  const judged = { ...piece, verdict };
  writeRecord(folder, judged);
  return judged;
}
