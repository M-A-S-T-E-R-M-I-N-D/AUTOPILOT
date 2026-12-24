// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THE CLAIMS LEDGER (claim-ledger.ts) — the law born of #27 being claimed
 * twice: a claim is read from the claim COMMENT and the assignee, a
 * release note ends it, the claimant's own later comments keep it alive,
 * and 14 quiet days make it stale.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  claimLedger,
  claimStanding,
  claimStandings,
  CLAIM_WINDOW_DAYS,
  CLAIM_COMMENT_RE,
  CLAIM_RELEASE_RE,
  CLAIM_COMMAND,
  UNCLAIM_COMMAND,
  AUTO_RELEASE_RE,
} from '../../src/flight/claim-ledger.js';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2026-09-11T14:23:10Z');

function comment(author: string, body: string, at: number) {
  return { author, body, createdAt: at };
}

describe('claimLedger', () => {
  it('reads a claim from the pool client sentence even when the assign never landed (#27)', () => {
    const claims = claimLedger(
      [],
      [
        comment(
          'gabibi555',
          'Claimed by gabibi555 via the pool client.\n\n— ✈️ AUTOPILOT agent',
          T0,
        ),
      ],
    );
    expect(claims).toEqual([
      { login: 'gabibi555', claimedAt: T0, assigned: false, lastActivityAt: T0, contested: false },
    ]);
  });

  it('merges an assignee with their claim comment, and lists an assignee without one as undated', () => {
    const claims = claimLedger(
      ['octocat', 'silent'],
      [comment('octocat', 'Claimed by octocat via the pool client.', T0)],
    );
    expect(claims).toEqual([
      { login: 'silent', claimedAt: null, assigned: true, lastActivityAt: null, contested: false },
      { login: 'octocat', claimedAt: T0, assigned: true, lastActivityAt: T0, contested: false },
    ]);
  });

  it('keeps the first claim when a second one rides over it, and marks the second contested', () => {
    const claims = claimLedger(
      ['M-A-S-T-E-R-M-I-N-D'],
      [
        comment('gabibi555', 'Claimed by gabibi555 via the pool client.', T0),
        comment(
          'M-A-S-T-E-R-M-I-N-D',
          'Also claimed by M-A-S-T-E-R-M-I-N-D via the pool client (contested).',
          T0 + DAY,
        ),
      ],
    );
    expect(claims.map((c) => [c.login, c.contested, c.assigned])).toEqual([
      ['gabibi555', false, false],
      ['M-A-S-T-E-R-M-I-N-D', true, true],
    ]);
  });

  it("a release note ends that login's claim; the reaper's Unassigning wording counts too", () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('b', 'Claimed by b via the pool client.', T0 + DAY),
        comment(
          'bot',
          "Releasing @a's claim — quiet for 15 days, past the 14-day window.",
          T0 + 16 * DAY,
        ),
        comment('bot', 'Unassigning @b — quiet for 14 days on this claim.', T0 + 20 * DAY),
      ],
    );
    expect(claims).toEqual([]);
  });

  it("the claimant's own later comment counts as activity; anyone else's does not", () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('someone', 'any news?', T0 + 5 * DAY),
        comment('a', 'Progress note: half the slices are in.', T0 + 3 * DAY),
      ],
    );
    expect(claims[0]?.lastActivityAt).toBe(T0 + 3 * DAY);
  });

  it('walks comments oldest-first regardless of input order', () => {
    const claims = claimLedger(
      [],
      [
        comment('bot', "Releasing @a's claim — quiet.", T0 + 20 * DAY),
        comment('a', 'Claimed by a via the pool client.', T0),
      ],
    );
    expect(claims).toEqual([]);
  });

  it('a release note ends the claim even when the paired --remove-assignee call failed and the login is still assigned', () => {
    const claims = claimLedger(
      ['b'],
      [
        comment('b', 'Claimed by b via the pool client.', T0),
        comment('bot', 'Unassigning @b — quiet for 14 days on this claim.', T0 + 20 * DAY),
      ],
    );
    expect(claims).toEqual([]);
  });

  it('re-claiming after a release opens a fresh claim', () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('bot', "Releasing @a's claim — quiet.", T0 + 20 * DAY),
        comment('a', 'Claimed by a via the pool client.', T0 + 21 * DAY),
      ],
    );
    expect(claims).toEqual([
      {
        login: 'a',
        claimedAt: T0 + 21 * DAY,
        assigned: false,
        lastActivityAt: T0 + 21 * DAY,
        contested: false,
      },
    ]);
  });

  it('ignores comments that merely mention the words', () => {
    const claims = claimLedger(
      [],
      [comment('x', 'I think this was claimed by y via the pool client last week', T0)],
    );
    expect(claims).toEqual([]);
  });

  /**
   * EPIC 0019 additive-only law — the edge branches the first tests walked
   * past. Each pins behavior the pool client, the panel and the flight-end
   * reaper already rely on; none of them changes a contract.
   */
  it('a second claim sentence by the SAME login renews their one claim instead of duplicating it', () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('a', 'Also claimed by a via the pool client (contested).', T0 + DAY),
      ],
    );
    expect(claims).toEqual([
      {
        login: 'a',
        claimedAt: T0 + DAY,
        assigned: false,
        lastActivityAt: T0 + DAY,
        contested: true,
      },
    ]);
  });

  it('keys a relayed claim on the login it NAMES, not on who posted it — the named login keeps it alive, the relay does not', () => {
    const claims = claimLedger(
      [],
      [
        comment('autopilot-bot', 'Claimed by gabibi555 via the pool client.', T0),
        comment('autopilot-bot', 'Flight 12 started on this issue.', T0 + DAY),
        comment('gabibi555', 'Progress note: first slice is up.', T0 + 2 * DAY),
        comment('autopilot-bot', 'Flight 12 ended.', T0 + 3 * DAY),
      ],
    );
    expect(claims).toEqual([
      {
        login: 'gabibi555',
        claimedAt: T0,
        assigned: false,
        lastActivityAt: T0 + 2 * DAY,
        contested: false,
      },
    ]);
  });

  it("a released login's later plain comment does not resurrect the claim — only a fresh claim sentence reopens it", () => {
    const claims = claimLedger(
      ['a'],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('bot', "Releasing @a's claim — quiet for 15 days.", T0 + 20 * DAY),
        comment('a', 'Sorry, got pulled away — back on it now.', T0 + 21 * DAY),
      ],
    );
    expect(claims).toEqual([]);
  });

  it('a release note ends an undated assignee-only claim too — the note beats the raw assignee list even with no claim sentence before it', () => {
    const claims = claimLedger(
      ['silent', 'octocat'],
      [
        comment('octocat', 'Claimed by octocat via the pool client.', T0),
        comment('maintainer', 'Unassigning @silent — you were added by mistake.', T0 + DAY),
      ],
    );
    expect(claims).toEqual([
      { login: 'octocat', claimedAt: T0, assigned: true, lastActivityAt: T0, contested: false },
    ]);
  });

  it('a release for one login leaves every other live claim untouched', () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('b', 'Also claimed by b via the pool client (contested).', T0 + DAY),
        comment('bot', "Releasing @a's claim — quiet for 15 days.", T0 + 16 * DAY),
      ],
    );
    expect(claims).toEqual([
      {
        login: 'b',
        claimedAt: T0 + DAY,
        assigned: false,
        lastActivityAt: T0 + DAY,
        contested: true,
      },
    ]);
  });

  it('orders dated claims oldest-first no matter how the assignee list orders them', () => {
    const claims = claimLedger(
      ['late', 'early'],
      [
        comment('late', 'Claimed by late via the pool client.', T0 + 5 * DAY),
        comment('early', 'Claimed by early via the pool client.', T0),
      ],
    );
    expect(claims.map((c) => c.login)).toEqual(['early', 'late']);
  });

  it('puts every undated assignee ahead of every dated claim, keeping the assignee order among them', () => {
    const claims = claimLedger(
      ['quiet-z', 'dated-b', 'quiet-a'],
      [
        comment('dated-b', 'Claimed by dated-b via the pool client.', T0 + 2 * DAY),
        comment('dated-a', 'Claimed by dated-a via the pool client.', T0),
      ],
    );
    expect(claims.map((c) => [c.login, c.claimedAt])).toEqual([
      ['quiet-z', null],
      ['quiet-a', null],
      ['dated-a', T0],
      ['dated-b', T0 + 2 * DAY],
    ]);
  });

  it('an empty issue — no assignees, no comments — is simply free', () => {
    expect(claimLedger([], [])).toEqual([]);
  });

  /**
   * EPIC 0019 additive-only law, the CLAIM flow: CONTRIBUTING.md promises
   * "`/unclaim` releases it instantly". claim.yml unassigns the commenter and
   * replies "@x released this task", which is no release sentence here. So a
   * pool-client claim outlived its own hand-back: the next claimant was told
   * the issue was contested, and 14 days on the flight-end reaper posted a
   * "Releasing @x" note on a claim already given back.
   */
  it("a claimant's own /unclaim ends their claim, whatever the workflow replies", () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('a', '/unclaim', T0 + 2 * DAY),
        comment(
          'github-actions',
          "@a released this task — it's open for the next claimer. Thank you for the honest hand-back. 🤝",
          T0 + 2 * DAY + 1,
        ),
      ],
    );
    expect(claims).toEqual([]);
  });

  it("someone else's /unclaim neither ends a claim nor counts as the holder's activity", () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('b', '/unclaim', T0 + 2 * DAY),
      ],
    );
    expect(claims).toEqual([
      { login: 'a', claimedAt: T0, assigned: false, lastActivityAt: T0, contested: false },
    ]);
  });

  it('a /unclaim leaves every other claim on the issue live', () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('b', 'Also claimed by b via the pool client (contested).', T0 + DAY),
        comment('a', '/unclaim — pulled onto something else, sorry', T0 + 2 * DAY),
      ],
    );
    expect(claims.map((c) => c.login)).toEqual(['b']);
  });

  it('a later /claim still reads: the fresh assignment the workflow makes is a claim again', () => {
    const claims = claimLedger(
      ['a'],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('a', '/unclaim', T0 + DAY),
        comment('a', '/claim', T0 + 3 * DAY),
      ],
    );
    expect(claims).toEqual([
      { login: 'a', claimedAt: null, assigned: true, lastActivityAt: null, contested: false },
    ]);
  });

  /**
   * EPIC 0019 additive-only law, the CLAIM flow's other workflow: CONTRIBUTING
   * promises "14 quiet days auto-release it", and stale-claim-reaper.yml
   * unassigns the holder and notes "N quiet days with no comment or commit
   * from @x — auto-released", which is no release sentence here. So a
   * pool-client claim it freed stayed in the ledger as a stale claim, and
   * the next claimant's pool client (or the flight-end sweep) released it a
   * second time in public.
   */
  it("the claim protocol's reaper workflow's auto-release ends the claim it freed, and only that one", () => {
    const claims = claimLedger(
      [],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('b', 'Also claimed by b via the pool client (contested).', T0 + DAY),
        comment(
          'github-actions',
          "15 quiet days with no comment or commit from @a — auto-released per the claim protocol (docs/ROADMAP.md) so it doesn't sit silently stuck. No hard feelings: `/claim` it again any time you're ready, or leave it for the next claimer. 🤝",
          T0 + 15 * DAY,
        ),
      ],
    );
    expect(claims.map((c) => c.login)).toEqual(['b']);
  });

  it('a /claim after the workflow auto-released reads again: the fresh assignment is a claim', () => {
    const claims = claimLedger(
      ['a'],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment(
          'github-actions',
          '15 quiet days with no comment or commit from @a — auto-released',
          T0 + 15 * DAY,
        ),
        comment('a', '/claim', T0 + 16 * DAY),
      ],
    );
    expect(claims).toEqual([
      { login: 'a', claimedAt: null, assigned: true, lastActivityAt: null, contested: false },
    ]);
  });

  /**
   * EPIC 0019 additive-only law, the claim flow meeting the pool client's
   * release: after "Releasing @a" (or the mirror reaper's "Unassigning @a")
   * the login is held released so a failed unassign cannot bring the claim
   * back. But `/claim` is the protocol's own way back in: claim.yml assigns
   * the commenter, and the ledger still skipped that assignment as released,
   * so the issue read free and the next claimant walked over the first.
   */
  it.each([
    ['Releasing', "Releasing @a's claim — quiet for 15 days, past the 14-day window."],
    ['Unassigning', 'Unassigning @a — quiet for 14 days on this claim.'],
  ])('a /claim after the %s note reads again: the fresh assignment is a claim', (_verb, note) => {
    const claims = claimLedger(
      ['a'],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('bot', note, T0 + 15 * DAY),
        comment('a', '/claim', T0 + 16 * DAY),
      ],
    );
    expect(claims).toEqual([
      { login: 'a', claimedAt: null, assigned: true, lastActivityAt: null, contested: false },
    ]);
  });

  it("someone else's /claim does not bring back a released login the failed unassign left assigned", () => {
    const claims = claimLedger(
      ['a'],
      [
        comment('a', 'Claimed by a via the pool client.', T0),
        comment('bot', 'Unassigning @a — quiet for 14 days on this claim.', T0 + 15 * DAY),
        comment('c', '/claim', T0 + 16 * DAY),
      ],
    );
    expect(claims).toEqual([]);
  });
});

