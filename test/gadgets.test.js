// Things on the maps, the equipment of the truck and its horn. Places are checked on the real maps, rules on the small test map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GADGETS, HORN, MAPS, MOUNTED, TRUCK, UPGRADES, WEAPONS } from '../shared/defs.js';
import { buildMap } from '../shared/maps/index.js';
import { rayGadget } from '../shared/maps/gadgets.js';
import { createWorld } from '../shared/world.js';
import { createGadgets as serverGadgets, barrelBeside } from '../server/gadgets.js';
import { enterTruck } from '../server/truck.js';
import { explode } from '../server/combat.js';
import { addWild } from '../server/ai.js';
import { isRooted } from '../server/effects.js';
import { navOf } from '../server/nav.js';
import { createTruckState, stepTruck } from '../client/game/truck.js';
import { setup } from './fixtures.js';

const near = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const ROADS = new Set(['asphalt', 'dirt', 'water']);

for (const id of Object.keys(MAPS)) {
  test(`${id}: things stand on free ground away from the roads, the shop and the spawns`, () => {
    const map = buildMap(id), world = createWorld(map), list = map.gadgets, count = (t) => list.filter((x) => x.type === t).length;
    assert.ok(list.length >= 15 && list.length <= (map.districts ? 160 : 30), `${list.length} things`);
    for (const [t, n] of [['barrel', 8], ['crate', 6], ['trap', 4], ['stand', 2], ['feeder', 2]]) assert.ok(count(t) >= n, `${t}: ${count(t)}`);
    if (['dogpark', 'city', 'bay'].includes(id)) assert.ok(count('trampoline') >= 1);
    if (['mountains', 'jungle', 'city', 'bay'].includes(id)) assert.ok(count('zipline') >= 1);
    assert.deepEqual(buildMap(id).gadgets, list, 'the same for everybody');
    list.forEach((x, i) => assert.equal(x.i, i));
    for (const x of list.filter((q) => q.type !== 'zipline')) {
      const [px, py, pz] = x.p, what = `${id} ${x.type} ${px},${pz}`, { r, h, solid } = GADGETS[x.type];
      assert.ok(Math.abs(map.heightAt(px, pz) - py) < 0.05, `${what} on the ground`);
      assert.ok(map.waterLevel === null || py > map.waterLevel, `${what} dry`);
      assert.ok(!ROADS.has(map.groundType(px, pz)), `${what} beside the road`);
      assert.ok(near([map.shop.x, 0, map.shop.z], x.p) > 14 && near([map.truck.x, 0, map.truck.z], x.p) > 6, `${what} away from the shop`);
      for (const s of [...map.spawns.animals, ...map.spawns.hunters]) assert.ok(near([s.x, 0, s.z], x.p) > 3, `${what} away from spawns`);
      if (x.type !== 'stand' && x.type !== 'feeder') assert.ok(!world.collideCircle(px, pz, r + (solid ? 0.8 : 0), py + 0.2, py + h + 1)[2], `${what} has room`);
      for (const q of list) if (q !== x && q.type !== 'zipline') assert.ok(near(q.p, x.p) > r + GADGETS[q.type].r + 0.8, `${what} apart from ${q.type}`);
    }
    for (const x of list.filter((q) => q.type === 'zipline')) {
      const [a, b] = [x.p, x.to], l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), n = Math.ceil(l);
      assert.ok(l > 30 && a[1] - b[1] > 2, 'long and downhill');
      for (const [px, py, pz] of [a, b]) assert.ok(Math.abs(world.groundAt(px + 0.6, pz, py) - (py - GADGETS.zipline.height)) < 0.5, `${id} post at ${px},${pz} stands on something`);
      for (const q of list) if (q.type !== 'zipline') for (const e of [a, b]) assert.ok(near(q.p, e) > 2, `${id} post apart from ${q.type}`);
      for (let i = 1; i < n; i++) { // room for whoever hangs there, the bear included
        const p = a.map((v, k) => v + (b[k] - v) * i / n);
        if (i > 1 && i < n - 1) assert.ok(!world.collideCircle(p[0], p[2], 0.7, p[1] - 2.2, p[1] + 0.3)[2], `${id} rope is free at ${i} m`);
        assert.ok(world.groundAt(p[0], p[2]) < p[1] - 2.2 || i < 2 || i > n - 2, `${id} above the ground at ${i} m`);
      }
    }
    // Bots walk around what hurts.
    const nav = navOf(world), t = list.find((x) => x.type === 'barrel').p, way = nav.path(t[0] - 9, t[2] - 1, t[0] + 9, t[2] + 1);
    assert.ok(way.length >= 1);
  });
}

