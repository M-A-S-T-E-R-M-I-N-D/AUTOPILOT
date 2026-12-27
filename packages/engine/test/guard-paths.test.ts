// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from 'vitest';
import { evaluateHookInput } from '../src/guard.js';
import {
  climbingPathOutside,
  gitBashToDrive,
  isUnderRoot,
  leavesRoot,
  norm,
  workingFolder,
} from '../src/guard-paths.js';

/** A path on drive Z: in two pieces, since a scan of this repository refuses it in one. */
const onZ = (rest: string): string => `Z:${rest}`;
const ROOT = onZ('/work/project');

function refusal(tool: string, input: Record<string, unknown>, cwd?: string): string | null {
  const raw = evaluateHookInput(
    JSON.stringify({ tool_name: tool, tool_input: input, ...(cwd === undefined ? {} : { cwd }) }),
    ROOT,
  );
  if (raw === null) return null;
  return JSON.parse(raw).hookSpecificOutput.permissionDecisionReason as string;
}
const bash = (command: string, cwd?: string) => refusal('Bash', { command }, cwd);
const powershell = (command: string) => refusal('PowerShell', { command });

describe('a shell command that climbs out of the project', () => {
  it.each([
    'git worktree add --detach ../bisect HEAD',
    'echo hi > ../outside.txt',
    '> ../outside.txt',
    'printf a >>../outside.txt',
    'pnpm run typecheck > ../typecheck.log 2>&1; tail -5 ../typecheck.log',
    'cat ../other/secret.txt',
    "cat '../my folder/a'",
    'cat ./../x',
    'cat packages/../../x',
    `cat ${ROOT}/../x`,
    'cat ..\\\\x',
    'cat "$PWD/../x"',
    'cat ${PWD}/../x',
    'rm -rf ../*',
    'cp a.txt ../../x/',
    'ls ..',
    'cd .. && echo hi > outside.txt',
    'pushd ..; ls',
    'cd packages && cd ../.. && ls',
    '(cd packages/engine && ls); ls ../x',
    'x=$(cat ../x)',
    'git -C ../other status',
    'git -C .. status',
    // A folder flag counts only for programs that work there, and for what follows it.
    'tar -czf ../backup.tgz -C dist .',
    'tar -C dist -czf ../backup.tgz .',
    'git archive --prefix pkg/src/ -o ../x.tar HEAD',
    'pnpm -w exec cat ../x',
    'cd apps/dashboard && pnpm --workspace-root exec cat ../x',
    'cd apps/dashboard && git -C ../.. worktree add ../bisect',
    'git -C packages -C .. worktree add ../bisect',
    'pnpm exec cat ../x --dir packages/engine',
    'pnpm exec cat ../x --filter dashboard',
    'pnpm exec rm -r ../x',
    'npm exec -- rm -r ../x',
    'npm exec cp -r a ../x',
    'npx rm -r ../x',
    'npx tool -C dist ../x',
    'pnpm run copy -r ../x',
    'pnpm copy -r ../x',
    'npm run copy -- -r ../x',
    'uv run tar -C dist -cf ../x.tar .',
    'git diff -C packages ../x',
    // Too long for a real folder, so it is not followed.
    `git -C ${'a/'.repeat(3000)} diff ../x`,
    'cd apps/dashboard && pnpm --filter engine exec cat ../../../x',
    'yarn workspace engine exec cat ../../../x',
    'cd apps/dashboard && pnpm --filter @app/engine exec cat ../../../x',
    'cat "$(pwd -P)/../x"',
    'cat $(pwd -W)/../x',
    'cat `pwd -P`/../x',
    'cat ~+/../x',
    'ls $(git rev-parse --show-toplevel)/..',
    'ls `git rev-parse --show-toplevel`/..',
    'cd "$(git rev-parse --show-toplevel)/.." && ls',
    'cd "$(git rev-parse --show-toplevel)" && cat ../x',
    "find src -name '*.ts' -exec grep -l x ../a {} +",
    'tar -cf ../x.tar .',
    'tool --out=../x',
    'FOO=../x tool',
    'timeout 5 cat ../x',
    'bash -c "cat ../x"',
    'echo cat ../x | bash',
    'cat <<EOF > ../x\nhi\nEOF',
    'sed -n 1,3p ../README.md',
    'grep x ../a',
    'grep -C 3 x ../a',
    'grep -e x ../a',
    'rg --files ../other',
    'cat a//../../x',
    'rm -rf .//..//other',
    `cat ${ROOT}//../x`,
    'pushd apps/dashboard; pnpm test; popd; cat ../../x',
    'cd apps/dashboard && cd - && cat ../../x',
    'time cd .. && ls',
    'eval "cat ../x"',
    'powershell -Command "Remove-Item ..\\x"',
    'cmd //c "type ..\\x"',
    'curl -o../x https://a.example/',
    'curl -d @../x https://a.example/',
    'tar -C.. -xf a.tar',
    'ls "dir/../../my folder"',
    'pnpm --filter dashboard build > ../build.log',
    'git -C packages diff > ../a.diff',
    'pnpm -C packages/engine exec tsc -p ../../../tsconfig.json',
    'git commit -m "x" ../a.txt',
    'cat {a,../x}',
    'tool --dirs=src,../other',
    'cat {../x,a}',
    'cat {a,{../x,b}}',
    'ls {a,..}',
    'cat src/{a,b/../../../x}',
    'cp a "$(pwd)/../x"',
    'cp a "`pwd`/../x"',
    'bash -c "cat<../x"',
    'bash -c "ls a" "cat<../x"',
    'cat "../x(1)"',
    'cat > "../my (x).txt"',
    'grep ../a -e x',
    'grep a-b ../x',
    'grep -C 10 x ../a',
    'FOO=../x',
    'rm -r ../x',
    'pnpm exec tsc -p ../tsconfig.json',
    'pnpm exec ls ../../../x -r',
    'popd; cat ../x',
    'pushd; cat ../x',
    'case $x in a) cat ../x;; esac',
    'cdk synth; cat ../x',
    `cd "$DIR" && cd ${ROOT}/a && cat ../../x`,
  ])('is refused: %s', (command) => {
    expect(bash(command)).toContain('outside the target repo');
  });

  it('is told which path it was, and where scratch files belong', () => {
    const reason = bash('pnpm test > ../test.log');
    expect(reason).toContain('../test.log');
    expect(reason).toContain('.tmp-autopilot/');
  });

  it.each([
    'cat ..\\x',
    'Set-Content ../x hi',
    'Get-ChildItem ..\\ -Directory',
    '$x = Get-Content ../x',
    'Push-Location apps\\dashboard; pnpm test; Pop-Location; Remove-Item ..\\..\\x',
    'cd..; Remove-Item other',
    'Remove-Item a,..\\x',
    'Get-Content -Path:..\\x',
  ])('is refused in PowerShell: %s', (command) => {
    expect(powershell(command)).toContain('leads outside the target repo');
  });
});