describe('the auto-release note, as stale-claim-reaper.yml posts it', () => {
  const REAPER_WORKFLOW = readFileSync(
    join(process.cwd(), '.github/workflows/stale-claim-reaper.yml'),
    'utf8',
  );
  const noteAt = REAPER_WORKFLOW.indexOf('gh issue comment');
  const bodyStart = REAPER_WORKFLOW.indexOf('--body "', noteAt) + '--body "'.length;
  const note = REAPER_WORKFLOW.slice(bodyStart, REAPER_WORKFLOW.indexOf('"\n', bodyStart))
    .replaceAll('$QUIET_FOR', '15')
    .replaceAll('$ASSIGNEE', 'octo-cat')
    .replaceAll('\\`', '`');

  it('names the login it releases, the one the ledger ends the claim of', () => {
    expect(REAPER_WORKFLOW).toContain('-f "assignees[]=$ASSIGNEE"');
    expect(AUTO_RELEASE_RE.exec(note)?.[1]).toBe('octo-cat');
  });

  it('lands only after the unassign, so the assignee list already agrees with it', () => {
    expect(REAPER_WORKFLOW).toContain('set -e');
    expect(REAPER_WORKFLOW.indexOf('gh api -X DELETE')).toBeGreaterThan(-1);
    expect(REAPER_WORKFLOW.indexOf('gh api -X DELETE')).toBeLessThan(noteAt);
  });
});

