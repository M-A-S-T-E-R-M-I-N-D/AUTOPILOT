// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { checkWorkshop, recipesToCheck, recipesToShow } from '../scripts/check.mjs';
import { findComfyUi, ToolProblem } from '../scripts/lib/comfyui.mjs';
import { measurePng, pictureProblems, pngBytes, withoutTexts } from '../scripts/lib/png.mjs';
import { flowFor, modelsUsed, recipeProblems, sizeOf } from '../scripts/lib/recipe.mjs';
import { startFake } from './fake-comfyui.mjs';

const FIRST = fileURLToPath(new URL('../../../../recipes/paper-boat.json', import.meta.url));
const CHECK = fileURLToPath(new URL('../scripts/check.mjs', import.meta.url));

const MODEL = 'any-model.safetensors';
const node = (class_type, inputs) => ({ class_type, inputs });
/** The ordinary flow of a model that comes as one file. */
const FLOW = {
  1: node('CheckpointLoaderSimple', { ckpt_name: MODEL }),
  2: node('CLIPTextEncode', { text: 'a red kite', clip: ['1', 1] }),
  3: node('CLIPTextEncode', { text: 'blurry', clip: ['1', 1] }),
  4: node('EmptyLatentImage', { width: 320, height: 256, batch_size: 1 }),
  5: node('KSampler', {
    model: ['1', 0],
    positive: ['2', 0],
    negative: ['3', 0],
    latent_image: ['4', 0],
    seed: 7,
    steps: 20,
    cfg: 7.5,
    sampler_name: 'euler',
    scheduler: 'normal',
    denoise: 1,
  }),
  6: node('VAEDecode', { samples: ['5', 0], vae: ['1', 2] }),
  7: node('SaveImage', { images: ['6', 0] }),
};
const RECIPE = {
  title: 'A kite',
  ingredients: [{ name: MODEL, licence: 'Apache-2.0', from: 'a test' }],
  flow: FLOW,
};
const withInputs = (id, inputs) => ({
  ...RECIPE,
  flow: { ...FLOW, [id]: node(FLOW[id].class_type, { ...FLOW[id].inputs, ...inputs }) },
});
const withNode = (id, added) => ({ ...RECIPE, flow: { ...FLOW, [id]: added } });

let root;
let fakes;
const write = (name, recipe) => writeFileSync(join(root, 'recipes', name), JSON.stringify(recipe));
const fake = async (mode) => {
  const started = await startFake(mode);
  fakes.push(started);
  return started;
};
const check = async (mode, waitMs) => {
  const { address, sent } = await fake(mode);
  return { ...(await checkWorkshop(root, { address, waitMs })), sent };
};
const made = () => (existsSync(join(root, 'out')) ? readdirSync(join(root, 'out')).sort() : []);

