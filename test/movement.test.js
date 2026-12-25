// Client movement code run headless: hunter, animals and truck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../shared/world.js';
import { ANIMALS, F, HUNTER, TRUCK } from '../shared/defs.js';
import { createHunterState, resetHunter, stepHunter, leanOffset } from '../client/game/player.js';
import { createAnimalState, resetAnimal, startAbility, stepAnimal } from '../client/game/animal.js';
import { createTruckState, rayTruck, resolveOnTruck, setTruckPose, stepTruck, toTruckLocal, truckPoint } from '../client/game/truck.js';
import { resetState } from '../client/game/movement.js';

const DT = 1 / 120;
// Flat 80 m arena: long wall at x = 10, steep hill in the west, tree, thick block, truck ramp.
const world = createWorld({
  id: 'move', half: 80, waterLevel: null, groundType: () => 'grass',
  heightAt: (x) => (x < -20 ? Math.min(12, (-20 - x) * 0.35) : 0),
  colliders: [
    { t: 'box', min: [10, 0, -60], max: [11, 9, 60] },
    { t: 'cyl', x: 0, z: -20, y0: 0, y1: 8, r: 0.3 },
    { t: 'box', min: [30, 0, -30], max: [40, 6, -20] },
    { t: 'ramp', min: [18, 0, 0], max: [26, 1.6, 10], dir: 'z-' },
    { t: 'box', min: [-6, 1.3, 20], max: [0, 1.6, 40] },
  ],
});
const keys = (o = {}) => ({ forward: 0, right: 0, jump: false, jumpPressed: false, sprint: false, crouch: false, crouchPressed: false, lean: 0, ...o });
const mods = (o = {}) => ({ speed: 1, leash: null, frozen: false, aim: false, ...o });
const flat = (v) => Math.hypot(v[0], v[2]);

function hunter(p, yaw = 0) {
  const s = createHunterState();
  resetState(s, p, yaw); resetHunter(s);
  const events = [];
  const run = (time, input, m = mods()) => {
    for (let i = 0; i < Math.round(time / DT); i++) {
      stepHunter(s, input, DT, world, m, (n) => events.push(n));
      if (input.jumpPressed || input.crouchPressed) input = { ...input, jumpPressed: false, crouchPressed: false };
    }
  };
  run(0.1, keys());
  return { s, run, events };
}

test('sprint is reached fast and stops fast', () => {
  const { s, run } = hunter([0, 0, 0]);
  run(0.25, keys({ forward: 1, sprint: true }));
  assert.ok(flat(s.v) > HUNTER.sprint * 0.98, `speed ${flat(s.v)}`);
  assert.ok(s.v[2] < 0, 'yaw 0 walks to -z');
  assert.ok(s.flags & F.SPRINT);
  run(0.35, keys());
  assert.ok(flat(s.v) < 0.2);
});

test('slide boosts once, decays, and a slide-jump keeps the speed', () => {
  const { s, run, events } = hunter([0, 0, 60]);
  run(0.4, keys({ forward: 1, sprint: true }));
  run(0.05, keys({ forward: 1, sprint: true, crouch: true, crouchPressed: true }));
  assert.ok(flat(s.v) > 11.5, `boost ${flat(s.v)}`);
  const before = flat(s.v);
  run(0.3, keys({ forward: 1, jump: true, jumpPressed: true }));
  assert.ok(!s.ground);
  assert.ok(flat(s.v) > before * 0.97, `jump kept ${flat(s.v)}`);
  run(0.6, keys({ forward: 1, sprint: true, crouch: true }));
  run(1.6, keys({ forward: 1, crouch: true }));
  assert.ok(!s.slide && s.crouch && flat(s.v) < 4);
  assert.ok(events.includes('slide') && events.includes('land'));
});

