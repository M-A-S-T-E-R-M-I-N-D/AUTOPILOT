// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { afterFailedMerge } from '../../src/adapters/land-wording.js';

const merge = { branch: 'autopilot/flight', base: 'main', isUndone: true, isBack: true };

describe('afterFailedMerge', () => {
  it('says that an undone conflict lost nothing, and how to finish by hand', () => {
    expect(afterFailedMerge(merge)).toBe(
      "Nothing was lost: the merge was undone and your work is still on 'autopilot/flight'. " +
        'To finish by hand: git checkout main, git merge autopilot/flight, fix the marked files, commit.',
    );
  });

  it('names no marked files when git refused before it merged', () => {
    expect(afterFailedMerge({ ...merge, isUndone: false })).toBe(
      "Nothing was lost: your work is still on 'autopilot/flight'.",
    );
  });

  it('does not claim a clean return when the branch could not be checked out again', () => {
    const text = afterFailedMerge({ ...merge, isUndone: false, isBack: false });
    expect(text).toContain("this folder was left on 'main'");
    expect(text).toContain('git checkout autopilot/flight');
    expect(text).not.toContain('Nothing was lost');
  });
});