beforeEach(() => {
  fakes = [];
  root = mkdtempSync(join(tmpdir(), 'comfy-test-'));
  mkdirSync(join(root, 'recipes'));
});
afterEach(() => {
  for (const { stop } of fakes) stop();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

describe('the check makes the picture afresh and measures it', () => {
  test('a good picture is green, says what it is, and lands in out/ without its words', async () => {
    write('kite.json', RECIPE);
    const { ok, lines, sent } = await check('good');
    assert.equal(ok, true, lines.join('\n'));
    assert.match(lines[0], /1 picture, 320 x 256, not empty/);
    assert.match(lines[1], /GPL-3\.0.*any-model\.safetensors \(Apache-2\.0\)/);
    assert.deepEqual(made(), ['kite.png', 'kite.txt']);
    assert.match(readFileSync(join(root, 'out', 'kite.txt'), 'utf8'), /320 x 256[^]*Apache-2\.0/);
    const picture = readFileSync(join(root, 'out', 'kite.png'));
    assert.equal(picture.includes('the words of the person'), false);
    assert.equal(measurePng(picture).width, 320);
    assert.match(sent[0].prompt[7].inputs.filename_prefix, /^autopilot\/[0-9a-f]{8}$/);
  });

  test('a series gives one file and one note for each picture', async () => {
    write('kite.json', withInputs(4, { batch_size: 3 }));
    const { ok, lines } = await check('good');
    assert.equal(ok, true, lines.join('\n'));
    assert.equal(made().join(), 'kite-2.png,kite-2.txt,kite-3.png,kite-3.txt,kite.png,kite.txt');
  });

  for (const [mode, said] of [
    ['black', /it is empty/],
    ['small', /it is 160 x 256, not 320 x 256/],
    ['nofile', /asked for 1, and 0 came back/],
    ['fails', /could not make it\. KSampler: bad shape/],
    ['refuses', /refused the flow: Return type mismatch: vae/],
  ]) {
    test(`${mode} is red, and leaves nothing in out/`, async () => {
      write('kite.json', RECIPE);
      const { ok, couldJudge, lines } = await check(mode);
      assert.equal(ok, false);
      assert.equal(couldJudge, true);
      assert.match(lines.join('\n'), said);
      assert.deepEqual(made(), []);
    });
  }

  test('an old good file in out/ proves nothing', async () => {
    mkdirSync(join(root, 'out'));
    writeFileSync(join(root, 'out', 'kite.png'), 'x');
    write('kite.json', RECIPE);
    assert.equal((await check('black')).ok, false);
  });

  test('no recipe is red, never "nothing to do"', async () => {
    const { ok, lines } = await check('good');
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
  for (const [mode, said] of [
    ['other', /ComfyUI does not answer at/],
    ['dies', /ComfyUI stopped answering/],
    ['nomodel', /does not have this model: unet_name: 'a\.safetensors'/],
    ['memory', /ran out of memory/],
    ['stopped', /somebody stopped ComfyUI/],
  ]) {
    test(mode, async () => {
      write('kite.json', RECIPE);
      const { ok, couldJudge, lines } = await check(mode);
      assert.equal(ok, false);
      assert.equal(couldJudge, false);
      assert.match(lines[0], said);
    });
  }

  test('taking too long', async () => {
    write('kite.json', RECIPE);
    const { couldJudge, lines } = await check('hangs', 300);
    assert.equal(couldJudge, false);
    assert.match(lines[0], /not done in time/);
  });

  test('its exit code tells AUTOPILOT not to blame the recipe', async () => {
    write('kite.json', RECIPE);
    const run = (address) =>
      new Promise((done) => {
        const env = { ...process.env, COMFYUI_URL: address };
        spawn(process.execPath, [CHECK], { cwd: root, env, stdio: 'ignore' }).on('exit', done);
      });
    const { address, stop } = await fake('good');
    assert.equal(await run(address), 0);
    stop();
    assert.equal(await run(address), 75);
    // A recipe that is wrong in itself stays red, whatever the tool does.
    write('a-bad.json', { ...RECIPE, ingredients: [] });
    assert.equal(await run(address), 1);
  });

  test('an address on another computer is never spoken to', async () => {
    for (const address of [
      'http://example.test:8188',
      'http://127.0.0.1.example.test',
      'https://127.0.0.1:8188',
      'file:///x',
      'nonsense',
    ]) {
      await assert.rejects(findComfyUi(address), (error) => {
        assert.ok(error instanceof ToolProblem);
        assert.match(error.message, /must be an http address on this computer/);
        return true;
      });
    }
  });
});

describe('which recipes are proved, and which are shown', () => {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  const who = [
    '-c',
    'user.name=T',
    '-c',
    'user.email=t@example.test',
    '-c',
    'commit.gpgsign=false',
  ];
  const commit = (subject) => {
    git('add', '-A');
    git(...who, 'commit', '-qm', subject);
  };

  test('a good commit does not carry a bad one through', async () => {
    git('init', '-q');
    write('bad.json', { ...RECIPE, ingredients: [] });
    commit('one');
    write('good.json', RECIPE);
    commit('two');
    assert.deepEqual(recipesToCheck(root), ['recipes/bad.json', 'recipes/good.json']);
    assert.deepEqual(recipesToShow(root), ['recipes/good.json']);
    assert.equal((await check('good')).ok, false);
    assert.deepEqual(made(), ['good.png', 'good.txt']);
  });
});

describe('a recipe is data: everything else is refused before ComfyUI hears of it', () => {
  const problem = (recipe) => recipeProblems(recipe).join('\n');

  test('the recipe in this starter is allowed, and so is the ordinary flow', () => {
    const first = JSON.parse(readFileSync(FIRST, 'utf8'));
    assert.deepEqual(recipeProblems(first), []);
    assert.deepEqual(sizeOf(first), { width: 1216, height: 832, count: 1 });
    assert.equal(modelsUsed(first).length, 3);
    assert.deepEqual(recipeProblems(RECIPE), []);
  });

  test('an add-on node, an unknown field, a missing field', () => {
    assert.match(
      problem(withNode(8, node('RunPython', { code: 'x' }))),
      /"RunPython" is not allowed/,
    );
    assert.match(problem(withNode(8, node('toString', {}))), /"toString" is not allowed/);
    assert.match(problem(withInputs(7, { filename_prefix: '../x' })), /"filename_prefix" is not/);
    assert.match(problem(withInputs(6, { constructor: 1 })), /"constructor" is not allowed/);
    assert.match(
      problem(withNode(6, node('VAEDecode', { samples: ['5', 0] }))),
      /"vae" is missing/,
    );
  });

  test('a model that is a path out, or a kind of file that can carry a program', () => {
    for (const name of [
      '../x.safetensors',
      '/x.safetensors',
      'C' + ':\\x.safetensors',
      'x.ckpt',
      5,
    ]) {
      assert.match(problem(withInputs(1, { ckpt_name: name })), /\.safetensors file/, String(name));
    }
    assert.match(
      problem(withInputs(1, { ckpt_name: 'sub\\x.safetensors' })),
      /is not in "ingredients"/,
    );
  });

  test('a model that is not listed, or has no licence', () => {
    assert.match(problem({ ...RECIPE, ingredients: [] }), /is not in "ingredients"/);
    assert.match(problem({ ...RECIPE, ingredients: [{ name: MODEL }] }), /needs both "licence"/);
  });

  test('sizes, links and words that are not what they should be', () => {
    assert.match(problem(withInputs(4, { width: 9000 })), /"width" must be from 256 to 2048/);
    assert.match(problem(withInputs(4, { width: 330 })), /steps of 16/);
    assert.match(problem(withInputs(4, { batch_size: 1.5 })), /whole number/);
    assert.match(problem(withInputs(5, { steps: '20' })), /"steps" must be a whole number/);
    assert.match(problem(withInputs(5, { sampler_name: 5 })), /one plain word/);
    assert.match(problem(withInputs(6, { vae: ['99', 0] })), /points to node 99/);
    assert.match(problem(withNode(8, FLOW[7])), /exactly one SaveImage/);
    assert.match(problem(withNode(8, FLOW[4])), /exactly one node that sets the size/);
  });

  test('a recipe that is no recipe', () => {
    assert.match(problem([]), /one JSON object/);
    assert.match(problem({}), /"title" is missing\n"ingredients".*\n"flow"/);
    assert.match(problem({ ...RECIPE, flow: { 1: 'x' } }), /node 1: it needs "class_type"/);
  });

  test('sending a flow changes nothing in the recipe', () => {
    const before = JSON.stringify(RECIPE);
    assert.equal(flowFor(RECIPE, 'p')[7].inputs.filename_prefix, 'p');
    assert.equal(JSON.stringify(RECIPE), before);
  });
});

describe('measuring a PNG file', () => {
  const colourful = (x, y) => [(x * 5) % 256, (y * 7) % 256, (x * y) % 256];

  test('undoes all five row filters', () => {
    // The same six points in five rows, each row written with another filter.
    const [w, h] = [6, 5];
    const raw = Array.from({ length: h }, (_, y) =>
      Array.from({ length: w }, (_x, x) => colourful(x * 9, y * 9)).flat(),
    );
    const taken = [
      () => 0,
      (a) => a,
      (_a, b) => b,
      (a, b) => (a + b) >> 1,
      (a, b, c) => [a, b, c].sort((p, q) => Math.abs(a + b - c - p) - Math.abs(a + b - c - q))[0],
    ];
    const rows = raw.map((row, y) => [
      y,
      ...row.map((value, i) => {
        const [a, b, c] = [row[i - 3], raw[y - 1]?.[i], raw[y - 1]?.[i - 3]].map((v) => v ?? 0);
        return (value - taken[y](a, b, c)) & 255;
      }),
    ]);
    const plain = pngBytes(w, h, (x, y) => raw[y].slice(x * 3, x * 3 + 3));
    assert.deepEqual(measurePng(repacked(plain, rows.flat())), measurePng(plain));
  });

  /** `png` with other row data. The sum at a chunk's end is not read here. */
  function repacked(png, rows) {
    const data = deflateSync(Buffer.from(rows));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const [head, tail] = [png.subarray(0, 33), png.subarray(-12)];
    return Buffer.concat([head, length, Buffer.from('IDAT'), data, Buffer.alloc(4), tail]);
  }

  test('refuses what is not one, is cut off, or lies about its size', () => {
    const good = pngBytes(16, 16, colourful);
    assert.throws(() => measurePng(Buffer.from('hello, this is text')), /not a PNG/);
    assert.throws(() => measurePng(good.subarray(0, -20)), /cut off/);
    assert.throws(() => measurePng(repacked(good, [0, 1, 2])), /cut off/);
    assert.throws(() => measurePng(repacked(good, Array(5000).fill(0))), /cannot be read/);
    const huge = Buffer.from(good);
    huge.writeUInt32BE(1_000_000, 16);
    assert.throws(() => measurePng(huge), /the picture is 1000000 x 16/);
  });

  test('takes the hidden texts out and leaves the picture as it was', () => {
    const plain = pngBytes(16, 16, colourful);
    const wordy = pngBytes(16, 16, colourful, { prompt: 'secret words', workflow: '{}' });
    assert.notDeepEqual(wordy, plain);
    assert.deepEqual(withoutTexts(wordy), plain);
  });

  test('one colour is empty, a soft picture is not', () => {
    const size = { width: 64, height: 64 };
    const of = (colourAt) => pictureProblems(measurePng(pngBytes(64, 64, colourAt)), size);
    assert.match(of(() => [128, 128, 128]).join(), /empty/);
    assert.deepEqual(
      of((x, y) => [100 + (x >> 1), 100 + (y >> 1), 120]),
      [],
    );
  });
});
