// Bots at the wheel, special guns between hunters, getting up alone in co-op, points for killing hunters, ramps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COOP_MODE, HUNTER, TEAM_MODE as T } from '../shared/defs.js';
import { createWorld } from '../shared/world.js';
import { setup } from './fixtures.js';

test('a bot drives to far game, and a person takes the wheel from it', () => {
  const h = setup(1), [a] = h.players;
  for (const team of ['A', 'B']) h.msg(a, { t: 'bot', team, add: true });
  h.live();
  const bot = [...h.room.players.values()].find((p) => p.bot && p.role === 'hunter'), prey = [...h.room.players.values()].find((p) => p.bot && p.role === 'animal');
  h.put(a, -30, 45);
  a.st = 'spectate';
  const { truck } = h.g, from = [...truck.pos];
  const hold = () => { h.put(prey, 0, -55); prey.brain.thinkAt = Infinity; prey.brain.target = null; };
  h.put(bot, truck.pos[0] - 4, truck.pos[2]);
  let far = 0;
  for (let i = 0; i < 100 && far < 15; i++) { hold(); h.step(0.2); far = Math.hypot(truck.pos[0] - from[0], truck.pos[2] - from[2]); }
  assert.ok(far >= 15, `the truck got only ${far} m`);
  assert.equal(truck.seats[0], bot.id);
  a.st = 'alive';
  h.put(a, truck.pos[0] - 1.5, truck.pos[2]);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  assert.equal(truck.seats[0], a.id);
  assert.ok(bot.seat > 0 && truck.seats[bot.seat] === bot.id);
  h.step(0.1);
  assert.equal(truck.owner, a.id);
  assert.deepEqual(h.errors, []);
});

test('free-for-all: fire, net and harpoon work on hunters, but not through the shield after a respawn', () => {
  const h = setup(2, { mode: 'ffa' }), [a, b] = h.players;
  h.msg(b, { t: 'team', team: 'A' });
  h.start();
  h.msg(b, { t: 'species', s: 'hunter' });
  h.g.match.endsAt = h.g.now; h.step(0.1);
  h.clearWild();
  assert.equal(b.role, 'hunter');
  a.guns = ['flamer', 'netgun', 'harpoon']; Object.assign(a.ammo, { flamer: 100, netgun: 5, harpoon: 5 });
  h.put(a, 0, 0); h.put(b, 0, -6);
  h.shoot(a, b, 'flamer');
  assert.equal(b.burn, null);
  a.spawnedAt = b.spawnedAt = -1e9;
  h.step(0.2);
  h.shoot(a, b, 'flamer');
  assert.ok(b.burn);
  const shot = (w) => { h.msg(a, { t: 'shoot', w, o: [0, 1.4, 0], d: [[0, 0, -1]] }); h.step(0.6); };
  shot('netgun');
  assert.equal(b.sock.events('root').length, 1);
  shot('harpoon');
  assert.equal(b.sock.events('pull').length, 1);
  assert.ok(b.sock.events('push').at(-1).v[2] > 5);
  assert.deepEqual(h.errors, []);
});

test('co-op: a lonely hunter gets up by himself once per wave', () => {
  const h = setup(1, { mode: 'coop' }), [a] = h.players;
  h.start();
  const wave = (n) => { h.g.wildlife.clear(); Object.assign(h.g.match, { round: n, phase: 'prep', endsAt: h.g.now }); h.step(0.05); Object.assign(h.g.match, { queue: [], nextAt: Infinity }); };
  wave(1);
  h.kill(a);
  h.step(1);
  assert.deepEqual([a.st, h.g.match.phase], ['down', 'live']);
  h.step(COOP_MODE.alone.time);
  assert.deepEqual([a.st, a.hp], ['alive', HUNTER.reviveHp]);
  assert.equal(a.sock.events('revive').length, 1);
  wave(5);
  h.kill(a);
  h.step(COOP_MODE.alone.time + 0.2);
  assert.equal(a.st, 'alive');
  h.kill(a);
  h.step(0.2);
  assert.equal(h.g.match.phase, 'matchEnd');
  assert.deepEqual(h.errors, []);
});

test('teams: the animals score for hunters who bleed out and for wiping them out', () => {
  const h = setup(4), [a, b, c] = h.players;
  h.live();
  h.kill(a, b, 'wolf');
  h.step(HUNTER.bleedTime + 0.2);
  assert.deepEqual([h.g.match.score.B, b.pts], [T.hunterKillPoints, T.hunterKillPoints]);
  h.kill(c, b, 'wolf');
  h.step(0.1);
  assert.equal(h.g.match.score.B, 2 * T.hunterKillPoints + T.wipeBonus);
});

test('nobody is thrown aside when he jumps up a steep ramp', () => {
  const map = { half: 40, heightAt: () => 0, groundType: () => 'grass', waterLevel: null, colliders: [{ t: 'ramp', min: [-6, 0, 0], max: [6, 9, 10], dir: 'z+' }, { t: 'box', min: [-6, 0, 10], max: [6, 9, 20] }] };
  const w = createWorld(map), dt = 1 / 120, speed = 11;
  for (const x of [-5, -2, 4]) {
    const p = [x, 0, -3], v = [0, 0, speed];
    let ground = true;
    for (let i = 0; i < 160; i++) {
      v[0] = 0; v[2] = speed; v[1] = ground && i % 12 === 0 ? HUNTER.jump : v[1] - HUNTER.gravity * dt;
      ground = w.moveCapsule(p, v, dt, HUNTER).ground;
    }
    assert.ok(Math.abs(p[0] - x) < 0.01, `pushed from ${x} to ${p[0]}`);
    assert.ok(p[1] >= 8.9, `only ${p[1]} m high`);
  }
});
