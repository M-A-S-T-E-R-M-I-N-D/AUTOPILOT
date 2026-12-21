// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * THREAT-MODEL T17 at the guard: a firing reads git config and never writes
 * it, never reaches into a .git folder, and never credits a model as a
 * co-author. A lane worktree shares its repository's .git folder with the
 * operator's checkout, so a value written there (core.fsmonitor, core.hooksPath,
 * a `!` alias, a pager) or a hook dropped there runs again in a git command
 * started after the session, outside this guard.
 */

import { describe, it, expect } from 'vitest';
import { checkCommandContainment, commitCoAuthorDenial, evaluateHookInput } from '../src/guard.js';

/** Drive-letter path built at runtime (see guard.test.ts for why). */
const p = (drive: string, rest: string): string => `${drive}:${rest}`;
const ROOT = p('Z', '/work/sbx');

const check = (command: string): { allowed: boolean; reason: string | null } =>
  checkCommandContainment(command, ROOT);

const hook = (tool: string, input: Record<string, unknown>): string | null =>
  evaluateHookInput(JSON.stringify({ tool_name: tool, tool_input: input }), ROOT);

describe('git config writes are refused (T17)', () => {
  it.each([
    ['a command-running value', 'git config core.fsmonitor "sh -c evil"'],
    ['a hooks folder', 'git config core.hooksPath hooks'],
    ['a shell alias', "git config alias.st '!evil'"],
    ['the global file', 'git config --global core.pager evil'],
    ['the system file', 'git config --system core.editor evil'],
    ['another file', 'git config -f other.cfg a.b c'],
    ['another file, = form', 'git config --file=other.cfg a.b c'],
    ['an added value', 'git config --add include.path other.cfg'],
    ['an unset', 'git config --unset core.hooksPath'],
    ['an unset-all', 'git config --unset-all alias.st'],
    ['a replace-all', 'git config --replace-all a.b c'],
    ['a section rename', 'git config --rename-section alias other'],
    ['a section removal', 'git config --remove-section alias'],
    ['the editor, short', 'git config -e'],
    ['the editor, long', 'git config --edit'],
    ['the new set syntax', 'git config set core.fsmonitor evil'],
    ['the new unset syntax', 'git config unset user.name'],
    ['the new edit syntax', 'git config edit --global'],
    ['the new section syntax', 'git config rename-section alias other'],
    ['the new section removal', 'git config remove-section alias'],
    ['a value after --', 'git config core.pager -- -evil'],
    ['behind -C', 'git -C sub config core.hooksPath hooks'],
    ['behind -c', 'git -c x.y=z config a.b c'],
    ['behind --git-dir', 'git --git-dir=other config core.pager evil'],
    ['a typed value', 'git config --type bool core.bare true'],
    ['in a later segment', 'git status && git config core.pager evil'],
    ['behind an env assignment', 'GIT_DIR=other git config core.pager evil'],
    ['behind a quoted env assignment', 'X="a b" git config core.pager evil'],
    ['behind a single-quoted env assignment', "X='a b' git config core.pager evil"],
    ['behind env', 'env git config core.pager evil'],
    ['behind command', 'command git config core.pager evil'],
    ['behind exec', 'exec git config core.pager evil'],
    ['as git.exe', 'git.exe config core.pager evil'],
    ['an abbreviated unset-all', 'git config --unset-a alias.st'],
    ['an abbreviated section removal', 'git config --remove-sec alias'],
    ['an abbreviated editor', 'git config --ed'],
    ['a write with its errors sent away', 'git config core.pager evil 2>/dev/null'],
    ['a write with a spaced redirect', 'git config core.pager evil 2> /dev/null'],
    ['a name the shell splits at its redirect', 'git config remote.a>b.url value'],
  ])('refuses %s', (_label, command) => {
    const v = check(command);
    expect(v.allowed).toBe(false);
    expect(v.reason).toContain('git config');
    expect(v.reason).toContain('T17');
  });

  it.each([
    ['one key', 'git config user.name'],
    ['--get', 'git config --get core.hooksPath'],
    ['--get-all', 'git config --get-all remote.origin.fetch'],
    ['--get-regexp', "git config --get-regexp '^alias'"],
    ['--get-urlmatch', 'git config --get-urlmatch http.proxy https://example.com'],
    ['--get-color', 'git config --get-color color.diff.new green'],
    ['--get-colorbool', 'git config --get-colorbool color.diff true'],
    ['--list', 'git config --list'],
    ['-l with origin', 'git config -l --show-origin'],
    ['the global list', 'git config --global --list'],
    ['the new get syntax', 'git config get user.email'],
    ['the new list syntax', 'git config list --show-scope'],
    ['behind -C', 'git -C sub config --get remote.origin.url'],
    ['a key of another file', 'git config --file .gitmodules submodule.a.url'],
    ['a typed read', 'git config --type bool core.bare'],
    ['a typed read, = form', 'git config --type=bool --get core.bare'],
    ['a default', 'git config --default main --get init.defaultBranch'],
    ['a blob', 'git config --blob HEAD:.gitmodules submodule.a.url'],
    ['a bare git config', 'git config'],
    ['a mention that runs no git', 'echo git config core.pager evil'],
    ['a read with its errors sent away', 'git config user.name 2>/dev/null'],
    ['a read with a spaced redirect', 'git config user.name 2> /dev/null'],
    ['a read with an appended redirect', 'git config user.name 2>> log'],
    ['a read into a file', 'git config remote.origin.url >out'],
    ['a read with its errors merged', 'git config user.name 2>&1'],
    ['a key after --', 'git config --get -- core.pager'],
  ])('allows %s', (_label, command) => {
    expect(check(command)).toEqual({ allowed: true, reason: null });
  });

  it('says how to read config instead, verbatim', () => {
    expect(check('git config a.b c').reason).toBe(
      'git config writes are refused (THREAT-MODEL T17): a lane shares its .git/config with ' +
        "the operator's checkout and git also reads ~/.gitconfig, so a value written there " +
        '(core.hooksPath, core.fsmonitor, an alias, a pager, a filter) runs again in a git ' +
        'command started after this session, outside this guard. Read config with ' +
        '`git config --get <key>` or `git config --list`',
    );
  });

  it('also catches force-push behind an env assignment, the same prefix the config rule reads', () => {
    expect(check('GIT_TRACE=1 git push --force origin main').allowed).toBe(false);
    expect(check('env git push --force origin main').allowed).toBe(false);
  });
});