/** Match in the live phase with the given things: [type, x, z]. */
function arena(things, n = 2, settings) {
  const h = setup(n, settings);
  h.live();
  const map = { gadgets: things.map(([type, x, z], i) => ({ i, type, p: [x, 0, z], yaw: 0 })) };
  h.g.gadgets = serverGadgets(map);
  h.hunter = h.players.find((p) => p.role === 'hunter');
  h.animal = h.players.find((p) => p.role === 'animal');
  h.x = (i) => h.g.gadgets.list[i];
  h.ev = (t) => h.players[0].sock.events(t);
  h.hit = (p, i, extra = {}) => h.msg(p, { t: 'shoot', w: 'pistol', o: [p.pos[0], p.pos[1] + 1.6, p.pos[2]], d: [aim(p, h.x(i).p)], hits: [{ id: `g${i}`, part: 'body', n: 1 }], ...extra });
  h.put(h.hunter, -40, 40); h.put(h.animal, -40, -40);
  return h;
}
function aim(p, at, up = 0.5) {
  const v = [at[0] - p.pos[0], at[1] + up - p.pos[1] - 1.6, at[2] - p.pos[2]], l = Math.hypot(...v);
  return v.map((k) => k / l);
}

test('a shot barrel burns for 0.4 s, explodes, hurts and lights the next one; back in the next round', () => {
  const h = arena([['barrel', 20, 0], ['barrel', 23, 0], ['barrel', 40, 0]]);
  h.put(h.hunter, 20, 15); h.put(h.animal, 21, 1);
  const { hp } = h.animal;
  h.hit(h.hunter, 0);
  assert.equal(h.x(0).state, 1);
  assert.equal(h.animal.hp, hp);
  h.step(0.5);
  assert.equal(h.x(0).state, 2);
  assert.ok(h.animal.hp < hp || h.animal.st === 'dead');
  h.step(0.4);
  assert.equal(h.x(1).state, 2, 'chain');
  assert.equal(h.x(2).state, 0, 'too far');
  assert.equal(h.ev('boom').filter((e) => e.w === 'barrel').length, 2);
  assert.ok(h.ev('gad').some((e) => e.i === 0 && e.s === 1));
  h.g.match.endsAt = h.g.now; h.step(8);
  assert.equal(h.g.match.phase, 'prep');
  assert.ok(h.g.gadgets.list.every((x) => x.state === 0));
  assert.equal(h.ev('gads').at(-1).s, '000');
});

test('a barrel is hit only by a shot that goes there, by blows, bites, explosions and the truck', () => {
  const h = arena([['barrel', 20, 0], ['barrel', -20, 0], ['barrel', 0, -40], ['barrel', 30, 30], ['barrel', 40, -40]]);
  h.put(h.hunter, 20, 15);
  h.msg(h.hunter, { t: 'shoot', w: 'pistol', o: [20, 1.6, 15], d: [[1, 0, 0]], hits: [{ id: 'g0', part: 'body', n: 1 }] });
  for (const id of ['g99', 'gx', '__proto__', 'g-1']) h.hit(h.hunter, 0, { d: [[0, 1, 0]], hits: [{ id, n: 1 }] });
  assert.equal(h.x(0).state, 0);
  h.put(h.hunter, -20, 1.6);
  h.msg(h.hunter, { t: 'atk', k: 'kick', o: [0, 0, 0], d: aim(h.hunter, h.x(1).p) });
  assert.equal(h.x(1).state, 1, 'kick');
  h.put(h.animal, 0, -38.4);
  h.msg(h.animal, { t: 'atk', k: 'primary', o: [0, 0, 0], d: aim(h.animal, h.x(2).p) });
  assert.equal(h.x(2).state, 1, 'bite');
  explode(h.g, null, [32, 0.5, 30], { radius: 5, dmg: 1, by: null, w: 'test' });
  assert.equal(h.x(3).state, 1, 'explosion');
  Object.assign(h.g.truck, { pos: [40, 0, -38], vel: [0, 0, -12], owner: null });
  h.step(0.2);
  assert.notEqual(h.x(4).state, 0, 'truck');
  h.step(1);
  assert.deepEqual(h.errors, []);
});

