// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** What `doctor <folder>` was asked to look at. */
export type DoctorFolder = { readonly folder: string } | { readonly problem: string };

/**
 * A path with a space, typed without quotation marks, arrives as several words.
 * They are joined when that names a real folder. A folder that is not there is
 * said to be missing: the takeoff check itself would take it for a new project
 * and answer GO.
 */
export function doctorFolder(
  words: readonly string[],
  isFolder: (path: string) => boolean,
): DoctorFolder | null {
  if (words.length === 0) return null;
  const typed = words.join(' ');
  if (isFolder(typed)) return { folder: typed };
  return { problem: `no folder at ${typed}. Put a path with a space between quotation marks.` };
}