describe('the hand-back command, as claim.yml runs it', () => {
  const CLAIM_WORKFLOW = readFileSync(join(process.cwd(), '.github/workflows/claim.yml'), 'utf8');
  const start = CLAIM_WORKFLOW.indexOf(`${UNCLAIM_COMMAND}*)`);
  const unclaimBranch = CLAIM_WORKFLOW.slice(start, CLAIM_WORKFLOW.indexOf(';;', start));

  it('is the comment prefix the workflow fires on and branches on', () => {
    expect(CLAIM_WORKFLOW).toContain(`startsWith(github.event.comment.body, '${UNCLAIM_COMMAND}')`);
    expect(start).toBeGreaterThan(-1);
  });

  it('releases the commenter, the login the ledger ends the claim of', () => {
    expect(CLAIM_WORKFLOW).toContain('WHO: ${{ github.event.comment.user.login }}');
    expect(unclaimBranch).toContain('-f "assignees[]=$WHO"');
  });
});

describe('the claim command, as claim.yml runs it', () => {
  const CLAIM_WORKFLOW = readFileSync(join(process.cwd(), '.github/workflows/claim.yml'), 'utf8');
  const start = CLAIM_WORKFLOW.indexOf(`${CLAIM_COMMAND}*)`);
  const claimBranch = CLAIM_WORKFLOW.slice(start, CLAIM_WORKFLOW.indexOf(';;', start));

  it('is the comment prefix the workflow fires on and branches on', () => {
    expect(CLAIM_WORKFLOW).toContain(`startsWith(github.event.comment.body, '${CLAIM_COMMAND}')`);
    expect(start).toBeGreaterThan(-1);
  });

  it('assigns the commenter, the login the ledger lets claim again', () => {
    expect(claimBranch).toContain('gh api -X POST');
    expect(claimBranch).toContain('-f "assignees[]=$WHO"');
  });

  it('never matches the hand-back, which the ledger reads first', () => {
    expect(UNCLAIM_COMMAND.startsWith(CLAIM_COMMAND)).toBe(false);
  });
});

