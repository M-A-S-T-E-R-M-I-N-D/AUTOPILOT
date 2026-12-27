// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * The rows that carry a lane head's verdict from one flight to the next
 * (`lane-head.ts` decides, this file reads and writes).
 */

import type { Store } from '@autopilot/store';
import {
  LANE_FIRING_STARTED_EVENT,
  LANE_HEAD_UNVERIFIED_EVENT,
  LANE_HEAD_VERIFIED_EVENT,
  laneHeadAtLaunch,
  latestLaneHeadMarker,
  type LaneHeadVerification,
} from './lane-head.js';

/** One lane of one project, and the commit its branch stands on. */
export interface LaneAt {
  readonly projectId: string;
  readonly branch: string;
  readonly sha: string;
}

function insertRow(store: Store, lane: LaneAt, type: string, extra: object, at: number): void {
  const payload = JSON.stringify({ branch: lane.branch, sha: lane.sha, ...extra });
  store.db
    .prepare(
      'INSERT INTO events (project_id, firing_id, type, payload, created_at) VALUES (?, NULL, ?, ?, ?)',
    )
    .run(lane.projectId, type, payload, at);
}

/** What is known about the head now. Closes the row of a firing that began. */
export function writeLaneHead(
  store: Store,
  lane: LaneAt,
  head: LaneHeadVerification,
  at: number,
): void {
  const type = head.verified ? LANE_HEAD_VERIFIED_EVENT : LANE_HEAD_UNVERIFIED_EVENT;
  insertRow(store, lane, type, { reason: head.reason }, at);
}

/** A firing begins here. Until the next row, a head that moved is one nobody judged. */
export function writeFiringStart(
  store: Store,
  lane: LaneAt,
  head: LaneHeadVerification,
  firing: number,
  at: number,
): void {
  const known = { firing, verified: head.verified, reason: head.reason };
  insertRow(store, lane, LANE_FIRING_STARTED_EVENT, known, at);
}

/**
 * What a launch may assume about the head it found. The branch is asked for in
 * the query: a page of the newest rows of all lanes loses the one of a lane
 * that rested while its siblings flew. Rows that cannot be read as JSON are
 * passed over; a store that cannot be asked means that nothing is known, and
 * a head nobody can vouch for is not published.
 */
export function readLaneHeadAtLaunch(store: Store, lane: LaneAt): LaneHeadVerification {
  try {
    const rows = store.db
      .prepare(
        `SELECT type, payload FROM events
         WHERE project_id = ? AND type IN (?, ?, ?)
           AND CASE WHEN json_valid(payload)
                 THEN json_extract(payload, '$.branch') = ? AND json_type(payload, '$.sha') = 'text'
                 ELSE 0 END
         ORDER BY id DESC LIMIT 1`,
      )
      .all(
        lane.projectId,
        LANE_HEAD_VERIFIED_EVENT,
        LANE_HEAD_UNVERIFIED_EVENT,
        LANE_FIRING_STARTED_EVENT,
        lane.branch,
      ) as { type: string; payload: string | null }[];
    return laneHeadAtLaunch(latestLaneHeadMarker(rows, lane.branch), lane.sha);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return { verified: false, reason: `the record of this head could not be read: ${why}` };
  }
}
