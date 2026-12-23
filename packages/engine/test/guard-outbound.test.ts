// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { outboundDenial } from '../src/guard-outbound.js';
import { evaluateHookInput } from '../src/guard.js';

const refused = (command: string) => outboundDenial(command) !== null;

describe('a firing cannot push', () => {
  it.each([
    'git push',
    'git push origin autopilot/flight',
    'git push -u origin HEAD:refs/heads/x',
    'git push --dry-run',
    'git -C packages/engine push',
    'git -c http.proxy=x --no-pager push origin main',
    'git --git-dir=.git --work-tree . push',
    'GIT_TRACE=1 git push',
    'git.exe push',
    'GIT push',
    'git add -A && git commit -m "x" && git push',
    'git fetch; git push 2>&1 | tail -3',
    'true & git push',
    'pnpm test\ngit push',
    'git \\\n  push origin',
    'g\\it push',
    '"git" push',
    "git 'push'",
    'OUT=$(git push 2>&1)',
    'echo "$(git push)"',
    'git commit -m "explains `git push` here"',
    '(cd packages && git push)',
    'if git push; then echo ok; fi',
    'for r in a b; do git push $r; done',
    '! git push',
    'timeout 60 git push',
    'env -u X git push',
    'nohup git push &',
    'echo origin | xargs -n 1 git push',
    'bash -c "git push"',
    "bash -lc 'cd x && git push'",
    'sh -c "bash -c \'git push\'"',
    'cmd /c git push',
    'cmd.exe /c "git push"',
    'powershell -NoProfile -Command "git push"',
    'pwsh -c git push',
    'eval "git push"',
    'powershell -exec bypass -c "git push"',
    `& "${'C:'}/Program Files/Git/cmd/git.exe" push`,
    "bash <<'EOF'\ngit push\nEOF",
    'git send-pack origin',
    'git subtree push --prefix=docs origin gh-pages',
    'git lfs push origin main',
    'git svn dcommit',
    'git send-email 0001.patch',
    "git submodule foreach --recursive 'git push'",
    'git submodule foreach git push',
    'git -c alias.p=push p',
    // `<<` that opens no heredoc, and heredocs closed in an unusual way
    'n=$((1 << 3))\ngit push',
    'echo $((1<<20)) && ls\ngit push origin main',
    '((x = 1<<4))\ngit push',
    "x=$(cat <<EOF\nit's\nEOF)\ngit push",
    "x=$(cat <<-EOF\n\tit's\n\tEOF)\ngit push",
    // other ways to start a command
    'cmd //c "git push"',
    'bash <<< "git push"',
    'echo "git push" | bash',
    "printf '%s\\n' 'git push' | sh",
    'coproc git push',
    'function f { git push; }; f',
    'setsid git push',
    'find . -maxdepth 0 -exec git push \\;',
    'xargs -I {} git -C {} push',
    'git -C ${DIR} push',
    'git rebase -x "git push" HEAD~1',
    'git rebase --exec="git push" HEAD~1',
    'git bisect run git push',
    'git --attr-source HEAD push',
    'echo "git push" | timeout 5 bash',
    'busybox sh -c "git push"',
    'powershell "git push"',
    'pwsh -com "git push"',
    'trap "git push" EXIT',
  ])('refuses: %s', (command) => {
    expect(refused(command)).toBe(true);
  });

  it.each([
    'git status',
    'git stash push -m "wip"',
    'git fetch origin',
    'git pull --ff-only',
    'git log --grep push',
    'git commit -m "docs: say that git push is refused"',
    "git commit -m 'never `git push` from here'",
    'git commit -m "$(cat <<\'EOF\'\ndocs: a firing cannot send\n\ngit push is refused now.\nEOF\n)"',
    "cat > NOTES.md <<'EOF'\ngit push\nEOF",
    'grep -rn "git push" packages',
    'rg "gh pr create" docs',
    'echo "a; git push"',
    'echo git push',
    '# git push',
    'node push.js',
    'git',
    '',
    "echo 'unclosed",
    'git submodule foreach git status',
    'bash scripts/push.sh',
    'bash -c',
    'git show stash@{0} && git log HEAD@{1}',
    'cp src/{a,b}.ts out',
    'find . -name git -newer push',
    'git rebase -x "pnpm test" main',
    'git bisect run pnpm test',
    'grep -rn "git push" docs | grep -v sh',
    'rg -l "gh pr create" | grep -v cmd',
    'git log --oneline --grep "git push" | grep -i bash',
    'powershell -File scripts/push.ps1',
    'echo "git push" | grep push',
    'cat <<< "git push"',
    "git commit -m \"$(cat <<'EOF'\nit's said: git push is refused\nEOF)\"",
    'echo $((1 << 3)) "git push"',
  ])('lets through: %s', (command) => {
    expect(outboundDenial(command)).toBeNull();
  });
});

