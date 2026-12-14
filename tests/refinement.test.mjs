import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createPathDraft, splitSegment} from '../src/kinetyl/assets/authoring.mjs';
import {compileScene, verifyPlan, normalizeScene, SearchBudgetExceeded} from '../src/kinetyl/assets/geometry.mjs';
import {parseDocument, serializeDocument} from '../src/kinetyl/assets/studio.mjs';

test('the public studio uses the same modules, style and controls as a fresh export', () => {
  for (const name of ['index.html', 'authoring.mjs', 'geometry.mjs', 'polynomial.mjs', 'studio.css', 'studio.mjs']) {
    const installed = readFileSync(new URL(`../src/kinetyl/assets/${name}`, import.meta.url));
    assert.deepEqual(readFileSync(new URL(`../docs/${name}`, import.meta.url)), installed);
  }
});

test('compact downloads respect the UTF-8 import boundary, including any final newline', () => {
  const input = {text: 'λ'.repeat(50)}, bytes = new TextEncoder().encode(JSON.stringify(input)).length;
  assert.match(serializeDocument(input), /\n$/);
  assert.deepEqual(parseDocument(serializeDocument(input, bytes), bytes), input);
  assert.throws(() => serializeDocument(input, bytes - 1), /import limit/);
});

test('15 segments on each shipped arch preserve every cubic and compile within the original budget', async () => {
  const source = JSON.parse(readFileSync(new URL('../examples/curved-crossing.scene.json', import.meta.url)));
  let edited = source;
  for (let node = 0; node < source.nodes.length; node++) {
    for (const count of [1, 2, 4, 7]) {
      for (let index = count - 1; index >= 0; index--) edited = splitSegment(edited, node, index);
    }
  }
  assert.throws(() => splitSegment(edited, 0, 0), /16 keyframes/);
  await assert.rejects(compileScene(edited, {workBudget: 100}), SearchBudgetExceeded);
  const [original, compiled] = await Promise.all([compileScene(source), compileScene(edited)]);
  assert.notEqual(compiled.input_sha256, original.input_sha256);
  assert.deepEqual(compiled.layout.offsets, original.layout.offsets);
  assert.equal(compiled.layout.camera_scale, original.layout.camera_scale);
  assert((await verifyPlan(compiled)).valid);
  const script = `
import sys, json
from fractions import Fraction as F
from kinetyl import compile_scene, verify_plan, core
source, plan = json.load(sys.stdin)
assert verify_plan(plan)['valid']
class Meter(core._Budget):
    def __init__(self, limit):
        super().__init__(limit)
        Meter.latest = self
core._Budget = Meter
assert compile_scene(plan['scene']) == plan
print(250000 - Meter.latest.remaining)

def value(node, segment, t):
    a, b = node['keyframes'][segment:segment+2]
    c = list(map(F, node['controls'][segment]))
    u = (t - F(a[0])) / (F(b[0]) - F(a[0]))
    return [F(a[j+1])*(1-u)**3 + 3*c[j]*u*(1-u)**2
            + 3*c[j+2]*u**2*(1-u) + F(b[j+1])*u**3 for j in (0,1)]

for old, new in zip(source['nodes'], plan['scene']['nodes']):
    assert len(old['controls']) == 1 and len(new['controls']) == 15
    for i, (a,b) in enumerate(zip(new['keyframes'], new['keyframes'][1:])):
        # Two cubics equal at four distinct rational times agree identically.
        for j in range(4):
            t = F(a[0]) + (F(b[0])-F(a[0]))*F(j,3)
            assert value(new,i,t) == value(old,0,t)
`;
  const result = spawnSync('python3', ['-c', script], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: {...process.env, PYTHONPATH: 'src'},
    input: JSON.stringify([original.scene, compiled]), encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(Number(result.stdout) <= 250000);
  console.log(`15 segments per track, ${result.stdout.trim()} counted units including verification`);
});

test('a split exceeding the 4 MiB source cap leaves the exact draft and history intact', () => {
  const source = JSON.parse(readFileSync(new URL('../examples/curved-crossing.scene.json', import.meta.url)));
  source.nodes.length = 1;
  const scene = normalizeScene(source), node = scene.nodes[0];
  const size = value => Buffer.byteLength(JSON.stringify(value));
  const v = '1' + '0'.repeat(67) + '1/1' + '0'.repeat(70);
  const cmd = ['C',v,v,v,v,v,v];
  const contour = [['M','0','0'],['Z']];
  node.envelope.glyph_paths = [contour];
  const max = 4 * 1024 * 1024;
  const count = Math.floor((max-size(scene)) / (size(cmd)+1));
  contour.splice(1, 0, ...Array(count).fill(cmd));
  while (max - size(scene) > 230) contour.splice(1, 0, ['L',v,'0']);
  node.text += 'x'.repeat(max - size(scene));
  const saved = serializeDocument(scene);
  assert.equal(Buffer.byteLength(saved), max);
  const draft = createPathDraft(parseDocument(saved));
  assert.throws(() => draft.split(0,0), /4 MiB JSON import limit/);
  assert.equal(draft.canUndo, false);
  assert.equal(draft.canRedo, false);
  assert.equal(serializeDocument(draft.get()), saved);
});

test('the Python and browser budgets cover the same cubic inequalities', async () => {
  const example = JSON.parse(readFileSync(new URL('../examples/curved-crossing.scene.json', import.meta.url)));
  const fixed = structuredClone(example);
  Object.assign(fixed, {duration:'15', margin:'1/100', camera_scales:['1','9/10','1/10']});
  Object.assign(fixed.export, {width:1000,height:400});
  fixed.nodes = Array.from({length:8}, (_, i) => {
    const [x,y] = i < 7 ? [String(2*i - 7),'-2'] : ['1/4','3'];
    return {
      id:`n${i}`, text:`n${i}`, color:'#ABCDEF', radius:'1/50', font_size:28,
      keyframes:Array.from({length:16}, (_, t) => [String(t),x,y]),
      controls:Array.from({length:15}, () => [x,y,x,y]),
      envelope:{width:i < 7 ? '9/100' : '199/10', height:'9/100',
        measurement:{engine:'declared',font:'test',version:'1'}, glyph_paths:[]},
    };
  });
  const result = spawnSync('python3', ['-c', `
import json, sys
from kinetyl import core
class Meter(core._Budget):
    def __init__(self, limit):
        super().__init__(limit)
        Meter.latest = self
core._Budget = Meter
for scene in json.load(sys.stdin):
    plan = core.compile_scene(scene)
    print(json.dumps([250000 - Meter.latest.remaining, plan]))
`], {cwd:fileURLToPath(new URL('..',import.meta.url)), env:{...process.env,PYTHONPATH:'src'},
    input: JSON.stringify([fixed, example]), encoding:'utf8'});
  assert.equal(result.status, 0, result.stderr);
  const answers = result.stdout.trim().split('\n').map(line => JSON.parse(line));
  for (const [cost, plan] of answers) {
    assert.deepEqual(await compileScene(plan.scene, {workBudget:cost}), plan);
    await assert.rejects(compileScene(plan.scene, {workBudget:cost-1}), SearchBudgetExceeded);
  }
  assert.equal(answers[0][1].layout.camera_scale, '1/10');
  assert(answers[1][0] <= 19000);
});
