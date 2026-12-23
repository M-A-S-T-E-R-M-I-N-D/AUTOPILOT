// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { setImmediate as nextTurn } from 'node:timers/promises';
import { makeEntry, buildIndex, diffIndex } from './core.js';
import type { FileSource, IndexStorePort, ContentIndexPort, ContentChanges } from './ports.js';
import type { IndexEntry, IndexDiff } from './model.js';

/** Bump when the hashing/scanning logic changes so stored rows can't be trusted. */
export const INDEXER_VERSION = '1';
/** Stands in for the version while search text is being written: a run that stopped
 *  there may have written text the stored entries do not name, so the next starts over. */
const UNFINISHED = 'unfinished';

/** Files above this size are skipped by the full-text index (kept out of FTS). */
export const MAX_INDEXED_BYTES = 512 * 1024;
const BINARY_SNIFF_BYTES = 8000;
/** One slice of search text: small enough that a server which indexes still answers. */
const SLICE_BYTES = 1024 * 1024;

/** Cheap binary sniff: a NUL byte in the head means "don't full-text this". */
function isProbablyText(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, BINARY_SNIFF_BYTES);
  for (let i = 0; i < n; i += 1) if (bytes[i] === 0) return false;
  return true;
}

const decoder = new TextDecoder('utf-8', { fatal: false });

/**
 * Build (cold) or incrementally refresh (warm) a project's index. Always hashes
 * the current bytes (correctness-first), diffs against what's stored, and
 * persists only the delta in one transaction — unchanged rows are never
 * rewritten (the "rolling residue" that collapses the 124:1 re-read). On re-lock
 * with no change the diff is empty and only meta.updated_at moves: a no-op resume.
 *
 * When a `contentIndex` is supplied (M4 RAG), the SAME changed slice is mirrored
 * into full-text search: added/changed text files are (re)indexed, removed ones
 * dropped, and binary/oversized files are excluded (and cleared if they used to
 * be text). Unchanged files are never re-indexed — retrieval rides the same
 * incremental discipline as the metadata index.
 *
 * The search text is written first and the metadata last, with a mark in between:
 * after a run that stopped there, the text is cleared and written again.
 */
export async function refreshProjectIndex(
  source: FileSource,
  store: IndexStorePort,
  projectId: string,
  contentIndex?: ContentIndexPort,
): Promise<IndexDiff> {
  const paths = [...(await source.list())].sort();
  const entries: IndexEntry[] = [];
  const bytesByPath = new Map<string, Uint8Array>();
  for (const path of paths) {
    let bytes: Uint8Array;
    try {
      bytes = await source.read(path);
    } catch {
      // Unreadable (locked, deleted mid-walk, permission) — skip this one file
      // rather than aborting the whole flight. Onboarding must be robust.
      continue;
    }
    entries.push(makeEntry(path, bytes));
    if (contentIndex) bytesByPath.set(path, bytes);
  }

  const model = buildIndex(entries);
  const prev = store.load(projectId);
  const trusted = prev !== null && prev.toolVersion === INDEXER_VERSION;
  const diff = trusted ? diffIndex(prev.entries, entries) : fullDiff(prev?.entries ?? [], entries);

  if (contentIndex) {
    if (!trusted) contentIndex.removeProject(projectId);
    if (diff.added.length + diff.changed.length + diff.removed.length > 0) {
      store.save(projectId, model, NO_CHANGES, UNFINISHED);
      await syncContentIndex(contentIndex, projectId, diff, bytesByPath);
    }
  }
  store.save(projectId, model, diff, INDEXER_VERSION);
  return diff;
}

const NO_CHANGES: IndexDiff = { added: [], changed: [], removed: [], unchanged: [] };

/** Everything is new, and a stored path that is not there any more still goes out. */
function fullDiff(stored: readonly IndexEntry[], entries: readonly IndexEntry[]): IndexDiff {
  return { ...diffIndex([], entries), removed: diffIndex(stored, entries).removed };
}

/** Mirror only the diff into the full-text index, one slice per turn of the event loop. */
async function syncContentIndex(
  contentIndex: ContentIndexPort,
  projectId: string,
  diff: IndexDiff,
  bytesByPath: ReadonlyMap<string, Uint8Array>,
): Promise<void> {
  for (const slice of contentSlices(diff, bytesByPath)) {
    contentIndex.syncDocuments(projectId, slice);
    await nextTurn();
  }
}

/** Added and changed text goes in; removed, oversized and binary files go out, so
 *  no stale text lingers for a path. */
function* contentSlices(
  diff: IndexDiff,
  bytesByPath: ReadonlyMap<string, Uint8Array>,
): Generator<ContentChanges> {
  const written = [...diff.added, ...diff.changed];
  const texts = written.filter((entry) => isIndexable(bytesByPath.get(entry.path)));
  const kept = new Set(texts.map((entry) => entry.path));
  const removed = [
    ...diff.removed,
    ...written.map((entry) => entry.path).filter((path) => !kept.has(path)),
  ];
  if (removed.length > 0) yield { upserts: [], removed };

  let slice: IndexEntry[] = [];
  let size = 0;
  for (const entry of texts) {
    if (size > 0 && size + entry.size > SLICE_BYTES) {
      yield { upserts: decodeAll(slice, bytesByPath), removed: [] };
      slice = [];
      size = 0;
    }
    slice.push(entry);
    size += entry.size;
  }
  if (slice.length > 0) yield { upserts: decodeAll(slice, bytesByPath), removed: [] };
}

function isIndexable(bytes: Uint8Array | undefined): boolean {
  return bytes !== undefined && bytes.byteLength <= MAX_INDEXED_BYTES && isProbablyText(bytes);
}

function decodeAll(
  entries: readonly IndexEntry[],
  bytesByPath: ReadonlyMap<string, Uint8Array>,
): ContentChanges['upserts'] {
  return entries.map((entry) => ({
    path: entry.path,
    content: decoder.decode(bytesByPath.get(entry.path)),
    language: entry.language,
  }));
}