test('a crate takes a few bullets or one kick and pays hunters and animals', () => {
  const h = arena(Array.from({ length: 30 }, (_, i) => ['crate', -50 + (i % 10) * 4, -30 + Math.floor(i / 10) * 6]));
  const { hunter, animal } = h, kinds = { hunter: new Set(), animal: new Set() };
  h.put(hunter, h.x(0).p[0], h.x(0).p[2] + 8);
  h.hit(hunter, 0);
  assert.equal(h.x(0).state, 0, 'one bullet is not enough');
  h.step(0.3); h.hit(hunter, 0); h.step(0.3); h.hit(hunter, 0); h.step(0.1);
  assert.equal(h.x(0).state, 2);
  hunter.ammo.pistol = 5;
  for (let i = 1; i < 30; i++) {
    const p = i % 2 ? hunter : animal, { money } = p, { hp } = p, ammo = p.ammo.pistol;
    p.fire = {}; p.st = 'alive'; if (p === animal) p.hp = 10;
    h.put(p, h.x(i).p[0], h.x(i).p[2] + 1.6);
    h.msg(p, { t: 'atk', k: p === hunter ? 'kick' : 'primary', o: [0, 0, 0], d: aim(p, h.x(i).p) });
    assert.equal(h.x(i).state, 2);
    h.g.flush();
    const e = h.ev('loot').at(-1);
    assert.equal(e.id, p.id);
    kinds[p.role].add(e.k);
    if (e.k === 'money') assert.ok(p.money === money + e.n && e.n >= 80 && e.n <= 200);
    if (e.k === 'heal') assert.ok(p.hp > 10); else if (p === hunter) assert.equal(p.hp, hp);
    if (e.k === 'ammo') { assert.equal(p.ammo.pistol, Math.min(WEAPONS.pistol.mag + WEAPONS.pistol.reserve, ammo + WEAPONS.pistol.mag)); p.ammo.pistol = 5; }
  }
  assert.deepEqual([...kinds.hunter].sort(), ['ammo', 'money']);
  assert.deepEqual([...kinds.animal].sort(), ['haste', 'heal', 'money']);
});

test('a trap holds hunters, animals and wildlife for 1.5 s, snaps when shot and opens again', () => {
  const h = arena([['trap', 20, 0], ['trap', -20, 0], ['trap', 0, -40], ['trap', 30, 30]]);
  const { hp } = h.hunter;
  h.put(h.hunter, 20.3, 0); h.put(h.animal, -20, 0.2);
  h.step(0.1);
  assert.equal(h.x(0).state, 2);
  assert.ok(isRooted(h.g, h.hunter) && isRooted(h.g, h.animal));
  assert.equal(h.hunter.hp, hp - GADGETS.trap.dmg);
  const e = h.ev('root').find((q) => q.id === h.hunter.id);
  assert.equal(e.k, 'trap'); assert.equal(e.time, 1.5);
  h.step(1.6);
  assert.ok(!isRooted(h.g, h.hunter));
  const w = addWild(h.g, 'boar', [0, 0, -40]);
  h.step(0.1);
  assert.ok(isRooted(h.g, w), 'wildlife');
  h.put(h.hunter, 30, 36); h.hit(h.hunter, 3);
  assert.equal(h.x(3).state, 2);
  h.put(h.hunter, 30, 30); h.step(0.2);
  assert.ok(!isRooted(h.g, h.hunter), 'already sprung');
  h.put(h.hunter, -40, 40);
  h.step(GADGETS.trap.again);
  assert.equal(h.x(3).state, 0);
  assert.equal(h.x(0).state, 0);
});

test('nobody is trapped in the truck, in the air or in prep', () => {
  const h = arena([['trap', 20, 0]]);
  h.put(h.hunter, 20, 0, 1.2); h.step(0.1);
  assert.equal(h.x(0).state, 0);
  h.g.match.phase = 'prep'; h.put(h.hunter, 20, 0); h.step(0.1);
  assert.equal(h.x(0).state, 0);
  h.hit(h.hunter, 0);
  assert.equal(h.x(0).state, 0);
});