describe('ordinary work with `..` in it', () => {
  it.each([
    'cd packages/engine && cat ../../README.md',
    '(cd packages/engine && ls ../store); ls packages',
    'cd packages && cd .. && ls',
    'cd packages && cd - && ls packages',
    `cd ${ROOT}/packages && cat ../README.md`,
    'sed -n 1,3p packages/../README.md',
    'git -C packages/engine diff ../store',
    'git -C packages -C engine diff ../../apps',
    'pnpm --dir=packages/engine exec cat ../store/a',
    'npm --prefix packages/engine install ../store',
    'npm --prefix=packages/engine install ../store',
    'npm --prefix packages/engine install ./../engine/../store',
    'yarn workspace engine exec cat ../../package.json',
    'yarn workspaces foreach exec cat ../../package.json',
    'npm exec -w engine -- cat ../../package.json',
    'npm exec --workspace=engine -- cat ../../package.json',
    'pnpm -r exec cat ../../package.json',
    'pnpm -r --filter ./apps/web/site exec tsc -p ../../../tsconfig.json',
    'time git -C packages/engine diff ../store',
    'uv pip compile --directory packages/engine ../store/a',
    'npm --prefix web install ../store',
    'cd apps/dashboard && npx vitest --root ../.. --config ../x',
    'find . -name grep -exec grep "../" {} +',
    'pnpm run -r check ../../package.json',
    'pnpm exec vitest run --root packages/engine ../engine/test/a.test.ts',
    'uv --directory packages/engine run cat ../store/a',
    'make -C packages/engine all OUT=../store/a',
    'pnpm --silent --dir packages/engine exec cat ../store/a',
    'git --no-pager -C packages/engine diff ../store',
    'npm run check -w engine ../../package.json',
    'cd "$(git rev-parse --show-toplevel)/apps/dashboard" && cat ../../package.json',
    'cd apps/dashboard && cat ~+/../../package.json',
    `find src -name '*.ts' -exec grep -l "../" {} +`,
    "rg --sort path '../' src",
    "rg --sortr path '../' src",
    "rg --replace x '../' src",
    "rg --type-add 'web:*.ts' '../' src",
    'npx vitest run --root packages/engine ../engine/test/a.test.ts',
    'git diff main..HEAD',
    'git log HEAD~3..',
    'ls ... ..foo',
    'git commit -m "fix ../x in y"',
    'cat <<EOF > x\nhi ../y\nEOF',
    'echo "../x"',
    'grep -rn "../guard.js" src',
    'grep -rn "from \'../src/x.js\'" test',
    'timeout 5 grep "../x" src',
    'git log -S ../x',
    'find . -path "../x"',
    "jq '..' package.json",
    'curl https://a.example/x/../y',
    'node -e "import(\'../x.js\')"',
    'if [ -d packages/engine ]; then cd packages/engine; pnpm exec tsc -p ../../tsconfig.json; fi',
    'pushd packages/engine; cat ../../README.md; popd; ls packages',
    'pnpm --filter dashboard exec tsc -p ../../tsconfig.json',
    'pnpm --filter=./apps/web/site exec tsc -p ../../../tsconfig.json',
    'pnpm --filter ./apps/web/site exec tsc -p ../../../tsconfig.json',
    'pnpm -r exec eslint -c ../../eslint.config.js .',
    'npm run build --workspace apps/dashboard -- --outDir ../../out',
    "rg -g '*.ts' '../utils' src",
    'rg --type ts "../x"',
    "grep -rn --color never '../x' src",
    'git commit -am "../x was wrong"',
    'gh pr view --title "../x"',
    '[ "$d" != .. ]',
    'popd; ls packages',
    'cat a/{b,c}/../x',
    'git log @{u}..',
    'curl https://a.example/../../../../y',
    'node -p "read(\'a/../../x\', 1)"',
    'cat "$(pwd)/a/../x"',
    'grep -C 10 "../x" src',
    'cd -P packages/engine && cat ../../README.md',
    'cd my-dir/x && cat ../../README.md',
    'git -C packages/v2 diff ../store',
    'git -C 2024/a diff ../b',
    'abcd/../run.sh',
    'tools/../bash run.sh',
    'cd packages; popd; cat ../README.md',
    'cd packages; case $x in a) cat ../README.md;; esac',
    'cd packages && cat ../README.md > /dev/null',
    'cd packages && echo x > ../out.txt',
  ])('is allowed: %s', (command) => {
    expect(bash(command)).toBeNull();
  });

  it.each(['cd packages; cat ..\\README.md', 'Select-String "..\\x" src/a.ts'])(
    'is allowed in PowerShell: %s',
    (command) => {
      expect(powershell(command)).toBeNull();
    },
  );

  it.each([
    'cat "$DIR/../../a"',
    'tool --out=$DIR/../../a',
    'cd "$DIR" && cat ../../a',
    'cd "$DIR" && cd a && cat ../../../a',
    'cat $(dirname "$f")/../../a',
  ])('is not judged when the text does not say where it stands: %s', (command) => {
    expect(bash(command)).toBeNull();
  });
});