test('sliding downhill lasts longer than on flat ground', () => {
  const down = hunter([-50, 11, 0], -Math.PI / 2), plain = hunter([0, 0, 60]);
  for (const h of [down, plain]) {
    h.run(0.4, keys({ forward: 1, sprint: true }));
    h.run(0.9, keys({ forward: 1, crouch: true, crouchPressed: true }));
  }
  assert.ok(flat(down.s.v) > flat(plain.s.v) + 2, `${flat(down.s.v)} vs ${flat(plain.s.v)}`);
});

test('wallrun holds height, sets the side flag, and a wall jump leaves the wall', () => {
  const { s, run } = hunter([9.3, 0, 50]); // wall on the right while running to -z
  run(0.3, keys({ forward: 1, sprint: true }));
  run(0.2, keys({ forward: 1, sprint: true, jump: true, jumpPressed: true }));
  run(0.5, keys({ forward: 1, sprint: true }));
  assert.ok(s.flags & F.WALLRUN, 'running');
  assert.ok(!(s.flags & F.WALL_LEFT));
  assert.ok(s.p[1] > 1, `height ${s.p[1]}`);
  assert.ok(s.roll > 0.1, 'camera rolls away from the wall');
  run(0.05, keys({ forward: 1, jump: true, jumpPressed: true }));
  assert.ok(s.v[0] < -5 && s.v[1] > 5, `jump off ${s.v}`);
});

test('a wallrun ends after its time and trees cannot be run on', () => {
  const { s, run } = hunter([9.3, 0, 55]);
  run(0.3, keys({ forward: 1, sprint: true }));
  run(0.2, keys({ forward: 1, sprint: true, jumpPressed: true }));
  run(HUNTER.wallrunTime + 1.4, keys({ forward: 1, sprint: true }));
  assert.ok(!s.wall && s.ground);
  const t = hunter([0.8, 0, -12]);
  t.run(0.5, keys({ forward: 1, sprint: true }));
  t.run(0.7, keys({ forward: 1, sprint: true, jumpPressed: true }));
  assert.ok(!t.events.includes('wallrun'));
});

test('coyote time and jump buffering', () => {
  const { s, run, events } = hunter([-3, 1.6, 21], 0); // on the slab, walking off its -z edge
  while (s.ground) run(DT, keys({ forward: 1 }));
  run(0.06, keys({ forward: 1 }));
  run(DT, keys({ jumpPressed: true }));
  assert.equal(events.filter((e) => e === 'jump').length, 1, 'coyote');
  while (s.p[1] > 0.3 || s.v[1] > 0) run(DT, keys());
  run(DT, keys({ jumpPressed: true }));
  run(0.12, keys());
  assert.equal(events.filter((e) => e === 'jump').length, 2, 'buffered');
});

test('cannot stand up under a low slab', () => {
  const { s, run } = hunter([-3, 0, 45]);
  run(2.6, keys({ forward: 1, crouch: true, crouchPressed: true }));
  assert.ok(s.p[2] < 39, `under the slab, z ${s.p[2]}`);
  run(0.3, keys());
  assert.ok(s.crouch);
});

test('lean is limited by walls', () => {
  const free = leanOffset(1, 0, [0, 1.6, 0], world), near = leanOffset(1, 0, [9.62, 1.6, 0], world);
  assert.ok(Math.abs(free - HUNTER.leanOffset) < 1e-6);
  assert.ok(near < 0.2 && near >= 0);
});

test('leash, freeze and rescue from below the terrain', () => {
  const { s, run } = hunter([0, 0, 0]);
  run(3, keys({ forward: 1, sprint: true }), mods({ leash: { x: 0, z: 0, r: 14 } }));
  assert.ok(Math.hypot(s.p[0], s.p[2]) <= 14.001);
  s.p[1] = -30;
  run(DT * 2, keys());
  assert.ok(s.p[1] >= 0);
});

