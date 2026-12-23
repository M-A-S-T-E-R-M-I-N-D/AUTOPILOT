// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkWorkshop, recipesToCheck, recipesToShow } from '../scripts/check.mjs';
import { expectedSeconds, recipeProblems } from '../scripts/lib/recipe.mjs';
import { runCalls, ToolProblem } from '../scripts/lib/suhina.mjs';
import { measureWav, soundProblems, wavBytes } from '../scripts/lib/wav.mjs';

const FAKE = fileURLToPath(new URL('fake-suhina.mjs', import.meta.url));
const FIRST = fileURLToPath(new URL('../../../../recipes/first-beat.json', import.meta.url));

const kick = { name: 'kick.wav', licence: 'Apache-2.0', from: 'this card' };
const RECIPE = {
  title: 'Four on the floor',
  bpm: 120,
  bars: 2,
  ingredients: [kick],
  calls: [
    ['track.add', { kind: 'midi', name: 'Drums' }],
    ['device.addDrumKit', { track: 'Drums' }],
    ['pad.loadSample', { track: 'Drums', device: 0, pad: 36, path: 'kick.wav' }],
    ['clip.create', { track: 'Drums', start: 0, length: 8 }],
    [
      'note.add',
      { track: 'Drums', index: 0, notes: [{ time: 0, length: 0.25, key: 36, velocity: 100 }] },
    ],
  ],
};
const withCall = (...calls) => ({ ...RECIPE, calls: [...RECIPE.calls, ...calls] });

let root;
let log;
const fake =
  (mode) =>
  ({ writeRoot }) =>
    spawn(process.execPath, [FAKE, writeRoot, mode, log], { stdio: 'pipe' });
const write = (name, recipe) => writeFileSync(join(root, 'recipes', name), JSON.stringify(recipe));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'suhina-test-'));
  log = join(root, 'calls.log');
  mkdirSync(join(root, 'recipes'));
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

