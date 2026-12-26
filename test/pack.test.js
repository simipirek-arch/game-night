// Packed maps (server/pack.js) are the same as the built ones: colliders, heights, ground, walking grids.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { navOf, truckNavOf } from '../server/nav.js';
import { openPacks, packMap, unpackMap, writePacks } from '../server/pack.js';
import { MAPS } from '../shared/defs.js';
import { buildMap } from '../shared/maps/index.js';
import { zoneView } from '../shared/maps/zone.js';
import { rng } from '../shared/rng.js';
import { createWorld } from '../shared/world.js';
import { moveToOpenSpot } from '../server/truck.js';
import { setup } from './fixtures.js';

for (const id of Object.keys(MAPS)) {
  test(`${id}: the packed map equals the built one`, () => {
    const built = buildMap(id), packed = unpackMap(packMap(built, 'v'), 'v'), rand = rng(5), { half } = built;
    assert.deepEqual(packed.colliders, built.colliders.map((c) => ({ ...c, tag: c.tag })));
    for (const k of ['id', 'half', 'waterLevel', 'districts', 'shops', 'burrows', 'spawns', 'truck', 'shop', 'gadgets']) assert.deepEqual(packed[k], JSON.parse(JSON.stringify(built[k])), k);
    built.districts.forEach((_, i) => assert.deepEqual(zoneView(packed, i), JSON.parse(JSON.stringify(zoneView(built, i)))));
    const a = createWorld(built), b = createWorld(packed), same = (x, z) => assert.equal(packed.heightAt(x, z), built.heightAt(x, z), `height at ${x}, ${z}`) || assert.equal(packed.groundType(x, z), built.groundType(x, z), `ground at ${x}, ${z}`);
    assert.equal(b.maxTerrain, a.maxTerrain);
    for (const v of [-half - 5, -half, -101, -100, -99.5, -81, -80, -79.5, 0, 79.5, 80, 81, 99.5, 100, 101, half - 0.3, half, half + 5]) for (let i = 0; i < 300; i++) { const w = (rand() - 0.5) * (2 * half + 6); same(v, w); same(w, v); }
    for (let i = 0; i < 20000; i++) same((rand() - 0.5) * 2 * half, (rand() - 0.5) * 2 * half);
    const place = () => (rand() - 0.5) * 2 * (half - 2);
    for (let i = 0; i < 3000; i++) {
      const x = place(), z = place(), o = [x, built.heightAt(x, z) + 1.5, z], d = [rand() - 0.5, (rand() - 0.5) * 0.3, rand() - 0.5], l = Math.hypot(...d);
      assert.equal(b.groundAt(x, z), a.groundAt(x, z));
      assert.deepEqual(b.raycast(o, d.map((v) => v / l), 80), a.raycast(o, d.map((v) => v / l), 80));
    }
    for (const nav of [navOf, truckNavOf]) {
      const p = nav(a), q = nav(b);
      for (let i = 0; i < 60; i++) { const x = place(), z = place(), to = [x + (rand() - 0.5) * 160, z + (rand() - 0.5) * 160]; assert.deepEqual(q.path(x, z, ...to), p.path(x, z, ...to)); assert.deepEqual(q.standable(x, z), p.standable(x, z)); }
    }
  });
}

test('a truck on a packed map is pulled out of a wall, onto the same road as on the built one', () => {
  const at = [unpackMap(packMap(buildMap('city'), 'v'), 'v'), buildMap('city')].map((map) => {
    const world = createWorld(map), h = setup(2, { map: 'city' }, () => world);
    h.live();
    const c = map.colliders.find((q) => q.t === 'box' && q.max[0] - q.min[0] > 6 && q.max[2] - q.min[2] > 6 && q.max[1] - q.min[1] > 3), t = h.g.truck;
    t.pos = [(c.min[0] + c.max[0]) / 2, c.min[1], (c.min[2] + c.max[2]) / 2];
    moveToOpenSpot(h.g);
    return t.pos;
  });
  assert.deepEqual(at[0], at[1]);
});

test('a pack that is missing, damaged or from other sources is not used', () => {
  const dir = mkdtempSync(join(tmpdir(), 'packs-'));
  try {
    writePacks(dir, ['city'], buildMap);
    const file = join(dir, 'city.bin'), good = readFileSync(file), said = [];
    assert.equal(openPacks(dir).load('city').id, 'city');
    assert.equal(openPacks(dir).ready(['city']), true);
    assert.equal(openPacks(dir).ready(['city', 'bay']), false);
    assert.equal(openPacks(dir, (m) => said.push(m)).load('bay'), null);
    assert.equal(said.length, 0);
    for (const bad of [good.subarray(0, 2), good.subarray(0, 5000), good.subarray(0, good.length - 8), Buffer.from('nonsense nonsense'), packMap(buildMap('city'), 'older')]) {
      writeFileSync(file, bad);
      assert.equal(openPacks(dir, (m) => said.push(m)).load('city'), null);
    }
    assert.equal(said.length, 5);
    assert.equal(openPacks(dir).ready(['city']), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