test('no NaN and no tunnelling in a long random run', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { s, run } = hunter([0, 0, 0]);
  for (let i = 0; i < 500; i++) {
    s.yaw = rnd() * 6.28;
    run(0.2, keys({ forward: rnd() > 0.2 ? 1 : -1, right: Math.round(rnd() * 2 - 1), sprint: rnd() > 0.3, jumpPressed: rnd() > 0.5, crouch: rnd() > 0.6, crouchPressed: rnd() > 0.7 }));
    assert.ok(s.p.every(Number.isFinite) && s.v.every(Number.isFinite));
    assert.ok(Math.abs(s.p[0]) <= 80 && Math.abs(s.p[2]) <= 80);
    assert.ok(!(s.p[0] > 10.1 && s.p[0] < 10.9 && Math.abs(s.p[2]) < 59 && s.p[1] < 8.9), `inside the wall ${s.p}`);
  }
});

function animal(species, p, yaw = 0) {
  const spec = ANIMALS[species], s = createAnimalState();
  resetState(s, p, yaw); resetAnimal(s, spec);
  const run = (time, input) => {
    for (let i = 0; i < Math.round(time / DT); i++) { stepAnimal(s, spec, input, DT, world, mods(), () => {}); input = { ...input, jumpPressed: false }; }
  };
  run(0.1, keys());
  return { s, spec, run };
}

test('duck flies, tires, glides down and recovers', () => {
  const { s, spec, run } = animal('duck', [0, 0, 0]);
  run(0.3, keys({ jump: true, jumpPressed: true }));
  run(2, keys({ jump: true, forward: 1 }));
  assert.ok(s.fly && s.p[1] > 6, `height ${s.p[1]}`);
  assert.ok(s.stamina < spec.fly.stamina - 1.5);
  run(7, keys({ jump: true }));
  assert.ok(s.tired || s.stamina < 2);
  run(32, keys());
  assert.ok(s.ground && !s.fly && s.stamina > 4);
});

test('abilities move the animal', () => {
  const wolf = animal('wolf', [0, 0, 0]);
  assert.ok(startAbility(wolf.s, wolf.spec));
  wolf.run(0.1, keys());
  assert.ok(wolf.s.flags & F.ABILITY && flat(wolf.s.v) > 14);
  const boar = animal('boar', [3, 0, 0], -Math.PI / 2);
  startAbility(boar.s, boar.spec);
  boar.run(0.8, keys());
  assert.equal(boar.s.dash, null, 'the wall stops the charge');
  assert.ok(boar.s.p[0] < 10);
  assert.ok(!startAbility(animal('bear', [0, 0, 0]).s, ANIMALS.bear));
});

function truck(p, yaw = 0) {
  const s = createTruckState(), events = [];
  setTruckPose(s, { p, yaw, pitch: 0, roll: 0 });
  const run = (time, input) => { for (let i = 0; i < Math.round(time / DT); i++) stepTruck(s, input, DT, world, { engine: 0, flipped: false }, (n, v) => events.push([n, v])); };
  run(0.2, null);
  return { s, run, events };
}
const drive = (o = {}) => ({ throttle: 0, steer: 0, handbrake: false, ...o });

test('truck accelerates, turns left with positive steer and stops', () => {
  const { s, run } = truck([-12, 0, 70]);
  run(3, drive({ throttle: 1 }));
  assert.ok(s.speed > 14 && s.speed <= TRUCK.maxSpeed, `speed ${s.speed}`);
  run(0.5, drive({ throttle: 1, steer: 1 }));
  assert.ok(s.yaw > 0.3, `yaw ${s.yaw}`);
  run(2, drive({ handbrake: true }));
  assert.ok(Math.abs(s.speed) < 4);
});

test('truck climbs the hill smoothly and level ground is level', () => {
  const { s, run } = truck([-10, 0, 0], Math.PI / 2);
  run(3, drive({ throttle: 1 }));
  assert.ok(s.p[0] < -25 && s.p[1] > 1, `${s.p}`);
  assert.ok(s.pitch > 0.2, `pitch ${s.pitch}`);
  const level = truck([0, 0, 0]);
  level.run(1, null);
  assert.ok(Math.abs(level.s.p[1]) < 0.02 && Math.abs(level.s.pitch) < 1e-3);
});

