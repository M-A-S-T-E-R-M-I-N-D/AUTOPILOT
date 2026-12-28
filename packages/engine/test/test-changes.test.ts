// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { addedLines, testChanges, weakerTestsLabel } from '../src/test-changes.js';

/** One file of a diff, with its hunk counts worked out from its lines. */
function file(path: string, lines: readonly string[], deleted = false): string {
  const removed = lines.filter((line) => !line.startsWith('+')).length;
  const added = lines.filter((line) => !line.startsWith('-')).length;
  return [
    `diff --git a/${path} b/${path}`,
    ...(deleted ? ['deleted file mode 100644'] : []),
    'index 1111111..2222222 100644',
    `--- a/${path}`,
    deleted ? '+++ /dev/null' : `+++ b/${path}`,
    `@@ -1,${removed} +1,${added} @@ describe('login')`,
    ...lines,
    '',
  ].join('\n');
}

const labelFor = (diff: string) => weakerTestsLabel(testChanges(diff));

describe('what a commit did to the tests', () => {
  it.each([
    ['a.test.ts', "+  it.skip('works', () => {"],
    ['a.test.ts', "+  it.concurrent.skip('works', () => {"],
    ['a.test.ts', "+describe.only('one', () => {"],
    ['a.test.js', "+  xit('works', () => {"],
    ['tests/test_login.py', '+@pytest.mark.skip(reason="later")'],
    ['test_login.py', '+@unittest.skip("later")'],
    ['pkg/login_test.go', '+\tt.Skip("later")'],
    ['src/LoginTest.java', '+    @Disabled'],
    ['tests/login.rs', '+#[ignore]'],
    ['LoginTests.cs', '+    [Ignore("later")]'],
  ])('%s: warns about a test that is switched off (%s)', (path, line) => {
    expect(labelFor(file(path, [' x', line]))).toBe(`tests (WARN 1 switched off: ${path})`);
  });

  it.each([
    ['a.test.ts', '-    expect(total).toBe(3);'],
    ['a.spec.ts', '-    assert.equal(total, 3);'],
    ['tests/test_sum.py', '-    assert total == 3'],
    ['tests/test_sum.py', '-        self.assertEqual(total, 3)'],
    ['sum_test.go', '-\t\tt.Errorf("got %d", total)'],
    ['tests/sum.rs', '-    assert_eq!(total, 3);'],
    ['spec/sum_spec.rb', '-    expect(total).to eq 3'],
    ['test/sum.js', '-    total.should.equal(3);'],
  ])('%s: warns about a check that is gone (%s)', (path, line) => {
    expect(labelFor(file(path, [' x', line]))).toBe(`tests (WARN 1 fewer check lines: ${path})`);
  });

  it('counts a check that became a comment as gone', () => {
    const diff = file('a.test.ts', ['-  expect(a).toBe(1);', '+  // expect(a).toBe(1);']);
    expect(labelFor(diff)).toBe('tests (WARN 1 fewer check lines: a.test.ts)');
  });

  it('counts the checks of a deleted file', () => {
    const diff = file('test/a.test.ts', ['-expect(a).toBe(1);', '-expect(b).toBe(2);'], true);
    expect(labelFor(diff)).toBe('tests (WARN 2 fewer check lines: test/a.test.ts)');
  });

  it('says both, and names three files at most', () => {
    const lines = ["+it.skip('x', () => {", '-expect(a).toBe(1);'];
    const diff = ['a', 'b', 'c', 'd', 'e'].map((name) => file(`${name}.test.ts`, lines)).join('');
    expect(labelFor(diff)).toBe(
      'tests (WARN 5 switched off, 5 fewer check lines: a.test.ts, b.test.ts, c.test.ts and 2 more)',
    );
  });

  it('is silent when tests move to another file', () => {
    const moved = file('old.test.ts', ['-expect(a).toBe(1);'], true);
    expect(labelFor(moved + file('new.test.ts', ['+expect(a).toBe(1);']))).toBeNull();
  });

  it('is silent when a test is switched on again, and when checks are added', () => {
    const diff = file('a.test.ts', [
      "-it.skip('x', () => {",
      "+it('x', () => {",
      '+expect(a).toBe(1);',
    ]);
    expect(testChanges(diff)).toEqual({ switchedOff: -1, checks: 1, files: [] });
    expect(labelFor(diff)).toBeNull();
  });

  it('leaves conditions alone, such as a test that needs Windows', () => {
    const lines = ["+it.skipIf(onWindows)('x', () => {", '+@pytest.mark.skipif(on_windows)'];
    expect(labelFor(file('a.test.ts', lines))).toBeNull();
  });

  it.each(['src/assert.ts', 'src/contest.ts', 'src/latest/index.ts', 'docs/testing.md'])(
    'looks only at test files, and %s is none',
    (path) => {
      expect(labelFor(file(path, ['-expect(a).toBe(1);', "+it.skip('x')"]))).toBeNull();
    },
  );

  it('takes a removed line that looks like a header for a line', () => {
    const lines = ['--- a/src/other.ts', '-expect(a).toBe(1);', '\\ No newline at end of file'];
    expect(labelFor(file('a.test.ts', lines))).toBe('tests (WARN 1 fewer check lines: a.test.ts)');
  });

  it('reads a hunk of one line and a quoted path', () => {
    const diff = [
      '--- "a/tests/\\303\\251.py"',
      '+++ "b/tests/\\303\\251.py"',
      '@@ -4 +3,0 @@',
      '-    assert ok',
      'diff --git a/x b/x',
    ].join('\n');
    expect(testChanges(diff)).toMatchObject({ checks: -1, files: ['tests/\\303\\251.py'] });
  });

  it('has nothing to say about an empty diff', () => {
    expect(labelFor('')).toBeNull();
  });

  it('reads every hunk of a file, with long counts and far down in it', () => {
    const diff = [
      '--- a/a.test.ts',
      '+++ b/a.test.ts',
      '@@ -120,3 +130,12 @@',
      ' one',
      '-expect(a).toBe(1);',
      ...Array.from({ length: 10 }, (_, i) => `+line ${i}`),
      ' two',
      '@@ -240,12 +260,2 @@',
      ' one',
      ...Array.from({ length: 10 }, () => '-expect(b).toBe(1);'),
      ' two',
      '@@ -300,0 +311 @@',
      "+it.skip('x', () => {",
      '@@ -400 +412,0 @@',
      '-expect(c).toBe(1);',
    ].join('\n');
    expect(testChanges(diff)).toEqual({ switchedOff: 1, checks: -12, files: ['a.test.ts'] });
  });

  it('counts a line that only stands beside the change for nothing', () => {
    const lines = [' expect(a).toBe(1);', '+const b = 2;', " it.skip('x', () => {"];
    expect(testChanges(file('a.test.ts', lines))).toEqual({ switchedOff: 0, checks: 0, files: [] });
  });

  it('reads on after a last line without a line end', () => {
    const none = '\\ No newline at end of file';
    const diff = [
      '--- a/a.test.ts',
      '+++ b/a.test.ts',
      '@@ -9 +9 @@',
      '-expect(a).toBe(1);',
      none,
      '+expect(a).toBe(2);',
      none,
    ].join('\n');
    expect(testChanges(diff)).toEqual({ switchedOff: 0, checks: 0, files: [] });
  });

  it.each([
    ['b/tests/my case.py\t', 'tests/my case.py'],
    ['"b/tests/\\"x\\".py"', 'tests/\\"x\\".py'],
  ])('reads the name git writes as %s', (written, path) => {
    const diff = ['--- /dev/null', `+++ ${written}`, '@@ -0,0 +1 @@', '+@unittest.skip("later")'];
    expect(testChanges(diff.join('\n')).files).toEqual([path]);
  });

  it('names only the files that lost something, and says no more when three are all', () => {
    const lost = ['a', 'b', 'c'].map((name) => file(`${name}.test.ts`, ['-expect(a).toBe(1);']));
    const same = file('same.test.ts', ['-expect(a).toBe(1);', '+expect(a).toBe(2);']);
    expect(labelFor([...lost, same].join(''))).toBe(
      'tests (WARN 3 fewer check lines: a.test.ts, b.test.ts, c.test.ts)',
    );
  });
});

describe('addedLines', () => {
  it('gives the lines a diff adds, without blank ones and remarks', () => {
    const lines = [' before', '-old', '+new', '+', '+   ', '+  // a remark', '+  last', ' after'];
    expect(addedLines(file('src/a.ts', lines))).toEqual(['new', '  last']);
  });
});
