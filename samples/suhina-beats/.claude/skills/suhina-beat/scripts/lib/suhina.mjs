// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Talks to `suhina-cli mcp` over standard input and output. Suhina itself
 * keeps the fence: it reads only below one folder and writes only below another,
 * and its settings live in a third, so the person's own Suhina is not touched.
 */

import { spawn } from 'node:child_process';
import { constants, setPriority } from 'node:os';
import { createInterface } from 'node:readline';

const TIME_LIMIT_MS = 5 * 60_000;

/** Suhina could not be asked, which says nothing about the recipe. */
export class ToolProblem extends Error {}

/** Starts the real tool. Tests pass a stand-in with the same shape. */
export function startSuhina({ readRoot, writeRoot, home }) {
  const env = { ...process.env, SUHINA_DATA: home, HOME: home, USERPROFILE: home };
  const child = spawn('suhina-cli', ['mcp', '--read-root', readRoot, '--write-root', writeRoot], {
    env: { ...env, APPDATA: home, LOCALAPPDATA: home },
    stdio: 'pipe',
    windowsHide: true,
  });
  child.once('spawn', () => {
    try {
      setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {
      // Being polite to the rest of the computer is not worth failing for.
    }
  });
  return child;
}

const describeStart = (error) =>
  error.code === 'ENOENT'
    ? 'suhina-cli was not found. Install Suhina and add its folder to the PATH.'
    : `suhina-cli did not start: ${error.message}`;

/** Runs `calls` in one session, in order. Throws a ToolProblem when the tool
 *  is missing, stops or takes too long, and an Error when it refuses a call. */
export async function runCalls(child, calls, timeLimitMs = TIME_LIMIT_MS) {
  const waiting = new Map();
  let ended = null;
  let lastWords = '';
  const end = (problem) => {
    ended ??= problem;
    for (const { reject } of waiting.values()) reject(ended);
    waiting.clear();
  };
  child.once('error', (error) => end(new ToolProblem(describeStart(error))));
  let finished = false;
  const closed = new Promise((resolve) => child.once('close', resolve));
  closed.then(() => {
    if (!finished) end(new ToolProblem(`suhina-cli stopped early. ${lastWords}`.trim()));
  });
  child.stdin.on('error', () => {}); // the close event tells the same story, with the reason
  child.stderr.on('data', (text) => {
    lastWords = `${lastWords}${text}`.slice(-500);
  });
  createInterface({ input: child.stdout }).on('line', (line) => {
    try {
      const message = JSON.parse(line);
      waiting.get(message.id)?.resolve(message);
      waiting.delete(message.id);
    } catch {
      // A line that is not an answer.
    }
  });
  const timer = setTimeout(() => {
    end(new ToolProblem(`suhina-cli did not finish in ${timeLimitMs / 1000} s.`));
    child.kill();
  }, timeLimitMs);

  let nextId = 0;
  const send = (message) =>
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const ask = (method, params) =>
    new Promise((resolve, reject) => {
      if (ended !== null) return reject(ended);
      nextId += 1;
      waiting.set(nextId, { resolve, reject });
      return send({ id: nextId, method, params });
    });

  try {
    await ask('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'suhina-beat', version: '1' },
    });
    send({ method: 'notifications/initialized', params: {} });
    for (const [name, args] of calls) {
      const answer = await ask('tools/call', { name, arguments: args });
      if (answer.error !== undefined || answer.result?.isError === true) {
        const said = answer.error?.message ?? answer.result.content?.map((c) => c.text).join(' ');
        throw new Error(`Suhina refused ${args.id ?? name}: ${said ?? 'no reason given'}`);
      }
    }
    // Its files are only whole, and its folders only free, once it has gone.
    finished = true;
    child.stdin.end();
    await closed;
    if (ended !== null) throw ended;
  } finally {
    clearTimeout(timer);
    if (!finished) child.kill();
  }
}