describe('a firing cannot push from PowerShell either', () => {
  it.each([
    '$out = git push origin HEAD 2>&1',
    '$out=git push',
    '$env:X = 1; git push',
    'git status; if ($?) {git push}',
    'if ($LASTEXITCODE -eq 0) { git push } else {git status}',
    '1..1 | ForEach-Object {git push}',
    '1..1|%{git push}',
    'try{git push}catch{}',
    "Start-Process git -ArgumentList 'push','origin'",
    'iex "git push"',
    '"git push" | Invoke-Expression',
    `& ${'C:'}\\Git\\cmd\\git.exe push`,
    '[string]$out = git push',
    'Write-Output "done`n"; git push',
    'Write-Host "ok`t$x"; git push origin HEAD',
    'git `\n  push origin HEAD',
    'cd "src\\"; git push',
    'git commit -m @"\n$(git push)\n"@',
    "git commit -m @'\nit's in\n'@; git push",
    'bash -c "git push"',
  ])('refuses: %s', (command) => {
    expect(outboundDenial(command, 'powershell')).not.toBeNull();
  });

  it.each([
    '$log = git log --grep push',
    'if ($?) { git status }',
    "git commit -m @'\nfix: the guard\n\nIt's now refused:\ngit push\n'@",
    'git commit -m @"\nIt can\'t `git push` now\n"@',
    "@'\n'@ | Out-File a.txt",
    'Write-Output "git push"',
    'Get-Content src\\push.ps1',
  ])('lets through: %s', (command) => {
    expect(outboundDenial(command, 'powershell')).toBeNull();
  });
});

describe('a firing may read GitHub with gh, and never write to it', () => {
  it.each([
    'gh pr create --fill',
    'gh pr comment 5 --body hi',
    'gh pr merge 5',
    'gh pr review 5 --approve',
    'gh pr edit 5 --title x',
    'gh issue create -t a -b b',
    'gh issue comment 5 -b hi',
    'gh issue close 5',
    'gh -R owner/repo issue comment 5 -b hi',
    'gh --repo=owner/repo pr create',
    'gh.exe pr create',
    'gh release create v1',
    'gh repo fork',
    'gh repo delete x --yes',
    'gh gist create secrets.txt',
    'gh run rerun 5',
    'gh workflow run ci.yml',
    'gh auth token',
    'gh auth login',
    'gh secret set X',
    'gh label create x',
    'gh browse',
    'gh some-extension do-it',
    'gh api -X POST repos/o/r/issues',
    'gh api -XPATCH repos/o/r/issues/5',
    'gh api --method=DELETE repos/o/r/labels/x',
    'gh api repos/o/r/issues -f title=x',
    'gh api repos/o/r/issues -Fbody=@x.md',
    'gh api repos/o/r/issues --field title=x',
    'gh api repos/o/r/issues --input body.json',
    "gh api graphql -f query='mutation { addStar(input:{}) { clientMutationId } }'",
    'gh api graphql -F query=@query.graphql',
    'gh api graphql --input q.json',
    'gh pr create --title --help',
    'gh toString; gh pr create',
    'gh constructor x',
    'gh api repos/o/r/issues -iXPOST',
    'gh api -XGET repos/o/r/issues -X POST',
    'gh api repos/o/r/issues -if title=x',
    'gh api graphql -f "query=$Q"',
    'gh api graphql -f "query=${Q}"',
    '$url = gh pr create --fill',
    'cd x && gh pr create --fill',
    'bash -c "gh pr create --fill"',
  ])('refuses: %s', (command) => {
    expect(refused(command)).toBe(true);
  });

  it.each([
    'gh pr view 5 --json title',
    'gh pr list',
    'gh pr diff 5',
    'gh pr checks 5',
    'gh -R owner/repo issue view 5 --comments',
    'gh issue list --label "good first issue"',
    'gh run view 5 --log-failed',
    'gh release list',
    'gh repo view',
    'gh search issues push',
    'gh api repos/o/r/issues/5',
    'gh api -X GET search/issues -f q=x',
    'gh api --method get repos/o/r',
    "gh api graphql -f query='query { viewer { login } }'",
    "gh api graphql -F owner=o -f query='query($owner: String!) { user(login: $owner) { id } }'",
    'gh auth status',
    'gh --version',
    'gh',
    'gh pr create --help',
    'gh help pr',
  ])('lets through: %s', (command) => {
    expect(outboundDenial(command)).toBeNull();
  });
});