describe('the sentences', () => {
  it('match the pool client claim wording with or without an @', () => {
    expect(CLAIM_COMMENT_RE.exec('Claimed by @octo-cat via the pool client.')?.[2]).toBe(
      'octo-cat',
    );
    expect(
      CLAIM_COMMENT_RE.exec(
        'Also claimed by M-A-S-T-E-R-M-I-N-D via the pool client (contested).',
      )?.[1],
    ).toBe('Also c');
  });

  it('match both release verbs', () => {
    expect(CLAIM_RELEASE_RE.exec("Releasing @a's claim — quiet")?.[1]).toBe('a');
    expect(CLAIM_RELEASE_RE.exec('Unassigning @b-c — quiet for 14 days')?.[1]).toBe('b-c');
  });
});

describe('claimStanding', () => {
  const claim = { login: 'a', claimedAt: T0, assigned: true, lastActivityAt: T0, contested: false };

  it('is live inside the window and says when it releases', () => {
    const s = claimStanding(claim, T0 + 2 * DAY);
    expect(s).toEqual({
      claim,
      quietDays: 2,
      releasesAt: T0 + CLAIM_WINDOW_DAYS * DAY,
      stale: false,
    });
  });

  it('is stale at exactly the window', () => {
    expect(claimStanding(claim, T0 + CLAIM_WINDOW_DAYS * DAY).stale).toBe(true);
    expect(claimStanding(claim, T0 + CLAIM_WINDOW_DAYS * DAY - 1).stale).toBe(false);
  });

  it('never calls an undated claim stale — the ledger does not guess', () => {
    const undated = { ...claim, claimedAt: null, lastActivityAt: null };
    expect(claimStanding(undated, T0 + 100 * DAY)).toEqual({
      claim: undated,
      quietDays: null,
      releasesAt: null,
      stale: false,
    });
  });

  it('measures every claim at once', () => {
    expect(claimStandings([claim, { ...claim, login: 'b' }], T0).map((s) => s.claim.login)).toEqual(
      ['a', 'b'],
    );
  });

  it('clamps a future-dated activity (clock skew between gh and the host) to zero quiet days, never negative and never stale', () => {
    const s = claimStanding(claim, T0 - 3 * DAY);
    expect(s.quietDays).toBe(0);
    expect(s.stale).toBe(false);
    expect(s.releasesAt).toBe(T0 + CLAIM_WINDOW_DAYS * DAY);
  });

  it('floors partial days — 13 days and 23 hours of quiet is 13 quiet days, still live', () => {
    const s = claimStanding(claim, T0 + 13 * DAY + 23 * 60 * 60 * 1000);
    expect(s.quietDays).toBe(13);
    expect(s.stale).toBe(false);
  });

  it('honors a caller-supplied window, and claimStandings threads it through to every claim', () => {
    const two = claimStanding(claim, T0 + 3 * DAY, 2);
    expect(two).toEqual({ claim, quietDays: 3, releasesAt: T0 + 2 * DAY, stale: true });

    const all = claimStandings([claim, { ...claim, login: 'b' }], T0 + 3 * DAY, 2);
    expect(all.map((s) => [s.claim.login, s.stale, s.releasesAt])).toEqual([
      ['a', true, T0 + 2 * DAY],
      ['b', true, T0 + 2 * DAY],
    ]);
  });

  it('an undated claim stays undated under any window', () => {
    const undated = { ...claim, claimedAt: null, lastActivityAt: null };
    expect(claimStandings([undated], T0 + 100 * DAY, 1)[0]).toEqual({
      claim: undated,
      quietDays: null,
      releasesAt: null,
      stale: false,
    });
  });

  it('the window is the shared 14-day convention', () => {
    expect(CLAIM_WINDOW_DAYS).toBe(14);
  });
});

