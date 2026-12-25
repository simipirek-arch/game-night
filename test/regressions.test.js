// Bugs found in review: races between phases, connections and the truck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeSocket, setup } from './fixtures.js';
import { HUNTER, TEAM_MODE as T, TRUCK, WEAPONS, ANIMALS } from '../shared/defs.js';
import { explode } from '../server/combat.js';
import { moveToOpenSpot } from '../server/truck.js';
import { createWorld } from '../shared/world.js';
import { buildMap } from '../shared/maps/index.js';

const phase = (h) => h.g.match.phase;
const drop = (h, p) => h.room.disconnect(p, p.sock);
const back = (h, p) => h.room.join(new FakeSocket(), 'x', p.token).player;

test('a short dropout of the last hunter or the last animal does not end the round', () => {
  const h = setup(4, { animalLives: 1 });
  const [a, b, c, d] = h.players;
  h.live();
  h.kill(b);
  drop(h, d);
  h.step(3);
  assert.equal(phase(h), 'live');
  assert.equal(h.g.match.score.A, 0, 'no wipe bonus');
  back(h, d);
  h.kill(a);
  drop(h, c);
  h.step(3);
  assert.equal(phase(h), 'live');
  back(h, c);
  h.step(1);
  assert.equal(phase(h), 'live');
  drop(h, c);
  h.step(11);
  assert.equal(phase(h), 'roundEnd', 'gone for good');
});

test('wipe bonus is given once and nothing is sold afterwards', () => {
  const h = setup(2, { animalLives: 1 });
  const [a, b] = h.players;
  h.live();
  h.kill(b, a);
  h.step(0.1);
  const { A } = h.g.match.score;
  assert.equal(A, T.killPoints + T.wipeBonus);
  const [c] = h.g.carcasses.values();
  h.put(a, c.pos[0], c.pos[2]);
  h.msg(a, { t: 'act', a: 'pickup', id: c.id });
  h.put(a, 0, 45);
  h.step(3);
  assert.equal(h.g.match.score.A, A);
});

test('a sale in the last tick counts, exactly once', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.live();
  h.kill(b, a);
  const [c] = h.g.carcasses.values();
  Object.assign(c, { where: 'bed', slot: 0 });
  h.g.truck.pos = [0, 0, 45];
  h.g.match.endsAt = h.clock.ms + 50;
  h.step(0.1);
  assert.equal(phase(h), 'roundEnd');
  assert.equal(h.g.match.score.A, T.killPoints + T.salePoints);
  assert.equal(a.sock.events('sold').length, 1);
});

test('sale money goes to the hunters who are left, a reused id of an animal gets no credit', () => {
  const h = setup(4);
  const [a, b, c, d] = h.players;
  h.live();
  h.kill(b, a);
  const [body] = h.g.carcasses.values();
  body.touchedBy = d.id;
  h.room.remove(c);
  const { money } = a;
  Object.assign(body, { pos: [0, 0, 45], asleep: true });
  h.step(0.1);
  assert.equal(a.money, money + ANIMALS.rabbit.value);
  assert.equal(d.sold, 0);
});

test('a meal interrupted by the end of the round hides its progress bar', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.msg(b, { t: 'species', s: 'wolf' });
  h.live();
  h.msg(b, { t: 'species', s: 'wolf' });
  h.kill(b, a);
  h.step(T.respawnTime + 0.1);
  const [c] = h.g.carcasses.values();
  h.put(b, c.pos[0], c.pos[2]);
  h.msg(b, { t: 'act', a: 'pickup', id: c.id });
  h.step(1);
  assert.ok(b.eating);
  h.g.match.endsAt = h.clock.ms;
  h.step(0.1);
  assert.equal(b.eating, false);
  assert.equal(b.sock.events('hold').at(-1).pct, 0);
});

test('revive against the bleed-out: the hold protects, letting go kills', () => {
  const h = setup(4);
  const [a, , c] = h.players;
  h.live();
  h.put(a, 0, 0); h.put(c, 1, 0);
  h.kill(c);
  h.step(HUNTER.bleedTime - 0.5);
  h.msg(a, { t: 'hold', k: 'revive', id: c.id, on: true });
  h.step(1);
  assert.equal(c.st, 'down');
  h.msg(a, { t: 'hold', on: false });
  h.step(0.1);
  assert.equal(c.st, 'dead');
});