describe('the check makes the sound afresh and measures it', () => {
  test('a good beat is green, says what it is, and lands in out/', async () => {
    write('beat.json', RECIPE);
    const { ok, lines } = await checkWorkshop(root, fake('good'));
    assert.equal(ok, true, lines.join('\n'));
    assert.match(lines[0], /2 bars, 120 bpm, 4\.0 seconds.*not clipped/);
    assert.match(lines[1], /GPL-3\.0.*kick\.wav \(Apache-2\.0\)/);
    assert.ok(existsSync(join(root, 'out', 'beat.wav')));
    const note = readFileSync(join(root, 'out', 'beat.txt'), 'utf8');
    assert.match(note, /2 bars, 120 bpm[^]*kick\.wav \(Apache-2\.0\)/);
    const calls = readFileSync(log, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.deepEqual(calls[0], ['project_open', { path: 'blank.suhina' }]);
    assert.deepEqual(calls.at(-1)[1].params.range, { start: 0, end: 8 });
  });

  for (const [mode, said] of [
    ['silent', /it is silent/],
    ['clipped', /it is clipped/],
    ['short', /2\.000 s long.*make 4\.000 s/],
    ['nofile', /made no file/],
    ['refuses', /Suhina refused note\.add: no such track/],
  ]) {
    test(`${mode} is red, and leaves nothing in out/`, async () => {
      write('beat.json', RECIPE);
      const { ok, lines } = await checkWorkshop(root, fake(mode));
      assert.equal(ok, false);
      assert.match(lines.join('\n'), said);
      assert.equal(existsSync(join(root, 'out', 'beat.wav')), false);
    });
  }

  test('mostly silent bars are red', async () => {
    write('beat.json', { ...RECIPE, bars: 4 });
    const { lines } = await checkWorkshop(root, fake('halfempty'));
    assert.match(lines.join('\n'), /3 of its 4 bars are silent/);
  });

  test('an old good file in out/ proves nothing', async () => {
    mkdirSync(join(root, 'out'));
    writeFileSync(join(root, 'out', 'beat.wav'), wavBytes([0.5], 48_000));
    write('beat.json', RECIPE);
    assert.equal((await checkWorkshop(root, fake('silent'))).ok, false);
  });

  test('no recipe is red, never "nothing to do"', async () => {
    const { ok, lines } = await checkWorkshop(root, fake('good'));
    assert.equal(ok, false);
    assert.match(lines[0], /nothing was checked/);
  });
});

test('started through a linked folder, the check still checks', () => {
  const link = join(root, 'link');
  symlinkSync(fileURLToPath(new URL('../scripts', import.meta.url)), link, 'junction');
  const { status, stderr } = spawnSync(process.execPath, [join(link, 'check.mjs')], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(status, 1);
  assert.match(stderr, /nothing was checked/);
});

describe('a tool that cannot answer is named as the reason, not the recipe', () => {
  test('missing', async () => {
    write('beat.json', RECIPE);
    const start = () => spawn('no-such-suhina-cli', [], { stdio: 'pipe' });
    const { ok, lines } = await checkWorkshop(root, start);
    assert.equal(ok, false);
    assert.match(lines[0], /not checked: suhina-cli was not found/);
  });

  test('its exit code tells AUTOPILOT not to blame the recipe', () => {
    write('beat.json', RECIPE);
    const script = fileURLToPath(new URL('../scripts/check.mjs', import.meta.url));
    const run = () =>
      spawnSync(process.execPath, [script], {
        cwd: root,
        encoding: 'utf8',
        env: { SystemRoot: process.env.SystemRoot, TEMP: tmpdir(), TMPDIR: tmpdir() },
      }).status;
    assert.equal(run(), 75);
    // A recipe that is wrong in itself stays red, whatever the tool does.
    write('a-bad.json', { ...RECIPE, bpm: 9000 });
    assert.equal(run(), 1);
  });

  test('stopping early, with its last words', async () => {
    write('beat.json', RECIPE);
    const { lines } = await checkWorkshop(root, fake('dies'));
    assert.match(lines[0], /not checked: suhina-cli stopped early\. out of memory/);
  });

  test('taking too long', async () => {
    const child = fake('hangs')({ writeRoot: root });
    await assert.rejects(runCalls(child, [['project_open', {}]], 1500), (error) => {
      assert.ok(error instanceof ToolProblem);
      assert.match(error.message, /did not finish in 1\.5 s/);
      return true;
    });
  });
});

describe('which recipes are proved, and which are shown', () => {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  const commit = (subject) => {
    git('add', '-A');
    git(
      '-c',
      'user.name=T',
      '-c',
      'user.email=t@example.test',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      subject,
    );
  };

  test('a good commit does not carry a bad one through', async () => {
    git('init', '-q');
    write('bad.json', { ...RECIPE, ingredients: [] });
    commit('one');
    write('good.json', RECIPE);
    commit('two');
    assert.deepEqual(recipesToCheck(root), ['recipes/bad.json', 'recipes/good.json']);
    const { ok } = await checkWorkshop(root, fake('good'));
    assert.equal(ok, false);
    assert.equal(existsSync(join(root, 'out', 'bad.wav')), false);
  });

  test('shown: those of the last commit; all of them when it changed none', () => {
    git('init', '-q');
    write('a.json', RECIPE);
    commit('one');
    write('b.json', RECIPE);
    commit('two');
    assert.deepEqual(recipesToShow(root), ['recipes/b.json']);
    write('שיר.json', RECIPE);
    commit('a name in Hebrew');
    assert.deepEqual(recipesToShow(root), ['recipes/שיר.json']);
    rmSync(join(root, 'recipes', 'שיר.json'));
    writeFileSync(join(root, 'notes.md'), 'x');
    commit('three');
    assert.deepEqual(recipesToShow(root), ['recipes/a.json', 'recipes/b.json']);
  });
});

describe('a recipe is data: everything else is refused before Suhina starts', () => {
  const problem = (recipe) => recipeProblems(recipe).join('\n');

  test('the recipe in this starter is allowed, and is 8 bars at 90', () => {
    const first = JSON.parse(readFileSync(FIRST, 'utf8'));
    assert.deepEqual(recipeProblems(first), []);
    assert.equal(expectedSeconds(first).toFixed(3), '21.333');
  });

  test('a sound that is not listed, or has no licence', () => {
    assert.match(problem({ ...RECIPE, ingredients: [] }), /"kick\.wav" is not in "ingredients"/);
    const bare = { ...RECIPE, ingredients: [{ name: 'kick.wav' }] };
    assert.match(problem(bare), /needs both "licence" and "from"/);
    const preset = withCall(['track.add', { stock: 'subtractive/round-bass', name: 'Bass' }]);
    assert.match(problem(preset), /"subtractive\/round-bass" is not in "ingredients"/);
  });

  test('an unknown command, an unknown field, a path, a foreign device', () => {
    assert.match(problem(withCall(['project.export', { path: 'x.wav' }])), /not allowed here/);
    assert.match(problem(withCall(['toString', {}])), /not allowed here/);
    assert.match(problem(withCall(['clip.create', { file: 'x' }])), /may not carry "file"/);
    for (const path of ['../secret.wav', 'C' + ':\\a.wav', '/a.wav', 'kick.wav/..']) {
      assert.match(problem(withCall(['pad.loadSample', { track: 'Drums', path }])), /plain \.wav/);
    }
    assert.match(problem(withCall(['device.add', { track: 'Drums', id: 'vst3:x' }])), /not one of/);
  });

  test('a preset that is a path, a file or no text', async () => {
    for (const stock of ['../../escaped.wav', 'a/../b', 'kick.wav', 5, '']) {
      const recipe = {
        ...withCall(['track.add', { stock, name: 'Bass' }]),
        ingredients: [kick, { name: stock, licence: 'CC0-1.0', from: 'x' }],
      };
      assert.match(problem(recipe), /"stock" must be a preset/, String(stock));
    }
  });

  test('notes that Suhina would play as a bare sine tone', () => {
    const notes = [{ time: 0, length: 1, key: 40, velocity: 90 }];
    const noInstrument = withCall(
      ['track.add', { kind: 'midi', name: 'Lead' }],
      ['note.add', { track: 'Lead', index: 0, notes }],
    );
    assert.match(problem(noInstrument), /"Lead" has notes but no instrument/);
    const emptyPad = withCall(['note.add', { track: 'Drums', index: 0, notes }]);
    assert.match(problem(emptyPad), /plays pad 40, which has no sound/);
  });

  test('a recipe that is no recipe', () => {
    assert.match(problem([]), /one JSON object/);
    assert.match(problem({}), /"title" is missing\n"bpm".*\n"bars"/);
    assert.match(problem({ ...RECIPE, calls: ['x'] }), /call 1: write it as/);
  });

  test('a broken file is named, and the others are still checked', async () => {
    writeFileSync(join(root, 'recipes', 'a.json'), '{');
    write('b.json', RECIPE);
    const { ok, lines } = await checkWorkshop(root, fake('good'));
    assert.equal(ok, false);
    assert.match(lines[0], /a\.json: this recipe cannot be read/);
    assert.match(lines[1], /b\.json: 2 bars/);
  });
});

describe('measuring a WAV file', () => {
  const head = (format, bits, data) => {
    const bytes = Buffer.concat([wavBytes([], 48_000), data]);
    bytes.writeUInt16LE(format, 20);
    bytes.writeUInt16LE(bits, 34);
    bytes.writeUInt32LE(data.length, 40);
    return bytes;
  };

  test('reads 16-bit, 24-bit and float', () => {
    const deep = Buffer.alloc(6);
    deep.writeIntLE(0x7fffff, 0, 3);
    deep.writeIntLE(-0x400000, 3, 3);
    const float = Buffer.alloc(4);
    float.writeFloatLE(-0.25);
    assert.equal(measureWav(wavBytes([0.5], 48_000), 1).peak.toFixed(2), '0.50');
    assert.equal(measureWav(head(1, 24, deep), 1).clipped, 1);
    assert.equal(measureWav(head(3, 32, float), 1).peak, 0.25);
  });

  test('refuses what is not one', () => {
    assert.throws(() => measureWav(Buffer.from('hello'), 1), /not a WAV file/);
    assert.throws(() => measureWav(Buffer.from('RIFF0000WAVE'), 1), /broken/);
    assert.throws(() => measureWav(head(7, 8, Buffer.alloc(4)), 1), /not known here/);
  });

  test('one frame of rounding is forgiven, two are not', () => {
    const sound = { sampleRate: 48_000, seconds: 1, peak: 0.5, clipped: 0, silentBars: 0, bars: 1 };
    assert.deepEqual(soundProblems({ ...sound, frames: 48_001 }, 1), []);
    assert.equal(soundProblems({ ...sound, frames: 48_002 }, 1).length, 1);
  });
});