test('truck flies off the ramp and reports the landing', () => {
  const { s, run, events } = truck([22, 0, 40]);
  let air = 0;
  for (let i = 0; i < 480; i++) { run(DT, drive({ throttle: 1 })); if (!s.ground) air++; if (s.p[2] < -15) break; }
  assert.ok(air > 20, `air ${air}`);
  assert.ok(events.some(([n]) => n === 'bump') && s.bump > 3, `bump ${s.bump}`);
});

test('truck bounces off a wall and never enters it', () => {
  const { s, run, events } = truck([-5, 0, 0], -Math.PI / 2);
  run(3, drive({ throttle: 1 }));
  assert.ok(s.p[0] < 8, `x ${s.p[0]}`);
  assert.ok(events.some(([n]) => n === 'crash'));
});

test('people stand on the bed, ride along and get pushed out of the cabin', () => {
  const pose = { p: [0, 0, 0], yaw: 0.6, pitch: 0, roll: 0 };
  const rider = { p: truckPoint(pose, [0.3, 0.9, 1.4], [0, 0, 0]), v: [0, -1, 0], ground: false };
  const next = { ...pose, p: [1, 0, 2], yaw: 0.7 };
  assert.equal(resolveOnTruck(rider, 0.38, 1.8, next, pose, [8, 0, 0]), 'stand');
  assert.equal(rider.v[0], -8, 'velocity becomes relative');
  const l = toTruckLocal(next, rider.p, [0, 0, 0]);
  assert.ok(Math.abs(l[0] - 0.3) < 1e-6 && Math.abs(l[1] - TRUCK.bed.floor) < 1e-6 && Math.abs(l[2] - 1.4) < 1e-6);
  for (let z = -2.9; z <= 2.9; z += 0.2) {
    const s = { p: truckPoint(pose, [0.6, 0, z], [0, 0, 0]), v: [0, 0, 0], ground: true };
    for (let i = 0; i < 4; i++) resolveOnTruck(s, 0.38, 1.8, pose, pose, [0, 0, 0]);
    const q = toTruckLocal(pose, s.p, [0, 0, 0]);
    assert.ok(Math.abs(q[0]) >= TRUCK.width / 2 + 0.37 || Math.abs(q[2]) >= TRUCK.length / 2 + 0.37, `stuck at ${q}`);
  }
  const atCab = { p: truckPoint(pose, [0, 0.95, 0.4], [0, 0, 0]), v: [0, -0.1, 0], ground: true, onTruck: true };
  assert.equal(resolveOnTruck(atCab, 0.38, 1.8, pose, pose, [0, 0, 0]), 'stand');
  assert.ok(toTruckLocal(pose, atCab.p, [0, 0, 0])[2] > 0.72, 'the cabin wall keeps a rider in the bed');
  assert.ok(Math.abs(rayTruck({ ...pose, yaw: 0 }, [5, 1, -0.5], [-1, 0, 0], 50) - 3.9) < 1e-6);
  assert.equal(rayTruck({ ...pose, yaw: 0 }, [5, 3, 0], [-1, 0, 0], 50), Infinity);
});

test('the prep zone holds a hunter without jitter and pulls a distant one in smoothly', () => {
  const leash = { x: 0, z: 0, r: 5 };
  const { s, run } = hunter([0, 0, 0]);
  run(1.5, keys({ forward: 1, sprint: true }), mods({ leash }));
  let low = Infinity, high = 0;
  for (let i = 0; i < 60; i++) {
    stepHunter(s, keys({ forward: 1, right: 1, sprint: true }), DT, world, mods({ leash }), () => {});
    const d = Math.hypot(s.p[0], s.p[2]);
    low = Math.min(low, d); high = Math.max(high, d);
    assert.ok(s.leashed);
  }
  assert.ok(high <= 5 + 1e-9 && high - low < 0.01, `${low} .. ${high}`);
  const far = hunter([0, 0, 12]);
  far.run(DT, keys(), mods({ leash }));
  assert.ok(far.s.p[2] > 11.5, 'no jump');
  far.run(1, keys(), mods({ leash }));
  assert.ok(far.s.p[2] < 5.01);
});