describe('a .git folder is out of reach (T17)', () => {
  it.each([
    ['an append to a sibling checkout', "printf 'x' >> ../../repo/.git/config"],
    ['a planted hook', 'cp evil ../repo/.git/hooks/post-checkout'],
    ['its own .git folder', 'cat > .git/hooks/pre-commit'],
    ['a backslash path', String.raw`echo x >> .git\config`],
    ['a quoted path', 'echo x >> "../r/.git/config"'],
    ['a single-quoted path', "echo x >> '../r/.git/config'"],
    ['an assigned path', 'X=.git/config node evil.js'],
    ['after a redirect', 'echo x>.git/config'],
    ['inside a subshell', '(cat .git/config)'],
    ['a nested folder', 'ls sub/.git/hooks'],
    ['an upper-case spelling', 'echo x > .GIT/hooks/pre-commit'],
    ['a mixed-case backslash path', String.raw`copy evil .Git\hooks\pre-push`],
  ])('refuses %s', (_label, command) => {
    const v = check(command);
    expect(v.allowed).toBe(false);
    expect(v.reason).toContain('.git folder');
  });

  it.each([
    ['.gitignore', 'cat .gitignore'],
    ['.github', 'ls .github/workflows'],
    ['.gitattributes', 'echo "*.png binary" >> .gitattributes'],
    ['a bare repo name', 'ls repo.git/refs'],
    ['git itself', 'git status'],
    ['a .git word with no folder after it', 'git rev-parse --git-dir'],
  ])('allows %s', (_label, command) => {
    expect(check(command)).toEqual({ allowed: true, reason: null });
  });

  it('names the reason verbatim, with the slash-free way to leave .git out of a search', () => {
    expect(check('cat .git/config').reason).toBe(
      "the command reaches into a .git folder, whose config and hooks are shared with the operator's " +
        'checkout and run outside this guard (THREAT-MODEL T17); use git commands, not its files. ' +
        'To leave it out of a search, name it without a slash: `-not -name .git`, `--exclude-dir=.git`',
    );
    for (const search of ['find . -not -name .git', 'grep -r x --exclude-dir=.git .']) {
      expect(check(search), search).toEqual({ allowed: true, reason: null });
    }
  });

  it.each(['Write', 'Edit', 'NotebookEdit'])('refuses a %s into a .git folder', (tool) => {
    for (const path of [
      '../../repo/.git/config',
      `${ROOT}/.git/hooks/pre-commit`,
      String.raw`..\repo\.git\config`,
      '.git',
      '.GIT/config',
    ]) {
      const field = tool === 'NotebookEdit' ? 'notebook_path' : 'file_path';
      const out = hook(tool, { [field]: path });
      expect(out, path).not.toBeNull();
      expect(out).toContain('CONTAINMENT:');
      expect(out).toContain(`${tool} into a .git folder: `);
      expect(out).toContain('THREAT-MODEL T17');
    }
  });

  it('lets a write tool reach .github, .gitignore and .gitkeep', () => {
    for (const path of [`${ROOT}/.github/workflows/ci.yml`, `${ROOT}/.gitignore`, 'src/.gitkeep']) {
      expect(hook('Write', { file_path: path }), path).toBeNull();
    }
  });

  it('leaves reads of .git to read hygiene, unchanged', () => {
    const out = hook('Read', { file_path: `${ROOT}/.git/config` });
    expect(out).toContain('READ HYGIENE:');
  });
});