test('a driver shot down frees the wheel', () => {
  const h = setup(4);
  const [a, , c] = h.players, t = () => h.g.truck;
  h.live();
  h.put(a, t().pos[0] - 2, t().pos[2]); h.put(c, t().pos[0] + 2, t().pos[2]);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  h.kill(a);
  assert.equal(a.st, 'down');
  assert.deepEqual([a.seat, t().seats[0]], [null, null]);
  h.step(0.1);
  assert.equal(t().owner, null);
  h.msg(c, { t: 'act', a: 'enter', seat: 0 });
  assert.equal(t().owner, c.id);
});

test('round change: nobody keeps a seat, a carcass, a hold or an explosive', () => {
  const h = setup(4);
  const [a, , c] = h.players;
  h.live();
  a.guns.push('c4'); a.ammo.c4 = 3;
  h.msg(a, { t: 'shoot', w: 'c4', o: [0, 1.6, 45], d: [[0, 0, -1]] });
  h.step(2);
  assert.equal(h.g.projectiles.size, 1);
  const t = h.g.truck;
  h.put(c, t.pos[0], t.pos[2] + 3);
  h.msg(c, { t: 'act', a: 'enter', seat: 0 });
  h.g.match.endsAt = h.clock.ms;
  h.step(T.roundEndTime + 0.2);
  assert.equal(phase(h), 'prep');
  assert.deepEqual([h.g.projectiles.size, h.g.carcasses.size, c.seat, t.owner, a.hold], [0, 0, null, null, null]);
  assert.deepEqual(t.seats, [null, null, null, null]);
});

test('prep: seats can be taken but the truck stays, animals cannot shove', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.start();
  const t = h.g.truck, x = t.pos[0];
  h.put(a, x - 2, t.pos[2]);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  h.msg(a, { t: 'tr', p: [0, 0, 0], y: 0, x: 0, r: 0, v: [0, 0, 0], st: 0, b: 0 });
  h.step(1);
  assert.equal(a.seat, 0);
  assert.equal(t.owner, null);
  assert.equal(t.pos[0], x);
  h.msg(b, { t: 'species', s: 'bear' });
  h.put(b, x, t.pos[2] + 4);
  h.msg(b, { t: 'atk', k: 'ability', o: [0, 0, 0], d: [0, 0, -1] });
  h.step(0.1);
  assert.equal(a.sock.events('slow').length, 0);
  h.step(T.prepTime);
  assert.equal(t.owner, a.id, 'the driver takes over at the start');
});

test('a sleeping driver tab does not run people over on the spot', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.live();
  const t = h.g.truck;
  h.put(a, t.pos[0] - 2, t.pos[2]);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  h.put(b, 0, -30);
  for (let i = 0; i < 8; i++) { h.msg(a, { t: 'tr', p: [0, 0, 0], y: 0, x: 0, r: 0, v: [0, 0, -20], st: 0, b: 0 }); h.step(0.25); }
  h.put(b, 0, -3);
  h.step(0.5);
  assert.equal(b.hp, b.maxHp);
});

test('a wedged truck is pulled out: on request, or by itself when inside a wall', () => {
  const h = setup(2);
  const [a] = h.players;
  h.live();
  const t = h.g.truck, drive = () => h.msg(a, { t: 'tr', p: [...t.pos], y: 0, x: 0, r: 0, v: [0, 0, 0], st: 0, b: 0 });
  const wait = (s) => { for (let i = 0; i < s * 4; i++) { if (t.owner === a.id) drive(); h.step(0.25); } };
  t.pos = [8.4, 0, 0];
  h.put(a, 6.5, 0);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  h.step(0.05);
  h.msg(a, { t: 'hold', k: 'unstick', on: true });
  assert.equal(a.hold, null, 'it has just been moving');
  wait(3.5);
  assert.equal(t.pos[0], 8.4);
  h.msg(a, { t: 'hold', k: 'unstick', on: true });
  wait(TRUCK.rightTime + 0.25);
  assert.ok(h.g.world.collideCircle(t.pos[0], t.pos[2], 2.9, 0.5, 1.9)[2] === false);
  assert.equal(a.seat, 0, 'the crew stays');
  wait(1);
  assert.equal(t.owner, a.id, 'and drives on');

  t.pos = [-24, 0, 12];
  wait(6);
  assert.ok(Math.hypot(t.pos[0] + 24, t.pos[2] - 12) > 3);
  h.msg(a, { t: 'tr', p: [400, 0, 0], y: 0, x: 0, r: 0, v: [0, 0, 0], st: 0, b: 0 });
  assert.equal(t.pos[0], 60, 'never outside the map');
  assert.deepEqual(h.errors, []);
});