test('the stand feeds hunters, the feeder animals: +40, then 30 s empty', () => {
  const h = arena([['stand', 20, 0], ['feeder', -20, 0]]);
  const use = (p, i) => h.msg(p, { t: 'act', a: 'use', id: i });
  h.put(h.hunter, 21.5, 0); h.put(h.animal, 20, 1.5);
  use(h.hunter, 0);
  assert.equal(h.x(0).state, 0, 'not hungry');
  h.hunter.hp = 30; h.animal.hp = 5;
  use(h.animal, 0); use(h.hunter, 1); use(h.hunter, 7); use(h.hunter, 'x');
  assert.equal(h.hunter.hp, 30); assert.equal(h.animal.hp, 5);
  use(h.hunter, 0);
  assert.equal(h.hunter.hp, 70);
  use(h.hunter, 0);
  assert.equal(h.hunter.hp, 70, 'empty');
  h.put(h.animal, -20, 1.5); use(h.animal, 1);
  assert.equal(h.animal.hp, 45);
  h.put(h.hunter, -40, 40);
  h.step(29); assert.equal(h.x(0).state, 2);
  h.step(1.5); assert.equal(h.x(0).state, 0);
});

test('a trampoline throws wildlife; whoever joins late learns the state of all things', () => {
  const h = arena([['trampoline', 20, 0], ['crate', -40, 0], ['barrel', 40, 0]]);
  const w = addWild(h.g, 'boar', [20, 0, 0]);
  h.step(0.4);
  assert.ok(w.pos[1] > 1.5, `height ${w.pos[1]}`);
  h.put(h.hunter, -40, 1.6);
  h.msg(h.hunter, { t: 'atk', k: 'kick', o: [0, 0, 0], d: aim(h.hunter, h.x(1).p) });
  h.g.sendAll(h.animal);
  assert.equal(h.animal.sock.events('gads').at(-1).s, '020');
});

test('ray against a barrel', () => {
  const g = { type: 'barrel', p: [0, 0, 0] };
  assert.ok(Math.abs(rayGadget([0, 0.5, 5], [0, 0, -1], g, 100) - (5 - GADGETS.barrel.r)) < 1e-6);
  assert.equal(rayGadget([0, 0.5, 5], [0, 0, -1], g, 3), Infinity);
  assert.equal(rayGadget([0, 0.5, 5], [0, 0, 1], g, 100), Infinity);
  assert.equal(rayGadget([1, 0.5, 5], [0, 0, -1], g, 100), Infinity);
});

test('bots shoot the barrel beside an enemy, but not one beside themselves', () => {
  const h = arena([['barrel', 20, 0]]);
  h.put(h.hunter, 20, 15); h.put(h.animal, 21, 0);
  assert.equal(barrelBeside(h.g, h.animal.pos, h.hunter), h.x(0));
  h.put(h.hunter, 20, 5);
  assert.equal(barrelBeside(h.g, h.animal.pos, h.hunter), null);
});

// --- the truck ---

function crew(up = {}, seat = 0) {
  const h = arena([]);
  Object.assign(h.g.truck.up, up);
  h.put(h.hunter, 12, 43);
  enterTruck(h.g, h.hunter, seat);
  assert.equal(h.hunter.seat, seat);
  return h;
}

test('new upgrades of the truck are bought in the shop and gone in the next half', () => {
  const h = arena([]);
  const { shop } = h.g.map;
  h.put(h.hunter, shop.x, shop.z); h.hunter.money = 9000;
  for (const id of ['gun', 'nitro', 'spikes']) {
    const { money } = h.hunter;
    h.msg(h.hunter, { t: 'buy', kind: 'upgrade', id });
    assert.equal(h.g.truck.up[id], 1);
    assert.equal(h.hunter.money, money - UPGRADES[id].prices[0]);
    h.msg(h.hunter, { t: 'buy', kind: 'upgrade', id });
    assert.equal(h.g.truck.up[id], 1, 'one level');
  }
  h.step(0.2);
  assert.equal(h.players[0].sock.last('R').truck.up.nitro, 1);
});