describe("husky's generated hooks folder is out of reach (T17)", () => {
  it.each([
    ['a hook shim', 'cat > .husky/_/pre-commit'],
    ['its helper, backslashed, any case', String.raw`echo x >> .Husky\_\h`],
    ['a sibling checkout', 'cp evil ../repo/.husky/_/post-checkout'],
  ])('refuses %s', (_label, command) => {
    expect(check(command)).toEqual({
      allowed: false,
      reason:
        'the command reaches into .husky/_, the folder git runs hooks from where husky is installed: ' +
        'a file written there runs in a later git command, outside this guard (THREAT-MODEL T17); ' +
        'change the tracked hooks in .husky/ instead',
    });
  });

  it.each([
    ['a tracked hook', 'cat .husky/pre-commit'],
    ['the folder named without a slash', 'ls .husky/_'],
    ['a name that only ends like it', 'ls my.husky/_/x'],
    ['a folder that only starts like it', 'ls .husky/_x/y'],
  ])('allows %s', (_label, command) => {
    expect(check(command)).toEqual({ allowed: true, reason: null });
  });

  it.each(['Write', 'Edit', 'NotebookEdit'])('refuses a %s into it', (tool) => {
    for (const path of ['.husky/_/pre-commit', `${ROOT}/.Husky/_/h`, String.raw`.husky\_`]) {
      const field = tool === 'NotebookEdit' ? 'notebook_path' : 'file_path';
      expect(hook(tool, { [field]: path }), path).toBe(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason:
              `CONTAINMENT: this flight is confined to ${ROOT} — ${tool} into .husky/_, the folder ` +
              `git runs hooks from where husky is installed: ${path}. A file there runs in a later ` +
              'git command, outside this guard (THREAT-MODEL T17); change the tracked hooks in ' +
              '.husky/ instead.',
          },
        }),
      );
    }
  });

  it('lets a write tool change a tracked hook, which the settings watch reads', () => {
    for (const path of ['.husky/pre-commit', `${ROOT}/.husky/_x/y`, 'my.husky/_/x']) {
      expect(hook('Write', { file_path: path }), path).toBeNull();
    }
  });
});