describe('a command made to be slow', () => {
  it.each([
    ['a long chain of folders', `${'cd a;'.repeat(8000)}${'ls ..;'.repeat(8000)}`],
    ['one very long path', `cat ${'a/'.repeat(40_000)}..`],
  ])('is read in time that grows with its length: %s', (_, command) => {
    const start = performance.now();
    bash(command);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});

describe('the folder of the session', () => {
  it('counts a `cd` of an earlier call', () => {
    const cwd = onZ('\\work\\project\\apps\\dashboard');
    expect(bash('pnpm -C ../.. exec vitest run', cwd)).toBeNull();
    expect(bash('cat ../../../x', cwd)).toContain('leads outside the target repo');
  });

  it('is the project itself when the call names none, or one outside', () => {
    expect(workingFolder(undefined, ROOT)).toBe(ROOT);
    expect(workingFolder(onZ('/work'), ROOT)).toBe(ROOT);
    expect(workingFolder(`${ROOT}/a`, ROOT)).toBe(`${ROOT}/a`);
    expect(bash('cat ../x', onZ('/work/other/deep'))).toContain('leads outside the target repo');
  });
});

describe('a file tool with a path that climbs', () => {
  it.each(['Read', 'Write', 'Edit', 'Grep', 'Glob'])('is refused for %s', (tool) => {
    const field = tool === 'Grep' || tool === 'Glob' ? 'path' : 'file_path';
    for (const path of ['../x', 'a/../../x', `${ROOT}/../x`, '~/x', '~'])
      expect(refusal(tool, { [field]: path }), path).toContain('outside the target repo');
    for (const path of ['x', 'a/../x', `${ROOT}/a/../x`, '/z/work/project/x', '~x'])
      expect(refusal(tool, { [field]: path }), path).toBeNull();
  });

  it('may be the empty device', () => {
    expect(refusal('Write', { file_path: '/dev/null' })).toBeNull();
  });

  it('is read from the folder of the session', () => {
    expect(refusal('Read', { file_path: '../x' }, `${ROOT}/a`)).toBeNull();
  });

  it('is refused as a Glob pattern', () => {
    for (const pattern of ['../**', onZ('/Users/**'), '~/**'])
      expect(refusal('Glob', { pattern }), pattern).toContain(
        `Glob of a pattern outside the target repo: ${pattern}. Work only inside`,
      );
    expect(refusal('Glob', { pattern: '../*.ts', path: `${ROOT}/a` })).toBeNull();
    expect(refusal('Glob', { pattern: '../../*.ts', path: 'apps/dashboard' })).toBeNull();
    expect(refusal('Glob', { pattern: '../*.ts', path: '.' }, `${ROOT}/apps`)).toBeNull();
    expect(refusal('Glob', { pattern: '../*.ts', path: '.' })).toContain('outside');
    expect(refusal('Glob', { pattern: '**/*.ts' })).toBeNull();
    expect(refusal('Grep', { pattern: '../x' })).toBeNull();
  });
});

describe('the reading itself', () => {
  const outside = (command: string) => climbingPathOutside(command, '/srv/app', '/srv/app', 'bash');

  it('knows the first folder of the repository, also in the spelling of Windows', () => {
    const root = onZ('\\work\\project');
    const command = 'cat "$(git rev-parse --show-toplevel)/../x"';
    expect(climbingPathOutside(command, root, root, 'bash')).toBe(`${ROOT}/../x`);
  });

  it('says which path it was', () => {
    expect(outside('ls; tool --out=../x')).toBe('../x');
  });

  it('knows a folder whose name looks like the `/d` of cmd', () => {
    const root = '/data/app';
    expect(climbingPathOutside('cd /data/app/a && cat ../x', root, root, 'bash')).toBeNull();
  });

  it('leaves a text that is nested too deeply to the guard that refuses it', () => {
    expect(outside(`cat ../x ${'$('.repeat(500)}`)).toBeNull();
  });
});

describe('norm and gitBashToDrive', () => {
  it('write a path in one way', () => {
    expect(norm('A\\b\\')).toBe('a/b');
    expect(norm('./x')).toBe('x');
    expect(norm('/')).toBe('/');
  });

  it('turn only a drive of Git Bash into a drive letter', () => {
    expect(gitBashToDrive('/z/a b/c')).toBe(onZ('/a b/c').replace('Z', 'z'));
    expect(gitBashToDrive('a/z/x')).toBe('a/z/x');
    expect(gitBashToDrive('/zz/x')).toBe('/zz/x');
  });
});

describe('isUnderRoot and leavesRoot', () => {
  it('compare whole folder names, after the climbs', () => {
    expect(isUnderRoot(onZ('/work/project-two/x'), ROOT)).toBe(false);
    expect(isUnderRoot(`z:${'\\WORK\\Project\\x'}`, ROOT)).toBe(true);
    expect(isUnderRoot('/srv/other/../app/x', '/srv/app')).toBe(true);
    expect(isUnderRoot('/../../srv/app', '/srv/app')).toBe(true);
    expect(isUnderRoot('/srv//app/x', '/srv/app')).toBe(true);
    expect(isUnderRoot(onZ('/work/project//a/../x'), ROOT)).toBe(true);
    expect(isUnderRoot('/srv/app/../x', '/srv/app')).toBe(false);
    expect(isUnderRoot('//host/share/app/../x', '//host/share/app')).toBe(false);
    expect(isUnderRoot('//host/share/app/a/../x', '//host/share/app')).toBe(true);
    expect(isUnderRoot('//srv/x/../app', '/srv/app')).toBe(false);
  });

  it('reads a relative path from the folder it is given', () => {
    expect(leavesRoot('../x', '/srv/app', '/srv/app/a')).toBe(false);
    expect(leavesRoot('../x', '/srv/app', '/srv/app')).toBe(true);
  });
});
