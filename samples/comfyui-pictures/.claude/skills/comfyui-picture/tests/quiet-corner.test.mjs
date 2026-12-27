// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/** The one add-on a person can allow: what lets it through, and what does not. */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkWorkshop } from '../scripts/check.mjs';
import { ADD_ON, modelsUsed, recipeProblems, sizeOf } from '../scripts/lib/recipe.mjs';
import { refusalOf } from './comfyui-nodes.mjs';
import { startFake } from './fake-comfyui.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const CHECK = at('../scripts/check.mjs');
const read = (path) => JSON.parse(readFileSync(at(`../../../../${path}`), 'utf8'));
const TITLE = read('with-quiet-corner/project-title.json');
const BOAT = read('recipes/paper-boat.json');

const problem = (recipe, allowed = ADD_ON) => recipeProblems(recipe, allowed).join('\n');
const withInputs = (id, inputs) => {
  const node = TITLE.flow[id];
  const changed = { ...node, inputs: { ...node.inputs, ...inputs } };
  return { ...TITLE, flow: { ...TITLE.flow, [id]: changed } };
};
const withNode = (id, node) => ({ ...TITLE, flow: { ...TITLE.flow, [id]: node } });

describe('without the word of the person', () => {
  test('the recipe is refused with one sentence that says what to do', () => {
    for (const allowed of [undefined, '', 'yes', 'all', 'Quiet-Corner', `${ADD_ON},other`, true]) {
      const said = recipeProblems(TITLE, allowed);
      assert.equal(said.length, 1, String(allowed));
      assert.match(said[0], /only the person can allow it: set COMFYUI_NODES=quiet-corner/);
    }
  });

  test('a fresh copy of this folder has no recipe that needs it', () => {
    for (const name of readdirSync(at('../../../../recipes')))
      assert.equal(problem(read(`recipes/${name}`), ''), '', name);
  });

  test('nothing inside the recipe is that word', () => {
    const asked = { COMFYUI_NODES: ADD_ON, addOn: ADD_ON, allowed: ADD_ON };
    assert.match(problem({ ...TITLE, ...asked, env: asked }, ''), /only the person can allow it/);
  });
});

