<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Claude Code CLI integration — auth + headless run (researched)

Findings from the official Claude Code docs (code.claude.com/docs) and from runs
against the installed CLI, pinned so the connection + live-flight code stays
grounded. AUTOPILOT drives the **local `claude` CLI**; it never re-implements
Anthropic auth.

Last checked 2026-12-21 against Claude Code 2.1.353. The flight preflight
refuses a CLI older than 2.1.345 (`MIN_CLAUDE_CODE_VERSION`,
`apps/dashboard/src/flight/preflight.ts`): an older CLI may ignore the guard's
fail-closed setting, or drop the settings file without saying so in print mode.

## Authentication

- **Login is interactive only.** `/login` is a REPL command — **not available in
  `-p`/headless mode**. There is no programmatic login. First run of `claude` opens
  a browser (localhost OAuth callback, auto-completes); fallback is press `c` to
  copy the URL, or paste a login code (WSL/SSH/containers).
- **`claude setup-token`** runs the same browser OAuth and **prints a 1-year token**
  → set `CLAUDE_CODE_OAUTH_TOKEN`. This is the reliable path when the stored login
  has **expired** (bare `claude` won't auto-renew — you'd type `/login` in the REPL).
  → AUTOPILOT's "Log in with Claude" button launches `claude setup-token` and takes
  the pasted token (oauth-token mode).
