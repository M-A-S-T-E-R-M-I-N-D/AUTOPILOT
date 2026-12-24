// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { HugeFileDetectedError, PossibleSecretsDetectedError } from './errors.js';
import { scanForSecrets } from './secret-guard.js';
import { MAX_STAGED_FILE_BYTES, scanForHugeFiles } from './size-guard.js';

/** The files that keep a folder's first copy out of git, by reason. */
export interface UnsafeBaseline {
  readonly secrets: readonly string[];
  readonly oversized: readonly string[];
}

/** What a baseline of `root` must not take in: likely secrets, and files too
 *  large to ever push. Reads only, so a takeoff check can ask it as well. */
export function scanBaseline(
  root: string,
  maxFileBytes: number = MAX_STAGED_FILE_BYTES,
): UnsafeBaseline {
  return { secrets: scanForSecrets(root), oversized: scanForHugeFiles(root, maxFileBytes) };
}

/** Throws, naming the files, when {@link scanBaseline} finds any. */
export function assertSafeBaseline(root: string, maxFileBytes?: number): void {
  const { secrets, oversized } = scanBaseline(root, maxFileBytes);
  if (secrets.length > 0) throw new PossibleSecretsDetectedError(secrets);
  if (oversized.length > 0) throw new HugeFileDetectedError(oversized);
}
