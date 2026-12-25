// Third abilities of the animals (key E) and the limited loadout of the hunters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './fixtures.js';
import { ANIMALS, F, LOADOUT, TEAM_MODE as T, TRUCK, WEAPONS, canSell, slotFor } from '../shared/defs.js';
import { createWorld } from '../shared/world.js';
import { explode } from '../server/combat.js';
import { createAnimalState, endBurrow, resetAnimal, startSpecial, stepAnimal, stopDash } from '../client/game/animal.js';
import { resetState } from '../client/game/movement.js';
import { createWeapons } from '../client/game/weapons.js';

const AIR = 0;
/** Live match: a hunts at the origin, b is the given animal at (x, z). */
function duel(species, x = 0, z = -5, n = 2) {
  const h = setup(n);
  const [a, b] = h.players;
  h.start();
  h.msg(b, { t: 'species', s: species });
  h.step(T.prepTime + 0.1);
  h.clearWild();
  h.put(a, 0, 0);
  h.put(b, x, z);
  b.flags = F.GROUND;
  const special = () => h.msg(b, { t: 'atk', k: 'special', o: [0, 0, 0], d: [0, 0, 1] });
  const flags = () => { h.step(0.05); return a.sock.last('S').a.find((r) => r[0] === b.id)[6]; };
  return { h, a, b, special, flags, sp: ANIMALS[species].special };
}

test('every animal has a third ability with a sensible cooldown', () => {
  for (const [id, a] of Object.entries(ANIMALS)) {
    assert.ok(a.special.name && a.special.desc, id);
    assert.ok(a.special.cooldown >= 8 && a.special.cooldown <= 14, id);
  }
});

test('duck: a dive needs air, hits once and has a cooldown', () => {
  const { h, a, b, special, sp } = duel('duck', 0, -3);
  special();
  h.msg(b, { t: 'atkhit', k: 'dive', id: a.id });
  assert.equal(a.hp, 100, 'not from the ground');
  h.step(0.05);
  assert.equal(b.sock.events('specialend').length, 1, 'the refusal is reported');
  assert.equal(a.sock.events('specialend').length, 0);
  b.flags = AIR;
  h.put(b, 0, -2, 1);
  special();
  h.msg(b, { t: 'atkhit', k: 'dive', id: a.id });
  h.msg(b, { t: 'atkhit', k: 'dive', id: a.id });
  assert.equal(a.hp, 100 - sp.dmg);
  h.step(0.05);
  assert.equal(b.sock.events('push').filter((e) => e.id === a.id).length, 1);
  h.step(sp.time + 1);
  special();
  h.msg(b, { t: 'atkhit', k: 'dive', id: a.id });
  assert.equal(a.hp, 100 - sp.dmg, 'cooldown');
  h.step(sp.cooldown);
  a.hp = 100;
  h.put(b, 0, -2, 1);
  special();
  h.msg(b, { t: 'atkhit', k: 'dive', id: a.id });
  assert.equal(a.hp, 100 - sp.dmg);
});

test('rabbit: bullets, kicks, wheels and bolts miss a burrow, explosions do half', () => {
  const { h, a, b, special, flags, sp } = duel('rabbit', 0, -2);
  b.maxHp = b.hp = 1000;
  special();
  assert.ok(flags() & F.BURROW);
  h.shoot(a, b);
  h.msg(a, { t: 'atk', k: 'kick', o: [0, 1.6, 0], d: [0, -0.4, -1] });
  const t = h.g.truck;
  Object.assign(t, { pos: [0, 0, 1], vel: [0, 0, -15], yaw: 0, owner: null });
  h.step(0.1);
  assert.equal(b.hp, 1000);
  a.ammo.crossbow = 5; a.guns.push('crossbow');
  h.msg(a, { t: 'shoot', w: 'crossbow', o: [0, 0.4, 0], d: [[0, 0, -1]] });
  h.step(0.2);
  assert.equal(b.hp, 1000);
  const blast = () => { const before = b.hp; explode(h.g, 1, [0, 0.4, -2], { radius: 5, dmg: 100, by: a, w: 'egg' }); return before - b.hp; };
  const under = blast();
  h.msg(b, { t: 'atk', k: 'primary', o: [0, 0.6, -2], d: [0, 0, 1] });
  assert.equal(b.sock.events('atk').filter((e) => e.k === 'primary').length, 0, 'no biting from below');
  h.step(sp.time);
  assert.equal(flags() & F.BURROW, 0, 'comes out by itself');
  assert.ok(Math.abs(blast() - under * 2) <= 2);
  assert.equal(b.sock.events('specialend').length, 1);
});

