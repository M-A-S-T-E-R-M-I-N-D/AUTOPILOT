// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Which skills a session was offered and which it used, read from Claude Code's
 * stream. A flight keeps both, so that a skill can later be judged by what
 * passed and failed with it. A skill of the project also gets the hash of its
 * text: the same name with another text is another skill.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface SkillRecord {
  readonly name: string;
  /** SHA-256 of the project's own `SKILL.md`; null for a skill from elsewhere. */
  readonly hash: string | null;
}

/** One folder name: no separator, and no `..`. */
const FOLDER_NAME = /^\w[\w.-]*$/;

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/**
 * The names that the first event of a session lists, or null for any other
 * event. Claude Code leaves out a skill with `user-invocable: false`, though the
 * model may use it, so a used skill is not always one of these.
 */
export function skillsOfferedFromEvent(event: Record<string, unknown>): readonly string[] | null {
  if (event['type'] !== 'system' || event['subtype'] !== 'init') return null;
  const skills = event['skills'];
  return Array.isArray(skills) ? skills.filter(isText) : null;
}

/** The skills that one assistant message calls, in order. */
export function skillsUsedFromEvent(event: Record<string, unknown>): readonly string[] {
  if (event['type'] !== 'assistant') return [];
  const content = (event['message'] as { content?: unknown } | undefined)?.content;
  if (!Array.isArray(content)) return [];
  return content
    .filter((block) => block?.type === 'tool_use' && block.name === 'Skill')
    .map((block) => block.input?.skill)
    .filter(isText);
}

/** `name` with the hash of its text in the project at `root`. */
export function skillRecord(root: string, name: string): SkillRecord {
  return { name, hash: FOLDER_NAME.test(name) ? projectSkillHash(root, name) : null };
}

function projectSkillHash(root: string, name: string): string | null {
  try {
    const text = readFileSync(join(root, '.claude', 'skills', name, 'SKILL.md'));
    return createHash('sha256').update(text).digest('hex');
  } catch {
    // Not a skill of this project: a bundled one, or one that is gone.
    return null;
  }
}