test('rescue finds a free spot everywhere on the real maps', () => {
  for (const id of ['city', 'jungle']) {
    const h = setup(1);
    h.start();
    const world = createWorld(buildMap(id)), { half, waterLevel } = world.map;
    Object.assign(h.g, { world, map: world.map });
    for (let x = -half + 2; x < half; x += 13) for (let z = -half + 2; z < half; z += 13) {
      const t = h.g.truck;
      t.pos = [x, world.groundAt(x, z), z];
      moveToOpenSpot(h.g);
      const [a, b, c] = t.pos;
      assert.equal(world.collideCircle(a, c, 2, b + 0.6, b + 1.8)[2], false, `${id} ${x},${z} -> ${t.pos}`);
      assert.ok(waterLevel === null || b >= waterLevel - 0.1);
    }
  }
});

test('deadlines wait while everybody is away', () => {
  const h = setup(2, { roundTime: 30 });
  h.live();
  h.kill(h.players[0]);
  const left = h.g.match.endsAt - h.g.now, bleed = h.players[0].downUntil - h.g.now;
  for (const p of h.players) drop(h, p);
  h.step(50);
  back(h, h.players[1]);
  back(h, h.players[0]);
  assert.equal(h.g.match.endsAt - h.g.now, left);
  assert.equal(h.players[0].downUntil - h.g.now, bleed);
  assert.equal(h.g.match.phase, 'live');
});

test('a congested client skips snapshots, keeps events and gets the carcasses again', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.live();
  h.kill(b, a);
  h.step(0.1);
  a.sock.bufferedAmount = 100_000;
  const count = (t) => a.sock.msgs.filter((m) => m.t === t).length;
  const [s, c] = [count('S'), count('C')];
  h.msg(b, { t: 'chat', m: 'ahoj' });
  h.step(2);
  assert.equal(count('S'), s);
  assert.equal(a.sock.events('chat').length, 1);
  a.sock.bufferedAmount = 0;
  h.step(0.1);
  assert.equal(count('S'), s + 2);
  assert.equal(count('C'), c + 1);
  a.sock.bufferedAmount = 2 ** 21;
  h.step(0.1);
  assert.equal(a.sock.readyState, 3, 'hopeless connections are cut');
});

test('uneven teams and everybody in one team: a warning, no crash', () => {
  for (const split of [1, 0]) {
    const h = setup(8, { roundTime: 30, roundsPerHalf: 1 });
    h.players.forEach((p, i) => h.msg(p, { t: 'team', team: i < split ? 'A' : 'B' }));
    h.start();
    assert.ok(h.players[0].sock.events('msg').some((e) => e.m.includes('nevyrovnané')));
    h.step(2 * (T.prepTime + 30 + T.roundEndTime) + T.halftime + T.matchEndTime + 5);
    assert.equal(h.g, null);
    assert.deepEqual(h.errors, []);
  }
});

test('host: ending and starting again in one go, transfer after a drop', () => {
  const h = setup(3);
  const [a, b] = h.players;
  h.live();
  h.msg(a, { t: 'end' });
  h.msg(a, { t: 'end' });
  h.msg(a, { t: 's', p: [0, 0, 0], v: [0, 0, 0], y: 0, x: 0, f: 0, w: 0 });
  h.start(); h.start();
  h.step(1);
  assert.equal(phase(h), 'prep');
  drop(h, a);
  h.step(10.1);
  assert.equal(h.room.host, b.id);
  h.msg(b, { t: 'end' });
  assert.equal(h.g, null);
  assert.deepEqual(h.errors, []);
});

test('balance: money buys a real gun in round 1 and something heavy by round 3', () => {
  const cheap = Object.values(WEAPONS).filter((w) => w.kind === 'hitscan' && w.price > 0 && w.price <= T.startMoney);
  assert.ok(cheap.length >= 3);
  assert.ok(T.startMoney + 2 * T.roundMoney + 2 * 250 >= WEAPONS.ducknade.price, 'even with a modest hunt');
});

test('explosions while wildlife and carcasses come and go', () => {
  const h = setup(2);
  h.start();
  h.step(T.prepTime + 0.1);
  for (const w of h.g.wildlife.values()) { w.pos = [0, 0, 0]; w.hp = 1; }
  explode(h.g, 1, [0, 0, 0], { radius: 6, dmg: 200, by: h.players[0], w: 'c4' });
  assert.equal(h.g.wildlife.size, 0);
  assert.equal(h.g.carcasses.size, T.wildlife);
  h.step(1);
  assert.deepEqual(h.errors, []);
});