test('rabbit: E again ends the burrow, a second one waits for the cooldown', () => {
  const { h, b, special, flags } = duel('rabbit');
  special();
  assert.ok(flags() & F.BURROW);
  special();
  assert.equal(flags() & F.BURROW, 0);
  special();
  assert.equal(b.special, null);
  h.step(ANIMALS.rabbit.special.cooldown);
  b.flags = AIR;
  special();
  assert.equal(b.special, null, 'not in the air');
});

test('wolf: the howl reports who is close enough to run faster', () => {
  const h = setup(6);
  const [, b, , d, , f] = h.players;
  h.start();
  h.msg(b, { t: 'species', s: 'wolf' });
  h.step(T.prepTime + 0.1);
  h.put(b, 0, -20); h.put(d, 0, -35); h.put(f, 0, 10);
  h.msg(b, { t: 'atk', k: 'special', o: [0, 0, 0], d: [0, 0, 1] });
  h.step(0.05);
  const [e] = h.players[0].sock.events('howl');
  assert.deepEqual(e.fast, [b.id, d.id]);
  assert.equal(e.time, ANIMALS.wolf.special.time);
});

test('boar: thick skin takes 60 % less for 4 s', () => {
  const { h, a, b, special, flags, sp } = duel('boar');
  special();
  assert.ok(flags() & F.TOUGH);
  h.shoot(a, b);
  assert.equal(ANIMALS.boar.hp - b.hp, Math.round(WEAPONS.pistol.dmg * 0.4));
  h.step(sp.time);
  assert.equal(flags() & F.TOUGH, 0);
  const before = b.hp;
  h.shoot(a, b);
  assert.equal(before - b.hp, WEAPONS.pistol.dmg);
});

test('bear: the slam comes after a windup, tosses hunters nearby and the truck', () => {
  const { h, a, b, special, sp } = duel('bear', 0, -5, 4);
  const c = h.players[2], t = h.g.truck;
  h.put(c, 0, 4);
  Object.assign(t, { pos: [4, 0, -8], owner: null });
  special();
  assert.equal(a.hp, 100, 'time to run');
  h.step(sp.windup + 0.05);
  assert.equal(a.hp, 100 - sp.dmg);
  assert.equal(c.hp, 100, 'out of reach');
  assert.ok(a.sock.events('push').find((e) => e.id === a.id).v[1] > 8);
  assert.equal(t.hp, TRUCK.hp - sp.truckDmg);
  assert.ok(a.sock.events('truckhit')[0].v[1] >= 6);
  assert.equal(a.sock.events('quake')[0].r, sp.radius);
  // Hunters on a roof above are safe, and so is the crew of the truck.
  h.step(sp.cooldown);
  a.hp = 100;
  h.put(a, 0, -5, 4);
  h.put(c, t.pos[0], t.pos[2]);
  h.msg(c, { t: 'act', a: 'enter', seat: 1 });
  special();
  h.step(sp.windup + 0.05);
  assert.deepEqual([a.hp, c.hp], [100, 100]);
  assert.ok(t.hp < TRUCK.hp - sp.truckDmg);
  assert.equal(b.special, null);
});

test('specials end with death, respawn, a new round, another species and a lost connection', () => {
  const { h, a, b, special, flags } = duel('boar');
  special();
  h.kill(b, a);
  assert.equal(b.special, null);
  h.step(T.respawnTime + 0.1);
  assert.equal(flags() & F.TOUGH, 0);
  special();
  assert.ok(b.special, 'a new life starts without a cooldown');
  h.g.match.endsAt = h.clock.ms;
  h.step(0.1);
  assert.equal(b.special, null, 'round end');
  special();
  assert.equal(b.special, null, 'not between rounds');
  h.step(T.roundEndTime + 0.1);
  special();
  assert.ok(b.special, 'may be tried in prep');
  h.msg(b, { t: 'species', s: 'rabbit' });
  assert.equal(b.special, null);
  h.step(T.prepTime);
  b.flags = F.GROUND;
  special();
  assert.equal(b.special.type, 'burrow');
  h.room.disconnect(b, b.sock);
  assert.equal(b.special, null);
  assert.deepEqual(h.errors, []);
});

test('a quake that has not landed yet dies with the bear and does nothing in prep', () => {
  const { h, a, b, special, sp } = duel('bear', 0, -3);
  special();
  h.kill(b, a);
  h.step(sp.windup + 0.1);
  assert.equal(a.hp, 100);
  assert.equal(a.sock.events('quake').length, 0);
});

