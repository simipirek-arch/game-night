// The building blocks of big maps (shared/maps/kit.js, town.js) on a map made for the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKit, heightGrid } from '../shared/maps/kit.js';
import { createTown } from '../shared/maps/town.js';
import { createWorld } from '../shared/world.js';
import { HUNTER } from '../shared/defs.js';
import { navOf } from '../server/nav.js';

function sample(fill, height = () => 0) {
  const k = createKit({ half: 256, seed: 5, baseType: 'snow' }), heightAt = heightGrid(256, height, { core: 80, step: 2 });
  k.setHeight(heightAt);
  const t = createTown(k);
  fill(t, k);
  const map = { id: 'x', half: 256, heightAt, groundType: k.groundType, waterLevel: null, colliders: k.colliders, props: k.props, ...t.finish('x', { hunters: [], animals: [], wildlife: [] }) };
  return { map, k, t, world: createWorld(map) };
}
/** Walks from a to b at 5 m/s; returns the last position. */
function walk(world, points) {
  const p = [points[0][0], world.groundAt(...points[0], 1), points[0][1]], v = [0, 0, 0];
  for (const [x, z] of points.slice(1)) for (let i = 0; i < 400; i++) {
    const dx = x - p[0], dz = z - p[2], l = Math.hypot(dx, dz);
    if (l < 0.25) break;
    v[0] = dx / l * 5; v[2] = dz / l * 5; v[1] -= HUNTER.gravity / 30;
    world.moveCapsule(p, v, 1 / 30, HUNTER);
  }
  return p;
}

test('terrain of two grids has no crack on the seam', () => {
  const at = heightGrid(256, (x, z) => Math.sin(x / 5) * 3 + Math.cos(z / 7) * 2, { core: 80, step: 2 });
  for (let i = -80; i <= 80; i += 0.37) for (const s of [-80, 80]) for (const [a, b] of [[[s - 1e-4, i], [s + 1e-4, i]], [[i, s - 1e-4], [i, s + 1e-4]]]) assert.ok(Math.abs(at(...a) - at(...b)) < 0.01, `${a}`);
  assert.ok(at.max > 4 && at.max < 5.01);
});

test('ground types: half a metre in the core, a metre outside, none lost', () => {
  const { map } = sample((t, k) => { k.rect(-100, -4, 100, 4, 'asphalt'); k.path([[0, -200], [60, -100]], 5, 'dirt'); });
  for (const [x, z, type] of [[-99, 0, 'asphalt'], [79.9, 3.9, 'asphalt'], [81, 3.9, 'asphalt'], [101, 0, 'snow'], [0, -200, 'dirt'], [30, -150, 'dirt'], [30, -140, 'snow'], [255, 255, 'snow']]) assert.equal(map.groundType(x, z), type, `${x},${z}`);
});

test('doors, passages and shops let people through, walls do not', () => {
  const { world, map } = sample((t) => {
    t.shell(20, -150, 36, -138, { doors: [['n', 28], ['s', 30], ['w', -144]], inside: 'hall' });
    t.row(-40, -150, 'x', [8, 10, 8], 10, { front: 'n', colors: [1, 2], passage: 1 });
    t.district('a', 'A', 100, -150, 90, { x: 100, z: -100, q: 1 });
  });
  const nav = navOf(world), way = (a, b) => nav.path(...a, ...b).at(-1);
  for (const [a, b] of [[[28, -160], [30, -144]], [[30, -144], [30, -130]], [[-27, -156], [-27, -134]], [[-36, -156], [-36, -134]]]) assert.deepEqual(way(a, b), b);
  assert.ok(nav.path(28, -160, 30, -144).length <= 3, 'straight through the door');
  assert.ok(world.blocked([25.3, 1.7, -152], [25.3, 0.5, -140]), 'the wall is solid');
  const { hunters, truck, r } = map.shops[0];
  assert.equal(hunters.length, 8);
  for (const s of [...hunters, truck, map.shops[0]]) assert.equal(world.collideCircle(s.x, s.z, 1, 0.3, 2)[2], false);
  for (const h of hunters) { const dx = map.shops[0].x - h.x, dz = map.shops[0].z - h.z; assert.ok((-Math.sin(h.yaw) * dx - Math.cos(h.yaw) * dz) / Math.hypot(dx, dz) > 0.9); }
  assert.equal(world.collideCircle(map.shops[0].x, map.shops[0].z, r, 0.3, 3)[2], false);
});

