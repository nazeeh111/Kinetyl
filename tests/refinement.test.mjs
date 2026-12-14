import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {splitSegment} from '../src/kinetyl/assets/authoring.mjs';
import {compileScene, verifyPlan, SearchBudgetExceeded} from '../src/kinetyl/assets/geometry.mjs';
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