// --- Movement on the client ---
const DT = 1 / 120;
const world = createWorld({
  id: 'sp', half: 80, waterLevel: null, groundType: () => 'grass', heightAt: () => 0,
  colliders: [{ t: 'box', min: [10, 0, -60], max: [11, 9, 60] }, { t: 'cyl', x: 0, z: -12, y0: 0, y1: 8, r: 0.6 }, { t: 'box', min: [-30, 0, -5], max: [-20, 4, 5] }],
});
const keys = (o = {}) => ({ forward: 0, right: 0, jump: false, jumpPressed: false, sprint: false, crouch: false, crouchPressed: false, lean: 0, ...o });
const mods = { speed: 1, leash: null, frozen: false, aim: false };
function animal(species, p, yaw = 0) {
  const s = createAnimalState(), spec = ANIMALS[species], events = [];
  resetState(s, p, yaw); resetAnimal(s, spec);
  const run = (time, input = keys()) => { for (let i = 0; i < Math.round(time / DT); i++) stepAnimal(s, spec, input, DT, world, mods, (n) => events.push(n)); };
  return { s, spec, run, events };
}

test('client dive: only in the air, fast along the view, ends with a slam', () => {
  const { s, spec, run, events } = animal('duck', [0, 0, 20]);
  run(0.1);
  assert.equal(startSpecial(s, spec), false);
  resetState(s, [0, 12, 20], 0);
  s.pitch = -0.7;
  assert.equal(startSpecial(s, spec), true);
  run(0.3);
  assert.ok(Math.hypot(...s.v) > spec.special.speed * 0.95);
  assert.ok(s.v[1] < -15 && s.v[2] < -15);
  run(0.6);
  assert.ok(events.includes('slam'));
  assert.equal(s.dash, null);
  assert.ok(Math.hypot(s.v[0], s.v[2]) < 6);
  assert.ok(s.p[1] >= 0);
  // Looking up does not give a free lift, and a wall stops the dive.
  const wall = animal('duck', [0, 5, 0], -Math.PI / 2);
  wall.s.pitch = 1;
  startSpecial(wall.s, wall.spec);
  wall.run(0.6);
  assert.ok(wall.s.p[1] <= 5.05 && wall.s.p[0] < 10);
  assert.ok(wall.events.includes('slam'));
});

test('client burrow: 9 m/s, no jump, never ends inside a collider', () => {
  const { s, spec, run, events } = animal('rabbit', [0, 0, 20]);
  run(0.1);
  assert.equal(startSpecial(s, spec), true);
  run(0.5, keys({ forward: 1, sprint: true, jump: true, jumpPressed: true }));
  assert.ok(Math.abs(Math.hypot(s.v[0], s.v[2]) - spec.special.speed) < 0.2, `${Math.hypot(s.v[0], s.v[2])}`);
  assert.ok(s.ground && s.eye < 0.4);
  run(spec.special.time);
  assert.ok(events.includes('unburrow'));
  assert.ok(s.burrow <= 0);
  for (let i = 0; i < 60; i++) { // in every direction and for every length, from beside a block, a wall and a tree
    const r = animal('rabbit', [[-18, 0, 0], [8, 0, 3], [1.2, 0, -10]][i % 3], i * 0.7);
    r.run(0.1);
    startSpecial(r.s, r.spec);
    r.run(0.05 + (i % 11) * 0.27, keys({ forward: 1 }));
    if (r.s.burrow > 0) endBurrow(r.s, () => {});
    const [dx, dz] = world.collideCircle(r.s.p[0], r.s.p[2], r.spec.radius - 0.02, r.s.p[1] + 0.56, r.s.p[1] + r.spec.height);
    assert.ok(Math.hypot(dx, dz) < 0.01, `stuck at ${r.s.p}`);
  }
  const air = animal('rabbit', [0, 5, 20]);
  assert.equal(startSpecial(air.s, air.spec), false);
  stopDash(air.s);
});

// --- Loadout ---
function shopper(money = 20000) {
  const h = setup(2);
  const [a] = h.players;
  h.start();
  a.money = money;
  return { h, a, buy: (id, slot) => h.msg(a, { t: 'buy', kind: 'weapon', id, slot }), sell: (slot) => h.msg(a, { t: 'sell', slot }) };
}

test('slotFor and canSell', () => {
  assert.equal(slotFor(['pistol', null, null, null, null, null], 'ak'), 1);
  assert.equal(slotFor(['pistol', null, null, null, null, null], 'ak', 3), 3);
  assert.equal(slotFor(['pistol', null, null, null, null, null], 'egg', 1), 4, 'a gun slot does not take an egg');
  assert.equal(slotFor(['ak', 'smg', 'pistol', 'awp', null, null], 'm4'), 2, 'the cheapest');
  assert.equal(slotFor(['ak', 'smg', 'pistol', 'awp', null, null], 'm4', 0), 0);
  assert.equal(canSell(['pistol', null, null, null, 'egg', null], 0), false);
  assert.equal(canSell(['pistol', null, null, null, 'egg', null], 4), true);
});

