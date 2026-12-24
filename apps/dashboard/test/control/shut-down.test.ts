// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, vi } from 'vitest';
import { shutDown } from '../../src/control/shut-down.js';

describe('shutDown', () => {
  it('ends the live streams of open tabs, or close() would wait for them for ever', () => {
    // Node's close(): the callback runs only when every connection has ended.
    let closed = (): void => {};
    const server = {
      close: (done: () => void) => {
        closed = done;
      },
      closeAllConnections: () => closed(),
    };
    const exit = vi.fn();
    shutDown(server, exit);
    expect(exit).toHaveBeenCalledExactlyOnceWith(0);
  });
});
