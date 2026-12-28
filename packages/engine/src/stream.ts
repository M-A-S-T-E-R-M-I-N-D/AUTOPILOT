// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Parse Claude Code's `--output-format stream-json` NDJSON into a live activity
 * timeline (MASTER-PLAN §5.2 activity map; REACTIVITY §4 live-stream). Each line
 * is one event: `assistant` (with `tool_use` blocks — the actions), `user`
 * (`tool_result` — outcomes), or `result` (the final cost/token envelope). This
 * module is pure — it turns lines into typed activities; the streaming spawn +
 * sink live in the adapter. Field names are read defensively (`command` for Bash,
 * `file_path`/`path` for file tools, `pattern` for search) so a tool-schema tweak
 * degrades to a best-effort target rather than breaking.
 */

export interface Activity {
  /** Tool name — Bash / Read / Write / Edit / Grep / … */
  readonly tool: string;
  /** The command, file path, or query the tool acted on (already truncated). */
  readonly target: string;
  readonly kind: 'command' | 'file' | 'search' | 'other';
  /** Bounded excerpt of the assistant message's stated reasoning (the `text`
   *  blocks alongside this tool call, in the SAME message) — the WHY before the
   *  action. Null when the message carried no text (a bare tool call). */
  readonly reasoning: string | null;
  /** The model that produced this step (`message.model` on the SAME assistant
   *  event), or null when the envelope carried none — MICRO-ACTION TELEMETRY:
   *  an honest per-turn cost approximation instead of only a per-firing total. */
  readonly model: string | null;
  /** `message.usage.input_tokens` for the SAME assistant event, or null when absent. */
  readonly tokensIn: number | null;
  /** `message.usage.output_tokens` for the SAME assistant event, or null when absent. */
  readonly tokensOut: number | null;
}

const TARGET_MAX = 160;
const REASONING_MAX = 240;