describe('with it', () => {
  test('the finished recipe is allowed, 1280 x 640, with its three models', () => {
    assert.equal(problem(TITLE), '');
    assert.deepEqual(sizeOf(TITLE), { width: 1280, height: 640, count: 1 });
    assert.equal(modelsUsed(TITLE).length, 3);
  });

  test('a fourth add-on node stays refused, also one with a similar name', () => {
    for (const type of ['RunPython', 'QuietCornerRun', 'quietcornerfindarea', 'LoadImage'])
      assert.match(
        problem(withNode('90', { class_type: type, inputs: {} })),
        new RegExp(`"${type}" is not allowed here`),
      );
  });

  test('its fields are as narrow as all others', () => {
    for (const [id, inputs, said] of [
      ['80', { path: 'x' }, /"path" is not allowed here/],
      ['80', { box_width: '45' }, /"box_width" must be a number/],
      ['81', { target: '1.0' }, /"target" must be "4\.5/],
      ['81', { brand_colours: 'red' }, /"brand_colours" must be empty, or colours/],
      ['82', { text_colour: 'white' }, /"text_colour" must be a colour/],
      ['82', { text_colour: ['99', 0] }, /"text_colour" points to node 99/],
      ['83', { batch_size: 4096 }, /"batch_size" must be from 1 to 4/],
      ['83', { width: 90000 }, /"width" must be from 256 to 2048/],
      ['84', { outline: 'no' }, /"outline" must be true or false/],
      ['84', { color: ['81', 0] }, /"color" must be a colour/],
    ])
      assert.match(problem(withInputs(id, inputs)), said);
    assert.equal(problem(withInputs('81', { brand_colours: '#ffcc00, #003366' })), '');
  });

  test('a title that ComfyUI would draw as empty boxes is refused', () => {
    for (const text of ['שלום', 'Café', 'Привет'])
      assert.match(problem(withInputs('84', { text })), /only the letters A to Z/);
  });
});

describe('a recipe is one picture from a model', () => {
  test('plain nodes alone make none, with a sampler standing unused beside them', () => {
    assert.match(problem(withInputs('9', { images: ['83', 0] })), /must come from a model/);
  });

  test('a flow or a text without an end is refused', () => {
    const copies = Array.from({ length: 40 }, (_, i) => [`x${i}`, TITLE.flow['83']]);
    const long = { ...TITLE, flow: { ...TITLE.flow, ...Object.fromEntries(copies) } };
    assert.match(problem(long), /more than 40 nodes/);
    assert.match(problem(withInputs('74', { text: 'a'.repeat(4001) })), /at most 4000 letters/);
    assert.match(problem(withInputs('84', { text: 'a'.repeat(201) })), /at most 200/);
  });
});

describe('every node of the two recipes fits what the real nodes say', () => {
  test('names, inputs, choices and the kind of every connection', () => {
    for (const { flow } of [TITLE, BOAT]) {
      const sent = structuredClone(flow);
      sent['9'].inputs.filename_prefix = 'x';
      assert.equal(refusalOf(sent, true), null);
    }
  });

  test('the stand-in does refuse a wrong connection', () => {
    const { flow } = withInputs('82', { mask: ['80', 0] });
    const [error] = refusalOf(flow, true).node_errors['82'].errors;
    assert.equal(error.details, 'mask, received_type(BOUNDING_BOX) mismatch input_type(MASK)');
  });
});

describe('the check', () => {
  let root;
  let fakes;
  const fake = async (mode) => {
    const started = await startFake(mode);
    fakes = [...fakes, started];
    return started;
  };
  const made = () => (existsSync(join(root, 'out')) ? readdirSync(join(root, 'out')).sort() : []);

  beforeEach(() => {
    fakes = [];
    root = mkdtempSync(join(tmpdir(), 'comfy-title-'));
    mkdirSync(join(root, 'recipes'));
    writeFileSync(join(root, 'recipes', 'title.json'), JSON.stringify(TITLE));
  });
  afterEach(() => {
    for (const { stop } of fakes) stop();
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });

  test('makes the title, and names the add-on and its licence in the note', async () => {
    const { address } = await fake('good');
    const { ok, lines } = await checkWorkshop(root, { address, addOn: ADD_ON });
    assert.equal(ok, true, lines.join('\n'));
    assert.deepEqual(made(), ['title.png', 'title.txt']);
    const note = readFileSync(join(root, 'out', 'title.txt'), 'utf8');
    assert.match(note, /1280 x 640[^]*Add-on nodes: quiet-corner \(Apache-2\.0\)/);
  });

  test('a ComfyUI without the add-on is the reason, not the recipe', async () => {
    const { address } = await fake('noaddon');
    const { ok, couldJudge, lines } = await checkWorkshop(root, { address, addOn: ADD_ON });
    assert.deepEqual([ok, couldJudge], [false, false]);
    assert.match(lines[0], /does not have a node of this recipe: Node 'QuietCorner\w+' not found/);
  });

  test('reads the word from where it is started, and from no file of the project', async () => {
    const { address, sent } = await fake('good');
    const run = (word) =>
      new Promise((done) => {
        const { COMFYUI_NODES: _own, ...rest } = process.env;
        const env = { ...rest, COMFYUI_URL: address, ...word };
        spawn(process.execPath, [CHECK], { cwd: root, env, stdio: 'ignore' }).on('exit', done);
      });
    writeFileSync(join(root, '.env'), `COMFYUI_NODES=${ADD_ON}\n`);
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ config: { COMFYUI_NODES: ADD_ON }, COMFYUI_NODES: ADD_ON }),
    );
    assert.equal(await run({}), 1);
    assert.equal(sent.length, 0, 'ComfyUI must not hear of it');
    assert.equal(await run({ COMFYUI_NODES: ADD_ON }), 0);
    assert.equal(sent.length, 1);
  });
});
