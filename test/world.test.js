import test from 'node:test';
import assert from 'node:assert/strict';
import { testWorld } from './fixtures.js';
import { rayActor } from '../shared/world.js';
import { ANIMALS, HUNTER } from '../shared/defs.js';
import { rng } from '../shared/rng.js';

const w = testWorld();
const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, `${a} is not close to ${b}`);
/** Walk with constant horizontal velocity and gravity. */
function walk(pos, v, seconds, spec = HUNTER, dt = 1 / 30) {
  const vel = [v[0], 0, v[2]];
  let res;
  for (let t = 0; t < seconds; t += dt) {
    vel[0] = v[0]; vel[2] = v[2]; vel[1] -= 20 * dt;
    res = w.moveCapsule(pos, vel, dt, spec);
  }
  return res;
}

test('rng is deterministic and in range', () => {
  const a = rng(5), b = rng(5);
  for (let i = 0; i < 100; i++) { const x = a(); assert.equal(x, b()); assert.ok(x >= 0 && x < 1); }
});

test('no tunnelling through a thin wall at 25 m/s and dt 1/30', () => {
  for (let k = 0; k < 20; k++) {
    const p = [k * 0.045, 0, 0], res = walk(p, [25, 0, 3], 1);
    near(p[0], 10 - HUNTER.radius);
    assert.deepEqual(res.wall, [-1, 0, 0]);
  }
});

test('falling fast does not tunnel through a slab', () => {
  const p = [3, 30, 23], v = [0, -60, 0];
  for (let i = 0; i < 30; i++) w.moveCapsule(p, v, 1 / 30, HUNTER);
  near(p[1], 1.8);
});

test('slides along walls and keeps the tangential speed', () => {
  const p = [9, 0, 0], v = [8, 0, 5];
  w.moveCapsule(p, v, 0.1, HUNTER);
  assert.equal(v[0], 0);
  assert.equal(v[2], 5);
});

test('steps up, sticks to the ground going down', () => {
  const p = [-7, 0, 0];
  walk(p, [-6, 0, 0], 0.5);
  near(p[1], 0.5);
  const res = walk(p, [-6, 0, 0], 0.7);
  near(p[1], 0);
  assert.ok(res.ground);
});

test('every body size walks up a ramp onto the roof', () => {
  for (const spec of [HUNTER, ...Object.values(ANIMALS)]) {
    const p = [-12, 0, 12];
    walk(p, [-5, 0, 0], 2.2, spec);
    near(p[1], 3);
  }
});

test('low bridge stops a standing hunter, not a crouching one; jumping hits it', () => {
  const p = [3, 0, 18], q = [3, 0, 18];
  walk(p, [0, 0, 6], 1);
  near(p[2], 20 - HUNTER.radius);
  walk(q, [0, 0, 6], 1, { radius: HUNTER.radius, height: HUNTER.crouchHeight });
  assert.ok(q[2] > 23);
  const v = [0, 7, 0];
  assert.ok(w.moveCapsule(q, v, 0.1, { radius: 0.38, height: 1.1 }).ceiling);
  assert.equal(v[1], 0);
});

test('stays inside the map', () => {
  const p = [55, 5, 40];
  walk(p, [25, 0, 0], 2);
  near(p[0], 60 - HUNTER.radius);
});

test('raycast: box, ramp, cylinder, terrain, miss', () => {
  const box = w.raycast([0, 1, 0], [1, 0, 0], 50);
  near(box.dist, 10); assert.equal(box.tag, 'wall'); assert.deepEqual(box.normal, [-1, 0, 0]);
  const ramp = w.raycast([-10, 1, 12], [-1, 0, 0], 50);
  near(ramp.dist, 6); assert.ok(ramp.normal[1] > 0.8);
  near(w.raycast([0, 1, 0], [0, 0, -1], 50).dist, 19.5);
  near(w.raycast([0, 5, 5], [0, -1, 0], 50).dist, 5);
  near(w.raycast([45, 30, 0], [0, -1, 0], 50).dist, 26);
  assert.equal(w.raycast([0, 1, 0], [1, 0, 0], 9), null);
  assert.equal(w.raycast([0, 10, 0], [0, 1, 0], 500), null);
  assert.ok(w.blocked([8, 1, 0], [12, 1, 0]));
  assert.ok(!w.blocked([8, 6, 0], [12, 6, 0]));
});

test('groundAt respects yMax', () => {
  near(w.groundAt(3, 23), 1.8);
  near(w.groundAt(3, 23, 1), 0);
  near(w.groundAt(-17, 12), 1.5);
});

test('collideCircle pushes out of obstacles', () => {
  const [dx, , hit] = w.collideCircle(9.5, 0, 1, 0.5, 2);
  assert.ok(hit); near(dx, -0.5);
  assert.deepEqual(w.collideCircle(0, 0, 1, 0.5, 2), [0, 0, false]);
});

test('rayActor finds heads and bodies', () => {
  assert.equal(rayActor([0, 1.7, 5], [0, 0, -1], [0, 0, 0, 0], HUNTER).part, 'head');
  assert.equal(rayActor([0, 1, 5], [0, 0, -1], [0, 0, 0, 0], HUNTER).part, 'body');
  assert.equal(rayActor([0, 1.7, 5], [0, 0, -1], [0, 0, 0, 0], HUNTER, true), null);
  assert.equal(rayActor([0, 1, 5], [0, 0, -1], [0, 0, 0, Math.PI], ANIMALS.wolf).part, 'head'); // facing the shooter
  assert.equal(rayActor([0, 1, 5], [0, 0, -1], [0, 0, 0, 0], ANIMALS.wolf).part, 'body');
  assert.equal(rayActor([0, 1, 5], [0, 0, 1], [0, 0, 0, 0], HUNTER), null);
});