function truncate(value: string, max: number = TARGET_MAX): string {
  const oneLine = value.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

/** Join every `text` block in an assistant message's content into one bounded
 *  excerpt, or null when the message carried no non-empty text (a bare tool
 *  call with no stated reasoning). */
function textExcerpt(content: readonly unknown[]): string | null {
  const parts: string[] = [];
  for (const block of content) {
    if (
      block &&
      typeof block === 'object' &&
      (block as Record<string, unknown>)['type'] === 'text'
    ) {
      const text = str((block as Record<string, unknown>)['text']);
      if (text !== null && text.trim().length > 0) parts.push(text);
    }
  }
  if (parts.length === 0) return null;
  return truncate(parts.join(' '), REASONING_MAX);
}

/** Parse one NDJSON line into a plain object, or null if it isn't JSON. */
export function parseStreamLine(line: string): Record<string, unknown> | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    // The `{` guard above means a successful parse can only ever yield a JSON
    // object per the JSON grammar (RFC 8259 §3) — no further type/null check
    // is reachable, so none is made.
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function numOrNull(value: unknown): number | null {
  // Number.isFinite (unlike the global isFinite) never coerces — it already
  // returns false for every non-number Type, so a preceding `typeof value
  // === 'number'` check would be unreachable dead code.
  const asNumber = value as number;
  return Number.isFinite(asNumber) ? asNumber : null;
}

/** Per-message model + token usage, shared by every tool call in one assistant
 *  event (verified wire format: `message.model`, `message.usage.input_tokens` /
 *  `output_tokens` — same place `content` lives, read just as defensively). */
export interface MessageUsage {
  readonly model: string | null;
  readonly tokensIn: number | null;
  readonly tokensOut: number | null;
}

function usageFromContainer(container: Record<string, unknown>): MessageUsage {
  const model = str(container['model']);
  const usage = container['usage'];
  if (usage === null || typeof usage !== 'object') {
    return { model, tokensIn: null, tokensOut: null };
  }
  const u = usage as Record<string, unknown>;
  return {
    model,
    tokensIn: numOrNull(u['input_tokens']),
    tokensOut: numOrNull(u['output_tokens']),
  };
}

function toActivity(
  name: string,
  input: Record<string, unknown>,
  reasoning: string | null,
  usage: MessageUsage,
): Activity {
  const command = str(input['command']);
  if (command !== null)
    return { tool: name, target: truncate(command), kind: 'command', reasoning, ...usage };

  const file = str(input['file_path']) ?? str(input['path']) ?? str(input['notebook_path']);
  if (file !== null)
    return { tool: name, target: truncate(file), kind: 'file', reasoning, ...usage };

  const query = str(input['pattern']) ?? str(input['query']);
  if (query !== null)
    return { tool: name, target: truncate(query), kind: 'search', reasoning, ...usage };

  const skill = str(input['skill']);
  if (skill !== null)
    return { tool: name, target: truncate(skill), kind: 'other', reasoning, ...usage };

  // Agent/Task tool calls carry no command/path/pattern — their input is a
  // subagent brief (`description`, `prompt`, `subagent_type`). The short
  // `description` is the best one-line label; without this the activity
  // rendered with an empty target ("Using Agent" with nothing after it).
  const description = str(input['description']);
  if (description !== null)
    return { tool: name, target: truncate(description), kind: 'other', reasoning, ...usage };

  return { tool: name, target: '', kind: 'other', reasoning, ...usage };
}

/**
 * One tool call as an {@link Activity}, for a driver whose wire is not
 * Claude's (`gemini-cli.ts`, `codex-cli.ts`): its target is read off `input` exactly as
 * {@link activitiesFromEvent} reads a `tool_use` block's, and `reasoningText`,
 * the text the model streamed with the call, is bounded the same way, null
 * when blank.
 */
export function activityFromToolCall(
  name: string,
  input: Record<string, unknown>,
  reasoningText: string,
  usage: MessageUsage,
): Activity {
  const reasoning = reasoningText.trim().length > 0 ? truncate(reasoningText, REASONING_MAX) : null;
  return toActivity(name, input, reasoning, usage);
}

/**
 * Extract the tool-use activities from one stream event (an `assistant` message).
 * Non-assistant events, or events with no tool uses, yield an empty list.
 */
export function activitiesFromEvent(event: Record<string, unknown>): Activity[] {
  if (event['type'] !== 'assistant') return [];
  const message = event['message'];
  const container =
    message && typeof message === 'object' ? (message as Record<string, unknown>) : event;
  const content = container['content'];
  if (!Array.isArray(content)) return [];

  const reasoning = textExcerpt(content);
  const usage = usageFromContainer(container);
  const activities: Activity[] = [];
  for (const block of content) {
    if (
      block &&
      typeof block === 'object' &&
      (block as Record<string, unknown>)['type'] === 'tool_use'
    ) {
      const b = block as Record<string, unknown>;
      const name = str(b['name']);
      const input = b['input'];
      if (name !== null) {
        activities.push(
          toActivity(name, (input as Record<string, unknown>) ?? {}, reasoning, usage),
        );
      }
    }
  }
  return activities;
}

/**
 * One WebSearch the agent issued, as the audit record keeps it (THREAT-MODEL
 * T6). WebSearch takes a query, not a URL, so the guard has no target to deny
 * — the only control left is a faithful record of what was asked. The
 * activity row is no such record: its target is whitespace-collapsed and cut
 * at {@link TARGET_MAX} chars for display, so anything past that was invisible.
 */
export interface WebSearchAudit {
  /** The query exactly as sent — whitespace intact, capped only at
   *  {@link WEB_SEARCH_AUDIT_MAX_CHARS}. */
  readonly query: string;
  /** The query's length before the cap, so a capped query says so. */
  readonly queryLength: number;
  /** The tool's `allowed_domains` filter, string entries only; [] when absent. */
  readonly allowedDomains: readonly string[];
  /** The tool's `blocked_domains` filter, string entries only; [] when absent. */
  readonly blockedDomains: readonly string[];
}

/** Ceiling on an audited query — far past any real search, low enough that
 *  one runaway call cannot bloat the events table. */
export const WEB_SEARCH_AUDIT_MAX_CHARS = 4000;

function stringEntries(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/**
 * Every WebSearch `tool_use` in one `assistant` event, in wire order, as
 * {@link WebSearchAudit} records. Any other event, or a WebSearch with no
 * string query, yields nothing.
 */
export function webSearchesFromEvent(event: Record<string, unknown>): readonly WebSearchAudit[] {
  if (event['type'] !== 'assistant') return [];
  const message = event['message'];
  const container =
    message && typeof message === 'object' ? (message as Record<string, unknown>) : event;
  const content = container['content'];
  if (!Array.isArray(content)) return [];

  const audits: WebSearchAudit[] = [];
  for (const block of content) {
    if (block === null || typeof block !== 'object') continue;
    const b = block as Record<string, unknown>;
    if (b['type'] !== 'tool_use' || b['name'] !== 'WebSearch') continue;
    const input = (b['input'] ?? {}) as Record<string, unknown>;
    const query = str(input['query']);
    if (query === null) continue;
    audits.push({
      query: query.slice(0, WEB_SEARCH_AUDIT_MAX_CHARS),
      queryLength: query.length,
      allowedDomains: stringEntries(input['allowed_domains']),
      blockedDomains: stringEntries(input['blocked_domains']),
    });
  }
  return audits;
}

/** Whether a stream event is the terminal `result` (carries the final envelope). */
export function isResultEvent(event: Record<string, unknown>): boolean {
  return event['type'] === 'result';
}

/**
 * Every prefix the guard puts on a deny reason, and the kind each one is
 * recorded as (`guard.ts`'s `deny(...)` call sites and its pre-commit sibling
 * scan). A PreToolUse deny comes back as that tool's own errored
 * `tool_result`, so the reason text is already on this wire. Until 2026-12-22
 * only the first two were read, and every other refusal went uncounted.
 */
const GUARD_DENIAL_PREFIXES = [
  ['CONTAINMENT:', 'containment'],
  ['READ HYGIENE:', 'read-hygiene'],
  ['SSRF GUARD:', 'ssrf'],
  ['DCO TRAILER:', 'dco-trailer'],
  ['AI CO-AUTHOR:', 'ai-co-author'],
  ['OUTBOUND:', 'outbound'],
  ['PRE-COMMIT SIBLING SCAN:', 'sibling-scan'],
  ['GUARD FAILED, so this call is refused:', 'guard-failed'],
] as const;

/** Every kind a `guard-denial` row can carry. `guard-failed` is a guard that
 *  could not judge: it caught its own error and refused, or it crashed or timed
 *  out and `onFailure: "block"` stopped the call. */
export const GUARD_DENIAL_KINDS = GUARD_DENIAL_PREFIXES.map(([, kind]) => kind);

export type GuardDenialKind = (typeof GUARD_DENIAL_KINDS)[number];

/** What Claude Code writes in front of some hook refusals. Measured on 2.1.355
 *  (2026-12-22): a denied Bash call carried it, a denied Read did not. */
const HOOK_ERROR_PREFIX = /^PreToolUse(?::\w+)? hook error: /;

/** The CLI's own words when a hook command failed and `onFailure` blocked. */
const BLOCKED_ON_FAILURE = 'blocking because onFailure is "block"';

/** A `tool_result` content field is either a plain string or an array of
 *  content blocks (Anthropic API's documented tool-result shape) — joins the
 *  `text` blocks the same defensive way {@link textExcerpt} does for an
 *  assistant message's `content`. */
function toolResultText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return null;
  return textExcerpt(content);
}

/**
 * One structured guard denial parsed off the wire (GUARD-DENIAL telemetry,
 * board web-msr0ug27-hj1w27) — exactly the events-row payload shape the
 * anomalies panel and activity log need (`type` + `target`); the firing id is
 * the recorder's to attach at insert time, since only it knows which firing
 * the stream belongs to.
 */
export interface GuardDenialDetail {
  /** Which of the guard's checks said no (see {@link GUARD_DENIAL_KINDS}). */
  readonly kind: GuardDenialKind;
  /**
   * The denial's specific reason/target — the deny text with `guard.ts`'s
   * fixed boilerplate (prefix, "confined to <root> — " lead-in, closing
   * instruction sentence) stripped, so an events row carries "Read of a path
   * outside the target repo: /etc/passwd." rather than the whole lecture.
   * Length-capped; never empty (falls back to the raw prefix-stripped text).
   */
  readonly target: string;
}

// Guard-denial boilerplate — must mirror `guard.ts`'s two deny text shapes
// (`CONTAINMENT: this flight is confined to <root> — <reason>. Work only
// inside the target repository.` / `READ HYGIENE: <reason>. Consult the repo
// source or official docs.`), same matched-not-guessed contract as
// GUARD_DENIAL_PREFIXES above.
const CONTAINMENT_LEAD_IN = ' — ';
const CONTAINMENT_SUFFIX = ' Work only inside the target repository.';
const READ_HYGIENE_SUFFIX = ' Consult the repo source or official docs.';
const DENIAL_SUFFIX: Partial<Record<GuardDenialKind, string>> = {
  containment: CONTAINMENT_SUFFIX,
  'read-hygiene': READ_HYGIENE_SUFFIX,
};
const MAX_DENIAL_TARGET_CHARS = 300;

/** Strip one guard deny text down to its reason/target portion (defensive:
 *  an unexpected shape degrades to the prefix-stripped whole text, never ''). */
function denialTarget(kind: GuardDenialKind, prefix: string, text: string): string {
  let rest = text.slice(prefix.length);
  const suffix = DENIAL_SUFFIX[kind];
  if (suffix !== undefined && rest.endsWith(suffix)) rest = rest.slice(0, -suffix.length);
  if (kind === 'containment') {
    // Drop the "this flight is confined to <root>" lead-in when present — the
    // first em-dash separator is guard.ts's own (the lead-in itself is fixed
    // text with no em-dash), so anything after it is the real reason.
    const sep = rest.indexOf(CONTAINMENT_LEAD_IN);
    if (sep !== -1) rest = rest.slice(sep + CONTAINMENT_LEAD_IN.length);
  }
  const trimmed = rest.trim();
  return (trimmed.length > 0 ? trimmed : text).slice(0, MAX_DENIAL_TARGET_CHARS);
}

/**
 * The structured denial a guard deny reason amounts to, or null for text no
 * guard wrote. Shared by every driver that sees the reason on its own wire:
 * Claude's `tool_result` blocks (below) and Gemini's errored `tool_result`
 * events (`gemini-cli.ts`), whose BeforeTool hook hands back the same text.
 */
export function guardDenialFromText(text: string): GuardDenialDetail | null {
  const reason = text.replace(HOOK_ERROR_PREFIX, '');
  const match = GUARD_DENIAL_PREFIXES.find(([prefix]) => reason.startsWith(prefix));
  if (match !== undefined) {
    const [prefix, kind] = match;
    return { kind, target: denialTarget(kind, prefix, reason) };
  }
  // A target repo's own hooks fail in the same words, so only ours counts.
  const guardFailed =
    reason !== text && reason.includes('guard-hook.js') && reason.includes(BLOCKED_ON_FAILURE);
  return guardFailed
    ? { kind: 'guard-failed', target: reason.slice(0, MAX_DENIAL_TARGET_CHARS) }
    : null;
}

/**
 * Structured guard denials in one `user` event (a `tool_result` block whose
 * `is_error` is true and whose text starts with a known guard-deny prefix),
 * in wire order. Non-`user` events, or a `user` event with no denial among
 * its blocks, yield [] — a caller concatenates across a firing's stream to
 * build its events rows.
 */
export function guardDenialDetailsFromEvent(
  event: Record<string, unknown>,
): readonly GuardDenialDetail[] {
  if (event['type'] !== 'user') return [];
  const message = event['message'];
  const container =
    message && typeof message === 'object' ? (message as Record<string, unknown>) : event;
  const content = container['content'];
  if (!Array.isArray(content)) return [];

  const details: GuardDenialDetail[] = [];
  for (const block of content) {
    // Stryker disable next-line ConditionalExpression: the `typeof` half is
    // equivalent by construction, measured 2026-09-17. A primitive block that
    // slips past it has no `type` property, so `b['type'] !== 'tool_result'`
    // on the very next line skips it anyway — the guard reaches the same
    // answer one step earlier. It stays because reading a property off an
    // arbitrary primitive is exactly the sloppiness this parser avoids.
    if (block === null || typeof block !== 'object') continue;
    const b = block as Record<string, unknown>;
    if (b['type'] !== 'tool_result' || b['is_error'] !== true) continue;
    const text = toolResultText(b['content']);
    const detail = text === null ? null : guardDenialFromText(text);
    if (detail !== null) details.push(detail);
  }
  return details;
}

/**
 * Count of guard-denied tool calls in one `user` event — delegates to
 * {@link guardDenialDetailsFromEvent} so the count and the structured rows
 * can never drift apart. Never negative, always a plain count a caller can
 * sum across a firing's whole stream.
 */
export function guardDenialsFromEvent(event: Record<string, unknown>): number {
  return guardDenialDetailsFromEvent(event).length;
}

/**
 * Mutating file tools — the "first edit" that ends a firing's ORIENT phase.
 * Bash is deliberately excluded: running `git log` or the gate is
 * orientation/verification, not editing, and counting it would blind the
 * anomaly to firings that churn commands without ever converging on a change.
 */
const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit']);

/**
 * ORIENT-length span — COGNITIVE DEFENSES (web-mssn107s-qh8d95): a firing
 * that reads for 40 turns before its first edit is lost or looping, and no
 * per-firing total (cost, numTurns) can see that shape. `turns` counts
 * assistant events seen on the wire (the same granularity the activity
 * timeline renders); `turnsBeforeFirstEdit` is how many had passed when the
 * first mutating file tool appeared, null while (or forever if) none did —
 * a doc-only firing legitimately never edits, so null is "no edit", not 0.
 */
export interface OrientSpan {
  readonly turns: number;
  readonly turnsBeforeFirstEdit: number | null;
}

export const INITIAL_ORIENT_SPAN: OrientSpan = { turns: 0, turnsBeforeFirstEdit: null };

/**
 * Fold one stream event into the ORIENT span (pure — returns a new span,
 * matching this module's stateless style; the adapter owns the running
 * value). Non-assistant events pass through untouched; the first-edit turn
 * count latches once set.
 */
export function foldOrientSpan(span: OrientSpan, event: Record<string, unknown>): OrientSpan {
  if (event['type'] !== 'assistant') return span;
  const isFirstEdit =
    span.turnsBeforeFirstEdit === null &&
    activitiesFromEvent(event).some((activity) => EDIT_TOOLS.has(activity.tool));
  return {
    turns: span.turns + 1,
    turnsBeforeFirstEdit: isFirstEdit ? span.turns : span.turnsBeforeFirstEdit,
  };
}

/**
 * The model + token usage carried by one `assistant` event, or null for any
 * other event type — DEATH-COST capture (docs/EVALUATION-2026-08.md §3.6):
 * lets a caller keep the LAST usage snapshot seen on the wire so an abnormal
 * exit (killed before the terminal `result` event) can still persist real
 * observed turns/tokens instead of a fabricated $0/0 row.
 */
/**
 * The CLI session id an NDJSON event carries (`session_id` — the init
 * event and every message event in `stream-json` output have it).
 *
 * WHY THIS EXISTS (2026-09-19): the session id used to be read only off
 * the final RESULT envelope, so an attempt killed before that envelope
 * arrived had no session — and the FINISH-LINE extension, the one
 * mechanism that lets a mid-unit firing pack its work up, is gated on
 * having one. Twenty-two firings in a day were killed by the wall clock
 * and every one of them skipped the rescue for want of an id that had
 * been on the wire since the first event.
 */
export function sessionIdFromEvent(event: Record<string, unknown>): string | null {
  const id = str(event['session_id']);
  return id !== null && id.length > 0 ? id : null;
}

export function usageFromEvent(event: Record<string, unknown>): MessageUsage | null {
  if (event['type'] !== 'assistant') return null;
  const message = event['message'];
  const container =
    message && typeof message === 'object' ? (message as Record<string, unknown>) : event;
  return usageFromContainer(container);
}

/**
 * Extract one incremental answer-text chunk from a `--include-partial-messages`
 * event, or null if this event carries no answer text (verified against the real
 * CLI wire format: `{type:"stream_event", event:{type:"content_block_delta",
 * delta:{type:"text_delta", text}}}`). Deliberately excludes `thinking_delta` —
 * extended-thinking content is never part of the answer shown to the user.
 */
export function textDeltaFromEvent(event: Record<string, unknown>): string | null {
  if (event['type'] !== 'stream_event') return null;
  const inner = event['event'];
  if (inner === null || typeof inner !== 'object') return null;
  const e = inner as Record<string, unknown>;
  if (e['type'] !== 'content_block_delta') return null;
  const delta = e['delta'];
  if (delta === null || typeof delta !== 'object') return null;
  const d = delta as Record<string, unknown>;
  if (d['type'] !== 'text_delta') return null;
  return str(d['text']);
}
