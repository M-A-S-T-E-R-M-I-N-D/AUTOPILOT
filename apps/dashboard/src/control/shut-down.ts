// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

export interface ClosableServer {
  close(done: () => void): unknown;
  closeAllConnections(): void;
}

/**
 * Ends the server on Ctrl+C or a stop. `close()` alone waits for every open
 * connection, and the live stream of an open dashboard tab never ends, so on
 * Linux and macOS a stopped server went on living as long as the tab did.
 */
export function shutDown(server: ClosableServer, exit: (code: number) => void): void {
  server.close(() => exit(0));
  server.closeAllConnections();
}
