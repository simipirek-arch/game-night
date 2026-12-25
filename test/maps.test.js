import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMap } from '../shared/maps/index.js';
import { createWorld } from '../shared/world.js';
import { HUNTER, MAPS } from '../shared/defs.js';
import { navOf } from '../server/nav.js';

const TRUCK_R = 1.4;
// Places along the roads of each map that the truck has to reach.
const LOOPS = {
  city: [[-60, -60], [0, -60], [60, -60], [60, 0], [60, 60], [0, 60], [-60, 60], [-60, 0], [0, 12], [-8, 40], [-40, -16], [40, -16], [0, -45], [16, -16], [41, 23]],
  jungle: [[62, -6], [66, 50], [36, 60], [2, 60], [-44, 48], [-57, 10], [-50, -40], [-4, -50], [20, -46], [36, 8], [10, 8], [-22, 27], [6, -26]],
  mountains: [[50, 60], [8, 79], [-44, 68], [-44, 34], [26, 27], [-18, 9], [-66, 3], [-66, -14], [-24, -17], [8, -19], [24, -42], [-20, -46], [-58, -59], [0, -70], [46, -66], [56, -30], [57, 10], [-72, 26]],
  dogpark: [[56, -31], [60, -8], [57, 16], [50, 57], [22, 60], [-8, 64], [-57, 50], [-58, 0], [-62, -24], [-24, -56], [4, -52], [0, -34], [0, 0], [0, 12], [6, 46], [-36, 2], [40, 3]],
  bay: [[57, -35], [62, -12], [44, 18], [4, 9], [-26, -8.4], [-58, -12], [-65, -44], [-38, -58], [-24, -58], [16, -55], [14, -36], [-64, 17], [-40, 18], [66, 26], [66, 44]],
};
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x, z) => x * 1000 + z;

/** Pushes a standing hunter in place; returns how far the world moved it. */
function displaced(world, x, y, z) {
  const [dx, dz] = world.collideCircle(x, z, HUNTER.radius, y + 0.56, y + HUNTER.height);
  return Math.hypot(dx, dz);
}

/** Flood on a 1 m grid over ground level cells. can(x, y, z) says if the body fits, climb is the largest rise per metre. */
function flood(map, world, from, can, climb) {
  const start = [Math.round(from.x), Math.round(from.z)];
  const seen = new Map([[key(...start), map.heightAt(...start)]]);
  const queue = [start];
  while (queue.length) {
    const [x, z] = queue.pop();
    const y = seen.get(key(x, z));
    for (const [dx, dz] of NEIGHBOURS) {
      const nx = x + dx, nz = z + dz;
      if (Math.abs(nx) >= map.half - 1 || Math.abs(nz) >= map.half - 1 || seen.has(key(nx, nz))) continue;
      const ny = world.groundAt(nx, nz, y + climb);
      if (Math.abs(ny - y) > climb || !can(nx, ny, nz)) continue;
      seen.set(key(nx, nz), ny);
      queue.push([nx, nz]);
    }
  }
  return seen;
}
const reached = (seen, x, z, r = 1) => {
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (seen.has(key(Math.round(x) + i, Math.round(z) + j))) return true;
  return false;
};

