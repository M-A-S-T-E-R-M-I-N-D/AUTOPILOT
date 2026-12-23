// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The shelf's two contacts with a flight: a green firing of a workshop puts
 * what it made there (`shelf.ts`), and "Try again" becomes one board task.
 */

import type { FiringRecord } from '@autopilot/engine';
import { readFsSnapshot, readWorkshop } from '@autopilot/onboarding';
import { createTask, openStore, type Store } from '@autopilot/store';
import { dirname } from 'node:path';
import { judgePiece, putOnShelf, type ShelfPiece, type ShelfVerdict } from './shelf.js';

export interface ShelfSource {
  readonly tool: string;
  readonly show: string;
}

/** What this folder's card shows; undefined when it is no workshop. */
export function shelfSourceOf(target: string): ShelfSource | undefined {
  const workshop = readWorkshop(readFsSnapshot(target));
  if (workshop.kind !== 'card' || workshop.card.show === null) return undefined;
  return { tool: workshop.card.tool, show: workshop.card.show };
}

function titleOf(store: Store, record: FiringRecord): string {
  const task = store.db.prepare('SELECT title FROM tasks WHERE id = ?').get(record.item) as
    { title: string } | undefined;
  return task?.title ?? record.outcome ?? record.item ?? `Firing ${record.firing}`;
}

export interface ShelveInput {
  readonly store: Store;
  readonly stateDir: string;
  readonly projectId: string;
  /** Where the firing worked. */
  readonly root: string;
  readonly source: ShelfSource;
  readonly record: FiringRecord;
  readonly since: number;
}

/** Shelves what a green firing made and says so in one line; undefined when it
 *  was not green. A failure costs the person a look, never the flight. */
export function shelveFiring(input: ShelveInput): string | undefined {
  const { store, stateDir, projectId, root, source, record, since } = input;
  if (!record.shipped || record.gateResult !== 'passed') return undefined;
  try {
    const piece = putOnShelf(stateDir, root, source.show, {
      projectId,
      firing: record.firing,
      tool: source.tool,
      title: titleOf(store, record),
      costUsd: record.costUsd,
      since,
      madeAt: Date.now(),
    });
    return piece === null
      ? `the check passed, but no new file matches ${source.show}, so there is nothing to show`
      : `on the shelf: ${piece.files.map((file) => file.name).join(', ')}`;
  } catch (error) {
    return `not put on the shelf: ${error instanceof Error ? error.message : String(error)}`;
  }
}

const AGAIN = 'Another version: ';

function askForAnother(store: Store, piece: ShelfPiece, now: number): void {
  const names = piece.files.map((file) => file.name).join(', ');
  createTask(store, {
    // The piece's own id: a second press finds the task already there.
    id: `shelf-${piece.projectId}-${piece.id}`,
    projectId: piece.projectId,
    title: piece.title.startsWith(AGAIN) ? piece.title : `${AGAIN}${piece.title}`,
    body:
      `The person listened to or looked at ${names} (firing ${piece.firing}) and asks for ` +
      'another one. Write a new recipe that is clearly different; keep the old one.',
    createdAt: now,
  });
}

/** Saves the person's answer. "again" also asks for it on the board, once. */
export function answerPiece(
  dbPath: string,
  asked: { readonly projectId: string; readonly id: string; readonly verdict: ShelfVerdict },
  now: number,
): ShelfPiece | null {
  const piece = judgePiece(dirname(dbPath), asked.projectId, asked.id, asked.verdict);
  if (piece === null || asked.verdict !== 'again') return piece;
  const store = openStore(dbPath);
  try {
    askForAnother(store, piece, now);
  } finally {
    store.close();
  }
  return piece;
}