describe('the refusal itself', () => {
  const call = (tool: string, command: string) =>
    evaluateHookInput(JSON.stringify({ tool_name: tool, tool_input: { command } }), '/repo');

  it.each(['Bash', 'PowerShell'])('reaches the agent through the %s hook', (tool) => {
    const decision = JSON.parse(call(tool, 'git push') ?? '{}');
    expect(decision.hookSpecificOutput.permissionDecision).toBe('deny');
    expect(decision.hookSpecificOutput.permissionDecisionReason).toMatch(/^OUTBOUND: .*`git push`/);
  });

  it('names the gh command and says what to do instead', () => {
    const reason = outboundDenial('gh pr create --fill --body "secret"') ?? '';
    expect(reason).toContain('`gh pr create`');
    expect(reason).toMatch(/commit the work/i);
    expect(reason).not.toContain('secret');
  });

  it('keeps the sharper reason for a force-push', () => {
    expect(call('Bash', 'git push --force')).toContain('additive git only');
  });

  it('reads each tool in its own language', () => {
    // A backtick runs a command in bash and escapes a letter in PowerShell.
    expect(call('Bash', 'echo "`git push`"')).toContain('OUTBOUND');
    expect(call('PowerShell', 'echo "`git push`"')).toBeNull();
    expect(call('PowerShell', 'echo "a`"; git push')).toBeNull();
    expect(call('PowerShell', 'echo "a``"; git push')).toContain('OUTBOUND');
  });

  it('reads a very long command in reasonable time', () => {
    const start = performance.now();
    for (const piece of [
      '"$(',
      '`',
      "'",
      '\\',
      'A="" ',
      "<<'E' ",
      '(',
      'env ',
      'bash -c ',
      '-c ',
      '<<a\n',
      '{',
      '${',
      'echo a | bash\n',
      "bash <<< 'a'\n",
    ]) {
      outboundDenial(piece.repeat(20_000));
      outboundDenial(piece.repeat(20_000), 'powershell');
    }
    outboundDenial(`C:${'\\'.repeat(200_000)}`, 'powershell');
    outboundDenial(`gh api graphql ${'-f query=a '.repeat(20_000)}`);
    outboundDenial("@'\n".repeat(20_000), 'powershell');
    expect(refused(`bash <<E\n${':\n'.repeat(130_000)}E\ngit push`)).toBe(true);
    // About a second alone, five under coverage on a busy computer. A pattern
    // that goes back and forth over the text would need minutes.
    expect(performance.now() - start).toBeLessThan(20_000);
  }, 60_000);
});