test('the mounted gun fires only from its seat, needs the upgrade and no ammunition', () => {
  const h = crew({}, MOUNTED.seat), { hunter, animal } = h;
  const fire = () => { hunter.fire = {}; h.msg(hunter, { t: 'shoot', w: 'mounted', o: [12, 2.1, 45], d: [[0, 0, -1]], hits: [{ id: animal.id, part: 'body', n: 1 }] }); };
  h.put(animal, 12, 25);
  const { hp } = animal;
  fire(); assert.equal(animal.hp, hp, 'not bought');
  h.g.truck.up.gun = 1;
  const ammo = { ...hunter.ammo };
  fire(); assert.equal(animal.hp, hp - MOUNTED.dmg);
  assert.deepEqual(hunter.ammo, ammo);
  h.step(0.05);
  assert.ok(h.players[0].sock.events('shot').some((e) => e.w === 'mounted' && e.id === hunter.id), 'survives the binary snapshot');
  h.msg(hunter, { t: 'act', a: 'exit' }); fire();
  assert.equal(animal.hp, hp - MOUNTED.dmg, 'on foot');
  // Sustained fire: about four seconds until it is too hot.
  assert.ok(1 / MOUNTED.heat / (MOUNTED.rpm / 60) > 2.5 && 1 / MOUNTED.heat / (MOUNTED.rpm / 60) < 8);
});

test('nitro: driver only, 2.5 s and 12 s of rest; the client accelerates 60 % better', () => {
  const h = crew({}), said = () => { h.g.flush(); return h.ev('nitro').length; };
  h.msg(h.hunter, { t: 'nitro' }); assert.equal(said(), 0);
  h.g.truck.up.nitro = 1;
  h.msg(h.hunter, { t: 'nitro' }); assert.equal(said(), 1);
  h.step(10); h.msg(h.hunter, { t: 'nitro' }); assert.equal(said(), 1);
  h.step(5); h.msg(h.hunter, { t: 'nitro' }); assert.equal(said(), 2);
  h.msg(h.animal, { t: 'nitro' }); assert.equal(said(), 2);
  const flat = { map: { waterLevel: null, heightAt: () => 0 }, groundAt: () => 0, collideCircle: () => [0, 0, false] };
  const run = (nitro) => { const s = createTruckState(); for (let i = 0; i < 120 * 6; i++) stepTruck(s, { throttle: 1, steer: 0 }, 1 / 120, flat, { engine: 0, nitro }, () => {}); return s.speed; };
  assert.ok(Math.abs(run(true) / run(false) - 1.6) < 0.03, `${run(true)} / ${run(false)}`);
  assert.ok(run(false) <= TRUCK.maxSpeed + 0.1);
});

test('spikes: running over hurts more, a charging boar less', () => {
  const runs = [0, 1].map((spikes) => {
    const h = arena([]), { animal } = h;
    animal.species = 'bear'; animal.hp = animal.maxHp = 340;
    h.g.truck.up.spikes = spikes;
    h.put(animal, 0, 0);
    Object.assign(h.g.truck, { pos: [0, 0, 3], yaw: 0, vel: [0, 0, -14], owner: null });
    h.step(0.05);
    return 340 - animal.hp;
  });
  assert.ok(runs[0] > 0 && Math.abs(runs[1] / runs[0] - 1.6) < 0.05, `${runs}`);
  const ram = [0, 1].map((spikes) => {
    const h = arena([]), { animal, g } = h;
    animal.species = 'boar'; g.truck.up.spikes = spikes;
    h.put(animal, g.truck.pos[0], g.truck.pos[2] - 4);
    h.msg(animal, { t: 'atk', k: 'ability', o: [0, 1, 0], d: [0, 0, 1] });
    h.msg(animal, { t: 'atkhit', k: 'charge', id: 'truck' });
    return g.truck.maxHp - g.truck.hp;
  });
  assert.deepEqual(ram, [180, 90]);
});

test('the horn scares ducks and rabbits within 20 m, and only from the wheel', () => {
  const h = crew({}), [x, , z] = h.g.truck.pos;
  const close = addWild(h.g, 'rabbit', [x - 12, 0, z]), far = addWild(h.g, 'rabbit', [x - HORN.radius - 15, 0, z]), wolf = addWild(h.g, 'wolf', [x + 14, 0, z]);
  for (const w of [close, far, wolf]) { w.mood = 'idle'; w.thinkAt = Infinity; }
  h.msg(h.animal, { t: 'quack' });
  assert.equal(close.mood, 'idle');
  h.msg(h.hunter, { t: 'quack' });
  assert.equal(close.mood, 'flee'); assert.equal(far.mood, 'idle'); assert.notEqual(wolf.mood, 'flee');
});

test('all things of a map cost next to nothing when nobody touches them', () => {
  const h = setup(8); h.live();
  h.g.gadgets = serverGadgets(buildMap('city'));
  const sent = h.players[0].sock.events('gad').length;
  h.step(3);
  assert.equal(h.players[0].sock.events('gad').length, sent);
});