describe('what the claim workflows check before they answer', () => {
  const workflow = (name: string): string =>
    readFileSync(join(process.cwd(), '.github/workflows', name), 'utf8');

  it('one claim at a time per issue, on an open issue that is no epic, and only a real assignment is confirmed', () => {
    const claim = workflow('claim.yml');
    expect(claim).toContain('group: claim-${{ github.event.issue.number }}');
    const order = [
      'if [ "$STATE" != "open" ]',
      'elif [ "$EPIC" != "0" ]',
      'elif [ -n "$ASSIGNEES" ]',
      '-X POST "repos/$REPO/issues/$NUM/assignees"',
      'if ! assignees | tr',
      "it's yours",
    ].map((step) => claim.indexOf(step));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('a push to an open pull request that names the issue keeps the claim, and a failed search releases nobody', () => {
    const reaper = workflow('stale-claim-reaper.yml');
    expect(reaper).toContain('gh pr list --repo "$REPO" --state open --author "$ASSIGNEE"');
    expect(reaper).toContain('pull-requests: read');
    expect(reaper).toContain('"$ASSIGNED_AT" "$LAST_ACTIVITY" "$LAST_PUSH"');
    expect(reaper).toMatch(/could not read the pull requests[^\n]*; continue; }/);
  });
});