for (const id of Object.keys(MAPS)) {
  const map = buildMap(id);
  const world = createWorld(map);
  const { hunters, animals, wildlife } = map.spawns;

  test(`${id}: basic shape`, () => {
    assert.equal(map.id, id);
    assert.ok(map.colliders.length < (map.districts ? 12000 : 900), `${map.colliders.length} colliders`);
    assert.ok(hunters.length >= 8 && animals.length >= 16 && wildlife.length >= 20);
    for (const c of map.colliders) {
      if (c.t === 'cyl') assert.ok(c.y1 > c.y0 && c.r > 0, JSON.stringify(c));
      else for (let i = 0; i < 3; i++) assert.ok(c.max[i] > c.min[i], JSON.stringify(c));
    }
    for (const p of map.props) assert.ok([p.x, p.y, p.z].every(Number.isFinite), JSON.stringify(p));
  });

  test(`${id}: spawns are free and on the ground`, () => {
    for (const s of [...hunters, ...animals, ...wildlife]) {
      const at = `${s.x},${s.z}`;
      assert.ok(Math.abs(s.x) < map.half - 1 && Math.abs(s.z) < map.half - 1, `${at} outside`);
      const y = map.heightAt(s.x, s.z);
      assert.ok(Math.abs(world.groundAt(s.x, s.z, y + 2.5) - y) < 0.05, `${at} something above the ground`);
      assert.ok(displaced(world, s.x, y, s.z) < 0.01, `${at} inside a collider`);
      if (map.waterLevel !== null) assert.ok(y > map.waterLevel, `${at} in water`);
    }
  });

  test(`${id}: hunters start far from the animals`, () => {
    for (const h of hunters) for (const a of animals) assert.ok(Math.hypot(h.x - a.x, h.z - a.z) > 45, `${h.x},${h.z} - ${a.x},${a.z}`);
  });

  test(`${id}: hunters start with the shop in view`, () => {
    for (const h of hunters) {
      const dx = map.shop.x - h.x, dz = map.shop.z - h.z;
      assert.ok((-Math.sin(h.yaw) * dx - Math.cos(h.yaw) * dz) / Math.hypot(dx, dz) > 0.9, `${h.x},${h.z}`);
    }
  });

  test(`${id}: shop and truck spawn are clear`, () => {
    const { shop, truck } = map;
    for (let a = 0; a < 6.28; a += 0.3) for (let r = 0; r <= shop.r; r += 1) {
      const x = shop.x + Math.cos(a) * r, z = shop.z + Math.sin(a) * r;
      assert.ok(Math.abs(world.groundAt(x, z) - map.heightAt(x, z)) < 0.01, `collider in the sell zone at ${x},${z}`);
    }
    const y = map.heightAt(truck.x, truck.z);
    assert.equal(world.collideCircle(truck.x, truck.z, 2.9, y + 0.1, y + 3)[2], false);
  });

  test(`${id}: every spawn is reachable on foot`, () => {
    const seen = flood(map, world, hunters[0], (x, y, z) => displaced(world, x, y, z) < 0.3, 1);
    for (const s of [...hunters, ...animals, ...wildlife, map.shop, map.truck]) assert.ok(reached(seen, s.x, s.z), `${s.x},${s.z} unreachable`);
  });

  test(`${id}: the truck can drive the main loop and back to the shop`, () => {
    const can = (x, y, z) => { const [dx, dz] = world.collideCircle(x, z, TRUCK_R, y + 0.5, y + 2.2); return Math.hypot(dx, dz) < 0.05; };
    const seen = flood(map, world, map.truck, can, 0.6);
    assert.ok(reached(seen, map.shop.x, map.shop.z, 0), 'shop');
    const loop = LOOPS[id];
    assert.ok(loop, 'no loop to check');
    for (const [x, z] of loop) assert.ok(reached(seen, x, z), `${x},${z} not drivable`);
  });

  test(`${id}: bots find the way to the shop and to the animals`, () => {
    const nav = navOf(world);
    for (const s of [...animals, ...wildlife]) for (const [a, b] of [[hunters[0], s], [s, map.shop]]) {
      // Long ways are found in several searches, as in the game
      let at = [a.x, a.z];
      for (let i = 0; i < 8 && Math.hypot(at[0] - b.x, at[1] - b.z) > 3; i++) at = nav.path(...at, b.x, b.z).at(-1);
      assert.ok(Math.hypot(at[0] - b.x, at[1] - b.z) <= 3, `from ${a.x},${a.z} to ${b.x},${b.z} only as far as ${at}`);
    }
  });

  test(`${id}: deterministic`, () => {
    const again = buildMap(id);
    assert.deepEqual(again.colliders, map.colliders);
    assert.deepEqual(again.props, map.props);
    for (let i = 0; i < 200; i++) { const x = Math.sin(i) * map.half, z = Math.cos(i * 1.7) * map.half; assert.equal(again.heightAt(x, z), map.heightAt(x, z)); assert.equal(again.groundType(x, z), map.groundType(x, z)); }
  });
}