- **Credential storage** (the CLI's own): macOS Keychain; Linux
  `~/.claude/.credentials.json` (0600); Windows `%USERPROFILE%\.claude\.credentials.json`
  (or `$CLAUDE_CONFIG_DIR`). → the connect screen's passive "logged in?" heuristic
  checks this file; the **Test connection** button is the definitive check.
- **Precedence** (`-p` mode): cloud provider → `ANTHROPIC_AUTH_TOKEN` →
  `ANTHROPIC_API_KEY` → `apiKeyHelper` → `CLAUDE_CODE_OAUTH_TOKEN` → subscription
  `/login`. A stray `ANTHROPIC_API_KEY` silently overrides the subscription → we
  strip it in subscription mode.
- **More ways for the environment to choose the sign-in.** A named profile
  (`ANTHROPIC_PROFILE`) or a workload identity (`ANTHROPIC_IDENTITY_TOKEN`,
  `ANTHROPIC_IDENTITY_TOKEN_FILE`, `ANTHROPIC_FEDERATION_RULE_ID`) takes the
  place of a claude.ai login, and newer provider switches sit beside Bedrock and
  Vertex (`CLAUDE_CODE_USE_FOUNDRY`, `CLAUDE_CODE_USE_ANTHROPIC_AWS`,
  `CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD`, `CLAUDE_CODE_USE_GATEWAY`,
  `CLAUDE_CODE_USE_MANTLE`). `resolveClaudeEnv` (`packages/engine/src/auth.ts`)
  strips every one of them before it sets the mode the operator chose, so a
  variable left in the shell cannot redirect a flight's sign-in or provider.
- `claude --version` (presence and the preflight floor) · `claude doctor` (deeper
  install/config check).

## Headless run — what the live flight uses

`buildClaudeArgs` (`packages/engine/src/adapters/claude-cli.ts`) builds every
firing's argv:

```text
claude --print --model <model> --fallback-model <model> --effort <level>
       --allowedTools <grant> --disallowedTools <deny> --tools <grant>
       --add-dir <target repo>
       --setting-sources project --strict-mcp-config
       --max-turns <n> --max-budget-usd <usd>
       --output-format json | stream-json [--verbose] [--include-partial-messages]
       --settings <flight settings file> [--resume <session id>] [<prompt>]
```

- **`--tools <grant>` is the session's tool set.** `--allowedTools` only
  pre-approves; without `--tools` a firing also carried every other built-in
  (23 on 2.1.345, among them PowerShell, Artifact, PushNotification and
  RemoteTrigger), each definition resent every turn. With it the session holds
  exactly the grant, and the first turn is 15,614 tokens smaller. A tool-less
  call passes `--tools ""` and gets no tool at all. WebFetch is a deferred
  tool: the session's opening tool list leaves it out with or without
  `--tools`, and the agent loads it through ToolSearch, which is in the grant
  (measured on 2.1.353: a session started with the flight's flags, `--tools`
  included, fetched a page with no denial). Agent and Task are one tool,
  listed as Task and called as Agent.
- **Variadic flags.** `--allowedTools`, `--disallowedTools`, `--tools` and
  `--add-dir` each take every following word until the next flag, so a flag must
  always follow them. The prompt goes last, or through stdin when it is long
  (Windows' command-line ceiling; the CLI takes up to 10 MB on stdin).
- **Isolation from the operator's own setup.** The two flags
  `--setting-sources project` and `--strict-mcp-config` keep out the
  operator's user settings, hooks, rules, skills, agents, plugins and MCP
  servers; only the target repo's `.claude/settings.json` and its `CLAUDE.md`
  load (for a repo under the home folder, see below). The `local` source stays out (THREAT-MODEL T16): a
  firing's own Bash can write `.claude/settings.local.json`, and a session
  that loads it runs the `env`, `apiKeyHelper` or hooks it names outside the
  guard. Measured on 2.1.353 in a repo outside the home folder: with
  `project` the repo's settings and `CLAUDE.md` loaded and
  `settings.local.json` did not; with `local` alone `CLAUDE.md` did not
  load, so `project` stays. A flight whose `.claude/` folder or `.mcp.json`
  changes after takeoff, on disk or in a commit, starts no further session,
  never publishes the head and stops (`settings-watch.ts`, THREAT-MODEL T16).
  The spawn env
  (`isolatedCliEnv`) also turns off auto-memory
  (`CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`) and the claude.ai connectors
  (`ENABLE_CLAUDEAI_MCP_SERVERS=false`). The opt-out
  (`isolateOperatorConfig: false`) drops all of this.
  **Under the home folder** the `project` source also loads the operator's own
  `~/.claude` rule files and `AGENTS.md`, because that folder is a parent of the
  project (measured on 2.1.357; not so in a folder outside it). They cost tokens
  (in one try, a session wrote 16,652 tokens to the cache with them and 1,322
  without), but they often hold prohibitions, so a flight follows them unless
  the operator switches them off in the Fly bar (`flight/own-rules.ts`); then
  the flight settings file names them in `claudeMdExcludes`. The project's own
  `CLAUDE.md` and `.claude/rules` loaded either way. Outside the home folder
  they do not load, and the Fly bar says so. The match is by letter case, so
  the home folder is named as the project spells it too, and a project's own
  `claudeMdExcludes` counts for the operator's files as well (both measured). The operator's own
  `permissions.deny` and `permissions.ask` do not load anywhere under these
  flags, so the flight settings file carries them. Measured in print mode, where
  nobody can answer: a denied read and a read to be asked about were both
  refused. The question behind a recommendation needs no
  repository, so it passes `--setting-sources ""` (`loadsProjectSource: false`).
- **The flight settings file** (`buildFlightSettings`, `packages/engine/src/guard.ts`)
  carries the containment guard (`FLIGHT-CONTAINMENT.md`):
  - a `PreToolUse` hook for each guarded family (`Bash|PowerShell`, the file
    tools, `WebFetch`), each with `onFailure: "block"`, so a guard that crashes,
    is missing, or outruns its 20 s timeout denies the call instead of letting
    it run;
  - `disableAllHooks: false`, so a target repo's own settings cannot switch the
    guard off (`--settings` outranks project and local settings; only managed
    settings outrank it);
  - `attribution: { commit: "", pr: "", sessionUrl: false }`, so the CLI adds no
    `Co-Authored-By` trailer to the commits a firing makes (`ATTRIBUTION.md`);
  - `claudeMdExcludes: ["<home>/.claude/**"]` when the operator switched their
    own rule files off and the target is neither the home folder nor inside its
    `.claude` (`operatorMemoryExcludes`);
  - `permissions: { deny, ask }` from the operator's own `settings.json`, never
    `allow`. A flight does not start when that file is there and cannot be read.
    `.claude/settings.local.json` of the project does not load (T16), nor do the
    rules in it. The commit review and the board triage get this file as well.
- **Credentials stay with the CLI.** `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` makes
  the CLI start each Bash command and hook without the Anthropic and
  cloud-provider credentials it signs in with. Other secrets in the
  environment, such as `GITHUB_TOKEN`, still reach those commands
  (`THREAT-MODEL.md` T7).
- **Never `--bare`.** It skips the hooks the settings define (the guard among
  them) and never reads OAuth or the keychain, so a subscription could not fly
  under it.
- **Output.** `--output-format json` → one envelope with `result`,
  `total_cost_usd` (+ per-model breakdown), `num_turns`, `duration_ms`,
  `is_error`, `session_id`, `modelUsage` tokens, read by the engine's
  `parseModelEnvelope`. `stream-json --verbose` (plus
  `--include-partial-messages` when a caller wants live text) gives NDJSON
  events: `system/init` (model/tools/mcp/plugins), `stream_event` (text deltas),
  `system/api_retry` (`error` ∈ authentication_failed, rate_limit, overloaded,
  billing_error, …) — the activity map's live source.
- **Warm sessions.** `--resume <session id>` continues a prior firing's session
  (`docs/epics/0009-warm-sessions.md`). Resume does not restore the containment
  flags, so the argv carries every one of them again. The CLI records the
  system prompt on a conversation's first request and reuses it on every resume
  (`--system-prompt-snapshot`, on by default).
- **Fallback model.** The 2.1.353 CLI takes an ordered, comma-separated list
  and tries the main model again at the start of each turn; AUTOPILOT passes
  one model.

## Open, not adopted (2026-12-21)

- **`--restricted`** (in the 2.1.353 help): removes the code-running built-ins
  and WebFetch unless `--tools` names them, confines the file tools to the
  working directories, refuses `bypassPermissions`, and ignores user, project
  and local settings (managed settings and `--settings` still apply). That
  would close the target-repo-settings route of `THREAT-MODEL.md` T15 at its
  source and back T3's guard with the CLI's own confinement. It would also
  stop loading the target repo's own settings, which flights do today, and it
  lets only a person or the configured permission handler approve writes to
  settings, git and tool-configuration files, which an unattended firing has
  neither of. Not adopted until measured against real firings.

## Implications for AUTOPILOT

1. **Login** can only be brokered through the CLI → the dashboard button launches
   `claude setup-token` + a paste field; there is no pure-web login.
2. **Live flight**: the engine's `ClaudeCliModel` (`claude --print … --output-format json`)
   is the driver on subscription auth; the grant (`--tools` +
   `--allowedTools`) and the guard settings, not a permission mode, decide what
   an unattended firing may do.
3. **Activity map** streams from `stream-json` events — the M4 live-stream source.
4. `api_retry` `error: authentication_failed` is the in-run signal to surface "your
   login expired" mid-flight.
5. **A new CLI release can change this surface.** Re-run the measurements above
   (tool count, guard behavior, trailer, env scrub) before raising
   `MIN_CLAUDE_CODE_VERSION` or adopting a new flag.