test('four guns and two explosives; more replace a slot for half the price', () => {
  const { h, a, buy } = shopper();
  for (const id of ['ak', 'smg', 'pump', 'dynamite', 'egg']) buy(id);
  assert.deepEqual(a.slots, ['pistol', 'ak', 'smg', 'pump', 'dynamite', 'egg']);
  assert.equal(a.slots.length, LOADOUT.size);
  let { money } = a;
  buy('awp', 1);
  assert.deepEqual(a.slots, ['pistol', 'awp', 'smg', 'pump', 'dynamite', 'egg']);
  assert.equal(money - a.money, WEAPONS.awp.price - WEAPONS.ak.price / 2);
  assert.equal(a.ammo.ak, undefined);
  assert.equal(a.ammo.awp, 20);
  money = a.money;
  buy('mine');
  assert.deepEqual(a.slots.slice(4), ['dynamite', 'mine'], 'without a slot the cheapest explosive goes');
  assert.equal(money - a.money, 300 - 100);
  a.w = 2; // smg in hand
  buy('m4');
  assert.deepEqual(a.slots.slice(0, 4), ['pistol', 'awp', 'm4', 'pump'], 'the gun in hand goes');
  money = a.money;
  buy('m4', 0);
  assert.equal(a.money, money, 'an owned weapon cannot be bought');
  buy('ak', 5);
  assert.deepEqual(a.slots, ['ak', 'awp', 'm4', 'pump', 'dynamite', 'mine'], 'a wrong slot falls back to the cheapest gun');
  h.step(0.1);
  assert.deepEqual(a.sock.last('R').players[0].slots, a.slots);
  assert.deepEqual(a.guns, a.slots);
  assert.equal(a.sock.events('bought').at(-1).replaced, 'pistol');
});

test('the discount counts, bad slots do not break anything', () => {
  const { a, buy, sell } = shopper(5000);
  for (const id of ['ak', 'smg', 'pump']) buy(id);
  a.money = 550;
  buy('m4', 1);
  assert.equal(a.slots[1], 'm4', '1100 - 550');
  assert.equal(a.money, 0);
  buy('deagle', 1);
  assert.equal(a.slots[1], 'deagle');
  assert.equal(a.money, 550 - 350, 'a cheaper gun returns money');
  for (const s of [-1, 6, 1.5, '1', null, {}, NaN]) { sell(s); buy('awp', s); }
  assert.equal(a.slots.filter(Boolean).length, 4);
  assert.equal(a.money, 200);
});

test('selling: half the price, never the last gun, only at the shop, slots keep their place', () => {
  const { h, a, buy, sell } = shopper(5000);
  buy('ak'); buy('smg'); buy('egg');
  const { money } = a;
  sell(1);
  assert.deepEqual(a.slots, ['pistol', null, 'smg', null, 'egg', null]);
  assert.equal(a.money, money + 550);
  h.shoot(a, 'truck', 'ak');
  h.step(0.05);
  assert.equal(a.sock.events('shot').length, 0, 'a sold gun does not shoot');
  sell(0); sell(2);
  assert.equal(a.slots[2], 'smg');
  assert.match(a.sock.last('err').m, /Poslední/);
  sell(4);
  assert.equal(a.slots[4], null);
  buy('ak');
  assert.equal(a.slots[0], 'ak', 'the first free slot');
  assert.equal(a.ammo.ak, 120);
  h.step(T.prepTime + 0.1);
  h.put(a, 0, 0);
  sell(0);
  assert.equal(a.slots[0], 'ak');
});

test('client weapons: slots, replaced and sold guns, ammunition', () => {
  const equipped = [];
  const w = createWeapons({ fire() {}, reload() {}, empty() {}, equip: (id) => equipped.push(id), detonate() {} });
  w.setSlots(['pistol', 'ak', null, null, 'egg', null]);
  assert.equal(w.id, 'pistol');
  assert.equal(w.select(1), true);
  assert.equal(w.select(2), false);
  assert.equal(w.id, 'ak');
  const trigger = { fire: true, firePressed: true, aim: false, aimPressed: false, reload: false }, motion = { speed: 0, ground: true, slide: false, crouch: false };
  for (let i = 0; i < 60; i++) w.update(1 / 60, trigger, motion);
  assert.ok(w.ammo < 30);
  w.setSlots(['pistol', 'awp', null, null, 'egg', null]);
  assert.equal(w.id, 'awp', 'the replacement is taken in hand');
  assert.equal(w.ammo, WEAPONS.awp.mag);
  w.setSlots(['pistol', 'ak', null, null, 'egg', null]);
  assert.equal(w.left('ak'), 120, 'bought again means full');
  w.setSlots(['pistol', null, null, null, 'egg', null]);
  assert.equal(w.id, 'pistol');
  w.cycle(1);
  assert.equal(w.id, 'egg');
  w.cycle(1);
  assert.equal(w.id, 'pistol');
});
