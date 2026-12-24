// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** Thrown by the safety guard when a repo is not yet backed up (MYTH+LEGACY). */
export class RepoNotBackedUpError extends Error {
  constructor(root: string) {
    super(`repo is not backed up (missing MYTH/LEGACY snapshot): ${root}`);
    this.name = 'RepoNotBackedUpError';
  }
}

/** The scans do not read .gitignore, so naming a file there is not enough; a
 *  commit that is already there is never scanned, so making it is. Without the
 *  .gitignore line that commit would leave the files behind as changes. */
const HOW_TO_GO_ON =
  'move them out of the folder, or list them in .gitignore and make the first commit yourself';

/** Thrown when the baseline scan finds a likely secret before staging it. */
export class PossibleSecretsDetectedError extends Error {
  constructor(paths: readonly string[]) {
    super(`baseline aborted — possible secret(s) detected, ${HOW_TO_GO_ON}: ${paths.join(', ')}`);
    this.name = 'PossibleSecretsDetectedError';
  }
}

/** Thrown when the baseline scan finds a file too large to stage safely. */
export class HugeFileDetectedError extends Error {
  constructor(paths: readonly string[]) {
    super(`baseline aborted — file(s) too large to stage, ${HOW_TO_GO_ON}: ${paths.join(', ')}`);
    this.name = 'HugeFileDetectedError';
  }
}
