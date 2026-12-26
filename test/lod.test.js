// Levels of detail of the character models: few triangles, the same vertices, and parts that can be hidden stay apart.
import test from 'node:test';
import assert from 'node:assert/strict';

const nothing = () => new Proxy({}, { get: (_, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : k === 'measureText' ? () => ({ width: 1 }) : /^create.*Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: nothing, width: 0, height: 0 }) };
const at = '../client/render/models/';
const { hunterModel } = await import(`${at}hunterLook.js`), { animalModel } = await import(`${at}animals.js`), { createTruck } = await import(`${at}truck.js`);
const { BODY_LODS, TRUCK_LODS, levelsOf, lodsReady } = await import(`${at}lod.js`);
await lodsReady;
await new Promise((r) => { setTimeout(r, 0); });

test('every body has two cheaper levels made of its own vertices', () => {
  const models = [hunterModel('#ff8a3d|0'), hunterModel('#ff8a3d|3'), ...['duck', 'rabbit', 'wolf', 'boar', 'bear'].map((s) => animalModel(`${s}||`))];
  for (const m of models) {
    const [near, far] = levelsOf(m, BODY_LODS), full = m.geometry.index.count, count = m.geometry.attributes.position.count;
    assert.ok(near.length / 3 <= BODY_LODS.size[0] && far.length / 3 <= BODY_LODS.size[1], `${near.length / 3} ${far.length / 3}`);
    assert.ok(far.length / 3 > 400 && near.length > far.length && full > near.length * 3);
    assert.ok(near.every((i) => i < count) && far.every((i) => i < count));
  }
});

test('a rigid part of the truck never shares a triangle with another one', () => {
  const truck = createTruck(), { geometry } = truck.mesh, { ranges } = geometry.userData, skin = geometry.attributes.skinIndex.array, index = geometry.index.array;
  assert.equal(ranges.length, 3);
  assert.ok(ranges[1][1] / 3 <= TRUCK_LODS.size[0] && ranges[2][1] / 3 <= TRUCK_LODS.size[1]);
  for (const [from, n] of ranges.slice(1)) for (let i = from; i < from + n; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index[i + k] * 4), rigid = [a, b, c].every((v) => geometry.attributes.skinWeight.array[v] > 250);
    if (rigid) assert.ok(skin[a] === skin[b] && skin[b] === skin[c]);
  }
});

test('the hooks choose a level by distance and leave the geometry whole', () => {
  const { mesh } = createTruck(), { geometry } = mesh, full = geometry.userData.ranges[0][1];
  const camera = (d) => ({ isPerspectiveCamera: true, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, d, 0, 0, 1] }, projectionMatrix: { elements: { 5: 1.303 } } });
  mesh.worldToLocal = (v) => v;
  for (const [d, level] of [[4, 0], [25, 1], [90, 2]]) {
    mesh.onBeforeRender(null, null, camera(d)); assert.equal(geometry.drawRange.count, geometry.userData.ranges[level][1]);
    mesh.onAfterRender(); assert.equal(geometry.drawRange.count, full);
    mesh.onBeforeShadow(null, mesh, camera(d)); assert.ok(geometry.drawRange.count <= geometry.userData.ranges[1][1]);
    mesh.onAfterShadow(); assert.equal(geometry.drawRange.count, full);
  }
});