test('stairs on every side of a house lead to its roof', () => {
  for (const [side, h] of [['n', 3.2], ['e', 3.2], ['s', 6.6], ['w', 6.6], ['e', 9], ['s', 3.2]]) {
    const { world } = sample((t) => t.shell(20, -150, 40, -130, { h, stairs: side }));
    const dir = { e: [0, 1], w: [0, -1], s: [-1, 0], n: [1, 0] }[side];
    // Goes up lane after lane, as somebody would, and then to the middle of the roof
    const levels = Math.max(1, Math.round((h + 0.3) / 2.4)), rise = (h + 0.3) / levels, run = Math.max(4.4, rise * 1.8);
    const out = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] }[side], start = { e: [40, -147], w: [20, -147 + run], s: [23 + run, -130], n: [23, -150] }[side], pts = [];
    const at = (along, lane) => [start[0] + dir[0] * along + out[0] * lane, start[1] + dir[1] * along + out[1] * lane];
    pts.push(at(-1.2, 0.8));
    for (let i = 0; i < levels; i++) { const up = i % 2 === 0, lane = up ? 0.8 : 2.3; pts.push(at(up ? -0.6 : run + 0.6, lane), at(up ? run + 0.75 : -0.75, lane)); }
    pts.push(at(levels % 2 ? run + 0.75 : -0.75, -1), [30, -140]);
    const p = walk(world, pts);
    assert.ok(Math.abs(p[1] - h - 0.3) < 0.05 && Math.hypot(p[0] - 30, p[2] + 140) < 1, `${side} ${h}: ${p}`);
  }
});

test('roads stop their lines at junctions and lots stay free', () => {
  const { k, map } = sample((t, kit) => {
    t.roads([[-200, -150, 200, -150], [0, -200, 0, -90]]);
    t.lot('city', 40, -120, 1, 40, 30);
    t.wood([-200, -200, 200, -90], 900);
    t.light();
    void kit;
  });
  const { x, z } = map.lots[0];
  for (const c of k.colliders) {
    if (c.t !== 'cyl') continue;
    assert.ok(Math.abs(c.x - x) > 15 || Math.abs(c.z - z) > 20, 'free lot');
    assert.notEqual(map.groundType(c.x, c.z), 'asphalt', 'nothing on the road');
  }
  for (const p of k.paint) if (p.k === 'dash' && p.z0 === p.z1) assert.ok(p.x1 <= -4 || p.x0 >= 4, 'no line across the junction');
});

test('landmarks go to lots they fit on, the rest gets something simple', () => {
  const built = [], simple = [], mark = (w, d, maps = ['city']) => ({ w, d, h: 9, maps, build: (k, x, z, q, y) => { built.push([x, z, q, y]); k.box(x - 2, y, z - 2, x + 2, y + 9, z + 2, 'stone', 0xffffff); } });
  const { map } = sample((t) => {
    for (const [x, z, q] of [[-150, -150, 0], [150, -150, 1], [150, 150, 0]]) t.lot('city', x, z, q, 40, 30);
    t.landmarks('city', (l) => simple.push(l.i), { big: mark(60, 30), other: mark(20, 20, ['bay']), tower: mark(20, 20), hall: mark(40, 30) });
  });
  assert.deepEqual(built, [[-150, -150, 0, 0], [150, -150, 1, 0]]);
  assert.deepEqual(simple, [2]);
  assert.deepEqual(map.lots.map((l) => l.landmark), ['tower', 'hall', undefined]);
});