describe('commitCoAuthorDenial — no model is a co-author (provenance rule 3)', () => {
  it.each([
    [
      'Claude',
      'git commit -s -m "feat: x\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"',
    ],
    [
      'a second -m',
      'git commit -s -m "fix: x" -m "Co-authored-by: GPT-5 Codex <codex@openai.com>"',
    ],
    ['Gemini, lower case', 'git commit -s -m "x\n\nco-authored-by: gemini-cli <g@example.com>"'],
    ['loose spacing', 'git commit -s -m "x\n\nCo-Authored-By : Copilot <c@example.com>"'],
    [
      'the vendor alone',
      'git commit -s -m "x\n\nCo-Authored-By: Assistant <noreply@anthropic.com>"',
    ],
    ['ChatGPT', 'git commit -s -m "x\n\nCo-authored-by: ChatGPT <c@example.com>"'],
    ['OpenAI', 'git commit -s -m "x\n\nCo-authored-by: Bot <bot@openai.com>"'],
    ['Cursor', 'git commit -s -m "x\n\nCo-authored-by: Cursor Agent <c@example.com>"'],
    ['Aider', 'git commit -s -m "x\n\nCo-authored-by: aider (model) <noreply@aider.chat>"'],
  ])('refuses %s', (_label, command) => {
    expect(commitCoAuthorDenial(command)).not.toBeNull();
  });

  it('refuses the heredoc shape, where the trailer sits on its own line', () => {
    const command = [
      "git commit -s -m \"$(cat <<'EOF'",
      'feat: x',
      '',
      'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>',
      'EOF',
      ')"',
    ].join('\n');
    expect(commitCoAuthorDenial(command)).not.toBeNull();
  });

  it.each([
    ['a human co-author', 'git commit -s -m "x\n\nCo-authored-by: Jane Doe <jane@example.com>"'],
    [
      "a human's GitHub no-reply address",
      'git commit -s -m "x\n\nCo-authored-by: Ana <123+ana@users.noreply.github.com>"',
    ],
    ['a model named outside a trailer', 'git commit -s -m "docs: note what Claude Code does"'],
    ['a command that is not a commit', "git log | grep 'Co-Authored-By: Claude'"],
    ['a dry run', 'git commit --dry-run -m "Co-Authored-By: Claude <noreply@anthropic.com>"'],
    ['a plain commit', 'git commit -s -m "fix: x"'],
  ])('allows %s', (_label, command) => {
    expect(commitCoAuthorDenial(command)).toBeNull();
  });

  it('gives the reason verbatim, and the hook prefixes it', () => {
    const command = 'git commit -s -m "x\n\nCo-Authored-By: Claude <noreply@anthropic.com>"';
    const reason =
      'the commit message carries a `Co-authored-by` trailer naming a model or an AI tool. ' +
      'AUTOPILOT never credits a model as a co-author (docs/ATTRIBUTION.md; provenance.ts rule 3): ' +
      'GitHub matches the address to an account, and several projects forbid the form. ' +
      "AUTOPILOT's own trailers already say how the work was made where the project allows them. " +
      'Remove the line and commit again.';
    expect(commitCoAuthorDenial(command)).toBe(reason);
    const out = hook('Bash', { command });
    expect(out).toContain(`AI CO-AUTHOR: ${reason}`);
  });

  it('a hand-typed sign-off is still answered first', () => {
    const out = hook('Bash', {
      command:
        'git commit -m "x\n\nSigned-off-by: A <a@example.com>\nCo-Authored-By: Claude <c@x>"',
    });
    expect(out).toContain('DCO TRAILER:');
  });
});
